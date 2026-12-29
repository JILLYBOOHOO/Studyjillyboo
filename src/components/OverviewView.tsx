import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlarmClock,
  ArrowRight,
  BellRing,
  BookOpen,
  Box,
  Brain,
  Calendar,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Clapperboard,
  Clock,
  CloudCheck,
  CloudUpload,
  Code2,
  Compass,
  Dna,
  ExternalLink,
  Eye,
  FileText,
  Flame,
  FlaskConical,
  Gamepad2,
  GitBranch,
  GraduationCap,
  Hand,
  Headphones,
  HelpCircle,
  Layers,
  LayoutGrid,
  Link2,
  Loader2,
  Mail,
  Mic,
  Network,
  Palette,
  Play,
  Plus,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Search,
  SignalLow,
  SlidersHorizontal,
  Sparkles,
  Store,
  Target,
  Trash2,
  Users,
  Video,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import type { SessionCheckpoint } from '../lib/draftPersistence';
import { useNetworkResilience } from '../lib/usePWAAndNetwork';
import { useAccessibility } from './AccessibilityContext';
import { AllFeaturesWidgetHub } from './AllFeaturesWidgetHub';
import type { EvaluatedBadgeStatus, StudyLevelInfo } from '../lib/gamificationEngine';
import { GamificationShowcase } from './GamificationShowcase';
import { InfoHint, Tooltip } from './InfoTooltip';
import { InteractiveFeatureMap } from './InteractiveFeatureMap';
import { QuickDeadlineReminderModal } from './QuickDeadlineReminderModal';
import { SmartLearningEngineBar } from './SmartLearningEngineBar';
import type {
  AdaptiveDnaModality,
  AdaptiveDnaProfile,
  CatchUpSprint,
  ClassworkItem,
  Course,
  GamificationEventRecord,
  IngestedLearningBundle,
  LearnerStyle,
  LectureAnalysis,
  LinkedMaterialRef,
  ModuleGuide,
  ProgressReport,
  SmartNoteCard,
  StudySetRecord,
  StudyShortItem,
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
  | 'simlabs'
  | 'code';

export interface OverviewGamificationSummary {
  streakDays: number;
  longestStreakDays: number;
  streakFreezes?: number;
  freezeDates?: string[];
  atRiskYesterday?: boolean;
  totalXp: number;
  level: StudyLevelInfo;
  badges: EvaluatedBadgeStatus[];
  unlockedCount: number;
  tutorEngagementCount: number;
  libraryEngagementCount: number;
  meetingsEngagementCount: number;
  roadmapsCount: number;
  mistakesCount?: number;
  activeDates: string[];
  recentEvents: GamificationEventRecord[];
}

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
  gamification: OverviewGamificationSummary;
  onBuyStreakFreeze?: () => Promise<void>;
  onApplyYesterdayFreeze?: () => Promise<void>;
  activeLearningBundle?: IngestedLearningBundle | null;
  onChangeLearningBundle?: (b: IngestedLearningBundle | null) => void;
  onOpen3DWithPrompt?: (prompt: string) => void;
  onOpenAudioCoach?: (topic: string, courseCode: string) => void;
  onCreateStudySet?: (set: Omit<StudySetRecord, 'id' | 'createdAt'>) => Promise<string>;
  onSaveStudyShorts?: (
    items: Array<Omit<StudyShortItem, 'id' | 'createdAt'> & { id?: string; createdAt?: string }>,
  ) => Promise<string[]>;
  dnaProfile?: AdaptiveDnaProfile;
  onRecordDnaSignal?: (mod: AdaptiveDnaModality, topic: string, correct: boolean) => void;
  powerToolsEnabled?: boolean;
  preferredVibe?: LearnerStyle;
  onChangePreferredVibe?: (vibe: LearnerStyle) => void;
  externalDeadlineTick?: number;
  onOpenGlobalDrop?: () => void;
  onOpenSettings?: () => void;
}

interface SearchableFeatureItem {
  id: string;
  title: string;
  subtitle: string;
  onClick: () => void;
}

interface CompactToolTile {
  id: string;
  label: string;
  hint: string;
  icon: ReactNode;
  iconColorClass: string;
  onClick: () => void;
}

const PINNED_STORAGE_KEY = 'studytrack_pinned_features_v1';
const WIDGET_TILES_STORAGE_KEY = 'studytrack_overview_tiles_v3';
const DEFAULT_PINNED_IDS = [
  'mastery-roadmap',
  'meeting-bot',
  'deadline-reminder',
  'notes-any-format',
  'mini-code',
  'theme-studio',
];

const DEFAULT_VISIBLE_TILE_IDS = [
  'shorts',
  'quizzes',
  'cards',
  '3d-lab',
  'code-lab',
  'maps',
  'ai-tutor',
  'games',
  'notes',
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
  gamification,
  onConnectGoogle,
  onResetStarter,
  onSyncAmberCurriculum,
  onQuickStartCoach,
  onQuickStartQuiz,
  onClearAll,
  onBuyStreakFreeze,
  onApplyYesterdayFreeze,
  activeLearningBundle = null,
  onChangeLearningBundle,
  onOpen3DWithPrompt,
  onOpenAudioCoach,
  onCreateStudySet,
  onSaveStudyShorts,
  dnaProfile,
  onRecordDnaSignal,
  powerToolsEnabled = false,
  preferredVibe = 'visual',
  onChangePreferredVibe,
  externalDeadlineTick = 0,
  onOpenGlobalDrop,
  onOpenSettings,
}: OverviewViewProps) {
  const { setThemeEditorOpen, voiceNavEnabled, setVoiceNavEnabled, textScale } = useAccessibility();
  const network = useNetworkResilience();
  const mapSectionRef = useRef<HTMLDivElement | null>(null);

  const [quickQuery, setQuickQuery] = useState('');
  const [selectedCourseCode, setSelectedCourseCode] = useState<string>('ALL');
  const [deadlineModalOpen, setDeadlineModalOpen] = useState(false);
  const [widgetPickerOpen, setWidgetPickerOpen] = useState(false);
  const [mapSectionOpen, setMapSectionOpen] = useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);

  useEffect(() => {
    if (externalDeadlineTick > 0) {
      setDeadlineModalOpen(true);
    }
  }, [externalDeadlineTick]);

  const [visibleTileIds, setVisibleTileIds] = useState<string[]>(() => {
    try {
      const raw =
        typeof window !== 'undefined' ? window.localStorage.getItem(WIDGET_TILES_STORAGE_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter((x) => typeof x === 'string');
        }
      }
    } catch {
      // Fallback to default compact tiles
    }
    return DEFAULT_VISIBLE_TILE_IDS;
  });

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

  const toggleVisibleTile = (id: string) => {
    setVisibleTileIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        window.localStorage.setItem(WIDGET_TILES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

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

  const openMiniCodePanel = useCallback(() => {
    onNavigate('studio', 'code');
  }, [onNavigate]);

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

  // Compute Mastery % from completed tasks + empirical Adaptive Learning DNA retention when available
  const masteryPct = useMemo(() => {
    const dnaEntries = dnaProfile?.modalities
      ? Object.values(dnaProfile.modalities).filter((s) => s.attempts > 0)
      : [];
    if (dnaEntries.length > 0) {
      const avgDna =
        dnaEntries.reduce((acc, s) => acc + s.masteryScore, 0) / dnaEntries.length;
      return scopedTasks.length > 0
        ? Math.round(avgDna * 0.65 + completionPct * 0.35)
        : Math.round(avgDna);
    }
    return completionPct;
  }, [dnaProfile, completionPct, scopedTasks.length]);

  // Determine the active "Continue learning" module/course/task
  const continueLearningItem = useMemo(() => {
    if (scopedModules.length > 0) {
      const mod = scopedModules[0];
      const course = courses.find((c) => c.code === mod.courseCode);
      const courseTasks = tasks.filter((t) => t.courseCode === mod.courseCode);
      const courseDone = courseTasks.filter((t) => t.status === 'Completed').length;
      const pct =
        courseTasks.length > 0 ? Math.round((courseDone / courseTasks.length) * 100) : completionPct;
      return {
        courseTitle: course?.title || mod.courseCode,
        subtitle: `${mod.courseCode} · ${mod.title}`,
        pct: Math.max(pct, 12),
        onResume: () =>
          onOpenLinkedMaterial({ kind: 'module', targetId: mod.id, label: mod.title }),
      };
    }
    if (openTasks.length > 0) {
      const t = openTasks[0];
      return {
        courseTitle: t.courseTitle || t.courseCode,
        subtitle: `${t.courseCode} · ${t.title}`,
        pct: completionPct,
        onResume: () => onNavigate('classwork'),
      };
    }
    if (courses.length > 0) {
      const c = selectedCourseCode !== 'ALL'
        ? courses.find((item) => item.code === selectedCourseCode) || courses[0]
        : courses[0];
      return {
        courseTitle: c.title,
        subtitle: `${c.code} · Ready to study with Tutor or Visual Lab`,
        pct: completionPct,
        onResume: () => onQuickStartCoach(c.code, c.title),
      };
    }
    return {
      courseTitle: 'StudyTrack Learning Workspace',
      subtitle: 'Upload any course file above or add a course to track progress',
      pct: 0,
      onResume: onOpenAddModal,
    };
  }, [
    scopedModules,
    courses,
    tasks,
    openTasks,
    completionPct,
    selectedCourseCode,
    onOpenLinkedMaterial,
    onNavigate,
    onQuickStartCoach,
    onOpenAddModal,
  ]);

  // Complete catalog of customizable tool tiles for the 5x2 Learning Hub grid
  const allToolTiles: CompactToolTile[] = useMemo(
    () => [
      {
        id: 'shorts',
        label: 'Study Shorts',
        hint: 'Swipe micro-lessons',
        icon: <Clapperboard className="w-4 h-4" />,
        iconColorClass: 'text-rose-600 dark:text-rose-400',
        onClick: () => onNavigate('tutor', 'shorts'),
      },
      {
        id: 'quizzes',
        label: 'Practice & Quizzes',
        hint: 'Practice until mastery',
        icon: <Target className="w-4 h-4" />,
        iconColorClass: 'text-violet-600 dark:text-violet-400',
        onClick: () => onNavigate('tutor', 'quiz'),
      },
      {
        id: 'cards',
        label: 'Flashcards (Cards)',
        hint: `${studySetsCount} Study Sets`,
        icon: <Layers className="w-4 h-4" />,
        iconColorClass: 'text-red-600 dark:text-red-400',
        onClick: () => onNavigate('tutor', 'studysets'),
      },
      {
        id: '3d-lab',
        label: '3D & Sim Labs',
        hint: 'Explodable 3D & Anatomy',
        icon: <Box className="w-4 h-4" />,
        iconColorClass: 'text-sky-600 dark:text-sky-400',
        onClick: () => onNavigate('studio'),
      },
      {
        id: 'code-lab',
        label: 'Code Lab',
        hint: 'Live HTML/JS/Python preview',
        icon: <Code2 className="w-4 h-4" />,
        iconColorClass: 'text-amber-700 dark:text-amber-400',
        onClick: openMiniCodePanel,
      },
      {
        id: 'maps',
        label: 'Learning Maps',
        hint: 'Knowledge & Syllabus Map',
        icon: <Network className="w-4 h-4" />,
        iconColorClass: 'text-purple-600 dark:text-purple-400',
        onClick: () => onNavigate('tutor', 'kmap'),
      },
      {
        id: 'ai-tutor',
        label: 'AI Tutor (7 Modes)',
        hint: 'Chat, Voice, Socratic & Coach',
        icon: <Brain className="w-4 h-4" />,
        iconColorClass: 'text-fuchsia-600 dark:text-fuchsia-400',
        onClick: () => onNavigate('tutor', 'qa'),
      },
      {
        id: 'games',
        label: 'Games & Duels',
        hint: 'Boss Rush & Study Buddies',
        icon: <Gamepad2 className="w-4 h-4" />,
        iconColorClass: 'text-amber-600 dark:text-amber-400',
        onClick: () => onNavigate('tutor', 'bossrush'),
      },
      {
        id: 'notes',
        label: 'Notes & Notebook',
        hint: `${notesCount} Smart Notes`,
        icon: <FileText className="w-4 h-4" />,
        iconColorClass: 'text-orange-600 dark:text-orange-400',
        onClick: () => onNavigate('library', 'notebook'),
      },
      {
        id: 'audio',
        label: 'Audio Coach',
        hint: 'Story Coach & Replay',
        icon: <Headphones className="w-4 h-4" />,
        iconColorClass: 'text-teal-600 dark:text-teal-400',
        onClick: () => onNavigate('tutor', 'audio'),
      },
      {
        id: 'classes',
        label: 'Live Class AI',
        hint: `${meetingsCount} Meetings & Zoom`,
        icon: <Video className="w-4 h-4" />,
        iconColorClass: 'text-pink-600 dark:text-pink-400',
        onClick: () => onNavigate('meetings'),
      },
      {
        id: 'planner',
        label: 'Planner',
        hint: 'Weekly Calendar schedule',
        icon: <CalendarClock className="w-4 h-4" />,
        iconColorClass: 'text-amber-700 dark:text-amber-300',
        onClick: () => onNavigate('workspace', 'schedule'),
      },
      {
        id: 'dna',
        label: 'Learning DNA',
        hint: 'Best study style analytics',
        icon: <Dna className="w-4 h-4" />,
        iconColorClass: 'text-fuchsia-600 dark:text-fuchsia-400',
        onClick: () => onNavigate('tutor', 'dna'),
      },
      {
        id: 'sim-labs',
        label: 'Sim Labs',
        hint: 'Nursing, Cyber, Net & Chem',
        icon: <FlaskConical className="w-4 h-4" />,
        iconColorClass: 'text-emerald-600 dark:text-emerald-400',
        onClick: () => onNavigate('studio', 'simlabs'),
      },
      {
        id: 'teach-ai',
        label: 'Teach AI',
        hint: 'Explain to spot gaps',
        icon: <Brain className="w-4 h-4" />,
        iconColorClass: 'text-violet-600 dark:text-violet-400',
        onClick: () => onNavigate('tutor', 'teachai'),
      },
      {
        id: 'exam-sos',
        label: 'Exam SOS',
        hint: 'Countdown cram triage',
        icon: <AlarmClock className="w-4 h-4" />,
        iconColorClass: 'text-red-600 dark:text-red-400',
        onClick: () => onNavigate('tutor', 'examsos'),
      },
      {
        id: 'camera-tutor',
        label: 'Camera Tutor',
        hint: 'Point at books or math',
        icon: <Camera className="w-4 h-4" />,
        iconColorClass: 'text-cyan-600 dark:text-cyan-400',
        onClick: () => onNavigate('tutor', 'camera'),
      },
      {
        id: 'marketplace',
        label: 'Share Quizzes & Decks',
        hint: 'Quizlet-style library',
        icon: <Store className="w-4 h-4" />,
        iconColorClass: 'text-blue-600 dark:text-blue-400',
        onClick: () => onNavigate('tutor', 'marketplace'),
      },
      {
        id: 'community-qna',
        label: 'Community Q&A',
        hint: 'Post & answer questions',
        icon: <HelpCircle className="w-4 h-4" />,
        iconColorClass: 'text-teal-600 dark:text-teal-400',
        onClick: () => onNavigate('tutor', 'community_qna'),
      },
      {
        id: 'syllabus-map',
        label: 'Syllabus Map',
        hint: `${gamification.roadmapsCount} roadmaps`,
        icon: <Compass className="w-4 h-4" />,
        iconColorClass: 'text-sky-600 dark:text-sky-400',
        onClick: () => onNavigate('tutor', 'roadmap'),
      },
      {
        id: 'skill-tree',
        label: 'Skill Tree',
        hint: 'Weakness & error vault',
        icon: <GitBranch className="w-4 h-4" />,
        iconColorClass: 'text-orange-600 dark:text-orange-400',
        onClick: () => onNavigate('tutor', 'mistakes'),
      },
      {
        id: 'duels',
        label: 'Study Buddies & Duels',
        hint: 'Invite friends & race',
        icon: <Users className="w-4 h-4" />,
        iconColorClass: 'text-indigo-600 dark:text-indigo-400',
        onClick: () => onNavigate('tutor', 'duels'),
      },
      {
        id: 'mastery-academy',
        label: 'Knowledge & Mastery Library',
        hint: 'All majors, citations, code & languages',
        icon: <GraduationCap className="w-4 h-4" />,
        iconColorClass: 'text-blue-600 dark:text-cyan-400',
        onClick: () => onNavigate('library', 'academy'),
      },
      {
        id: 'dev-library',
        label: 'Databases & Scholarships',
        hint: 'PubMed, .gov grants & docs',
        icon: <BookOpen className="w-4 h-4" />,
        iconColorClass: 'text-teal-600 dark:text-teal-400',
        onClick: () => onNavigate('library', 'resources'),
      },
      {
        id: 'deadline-alert',
        label: '24h Alert',
        hint: `${urgentCount} urgent due`,
        icon: <BellRing className="w-4 h-4" />,
        iconColorClass: 'text-amber-600 dark:text-amber-400',
        onClick: () => setDeadlineModalOpen(true),
      },
      {
        id: 'theme-studio',
        label: 'Theme Studio',
        hint: `WCAG · ${Math.round(textScale * 100)}% text`,
        icon: <Palette className="w-4 h-4" />,
        iconColorClass: 'text-purple-600 dark:text-purple-400',
        onClick: () => setThemeEditorOpen(true),
      },
      {
        id: 'voice-nav',
        label: 'Voice Nav',
        hint: voiceNavEnabled ? 'Listening active' : 'Hands-free commands',
        icon: <Mic className="w-4 h-4" />,
        iconColorClass: voiceNavEnabled
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-slate-600 dark:text-slate-300',
        onClick: () => setVoiceNavEnabled(!voiceNavEnabled),
      },
      {
        id: 'gmail-sync',
        label: 'Gmail & Apps',
        hint: hasGmailToken ? `${syncedEmailCount} synced` : 'Connect inbox',
        icon: <Mail className="w-4 h-4" />,
        iconColorClass: 'text-sky-600 dark:text-sky-400',
        onClick: () => onNavigate('workspace', 'gmail'),
      },
      {
        id: 'clipper',
        label: 'Web Clipper',
        hint: 'Save web snippets',
        icon: <Puzzle className="w-4 h-4" />,
        iconColorClass: 'text-violet-600 dark:text-violet-400',
        onClick: () => onNavigate('library', 'extension'),
      },
    ],
    [
      onNavigate,
      openMiniCodePanel,
      studySetsCount,
      notesCount,
      meetingsCount,
      gamification.roadmapsCount,
      urgentCount,
      textScale,
      setThemeEditorOpen,
      voiceNavEnabled,
      setVoiceNavEnabled,
      hasGmailToken,
      syncedEmailCount,
    ],
  );

  const availableToolTiles = useMemo(() => {
    if (powerToolsEnabled) return allToolTiles;
    const powerIds = new Set(['clipper']);
    return allToolTiles.filter((t) => !powerIds.has(t.id));
  }, [allToolTiles, powerToolsEnabled]);

  const visibleToolTiles = useMemo(() => {
    const selected = availableToolTiles.filter((t) => visibleTileIds.includes(t.id));
    return selected.length > 0 ? selected : availableToolTiles.slice(0, 11);
  }, [availableToolTiles, visibleTileIds]);

  // Instant-jump directory for the top search box across every app feature
  const searchableFeatures: SearchableFeatureItem[] = useMemo(
    () => [
      {
        id: 'learning-dna',
        title: 'Adaptive Learning DNA',
        subtitle: 'Discovers which teaching modality gives you the highest retention',
        onClick: () => onNavigate('tutor', 'dna'),
      },
      {
        id: 'universal-kmap',
        title: 'Universal Knowledge Map',
        subtitle: 'Connect concepts across courses into one interactive graph',
        onClick: () => onNavigate('tutor', 'kmap'),
      },
      {
        id: 'virtual-sim-labs',
        title: 'Virtual Simulation Labs',
        subtitle: 'Interactive Nursing, Networking, Security, Chemistry, Electronics & Code labs',
        onClick: () => onNavigate('studio', 'simlabs'),
      },
      {
        id: 'teach-ai',
        title: 'Teach the AI (Feynman Mode)',
        subtitle: 'Teach a beginner AI persona aloud or via text to spot gaps',
        onClick: () => onNavigate('tutor', 'teachai'),
      },
      {
        id: 'emergency-exam',
        title: 'Emergency Exam Mode',
        subtitle: 'Hours-remaining triage schedule & high-yield survival quiz',
        onClick: () => onNavigate('tutor', 'examsos'),
      },
      {
        id: 'camera-tutor',
        title: 'Live Camera Tutor',
        subtitle: 'Point webcam or upload textbook/diagram photos for instant help',
        onClick: () => onNavigate('tutor', 'camera'),
      },
      {
        id: 'marketplace',
        title: 'Share Quizzes, Exams & Study Decks',
        subtitle: 'Publish & take Quizlet-style flashcards, quizzes & practice exams',
        onClick: () => onNavigate('tutor', 'marketplace'),
      },
      {
        id: 'community-qna',
        title: 'Community Q&A Board',
        subtitle: 'Post study questions, upvote explanations & verify sources',
        onClick: () => onNavigate('tutor', 'community_qna'),
      },
      {
        id: 'meeting-bot',
        title: 'Live Class Bot & Chat Monitor',
        subtitle: 'Zoom, Webex, Google Meet & Teams captions & notes',
        onClick: () => onNavigate('meetings'),
      },
      {
        id: 'ai-integrations',
        title: 'Connect AI & Study Apps',
        subtitle: 'ChatGPT, Claude, Notion, Quizlet, Grammarly & Workspace',
        onClick: () => onNavigate('workspace', 'integrations'),
      },
      {
        id: 'deadline-reminder',
        title: 'Deadline + 24h Reminder',
        subtitle: 'Due dates synced to Google Calendar',
        onClick: () => setDeadlineModalOpen(true),
      },
      {
        id: 'weekly-schedule',
        title: 'Weekly Drag Schedule',
        subtitle: 'Calendar blocks and time slots',
        onClick: () => onNavigate('workspace', 'schedule'),
      },
      {
        id: 'gmail-sync',
        title: 'Gmail Sync & Inbox Scanner',
        subtitle: 'Detect lecturer emails and deadlines',
        onClick: () => onNavigate('workspace', 'gmail'),
      },
      {
        id: 'notes-any-format',
        title: 'Notes in Any Format',
        subtitle: 'Text, voice memos, images, PDFs & audio',
        onClick: () => onNavigate('library', 'notebook'),
      },
      {
        id: 'mini-code',
        title: 'Mini Code Editor & Preview',
        subtitle: 'Live HTML/CSS/JS/Python sandbox',
        onClick: openMiniCodePanel,
      },
      {
        id: 'study-sets',
        title: 'Study Sets & Voice Typing',
        subtitle: 'Flashcards, spaced repetition & voice dictation',
        onClick: () => onNavigate('tutor', 'studysets'),
      },
      {
        id: 'smart-quiz',
        title: 'Smart Quiz & Coach',
        subtitle: 'Visual step-by-step quiz mastery loop',
        onClick: () => onNavigate('tutor', 'quiz'),
      },
      {
        id: 'visual-3d',
        title: '3D Visual Lab, Holograms & Anatomy',
        subtitle: 'Explodable 3D Digital Twin models & CodePen line-by-line',
        onClick: () => onNavigate('studio'),
      },
      {
        id: 'study-shorts-feed',
        title: 'Study Shorts & Bug Fix',
        subtitle: 'Swipe micro-lessons, code debugging & quick quiz',
        onClick: () => onNavigate('tutor', 'shorts'),
      },
      {
        id: 'mistake-skill-tree',
        title: 'Skill Tree & Mistake Vault',
        subtitle: 'Visual mastery constellation & error review log',
        onClick: () => onNavigate('tutor', 'mistakes'),
      },
      {
        id: 'boss-rush-gauntlet',
        title: '60s Boss Rush Gauntlet',
        subtitle: 'Timed 60-second sprint with combo XP',
        onClick: () => onNavigate('tutor', 'bossrush'),
      },
      {
        id: 'live-classmate-duels',
        title: 'Study Buddies & Live Duels',
        subtitle: 'Save friends, send duel invites & race head-to-head on quizzes',
        onClick: () => onNavigate('tutor', 'duels'),
      },
      {
        id: 'audio-story-coach',
        title: 'Audio Story Coach & Replay',
        subtitle: 'Event MC, World Cup & gossip audio explanations',
        onClick: () => onNavigate('tutor', 'audio'),
      },
      {
        id: 'mastery-academy-search',
        title: 'All-Majors Knowledge & Mastery Library',
        subtitle: 'Business, Accounting, Economics, Education, Engineering/Energy, Nursing & Healthcare, AI/Tech, Algebra/Calculus/Stats, Grammar/Citations & 9 Languages',
        onClick: () => onNavigate('library', 'academy'),
      },
      {
        id: 'dev-ai-resources',
        title: 'Medical, Academic DBs & .gov Scholarships',
        subtitle: 'PubMed, OpenAlex books, MedlinePlus NIH, .gov grants & Dev Docs',
        onClick: () => onNavigate('library', 'resources'),
      },
      {
        id: 'mastery-roadmap',
        title: 'Syllabus & Topic Map',
        subtitle: 'Upload any syllabus -> interactive learning map & playlists',
        onClick: () => onNavigate('tutor', 'roadmap'),
      },
      {
        id: 'upload-library',
        title: 'Upload Zoom, PDFs & Annotations',
        subtitle: 'Analyze PDFs, lectures & highlights',
        onClick: () => onNavigate('library', 'materials'),
      },
      {
        id: 'classwork-tracker',
        title: 'Classwork & Backlog Board',
        subtitle: 'All assignments, labs & due dates',
        onClick: () => onNavigate('classwork'),
      },
      {
        id: 'theme-studio',
        title: 'WCAG Theme, Wallpaper & Fonts',
        subtitle: 'Dark/light, custom themes, text size & contrast checker',
        onClick: () => setThemeEditorOpen(true),
      },
      {
        id: 'google-docs',
        title: 'Google Docs Sync & Export',
        subtitle: 'Import notes and export guides',
        onClick: () => onNavigate('workspace', 'docs'),
      },
      {
        id: 'chrome-clipper',
        title: 'Chrome Smart Clipper',
        subtitle: 'Save web snippets straight into Study Vault',
        onClick: () => onNavigate('library', 'extension'),
      },
    ],
    [onNavigate, openMiniCodePanel, setThemeEditorOpen],
  );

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

    for (const f of searchableFeatures) {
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
  }, [quickQuery, searchableFeatures, tasks, lectures, modules, courses, onNavigate, onOpenLinkedMaterial]);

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

  const rawFirst = studentName.split(' ')[0] || 'Student';
  const firstName = rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1);
  const nextUpcomingTask = openTasks[0] || null;
  const streakSquares = Math.min(5, Math.max(0, gamification.streakDays || 0));

  const quickCaptureActions = [
    {
      id: 'upload-material',
      label: 'Upload Material',
      icon: <CloudUpload className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />,
      onClick: () => (onOpenGlobalDrop ? onOpenGlobalDrop() : onNavigate('library', 'materials')),
    },
    {
      id: 'record-transcribe',
      label: 'Record / Transcribe',
      icon: <Video className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />,
      onClick: () => onNavigate('meetings'),
    },
    {
      id: 'scan-capture',
      label: 'Scan / Capture',
      icon: <Camera className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />,
      onClick: () => onNavigate('tutor', 'camera'),
    },
    {
      id: 'paste-code',
      label: 'Paste Code',
      icon: <Code2 className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />,
      onClick: openMiniCodePanel,
    },
    {
      id: 'add-link',
      label: 'Add Link',
      icon: <Link2 className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />,
      onClick: () => onNavigate('library', 'resources'),
    },
    {
      id: 'create-topic',
      label: 'Create from Topic',
      icon: <Sparkles className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />,
      onClick: () => {
        const el = document.getElementById('smart-engine-prompt');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
        }
      },
    },
  ];

  const learningStyleOptions: Array<{
    id: LearnerStyle;
    label: string;
    icon: ReactNode;
  }> = [
    { id: 'auditory', label: 'Auditory', icon: <Headphones className="w-3.5 h-3.5" /> },
    { id: 'visual', label: 'Visual', icon: <Eye className="w-3.5 h-3.5" /> },
    { id: 'hands_on', label: 'Hands-On', icon: <Hand className="w-3.5 h-3.5" /> },
    { id: 'reading', label: 'Reading', icon: <BookOpen className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Row 1: Editorial Greeting + Delicate Gold Botanical Motif */}
      <section
        data-tour="overview-command"
        aria-label="Greeting and Start Hero"
        className="space-y-2.5 sm:space-y-3 relative"
      >
        <div className="relative flex items-start justify-between gap-2 pt-0.5">
          <div className="space-y-0.5 min-w-0 z-10">
            <h1 className="font-editorial text-[26px] sm:text-4xl font-bold tracking-tight text-stone-900 dark:text-white leading-tight">
              Hi, {firstName} <span aria-hidden="true">👋</span>
            </h1>
            <p className="font-editorial italic text-xs sm:text-base text-stone-600 dark:text-slate-300 leading-snug">
              Your intelligent study companion
            </p>
          </div>

          {/* Delicate Champagne-Gold Botanical Leaf Corner Accent */}
          <svg
            aria-hidden="true"
            viewBox="0 0 180 86"
            className="w-28 sm:w-44 h-12 sm:h-20 shrink-0 -mr-2 -mt-1 opacity-90 pointer-events-none select-none"
            fill="none"
          >
            <path
              d="M172 78C145 48 112 24 62 12"
              stroke="url(#goldLeafStroke)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              d="M158 70C142 36 108 16 42 26C78 36 122 46 158 70Z"
              fill="url(#goldLeafFill)"
              fillOpacity="0.34"
              stroke="url(#goldLeafStroke)"
              strokeWidth="1.1"
            />
            <path
              d="M168 74C160 40 132 14 96 6C116 26 144 48 168 74Z"
              fill="url(#goldLeafFill)"
              fillOpacity="0.28"
              stroke="url(#goldLeafStroke)"
              strokeWidth="1.1"
            />
            <path
              d="M148 76C120 46 82 40 28 54C68 58 112 64 148 76Z"
              fill="url(#goldLeafFill)"
              fillOpacity="0.24"
              stroke="url(#goldLeafStroke)"
              strokeWidth="1"
            />
            <defs>
              <linearGradient id="goldLeafStroke" x1="28" y1="6" x2="172" y2="78" gradientUnits="userSpaceOnUse">
                <stop stopColor="#B4831D" />
                <stop offset="0.5" stopColor="#DFBA5E" />
                <stop offset="1" stopColor="#9D6E12" />
              </linearGradient>
              <linearGradient id="goldLeafFill" x1="28" y1="6" x2="168" y2="76" gradientUnits="userSpaceOnUse">
                <stop stopColor="#F5DE93" />
                <stop offset="1" stopColor="#C9992D" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        {/* Row 2: Horizontal Hero Card even on mobile — START HERE · Upload Your Syllabus */}
        <div className="ivory-hero-card rounded-2xl sm:rounded-3xl p-3 sm:p-6 overflow-hidden">
          <div className="grid grid-cols-12 gap-2.5 sm:gap-6 items-center">
            {/* Custom Vector Illustration: Mortarboard Cap, Bound Books & Syllabus Card */}
            <div className="col-span-5 flex items-center justify-center">
              <svg
                viewBox="0 0 260 170"
                className="w-full max-w-[144px] sm:max-w-[235px] h-auto drop-shadow-[0_10px_18px_rgba(92,70,28,0.16)]"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                {/* Sparkles */}
                <path
                  d="M28 24L31 33L40 36L31 39L28 48L25 39L16 36L25 33L28 24Z"
                  fill="#D4AF37"
                />
                <path
                  d="M52 14L54 19L59 21L54 23L52 28L50 23L45 21L50 19L52 14Z"
                  fill="#E5C158"
                />

                {/* Bottom Stacked Books */}
                <rect x="30" y="122" width="128" height="24" rx="5" fill="#2A241A" stroke="#C59B27" strokeWidth="1.4" />
                <rect x="38" y="127" width="112" height="14" rx="2.5" fill="#FAF4E6" />
                <rect x="36" y="100" width="118" height="22" rx="5" fill="#C9992D" stroke="#8C6413" strokeWidth="1.2" />
                <rect x="44" y="105" width="102" height="12" rx="2" fill="#FFFDF8" />

                {/* Graduation Mortarboard Cap */}
                <path d="M98 48C78 48 62 56 62 67V84C62 91 78 96 98 96C118 96 134 91 134 84V67C134 56 118 48 98 48Z" fill="#2E2922" />
                <path d="M98 22L166 46L98 70L30 46L98 22Z" fill="#3D372E" stroke="#D4AF37" strokeWidth="1.4" strokeLinejoin="round" />
                <ellipse cx="98" cy="46" rx="7" ry="4" fill="#D4AF37" />
                {/* Tassel */}
                <path d="M98 46L52 62V86" stroke="#D4AF37" strokeWidth="2.4" strokeLinecap="round" />
                <rect x="47" y="84" width="10" height="16" rx="4" fill="#E6BE53" stroke="#9C6E15" strokeWidth="1" />

                {/* Upright Syllabus Checklist Card */}
                <g transform="rotate(6 188 106)">
                  <rect x="134" y="54" width="94" height="102" rx="12" fill="#FFFDF8" stroke="#D5C49E" strokeWidth="1.6" />
                  <text x="150" y="75" fill="#292524" fontSize="10.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif" letterSpacing="0.8">
                    SYLLABUS
                  </text>
                  {/* Checkboxes */}
                  <rect x="148" y="87" width="14" height="14" rx="3.5" fill="#FDF3D7" stroke="#D49B27" strokeWidth="1.3" />
                  <path d="M151 94L154 97L159 91" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  <rect x="168" y="91" width="44" height="5" rx="2.5" fill="#D6CEC0" />

                  <rect x="148" y="109" width="14" height="14" rx="3.5" fill="#FDF3D7" stroke="#D49B27" strokeWidth="1.3" />
                  <path d="M151 116L154 119L159 113" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  <rect x="168" y="113" width="38" height="5" rx="2.5" fill="#D6CEC0" />

                  <rect x="148" y="131" width="14" height="14" rx="3.5" fill="#FDF3D7" stroke="#D49B27" strokeWidth="1.3" />
                  <path d="M151 138L154 141L159 135" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  <rect x="168" y="135" width="46" height="5" rx="2.5" fill="#D6CEC0" />
                </g>
              </svg>
            </div>

            {/* Hero Copy + Primary Dark/Gold Action Button */}
            <div className="col-span-7 space-y-1.5 sm:space-y-2.5 text-left min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.16em] text-amber-800 dark:text-amber-300">
                Start Here
              </p>
              <h2 className="font-editorial text-[19px] sm:text-3xl font-bold text-stone-950 dark:text-white leading-[1.12]">
                Upload Your Syllabus
              </h2>
              <p className="text-[11px] sm:text-sm text-stone-700 dark:text-slate-300 max-w-xl leading-snug">
                Get a tailored study guide, quizzes, flashcards, shorts &amp; games based on your
                learning style.
              </p>
              <div className="pt-0.5 sm:pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onOpenGlobalDrop ? onOpenGlobalDrop() : onNavigate('tutor', 'roadmap')
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-5 py-2 rounded-full bg-[#1C1812] hover:bg-[#2c251b] dark:bg-amber-500 dark:hover:bg-amber-400 text-[#FAF7F0] dark:text-stone-950 text-[10.5px] sm:text-sm font-semibold border border-amber-500/45 shadow-md transition-all max-w-full"
                >
                  <CloudUpload className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 dark:text-stone-950 shrink-0" />
                  <span className="truncate">Upload Syllabus &amp; Build My Plan</span>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Row 3: Your Learning Style Single-Row 5-Chip Strip */}
        <div className="ivory-card rounded-2xl p-2.5 sm:px-4 sm:py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Brain className="w-4 h-4" />
            </div>
            <div className="flex items-baseline gap-2 lg:block">
              <p className="text-xs sm:text-sm font-bold text-stone-900 dark:text-white leading-tight">
                Your Learning Style
              </p>
              <p className="text-[10.5px] sm:text-[11px] text-stone-500 dark:text-slate-400">
                Personalize anytime
              </p>
            </div>
          </div>

          <div
            role="radiogroup"
            aria-label="Choose your preferred learning style"
            className="grid grid-cols-5 gap-1 sm:gap-1.5 flex-1 lg:max-w-xl"
          >
            {learningStyleOptions.map((opt) => {
              const active = preferredVibe === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    onChangePreferredVibe?.(opt.id);
                    const mod: AdaptiveDnaModality =
                      opt.id === 'auditory'
                        ? 'audio_story'
                        : opt.id === 'hands_on'
                          ? 'sim_labs'
                          : opt.id === 'reading'
                            ? 'flashcards'
                            : 'visual_3d';
                    onRecordDnaSignal?.(mod, 'Preference Selected', true);
                  }}
                  className={`relative rounded-xl border px-1 sm:px-2 py-1.5 flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] font-semibold min-h-[46px] transition-all ${
                    active
                      ? 'bg-gradient-to-b from-[#f6e29c] to-[#dfba5a] text-stone-950 border-[#b88921] shadow-sm'
                      : 'bg-white/85 dark:bg-slate-900/80 text-stone-700 dark:text-slate-200 border-[#E5DAC1] dark:border-slate-800 hover:border-amber-500/60'
                  }`}
                >
                  {active && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#1C1812] text-amber-300 flex items-center justify-center shadow">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                  {opt.icon}
                  <span className="truncate max-w-full leading-none">{opt.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => onNavigate('tutor', 'dna')}
              title="Open Adaptive Learning DNA blend"
              className="rounded-xl border px-1 sm:px-2 py-1.5 flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] font-semibold min-h-[46px] bg-white/85 dark:bg-slate-900/80 text-stone-700 dark:text-slate-200 border-[#E5DAC1] dark:border-slate-800 hover:border-amber-500/60 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
              <span className="truncate max-w-full leading-none">AI Blend</span>
            </button>
          </div>
        </div>

        {/* Row 4: 6 Quick-Capture Action Tiles (Single 6-across strip matching Mockup 1) */}
        <div className="grid grid-cols-6 gap-1 sm:gap-2">
          {quickCaptureActions.map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={act.onClick}
              className="ivory-card rounded-xl sm:rounded-2xl px-1 sm:px-2 py-2 flex flex-col items-center justify-center gap-1 text-center min-h-[54px] hover:border-amber-600/60 transition-colors"
            >
              {act.icon}
              <span className="text-[9.5px] sm:text-[11px] font-semibold text-stone-800 dark:text-slate-100 leading-[1.12] line-clamp-2 max-w-full">
                {act.label}
              </span>
            </button>
          ))}
        </div>

        {/* Row 5: Unified Input Prompt Bar ("Ask, paste, or drop anything...") */}
        <SmartLearningEngineBar
          courses={courses}
          selectedCourseCode={selectedCourseCode}
          activeBundle={activeLearningBundle}
          preferredVibe={preferredVibe}
          onBundleChange={(b) => onChangeLearningBundle?.(b)}
          onOpenCameraTutor={() => onNavigate('tutor', 'camera')}
          onOpenGlobalDrop={onOpenGlobalDrop}
          onOpen3DWithPrompt={(prompt) => {
            if (onOpen3DWithPrompt) {
              onOpen3DWithPrompt(prompt);
            } else {
              onNavigate('studio');
            }
          }}
          onOpenAudioCoach={(topic, courseCode) => {
            if (onOpenAudioCoach) {
              onOpenAudioCoach(topic, courseCode);
            } else {
              onNavigate('tutor', 'audio');
            }
          }}
          onSaveSmartNote={onSaveSmartNote}
          onCreateStudySet={onCreateStudySet}
          onSaveStudyShorts={onSaveStudyShorts}
          onRecordDnaSignal={onRecordDnaSignal}
        />

        {/* Instant Jump Results Dropdown when Search Query Typed */}
        {quickQuery.trim().length > 0 && (
          <div className="mt-2 rounded-xl bg-white dark:bg-slate-950/95 border border-amber-500/45 shadow-xl overflow-hidden z-30 relative">
            {quickResults.length === 0 ? (
              <p className="px-4 py-3 text-xs text-stone-500 dark:text-slate-400">
                No matches for &ldquo;{quickQuery}&rdquo;. Try &ldquo;Sim Lab&rdquo;, &ldquo;Exam&rdquo;,
                &ldquo;Camera&rdquo;, &ldquo;Code&rdquo;, or a course code.
              </p>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-slate-800">
                {quickResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => {
                      res.action();
                      setQuickQuery('');
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-amber-50 dark:hover:bg-amber-500/10 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-stone-900 dark:text-slate-100 truncate">
                        {res.title}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-slate-400 truncate">
                        {res.subtitle}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300 shrink-0">
                      {res.kind}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Row 6: Unified Horizontal 3-Column KPI Strip (Mastery % | Streak | XP & Level) */}
      <section
        data-tour="overview-kpis"
        aria-label="Key Study Metrics"
        className="ivory-card rounded-2xl grid grid-cols-3 divide-x divide-[#E5DAC1] dark:divide-slate-800 overflow-hidden"
      >
        <button
          type="button"
          onClick={() => onNavigate('tutor', 'dna')}
          className="text-left px-2 sm:px-4 py-2.5 sm:py-3 hover:bg-amber-500/5 transition-colors flex items-center gap-1.5 sm:gap-3 min-w-0"
        >
          <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Target className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between">
              <span className="text-sm sm:text-xl font-extrabold text-stone-900 dark:text-white tabular-nums leading-none">
                {masteryPct}%
              </span>
              <span className="text-[10px] sm:text-[11px] font-semibold text-stone-600 dark:text-slate-300 truncate">
                Mastery
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#E8DEC8] dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${Math.max(masteryPct, 6)}%` }}
                className="h-full rounded-full bg-gradient-to-r from-[#c49223] to-[#ebd074]"
              />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDeadlineModalOpen(true)}
          className="text-left px-2 sm:px-4 py-2.5 sm:py-3 hover:bg-amber-500/5 transition-colors flex items-center gap-1.5 sm:gap-3 min-w-0"
        >
          <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-600 dark:text-orange-300 flex items-center justify-center shrink-0">
            <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between">
              <span className="text-sm sm:text-xl font-extrabold text-stone-900 dark:text-white tabular-nums leading-none truncate">
                {gamification.streakDays} Day{gamification.streakDays === 1 ? '' : 's'}
              </span>
              <span className="text-[10px] sm:text-[11px] font-semibold text-stone-600 dark:text-slate-300 truncate">
                Streak
              </span>
            </div>
            <div className="flex items-center gap-0.5 sm:gap-1" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((slot) => (
                <span
                  key={slot}
                  className={`w-2 sm:w-3.5 h-1.5 sm:h-2.5 rounded-sm ${
                    slot < streakSquares
                      ? 'bg-gradient-to-b from-[#d9a42b] to-[#b57f14]'
                      : 'bg-[#E5DAC1] dark:bg-slate-800'
                  }`}
                />
              ))}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tutor', 'bossrush')}
          className="text-left px-2 sm:px-4 py-2.5 sm:py-3 hover:bg-amber-500/5 transition-colors flex items-center gap-1.5 sm:gap-3 min-w-0"
        >
          <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between">
              <span className="text-sm sm:text-xl font-extrabold text-stone-900 dark:text-white tabular-nums leading-none truncate">
                {gamification.totalXp.toLocaleString()} XP
              </span>
              <span className="text-[10px] sm:text-[11px] font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                Lv. {gamification.level.level}
              </span>
            </div>
            <p className="text-[9.5px] sm:text-[11px] text-stone-500 dark:text-slate-400 truncate">
              {gamification.level.title}
            </p>
          </div>
        </button>
      </section>

      {/* Row 7: Paired Feature Cards side-by-side on mobile & desktop — Live Class AI + My Study Plan */}
      <section aria-label="Live Class and Study Plan" className="grid grid-cols-2 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => onNavigate('meetings')}
          className="relative text-left rounded-2xl bg-gradient-to-br from-[#1d1912] via-[#262016] to-[#120f0a] text-[#FAF7F0] border border-amber-500/40 p-2.5 sm:p-4 flex items-center justify-between gap-2 shadow-md hover:border-amber-400/75 transition-all min-w-0"
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-12 sm:h-10 rounded-xl bg-amber-400/12 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Video className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-editorial text-xs sm:text-base font-bold text-[#FAF7F0] truncate">
                  Live Class AI
                </span>
                <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  • Live
                </span>
              </div>
              <p className="text-[10px] sm:text-xs text-stone-300 truncate">
                Transcribe · Capture · Q&amp;A
              </p>
            </div>
          </div>

          <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 flex items-center justify-center shrink-0">
            <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('workspace', 'schedule')}
          className="ivory-marble-card text-left rounded-2xl p-2.5 sm:p-4 flex items-center justify-between gap-2 hover:border-amber-600/60 transition-all min-w-0"
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-11 sm:h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-editorial text-xs sm:text-base font-bold text-stone-900 dark:text-white truncate">
                My Study Plan
              </p>
              <p className="text-[10px] sm:text-xs text-stone-600 dark:text-slate-300 truncate">
                {nextUpcomingTask
                  ? `Next: ${nextUpcomingTask.title}`
                  : `Next: ${continueLearningItem.courseTitle}`}
              </p>
            </div>
          </div>

          <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-amber-600/15 border border-amber-600/35 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
            <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </span>
        </button>
      </section>

      {/* Row 8: "Your Learning Hub" 5x2 Grid + Customize (5 columns across on mobile & desktop) */}
      <section aria-label="Your Learning Hub" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-editorial text-base sm:text-xl font-bold text-stone-900 dark:text-white">
            Your Learning Hub
          </h2>

          <button
            type="button"
            onClick={() => setWidgetPickerOpen((v) => !v)}
            aria-expanded={widgetPickerOpen}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-amber-500/10 transition-colors"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
            {widgetPickerOpen ? 'Done' : 'Customize'}
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
          {visibleToolTiles.map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={tile.onClick}
              title={tile.hint}
              className="group ivory-card rounded-xl sm:rounded-2xl hover:border-amber-600/60 px-1 sm:px-2.5 py-2 sm:py-3 min-h-[58px] flex flex-col items-center justify-center gap-1 text-center transition-all"
            >
              <span className={`${tile.iconColorClass} group-hover:scale-110 transition-transform`}>
                {tile.icon}
              </span>
              <span className="text-[9.5px] sm:text-xs font-semibold text-stone-800 dark:text-slate-100 leading-[1.15] line-clamp-2 max-w-full">
                {tile.label}
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => setDirectoryOpen((v) => !v)}
            aria-expanded={directoryOpen}
            className="ivory-card rounded-xl sm:rounded-2xl hover:border-amber-600/60 px-1 sm:px-2.5 py-2 sm:py-3 min-h-[58px] flex flex-col items-center justify-center gap-1 text-center transition-all"
          >
            <LayoutGrid className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span className="text-[9.5px] sm:text-xs font-semibold text-stone-800 dark:text-slate-100 leading-[1.15]">
              {directoryOpen ? 'Hide Tools' : 'More Tools'}
            </span>
          </button>
        </div>

        {/* Interactive Widget Customizer Drawer */}
        {widgetPickerOpen && (
          <div className="ivory-card rounded-2xl border-amber-500/45 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-white">
                  Customize Learning Hub Tiles
                </h3>
                <p className="text-xs text-stone-500 dark:text-slate-400">
                  Toggle any tool to pin or unpin it from your quick-launch grid above.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setVisibleTileIds(DEFAULT_VISIBLE_TILE_IDS);
                  try {
                    window.localStorage.setItem(
                      WIDGET_TILES_STORAGE_KEY,
                      JSON.stringify(DEFAULT_VISIBLE_TILE_IDS),
                    );
                  } catch {
                    // ignore
                  }
                }}
                className="text-xs font-semibold text-amber-800 dark:text-amber-300 hover:underline"
              >
                Reset to Default 9
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {availableToolTiles.map((tile) => {
                const active = visibleTileIds.includes(tile.id);
                return (
                  <div
                    key={`pick-${tile.id}`}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                      active
                        ? 'border-amber-500/50 bg-amber-50/70 dark:bg-amber-500/10'
                        : 'border-[#E5DAC1] dark:border-slate-800 bg-white/70 dark:bg-slate-900/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={tile.onClick}
                      className="flex items-center gap-2 min-w-0 text-left flex-1"
                    >
                      <span className={tile.iconColorClass}>{tile.icon}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-stone-900 dark:text-white truncate">
                          {tile.label}
                        </p>
                        <p className="text-[11px] text-stone-500 dark:text-slate-400 truncate">
                          {tile.hint}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleVisibleTile(tile.id)}
                      aria-pressed={active}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors shrink-0 ${
                        active
                          ? 'bg-stone-900 text-amber-300 dark:bg-amber-500 dark:text-stone-950'
                          : 'bg-white dark:bg-slate-800 text-stone-700 dark:text-slate-200 border border-[#DFD2B5] dark:border-slate-700'
                      }`}
                    >
                      {active ? 'Pinned' : '+ Pin'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Row 9: Continue Learning Card */}
      <section aria-label="Continue Learning" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full gold-metallic-btn flex items-center justify-center">
              <Play className="w-3 h-3 fill-current ml-0.5" />
            </span>
            <h2 className="font-editorial text-base sm:text-xl font-bold text-stone-900 dark:text-white">
              Continue Learning
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('library', 'materials')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-stone-700 dark:text-slate-300 hover:text-amber-800 dark:hover:text-amber-300 transition-colors"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
          </button>
        </div>

        <div className="ivory-card rounded-2xl p-3 sm:p-4 flex items-center gap-3">
          {/* Code / Study Preview Thumbnail */}
          <div
            aria-hidden="true"
            className="w-16 h-12 sm:w-24 sm:h-16 rounded-xl bg-gradient-to-br from-[#1b1812] to-[#2c2519] border border-amber-500/35 p-2 flex flex-col justify-between shrink-0 overflow-hidden"
          >
            <div className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              <span className="w-1.5 h-1.5 rounded-full bg-stone-500" />
              <span className="w-1.5 h-1.5 rounded-full bg-stone-600" />
            </div>
            <div className="space-y-1">
              <div className="h-1 w-9 rounded-full bg-amber-300/80" />
              <div className="h-1 w-12 rounded-full bg-emerald-400/70" />
              <div className="h-1 w-7 rounded-full bg-sky-300/65" />
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div>
              <p className="text-xs sm:text-base font-bold text-stone-900 dark:text-white truncate">
                {continueLearningItem.courseTitle}
              </p>
              <p className="text-[11px] sm:text-xs text-stone-600 dark:text-slate-400 truncate">
                {continueLearningItem.subtitle}
              </p>
            </div>
            <div className="space-y-1">
              <div className="w-full h-1.5 sm:h-2 rounded-full bg-[#E5DAC1] dark:bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${Math.max(continueLearningItem.pct, 8)}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-[#c49223] to-[#f1cd6c] transition-all duration-500"
                />
              </div>
              <p className="text-[10.5px] sm:text-[11px] font-medium text-stone-600 dark:text-slate-400 tabular-nums">
                {continueLearningItem.pct}% completed
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={continueLearningItem.onResume}
            aria-label={`Resume ${continueLearningItem.courseTitle}`}
            className="w-10 h-10 aspect-square rounded-full gold-metallic-btn flex items-center justify-center shrink-0 transition-transform active:scale-95"
          >
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </button>
        </div>
      </section>

      {/* Quiet Sync, Quick Search & Course Filter Bar */}
      <section aria-label="Workspace Search and Course Filter" className="ivory-card rounded-2xl p-3 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
          <div className="sm:col-span-7 relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="overview-quick-search"
              type="search"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Jump to any feature, Sim Lab, Exam SOS, task, or course..."
              aria-label="Search features, tasks, courses, lectures, and guides"
              className="w-full h-10 pl-9 pr-8 rounded-xl bg-white/95 dark:bg-slate-900/90 border border-[#E5DAC1] dark:border-slate-800 text-xs sm:text-sm text-stone-900 dark:text-slate-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-500/45"
            />
            {quickQuery && (
              <button
                type="button"
                onClick={() => setQuickQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 dark:hover:text-slate-200"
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
              className="flex-1 h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900/90 border border-[#E5DAC1] dark:border-slate-800 text-xs sm:text-sm font-medium text-stone-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/45"
            >
              <option value="ALL">All Courses ({courses.length})</option>
              {courses.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code} · {c.title}
                </option>
              ))}
            </select>

            {onStartTour && (
              <button
                type="button"
                onClick={onStartTour}
                className="h-10 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold bg-white/95 dark:bg-slate-900 text-stone-800 dark:text-slate-100 border border-[#E5DAC1] dark:border-slate-700 hover:border-amber-600/60 transition-colors whitespace-nowrap shrink-0"
              >
                <Compass className="w-4 h-4 text-amber-700 dark:text-amber-300" />
                <span>Guide Me</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            {network.connectionStatus === 'offline' || network.connectionStatus === 'limited' ? (
              <button
                type="button"
                onClick={() => void network.checkConnectionNow()}
                className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300 font-semibold hover:underline"
              >
                <WifiOff className="w-3 h-3" />
                {network.connectionStatus === 'offline' ? 'Offline Cache' : 'Local Save'}
              </button>
            ) : network.connectionStatus === 'slow' ? (
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-semibold">
                <SignalLow className="w-3 h-3" />
                Lite Mode
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                <Wifi className="w-3 h-3" />
                Online{network.offlineReady ? ' · Offline Ready' : ''}
              </span>
            )}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-medium">
              <CloudCheck className="w-3.5 h-3.5" />
              Cloud Sync
            </span>
            <span aria-hidden="true">·</span>
            <span>{hasGmailToken ? `${syncedEmailCount} Gmail synced` : 'Calendar Ready'}</span>
          </div>

          {checkpoint && checkpoint.activeTab !== 'overview' && onResumeCheckpoint && (
            <button
              type="button"
              onClick={() => onResumeCheckpoint(checkpoint)}
              className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300 hover:underline whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              Resume: {checkpoint.label}
            </button>
          )}
        </div>
      </section>

      {/* Row 10: Power Learning Modes & Ecosystem Map (Progressive Disclosure) */}
      <section
        aria-label="Power Learning Modes"
        className="ivory-card rounded-2xl p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-stone-900 dark:text-white">
              {powerToolsEnabled
                ? 'Specialized Learning Modes & Ecosystem Map'
                : 'Explore Ecosystem Map & Advanced Tools'}
            </h2>
            <p className="text-xs text-stone-600 dark:text-slate-400">
              {powerToolsEnabled
                ? 'Jump directly to simulations, Feynman coaching, exam cram triage, or your full concept map'
                : 'Simple Mode is active for calm studying. Open the Study Map or unlock Power Tools anytime.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenGlobalDrop && (
              <button
                type="button"
                onClick={onOpenGlobalDrop}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 border border-cyan-500/40 text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/25 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Drop Anything
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMapSectionOpen((v) => !v);
                window.setTimeout(() => {
                  mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }, 40);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-cyan-500 transition-colors"
            >
              <Compass className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              {mapSectionOpen ? 'Hide Study Map' : 'Explore Study Map'}
            </button>
            <button
              type="button"
              onClick={() => setDirectoryOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-cyan-500 transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              {directoryOpen ? 'Hide All Directory' : 'All Tools'}
            </button>
            {!powerToolsEnabled && onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-cyan-500/35 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Power Tools
              </button>
            )}
          </div>
        </div>

        {powerToolsEnabled && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {[
              {
                label: 'Learning DNA',
                sub: dnaProfile?.strongestModality?.replace('_', ' ') || 'Modality stats',
                icon: <Dna className="w-3.5 h-3.5 text-fuchsia-600 dark:text-fuchsia-400" />,
                onClick: () => onNavigate('tutor', 'dna'),
              },
              {
                label: 'Knowledge Map',
                sub: 'Cross-subject links',
                icon: <Network className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />,
                onClick: () => onNavigate('tutor', 'kmap'),
              },
              {
                label: 'Sim Labs',
                sub: '6 interactive labs',
                icon: <FlaskConical className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
                onClick: () => onNavigate('studio', 'simlabs'),
              },
              {
                label: 'Teach the AI',
                sub: 'Feynman spot-gaps',
                icon: <Brain className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />,
                onClick: () => onNavigate('tutor', 'teachai'),
              },
              {
                label: 'Exam SOS',
                sub: 'Hours-left cram',
                icon: <AlarmClock className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />,
                onClick: () => onNavigate('tutor', 'examsos'),
              },
              {
                label: 'Camera Tutor',
                sub: 'Live book & math',
                icon: <Camera className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />,
                onClick: () => onNavigate('tutor', 'camera'),
              },
              {
                label: 'Share Quizzes',
                sub: 'Decks & exams',
                icon: <Store className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />,
                onClick: () => onNavigate('tutor', 'marketplace'),
              },
              {
                label: 'Community Q&A',
                sub: 'Ask & answer peers',
                icon: <HelpCircle className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />,
                onClick: () => onNavigate('tutor', 'community_qna'),
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 hover:border-cyan-500/60 p-2.5 text-left transition-colors"
              >
                <div className="flex items-center gap-1.5">
                  {item.icon}
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {item.label}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {item.sub}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Row 7 (Optional On-Demand Feature): Interactive Constellation Feature Map */}
      {mapSectionOpen && (
        <div ref={mapSectionRef}>
          <InteractiveFeatureMap
            counts={{
              urgent: urgentCount,
              openTasks: openTasks.length,
              notes: notesCount,
              files: scopedLectures.length + scopedModules.length,
              meetings: meetingsCount,
              studySets: studySetsCount,
              roadmaps: gamification.roadmapsCount,
              mistakes: gamification.mistakesCount ?? 0,
              emails: syncedEmailCount,
            }}
            onAddCatchUp={onOpenAddModal}
            onNavigate={onNavigate}
            onOpenThemeStudio={() => setThemeEditorOpen(true)}
            onOpenDeadlineModal={() => setDeadlineModalOpen(true)}
            onOpenMiniCode={openMiniCodePanel}
            onToggleVoiceNav={() => setVoiceNavEnabled(!voiceNavEnabled)}
            voiceNavEnabled={voiceNavEnabled}
          />
        </div>
      )}

      {/* Optional Full Feature Directory Hub */}
      {directoryOpen && (
        <AllFeaturesWidgetHub
          counts={{
            urgent: urgentCount,
            openTasks: openTasks.length,
            totalTasks: scopedTasks.length,
            notes: notesCount,
            files: scopedLectures.length + scopedModules.length,
            meetings: meetingsCount,
            studySets: studySetsCount,
            roadmaps: gamification.roadmapsCount,
            mistakes: gamification.mistakesCount ?? 0,
            emails: syncedEmailCount,
            hasGmailToken,
          }}
          pinnedIds={pinnedIds}
          onTogglePin={togglePin}
          onNavigate={onNavigate}
          onOpenThemeStudio={() => setThemeEditorOpen(true)}
          onOpenDeadlineModal={() => setDeadlineModalOpen(true)}
          onOpenMiniCode={openMiniCodePanel}
          onToggleVoiceNav={() => setVoiceNavEnabled(!voiceNavEnabled)}
          voiceNavEnabled={voiceNavEnabled}
          textScalePct={Math.round(textScale * 100)}
        />
      )}

      {/* Row 8: Streak, Mastery & XP + Today's Catch-Up Sprint */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/90 p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
              <Clock className="w-3.5 h-3.5 text-cyan-500" />
              Pace &amp; Catch-Up Sprint
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={openMiniCodePanel}
                className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline inline-flex items-center gap-1"
              >
                <Code2 className="w-3 h-3" />
                Code Lab
              </button>
              <button
                type="button"
                onClick={() => onNavigate('workspace', 'gmail')}
                className="text-[11px] font-semibold text-blue-700 dark:text-cyan-300 hover:underline inline-flex items-center gap-1"
              >
                <Mail className="w-3 h-3" />
                {hasGmailToken ? `${syncedEmailCount} Gmail` : 'Connect Gmail'}
              </button>
            </div>
          </div>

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
                      Pick your free hours above and tap Build Sprint — or open 3D &amp; Code Lab to run
                      and save live code snippets.
                    </p>
                  </div>
                )}
              </div>
            </div>
        </div>

        <div className="xl:col-span-7">
          <GamificationShowcase
            streakDays={gamification.streakDays}
            longestStreakDays={gamification.longestStreakDays}
            streakFreezes={gamification.streakFreezes}
            freezeDates={gamification.freezeDates}
            atRiskYesterday={gamification.atRiskYesterday}
            totalXp={gamification.totalXp}
            level={gamification.level}
            badges={gamification.badges}
            unlockedCount={gamification.unlockedCount}
            tutorEngagementCount={gamification.tutorEngagementCount}
            libraryEngagementCount={gamification.libraryEngagementCount}
            meetingsEngagementCount={gamification.meetingsEngagementCount}
            roadmapsCount={gamification.roadmapsCount}
            activeDates={gamification.activeDates}
            recentEvents={gamification.recentEvents}
            onBuyStreakFreeze={onBuyStreakFreeze}
            onApplyYesterdayFreeze={onApplyYesterdayFreeze}
            onNavigateTool={(tab, subTab) => onNavigate(tab, subTab)}
          />
        </div>
      </section>

      {/* Row 9: Compact Collapsible Accordion — Progress & Gap Analysis */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/90 overflow-hidden">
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

      {/* Row 10: Compact Collapsible Accordion — Enrolled Courses & Workspace Data */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/90 overflow-hidden">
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
