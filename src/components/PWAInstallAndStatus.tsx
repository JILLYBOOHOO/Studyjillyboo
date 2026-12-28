import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudOff,
  Download,
  FileUp,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SignalLow,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  clearAllTypedDrafts,
  deleteSavedUpload,
  formatBytesCompact,
  formatRelativeTime,
  listSavedUploads,
  loadTypedDrafts,
  type PersistedDraftField,
  type PersistedUploadItem,
  type SessionCheckpoint,
} from '../lib/draftPersistence';
import { useNetworkResilience, usePWAInstall } from '../lib/usePWAAndNetwork';
import { Tooltip } from './InfoTooltip';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <Tooltip
        placement="bottom"
        title="Install Offline App"
        content="Install StudyTrack AI onto your home screen so it launches instantly offline and on 2G/hotspot."
      >
        <button
          type="button"
          onClick={() => void install()}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold text-xs bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Install App</span>
          <span className="sm:hidden">Install</span>
        </button>
      </Tooltip>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold text-xs bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 hover:bg-cyan-500/30 whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Install iOS
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[95] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-slate-950 text-slate-100 border border-cyan-400/40 p-5 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Install on iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close iOS install instructions"
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
                <br />
                3. Launch StudyTrack AI anytime — even offline!
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded-xl text-xs font-semibold bg-cyan-500 text-slate-950"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

interface OfflineAndResumeDrawerProps {
  checkpoint: SessionCheckpoint | null;
  onResumeCheckpoint: (cp: SessionCheckpoint) => void;
  onJumpToTab: (tab: string, subTab?: string) => void;
}

export function NetworkAndResumeControls({
  checkpoint,
  onResumeCheckpoint,
  onJumpToTab,
}: OfflineAndResumeDrawerProps) {
  const {
    isOnline,
    serverReachable,
    effectiveOffline,
    connectionStatus,
    checkingConnection,
    lastCheckedAt,
    effectiveType,
    isSlowConnection,
    lowDataActive,
    manualLowData,
    offlineReady,
    toggleManualLowData,
    checkConnectionNow,
  } = useNetworkResilience();

  const [statusPopoverOpen, setStatusPopoverOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [uploads, setUploads] = useState<PersistedUploadItem[]>([]);
  const [drafts, setDrafts] = useState<PersistedDraftField[]>([]);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const refreshVault = async () => {
    const [u, d] = await Promise.all([listSavedUploads(), Promise.resolve(loadTypedDrafts())]);
    setUploads(u);
    setDrafts(Object.values(d).sort((a, b) => b.updatedAt - a.updatedAt));
  };

  useEffect(() => {
    void refreshVault();
    const onVaultUpdate = () => void refreshVault();
    window.addEventListener('studytrack:vault-updated', onVaultUpdate);
    window.addEventListener('focus', onVaultUpdate);
    return () => {
      window.removeEventListener('studytrack:vault-updated', onVaultUpdate);
      window.removeEventListener('focus', onVaultUpdate);
    };
  }, []);

  useEffect(() => {
    if (!statusPopoverOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setStatusPopoverOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStatusPopoverOpen(false);
    };
    window.addEventListener('mousedown', onClickOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [statusPopoverOpen]);

  const savedCount = uploads.length + drafts.length;

  const handleDownloadSavedUpload = (item: PersistedUploadItem) => {
    const url = URL.createObjectURL(item.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const statusMeta =
    connectionStatus === 'offline'
      ? {
          label: 'Offline',
          dotClass: 'bg-rose-400 motion-reduce:animate-none',
          btnClass: 'bg-rose-500/20 text-rose-100 border-rose-400/60 hover:bg-rose-500/30',
        }
      : connectionStatus === 'limited'
        ? {
            label: 'No Server',
            dotClass: 'bg-amber-400 motion-reduce:animate-none',
            btnClass: 'bg-amber-500/20 text-amber-100 border-amber-400/60 hover:bg-amber-500/30',
          }
        : connectionStatus === 'slow'
          ? {
              label: '2G Lite',
              dotClass: 'bg-sky-400',
              btnClass: 'bg-sky-500/20 text-sky-100 border-sky-400/55 hover:bg-sky-500/30',
            }
          : {
              label: 'Online',
              dotClass: 'bg-emerald-400',
              btnClass: 'bg-slate-800/90 text-emerald-200 border-emerald-500/35 hover:bg-slate-700',
            };

  return (
    <>
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Live Offline / Online / 2G Status Indicator + Popover */}
        <div ref={popoverRef} className="relative">
          <Tooltip
            placement="bottom"
            title="Live Offline & Sync Status"
            content="Click to view offline cache readiness, Firestore local sync status, test connectivity, or toggle 2G Lite Mode."
          >
            <button
              type="button"
              onClick={() => {
                void refreshVault();
                setStatusPopoverOpen((v) => !v);
              }}
              aria-expanded={statusPopoverOpen}
              aria-label={`Connection status: ${statusMeta.label}. Click for offline diagnostics.`}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md font-semibold border text-xs transition-colors whitespace-nowrap shrink-0 ${statusMeta.btnClass}`}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${statusMeta.dotClass}`} />
              {connectionStatus === 'offline' ? (
                <WifiOff className="w-3.5 h-3.5" />
              ) : connectionStatus === 'limited' ? (
                <CloudOff className="w-3.5 h-3.5" />
              ) : isSlowConnection || manualLowData ? (
                <SignalLow className="w-3.5 h-3.5" />
              ) : (
                <Wifi className="w-3.5 h-3.5" />
              )}
              <span>{statusMeta.label}</span>
            </button>
          </Tooltip>

          {statusPopoverOpen && (
            <div
              role="dialog"
              aria-label="Offline and Sync Status Details"
              className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl bg-slate-950/96 border border-cyan-500/40 shadow-2xl p-4 space-y-3 backdrop-blur-xl z-50 text-slate-100"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${statusMeta.dotClass}`} />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                    Offline &amp; Sync Status
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setStatusPopoverOpen(false)}
                  aria-label="Close status panel"
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between rounded-xl bg-slate-900 border border-slate-800 px-3 py-2">
                  <span className="text-slate-400">Network</span>
                  <span className="font-semibold text-white">
                    {!isOnline
                      ? 'Offline (No Network)'
                      : !serverReachable
                        ? 'Wi-Fi / Hotspot — Server Unreachable'
                        : `Connected (${effectiveType.toUpperCase()})`}
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-slate-900 border border-slate-800 px-3 py-2">
                  <span className="text-slate-400">Offline App Cache</span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      offlineReady ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {offlineReady ? 'Ready Offline' : 'Caching Assets'}
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-slate-900 border border-slate-800 px-3 py-2">
                  <span className="text-slate-400">Firestore Local Sync</span>
                  <span className="font-semibold text-cyan-300">
                    {effectiveOffline ? 'Queued Locally' : 'Live Synced'}
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-slate-900 border border-slate-800 px-3 py-2">
                  <span className="text-slate-400">Saved Drafts &amp; Uploads</span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {drafts.length} drafts · {uploads.length} files
                  </span>
                </div>
              </div>

              {effectiveOffline && (
                <p className="text-[11px] leading-relaxed text-amber-200 bg-amber-500/15 border border-amber-400/35 rounded-xl p-2.5">
                  You can still read cached courses, notes, flashcards, type drafts, and export
                  Markdown/Anki/ICS files offline. Edits auto-sync once you reconnect.
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={checkingConnection}
                  onClick={() => void checkConnectionNow()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 disabled:opacity-60"
                >
                  {checkingConnection ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Check Now
                </button>
                <button
                  type="button"
                  onClick={toggleManualLowData}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    manualLowData
                      ? 'bg-sky-500/25 text-sky-200 border-sky-400/50'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  }`}
                >
                  <SignalLow className="w-3.5 h-3.5" />
                  {manualLowData ? '2G Lite: On' : '2G Lite: Off'}
                </button>
              </div>

              {lastCheckedAt && (
                <p className="text-[10px] text-slate-500 text-center">
                  Last checked {formatRelativeTime(lastCheckedAt)}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Resume / Saved Drafts & Uploads Vault Button */}
        {(checkpoint || savedCount > 0) && (
          <Tooltip
            placement="bottom"
            title="Resume Where You Left Off"
            content="Recover your last page, typed form drafts, and uploaded files even after a refresh or offline drop."
          >
            <button
              type="button"
              onClick={() => {
                void refreshVault();
                setVaultOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold text-xs bg-indigo-500/25 text-indigo-100 border border-indigo-400/50 hover:bg-indigo-500/35 transition-colors whitespace-nowrap shrink-0"
            >
              <History className="w-3.5 h-3.5 text-cyan-300" />
              <span>Resume</span>
              {savedCount > 0 && (
                <span className="font-mono text-[10px] text-cyan-300 tabular-nums">
                  ({savedCount})
                </span>
              )}
            </button>
          </Tooltip>
        )}

        <PWAInstallButton />
      </div>

      {/* Persistent Offline / Limited Connectivity Banner */}
      {effectiveOffline && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-4 left-3 right-3 sm:right-auto z-50 flex items-center justify-between gap-3 rounded-xl bg-amber-500 text-slate-950 px-3.5 py-2 text-xs font-semibold shadow-2xl border border-amber-300 max-w-xl"
        >
          <div className="flex items-center gap-2 min-w-0">
            {!isOnline ? (
              <WifiOff className="w-4 h-4 shrink-0" />
            ) : (
              <CloudOff className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate sm:whitespace-normal">
              {!isOnline
                ? 'Offline Mode — Cached courses, notes & drafts are safe locally and will auto-sync.'
                : 'Limited Connection — Server unreachable. Working from local offline cache.'}
            </span>
          </div>
          <button
            type="button"
            disabled={checkingConnection}
            onClick={() => void checkConnectionNow()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950 text-amber-300 hover:bg-slate-900 text-[11px] font-bold shrink-0"
          >
            <RefreshCw className={`w-3 h-3 ${checkingConnection ? 'animate-spin' : ''}`} />
            Retry
          </button>
        </div>
      )}

      {/* Resume & Local Draft / Upload Recovery Drawer */}
      {vaultOpen && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resume-vault-title"
          onClick={() => setVaultOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-slate-950 text-slate-100 border border-cyan-400/45 shadow-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-cyan-400 shrink-0" />
                <div>
                  <h2 id="resume-vault-title" className="text-base font-bold text-white">
                    Resume Where You Left Off
                  </h2>
                  <p className="text-xs text-slate-400">
                    Auto-saved locally so refreshes &amp; 2G drops never lose your work
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVaultOpen(false)}
                aria-label="Close resume drawer"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {checkpoint && (
              <div className="rounded-xl bg-cyan-500/10 border border-cyan-400/40 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-cyan-300 uppercase tracking-wide">
                    Last Active Workspace
                  </p>
                  <p className="text-sm font-bold text-white truncate">{checkpoint.label}</p>
                  <p className="text-[11px] text-slate-400">
                    Saved {formatRelativeTime(checkpoint.updatedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onResumeCheckpoint(checkpoint);
                    setVaultOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-cyan-400 hover:bg-cyan-300 text-slate-950 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Resume Now
                </button>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-200 inline-flex items-center gap-1.5">
                  <FileUp className="w-3.5 h-3.5 text-emerald-400" />
                  Preserved Uploads ({uploads.length})
                </h3>
                <span className="text-[10px] text-slate-400">Stored safely in IndexedDB</span>
              </div>

              {uploads.length === 0 ? (
                <p className="text-xs text-slate-400 rounded-xl border border-dashed border-slate-800 p-3 text-center">
                  Any file you pick in Library, Visual Lab, or Theme Studio is automatically backed
                  up here against page refreshes.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {uploads.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{item.name}</p>
                        <p className="text-[10px] text-slate-400 tabular-nums">
                          {formatBytesCompact(item.size)} · {item.label} ·{' '}
                          {formatRelativeTime(item.savedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToTab(item.tab, item.subTab);
                            setVaultOpen(false);
                          }}
                          className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30"
                        >
                          Open Tab
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSavedUpload(item)}
                          aria-label={`Download ${item.name}`}
                          className="p-1.5 rounded-lg text-slate-300 hover:text-white bg-slate-800"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteSavedUpload(item.id)}
                          aria-label={`Remove ${item.name}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-200">
                  Auto-Saved Typed Fields ({drafts.length})
                </h3>
                {drafts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearAllTypedDrafts();
                      setDrafts([]);
                    }}
                    className="text-[11px] text-rose-400 hover:underline"
                  >
                    Clear Drafts
                  </button>
                )}
              </div>

              {drafts.length === 0 ? (
                <p className="text-xs text-slate-400 rounded-xl border border-dashed border-slate-800 p-3 text-center">
                  Start typing in any note, sprint, code, or chat field — it auto-saves locally on
                  every keystroke.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {drafts.slice(0, 8).map((d) => (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => {
                        onJumpToTab(d.tab);
                        setVaultOpen(false);
                      }}
                      className="w-full text-left rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 px-3 py-2 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-cyan-300 truncate">
                          {d.label} ({d.tab})
                        </p>
                        <p className="text-xs text-slate-300 truncate">{d.value}</p>
                      </div>
                      <span className="text-[10px] text-slate-500 whitespace-nowrap shrink-0">
                        {formatRelativeTime(d.updatedAt)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5" />
                {lowDataActive ? '2G Lite Mode Active' : 'Offline Cache & Security Active'}
              </span>
              <button
                type="button"
                onClick={toggleManualLowData}
                className="text-cyan-300 hover:underline font-semibold"
              >
                {manualLowData ? 'Disable 2G Lite Mode' : 'Force 2G Lite Mode'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
