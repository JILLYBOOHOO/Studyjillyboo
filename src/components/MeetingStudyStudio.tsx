import { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  GitBranch,
  HelpCircle,
  Layers,
  Lightbulb,
  Loader2,
  MessageCircleQuestion,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Target,
  Volume2,
  Wand2,
} from 'lucide-react';
import { useAccessibility } from './AccessibilityContext';
import { MathText } from './MathText';
import type {
  MeetingActionItem,
  MeetingConceptCard,
  MeetingMasteryQuestion,
  MeetingQaPair,
  MeetingStudyPoster,
  MindMapData,
  StudioFlashcard,
} from '../types';

export interface MeetingStudyStudioProps {
  title: string;
  courseCode: string;
  teacherName: string;
  meetingContext: string;
  mindMap: MindMapData | null;
  studyPoster: MeetingStudyPoster | null;
  flashcards: StudioFlashcard[];
  keyConcepts: MeetingConceptCard[];
  classQa: MeetingQaPair[];
  actionItems?: MeetingActionItem[];
  clarifiedTakeaways?: string[];
  loadingBridge?: boolean;
  isLiveMode?: boolean;
  onRefreshBridge?: () => void;
  onSaveFlashcard: (card: StudioFlashcard) => Promise<void>;
  onSaveAllFlashcards: (cards: StudioFlashcard[]) => Promise<void>;
  onSaveCodeNote: (title: string, code: string, language: string, summary: string) => Promise<void>;
}

type StudioTab = 'mindmap' | 'poster' | 'flashcards' | 'mastery';
type ExplainMode = 'simpler' | 'analogy' | 'python_walkthrough' | 'math_step_by_step' | 'custom';

interface ExplainTurn {
  id: string;
  question: string;
  mode: ExplainMode;
  explanation: string;
  visualSteps: string[];
  codeOrFormula: string;
  checkQuestion: string;
  checkHint: string;
}

interface MasteryFeedback {
  mastered: boolean;
  feedback: string;
  coachingStep: string;
  retryQuestion: MeetingMasteryQuestion | null;
}

const BRANCH_STYLES = [
  'border-cyan-400/50 bg-cyan-500/8 dark:bg-cyan-500/10',
  'border-amber-400/50 bg-amber-500/8 dark:bg-amber-500/10',
  'border-emerald-400/50 bg-emerald-500/8 dark:bg-emerald-500/10',
  'border-violet-400/50 bg-violet-500/8 dark:bg-violet-500/10',
  'border-rose-400/50 bg-rose-500/8 dark:bg-rose-500/10',
];

const BRANCH_BADGES = [
  'bg-cyan-500/20 text-cyan-800 dark:text-cyan-200',
  'bg-amber-500/20 text-amber-800 dark:text-amber-200',
  'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200',
  'bg-violet-500/20 text-violet-800 dark:text-violet-200',
  'bg-rose-500/20 text-rose-800 dark:text-rose-200',
];

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPrintablePosterHtml(
  poster: MeetingStudyPoster,
  teacherName: string,
  courseCode: string,
  title: string,
): string {
  const pillarsHtml = (poster.pillars || [])
    .map(
      (p, i) => `
      <div class="pillar">
        <div class="pillar-num">0${i + 1}</div>
        <h3>${escapeHtml(p.title)}</h3>
        <p>${escapeHtml(p.summary)}</p>
        ${p.keyFormulaOrCode ? `<pre class="code">${escapeHtml(p.keyFormulaOrCode)}</pre>` : ''}
      </div>`,
    )
    .join('');

  const hooksHtml = (poster.memoryHooks || [])
    .map(
      (h) => `
      <div class="hook">
        <strong>${escapeHtml(h.term)}</strong>
        <span>${escapeHtml(h.hook)}</span>
      </div>`,
    )
    .join('');

  const stepsHtml = (poster.workedExample?.steps || [])
    .map((s, idx) => `<li><span>Step ${idx + 1}:</span> ${escapeHtml(s)}</li>`)
    .join('');

  const hwHtml = (poster.homeworkSpotlight || [])
    .map((hw) => `<li>${escapeHtml(hw)}</li>`)
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(poster.headline || title)} — Study Poster</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; }
    .sheet { max-width: 980px; margin: 0 auto; background: #111827; border: 2px solid #f59e0b; border-radius: 20px; padding: 32px; }
    .meta { display: flex; justify-content: space-between; align-items: center; gap: 12px; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #38bdf8; font-weight: 700; }
    h1 { margin: 12px 0 6px; font-size: 32px; line-height: 1.15; color: #ffffff; }
    .tagline { margin: 0 0 20px; font-size: 15px; color: #cbd5e1; }
    .big-idea { background: linear-gradient(135deg, rgba(6,182,212,0.18), rgba(245,158,11,0.16)); border: 1px solid rgba(56,189,248,0.45); border-radius: 14px; padding: 18px; margin-bottom: 22px; }
    .big-idea-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #fbbf24; font-weight: 800; margin-bottom: 6px; }
    .big-idea p { margin: 0; font-size: 16px; line-height: 1.5; color: #f8fafc; }
    .pillars { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; margin-bottom: 22px; }
    .pillar { background: #1e293b; border: 1px solid #334155; border-radius: 14px; padding: 16px; }
    .pillar-num { font-family: ui-monospace, monospace; font-size: 11px; color: #fbbf24; font-weight: 700; margin-bottom: 4px; }
    .pillar h3 { margin: 0 0 6px; font-size: 16px; color: #ffffff; }
    .pillar p { margin: 0 0 10px; font-size: 13px; line-height: 1.5; color: #cbd5e1; }
    .code { margin: 0; padding: 10px; border-radius: 8px; background: #020617; color: #7dd3fc; font-family: ui-monospace, Menlo, monospace; font-size: 12px; white-space: pre-wrap; overflow-x: auto; }
    .two-col { display: grid; grid-template-columns: 1.3fr 1fr; gap: 16px; margin-bottom: 18px; }
    @media (max-width: 720px) { .two-col { grid-template-columns: 1fr; } }
    .box { background: #1e293b; border: 1px solid #334155; border-radius: 14px; padding: 18px; }
    .box h2 { margin: 0 0 10px; font-size: 15px; text-transform: uppercase; letter-spacing: 0.06em; color: #38bdf8; }
    .steps { margin: 0 0 12px; padding-left: 18px; font-size: 13px; line-height: 1.6; color: #e2e8f0; }
    .steps li span { color: #fbbf24; font-weight: 700; }
    .hooks { display: flex; flex-direction: column; gap: 10px; }
    .hook { background: #0f172a; border-left: 3px solid #10b981; padding: 10px 12px; border-radius: 8px; font-size: 13px; }
    .hook strong { display: block; color: #34d399; margin-bottom: 2px; }
    .hw { background: rgba(245,158,11,0.12); border: 1px solid rgba(245,158,11,0.4); border-radius: 14px; padding: 16px; }
    .hw h2 { margin: 0 0 8px; font-size: 14px; text-transform: uppercase; color: #fbbf24; }
    .hw ul { margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.55; color: #fef3c7; }
    @media print { body { background: #ffffff; color: #0f172a; padding: 0; } .sheet { border-color: #0f172a; background: #ffffff; color: #0f172a; } h1, .pillar h3, .big-idea p { color: #0f172a; } .pillar, .box, .hook { background: #f8fafc; border-color: #cbd5e1; color: #0f172a; } .pillar p, .tagline, .steps { color: #334155; } .hw ul { color: #78350f; } }
  </style>
</head>
<body>
  <article class="sheet">
    <div class="meta">
      <span>${escapeHtml(poster.courseLabel || courseCode || 'CLASSROOM BRIDGE')}</span>
      <span>Teacher: ${escapeHtml(teacherName || 'Instructor')} · Visual Study Poster</span>
    </div>
    <h1>${escapeHtml(poster.headline || title)}</h1>
    <p class="tagline">${escapeHtml(poster.tagline || '')}</p>
    <section class="big-idea">
      <div class="big-idea-label">The Big Idea</div>
      <p>${escapeHtml(poster.bigIdea || '')}</p>
    </section>
    <section class="pillars">${pillarsHtml}</section>
    <div class="two-col">
      <section class="box">
        <h2>Worked Example: ${escapeHtml(poster.workedExample?.title || 'Step-by-Step')}</h2>
        <ol class="steps">${stepsHtml}</ol>
        ${poster.workedExample?.codeOrMath ? `<pre class="code">${escapeHtml(poster.workedExample.codeOrMath)}</pre>` : ''}
      </section>
      <section class="box">
        <h2>Visual Memory Hooks</h2>
        <div class="hooks">${hooksHtml || '<p style="font-size:13px;color:#94a3b8;">Review the core pillars above.</p>'}</div>
      </section>
    </div>
    ${
      hwHtml
        ? `<section class="hw"><h2>Homework &amp; Next-Class Spotlight</h2><ul>${hwHtml}</ul></section>`
        : ''
    }
  </article>
</body>
</html>`;
}

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function MeetingStudyStudio({
  title,
  courseCode,
  teacherName,
  meetingContext,
  mindMap,
  studyPoster,
  flashcards,
  keyConcepts,
  classQa,
  actionItems = [],
  clarifiedTakeaways = [],
  loadingBridge = false,
  isLiveMode = false,
  onRefreshBridge,
  onSaveFlashcard,
  onSaveAllFlashcards,
  onSaveCodeNote,
}: MeetingStudyStudioProps) {
  const { speak: speakText } = useAccessibility();

  const [activeTab, setActiveTab] = useState<StudioTab>('mindmap');
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [shownHintIds, setShownHintIds] = useState<Record<string, boolean>>({});
  const [savedCardIds, setSavedCardIds] = useState<Record<string, boolean>>({});
  const [savingAllCards, setSavingAllCards] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [studioNotice, setStudioNotice] = useState<string | null>(null);

  // --- Explain Further Tutor State ---
  const [explainInput, setExplainInput] = useState('');
  const [explainMode, setExplainMode] = useState<ExplainMode>('simpler');
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [explainTurns, setExplainTurns] = useState<ExplainTurn[]>([]);
  const [revealedCheckHints, setRevealedCheckHints] = useState<Record<string, boolean>>({});

  // --- "Quiz Me Until I Get It Correct" Mastery Drill State ---
  const [drillQuestions, setDrillQuestions] = useState<MeetingMasteryQuestion[]>([]);
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillError, setDrillError] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [masteredIndices, setMasteredIndices] = useState<Record<number, boolean>>({});
  const [attemptCounts, setAttemptCounts] = useState<Record<number, number>>({});
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [answerMode, setAnswerMode] = useState<'mcq' | 'typed'>('mcq');
  const [showDrillHint, setShowDrillHint] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<MasteryFeedback | null>(null);

  const masteredCount = useMemo(
    () => Object.values(masteredIndices).filter(Boolean).length,
    [masteredIndices],
  );
  const activeQuestion = drillQuestions[currentIdx] || null;
  const allMastered = drillQuestions.length > 0 && masteredCount >= drillQuestions.length;

  const quickConceptTopics = useMemo(() => {
    const out: string[] = [];
    for (const c of keyConcepts) {
      if (c.term && !out.includes(c.term)) out.push(c.term);
    }
    for (const b of mindMap?.branches || []) {
      if (b.title && !out.includes(b.title)) out.push(b.title);
    }
    return out.slice(0, 6);
  }, [keyConcepts, mindMap]);

  const handleCopyText = async (id: string, text: string) => {
    await navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const handleSaveOneFlashcard = async (card: StudioFlashcard) => {
    await onSaveFlashcard(card);
    setSavedCardIds((prev) => ({ ...prev, [card.id]: true }));
    setStudioNotice(`Saved flashcard "${card.front.slice(0, 48)}" to your Smart Notebook.`);
  };

  const handleSaveAllCards = async () => {
    if (flashcards.length === 0) return;
    setSavingAllCards(true);
    try {
      await onSaveAllFlashcards(flashcards);
      const next: Record<string, boolean> = {};
      for (const c of flashcards) next[c.id] = true;
      setSavedCardIds((prev) => ({ ...prev, ...next }));
      setStudioNotice(`Saved all ${flashcards.length} flashcards to your Smart Notebook!`);
    } finally {
      setSavingAllCards(false);
    }
  };

  const handleAskExplainFurther = async (conceptOverride?: string, modeOverride?: ExplainMode) => {
    const query = (conceptOverride ?? explainInput).trim();
    const chosenMode = modeOverride ?? explainMode;
    if (!query) return;

    setExplainLoading(true);
    setExplainError(null);
    if (conceptOverride) {
      setActiveTab('mastery');
      setExplainInput(conceptOverride);
    }
    if (modeOverride) {
      setExplainMode(modeOverride);
    }

    try {
      const historyPayload = explainTurns.slice(-4).flatMap((t) => [
        { role: 'student', text: t.question },
        { role: 'tutor', text: t.explanation },
      ]);

      const resp = await fetch('/api/meetings/explain-further', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conceptOrQuestion: query,
          mode: chosenMode,
          courseCode: courseCode || 'GENERAL',
          teacherName: teacherName || 'the teacher',
          meetingContext: meetingContext || title,
          history: historyPayload,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not generate deeper explanation.');

      const turn: ExplainTurn = {
        id: `exp_${Date.now()}`,
        question: query,
        mode: chosenMode,
        explanation: data.explanation || '',
        visualSteps: Array.isArray(data.visualSteps) ? data.visualSteps : [],
        codeOrFormula: data.codeOrFormula || '',
        checkQuestion: data.checkQuestion || '',
        checkHint: data.checkHint || '',
      };
      setExplainTurns((prev) => [turn, ...prev]);
      if (!conceptOverride) setExplainInput('');
    } catch (err) {
      setExplainError(err instanceof Error ? err.message : 'Explain Further failed.');
    } finally {
      setExplainLoading(false);
    }
  };

  const handleGenerateMasteryDrill = async () => {
    setDrillLoading(true);
    setDrillError(null);
    setLastFeedback(null);
    setSelectedOption(null);
    setTypedAnswer('');
    setShowDrillHint(false);
    try {
      const resp = await fetch('/api/meetings/mastery-drill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          courseCode: courseCode || 'GENERAL',
          meetingContext:
            meetingContext ||
            `Class: ${title}\nConcepts: ${keyConcepts.map((c) => `${c.term}: ${c.plainEnglish}`).join('\n')}`,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not generate mastery quiz.');
      const list: MeetingMasteryQuestion[] = Array.isArray(data.questions) ? data.questions : [];
      if (list.length === 0) {
        throw new Error('Add a bit more class transcript, slide OCR, or teacher chat first.');
      }
      setDrillQuestions(list);
      setCurrentIdx(0);
      setMasteredIndices({});
      setAttemptCounts({});
    } catch (err) {
      setDrillError(err instanceof Error ? err.message : 'Failed to build Mastery Drill.');
    } finally {
      setDrillLoading(false);
    }
  };

  const handleSubmitMasteryAnswer = async () => {
    if (!activeQuestion) return;
    if (answerMode === 'mcq' && selectedOption === null) return;
    if (answerMode === 'typed' && !typedAnswer.trim()) return;

    const nextAttempt = (attemptCounts[currentIdx] || 0) + 1;
    setEvaluating(true);
    setDrillError(null);
    try {
      const resp = await fetch('/api/meetings/mastery-drill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'evaluate',
          courseCode: courseCode || 'GENERAL',
          meetingContext,
          question: activeQuestion,
          selectedOptionIndex: answerMode === 'mcq' ? selectedOption : null,
          typedAnswer: answerMode === 'typed' ? typedAnswer : '',
          attemptNumber: nextAttempt,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not grade your answer.');

      setAttemptCounts((prev) => ({ ...prev, [currentIdx]: nextAttempt }));
      const fb: MasteryFeedback = {
        mastered: Boolean(data.mastered),
        feedback: data.feedback || '',
        coachingStep: data.coachingStep || '',
        retryQuestion: data.retryQuestion || null,
      };
      setLastFeedback(fb);
      if (fb.mastered) {
        setMasteredIndices((prev) => ({ ...prev, [currentIdx]: true }));
      }
    } catch (err) {
      setDrillError(err instanceof Error ? err.message : 'Could not evaluate your answer.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleLoadRetryOnSameConcept = () => {
    if (lastFeedback?.retryQuestion) {
      setDrillQuestions((prev) =>
        prev.map((q, idx) => (idx === currentIdx ? lastFeedback.retryQuestion! : q)),
      );
    }
    setLastFeedback(null);
    setSelectedOption(null);
    setTypedAnswer('');
    setShowDrillHint(false);
  };

  const handleAdvanceToNextUnmastered = () => {
    setLastFeedback(null);
    setSelectedOption(null);
    setTypedAnswer('');
    setShowDrillHint(false);

    for (let offset = 1; offset <= drillQuestions.length; offset += 1) {
      const candidate = (currentIdx + offset) % drillQuestions.length;
      if (!masteredIndices[candidate]) {
        setCurrentIdx(candidate);
        return;
      }
    }
  };

  const hasAnyStudioContent = Boolean(
    mindMap?.branches?.length ||
      studyPoster?.headline ||
      flashcards.length > 0 ||
      keyConcepts.length > 0 ||
      classQa.length > 0,
  );

  return (
    <section
      aria-label="Visual Classroom Study Studio"
      className="glass-surface neon-gold-border rounded-2xl p-4 sm:p-5 space-y-4"
    >
      {/* Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-700/70 pb-3.5">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-amber-800 dark:text-amber-300 text-[11px] font-bold">
              <Sparkles className="w-3 h-3" />
              NotebookLM-Style Visual Bridge
            </span>
            {courseCode && courseCode !== 'GENERAL' && (
              <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 font-mono text-[11px] font-bold">
                {courseCode}
              </span>
            )}
            {teacherName && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Instructor: <strong className="text-slate-800 dark:text-slate-200">{teacherName}</strong>
              </span>
            )}
          </div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            {isLiveMode ? 'Live Mind Map, Study Poster, Flashcards & Mastery Coach' : 'Complete Class Visual Study Pack'}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRefreshBridge && (
            <button
              type="button"
              disabled={loadingBridge}
              onClick={onRefreshBridge}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 text-white shadow-md shadow-cyan-500/20 hover:brightness-110 disabled:opacity-50"
            >
              {loadingBridge ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              {loadingBridge ? 'Building Visual Studio...' : 'Bridge Live Class Now'}
            </button>
          )}
        </div>
      </div>

      {/* Real-Time Accent-Clarified Takeaways Strip */}
      {clarifiedTakeaways.length > 0 && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-400/35 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5" />
              Plain-English Accent Bridge — What the Teacher Means Right Now
            </span>
            <button
              type="button"
              onClick={() => speakText(clarifiedTakeaways.join('. '))}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Read Aloud
            </button>
          </div>
          <ul className="space-y-1.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100 list-disc pl-5">
            {clarifiedTakeaways.map((t, idx) => (
              <li key={idx}>
                <MathText text={t} as="span" />
              </li>
            ))}
          </ul>
        </div>
      )}

      {studioNotice && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-cyan-500/12 border border-cyan-400/35 text-xs text-cyan-800 dark:text-cyan-200">
          <span>{studioNotice}</span>
          <button
            type="button"
            onClick={() => setStudioNotice(null)}
            className="font-bold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 Interactive Studio Tabs */}
      <div
        role="tablist"
        aria-label="Visual Study Studio sections"
        className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-900/5 dark:bg-slate-950/65 border border-slate-200/80 dark:border-slate-700/70"
      >
        {[
          {
            id: 'mindmap' as const,
            label: `Mind Map${mindMap?.branches?.length ? ` (${mindMap.branches.length})` : ''}`,
            icon: GitBranch,
          },
          {
            id: 'poster' as const,
            label: 'Visual Study Poster',
            icon: BookOpen,
          },
          {
            id: 'flashcards' as const,
            label: `Flashcards & Q&A (${flashcards.length})`,
            icon: Layers,
          },
          {
            id: 'mastery' as const,
            label: 'Explain Further & Quiz Until Correct',
            icon: Target,
          },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                active
                  ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: INTERACTIVE MIND MAP */}
      {activeTab === 'mindmap' && (
        <div className="space-y-4">
          {!mindMap || !mindMap.branches?.length ? (
            <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2.5">
              <GitBranch className="w-8 h-8 mx-auto text-cyan-500 opacity-70" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Real-Time Class Mind Map Ready to Build
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                As your teacher speaks, shares Python/Discrete Math screens, or types in chat, click
                &ldquo;Bridge Live Class Now&rdquo; to map every concept visually.
              </p>
              {onRefreshBridge && (
                <button
                  type="button"
                  disabled={loadingBridge}
                  onClick={onRefreshBridge}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-cyan-600 text-white hover:bg-cyan-700 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Generate Live Mind Map
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Root Node */}
              <div className="relative mx-auto max-w-2xl p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border-2 border-amber-400/70 text-white shadow-lg">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="inline-block text-[10px] font-mono uppercase tracking-widest text-amber-300 font-bold">
                      Central Class Concept
                    </span>
                    <h4 className="text-lg sm:text-xl font-extrabold leading-tight">
                      {mindMap.rootTitle}
                    </h4>
                    <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                      <MathText text={mindMap.rootSummary} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakText(`${mindMap.rootTitle}. ${mindMap.rootSummary}`)}
                    aria-label="Read mind map root concept aloud"
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-amber-300 shrink-0"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Vertical Connector */}
              <div className="flex justify-center -my-3">
                <div className="w-0.5 h-6 bg-gradient-to-b from-amber-400 to-cyan-400" />
              </div>

              {/* Branch Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {mindMap.branches.map((branch, bIdx) => (
                  <div
                    key={`${branch.title}_${bIdx}`}
                    className={`rounded-2xl border p-4 space-y-3 ${BRANCH_STYLES[bIdx % BRANCH_STYLES.length]}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                            BRANCH_BADGES[bIdx % BRANCH_BADGES.length]
                          }`}
                        >
                          Branch {bIdx + 1} · {branch.courseCode || courseCode || 'CLASS'}
                        </span>
                        <h5 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                          {branch.title}
                        </h5>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          <MathText text={branch.summary} as="span" />
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleAskExplainFurther(branch.title, 'simpler')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/85 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-cyan-700 dark:text-cyan-300 hover:border-cyan-400 shrink-0 whitespace-nowrap"
                      >
                        <Wand2 className="w-3 h-3" />
                        Explain
                      </button>
                    </div>

                    {branch.children.length > 0 && (
                      <div className="pl-3 border-l-2 border-slate-300 dark:border-slate-600 space-y-2">
                        {branch.children.map((leaf, lIdx) => (
                          <div
                            key={`${leaf.label}_${lIdx}`}
                            className="p-2.5 rounded-xl bg-white/85 dark:bg-slate-950/75 border border-slate-200/80 dark:border-slate-800 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">
                                {leaf.label}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleAskExplainFurther(
                                    `${branch.title}: ${leaf.label}`,
                                    'analogy',
                                  )
                                }
                                className="text-[10px] font-bold text-indigo-600 dark:text-indigo-300 hover:underline shrink-0"
                              >
                                Explain deeper →
                              </button>
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              <MathText text={leaf.detail} />
                            </div>
                          </div>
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

      {/* TAB 2: NOTEBOOKLM-STYLE VISUAL STUDY POSTER */}
      {activeTab === 'poster' && (
        <div className="space-y-4">
          {!studyPoster || !studyPoster.headline ? (
            <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2.5">
              <BookOpen className="w-8 h-8 mx-auto text-amber-500 opacity-70" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Visual One-Page Study Poster Not Generated Yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Click &ldquo;Bridge Live Class Now&rdquo; during class (or &ldquo;End Call &amp; Generate Minutes&rdquo;
                at the end) to build a downloadable NotebookLM-style visual cheat sheet.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Poster Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Visual cheat-sheet layout designed for rapid scanning &amp; exam revision.
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      speakText(
                        `${studyPoster.headline}. ${studyPoster.bigIdea}. ${(studyPoster.pillars || [])
                          .map((p) => `${p.title}: ${p.summary}`)
                          .join('. ')}`,
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-cyan-400 whitespace-nowrap"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Read Poster Aloud
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const html = buildPrintablePosterHtml(studyPoster, teacherName, courseCode, title);
                      downloadBlob(
                        `${(studyPoster.headline || title).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-study-poster.html`,
                        html,
                        'text/html;charset=utf-8',
                      );
                      setStudioNotice('Downloaded standalone printable Visual Study Poster (.html). Open & Print/Save as PDF anytime!');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 hover:brightness-105 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Study Poster (.html)
                  </button>
                </div>
              </div>

              {/* Poster Infographic Canvas */}
              <article className="rounded-3xl overflow-hidden border-2 border-amber-400/60 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white p-5 sm:p-7 space-y-5 shadow-xl">
                <header className="space-y-2 border-b border-white/15 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-widest text-cyan-300">
                    <span>{studyPoster.courseLabel || courseCode || 'STUDYTRACK VISUAL POSTER'}</span>
                    <span className="text-amber-300">
                      {teacherName ? `Instructor: ${teacherName}` : 'Classroom Bridge Sheet'}
                    </span>
                  </div>
                  <h4 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                    {studyPoster.headline}
                  </h4>
                  {studyPoster.tagline && (
                    <p className="text-sm text-slate-300">{studyPoster.tagline}</p>
                  )}
                </header>

                {/* Big Idea Callout */}
                <div className="p-4 rounded-2xl bg-gradient-to-r from-cyan-500/20 via-blue-500/15 to-amber-500/20 border border-cyan-400/40 space-y-1">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    The Big Idea
                  </div>
                  <div className="text-sm sm:text-base text-white leading-relaxed font-medium">
                    <MathText text={studyPoster.bigIdea} />
                  </div>
                </div>

                {/* Core Pillars */}
                {studyPoster.pillars.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {studyPoster.pillars.map((pillar, idx) => (
                      <div
                        key={`${pillar.title}_${idx}`}
                        className="p-4 rounded-2xl bg-white/6 border border-white/15 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono font-bold text-amber-300">
                            PILLAR 0{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleAskExplainFurther(pillar.title, 'simpler')}
                            className="text-[11px] font-semibold text-cyan-300 hover:underline"
                          >
                            Explain deeper
                          </button>
                        </div>
                        <h5 className="text-base font-bold text-white">{pillar.title}</h5>
                        <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                          <MathText text={pillar.summary} />
                        </div>
                        {pillar.keyFormulaOrCode && (
                          <div className="p-2.5 rounded-xl bg-slate-950/90 border border-cyan-400/25 text-xs text-cyan-200 overflow-x-auto">
                            <MathText text={pillar.keyFormulaOrCode} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Worked Example + Visual Memory Hooks */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {studyPoster.workedExample?.title && (
                    <div className="lg:col-span-7 p-4 rounded-2xl bg-white/6 border border-white/15 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h5 className="text-xs font-extrabold uppercase tracking-wider text-cyan-300">
                          Worked Example · {studyPoster.workedExample.title}
                        </h5>
                        {studyPoster.workedExample.codeOrMath && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyText('poster_example', studyPoster.workedExample.codeOrMath || '')
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white"
                            >
                              {copiedId === 'poster_example' ? (
                                <Check className="w-3 h-3 text-emerald-300" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              Copy
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void onSaveCodeNote(
                                  studyPoster.workedExample.title,
                                  studyPoster.workedExample.codeOrMath || '',
                                  'python',
                                  studyPoster.workedExample.steps.join(' '),
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-400/20 hover:bg-amber-400/30 text-[11px] font-semibold text-amber-200"
                            >
                              <Save className="w-3 h-3" />
                              Save Code
                            </button>
                          </div>
                        )}
                      </div>
                      <ol className="space-y-1.5 text-xs sm:text-sm text-slate-200 list-decimal pl-5">
                        {studyPoster.workedExample.steps.map((step, sIdx) => (
                          <li key={sIdx}>
                            <MathText text={step} as="span" />
                          </li>
                        ))}
                      </ol>
                      {studyPoster.workedExample.codeOrMath && (
                        <div className="p-3 rounded-xl bg-slate-950 border border-indigo-400/30 text-xs text-cyan-100 overflow-x-auto">
                          <MathText text={studyPoster.workedExample.codeOrMath} />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="lg:col-span-5 p-4 rounded-2xl bg-white/6 border border-white/15 space-y-2.5">
                    <h5 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                      Sticky Memory Hooks
                    </h5>
                    {studyPoster.memoryHooks.length === 0 ? (
                      <p className="text-xs text-slate-400">Key memory cues will appear here as concepts build.</p>
                    ) : (
                      <div className="space-y-2">
                        {studyPoster.memoryHooks.map((hook, hIdx) => (
                          <div
                            key={hIdx}
                            className="p-2.5 rounded-xl bg-slate-950/75 border-l-4 border-emerald-400 space-y-0.5"
                          >
                            <p className="text-xs font-bold text-emerald-300">{hook.term}</p>
                            <p className="text-xs text-slate-200 leading-relaxed">
                              <MathText text={hook.hook} as="span" />
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Homework & Action Spotlight */}
                {(studyPoster.homeworkSpotlight.length > 0 || actionItems.length > 0) && (
                  <div className="p-4 rounded-2xl bg-amber-400/12 border border-amber-400/40 space-y-1.5">
                    <h5 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                      Homework &amp; Next-Class Action Spotlight
                    </h5>
                    <ul className="space-y-1 text-xs sm:text-sm text-amber-100 list-disc pl-5">
                      {(studyPoster.homeworkSpotlight.length > 0
                        ? studyPoster.homeworkSpotlight
                        : actionItems.map((a) => `${a.text} (Due: ${a.dueDate})`)
                      ).map((hw, idx) => (
                        <li key={idx}>{hw}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: LIVE AUTO-FLASHCARDS, KEY CONCEPTS & CLASS Q&A */}
      {activeTab === 'flashcards' && (
        <div className="space-y-5">
          {/* Interactive Flashcard Flip Deck */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-500" />
                Auto-Generated Concept Flashcards ({flashcards.length})
              </h4>
              {flashcards.length > 0 && (
                <button
                  type="button"
                  disabled={savingAllCards}
                  onClick={() => void handleSaveAllCards()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                >
                  {savingAllCards ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Save All {flashcards.length} Cards to Notebook
                </button>
              )}
            </div>

            {flashcards.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
                Flashcards appear automatically as key terms are spotted on teacher slides, chat, or live speech.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {flashcards.map((card) => {
                  const flipped = Boolean(flippedIds[card.id]);
                  const showHint = Boolean(shownHintIds[card.id]);
                  const saved = Boolean(savedCardIds[card.id]);
                  return (
                    <div
                      key={card.id}
                      className={`rounded-2xl border p-4 space-y-3 transition-all ${
                        flipped
                          ? 'bg-emerald-500/10 border-emerald-400/50'
                          : 'bg-white/85 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono font-bold uppercase text-cyan-700 dark:text-cyan-300">
                          {flipped ? 'ANSWER / EXPLANATION' : 'TERM / QUESTION'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => speakText(flipped ? card.back : card.front)}
                            aria-label="Read flashcard aloud"
                            className="p-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={saved}
                            onClick={() => void handleSaveOneFlashcard(card)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold ${
                              saved
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-900/8 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-emerald-500/20'
                            }`}
                          >
                            {saved ? <Check className="w-3 h-3" /> : <Save className="w-3 h-3" />}
                            {saved ? 'Saved' : 'Save'}
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setFlippedIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))}
                        className="w-full text-left min-h-[76px] focus:outline-none focus:ring-2 focus:ring-cyan-400 rounded-lg p-1"
                      >
                        <div className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                          <MathText text={flipped ? card.back : card.front} />
                        </div>
                      </button>

                      {showHint && card.hint && (
                        <p className="text-xs px-2.5 py-1.5 rounded-lg bg-amber-500/12 border border-amber-400/35 text-amber-800 dark:text-amber-200">
                          <strong>Hint:</strong> {card.hint}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setFlippedIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))}
                            className="inline-flex items-center gap-1 text-xs font-bold text-cyan-700 dark:text-cyan-300 hover:underline"
                          >
                            <RotateCcw className="w-3 h-3" />
                            {flipped ? 'Show Front' : 'Flip Card'}
                          </button>
                          {card.hint && (
                            <button
                              type="button"
                              onClick={() =>
                                setShownHintIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                              }
                              className="text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline"
                            >
                              {showHint ? 'Hide Hint' : 'Hint'}
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleAskExplainFurther(card.front, 'simpler')}
                          className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300 hover:underline"
                        >
                          Explain further →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Key Concepts Breakdown */}
          {keyConcepts.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Brain className="w-4 h-4 text-cyan-500" />
                Key Concepts Explained Visually ({keyConcepts.length})
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {keyConcepts.map((kc, idx) => (
                  <div
                    key={`${kc.term}_${idx}`}
                    className="p-3.5 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h5 className="text-sm font-bold text-slate-900 dark:text-white">{kc.term}</h5>
                      <button
                        type="button"
                        onClick={() => void handleAskExplainFurther(kc.term, 'analogy')}
                        className="text-[11px] font-bold text-cyan-700 dark:text-cyan-300 hover:underline shrink-0"
                      >
                        Explain Deeper
                      </button>
                    </div>
                    <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      <MathText text={kc.plainEnglish} />
                    </div>
                    {kc.analogy && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-2.5 py-1.5 rounded-lg">
                        <strong>Visual Analogy:</strong> {kc.analogy}
                      </p>
                    )}
                    {kc.codeOrFormula && (
                      <div className="p-2.5 rounded-lg bg-slate-950 text-cyan-200 text-xs overflow-x-auto">
                        <MathText text={kc.codeOrFormula} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Class Q&A Log */}
          {classQa.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <MessageCircleQuestion className="w-4 h-4 text-violet-500" />
                Questions &amp; Answers From Class ({classQa.length})
              </h4>
              <div className="space-y-2">
                {classQa.map((qa, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-violet-500/8 border border-violet-400/30 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs sm:text-sm font-bold text-violet-900 dark:text-violet-200">
                        Q: <MathText text={qa.question} as="span" />
                      </p>
                      <button
                        type="button"
                        onClick={() => speakText(`Question: ${qa.question}. Answer: ${qa.answer}`)}
                        aria-label="Read Q and A aloud"
                        className="p-1 rounded-md text-violet-600 dark:text-violet-300 hover:bg-violet-500/15 shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      <strong className="text-emerald-700 dark:text-emerald-300">A: </strong>
                      <MathText text={qa.answer} as="span" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: EXPLAIN FURTHER + QUIZ ME UNTIL I GET IT CORRECT */}
      {activeTab === 'mastery' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: "Explain Further Until It Clicks" */}
          <div className="lg:col-span-5 p-4 rounded-2xl bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3.5">
            <div>
              <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-cyan-500" />
                Explain Further Until It Clicks
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Still unsure what {teacherName || 'the teacher'} meant? Pick a style and ask as many follow-ups as you need.
              </p>
            </div>

            {/* Mode Pills */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'simpler' as const, label: 'Simpler Plain English' },
                { id: 'analogy' as const, label: 'Real-Life Analogy' },
                { id: 'python_walkthrough' as const, label: 'Python Line-by-Line' },
                { id: 'math_step_by_step' as const, label: 'Discrete Math Steps' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setExplainMode(m.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                    explainMode === m.id
                      ? 'bg-cyan-600 text-white border-cyan-500'
                      : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Quick Concept Chips from Class */}
            {quickConceptTopics.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {quickConceptTopics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    disabled={explainLoading}
                    onClick={() => void handleAskExplainFurther(topic)}
                    className="px-2 py-1 rounded-md text-[11px] font-semibold bg-amber-500/12 border border-amber-400/35 text-amber-800 dark:text-amber-200 hover:bg-amber-500/20"
                  >
                    Explain: {topic}
                  </button>
                ))}
              </div>
            )}

            {/* Question Input */}
            <div className="flex gap-2">
              <input
                type="text"
                value={explainInput}
                onChange={(e) => setExplainInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleAskExplainFurther();
                }}
                placeholder="Ask anything you didn't understand from class..."
                className="flex-1 px-3 py-2 rounded-xl text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={explainLoading || !explainInput.trim()}
                onClick={() => void handleAskExplainFurther()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-cyan-600 text-white hover:bg-cyan-700 disabled:opacity-50 whitespace-nowrap"
              >
                {explainLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Explain
              </button>
            </div>

            {explainError && (
              <p className="text-xs text-rose-600 dark:text-rose-300">{explainError}</p>
            )}

            {/* Explanations Feed */}
            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
              {explainTurns.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400 text-center">
                  Tap any concept above or ask a question (e.g., &ldquo;Why did she use recursion here?&rdquo; or &ldquo;Break down De Morgan&apos;s Law with an example&rdquo;).
                </div>
              ) : (
                explainTurns.map((turn) => (
                  <div
                    key={turn.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-cyan-400/35 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-cyan-800 dark:text-cyan-300">
                        You asked: &ldquo;{turn.question}&rdquo;
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          speakText(`${turn.explanation}. ${turn.visualSteps.join('. ')}`)
                        }
                        aria-label="Read explanation aloud"
                        className="p-1 rounded-md text-cyan-600 dark:text-cyan-300 hover:bg-cyan-500/15 shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                      <MathText text={turn.explanation} />
                    </div>

                    {turn.visualSteps.length > 0 && (
                      <ol className="space-y-1 text-xs text-slate-700 dark:text-slate-200 list-decimal pl-4">
                        {turn.visualSteps.map((st, idx) => (
                          <li key={idx}>
                            <MathText text={st} as="span" />
                          </li>
                        ))}
                      </ol>
                    )}

                    {turn.codeOrFormula && (
                      <div className="space-y-1.5">
                        <div className="p-2.5 rounded-lg bg-slate-950 text-cyan-200 text-xs overflow-x-auto">
                          <MathText text={turn.codeOrFormula} />
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopyText(turn.id, turn.codeOrFormula)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-cyan-500"
                          >
                            {copiedId === turn.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                            Copy
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onSaveCodeNote(
                                `Explained: ${turn.question.slice(0, 60)}`,
                                turn.codeOrFormula,
                                'python',
                                turn.explanation,
                              )
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:underline"
                          >
                            <Code2 className="w-3 h-3" />
                            Save to Code Folder
                          </button>
                        </div>
                      </div>
                    )}

                    {turn.checkQuestion && (
                      <div className="p-2.5 rounded-lg bg-indigo-500/10 border border-indigo-400/30 space-y-1 text-xs">
                        <p className="font-bold text-indigo-800 dark:text-indigo-200">
                          Quick Self-Check: <MathText text={turn.checkQuestion} as="span" />
                        </p>
                        {turn.checkHint && (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedCheckHints((p) => ({ ...p, [turn.id]: !p[turn.id] }))
                            }
                            className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-300 underline"
                          >
                            {revealedCheckHints[turn.id] ? 'Hide Answer Clue' : 'Show Answer Clue'}
                          </button>
                        )}
                        {revealedCheckHints[turn.id] && (
                          <p className="text-slate-700 dark:text-slate-200">{turn.checkHint}</p>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right: "Quiz Me Until I Get It Correct" Adaptive Mastery Drill */}
          <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-white/85 dark:bg-slate-950/75 border-2 border-amber-400/45 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Target className="w-4 h-4 text-amber-500" />
                  Quiz Me Until I Get It Correct — Mastery Drill
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Miss a question? I&apos;ll explain it simply and give you a fresh retry on that exact concept until you master it!
                </p>
              </div>
              <button
                type="button"
                disabled={drillLoading}
                onClick={() => void handleGenerateMasteryDrill()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-500 text-slate-950 hover:brightness-105 disabled:opacity-50 whitespace-nowrap"
              >
                {drillLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {drillQuestions.length > 0 ? 'New Mastery Quiz' : 'Start Mastery Quiz'}
              </button>
            </div>

            {drillError && (
              <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/40 text-xs text-rose-700 dark:text-rose-200">
                {drillError}
              </div>
            )}

            {drillQuestions.length === 0 ? (
              <div className="p-8 rounded-2xl border border-dashed border-amber-400/40 text-center space-y-2.5">
                <Award className="w-9 h-9 mx-auto text-amber-500 opacity-80" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Ready to Test Your Understanding?
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {hasAnyStudioContent || meetingContext
                    ? 'Click "Start Mastery Quiz" to generate targeted questions from today’s class. You won’t move on from a concept until it truly clicks!'
                    : 'Capture a few live captions, teacher chat messages, or slides first, then launch your Mastery Drill.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Progress Bar & Concept Pills */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-700 dark:text-slate-200">
                      Mastered {masteredCount} of {drillQuestions.length} Concepts
                    </span>
                    <span className="font-mono text-emerald-600 dark:text-emerald-400">
                      {Math.round((masteredCount / drillQuestions.length) * 100)}%
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 via-cyan-500 to-amber-400 transition-all duration-300"
                      style={{ width: `${(masteredCount / drillQuestions.length) * 100}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {drillQuestions.map((q, idx) => {
                      const isDone = Boolean(masteredIndices[idx]);
                      const isCurrent = idx === currentIdx;
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => {
                            setCurrentIdx(idx);
                            setLastFeedback(null);
                            setSelectedOption(null);
                            setTypedAnswer('');
                            setShowDrillHint(false);
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                            isDone
                              ? 'bg-emerald-500/18 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                              : isCurrent
                                ? 'bg-amber-400/20 border-amber-400 text-amber-900 dark:text-amber-200 ring-2 ring-amber-400/40'
                                : 'bg-white/70 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <span>#{idx + 1}</span>
                          )}
                          <span className="max-w-[140px] truncate">{q.concept}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* All Mastered Celebration */}
                {allMastered && (
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/20 via-cyan-500/15 to-amber-400/20 border border-emerald-400/60 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-extrabold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                        <Award className="w-5 h-5 text-amber-500" />
                        100% Class Mastery Unlocked!
                      </p>
                      <p className="text-xs text-slate-700 dark:text-slate-200">
                        You proved you understand every single core concept from this class.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleGenerateMasteryDrill()}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
                    >
                      Challenge Round
                    </button>
                  </div>
                )}

                {/* Active Question Card */}
                {activeQuestion && (
                  <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                          Concept: {activeQuestion.concept}
                        </span>
                        {(attemptCounts[currentIdx] || 0) > 0 && !masteredIndices[currentIdx] && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/18 text-amber-800 dark:text-amber-300 text-[11px] font-bold">
                            Retry #{(attemptCounts[currentIdx] || 0) + 1} — Keep Going!
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => speakText(activeQuestion.prompt)}
                          aria-label="Read quiz question aloud"
                          className="p-1 rounded-md text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                        {activeQuestion.hint && (
                          <button
                            type="button"
                            onClick={() => setShowDrillHint((v) => !v)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-300 hover:underline"
                          >
                            <HelpCircle className="w-3.5 h-3.5" />
                            {showDrillHint ? 'Hide Hint' : 'Need a Hint?'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                      <MathText text={activeQuestion.prompt} />
                    </div>

                    {activeQuestion.codeOrMath && (
                      <div className="p-3 rounded-xl bg-slate-950 text-cyan-200 text-xs overflow-x-auto">
                        <MathText text={activeQuestion.codeOrMath} />
                      </div>
                    )}

                    {showDrillHint && activeQuestion.hint && (
                      <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-400/35 text-xs text-amber-900 dark:text-amber-200">
                        <strong>Hint:</strong> <MathText text={activeQuestion.hint} as="span" />
                      </div>
                    )}

                    {/* Answer Mode Switch: Multiple Choice vs Explain in Your Own Words */}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setAnswerMode('mcq')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                          answerMode === 'mcq'
                            ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 border-transparent'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Pick an Option
                      </button>
                      <button
                        type="button"
                        onClick={() => setAnswerMode('typed')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                          answerMode === 'typed'
                            ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 border-transparent'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Type Own Explanation / Code
                      </button>
                    </div>

                    {answerMode === 'mcq' ? (
                      <div className="space-y-2">
                        {activeQuestion.options.map((opt, oIdx) => {
                          const chosen = selectedOption === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              disabled={evaluating || Boolean(lastFeedback)}
                              onClick={() => setSelectedOption(oIdx)}
                              className={`w-full text-left p-3 rounded-xl border text-xs sm:text-sm transition-all flex items-start gap-2.5 ${
                                chosen
                                  ? 'bg-cyan-500/15 border-cyan-500 text-slate-900 dark:text-white font-semibold shadow-sm'
                                  : 'bg-white dark:bg-slate-950/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-cyan-400/60'
                              }`}
                            >
                              <span className="w-6 h-6 rounded-md bg-slate-900/10 dark:bg-white/10 font-mono font-bold text-xs flex items-center justify-center shrink-0">
                                {String.fromCharCode(65 + oIdx)}
                              </span>
                              <span className="flex-1">
                                <MathText text={opt} as="span" />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <textarea
                        rows={3}
                        value={typedAnswer}
                        disabled={evaluating || Boolean(lastFeedback)}
                        onChange={(e) => setTypedAnswer(e.target.value)}
                        placeholder="Explain your reasoning or write the Python/math answer in your own words..."
                        className="w-full px-3 py-2.5 rounded-xl text-xs sm:text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                    )}

                    {/* Submit Button */}
                    {!lastFeedback && (
                      <button
                        type="button"
                        disabled={
                          evaluating ||
                          (answerMode === 'mcq' ? selectedOption === null : !typedAnswer.trim())
                        }
                        onClick={() => void handleSubmitMasteryAnswer()}
                        className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 text-white hover:brightness-110 disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {evaluating ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Checking Your Understanding...
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            Check My Answer
                          </>
                        )}
                      </button>
                    )}

                    {/* Adaptive Coaching Feedback Panel */}
                    {lastFeedback && (
                      <div
                        className={`p-4 rounded-xl border space-y-2.5 ${
                          lastFeedback.mastered
                            ? 'bg-emerald-500/12 border-emerald-400/50'
                            : 'bg-amber-500/12 border-amber-400/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs sm:text-sm font-extrabold flex items-center gap-1.5 ${
                              lastFeedback.mastered
                                ? 'text-emerald-800 dark:text-emerald-200'
                                : 'text-amber-900 dark:text-amber-200'
                            }`}
                          >
                            {lastFeedback.mastered ? (
                              <>
                                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                Nailed It! Concept Mastered
                              </>
                            ) : (
                              <>
                                <Lightbulb className="w-4 h-4 text-amber-500" />
                                Not Quite Yet — Let&apos;s Make It Click &amp; Try Again!
                              </>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              speakText(`${lastFeedback.feedback}. ${lastFeedback.coachingStep}`)
                            }
                            aria-label="Read coaching feedback aloud"
                            className="p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                          <MathText text={lastFeedback.feedback} />
                        </div>

                        {lastFeedback.coachingStep && (
                          <div className="p-2.5 rounded-lg bg-white/75 dark:bg-slate-950/75 border border-slate-200/70 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200">
                            <strong className="text-cyan-700 dark:text-cyan-300">Visual Step: </strong>
                            <MathText text={lastFeedback.coachingStep} as="span" />
                          </div>
                        )}

                        <div className="flex flex-wrap gap-2 pt-1">
                          {lastFeedback.mastered ? (
                            !allMastered && (
                              <button
                                type="button"
                                onClick={handleAdvanceToNextUnmastered}
                                className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700"
                              >
                                Next Concept →
                              </button>
                            )
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={handleLoadRetryOnSameConcept}
                                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 text-slate-950 hover:brightness-105"
                              >
                                Try Fresh Question on This Concept ↻
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleAskExplainFurther(activeQuestion.concept, 'simpler')
                                }
                                className="px-3 py-2 rounded-xl text-xs font-bold border border-cyan-400/50 text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/15"
                              >
                                Explain This Concept Simpler First
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
