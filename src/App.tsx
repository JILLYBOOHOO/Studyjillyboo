import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Compass,
  ExternalLink,
  LayoutGrid,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Smartphone,
  Trophy,
  X,
} from 'lucide-react';
import { AppIcon } from './lib/customIcons';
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
import { ClassworkView } from './components/ClassworkView';
import { DEFAULT_CLASS_QUERY } from './components/EmailView';
import { ErrorBoundary } from './components/ErrorBoundary';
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
import { MeetingAssistantView } from './components/MeetingAssistantView';
import { OverviewView } from './components/OverviewView';
import { SafeImage } from './components/SafeImage';
import { SciFiCursor } from './components/SciFiCursor';
import { ThemeBackgroundLayer } from './components/ThemeBackgroundLayer';
import { ThemeEditorModal } from './components/ThemeEditorModal';
import { type TutorSubTab, TutorView } from './components/TutorView';
import { VisualLabView } from './components/VisualLabView';
import { type WorkspaceSubTab, WorkspaceView } from './components/WorkspaceView';

const PROGRAM_LABEL = 'Associate Degree in Artificial Intelligence';
import {
  clearAllUserData,
  clearTutorThreadDoc,
  createCourseDoc,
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
  CatchUpSprint,
  ClassworkItem,
  ClassworkStatus,
  Course,
  DevResourceItem,
  EmailMessageSummary,
  GamificationActivitySource,
  GamificationProfile,
  InteractiveQuiz,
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
  UserStudyPreferences,
  VoiceLessonSession,
} from './types';
import {
  loadCachedUserPreferences,
  sanitizeUserPreferences,
  saveCachedUserPreferences,
  serializePrefsComparable,
} from './lib/userPreferences';

type ActiveTab = 'overview' | 'classwork' | 'library' | 'tutor' | 'studio' | 'meetings' | 'workspace';

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; tip: string }> = [
  {
    id: 'overview',
    label: 'Overview',
    tip: 'Compact HUD dashboard, Quick Search, Radial Quick Actions & Catch-Up Sprint.',
  },
  {
    id: 'classwork',
    label: 'Classwork',
    tip: 'Track every assignment, deadline, lab, and catch-up priority by course.',
  },
  {
    id: 'library',
    label: 'Library',
    tip: 'Zoom recordings, module guides, PDFs, Smart Notes & Chrome Extension clips.',
  },
  {
    id: 'tutor',
    label: 'Tutor',
    tip: 'Flashcards, Spaced Repetition, Live Voice Typing, Mastery Coach & Smart Quizzes.',
  },
  {
    id: 'studio',
    label: 'Visual Lab',
    tip: 'Explodable 3D Digital Twin models, auto mind maps & visual study posters.',
  },
  {
    id: 'meetings',
    label: 'Meetings',
    tip: 'Live meeting listener, slide screenshot carousel, teacher chat & action items.',
  },
  {
    id: 'workspace',
    label: 'Workspace',
    tip: 'Weekly drag-and-drop Calendar Schedule plus Gmail, Calendar & Google Docs sync.',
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
    themeConfig,
    textScale,
    speechRate,
    reducedMotion,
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
  const [librarySubTab, setLibrarySubTab] = useState<LibrarySubTab>('materials');
  const [tutorSubTab, setTutorSubTab] = useState<TutorSubTab>('studysets');
  const [workspaceSubTab, setWorkspaceSubTab] = useState<WorkspaceSubTab>('schedule');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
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
    const validTabs: ActiveTab[] = [
      'overview',
      'classwork',
      'library',
      'tutor',
      'studio',
      'meetings',
      'workspace',
    ];
    if (validTabs.includes(tab as ActiveTab)) {
      hasNavigatedRef.current = true;
      setActiveTab(tab as ActiveTab);
    }
    if (
      tab === 'workspace' &&
      (subTab === 'schedule' ||
        subTab === 'gmail' ||
        subTab === 'calendar' ||
        subTab === 'docs' ||
        subTab === 'integrations')
    ) {
      setWorkspaceSubTab(subTab);
    } else if (
      tab === 'tutor' &&
      (subTab === 'shorts' ||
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
        subTab === 'duels')
    ) {
      setTutorSubTab(subTab);
    } else if (
      tab === 'library' &&
      (subTab === 'materials' ||
        subTab === 'resources' ||
        subTab === 'video' ||
        subTab === 'snip' ||
        subTab === 'notebook' ||
        subTab === 'extension')
    ) {
      setLibrarySubTab(subTab);
    }
  }, []);

  const handleResumeCheckpoint = useCallback(
    (cp: SessionCheckpoint) => {
      hasNavigatedRef.current = true;
      const subTab =
        cp.activeTab === 'library'
          ? cp.librarySubTab
          : cp.activeTab === 'tutor'
            ? cp.tutorSubTab
            : cp.activeTab === 'workspace'
              ? cp.workspaceSubTab
              : undefined;
      handleJumpToTab(cp.activeTab, subTab);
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
  const [badgeToast, setBadgeToast] = useState<{
    title: string;
    xp: number;
    badges: string[];
  } | null>(null);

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
        : activeTab === 'tutor'
          ? tutorSubTab
          : activeTab === 'workspace'
            ? workspaceSubTab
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
  }, [user, workspaceLoading, activeTab, librarySubTab, tutorSubTab, workspaceSubTab]);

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
          : activeTab === 'tutor'
            ? tutorSubTab
            : activeTab === 'workspace'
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
      hydratedPrefsUidRef.current = null;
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
      setTutorSubTab('duels');
      setActiveTab('tutor');
    } else if (coachTopic) {
      window.history.replaceState({}, '', window.location.pathname);
      setPendingSocraticFocus({ courseCode: 'ALL', topicFocus: coachTopic });
      setTutorSubTab('socratic');
      setActiveTab('tutor');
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
      setActiveTab('workspace');
    } else {
      setActiveTab('classwork');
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
      setActiveTab('workspace');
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

  const activeTabLabel = NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-transparent flex flex-col relative">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-blue-700 focus:text-white focus:rounded-lg focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Compact 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 glass-surface border-b border-slate-200 transition-colors">
        <div className="h-[2px] w-full neon-gradient-bar" aria-hidden="true" />
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-4">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="inline-flex items-center gap-2 text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <span
              ref={orbIconRef}
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-sm bg-gradient-to-tr from-cyan-400 to-indigo-500 inline-block"
            />
            StudyTrack AI
          </button>

          {/* Zone 2: Concise desktop single-line nav links with precision tooltips */}
          <nav
            data-tour="primary-nav"
            aria-label="Primary"
            className="hidden md:flex items-center gap-4 lg:gap-5 text-sm font-medium"
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const idx = NAV_ITEMS.findIndex((i) => i.id === activeTab);
                const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + NAV_ITEMS.length) % NAV_ITEMS.length;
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
                    className={`inline-flex items-center gap-1.5 py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-cyan-500 text-slate-900 dark:text-cyan-300 font-semibold'
                        : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    <AppIcon slot={item.id} className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                </Tooltip>
              );
            })}
          </nav>

          {/* Zone 3: Compact Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <Tooltip
              placement="bottom"
              title="Add New Item"
              content="Add a missed assignment, quiz deadline, lab, or course."
            >
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Add Item</span>
                <span className="sm:hidden">Add</span>
              </button>
            </Tooltip>
          </div>
        </div>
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
                onNavigate={(tab, subTab) => {
                  hasNavigatedRef.current = true;
                  if (
                    tab === 'workspace' &&
                    (subTab === 'schedule' ||
                      subTab === 'gmail' ||
                      subTab === 'calendar' ||
                      subTab === 'docs' ||
                      subTab === 'integrations')
                  ) {
                    setWorkspaceSubTab(subTab);
                  } else if (
                    tab === 'tutor' &&
                    (subTab === 'shorts' ||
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
                      subTab === 'duels')
                  ) {
                    setTutorSubTab(subTab);
                  } else if (
                    tab === 'library' &&
                    (subTab === 'materials' ||
                      subTab === 'resources' ||
                      subTab === 'video' ||
                      subTab === 'snip' ||
                      subTab === 'notebook' ||
                      subTab === 'extension')
                  ) {
                    setLibrarySubTab(subTab);
                  }
                  setActiveTab(tab);
                }}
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
                  setPendingSocraticFocus({ courseCode, topicFocus });
                  setTutorSubTab('socratic');
                  setActiveTab('tutor');
                }}
                onQuickStartQuiz={(courseCode, topicFocus) => {
                  setPendingQuizRequest({ courseCode, topicFocus });
                  setTutorSubTab('quiz');
                  setActiveTab('tutor');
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
              />
            )}

            {activeTab === 'classwork' && (
              <ClassworkView
                tasks={tasks}
                courses={courses}
                onUpdateStatus={(taskId, status: ClassworkStatus) =>
                  updateTaskStatusDoc(user.uid, taskId, status)
                }
                onDeleteTask={(taskId) => deleteTaskDoc(user.uid, taskId)}
                onOpenAddModal={() => setIsAddModalOpen(true)}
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
                  setTutorSubTab('audio');
                  setActiveTab('tutor');
                }}
                onAskChatbotWithContext={(courseCode, question) => {
                  setPendingTutorPrompt({ courseCode, question });
                  setTutorSubTab('qa');
                  setActiveTab('tutor');
                }}
                onStartCoachWithMaterial={(courseCode, materialId, topicFocus) => {
                  setPendingSocraticFocus({ courseCode, materialId, topicFocus });
                  setTutorSubTab('socratic');
                  setActiveTab('tutor');
                }}
                onStartQuizWithMaterial={(courseCode, materialId, topicFocus) => {
                  setPendingQuizRequest({ courseCode, materialId, topicFocus });
                  setTutorSubTab('quiz');
                  setActiveTab('tutor');
                }}
                onOpenMasteryRoadmap={() => {
                  hasNavigatedRef.current = true;
                  setTutorSubTab('roadmap');
                  setActiveTab('tutor');
                }}
              />
            )}

            {activeTab === 'tutor' && (
              <TutorView
                courses={courses}
                lectures={lectures}
                modules={modules}
                smartNotes={notes}
                meetings={meetings}
                studySets={studySets}
                emails={emails}
                qaThread={qaThread}
                socraticThread={socraticThread}
                quizzes={quizzes}
                activeSubTab={tutorSubTab}
                onChangeSubTab={setTutorSubTab}
                initialPrompt={pendingTutorPrompt}
                onClearInitialPrompt={() => setPendingTutorPrompt(null)}
                initialSocraticFocus={pendingSocraticFocus}
                onClearInitialSocraticFocus={() => setPendingSocraticFocus(null)}
                initialQuizRequest={pendingQuizRequest}
                onClearInitialQuizRequest={() => setPendingQuizRequest(null)}
                onSaveThread={async (mode, payload) => {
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
                }}
                onClearThread={async (mode) => {
                  const ref = mode === 'socratic' ? socraticThreadIdRef : qaThreadIdRef;
                  const fallbackId = mode === 'socratic' ? socraticThread?.id : qaThread?.id;
                  const targetId = ref.current || fallbackId;
                  if (targetId) {
                    ref.current = null;
                    await clearTutorThreadDoc(user.uid, targetId);
                  }
                }}
                onCreateQuiz={async (quiz) => {
                  const id = await createQuizDoc(user.uid, quiz);
                  recordStudyActivity('tutor', `Started quiz: ${quiz.title}`, 20);
                  return id;
                }}
                onUpdateQuizProgress={async (quizId, updates) => {
                  await updateQuizProgressDoc(user.uid, quizId, updates);
                  if (updates.completed) {
                    recordStudyActivity('tutor', 'Completed practice quiz', 45);
                  }
                }}
                onDeleteQuiz={(quizId) => deleteQuizDoc(user.uid, quizId)}
                onCreateStudySet={async (studySet) => {
                  const id = await createStudySetDoc(user.uid, studySet);
                  recordStudyActivity('tutor', `Created Study Set: ${studySet.title}`, 30);
                  return id;
                }}
                onUpdateStudySet={async (studySetId, updates) => {
                  await updateStudySetDoc(user.uid, studySetId, updates);
                  recordStudyActivity('tutor', 'Reviewed spaced repetition flashcards', 15);
                }}
                onDeleteStudySet={(studySetId) => deleteStudySetDoc(user.uid, studySetId)}
                onSaveSmartNote={async (note) => {
                  const id = await createSmartNoteDoc(user.uid, note);
                  recordStudyActivity('library', `Saved Smart Note: ${note.title}`, 20);
                  return id;
                }}
                onOpenCitation={handleOpenCitation}
                voiceSessions={voiceSessions}
                initialAudioLesson={pendingAudioLesson}
                onClearInitialAudioLesson={() => setPendingAudioLesson(null)}
                onCreateVoiceSession={async (s) => {
                  const id = await createVoiceLessonDoc(user.uid, s);
                  recordStudyActivity('tutor', `Saved Audio Story lesson: ${s.title}`, 30);
                  return id;
                }}
                onUpdateVoiceSession={(id, updates) => updateVoiceLessonDoc(user.uid, id, updates)}
                onDeleteVoiceSession={(id) => deleteVoiceLessonDoc(user.uid, id)}
                onOpenResourceLibrary={(q) => {
                  hasNavigatedRef.current = true;
                  setPendingResourceQuery(q || '');
                  setLibrarySubTab('resources');
                  setActiveTab('library');
                }}
                studyRoadmaps={studyRoadmaps}
                devResources={devResources}
                onCreateStudyRoadmap={async (roadmap) => {
                  const id = await createStudyRoadmapDoc(user.uid, roadmap);
                  recordStudyActivity('roadmap', `Built Mastery Roadmap: ${roadmap.title}`, 60);
                  return id;
                }}
                onUpdateStudyRoadmap={async (roadmapId, updates) => {
                  await updateStudyRoadmapDoc(user.uid, roadmapId, updates);
                  recordStudyActivity('roadmap', 'Updated Mastery Roadmap progress', 25);
                }}
                onDeleteStudyRoadmap={(roadmapId) => deleteStudyRoadmapDoc(user.uid, roadmapId)}
                onCreateDevResource={async (res) => {
                  const id = await createDevResourceDoc(user.uid, res);
                  recordStudyActivity('library', `Curated verified resource: ${res.title}`, 20);
                  return id;
                }}
                onLogStudyActivity={(source, label, xp) => recordStudyActivity(source, label, xp)}
                onOpenVisualLab={() => {
                  hasNavigatedRef.current = true;
                  setActiveTab('studio');
                }}
                uid={user.uid}
                studentName={user.displayName || user.email || 'Student'}
                mistakes={mistakes}
                initialDuelId={pendingDuelId}
                onClearInitialDuelId={() => setPendingDuelId(null)}
                onRecordMistake={async (m: {
                  courseCode: string;
                  topic: string;
                  prompt: string;
                  userWrongAnswer: string;
                  correctAnswer: string;
                  reflectionNote?: string;
                  sourceMode: MistakeSourceMode;
                }) => {
                  await upsertMistakeDoc(user.uid, mistakes, m);
                }}
                onUpdateMistake={(mistakeId, updates) =>
                  updateMistakeDoc(user.uid, mistakeId, updates)
                }
                onDeleteMistake={(mistakeId) => deleteMistakeDoc(user.uid, mistakeId)}
                savedStudyShorts={savedStudyShorts}
                onSaveStudyShorts={async (shortsBatch) => {
                  const ids = await createStudyShortsBatchDoc(user.uid, shortsBatch);
                  recordStudyActivity('tutor', `Created ${shortsBatch.length} Study Shorts`, 25);
                  return ids;
                }}
                onDeleteStudyShort={(shortId) => deleteStudyShortDoc(user.uid, shortId)}
                userPreferences={userPreferences}
                onUpdateUserPreferences={updateUserPreferences}
              />
            )}

            {activeTab === 'studio' && (
              <VisualLabView
                courses={courses}
                notes={notes}
                lectures={lectures}
                modules={modules}
                meetings={meetings}
                onSaveSmartNote={async (note) => {
                  const id = await createSmartNoteDoc(user.uid, note);
                  recordStudyActivity('library', `Saved Visual Lab note: ${note.title}`, 20);
                  return id;
                }}
              />
            )}

            {activeTab === 'meetings' && (
              <MeetingAssistantView
                courses={courses}
                notes={notes}
                meetings={meetings}
                googleToken={gmailToken}
                onConnectGoogle={() => handleGoogleSignIn({ includeWorkspace: true })}
                onSaveMeeting={async (meeting) => {
                  const id = await createMeetingDoc(user.uid, meeting);
                  recordStudyActivity('meetings', `Analyzed meeting: ${meeting.title}`, 50);
                  return id;
                }}
                onUpdateMeetingActions={(meetingId, actionItems) =>
                  updateMeetingActionsDoc(user.uid, meetingId, actionItems)
                }
                onDeleteMeeting={(meetingId) => deleteMeetingDoc(user.uid, meetingId)}
                onSaveSmartNote={async (note) => {
                  const id = await createSmartNoteDoc(user.uid, note);
                  recordStudyActivity('library', `Saved meeting note: ${note.title}`, 20);
                  return id;
                }}
                onAddTask={(task) => createTaskDoc(user.uid, task)}
              />
            )}

            {activeTab === 'workspace' && (
              <WorkspaceView
                subTab={workspaceSubTab}
                onChangeSubTab={setWorkspaceSubTab}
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
                onSaveSmartNote={(note) => createSmartNoteDoc(user.uid, note)}
                onUpdateTaskSchedule={(taskId, updates) =>
                  updateTaskScheduleDoc(user.uid, taskId, updates)
                }
                onSaveModuleFromDoc={(guide) => createModuleDoc(user.uid, guide)}
                onOpenLibraryModule={(moduleId) => {
                  setSelectedLibraryItem({ kind: 'module', id: moduleId });
                  setActiveTab('library');
                }}
              />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 glass-surface mt-8 mb-20 md:mb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>StudyTrack AI · {PROGRAM_LABEL}</span>
          <div className="flex items-center gap-4">
            <span className="font-mono">{user.email}</span>
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 font-medium"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile More Drawer (1-tap access to Schedule, Library, Visual Lab, Meetings & Tour) */}
      {mobileMoreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end p-3"
          role="dialog"
          aria-modal="true"
          aria-label="More StudyTrack Tools"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full rounded-2xl bg-slate-950/96 border border-cyan-500/35 p-4 space-y-3 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                All Study Tools
              </span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Close tools drawer"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setWorkspaceSubTab('schedule');
                  setActiveTab('workspace');
                  setMobileMoreOpen(false);
                }}
                className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-900 border border-cyan-500/30 text-left hover:bg-slate-800"
              >
                <AppIcon slot="workspace" className="w-4 h-4 text-cyan-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Schedule</p>
                  <p className="text-[10px] text-slate-400 truncate">Weekly drag &amp; drop</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  hasNavigatedRef.current = true;
                  setActiveTab('library');
                  setMobileMoreOpen(false);
                }}
                className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-900 border border-purple-500/30 text-left hover:bg-slate-800"
              >
                <AppIcon slot="library" className="w-4 h-4 text-purple-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Library</p>
                  <p className="text-[10px] text-slate-400 truncate">Zoom, PDFs &amp; Notes</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  hasNavigatedRef.current = true;
                  setActiveTab('studio');
                  setMobileMoreOpen(false);
                }}
                className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-900 border border-lime-500/30 text-left hover:bg-slate-800"
              >
                <AppIcon slot="studio" className="w-4 h-4 text-lime-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">3D Visual Lab</p>
                  <p className="text-[10px] text-slate-400 truncate">3D Twin &amp; Posters</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  hasNavigatedRef.current = true;
                  setActiveTab('meetings');
                  setMobileMoreOpen(false);
                }}
                className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-900 border border-rose-500/30 text-left hover:bg-slate-800"
              >
                <AppIcon slot="meetings" className="w-4 h-4 text-rose-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Live Meetings</p>
                  <p className="text-[10px] text-slate-400 truncate">Captions &amp; Slides</p>
                </div>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                hasNavigatedRef.current = true;
                setTutorSubTab('shorts');
                setActiveTab('tutor');
                setMobileMoreOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold"
            >
              Open Study Shorts Swipe Feed
            </button>

            <button
              type="button"
              onClick={() => {
                hasNavigatedRef.current = true;
                setWorkspaceSubTab('integrations');
                setActiveTab('workspace');
                setMobileMoreOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-semibold"
            >
              Connect ChatGPT, Claude, Gemini &amp; Apps
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileMoreOpen(false);
                setTourOpen(true);
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-semibold"
            >
              <Compass className="w-4 h-4" />
              Start 60-Second Guided Tour
            </button>
          </div>
        </div>
      )}

      {/* Floating Mobile Bottom Navigation Dock (Thumb-Zone Reference Style) */}
      <nav
        aria-label="Mobile Quick Navigation Dock"
        className="md:hidden fixed bottom-3 inset-x-3 z-40 rounded-2xl bg-slate-950/92 text-slate-200 border border-cyan-500/35 shadow-[0_14px_40px_rgba(2,6,23,0.75)] backdrop-blur-xl px-2 py-1.5"
      >
        <div className="grid grid-cols-5 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              hasNavigatedRef.current = true;
              setMobileMoreOpen(false);
              setActiveTab('overview');
            }}
            aria-current={activeTab === 'overview' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-medium transition-colors ${
              activeTab === 'overview' ? 'text-cyan-300' : 'text-slate-400'
            }`}
          >
            <AppIcon slot="overview" className="w-4 h-4 mb-0.5" />
            Home
          </button>

          <button
            type="button"
            onClick={() => {
              hasNavigatedRef.current = true;
              setMobileMoreOpen(false);
              setActiveTab('classwork');
            }}
            aria-current={activeTab === 'classwork' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-medium transition-colors ${
              activeTab === 'classwork' ? 'text-cyan-300' : 'text-slate-400'
            }`}
          >
            <AppIcon slot="classwork" className="w-4 h-4 mb-0.5" />
            Tasks
          </button>

          {/* Center Glowing Primary Action Pill */}
          <button
            type="button"
            onClick={() => {
              setMobileMoreOpen(false);
              setIsAddModalOpen(true);
            }}
            aria-label="Add new task or course"
            className="mx-auto -mt-4 w-14 h-11 rounded-full bg-gradient-to-tr from-cyan-500 to-blue-600 text-slate-950 font-bold text-[11px] flex items-center justify-center gap-0.5 shadow-[0_0_22px_rgba(34,211,238,0.65)] border border-cyan-300/80 active:scale-95 transition-transform"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add</span>
          </button>

          <button
            type="button"
            onClick={() => {
              hasNavigatedRef.current = true;
              setMobileMoreOpen(false);
              setActiveTab('tutor');
            }}
            aria-current={activeTab === 'tutor' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-medium transition-colors ${
              activeTab === 'tutor' ? 'text-cyan-300' : 'text-slate-400'
            }`}
          >
            <AppIcon slot="tutor" className="w-4 h-4 mb-0.5" />
            Tutor
          </button>

          <button
            type="button"
            onClick={() => setMobileMoreOpen((v) => !v)}
            aria-expanded={mobileMoreOpen}
            className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-medium transition-colors ${
              mobileMoreOpen ||
              activeTab === 'workspace' ||
              activeTab === 'library' ||
              activeTab === 'studio' ||
              activeTab === 'meetings'
                ? 'text-cyan-300'
                : 'text-slate-400'
            }`}
          >
            <LayoutGrid className="w-4 h-4 mb-0.5" />
            More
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
