import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAccessibility } from './AccessibilityContext';

export type TourTabId =
  | 'overview'
  | 'classwork'
  | 'library'
  | 'tutor'
  | 'studio'
  | 'meetings'
  | 'workspace';

export interface TourStep {
  id: string;
  title: string;
  description: string;
  tip: string;
  tab: TourTabId;
  subTab?: string;
  selector: string;
}

export const TOUR_STORAGE_KEY = 'studytrack_guided_tour_done_v1';

const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome-command',
    title: '1. Quick Search & Global Drop Anything',
    description:
      'Search any course or click + Drop Anything in the header to upload a PDF, video, audio, screenshot, or note into Shorts, Quizzes, or 3D in 1 click.',
    tip: 'Use the course selector beside the search bar to scope Home metrics to a single course.',
    tab: 'overview',
    selector: '[data-tour="overview-command"]',
  },
  {
    id: 'navigation',
    title: '2. Clean 4-Tab Navigation',
    description:
      'Everything lives in 4 clear destinations: Home, Study, Library, and Schedule — or press Alt+1 through Alt+4 on your keyboard.',
    tip: 'Need advanced dev tools like GitHub Analyzer or Webhooks? Open Settings (top right) to unlock Power Tools anytime.',
    tab: 'overview',
    selector: '[data-tour="primary-nav"]',
  },
  {
    id: 'voice-nav',
    title: '3. Hands-Free Voice Navigation & Dictation',
    description:
      'Turn on Voice Nav (Alt+N) to move across pages, toggle dark/light mode, resize text, or say "Dictate ..." into any text field.',
    tip: 'You can also press Alt+M anytime a text box is focused to dictate directly.',
    tab: 'overview',
    selector: '[data-tour="voice-nav-btn"]',
  },
  {
    id: 'a11y-tools',
    title: '4. 1-Click Accessibility Profiles & Tools',
    description:
      'Open Tools for instant Easy-Read, Hands-Free Voice, or High Contrast profiles, plus 85%–200% text sizing and TalkBack focus readout.',
    tip: 'Press Shift + ? anytime for all keyboard shortcuts.',
    tab: 'overview',
    selector: '[data-tour="a11y-tools-btn"]',
  },
  {
    id: 'theme-tools',
    title: '5. Firefox Color WCAG Theme Studio',
    description:
      'Pick Dark or Light mode, choose a clean high-legibility preset, or craft custom WCAG AA/AAA color palettes.',
    tip: 'Expand Optional Visual Labs & Fun FX inside Theme Studio for custom wallpapers and glass FX.',
    tab: 'overview',
    selector: '[data-tour="theme-studio-btn"]',
  },
  {
    id: 'study-hub',
    title: '6. Unified Study Studio (Shorts, Practice, AI Tutor & 3D Lab)',
    description:
      'Swipe bite-sized Study Shorts, drill quizzes until mastered, ask your AI Tutor by text or voice, or inspect 3D models & live code.',
    tip: 'All your decks and notes cache offline cleanly.',
    tab: 'tutor',
    subTab: 'shorts',
    selector: '[data-tour="main-workspace"]',
  },
  {
    id: 'schedule-hub',
    title: '7. Schedule, Classwork & Live Meetings',
    description:
      'Track deadlines, drag tasks onto your weekly Calendar with Gmail/Docs sync, and capture live transcripts during lectures.',
    tip: 'Replay this tour or the 3-step Quick Start anytime from Settings.',
    tab: 'meetings',
    selector: '[data-tour="main-workspace"]',
  },
];

interface GuidedTourOverlayProps {
  isOpen: boolean;
  onClose: (completed?: boolean) => void;
  onNavigateForTour: (tab: TourTabId, subTab?: string) => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function GuidedTourOverlay({
  isOpen,
  onClose,
  onNavigateForTour,
}: GuidedTourOverlayProps) {
  const { speak, stopSpeaking, talkBackEnabled } = useAccessibility();
  const [stepIndex, setStepIndex] = useState(0);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const dialogCardRef = useRef<HTMLDivElement | null>(null);

  const step = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];

  const measureTarget = useCallback(() => {
    if (!isOpen) return;
    const el = document.querySelector(step.selector) as HTMLElement | null;
    if (!el) {
      setTargetRect(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      setTargetRect(null);
      return;
    }
    const pad = 8;
    const clampedHeight = Math.min(rect.height, window.innerHeight * 0.52);
    setTargetRect({
      top: Math.max(8, rect.top - pad),
      left: Math.max(8, rect.left - pad),
      width: Math.min(window.innerWidth - 16, rect.width + pad * 2),
      height: Math.min(window.innerHeight - 16, clampedHeight + pad * 2),
    });
  }, [isOpen, step.selector]);

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
      if (talkBackEnabled) setAutoSpeak(true);
      window.setTimeout(() => dialogCardRef.current?.focus(), 80);
    }
  }, [isOpen, talkBackEnabled]);

  useEffect(() => {
    if (!isOpen) return;
    onNavigateForTour(step.tab, step.subTab);

    if (autoSpeak) {
      void speak(`${step.title}. ${step.description} Tip: ${step.tip}`);
    }

    const timer = window.setTimeout(() => {
      const el = document.querySelector(step.selector) as HTMLElement | null;
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }
      }
      window.setTimeout(measureTarget, 260);
    }, 120);

    return () => window.clearTimeout(timer);
  }, [isOpen, step, autoSpeak, onNavigateForTour, measureTarget, speak]);

  useEffect(() => {
    if (!isOpen) return;
    const onReflow = () => measureTarget();
    window.addEventListener('resize', onReflow);
    window.addEventListener('scroll', onReflow, true);
    return () => {
      window.removeEventListener('resize', onReflow);
      window.removeEventListener('scroll', onReflow, true);
    };
  }, [isOpen, measureTarget]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopSpeaking();
        onClose(false);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (stepIndex < TOUR_STEPS.length - 1) {
          setStepIndex((i) => i + 1);
        } else {
          stopSpeaking();
          onClose(true);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, stepIndex, onClose, stopSpeaking]);

  if (!isOpen) return null;

  const isLast = stepIndex === TOUR_STEPS.length - 1;
  const progressPct = Math.round(((stepIndex + 1) / TOUR_STEPS.length) * 100);

  const cardPositionStyle = (): React.CSSProperties => {
    if (!targetRect || window.innerWidth < 640) {
      return {
        position: 'fixed',
        left: '50%',
        bottom: '20px',
        transform: 'translateX(-50%)',
      };
    }

    const cardHeight = 270;
    const spaceBelow = window.innerHeight - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;
    const idealLeft = Math.max(
      16,
      Math.min(window.innerWidth - 400, targetRect.left + targetRect.width / 2 - 192),
    );

    if (spaceBelow >= cardHeight + 20) {
      return {
        position: 'fixed',
        top: targetRect.top + targetRect.height + 14,
        left: idealLeft,
      };
    }
    if (spaceAbove >= cardHeight + 20) {
      return {
        position: 'fixed',
        top: Math.max(16, targetRect.top - cardHeight - 14),
        left: idealLeft,
      };
    }
    return {
      position: 'fixed',
      left: '50%',
      bottom: '24px',
      transform: 'translateX(-50%)',
    };
  };

  const handleBackdropClose = () => {
    stopSpeaking();
    onClose(false);
  };

  const backdropClipPath = targetRect
    ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${targetRect.left}px ${targetRect.top}px, ${targetRect.left}px ${targetRect.top + targetRect.height}px, ${targetRect.left + targetRect.width}px ${targetRect.top + targetRect.height}px, ${targetRect.left + targetRect.width}px ${targetRect.top}px, ${targetRect.left}px ${targetRect.top}px)`
    : undefined;

  return (
    <div
      className="fixed inset-0 z-[100] pointer-events-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-tour-title"
    >
      <div
        style={{ clipPath: backdropClipPath }}
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-[3px] transition-all duration-300 pointer-events-auto"
        onClick={handleBackdropClose}
      />

      {targetRect && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow:
              '0 0 0 2px rgba(34,211,238,0.98), 0 0 28px rgba(34,211,238,0.55), inset 0 0 0 1px rgba(255,255,255,0.22)',
          }}
          className="rounded-xl pointer-events-none transition-all duration-300 z-[101]"
        />
      )}

      <div
        ref={dialogCardRef}
        tabIndex={-1}
        style={cardPositionStyle()}
        className="z-[102] pointer-events-auto w-[calc(100vw-24px)] max-w-sm rounded-2xl bg-slate-950/96 text-slate-100 border border-cyan-400/50 shadow-[0_24px_64px_rgba(2,6,23,0.85)] p-4 sm:p-5 space-y-3.5 backdrop-blur-xl focus:outline-none"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
            <Compass className="w-3.5 h-3.5" />
            <span>
              Guided Tour · Step {stepIndex + 1} of {TOUR_STEPS.length}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const next = !autoSpeak;
                setAutoSpeak(next);
                if (!next) stopSpeaking();
              }}
              aria-pressed={autoSpeak}
              aria-label={autoSpeak ? 'Turn off automatic voice reading' : 'Auto-read every step aloud'}
              className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors inline-flex items-center gap-1 ${
                autoSpeak
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:text-cyan-300'
              }`}
            >
              {autoSpeak ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
              {autoSpeak ? 'Auto Voice' : 'Voice'}
            </button>
            <button
              type="button"
              onClick={() => void speak(`${step.title}. ${step.description} Tip: ${step.tip}`)}
              aria-label="Read this tour step aloud"
              className="p-1.5 rounded-lg text-slate-300 hover:text-cyan-300 hover:bg-slate-800 transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onClose(false);
              }}
              aria-label="Close guided tour"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-amber-400 transition-all duration-300"
          />
        </div>

        <div className="space-y-2">
          <h3 id="guided-tour-title" className="text-base font-bold text-white tracking-tight">
            {step.title}
          </h3>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{step.description}</p>
          <p className="text-[11px] text-cyan-200/90 bg-cyan-500/10 border border-cyan-500/25 rounded-lg px-2.5 py-1.5 leading-snug">
            Tip: {step.tip}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1" aria-label="Jump to tour step">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Go to step ${idx + 1}: ${s.title}`}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-5 bg-cyan-400'
                    : idx < stepIndex
                      ? 'w-2 bg-cyan-600'
                      : 'w-1.5 bg-slate-700 hover:bg-slate-500'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {stepIndex > 0 ? (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  onClose(false);
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 rounded-lg transition-colors"
              >
                Skip
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  stopSpeaking();
                  onClose(true);
                } else {
                  setStepIndex((i) => i + 1);
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors"
            >
              {isLast ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Finish
                </>
              ) : (
                <>
                  Next
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
