import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  FileUp,
  Flame,
  Loader2,
  RotateCcw,
  Sigma,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { LATEX_SNIPPETS, MathText, containsLatex } from './MathText';
import { safeFetchJson } from '../lib/safeFetchJson';
import type {
  Course,
  EmailMessageSummary,
  InteractiveQuiz,
  LectureAnalysis,
  MistakeSourceMode,
  ModuleGuide,
  QuizAnswerRecord,
  QuizDifficulty,
} from '../types';

interface InteractiveQuizPanelProps {
  courses: Course[];
  lectures: LectureAnalysis[];
  modules: ModuleGuide[];
  emails: EmailMessageSummary[];
  quizzes: InteractiveQuiz[];
  initialRequest: {
    courseCode: string;
    materialId?: string;
    topicFocus?: string;
  } | null;
  onClearInitialRequest: () => void;
  onCreateQuiz: (quiz: Omit<InteractiveQuiz, 'id' | 'createdAt'>) => Promise<string>;
  onUpdateQuizProgress: (
    quizId: string,
    updates: { answers: QuizAnswerRecord[]; score: number; completed: boolean },
  ) => Promise<void>;
  onDeleteQuiz: (quizId: string) => Promise<void>;
  onCoachMistake: (courseCode: string, topicFocus: string) => void;
  onRecordMistake?: (mistake: {
    courseCode: string;
    topic: string;
    prompt: string;
    userWrongAnswer: string;
    correctAnswer: string;
    reflectionNote?: string;
    sourceMode: MistakeSourceMode;
  }) => void;
  masteryUntil100?: boolean;
  onToggleMasteryUntil100?: (enabled: boolean) => void;
}

interface MasteryFollowupState {
  loading?: boolean;
  error?: string;
  conceptBreakdown?: string;
  followupQuestion?: {
    prompt: string;
    options: string[];
    correctOptionIndex: number;
    explanation: string;
  };
  chosenIndex?: number;
  passed?: boolean;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function InteractiveQuizPanel({
  courses,
  lectures,
  modules,
  emails,
  quizzes,
  initialRequest,
  onClearInitialRequest,
  onCreateQuiz,
  onUpdateQuizProgress,
  onDeleteQuiz,
  onCoachMistake,
  onRecordMistake,
  masteryUntil100 = true,
  onToggleMasteryUntil100,
}: InteractiveQuizPanelProps) {
  const [builderMode, setBuilderMode] = useState<'generate' | 'import'>('generate');
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [selectedMaterialId, setSelectedMaterialId] = useState('');
  const [topicFocus, setTopicFocus] = useState('');
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('Standard');
  const [questionCount, setQuestionCount] = useState<5 | 8>(5);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Drag-and-drop question bank importer state
  const [importFiles, setImportFiles] = useState<File[]>([]);
  const [importPastedText, setImportPastedText] = useState('');
  const [importTitle, setImportTitle] = useState('');
  const [importingQuiz, setImportingQuiz] = useState(false);
  const [dragOverImport, setDragOverImport] = useState(false);

  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [shortInput, setShortInput] = useState('');
  const [gradingShort, setGradingShort] = useState(false);
  const [revealedIdeal, setRevealedIdeal] = useState<Record<string, boolean>>({});
  const [viewingSummary, setViewingSummary] = useState(false);
  const [showShortLatex, setShowShortLatex] = useState(false);
  const [retryingMcqId, setRetryingMcqId] = useState<string | null>(null);
  const [followupsByQId, setFollowupsByQId] = useState<Record<string, MasteryFollowupState>>({});

  const activeQuiz = quizzes.find((q) => q.id === activeQuizId) || null;

  useEffect(() => {
    if (!activeQuizId && quizzes[0]) {
      setActiveQuizId(quizzes[0].id);
      setViewingSummary(quizzes[0].completed);
    }
  }, [activeQuizId, quizzes]);

  const materialOptions = useMemo(() => {
    const filterFn = (code: string) =>
      courseFilter === 'ALL' || code.toUpperCase() === courseFilter.toUpperCase();
    return [
      ...lectures
        .filter((l) => filterFn(l.courseCode))
        .map((l) => ({ id: l.id, label: `Zoom: ${l.courseCode} · ${l.title}` })),
      ...modules
        .filter((m) => filterFn(m.courseCode))
        .map((m) => ({ id: m.id, label: `Module: ${m.courseCode} · ${m.title}` })),
    ];
  }, [lectures, modules, courseFilter]);

  const generateQuiz = async (overrides?: {
    courseCode?: string;
    materialId?: string;
    topicFocus?: string;
  }) => {
    setError(null);
    setGenerating(true);
    try {
      const targetCourse = overrides?.courseCode ?? courseFilter;
      const targetMat = overrides?.materialId ?? selectedMaterialId;
      const targetTopic = overrides?.topicFocus ?? topicFocus;

      const resp = await fetch('/api/quiz/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseFilter: targetCourse,
          targetMaterialId: targetMat,
          topicFocus: targetTopic,
          difficulty,
          questionCount,
          lectures,
          modules,
          emails,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not generate interactive quiz.');
      }
      if (!Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error('No quiz questions were returned. Try broadening your course or topic.');
      }

      const newId = await onCreateQuiz(data);
      setActiveQuizId(newId);
      setCurrentIndex(0);
      setSelectedOption(null);
      setShortInput('');
      setRevealedIdeal({});
      setRetryingMcqId(null);
      setFollowupsByQId({});
      setViewingSummary(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quiz generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleImportQuestionBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (importFiles.length === 0 && !importPastedText.trim()) {
      setError('Drop screenshots/PDFs/files or paste your question bank text first.');
      return;
    }
    setError(null);
    setImportingQuiz(true);
    try {
      const form = new FormData();
      form.append('courseCode', courseFilter);
      form.append('difficulty', difficulty);
      if (importTitle.trim()) form.append('titleHint', importTitle.trim());
      if (importPastedText.trim()) form.append('pastedText', importPastedText.trim());
      for (const file of importFiles.slice(0, 6)) {
        form.append('files', file);
      }

      const { ok, data } = await safeFetchJson<
        Omit<InteractiveQuiz, 'id' | 'createdAt'> & { error?: string }
      >('/api/quiz/import', {
        method: 'POST',
        body: form,
      });

      if (!ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error(data.error || 'Could not detect quiz questions from those uploads.');
      }

      const newId = await onCreateQuiz(data);
      setActiveQuizId(newId);
      setCurrentIndex(0);
      setSelectedOption(null);
      setShortInput('');
      setRevealedIdeal({});
      setRetryingMcqId(null);
      setFollowupsByQId({});
      setViewingSummary(false);
      setImportFiles([]);
      setImportPastedText('');
      setImportTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import question bank.');
    } finally {
      setImportingQuiz(false);
    }
  };

  useEffect(() => {
    if (initialRequest) {
      setBuilderMode('generate');
      setCourseFilter(initialRequest.courseCode || 'ALL');
      setSelectedMaterialId(initialRequest.materialId || '');
      setTopicFocus(initialRequest.topicFocus || '');
      void generateQuiz(initialRequest);
      onClearInitialRequest();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRequest]);

  const currentQuestion = activeQuiz?.questions[currentIndex] || null;
  const currentRecord =
    activeQuiz && currentQuestion
      ? activeQuiz.answers.find((a) => a.questionId === currentQuestion.id) || null
      : null;

  const unmasteredIndices = useMemo(() => {
    if (!activeQuiz) return [] as number[];
    return activeQuiz.questions
      .map((q, idx) => {
        const rec = activeQuiz.answers.find((a) => a.questionId === q.id);
        return rec?.isCorrect ? -1 : idx;
      })
      .filter((idx) => idx >= 0);
  }, [activeQuiz]);

  const masteredCount = activeQuiz ? activeQuiz.questions.length - unmasteredIndices.length : 0;
  const allMastered = Boolean(activeQuiz && unmasteredIndices.length === 0);

  const nextUnmasteredIndex = useMemo(() => {
    if (unmasteredIndices.length === 0) return null;
    const ahead = unmasteredIndices.find((idx) => idx > currentIndex);
    if (typeof ahead === 'number') return ahead;
    const other = unmasteredIndices.find((idx) => idx !== currentIndex);
    return typeof other === 'number' ? other : null;
  }, [unmasteredIndices, currentIndex]);

  useEffect(() => {
    setRetryingMcqId(null);
    if (currentRecord) {
      setSelectedOption(
        typeof currentRecord.selectedOptionIndex === 'number'
          ? currentRecord.selectedOptionIndex
          : null,
      );
      setShortInput(currentRecord.textResponse || '');
    } else {
      setSelectedOption(null);
      setShortInput('');
    }
  }, [activeQuiz?.id, currentIndex, currentRecord]);

  const saveAnswerRecord = async (record: QuizAnswerRecord) => {
    if (!activeQuiz) return;
    const filtered = activeQuiz.answers.filter((a) => a.questionId !== record.questionId);
    const nextAnswers = [...filtered, record];
    const nextScore = nextAnswers.filter((a) => a.isCorrect).length;
    const allMasteredNow = nextScore >= activeQuiz.questions.length;
    const allAnswered = nextAnswers.length >= activeQuiz.questions.length;
    const completed = masteryUntil100 ? allMasteredNow : activeQuiz.completed || allAnswered;
    await onUpdateQuizProgress(activeQuiz.id, {
      answers: nextAnswers,
      score: nextScore,
      completed,
    });
  };

  const handleCheckMcq = async () => {
    if (!activeQuiz || !currentQuestion || selectedOption === null) return;
    const isCorrect = selectedOption === currentQuestion.correctOptionIndex;
    const prevAttempts = currentRecord?.attempts || 0;
    const rightLetter =
      typeof currentQuestion.correctOptionIndex === 'number'
        ? OPTION_LETTERS[currentQuestion.correctOptionIndex]
        : '';
    if (!isCorrect && onRecordMistake) {
      const wrongOpt =
        currentQuestion.options?.[selectedOption] || `Option ${OPTION_LETTERS[selectedOption]}`;
      const rightOpt =
        typeof currentQuestion.correctOptionIndex === 'number'
          ? currentQuestion.options?.[currentQuestion.correctOptionIndex] ||
            currentQuestion.modelAnswer
          : currentQuestion.modelAnswer;
      onRecordMistake({
        courseCode: currentQuestion.courseCode || activeQuiz.courseCode,
        topic: currentQuestion.conceptFocus || activeQuiz.topicFocus,
        prompt: currentQuestion.prompt,
        userWrongAnswer: wrongOpt,
        correctAnswer: `${rightOpt} — ${currentQuestion.explanation}`,
        sourceMode: 'quiz',
      });
    }
    setRetryingMcqId(null);
    await saveAnswerRecord({
      questionId: currentQuestion.id,
      selectedOptionIndex: selectedOption,
      isCorrect,
      status: isCorrect ? 'correct' : 'incorrect',
      feedback: isCorrect
        ? currentQuestion.explanation
        : `Not quite — Option ${rightLetter} is correct. ${currentQuestion.explanation}`,
      attempts: prevAttempts + 1,
    });
  };

  const handleCheckShort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuiz || !currentQuestion || !shortInput.trim() || gradingShort) return;
    setError(null);
    setGradingShort(true);
    try {
      const prevAttempts = currentRecord?.attempts || 0;
      const resp = await fetch('/api/quiz/grade-short', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionPrompt: currentQuestion.prompt,
          modelAnswer: currentQuestion.modelAnswer,
          conceptFocus: currentQuestion.conceptFocus,
          courseCode: currentQuestion.courseCode,
          studentAnswer: shortInput.trim(),
          attemptNumber: prevAttempts + 1,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not grade your short answer.');
      }
      if (!data.isCorrect && onRecordMistake) {
        onRecordMistake({
          courseCode: currentQuestion.courseCode || activeQuiz.courseCode,
          topic: currentQuestion.conceptFocus || activeQuiz.topicFocus,
          prompt: currentQuestion.prompt,
          userWrongAnswer: shortInput.trim(),
          correctAnswer: currentQuestion.modelAnswer,
          reflectionNote: data.feedback || '',
          sourceMode: 'quiz',
        });
      }
      await saveAnswerRecord({
        questionId: currentQuestion.id,
        textResponse: shortInput.trim(),
        isCorrect: Boolean(data.isCorrect),
        status: data.status || 'incorrect',
        feedback: data.feedback || currentQuestion.explanation,
        attempts: prevAttempts + 1,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Grading failed.');
    } finally {
      setGradingShort(false);
    }
  };

  const handleLaunchFollowupCheck = async () => {
    if (!activeQuiz || !currentQuestion) return;
    const qId = currentQuestion.id;
    setFollowupsByQId((prev) => ({
      ...prev,
      [qId]: { loading: true },
    }));

    const wrongChoice =
      currentQuestion.type === 'mcq' && typeof currentRecord?.selectedOptionIndex === 'number'
        ? currentQuestion.options?.[currentRecord.selectedOptionIndex] || ''
        : currentRecord?.textResponse || shortInput || '';

    const { ok, data } = await safeFetchJson<{
      conceptBreakdown?: string;
      followupQuestion?: {
        prompt: string;
        options: string[];
        correctOptionIndex: number;
        explanation: string;
      };
      error?: string;
    }>('/api/quiz/mastery-followup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: currentQuestion.prompt,
        wrongAnswer: wrongChoice,
        modelAnswer: currentQuestion.modelAnswer,
        conceptFocus: currentQuestion.conceptFocus,
        courseCode: currentQuestion.courseCode || activeQuiz.courseCode,
      }),
    });

    if (!ok || !data.followupQuestion) {
      setFollowupsByQId((prev) => ({
        ...prev,
        [qId]: {
          loading: false,
          error: data.error || 'Could not load follow-up concept check.',
        },
      }));
      return;
    }

    setFollowupsByQId((prev) => ({
      ...prev,
      [qId]: {
        loading: false,
        conceptBreakdown: data.conceptBreakdown,
        followupQuestion: data.followupQuestion,
      },
    }));
  };

  const handleAnswerFollowup = async (optionIdx: number) => {
    if (!activeQuiz || !currentQuestion || !currentRecord) return;
    const qId = currentQuestion.id;
    const fu = followupsByQId[qId];
    if (!fu?.followupQuestion) return;
    const passed = optionIdx === fu.followupQuestion.correctOptionIndex;

    setFollowupsByQId((prev) => ({
      ...prev,
      [qId]: {
        ...prev[qId],
        chosenIndex: optionIdx,
        passed,
      },
    }));

    if (passed) {
      await saveAnswerRecord({
        questionId: qId,
        ...(typeof currentRecord.selectedOptionIndex === 'number'
          ? { selectedOptionIndex: currentRecord.selectedOptionIndex }
          : {}),
        ...(currentRecord.textResponse ? { textResponse: currentRecord.textResponse } : {}),
        isCorrect: true,
        status: 'correct',
        feedback: `Mastered! ${fu.followupQuestion.explanation}`,
        attempts: (currentRecord.attempts || 1) + 1,
      });
    }
  };

  const handleRetakeQuiz = async () => {
    if (!activeQuiz) return;
    await onUpdateQuizProgress(activeQuiz.id, {
      answers: [],
      score: 0,
      completed: false,
    });
    setCurrentIndex(0);
    setSelectedOption(null);
    setShortInput('');
    setRevealedIdeal({});
    setRetryingMcqId(null);
    setFollowupsByQId({});
    setViewingSummary(false);
  };

  const handleFinishQuiz = async () => {
    if (!activeQuiz) return;
    if (!activeQuiz.completed) {
      await onUpdateQuizProgress(activeQuiz.id, {
        answers: activeQuiz.answers,
        score: activeQuiz.answers.filter((a) => a.isCorrect).length,
        completed: true,
      });
    }
    setViewingSummary(true);
  };

  const activeFollowup = currentQuestion ? followupsByQId[currentQuestion.id] : undefined;
  const isMcqCheckingLocked =
    currentQuestion?.type === 'mcq' &&
    Boolean(currentRecord) &&
    retryingMcqId !== currentQuestion.id;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Sidebar: Builder + Drag-and-Drop Question Bank Importer + Saved Quizzes */}
      <div className="lg:col-span-4 space-y-6">
        <div className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          {/* Builder Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setBuilderMode('generate');
                setError(null);
              }}
              className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                builderMode === 'generate'
                  ? 'bg-white dark:bg-cyan-500 text-slate-900 dark:text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Quiz Builder
            </button>
            <button
              type="button"
              onClick={() => {
                setBuilderMode('import');
                setError(null);
              }}
              className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                builderMode === 'import'
                  ? 'bg-white dark:bg-cyan-500 text-slate-900 dark:text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileUp className="w-3.5 h-3.5" />
              Drop Question Bank
            </button>
          </div>

          {builderMode === 'generate' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void generateQuiz();
              }}
              className="space-y-4"
            >
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Build a Practice Quiz
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Mixes multiple choice and explain-in-your-own-words checks from your files.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Course
                  </label>
                  <select
                    value={courseFilter}
                    onChange={(e) => {
                      setCourseFilter(e.target.value);
                      setSelectedMaterialId('');
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    <option value="ALL">All Courses</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.code}>
                        {c.code} · {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Study Material (Optional)
                  </label>
                  <select
                    value={selectedMaterialId}
                    onChange={(e) => setSelectedMaterialId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    <option value="">All uploaded lectures &amp; modules</option>
                    {materialOptions.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Topic Focus (Optional)
                  </label>
                  <input
                    type="text"
                    value={topicFocus}
                    onChange={(e) => setTopicFocus(e.target.value)}
                    placeholder="e.g., NumPy broadcasting, SQL JOINs..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Difficulty
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
                    {(['Review', 'Standard', 'Challenge'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setDifficulty(lvl)}
                        className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          difficulty === lvl
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Length
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
                    {([5, 8] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setQuestionCount(cnt)}
                        className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors tabular-nums whitespace-nowrap ${
                          questionCount === cnt
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {cnt} Questions
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {error && (
                <p className="text-xs font-medium text-red-700 dark:text-rose-300" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={generating}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Building Quiz...
                  </>
                ) : (
                  'Generate Interactive Quiz'
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleImportQuestionBank} className="space-y-3.5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Upload Question Bank or Completed Quiz
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Drag and drop screenshots, PDFs, DOCX, TXT, CSV, JSON, or IPYNB files (or paste
                  Q&amp;A). We digitize every question and drill you until 100% concept mastery.
                </p>
              </div>

              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverImport(true);
                }}
                onDragLeave={() => setDragOverImport(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverImport(false);
                  const dropped = Array.from(e.dataTransfer.files || []).slice(0, 6);
                  if (dropped.length > 0) {
                    setImportFiles((prev) => [...prev, ...dropped].slice(0, 6));
                  }
                }}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-4 text-center cursor-pointer transition-colors ${
                  dragOverImport
                    ? 'border-cyan-500 bg-cyan-500/10'
                    : 'border-slate-300 dark:border-slate-700 hover:border-cyan-500 bg-slate-50 dark:bg-slate-950/60'
                }`}
              >
                <input
                  type="file"
                  multiple
                  accept="image/*,.pdf,.docx,.txt,.csv,.json,.ipynb,.md"
                  className="sr-only"
                  onChange={(e) => {
                    const list = Array.from(e.target.files || []).slice(0, 6);
                    if (list.length > 0) {
                      setImportFiles((prev) => [...prev, ...list].slice(0, 6));
                    }
                  }}
                />
                <Upload className="w-5 h-5 text-blue-600 dark:text-cyan-400" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Drop screenshots, PDFs, or quiz files here
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Up to 6 files · PNG, JPG, PDF, DOCX, TXT, CSV, JSON, IPYNB
                </span>
              </label>

              {importFiles.length > 0 && (
                <div className="space-y-1">
                  {importFiles.map((f, idx) => (
                    <div
                      key={`${f.name}_${idx}`}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <span className="truncate">{f.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setImportFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove ${f.name}`}
                        className="p-0.5 text-slate-500 hover:text-rose-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  aria-label="Course for imported quiz"
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950"
                >
                  <option value="ALL">Auto-Detect Course</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.code} · {c.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={importTitle}
                  onChange={(e) => setImportTitle(e.target.value)}
                  placeholder="Quiz title (optional)"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 placeholder:text-slate-400"
                />
              </div>

              <textarea
                rows={4}
                value={importPastedText}
                onChange={(e) => setImportPastedText(e.target.value)}
                placeholder="Or paste questions & answers from a completed quiz or study sheet..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 placeholder:text-slate-400"
              />

              {error && (
                <p className="text-xs font-medium text-red-700 dark:text-rose-300" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={importingQuiz || (importFiles.length === 0 && !importPastedText.trim())}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors"
              >
                {importingQuiz ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Digitizing Quiz Bank...
                  </>
                ) : (
                  <>
                    <FileUp className="w-4 h-4" />
                    Digitize &amp; Start Mastery Quiz
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {/* Saved Quizzes List */}
        <div className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Saved Quizzes
            </h3>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {quizzes.length}
            </span>
          </div>

          {quizzes.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Your generated or imported quizzes and scores will appear here.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-80 overflow-y-auto">
              {quizzes.map((q) => {
                const selected = q.id === activeQuiz?.id;
                return (
                  <div
                    key={q.id}
                    className={`p-3.5 flex items-start justify-between gap-2 transition-colors ${
                      selected
                        ? 'bg-blue-50/70 dark:bg-cyan-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveQuizId(q.id);
                        setCurrentIndex(0);
                        setViewingSummary(q.completed);
                      }}
                      className="text-left min-w-0 flex-1 space-y-1"
                    >
                      <p className="text-sm font-medium text-slate-900 dark:text-white line-clamp-1">
                        {q.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {q.courseCode} · {q.difficulty} · {q.score}/{q.totalQuestions} mastered
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeQuizId === q.id) setActiveQuizId(null);
                        void onDeleteQuiz(q.id);
                      }}
                      aria-label={`Delete ${q.title}`}
                      className="p-1 text-slate-400 hover:text-red-700 dark:hover:text-rose-400 rounded shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Workspace: Interactive Quiz Runner OR Summary */}
      <div className="lg:col-span-8">
        {!activeQuiz ? (
          <div className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
            <ClipboardCheck className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-base font-semibold text-slate-900 dark:text-white">
              Test your understanding or drop any quiz bank to master it
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Use AI Quiz Builder for fresh questions from your classes, or switch to Drop Question
              Bank to upload screenshots, PDFs, or pasted quizzes and loop missed concepts until
              100% mastered.
            </p>
          </div>
        ) : viewingSummary ? (
          <div className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div className="space-y-1">
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {activeQuiz.courseCode} · {activeQuiz.difficulty} · Quiz Summary
                </p>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                  {activeQuiz.title}
                </h2>
              </div>
              <div className="text-right">
                <p className="text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                  {masteredCount} / {activeQuiz.totalQuestions}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {Math.round((masteredCount / Math.max(1, activeQuiz.totalQuestions)) * 100)}%
                  mastered
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {activeQuiz.questions.map((q, idx) => {
                const rec = activeQuiz.answers.find((a) => a.questionId === q.id);
                const passed = Boolean(rec?.isCorrect);
                return (
                  <div key={q.id} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="text-sm font-medium text-slate-900 dark:text-white flex-1">
                        <span className="mr-1.5">{String(idx + 1).padStart(2, '0')}.</span>
                        <MathText text={q.prompt} as="span" />
                      </div>
                      {passed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mastered
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-rose-400 shrink-0">
                          <XCircle className="w-3.5 h-3.5" />
                          Needs Mastery
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Concept: {q.conceptFocus} · Source: {q.sourceTitle}
                    </p>
                    <MathText
                      text={rec?.feedback || `Model answer: ${q.modelAnswer}`}
                      className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed"
                    />

                    {!passed && (
                      <div className="pt-1 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setViewingSummary(false);
                            setCurrentIndex(idx);
                          }}
                          className="text-xs font-semibold text-blue-700 dark:text-cyan-400 hover:underline"
                        >
                          Drill Until Mastered
                        </button>
                        <button
                          type="button"
                          onClick={() => onCoachMistake(q.courseCode, q.conceptFocus)}
                          className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:underline"
                        >
                          Open Deep Socratic Coach
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setViewingSummary(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Questions
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {unmasteredIndices.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setViewingSummary(false);
                      setCurrentIndex(unmasteredIndices[0]);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg"
                  >
                    <Flame className="w-3.5 h-3.5" />
                    Re-Drill {unmasteredIndices.length} Missed Concept
                    {unmasteredIndices.length === 1 ? '' : 's'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleRetakeQuiz()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retake Full Quiz
                </button>
              </div>
            </div>
          </div>
        ) : (
          currentQuestion && (
            <div className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
              {/* Header, Mastery Loop Toggle & Progress Bar */}
              <div className="space-y-3 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {activeQuiz.courseCode} · {activeQuiz.difficulty} · Question{' '}
                      <span className="tabular-nums">
                        {currentIndex + 1} of {activeQuiz.questions.length}
                      </span>
                    </p>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                      {activeQuiz.title}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-pressed={masteryUntil100}
                      onClick={() => onToggleMasteryUntil100?.(!masteryUntil100)}
                      className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                        masteryUntil100
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5" />
                      Quiz Until Mastered: {masteryUntil100 ? 'ON' : 'OFF'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setViewingSummary(true)}
                      className="min-h-[34px] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap tabular-nums"
                    >
                      Scorecard ({masteredCount}/{activeQuiz.totalQuestions})
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRetakeQuiz()}
                      className="min-h-[34px] px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg whitespace-nowrap"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                {/* Progress Strip */}
                <div
                  className="grid gap-1.5"
                  style={{
                    gridTemplateColumns: `repeat(${activeQuiz.questions.length}, minmax(0, 1fr))`,
                  }}
                >
                  {activeQuiz.questions.map((q, idx) => {
                    const ans = activeQuiz.answers.find((a) => a.questionId === q.id);
                    const isCurrent = idx === currentIndex;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        aria-label={`Jump to question ${idx + 1}`}
                        onClick={() => setCurrentIndex(idx)}
                        className={`h-2 rounded-sm transition-colors ${
                          ans
                            ? ans.isCorrect
                              ? 'bg-emerald-600'
                              : 'bg-red-500'
                            : isCurrent
                              ? 'bg-blue-700 dark:bg-cyan-400'
                              : 'bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700'
                        }`}
                      />
                    );
                  })}
                </div>

                {masteryUntil100 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>
                      Mastered{' '}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {masteredCount}/{activeQuiz.questions.length}
                      </strong>{' '}
                      concepts
                    </span>
                    <span>
                      {allMastered
                        ? '100% Concept Mastery achieved!'
                        : `${unmasteredIndices.length} concept${
                            unmasteredIndices.length === 1 ? '' : 's'
                          } remaining in mastery loop`}
                    </span>
                  </div>
                )}
              </div>

              {/* Question Body */}
              <div className="space-y-4">
                <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                  <span>
                    {currentQuestion.type === 'mcq' ? 'Multiple Choice' : 'Short Answer'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Concept: {currentQuestion.conceptFocus}</span>
                  <span aria-hidden="true">·</span>
                  <span>Source: {currentQuestion.sourceTitle}</span>
                </div>

                <MathText
                  text={currentQuestion.prompt}
                  className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-snug"
                />

                {currentQuestion.type === 'mcq' && currentQuestion.options ? (
                  <div className="space-y-2.5">
                    {currentQuestion.options.map((opt, idx) => {
                      const isPicked = selectedOption === idx;
                      const checked = isMcqCheckingLocked;
                      const isRightOption = idx === currentQuestion.correctOptionIndex;

                      let styleClass =
                        'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-600 text-slate-800 dark:text-slate-200';
                      if (checked) {
                        if (isRightOption) {
                          styleClass =
                            'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-500/15 text-slate-900 dark:text-emerald-100';
                        } else if (isPicked && !isRightOption) {
                          styleClass =
                            'border-red-500 bg-red-50/70 dark:bg-rose-500/15 text-slate-900 dark:text-rose-100';
                        } else {
                          styleClass =
                            'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 text-slate-500 dark:text-slate-500';
                        }
                      } else if (isPicked) {
                        styleClass =
                          'border-blue-700 dark:border-cyan-400 bg-blue-50/70 dark:bg-cyan-500/15 text-slate-900 dark:text-white';
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={checked}
                          onClick={() => setSelectedOption(idx)}
                          className={`w-full text-left p-3.5 rounded-lg border transition-colors flex items-start gap-3 ${styleClass}`}
                        >
                          <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5 shrink-0">
                            {OPTION_LETTERS[idx]}.
                          </span>
                          <MathText text={opt} as="span" className="text-sm flex-1" />
                          {checked && isRightOption && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                          )}
                          {checked && isPicked && !isRightOption && (
                            <XCircle className="w-4 h-4 text-red-700 dark:text-rose-400 shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })}

                    {!isMcqCheckingLocked && (
                      <div className="pt-2">
                        <button
                          type="button"
                          disabled={selectedOption === null}
                          onClick={() => void handleCheckMcq()}
                          className="min-h-[40px] px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors"
                        >
                          {retryingMcqId === currentQuestion.id
                            ? 'Verify Retry Answer'
                            : 'Check Answer'}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleCheckShort} className="space-y-3">
                    <textarea
                      rows={3}
                      value={shortInput}
                      onChange={(e) => setShortInput(e.target.value)}
                      placeholder="Explain your answer in your own words (supports LaTeX like $\frac{a}{b}$)..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                    {containsLatex(shortInput) && (
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                        <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          LaTeX Math Preview
                        </span>
                        <MathText
                          text={shortInput}
                          className="text-sm text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    )}
                    {showShortLatex && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {LATEX_SNIPPETS.map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() =>
                              setShortInput((prev) =>
                                prev ? `${prev} ${item.snippet}` : item.snippet,
                              )
                            }
                            className="px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md whitespace-nowrap"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        disabled={gradingShort || !shortInput.trim()}
                        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors"
                      >
                        {gradingShort ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Checking Answer...
                          </>
                        ) : currentRecord && !currentRecord.isCorrect ? (
                          'Check Revised Answer'
                        ) : (
                          'Check Answer'
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowShortLatex((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                          showShortLatex
                            ? 'bg-blue-50 dark:bg-cyan-500/15 text-blue-800 dark:text-cyan-300 border-blue-300 dark:border-cyan-500'
                            : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Sigma className="w-3.5 h-3.5" />
                        Insert LaTeX
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setRevealedIdeal((prev) => ({
                            ...prev,
                            [currentQuestion.id]: !prev[currentQuestion.id],
                          }))
                        }
                        className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline"
                      >
                        {revealedIdeal[currentQuestion.id]
                          ? 'Hide Model Answer'
                          : 'Show Model Answer'}
                      </button>
                    </div>

                    {revealedIdeal[currentQuestion.id] && (
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                        <p className="font-semibold text-slate-800 dark:text-slate-100">
                          Model Answer
                        </p>
                        <MathText text={currentQuestion.modelAnswer} className="leading-relaxed" />
                      </div>
                    )}
                  </form>
                )}

                {/* Immediate Feedback + Mastery Loop Drill */}
                {currentRecord && (
                  <div
                    className={`rounded-lg border p-4 space-y-3 ${
                      currentRecord.status === 'correct'
                        ? 'bg-emerald-50/60 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-700/60'
                        : currentRecord.status === 'partial'
                          ? 'bg-amber-50/60 dark:bg-amber-500/10 border-amber-200 dark:border-amber-700/60'
                          : 'bg-red-50/60 dark:bg-rose-500/10 border-red-200 dark:border-rose-700/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                      {currentRecord.status === 'correct' ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="w-4 h-4" />
                          Mastered
                        </span>
                      ) : currentRecord.status === 'partial' ? (
                        <span className="inline-flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                          <AlertCircle className="w-4 h-4" />
                          Partially Correct — Refine Until Mastered
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-red-800 dark:text-rose-300">
                          <XCircle className="w-4 h-4" />
                          Not Quite — Keep Drilling Until You Get It
                        </span>
                      )}
                    </div>

                    <MathText
                      text={currentRecord.feedback}
                      className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed"
                    />

                    {!currentRecord.isCorrect && (
                      <div className="pt-1 space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleLaunchFollowupCheck()}
                            disabled={activeFollowup?.loading}
                            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-bold hover:opacity-90 disabled:opacity-50"
                          >
                            {activeFollowup?.loading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                            Master This Concept Now (Fresh Check)
                          </button>

                          {currentQuestion.type === 'mcq' && (
                            <button
                              type="button"
                              onClick={() => {
                                setRetryingMcqId(currentQuestion.id);
                                setSelectedOption(null);
                              }}
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Retry This Question
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              onCoachMistake(currentQuestion.courseCode, currentQuestion.conceptFocus)
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-cyan-400 hover:underline px-1.5"
                          >
                            <Brain className="w-3.5 h-3.5" />
                            Ask Socratic Coach
                          </button>
                        </div>

                        {activeFollowup?.error && (
                          <p className="text-xs text-rose-700 dark:text-rose-300">
                            {activeFollowup.error}
                          </p>
                        )}

                        {activeFollowup?.followupQuestion && (
                          <div className="rounded-xl border border-cyan-500/40 bg-white dark:bg-slate-950 p-4 space-y-3">
                            <div className="space-y-1">
                              <p className="text-xs font-bold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
                                Concept Breakdown &amp; Fresh Mastery Verification
                              </p>
                              {activeFollowup.conceptBreakdown && (
                                <MathText
                                  text={activeFollowup.conceptBreakdown}
                                  className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
                                />
                              )}
                            </div>

                            <MathText
                              text={activeFollowup.followupQuestion.prompt}
                              className="text-sm font-semibold text-slate-900 dark:text-white"
                            />

                            <div className="space-y-2">
                              {activeFollowup.followupQuestion.options.map((opt, oIdx) => {
                                const picked = activeFollowup.chosenIndex === oIdx;
                                const isRight =
                                  oIdx === activeFollowup.followupQuestion?.correctOptionIndex;
                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    disabled={activeFollowup.passed}
                                    onClick={() => void handleAnswerFollowup(oIdx)}
                                    className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs sm:text-sm transition-colors flex items-center justify-between gap-2 ${
                                      picked && isRight
                                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-950 dark:text-emerald-100 font-semibold'
                                        : picked && !isRight
                                          ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/20 text-rose-950 dark:text-rose-100'
                                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-cyan-500'
                                    }`}
                                  >
                                    <span>
                                      <strong className="mr-2 font-mono">
                                        {OPTION_LETTERS[oIdx]}.
                                      </strong>
                                      <MathText text={opt} as="span" />
                                    </span>
                                    {picked && isRight && (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                    )}
                                    {picked && !isRight && (
                                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>

                            {typeof activeFollowup.chosenIndex === 'number' && !activeFollowup.passed && (
                              <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                                Hint: {activeFollowup.followupQuestion.explanation} Try picking the
                                best answer above to unlock mastery!
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer Pagination (with Mastery Loop routing) */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Previous
                </button>

                {masteryUntil100 && !allMastered && nextUnmasteredIndex !== null ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIndex(nextUnmasteredIndex)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg tabular-nums"
                  >
                    Next Concept to Master ({unmasteredIndices.length} left)
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : currentIndex < activeQuiz.questions.length - 1 && !masteryUntil100 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIndex((i) => i + 1)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                  >
                    Next Question
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleFinishQuiz()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                  >
                    {allMastered ? '100% Mastered · View Scorecard' : 'View Quiz Scorecard'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
