import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  Brain,
  Bug,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Film,
  Flame,
  Headphones,
  Heart,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Scissors,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from 'lucide-react';
import { useAccessibility } from './AccessibilityContext';
import { MathText } from './MathText';
import { safeFetchJson } from '../lib/safeFetchJson';
import type {
  Course,
  DevResourceItem,
  InteractiveQuiz,
  LectureAnalysis,
  MeetingRecord,
  MistakeSourceMode,
  ModuleGuide,
  SmartNoteCard,
  StudyRoadmap,
  StudySetRecord,
  StudyShortItem,
  StudyShortKind,
  StudyShortVibe,
  UserStudyPreferences,
} from '../types';

interface PreparedShortsMedia {
  sessionId: string;
  originalFileName: string;
  durationSeconds: number;
  durationFormatted: string;
  hasVideo: boolean;
  streamUrl: string;
  frames: Array<{ index: number; seconds: number; timestamp: string; imageUrl: string }>;
  suggestedClips: Array<{
    title: string;
    startSec: number;
    endSec: number;
    hook: string;
    takeaway: string;
  }>;
}

type StudioSourceMode = 'topic' | 'media_clip' | 'flashcards' | 'file_or_shot';

function formatClockSeconds(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

interface StudyShortsFeedProps {
  courses: Course[];
  lectures: LectureAnalysis[];
  modules: ModuleGuide[];
  smartNotes: SmartNoteCard[];
  studySets: StudySetRecord[];
  quizzes: InteractiveQuiz[];
  meetings: MeetingRecord[];
  studyRoadmaps: StudyRoadmap[];
  devResources: DevResourceItem[];
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onCoachTopic: (courseCode: string, topicFocus: string) => void;
  onOpenAudioCoach: (topic: string, courseCode?: string) => void;
  onLogStudyActivity: (source: 'tutor' | 'library' | 'roadmap', label: string, xp: number) => void;
  onRecordMistake?: (mistake: {
    courseCode: string;
    topic: string;
    prompt: string;
    userWrongAnswer: string;
    correctAnswer: string;
    reflectionNote?: string;
    sourceMode: MistakeSourceMode;
  }) => void;
  savedStudyShorts: StudyShortItem[];
  onSaveStudyShorts: (shorts: StudyShortItem[]) => Promise<string[]>;
  onDeleteStudyShort: (shortId: string) => Promise<void>;
  userPreferences: UserStudyPreferences;
  onUpdateUserPreferences: (partial: Partial<UserStudyPreferences>) => void;
}

const VIBE_OPTIONS: Array<{
  id: StudyShortVibe;
  label: string;
  hint: string;
}> = [
  { id: 'hype_mc', label: 'Hype MC', hint: 'Punchy stage-host energy & fast rhythm' },
  { id: 'juicy_gossip', label: 'Juicy Tea', hint: 'Unforgettable concept drama & analogies' },
  { id: 'sports_cast', label: 'World Cup Call', hint: 'Championship play-by-play excitement' },
  { id: 'rapid_exam', label: 'Exam Speedrun', hint: 'High-yield traps & fast recall drills' },
  { id: 'visual_story', label: 'Visual Mental Map', hint: 'Bansho imagery & shape walkthroughs' },
];

const FILTER_TABS: Array<{ id: 'all' | StudyShortKind | 'liked'; label: string }> = [
  { id: 'all', label: 'For You Mix' },
  { id: 'fix_bug', label: 'Fix the Bug' },
  { id: 'quiz_challenge', label: 'Quick Quizzes' },
  { id: 'flashcard_flip', label: 'Flashcards' },
  { id: 'code_output', label: 'Code & Math' },
  { id: 'concept_hook', label: 'Concept Hooks' },
  { id: 'liked', label: 'Liked' },
];

const THEME_GRADIENTS: Record<StudyShortItem['visualTheme'], string> = {
  obsidian: 'from-slate-950 via-slate-900 to-indigo-950',
  cobalt: 'from-slate-950 via-blue-950 to-cyan-950',
  emerald: 'from-slate-950 via-emerald-950 to-teal-950',
  crimson: 'from-slate-950 via-rose-950 to-slate-900',
  amber: 'from-slate-950 via-amber-950 to-stone-900',
  violet: 'from-slate-950 via-purple-950 to-indigo-950',
};

const KIND_LABELS: Record<StudyShortKind, string> = {
  concept_hook: '60s Hook',
  quiz_challenge: '10s Quiz Challenge',
  flashcard_flip: 'Flip Card',
  code_output: 'Spot the Output',
  fix_bug: 'Fix the Bug',
  audio_story: 'Story Hook',
  roadmap_step: 'Kaizen Micro-Step',
};

const DEFAULT_FALLBACK_SHORTS: StudyShortItem[] = [
  {
    id: 'short_seed_fix_py',
    kind: 'fix_bug',
    courseCode: 'AIL1002',
    topic: 'Python Mutable Default Bug',
    hookLine: 'Why does every new student share the exact same task list here? Fix line 1!',
    headline: 'Fix the Python Mutable Default Argument Bug',
    body: 'Using [] as a default argument shares ONE list across every call! Default to None and create a fresh list inside the function.',
    spokenScript:
      'Classic Python bug alert! Never set a default parameter to an empty bracket list. Use None and assign an empty list inside the function body.',
    takeaway: 'Use items=None inside def parameters, then set items = [] if items is None.',
    buggyCode: 'def add_item(val, items=[]):\n    items.append(val)\n    return items',
    fixedHint: 'Replace items=[] with items=None and initialize inside the function.',
    expectedCheck: 'Uses items=None in signature and creates a new list when items is None.',
    codeLanguage: 'python',
    sourceLabel: 'AIL1002 · Bug Bounty Drill',
    visualTheme: 'crimson',
    durationSec: 28,
  },
  {
    id: 'short_seed_fix_sql',
    kind: 'fix_bug',
    courseCode: 'DSA101',
    topic: 'SQL WHERE vs HAVING',
    hookLine: 'This SQL query crashes with an aggregate error—swap 1 keyword to fix it:',
    headline: 'Fix the SQL Aggregate Filtering Bug',
    body: 'WHERE filters individual rows BEFORE GROUP BY runs. Aggregate conditions like COUNT(*) > 3 must use HAVING after GROUP BY!',
    spokenScript:
      'SQL quick fix! You cannot filter COUNT star inside a WHERE clause. Move aggregate filters into a HAVING clause after GROUP BY.',
    takeaway: 'WHERE filters raw rows; HAVING filters grouped aggregates.',
    buggyCode: 'SELECT course_code, COUNT(*) AS total\nFROM submissions\nGROUP BY course_code\nWHERE COUNT(*) > 3;',
    fixedHint: 'Aggregates calculated after GROUP BY require HAVING instead of WHERE.',
    expectedCheck: 'Replaces WHERE COUNT(*) > 3 with HAVING COUNT(*) > 3 after GROUP BY.',
    codeLanguage: 'sql',
    sourceLabel: 'SQL Mastery · Bug Bounty Drill',
    visualTheme: 'cobalt',
    durationSec: 25,
  },
  {
    id: 'short_seed_fix_react',
    kind: 'fix_bug',
    courseCode: 'WEB201',
    topic: 'React Stale State Closure',
    hookLine: 'Clicking +2 only increments once! Fix setCount so React uses latest state:',
    headline: 'Fix the React Functional State Update',
    body: 'Calling setCount(count + 1) twice inside the same handler reads the stale snapshot. Pass a callback setCount((c) => c + 1)!',
    spokenScript:
      'React interview favorite! Calling setCount count plus one twice uses the old render value. Use the updater function c arrow c plus one.',
    takeaway: 'Always use prev => prev + 1 when updating state based on previous state.',
    buggyCode: 'function bumpTwice() {\n  setCount(count + 1);\n  setCount(count + 1);\n}',
    fixedHint: 'Pass an updater callback (prev) => prev + 1 inside setCount.',
    expectedCheck: 'Uses functional state updater setCount(c => c + 1) or setCount(prev => prev + 2).',
    codeLanguage: 'react',
    sourceLabel: 'React & Hooks · Bug Bounty Drill',
    visualTheme: 'violet',
    durationSec: 26,
  },
  {
    id: 'short_seed_transformer',
    kind: 'concept_hook',
    courseCode: 'AIL1001',
    topic: 'Self-Attention',
    hookLine: 'Why did Transformers crush RNNs at understanding long sentences?',
    headline: 'Every word looks at every other word at the exact same time.',
    body: 'Old RNNs read word-by-word and forgot the start of long paragraphs. Self-Attention computes Query, Key, and Value scores in parallel so "bank" connects instantly to "river" or "money".',
    spokenScript:
      'Think about why Transformers changed AI forever. Old models read like reading through a tiny straw—one word at a time. Self-attention flips on the stadium floodlights so every word compares notes with every other word simultaneously.',
    takeaway: 'Q · K^T measures relevance; V delivers the weighted meaning.',
    codeOrFormula: 'Attention(Q, K, V) = softmax((Q · K^T) / sqrt(d_k)) · V',
    sourceLabel: 'AIL1001 · Core AI Curriculum',
    visualTheme: 'cobalt',
    durationSec: 22,
  },
  {
    id: 'short_seed_quiz_var',
    kind: 'quiz_challenge',
    courseCode: 'STAT101',
    topic: 'Variance vs Standard Deviation',
    hookLine: 'Quick exam trap: why do we square deviations inside Variance?',
    headline: 'Test your intuition before scrolling past!',
    body: 'If you just averaged (x - mean), positive and negative distances would cancel out to zero! Squaring makes all distances positive and penalizes outliers.',
    spokenScript:
      'Pop quiz! Why does Variance square the distance from the mean instead of leaving it plain? Because pluses and minuses cancel to zero!',
    takeaway: 'Squaring stops positive and negative errors from canceling out.',
    options: [
      'To keep positive and negative deviations from canceling to zero',
      'To convert units into percentages automatically',
      'Because calculators cannot subtract negative numbers',
      'To remove the largest outlier from the dataset',
    ],
    correctIndex: 0,
    sourceLabel: 'STAT101 · Rapid Drill',
    visualTheme: 'violet',
    durationSec: 18,
  },
  {
    id: 'short_seed_code_py',
    kind: 'code_output',
    courseCode: 'AIL1002',
    topic: 'Python List Slicing',
    hookLine: '90% of beginners miss the stop index on this Python slice:',
    headline: 'What does nums[1:4] print?',
    body: 'Python slicing [start:stop] includes the start index (1 -> 20) and stops RIGHT BEFORE index 4, printing [20, 30, 40].',
    spokenScript:
      'Check out this classic Python slice: nums is 10, 20, 30, 40, 50. When you write nums bracket 1 colon 4, start is included, stop is excluded—so you get 20, 30, 40!',
    takeaway: 'Start index is inclusive; stop index is always exclusive.',
    codeOrFormula: 'nums = [10, 20, 30, 40, 50]\nprint(nums[1:4])\n# Output -> [20, 30, 40]',
    sourceLabel: 'AIL1002 · Python Foundations',
    visualTheme: 'emerald',
    durationSec: 20,
  },
  {
    id: 'short_seed_flashcard_srs',
    kind: 'flashcard_flip',
    courseCode: 'GENERAL',
    topic: 'Japanese & Chinese Mastery',
    hookLine: 'Tap the card to reveal why Kumon & Cuòtíběn double exam scores:',
    headline: 'Active Mistake Notebook (Cuòtíběn)',
    body: 'Writing down WHY you missed a question—plus re-testing it on Day 1, Day 3, Day 7, and Day 21—rewires weak neural pathways faster than rereading whole chapters.',
    spokenScript:
      'Flip this card to lock in the secret weapon of top Chinese students: a mistake log combined with spaced repetition days 1, 3, 7, and 21.',
    takeaway: 'Fix your highest-leverage mistakes instead of rereading what you already know.',
    cardFront: 'What makes a Cuòtíběn (錯題本) mistake notebook far stronger than highlighting?',
    cardBack:
      'It isolates ONLY the exact traps you missed, records your misconception in plain words, and schedules spaced re-testing until mastery hits 100%.',
    cardHint: 'Focus on error root-cause + timed re-tests',
    sourceLabel: 'Mastery Pedagogy Deck',
    visualTheme: 'amber',
    durationSec: 24,
  },
];

function buildShortsFromWorkspace(params: {
  lectures: LectureAnalysis[];
  modules: ModuleGuide[];
  studySets: StudySetRecord[];
  quizzes: InteractiveQuiz[];
  studyRoadmaps: StudyRoadmap[];
  smartNotes: SmartNoteCard[];
}): StudyShortItem[] {
  const { lectures, modules, studySets, quizzes, studyRoadmaps, smartNotes } = params;
  const themes: StudyShortItem['visualTheme'][] = [
    'cobalt',
    'violet',
    'emerald',
    'crimson',
    'amber',
    'obsidian',
  ];
  const buckets: Record<StudyShortKind, StudyShortItem[]> = {
    fix_bug: DEFAULT_FALLBACK_SHORTS.filter((s) => s.kind === 'fix_bug'),
    quiz_challenge: [],
    flashcard_flip: [],
    code_output: [],
    concept_hook: [],
    audio_story: [],
    roadmap_step: [],
  };

  let themeIdx = 0;
  const nextTheme = () => themes[themeIdx++ % themes.length];

  // 1. Quizzes -> interactive 10s quiz challenges
  for (const quiz of quizzes.slice(0, 6)) {
    for (const q of (quiz.questions || []).slice(0, 3)) {
      if (q.type === 'mcq' && Array.isArray(q.options) && q.options.length >= 2) {
        buckets.quiz_challenge.push({
          id: `short_q_${quiz.id}_${q.id}`,
          kind: 'quiz_challenge',
          courseCode: q.courseCode || quiz.courseCode || 'ALL',
          topic: q.conceptFocus || quiz.topicFocus || quiz.title,
          hookLine: `Can you nail this ${q.courseCode || quiz.courseCode} question in 10 seconds?`,
          headline: q.prompt,
          body: q.explanation || q.modelAnswer,
          spokenScript: `Quick quiz challenge on ${q.conceptFocus || quiz.topicFocus}. ${q.prompt}`,
          takeaway: q.modelAnswer,
          options: q.options.slice(0, 4),
          correctIndex: typeof q.correctOptionIndex === 'number' ? q.correctOptionIndex : 0,
          sourceLabel: `Quiz · ${quiz.title}`,
          visualTheme: nextTheme(),
          durationSec: 18,
        });
      }
    }
  }

  // 2. Study Sets -> flip flashcards
  for (const set of studySets.slice(0, 6)) {
    for (const c of (set.cards || []).slice(0, 4)) {
      buckets.flashcard_flip.push({
        id: `short_card_${set.id}_${c.id}`,
        kind: 'flashcard_flip',
        courseCode: set.courseCode || 'GENERAL',
        topic: c.term,
        hookLine: `Do you really know "${c.term}"? Tap to test yourself before flipping.`,
        headline: c.term,
        body: c.definition,
        spokenScript: `Memory check on ${c.term}. Pause for two seconds... Ready? ${c.definition}`,
        takeaway: c.hint || c.definition.slice(0, 120),
        codeOrFormula: c.exampleOrFormula,
        cardFront: c.term,
        cardBack: c.definition,
        cardHint: c.hint,
        sourceLabel: `Study Set · ${set.title}`,
        visualTheme: nextTheme(),
        durationSec: 20,
      });
    }
  }

  // 3. Modules -> code/output & topic breakdowns
  for (const mod of modules.slice(0, 6)) {
    for (const [idx, tb] of (mod.topicBreakdowns || []).slice(0, 3).entries()) {
      const hasCode = Boolean(tb.exampleOrCode && tb.exampleOrCode.trim().length > 4);
      buckets[hasCode ? 'code_output' : 'concept_hook'].push({
        id: `short_mod_${mod.id}_${idx}`,
        kind: hasCode ? 'code_output' : 'concept_hook',
        courseCode: mod.courseCode || 'GENERAL',
        topic: tb.topic,
        hookLine: hasCode
          ? `Spot what happens in this ${mod.courseCode} snippet before revealing:`
          : `60-second clarity on ${tb.topic}:`,
        headline: tb.topic,
        body: tb.plainEnglish,
        spokenScript: `${tb.topic} in plain English: ${tb.plainEnglish} Key takeaway: ${tb.keyTakeaway}`,
        takeaway: tb.keyTakeaway,
        codeOrFormula: hasCode ? tb.exampleOrCode : undefined,
        sourceLabel: `Module · ${mod.title}`,
        visualTheme: nextTheme(),
        durationSec: 24,
      });
    }
  }

  // 4. Lectures -> concept hooks
  for (const lec of lectures.slice(0, 5)) {
    for (const [idx, kc] of (lec.keyConcepts || []).slice(0, 3).entries()) {
      buckets.concept_hook.push({
        id: `short_lec_${lec.id}_${idx}`,
        kind: 'concept_hook',
        courseCode: lec.courseCode || 'GENERAL',
        topic: kc.term,
        hookLine: `Missed the "${kc.term}" lecture moment? Here's the 15-second version:`,
        headline: kc.term,
        body: `${kc.simpleExplanation}${kc.analogyOrExample ? ` Analogy: ${kc.analogyOrExample}` : ''}`,
        spokenScript: `Here is ${kc.term} made effortless: ${kc.simpleExplanation}. Think of it like this: ${kc.analogyOrExample || ''}`,
        takeaway: kc.analogyOrExample || kc.simpleExplanation.slice(0, 120),
        sourceLabel: `Lecture · ${lec.title}`,
        visualTheme: nextTheme(),
        durationSec: 22,
      });
    }
  }

  // 5. Mastery Roadmaps -> Japanese/Chinese micro-steps
  for (const rm of studyRoadmaps.slice(0, 4)) {
    for (const st of (rm.stages || []).slice(0, 3)) {
      buckets.roadmap_step.push({
        id: `short_rm_${rm.id}_${st.stageNumber}`,
        kind: 'roadmap_step',
        courseCode: rm.courseCode || 'GENERAL',
        topic: st.title,
        hookLine: `${st.methodTitle}: ${st.kaizenMicroStep || st.focusOutcome}`,
        headline: `Stage ${st.stageNumber}: ${st.title}`,
        body: st.methodExplanation || st.focusOutcome,
        spokenScript: st.auditoryScript || `${st.title}. ${st.kaizenMicroStep}. ${st.focusOutcome}`,
        takeaway: st.banshoVisualModel || st.focusOutcome,
        codeOrFormula: st.kumonDrill || undefined,
        sourceLabel: `Roadmap · ${rm.title}`,
        visualTheme: nextTheme(),
        durationSec: 26,
      });
    }
  }

  // 6. Smart Notes -> quick code/flashcards
  for (const n of smartNotes.slice(0, 5)) {
    if (n.cardType === 'code' || n.content.length > 25) {
      buckets[n.cardType === 'code' ? 'code_output' : 'concept_hook'].push({
        id: `short_note_${n.id}`,
        kind: n.cardType === 'code' ? 'code_output' : 'concept_hook',
        courseCode: n.courseCode || 'GENERAL',
        topic: n.title,
        hookLine: `From your Smart Notes (${n.courseCode}):`,
        headline: n.title,
        body: n.content.slice(0, 280),
        spokenScript: `Quick recap from your saved note ${n.title}: ${n.content.slice(0, 260)}`,
        takeaway: n.keywords?.slice(0, 3).join(' · ') || 'Saved workspace highlight',
        codeOrFormula: n.cardType === 'code' ? n.content.slice(0, 320) : undefined,
        sourceLabel: `Smart Note · ${n.courseCode}`,
        visualTheme: nextTheme(),
        durationSec: 18,
      });
    }
  }

  // Interleave varieties so consecutive swipes always feel fresh like TikTok / Shorts
  const order: StudyShortKind[] = [
    'fix_bug',
    'quiz_challenge',
    'concept_hook',
    'flashcard_flip',
    'code_output',
    'roadmap_step',
    'audio_story',
  ];
  const merged: StudyShortItem[] = [];
  let added = true;
  while (added && merged.length < 36) {
    added = false;
    for (const k of order) {
      const next = buckets[k].shift();
      if (next) {
        merged.push(next);
        added = true;
      }
    }
  }

  // Ensure every user gets at least 10 engaging reels right out of the box
  for (const fallback of DEFAULT_FALLBACK_SHORTS) {
    if (merged.length >= 10) break;
    if (!merged.some((m) => m.id === fallback.id)) {
      merged.push(fallback);
    }
  }

  return merged;
}

export function StudyShortsFeed({
  courses,
  lectures,
  modules,
  smartNotes,
  studySets,
  quizzes,
  studyRoadmaps,
  onSaveSmartNote,
  onCoachTopic,
  onOpenAudioCoach,
  onLogStudyActivity,
  onRecordMistake,
  savedStudyShorts,
  onSaveStudyShorts,
  onDeleteStudyShort,
  userPreferences,
  onUpdateUserPreferences,
}: StudyShortsFeedProps) {
  const { speak, stopSpeaking, announce, speechRate, setSpeechRate } = useAccessibility();

  const initialWorkspaceFeed = useMemo(
    () =>
      buildShortsFromWorkspace({
        lectures,
        modules,
        studySets,
        quizzes,
        studyRoadmaps,
        smartNotes,
      }),
    [lectures, modules, studySets, quizzes, studyRoadmaps, smartNotes],
  );

  const [aiReels, setAiReels] = useState<StudyShortItem[]>([]);
  const [filterKind, setFilterKind] = useState<'all' | StudyShortKind | 'liked'>(() => {
    const k = userPreferences.shortsFilterKind;
    return (k === 'liked' || k in KIND_LABELS ? k : 'all') as 'all' | StudyShortKind | 'liked';
  });
  const [activeIndex, setActiveIndex] = useState(0);
  const [isTheaterFullscreen, setIsTheaterFullscreen] = useState(false);

  // Interactive engagement state (persisted via userPreferences)
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>(() =>
    Object.fromEntries((userPreferences.shortsLikedIds || []).map((id) => [id, true])),
  );
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>(() =>
    Object.fromEntries((userPreferences.shortsSavedIds || []).map((id) => [id, true])),
  );
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [watchedIds, setWatchedIds] = useState<Record<string, boolean>>({});

  // Fix-the-bug interactive code editor & check results
  const [bugDrafts, setBugDrafts] = useState<Record<string, string>>({});
  const [bugCheckingId, setBugCheckingId] = useState<string | null>(null);
  const [bugHintsShown, setBugHintsShown] = useState<Record<string, boolean>>({});
  const [bugResults, setBugResults] = useState<
    Record<string, { passed: boolean; feedback: string; cleanSolution: string }>
  >({});

  // Dopamine streak/combo state
  const [comboStreak, setComboStreak] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [quizCorrectCount, setQuizCorrectCount] = useState(0);
  const [quizAttemptCount, setQuizAttemptCount] = useState(0);
  const [burstBanner, setBurstBanner] = useState<{ label: string; xp: number } | null>(null);

  // Audio & auto-play ticker state (persisted)
  const [autoSpeak, setAutoSpeak] = useState(Boolean(userPreferences.shortsAutoSpeak));
  const [autoAdvance, setAutoAdvance] = useState(Boolean(userPreferences.shortsAutoAdvance));
  const [tickerPaused, setTickerPaused] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [speakingReelId, setSpeakingReelId] = useState<string | null>(null);
  const [hdAudioLoadingId, setHdAudioLoadingId] = useState<string | null>(null);

  // Multi-Source Shorts Studio state
  const [studioMode, setStudioMode] = useState<StudioSourceMode>('topic');
  const [customTopic, setCustomTopic] = useState('');
  const [selectedVibe, setSelectedVibe] = useState<StudyShortVibe>(
    userPreferences.shortsVibe || 'hype_mc',
  );
  const [selectedCourseCode, setSelectedCourseCode] = useState(
    userPreferences.shortsCourseCode || 'ALL',
  );
  const [formatPreference, setFormatPreference] = useState<'auto' | StudyShortKind>('auto');
  const [generatingBatch, setGeneratingBatch] = useState(false);
  const [generatorError, setGeneratorError] = useState<string | null>(null);

  // Video / Audio Clip Editor state
  const [preparingMedia, setPreparingMedia] = useState(false);
  const [preparedMedia, setPreparedMedia] = useState<PreparedShortsMedia | null>(null);
  const [clipStartSec, setClipStartSec] = useState(0);
  const [clipEndSec, setClipEndSec] = useState(30);
  const [clipTitle, setClipTitle] = useState('');
  const clipPreviewVideoRef = useRef<HTMLVideoElement | null>(null);

  // Flashcards & Screenshot / Document Creator state
  const [selectedStudySetId, setSelectedStudySetId] = useState(() => studySets[0]?.id || '');
  const [studioFiles, setStudioFiles] = useState<File[]>([]);
  const [studioNotesText, setStudioNotesText] = useState('');
  const [dragOverStudio, setDragOverStudio] = useState(false);

  // Sync incoming cloud preference hydration
  useEffect(() => {
    setSelectedVibe(userPreferences.shortsVibe || 'hype_mc');
    setAutoSpeak(Boolean(userPreferences.shortsAutoSpeak));
    setAutoAdvance(Boolean(userPreferences.shortsAutoAdvance));
    setSelectedCourseCode(userPreferences.shortsCourseCode || 'ALL');
    const k = userPreferences.shortsFilterKind;
    setFilterKind(
      (k === 'liked' || k in KIND_LABELS ? k : 'all') as 'all' | StudyShortKind | 'liked',
    );
    setLikedIds(Object.fromEntries((userPreferences.shortsLikedIds || []).map((id) => [id, true])));
    setSavedIds(Object.fromEntries((userPreferences.shortsSavedIds || []).map((id) => [id, true])));
  }, [userPreferences]);

  useEffect(() => {
    if (!selectedStudySetId && studySets[0]) {
      setSelectedStudySetId(studySets[0].id);
    }
  }, [selectedStudySetId, studySets]);

  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const hdAudioRef = useRef<HTMLAudioElement | null>(null);
  const hdAudioUrlRef = useRef<string | null>(null);
  const viewedMilestoneRef = useRef(0);

  const savedShortIdSet = useMemo(
    () => new Set(savedStudyShorts.map((s) => s.id)),
    [savedStudyShorts],
  );

  const allShorts = useMemo(() => {
    const seen = new Set<string>();
    const combined: StudyShortItem[] = [];
    for (const item of [...aiReels, ...savedStudyShorts, ...initialWorkspaceFeed]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
    }
    if (filterKind === 'all') return combined;
    if (filterKind === 'liked') return combined.filter((item) => likedIds[item.id]);
    return combined.filter((item) => item.kind === filterKind);
  }, [aiReels, savedStudyShorts, initialWorkspaceFeed, filterKind, likedIds]);

  const activeReel = allShorts[activeIndex] || allShorts[0] || null;

  const stopAllReelAudio = useCallback(() => {
    stopSpeaking();
    if (hdAudioRef.current) {
      hdAudioRef.current.pause();
      hdAudioRef.current.src = '';
      hdAudioRef.current = null;
    }
    if (hdAudioUrlRef.current) {
      URL.revokeObjectURL(hdAudioUrlRef.current);
      hdAudioUrlRef.current = null;
    }
    setSpeakingReelId(null);
    setHdAudioLoadingId(null);
  }, [stopSpeaking]);

  useEffect(() => {
    return () => {
      stopAllReelAudio();
    };
  }, [stopAllReelAudio]);

  const triggerXpBurst = useCallback(
    (label: string, xp: number, boostCombo = false) => {
      setSessionXp((prev) => prev + xp);
      if (boostCombo) {
        setComboStreak((prev) => {
          const next = prev + 1;
          setBestCombo((b) => Math.max(b, next));
          return next;
        });
      }
      setBurstBanner({ label, xp });
      onLogStudyActivity('tutor', label, xp);
    },
    [onLogStudyActivity],
  );

  useEffect(() => {
    if (!burstBanner) return;
    const t = window.setTimeout(() => setBurstBanner(null), 2600);
    return () => window.clearTimeout(t);
  }, [burstBanner]);

  const playReelNarration = useCallback(
    async (reel: StudyShortItem) => {
      if (speakingReelId === reel.id) {
        stopAllReelAudio();
        return;
      }
      stopAllReelAudio();
      const script = reel.spokenScript || `${reel.hookLine} ${reel.body} ${reel.takeaway}`;
      setSpeakingReelId(reel.id);
      setHdAudioLoadingId(reel.id);

      try {
        const { ok, data } = await safeFetchJson<{
          audioBase64?: string;
          mimeType?: string;
        }>('/api/tts/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: script.slice(0, 1200),
            voiceName: selectedVibe === 'sports_cast' ? 'Fenrir' : 'Kore',
          }),
        });
        if (ok && data.audioBase64) {
          const bin = atob(data.audioBase64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
          const url = URL.createObjectURL(blob);
          hdAudioUrlRef.current = url;
          const audio = new Audio(url);
          audio.playbackRate = speechRate;
          hdAudioRef.current = audio;
          audio.onended = () => setSpeakingReelId(null);
          audio.onerror = () => setSpeakingReelId(null);
          setHdAudioLoadingId(null);
          await audio.play();
          return;
        }
      } catch {
        // Fallback to Web Speech API
      } finally {
        setHdAudioLoadingId(null);
      }

      await speak(script, { interrupt: true });
    },
    [speakingReelId, stopAllReelAudio, selectedVibe, speechRate, speak],
  );

  // Snap navigation helper
  const jumpToReel = useCallback(
    (targetIdx: number) => {
      if (allShorts.length === 0) return;
      const clamped = Math.max(0, Math.min(allShorts.length - 1, targetIdx));
      setActiveIndex(clamped);
      setProgressPct(0);
      const targetEl = cardRefs.current[clamped];
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [allShorts.length],
  );

  // Track which vertical reel card is snapped into view
  useEffect(() => {
    const container = feedContainerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idxStr = (entry.target as HTMLElement).dataset.reelIndex;
            const idx = Number(idxStr);
            if (!Number.isNaN(idx) && idx !== activeIndex) {
              setActiveIndex(idx);
              setProgressPct(0);
            }
          }
        }
      },
      { root: container, threshold: [0.6, 0.85] },
    );

    cardRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [allShorts.length, activeIndex, isTheaterFullscreen]);

  // Mark watched & optional Auto-Speak when active reel changes
  useEffect(() => {
    if (!activeReel) return;
    setWatchedIds((prev) => {
      if (prev[activeReel.id]) return prev;
      const next = { ...prev, [activeReel.id]: true };
      const count = Object.keys(next).length;
      if (count >= viewedMilestoneRef.current + 3) {
        viewedMilestoneRef.current = count;
        triggerXpBurst(`Binged ${count} Study Shorts`, 20, false);
      }
      return next;
    });

    announce(`Short ${activeIndex + 1} of ${allShorts.length}: ${activeReel.headline}`);

    if (autoSpeak) {
      void playReelNarration(activeReel);
    } else {
      stopAllReelAudio();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeReel?.id]);

  // Smooth progress ticker + optional auto-advance
  useEffect(() => {
    if (!activeReel || tickerPaused) return;
    const durationMs = Math.max(8, activeReel.durationSec || 18) * 1000;
    const stepMs = 150;
    const increment = (stepMs / durationMs) * 100;

    const timer = window.setInterval(() => {
      setProgressPct((prev) => {
        const next = prev + increment;
        if (next >= 100) {
          if (autoAdvance && activeIndex < allShorts.length - 1) {
            jumpToReel(activeIndex + 1);
            return 0;
          }
          return 100;
        }
        return next;
      });
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [activeReel, tickerPaused, autoAdvance, activeIndex, allShorts.length, jumpToReel]);

  // Keyboard shortcuts for addictive rapid swiping
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        jumpToReel(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        jumpToReel(activeIndex - 1);
      } else if (e.key === 'Escape' && isTheaterFullscreen) {
        setIsTheaterFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, jumpToReel, isTheaterFullscreen]);

  const handleGenerateBatch = async (topicOverride?: string, insertAfterCurrent = false) => {
    const queryTopic = (topicOverride ?? customTopic).trim();
    setGeneratorError(null);
    setGeneratingBatch(true);

    try {
      const { ok, data } = await safeFetchJson<{
        shorts?: StudyShortItem[];
        error?: string;
      }>('/api/shorts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: queryTopic,
          courseCode: selectedCourseCode,
          vibe: selectedVibe,
          count: 6,
          courses: courses.slice(0, 6),
          lectures: lectures.slice(0, 4).map((l) => ({
            courseCode: l.courseCode,
            title: l.title,
            plainEnglishSummary: l.plainEnglishSummary,
          })),
          modules: modules.slice(0, 4).map((m) => ({
            courseCode: m.courseCode,
            title: m.title,
            overview: m.overview,
          })),
        }),
      });

      if (!ok || !Array.isArray(data.shorts) || data.shorts.length === 0) {
        throw new Error(data.error || 'Could not generate fresh Study Shorts.');
      }

      const freshReels = data.shorts;
      if (insertAfterCurrent && activeReel) {
        setAiReels((prev) => {
          const existing = [...prev];
          const currIdx = existing.findIndex((r) => r.id === activeReel.id);
          if (currIdx >= 0) {
            existing.splice(currIdx + 1, 0, ...freshReels);
            return existing;
          }
          return [...freshReels, ...existing];
        });
      } else {
        setAiReels((prev) => [...freshReels, ...prev]);
        setFilterKind('all');
        onUpdateUserPreferences({ shortsFilterKind: 'all' });
        window.setTimeout(() => jumpToReel(0), 60);
      }

      void onSaveStudyShorts(freshReels).catch(() => {});
      triggerXpBurst(
        queryTopic ? `Generated 6 Shorts: ${queryTopic}` : 'Generated 6 fresh Study Shorts',
        25,
        false,
      );
      if (!topicOverride) setCustomTopic('');
    } catch (err) {
      setGeneratorError(err instanceof Error ? err.message : 'Failed to generate shorts.');
    } finally {
      setGeneratingBatch(false);
    }
  };

  const handlePrepareClipMedia = async (file: File) => {
    setGeneratorError(null);
    setPreparingMedia(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const { ok, data } = await safeFetchJson<PreparedShortsMedia & { error?: string }>(
        '/api/shorts/prepare-media',
        { method: 'POST', body: form },
      );
      if (!ok || !data.sessionId) {
        throw new Error(data.error || 'Could not inspect this video or audio file.');
      }
      setPreparedMedia(data);
      const firstSuggested = data.suggestedClips?.[0];
      setClipStartSec(firstSuggested ? firstSuggested.startSec : 0);
      setClipEndSec(
        firstSuggested ? firstSuggested.endSec : Math.min(data.durationSeconds || 30, 30),
      );
      setClipTitle(firstSuggested?.title || file.name.replace(/\.[^.]+$/, ''));
    } catch (err) {
      setGeneratorError(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setPreparingMedia(false);
    }
  };

  const handleCreateFromStudioSource = async () => {
    setGeneratorError(null);
    setGeneratingBatch(true);
    try {
      const form = new FormData();
      form.append('courseCode', selectedCourseCode);
      form.append('vibe', selectedVibe);
      form.append('formatPreference', formatPreference);

      if (studioMode === 'media_clip') {
        if (!preparedMedia) {
          throw new Error('Upload a video or audio file first, then choose your clip window.');
        }
        form.append('sourceType', preparedMedia.hasVideo ? 'video_clip' : 'audio_clip');
        form.append('videoSessionId', preparedMedia.sessionId);
        form.append('clipStartSec', String(Math.max(0, clipStartSec)));
        form.append('clipEndSec', String(Math.max(clipStartSec + 5, clipEndSec)));
        form.append('clipTitle', clipTitle || preparedMedia.originalFileName);
        form.append('topic', clipTitle || customTopic || preparedMedia.originalFileName);
        form.append('count', '3');
      } else if (studioMode === 'flashcards') {
        const chosenSet = studySets.find((s) => s.id === selectedStudySetId) || studySets[0];
        if (!chosenSet || !chosenSet.cards.length) {
          throw new Error('Create or select a Study Set with flashcards first.');
        }
        form.append('sourceType', 'flashcards');
        form.append('topic', chosenSet.title);
        form.append('courseCode', chosenSet.courseCode || selectedCourseCode);
        form.append(
          'flashcardsJson',
          JSON.stringify(
            chosenSet.cards.slice(0, 12).map((c) => ({
              term: c.term,
              definition: c.definition,
              hint: c.hint,
              exampleOrFormula: c.exampleOrFormula,
            })),
          ),
        );
        form.append('count', '5');
      } else if (studioMode === 'file_or_shot') {
        if (studioFiles.length === 0 && !studioNotesText.trim()) {
          throw new Error('Drop a screenshot, PDF, document, or paste notes first.');
        }
        const hasImages = studioFiles.some((f) => f.type.startsWith('image/'));
        form.append('sourceType', hasImages ? 'screenshot' : 'document');
        form.append('topic', customTopic || studioFiles[0]?.name || 'Uploaded Notes');
        form.append('pastedText', studioNotesText.trim());
        form.append('count', '5');
        for (const f of studioFiles.slice(0, 6)) {
          form.append('files', f);
        }
      } else {
        await handleGenerateBatch();
        return;
      }

      const { ok, data } = await safeFetchJson<{
        shorts?: StudyShortItem[];
        error?: string;
      }>('/api/shorts/from-media', {
        method: 'POST',
        body: form,
      });

      if (!ok || !Array.isArray(data.shorts) || data.shorts.length === 0) {
        throw new Error(data.error || 'Could not create Study Shorts from that material.');
      }

      const created = data.shorts;
      setAiReels((prev) => [...created, ...prev]);
      setFilterKind('all');
      onUpdateUserPreferences({ shortsFilterKind: 'all' });
      void onSaveStudyShorts(created).catch(() => {});
      window.setTimeout(() => jumpToReel(0), 80);

      triggerXpBurst(`Created ${created.length} Custom Study Shorts`, 35, true);
      if (studioMode === 'file_or_shot') {
        setStudioFiles([]);
        setStudioNotesText('');
      }
    } catch (err) {
      setGeneratorError(err instanceof Error ? err.message : 'Could not build Study Shorts.');
    } finally {
      setGeneratingBatch(false);
    }
  };

  const handleAnswerQuiz = (reel: StudyShortItem, optionIdx: number) => {
    if (typeof quizAnswers[reel.id] === 'number') return;
    setQuizAnswers((prev) => ({ ...prev, [reel.id]: optionIdx }));
    setRevealedIds((prev) => ({ ...prev, [reel.id]: true }));
    setQuizAttemptCount((c) => c + 1);

    const isCorrect = optionIdx === (reel.correctIndex ?? 0);
    if (isCorrect) {
      setQuizCorrectCount((c) => c + 1);
      const bonus = Math.min(40, comboStreak * 5);
      triggerXpBurst(`Nailed Quiz Short (${reel.topic})`, 20 + bonus, true);
    } else {
      setComboStreak(0);
      if (onRecordMistake) {
        const chosenText = reel.options?.[optionIdx] || 'Incorrect option';
        const correctText = reel.options?.[reel.correctIndex ?? 0] || reel.takeaway;
        onRecordMistake({
          courseCode: reel.courseCode || 'GENERAL',
          topic: reel.topic,
          prompt: reel.headline,
          userWrongAnswer: chosenText,
          correctAnswer: `${correctText} — ${reel.body}`,
          sourceMode: 'shorts',
        });
      }
    }
  };

  const handleCheckBugFix = async (reel: StudyShortItem) => {
    const buggy = reel.buggyCode || reel.codeOrFormula || '';
    const userCode = bugDrafts[reel.id] ?? buggy;
    setBugCheckingId(reel.id);
    setTickerPaused(true);
    try {
      const { ok, data } = await safeFetchJson<{
        passed?: boolean;
        feedback?: string;
        cleanSolution?: string;
      }>('/api/shorts/check-fix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: reel.codeLanguage || 'python',
          buggyCode: buggy,
          userCode,
          expectedCheck: reel.expectedCheck || reel.takeaway,
          topic: reel.topic,
        }),
      });
      if (!ok) {
        throw new Error(data.error || 'Could not evaluate fix right now.');
      }
      const passed = Boolean(data.passed);
      const feedback = String(data.feedback || (passed ? 'Bug squashed!' : 'Check your logic again.'));
      const cleanSolution = String(data.cleanSolution || '');
      setBugResults((prev) => ({
        ...prev,
        [reel.id]: { passed, feedback, cleanSolution },
      }));
      setQuizAttemptCount((c) => c + 1);
      if (passed) {
        setQuizCorrectCount((c) => c + 1);
        setRevealedIds((p) => ({ ...p, [reel.id]: true }));
        const bonus = Math.min(45, comboStreak * 6);
        triggerXpBurst(`Fixed Bug: ${reel.topic}`, 30 + bonus, true);
      } else {
        setComboStreak(0);
        if (onRecordMistake) {
          onRecordMistake({
            courseCode: reel.courseCode || 'GENERAL',
            topic: reel.topic,
            prompt: `${reel.headline}: ${buggy}`,
            userWrongAnswer: userCode,
            correctAnswer: cleanSolution || reel.takeaway || reel.body,
            reflectionNote: feedback,
            sourceMode: 'shorts',
          });
        }
      }
    } catch (err) {
      setBugResults((prev) => ({
        ...prev,
        [reel.id]: {
          passed: false,
          feedback: err instanceof Error ? err.message : 'Check failed.',
          cleanSolution: '',
        },
      }));
    } finally {
      setBugCheckingId(null);
    }
  };

  const handleFlipCard = (reel: StudyShortItem) => {
    const nextFlipped = !flippedIds[reel.id];
    setFlippedIds((prev) => ({ ...prev, [reel.id]: nextFlipped }));
    if (nextFlipped && !revealedIds[reel.id]) {
      setRevealedIds((prev) => ({ ...prev, [reel.id]: true }));
      triggerXpBurst(`Flipped Card: ${reel.topic}`, 10, true);
    }
  };

  const handleSaveNoteFromReel = async (reel: StudyShortItem) => {
    if (savedIds[reel.id]) return;
    await onSaveSmartNote({
      courseCode: reel.courseCode || 'GENERAL',
      title: `${reel.topic} — Study Short`,
      cardType: reel.kind === 'code_output' || reel.kind === 'fix_bug' ? 'code' : 'note',
      colorTag: 'blue',
      pinned: false,
      content: `${reel.hookLine}\n\n${reel.body}\n\nTakeaway: ${reel.takeaway}${
        reel.buggyCode
          ? `\n\nBuggy Snippet:\n${reel.buggyCode}`
          : reel.codeOrFormula
            ? `\n\nExample:\n${reel.codeOrFormula}`
            : ''
      }`,
      codeLanguage:
        reel.codeLanguage === 'sql'
          ? 'sql'
          : reel.codeLanguage === 'javascript' || reel.codeLanguage === 'react'
            ? 'javascript'
            : reel.kind === 'code_output' || reel.kind === 'fix_bug'
              ? 'python'
              : 'plaintext',
      codeSettings: {
        theme: 'dark',
        showLineNumbers: true,
        wordWrap: true,
        fontSize: 'sm',
      },
      checklistItems: [],
      keywords: [reel.topic, reel.courseCode, 'Study Shorts'].filter(Boolean),
      reminderAt: '',
      sourceLabel: reel.sourceLabel,
      taxonomyFolder: reel.kind === 'code_output' || reel.kind === 'fix_bug' ? 'Code' : 'School',
    });
    setSavedIds((prev) => {
      const nextMap = { ...prev, [reel.id]: true };
      onUpdateUserPreferences({ shortsSavedIds: Object.keys(nextMap).filter((k) => nextMap[k]) });
      return nextMap;
    });
    triggerXpBurst(`Saved Short to Notes: ${reel.topic}`, 15, false);
  };

  const accuracyPct =
    quizAttemptCount > 0 ? Math.round((quizCorrectCount / quizAttemptCount) * 100) : 100;

  return (
    <div
      className={
        isTheaterFullscreen
          ? 'fixed inset-0 z-50 bg-slate-950 text-white p-3 sm:p-5 overflow-y-auto'
          : 'space-y-4'
      }
    >
      {/* Top Feed Filter Strip & Mode Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFilterKind(tab.id);
                setActiveIndex(0);
                onUpdateUserPreferences({ shortsFilterKind: tab.id });
              }}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filterKind === tab.id
                  ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setAutoSpeak((v) => {
                const next = !v;
                onUpdateUserPreferences({ shortsAutoSpeak: next });
                return next;
              })
            }
            aria-pressed={autoSpeak}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
              autoSpeak
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
            }`}
          >
            {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            Auto-Voice {autoSpeak ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() =>
              setAutoAdvance((v) => {
                const next = !v;
                onUpdateUserPreferences({ shortsAutoAdvance: next });
                return next;
              })
            }
            aria-pressed={autoAdvance}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
              autoAdvance
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            Auto-Next {autoAdvance ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => setIsTheaterFullscreen((v) => !v)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 text-white dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            {isTheaterFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                Exit Fullscreen
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                Theater Mode
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Theater Grid: Left/Center 9:16 Vertical Snap-Scroll Stage + Right Companion Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* VERTICAL SNAP-SCROLL STAGE */}
        <div className="lg:col-span-7 flex flex-col items-center">
          <div className="relative w-full max-w-[440px] mx-auto">
            {/* Live XP / Combo Celebration Toast inside stage */}
            {burstBanner && (
              <div
                role="status"
                aria-live="polite"
                className="absolute top-12 left-1/2 -translate-x-1/2 z-30 px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs shadow-lg flex items-center gap-2 whitespace-nowrap pointer-events-none"
              >
                <Flame className="w-4 h-4 shrink-0" />
                <span>{burstBanner.label}</span>
                <span className="tabular-nums">+{burstBanner.xp} XP</span>
              </div>
            )}

            {/* Vertical Scroll-Snap Viewport */}
            <div
              ref={feedContainerRef}
              aria-label="Study Shorts Vertical Swipe Feed"
              className={`w-full overflow-y-scroll snap-y snap-mandatory scroll-smooth rounded-3xl border border-slate-300 dark:border-slate-700 shadow-2xl bg-slate-950 ${
                isTheaterFullscreen
                  ? 'h-[82vh] min-h-[580px]'
                  : 'h-[74vh] min-h-[560px] max-h-[760px]'
              }`}
              style={{ scrollbarWidth: 'none' }}
            >
              {allShorts.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center p-6 text-center text-white space-y-3">
                  <Sparkles className="w-8 h-8 text-cyan-400" />
                  <p className="text-base font-semibold">No reels match this filter yet.</p>
                  <button
                    type="button"
                    onClick={() => setFilterKind('all')}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold"
                  >
                    Show All Study Shorts
                  </button>
                </div>
              ) : (
                allShorts.map((reel, idx) => {
                  const gradient = THEME_GRADIENTS[reel.visualTheme] || THEME_GRADIENTS.cobalt;
                  const isActive = idx === activeIndex;
                  const isLiked = Boolean(likedIds[reel.id]);
                  const isSaved = Boolean(savedIds[reel.id]);
                  const isRevealed = Boolean(revealedIds[reel.id]);
                  const isFlipped = Boolean(flippedIds[reel.id]);
                  const chosenOpt = quizAnswers[reel.id];
                  const isSpeakingThis = speakingReelId === reel.id;
                  const isLoadingAudio = hdAudioLoadingId === reel.id;

                  return (
                    <article
                      key={reel.id}
                      ref={(el) => {
                        cardRefs.current[idx] = el;
                      }}
                      data-reel-index={idx}
                      aria-label={`Study Short ${idx + 1}: ${reel.headline}`}
                      className={`relative h-full w-full snap-start snap-always shrink-0 overflow-hidden bg-gradient-to-br ${gradient} text-white flex flex-col justify-between p-4 sm:p-5 select-none`}
                    >
                      {/* Top Progress Ticker & Minimal Header */}
                      <div className="space-y-2.5 z-10">
                        <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                          <div
                            style={{ width: isActive ? `${Math.round(progressPct)}%` : idx < activeIndex ? '100%' : '0%' }}
                            className="h-full bg-cyan-400 transition-all duration-150"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs text-slate-200">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-cyan-300 whitespace-nowrap">
                              {reel.courseCode}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate text-slate-300">
                              {KIND_LABELS[reel.kind]}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 tabular-nums">
                            {comboStreak > 0 && (
                              <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                                <Flame className="w-3.5 h-3.5" />
                                {comboStreak}x
                              </span>
                            )}
                            <span className="text-slate-300">
                              {idx + 1}/{allShorts.length}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Center Interactive Stage + Right Thumb Action Rail */}
                      <div className="flex-1 flex items-center gap-3 my-3 min-h-0 z-10">
                        {/* Primary Interactive Short Content */}
                        <div className="flex-1 min-w-0 max-h-full overflow-y-auto pr-1 space-y-3">
                          <p className="text-xs font-semibold text-amber-300 leading-snug">
                            {reel.hookLine}
                          </p>

                          <h3 className="text-xl sm:text-2xl font-bold leading-tight text-white text-balance">
                            {reel.headline}
                          </h3>

                          {/* Embedded Video/Audio Clip Player when Short was clipped from media */}
                          {reel.mediaUrl && reel.mediaKind === 'video_clip' && (
                            <div className="rounded-xl overflow-hidden border border-white/20 bg-black/70 space-y-1.5">
                              <video
                                src={`${reel.mediaUrl}#t=${reel.clipStartSec || 0},${reel.clipEndSec || 30}`}
                                poster={reel.posterFrameUrl}
                                controls
                                playsInline
                                preload="metadata"
                                onPlay={() => setTickerPaused(true)}
                                onTimeUpdate={(e) => {
                                  const end = reel.clipEndSec || 0;
                                  const start = reel.clipStartSec || 0;
                                  if (end > start && e.currentTarget.currentTime >= end) {
                                    e.currentTarget.currentTime = start;
                                  }
                                }}
                                className="w-full max-h-[190px] object-cover bg-black"
                              />
                              <div className="px-2.5 pb-2 flex items-center justify-between gap-2 text-[11px] text-slate-200">
                                <span className="inline-flex items-center gap-1 tabular-nums text-cyan-300 font-semibold">
                                  <Scissors className="w-3 h-3" />
                                  Clip {formatClockSeconds(reel.clipStartSec || 0)} –{' '}
                                  {formatClockSeconds(reel.clipEndSec || 30)}
                                </span>
                                {reel.videoSessionId && (
                                  <a
                                    href={`/api/video/cut/${encodeURIComponent(
                                      reel.videoSessionId,
                                    )}?start=${reel.clipStartSec || 0}&end=${reel.clipEndSec || 30}`}
                                    download
                                    className="inline-flex items-center gap-1 text-emerald-300 hover:underline font-semibold"
                                  >
                                    <Download className="w-3 h-3" />
                                    MP4 Clip
                                  </a>
                                )}
                              </div>
                            </div>
                          )}

                          {reel.mediaUrl && reel.mediaKind === 'audio_clip' && (
                            <div className="rounded-xl border border-white/20 bg-black/55 p-2.5 space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] text-cyan-300 font-semibold">
                                <span className="inline-flex items-center gap-1">
                                  <Headphones className="w-3.5 h-3.5" />
                                  Audio Segment {formatClockSeconds(reel.clipStartSec || 0)} –{' '}
                                  {formatClockSeconds(reel.clipEndSec || 30)}
                                </span>
                              </div>
                              <audio
                                src={`${reel.mediaUrl}#t=${reel.clipStartSec || 0},${reel.clipEndSec || 30}`}
                                controls
                                preload="metadata"
                                onPlay={() => setTickerPaused(true)}
                                onTimeUpdate={(e) => {
                                  const end = reel.clipEndSec || 0;
                                  const start = reel.clipStartSec || 0;
                                  if (end > start && e.currentTarget.currentTime >= end) {
                                    e.currentTarget.currentTime = start;
                                  }
                                }}
                                className="w-full h-9"
                              />
                            </div>
                          )}

                          {/* QUIZ CHALLENGE MODE */}
                          {reel.kind === 'quiz_challenge' && Array.isArray(reel.options) && (
                            <div className="space-y-2 pt-1">
                              {reel.options.map((opt, oIdx) => {
                                const hasAnswered = typeof chosenOpt === 'number';
                                const isChosen = chosenOpt === oIdx;
                                const isCorrectOpt = oIdx === (reel.correctIndex ?? 0);
                                let btnStyle =
                                  'bg-white/10 hover:bg-white/20 border-white/20 text-white';
                                if (hasAnswered) {
                                  if (isCorrectOpt) {
                                    btnStyle =
                                      'bg-emerald-500/30 border-emerald-400 text-emerald-100';
                                  } else if (isChosen) {
                                    btnStyle = 'bg-rose-500/30 border-rose-400 text-rose-100';
                                  } else {
                                    btnStyle = 'bg-white/5 border-white/10 text-slate-400';
                                  }
                                }

                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    disabled={hasAnswered}
                                    onClick={() => handleAnswerQuiz(reel, oIdx)}
                                    className={`w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors flex items-center justify-between gap-2 ${btnStyle}`}
                                  >
                                    <span>
                                      <strong className="mr-2 text-cyan-300">
                                        {String.fromCharCode(65 + oIdx)}.
                                      </strong>
                                      {opt}
                                    </span>
                                    {hasAnswered && isCorrectOpt && (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                                    )}
                                    {hasAnswered && isChosen && !isCorrectOpt && (
                                      <XCircle className="w-4 h-4 text-rose-300 shrink-0" />
                                    )}
                                  </button>
                                );
                              })}

                              {typeof chosenOpt === 'number' && (
                                <div className="rounded-xl bg-black/45 border border-white/15 p-3 text-xs text-slate-100 leading-relaxed">
                                  <p className="font-semibold text-emerald-300 mb-1">
                                    {chosenOpt === (reel.correctIndex ?? 0)
                                      ? 'Correct! Swipe up for the next challenge.'
                                      : 'Good try — here is the key insight:'}
                                  </p>
                                  <p>{reel.body}</p>
                                </div>
                              )}
                            </div>
                          )}

                          {/* FLASHCARD FLIP MODE */}
                          {reel.kind === 'flashcard_flip' && (
                            <div className="space-y-2.5 pt-1">
                              <button
                                type="button"
                                onClick={() => handleFlipCard(reel)}
                                className="w-full min-h-[150px] text-left rounded-2xl bg-black/40 hover:bg-black/50 border border-white/20 p-4 transition-all flex flex-col justify-between gap-3"
                              >
                                <span className="text-[11px] font-semibold uppercase tracking-wide text-cyan-300">
                                  {isFlipped ? 'Answer Revealed · Tap to Flip Back' : 'Tap Card to Reveal Answer'}
                                </span>
                                <div className="text-sm sm:text-base font-medium text-white leading-relaxed">
                                  <MathText
                                    text={
                                      isFlipped
                                        ? reel.cardBack || reel.body
                                        : reel.cardFront || reel.headline
                                    }
                                  />
                                </div>
                                {reel.cardHint && !isFlipped && (
                                  <span className="text-xs text-amber-300">
                                    Hint: {reel.cardHint}
                                  </span>
                                )}
                              </button>

                              {reel.codeOrFormula && isFlipped && (
                                <pre className="rounded-xl bg-black/60 border border-white/15 p-3 text-xs font-mono text-cyan-200 overflow-x-auto">
                                  {reel.codeOrFormula}
                                </pre>
                              )}
                            </div>
                          )}

                          {/* FIX-THE-BUG INTERACTIVE CODING / SQL SHORT */}
                          {reel.kind === 'fix_bug' && (
                            <div className="space-y-2.5 pt-1">
                              <div className="rounded-xl bg-black/70 border border-white/20 overflow-hidden">
                                <div className="px-3 py-1.5 bg-white/10 flex items-center justify-between gap-2 text-[11px] font-mono text-amber-200">
                                  <span className="inline-flex items-center gap-1.5">
                                    <Bug className="w-3.5 h-3.5 text-rose-300" />
                                    {(reel.codeLanguage || 'python').toUpperCase()} · Fix-the-Bug
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setBugDrafts((prev) => ({
                                        ...prev,
                                        [reel.id]: reel.buggyCode || reel.codeOrFormula || '',
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    Reset
                                  </button>
                                </div>
                                <textarea
                                  aria-label="Edit the buggy code snippet to fix it"
                                  value={bugDrafts[reel.id] ?? reel.buggyCode ?? reel.codeOrFormula ?? ''}
                                  onChange={(e) => {
                                    setTickerPaused(true);
                                    setBugDrafts((prev) => ({
                                      ...prev,
                                      [reel.id]: e.target.value,
                                    }));
                                  }}
                                  rows={4}
                                  spellCheck={false}
                                  className="w-full bg-transparent px-3 py-2.5 text-xs font-mono text-emerald-200 focus:outline-none resize-y leading-relaxed"
                                />
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={bugCheckingId === reel.id}
                                  onClick={() => void handleCheckBugFix(reel)}
                                  className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                                >
                                  {bugCheckingId === reel.id ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <Terminal className="w-4 h-4" />
                                  )}
                                  Run &amp; Check Fix
                                </button>
                                {reel.fixedHint && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setBugHintsShown((prev) => ({
                                        ...prev,
                                        [reel.id]: !prev[reel.id],
                                      }))
                                    }
                                    className="min-h-[42px] px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold"
                                  >
                                    {bugHintsShown[reel.id] ? 'Hide Hint' : 'Hint'}
                                  </button>
                                )}
                              </div>

                              {bugHintsShown[reel.id] && reel.fixedHint && (
                                <p className="rounded-xl bg-amber-500/20 border border-amber-400/40 px-3 py-2 text-xs text-amber-100">
                                  Hint: {reel.fixedHint}
                                </p>
                              )}

                              {bugResults[reel.id] && (
                                <div
                                  className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                                    bugResults[reel.id].passed
                                      ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-50'
                                      : 'bg-rose-500/25 border-rose-400/50 text-rose-50'
                                  }`}
                                >
                                  <p className="font-bold flex items-center gap-1.5">
                                    {bugResults[reel.id].passed ? (
                                      <>
                                        <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                                        Bug Squashed!
                                      </>
                                    ) : (
                                      <>
                                        <XCircle className="w-4 h-4 text-rose-300" />
                                        Not quite yet — logged to Mistake Vault
                                      </>
                                    )}
                                  </p>
                                  <p>{bugResults[reel.id].feedback}</p>
                                  {bugResults[reel.id].cleanSolution && (
                                    <pre className="rounded-lg bg-black/55 p-2 text-[11px] font-mono text-cyan-200 overflow-x-auto">
                                      {bugResults[reel.id].cleanSolution}
                                    </pre>
                                  )}
                                  {bugResults[reel.id].passed && (
                                    <p className="text-amber-300 font-semibold pt-1">
                                      Takeaway: {reel.takeaway}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* CODE OUTPUT / CONCEPT HOOK / AUDIO STORY / ROADMAP STEP */}
                          {reel.kind !== 'quiz_challenge' &&
                            reel.kind !== 'flashcard_flip' &&
                            reel.kind !== 'fix_bug' && (
                            <div className="space-y-2.5 pt-1">
                              {reel.codeOrFormula && (
                                <pre className="rounded-xl bg-black/65 border border-white/15 p-3 text-xs font-mono text-emerald-200 overflow-x-auto leading-relaxed">
                                  {reel.codeOrFormula}
                                </pre>
                              )}

                              {reel.kind === 'code_output' && !isRevealed ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRevealedIds((p) => ({ ...p, [reel.id]: true }));
                                    triggerXpBurst(`Solved Code Short: ${reel.topic}`, 15, true);
                                  }}
                                  className="min-h-[44px] w-full rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 hover:bg-cyan-400 transition-colors"
                                >
                                  <Eye className="w-4 h-4" />
                                  Tap to Reveal Answer &amp; Explanation
                                </button>
                              ) : (
                                <div className="rounded-xl bg-black/45 border border-white/15 p-3.5 text-xs sm:text-sm text-slate-100 leading-relaxed space-y-2">
                                  <MathText text={reel.body} />
                                  <p className="text-xs font-semibold text-amber-300 pt-1 border-t border-white/10">
                                    Takeaway: {reel.takeaway}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Authentic Right-Side Vertical Thumb Rail */}
                        <div className="flex flex-col items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setLikedIds((prev) => {
                                const next = !prev[reel.id];
                                if (next) triggerXpBurst(`Liked Short: ${reel.topic}`, 5, false);
                                const updatedMap = { ...prev, [reel.id]: next };
                                onUpdateUserPreferences({
                                  shortsLikedIds: Object.keys(updatedMap).filter(
                                    (k) => updatedMap[k],
                                  ),
                                });
                                return updatedMap;
                              });
                            }}
                            aria-label={isLiked ? 'Unlike this short' : 'Like this short'}
                            className={`min-w-[44px] min-h-[44px] rounded-2xl flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 transition-transform active:scale-95 ${
                              isLiked
                                ? 'bg-rose-500 text-white'
                                : 'bg-black/45 text-white hover:bg-black/65 border border-white/15'
                            }`}
                          >
                            <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                            <span className="text-[10px] font-semibold">
                              {isLiked ? 'Liked' : 'Like'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleSaveNoteFromReel(reel)}
                            aria-label={isSaved ? 'Saved to Smart Notes' : 'Save to Smart Notes'}
                            className={`min-w-[44px] min-h-[44px] rounded-2xl flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 transition-colors ${
                              isSaved
                                ? 'bg-emerald-600 text-white'
                                : 'bg-black/45 text-white hover:bg-black/65 border border-white/15'
                            }`}
                          >
                            {isSaved ? (
                              <BookmarkCheck className="w-4 h-4" />
                            ) : (
                              <Bookmark className="w-4 h-4" />
                            )}
                            <span className="text-[10px] font-semibold">
                              {isSaved ? 'Saved' : 'Save'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void playReelNarration(reel)}
                            aria-label={isSpeakingThis ? 'Stop narration' : 'Listen to narration'}
                            className={`min-w-[44px] min-h-[44px] rounded-2xl flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 transition-colors ${
                              isSpeakingThis
                                ? 'bg-cyan-500 text-slate-950'
                                : 'bg-black/45 text-white hover:bg-black/65 border border-white/15'
                            }`}
                          >
                            {isLoadingAudio ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : isSpeakingThis ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Volume2 className="w-4 h-4" />
                            )}
                            <span className="text-[10px] font-semibold">
                              {isSpeakingThis ? 'Stop' : 'Listen'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={generatingBatch}
                            onClick={() => void handleGenerateBatch(reel.topic, true)}
                            aria-label="Generate more shorts on this exact topic"
                            className="min-w-[44px] min-h-[44px] rounded-2xl bg-black/45 text-white hover:bg-black/65 border border-white/15 flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 disabled:opacity-50"
                          >
                            {generatingBatch ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Sparkles className="w-4 h-4 text-amber-300" />
                            )}
                            <span className="text-[10px] font-semibold">Similar</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onCoachTopic(reel.courseCode, reel.topic)}
                            aria-label="Practice this topic with Socratic Mastery Coach"
                            className="min-w-[44px] min-h-[44px] rounded-2xl bg-black/45 text-white hover:bg-black/65 border border-white/15 flex flex-col items-center justify-center gap-0.5 px-2 py-1.5"
                          >
                            <Brain className="w-4 h-4 text-cyan-300" />
                            <span className="text-[10px] font-semibold">Coach</span>
                          </button>
                        </div>
                      </div>

                      {/* Bottom Source Scrim & Deep Audio Story CTA */}
                      <div className="pt-2.5 border-t border-white/15 flex items-center justify-between gap-2 text-xs z-10">
                        <span className="truncate text-slate-300">{reel.sourceLabel}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {savedShortIdSet.has(reel.id) && (
                            <button
                              type="button"
                              onClick={() => {
                                setAiReels((prev) => prev.filter((r) => r.id !== reel.id));
                                void onDeleteStudyShort(reel.id);
                              }}
                              aria-label="Delete saved Study Short"
                              className="min-h-[36px] min-w-[36px] rounded-lg bg-white/15 hover:bg-rose-600/80 text-white flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenAudioCoach(reel.topic, reel.courseCode)}
                            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold whitespace-nowrap"
                          >
                            <Headphones className="w-3.5 h-3.5" />
                            Story Voice
                          </button>
                          <button
                            type="button"
                            onClick={() => setTickerPaused((p) => !p)}
                            aria-label={tickerPaused ? 'Resume timer' : 'Pause timer'}
                            className="min-h-[36px] min-w-[36px] rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
                          >
                            {tickerPaused ? (
                              <Play className="w-3.5 h-3.5" />
                            ) : (
                              <Pause className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>

            {/* Desktop / Accessible Prev & Next Snap Buttons beside the frame */}
            <div className="mt-3 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={activeIndex <= 0}
                onClick={() => jumpToReel(activeIndex - 1)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs font-semibold disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ArrowUp className="w-4 h-4" />
                Previous Short
              </button>
              <button
                type="button"
                disabled={activeIndex >= allShorts.length - 1}
                onClick={() => jumpToReel(activeIndex + 1)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-bold disabled:opacity-40 hover:opacity-90"
              >
                Next Short
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COMPANION DECK (1440px Desktop Balance: Live Momentum + AI Topic Mixer + Up Next) */}
        <aside className="lg:col-span-5 space-y-4">
          {/* 4-Metric Tabular Momentum Strip */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Shorts Momentum &amp; Combo
              </h2>
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                Best Combo: {bestCombo}x
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Shorts Watched</p>
                <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {Object.keys(watchedIds).length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Current Combo</p>
                <p className="text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                  {comboStreak}x
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Quiz Accuracy</p>
                <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                  {accuracyPct}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Session XP</p>
                <p className="text-xl font-bold text-cyan-700 dark:text-cyan-300 tabular-nums mt-0.5">
                  +{sessionXp}
                </p>
              </div>
            </div>
          </div>

          {/* Multi-Source Shorts Creator Studio */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Create Shorts From Any Source
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Clip exact moments from a video/audio, convert flashcards, drop screenshots/PDFs, or
                generate from any topic. Saved automatically to your account.
              </p>
            </div>

            {/* 4-Source Studio Switcher */}
            <div
              role="tablist"
              aria-label="Study Shorts source type"
              className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
            >
              {(
                [
                  { id: 'topic', label: 'Topic', Icon: Sparkles },
                  { id: 'media_clip', label: 'Video / Audio', Icon: Film },
                  { id: 'flashcards', label: 'Flashcards', Icon: Layers },
                  { id: 'file_or_shot', label: 'Shot / File', Icon: ImageIcon },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={studioMode === id}
                  onClick={() => {
                    setStudioMode(id);
                    setGeneratorError(null);
                  }}
                  className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    studioMode === id
                      ? 'bg-white dark:bg-cyan-500 text-slate-900 dark:text-slate-950 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/* Shared Course, Voice Speed, Format & Vibe Controls */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  aria-label="Select course for created Study Shorts"
                  value={selectedCourseCode}
                  onChange={(e) => {
                    setSelectedCourseCode(e.target.value);
                    onUpdateUserPreferences({ shortsCourseCode: e.target.value });
                  }}
                  className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">All Courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.code} · {c.title}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Preferred short format"
                  value={formatPreference}
                  onChange={(e) => setFormatPreference(e.target.value as 'auto' | StudyShortKind)}
                  className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="auto">Format: Smart Mix</option>
                  <option value="concept_hook">Format: Visual Hook</option>
                  <option value="quiz_challenge">Format: Quick Quiz</option>
                  <option value="flashcard_flip">Format: Flip Card</option>
                  <option value="audio_story">Format: Audio Story</option>
                  <option value="code_output">Format: Code Output</option>
                  <option value="fix_bug">Format: Fix-the-Bug</option>
                </select>

                <select
                  aria-label="Narration speed"
                  value={speechRate}
                  onChange={(e) => setSpeechRate(Number(e.target.value))}
                  className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value={0.85}>Voice: 0.85x</option>
                  <option value={1}>Voice: 1.0x</option>
                  <option value={1.2}>Voice: 1.2x</option>
                  <option value={1.4}>Voice: 1.4x</option>
                </select>
              </div>

              {/* Vibe Buttons */}
              <div className="flex flex-wrap gap-1.5">
                {VIBE_OPTIONS.map((vibe) => (
                  <button
                    key={vibe.id}
                    type="button"
                    onClick={() => {
                      setSelectedVibe(vibe.id);
                      onUpdateUserPreferences({ shortsVibe: vibe.id });
                    }}
                    title={vibe.hint}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                      selectedVibe === vibe.id
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-cyan-500 dark:text-slate-950 dark:border-cyan-500'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {vibe.label}
                  </button>
                ))}
              </div>

              {/* Mode 1: Topic Prompt */}
              {studioMode === 'topic' && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customTopic}
                    onChange={(e) => setCustomTopic(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleGenerateBatch();
                      }
                    }}
                    placeholder="Topic (e.g. Heart valves, Python recursion, SQL JOINs...)"
                    aria-label="Custom topic for Study Shorts"
                    className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    disabled={generatingBatch}
                    onClick={() => void handleGenerateBatch()}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {generatingBatch ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    Generate 6
                  </button>
                </div>
              )}

              {/* Mode 2: Video / Audio Clip Picker */}
              {studioMode === 'media_clip' && (
                <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverStudio(true);
                    }}
                    onDragLeave={() => setDragOverStudio(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverStudio(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) void handlePrepareClipMedia(file);
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-3.5 text-center cursor-pointer transition-colors ${
                      dragOverStudio
                        ? 'border-cyan-500 bg-cyan-500/10'
                        : 'border-slate-300 dark:border-slate-700 hover:border-cyan-500'
                    }`}
                  >
                    <input
                      type="file"
                      accept="video/*,audio/*,.mp4,.mov,.webm,.mp3,.wav,.m4a"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handlePrepareClipMedia(f);
                      }}
                    />
                    {preparingMedia ? (
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Inspecting video frames &amp; finding best moments...
                      </span>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Drop a Video or Audio file (or click to browse)
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Pick exact start/end timestamps to turn any clip into a Short
                        </span>
                      </>
                    )}
                  </label>

                  {preparedMedia && (
                    <div className="space-y-2.5">
                      {preparedMedia.hasVideo ? (
                        <video
                          ref={clipPreviewVideoRef}
                          src={preparedMedia.streamUrl}
                          controls
                          preload="metadata"
                          className="w-full max-h-[180px] rounded-lg bg-black border border-slate-300 dark:border-slate-700"
                        />
                      ) : (
                        <audio src={preparedMedia.streamUrl} controls className="w-full h-9" />
                      )}

                      {preparedMedia.frames.length > 0 && (
                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                            Click a frame to set clip start ({preparedMedia.durationFormatted} total):
                          </p>
                          <div className="grid grid-cols-6 gap-1.5">
                            {preparedMedia.frames.map((fr) => (
                              <button
                                key={fr.index}
                                type="button"
                                onClick={() => {
                                  setClipStartSec(fr.seconds);
                                  setClipEndSec(
                                    Math.min(
                                      preparedMedia.durationSeconds || fr.seconds + 30,
                                      fr.seconds + 30,
                                    ),
                                  );
                                  if (clipPreviewVideoRef.current) {
                                    clipPreviewVideoRef.current.currentTime = fr.seconds;
                                  }
                                }}
                                className="group rounded-md overflow-hidden border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-left"
                              >
                                <img
                                  src={fr.imageUrl}
                                  alt={`Frame at ${fr.timestamp}`}
                                  className="w-full h-10 object-cover"
                                />
                                <span className="block text-[10px] font-mono text-center py-0.5 text-slate-700 dark:text-slate-300 tabular-nums">
                                  {fr.timestamp}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {preparedMedia.suggestedClips.length > 0 && (
                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                            AI Highlight Moments:
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {preparedMedia.suggestedClips.map((sc, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  setClipStartSec(sc.startSec);
                                  setClipEndSec(sc.endSec);
                                  setClipTitle(sc.title);
                                  if (clipPreviewVideoRef.current) {
                                    clipPreviewVideoRef.current.currentTime = sc.startSec;
                                  }
                                }}
                                title={sc.hook}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-cyan-500/40 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/20 tabular-nums"
                              >
                                {sc.title} ({formatClockSeconds(sc.startSec)}–
                                {formatClockSeconds(sc.endSec)})
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-end">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Start (sec)
                          </label>
                          <div className="flex gap-1">
                            <input
                              type="number"
                              min={0}
                              max={Math.max(10, preparedMedia.durationSeconds)}
                              value={clipStartSec}
                              onChange={(e) => setClipStartSec(Math.max(0, Number(e.target.value) || 0))}
                              className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100 tabular-nums"
                            />
                            {preparedMedia.hasVideo && (
                              <button
                                type="button"
                                title="Use current video time as Start"
                                onClick={() => {
                                  const t = Math.round(clipPreviewVideoRef.current?.currentTime || 0);
                                  setClipStartSec(t);
                                  if (clipEndSec <= t + 5) {
                                    setClipEndSec(
                                      Math.min(preparedMedia.durationSeconds || t + 30, t + 30),
                                    );
                                  }
                                }}
                                className="px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Clock className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                            End (sec)
                          </label>
                          <div className="flex gap-1">
                            <input
                              type="number"
                              min={clipStartSec + 5}
                              max={Math.max(clipStartSec + 10, preparedMedia.durationSeconds)}
                              value={clipEndSec}
                              onChange={(e) =>
                                setClipEndSec(Math.max(clipStartSec + 5, Number(e.target.value) || 30))
                              }
                              className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100 tabular-nums"
                            />
                            {preparedMedia.hasVideo && (
                              <button
                                type="button"
                                title="Use current video time as End"
                                onClick={() => {
                                  const t = Math.round(
                                    clipPreviewVideoRef.current?.currentTime || clipStartSec + 20,
                                  );
                                  setClipEndSec(Math.max(clipStartSec + 5, t));
                                }}
                                className="px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Clock className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="col-span-2 sm:col-span-1">
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Clip Title
                          </label>
                          <input
                            type="text"
                            value={clipTitle}
                            onChange={(e) => setClipTitle(e.target.value)}
                            placeholder="Key concept..."
                            className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={generatingBatch}
                        onClick={() => void handleCreateFromStudioSource()}
                        className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        {generatingBatch ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Scissors className="w-4 h-4" />
                        )}
                        Turn {formatClockSeconds(clipStartSec)}–{formatClockSeconds(clipEndSec)} Clip
                        into Shorts
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Mode 3: Flashcards Deck -> Shorts */}
              {studioMode === 'flashcards' && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
                  <select
                    aria-label="Select a flashcard study set"
                    value={selectedStudySetId}
                    onChange={(e) => setSelectedStudySetId(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {studySets.length === 0 ? (
                      <option value="">No Study Sets yet — create one in Study Sets tab</option>
                    ) : (
                      studySets.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.courseCode} · {s.title} ({s.cards.length} cards)
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    disabled={generatingBatch || studySets.length === 0}
                    onClick={() => void handleCreateFromStudioSource()}
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {generatingBatch ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Layers className="w-4 h-4" />
                    )}
                    Turn Flashcards Deck into Study Shorts
                  </button>
                </div>
              )}

              {/* Mode 4: Screenshots, PDF, DOCX, TXT, IPYNB or Pasted Notes */}
              {studioMode === 'file_or_shot' && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverStudio(true);
                    }}
                    onDragLeave={() => setDragOverStudio(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverStudio(false);
                      const dropped = Array.from(e.dataTransfer.files || []).slice(0, 6);
                      if (dropped.length > 0) setStudioFiles(dropped);
                    }}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed p-3 text-center cursor-pointer transition-colors ${
                      dragOverStudio
                        ? 'border-cyan-500 bg-cyan-500/10'
                        : 'border-slate-300 dark:border-slate-700 hover:border-cyan-500'
                    }`}
                  >
                    <input
                      type="file"
                      multiple
                      accept="image/*,.pdf,.docx,.txt,.csv,.json,.ipynb,.md"
                      className="sr-only"
                      onChange={(e) => {
                        const list = Array.from(e.target.files || []).slice(0, 6);
                        if (list.length > 0) setStudioFiles(list);
                      }}
                    />
                    <FileText className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {studioFiles.length > 0
                        ? `${studioFiles.length} file(s) ready: ${studioFiles.map((f) => f.name).join(', ')}`
                        : 'Drop screenshots, PDFs, DOCX, TXT, or notebooks'}
                    </span>
                  </label>

                  <textarea
                    rows={2}
                    value={studioNotesText}
                    onChange={(e) => setStudioNotesText(e.target.value)}
                    placeholder="Or paste notes, code, or concepts to convert into Shorts..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />

                  <button
                    type="button"
                    disabled={generatingBatch || (studioFiles.length === 0 && !studioNotesText.trim())}
                    onClick={() => void handleCreateFromStudioSource()}
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {generatingBatch ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    Convert Uploads into Shorts
                  </button>
                </div>
              )}

              {generatorError && (
                <p className="text-xs text-rose-700 dark:text-rose-300" role="alert">
                  {generatorError}
                </p>
              )}
            </div>
          </div>

          {/* Up Next Queue */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Up Next Queue ({allShorts.length})
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Arrow keys ↑ ↓ to swipe
              </span>
            </div>

            <div className="max-h-[260px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 pr-1">
              {allShorts.slice(0, 18).map((item, idx) => {
                const active = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => jumpToReel(idx)}
                    className={`w-full text-left py-2.5 px-2.5 rounded-xl transition-colors flex items-center justify-between gap-2.5 ${
                      active
                        ? 'bg-cyan-50 dark:bg-cyan-500/15 text-slate-900 dark:text-white'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{item.headline}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.courseCode} · {KIND_LABELS[item.kind]} · {item.topic}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                      {active ? 'NOW' : `#${idx + 1}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
