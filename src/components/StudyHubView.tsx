import {
  AlarmClock,
  AudioLines,
  BookOpen,
  Box,
  Camera,
  CheckCircle2,
  Compass,
  Dna,
  Flame,
  GitBranch,
  GraduationCap,
  Headphones,
  HelpCircle,
  Layers,
  MessageSquare,
  Network,
  Sparkles,
  Store,
  Users,
  Zap,
} from 'lucide-react';
import type { ComponentProps } from 'react';
import { type LabSection, VisualLabView } from './VisualLabView';
import { type TutorSubTab, TutorView } from './TutorView';

export type StudyPillar = 'shorts' | 'practice' | 'tutor' | 'lab' | 'maps';

interface StudyHubViewProps {
  pillar: StudyPillar;
  onChangePillar: (pillar: StudyPillar) => void;
  tutorSubTab: TutorSubTab;
  onChangeTutorSubTab: (subTab: TutorSubTab) => void;
  labSection: LabSection | null;
  onClearLabSection: () => void;
  labPrompt: string | null;
  onClearLabPrompt: () => void;
  powerToolsEnabled: boolean;
  onUnlockPowerTools: () => void;
  tutorProps: Omit<
    ComponentProps<typeof TutorView>,
    'activeSubTab' | 'onChangeSubTab' | 'hideSubTabBar' | 'onOpenVisualLab' | 'onOpenSimLabs'
  >;
  labProps: Omit<
    ComponentProps<typeof VisualLabView>,
    'initialSection' | 'onClearInitialSection' | 'initialPrompt' | 'onClearInitialPrompt' | 'powerToolsEnabled'
  >;
}

const PILLAR_ITEMS: Array<{ id: StudyPillar; label: string; icon: typeof Flame }> = [
  { id: 'shorts', label: 'Shorts', icon: Flame },
  { id: 'practice', label: 'Practice', icon: CheckCircle2 },
  { id: 'tutor', label: 'AI Tutor', icon: MessageSquare },
  { id: 'lab', label: '3D & Code Lab', icon: Box },
  { id: 'maps', label: 'Roadmaps & Maps', icon: Compass },
];

export function StudyHubView({
  pillar,
  onChangePillar,
  tutorSubTab,
  onChangeTutorSubTab,
  labSection,
  onClearLabSection,
  labPrompt,
  onClearLabPrompt,
  powerToolsEnabled,
  onUnlockPowerTools: _onUnlockPowerTools,
  tutorProps,
  labProps,
}: StudyHubViewProps) {
  const unmasteredMistakes = tutorProps.mistakes.filter((m) => !m.mastered).length;

  const practiceTabs: Array<{
    id: TutorSubTab;
    label: string;
    icon: typeof CheckCircle2;
  }> = [
    { id: 'quiz', label: 'Quizzes', icon: CheckCircle2 },
    { id: 'studysets', label: 'Flashcards & Sets', icon: Layers },
    {
      id: 'mistakes',
      label: `Mistake Vault (${unmasteredMistakes})`,
      icon: GitBranch,
    },
    { id: 'bossrush', label: '60s Boss Rush', icon: Zap },
    { id: 'examsos', label: 'Exam SOS', icon: AlarmClock },
    { id: 'duels', label: 'Study Buddies & Duels', icon: Users },
    { id: 'community_qna', label: 'Community Q&A', icon: HelpCircle },
  ];

  const tutorModeTabs: Array<{ id: TutorSubTab; label: string; icon: typeof MessageSquare }> = [
    { id: 'qa', label: 'AI Chat', icon: MessageSquare },
    { id: 'live', label: 'Live Voice', icon: AudioLines },
    { id: 'socratic', label: 'Socratic Coach', icon: Sparkles },
    { id: 'audio', label: `Audio Stories (${tutorProps.voiceSessions.length})`, icon: Headphones },
    { id: 'teachai', label: 'Teach AI', icon: GraduationCap },
    { id: 'camera', label: 'Camera Tutor', icon: Camera },
    { id: 'studio', label: 'NotebookLM Studio', icon: BookOpen },
  ];

  const mapTabs: Array<{
    id: TutorSubTab;
    label: string;
    icon: typeof Compass;
  }> = [
    { id: 'roadmap', label: `Roadmaps (${tutorProps.studyRoadmaps.length})`, icon: Compass },
    { id: 'kmap', label: 'Knowledge Map', icon: Network },
    { id: 'dna', label: 'Learning DNA', icon: Dna },
    { id: 'marketplace', label: 'Share Quizzes & Decks', icon: Store },
  ];

  const activeTutorSubTabForPillar = (): TutorSubTab => {
    if (pillar === 'shorts') return 'shorts';
    if (pillar === 'practice') {
      const valid = new Set([
        'quiz',
        'studysets',
        'mistakes',
        'bossrush',
        'examsos',
        'duels',
        'community_qna',
      ]);
      return valid.has(tutorSubTab) ? tutorSubTab : 'quiz';
    }
    if (pillar === 'tutor') {
      const valid = new Set(['qa', 'live', 'socratic', 'audio', 'teachai', 'camera', 'studio']);
      return valid.has(tutorSubTab) ? tutorSubTab : 'qa';
    }
    const valid = new Set(['roadmap', 'kmap', 'dna', 'marketplace']);
    return valid.has(tutorSubTab) ? tutorSubTab : 'roadmap';
  };

  const effectiveTutorTab = activeTutorSubTabForPillar();

  return (
    <div className="space-y-5">
      {/* Unified 5-Pillar Study Navigation */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/90 px-4 py-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Study Studio
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch effortlessly between Shorts, adaptive Practice, AI Tutor modes, 3D &amp; Code Labs, and Roadmaps
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Study modes"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            {PILLAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pillar === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    onChangePillar(item.id);
                    if (item.id === 'shorts') onChangeTutorSubTab('shorts');
                    if (
                      item.id === 'practice' &&
                      ![
                        'quiz',
                        'studysets',
                        'mistakes',
                        'bossrush',
                        'examsos',
                        'duels',
                        'community_qna',
                      ].includes(tutorSubTab)
                    ) {
                      onChangeTutorSubTab('quiz');
                    }
                    if (
                      item.id === 'tutor' &&
                      !['qa', 'live', 'socratic', 'audio', 'teachai', 'camera', 'studio'].includes(
                        tutorSubTab,
                      )
                    ) {
                      onChangeTutorSubTab('qa');
                    }
                    if (
                      item.id === 'maps' &&
                      !['roadmap', 'kmap', 'dna', 'marketplace'].includes(tutorSubTab)
                    ) {
                      onChangeTutorSubTab('roadmap');
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-cyan-500" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean Contextual Sub-Mode Strip per Pillar */}
        {pillar === 'practice' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            {practiceTabs.map((tab) => {
              const Icon = tab.icon;
              const active = effectiveTutorTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeTutorSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {pillar === 'tutor' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            {tutorModeTabs.map((tab) => {
              const Icon = tab.icon;
              const active = effectiveTutorTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeTutorSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {pillar === 'maps' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            {mapTabs.map((tab) => {
              const Icon = tab.icon;
              const active = effectiveTutorTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeTutorSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {pillar === 'lab' ? (
        <VisualLabView
          {...labProps}
          initialSection={labSection}
          onClearInitialSection={onClearLabSection}
          initialPrompt={labPrompt}
          onClearInitialPrompt={onClearLabPrompt}
          powerToolsEnabled={powerToolsEnabled}
        />
      ) : (
        <TutorView
          {...tutorProps}
          activeSubTab={effectiveTutorTab}
          onChangeSubTab={(next) => {
            onChangeTutorSubTab(next);
            if (next === 'shorts') onChangePillar('shorts');
            else if (
              ['quiz', 'studysets', 'mistakes', 'bossrush', 'examsos', 'duels', 'community_qna'].includes(
                next,
              )
            ) {
              onChangePillar('practice');
            } else if (['qa', 'live', 'socratic', 'audio', 'teachai', 'camera', 'studio'].includes(next)) {
              onChangePillar('tutor');
            } else if (['roadmap', 'kmap', 'dna', 'marketplace'].includes(next)) {
              onChangePillar('maps');
            }
          }}
          hideSubTabBar
          onOpenVisualLab={() => onChangePillar('lab')}
          onOpenSimLabs={() => {
            onChangePillar('lab');
          }}
        />
      )}
    </div>
  );
}
