import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Bell,
  Compass,
  ExternalLink,
  FileUp,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Smartphone,
  Sun,
  Trophy,
  X,
} from 'lucide-react';
import { AppIcon, type EditableIconSlot } from './lib/customIcons';
import {
  loadSessionCheckpoint,
  restoreDraftsForTab,
  saveFieldDraft,
  saveSessionCheckpoint,
  saveUploadToVault,
  type SessionCheckpoint,
} from './lib/draftPersistence';
import { AccessibilityBar } from './components/AccessibilityBar';
import { AccessibilityProvider, useAccessibility } from './components/AccessibilityContext';
import { AddTaskModal } from './components/AddTaskModal';
import { AppSettingsModal } from './components/AppSettingsModal';
import { DEFAULT_CLASS_QUERY } from './components/EmailView';
import { DropAnythingModal } from './components/DropAnythingModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirstWinOnboardingModal } from './components/FirstWinOnboardingModal';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import {
  GuidedTourOverlay,
  TOUR_STORAGE_KEY,
  type TourTabId,
} from './components/GuidedTourOverlay';
import { Tooltip } from './components/InfoTooltip';
import {
  type LibrarySelection,
  type LibrarySubTab,
  LibraryView,
} from './components/LibraryView';
import { OverviewView } from './components/OverviewView';
import { SafeImage } from './components/SafeImage';
import { ScheduleHubView, type ScheduleSection } from './components/ScheduleHubView';
import { SciFiCursor } from './components/SciFiCursor';
import { StudyHubView, type StudyPillar } from './components/StudyHubView';
import { ThemeBackgroundLayer } from './components/ThemeBackgroundLayer';
import { ThemeEditorModal } from './components/ThemeEditorModal';
import { type TutorSubTab } from './components/TutorView';
import { type LabSection } from './components/VisualLabView';
import { type WorkspaceSubTab } from './components/WorkspaceView';

const PROGRAM_LABEL = 'Associate Degree in Artificial Intelligence';
import {
  clearAllUserData,
  clearTutorThreadDoc,
  createCourseDoc,
  createDefaultAdaptiveDnaProfile,
  createDevResourceDoc,
  createLectureDoc,
  createMeetingDoc,
  createModuleAnnotationDoc,
  createModuleDoc,
  createProgressReportDoc,
  createQuizDoc,
  createSmartNoteDoc,
  createSprintDoc,
  createStudyRoadmapDoc,
  createStudySetDoc,
  createStudyShortsBatchDoc,
  createTaskDoc,
  createVoiceLessonDoc,
  deleteCourseDoc,
  deleteDevResourceDoc,
  deleteExamPlanDoc,
  deleteKnowledgeMapDoc,
  deleteLectureDoc,
  deleteMeetingDoc,
  deleteMistakeDoc,
  deleteModuleAnnotationDoc,
  deleteModuleDoc,
  deleteQuizDoc,
  deleteSmartNoteDoc,
  deleteStudyRoadmapDoc,
  deleteStudySetDoc,
  deleteStudyShortDoc,
  deleteTaskDoc,
  deleteVoiceLessonDoc,
  ensureUserProfileAndSeed,
  loadAdaptiveDnaProfile,
  loadExamPlans,
  loadKnowledgeMaps,
  saveAdaptiveDnaProfile,
  saveExamPlanDoc,
  saveKnowledgeMapDoc,
  saveTutorThreadMessagesDoc,
  seedStarterWorkspace,
  subscribeWorkspace,
  syncAmberHeartCurriculumDoc,
  updateLectureActionsDoc,
  updateLectureOrganizationDoc,
  updateMeetingActionsDoc,
  updateMistakeDoc,
  updateModuleAnnotationDoc,
  updateModuleOrganizationDoc,
  updateQuizProgressDoc,
  updateSmartNoteDoc,
  updateSprintStepsDoc,
  updateStudyRoadmapDoc,
  updateStudySetDoc,
  updateTaskScheduleDoc,
  updateTaskStatusDoc,
  updateVoiceLessonDoc,
  upsertGamificationDoc,
  upsertMistakeDoc,
  upsertUserPreferencesDoc,
} from './lib/firestoreStore';
import {
  buildApplyFreezeYesterdayState,
  buildNextGamificationState,
  buildStreakFreezePurchaseState,
  computeGamificationSnapshot,
} from './lib/gamificationEngine';
import {
  clearAccessToken,
  formatGoogleAuthError,
  type GoogleSignInOptions,
  googleSignIn,
  initAuth,
  isEmbeddedIframe,
  isMobileBrowser,
  logout,
} from './lib/googleAuth';
import type {
  AdaptiveDnaModality,
  AdaptiveDnaProfile,
  CatchUpSprint,
  ClassworkItem,
  ClassworkStatus,
  Course,
  DevResourceItem,
  EmailMessageSummary,
  EmergencyExamPlan,
  GamificationActivitySource,
  GamificationProfile,
  IngestedLearningBundle,
  InteractiveQuiz,
  LearnerStyle,
  LectureAnalysis,
  LinkedMaterialRef,
  MeetingRecord,
  MistakeSourceMode,
  MistakeVaultItem,
  ModuleAnnotation,
  ModuleGuide,
  ProgressReport,
  SmartClipAnalysis,
  SmartNoteCard,
  StudyRoadmap,
  StudySetRecord,
  StudyShortItem,
  TutorCitation,
  TutorThread,
  UniversalKnowledgeMap,
  UserStudyPreferences,
  VoiceLessonSession,
} from './types';
import {
  loadCachedUserPreferences,
  sanitizeUserPreferences,
  saveCachedUserPreferences,
  serializePrefsComparable,
} from './lib/userPreferences';

type ActiveTab = 'overview' | 'study' | 'library' | 'schedule';

const NAV_ITEMS: Array<{
  id: ActiveTab;
  iconSlot: EditableIconSlot;
  label: string;
  tip: string;
}> = [
  {
    id: 'overview',
    iconSlot: 'overview',
    label: 'Home',
    tip: "Today's Focus, Quick Launch tools, Streak, Mastery & Catch-Up Sprint.",
  },
  {
    id: 'study',
    iconSlot: 'tutor',
    label: 'Study',
    tip: 'Shorts, Practice Quizzes, Flashcards, AI Tutor, 3D & Code Labs, and Roadmaps.',
  },
  {
    id: 'library',
    iconSlot: 'library',
    label: 'Library',
    tip: 'Zoom recordings, module guides, PDFs, Smart Notes & Dev Resources.',
  },
  {
    id: 'schedule',
    iconSlot: 'workspace',
    label: 'Schedule',
    tip: 'Classwork tasks, Calendar & Google Sync, and Live Meetings.',
  },
];

function StudyTrackWorkspace() {
  const {
    sciFiMode,
    announce,
    speak,
    dyslexiaFriendly,
    simplifiedFocusMode,
    talkBackEnabled,
    highContrast,
    colorMode,
    toggleColorMode,
    themeConfig,
    textScale,
    speechRate,
    reducedMotion,
    setThemeEditorOpen,
    hydrateAccessibilityPreferences,
    registerVoiceActions,
  } = useAccessibility();
  const mainContentRef = useRef<HTMLElement | null>(null);
  const orbIconRef = useRef<HTMLSpanElement | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [gmailToken, setGmailToken] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [studyPillar, setStudyPillar] = useState<StudyPillar>('shorts');
  const [scheduleSection, setScheduleSection] = useState<ScheduleSection>('tasks');
  const [librarySubTab, setLibrarySubTab] = useState<LibrarySubTab>('materials');
  const [tutorSubTab, setTutorSubTab] = useState<TutorSubTab>('shorts');
  const [workspaceSubTab, setWorkspaceSubTab] = useState<WorkspaceSubTab>('schedule');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [dropModalOpen, setDropModalOpen] = useState(false);
  const [settingsModal, setSettingsModal] = useState<{
    open: boolean;
    tab: 'general' | 'integrations';
  }>({ open: false, tab: 'general' });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [deadlineTriggerTick, setDeadlineTriggerTick] = useState(0);
  const [forceFirstWinOpen, setForceFirstWinOpen] = useState(false);
  const [hydratedPrefsUid, setHydratedPrefsUid] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [resumeCheckpoint, setResumeCheckpoint] = useState<SessionCheckpoint | null>(() =>
    typeof window !== 'undefined' ? loadSessionCheckpoint() : null,
  );
  const hasNavigatedRef = useRef(false);
  const [tourCompleted, setTourCompleted] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(TOUR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const handleJumpToTab = useCallback((tab: string, subTab?: string) => {
    hasNavigatedRef.current = true;

    if (tab === 'overview') {
      setActiveTab('overview');
      return;
    }

    if (tab === 'study') {
      setActiveTab('study');
      if (
        subTab === 'shorts' ||
        subTab === 'practice' ||
        subTab === 'tutor' ||
        subTab === 'lab' ||
        subTab === 'maps'
      ) {
        setStudyPillar(subTab);
      }
      return;
    }

    if (tab === 'schedule') {
      setActiveTab('schedule');
      if (subTab === 'tasks' || subTab === 'calendar' || subTab === 'meetings') {
        setScheduleSection(subTab);
      }
      return;
    }

    if (tab === 'classwork') {
      setScheduleSection('tasks');
      setActiveTab('schedule');
      return;
    }

    if (tab === 'meetings') {
      setScheduleSection('meetings');
      setActiveTab('schedule');
      return;
    }

    if (tab === 'workspace') {
      if (subTab === 'integrations') {
        setSettingsModal({ open: true, tab: 'integrations' });
        return;
      }
      setScheduleSection('calendar');
      if (
        subTab === 'schedule' ||
        subTab === 'gmail' ||
        subTab === 'calendar' ||
        subTab === 'docs'
      ) {
        setWorkspaceSubTab(subTab);
      }
      setActiveTab('schedule');
      return;
    }

    if (tab === 'studio') {
      setStudyPillar('lab');
      if (
        subTab === 'simlabs' ||
        subTab === 'visualize' ||
        subTab === 'studio3d' ||
        subTab === 'code' ||
        subTab === 'three' ||
        subTab === 'google3d' ||
        subTab === 'github'
      ) {
        setPendingLabSection(subTab);
      }
      setActiveTab('study');
      return;
    }

    if (tab === 'tutor') {
      if (
        subTab === 'shorts' ||
        subTab === 'studysets' ||
        subTab === 'audio' ||
        subTab === 'roadmap' ||
        subTab === 'qa' ||
        subTab === 'live' ||
        subTab === 'socratic' ||
        subTab === 'quiz' ||
        subTab === 'studio' ||
        subTab === 'mistakes' ||
        subTab === 'bossrush' ||
        subTab === 'duels' ||
        subTab === 'dna' ||
        subTab === 'kmap' ||
        subTab === 'teachai' ||
        subTab === 'examsos' ||
        subTab === 'camera' ||
        subTab === 'marketplace' ||
        subTab === 'community_qna'
      ) {
        setTutorSubTab(subTab);
        if (subTab === 'shorts') {
          setStudyPillar('shorts');
        } else if (
          ['quiz', 'studysets', 'mistakes', 'bossrush', 'examsos', 'duels', 'community_qna'].includes(
            subTab,
          )
        ) {
          setStudyPillar('practice');
        } else if (['roadmap', 'kmap', 'dna', 'marketplace'].includes(subTab)) {
          setStudyPillar('maps');
        } else {
          setStudyPillar('tutor');
        }
      } else {
        setStudyPillar('tutor');
      }
      setActiveTab('study');
      return;
    }

    if (tab === 'library') {
      if (
        subTab === 'materials' ||
        subTab === 'academy' ||
        subTab === 'resources' ||
        subTab === 'video' ||
        subTab === 'snip' ||
        subTab === 'notebook' ||
        subTab === 'extension'
      ) {
        setLibrarySubTab(subTab);
      }
      setActiveTab('library');
    }
  }, []);

  const handleResumeCheckpoint = useCallback(
    (cp: SessionCheckpoint) => {
      hasNavigatedRef.current = true;
      const subTab =
        cp.activeTab === 'library'
          ? cp.librarySubTab
          : cp.activeTab === 'tutor' || cp.activeTab === 'study'
            ? cp.tutorSubTab
            : cp.activeTab === 'workspace' || cp.activeTab === 'schedule'
              ? cp.workspaceSubTab
              : undefined;
      handleJumpToTab(cp.activeTab === 'study' ? 'tutor' : cp.activeTab, subTab);
      window.setTimeout(() => {
        restoreDraftsForTab(cp.activeTab);
        if (cp.scrollY > 40) {
          window.scrollTo({ top: cp.scrollY, behavior: 'smooth' });
        }
      }, 240);
    },
    [handleJumpToTab],
  );

  const handleNavigateForTour = useCallback(
    (tab: TourTabId, subTab?: string) => {
      handleJumpToTab(tab, subTab);
    },
    [handleJumpToTab],
  );

  const handleCloseTour = useCallback((completed?: boolean) => {
    setTourOpen(false);
    if (completed) {
      setTourCompleted(true);
      try {
        window.localStorage.setItem(TOUR_STORAGE_KEY, '1');
      } catch {
        // Ignore private browsing storage restrictions
      }
    }
  }, []);

  const [courses, setCourses] = useState<Course[]>([]);
  const [tasks, setTasks] = useState<ClassworkItem[]>([]);
  const [lectures, setLectures] = useState<LectureAnalysis[]>([]);
  const [modules, setModules] = useState<ModuleGuide[]>([]);
  const [sprint, setSprint] = useState<CatchUpSprint | null>(null);
  const [progressReport, setProgressReport] = useState<ProgressReport | null>(null);
  const [tutorThreads, setTutorThreads] = useState<TutorThread[]>([]);
  const [quizzes, setQuizzes] = useState<InteractiveQuiz[]>([]);
  const [notes, setNotes] = useState<SmartNoteCard[]>([]);
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [studySets, setStudySets] = useState<StudySetRecord[]>([]);
  const [moduleAnnotations, setModuleAnnotations] = useState<ModuleAnnotation[]>([]);
  const [voiceSessions, setVoiceSessions] = useState<VoiceLessonSession[]>([]);
  const [devResources, setDevResources] = useState<DevResourceItem[]>([]);
  const [gamificationProfile, setGamificationProfile] = useState<GamificationProfile | null>(null);
  const [studyRoadmaps, setStudyRoadmaps] = useState<StudyRoadmap[]>([]);
  const [mistakes, setMistakes] = useState<MistakeVaultItem[]>([]);
  const [savedStudyShorts, setSavedStudyShorts] = useState<StudyShortItem[]>([]);
  const [userPreferences, setUserPreferences] = useState<UserStudyPreferences>(() =>
    loadCachedUserPreferences(),
  );
  const [pendingDuelId, setPendingDuelId] = useState<string | null>(null);
  const [activeLearningBundle, setActiveLearningBundle] = useState<IngestedLearningBundle | null>(() => {
    try {
      const raw =
        typeof window !== 'undefined' ? window.localStorage.getItem('studytrack_active_bundle_v1') : null;
      return raw ? (JSON.parse(raw) as IngestedLearningBundle) : null;
    } catch {
      return null;
    }
  });
  const [dnaProfile, setDnaProfile] = useState<AdaptiveDnaProfile>(() =>
    createDefaultAdaptiveDnaProfile(),
  );
  const [knowledgeMaps, setKnowledgeMaps] = useState<UniversalKnowledgeMap[]>([]);
  const [examPlans, setExamPlans] = useState<EmergencyExamPlan[]>([]);
  const [pendingLabSection, setPendingLabSection] = useState<LabSection | null>(null);
  const [pendingLabPrompt, setPendingLabPrompt] = useState<string | null>(null);
  const [badgeToast, setBadgeToast] = useState<{
    title: string;
    xp: number;
    badges: string[];
  } | null>(null);

  const handleChangeLearningBundle = useCallback((bundle: IngestedLearningBundle | null) => {
    setActiveLearningBundle(bundle);
    try {
      if (bundle) {
        window.localStorage.setItem('studytrack_active_bundle_v1', JSON.stringify(bundle));
      } else {
        window.localStorage.removeItem('studytrack_active_bundle_v1');
      }
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const recordDnaSignal = useCallback(
    (modality: AdaptiveDnaModality, topic: string, correct: boolean) => {
      setDnaProfile((prev) => {
        const now = new Date().toISOString();
        const existingStat = prev.modalities[modality] || {
          attempts: 0,
          wins: 0,
          masteryScore: 60,
          lastUsedAt: now,
        };
        const deltaPct = correct ? 5 : -3;
        const nextScore = Math.max(15, Math.min(100, existingStat.masteryScore + deltaPct));
        const nextModalities = {
          ...prev.modalities,
          [modality]: {
            attempts: existingStat.attempts + 1,
            wins: existingStat.wins + (correct ? 1 : 0),
            masteryScore: nextScore,
            lastUsedAt: now,
          },
        };
        const sorted = (Object.keys(nextModalities) as AdaptiveDnaModality[]).sort(
          (a, b) => nextModalities[b].masteryScore - nextModalities[a].masteryScore,
        );
        const nextProfile: AdaptiveDnaProfile = {
          ...prev,
          strongestModality: sorted[0] || prev.strongestModality,
          modalities: nextModalities,
          recentSignals: [
            { modality, topic, correct, deltaPct, timestamp: now },
            ...(prev.recentSignals || []),
          ].slice(0, 20),
          updatedAt: now,
        };
        if (user) {
          void saveAdaptiveDnaProfile(user.uid, nextProfile).catch(() => {});
        }
        return nextProfile;
      });
    },
    [user],
  );

  const userPrefsRef = useRef<UserStudyPreferences>(userPreferences);
  useEffect(() => {
    userPrefsRef.current = userPreferences;
  }, [userPreferences]);
  const hydratedPrefsUidRef = useRef<string | null>(null);
  const lastSavedPrefsHashRef = useRef<string>('');
  const prefsWriteTimerRef = useRef<number | null>(null);

  const updateUserPreferences = useCallback(
    (partial: Partial<UserStudyPreferences>) => {
      const merged = sanitizeUserPreferences({
        ...userPrefsRef.current,
        ...partial,
      });
      const nextHash = serializePrefsComparable(merged);
      const currentHash = serializePrefsComparable(userPrefsRef.current);
      if (nextHash === currentHash && lastSavedPrefsHashRef.current === nextHash) {
        return;
      }

      userPrefsRef.current = merged;
      setUserPreferences(merged);
      saveCachedUserPreferences(merged);

      if (!user || nextHash === lastSavedPrefsHashRef.current) return;
      if (prefsWriteTimerRef.current) window.clearTimeout(prefsWriteTimerRef.current);
      const targetUid = user.uid;
      prefsWriteTimerRef.current = window.setTimeout(() => {
        lastSavedPrefsHashRef.current = nextHash;
        void upsertUserPreferencesDoc(targetUid, merged).catch(() => {});
      }, 750);
    },
    [user],
  );

  useEffect(() => {
    return () => {
      if (prefsWriteTimerRef.current) window.clearTimeout(prefsWriteTimerRef.current);
    };
  }, []);

  const qaThread = tutorThreads.find((t) => t.mode === 'qa') || null;
  const socraticThread = tutorThreads.find((t) => t.mode === 'socratic') || null;
  const qaThreadIdRef = useRef<string | null>(null);
  const socraticThreadIdRef = useRef<string | null>(null);

  const [emails, setEmails] = useState<EmailMessageSummary[]>([]);
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);
  const [selectedLibraryItem, setSelectedLibraryItem] = useState<LibrarySelection>(null);
  const [pendingTutorPrompt, setPendingTutorPrompt] = useState<{
    courseCode: string;
    question: string;
  } | null>(null);
  const [pendingSocraticFocus, setPendingSocraticFocus] = useState<{
    courseCode: string;
    topicFocus: string;
    materialId?: string;
  } | null>(null);
  const [pendingQuizRequest, setPendingQuizRequest] = useState<{
    courseCode: string;
    materialId?: string;
    topicFocus?: string;
  } | null>(null);
  const [pendingAudioLesson, setPendingAudioLesson] = useState<{
    courseCode?: string;
    topic: string;
  } | null>(null);
  const [pendingResourceQuery, setPendingResourceQuery] = useState<string>('');
  const [latestExtensionClip, setLatestExtensionClip] = useState<SmartClipAnalysis | null>(null);

  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [authPopupIssue, setAuthPopupIssue] = useState(false);
  const [showMobileOptions, setShowMobileOptions] = useState(() => isMobileBrowser());

  useEffect(() => {
    qaThreadIdRef.current = qaThread?.id || null;
  }, [qaThread?.id]);

  useEffect(() => {
    socraticThreadIdRef.current = socraticThread?.id || null;
  }, [socraticThread?.id]);

  const gamificationProfileRef = useRef<GamificationProfile | null>(null);
  useEffect(() => {
    gamificationProfileRef.current = gamificationProfile;
  }, [gamificationProfile]);

  const workspaceMetricsRef = useRef({
    lectures,
    modules,
    notes,
    moduleAnnotations,
    devResources,
    meetings,
    quizzes,
    tutorThreads,
    studySets,
    voiceSessions,
    studyRoadmaps,
  });
  useEffect(() => {
    workspaceMetricsRef.current = {
      lectures,
      modules,
      notes,
      moduleAnnotations,
      devResources,
      meetings,
      quizzes,
      tutorThreads,
      studySets,
      voiceSessions,
      studyRoadmaps,
    };
  }, [
    lectures,
    modules,
    notes,
    moduleAnnotations,
    devResources,
    meetings,
    quizzes,
    tutorThreads,
    studySets,
    voiceSessions,
    studyRoadmaps,
  ]);

  const gamificationSnapshot = useMemo(
    () =>
      computeGamificationSnapshot({
        profile: gamificationProfile,
        lectures,
        modules,
        notes,
        moduleAnnotations,
        devResources,
        meetings,
        quizzes,
        tutorThreads,
        studySets,
        voiceSessions,
        studyRoadmaps,
      }),
    [
      gamificationProfile,
      lectures,
      modules,
      notes,
      moduleAnnotations,
      devResources,
      meetings,
      quizzes,
      tutorThreads,
      studySets,
      voiceSessions,
      studyRoadmaps,
    ],
  );

  const recordStudyActivity = useCallback(
    (source: GamificationActivitySource, label: string, xpEarned: number) => {
      if (!user) return;
      const currentProfile = gamificationProfileRef.current;
      const projectedProfile: GamificationProfile = {
        id: currentProfile?.id || 'main',
        currentStreakDays: currentProfile?.currentStreakDays || 0,
        longestStreakDays: currentProfile?.longestStreakDays || 0,
        lastStudyDate: currentProfile?.lastStudyDate || '',
        activeDates: currentProfile?.activeDates || [],
        streakFreezes: currentProfile?.streakFreezes ?? 1,
        freezeDates: currentProfile?.freezeDates || [],
        totalXp: (currentProfile?.totalXp || 0) + xpEarned,
        tutorActionsCount:
          (currentProfile?.tutorActionsCount || 0) + (source === 'tutor' ? 1 : 0),
        libraryActionsCount:
          (currentProfile?.libraryActionsCount || 0) + (source === 'library' ? 1 : 0),
        meetingActionsCount:
          (currentProfile?.meetingActionsCount || 0) + (source === 'meetings' ? 1 : 0),
        roadmapActionsCount:
          (currentProfile?.roadmapActionsCount || 0) + (source === 'roadmap' ? 1 : 0),
        accessibilityActionsCount:
          (currentProfile?.accessibilityActionsCount || 0) +
          (source === 'accessibility' ? 1 : 0),
        unlockedBadges: currentProfile?.unlockedBadges || [],
        recentEvents: currentProfile?.recentEvents || [],
        createdAt: currentProfile?.createdAt || new Date().toISOString(),
      };
      const evaluated = computeGamificationSnapshot({
        profile: projectedProfile,
        ...workspaceMetricsRef.current,
      });
      const { nextState, newlyUnlockedTitles } = buildNextGamificationState(
        currentProfile,
        { source, label, xpEarned },
        evaluated.badges,
      );
      gamificationProfileRef.current = {
        ...projectedProfile,
        ...nextState,
      };
      void upsertGamificationDoc(user.uid, nextState).catch(() => {});
      if (newlyUnlockedTitles.length > 0) {
        setBadgeToast({ title: label, xp: xpEarned, badges: newlyUnlockedTitles });
        announce(
          `Achievement unlocked: ${newlyUnlockedTitles.join(', ')}. Earned ${xpEarned} study XP.`,
        );
      }
    },
    [user, announce],
  );

  useEffect(() => {
    if (!badgeToast) return;
    const timer = window.setTimeout(() => setBadgeToast(null), 8000);
    return () => window.clearTimeout(timer);
  }, [badgeToast]);

  const prevA11yRef = useRef<{
    dyslexiaFriendly: boolean;
    simplifiedFocusMode: boolean;
    talkBackEnabled: boolean;
    highContrast: boolean;
  } | null>(null);
  useEffect(() => {
    if (!user || workspaceLoading) {
      prevA11yRef.current = {
        dyslexiaFriendly,
        simplifiedFocusMode,
        talkBackEnabled,
        highContrast,
      };
      return;
    }
    const prev = prevA11yRef.current;
    prevA11yRef.current = {
      dyslexiaFriendly,
      simplifiedFocusMode,
      talkBackEnabled,
      highContrast,
    };
    if (!prev) return;
    if (
      (dyslexiaFriendly && !prev.dyslexiaFriendly) ||
      (simplifiedFocusMode && !prev.simplifiedFocusMode) ||
      (talkBackEnabled && !prev.talkBackEnabled) ||
      (highContrast && !prev.highContrast)
    ) {
      recordStudyActivity('accessibility', 'Activated assistive learning accommodation', 15);
    }
  }, [
    user,
    workspaceLoading,
    dyslexiaFriendly,
    simplifiedFocusMode,
    talkBackEnabled,
    highContrast,
    recordStudyActivity,
  ]);

  useEffect(() => {
    const onTabShortcut = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      const digit = Number(e.key);
      if (digit >= 1 && digit <= NAV_ITEMS.length) {
        e.preventDefault();
        hasNavigatedRef.current = true;
        setActiveTab(NAV_ITEMS[digit - 1].id);
      }
    };
    window.addEventListener('keydown', onTabShortcut);
    return () => window.removeEventListener('keydown', onTabShortcut);
  }, []);

  useEffect(() => {
    registerVoiceActions({
      onNavigateTab: (tab, subTab) => handleJumpToTab(tab, subTab),
      onOpenAddModal: () => setIsAddModalOpen(true),
      onStartTour: () => setTourOpen(true),
      onReadPage: () => {
        const mainEl = document.getElementById('main-content');
        const headings = Array.from(mainEl?.querySelectorAll('h1, h2') || [])
          .map((h) => h.textContent?.trim())
          .filter(Boolean)
          .slice(0, 4);
        const tabName = NAV_ITEMS.find((i) => i.id === activeTab)?.label || activeTab;
        void speak(
          `You are on ${tabName}. Sections include ${headings.join(', ') || 'your workspace'}.`,
          { hd: false },
        );
      },
    });
  }, [activeTab, handleJumpToTab, registerVoiceActions, speak]);

  // Persist active workspace checkpoint & auto-restore typed field drafts on tab/sub-tab changes
  useEffect(() => {
    if (!user || workspaceLoading) return;

    const currentLabel =
      NAV_ITEMS.find((i) => i.id === activeTab)?.label || activeTab;
    const subLabel =
      activeTab === 'library'
        ? librarySubTab
        : activeTab === 'study'
          ? studyPillar === 'lab'
            ? '3D & Code Lab'
            : tutorSubTab
          : activeTab === 'schedule'
            ? `${scheduleSection}:${workspaceSubTab}`
            : '';

    const buildCheckpoint = (): SessionCheckpoint => ({
      activeTab,
      librarySubTab,
      tutorSubTab,
      workspaceSubTab,
      label: subLabel ? `${currentLabel} · ${subLabel}` : currentLabel,
      scrollY: Math.round(window.scrollY || 0),
      updatedAt: Date.now(),
    });

    // Avoid overwriting a previously saved non-overview checkpoint on the very first load
    if (activeTab !== 'overview' || hasNavigatedRef.current) {
      const cp = buildCheckpoint();
      saveSessionCheckpoint(cp);
      setResumeCheckpoint(cp);
    }

    const restoreTimer = window.setTimeout(() => {
      restoreDraftsForTab(activeTab);
    }, 200);

    const saveOnLeave = () => {
      if (activeTab !== 'overview' || hasNavigatedRef.current) {
        saveSessionCheckpoint(buildCheckpoint());
      }
    };

    window.addEventListener('beforeunload', saveOnLeave);
    document.addEventListener('visibilitychange', saveOnLeave);

    return () => {
      window.clearTimeout(restoreTimer);
      window.removeEventListener('beforeunload', saveOnLeave);
      document.removeEventListener('visibilitychange', saveOnLeave);
    };
  }, [user, workspaceLoading, activeTab, studyPillar, scheduleSection, librarySubTab, tutorSubTab, workspaceSubTab]);

  // Global delegated capture for typed text drafts and uploaded files (survives refresh / 2G drops)
  useEffect(() => {
    if (!user) return;
    let vaultNotifyTimer: number | null = null;

    const onInput = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
      if (!target.closest('#main-content')) return;
      saveFieldDraft(activeTab, target);
      if (vaultNotifyTimer) window.clearTimeout(vaultNotifyTimer);
      vaultNotifyTimer = window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('studytrack:vault-updated'));
      }, 450);
    };

    const onFileChange = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || target.type !== 'file') return;
      const files = target.files;
      if (!files || files.length === 0) return;
      const tabLabel = NAV_ITEMS.find((i) => i.id === activeTab)?.label || activeTab;
      const subTab =
        activeTab === 'library'
          ? librarySubTab
          : activeTab === 'study'
            ? tutorSubTab
            : activeTab === 'schedule'
              ? workspaceSubTab
              : '';
      Array.from(files).forEach((file) => {
        void saveUploadToVault(file, {
          tab: activeTab,
          subTab,
          label: subTab ? `${tabLabel} (${subTab})` : tabLabel,
        });
      });
    };

    document.addEventListener('input', onInput, true);
    document.addEventListener('change', onFileChange, true);
    return () => {
      if (vaultNotifyTimer) window.clearTimeout(vaultNotifyTimer);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('change', onFileChange, true);
    };
  }, [user, activeTab, librarySubTab, tutorSubTab, workspaceSubTab]);

  useEffect(() => {
    if (!sciFiMode || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = gsap.context(() => {
      if (mainContentRef.current) {
        gsap.fromTo(
          mainContentRef.current,
          { opacity: 0.72, y: 12 },
          { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' },
        );
      }
      if (orbIconRef.current) {
        gsap.to(orbIconRef.current, {
          rotate: 360,
          duration: 14,
          repeat: -1,
          ease: 'none',
        });
      }
    });

    return () => ctx.revert();
  }, [activeTab, sciFiMode, workspaceLoading]);

  const syncEmailsSilently = async (token: string) => {
    try {
      const url = `/api/gmail/messages?q=${encodeURIComponent(DEFAULT_CLASS_QUERY)}`;
      const resp = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.status === 401 || resp.status === 403) {
        clearAccessToken();
        setGmailToken(null);
        return;
      }
      if (!resp.ok) return;
      const data = await resp.json();
      const list: EmailMessageSummary[] = Array.isArray(data.messages) ? data.messages : [];
      setEmails(list);
      if (list.length > 0) {
        setSelectedEmailId((prev) => (prev && list.some((m) => m.id === prev) ? prev : list[0].id));
      }
    } catch {
      // Background email sync is best-effort; explicit sync remains in EmailView
    }
  };

  useEffect(() => {
    const unsub = initAuth(
      (firebaseUser, token) => {
        setUser(firebaseUser);
        setGmailToken(token);
        setAuthReady(true);
        if (firebaseUser) {
          setGlobalError(null);
          setAuthPopupIssue(false);
        }
        if (firebaseUser && token) {
          void syncEmailsSilently(token);
        }
      },
      (authErr) => {
        setGlobalError(authErr.message);
        setAuthPopupIssue(authErr.isPopupIssue);
        setShowMobileOptions(true);
        setAuthReady(true);
      },
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) {
      setCourses([]);
      setTasks([]);
      setLectures([]);
      setModules([]);
      setSprint(null);
      setProgressReport(null);
      setTutorThreads([]);
      setQuizzes([]);
      setNotes([]);
      setMeetings([]);
      setStudySets([]);
      setModuleAnnotations([]);
      setVoiceSessions([]);
      setDevResources([]);
      setGamificationProfile(null);
      setStudyRoadmaps([]);
      setMistakes([]);
      setSavedStudyShorts([]);
      setDnaProfile(createDefaultAdaptiveDnaProfile());
      setKnowledgeMaps([]);
      setExamPlans([]);
      hydratedPrefsUidRef.current = null;
      setHydratedPrefsUid(null);
      lastSavedPrefsHashRef.current = '';
      setBadgeToast(null);
      qaThreadIdRef.current = null;
      socraticThreadIdRef.current = null;
      setEmails([]);
      setSelectedEmailId(null);
      setSelectedLibraryItem(null);
      setPendingTutorPrompt(null);
      setPendingSocraticFocus(null);
      setPendingQuizRequest(null);
      setPendingAudioLesson(null);
      setPendingResourceQuery('');
      return;
    }

    let unsubWorkspace: (() => void) | undefined;
    let active = true;
    setWorkspaceLoading(true);

    ensureUserProfileAndSeed(user)
      .then(() => {
        if (!active) return;
        unsubWorkspace = subscribeWorkspace(user.uid, {
          onCourses: (data) => {
            setCourses(data);
            setWorkspaceLoading(false);
          },
          onTasks: setTasks,
          onLectures: setLectures,
          onModules: setModules,
          onSprint: setSprint,
          onProgressReport: setProgressReport,
          onTutorThreads: (threads) => {
            qaThreadIdRef.current = threads.find((t) => t.mode === 'qa')?.id || null;
            socraticThreadIdRef.current = threads.find((t) => t.mode === 'socratic')?.id || null;
            setTutorThreads(threads);
          },
          onQuizzes: setQuizzes,
          onNotes: setNotes,
          onMeetings: setMeetings,
          onStudySets: setStudySets,
          onModuleAnnotations: setModuleAnnotations,
          onVoiceLessons: setVoiceSessions,
          onDevResources: setDevResources,
          onGamification: setGamificationProfile,
          onStudyRoadmaps: setStudyRoadmaps,
          onMistakes: setMistakes,
          onStudyShorts: setSavedStudyShorts,
          onUserPreferences: (cloudPrefs) => {
            if (!cloudPrefs) {
              if (hydratedPrefsUidRef.current !== user.uid) {
                hydratedPrefsUidRef.current = user.uid;
                setHydratedPrefsUid(user.uid);
                const seeded = sanitizeUserPreferences({
                  ...userPrefsRef.current,
                  colorMode,
                  themePresetId: themeConfig.presetId,
                  fontTheme: themeConfig.fontTheme,
                  textScale,
                  speechRate,
                  dyslexiaFriendly,
                  highContrast,
                  simplifiedFocusMode,
                  reducedMotion,
                });
                const hash = serializePrefsComparable(seeded);
                lastSavedPrefsHashRef.current = hash;
                userPrefsRef.current = seeded;
                setUserPreferences(seeded);
                saveCachedUserPreferences(seeded);
                void upsertUserPreferencesDoc(user.uid, seeded).catch(() => {});
              }
              return;
            }

            const clean = sanitizeUserPreferences(cloudPrefs);
            const cleanHash = serializePrefsComparable(clean);
            if (hydratedPrefsUidRef.current !== user.uid) {
              hydratedPrefsUidRef.current = user.uid;
              setHydratedPrefsUid(user.uid);
              lastSavedPrefsHashRef.current = cleanHash;
              userPrefsRef.current = clean;
              setUserPreferences(clean);
              saveCachedUserPreferences(clean);
              hydrateAccessibilityPreferences(clean);
            } else if (cleanHash !== serializePrefsComparable(userPrefsRef.current)) {
              lastSavedPrefsHashRef.current = cleanHash;
              userPrefsRef.current = clean;
              setUserPreferences(clean);
              saveCachedUserPreferences(clean);
            }
          },
          onError: (err) => {
            setGlobalError(err.message);
            setWorkspaceLoading(false);
          },
        });
        void Promise.allSettled([
          loadAdaptiveDnaProfile(user.uid),
          loadKnowledgeMaps(user.uid),
          loadExamPlans(user.uid),
        ]).then(([dnaRes, mapRes, examRes]) => {
          if (!active) return;
          if (dnaRes.status === 'fulfilled') setDnaProfile(dnaRes.value);
          if (mapRes.status === 'fulfilled') setKnowledgeMaps(mapRes.value);
          if (examRes.status === 'fulfilled') setExamPlans(examRes.value);
        });
      })
      .catch((err) => {
        if (!active) return;
        setGlobalError(err instanceof Error ? err.message : 'Could not load workspace.');
        setWorkspaceLoading(false);
      });

    return () => {
      active = false;
      if (unsubWorkspace) unsubWorkspace();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!user || workspaceLoading || hydratedPrefsUidRef.current !== user.uid) return;
    updateUserPreferences({
      colorMode,
      themePresetId: themeConfig.presetId,
      fontTheme: themeConfig.fontTheme,
      textScale,
      speechRate,
      dyslexiaFriendly,
      highContrast,
      simplifiedFocusMode,
      reducedMotion,
    });
  }, [
    user,
    workspaceLoading,
    colorMode,
    themeConfig.presetId,
    themeConfig.fontTheme,
    textScale,
    speechRate,
    dyslexiaFriendly,
    highContrast,
    simplifiedFocusMode,
    reducedMotion,
    updateUserPreferences,
  ]);

  // Listen for live clips from the StudyTrack Chrome Extension & ?clip= / ?coach= handoff URLs
  useEffect(() => {
    if (!user) return;

    const persistIncomingClip = async (clip: SmartClipAnalysis, createTaskToo = false) => {
      try {
        if (clip.smartCard) {
          await createSmartNoteDoc(user.uid, clip.smartCard);
        }
        if (createTaskToo) {
          await createTaskDoc(user.uid, {
            courseCode: clip.smartCard?.courseCode || 'AIL1001',
            courseTitle: clip.smartCard?.courseCode || 'AIL1001',
            title: clip.reminderTitle || clip.smartCard?.title || 'Extension Captured Task',
            type: 'Assignment',
            status: 'Urgent Catch-Up',
            dueDate: clip.detectedDateIso ? clip.detectedDateIso.slice(0, 10) : 'TBD',
            estimatedMinutes: 45,
            source: 'Smart Note',
            notes: clip.extractedText.slice(0, 1800),
          });
        }
        setLatestExtensionClip(clip);
        setLibrarySubTab('extension');
        setActiveTab('library');
      } catch (err) {
        setGlobalError(
          err instanceof Error ? err.message : 'Could not auto-save clip from Chrome Extension.',
        );
      }
    };

    const handleWindowMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      const msg = event.data as {
        source?: string;
        type?: string;
        clip?: SmartClipAnalysis;
      } | null;
      if (msg?.source === 'studytrack-chrome-extension' && msg.type === 'CLIP_READY' && msg.clip) {
        void persistIncomingClip(msg.clip);
      }
    };

    window.addEventListener('message', handleWindowMessage);

    const params = new URLSearchParams(window.location.search);
    const clipId = params.get('clip');
    const createTaskToo = params.get('task') === '1';
    const coachTopic = params.get('coach');
    const duelId = params.get('duel');

    if (clipId) {
      window.history.replaceState({}, '', window.location.pathname);
      fetch(`/api/clip/handoff/${encodeURIComponent(clipId)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.clip) {
            void persistIncomingClip(data.clip as SmartClipAnalysis, createTaskToo);
          }
        })
        .catch(() => {});
    } else if (duelId) {
      window.history.replaceState({}, '', window.location.pathname);
      hasNavigatedRef.current = true;
      setPendingDuelId(duelId.trim().toUpperCase());
      setStudyPillar('practice');
      setTutorSubTab('duels');
      setActiveTab('study');
    } else if (coachTopic) {
      window.history.replaceState({}, '', window.location.pathname);
      setPendingSocraticFocus({ courseCode: 'ALL', topicFocus: coachTopic });
      setStudyPillar('tutor');
      setTutorSubTab('socratic');
      setActiveTab('study');
    }

    return () => {
      window.removeEventListener('message', handleWindowMessage);
    };
  }, [user]);

  const handleGoogleSignIn = async (options?: GoogleSignInOptions): Promise<string | null> => {
    setGlobalError(null);
    setAuthPopupIssue(false);
    setSigningIn(true);
    try {
      const res = await googleSignIn(options);
      if (res) {
        setUser(res.user);
        const token = res.accessToken || null;
        setGmailToken(token);
        if (token) {
          void syncEmailsSilently(token);
        }
        return token;
      }
      return null;
    } catch (err) {
      const formatted = formatGoogleAuthError(err);
      setGlobalError(formatted.message);
      setAuthPopupIssue(formatted.isPopupIssue);
      if (formatted.isPopupIssue) {
        setShowMobileOptions(true);
      }
      return null;
    } finally {
      setSigningIn(false);
    }
  };

  const handleOpenLinkedMaterial = (ref: LinkedMaterialRef) => {
    if (ref.kind === 'lecture') {
      setSelectedLibraryItem({ kind: 'lecture', id: ref.targetId });
      setActiveTab('library');
    } else if (ref.kind === 'module') {
      setSelectedLibraryItem({ kind: 'module', id: ref.targetId });
      setActiveTab('library');
    } else if (ref.kind === 'email') {
      if (ref.targetId) setSelectedEmailId(ref.targetId);
      setWorkspaceSubTab('gmail');
      setScheduleSection('calendar');
      setActiveTab('schedule');
    } else {
      setScheduleSection('tasks');
      setActiveTab('schedule');
    }
  };

  const handleOpenCitation = (cit: TutorCitation) => {
    if (cit.kind === 'lecture') {
      setSelectedLibraryItem({ kind: 'lecture', id: cit.id });
      setActiveTab('library');
    } else if (cit.kind === 'module') {
      setSelectedLibraryItem({ kind: 'module', id: cit.id });
      setActiveTab('library');
    } else if (cit.kind === 'email') {
      if (cit.id) setSelectedEmailId(cit.id);
      setWorkspaceSubTab('gmail');
      setScheduleSection('calendar');
      setActiveTab('schedule');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
          Loading StudyTrack AI...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-transparent flex flex-col">
        <header className="glass-surface border-b border-slate-200 px-6 py-4">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-8">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              StudyTrack AI
            </span>
            <GoogleSignInButton
              loading={signingIn}
              onClick={() => void handleGoogleSignIn()}
            />
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-12 flex items-center">
          <div className="w-full bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-between gap-8">
              <div className="space-y-4">
                <p className="text-xs font-medium text-slate-500">
                  {PROGRAM_LABEL}
                </p>
                <h1 className="text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight text-balance">
                  Catch up on missed classes, understand every module, and stay ahead.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Sign in with Google to track HEART/NSTA Amber Academy coursework, organize Zoom
                  recordings and modules, sync Gmail, Calendar &amp; Docs, and practice with your
                  Mastery Coach and quizzes.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">Mastery Coach (Ask-Back)</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Tests your understanding with questions, gives hints when wrong, and loops
                      until you master it.
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">Interactive Course Quizzes</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Practice multiple-choice and short-answer quizzes directly from your uploaded
                      classes.
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">Week 17–18 &amp; 52-Week Outline</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Full AIL1001–AGD101 timetable, 4-Phase roadmap, and 1-click Calendar sync.
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">Gmail, Calendar &amp; Docs Sync</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Scan emails for deadlines, schedule revision blocks, and import/export Google
                      Docs.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {globalError && (
                  <div
                    className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 space-y-2"
                    role="alert"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                      <p className="font-medium leading-relaxed">{globalError}</p>
                    </div>
                    {authPopupIssue && (
                      <p className="text-[11px] text-red-700 pl-6 leading-relaxed">
                        Tip: If you saw &ldquo;Google hasn&apos;t verified this app&rdquo; and tapped
                        Continue, mobile Chrome sometimes drops the popup link. Try Quick Sign-In or
                        Full-Page Redirect below.
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <GoogleSignInButton
                    label={
                      isMobileBrowser()
                        ? 'Sign in with Google'
                        : 'Sign in with Google to Open Workspace'
                    }
                    loading={signingIn}
                    onClick={() =>
                      void handleGoogleSignIn({
                        includeWorkspace: !isMobileBrowser(),
                      })
                    }
                  />
                  {!showMobileOptions && (
                    <button
                      type="button"
                      onClick={() => setShowMobileOptions(true)}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
                    >
                      Trouble signing in on mobile?
                    </button>
                  )}
                </div>

                {showMobileOptions && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                      <Smartphone className="w-3.5 h-3.5 text-blue-700" />
                      <span>Alternative Sign-In Options (Mobile &amp; Strict Browsers)</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={signingIn}
                        onClick={() => void handleGoogleSignIn({ includeWorkspace: false })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 rounded-lg transition-colors"
                      >
                        Quick Sign-In (Skip Gmail &amp; Docs for now)
                      </button>

                      {!isEmbeddedIframe() ? (
                        <button
                          type="button"
                          disabled={signingIn}
                          onClick={() =>
                            void handleGoogleSignIn({ includeWorkspace: false, useRedirect: true })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 rounded-lg transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Full-Page Redirect Sign-In
                        </button>
                      ) : (
                        <a
                          href={typeof window !== 'undefined' ? window.location.href : '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open in Full Browser Tab
                        </a>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Quick Sign-In avoids Google&apos;s unverified-app testing screen so you can enter
                      your courses, quizzes, and Visual Lab right away—then connect Gmail, Calendar &amp;
                      Docs anytime from the Workspace tab.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 min-h-[260px] border-t lg:border-t-0 lg:border-l border-slate-200">
              <SafeImage
                src="/src/assets/images/study_desk_hero_1795018668152.jpg"
                alt="Calm university student study desk"
                fallbackLabel="StudyTrack AI Workspace"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </main>
      </div>
    );
  }

  const activeTabLabel = NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'Home';
  const powerToolsEnabled = Boolean(userPreferences.powerToolsEnabled);
  const showFirstWinModal =
    forceFirstWinOpen ||
    Boolean(
      user &&
        !workspaceLoading &&
        hydratedPrefsUid === user.uid &&
        !userPreferences.firstWinCompleted,
    );

  return (
    <div className="min-h-screen bg-transparent flex flex-col relative">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-blue-700 focus:text-white focus:rounded-lg focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Warm Ivory & Champagne Gold Header */}
      <header className="sticky top-0 z-30 ivory-header-surface border-b transition-colors">
        <div
          className="h-[2px] w-full bg-gradient-to-r from-[#b45309] via-[#f6e29c] to-[#d4af37]"
          aria-hidden="true"
        />
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Zone 1: Mobile Hamburger + Gold Book Emblem + Brand Wordmark */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label="Open quick navigation, theme, and accessibility menu"
              className="md:hidden p-2 -ml-1.5 rounded-lg text-stone-800 dark:text-slate-200 hover:bg-amber-500/10 transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setActiveTab('overview');
              }}
              className="inline-flex items-center gap-2 text-lg sm:text-xl font-editorial font-bold tracking-tight text-stone-900 dark:text-white whitespace-nowrap shrink-0"
            >
              <span ref={orbIconRef} aria-hidden="true" className="inline-flex items-center">
                <svg
                  viewBox="0 0 36 28"
                  className="w-7 h-5.5 shrink-0"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M18 6.5C14.2 3.4 8.5 2.8 3.5 4.3V22.2C8.5 20.8 14.2 21.5 18 24.5C21.8 21.5 27.5 20.8 32.5 22.2V4.3C27.5 2.8 21.8 3.4 18 6.5Z"
                    stroke="#C59B27"
                    strokeWidth="2.3"
                    strokeLinejoin="round"
                  />
                  <path d="M18 6.5V24.5" stroke="#B45309" strokeWidth="2" strokeLinecap="round" />
                  <path d="M7.5 9.2C10.5 8.6 13.4 9 15.2 10.2" stroke="#D4AF37" strokeWidth="1.6" strokeLinecap="round" />
                  <path d="M28.5 9.2C25.5 8.6 22.6 9 20.8 10.2" stroke="#D4AF37" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </span>
              <span>StudyTrack AI</span>
            </button>
          </div>

          {/* Zone 2: Concise 4-Tab Desktop Navigation */}
          <nav
            data-tour="primary-nav"
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 lg:gap-8 text-sm font-medium"
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const idx = NAV_ITEMS.findIndex((i) => i.id === activeTab);
                const next =
                  (idx + (e.key === 'ArrowRight' ? 1 : -1) + NAV_ITEMS.length) % NAV_ITEMS.length;
                setActiveTab(NAV_ITEMS[next].id);
              }
            }}
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <Tooltip key={item.id} placement="bottom" title={item.label} content={item.tip}>
                  <button
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      hasNavigatedRef.current = true;
                      setActiveTab(item.id);
                    }}
                    className={`inline-flex items-center gap-1.5 py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-amber-700 text-stone-950 dark:border-amber-400 dark:text-amber-300 font-semibold'
                        : 'border-transparent text-stone-600 hover:text-stone-950 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    <AppIcon slot={item.iconSlot} className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                </Tooltip>
              );
            })}
          </nav>

          {/* Zone 3: Quick Search, 24h Alert Bell, + Drop CTA & User Avatar */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                hasNavigatedRef.current = true;
                setActiveTab('overview');
                window.setTimeout(() => {
                  const el = document.getElementById('overview-quick-search');
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    el.focus();
                  }
                }, 80);
              }}
              aria-label="Search features, courses, and study materials"
              className="w-10 h-10 aspect-square rounded-full text-stone-800 dark:text-slate-200 hover:bg-amber-500/10 flex items-center justify-center transition-colors shrink-0"
            >
              <Search className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                hasNavigatedRef.current = true;
                setActiveTab('overview');
                setDeadlineTriggerTick((n) => n + 1);
              }}
              aria-label="Open 24h Urgent Deadlines & Calendar Alerts"
              className="relative w-10 h-10 aspect-square rounded-full text-stone-800 dark:text-slate-200 hover:bg-amber-500/10 flex items-center justify-center transition-colors shrink-0"
            >
              <Bell className="w-5 h-5" />
              {tasks.some((t) => t.status === 'Urgent Catch-Up') && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-[#FAF7F0] dark:ring-slate-950"
                />
              )}
            </button>

            <Tooltip
              placement="bottom"
              title="Drop Anything"
              content="Upload any PDF, video, audio, code, or screenshot — or add a deadline."
            >
              <button
                type="button"
                data-tour="global-drop"
                onClick={() => setDropModalOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold gold-metallic-btn rounded-lg transition-all whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Drop Anything</span>
              </button>
            </Tooltip>

            <Tooltip
              placement="bottom"
              title="Account, Settings & Integrations"
              content="Switch Simple Mode / Power Tools, accessibility presets, themes, and AI/App Integrations."
            >
              <button
                type="button"
                data-tour="settings-trigger"
                aria-label="Open Account Settings and Integrations"
                onClick={() => setSettingsModal({ open: true, tab: 'general' })}
                className="w-10 h-10 aspect-square rounded-full bg-[#1C1812] dark:bg-amber-400 text-[#FAF7F0] dark:text-stone-950 font-semibold text-sm flex items-center justify-center border border-amber-500/40 hover:opacity-90 transition-opacity shrink-0 shadow-sm"
              >
                {(user.displayName || user.email || 'S').trim().charAt(0).toUpperCase()}
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Mobile Quick Menu Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E5DAC1] dark:border-slate-800 bg-[#FAF7F0] dark:bg-slate-950 px-4 py-3 space-y-3 shadow-lg">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  toggleColorMode();
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#DFD2B5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-stone-800 dark:text-slate-100"
              >
                {colorMode === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-amber-700" />}
                <span>{colorMode === 'dark' ? 'Ivory Light' : 'Dark Mode'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setThemeEditorOpen(true);
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#DFD2B5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-stone-800 dark:text-slate-100"
              >
                <Palette className="w-4 h-4 text-amber-700 dark:text-amber-300" />
                <span>Theme Studio</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSettingsModal({ open: true, tab: 'general' });
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#DFD2B5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-stone-800 dark:text-slate-100"
              >
                <Settings className="w-4 h-4 text-stone-700 dark:text-slate-300" />
                <span>Settings &amp; A11y</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setTourOpen(true);
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#DFD2B5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-stone-800 dark:text-slate-100"
              >
                <Compass className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>60s Tour</span>
              </button>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#E7DEC8] dark:border-slate-800 text-xs">
              <span className="font-mono text-stone-600 dark:text-slate-400 truncate max-w-[65%]">
                {user.email}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                }}
                className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        )}
      </header>

      <AccessibilityBar
        courses={courses}
        activeTabLabel={activeTabLabel}
        checkpoint={resumeCheckpoint}
        onResumeCheckpoint={handleResumeCheckpoint}
        onJumpToTab={handleJumpToTab}
        onSaveVoiceNote={(note) => createSmartNoteDoc(user.uid, note)}
        onOpenLibraryNotes={() => {
          hasNavigatedRef.current = true;
          setLibrarySubTab('notebook');
          setActiveTab('library');
        }}
        onOpenExtensionHub={() => {
          hasNavigatedRef.current = true;
          setLibrarySubTab('extension');
          setActiveTab('library');
        }}
        onStartTour={() => setTourOpen(true)}
        onCompleteFocusSprint={(minutes) => {
          recordStudyActivity('tutor', `Completed ${minutes}m Pomodoro Focus Sprint`, 35);
        }}
      />

      <main
        ref={mainContentRef}
        id="main-content"
        data-tour="main-workspace"
        tabIndex={-1}
        className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-8 focus:outline-none"
      >
        {globalError && (
          <div
            className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-red-800"
            role="alert"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{globalError}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {authPopupIssue && !isEmbeddedIframe() && (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() =>
                    void handleGoogleSignIn({ includeWorkspace: true, useRedirect: true })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-800 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry via Redirect
                </button>
              )}
              {authPopupIssue && isEmbeddedIframe() && (
                <a
                  href={typeof window !== 'undefined' ? window.location.href : '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-800 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in Full Tab
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setGlobalError(null);
                  setAuthPopupIssue(false);
                }}
                className="text-xs font-medium underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {workspaceLoading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 flex items-center justify-center gap-2.5 text-sm text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
            Syncing your coursework from Firestore...
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <OverviewView
                studentName={user.displayName || user.email || 'AI Student'}
                courses={courses}
                tasks={tasks}
                lectures={lectures}
                modules={modules}
                notesCount={notes.length}
                meetingsCount={meetings.length}
                studySetsCount={studySets.length}
                sprint={sprint}
                progressReport={progressReport}
                syncedEmailCount={emails.length}
                hasGmailToken={Boolean(gmailToken)}
                googleToken={gmailToken}
                checkpoint={resumeCheckpoint}
                onResumeCheckpoint={handleResumeCheckpoint}
                tourCompleted={tourCompleted}
                onStartTour={() => setTourOpen(true)}
                onNavigate={(tab, subTab) => handleJumpToTab(tab, subTab)}
                onOpenLinkedMaterial={handleOpenLinkedMaterial}
                onAnalyzeProgress={async () => {
                  const resp = await fetch('/api/progress/analyze', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      courses,
                      tasks,
                      lectures,
                      modules,
                      emails,
                    }),
                  });
                  const data = await resp.json();
                  if (!resp.ok) throw new Error(data.error || 'Could not analyze progress.');
                  await createProgressReportDoc(user.uid, data);
                  recordStudyActivity('tutor', 'Analyzed semester mastery report', 20);
                }}
                onGenerateSprint={async (hours, focusNote) => {
                  const resp = await fetch('/api/catchup/plan', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      hoursAvailable: hours,
                      focusNote,
                      tasks,
                    }),
                  });
                  const data = await resp.json();
                  if (!resp.ok) throw new Error(data.error || 'Could not generate catch-up sprint.');
                  await createSprintDoc(user.uid, data);
                  recordStudyActivity('tutor', 'Generated catch-up study sprint', 25);
                }}
                onToggleSprintStep={async (stepOrder, taskId) => {
                  if (!sprint) return;
                  const nextSteps = sprint.steps.map((s) =>
                    s.order === stepOrder ? { ...s, completed: !s.completed } : s,
                  );
                  await updateSprintStepsDoc(user.uid, sprint.id, nextSteps);
                  const toggled = nextSteps.find((s) => s.order === stepOrder);
                  if (toggled && taskId && tasks.some((t) => t.id === taskId)) {
                    await updateTaskStatusDoc(
                      user.uid,
                      taskId,
                      toggled.completed ? 'Completed' : 'In Progress',
                    );
                  }
                  if (toggled?.completed) {
                    recordStudyActivity('tutor', `Completed sprint step #${stepOrder}`, 15);
                  }
                }}
                onDeleteCourse={(courseId) => deleteCourseDoc(user.uid, courseId)}
                onOpenAddModal={() => setIsAddModalOpen(true)}
                onAddTask={(task) => createTaskDoc(user.uid, task)}
                onSaveSmartNote={async (note) => {
                  const id = await createSmartNoteDoc(user.uid, note);
                  recordStudyActivity('library', `Saved Smart Note: ${note.title}`, 20);
                  return id;
                }}
                onConnectGoogle={() => handleGoogleSignIn({ includeWorkspace: true })}
                onResetStarter={() => seedStarterWorkspace(user.uid)}
                onSyncAmberCurriculum={() => syncAmberHeartCurriculumDoc(user.uid)}
                onQuickStartCoach={(courseCode, topicFocus) => {
                  hasNavigatedRef.current = true;
                  setPendingSocraticFocus({ courseCode, topicFocus });
                  setStudyPillar('tutor');
                  setTutorSubTab('socratic');
                  setActiveTab('study');
                }}
                onQuickStartQuiz={(courseCode, topicFocus) => {
                  hasNavigatedRef.current = true;
                  setPendingQuizRequest({ courseCode, topicFocus });
                  setStudyPillar('practice');
                  setTutorSubTab('quiz');
                  setActiveTab('study');
                }}
                onClearAll={() => clearAllUserData(user.uid)}
                gamification={{
                  ...gamificationSnapshot,
                  roadmapsCount: studyRoadmaps.length,
                  mistakesCount: mistakes.filter((m) => !m.mastered).length,
                  recentEvents: gamificationProfile?.recentEvents || [],
                }}
                onBuyStreakFreeze={async () => {
                  const nextState = buildStreakFreezePurchaseState(
                    gamificationProfileRef.current,
                    gamificationSnapshot.totalXp,
                  );
                  if (!nextState) return;
                  gamificationProfileRef.current = {
                    id: gamificationProfileRef.current?.id || 'main',
                    createdAt: gamificationProfileRef.current?.createdAt || new Date().toISOString(),
                    ...nextState,
                  };
                  await upsertGamificationDoc(user.uid, nextState);
                  announce('Streak Freeze purchased and added to your shield bank.');
                }}
                onApplyYesterdayFreeze={async () => {
                  const nextState = buildApplyFreezeYesterdayState(
                    gamificationProfileRef.current,
                    gamificationSnapshot.totalXp,
                  );
                  if (!nextState) return;
                  gamificationProfileRef.current = {
                    id: gamificationProfileRef.current?.id || 'main',
                    createdAt: gamificationProfileRef.current?.createdAt || new Date().toISOString(),
                    ...nextState,
                  };
                  await upsertGamificationDoc(user.uid, nextState);
                  announce('Applied Streak Freeze to shield yesterday and protect your streak.');
                }}
                activeLearningBundle={activeLearningBundle}
                onChangeLearningBundle={handleChangeLearningBundle}
                onOpen3DWithPrompt={(prompt) => {
                  hasNavigatedRef.current = true;
                  setPendingLabPrompt(prompt);
                  setPendingLabSection('visualize');
                  setStudyPillar('lab');
                  setActiveTab('study');
                }}
                onOpenAudioCoach={(topic, courseCode) => {
                  hasNavigatedRef.current = true;
                  setPendingAudioLesson({ topic, courseCode });
                  setStudyPillar('tutor');
                  setTutorSubTab('audio');
                  setActiveTab('study');
                }}
                onCreateStudySet={async (studySet) => {
                  const id = await createStudySetDoc(user.uid, studySet);
                  recordStudyActivity('tutor', `Created Study Set: ${studySet.title}`, 30);
                  return id;
                }}
                onSaveStudyShorts={async (shortsBatch) => {
                  const ids = await createStudyShortsBatchDoc(user.uid, shortsBatch);
                  recordStudyActivity('tutor', `Created ${shortsBatch.length} Study Shorts`, 25);
                  return ids;
                }}
                dnaProfile={dnaProfile}
                onRecordDnaSignal={recordDnaSignal}
                powerToolsEnabled={powerToolsEnabled}
                preferredVibe={userPreferences.preferredLearningVibe || 'visual'}
                onChangePreferredVibe={(vibe) =>
                  updateUserPreferences({ preferredLearningVibe: vibe })
                }
                externalDeadlineTick={deadlineTriggerTick}
                onOpenGlobalDrop={() => setDropModalOpen(true)}
                onOpenSettings={() => setSettingsModal({ open: true, tab: 'general' })}
              />
            )}

            {activeTab === 'study' && (
              <StudyHubView
                pillar={studyPillar}
                onChangePillar={setStudyPillar}
                tutorSubTab={tutorSubTab}
                onChangeTutorSubTab={setTutorSubTab}
                labSection={pendingLabSection}
                onClearLabSection={() => setPendingLabSection(null)}
                labPrompt={pendingLabPrompt}
                onClearLabPrompt={() => setPendingLabPrompt(null)}
                powerToolsEnabled={powerToolsEnabled}
                onUnlockPowerTools={() => {
                  updateUserPreferences({ powerToolsEnabled: true });
                  announce('Power Tools unlocked.');
                }}
                tutorProps={{
                  courses,
                  lectures,
                  modules,
                  smartNotes: notes,
                  meetings,
                  studySets,
                  emails,
                  qaThread,
                  socraticThread,
                  quizzes,
                  initialPrompt: pendingTutorPrompt,
                  onClearInitialPrompt: () => setPendingTutorPrompt(null),
                  initialSocraticFocus: pendingSocraticFocus,
                  onClearInitialSocraticFocus: () => setPendingSocraticFocus(null),
                  initialQuizRequest: pendingQuizRequest,
                  onClearInitialQuizRequest: () => setPendingQuizRequest(null),
                  onSaveThread: async (mode, payload) => {
                    const ref = mode === 'socratic' ? socraticThreadIdRef : qaThreadIdRef;
                    const savedId = await saveTutorThreadMessagesDoc(user.uid, ref.current, {
                      mode,
                      ...payload,
                    });
                    ref.current = savedId;
                    recordStudyActivity(
                      'tutor',
                      mode === 'socratic' ? 'Socratic Mastery Coach turn' : 'AI Tutor Q&A session',
                      15,
                    );
                  },
                  onClearThread: async (mode) => {
                    const ref = mode === 'socratic' ? socraticThreadIdRef : qaThreadIdRef;
                    const fallbackId = mode === 'socratic' ? socraticThread?.id : qaThread?.id;
                    const targetId = ref.current || fallbackId;
                    if (targetId) {
                      ref.current = null;
                      await clearTutorThreadDoc(user.uid, targetId);
                    }
                  },
                  onCreateQuiz: async (quiz) => {
                    const id = await createQuizDoc(user.uid, quiz);
                    recordStudyActivity('tutor', `Started quiz: ${quiz.title}`, 20);
                    return id;
                  },
                  onUpdateQuizProgress: async (quizId, updates) => {
                    await updateQuizProgressDoc(user.uid, quizId, updates);
                    if (updates.completed) {
                      recordStudyActivity('tutor', 'Completed practice quiz', 45);
                    }
                  },
                  onDeleteQuiz: (quizId) => deleteQuizDoc(user.uid, quizId),
                  onCreateStudySet: async (studySet) => {
                    const id = await createStudySetDoc(user.uid, studySet);
                    recordStudyActivity('tutor', `Created Study Set: ${studySet.title}`, 30);
                    return id;
                  },
                  onUpdateStudySet: async (studySetId, updates) => {
                    await updateStudySetDoc(user.uid, studySetId, updates);
                    recordStudyActivity('tutor', 'Reviewed spaced repetition flashcards', 15);
                  },
                  onDeleteStudySet: (studySetId) => deleteStudySetDoc(user.uid, studySetId),
                  onSaveSmartNote: async (note) => {
                    const id = await createSmartNoteDoc(user.uid, note);
                    recordStudyActivity('library', `Saved Smart Note: ${note.title}`, 20);
                    return id;
                  },
                  onOpenCitation: handleOpenCitation,
                  voiceSessions,
                  initialAudioLesson: pendingAudioLesson,
                  onClearInitialAudioLesson: () => setPendingAudioLesson(null),
                  onCreateVoiceSession: async (s) => {
                    const id = await createVoiceLessonDoc(user.uid, s);
                    recordStudyActivity('tutor', `Saved Audio Story lesson: ${s.title}`, 30);
                    return id;
                  },
                  onUpdateVoiceSession: (id, updates) =>
                    updateVoiceLessonDoc(user.uid, id, updates),
                  onDeleteVoiceSession: (id) => deleteVoiceLessonDoc(user.uid, id),
                  onOpenResourceLibrary: (q) => {
                    hasNavigatedRef.current = true;
                    setPendingResourceQuery(q || '');
                    setLibrarySubTab('resources');
                    setActiveTab('library');
                  },
                  studyRoadmaps,
                  devResources,
                  onCreateStudyRoadmap: async (roadmap) => {
                    const id = await createStudyRoadmapDoc(user.uid, roadmap);
                    recordStudyActivity('roadmap', `Built Mastery Roadmap: ${roadmap.title}`, 60);
                    return id;
                  },
                  onUpdateStudyRoadmap: async (roadmapId, updates) => {
                    await updateStudyRoadmapDoc(user.uid, roadmapId, updates);
                    recordStudyActivity('roadmap', 'Updated Mastery Roadmap progress', 25);
                  },
                  onDeleteStudyRoadmap: (roadmapId) => deleteStudyRoadmapDoc(user.uid, roadmapId),
                  onCreateDevResource: async (res) => {
                    const id = await createDevResourceDoc(user.uid, res);
                    recordStudyActivity('library', `Curated verified resource: ${res.title}`, 20);
                    return id;
                  },
                  onLogStudyActivity: (source, label, xp) =>
                    recordStudyActivity(source, label, xp),
                  uid: user.uid,
                  studentName: user.displayName || user.email || 'Student',
                  mistakes,
                  initialDuelId: pendingDuelId,
                  onClearInitialDuelId: () => setPendingDuelId(null),
                  onRecordMistake: async (m: {
                    courseCode: string;
                    topic: string;
                    prompt: string;
                    userWrongAnswer: string;
                    correctAnswer: string;
                    reflectionNote?: string;
                    sourceMode: MistakeSourceMode;
                  }) => {
                    await upsertMistakeDoc(user.uid, mistakes, m);
                  },
                  onUpdateMistake: (mistakeId, updates) =>
                    updateMistakeDoc(user.uid, mistakeId, updates),
                  onDeleteMistake: (mistakeId) => deleteMistakeDoc(user.uid, mistakeId),
                  savedStudyShorts,
                  onSaveStudyShorts: async (shortsBatch) => {
                    const ids = await createStudyShortsBatchDoc(user.uid, shortsBatch);
                    recordStudyActivity('tutor', `Created ${shortsBatch.length} Study Shorts`, 25);
                    return ids;
                  },
                  onDeleteStudyShort: (shortId) => deleteStudyShortDoc(user.uid, shortId),
                  userPreferences,
                  onUpdateUserPreferences: updateUserPreferences,
                  dnaProfile,
                  onChangeDnaStyle: (style: LearnerStyle) => {
                    setDnaProfile((prev) => {
                      const next = {
                        ...prev,
                        preferredStyle: style,
                        updatedAt: new Date().toISOString(),
                      };
                      void saveAdaptiveDnaProfile(user.uid, next).catch(() => {});
                      return next;
                    });
                  },
                  onRecordDnaSignal: recordDnaSignal,
                  knowledgeMaps,
                  onSaveKnowledgeMap: async (map) => {
                    const id = await saveKnowledgeMapDoc(user.uid, map);
                    setKnowledgeMaps((prev) => [
                      { ...map, id, createdAt: new Date().toISOString() },
                      ...prev,
                    ]);
                    recordStudyActivity('roadmap', `Built Knowledge Map: ${map.mapTitle}`, 45);
                    return id;
                  },
                  onDeleteKnowledgeMap: async (mapId) => {
                    await deleteKnowledgeMapDoc(user.uid, mapId);
                    setKnowledgeMaps((prev) => prev.filter((m) => m.id !== mapId));
                  },
                  examPlans,
                  onSaveExamPlan: async (plan) => {
                    const id = await saveExamPlanDoc(user.uid, plan);
                    setExamPlans((prev) => [
                      { ...plan, id, createdAt: new Date().toISOString() },
                      ...prev,
                    ]);
                    recordStudyActivity('tutor', `Created Exam SOS Plan: ${plan.examTitle}`, 40);
                    return id;
                  },
                  onDeleteExamPlan: async (planId) => {
                    await deleteExamPlanDoc(user.uid, planId);
                    setExamPlans((prev) => prev.filter((p) => p.id !== planId));
                  },
                }}
                labProps={{
                  courses,
                  notes,
                  lectures,
                  modules,
                  meetings,
                  onRecordDnaSignal: recordDnaSignal,
                  onSaveSmartNote: async (note) => {
                    const id = await createSmartNoteDoc(user.uid, note);
                    recordStudyActivity('library', `Saved Visual Lab note: ${note.title}`, 20);
                    return id;
                  },
                }}
              />
            )}

            {activeTab === 'library' && (
              <LibraryView
                studentName={user.displayName || ''}
                courses={courses}
                lectures={lectures}
                modules={modules}
                notes={notes}
                googleToken={gmailToken}
                activeSubTab={librarySubTab}
                onChangeSubTab={setLibrarySubTab}
                powerToolsEnabled={powerToolsEnabled}
                latestExtensionClip={latestExtensionClip}
                onClearExtensionClip={() => setLatestExtensionClip(null)}
                selectedItem={selectedLibraryItem}
                onSelectItem={setSelectedLibraryItem}
                onSaveLecture={async (lecture) => {
                  const id = await createLectureDoc(user.uid, lecture);
                  recordStudyActivity('library', `Added lecture: ${lecture.title}`, 40);
                  return id;
                }}
                onSaveModule={async (mod) => {
                  const id = await createModuleDoc(user.uid, mod);
                  recordStudyActivity('library', `Uploaded module guide: ${mod.title}`, 40);
                  return id;
                }}
                onSaveNote={async (note) => {
                  const id = await createSmartNoteDoc(user.uid, note);
                  recordStudyActivity('library', `Created note: ${note.title}`, 20);
                  return id;
                }}
                onUpdateNote={(noteId, note) => updateSmartNoteDoc(user.uid, noteId, note)}
                onDeleteNote={(noteId) => deleteSmartNoteDoc(user.uid, noteId)}
                onUpdateLectureOrg={(lectureId, updates) =>
                  updateLectureOrganizationDoc(user.uid, lectureId, updates)
                }
                onUpdateModuleOrg={(moduleId, updates) =>
                  updateModuleOrganizationDoc(user.uid, moduleId, updates)
                }
                onMarkLectureActionAdded={async (lectureId, actionIndex) => {
                  const target = lectures.find((l) => l.id === lectureId);
                  if (!target) return;
                  const updated = target.actionItems.map((item, idx) =>
                    idx === actionIndex ? { ...item, addedToTracker: true } : item,
                  );
                  await updateLectureActionsDoc(user.uid, lectureId, updated);
                }}
                onAddTask={(task) => createTaskDoc(user.uid, task)}
                onDeleteLecture={async (lectureId) => {
                  await deleteLectureDoc(user.uid, lectureId);
                  if (selectedLibraryItem?.kind === 'lecture' && selectedLibraryItem.id === lectureId) {
                    setSelectedLibraryItem(null);
                  }
                }}
                onDeleteModule={async (moduleId) => {
                  await deleteModuleDoc(user.uid, moduleId);
                  if (selectedLibraryItem?.kind === 'module' && selectedLibraryItem.id === moduleId) {
                    setSelectedLibraryItem(null);
                  }
                }}
                moduleAnnotations={moduleAnnotations}
                onCreateModuleAnnotation={async (ann) => {
                  const id = await createModuleAnnotationDoc(user.uid, ann);
                  recordStudyActivity('library', 'Annotated PDF study guide', 15);
                  return id;
                }}
                onUpdateModuleAnnotation={(annotationId, updates, kind) =>
                  updateModuleAnnotationDoc(user.uid, annotationId, updates, kind)
                }
                onDeleteModuleAnnotation={(annotationId) =>
                  deleteModuleAnnotationDoc(user.uid, annotationId)
                }
                devResources={devResources}
                initialResourceQuery={pendingResourceQuery}
                onCreateDevResource={async (res) => {
                  const id = await createDevResourceDoc(user.uid, res);
                  recordStudyActivity('library', `Saved resource: ${res.title}`, 20);
                  return id;
                }}
                onDeleteDevResource={(id) => deleteDevResourceDoc(user.uid, id)}
                onListenInAudioCoach={(topic, courseCode) => {
                  hasNavigatedRef.current = true;
                  setPendingAudioLesson({ topic, courseCode });
                  setStudyPillar('tutor');
                  setTutorSubTab('audio');
                  setActiveTab('study');
                }}
                onAskChatbotWithContext={(courseCode, question) => {
                  hasNavigatedRef.current = true;
                  setPendingTutorPrompt({ courseCode, question });
                  setStudyPillar('tutor');
                  setTutorSubTab('qa');
                  setActiveTab('study');
                }}
                onStartCoachWithMaterial={(courseCode, materialId, topicFocus) => {
                  hasNavigatedRef.current = true;
                  setPendingSocraticFocus({ courseCode, materialId, topicFocus });
                  setStudyPillar('tutor');
                  setTutorSubTab('socratic');
                  setActiveTab('study');
                }}
                onStartQuizWithMaterial={(courseCode, materialId, topicFocus) => {
                  hasNavigatedRef.current = true;
                  setPendingQuizRequest({ courseCode, materialId, topicFocus });
                  setStudyPillar('practice');
                  setTutorSubTab('quiz');
                  setActiveTab('study');
                }}
                onOpenMasteryRoadmap={() => {
                  hasNavigatedRef.current = true;
                  setStudyPillar('maps');
                  setTutorSubTab('roadmap');
                  setActiveTab('study');
                }}
                onRecordPracticeXp={(source, label, xp) =>
                  recordStudyActivity(source, label, xp)
                }
              />
            )}

            {activeTab === 'schedule' && (
              <ScheduleHubView
                section={scheduleSection}
                onChangeSection={setScheduleSection}
                workspaceSubTab={workspaceSubTab}
                onChangeWorkspaceSubTab={setWorkspaceSubTab}
                userEmail={user.email}
                googleToken={gmailToken}
                courses={courses}
                tasks={tasks}
                lectures={lectures}
                modules={modules}
                notes={notes}
                meetings={meetings}
                studySets={studySets}
                sprint={sprint}
                progressReport={progressReport}
                emails={emails}
                selectedEmailId={selectedEmailId}
                onEmailsChange={setEmails}
                onSelectEmail={setSelectedEmailId}
                onConnectGoogle={() => handleGoogleSignIn({ includeWorkspace: true })}
                onTokenExpired={() => {
                  clearAccessToken();
                  setGmailToken(null);
                }}
                onAddTask={(task) => createTaskDoc(user.uid, task)}
                onUpdateTaskStatus={(taskId, status: ClassworkStatus) =>
                  updateTaskStatusDoc(user.uid, taskId, status)
                }
                onDeleteTask={(taskId) => deleteTaskDoc(user.uid, taskId)}
                onOpenAddModal={() => setIsAddModalOpen(true)}
                onSaveSmartNote={(note) => createSmartNoteDoc(user.uid, note)}
                onUpdateTaskSchedule={(taskId, updates) =>
                  updateTaskScheduleDoc(user.uid, taskId, updates)
                }
                onSaveModuleFromDoc={(guide) => createModuleDoc(user.uid, guide)}
                onOpenLibraryModule={(moduleId) => {
                  setSelectedLibraryItem({ kind: 'module', id: moduleId });
                  setActiveTab('library');
                }}
                onSaveMeeting={async (meeting) => {
                  const id = await createMeetingDoc(user.uid, meeting);
                  recordStudyActivity('meetings', `Analyzed meeting: ${meeting.title}`, 50);
                  return id;
                }}
                onUpdateMeetingActions={(meetingId, actionItems) =>
                  updateMeetingActionsDoc(user.uid, meetingId, actionItems)
                }
                onDeleteMeeting={(meetingId) => deleteMeetingDoc(user.uid, meetingId)}
              />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-[#E5DAC1] dark:border-slate-800 ivory-header-surface mt-8 mb-20 md:mb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs text-stone-600 dark:text-slate-400">
          <span>StudyTrack AI · {PROGRAM_LABEL}</span>
          <div className="flex items-center gap-4">
            <span className="font-mono">{user.email}</span>
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 text-stone-700 dark:text-slate-300 hover:text-stone-950 dark:hover:text-white font-medium"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </footer>

      {/* Floating 5-Slot Mobile Bottom Navigation Dock (Home | Study | + Drop | Library | Schedule) */}
      <nav
        aria-label="Mobile Quick Navigation Dock"
        className="md:hidden fixed bottom-2 inset-x-3 z-40 rounded-2xl bg-[#16130E]/96 text-stone-300 border border-amber-400/40 shadow-[0_14px_38px_rgba(28,22,11,0.45)] backdrop-blur-xl px-2 py-1"
      >
        <div className="grid grid-cols-5 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              hasNavigatedRef.current = true;
              setActiveTab('overview');
            }}
            aria-current={activeTab === 'overview' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-medium transition-colors ${
              activeTab === 'overview'
                ? 'bg-gradient-to-b from-amber-500/25 to-amber-700/15 text-amber-200 border border-amber-400/55 shadow-[inset_0_1px_0_rgba(255,230,150,0.28)]'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <AppIcon slot="overview" className="w-4 h-4 mb-0.5" />
            Home
          </button>

          <button
            type="button"
            onClick={() => {
              hasNavigatedRef.current = true;
              setActiveTab('study');
            }}
            aria-current={activeTab === 'study' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-medium transition-colors ${
              activeTab === 'study'
                ? 'bg-gradient-to-b from-amber-500/25 to-amber-700/15 text-amber-200 border border-amber-400/55 shadow-[inset_0_1px_0_rgba(255,230,150,0.28)]'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <AppIcon slot="tutor" className="w-4 h-4 mb-0.5" />
            Study
          </button>

          {/* Center Elevated Champagne Gold Drop Anything Action */}
          <button
            type="button"
            onClick={() => setDropModalOpen(true)}
            aria-label="Drop anything or upload study material"
            className="mx-auto -mt-4 w-13 h-13 aspect-square rounded-full gold-metallic-btn font-bold text-[10px] flex flex-col items-center justify-center gap-0.5 shadow-[0_8px_22px_rgba(180,126,24,0.55)] border-[3px] border-[#FAF7F0] dark:border-slate-900 active:scale-95 transition-transform shrink-0"
          >
            <FileUp className="w-4 h-4 stroke-[2.3]" />
            <span>Drop</span>
          </button>

          <button
            type="button"
            onClick={() => {
              hasNavigatedRef.current = true;
              setActiveTab('library');
            }}
            aria-current={activeTab === 'library' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-medium transition-colors ${
              activeTab === 'library'
                ? 'bg-gradient-to-b from-amber-500/25 to-amber-700/15 text-amber-200 border border-amber-400/55 shadow-[inset_0_1px_0_rgba(255,230,150,0.28)]'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <AppIcon slot="library" className="w-4 h-4 mb-0.5" />
            Library
          </button>

          <button
            type="button"
            onClick={() => {
              hasNavigatedRef.current = true;
              setActiveTab('schedule');
            }}
            aria-current={activeTab === 'schedule' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-medium transition-colors ${
              activeTab === 'schedule'
                ? 'bg-gradient-to-b from-amber-500/25 to-amber-700/15 text-amber-200 border border-amber-400/55 shadow-[inset_0_1px_0_rgba(255,230,150,0.28)]'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <AppIcon slot="workspace" className="w-4 h-4 mb-0.5" />
            Schedule
          </button>
        </div>
      </nav>

      <AddTaskModal
        isOpen={isAddModalOpen}
        courses={courses}
        onClose={() => setIsAddModalOpen(false)}
        onAddTask={(task) => createTaskDoc(user.uid, task)}
        onAddCourse={(course) => createCourseDoc(user.uid, course)}
      />

      <DropAnythingModal
        isOpen={dropModalOpen}
        onClose={() => setDropModalOpen(false)}
        courses={courses}
        activeBundle={activeLearningBundle}
        onBundleChange={handleChangeLearningBundle}
        onOpenShorts={() => {
          hasNavigatedRef.current = true;
          setStudyPillar('shorts');
          setTutorSubTab('shorts');
          setActiveTab('study');
        }}
        onOpenQuiz={() => {
          hasNavigatedRef.current = true;
          setStudyPillar('practice');
          setTutorSubTab('quiz');
          setActiveTab('study');
        }}
        onOpen3DWithPrompt={(prompt) => {
          hasNavigatedRef.current = true;
          setPendingLabPrompt(prompt);
          setPendingLabSection('visualize');
          setStudyPillar('lab');
          setActiveTab('study');
        }}
        onOpenAudioCoach={(topic, courseCode) => {
          hasNavigatedRef.current = true;
          setPendingAudioLesson({ topic, courseCode });
          setStudyPillar('tutor');
          setTutorSubTab('audio');
          setActiveTab('study');
        }}
        onSaveSmartNote={async (note) => {
          const id = await createSmartNoteDoc(user.uid, note);
          recordStudyActivity('library', `Saved Smart Note: ${note.title}`, 20);
          return id;
        }}
        onCreateStudySet={async (studySet) => {
          const id = await createStudySetDoc(user.uid, studySet);
          recordStudyActivity('tutor', `Created Study Set: ${studySet.title}`, 30);
          return id;
        }}
        onSaveStudyShorts={async (shortsBatch) => {
          const ids = await createStudyShortsBatchDoc(user.uid, shortsBatch);
          recordStudyActivity('tutor', `Created ${shortsBatch.length} Study Shorts`, 25);
          return ids;
        }}
        onRecordDnaSignal={recordDnaSignal}
        onOpenAddTaskModal={() => setIsAddModalOpen(true)}
      />

      <FirstWinOnboardingModal
        isOpen={showFirstWinModal}
        courses={courses}
        initialVibe={userPreferences.preferredLearningVibe || 'visual'}
        onSelectVibe={(vibe) => updateUserPreferences({ preferredLearningVibe: vibe })}
        onBundleReady={handleChangeLearningBundle}
        onSaveSmartNote={async (note) => {
          const id = await createSmartNoteDoc(user.uid, note);
          recordStudyActivity('library', `Saved Smart Note: ${note.title}`, 20);
          return id;
        }}
        onCreateStudySet={async (studySet) => {
          const id = await createStudySetDoc(user.uid, studySet);
          recordStudyActivity('tutor', `Created Study Set: ${studySet.title}`, 30);
          return id;
        }}
        onSaveStudyShorts={async (shortsBatch) => {
          const ids = await createStudyShortsBatchDoc(user.uid, shortsBatch);
          recordStudyActivity('tutor', `Created ${shortsBatch.length} Study Shorts`, 25);
          return ids;
        }}
        onRecordDnaSignal={recordDnaSignal}
        onCompleteAndLaunch={(target) => {
          setForceFirstWinOpen(false);
          updateUserPreferences({ firstWinCompleted: true });
          hasNavigatedRef.current = true;
          if (target === 'shorts') {
            setStudyPillar('shorts');
            setTutorSubTab('shorts');
            setActiveTab('study');
          } else if (target === 'lab') {
            setStudyPillar('lab');
            setPendingLabSection('visualize');
            setActiveTab('study');
          } else {
            setActiveTab('overview');
          }
        }}
        onSkip={() => {
          setForceFirstWinOpen(false);
          updateUserPreferences({ firstWinCompleted: true });
        }}
        onLaunchSpotlightTour={() => {
          setForceFirstWinOpen(false);
          updateUserPreferences({ firstWinCompleted: true });
          setTourOpen(true);
        }}
      />

      <AppSettingsModal
        isOpen={settingsModal.open}
        initialTab={settingsModal.tab}
        onClose={() => setSettingsModal((prev) => ({ ...prev, open: false }))}
        powerToolsEnabled={powerToolsEnabled}
        onTogglePowerTools={(enabled) => updateUserPreferences({ powerToolsEnabled: enabled })}
        preferredVibe={userPreferences.preferredLearningVibe || 'visual'}
        onChangePreferredVibe={(vibe) => updateUserPreferences({ preferredLearningVibe: vibe })}
        onOpenThemeStudio={() => setThemeEditorOpen(true)}
        onReplayFirstWin={() => setForceFirstWinOpen(true)}
        onReplaySpotlightTour={() => setTourOpen(true)}
        courses={courses}
        tasks={tasks}
        lectures={lectures}
        modules={modules}
        notes={notes}
        meetings={meetings}
        studySets={studySets}
        onSaveSmartNote={async (note) => {
          const id = await createSmartNoteDoc(user.uid, note);
          recordStudyActivity('library', `Saved Smart Note: ${note.title}`, 20);
          return id;
        }}
      />

      <GuidedTourOverlay
        isOpen={tourOpen}
        onClose={handleCloseTour}
        onNavigateForTour={handleNavigateForTour}
      />

      {badgeToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 z-50 max-w-sm rounded-xl border border-amber-400/60 bg-slate-900 text-white shadow-2xl p-4 flex items-start gap-3"
        >
          <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-400/50 flex items-center justify-center shrink-0">
            <Trophy className="w-4 h-4 text-amber-300" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Knowledge Badge Unlocked · +{badgeToast.xp} XP
            </p>
            <p className="text-sm font-semibold text-white mt-0.5">
              {badgeToast.badges.join(' & ')}
            </p>
            <p className="text-xs text-slate-300 mt-0.5 truncate">{badgeToast.title}</p>
          </div>
          <button
            type="button"
            onClick={() => setBadgeToast(null)}
            aria-label="Dismiss achievement notification"
            className="p-1 rounded-lg text-slate-400 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AccessibilityProvider>
        <ThemeBackgroundLayer />
        <SciFiCursor />
        <StudyTrackWorkspace />
        <ThemeEditorModal />
      </AccessibilityProvider>
    </ErrorBoundary>
  );
}
