import { useState } from 'react';
import {
  AlarmClock,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  AdaptiveDnaModality,
  Course,
  EmergencyExamBlock,
  EmergencyExamPlan,
  MistakeVaultItem,
} from '../types';

interface EmergencyExamPanelProps {
  courses: Course[];
  mistakes: MistakeVaultItem[];
  savedPlans: EmergencyExamPlan[];
  onSavePlan: (plan: Omit<EmergencyExamPlan, 'id' | 'createdAt'>) => Promise<string>;
  onDeletePlan: (planId: string) => Promise<void>;
  onLaunchActionMode: (mode: EmergencyExamBlock['actionMode'], courseCode: string, topic: string) => void;
  onRecordDnaSignal?: (
    modality: AdaptiveDnaModality,
    topic: string,
    correct: boolean,
  ) => void;
}

export function EmergencyExamPanel({
  courses,
  mistakes,
  savedPlans,
  onSavePlan,
  onDeletePlan,
  onLaunchActionMode,
  onRecordDnaSignal,
}: EmergencyExamPanelProps) {
  const [courseCode, setCourseCode] = useState(courses[0]?.code || 'AIL1001');
  const [examTitle, setExamTitle] = useState('Midterm Exam');
  const [hoursRemaining, setHoursRemaining] = useState(6);
  const [topics, setTopics] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activePlanId, setActivePlanId] = useState<string>(savedPlans[0]?.id || '');
  const [drillAnswers, setDrillAnswers] = useState<Record<number, number>>({});

  const activePlan =
    savedPlans.find((p) => p.id === activePlanId) || savedPlans[0] || null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setError(null);
    setDrillAnswers({});
    try {
      const weakAreas = mistakes
        .filter((m) => !m.mastered && (m.courseCode === courseCode || !courseCode))
        .slice(0, 12)
        .map((m) => `${m.topic}: missed "${m.prompt}"`);

      const resp = await fetch('/api/exam/emergency-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hoursRemaining,
          courseCode,
          examTitle: examTitle.trim() || 'Upcoming Exam',
          topics: topics.trim(),
          weakAreas,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not generate emergency plan.');

      const newId = await onSavePlan({
        courseCode: data.courseCode,
        examTitle: data.examTitle,
        hoursRemaining: data.hoursRemaining,
        strategyHeadline: data.strategyHeadline,
        triageSummary: data.triageSummary,
        blocks: data.blocks,
        cheatSheetPoints: data.cheatSheetPoints,
        survivalQuestions: data.survivalQuestions,
      });
      setActivePlanId(newId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Emergency plan generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/85 p-4 sm:p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <AlarmClock className="w-4.5 h-4.5" />
          </span>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Emergency Exam Mode
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enter your hours remaining. Prioritizes Mistake Vault weak spots, high-yield formulas, and survival drills.
            </p>
          </div>
        </div>

        <form onSubmit={handleGenerate} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Course
            </label>
            <select
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code} · {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Exam Name
            </label>
            <input
              type="text"
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Hours Left
            </label>
            <select
              value={hoursRemaining}
              onChange={(e) => setHoursRemaining(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
            >
              {[1, 2, 4, 6, 12, 24, 48].map((h) => (
                <option key={h} value={h}>
                  {h} hours
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 flex gap-2">
            <input
              type="text"
              value={topics}
              onChange={(e) => setTopics(e.target.value)}
              placeholder="Exam topics (optional)..."
              aria-label="Exam topics"
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 shrink-0"
            >
              {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
              <span>{generating ? 'Triaging...' : 'Build Plan'}</span>
            </button>
          </div>
        </form>

        {error && (
          <p role="alert" className="text-xs text-rose-700 dark:text-rose-400 font-medium">
            {error}
          </p>
        )}

        {/* Saved Plans Selector */}
        {savedPlans.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {savedPlans.map((p) => (
              <div key={p.id} className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setActivePlanId(p.id);
                    setDrillAnswers({});
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                    activePlan?.id === p.id
                      ? 'bg-slate-900 dark:bg-amber-500/20 text-white dark:text-amber-200 border-slate-900 dark:border-amber-400/60'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {p.courseCode} · {p.examTitle} ({p.hoursRemaining}h)
                </button>
                <button
                  type="button"
                  onClick={() => void onDeletePlan(p.id)}
                  aria-label={`Delete plan ${p.examTitle}`}
                  className="p-1 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {activePlan && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="lg:col-span-7 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {activePlan.strategyHeadline}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {activePlan.triageSummary}
                </p>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {activePlan.blocks.map((block, i) => (
                  <div key={i} className="p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {block.step}. {block.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {block.priority} · {block.minutes} min · {block.focusReason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchActionMode(block.actionMode, activePlan.courseCode, block.title)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-slate-800 text-white hover:opacity-90 shrink-0"
                    >
                      Start <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>

              {activePlan.cheatSheetPoints.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Rapid High-Yield Cheat Sheet
                  </p>
                  <ul className="list-disc pl-4 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                    {activePlan.cheatSheetPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 space-y-3">
              <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                High-Yield Survival Drills
              </p>
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {activePlan.survivalQuestions.map((q, qIdx) => {
                  const picked = drillAnswers[qIdx];
                  const answered = typeof picked === 'number';
                  return (
                    <div
                      key={qIdx}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                    >
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {qIdx + 1}. {q.prompt}
                      </p>
                      <div className="space-y-1">
                        {q.options.map((opt, oIdx) => (
                          <button
                            key={oIdx}
                            type="button"
                            onClick={() => {
                              setDrillAnswers((prev) => ({ ...prev, [qIdx]: oIdx }));
                              onRecordDnaSignal?.(
                                'socratic_ai',
                                `${activePlan.courseCode} Exam Drill`,
                                oIdx === q.correctOptionIndex,
                              );
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-colors ${
                              !answered
                                ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200'
                                : oIdx === q.correctOptionIndex
                                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 font-semibold'
                                  : picked === oIdx
                                    ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/15 text-rose-900 dark:text-rose-200'
                                    : 'border-slate-200 dark:border-slate-800 text-slate-400'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      {answered && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          Why it appears on exams: {q.whyItShowsUpOnExams}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
