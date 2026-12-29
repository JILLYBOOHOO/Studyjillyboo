import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Box,
  CheckCircle2,
  Compass,
  Eye,
  Flame,
  Headphones,
  Loader2,
  Sparkles,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AdaptiveDnaModality,
  Course,
  IngestedLearningBundle,
  LearnerStyle,
  SmartNoteCard,
  StudySetRecord,
  StudyShortItem,
} from '../types';
import { useAccessibility } from './AccessibilityContext';

interface FirstWinOnboardingModalProps {
  isOpen: boolean;
  courses: Course[];
  initialVibe?: LearnerStyle;
  onSelectVibe: (vibe: LearnerStyle) => void;
  onBundleReady: (bundle: IngestedLearningBundle | null) => void;
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onCreateStudySet: (set: Omit<StudySetRecord, 'id' | 'createdAt'>) => Promise<string>;
  onSaveStudyShorts: (
    items: Array<Omit<StudyShortItem, 'id' | 'createdAt'> & { id?: string; createdAt?: string }>,
  ) => Promise<string[]>;
  onRecordDnaSignal?: (mod: AdaptiveDnaModality, topic: string, correct: boolean) => void;
  onCompleteAndLaunch: (target: 'shorts' | 'lab' | 'home') => void;
  onSkip: () => void;
  onLaunchSpotlightTour: () => void;
}

const VIBE_OPTIONS: Array<{
  id: LearnerStyle;
  title: string;
  desc: string;
  icon: typeof Eye;
}> = [
  {
    id: 'visual',
    title: 'Visual & 3D Explorer',
    desc: 'Interactive 3D models, concept maps, and visual Study Shorts.',
    icon: Eye,
  },
  {
    id: 'auditory',
    title: 'Audio & Story Listener',
    desc: 'Conversational audio lessons, read-aloud narration, and spoken recall.',
    icon: Headphones,
  },
  {
    id: 'hands_on',
    title: 'Hands-On Builder',
    desc: 'Live code sandboxes, virtual sims, and interactive challenges.',
    icon: Wrench,
  },
  {
    id: 'reading',
    title: 'Fast Drills & Quizzes',
    desc: 'Quiz-until-mastered decks, flashcards, and concise notes.',
    icon: BookOpen,
  },
];

const SAMPLE_SHORT = {
  hook: 'Quick 10-second test: Why does Neural Backpropagation use the Chain Rule?',
  prompt: 'Backpropagation passes error gradients backwards layer-by-layer. What mathematical rule makes this possible?',
  options: [
    'The Chain Rule of calculus',
    'Linear regression rounding',
    'Random weight deletion',
    'Sorting dataset rows alphabetically',
  ],
  correctIndex: 0,
  takeaway:
    'The Chain Rule lets each layer compute how much its weights contributed to the final error so gradient descent updates every layer accurately.',
};

export function FirstWinOnboardingModal({
  isOpen,
  courses,
  initialVibe = 'visual',
  onSelectVibe,
  onBundleReady,
  onSaveSmartNote,
  onCreateStudySet,
  onSaveStudyShorts,
  onRecordDnaSignal,
  onCompleteAndLaunch,
  onSkip,
  onLaunchSpotlightTour,
}: FirstWinOnboardingModalProps) {
  const { announce } = useAccessibility();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [vibe, setVibe] = useState<LearnerStyle>(initialVibe);
  const [topicInput, setTopicInput] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [ingesting, setIngesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedBundle, setGeneratedBundle] = useState<IngestedLearningBundle | null>(null);

  // Interactive playable preview state in Step 3
  const [pickedOption, setPickedOption] = useState<number | null>(null);

  if (!isOpen) return null;

  const defaultCourse = courses[0]?.code || 'AIL1001';

  const handleGenerateFromStep2 = async (useSample: boolean) => {
    setError(null);
    setIngesting(true);
    try {
      const formData = new FormData();
      const effectiveTopic = useSample
        ? 'Neural Networks Backpropagation and Activation Functions'
        : topicInput.trim() || (attachedFile ? `Analyze ${attachedFile.name}` : 'Key Study Concepts');

      formData.append('prompt', effectiveTopic);
      formData.append('courseCode', defaultCourse);
      formData.append('learnerStyle', vibe);
      if (attachedFile && !useSample) {
        formData.append('files', attachedFile);
      }

      const resp = await fetch('/api/engine/ingest', {
        method: 'POST',
        body: formData,
      });
      const data = await resp.json();
      if (!resp.ok || !data?.title) {
        throw new Error(data?.error || 'Could not process material right now.');
      }
      const bundle = data as IngestedLearningBundle;
      setGeneratedBundle(bundle);
      onBundleReady(bundle);

      // Persist initial note / flashcards / shorts in background so user immediately owns real items
      if (bundle.plainSummary) {
        void onSaveSmartNote({
          courseCode: bundle.courseCode || defaultCourse,
          title: bundle.title || effectiveTopic.slice(0, 60),
          cardType: 'note',
          colorTag: 'blue',
          pinned: false,
          taxonomyFolder: 'School',
          content: [
            bundle.plainSummary,
            '',
            ...(bundle.keyConcepts || []).map((k) => `• ${k.term}: ${k.plainExplanation}`),
          ].join('\n'),
          codeLanguage: '',
          codeSettings: { theme: 'dark', showLineNumbers: true, wordWrap: true, fontSize: 'sm' },
          checklistItems: [],
          keywords: ['quick-start', bundle.domain || 'general'],
          reminderAt: '',
          sourceLabel: bundle.sourceLabel || 'Quick Start',
        }).catch(() => {});
      }
      if (bundle.shortHooks && bundle.shortHooks.length > 0) {
        void onSaveStudyShorts(
          bundle.shortHooks.map((s) => ({
            courseCode: bundle.courseCode || defaultCourse,
            topic: bundle.title || effectiveTopic.slice(0, 48),
            kind: 'concept_hook' as const,
            hookLine: s.hook,
            headline: s.hook,
            body: s.body,
            spokenScript: `${s.hook}. ${s.body} Key takeaway: ${s.takeaway}`,
            takeaway: s.takeaway,
            sourceLabel: bundle.sourceLabel || 'Quick Start',
            visualTheme: 'cobalt' as const,
            durationSec: 45,
            isAiGenerated: true,
            mediaKind: 'none' as const,
            sourceFormat: attachedFile ? ('document' as const) : ('topic' as const),
          })),
        ).catch(() => {});
      }
      if (bundle.flashcards && bundle.flashcards.length > 0) {
        const now = new Date().toISOString();
        void onCreateStudySet({
          title: `${bundle.title || 'Starter Pack'} Flashcards`,
          courseCode: bundle.courseCode || defaultCourse,
          sourceType: 'Handwritten / File',
          sourceExcerpt: bundle.plainSummary.slice(0, 350),
          optimalGuide: {
            bestStrategy: 'feynman_visual',
            strategyLabel: 'Quick Start Active Recall',
            whyBestForTopic: 'Generated during your 60-second StudyTrack Quick Start.',
            estimatedStudyMinutes: Math.max(6, bundle.flashcards.length * 2),
            quickSummary: bundle.plainSummary.slice(0, 240),
            sections: (bundle.keyConcepts || []).slice(0, 3).map((kc) => ({
              heading: kc.term,
              cueOrKey: bundle.courseCode || defaultCourse,
              content: kc.plainExplanation,
            })),
            commonMistakes: [],
            memoryShortcuts: [],
          },
          cards: bundle.flashcards.map((c, idx) => ({
            id: `first_win_${idx}_${Date.now()}`,
            term: c.front,
            definition: c.back,
            hint: c.hint || '',
            exampleOrFormula: '',
            intervalDays: 1,
            easeFactor: 2.5,
            repetitions: 0,
            lapses: 0,
            nextReviewAt: now,
          })),
          practiceTest: (bundle.quizQuestions || []).map((q, idx) => ({
            id: `first_win_q_${idx}`,
            kind: 'mcq' as const,
            prompt: q.prompt,
            options: q.options,
            correctIndex: q.correctOptionIndex,
            expectedAnswer: q.options[q.correctOptionIndex] || q.explanation,
            explanation: q.explanation,
          })),
        }).catch(() => {});
      }

      setPickedOption(null);
      setStep(3);
      announce('Your interactive Study Short is ready!');
    } catch (err) {
      if (useSample) {
        // Fallback offline/instant sample so first win never stalls
        setPickedOption(null);
        setStep(3);
      } else {
        setError(err instanceof Error ? err.message : 'Could not analyze that input.');
      }
    } finally {
      setIngesting(false);
    }
  };

  const activeQuizQ = generatedBundle?.quizQuestions?.[0];
  const activeHook = generatedBundle?.shortHooks?.[0];
  const quizOptions: string[] =
    activeQuizQ?.options && activeQuizQ.options.length >= 2
      ? activeQuizQ.options
      : SAMPLE_SHORT.options;
  const correctIdx =
    typeof activeQuizQ?.correctOptionIndex === 'number'
      ? activeQuizQ.correctOptionIndex
      : SAMPLE_SHORT.correctIndex;
  const hookTitle = activeHook?.hook || generatedBundle?.title || SAMPLE_SHORT.hook;
  const questionBody = activeQuizQ?.prompt || activeHook?.body || SAMPLE_SHORT.prompt;
  const takeawayText =
    activeQuizQ?.explanation || activeHook?.takeaway || SAMPLE_SHORT.takeaway;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-win-title"
    >
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-950 border border-cyan-500/35 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-600 dark:text-cyan-300 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h2 id="first-win-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Welcome to StudyTrack AI · Quick Start ({step}/3)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Get your first interactive study session ready in under 60 seconds
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkip}
            aria-label="Skip quick start"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-3.5 h-3.5" />
            Skip
          </button>
        </div>

        {/* Step Progress Strip */}
        <div className="h-1 w-full bg-slate-100 dark:bg-slate-900">
          <div
            className="h-full bg-gradient-to-r from-cyan-500 to-indigo-500 transition-all duration-300"
            style={{ width: `${Math.round((step / 3) * 100)}%` }}
          />
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  1. How do you learn best?
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Pick your preferred study style. StudyTrack adapts your dashboard and explanations around it.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {VIBE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = vibe === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setVibe(opt.id);
                        onSelectVibe(opt.id);
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 ${
                        active
                          ? 'border-cyan-500 bg-cyan-500/10 ring-1 ring-cyan-500/40'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                      }`}
                    >
                      <span
                        className={`p-2 rounded-lg shrink-0 ${
                          active
                            ? 'bg-cyan-500 text-slate-950'
                            : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {opt.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {opt.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onSkip();
                    onLaunchSpotlightTour();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-cyan-600 dark:text-slate-400 dark:hover:text-cyan-300"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Take Classic Tour Instead
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSelectVibe(vibe);
                    setStep(2);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white transition-colors"
                >
                  Next: Pick Material
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  2. Drop any note, file, or topic — or try a sample
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Paste a topic, upload a PDF/screenshot/code file, or click &ldquo;Try Instant Sample&rdquo; to see it in action right now.
                </p>
              </div>

              <div className="space-y-3">
                <input
                  type="text"
                  value={topicInput}
                  onChange={(e) => setTopicInput(e.target.value)}
                  placeholder="Type any topic (e.g., Heart Valves, Python Loops, Binary Trees)..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                />

                <label className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-4 py-3 cursor-pointer hover:border-cyan-500 transition-colors">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Upload className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span className="text-xs text-slate-700 dark:text-slate-300 truncate">
                      {attachedFile
                        ? `${attachedFile.name} (${Math.max(1, Math.round(attachedFile.size / 1024))} KB)`
                        : 'Optional: Upload PDF, syllabus, screenshot, audio, or code'}
                    </span>
                  </div>
                  <input
                    type="file"
                    className="sr-only"
                    onChange={(e) => setAttachedFile(e.target.files?.[0] || null)}
                  />
                  <span className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 shrink-0">
                    Choose File
                  </span>
                </label>

                {error && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                    {error}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={ingesting}
                    onClick={() => void handleGenerateFromStep2(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-cyan-500/45 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Try Instant Sample
                  </button>

                  <button
                    type="button"
                    disabled={ingesting || (!topicInput.trim() && !attachedFile)}
                    onClick={() => void handleGenerateFromStep2(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-50"
                  >
                    {ingesting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Building...
                      </>
                    ) : (
                      <>
                        Create My First Short
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                    Step 3 · Your First Interactive Short
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {hookTitle}
                  </h3>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/75 p-4 space-y-3">
                <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
                  {questionBody}
                </p>

                <div className="space-y-2">
                  {quizOptions.map((opt: string, idx: number) => {
                    const isPicked = pickedOption === idx;
                    const isCorrect = idx === correctIdx;
                    let cls =
                      'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-cyan-500';
                    if (pickedOption !== null) {
                      if (isCorrect) {
                        cls =
                          'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-semibold';
                      } else if (isPicked) {
                        cls =
                          'border-rose-500 bg-rose-500/15 text-rose-800 dark:text-rose-200';
                      }
                    }
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setPickedOption(idx);
                          onRecordDnaSignal?.(
                            'flashcards',
                            generatedBundle?.title || 'First Win Sample',
                            idx === correctIdx,
                          );
                        }}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors flex items-center justify-between gap-2 ${cls}`}
                      >
                        <span>{opt}</span>
                        {pickedOption !== null && isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {pickedOption !== null && (
                  <p className="text-xs text-slate-700 dark:text-slate-300 bg-cyan-500/10 border border-cyan-500/30 rounded-lg p-3 leading-relaxed">
                    {takeawayText}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onCompleteAndLaunch('home')}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  Go to Home Dashboard
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onCompleteAndLaunch('lab')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-slate-800 dark:text-slate-100"
                  >
                    <Box className="w-3.5 h-3.5 text-cyan-500" />
                    Explore 3D Lab
                  </button>
                  <button
                    type="button"
                    onClick={() => onCompleteAndLaunch('shorts')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white"
                  >
                    <Flame className="w-3.5 h-3.5 text-amber-300" />
                    Open Study Shorts
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
