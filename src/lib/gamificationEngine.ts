import type {
  BadgeDefinition,
  DevResourceItem,
  GamificationActivitySource,
  GamificationEventRecord,
  GamificationProfile,
  InteractiveQuiz,
  LectureAnalysis,
  MeetingRecord,
  ModuleAnnotation,
  ModuleGuide,
  SmartNoteCard,
  StudyRoadmap,
  StudySetRecord,
  TutorThread,
  UnlockedBadgeRecord,
  VoiceLessonSession,
} from '../types';

export interface GamificationMetricsInput {
  profile: GamificationProfile | null;
  lectures: LectureAnalysis[];
  modules: ModuleGuide[];
  notes: SmartNoteCard[];
  moduleAnnotations: ModuleAnnotation[];
  devResources: DevResourceItem[];
  meetings: MeetingRecord[];
  quizzes: InteractiveQuiz[];
  tutorThreads: TutorThread[];
  studySets: StudySetRecord[];
  voiceSessions: VoiceLessonSession[];
  studyRoadmaps: StudyRoadmap[];
}

export interface EvaluatedBadgeStatus {
  badge: BadgeDefinition;
  currentValue: number;
  targetValue: number;
  percent: number;
  unlocked: boolean;
  unlockedAt?: string;
}

export interface StudyLevelInfo {
  level: number;
  title: string;
  totalXp: number;
  currentLevelMinXp: number;
  nextLevelXp: number;
  progressPct: number;
}

export const STREAK_FREEZE_COST_XP = 150;

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() - 1);
  const py = dt.getFullYear();
  const pm = String(dt.getMonth() + 1).padStart(2, '0');
  const pd = String(dt.getDate()).padStart(2, '0');
  return `${py}-${pm}-${pd}`;
}

export function calculateStreakFromDates(
  activeDates: string[],
  referenceToday = getTodayDateKey(),
  freezeDates: string[] = [],
): {
  currentStreakDays: number;
  longestStreakDays: number;
  atRiskYesterday: boolean;
} {
  const cleanSet = new Set(
    (activeDates || []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
  );
  const freezeSet = new Set(
    (freezeDates || []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !cleanSet.has(d)),
  );
  if (cleanSet.size === 0) {
    return { currentStreakDays: 0, longestStreakDays: 0, atRiskYesterday: false };
  }

  // Walk chronologically across combined active + freeze dates to measure longest unbroken active run
  const combined = Array.from(new Set([...cleanSet, ...freezeSet])).sort();
  let longest = cleanSet.has(combined[0]) ? 1 : 0;
  let run = cleanSet.has(combined[0]) ? 1 : 0;
  for (let i = 1; i < combined.length; i++) {
    if (getPreviousDateKey(combined[i]) === combined[i - 1]) {
      if (cleanSet.has(combined[i])) {
        run += 1;
        if (run > longest) longest = run;
      }
    } else {
      run = cleanSet.has(combined[i]) ? 1 : 0;
    }
  }

  // Current streak counts backwards from today or yesterday; freeze dates keep chain bridged
  const yesterday = getPreviousDateKey(referenceToday);
  const twoDaysAgo = getPreviousDateKey(yesterday);
  const atRiskYesterday =
    !cleanSet.has(referenceToday) &&
    !cleanSet.has(yesterday) &&
    !freezeSet.has(yesterday) &&
    cleanSet.has(twoDaysAgo);

  let cursor =
    cleanSet.has(referenceToday) || freezeSet.has(referenceToday)
      ? referenceToday
      : cleanSet.has(yesterday) || freezeSet.has(yesterday)
        ? yesterday
        : '';

  let current = 0;
  let guard = 0;
  while (cursor && (cleanSet.has(cursor) || freezeSet.has(cursor)) && guard < 3650) {
    if (cleanSet.has(cursor)) {
      current += 1;
    }
    cursor = getPreviousDateKey(cursor);
    guard += 1;
  }

  return {
    currentStreakDays: current,
    longestStreakDays: Math.max(longest, current),
    atRiskYesterday,
  };
}

export const KNOWLEDGE_BADGES: BadgeDefinition[] = [
  {
    id: 'streak_spark_3',
    title: 'Kaizen Spark',
    category: 'streak',
    tier: 'Bronze',
    description: 'Build momentum with 3 consecutive days of focused study across any StudyTrack tool.',
    criteriaText: 'Reach a 3-day study streak',
    iconKey: 'flame',
    targetValue: 3,
    evaluateProgress: (ctx) => ctx.streakDays,
  },
  {
    id: 'streak_master_7',
    title: '7-Day Discipline Flame',
    category: 'streak',
    tier: 'Silver',
    description: 'Practice Japanese Kaizen daily micro-consistency for an entire 7-day week.',
    criteriaText: 'Reach a 7-day study streak',
    iconKey: 'flame',
    targetValue: 7,
    evaluateProgress: (ctx) => ctx.streakDays,
  },
  {
    id: 'streak_grand_21',
    title: '21-Day Mastery Habit',
    category: 'streak',
    tier: 'Gold',
    description: 'Cement long-term neural retention with 21 active study streak days.',
    criteriaText: 'Reach a 21-day study streak',
    iconKey: 'trophy',
    targetValue: 21,
    evaluateProgress: (ctx) => ctx.streakDays,
  },
  {
    id: 'tutor_socratic_1',
    title: 'First Inquiry',
    category: 'tutor',
    tier: 'Bronze',
    description: 'Start learning actively with the AI Tutor Q&A, Socratic Mastery Coach, or Audio Story Studio.',
    criteriaText: 'Complete 3 Tutor interactions or sessions',
    iconKey: 'brain',
    targetValue: 3,
    evaluateProgress: (ctx) => ctx.tutorTotal,
  },
  {
    id: 'tutor_quiz_ace',
    title: 'Quiz Precision',
    category: 'tutor',
    tier: 'Silver',
    description: 'Prove active recall mastery by scoring 80%+ on interactive practice quizzes.',
    criteriaText: 'Complete 2 high-score quizzes (80%+)',
    iconKey: 'quiz',
    targetValue: 2,
    evaluateProgress: (ctx) => ctx.highScoreQuizzes,
  },
  {
    id: 'tutor_srs_architect',
    title: 'Spaced Repetition Scholar',
    category: 'tutor',
    tier: 'Gold',
    description: 'Use SM-2 spaced repetition flashcard decks and Study Sets to defeat the forgetting curve.',
    criteriaText: 'Build 2 Study Sets and review 10+ flashcards',
    iconKey: 'cards',
    targetValue: 10,
    evaluateProgress: (ctx) => ctx.dueReviewedCards + ctx.studySetsCount * 2,
  },
  {
    id: 'tutor_audio_explorer',
    title: 'Auditory Story Listener',
    category: 'tutor',
    tier: 'Bronze',
    description: 'Turn complex concepts into spoken stories, sports analogies, or interactive voice sessions.',
    criteriaText: 'Save or engage in 2 Audio Story / Live Voice lessons',
    iconKey: 'audio',
    targetValue: 2,
    evaluateProgress: (ctx) => ctx.audioSessionsCount,
  },
  {
    id: 'library_curator_3',
    title: 'Knowledge Vault Curator',
    category: 'library',
    tier: 'Bronze',
    description: 'Organize lectures, PDF module guides, or Smart Notes inside your Study Library.',
    criteriaText: 'Add 5 total items to your Study Library',
    iconKey: 'book',
    targetValue: 5,
    evaluateProgress: (ctx) => ctx.libraryTotal,
  },
  {
    id: 'library_annotator_5',
    title: 'Active Reader & Annotator',
    category: 'library',
    tier: 'Silver',
    description: 'Highlight key concepts and pin inline sticky notes directly onto your PDF study materials.',
    criteriaText: 'Create 5 inline PDF highlights or sticky notes',
    iconKey: 'highlighter',
    targetValue: 5,
    evaluateProgress: (ctx) => ctx.annotationsCount,
  },
  {
    id: 'library_dev_stack',
    title: 'Verified Stack Builder',
    category: 'library',
    tier: 'Silver',
    description: 'Collect verified documentation, GitHub repos, and roadmap-curated resources in Dev & AI Library.',
    criteriaText: 'Save 3 verified developer/AI resources to your Library',
    iconKey: 'code',
    targetValue: 3,
    evaluateProgress: (ctx) => ctx.savedDevResourcesCount,
  },
  {
    id: 'meetings_chronicle_1',
    title: 'Live Class Chronicler',
    category: 'meetings',
    tier: 'Bronze',
    description: 'Capture live class discussions, slides, and action items with the Meeting Assistant.',
    criteriaText: 'Analyze or save 1 live class meeting',
    iconKey: 'video',
    targetValue: 1,
    evaluateProgress: (ctx) => ctx.meetingsCount,
  },
  {
    id: 'meetings_strategist_3',
    title: 'Executive Synthesizer',
    category: 'meetings',
    tier: 'Gold',
    description: 'Turn multiple live classes into actionable study notes, slides, and flashcards.',
    criteriaText: 'Capture 3 analyzed meetings',
    iconKey: 'shield',
    targetValue: 3,
    evaluateProgress: (ctx) => ctx.meetingsCount,
  },
  {
    id: 'mastery_roadmap_creator',
    title: 'Eastern Mastery Navigator',
    category: 'mastery',
    tier: 'Silver',
    description: 'Generate an adaptive Mastery Roadmap combining syllabus structure, verified sources, and Japanese/Chinese pedagogy.',
    criteriaText: 'Create 1 Mastery Roadmap & complete 3 learning stages',
    iconKey: 'kanji',
    targetValue: 4,
    evaluateProgress: (ctx) => ctx.roadmapsCount + ctx.completedRoadmapStages,
  },
  {
    id: 'accessibility_champion',
    title: 'Inclusive Learner',
    category: 'accessibility',
    tier: 'Bronze',
    description: 'Personalize StudyTrack AI using TalkBack, High Contrast, Dyslexia Spacing, Focus Mode, or Read-Aloud audio.',
    criteriaText: 'Use assistive / multi-modal study controls 2 times',
    iconKey: 'accessibility',
    targetValue: 2,
    evaluateProgress: (ctx) => ctx.profile?.accessibilityActionsCount || 0,
  },
];

export function computeGamificationSnapshot(input: GamificationMetricsInput): {
  streakDays: number;
  longestStreakDays: number;
  streakFreezes: number;
  freezeDates: string[];
  atRiskYesterday: boolean;
  totalXp: number;
  level: StudyLevelInfo;
  badges: EvaluatedBadgeStatus[];
  unlockedCount: number;
  tutorEngagementCount: number;
  libraryEngagementCount: number;
  meetingsEngagementCount: number;
  activeDates: string[];
} {
  const profile = input.profile;
  const activeDates = Array.from(
    new Set([
      ...(profile?.activeDates || []),
      ...input.lectures.map((l) => l.createdAt.slice(0, 10)),
      ...input.modules.map((m) => m.createdAt.slice(0, 10)),
      ...input.notes.map((n) => n.createdAt.slice(0, 10)),
      ...input.meetings.map((m) => m.createdAt.slice(0, 10)),
      ...input.quizzes.map((q) => q.createdAt.slice(0, 10)),
      ...input.studySets.map((s) => s.createdAt.slice(0, 10)),
      ...input.studyRoadmaps.map((r) => r.createdAt.slice(0, 10)),
    ].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))),
  ).sort();

  const freezeDates = (profile?.freezeDates || []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  const computedStreak = calculateStreakFromDates(activeDates, getTodayDateKey(), freezeDates);
  const streakDays = Math.max(computedStreak.currentStreakDays, profile?.currentStreakDays || 0);
  const longestStreakDays = Math.max(
    computedStreak.longestStreakDays,
    profile?.longestStreakDays || 0,
    streakDays,
  );

  const tutorMessagesCount = input.tutorThreads.reduce(
    (sum, t) => sum + (t.messages?.length || 0),
    0,
  );
  const quizzesCompleted = input.quizzes.filter((q) => q.completed).length;
  const highScoreQuizzes = input.quizzes.filter(
    (q) => q.completed && q.totalQuestions > 0 && q.score / q.totalQuestions >= 0.8,
  ).length;
  const dueReviewedCards = input.studySets.reduce(
    (sum, s) => sum + s.cards.filter((c) => c.repetitions > 0).length,
    0,
  );
  const completedRoadmapStages = input.studyRoadmaps.reduce(
    (sum, r) => sum + r.stages.filter((st) => st.completed).length,
    0,
  );

  const tutorTotal = Math.max(
    profile?.tutorActionsCount || 0,
    tutorMessagesCount + quizzesCompleted + input.studySets.length + input.voiceSessions.length,
  );
  const libraryTotal = Math.max(
    profile?.libraryActionsCount || 0,
    input.lectures.length +
      input.modules.length +
      input.notes.length +
      input.moduleAnnotations.length +
      input.devResources.length,
  );
  const meetingsCount = Math.max(profile?.meetingActionsCount || 0, input.meetings.length);

  // Combine organic workspace XP + logged event XP (using Math.max baseline so existing work reflects fairly)
  const organicXp =
    tutorTotal * 20 +
    quizzesCompleted * 45 +
    dueReviewedCards * 12 +
    libraryTotal * 25 +
    meetingsCount * 50 +
    completedRoadmapStages * 40 +
    input.studyRoadmaps.length * 60 +
    streakDays * 30;
  const purchasedFreezes = Math.max(
    0,
    (profile?.streakFreezes ?? 1) + freezeDates.length - 1,
  );
  const adjustedOrganicXp = Math.max(0, organicXp - purchasedFreezes * STREAK_FREEZE_COST_XP);
  const totalXp = Math.max(adjustedOrganicXp, profile?.totalXp || 0);

  const unlockedMap = new Map<string, string>();
  for (const b of profile?.unlockedBadges || []) {
    unlockedMap.set(b.id, b.unlockedAt);
  }

  const evalCtx = {
    profile,
    tutorTotal,
    quizzesCompleted,
    highScoreQuizzes,
    studySetsCount: input.studySets.length,
    dueReviewedCards,
    audioSessionsCount: input.voiceSessions.length,
    libraryTotal,
    annotationsCount: input.moduleAnnotations.length,
    savedDevResourcesCount: input.devResources.length,
    meetingsCount,
    completedRoadmapStages,
    roadmapsCount: input.studyRoadmaps.length,
    streakDays,
  };

  const badges: EvaluatedBadgeStatus[] = KNOWLEDGE_BADGES.map((badge) => {
    const raw = Math.max(0, badge.evaluateProgress(evalCtx));
    const currentValue = Math.min(raw, badge.targetValue);
    const percent = Math.min(100, Math.round((currentValue / badge.targetValue) * 100));
    const unlocked = raw >= badge.targetValue || unlockedMap.has(badge.id);
    return {
      badge,
      currentValue,
      targetValue: badge.targetValue,
      percent,
      unlocked,
      unlockedAt: unlockedMap.get(badge.id),
    };
  });

  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const level = computeStudyLevel(totalXp);

  return {
    streakDays,
    longestStreakDays,
    streakFreezes: Math.max(0, profile?.streakFreezes ?? 1),
    freezeDates,
    atRiskYesterday: computedStreak.atRiskYesterday,
    totalXp,
    level,
    badges,
    unlockedCount,
    tutorEngagementCount: tutorTotal,
    libraryEngagementCount: libraryTotal,
    meetingsEngagementCount: meetingsCount,
    activeDates,
  };
}

export function computeStudyLevel(totalXp: number): StudyLevelInfo {
  const thresholds = [
    { min: 0, title: 'Curious Initiate' },
    { min: 150, title: 'Kaizen Apprentice' },
    { min: 400, title: 'Pattern Builder' },
    { min: 800, title: 'Synthesis Scholar' },
    { min: 1400, title: 'Bansho Tactician' },
    { min: 2200, title: 'Mastery Sensei' },
    { min: 3500, title: 'Grand Polymath' },
  ];
  let idx = 0;
  for (let i = 0; i < thresholds.length; i++) {
    if (totalXp >= thresholds[i].min) idx = i;
  }
  const current = thresholds[idx];
  const next = thresholds[idx + 1] || { min: current.min + 1500, title: 'Apex Master' };
  const span = Math.max(1, next.min - current.min);
  const progressPct = Math.min(100, Math.round(((totalXp - current.min) / span) * 100));
  return {
    level: idx + 1,
    title: current.title,
    totalXp,
    currentLevelMinXp: current.min,
    nextLevelXp: next.min,
    progressPct,
  };
}

export function buildNextGamificationState(
  existing: GamificationProfile | null,
  action: {
    source: GamificationActivitySource;
    label: string;
    xpEarned: number;
  },
  evaluatedBadges: EvaluatedBadgeStatus[],
): {
  nextState: Omit<GamificationProfile, 'id' | 'createdAt'>;
  newlyUnlockedTitles: string[];
} {
  const today = getTodayDateKey();
  const prevDates = existing?.activeDates || [];
  const nextDates = Array.from(new Set([...prevDates, today]))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort()
    .slice(-365);

  const prevFreezesCount = existing?.streakFreezes ?? 1;
  let nextFreezesCount = prevFreezesCount;
  const prevFreezeDates = (existing?.freezeDates || []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  const nextFreezeDates = [...prevFreezeDates];

  const yesterday = getPreviousDateKey(today);
  const twoDaysAgo = getPreviousDateKey(yesterday);
  if (
    prevFreezesCount > 0 &&
    !prevDates.includes(yesterday) &&
    !prevFreezeDates.includes(yesterday) &&
    prevDates.includes(twoDaysAgo)
  ) {
    nextFreezesCount -= 1;
    nextFreezeDates.push(yesterday);
  }

  const { currentStreakDays, longestStreakDays } = calculateStreakFromDates(
    nextDates,
    today,
    nextFreezeDates,
  );
  const prevUnlocked = existing?.unlockedBadges || [];
  const prevIds = new Set(prevUnlocked.map((b) => b.id));
  const nowIso = new Date().toISOString();

  const mergedUnlocked: UnlockedBadgeRecord[] = [...prevUnlocked];
  const newlyUnlockedTitles: string[] = [];

  for (const item of evaluatedBadges) {
    if (item.unlocked && !prevIds.has(item.badge.id)) {
      prevIds.add(item.badge.id);
      mergedUnlocked.push({ id: item.badge.id, unlockedAt: nowIso });
      newlyUnlockedTitles.push(item.badge.title);
    }
  }

  const newEvent: GamificationEventRecord = {
    id: `evt_${Date.now().toString(36)}`,
    source: action.source,
    label: action.label.slice(0, 120),
    xpEarned: Math.max(1, Math.min(500, Math.round(action.xpEarned))),
    dateIso: nowIso,
  };

  const recentEvents = [newEvent, ...(existing?.recentEvents || [])].slice(0, 35);

  return {
    nextState: {
      currentStreakDays,
      longestStreakDays: Math.max(longestStreakDays, existing?.longestStreakDays || 0),
      lastStudyDate: today,
      activeDates: nextDates,
      streakFreezes: Math.max(0, Math.min(20, nextFreezesCount)),
      freezeDates: nextFreezeDates.slice(-60),
      totalXp: Math.max(0, (existing?.totalXp || 0) + newEvent.xpEarned),
      tutorActionsCount:
        (existing?.tutorActionsCount || 0) + (action.source === 'tutor' ? 1 : 0),
      libraryActionsCount:
        (existing?.libraryActionsCount || 0) + (action.source === 'library' ? 1 : 0),
      meetingActionsCount:
        (existing?.meetingActionsCount || 0) + (action.source === 'meetings' ? 1 : 0),
      roadmapActionsCount:
        (existing?.roadmapActionsCount || 0) + (action.source === 'roadmap' ? 1 : 0),
      accessibilityActionsCount:
        (existing?.accessibilityActionsCount || 0) +
        (action.source === 'accessibility' ? 1 : 0),
      unlockedBadges: mergedUnlocked.slice(0, 50),
      recentEvents,
    },
    newlyUnlockedTitles,
  };
}

export function buildStreakFreezePurchaseState(
  existing: GamificationProfile | null,
  baselineTotalXp: number,
): Omit<GamificationProfile, 'id' | 'createdAt'> | null {
  const currentXp = Math.max(existing?.totalXp || 0, baselineTotalXp);
  const currentFreezes = existing?.streakFreezes ?? 1;
  if (currentXp < STREAK_FREEZE_COST_XP || currentFreezes >= 20) return null;

  const today = getTodayDateKey();
  const activeDates = existing?.activeDates || [];
  const freezeDates = existing?.freezeDates || [];
  const { currentStreakDays, longestStreakDays } = calculateStreakFromDates(
    activeDates,
    today,
    freezeDates,
  );
  const nowIso = new Date().toISOString();
  const newEvent: GamificationEventRecord = {
    id: `evt_${Date.now().toString(36)}`,
    source: 'tutor',
    label: 'Unlocked Streak Freeze Shield (-150 XP)',
    xpEarned: 1,
    dateIso: nowIso,
  };

  return {
    currentStreakDays: Math.max(currentStreakDays, existing?.currentStreakDays || 0),
    longestStreakDays: Math.max(longestStreakDays, existing?.longestStreakDays || 0),
    lastStudyDate: existing?.lastStudyDate || today,
    activeDates,
    streakFreezes: currentFreezes + 1,
    freezeDates,
    totalXp: Math.max(0, currentXp - STREAK_FREEZE_COST_XP),
    tutorActionsCount: existing?.tutorActionsCount || 0,
    libraryActionsCount: existing?.libraryActionsCount || 0,
    meetingActionsCount: existing?.meetingActionsCount || 0,
    roadmapActionsCount: existing?.roadmapActionsCount || 0,
    accessibilityActionsCount: existing?.accessibilityActionsCount || 0,
    unlockedBadges: existing?.unlockedBadges || [],
    recentEvents: [newEvent, ...(existing?.recentEvents || [])].slice(0, 35),
  };
}

export function buildApplyFreezeYesterdayState(
  existing: GamificationProfile | null,
  baselineTotalXp: number,
): Omit<GamificationProfile, 'id' | 'createdAt'> | null {
  const currentFreezes = existing?.streakFreezes ?? 1;
  if (currentFreezes <= 0) return null;
  const today = getTodayDateKey();
  const yesterday = getPreviousDateKey(today);
  const activeDates = existing?.activeDates || [];
  const prevFreezeDates = existing?.freezeDates || [];
  if (activeDates.includes(yesterday) || prevFreezeDates.includes(yesterday)) {
    return null;
  }

  const nextFreezeDates = [...prevFreezeDates, yesterday].slice(-60);
  const { currentStreakDays, longestStreakDays } = calculateStreakFromDates(
    activeDates,
    today,
    nextFreezeDates,
  );
  const nowIso = new Date().toISOString();
  const newEvent: GamificationEventRecord = {
    id: `evt_${Date.now().toString(36)}`,
    source: 'tutor',
    label: `Applied Streak Freeze for ${yesterday}`,
    xpEarned: 5,
    dateIso: nowIso,
  };

  return {
    currentStreakDays,
    longestStreakDays: Math.max(longestStreakDays, existing?.longestStreakDays || 0),
    lastStudyDate: existing?.lastStudyDate || today,
    activeDates,
    streakFreezes: Math.max(0, currentFreezes - 1),
    freezeDates: nextFreezeDates,
    totalXp: Math.max(baselineTotalXp, existing?.totalXp || 0) + 5,
    tutorActionsCount: existing?.tutorActionsCount || 0,
    libraryActionsCount: existing?.libraryActionsCount || 0,
    meetingActionsCount: existing?.meetingActionsCount || 0,
    roadmapActionsCount: existing?.roadmapActionsCount || 0,
    accessibilityActionsCount: existing?.accessibilityActionsCount || 0,
    unlockedBadges: existing?.unlockedBadges || [],
    recentEvents: [newEvent, ...(existing?.recentEvents || [])].slice(0, 35),
  };
}
