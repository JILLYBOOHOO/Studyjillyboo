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
  Navigation,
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
import { PomodoroRewardWidget } from './PomodoroRewardWidget';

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
  onCompleteFocusSprint?: (minutes: number) => void;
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
  onCompleteFocusSprint,
}: AccessibilityBarProps) {
  const {
    talkBackEnabled,
    setTalkBackEnabled,
    highContrast,
    setHighContrast,
    largeText,
    textScale,
    setTextScale,
    dyslexiaFriendly,
    setDyslexiaFriendly,
    simplifiedFocusMode,
    setSimplifiedFocusMode,
    reducedMotion,
    setReducedMotion,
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
    voiceNavSupported,
    voiceNavEnabled,
    setVoiceNavEnabled,
    voiceDictationActive,
    triggerVoiceInputForFocused,
    voiceTranscript,
    lastVoiceCommandFeedback,
    applyAccessibilityProfile,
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

  const activeA11yCount = [
    talkBackEnabled,
    highContrast,
    largeText || Math.abs(textScale - 1) > 0.01,
    dyslexiaFriendly,
    simplifiedFocusMode,
    reducedMotion,
    voiceNavEnabled,
    isSpeaking,
  ].filter(Boolean).length;

  return (
    <>
      <section
        aria-label="Compact Quick Tools, Theme Studio, Voice Navigation, Guided Tour, and Accessibility Bar"
        className={`hidden md:block border-b transition-colors relative z-20 ${
          colorMode === 'dark'
            ? 'bg-slate-950/92 text-slate-100 border-amber-500/20'
            : 'bg-[#F5EFE1]/95 text-stone-800 border-[#E5DAC1]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 text-xs">
          {/* Left Compact Cluster: Mode, Theme Studio, Guided Tour, Voice Nav */}
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <Tooltip
              placement="bottom"
              title="Color Theme (Alt+D)"
              content="Switch instantly between dark mode and crisp Warm Ivory daylight mode."
            >
              <button
                type="button"
                onClick={toggleColorMode}
                aria-pressed={colorMode === 'dark'}
                aria-label={`Switch to ${colorMode === 'dark' ? 'Light' : 'Dark'} mode (Alt+D)`}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium transition-colors border whitespace-nowrap shrink-0 ${
                  colorMode === 'dark'
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/40 hover:bg-amber-500/30'
                    : 'bg-white/90 text-stone-800 border-[#DDD0B3] hover:bg-amber-50'
                }`}
              >
                {colorMode === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-amber-700" />}
                <span>{colorMode === 'dark' ? 'Dark' : 'Ivory'}</span>
              </button>
            </Tooltip>

            <Tooltip
              placement="bottom"
              title="Theme & WCAG Studio"
              content="Firefox Color-style builder with live WCAG contrast checker, wallpapers, custom colors, and accessible fonts."
            >
              <button
                type="button"
                data-tour="theme-studio-btn"
                onClick={() => setThemeEditorOpen(!themeEditorOpen)}
                aria-pressed={themeEditorOpen}
                aria-label="Open Theme and WCAG Color Studio"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium transition-colors border whitespace-nowrap shrink-0 ${
                  themeEditorOpen
                    ? 'bg-amber-600 text-white border-amber-700'
                    : colorMode === 'dark'
                      ? 'bg-amber-500/15 text-amber-200 border-amber-400/35 hover:border-amber-300/70'
                      : 'bg-white/90 text-stone-800 border-[#DDD0B3] hover:border-amber-600/60'
                }`}
              >
                <AppIcon slot="theme" className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
                <span>Theme</span>
              </button>
            </Tooltip>

            {onStartTour && (
              <Tooltip
                placement="bottom"
                title="Interactive Guided Tour"
                content="Take a step-by-step walkthrough highlighting every tool, voice control, and accessibility option."
              >
                <button
                  type="button"
                  onClick={onStartTour}
                  aria-label="Start interactive guided user tour"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    colorMode === 'dark'
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40 hover:bg-emerald-500/30'
                      : 'bg-white/90 text-emerald-800 border-[#DDD0B3] hover:bg-emerald-50'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Tour</span>
                </button>
              </Tooltip>
            )}

            <Tooltip
              placement="bottom"
              title="Hands-Free Voice Navigation (Alt+N)"
              content="Navigate pages, switch dark/light mode, adjust text size, scroll, or dictate into any text box by speaking."
            >
              <button
                type="button"
                data-tour="voice-nav-btn"
                onClick={() => setVoiceNavEnabled(!voiceNavEnabled)}
                aria-pressed={voiceNavEnabled}
                aria-label={
                  voiceNavEnabled
                    ? 'Turn off hands-free voice navigation (Alt+N)'
                    : 'Turn on hands-free voice navigation (Alt+N)'
                }
                disabled={!voiceNavSupported}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                  voiceNavEnabled
                    ? 'bg-emerald-600 text-white border-emerald-700'
                    : colorMode === 'dark'
                      ? 'bg-slate-800/90 text-slate-200 border-slate-700 hover:bg-slate-700'
                      : 'bg-white/90 text-stone-700 border-[#DDD0B3] hover:bg-stone-100'
                }`}
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{voiceNavEnabled ? 'Voice Nav: On' : 'Voice Nav'}</span>
              </button>
            </Tooltip>
          </div>

          {/* Right Compact Cluster: Offline/2G + Resume + Install PWA + Voice Note + Accessibility Tools */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {onResumeCheckpoint && onJumpToTab && (
              <NetworkAndResumeControls
                checkpoint={checkpoint}
                onResumeCheckpoint={onResumeCheckpoint}
                onJumpToTab={onJumpToTab}
              />
            )}

            {onJumpToTab && (
              <PomodoroRewardWidget
                onJumpToShorts={() => onJumpToTab('tutor', 'shorts')}
                onCompleteSprint={onCompleteFocusSprint}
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
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
                    recording
                      ? 'bg-red-600 text-white hover:bg-red-500'
                      : 'bg-stone-900 text-[#FAF7F0] hover:bg-stone-800 dark:bg-amber-500 dark:text-stone-950'
                  }`}
                >
                  {transcribing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : recording ? (
                    <Square className="w-3 h-3 fill-current" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                  <span>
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
                title="Accessibility, Text Size & Voice Tools"
                content="Adjustable text size, TalkBack reader, Read Page aloud, Voice Input, High Contrast, Easy-Read, Switch Focus & Shortcuts."
              >
                <button
                  type="button"
                  data-tour="a11y-tools-btn"
                  onClick={() => setToolsMenuOpen((v) => !v)}
                  aria-expanded={toolsMenuOpen}
                  aria-label="Open Accessibility, Text Size, and Voice Tools menu"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    toolsMenuOpen || activeA11yCount > 0
                      ? 'bg-amber-100 text-stone-900 border-amber-500/60 dark:bg-slate-800 dark:text-amber-200 dark:border-amber-400/50'
                      : colorMode === 'dark'
                        ? 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                        : 'bg-white/90 text-stone-800 border-[#DDD0B3] hover:bg-stone-100'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Tools</span>
                  {activeA11yCount > 0 && (
                    <span className="ml-0.5 text-[10px] font-mono text-amber-800 dark:text-amber-300 tabular-nums">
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
                  role="dialog"
                  aria-label="Accessibility, Text Scaling, and Voice Input Controls"
                  className="fixed sm:absolute right-2 sm:right-0 left-2 sm:left-auto mt-2 sm:w-80 rounded-xl bg-slate-950/98 border border-cyan-500/40 shadow-2xl p-3.5 space-y-3 backdrop-blur-xl z-50 text-slate-100 max-h-[82vh] overflow-y-auto"
                >
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                      Accessibility &amp; Assistive Controls
                    </span>
                    <button
                      type="button"
                      onClick={() => setToolsMenuOpen(false)}
                      aria-label="Close accessibility tools menu"
                      className="p-1 rounded text-slate-400 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* 1-Click Accessibility Profiles */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      1-Click Quick Profiles
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyAccessibilityProfile('easy_read')}
                        className="px-2 py-2 rounded-lg text-[11px] font-semibold bg-slate-900 border border-slate-700 hover:border-cyan-400 text-slate-100 text-center"
                      >
                        Easy-Read
                      </button>
                      <button
                        type="button"
                        onClick={() => applyAccessibilityProfile('hands_free')}
                        className="px-2 py-2 rounded-lg text-[11px] font-semibold bg-slate-900 border border-slate-700 hover:border-cyan-400 text-slate-100 text-center"
                      >
                        Hands-Free
                      </button>
                      <button
                        type="button"
                        onClick={() => applyAccessibilityProfile('high_visibility')}
                        className="px-2 py-2 rounded-lg text-[11px] font-semibold bg-slate-900 border border-slate-700 hover:border-cyan-400 text-slate-100 text-center"
                      >
                        High Contrast+
                      </button>
                    </div>
                  </div>

                  {/* Adjustable Text Size Slider */}
                  <div className="space-y-1.5 p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-200 inline-flex items-center gap-1">
                        <TypeIcon className="w-3.5 h-3.5 text-cyan-400" />
                        Text Size ({Math.round(textScale * 100)}%)
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setTextScale(textScale - 0.05)}
                          aria-label="Decrease text size"
                          className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold"
                        >
                          A-
                        </button>
                        <button
                          type="button"
                          onClick={() => setTextScale(1)}
                          aria-label="Reset text size to default 100%"
                          className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px]"
                        >
                          100%
                        </button>
                        <button
                          type="button"
                          onClick={() => setTextScale(textScale + 0.05)}
                          aria-label="Increase text size"
                          className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold"
                        >
                          A+
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={85}
                      max={200}
                      step={5}
                      value={Math.round(textScale * 100)}
                      onChange={(e) => setTextScale(Number(e.target.value) / 100)}
                      aria-label="Text size percentage slider"
                      className="w-full accent-cyan-400"
                    />
                  </div>

                  {/* Voice, TalkBack & Dictation Controls */}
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

                    <button
                      type="button"
                      onClick={() => setVoiceNavEnabled(!voiceNavEnabled)}
                      aria-pressed={voiceNavEnabled}
                      disabled={!voiceNavSupported}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors disabled:opacity-50 ${
                        voiceNavEnabled
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Voice Nav: {voiceNavEnabled ? 'On' : 'Off'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        triggerVoiceInputForFocused();
                      }}
                      disabled={!voiceNavSupported}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors disabled:opacity-50 ${
                        voiceDictationActive
                          ? 'bg-rose-500 text-white'
                          : 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      {voiceDictationActive ? 'Listening...' : 'Voice Input'}
                    </button>
                  </div>

                  {/* Speech Speed */}
                  <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
                    <span className="text-slate-300">Read-Aloud Speed</span>
                    <select
                      aria-label="Speech playback rate"
                      value={speechRate}
                      onChange={(e) => setSpeechRate(Number(e.target.value))}
                      className="bg-slate-800 text-slate-100 border border-slate-700 rounded px-2 py-0.5 text-xs"
                    >
                      <option value={0.75}>0.75x Very Clear</option>
                      <option value={0.85}>0.85x Slow</option>
                      <option value={1}>1.0x Normal</option>
                      <option value={1.25}>1.25x Fast</option>
                      <option value={1.5}>1.5x Express</option>
                    </select>
                  </label>

                  {/* Display & Motor/Cognitive Toggles */}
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
                      High Contrast
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !dyslexiaFriendly;
                        setDyslexiaFriendly(next);
                        announce(
                          next
                            ? 'Easy-read dyslexia spacing enabled.'
                            : 'Standard text spacing restored.',
                        );
                      }}
                      aria-pressed={dyslexiaFriendly}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors ${
                        dyslexiaFriendly
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      <TypeIcon className="w-3.5 h-3.5" />
                      Easy-Read
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !simplifiedFocusMode;
                        setSimplifiedFocusMode(next);
                        announce(
                          next
                            ? 'Simple view and big assistive touch targets enabled.'
                            : 'Simple focus mode disabled.',
                        );
                      }}
                      aria-pressed={simplifiedFocusMode}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors ${
                        simplifiedFocusMode
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Simple Big UI
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !reducedMotion;
                        setReducedMotion(next);
                        announce(next ? 'Reduced motion enabled.' : 'Standard motion restored.');
                      }}
                      aria-pressed={reducedMotion}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors ${
                        reducedMotion
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Reduce Motion
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !sciFiMode;
                        setSciFiMode(next);
                        announce(next ? 'Sci-Fi visual FX enabled.' : 'Minimal clean UI enabled.');
                      }}
                      aria-pressed={sciFiMode}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors ${
                        sciFiMode
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Visual FX
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !customCursorEnabled;
                        setCustomCursorEnabled(next);
                        announce(
                          next ? 'Custom reticle cursor enabled.' : 'Standard OS cursor restored.',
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

        {/* Live Voice Navigation Transcript & Feedback Strip */}
        {voiceNavEnabled && (
          <div
            role="status"
            aria-live="polite"
            className="max-w-7xl mx-auto px-3 sm:px-6 pb-2 pt-0.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 font-semibold shrink-0">
                <Mic className="w-3 h-3" />
                Voice Nav Active
              </span>
              <span className="text-slate-200 truncate">
                {voiceTranscript
                  ? `Heard: "${voiceTranscript}"`
                  : lastVoiceCommandFeedback || 'Say "Open Library", "Dark mode", "Larger text", "Dictate ...", or "Read page"'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={triggerVoiceInputForFocused}
                className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 hover:bg-cyan-500/30 font-medium"
              >
                Dictate Field (Alt+M)
              </button>
              <button
                type="button"
                onClick={() => setVoiceNavEnabled(false)}
                className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 hover:text-white"
              >
                Stop Listening
              </button>
            </div>
          </div>
        )}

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
          onClick={(e) => {
            if (e.target === e.currentTarget) setShortcutsOpen(false);
          }}
        >
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <h2 id="wcag-shortcuts-title" className="text-base font-bold text-slate-900 dark:text-white">
                Keyboard Navigation, Voice Control &amp; TalkBack Guide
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
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs shrink-0">
                  Tab / Shift+Tab
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Switch top navigation tabs</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs shrink-0">
                  Alt + 1 .. 4
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Toggle Hands-Free Voice Navigation</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs shrink-0">
                  Alt + N
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Voice Input (Dictate into focused text box)</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs shrink-0">
                  Alt + M
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Increase / Decrease Text Size (85%–200%)</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs shrink-0">
                  Alt + + / -
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Switch Dark / Light Mode</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs shrink-0">
                  Alt + D
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Toggle TalkBack Focus Reader</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs shrink-0">
                  Alt + T
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Record Voice Note to Library</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs shrink-0">
                  Alt + V
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Toggle High Contrast Mode</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs shrink-0">
                  Alt + C
                </kbd>
              </li>
              <li className="flex justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span>Close Active Dialog / Stop Speech</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs shrink-0">
                  Escape
                </kbd>
              </li>
              <li className="flex justify-between gap-4">
                <span>Inspect 3D Modules / Step Through Tour</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded font-mono text-xs shrink-0">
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
