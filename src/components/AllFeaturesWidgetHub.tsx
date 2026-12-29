import type { ReactNode } from 'react';
import {
  ArrowUpRight,
  BellRing,
  BookOpen,
  CalendarClock,
  Code2,
  Compass,
  FileText,
  Flame,
  GitBranch,
  GraduationCap,
  Headphones,
  HelpCircle,
  Layers,
  Mail,
  Mic,
  Navigation,
  Palette,
  Pin,
  Plug,
  Puzzle,
  Sparkles,
  Upload,
  Users,
  Video,
  Zap,
} from 'lucide-react';
import { AppIcon } from '../lib/customIcons';

export interface WidgetActionItem {
  id: string;
  label: string;
  hint: string;
  badge?: string;
  icon: ReactNode;
  onClick: () => void;
}

export interface FeatureWidgetGroup {
  id: string;
  title: string;
  tagline: string;
  accentClass: string;
  items: WidgetActionItem[];
}

interface AllFeaturesWidgetHubProps {
  counts: {
    urgent: number;
    openTasks: number;
    totalTasks: number;
    notes: number;
    files: number;
    meetings: number;
    studySets: number;
    roadmaps: number;
    mistakes: number;
    emails: number;
    hasGmailToken: boolean;
  };
  pinnedIds: string[];
  onTogglePin: (id: string) => void;
  onNavigate: (
    tab: 'classwork' | 'library' | 'tutor' | 'studio' | 'meetings' | 'workspace',
    subTab?:
      | 'schedule'
      | 'gmail'
      | 'calendar'
      | 'docs'
      | 'integrations'
      | 'shorts'
      | 'studysets'
      | 'audio'
      | 'roadmap'
      | 'qa'
      | 'live'
      | 'socratic'
      | 'quiz'
      | 'studio'
      | 'mistakes'
      | 'bossrush'
      | 'duels'
      | 'materials'
      | 'academy'
      | 'resources'
      | 'video'
      | 'snip'
      | 'notebook'
      | 'extension'
      | 'dna'
      | 'kmap'
      | 'teachai'
      | 'examsos'
      | 'camera'
      | 'marketplace'
      | 'community_qna'
      | 'simlabs',
  ) => void;
  onOpenThemeStudio: () => void;
  onOpenDeadlineModal: () => void;
  onOpenMiniCode: () => void;
  onToggleVoiceNav: () => void;
  voiceNavEnabled: boolean;
  textScalePct: number;
}

export function AllFeaturesWidgetHub({
  counts,
  pinnedIds,
  onTogglePin,
  onNavigate,
  onOpenThemeStudio,
  onOpenDeadlineModal,
  onOpenMiniCode,
  onToggleVoiceNav,
  voiceNavEnabled,
  textScalePct,
}: AllFeaturesWidgetHubProps) {
  const widgetGroups: FeatureWidgetGroup[] = [
    {
      id: 'maps-roadmaps',
      title: 'Maps & Visual Plans',
      tagline: 'Syllabus, Skill Tree & 3D',
      accentClass: 'text-cyan-700 dark:text-cyan-300 border-cyan-500/35 bg-cyan-500/10',
      items: [
        {
          id: 'mastery-roadmap',
          label: 'Syllabus & Topic Map',
          hint: 'Auto-build path',
          badge: `${counts.roadmaps} active`,
          icon: <Compass className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'roadmap'),
        },
        {
          id: 'mistake-skill-tree',
          label: 'Skill Tree & Error Vault',
          hint: 'Weakness map',
          badge: `${counts.mistakes} logged`,
          icon: <GitBranch className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'mistakes'),
        },
        {
          id: 'visual-3d',
          label: '3D Hologram & Anatomy',
          hint: 'Explode 3D parts',
          badge: '3D Twin',
          icon: <AppIcon slot="studio" className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('studio'),
        },
      ],
    },
    {
      id: 'learn-formats',
      title: 'Learn Your Style',
      tagline: 'Swipe, Listen or Quiz',
      accentClass: 'text-purple-700 dark:text-purple-300 border-purple-500/35 bg-purple-500/10',
      items: [
        {
          id: 'study-shorts-feed',
          label: 'Study Shorts & Bug Fix',
          hint: 'Fast swipe cards',
          badge: 'Feed',
          icon: <Flame className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'shorts'),
        },
        {
          id: 'audio-story-coach',
          label: 'Audio Story & Replay',
          hint: 'MC, Sports or Gossip',
          badge: 'Voice',
          icon: <Headphones className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'audio'),
        },
        {
          id: 'study-sets',
          label: 'Study Sets & Voice Type',
          hint: 'Cards & repetition',
          badge: `${counts.studySets} sets`,
          icon: <Layers className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'studysets'),
        },
        {
          id: 'smart-quiz',
          label: 'Smart Quiz & Coach',
          hint: 'Practice to 100%',
          badge: 'Quiz',
          icon: <GraduationCap className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'quiz'),
        },
      ],
    },
    {
      id: 'code-resources',
      title: 'Code & Dev Library',
      tagline: 'Live Preview & Docs',
      accentClass: 'text-amber-700 dark:text-amber-300 border-amber-500/35 bg-amber-500/10',
      items: [
        {
          id: 'mini-code',
          label: 'Live Code Sandbox',
          hint: 'HTML/CSS/JS/Python',
          badge: 'Run',
          icon: <Code2 className="w-3.5 h-3.5" />,
          onClick: onOpenMiniCode,
        },
        {
          id: 'code-explainer',
          label: 'CodePen Line-by-Line',
          hint: 'Commented preview',
          badge: 'Studio',
          icon: <Sparkles className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('studio'),
        },
        {
          id: 'dev-ai-resources',
          label: 'Databases & Scholarships',
          hint: 'PubMed, .gov grants & Dev',
          badge: 'Verified',
          icon: <BookOpen className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('library', 'resources'),
        },
      ],
    },
    {
      id: 'classes-files',
      title: 'Classes, PDFs & Notes',
      tagline: 'Upload Any Format',
      accentClass: 'text-rose-700 dark:text-rose-300 border-rose-500/35 bg-rose-500/10',
      items: [
        {
          id: 'meeting-bot',
          label: 'Live Class Meeting Bot',
          hint: 'Zoom, Meet, Teams',
          badge: `${counts.meetings} saved`,
          icon: <Video className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('meetings'),
        },
        {
          id: 'upload-library',
          label: 'PDF Annotation & Videos',
          hint: 'Highlight + sticky note',
          badge: `${counts.files} files`,
          icon: <Upload className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('library', 'materials'),
        },
        {
          id: 'notes-any-format',
          label: 'Smart Notes Vault',
          hint: 'Text, voice, image',
          badge: `${counts.notes} notes`,
          icon: <AppIcon slot="library" className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('library', 'notebook'),
        },
        {
          id: 'chrome-clipper',
          label: 'Chrome Web Clipper',
          hint: 'Save pages & code',
          badge: 'Clip',
          icon: <Puzzle className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('library', 'extension'),
        },
      ],
    },
    {
      id: 'calendar-apps',
      title: 'Schedule, Tasks & Sync',
      tagline: 'Calendar, Gmail & Apps',
      accentClass: 'text-sky-700 dark:text-sky-300 border-sky-500/35 bg-sky-500/10',
      items: [
        {
          id: 'classwork-tracker',
          label: 'Classwork Board',
          hint: 'Tasks & due dates',
          badge: `${counts.openTasks} open`,
          icon: <AppIcon slot="classwork" className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('classwork'),
        },
        {
          id: 'weekly-schedule',
          label: 'Weekly Drag Schedule',
          hint: 'Calendar time blocks',
          badge: 'Grid',
          icon: <CalendarClock className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('workspace', 'schedule'),
        },
        {
          id: 'deadline-reminder',
          label: '24h Due-Date Alert',
          hint: 'Day-before reminder',
          badge: `${counts.urgent} urgent`,
          icon: <BellRing className="w-3.5 h-3.5" />,
          onClick: onOpenDeadlineModal,
        },
        {
          id: 'gmail-sync',
          label: 'Gmail, Docs & AI Apps',
          hint: 'Notion, Quizlet, GPT',
          badge: counts.hasGmailToken ? `${counts.emails} mail` : 'Connect',
          icon: <Mail className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('workspace', 'gmail'),
        },
      ],
    },
    {
      id: 'games-custom',
      title: 'Challenges & Personalize',
      tagline: 'XP Games, Voice & Themes',
      accentClass: 'text-emerald-700 dark:text-emerald-300 border-emerald-500/35 bg-emerald-500/10',
      items: [
        {
          id: 'boss-rush-gauntlet',
          label: '60s Boss Rush',
          hint: 'Beat weak spots fast',
          badge: '60s',
          icon: <Zap className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'bossrush'),
        },
        {
          id: 'live-classmate-duels',
          label: 'Study Buddies & Duels',
          hint: 'Invite friends & race',
          badge: 'Invite',
          icon: <Users className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'duels'),
        },
        {
          id: 'community-qna',
          label: 'Community Peer Q&A',
          hint: 'Ask & answer questions',
          badge: 'Q&A',
          icon: <HelpCircle className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'community_qna'),
        },
        {
          id: 'theme-studio',
          label: 'WCAG Theme & Wallpaper',
          hint: 'Colors, fonts & icons',
          badge: `${textScalePct}%`,
          icon: <Palette className="w-3.5 h-3.5" />,
          onClick: onOpenThemeStudio,
        },
        {
          id: 'voice-navigation',
          label: 'Hands-Free Voice Nav',
          hint: 'Speak commands/type',
          badge: voiceNavEnabled ? 'On' : 'Alt+N',
          icon: voiceNavEnabled ? <Mic className="w-3.5 h-3.5" /> : <Navigation className="w-3.5 h-3.5" />,
          onClick: onToggleVoiceNav,
        },
      ],
    },
  ];

  // Quick shortcuts for pinned tools at the very top of this widget hub
  const allItems = widgetGroups.flatMap((g) => g.items);
  const pinnedItems = allItems.filter((item) => pinnedIds.includes(item.id));

  return (
    <section
      data-tour="feature-hub"
      aria-label="At-a-Glance Feature Widgets"
      className="rounded-2xl border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-slate-950/80 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            All Tools at a Glance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Every feature grouped into 6 quick widgets · tap any row to open, or pin favorites
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('workspace', 'integrations')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:border-cyan-400 transition-colors"
          >
            <Plug className="w-3.5 h-3.5 text-violet-500" />
            AI Apps Hub
          </button>
          <button
            type="button"
            onClick={() => onNavigate('workspace', 'docs')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:border-cyan-400 transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-blue-500" />
            Google Docs
          </button>
        </div>
      </div>

      {/* Optional Single-Line Pinned Strip */}
      {pinnedItems.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pb-1">
          <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1 mr-1">
            <Pin className="w-3 h-3 fill-current" />
            Pinned:
          </span>
          {pinnedItems.map((item) => (
            <button
              key={`pin-${item.id}`}
              type="button"
              onClick={item.onClick}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 hover:border-cyan-400 transition-colors"
            >
              <span className="text-cyan-600 dark:text-cyan-300">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* 6 Compact Glanceable Widget Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {widgetGroups.map((group) => (
          <div
            key={group.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/60 p-3 flex flex-col gap-2"
          >
            <div className="flex items-baseline justify-between gap-2 pb-1.5 border-b border-slate-200/80 dark:border-slate-800">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {group.title}
              </h3>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {group.tagline}
              </span>
            </div>

            <div className="space-y-1">
              {group.items.map((item) => {
                const isPinned = pinnedIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className="group flex items-center justify-between gap-1.5 rounded-lg bg-white dark:bg-slate-950/75 border border-slate-200/80 dark:border-slate-800/80 hover:border-cyan-400/60 px-2.5 py-1.5 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={item.onClick}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left"
                    >
                      <span
                        className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${group.accentClass}`}
                      >
                        {item.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-cyan-700 dark:group-hover:text-cyan-300 truncate">
                          {item.label}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {item.hint}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {item.badge && (
                        <button
                          type="button"
                          onClick={item.onClick}
                          className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums hover:text-cyan-600 dark:hover:text-cyan-300 inline-flex items-center gap-0.5"
                        >
                          {item.badge}
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onTogglePin(item.id)}
                        aria-label={isPinned ? `Unpin ${item.label}` : `Pin ${item.label}`}
                        aria-pressed={isPinned}
                        className={`p-1 rounded transition-colors ${
                          isPinned
                            ? 'text-amber-500 dark:text-amber-400'
                            : 'text-slate-400 opacity-50 hover:opacity-100'
                        }`}
                      >
                        <Pin className={`w-3 h-3 ${isPinned ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
