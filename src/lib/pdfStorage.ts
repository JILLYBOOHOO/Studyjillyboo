const DB_NAME = 'studytrack_pdf_cache';
const STORE_NAME = 'pdfs';
const DB_VERSION = 1;

export interface StoredPdfEntry {
  moduleId: string;
  fileName: string;
  data: ArrayBuffer;
  savedAt: number;
}

function openPdfDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const database = req.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME, { keyPath: 'moduleId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePdfBlob(
  moduleId: string,
  fileName: string,
  source: File | Blob | ArrayBuffer,
): Promise<boolean> {
  try {
    const data = source instanceof ArrayBuffer ? source : await source.arrayBuffer();
    const database = await openPdfDb();
    if (!database) return false;
    return await new Promise((resolve) => {
      const tx = database.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const entry: StoredPdfEntry = {
        moduleId,
        fileName,
        data,
        savedAt: Date.now(),
      };
      const req = store.put(entry);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function loadPdfBlob(moduleId: string): Promise<StoredPdfEntry | null> {
  try {
    const database = await openPdfDb();
    if (!database) return null;
    return await new Promise((resolve) => {
      const tx = database.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(moduleId);
      req.onsuccess = () => resolve((req.result as StoredPdfEntry | undefined) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deletePdfBlob(moduleId: string): Promise<void> {
  try {
    const database = await openPdfDb();
    if (!database) return;
    await new Promise<void>((resolve) => {
      const tx = database.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(moduleId);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // ignore storage cleanup failure
  }
}
