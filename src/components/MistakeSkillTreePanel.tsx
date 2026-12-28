import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Flame,
  GitBranch,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { MathText } from './MathText';
import type {
  Course,
  InteractiveQuiz,
  MistakeSourceMode,
  MistakeVaultItem,
  ModuleGuide,
  StudyRoadmap,
  StudySetRecord,
} from '../types';

interface MistakeSkillTreePanelProps {
  courses: Course[];
  mistakes: MistakeVaultItem[];
  quizzes: InteractiveQuiz[];
  studySets: StudySetRecord[];
  studyRoadmaps: StudyRoadmap[];
  modules: ModuleGuide[];
  onRecordMistake: (mistake: {
    courseCode: string;
    topic: string;
    prompt: string;
    userWrongAnswer: string;
    correctAnswer: string;
    reflectionNote?: string;
    sourceMode: MistakeSourceMode;
  }) => Promise<void> | void;
  onUpdateMistake: (
    mistakeId: string,
    updates: { reflectionNote?: string; mastered?: boolean },
  ) => Promise<void>;
  onDeleteMistake: (mistakeId: string) => Promise<void>;
  onCoachTopic: (courseCode: string, topicFocus: string) => void;
  onLaunchBossRush: () => void;
  onLogStudyActivity: (source: 'tutor', label: string, xp: number) => void;
}

interface SkillTreeNode {
  id: string;
  courseCode: string;
  topic: string;
  weakCount: number;
  masteredCount: number;
  status: 'needs_review' | 'in_progress' | 'mastered';
}

export function MistakeSkillTreePanel({
  courses,
  mistakes,
  quizzes,
  studySets,
  studyRoadmaps,
  modules,
  onRecordMistake,
  onUpdateMistake,
  onDeleteMistake,
  onCoachTopic,
  onLaunchBossRush,
  onLogStudyActivity,
}: MistakeSkillTreePanelProps) {
  const [selectedCourse, setSelectedCourse] = useState('ALL');
  const [selectedTopicFilter, setSelectedTopicFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'active' | 'mastered' | 'all'>('active');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // Manual Cuotiben entry state
  const [newCourseCode, setNewCourseCode] = useState(courses[0]?.code || 'AIL1001');
  const [newTopic, setNewTopic] = useState('');
  const [newPrompt, setNewPrompt] = useState('');
  const [newWrong, setNewWrong] = useState('');
  const [newCorrect, setNewCorrect] = useState('');
  const [newReflection, setNewReflection] = useState('');

  // Build Skill Tree Nodes from workspace topics + mistake vault status
  const skillNodes = useMemo<SkillTreeNode[]>(() => {
    const map = new Map<string, SkillTreeNode>();

    const ensureNode = (courseCode: string, topic: string) => {
      const cleanCourse = (courseCode || 'GENERAL').toUpperCase();
      const cleanTopic = (topic || 'Core Concept').trim();
      const key = `${cleanCourse}::${cleanTopic.toLowerCase()}`;
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          courseCode: cleanCourse,
          topic: cleanTopic,
          weakCount: 0,
          masteredCount: 0,
          status: 'in_progress',
        });
      }
      return map.get(key)!;
    };

    for (const rm of studyRoadmaps) {
      for (const st of rm.stages || []) {
        const node = ensureNode(rm.courseCode, st.title);
        if (st.completed) node.masteredCount += 1;
      }
    }
    for (const set of studySets) {
      const node = ensureNode(set.courseCode, set.title);
      const reviewed = (set.cards || []).filter((c) => c.repetitions > 0).length;
      if (reviewed >= 3) node.masteredCount += 1;
    }
    for (const q of quizzes) {
      const node = ensureNode(q.courseCode, q.topicFocus || q.title);
      if (q.completed && q.totalQuestions > 0 && q.score / q.totalQuestions >= 0.8) {
        node.masteredCount += 1;
      }
    }
    for (const mod of modules.slice(0, 8)) {
      ensureNode(mod.courseCode, mod.moduleTopic || mod.title);
    }

    for (const m of mistakes) {
      const node = ensureNode(m.courseCode, m.topic);
      if (m.mastered) {
        node.masteredCount += 1;
      } else {
        node.weakCount += m.mistakeCount;
      }
    }

    const nodes = Array.from(map.values()).map((n) => {
      let status: SkillTreeNode['status'] = 'in_progress';
      if (n.weakCount > 0) status = 'needs_review';
      else if (n.masteredCount > 0) status = 'mastered';
      return { ...n, status };
    });

    return nodes
      .filter((n) => selectedCourse === 'ALL' || n.courseCode === selectedCourse.toUpperCase())
      .sort((a, b) => {
        if (b.weakCount !== a.weakCount) return b.weakCount - a.weakCount;
        if (a.status !== b.status) return a.status === 'mastered' ? -1 : 1;
        return a.topic.localeCompare(b.topic);
      })
      .slice(0, 18);
  }, [mistakes, studyRoadmaps, studySets, quizzes, modules, selectedCourse]);

  const unmasteredCount = mistakes.filter((m) => !m.mastered).length;
  const masteredMistakesCount = mistakes.filter((m) => m.mastered).length;
  const masteredNodesCount = skillNodes.filter((n) => n.status === 'mastered').length;
  const skillHealthPct =
    skillNodes.length > 0
      ? Math.round(
          ((skillNodes.length - skillNodes.filter((n) => n.status === 'needs_review').length) /
            skillNodes.length) *
            100,
        )
      : 100;

  const filteredMistakes = useMemo(() => {
    return mistakes.filter((m) => {
      if (selectedCourse !== 'ALL' && m.courseCode.toUpperCase() !== selectedCourse.toUpperCase()) {
        return false;
      }
      if (statusFilter === 'active' && m.mastered) return false;
      if (statusFilter === 'mastered' && !m.mastered) return false;
      if (
        selectedTopicFilter &&
        m.topic.toLowerCase() !== selectedTopicFilter.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [mistakes, selectedCourse, statusFilter, selectedTopicFilter]);

  const handleSaveReflection = async (item: MistakeVaultItem) => {
    const draft = noteDrafts[item.id] ?? item.reflectionNote;
    setSavingId(item.id);
    try {
      await onUpdateMistake(item.id, { reflectionNote: draft });
      onLogStudyActivity('tutor', `Recorded Hansei reflection: ${item.topic}`, 15);
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleMastered = async (item: MistakeVaultItem) => {
    const nextMastered = !item.mastered;
    setSavingId(item.id);
    try {
      await onUpdateMistake(item.id, { mastered: nextMastered });
      if (nextMastered) {
        onLogStudyActivity('tutor', `Mastered mistake vault trap: ${item.topic}`, 25);
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleCreateManualMistake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopic.trim() || !newPrompt.trim() || !newCorrect.trim()) return;
    await onRecordMistake({
      courseCode: newCourseCode || 'GENERAL',
      topic: newTopic.trim(),
      prompt: newPrompt.trim(),
      userWrongAnswer: newWrong.trim() || 'Missed concept check',
      correctAnswer: newCorrect.trim(),
      reflectionNote: newReflection.trim(),
      sourceMode: 'coach',
    });
    setNewTopic('');
    setNewPrompt('');
    setNewWrong('');
    setNewCorrect('');
    setNewReflection('');
    setShowAddForm(false);
    onLogStudyActivity('tutor', 'Logged trap to Cuòtíběn Mistake Vault', 15);
  };

  return (
    <div className="space-y-6">
      {/* Header & Top Metrics Strip */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <GitBranch className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Visual Skill Tree &amp; Cuòtíběn (錯題本) Mistake Vault
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
              Missed quiz answers, coding bug traps, and Boss Rush misses automatically land here
              so you can diagnose the root cause and turn weak nodes green.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onLaunchBossRush}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors"
            >
              <Flame className="w-4 h-4" />
              Drill Traps in 60s Boss Rush
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              <Plus className="w-4 h-4" />
              {showAddForm ? 'Close Form' : 'Log Mistake Manually'}
            </button>
          </div>
        </div>

        {/* 4 Tabular Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Active Traps to Fix
            </span>
            <p className="text-2xl font-extrabold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
              {unmasteredCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Traps Mastered
            </span>
            <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
              {masteredMistakesCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Skill Tree Mastered Nodes
            </span>
            <p className="text-2xl font-extrabold text-cyan-700 dark:text-cyan-300 tabular-nums mt-0.5">
              {masteredNodesCount}/{skillNodes.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Topic Health Score
            </span>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {skillHealthPct}%
            </p>
          </div>
        </div>
      </div>

      {/* Optional Manual Entry Form */}
      {showAddForm && (
        <form
          onSubmit={(e) => void handleCreateManualMistake(e)}
          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Add Entry to Mistake Vault (Cuòtíběn)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              aria-label="Course code"
              value={newCourseCode}
              onChange={(e) => setNewCourseCode(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="GENERAL">GENERAL</option>
              {courses.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code} · {c.title}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Topic (e.g. Bayes Theorem, Python Slicing)"
              className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <textarea
            required
            rows={2}
            value={newPrompt}
            onChange={(e) => setNewPrompt(e.target.value)}
            placeholder="Question or problem statement you missed..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newWrong}
              onChange={(e) => setNewWrong(e.target.value)}
              placeholder="What I answered / assumed..."
              className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              required
              value={newCorrect}
              onChange={(e) => setNewCorrect(e.target.value)}
              placeholder="Correct answer / rule..."
              className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <input
            type="text"
            value={newReflection}
            onChange={(e) => setNewReflection(e.target.value)}
            placeholder="Hansei root-cause note: WHY did that trap happen?"
            className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold"
            >
              Save to Mistake Vault
            </button>
          </div>
        </form>
      )}

      {/* Visual Skill Tree Constellation Map */}
      <section
        aria-label="Interactive Topic Skill Tree"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              Course Skill Constellation
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Click any skill node to filter its mistake traps or launch targeted Socratic coaching.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter skill tree by course"
              value={selectedCourse}
              onChange={(e) => {
                setSelectedCourse(e.target.value);
                setSelectedTopicFilter(null);
              }}
              className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code} · {c.title}
                </option>
              ))}
            </select>
            {selectedTopicFilter && (
              <button
                type="button"
                onClick={() => setSelectedTopicFilter(null)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold"
              >
                Clear Topic Filter
              </button>
            )}
          </div>
        </div>

        {skillNodes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Generate a Roadmap, Study Set, or Quiz to grow your Skill Tree automatically.
          </div>
        ) : (
          <div className="relative">
            {/* Subtle structural connector SVG backdrop */}
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full opacity-25 hidden sm:block"
              preserveAspectRatio="none"
              viewBox="0 0 800 220"
            >
              <path
                d="M 40 55 Q 220 15 400 75 T 760 55"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeDasharray="6 6"
                className="text-cyan-600 dark:text-cyan-400"
              />
              <path
                d="M 80 165 Q 300 110 520 165 T 760 150"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeDasharray="6 6"
                className="text-indigo-500 dark:text-indigo-400"
              />
            </svg>

            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {skillNodes.map((node) => {
                const isSelected =
                  selectedTopicFilter?.toLowerCase() === node.topic.toLowerCase();
                const styleMap = {
                  needs_review:
                    'border-amber-400/70 dark:border-amber-500/60 bg-amber-50/90 dark:bg-amber-950/35 text-slate-900 dark:text-amber-50',
                  mastered:
                    'border-emerald-400/70 dark:border-emerald-500/60 bg-emerald-50/90 dark:bg-emerald-950/35 text-slate-900 dark:text-emerald-50',
                  in_progress:
                    'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 text-slate-900 dark:text-slate-100',
                }[node.status];

                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() =>
                      setSelectedTopicFilter((prev) =>
                        prev?.toLowerCase() === node.topic.toLowerCase() ? null : node.topic,
                      )
                    }
                    className={`text-left rounded-xl border p-3.5 transition-all hover:shadow-md flex flex-col justify-between gap-2 min-h-[92px] ${styleMap} ${
                      isSelected ? 'ring-2 ring-cyan-500' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                      <span className="text-cyan-700 dark:text-cyan-300">{node.courseCode}</span>
                      <span className="inline-flex items-center gap-1">
                        {node.status === 'needs_review' && (
                          <>
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span className="text-amber-800 dark:text-amber-300">
                              Needs Review ({node.weakCount})
                            </span>
                          </>
                        )}
                        {node.status === 'mastered' && (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-emerald-800 dark:text-emerald-300">Mastered</span>
                          </>
                        )}
                        {node.status === 'in_progress' && (
                          <>
                            <Zap className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400" />
                            <span className="text-slate-600 dark:text-slate-300">In Progress</span>
                          </>
                        )}
                      </span>
                    </div>
                    <p className="text-sm font-bold leading-snug line-clamp-2">{node.topic}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Mistake Vault Entries List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {(['active', 'mastered', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  statusFilter === tab
                    ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab === 'active'
                  ? `Active Traps (${unmasteredCount})`
                  : tab === 'mastered'
                    ? `Mastered (${masteredMistakesCount})`
                    : `All Logged (${mistakes.length})`}
              </button>
            ))}
          </div>
          {selectedTopicFilter && (
            <span className="text-xs font-medium text-cyan-700 dark:text-cyan-300">
              Filtered by node: {selectedTopicFilter}
            </span>
          )}
        </div>

        {filteredMistakes.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {statusFilter === 'active'
                ? 'No active mistake traps right now!'
                : 'No entries match this filter yet.'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Whenever you miss a question in Interactive Quizzes, Study Shorts, or 60s Boss Rush, it
              appears here automatically with root-cause tracking.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredMistakes.map((item) => {
              const draft = noteDrafts[item.id] ?? item.reflectionNote;
              return (
                <article
                  key={item.id}
                  className={`rounded-2xl border p-4 space-y-3 bg-white dark:bg-slate-900/95 ${
                    item.mastered
                      ? 'border-emerald-300 dark:border-emerald-700/60'
                      : 'border-amber-300 dark:border-amber-700/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                        {item.courseCode} · {item.topic} · Missed {item.mistakeCount}x ·{' '}
                        {item.sourceMode.replace('_', ' ')}
                      </p>
                      <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 leading-snug">
                        <MathText text={item.prompt} />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void onDeleteMistake(item.id)}
                      aria-label={`Delete mistake on ${item.topic}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/60 p-2.5">
                      <span className="font-bold text-rose-800 dark:text-rose-300 block mb-0.5">
                        Previous Trap Answer
                      </span>
                      <p className="text-slate-700 dark:text-rose-100 break-words">
                        {item.userWrongAnswer || 'Skipped / incomplete'}
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900/60 p-2.5">
                      <span className="font-bold text-emerald-800 dark:text-emerald-300 block mb-0.5">
                        Verified Fix / Concept
                      </span>
                      <div className="text-slate-800 dark:text-emerald-100 break-words">
                        <MathText text={item.correctAnswer} />
                      </div>
                    </div>
                  </div>

                  {/* Hansei Reflection Box */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`hansei_${item.id}`}
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Hansei (反省) Root-Cause Note — why won&apos;t I fall for this again?
                    </label>
                    <div className="flex gap-2">
                      <input
                        id={`hansei_${item.id}`}
                        type="text"
                        value={draft}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="e.g. Check HAVING vs WHERE when using COUNT(*)"
                        className="flex-1 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        disabled={savingId === item.id}
                        onClick={() => void handleSaveReflection(item)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90 disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => onCoachTopic(item.courseCode, item.topic)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/60"
                    >
                      <Brain className="w-3.5 h-3.5" />
                      Fix with Coach
                    </button>

                    <button
                      type="button"
                      disabled={savingId === item.id}
                      onClick={() => void handleToggleMastered(item)}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                        item.mastered
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {item.mastered ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          Re-open Trap
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Mastered (+25 XP)
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
