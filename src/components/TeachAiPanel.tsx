import { useRef, useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Volume2,
} from 'lucide-react';
import { useAccessibility } from './AccessibilityContext';
import type { AdaptiveDnaModality, Course, SmartNoteCard } from '../types';

interface TeachAiTurn {
  role: 'student' | 'ai';
  text: string;
  probe?: string;
}

interface TeachAiEvaluation {
  clarityScore: number;
  strengths: string[];
  knowledgeGaps: string[];
  misconceptions: string[];
  coveredSubtopics: string[];
  readyForMastery: boolean;
}

interface TeachAiPanelProps {
  courses: Course[];
  initialTopic?: string;
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onRecordDnaSignal?: (
    modality: AdaptiveDnaModality,
    topic: string,
    correct: boolean,
  ) => void;
}

export function TeachAiPanel({
  courses,
  initialTopic = '',
  onSaveSmartNote,
  onRecordDnaSignal,
}: TeachAiPanelProps) {
  const { speak, triggerVoiceInputForFocused } = useAccessibility();
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const [courseCode, setCourseCode] = useState(courses[0]?.code || 'AIL1001');
  const [topic, setTopic] = useState(initialTopic || 'Backpropagation & Gradient Descent');
  const [explanation, setExplanation] = useState('');
  const [turns, setTurns] = useState<TeachAiTurn[]>([]);
  const [evalState, setEvalState] = useState<TeachAiEvaluation | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleTeachTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || !explanation.trim()) return;

    const studentMsg: TeachAiTurn = { role: 'student', text: explanation.trim() };
    const nextHistory = [...turns, studentMsg];
    setTurns(nextHistory);
    setExplanation('');
    setLoading(true);
    setError(null);

    try {
      const resp = await fetch('/api/teach-ai/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseCode,
          topic: topic.trim(),
          studentExplanation: studentMsg.text,
          history: turns.map((t) => ({ role: t.role, text: t.text })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not evaluate explanation.');

      const aiMsg: TeachAiTurn = {
        role: 'ai',
        text: String(data.beginnerReply || ''),
        probe: String(data.nextProbeQuestion || ''),
      };
      setTurns([...nextHistory, aiMsg]);
      const score = Number(data.clarityScore || 65);
      setEvalState({
        clarityScore: score,
        strengths: Array.isArray(data.strengths) ? data.strengths : [],
        knowledgeGaps: Array.isArray(data.knowledgeGaps) ? data.knowledgeGaps : [],
        misconceptions: Array.isArray(data.misconceptions) ? data.misconceptions : [],
        coveredSubtopics: Array.isArray(data.coveredSubtopics) ? data.coveredSubtopics : [],
        readyForMastery: Boolean(data.readyForMastery),
      });
      onRecordDnaSignal?.('teach_ai', topic.trim(), score >= 75);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Teach AI turn failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSummaryNote = async () => {
    if (turns.length === 0) return;
    await onSaveSmartNote({
      title: `Feynman Lesson: ${topic}`,
      courseCode,
      cardType: 'note',
      colorTag: 'rose',
      pinned: false,
      taxonomyFolder: 'School',
      content: [
        `Clarity Score: ${evalState?.clarityScore ?? 0}%`,
        '',
        ...turns.map((t) => `${t.role === 'student' ? 'You' : 'Beginner AI'}: ${t.text}`),
        evalState?.knowledgeGaps.length
          ? `\nGaps Identified: ${evalState.knowledgeGaps.join('; ')}`
          : '',
      ].join('\n'),
      codeLanguage: '',
      codeSettings: { theme: 'dark', showLineNumbers: true, wordWrap: true, fontSize: 'sm' },
      checklistItems: [],
      keywords: ['teach-ai', 'feynman'],
      reminderAt: '',
      sourceLabel: 'Teach the AI (Feynman Mode)',
    });
    setSavedNotice('Saved teaching transcript to Smart Notes');
    setTimeout(() => setSavedNotice(null), 2500);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/85 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
              <GraduationCap className="w-4.5 h-4.5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Teach the AI (Feynman Mode)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Explain a concept to an AI beginner. It asks probing &ldquo;why&rdquo; questions and exposes missing steps.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {savedNotice && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                ✓ {savedNotice}
              </span>
            )}
            {turns.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleSaveSummaryNote}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Save Note
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTurns([]);
                    setEvalState(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </>
            )}
          </div>
        </div>

        {/* Topic & Course Setup */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <select
            aria-label="Select course for Teach the AI"
            value={courseCode}
            onChange={(e) => setCourseCode(e.target.value)}
            className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.code}>
                {c.code} · {c.title}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Concept you want to teach..."
            aria-label="Concept topic to teach the AI"
            className="sm:col-span-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Conversation Column */}
          <div className="lg:col-span-7 space-y-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-3.5 min-h-[220px] max-h-[360px] overflow-y-auto space-y-3">
              {turns.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1.5 py-6 text-center">
                  <p className="font-semibold text-slate-700 dark:text-slate-200">
                    Beginner AI is listening!
                  </p>
                  <p>
                    Start by explaining &ldquo;{topic}&rdquo; like I&apos;m brand new to {courseCode}. Use simple words or analogies.
                  </p>
                </div>
              ) : (
                turns.map((turn, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl text-xs space-y-1.5 ${
                      turn.role === 'student'
                        ? 'bg-blue-700 text-white ml-6'
                        : 'bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 mr-6'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono uppercase opacity-75">
                        {turn.role === 'student' ? 'You (Teacher)' : 'Beginner AI Student'}
                      </span>
                      {turn.role === 'ai' && (
                        <button
                          type="button"
                          onClick={() => void speak(`${turn.text} ${turn.probe || ''}`)}
                          aria-label="Read AI beginner reply aloud"
                          className="text-cyan-600 dark:text-cyan-400 hover:opacity-80"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="leading-relaxed">{turn.text}</p>
                    {turn.probe && (
                      <p className="font-semibold text-cyan-700 dark:text-cyan-300 pt-1 border-t border-slate-200 dark:border-slate-800">
                        Wait — quick question: {turn.probe}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleTeachTurn} className="space-y-2">
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  rows={2}
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="Teach it in plain English (or click Mic to speak your explanation)..."
                  aria-label="Your teaching explanation"
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 resize-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    inputRef.current?.focus();
                    triggerVoiceInputForFocused();
                  }}
                  aria-label="Voice dictate explanation"
                  className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Mic className="w-4 h-4" />
                </button>
                <button
                  type="submit"
                  disabled={loading || !explanation.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-45 shrink-0"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Teach</span>
                </button>
              </div>
              {error && (
                <p role="alert" className="text-xs text-rose-700 dark:text-rose-400 font-medium">
                  {error}
                </p>
              )}
            </form>
          </div>

          {/* Clarity & Knowledge Gap Inspector */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Explanation Clarity
              </span>
              <span className="text-xl font-extrabold text-cyan-700 dark:text-cyan-300 tabular-nums">
                {evalState ? `${evalState.clarityScore}%` : '—'}
              </span>
            </div>

            {evalState ? (
              <div className="space-y-3 text-xs">
                {evalState.readyForMastery && (
                  <p className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Teaching mastery threshold reached!
                  </p>
                )}

                {evalState.strengths.length > 0 && (
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">What You Nailed</p>
                    <ul className="list-disc pl-4 text-slate-600 dark:text-slate-300 space-y-0.5 mt-1">
                      {evalState.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {evalState.knowledgeGaps.length > 0 && (
                  <div>
                    <p className="font-semibold text-amber-800 dark:text-amber-300">
                      Gaps to Clarify Next
                    </p>
                    <ul className="list-disc pl-4 text-slate-700 dark:text-slate-300 space-y-0.5 mt-1">
                      {evalState.knowledgeGaps.map((g, i) => (
                        <li key={i}>{g}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {evalState.misconceptions.length > 0 && (
                  <div>
                    <p className="font-semibold text-rose-700 dark:text-rose-400">
                      Misconceptions Caught
                    </p>
                    <ul className="list-disc pl-4 text-slate-700 dark:text-slate-300 space-y-0.5 mt-1">
                      {evalState.misconceptions.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Submit your first explanation on the left to see your live clarity score, strengths, and exact missing links.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
