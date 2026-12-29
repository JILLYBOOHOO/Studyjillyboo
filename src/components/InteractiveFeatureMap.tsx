import { useState, type ReactNode } from 'react';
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
  Layers,
  Mail,
  Mic,
  Navigation,
  Palette,
  Plug,
  Plus,
  Puzzle,
  Sparkles,
  Upload,
  Users,
  Video,
  Zap,
} from 'lucide-react';
import { AppIcon } from '../lib/customIcons';

export interface MapActionNode {
  id: string;
  label: string;
  shortTag: string;
  metric?: string;
  icon: ReactNode;
  onClick: () => void;
}

export interface MapStationCluster {
  id: string;
  title: string;
  oneLiner: string;
  accentColor: string;
  badgeClass: string;
  /** Position on SVG/desktop map canvas (%) */
  x: number;
  y: number;
  primaryIcon: ReactNode;
  primaryAction: () => void;
  actions: MapActionNode[];
}

interface InteractiveFeatureMapProps {
  counts: {
    urgent: number;
    openTasks: number;
    notes: number;
    files: number;
    meetings: number;
    studySets: number;
    roadmaps: number;
    mistakes: number;
    emails: number;
  };
  onAddCatchUp: () => void;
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
      | 'community_qna'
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
      | 'simlabs',
  ) => void;
  onOpenThemeStudio: () => void;
  onOpenDeadlineModal: () => void;
  onOpenMiniCode: () => void;
  onToggleVoiceNav: () => void;
  voiceNavEnabled: boolean;
}

export function InteractiveFeatureMap({
  counts,
  onAddCatchUp,
  onNavigate,
  onOpenThemeStudio,
  onOpenDeadlineModal,
  onOpenMiniCode,
  onToggleVoiceNav,
  voiceNavEnabled,
}: InteractiveFeatureMapProps) {
  const clusters: MapStationCluster[] = [
    {
      id: 'maps',
      title: 'Learning & 3D Maps',
      oneLiner: 'Syllabus map · Skill Tree · 3D models',
      accentColor: '#22d3ee',
      badgeClass: 'text-cyan-700 dark:text-cyan-300 border-cyan-500/40 bg-cyan-500/10',
      x: 50,
      y: 16,
      primaryIcon: <Compass className="w-4 h-4" />,
      primaryAction: () => onNavigate('tutor', 'roadmap'),
      actions: [
        {
          id: 'map-roadmap',
          label: 'Syllabus Map',
          shortTag: 'Upload & map',
          metric: `${counts.roadmaps} active`,
          icon: <Compass className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'roadmap'),
        },
        {
          id: 'map-skilltree',
          label: 'Skill Tree & Vault',
          shortTag: 'Error map',
          metric: `${counts.mistakes} logged`,
          icon: <GitBranch className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'mistakes'),
        },
        {
          id: 'map-3d',
          label: '3D Holo Lab',
          shortTag: 'Anatomy & code',
          metric: 'Explode 3D',
          icon: <AppIcon slot="studio" className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('studio'),
        },
      ],
    },
    {
      id: 'study',
      title: 'Audio, Shorts & Quiz',
      oneLiner: 'Hear stories · Swipe cards · Drills',
      accentColor: '#a855f7',
      badgeClass: 'text-purple-700 dark:text-purple-300 border-purple-500/40 bg-purple-500/10',
      x: 84,
      y: 34,
      primaryIcon: <AppIcon slot="tutor" className="w-4 h-4" />,
      primaryAction: () => onNavigate('tutor', 'studysets'),
      actions: [
        {
          id: 'study-shorts',
          label: 'Study Shorts',
          shortTag: 'Swipe & bugs',
          metric: 'Daily feed',
          icon: <Flame className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'shorts'),
        },
        {
          id: 'study-audio',
          label: 'Audio Story',
          shortTag: 'MC / Gossip',
          metric: 'Listen',
          icon: <Headphones className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'audio'),
        },
        {
          id: 'study-sets',
          label: 'Flashcards',
          shortTag: 'Voice typing',
          metric: `${counts.studySets} sets`,
          icon: <Layers className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'studysets'),
        },
        {
          id: 'study-quiz',
          label: 'Smart Quiz',
          shortTag: 'Mastery loop',
          metric: 'Practice',
          icon: <GraduationCap className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'quiz'),
        },
      ],
    },
    {
      id: 'code-files',
      title: 'Code & File Library',
      oneLiner: 'Any file · CodePen · Dev resources',
      accentColor: '#84cc16',
      badgeClass: 'text-lime-700 dark:text-lime-300 border-lime-500/40 bg-lime-500/10',
      x: 82,
      y: 74,
      primaryIcon: <AppIcon slot="library" className="w-4 h-4" />,
      primaryAction: () => onNavigate('library', 'materials'),
      actions: [
        {
          id: 'lib-upload',
          label: 'PDFs & Videos',
          shortTag: 'Annotate PDF',
          metric: `${counts.files} files`,
          icon: <Upload className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('library', 'materials'),
        },
        {
          id: 'lib-notes',
          label: 'Smart Notes',
          shortTag: 'Any format',
          metric: `${counts.notes} notes`,
          icon: <BookOpen className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('library', 'notebook'),
        },
        {
          id: 'lib-code',
          label: 'Code Sandbox',
          shortTag: 'Line-by-line',
          metric: 'Run live',
          icon: <Code2 className="w-3.5 h-3.5" />,
          onClick: onOpenMiniCode,
        },
        {
          id: 'lib-resources',
          label: 'Dev & AI Links',
          shortTag: 'W3, CodePen',
          metric: 'Verified',
          icon: <Compass className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('library', 'resources'),
        },
      ],
    },
    {
      id: 'live-work',
      title: 'Live Class & Tasks',
      oneLiner: 'Zoom/Meet bot · Assignments · Clipper',
      accentColor: '#f43f5e',
      badgeClass: 'text-rose-700 dark:text-rose-300 border-rose-500/40 bg-rose-500/10',
      x: 50,
      y: 86,
      primaryIcon: <AppIcon slot="meetings" className="w-4 h-4" />,
      primaryAction: () => onNavigate('meetings'),
      actions: [
        {
          id: 'live-meet',
          label: 'Live Meeting',
          shortTag: 'Slides & chat',
          metric: `${counts.meetings} saved`,
          icon: <Video className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('meetings'),
        },
        {
          id: 'live-tasks',
          label: 'Classwork',
          shortTag: 'Backlog board',
          metric: `${counts.openTasks} open`,
          icon: <AppIcon slot="classwork" className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('classwork'),
        },
        {
          id: 'live-clip',
          label: 'Web Clipper',
          shortTag: 'Chrome sync',
          metric: 'Extension',
          icon: <Puzzle className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('library', 'extension'),
        },
      ],
    },
    {
      id: 'schedule-sync',
      title: 'Calendar & Apps',
      oneLiner: 'Schedule · Gmail · Docs · AI tools',
      accentColor: '#0ea5e9',
      badgeClass: 'text-sky-700 dark:text-sky-300 border-sky-500/40 bg-sky-500/10',
      x: 18,
      y: 74,
      primaryIcon: <CalendarClock className="w-4 h-4" />,
      primaryAction: () => onNavigate('workspace', 'schedule'),
      actions: [
        {
          id: 'cal-drag',
          label: 'Weekly Grid',
          shortTag: 'Drag & drop',
          metric: 'Schedule',
          icon: <CalendarClock className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('workspace', 'schedule'),
        },
        {
          id: 'cal-remind',
          label: '24h Reminder',
          shortTag: 'Quick alert',
          metric: `${counts.urgent} urgent`,
          icon: <BellRing className="w-3.5 h-3.5" />,
          onClick: onOpenDeadlineModal,
        },
        {
          id: 'cal-gmail',
          label: 'Gmail & Docs',
          shortTag: 'Sync class',
          metric: `${counts.emails} mail`,
          icon: <Mail className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('workspace', 'gmail'),
        },
        {
          id: 'cal-apps',
          label: 'AI Apps Hub',
          shortTag: 'Notion, Quizlet',
          metric: 'Connect',
          icon: <Plug className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('workspace', 'integrations'),
        },
      ],
    },
    {
      id: 'arenas-custom',
      title: 'Games, Voice & Theme',
      oneLiner: 'Boss Rush · Duels · Colors · Voice Nav',
      accentColor: '#f59e0b',
      badgeClass: 'text-amber-700 dark:text-amber-300 border-amber-500/40 bg-amber-500/10',
      x: 16,
      y: 34,
      primaryIcon: <Palette className="w-4 h-4" />,
      primaryAction: onOpenThemeStudio,
      actions: [
        {
          id: 'arena-rush',
          label: '60s Boss Rush',
          shortTag: 'XP sprint',
          metric: 'Play',
          icon: <Zap className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'bossrush'),
        },
        {
          id: 'arena-duel',
          label: 'Class Duels',
          shortTag: 'Peer race',
          metric: 'Invite',
          icon: <Users className="w-3.5 h-3.5" />,
          onClick: () => onNavigate('tutor', 'duels'),
        },
        {
          id: 'custom-theme',
          label: 'Theme Studio',
          shortTag: 'WCAG colors',
          metric: 'Customize',
          icon: <Palette className="w-3.5 h-3.5" />,
          onClick: onOpenThemeStudio,
        },
        {
          id: 'custom-voice',
          label: 'Voice Control',
          shortTag: 'Speak to nav',
          metric: voiceNavEnabled ? 'Active' : 'Alt+N',
          icon: voiceNavEnabled ? <Mic className="w-3.5 h-3.5" /> : <Navigation className="w-3.5 h-3.5" />,
          onClick: onToggleVoiceNav,
        },
      ],
    },
  ];

  const [selectedClusterId, setSelectedClusterId] = useState<string>('maps');
  const activeCluster = clusters.find((c) => c.id === selectedClusterId) || clusters[0];

  return (
    <section
      data-tour="quick-actions-hub"
      aria-label="Interactive StudyTrack Feature Map"
      className="rounded-2xl border border-slate-200 dark:border-cyan-500/30 bg-white dark:bg-slate-950/85 p-4 sm:p-5 space-y-4"
    >
      {/* Compact Header with Emphasized Map Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-600 dark:text-cyan-300 flex items-center justify-center shrink-0">
            <Compass className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight truncate">
              Interactive Study Map
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Click any map hub to see tools or launch Syllabus, Skill Tree &amp; 3D Maps
            </p>
          </div>
        </div>

        {/* Emphasized Direct Map Launchers */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('tutor', 'roadmap')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5" />
            Syllabus Map
          </button>
          <button
            type="button"
            onClick={() => onNavigate('tutor', 'mistakes')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:border-cyan-400 transition-colors whitespace-nowrap"
          >
            <GitBranch className="w-3.5 h-3.5 text-rose-500" />
            Skill Tree
          </button>
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:border-lime-400 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-lime-500" />
            3D Lab
          </button>
        </div>
      </div>

      {/* Split Map Canvas (Left) + Selected Hub Quick Widgets (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        {/* Interactive Constellation Map Canvas */}
        <div className="lg:col-span-6 relative mx-auto w-full max-w-[380px] aspect-[5/4] sm:aspect-square select-none">
          <svg
            viewBox="0 0 360 360"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            {/* Outer orbital ring */}
            <circle
              cx="180"
              cy="180"
              r="128"
              fill="none"
              stroke="rgba(34,211,238,0.22)"
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />
            <circle
              cx="180"
              cy="180"
              r="72"
              fill="none"
              stroke="rgba(168,85,247,0.18)"
              strokeWidth="1"
            />
            {/* Spokes from center orb to each of the 6 hubs */}
            {clusters.map((c) => {
              const cx = (c.x / 100) * 360;
              const cy = (c.y / 100) * 360;
              const active = c.id === activeCluster.id;
              return (
                <line
                  key={c.id}
                  x1="180"
                  y1="180"
                  x2={cx}
                  y2={cy}
                  stroke={c.accentColor}
                  strokeWidth={active ? '2.5' : '1.25'}
                  strokeOpacity={active ? '0.85' : '0.32'}
                  strokeDasharray={active ? undefined : '4 4'}
                />
              );
            })}
          </svg>

          {/* Center Core Orb */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
            <button
              type="button"
              onClick={onAddCatchUp}
              aria-label="Add new task or course"
              className="w-24 h-24 sm:w-26 sm:h-26 rounded-full flex flex-col items-center justify-center gap-1 bg-slate-900 text-white border-2 border-cyan-400/70 shadow-[0_0_24px_rgba(34,211,238,0.28)] hover:scale-105 active:scale-95 transition-transform"
            >
              <Plus className="w-5 h-5 text-cyan-300" />
              <span className="text-[11px] font-bold leading-tight">Add Task</span>
              <span className="text-[9px] text-cyan-300/90 tabular-nums">
                {counts.openTasks} open
              </span>
            </button>
          </div>

          {/* 6 Interactive Map Hubs */}
          {clusters.map((cluster) => {
            const active = cluster.id === activeCluster.id;
            return (
              <div
                key={cluster.id}
                style={{ left: `${cluster.x}%`, top: `${cluster.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
              >
                <button
                  type="button"
                  onClick={() => setSelectedClusterId(cluster.id)}
                  onDoubleClick={cluster.primaryAction}
                  aria-pressed={active}
                  aria-label={`Select ${cluster.title} map hub`}
                  className="group flex flex-col items-center gap-1 focus:outline-none"
                >
                  <span
                    style={{
                      borderColor: cluster.accentColor,
                      boxShadow: active ? `0 0 20px -2px ${cluster.accentColor}` : undefined,
                    }}
                    className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 flex items-center justify-center transition-transform ${
                      active
                        ? 'scale-110 bg-slate-900 text-white'
                        : 'bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 group-hover:scale-105'
                    }`}
                  >
                    <span style={{ color: cluster.accentColor }}>{cluster.primaryIcon}</span>
                  </span>
                  <span
                    className={`text-[10px] sm:text-[11px] font-semibold whitespace-nowrap px-1.5 py-0.5 rounded border transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-cyan-400/60 dark:bg-cyan-500/20 dark:text-cyan-100'
                        : 'bg-white/95 dark:bg-slate-950/90 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {cluster.title}
                  </span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Right: Selected Station Instant Action Panel (Zero Paragraphs!) */}
        <div className="lg:col-span-6 space-y-3">
          {/* Quick Station Selector Tabs (accessible 1-tap alternative on mobile/keyboard) */}
          <div className="flex flex-wrap gap-1">
            {clusters.map((c) => {
              const active = c.id === activeCluster.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedClusterId(c.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 dark:bg-cyan-500/20 text-white dark:text-cyan-100 border-cyan-500/50'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {c.title}
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/65 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${activeCluster.badgeClass}`}
                >
                  {activeCluster.primaryIcon}
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {activeCluster.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {activeCluster.oneLiner}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={activeCluster.primaryAction}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-blue-700 hover:bg-blue-600 text-white whitespace-nowrap shrink-0"
              >
                Open Hub
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeCluster.actions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={act.onClick}
                  className="group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-950/85 border border-slate-200 dark:border-slate-800 hover:border-cyan-400/60 text-left transition-all"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${activeCluster.badgeClass}`}
                    >
                      {act.icon}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-cyan-700 dark:group-hover:text-cyan-300 truncate">
                        {act.label}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {act.shortTag}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {act.metric}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 px-1">
            <span>Tip: Click any station on the map or double-click to jump right in.</span>
            <button
              type="button"
              onClick={() => onNavigate('workspace', 'docs')}
              className="inline-flex items-center gap-1 text-blue-700 dark:text-cyan-300 font-semibold hover:underline"
            >
              <FileText className="w-3 h-3" />
              Google Docs Export
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
