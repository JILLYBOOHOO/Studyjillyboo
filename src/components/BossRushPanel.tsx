import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Flame,
  Heart,
  Play,
  RotateCcw,
  ShieldAlert,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  Course,
  InteractiveQuiz,
  MistakeSourceMode,
  MistakeVaultItem,
  StudySetRecord,
} from '../types';

interface BossRushPanelProps {
  courses: Course[];
  mistakes: MistakeVaultItem[];
  quizzes: InteractiveQuiz[];
  studySets: StudySetRecord[];
  onRecordMistake: (mistake: {
    courseCode: string;
    topic: string;
    prompt: string;
    userWrongAnswer: string;
    correctAnswer: string;
    reflectionNote?: string;
    sourceMode: MistakeSourceMode;
  }) => void;
  onLogStudyActivity: (source: 'tutor', label: string, xp: number) => void;
  onOpenMistakeVault: () => void;
}

interface BossQuestion {
  id: string;
  courseCode: string;
  topic: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  isFromMistakeVault: boolean;
}

const STARTER_GAUNTLET: BossQuestion[] = [
  {
    id: 'boss_seed_1',
    courseCode: 'AIL1001',
    topic: 'Self-Attention',
    prompt: 'In Transformer attention, what are the 3 vectors computed from each token embedding?',
    options: ['Query, Key, Value', 'Weights, Bias, ReLU', 'Gradient, Epoch, Loss', 'Stem, Lemma, Parse'],
    correctIndex: 0,
    explanation: 'Attention projects embeddings into Query, Key, and Value vectors.',
    isFromMistakeVault: false,
  },
  {
    id: 'boss_seed_2',
    courseCode: 'AIL1002',
    topic: 'Python Mutable Default',
    prompt: 'Why should a Python function NOT use `def fn(items=[]):` as a default argument?',
    options: [
      'Python raises a SyntaxError on empty brackets',
      'One shared list mutates across repeated calls',
      'Lists cannot store integers in parameters',
      'It forces recursion on every call',
    ],
    correctIndex: 1,
    explanation: 'Default argument objects are evaluated once at function definition time.',
    isFromMistakeVault: false,
  },
  {
    id: 'boss_seed_3',
    courseCode: 'STAT101',
    topic: 'Variance vs Std Dev',
    prompt: 'Why does Variance square each deviation `(x - mean)` before averaging?',
    options: [
      'So positive and negative deviations do not cancel to zero',
      'Because mean values are always negative',
      'To turn probabilities into counts',
      'To skip dividing by n',
    ],
    correctIndex: 0,
    explanation: 'Squaring eliminates sign cancellation and weights larger errors more heavily.',
    isFromMistakeVault: false,
  },
  {
    id: 'boss_seed_4',
    courseCode: 'DSA101',
    topic: 'SQL Filtering',
    prompt: 'Which SQL clause filters groups AFTER `GROUP BY` has computed `COUNT(*)`?',
    options: ['WHERE', 'HAVING', 'ORDER BY', 'DISTINCT'],
    correctIndex: 1,
    explanation: 'WHERE runs before grouping; HAVING filters grouped aggregate results.',
    isFromMistakeVault: false,
  },
  {
    id: 'boss_seed_5',
    courseCode: 'AIL1002',
    topic: 'Python Slicing',
    prompt: 'Given `nums = [10, 20, 30, 40, 50]`, what does `nums[1:4]` return?',
    options: ['[10, 20, 30, 40]', '[20, 30, 40]', '[20, 30, 40, 50]', '[10, 20, 30]'],
    correctIndex: 1,
    explanation: 'Start index 1 is inclusive; stop index 4 is exclusive.',
    isFromMistakeVault: false,
  },
  {
    id: 'boss_seed_6',
    courseCode: 'AGD101',
    topic: 'Spaced Repetition',
    prompt: 'Which spaced repetition intervals mirror high-retention Japanese & Chinese review schedules?',
    options: ['Days 1, 3, 7, 21', 'Only once right before finals', 'Every 10 minutes forever', 'Day 30 only'],
    correctIndex: 0,
    explanation: 'Reviewing right as the forgetting curve dips (1, 3, 7, 21) locks memory cleanly.',
    isFromMistakeVault: false,
  },
];

export function BossRushPanel({
  courses,
  mistakes,
  quizzes,
  studySets,
  onRecordMistake,
  onLogStudyActivity,
  onOpenMistakeVault,
}: BossRushPanelProps) {
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [phase, setPhase] = useState<'ready' | 'playing' | 'finished'>('ready');
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [lives, setLives] = useState(3);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [score, setScore] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [qIndex, setQIndex] = useState(0);
  const [lastFeedback, setLastFeedback] = useState<{
    correct: boolean;
    message: string;
  } | null>(null);
  const [bestHighScore, setBestHighScore] = useState<number>(() => {
    try {
      return Number(window.localStorage.getItem('studytrack_boss_rush_best') || 0) || 0;
    } catch {
      return 0;
    }
  });

  const deck = useMemo<BossQuestion[]>(() => {
    const items: BossQuestion[] = [];
    const matchesCourse = (code: string) =>
      courseFilter === 'ALL' || (code || '').toUpperCase() === courseFilter.toUpperCase();

    // 1. Prioritize active Mistake Vault traps + pair with distractors
    const activeTraps = mistakes.filter((m) => !m.mastered && matchesCourse(m.courseCode));
    const allDefinitions = [
      ...studySets.flatMap((s) => s.cards.map((c) => c.definition)),
      ...mistakes.map((m) => m.correctAnswer),
      'Ignore edge cases and hardcode output',
      'Skip preprocessing before training',
      'Run SELECT without WHERE',
    ].filter((t) => t && t.length > 4 && t.length <= 160);

    for (const m of activeTraps.slice(0, 5)) {
      const correctShort = m.correctAnswer.slice(0, 140);
      const distractors = allDefinitions
        .filter((d) => d.toLowerCase() !== correctShort.toLowerCase())
        .slice(0, 3);
      if (distractors.length >= 2) {
        const opts = [correctShort, ...distractors].slice(0, 4);
        const shift = m.id.length % opts.length;
        const rotated = [...opts.slice(shift), ...opts.slice(0, shift)];
        items.push({
          id: `boss_err_${m.id}`,
          courseCode: m.courseCode,
          topic: m.topic,
          prompt: m.prompt,
          options: rotated,
          correctIndex: rotated.indexOf(correctShort),
          explanation: m.reflectionNote || m.correctAnswer,
          isFromMistakeVault: true,
        });
      }
    }

    // 2. Pull MCQ questions from quizzes
    for (const q of quizzes) {
      if (!matchesCourse(q.courseCode)) continue;
      for (const item of q.questions || []) {
        if (item.type === 'mcq' && Array.isArray(item.options) && item.options.length >= 2) {
          items.push({
            id: `boss_quiz_${q.id}_${item.id}`,
            courseCode: item.courseCode || q.courseCode,
            topic: item.conceptFocus || q.topicFocus,
            prompt: item.prompt,
            options: item.options.slice(0, 4),
            correctIndex: item.correctOptionIndex ?? 0,
            explanation: item.explanation || item.modelAnswer,
            isFromMistakeVault: false,
          });
        }
      }
    }

    // 3. Pull Flashcard quick recall questions
    for (const set of studySets) {
      if (!matchesCourse(set.courseCode)) continue;
      for (const card of (set.cards || []).slice(0, 4)) {
        const rightDef = card.definition.slice(0, 140);
        const wrongDefs = set.cards
          .filter((other) => other.id !== card.id)
          .map((o) => o.definition.slice(0, 140))
          .slice(0, 3);
        if (wrongDefs.length >= 2) {
          const opts = [rightDef, ...wrongDefs];
          const shift = card.term.length % opts.length;
          const rotated = [...opts.slice(shift), ...opts.slice(0, shift)];
          items.push({
            id: `boss_card_${set.id}_${card.id}`,
            courseCode: set.courseCode,
            topic: card.term,
            prompt: `Which definition matches "${card.term}"?`,
            options: rotated,
            correctIndex: rotated.indexOf(rightDef),
            explanation: card.hint || card.definition,
            isFromMistakeVault: false,
          });
        }
      }
    }

    // 4. Fill up with curated starter gauntlet questions
    for (const seed of STARTER_GAUNTLET) {
      if (items.length >= 16) break;
      if (courseFilter === 'ALL' || seed.courseCode === courseFilter) {
        items.push(seed);
      }
    }
    if (items.length === 0) {
      return STARTER_GAUNTLET;
    }
    return items.slice(0, 20);
  }, [courseFilter, mistakes, quizzes, studySets]);

  const finishRun = useCallback(
    (finalScore: number, finalCorrect: number, finalAnswered: number) => {
      setPhase('finished');
      if (finalScore > bestHighScore) {
        setBestHighScore(finalScore);
        try {
          window.localStorage.setItem('studytrack_boss_rush_best', String(finalScore));
        } catch {
          // ignore storage errors
        }
      }
      const earnedXp = Math.max(15, Math.min(120, Math.round(finalCorrect * 12 + 15)));
      onLogStudyActivity(
        'tutor',
        `60s Boss Rush (${finalCorrect}/${Math.max(1, finalAnswered)} accuracy)`,
        earnedXp,
      );
    },
    [bestHighScore, onLogStudyActivity],
  );

  const scoreRef = useRef(0);
  const correctRef = useRef(0);
  const answeredRef = useRef(0);
  useEffect(() => {
    scoreRef.current = score;
    correctRef.current = correctCount;
    answeredRef.current = answeredCount;
  }, [score, correctCount, answeredCount]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          finishRun(scoreRef.current, correctRef.current, answeredRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, finishRun]);

  const startBossRush = () => {
    setSecondsLeft(60);
    setLives(3);
    setCombo(0);
    setBestCombo(0);
    setScore(0);
    setAnsweredCount(0);
    setCorrectCount(0);
    setQIndex(0);
    setLastFeedback(null);
    setPhase('playing');
  };

  const currentQuestion = deck[qIndex % deck.length];

  const handleAnswer = (optIdx: number) => {
    if (phase !== 'playing' || !currentQuestion) return;
    const isCorrect = optIdx === currentQuestion.correctIndex;
    const nextAnswered = answeredCount + 1;
    setAnsweredCount(nextAnswered);

    if (isCorrect) {
      const nextCombo = combo + 1;
      const multiplier = Math.min(5, 1 + Math.floor(nextCombo / 2));
      const pts = 25 * multiplier;
      const nextScore = score + pts;
      const nextCorrect = correctCount + 1;
      setCombo(nextCombo);
      setBestCombo((b) => Math.max(b, nextCombo));
      setScore(nextScore);
      setCorrectCount(nextCorrect);
      setLastFeedback({
        correct: true,
        message: `+${pts} pts (${multiplier}x combo) — ${currentQuestion.explanation}`,
      });
      setQIndex((i) => i + 1);
    } else {
      const nextLives = lives - 1;
      setLives(nextLives);
      setCombo(0);
      const chosen = currentQuestion.options[optIdx] || 'Missed option';
      const rightText = currentQuestion.options[currentQuestion.correctIndex] || '';
      onRecordMistake({
        courseCode: currentQuestion.courseCode,
        topic: currentQuestion.topic,
        prompt: currentQuestion.prompt,
        userWrongAnswer: chosen,
        correctAnswer: `${rightText} (${currentQuestion.explanation})`,
        sourceMode: 'boss_rush',
      });
      setLastFeedback({
        correct: false,
        message: `Lost 1 Heart! Correct: ${rightText}. Logged to Mistake Vault.`,
      });
      if (nextLives <= 0) {
        finishRun(score, correctCount, nextAnswered);
      } else {
        setQIndex((i) => i + 1);
      }
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/90 p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-500" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              60-Second Boss Rush Gauntlet
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Beat the clock across your Mistake Vault traps, Quizzes, and Study Sets with 3 Hearts
            and live combo multipliers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">
            Personal Best: {bestHighScore} pts
          </span>
          {phase === 'ready' && (
            <select
              aria-label="Choose course pool for Boss Rush"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">All Courses + Mistake Vault</option>
              {courses.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code} · {c.title}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {phase === 'ready' && (
        <div className="rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white p-6 sm:p-8 flex flex-col items-center text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center">
            <Zap className="w-7 h-7 text-amber-300" />
          </div>
          <div className="space-y-1.5 max-w-lg">
            <h3 className="text-xl font-extrabold">Ready for 60 Seconds of Pure Active Recall?</h3>
            <p className="text-xs sm:text-sm text-slate-300">
              Deck loaded: <strong className="text-cyan-300">{deck.length} challenges</strong>{' '}
              ({mistakes.filter((m) => !m.mastered).length} prioritized from your Mistake Vault).
              Every miss automatically logs to your Cuòtíběn vault!
            </p>
          </div>
          <button
            type="button"
            onClick={startBossRush}
            className="min-h-[48px] px-7 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 shadow-lg transition-transform active:scale-95"
          >
            <Play className="w-4 h-4 fill-current" />
            Start 60s Boss Rush
          </button>
        </div>
      )}

      {phase === 'playing' && currentQuestion && (
        <div className="space-y-4">
          {/* HUD */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                Time
              </span>
              <span
                className={`text-lg font-extrabold tabular-nums ${
                  secondsLeft <= 10
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {secondsLeft}s
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Hearts
              </span>
              <div className="flex items-center gap-1" aria-label={`${lives} of 3 hearts remaining`}>
                {[0, 1, 2].map((i) => (
                  <Heart
                    key={i}
                    className={`w-4 h-4 ${
                      i < lives
                        ? 'text-rose-500 fill-rose-500'
                        : 'text-slate-300 dark:text-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Combo</span>
              <span className="text-lg font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                {combo}x
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Score</span>
              <span className="text-lg font-extrabold text-cyan-700 dark:text-cyan-300 tabular-nums">
                {score}
              </span>
            </div>
          </div>

          {lastFeedback && (
            <div
              role="status"
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 ${
                lastFeedback.correct
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
              }`}
            >
              {lastFeedback.correct ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              )}
              <span>{lastFeedback.message}</span>
            </div>
          )}

          {/* Question Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-cyan-700 dark:text-cyan-300">
                {currentQuestion.courseCode} · {currentQuestion.topic}
              </span>
              {currentQuestion.isFromMistakeVault && (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  From Mistake Vault
                </span>
              )}
            </div>

            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
              {currentQuestion.prompt}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {currentQuestion.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleAnswer(idx)}
                  className="min-h-[48px] text-left rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-cyan-500 hover:bg-cyan-50/50 dark:hover:bg-cyan-950/30 px-4 py-3 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 transition-colors"
                >
                  <strong className="mr-2 text-cyan-700 dark:text-cyan-300">
                    {String.fromCharCode(65 + idx)}.
                  </strong>
                  {opt}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {phase === 'finished' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-6 text-center space-y-4">
          <Trophy className="w-10 h-10 text-amber-500 mx-auto" />
          <div>
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
              {lives > 0 ? '60s Boss Gauntlet Survived!' : 'Boss Gauntlet Complete!'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
              Score: <strong className="tabular-nums">{score} pts</strong> · Accuracy:{' '}
              <strong className="tabular-nums">
                {correctCount}/{Math.max(1, answeredCount)}
              </strong>{' '}
              · Best Combo: <strong className="tabular-nums">{bestCombo}x</strong>
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={startBossRush}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
            <button
              type="button"
              onClick={onOpenMistakeVault}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 text-xs font-semibold"
            >
              Review Logged Mistakes
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
