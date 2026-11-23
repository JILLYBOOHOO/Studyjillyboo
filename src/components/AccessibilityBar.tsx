import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Compass,
  Contrast,
  Keyboard,
  Loader2,
  Mic,
  Moon,
  MousePointer2,
  Puzzle,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Type as TypeIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Course, SmartNoteCard } from '../types';
import { AppIcon } from '../lib/customIcons';
import type { SessionCheckpoint } from '../lib/draftPersistence';
import { useAccessibility } from './AccessibilityContext';
import { Tooltip } from './InfoTooltip';
import { NetworkAndResumeControls } from './PWAInstallAndStatus';

interface AccessibilityBarProps {
  courses: Course[];
  activeTabLabel: string;
  checkpoint?: SessionCheckpoint | null;
  onResumeCheckpoint?: (cp: SessionCheckpoint) => void;
  onJumpToTab?: (tab: string, subTab?: string) => void;
  onSaveVoiceNote?: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onOpenLibraryNotes?: () => void;
  onOpenExtensionHub?: () => void;
  onStartTour?: () => void;
}

export function AccessibilityBar({
  courses,
  activeTabLabel,
  checkpoint = null,
  onResumeCheckpoint,
  onJumpToTab,
  onSaveVoiceNote,
  onOpenLibraryNotes,
  onOpenExtensionHub,
  onStartTour,
}: AccessibilityBarProps) {
  const {
    talkBackEnabled,
    setTalkBackEnabled,
    highContrast,
    setHighContrast,
    largeText,
    setLargeText,
    colorMode,
    toggleColorMode,
    sciFiMode,
    setSciFiMode,
    customCursorEnabled,
    setCustomCursorEnabled,
    themeEditorOpen,
    setThemeEditorOpen,
    speechRate,
    setSpeechRate,
    isSpeaking,
    ttsLoading,
    liveAnnouncement,
    announce,
    speak,
    stopSpeaking,
    shortcutsOpen,
    setShortcutsOpen,
  } = useAccessibility();

  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [voiceNoteStatus, setVoiceNoteStatus] = useState<string | null>(null);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);

  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);

  const stopTracks = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
  };

  useEffect(() => {
    return () => {
      stopTracks();
    };
  }, []);

  useEffect(() => {
    if (!toolsMenuOpen) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setToolsMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setToolsMenuOpen(false);
    };
    window.addEventListener('mousedown', onOutsideClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onOutsideClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, [toolsMenuOpen]);

  const handleToggleVoiceNote = async () => {
    if (!onSaveVoiceNote) return;

    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    setVoiceNoteStatus(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new Error('Microphone recording is not supported in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      elapsedRef.current = 0;
      setElapsedSeconds(0);

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stopTracks();
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size === 0) {
          setVoiceNoteStatus('No audio captured.');
          return;
        }

        setTranscribing(true);
        announce('Transcribing your voice note into a Smart Note.', false);
        try {
          const formData = new FormData();
          formData.append('audio', blob, 'quick_voice_note.webm');
          formData.append('courseCode', 'AUTO');
          formData.append('durationSeconds', String(elapsedRef.current));
          formData.append(
            'courses',
            JSON.stringify(courses.map((c) => ({ code: c.code, title: c.title }))),
          );

          const resp = await fetch('/api/voice-memo/transcribe', {
            method: 'POST',
            body: formData,
          });
          const data = (await resp.json()) as {
            error?: string;
            smartCard?: Omit<SmartNoteCard, 'id' | 'createdAt'>;
          };
          if (!resp.ok || !data.smartCard) {
            throw new Error(data.error || 'Could not transcribe voice note.');
          }

          await onSaveVoiceNote(data.smartCard);
          const msg = `Saved voice note "${data.smartCard.title}" to Library Smart Notes.`;
          setVoiceNoteStatus(msg);
          announce(msg, talkBackEnabled);
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : 'Voice-to-note failed.';
          setVoiceNoteStatus(errMsg);
          announce(errMsg, talkBackEnabled);
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start(250);
      setRecording(true);
      announce('Voice-to-note recording started. Speak your note, then press Stop.', talkBackEnabled);

      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSeconds(elapsedRef.current);
      }, 1000);
    } catch (err) {
      stopTracks();
      const errMsg = err instanceof Error ? err.message : 'Could not access microphone.';
      setVoiceNoteStatus(errMsg);
      announce(errMsg, talkBackEnabled);
    }
  };

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        void handleToggleVoiceNote();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  });

  const handleReadCurrentView = () => {
    const mainEl = document.getElementById('main-content');
    const headings = Array.from(mainEl?.querySelectorAll('h1, h2') || [])
      .map((h) => h.textContent?.trim())
      .filter(Boolean)
      .slice(0, 4);
    const summaryText = `You are in ${activeTabLabel}. Visible sections: ${headings.join(', ') || 'Workspace content'}. Use Tab to move through controls, or press Shift and Question Mark for keyboard shortcuts.`;
    void speak(summaryText, { hd: true });
  };

  const activeA11yCount = [talkBackEnabled, highContrast, largeText, isSpeaking].filter(Boolean).length;

  return (
    <>
      <section
        aria-label="Compact Quick Tools, Theme Studio, Guided Tour, and Accessibility Bar"
        className={`border-b transition-colors relative z-20 ${
          colorMode === 'dark'
            ? 'bg-slate-950/92 text-slate-100 border-cyan-500/20'
            : 'bg-slate-900 text-slate-100 border-slate-800'
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 flex items-center justify-between gap-2 text-xs">
          {/* Left Compact Cluster: Mode, Theme Studio, Guided Tour */}
          <div className="flex items-center gap-1.5 min-w-0">
            <Tooltip
              placement="bottom"
              title="Color Theme (Alt+D)"
              content="Switch instantly between dark cyber HUD mode and crisp daylight mode."
            >
              <button
                type="button"
                onClick={toggleColorMode}
                aria-pressed={colorMode === 'dark'}
                aria-label={`Switch to ${colorMode === 'dark' ? 'Light' : 'Dark'} mode (Alt+D)`}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium transition-colors border whitespace-nowrap shrink-0 ${
                  colorMode === 'dark'
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40 hover:bg-cyan-500/30'
                    : 'bg-amber-400 text-slate-950 border-amber-300 hover:bg-amber-300'
                }`}
              >
                {colorMode === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{colorMode === 'dark' ? 'Dark' : 'Light'}</span>
              </button>
            </Tooltip>

            <Tooltip
              placement="bottom"
              title="Theme Studio"
              content="Customize neon colors, gradients, glassmorphism, neomorphism, or background images & videos."
            >
              <button
                type="button"
                data-tour="theme-studio-btn"
                onClick={() => setThemeEditorOpen(!themeEditorOpen)}
                aria-pressed={themeEditorOpen}
                aria-label="Open Theme and Backdrop Studio"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors border whitespace-nowrap shrink-0 ${
                  themeEditorOpen
                    ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                    : 'bg-gradient-to-r from-cyan-500/20 via-indigo-500/20 to-amber-500/20 text-cyan-100 border-cyan-400/40 hover:border-amber-300/70'
                }`}
              >
                <AppIcon slot="theme" className="w-3.5 h-3.5" />
                <span>Theme</span>
              </button>
            </Tooltip>

            {onStartTour && (
              <Tooltip
                placement="bottom"
                title="Interactive Guided Tour"
                content="Take a step-by-step interactive walkthrough that highlights every major tool in the app."
              >
                <button
                  type="button"
                  onClick={onStartTour}
                  aria-label="Start interactive guided user tour"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 hover:bg-emerald-500/30 transition-colors whitespace-nowrap shrink-0"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Tour</span>
                </button>
              </Tooltip>
            )}
          </div>

          {/* Right Compact Cluster: Offline/2G + Resume + Install PWA + Voice Note + Tools */}
          <div className="flex items-center gap-1.5 shrink-0">
            {onResumeCheckpoint && onJumpToTab && (
              <NetworkAndResumeControls
                checkpoint={checkpoint}
                onResumeCheckpoint={onResumeCheckpoint}
                onJumpToTab={onJumpToTab}
              />
            )}

            {onSaveVoiceNote && (
              <Tooltip
                placement="bottom"
                title="Quick Voice-to-Note (Alt+V)"
                content="Record a spoken idea or reminder and save it automatically as a structured Smart Note."
              >
                <button
                  type="button"
                  onClick={() => void handleToggleVoiceNote()}
                  disabled={transcribing}
                  aria-pressed={recording}
                  aria-label="Record a voice note directly into Smart Notes (Alt+V)"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
                    recording
                      ? 'bg-red-600 text-white hover:bg-red-500'
                      : 'bg-blue-600 text-white hover:bg-blue-500'
                  }`}
                >
                  {transcribing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : recording ? (
                    <Square className="w-3 h-3 fill-current" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden xs:inline sm:inline">
                    {transcribing
                      ? 'Saving...'
                      : recording
                        ? `${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, '0')}`
                        : 'Voice Note'}
                  </span>
                </button>
              </Tooltip>
            )}

            {/* Collapsible Accessibility & Extra Tools Menu */}
            <div ref={toolsMenuRef} className="relative">
              <Tooltip
                placement="bottom"
                title="Accessibility & Extra Tools"
                content="TalkBack reader, Read Page aloud, High Contrast, Text Size, Sci-Fi FX, Cursor, Chrome Extension & Shortcuts."
              >
                <button
                  type="button"
                  onClick={() => setToolsMenuOpen((v) => !v)}
                  aria-expanded={toolsMenuOpen}
                  aria-label="Open Accessibility and Extra Tools menu"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    toolsMenuOpen || activeA11yCount > 0
                      ? 'bg-slate-800 text-cyan-200 border-cyan-400/50'
                      : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Tools</span>
                  {activeA11yCount > 0 && (
                    <span className="ml-0.5 text-[10px] font-mono text-cyan-300 tabular-nums">
                      ({activeA11yCount})
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${toolsMenuOpen ? 'rotate-180' : ''}`}
                  />
                </button>
              </Tooltip>

              {toolsMenuOpen && (
                <div
                  role="menu"
                  aria-label="Accessibility and visual tools"
                  className="absolute right-0 mt-2 w-72 sm:w-80 rounded-xl bg-slate-950/96 border border-cyan-500/35 shadow-2xl p-3 space-y-2.5 backdrop-blur-xl z-50 text-slate-100"
                >
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                      Accessibility &amp; Visual FX
                    </span>
                    <button
                      type="button"
                      onClick={() => setToolsMenuOpen(false)}
                      aria-label="Close tools menu"
                      className="p-1 rounded text-slate-400 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Voice & Reading Controls */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTalkBackEnabled(!talkBackEnabled)}
                      aria-pressed={talkBackEnabled}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors ${
                        talkBackEnabled
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      {talkBackEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                      TalkBack: {talkBackEnabled ? 'On' : 'Off'}
                    </button>

                    <button
                      type="button"
                      onClick={isSpeaking ? stopSpeaking : handleReadCurrentView}
                      disabled={ttsLoading}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs bg-slate-800/90 text-slate-100 hover:bg-slate-700 disabled:opacity-60"
                    >
                      {ttsLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isSpeaking ? (
                        <Square className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                      {isSpeaking ? 'Stop Audio' : 'Read Page'}
                    </button>
                  </div>

                  {/* Speech Speed */}
                  <label className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
                    <span className="text-slate-300">Speech Speed</span>
                    <select
                      aria-label="Speech playback rate"
                      value={speechRate}
                      onChange={(e) => setSpeechRate(Number(e.target.value))}
                      className="bg-slate-800 text-slate-100 border border-slate-700 rounded px-2 py-0.5 text-xs"
                    >
                      <option value={0.85}>0.85x Slow</option>
                      <option value={1}>1.0x Normal</option>
                      <option value={1.25}>1.25x Fast</option>
                    </select>
                  </label>

                  {/* Display & Motion Toggles */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !highContrast;
                        setHighContrast(next);
                        announce(next ? 'High contrast mode enabled.' : 'High contrast mode disabled.');
                      }}
                      aria-pressed={highContrast}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors ${
                        highContrast
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      <Contrast className="w-3.5 h-3.5" />
                      Contrast
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !largeText;
                        setLargeText(next);
                        announce(next ? 'Large readable text enabled.' : 'Standard text size restored.');
                      }}
                      aria-pressed={largeText}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors ${
                        largeText
                          ? 'bg-blue-500 text-white'
                          : 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      <TypeIcon className="w-3.5 h-3.5" />
                      Large Text
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !sciFiMode;
                        setSciFiMode(next);
                        announce(next ? 'Sci-Fi GSAP visual mode enabled.' : 'Minimal mode enabled.');
                      }}
                      aria-pressed={sciFiMode}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors ${
                        sciFiMode
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Sci-Fi FX
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !customCursorEnabled;
                        setCustomCursorEnabled(next);
                        announce(
                          next ? 'Custom metallic gold cursor enabled.' : 'Standard OS cursor restored.',
                        );
                      }}
                      aria-pressed={customCursorEnabled}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors ${
                        customCursorEnabled
                          ? 'gold-foil-badge'
                          : 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      <MousePointer2 className="w-3.5 h-3.5" />
                      FX Cursor
                    </button>
                  </div>

                  {/* Utilities Footer */}
                  <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between gap-1.5">
                    {onOpenExtensionHub && (
                      <button
                        type="button"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          onOpenExtensionHub();
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium text-xs bg-slate-800 text-cyan-200 border border-cyan-500/30 hover:bg-slate-700"
                      >
                        <Puzzle className="w-3.5 h-3.5" />
                        Extension
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setShortcutsOpen(true);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium text-xs bg-slate-800 text-slate-100 hover:bg-slate-700"
                    >
                      <Keyboard className="w-3.5 h-3.5" />
                      Shortcuts (?)
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {(voiceNoteStatus || (talkBackEnabled && liveAnnouncement)) && (
          <div className="max-w-7xl mx-auto px-3 sm:px-6 pb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
            <span className="truncate">
              {voiceNoteStatus ? voiceNoteStatus : `TalkBack: ${liveAnnouncement}`}
            </span>
            {voiceNoteStatus && onOpenLibraryNotes && (
              <button
                type="button"
                onClick={onOpenLibraryNotes}
                className="underline text-cyan-300 hover:text-cyan-200 font-medium shrink-0"
              >
                Open Smart Notes
              </button>
            )}
          </div>
        )}
      </section>

      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wcag-shortcuts-title"
        >
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 id="wcag-shortcuts-title" className="text-base font-bold text-slate-900 dark:text-white">
                WCAG Keyboard Navigation, Theme &amp; TalkBack Guide
              </h2>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close keyboard shortcuts modal"
                className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Move across interactive buttons &amp; inputs</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs">
                  Tab / Shift+Tab
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Switch top navigation tabs</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs">
                  Alt + 1 .. 7
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Switch Dark / Light Mode</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs">
                  Alt + D
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Toggle TalkBack Focus Reader</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs">
                  Alt + T
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Start / Stop Voice-to-Note Recording</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs">
                  Alt + V
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Toggle High Contrast Mode</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs">
                  Alt + C
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Exit Code Editor / Stop Speech</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs">
                  Escape
                </kbd>
              </li>
              <li className="flex justify-between gap-4">
                <span>Inspect 3D Modules in Visual Lab</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs">
                  Arrow Left / Right
                </kbd>
              </li>
            </ul>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="px-4 py-2 text-sm font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
