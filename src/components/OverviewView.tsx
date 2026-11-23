import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BellRing,
  BookOpen,
  Box,
  Brain,
  Calendar,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Clock,
  CloudCheck,
  Code2,
  Compass,
  ExternalLink,
  FileText,
  FolderOpen,
  GraduationCap,
  Layers,
  Loader2,
  Mail,
  Palette,
  Pin,
  Plus,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  TrendingUp,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { AppIcon } from '../lib/customIcons';
import type { SessionCheckpoint } from '../lib/draftPersistence';
import { useAccessibility } from './AccessibilityContext';
import { InfoHint, Tooltip } from './InfoTooltip';
import { MiniCodePreviewWidget } from './MiniCodePreviewWidget';
import { QuickDeadlineReminderModal } from './QuickDeadlineReminderModal';
import { RadialQuickActionsHub } from './RadialQuickActionsHub';
import type {
  CatchUpSprint,
  ClassworkItem,
  Course,
  LectureAnalysis,
  LinkedMaterialRef,
  ModuleGuide,
  ProgressReport,
  SmartNoteCard,
} from '../types';

export type OverviewTargetTab =
  | 'classwork'
  | 'library'
  | 'tutor'
  | 'studio'
  | 'meetings'
  | 'workspace';

export type OverviewTargetSubTab =
  | 'schedule'
  | 'gmail'
  | 'calendar'
  | 'docs'
  | 'studysets'
  | 'qa'
  | 'socratic'
  | 'quiz'
  | 'studio'
  | 'materials'
  | 'video'
  | 'snip'
  | 'notebook'
  | 'extension';

interface OverviewViewProps {
  studentName: string;
  courses: Course[];
  tasks: ClassworkItem[];
  lectures: LectureAnalysis[];
  modules: ModuleGuide[];
  notesCount: number;
  meetingsCount: number;
  studySetsCount: number;
  sprint: CatchUpSprint | null;
  progressReport: ProgressReport | null;
  syncedEmailCount: number;
  hasGmailToken: boolean;
  googleToken: string | null;
  checkpoint?: SessionCheckpoint | null;
  onResumeCheckpoint?: (cp: SessionCheckpoint) => void;
  tourCompleted?: boolean;
  onStartTour?: () => void;
  onNavigate: (tab: OverviewTargetTab, subTab?: OverviewTargetSubTab) => void;
  onOpenLinkedMaterial: (ref: LinkedMaterialRef) => void;
  onAnalyzeProgress: () => Promise<void>;
  onGenerateSprint: (hours: number, focusNote: string) => Promise<void>;
  onToggleSprintStep: (stepOrder: number, taskId?: string) => Promise<void>;
  onDeleteCourse: (courseId: string) => Promise<void>;
  onOpenAddModal: () => void;
  onAddTask: (task: Omit<ClassworkItem, 'id' | 'createdAt'>) => Promise<string | void>;
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onConnectGoogle: () => Promise<string | null>;
  onResetStarter: () => Promise<void>;
  onSyncAmberCurriculum: () => Promise<{
    coursesAdded: number;
    coursesUpdated: number;
    tasksAdded: number;
  }>;
  onQuickStartCoach: (courseCode: string, topicFocus: string) => void;
  onQuickStartQuiz: (courseCode: string, topicFocus: string) => void;
  onClearAll: () => Promise<void>;
}

type FeatureCategory = 'all' | 'pinned' | 'classes' | 'google' | 'notes' | 'study';

interface FeatureTile {
  id: string;
  title: string;
  subtitle: string;
  category: Exclude<FeatureCategory, 'all' | 'pinned'>;
  accentClass: string;
  meta?: string;
  icon: ReactNode;
  onClick: () => void;
}

const PINNED_STORAGE_KEY = 'studytrack_pinned_features_v1';
const DEFAULT_PINNED_IDS = [
  'meeting-bot',
  'deadline-reminder',
  'notes-any-format',
  'mini-code',
  'study-sets',
  'theme-studio',
];

export function OverviewView({
  studentName,
  courses,
  tasks,
  lectures,
  modules,
  notesCount,
  meetingsCount,
  studySetsCount,
  sprint,
  progressReport,
  syncedEmailCount,
  hasGmailToken,
  googleToken,
  checkpoint = null,
  onResumeCheckpoint,
  tourCompleted = false,
  onStartTour,
  onNavigate,
  onOpenLinkedMaterial,
  onAnalyzeProgress,
  onGenerateSprint,
  onToggleSprintStep,
  onDeleteCourse,
  onOpenAddModal,
  onAddTask,
  onSaveSmartNote,
  onConnectGoogle,
  onResetStarter,
  onSyncAmberCurriculum,
  onQuickStartCoach,
  onQuickStartQuiz,
  onClearAll,
}: OverviewViewProps) {
  const { setThemeEditorOpen } = useAccessibility();
  const workbenchRef = useRef<HTMLDivElement | null>(null);

  const [quickQuery, setQuickQuery] = useState('');
  const [selectedCourseCode, setSelectedCourseCode] = useState<string>('ALL');
  const [featureCategory, setFeatureCategory] = useState<FeatureCategory>('all');
  const [workbenchTab, setWorkbenchTab] = useState<'sprint' | 'code'>('sprint');
  const [deadlineModalOpen, setDeadlineModalOpen] = useState(false);

  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const raw =
        typeof window !== 'undefined' ? window.localStorage.getItem(PINNED_STORAGE_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x) => typeof x === 'string');
      }
    } catch {
      // Fallback to default pinned tiles
    }
    return DEFAULT_PINNED_IDS;
  });

  const [hoursAvailable, setHoursAvailable] = useState(2);
  const [focusNote, setFocusNote] = useState('');
  const [generatingSprint, setGeneratingSprint] = useState(false);
  const [sprintError, setSprintError] = useState<string | null>(null);

  const [analyzingProgress, setAnalyzingProgress] = useState(false);
  const [progressError, setProgressError] = useState<string | null>(null);
  const [gapSectionOpen, setGapSectionOpen] = useState(Boolean(progressReport));
  const [coursesSectionOpen, setCoursesSectionOpen] = useState(false);

  const [confirmClear, setConfirmClear] = useState(false);
  const [busyReset, setBusyReset] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [dismissTourBanner, setDismissTourBanner] = useState(false);

  const togglePin = (id: string) => {
    setPinnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        window.localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const openMiniCodePanel = () => {
    setWorkbenchTab('code');
    window.setTimeout(() => {
      workbenchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  // Scoped metrics based on selected course dropdown
  const scopedTasks = useMemo(
    () =>
      selectedCourseCode === 'ALL'
        ? tasks
        : tasks.filter((t) => t.courseCode === selectedCourseCode),
    [tasks, selectedCourseCode],
  );
  const scopedLectures = useMemo(
    () =>
      selectedCourseCode === 'ALL'
        ? lectures
        : lectures.filter((l) => l.courseCode === selectedCourseCode),
    [lectures, selectedCourseCode],
  );
  const scopedModules = useMemo(
    () =>
      selectedCourseCode === 'ALL'
        ? modules
        : modules.filter((m) => m.courseCode === selectedCourseCode),
    [modules, selectedCourseCode],
  );

  const urgentCount = scopedTasks.filter((t) => t.status === 'Urgent Catch-Up').length;
  const completedCount = scopedTasks.filter((t) => t.status === 'Completed').length;
  const openTasks = scopedTasks.filter((t) => t.status !== 'Completed');
  const totalOpenMinutes = openTasks.reduce((acc, t) => acc + (t.estimatedMinutes || 0), 0);
  const totalHoursText = `${Math.floor(totalOpenMinutes / 60)}h ${totalOpenMinutes % 60}m`;
  const completionPct =
    scopedTasks.length > 0 ? Math.round((completedCount / scopedTasks.length) * 100) : 0;

  // Complete Compact Feature Directory — every single capability as a clickable button routing straight to its view
  const featureTiles: FeatureTile[] = useMemo(
    () => [
      {
        id: 'meeting-bot',
        title: 'Live Class Bot & Chat Monitor',
        subtitle: 'Join Zoom, Webex, Google Meet & Teams · live captions, slides & teacher chat',
        category: 'classes',
        accentClass: 'text-rose-600 dark:text-rose-300 bg-rose-500/15 border-rose-400/40',
        meta: `${meetingsCount} saved`,
        icon: <AppIcon slot="meetings" className="w-4 h-4" />,
        onClick: () => onNavigate('meetings'),
      },
      {
        id: 'deadline-reminder',
        title: 'Deadline + Day-Before Reminder',
        subtitle: 'Add upcoming due dates to Google Calendar with 24h before-due alerts',
        category: 'google',
        accentClass: 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/15 border-cyan-400/40',
        meta: '24h alert',
        icon: <BellRing className="w-4 h-4" />,
        onClick: () => setDeadlineModalOpen(true),
      },
      {
        id: 'weekly-schedule',
        title: 'Weekly Drag & Drop Schedule',
        subtitle: 'Drag Firestore class deadlines directly onto Google Calendar time slots',
        category: 'google',
        accentClass: 'text-sky-700 dark:text-sky-300 bg-sky-500/15 border-sky-400/40',
        meta: `${openTasks.length} open`,
        icon: <AppIcon slot="workspace" className="w-4 h-4" />,
        onClick: () => onNavigate('workspace', 'schedule'),
      },
      {
        id: 'gmail-sync',
        title: 'Gmail Sync & Inbox Scanner',
        subtitle: 'Sync your Gmail to detect class updates, lecturer emails & deadlines',
        category: 'google',
        accentClass: 'text-blue-700 dark:text-blue-300 bg-blue-500/15 border-blue-400/40',
        meta: hasGmailToken ? `${syncedEmailCount} synced` : 'Connect',
        icon: <Mail className="w-4 h-4" />,
        onClick: () => onNavigate('workspace', 'gmail'),
      },
      {
        id: 'notes-any-format',
        title: 'Notes in Any Format',
        subtitle: 'Capture text, voice memos, images, PDFs & files · auto-backed up',
        category: 'notes',
        accentClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-400/40',
        meta: `${notesCount} notes`,
        icon: <AppIcon slot="library" className="w-4 h-4" />,
        onClick: () => onNavigate('library', 'notebook'),
      },
      {
        id: 'mini-code',
        title: 'Mini Code Editor & Preview',
        subtitle: 'Live HTML/CSS/JS sandbox, JS runner & Python snippets saved to notes',
        category: 'notes',
        accentClass: 'text-amber-700 dark:text-amber-300 bg-amber-500/15 border-amber-400/40',
        meta: 'Live sandbox',
        icon: <Code2 className="w-4 h-4" />,
        onClick: openMiniCodePanel,
      },
      {
        id: 'study-sets',
        title: 'Study Sets & Live Voice Typing',
        subtitle: 'Turn notes or spoken lectures into flashcards, spaced repetition & drills',
        category: 'study',
        accentClass: 'text-purple-700 dark:text-purple-300 bg-purple-500/15 border-purple-400/40',
        meta: `${studySetsCount} sets`,
        icon: <AppIcon slot="tutor" className="w-4 h-4" />,
        onClick: () => onNavigate('tutor', 'studysets'),
      },
      {
        id: 'smart-quiz',
        title: 'Smart Quiz & Mastery Coach',
        subtitle: 'Visual explanations + quiz loop until you fully understand every topic',
        category: 'study',
        accentClass: 'text-indigo-700 dark:text-indigo-300 bg-indigo-500/15 border-indigo-400/40',
        meta: 'Mastery loop',
        icon: <GraduationCap className="w-4 h-4" />,
        onClick: () => onNavigate('tutor', 'quiz'),
      },
      {
        id: 'visual-3d',
        title: '3D Visual Lab & Mind Maps',
        subtitle: 'Explodable 3D Digital Twin models, auto mind maps & study posters',
        category: 'study',
        accentClass: 'text-lime-700 dark:text-lime-300 bg-lime-500/15 border-lime-400/40',
        meta: 'Interactive 3D',
        icon: <AppIcon slot="studio" className="w-4 h-4" />,
        onClick: () => onNavigate('studio'),
      },
      {
        id: 'upload-library',
        title: 'Upload Zoom, PDFs & Snips',
        subtitle: 'Analyze lecture videos, PDF guides & screenshots organized by course',
        category: 'notes',
        accentClass: 'text-teal-700 dark:text-teal-300 bg-teal-500/15 border-teal-400/40',
        meta: `${lectures.length + modules.length} files`,
        icon: <Upload className="w-4 h-4" />,
        onClick: () => onNavigate('library', 'materials'),
      },
      {
        id: 'classwork-tracker',
        title: 'Classwork & Backlog Board',
        subtitle: 'Track every assignment, lab, priority & due date across all courses',
        category: 'classes',
        accentClass: 'text-orange-700 dark:text-orange-300 bg-orange-500/15 border-orange-400/40',
        meta: `${tasks.length} tasks`,
        icon: <AppIcon slot="classwork" className="w-4 h-4" />,
        onClick: () => onNavigate('classwork'),
      },
      {
        id: 'theme-studio',
        title: 'Customize Theme, Fonts & Icons',
        subtitle: 'Electric blue font, lined notebook paper, editable icons, gradients & video BG',
        category: 'classes',
        accentClass: 'text-fuchsia-700 dark:text-fuchsia-300 bg-fuchsia-500/15 border-fuchsia-400/40',
        meta: 'Personalize',
        icon: <AppIcon slot="theme" className="w-4 h-4" />,
        onClick: () => setThemeEditorOpen(true),
      },
      {
        id: 'google-docs',
        title: 'Google Docs Sync & Export',
        subtitle: 'Import class notes from Google Docs or export study guides in 1 click',
        category: 'google',
        accentClass: 'text-blue-700 dark:text-cyan-300 bg-blue-500/15 border-blue-400/40',
        meta: 'Docs',
        icon: <FileText className="w-4 h-4" />,
        onClick: () => onNavigate('workspace', 'docs'),
      },
      {
        id: 'chrome-clipper',
        title: 'Chrome Smart Clipper',
        subtitle: 'Clip web pages, code & portals straight into your backed-up library',
        category: 'notes',
        accentClass: 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/15 border-cyan-400/40',
        meta: 'Extension',
        icon: <Puzzle className="w-4 h-4" />,
        onClick: () => onNavigate('library', 'extension'),
      },
    ],
    [
      meetingsCount,
      openTasks.length,
      hasGmailToken,
      syncedEmailCount,
      notesCount,
      studySetsCount,
      lectures.length,
      modules.length,
      tasks.length,
      onNavigate,
      setThemeEditorOpen,
    ],
  );

  const visibleFeatures = useMemo(() => {
    const filtered = featureTiles.filter((f) => {
      if (featureCategory === 'pinned') return pinnedIds.includes(f.id);
      if (featureCategory === 'all') return true;
      return f.category === featureCategory;
    });
    // Sort pinned items first when viewing 'all' so user's preferred features rise to the top
    return [...filtered].sort((a, b) => {
      const aPin = pinnedIds.includes(a.id) ? 0 : 1;
      const bPin = pinnedIds.includes(b.id) ? 0 : 1;
      return aPin - bPin;
    });
  }, [featureTiles, featureCategory, pinnedIds]);

  // Instant search across features, tasks, courses, lectures, modules
  const quickResults = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return [];
    const items: Array<{
      id: string;
      kind: 'Feature' | 'Task' | 'Lecture' | 'Module' | 'Course';
      title: string;
      subtitle: string;
      action: () => void;
    }> = [];

    for (const f of featureTiles) {
      if (f.title.toLowerCase().includes(q) || f.subtitle.toLowerCase().includes(q)) {
        items.push({
          id: `f-${f.id}`,
          kind: 'Feature',
          title: f.title,
          subtitle: f.subtitle,
          action: f.onClick,
        });
      }
    }
    for (const t of tasks) {
      if (
        t.title.toLowerCase().includes(q) ||
        t.courseCode.toLowerCase().includes(q) ||
        t.status.toLowerCase().includes(q)
      ) {
        items.push({
          id: `t-${t.id}`,
          kind: 'Task',
          title: t.title,
          subtitle: `${t.courseCode} · ${t.status} · Due ${t.dueDate}`,
          action: () => onNavigate('classwork'),
        });
      }
    }
    for (const l of lectures) {
      if (l.title.toLowerCase().includes(q) || l.courseCode.toLowerCase().includes(q)) {
        items.push({
          id: `l-${l.id}`,
          kind: 'Lecture',
          title: l.title,
          subtitle: `${l.courseCode} · Zoom Recording`,
          action: () => onOpenLinkedMaterial({ kind: 'lecture', targetId: l.id, label: l.title }),
        });
      }
    }
    for (const m of modules) {
      if (m.title.toLowerCase().includes(q) || m.courseCode.toLowerCase().includes(q)) {
        items.push({
          id: `m-${m.id}`,
          kind: 'Module',
          title: m.title,
          subtitle: `${m.courseCode} · Study Guide`,
          action: () => onOpenLinkedMaterial({ kind: 'module', targetId: m.id, label: m.title }),
        });
      }
    }
    for (const c of courses) {
      if (c.title.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)) {
        items.push({
          id: `c-${c.id}`,
          kind: 'Course',
          title: `${c.code} — ${c.title}`,
          subtitle: `Filter dashboard to ${c.code}`,
          action: () => {
            setSelectedCourseCode(c.code);
            setQuickQuery('');
          },
        });
      }
    }
    return items.slice(0, 7);
  }, [quickQuery, featureTiles, tasks, lectures, modules, courses, onNavigate, onOpenLinkedMaterial]);

  const handleAnalyzeProgress = async () => {
    setProgressError(null);
    setAnalyzingProgress(true);
    setGapSectionOpen(true);
    try {
      await onAnalyzeProgress();
    } catch (err) {
      setProgressError(err instanceof Error ? err.message : 'Could not analyze progress.');
    } finally {
      setAnalyzingProgress(false);
    }
  };

  const handleBuildSprint = async (e: React.FormEvent) => {
    e.preventDefault();
    setSprintError(null);
    setGeneratingSprint(true);
    try {
      await onGenerateSprint(hoursAvailable, focusNote);
    } catch (err) {
      setSprintError(err instanceof Error ? err.message : 'Could not build catch-up plan.');
    } finally {
      setGeneratingSprint(false);
    }
  };

  const firstName = studentName.split(' ')[0] || 'Student';

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Row 1: Compact Search (Features + Courses + Files) & Course Scope Selector */}
      <section
        data-tour="overview-command"
        aria-label="Quick Search and Course Filter"
        className="relative"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
          <div className="sm:col-span-7 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Jump to any feature, task, code, meeting, or course..."
              aria-label="Search features, tasks, courses, lectures, and guides"
              className="w-full h-10 pl-9 pr-8 rounded-xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-cyan-500/30 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/50"
            />
            {quickQuery && (
              <button
                type="button"
                onClick={() => setQuickQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="sm:col-span-5 flex items-center gap-2">
            <select
              aria-label="Filter dashboard metrics by course"
              value={selectedCourseCode}
              onChange={(e) => setSelectedCourseCode(e.target.value)}
              className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-cyan-500/30 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400/50"
            >
              <option value="ALL">All Courses ({courses.length})</option>
              {courses.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code} · {c.title}
                </option>
              ))}
            </select>

            {onStartTour && (
              <Tooltip
                title="Guided Walkthrough"
                content="Launch a 60-second step-by-step tour that spotlights each tool in StudyTrack AI."
              >
                <button
                  type="button"
                  onClick={onStartTour}
                  className="h-10 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 border border-cyan-500/40 hover:bg-cyan-500/25 transition-colors whitespace-nowrap shrink-0"
                >
                  <Compass className="w-4 h-4" />
                  <span>Guide Me</span>
                </button>
              </Tooltip>
            )}
          </div>
        </div>

        {/* Instant Jump Results Dropdown */}
        {quickQuery.trim().length > 0 && (
          <div className="mt-2 rounded-xl bg-white dark:bg-slate-950/95 border border-cyan-500/35 shadow-xl overflow-hidden z-30 relative">
            {quickResults.length === 0 ? (
              <p className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                No matches for &ldquo;{quickQuery}&rdquo;. Try &ldquo;Zoom&rdquo;, &ldquo;Calendar&rdquo;,
                &ldquo;Code&rdquo;, or a course code.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {quickResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => {
                      res.action();
                      setQuickQuery('');
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-cyan-50 dark:hover:bg-cyan-500/10 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {res.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {res.subtitle}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300 shrink-0">
                      {res.kind}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Row 2: Crystal-Clear Hero Banner ("What StudyTrack AI Does" + Account Backup + Core Actions) */}
      <section className="rounded-2xl border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-slate-950/80 px-4 py-3.5 sm:px-5 sm:py-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-cyan-300/85">
              <span>Welcome back, {firstName}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                <CloudCheck className="w-3.5 h-3.5" />
                Cloud-backed up to your account
              </span>
              <span aria-hidden="true">·</span>
              <span>{hasGmailToken ? `Gmail & Calendar synced` : 'Gmail & Calendar ready'}</span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Your customizable AI study workspace.{' '}
              <span className="neon-gradient-text">All in one hub.</span>
            </h1>

            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              Join Zoom, Webex &amp; Google Meet with live class &amp; chat monitoring · sync Gmail
              &amp; Google Calendar with day-before due-date reminders · capture notes in any format
              (text, voice, images, PDFs) · preview live code · turn lessons into flashcards &amp; 3D
              models.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!tourCompleted && !dismissTourBanner && onStartTour && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-400/35 text-xs">
                <button
                  type="button"
                  onClick={onStartTour}
                  className="font-semibold text-emerald-800 dark:text-emerald-200 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Compass className="w-3.5 h-3.5" />
                  New? 60s Tour
                </button>
                <button
                  type="button"
                  onClick={() => setDismissTourBanner(true)}
                  aria-label="Dismiss tour suggestion"
                  className="text-emerald-700/70 dark:text-emerald-300/70 hover:text-emerald-900 dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {checkpoint && checkpoint.activeTab !== 'overview' && onResumeCheckpoint && (
              <button
                type="button"
                onClick={() => onResumeCheckpoint(checkpoint)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-950 dark:text-indigo-100 bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/50 rounded-xl transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
                Resume: {checkpoint.label}
              </button>
            )}

            <button
              type="button"
              onClick={() => setDeadlineModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-cyan-100 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 rounded-xl transition-colors whitespace-nowrap"
            >
              <BellRing className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
              + Deadline Reminder
            </button>

            <button
              type="button"
              onClick={() => onNavigate('meetings')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap"
            >
              <Video className="w-3.5 h-3.5" />
              Join Live Class
            </button>
          </div>
        </div>
      </section>

      {/* Row 3: 2x2 Mobile / 4-Column Desktop Chamfered Neon HUD KPI Cards */}
      <section
        data-tour="overview-kpis"
        aria-label="Key Study Metrics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {/* Card 1: Urgent Catch-Up */}
        <div className="hud-chamfer-card hud-chamfer-cyan p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-cyan-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
                <AlertCircle className="w-4 h-4" />
              </span>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                Urgent Catch-Up
              </span>
            </div>
            <InfoHint
              title="Urgent Catch-Up"
              content="Priority assignments that need attention first. Tap below to add a deadline with a day-before Calendar reminder."
            />
          </div>

          <div>
            <p className="text-2xl sm:text-3xl font-extrabold text-cyan-700 dark:text-cyan-300 tabular-nums leading-none">
              {urgentCount}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 truncate">
              {urgentCount > 0 ? 'Items needing priority' : 'All urgent items clear'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setDeadlineModalOpen(true)}
            className="text-left text-[11px] font-semibold text-slate-800 dark:text-slate-100 underline underline-offset-4 decoration-cyan-500/70 hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors"
          >
            + Add deadline + 24h reminder
          </button>
        </div>

        {/* Card 2: Open Study Backlog */}
        <div className="hud-chamfer-card hud-chamfer-rose p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-rose-500/20 border border-rose-400/50 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </span>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                Open Backlog
              </span>
            </div>
            <InfoHint
              title="Open Study Backlog"
              content="Estimated time left across all unfinished coursework in your current course filter."
            />
          </div>

          <div>
            <p className="text-2xl sm:text-3xl font-extrabold text-rose-700 dark:text-rose-400 tabular-nums leading-none">
              {totalHoursText}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 tabular-nums truncate">
              {openTasks.length} open item{openTasks.length === 1 ? '' : 's'} left
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('classwork')}
            className="text-left text-[11px] font-semibold text-slate-800 dark:text-slate-100 underline underline-offset-4 decoration-rose-500/70 hover:text-rose-600 dark:hover:text-rose-300 transition-colors"
          >
            Open classwork board
          </button>
        </div>

        {/* Card 3: Multi-Format Vault */}
        <div className="hud-chamfer-card hud-chamfer-emerald p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <FolderOpen className="w-4 h-4" />
              </span>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                Cloud Study Vault
              </span>
            </div>
            <InfoHint
              title="Multi-Format Cloud Vault"
              content="Every text note, voice memo, image, PDF, Zoom lecture, and code snippet backed up to your account."
            />
          </div>

          <div>
            <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums leading-none">
              {scopedLectures.length + scopedModules.length + notesCount}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 tabular-nums truncate">
              {notesCount} notes · {scopedLectures.length + scopedModules.length} files
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('library', 'notebook')}
            className="text-left text-[11px] font-semibold text-slate-800 dark:text-slate-100 underline underline-offset-4 decoration-emerald-500/70 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors"
          >
            + Add note (any format)
          </button>
        </div>

        {/* Card 4: Completion & Calendar */}
        <div className="hud-chamfer-card hud-chamfer-lime p-3.5 sm:p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-lime-500/25 border border-lime-500/60 text-lime-800 dark:text-lime-300 flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </span>
              <span className="text-xs font-semibold text-slate-900 dark:text-lime-100 truncate">
                Completion
              </span>
            </div>
            <InfoHint
              title="Completion & Weekly Schedule"
              content="Your completed coursework percentage. Tap below to drag & drop deadlines onto your weekly Google Calendar."
            />
          </div>

          <div>
            <p className="text-2xl sm:text-3xl font-extrabold text-lime-800 dark:text-lime-300 tabular-nums leading-none">
              {completionPct}%
            </p>
            <p className="text-[11px] text-slate-700 dark:text-lime-200/80 mt-1 tabular-nums truncate">
              {completedCount} of {scopedTasks.length} completed
            </p>
          </div>

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => onNavigate('workspace', 'schedule')}
              className="text-left text-[11px] font-semibold text-slate-900 dark:text-lime-100 underline underline-offset-4 decoration-lime-600/70 hover:opacity-80 transition-opacity"
            >
              + Schedule on calendar
            </button>
            <div className="w-full h-2 rounded-full bg-slate-900/15 dark:bg-slate-950/60 overflow-hidden border border-lime-600/30">
              <div
                style={{ width: `${Math.max(completionPct, 6)}%` }}
                className="h-full rounded-full bg-lime-600 dark:bg-lime-400 transition-all duration-500"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Row 4: Compact All-Features Launcher Dashboard (Every Tool = 1 Click Button + Pin to Customize) */}
      <section
        data-tour="feature-hub"
        aria-label="All Features Launcher Hub"
        className="rounded-2xl border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-slate-950/80 p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-500 shrink-0" />
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Choose What You Need — All Features
                </h2>
                <InfoHint
                  title="Customizable Feature Launcher"
                  content="Every tool in StudyTrack AI is listed here as a single-click button. Click any card to jump directly to that feature, or tap the pin icon to keep your favorites at the top."
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Click any tile to launch that section directly · tap the pin icon to customize your
                favorites
              </p>
            </div>
          </div>

          {/* Compact Category Filter Strip */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${featureTiles.length})` },
                { id: 'pinned', label: `Pinned (${pinnedIds.length})` },
                { id: 'classes', label: 'Classes & Bot' },
                { id: 'google', label: 'Gmail & Cal' },
                { id: 'notes', label: 'Notes & Code' },
                { id: 'study', label: 'Study & 3D' },
              ] as Array<{ id: FeatureCategory; label: string }>
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setFeatureCategory(cat.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                  featureCategory === cat.id
                    ? 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 border-cyan-400/60'
                    : 'bg-slate-50 dark:bg-slate-900/70 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Compact Feature Button Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {visibleFeatures.map((feat) => {
            const isPinned = pinnedIds.includes(feat.id);
            return (
              <div
                key={feat.id}
                className="group relative rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-400/60 bg-slate-50/75 dark:bg-slate-900/75 hover:bg-white dark:hover:bg-slate-900 transition-all p-3 flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={feat.onClick}
                    className="flex items-start gap-2.5 text-left min-w-0 flex-1 focus:outline-none"
                  >
                    <span
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${feat.accentClass}`}
                    >
                      {feat.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-cyan-700 dark:group-hover:text-cyan-300 transition-colors leading-snug">
                        {feat.title}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug mt-0.5 line-clamp-2">
                        {feat.subtitle}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => togglePin(feat.id)}
                    aria-label={isPinned ? `Unpin ${feat.title}` : `Pin ${feat.title} to top`}
                    aria-pressed={isPinned}
                    className={`p-1 rounded-md transition-colors shrink-0 ${
                      isPinned
                        ? 'text-amber-500 dark:text-amber-400'
                        : 'text-slate-400 opacity-55 hover:opacity-100 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={feat.onClick}
                  className="pt-1.5 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 group-hover:text-cyan-700 dark:group-hover:text-cyan-300 transition-colors"
                >
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {feat.meta}
                  </span>
                  <span className="inline-flex items-center gap-0.5">
                    Open
                    <ArrowUpRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Row 5: Radial Quick Actions Hub + Switchable Workbench (Catch-Up Sprint / Mini Code Preview) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Interactive Radial Quick Actions Wheel */}
        <div className="lg:col-span-5 flex flex-col">
          <RadialQuickActionsHub
            onAddCatchUp={onOpenAddModal}
            onOpenSchedule={() => onNavigate('workspace', 'schedule')}
            onOpenMeetings={() => onNavigate('meetings')}
            onOpenLibrary={() => onNavigate('library', 'notebook')}
            onOpenVisualLab={() => onNavigate('studio')}
            onOpenThemeStudio={() => setThemeEditorOpen(true)}
            onOpenTutorSets={() => onNavigate('tutor', 'studysets')}
          />
        </div>

        {/* Right: Dual-Mode Compact Workbench (Catch-Up Sprint <-> Mini Code Preview & Editor) */}
        <div
          ref={workbenchRef}
          className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-slate-950/80 p-4 sm:p-5 flex flex-col justify-between gap-4"
        >
          {/* Workbench Mode Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setWorkbenchTab('sprint')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  workbenchTab === 'sprint'
                    ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-200 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                Pace &amp; Sprint
              </button>
              <button
                type="button"
                onClick={() => setWorkbenchTab('code')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  workbenchTab === 'code'
                    ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-200 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                Mini Code Preview
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('workspace', 'gmail')}
              className="text-[11px] font-semibold text-blue-700 dark:text-cyan-300 hover:underline inline-flex items-center gap-1"
            >
              <Mail className="w-3 h-3" />
              {hasGmailToken ? `${syncedEmailCount} Gmail Synced` : 'Connect Gmail'}
            </button>
          </div>

          {workbenchTab === 'code' ? (
            <MiniCodePreviewWidget
              courses={courses}
              onSaveSmartNote={onSaveSmartNote}
              onOpenFullStudio={() => onNavigate('tutor', 'studio')}
            />
          ) : (
            <div className="space-y-4 flex-1 flex flex-col">
              {/* 3-Column Study Pace Strip */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-3.5 grid grid-cols-3 gap-2">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Completed</p>
                  <p className="text-base sm:text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {completedCount} tasks
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Remaining</p>
                  <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                    {openTasks.length} tasks
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Est. Time</p>
                  <p className="text-base sm:text-lg font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
                    {totalHoursText}
                  </p>
                </div>
              </div>

              {/* Streamlined Today's Catch-Up Sprint */}
              <div className="space-y-3 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Today&apos;s Catch-Up Sprint
                    </h3>
                    <InfoHint
                      title="Smart Study Sprint"
                      content="Pick how many hours you have right now and generate a bite-sized, step-by-step plan from your open tasks."
                    />
                  </div>
                  {sprint && (
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {sprint.hoursAvailable}h plan
                    </span>
                  )}
                </div>

                <form onSubmit={handleBuildSprint} className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mr-1">
                      Time:
                    </span>
                    {[1, 2, 3, 4, 6].map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setHoursAvailable(h)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors tabular-nums ${
                          hoursAvailable === h
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {h}h
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={focusNote}
                      onChange={(e) => setFocusNote(e.target.value)}
                      placeholder="Optional focus: e.g. AIL1002 Python loops"
                      className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
                    />
                    <button
                      type="submit"
                      disabled={generatingSprint || openTasks.length === 0}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
                    >
                      {generatingSprint ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Planning...
                        </>
                      ) : (
                        'Build Sprint'
                      )}
                    </button>
                  </div>

                  {sprintError && (
                    <p className="text-xs font-medium text-red-700 dark:text-red-400" role="alert">
                      {sprintError}
                    </p>
                  )}
                </form>

                {sprint ? (
                  <div className="space-y-2.5 flex-1">
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {sprint.focusMessage}
                    </p>
                    <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl max-h-52 overflow-y-auto">
                      {sprint.steps.map((step) => (
                        <div
                          key={step.order}
                          className={`p-3 flex items-start gap-2.5 transition-colors ${
                            step.completed
                              ? 'bg-slate-50/70 dark:bg-slate-900/50'
                              : 'bg-white dark:bg-slate-950/60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onToggleSprintStep(step.order, step.taskId)}
                            aria-label={`Mark step ${step.order} complete`}
                            className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                              step.completed
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 dark:border-slate-600 hover:border-cyan-500'
                            }`}
                          >
                            {step.completed && <CheckCircle2 className="w-3 h-3" />}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p
                                className={`text-xs font-semibold truncate ${
                                  step.completed
                                    ? 'line-through text-slate-400'
                                    : 'text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {String(step.order).padStart(2, '0')}. {step.title}
                              </p>
                              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                {step.courseCode} · {step.durationMinutes}m
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                              {step.strategyTip}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="py-5 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 space-y-1">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      No active sprint yet
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                      Pick your free hours above and tap Build Sprint — or switch to Mini Code
                      Preview to run and save live code snippets.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Row 6: Compact Collapsible Accordion — Progress & Gap Analysis */}
      <section className="rounded-2xl border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-slate-950/80 overflow-hidden">
        <div className="px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setGapSectionOpen((v) => !v)}
            aria-expanded={gapSectionOpen}
            className="flex items-center gap-2.5 text-left min-w-0 flex-1"
          >
            <ChevronDown
              className={`w-4 h-4 text-slate-500 transition-transform shrink-0 ${
                gapSectionOpen ? 'rotate-180' : ''
              }`}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                  Progress &amp; Gap Analysis
                </h2>
                {progressReport && (
                  <span className="text-[11px] font-mono text-cyan-700 dark:text-cyan-300 tabular-nums">
                    {progressReport.prioritizedTopics.length} priority topics
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Cross-checks Gmail ({syncedEmailCount}), Zoom ({lectures.length}), guides (
                {modules.length}) &amp; tasks
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={analyzingProgress}
            onClick={handleAnalyzeProgress}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            {analyzingProgress ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                {progressReport ? 'Refresh Analysis' : 'Run Gap Analysis'}
              </>
            )}
          </button>
        </div>

        {gapSectionOpen && (
          <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-4">
            {progressError && (
              <p className="text-xs font-medium text-red-700 dark:text-red-400" role="alert">
                {progressError}
              </p>
            )}

            {!progressReport ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                Click &ldquo;Run Gap Analysis&rdquo; above to pinpoint which courses and topics need
                attention first, with direct links to your notes and lectures.
              </p>
            ) : (
              <div className="space-y-4">
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {progressReport.overallStatusSummary}
                </p>

                {progressReport.courseProgress.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {progressReport.courseProgress.map((cp) => (
                      <div
                        key={cp.courseCode}
                        className="border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-1 bg-slate-50/70 dark:bg-slate-900/60"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                            {cp.courseCode}
                          </span>
                          <span
                            className={`font-semibold ${
                              cp.statusLabel === 'Needs Focus'
                                ? 'text-red-600 dark:text-red-400'
                                : cp.statusLabel === 'Catching Up'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {cp.statusLabel}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-1">
                          {cp.courseTitle}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {cp.completedCount} done · {cp.openCount} open
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {progressReport.prioritizedTopics.map((item) => (
                    <div key={item.priorityRank} className="p-3.5 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                            #{item.priorityRank}
                          </span>
                          <span>·</span>
                          <span className="font-mono text-slate-700 dark:text-cyan-300">
                            {item.courseCode}
                          </span>
                          <span>·</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {item.topic}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onQuickStartCoach(item.courseCode, item.topic)}
                            className="px-2 py-1 text-[11px] font-medium text-cyan-800 dark:text-cyan-200 bg-cyan-50 dark:bg-cyan-500/15 hover:bg-cyan-100 dark:hover:bg-cyan-500/25 rounded-md transition-colors"
                          >
                            Coach Me
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickStartQuiz(item.courseCode, item.topic)}
                            className="px-2 py-1 text-[11px] font-medium text-indigo-800 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 rounded-md transition-colors"
                          >
                            Quiz Me
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {item.recommendedAction}
                      </p>
                      {item.linkedMaterials.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {item.linkedMaterials.map((mat, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => onOpenLinkedMaterial(mat)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:text-cyan-300 bg-blue-50 dark:bg-slate-800 hover:bg-blue-100 rounded-md"
                            >
                              <ExternalLink className="w-3 h-3" />
                              {mat.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Row 7: Compact Collapsible Accordion — Enrolled Courses & Workspace Data */}
      <section className="rounded-2xl border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-slate-950/80 overflow-hidden">
        <div className="px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setCoursesSectionOpen((v) => !v)}
            aria-expanded={coursesSectionOpen}
            className="flex items-center gap-2.5 text-left min-w-0 flex-1"
          >
            <ChevronDown
              className={`w-4 h-4 text-slate-500 transition-transform shrink-0 ${
                coursesSectionOpen ? 'rotate-180' : ''
              }`}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Enrolled Courses &amp; Account Backup Data
                </h2>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  ({courses.length})
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                All courses, notes, study sets &amp; meetings sync automatically to your Firestore
                account
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-cyan-300 bg-blue-50 dark:bg-cyan-500/15 hover:bg-blue-100 dark:hover:bg-cyan-500/25 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Course / Task
          </button>
        </div>

        {coursesSectionOpen && (
          <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
            {syncMessage && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {syncMessage}
              </p>
            )}

            {courses.length === 0 ? (
              <div className="py-5 text-center space-y-2">
                <BookOpen className="w-5 h-5 text-slate-400 mx-auto" />
                <p className="text-xs text-slate-500 dark:text-slate-400">No courses added yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {courses.map((course) => {
                  const openForCourse = tasks.filter(
                    (t) => t.courseCode === course.code && t.status !== 'Completed',
                  ).length;
                  return (
                    <div
                      key={course.id}
                      className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-bold text-slate-800 dark:text-cyan-300">
                            {course.code}
                          </span>
                          <span>·</span>
                          <span className="truncate">{course.lecturer}</span>
                          <span>·</span>
                          <span className="tabular-nums">{openForCourse} open</span>
                        </div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                          {course.title}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteCourse(course.id)}
                        aria-label={`Remove ${course.code}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busyReset}
                  onClick={async () => {
                    setBusyReset(true);
                    setSyncMessage(null);
                    try {
                      const res = await onSyncAmberCurriculum();
                      setSyncMessage(
                        `Synced Amber Academy: +${res.coursesAdded} courses, ${res.coursesUpdated} updated, +${res.tasksAdded} tasks.`,
                      );
                    } finally {
                      setBusyReset(false);
                    }
                  }}
                  className="font-medium text-blue-700 dark:text-cyan-300 hover:underline inline-flex items-center gap-1"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Sync Amber Curriculum
                </button>

                <button
                  type="button"
                  disabled={busyReset}
                  onClick={async () => {
                    setBusyReset(true);
                    try {
                      await onResetStarter();
                    } finally {
                      setBusyReset(false);
                    }
                  }}
                  className="font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Add Starter Modules
                </button>
              </div>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="font-medium text-slate-500 hover:text-red-600 dark:hover:text-red-400"
                >
                  Clear Workspace
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyReset}
                    onClick={async () => {
                      setBusyReset(true);
                      try {
                        await onClearAll();
                        setConfirmClear(false);
                      } finally {
                        setBusyReset(false);
                      }
                    }}
                    className="px-2.5 py-1 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-md"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Quick Deadline + Day-Before Google Calendar Reminder Modal */}
      <QuickDeadlineReminderModal
        isOpen={deadlineModalOpen}
        courses={courses}
        googleToken={googleToken}
        onClose={() => setDeadlineModalOpen(false)}
        onAddTask={onAddTask}
        onConnectGoogle={onConnectGoogle}
      />
    </div>
  );
}
