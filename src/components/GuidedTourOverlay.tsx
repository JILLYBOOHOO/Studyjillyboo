import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Volume2,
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
    title: '1. Quick Search & Instant Jump',
    description:
      'Type any course code, assignment, or lecture right here to jump straight to it without hunting through menus.',
    tip: 'Use the course selector beside the search box to filter your Overview by a single class.',
    tab: 'overview',
    selector: '[data-tour="overview-command"]',
  },
  {
    id: 'hud-kpis',
    title: '2. Live 2×2 Status HUD Cards',
    description:
      'See urgent catch-up work, open backlog hours, study library count, and completion progress at a glance.',
    tip: 'Every card has an inline "+ Action" link at the bottom so you can act in a single tap.',
    tab: 'overview',
    selector: '[data-tour="overview-kpis"]',
  },
  {
    id: 'quick-actions',
    title: '3. Radial Quick Actions Wheel',
    description:
      'Your visual map of StudyTrack AI. Every major workspace tool orbits the glowing center "+ Add Task" button.',
    tip: 'Hover or tap any neon dial to jump straight to Schedule, Live Meetings, Study Sets, 3D Visual Lab, or Theme Studio.',
    tab: 'overview',
    selector: '[data-tour="quick-actions-hub"]',
  },
  {
    id: 'navigation',
    title: '4. Precision Navigation & Tooltips',
    description:
      'Desktop users have a clean top navigation bar with tooltips; mobile users get a thumb-friendly floating bottom dock.',
    tip: 'Look for small "?" icons next to headings anytime you want a plain-English reminder of what a panel does.',
    tab: 'overview',
    selector: '[data-tour="primary-nav"]',
  },
  {
    id: 'weekly-schedule',
    title: '5. Weekly Drag-and-Drop Schedule',
    description:
      'In Workspace → Schedule, drag your Firestore class deadlines directly onto hourly time slots and sync them with Google Calendar.',
    tip: 'You can also switch to Gmail, Calendar, or Google Docs right from the sub-tabs at the top.',
    tab: 'workspace',
    subTab: 'schedule',
    selector: '[data-tour="main-workspace"]',
  },
  {
    id: 'tutor-studysets',
    title: '6. Study Sets, Voice Typing & Smart Quiz',
    description:
      'Turn any typed, uploaded, or voice-dictated class notes into instant flashcards, spaced repetition drills, and mastery quizzes.',
    tip: 'Try "Live Voice Typing" during lectures to turn spoken explanations into structured study notes.',
    tab: 'tutor',
    subTab: 'studysets',
    selector: '[data-tour="main-workspace"]',
  },
  {
    id: 'live-meetings',
    title: '7. Live Meeting Assistant & Slide Carousel',
    description:
      'Join Google Meet, Zoom, Teams, or Webex sessions to capture live transcripts, teacher chat code, and a slide screenshot carousel.',
    tip: 'Ask "What did they just say?" during class to get instant visual explanations.',
    tab: 'meetings',
    selector: '[data-tour="main-workspace"]',
  },
  {
    id: 'visual-lab',
    title: '8. Visual Lab & Explodable 3D Twin',
    description:
      'Built for visual learners: upload any PDF or note to generate interactive 3D models you can explode apart, mind maps, and study posters.',
    tip: 'Click any 3D component inside the model to hear or read how it works.',
    tab: 'studio',
    selector: '[data-tour="main-workspace"]',
  },
  {
    id: 'theme-tools',
    title: '9. Theme Studio & Accessibility Tools',
    description:
      'Customize neon accents, gradients, glassmorphism, custom image or video backdrops, TalkBack voice reader, and keyboard shortcuts here.',
    tip: 'Click "Tour" in this top bar anytime you want to replay this walkthrough.',
    tab: 'overview',
    selector: '[data-tour="theme-studio-btn"]',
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
  const { speak, stopSpeaking } = useAccessibility();
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);

  const step = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];

  const measureTarget = useCallback(() => {
    if (!isOpen) return;
    const el = document.querySelector(step.selector) as HTMLElement | null;
    if (!el) {
      setTargetRect(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    // Ignore hidden elements (e.g. desktop nav hidden on mobile)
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

  // Reset to step 0 when freshly opened
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  // Navigate to step's tab & scroll target into view
  useEffect(() => {
    if (!isOpen) return;
    onNavigateForTour(step.tab, step.subTab);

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
  }, [isOpen, step.tab, step.subTab, step.selector, onNavigateForTour, measureTarget]);

  // Re-measure on resize/scroll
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

  // Keyboard navigation inside tour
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

  // Position floating card smartly below or above spotlight, or bottom-centered on small screens
  const cardPositionStyle = (): React.CSSProperties => {
    if (!targetRect || window.innerWidth < 640) {
      return {
        position: 'fixed',
        left: '50%',
        bottom: '20px',
        transform: 'translateX(-50%)',
      };
    }

    const cardHeight = 250;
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

  return (
    <div
      className="fixed inset-0 z-[100]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-tour-title"
    >
      {/* Dimmed Backdrop (click outside to close) */}
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-[2px] transition-opacity"
        onClick={() => {
          stopSpeaking();
          onClose(false);
        }}
      />

      {/* Glowing Spotlight Frame around target element */}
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
              '0 0 0 2px rgba(34,211,238,0.95), 0 0 28px rgba(34,211,238,0.55), 0 0 0 9999px rgba(2,6,23,0.42)',
          }}
          className="rounded-2xl pointer-events-none transition-all duration-300 z-[101]"
        />
      )}

      {/* Floating Tour Card */}
      <div
        style={cardPositionStyle()}
        className="z-[102] w-[calc(100vw-24px)] max-w-sm rounded-2xl bg-slate-950/96 text-slate-100 border border-cyan-400/50 shadow-[0_24px_64px_rgba(2,6,23,0.85)] p-4 sm:p-5 space-y-3.5 backdrop-blur-xl"
      >
        {/* Top Row: Step Counter + Read Aloud + Close */}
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

        {/* Slim Progress Bar */}
        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-amber-400 transition-all duration-300"
          />
        </div>

        {/* Step Content */}
        <div className="space-y-2">
          <h3 id="guided-tour-title" className="text-base font-bold text-white tracking-tight">
            {step.title}
          </h3>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{step.description}</p>
          <p className="text-[11px] text-cyan-200/90 bg-cyan-500/10 border border-cyan-500/25 rounded-lg px-2.5 py-1.5 leading-snug">
            Tip: {step.tip}
          </p>
        </div>

        {/* Step Dots + Controls */}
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
