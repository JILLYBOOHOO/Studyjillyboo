import { useEffect, useState } from 'react';
import {
  Compass,
  Palette,
  Plug,
  Settings,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ClassworkItem,
  Course,
  LearnerStyle,
  LectureAnalysis,
  MeetingRecord,
  ModuleGuide,
  SmartNoteCard,
  StudySetRecord,
} from '../types';
import { useAccessibility } from './AccessibilityContext';
import { IntegrationsHubView } from './IntegrationsHubView';

interface AppSettingsModalProps {
  isOpen: boolean;
  initialTab?: 'general' | 'integrations';
  onClose: () => void;
  powerToolsEnabled: boolean;
  onTogglePowerTools: (enabled: boolean) => void;
  preferredVibe: LearnerStyle;
  onChangePreferredVibe: (vibe: LearnerStyle) => void;
  onOpenThemeStudio: () => void;
  onReplayFirstWin: () => void;
  onReplaySpotlightTour: () => void;
  courses: Course[];
  tasks: ClassworkItem[];
  lectures: LectureAnalysis[];
  modules: ModuleGuide[];
  notes: SmartNoteCard[];
  meetings: MeetingRecord[];
  studySets: StudySetRecord[];
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
}

export function AppSettingsModal({
  isOpen,
  initialTab = 'general',
  onClose,
  powerToolsEnabled,
  onTogglePowerTools,
  preferredVibe,
  onChangePreferredVibe,
  onOpenThemeStudio,
  onReplayFirstWin,
  onReplaySpotlightTour,
  courses,
  tasks,
  lectures,
  modules,
  notes,
  meetings,
  studySets,
  onSaveSmartNote,
}: AppSettingsModalProps) {
  const { applyAccessibilityProfile, announce } = useAccessibility();
  const [tab, setTab] = useState<'general' | 'integrations'>(initialTab);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
              <Settings className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            </span>
            <div>
              <h2 id="app-settings-title" className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Workspace Settings &amp; Integrations
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Personalize complexity, accessibility presets, theme appearance, and connected apps
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setTab('general')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  tab === 'general'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                General &amp; Modes
              </button>
              <button
                type="button"
                onClick={() => setTab('integrations')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  tab === 'integrations'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Plug className="w-3.5 h-3.5" />
                Integrations Hub
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Settings"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {tab === 'general' ? (
            <div className="space-y-6">
              {/* Simple Mode vs Power Tools */}
              <section className="rounded-2xl border border-cyan-500/35 bg-cyan-50/40 dark:bg-cyan-500/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Workspace Mode: {powerToolsEnabled ? 'Power Tools Unlocked' : 'Calm Simple Mode'}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                    Simple Mode keeps Home, Study, Library, and Schedule clean for everyday studying. Turn on
                    Power Tools to reveal GitHub Repo Analyzer, Chrome Web Clipper, Live Classmate Duels, GLB AR
                    export, and the full Feature Constellation Map.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={powerToolsEnabled}
                  onClick={() => {
                    const next = !powerToolsEnabled;
                    onTogglePowerTools(next);
                    announce(
                      next
                        ? 'Power Tools unlocked across Study, Library, and Home.'
                        : 'Switched back to Calm Simple Mode.',
                    );
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors shrink-0 ${
                    powerToolsEnabled
                      ? 'bg-cyan-600 text-white hover:bg-cyan-700'
                      : 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:opacity-90'
                  }`}
                >
                  {powerToolsEnabled ? 'Power Tools: ON' : 'Unlock Power Tools'}
                </button>
              </section>

              {/* Learning Vibe Selector */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Default Learning Vibe
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'visual', label: 'Visual & 3D' },
                      { id: 'auditory', label: 'Audio Stories' },
                      { id: 'hands_on', label: 'Hands-On Labs' },
                      { id: 'reading', label: 'Fast Drills & Notes' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChangePreferredVibe(item.id)}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                        preferredVibe === item.id
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* 1-Click Accessibility Profiles */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  1-Click Accessibility Profiles
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => applyAccessibilityProfile('easy_read')}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-500 text-left space-y-1 transition-colors"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Easy-Read / Dyslexia</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Lexend Clear font, extra letter spacing, and calm reduced motion
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyAccessibilityProfile('hands_free')}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-500 text-left space-y-1 transition-colors"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Hands-Free Voice</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Turns on Voice Navigation commands and TalkBack screen readout
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyAccessibilityProfile('high_visibility')}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-500 text-left space-y-1 transition-colors"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white">High Visibility (125%)</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Boosts text size to 125% with WCAG high-contrast outlines
                    </p>
                  </button>
                </div>
              </section>

              {/* Appearance & Onboarding Replay */}
              <section className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenThemeStudio();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-slate-800 dark:text-slate-100"
                >
                  <Palette className="w-3.5 h-3.5 text-cyan-500" />
                  Open Theme &amp; WCAG Studio
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onReplayFirstWin();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-slate-800 dark:text-slate-100"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Replay 3-Step Quick Start
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onReplaySpotlightTour();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-slate-800 dark:text-slate-100"
                >
                  <Compass className="w-3.5 h-3.5 text-emerald-500" />
                  Classic Spotlight Walkthrough
                </button>
              </section>
            </div>
          ) : (
            <IntegrationsHubView
              courses={courses}
              tasks={tasks}
              lectures={lectures}
              modules={modules}
              notes={notes}
              meetings={meetings}
              studySets={studySets}
              onSaveSmartNote={onSaveSmartNote}
            />
          )}
        </div>
      </div>
    </div>
  );
}
