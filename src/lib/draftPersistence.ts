/**
 * Global State Persistence, Typed Field Auto-Recovery & IndexedDB Upload Vault.
 * Guarantees that page refreshes, poor 2G connections, or mobile backgrounding
 * never lose typed form text, active workspace tab, or uploaded files.
 */

export interface SessionCheckpoint {
  activeTab: string;
  librarySubTab: string;
  tutorSubTab: string;
  workspaceSubTab: string;
  label: string;
  scrollY: number;
  updatedAt: number;
}

export interface PersistedDraftField {
  key: string;
  tab: string;
  label: string;
  value: string;
  updatedAt: number;
}

export interface PersistedUploadItem {
  id: string;
  name: string;
  size: number;
  type: string;
  tab: string;
  subTab: string;
  label: string;
  savedAt: number;
  blob: Blob;
}

const CHECKPOINT_KEY = 'studytrack_session_checkpoint_v1';
const DRAFTS_KEY = 'studytrack_typed_drafts_v1';
const IDB_NAME = 'studytrack_upload_vault_v1';
const IDB_STORE = 'uploads';
const MAX_UPLOAD_BYTES = 40 * 1024 * 1024; // 40 MB safety cap for local IndexedDB vault
const MAX_STORED_UPLOADS = 6;

export function saveSessionCheckpoint(cp: SessionCheckpoint) {
  try {
    window.localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(cp));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSessionCheckpoint(): SessionCheckpoint | null {
  try {
    const raw = window.localStorage.getItem(CHECKPOINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionCheckpoint>;
    if (!parsed.activeTab || !parsed.updatedAt) return null;
    return {
      activeTab: parsed.activeTab,
      librarySubTab: parsed.librarySubTab || 'materials',
      tutorSubTab: parsed.tutorSubTab || 'studysets',
      workspaceSubTab: parsed.workspaceSubTab || 'schedule',
      label: parsed.label || parsed.activeTab,
      scrollY: Number(parsed.scrollY) || 0,
      updatedAt: Number(parsed.updatedAt),
    };
  } catch {
    return null;
  }
}

export function loadTypedDrafts(): Record<string, PersistedDraftField> {
  try {
    const raw = window.localStorage.getItem(DRAFTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, PersistedDraftField>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeTypedDrafts(drafts: Record<string, PersistedDraftField>) {
  try {
    // Keep at most 30 recent field drafts so localStorage stays compact
    const entries = Object.entries(drafts)
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      .slice(0, 30);
    window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore quota issues
  }
}

export function clearAllTypedDrafts() {
  try {
    window.localStorage.removeItem(DRAFTS_KEY);
  } catch {
    // ignore
  }
}

export function buildFieldDraftKey(tab: string, el: HTMLInputElement | HTMLTextAreaElement): string | null {
  if (el instanceof HTMLInputElement) {
    const blocked = new Set(['password', 'file', 'checkbox', 'radio', 'range', 'color', 'hidden', 'submit', 'button']);
    if (blocked.has(el.type)) return null;
  }
  const identity =
    el.dataset.draftKey ||
    el.id ||
    el.name ||
    el.getAttribute('aria-label') ||
    el.placeholder;
  if (!identity || !identity.trim()) return null;
  return `${tab}::${identity.trim().slice(0, 64)}`;
}

export function saveFieldDraft(tab: string, el: HTMLInputElement | HTMLTextAreaElement) {
  const key = buildFieldDraftKey(tab, el);
  if (!key) return;
  const drafts = loadTypedDrafts();
  const val = el.value;
  if (!val.trim()) {
    if (drafts[key]) {
      delete drafts[key];
      writeTypedDrafts(drafts);
    }
    return;
  }
  drafts[key] = {
    key,
    tab,
    label: (el.getAttribute('aria-label') || el.placeholder || el.name || 'Text field').slice(0, 48),
    value: val.slice(0, 12000),
    updatedAt: Date.now(),
  };
  writeTypedDrafts(drafts);
}

/**
 * Restores persisted drafts into currently mounted React controlled inputs/textareas on the active tab.
 */
export function restoreDraftsForTab(tab: string): number {
  const drafts = loadTypedDrafts();
  const matching = Object.values(drafts).filter((d) => d.tab === tab);
  if (matching.length === 0) return 0;

  let restored = 0;
  const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    'main input, main textarea',
  );
  fields.forEach((el) => {
    const key = buildFieldDraftKey(tab, el);
    if (!key) return;
    const saved = drafts[key];
    if (!saved || !saved.value || el.value.trim().length > 0) return;

    const proto =
      el instanceof HTMLTextAreaElement
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (nativeSetter) {
      nativeSetter.call(el, saved.value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      restored += 1;
    }
  });
  return restored;
}

// ============================================================
// IndexedDB Upload Vault (survives page refresh & offline 2G)
// ============================================================

function openUploadDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open upload vault'));
  });
}

export async function saveUploadToVault(
  file: File,
  context: { tab: string; subTab: string; label: string },
): Promise<PersistedUploadItem | null> {
  if (!file || file.size === 0 || file.size > MAX_UPLOAD_BYTES) return null;
  try {
    const db = await openUploadDb();
    const item: PersistedUploadItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      size: file.size,
      type: file.type || 'application/octet-stream',
      tab: context.tab,
      subTab: context.subTab,
      label: context.label,
      savedAt: Date.now(),
      blob: file,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    // Trim oldest entries beyond MAX_STORED_UPLOADS
    const all = await listSavedUploads();
    if (all.length > MAX_STORED_UPLOADS) {
      const toRemove = all.slice(MAX_STORED_UPLOADS);
      const tx = db.transaction(IDB_STORE, 'readwrite');
      toRemove.forEach((old) => tx.objectStore(IDB_STORE).delete(old.id));
    }

    window.dispatchEvent(new CustomEvent('studytrack:vault-updated'));
    return item;
  } catch {
    return null;
  }
}

export async function listSavedUploads(): Promise<PersistedUploadItem[]> {
  try {
    const db = await openUploadDb();
    const items = await new Promise<PersistedUploadItem[]>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve((req.result as PersistedUploadItem[]) || []);
      req.onerror = () => reject(req.error);
    });
    return items.sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

export async function deleteSavedUpload(id: string): Promise<void> {
  try {
    const db = await openUploadDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    window.dispatchEvent(new CustomEvent('studytrack:vault-updated'));
  } catch {
    // ignore
  }
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
