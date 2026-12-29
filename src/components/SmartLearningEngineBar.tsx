import { useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  Camera,
  CheckCircle2,
  CloudUpload,
  Code2,
  FileUp,
  Flame,
  GitBranch,
  Headphones,
  Layers,
  Loader2,
  Mic,
  Paperclip,
  RefreshCw,
  Send,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { useAccessibility } from './AccessibilityContext';
import type {
  AdaptiveDnaModality,
  Course,
  IngestedLearningBundle,
  LearnerStyle,
  LearningBundleMode,
  SmartNoteCard,
  StudySetRecord,
  StudyShortItem,
} from '../types';

interface SmartLearningEngineBarProps {
  courses: Course[];
  selectedCourseCode: string;
  activeBundle: IngestedLearningBundle | null;
  preferredVibe?: LearnerStyle;
  onBundleChange: (bundle: IngestedLearningBundle | null) => void;
  onOpen3DWithPrompt: (prompt: string) => void;
  onOpenAudioCoach: (topic: string, courseCode: string) => void;
  onOpenCameraTutor?: () => void;
  onOpenGlobalDrop?: () => void;
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onCreateStudySet?: (set: Omit<StudySetRecord, 'id' | 'createdAt'>) => Promise<string>;
  onSaveStudyShorts?: (items: Array<Omit<StudyShortItem, 'id' | 'createdAt'>>) => Promise<string[]>;
  onRecordDnaSignal?: (
    modality: AdaptiveDnaModality,
    topic: string,
    correct: boolean,
  ) => void;
}

const MODE_OPTIONS: Array<{
  id: LearningBundleMode;
  label: string;
  icon: typeof Box;
}> = [
  { id: 'notes', label: 'Smart Notes', icon: BookOpen },
  { id: '3d', label: '3D Model', icon: Box },
  { id: 'audio', label: 'Audio Lesson', icon: Headphones },
  { id: 'mindmap', label: 'Mind Map', icon: GitBranch },
  { id: 'shorts', label: 'Study Shorts', icon: Flame },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'code', label: 'Live Code', icon: Code2 },
  { id: 'quiz', label: 'Quiz & Adapt', icon: CheckCircle2 },
];

export function SmartLearningEngineBar({
  courses,
  selectedCourseCode,
  activeBundle,
  preferredVibe = 'visual',
  onBundleChange,
  onOpen3DWithPrompt,
  onOpenAudioCoach,
  onOpenCameraTutor,
  onOpenGlobalDrop,
  onSaveSmartNote,
  onCreateStudySet,
  onSaveStudyShorts,
  onRecordDnaSignal,
}: SmartLearningEngineBarProps) {
  const { speak, stopSpeaking, isSpeaking, triggerVoiceInputForFocused } = useAccessibility();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const promptInputRef = useRef<HTMLInputElement | null>(null);

  const [promptText, setPromptText] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<LearningBundleMode>(
    activeBundle?.recommendedStartingMode || 'notes',
  );
  const [flippedCardIdx, setFlippedCardIdx] = useState<number | null>(null);
  const [quizSelections, setQuizSelections] = useState<Record<number, number>>({});
  const [reexplainData, setReexplainData] = useState<{
    concept: string;
    alternativeExplanation: string;
    concreteExample: string;
    memoryAnchor: string;
  } | null>(null);
  const [reexplainLoading, setReexplainLoading] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const effectiveCourse =
    selectedCourseCode !== 'ALL' ? selectedCourseCode : courses[0]?.code || 'AIL1001';

  const handleSubmitIngest = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!promptText.trim() && attachedFiles.length === 0) return;

    setLoading(true);
    setError(null);
    setReexplainData(null);
    setQuizSelections({});

    try {
      const formData = new FormData();
      formData.append('prompt', promptText.trim());
      formData.append('courseCode', effectiveCourse);
      formData.append('learnerStyle', preferredVibe);
      for (const f of attachedFiles.slice(0, 4)) {
        formData.append('files', f);
      }

      const resp = await fetch('/api/engine/ingest', {
        method: 'POST',
        body: formData,
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not analyze learning material.');
      }

      const bundle = data as IngestedLearningBundle;
      onBundleChange(bundle);
      setActiveMode(bundle.recommendedStartingMode || 'notes');
      setAttachedFiles([]);
      setPromptText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Smart Learning Engine request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleTriggerAdaptiveReexplain = async (
    concept: string,
    style: 'visual_analogy' | 'step_by_step' | 'clinical_case' | 'code_trace',
  ) => {
    if (!activeBundle) return;
    setReexplainLoading(true);
    try {
      const resp = await fetch('/api/engine/reexplain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          concept,
          courseCode: activeBundle.courseCode,
          targetStyle: style,
          userMistakeOrQuestion: activeBundle.plainSummary.slice(0, 400),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not adapt explanation.');
      setReexplainData({
        concept,
        alternativeExplanation: String(data.alternativeExplanation || ''),
        concreteExample: String(data.concreteExample || ''),
        memoryAnchor: String(data.memoryAnchor || ''),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Adaptive explanation failed.');
    } finally {
      setReexplainLoading(false);
    }
  };

  const handleSaveAsNote = async () => {
    if (!activeBundle) return;
    await onSaveSmartNote({
      title: activeBundle.title,
      courseCode: activeBundle.courseCode,
      cardType: 'note',
      colorTag: 'blue',
      pinned: false,
      taxonomyFolder: 'School',
      content: [
        activeBundle.plainSummary,
        '',
        ...activeBundle.keyConcepts.map((k) => `• ${k.term}: ${k.plainExplanation}`),
      ].join('\n'),
      codeLanguage: '',
      codeSettings: { theme: 'dark', showLineNumbers: true, wordWrap: true, fontSize: 'sm' },
      checklistItems: [],
      keywords: ['smart-engine', activeBundle.domain],
      reminderAt: '',
      sourceLabel: activeBundle.sourceLabel || 'Smart Learning Engine',
    });
    setSavedNotice('Saved to Smart Notes');
    setTimeout(() => setSavedNotice(null), 2500);
  };

  const handleSaveAsDeck = async () => {
    if (!activeBundle || !onCreateStudySet || activeBundle.flashcards.length === 0) return;
    const now = new Date().toISOString();
    await onCreateStudySet({
      title: `${activeBundle.title} Deck`,
      courseCode: activeBundle.courseCode,
      sourceType: 'Handwritten / File',
      sourceExcerpt: activeBundle.plainSummary.slice(0, 400),
      optimalGuide: {
        bestStrategy: 'feynman_visual',
        strategyLabel: 'Smart Engine Active Recall',
        whyBestForTopic: 'Generated directly from your uploaded learning material.',
        estimatedStudyMinutes: Math.max(8, activeBundle.flashcards.length * 2),
        quickSummary: activeBundle.plainSummary.slice(0, 260),
        sections: activeBundle.keyConcepts.slice(0, 4).map((kc) => ({
          heading: kc.term,
          cueOrKey: activeBundle.courseCode,
          content: kc.plainExplanation,
        })),
        commonMistakes: [],
        memoryShortcuts: [],
      },
      cards: activeBundle.flashcards.map((c, idx) => ({
        id: `eng_c_${idx}_${Date.now()}`,
        term: c.front,
        definition: c.back,
        hint: c.hint,
        exampleOrFormula: '',
        repetitions: 0,
        intervalDays: 1,
        easeFactor: 2.5,
        nextReviewAt: now,
        lapses: 0,
      })),
      practiceTest: activeBundle.quizQuestions.map((q, idx) => ({
        id: `eng_q_${idx}`,
        kind: 'mcq',
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctOptionIndex,
        expectedAnswer: q.options[q.correctOptionIndex] || q.explanation,
        explanation: q.explanation,
      })),
    });
    setSavedNotice('Saved Flashcard Study Set');
    setTimeout(() => setSavedNotice(null), 2500);
  };

  const handleSaveAsShorts = async () => {
    if (!activeBundle || !onSaveStudyShorts || activeBundle.shortHooks.length === 0) return;
    await onSaveStudyShorts(
      activeBundle.shortHooks.map((s) => ({
        courseCode: activeBundle.courseCode,
        kind: 'concept_hook',
        topic: activeBundle.title,
        hookLine: s.hook,
        headline: s.hook,
        body: s.body,
        spokenScript: `${s.hook}. ${s.body} Key takeaway: ${s.takeaway}`,
        takeaway: s.takeaway,
        sourceLabel: activeBundle.sourceLabel,
        visualTheme: 'cobalt',
        durationSec: 45,
        isAiGenerated: true,
        mediaKind: 'none',
        sourceFormat: 'document',
      })),
    );
    setSavedNotice('Saved to Study Shorts Feed');
    setTimeout(() => setSavedNotice(null), 2500);
  };

  return (
    <section
      aria-label="Smart Learning Engine"
      className="space-y-3"
    >
      <form onSubmit={handleSubmitIngest} className="space-y-2">
        <div className="ivory-card flex items-center gap-1.5 sm:gap-2 rounded-2xl px-3 py-1.5 focus-within:ring-2 focus-within:ring-amber-500/45 transition-shadow">
          <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <input
            id="smart-engine-prompt"
            ref={promptInputRef}
            type="text"
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            placeholder="Ask, paste notes/code, or drop anything..."
            aria-label="Ask, paste, or upload any learning material"
            className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-stone-900 dark:text-slate-100 placeholder:text-stone-400 dark:placeholder:text-slate-400 focus:outline-none"
          />

          <div className="flex items-center gap-0.5 sm:gap-1 pl-1.5 border-l border-[#E5DAC1] dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => (onOpenGlobalDrop ? onOpenGlobalDrop() : fileInputRef.current?.click())}
              aria-label="Upload material or syllabus"
              title="Upload Material"
              className="p-1.5 rounded-lg text-stone-600 dark:text-slate-300 hover:text-amber-800 dark:hover:text-amber-300 hover:bg-amber-500/10 transition-colors"
            >
              <CloudUpload className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                promptInputRef.current?.focus();
                triggerVoiceInputForFocused();
              }}
              aria-label="Dictate topic with microphone"
              title="Dictate with Microphone"
              className="p-1.5 rounded-lg text-stone-600 dark:text-slate-300 hover:text-amber-800 dark:hover:text-amber-300 hover:bg-amber-500/10 transition-colors"
            >
              <Mic className="w-4 h-4" />
            </button>

            {onOpenCameraTutor && (
              <button
                type="button"
                onClick={onOpenCameraTutor}
                aria-label="Scan book, notes, or formula with camera"
                title="Scan / Capture"
                className="p-1.5 rounded-lg text-stone-600 dark:text-slate-300 hover:text-amber-800 dark:hover:text-amber-300 hover:bg-amber-500/10 transition-colors"
              >
                <Camera className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach PDF, image, audio, video, or code file"
              title="Attach File"
              className="p-1.5 rounded-lg text-stone-600 dark:text-slate-300 hover:text-amber-800 dark:hover:text-amber-300 hover:bg-amber-500/10 transition-colors"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.txt,.md,.py,.js,.ts,.tsx,.html,.css,.json,.csv,.ipynb,.docx,.rtf,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a,.mp4,.mov,.webm"
              className="hidden"
              onChange={(e) => {
                const list = Array.from(e.target.files || []);
                if (list.length > 0) {
                  setAttachedFiles((prev) => [...prev, ...list].slice(0, 4));
                }
                e.target.value = '';
              }}
            />

            <button
              type="submit"
              disabled={loading || (!promptText.trim() && attachedFiles.length === 0)}
              aria-label="Transform into study bundle"
              className="ml-0.5 w-10 h-10 aspect-square rounded-xl gold-metallic-btn disabled:opacity-45 flex items-center justify-center transition-all shrink-0"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {savedNotice && (
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            ✓ {savedNotice}
          </p>
        )}

        {attachedFiles.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-700 dark:text-slate-300 px-1">
            <FileUp className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
            {attachedFiles.map((f, idx) => (
              <span key={`${f.name}-${idx}`} className="inline-flex items-center gap-1 font-medium">
                {f.name}
                <button
                  type="button"
                  onClick={() => setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label={`Remove ${f.name}`}
                  className="text-stone-400 hover:text-rose-600"
                >
                  <X className="w-3 h-3" />
                </button>
                {idx < attachedFiles.length - 1 && <span aria-hidden="true">·</span>}
              </span>
            ))}
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400 px-1">
            {error}
          </p>
        )}
      </form>

      {/* Upload-Once Canonical Learning Bundle Switcher */}
      {activeBundle && (
        <div className="ivory-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-stone-900 dark:text-white truncate">
                {activeBundle.title}
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-slate-400 truncate">
                {activeBundle.courseCode} · {activeBundle.sourceLabel} · Uploaded once
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSaveAsNote}
                className="text-xs font-semibold text-amber-800 dark:text-amber-300 hover:underline"
              >
                + Save Note
              </button>
              <button
                type="button"
                onClick={() => onBundleChange(null)}
                aria-label="Close active learning bundle"
                className="text-xs text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white"
              >
                Clear
              </button>
            </div>
          </div>

          {/* 8 Learning Mode Tabs */}
          <div
            role="tablist"
            aria-label="Switch learning experience without re-uploading"
            className="flex flex-wrap gap-1.5"
          >
            {MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const selected = activeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveMode(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    selected
                      ? 'bg-stone-900 dark:bg-amber-500/20 text-[#FAF7F0] dark:text-amber-200 border-stone-900 dark:border-amber-400/60'
                      : 'bg-white/80 dark:bg-slate-900 text-stone-700 dark:text-slate-300 border-[#DFD2B5] dark:border-slate-800 hover:bg-amber-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Modality Output Panel */}
          <div className="rounded-xl border border-[#E5DAC1] dark:border-slate-800 bg-white/75 dark:bg-slate-900/70 p-3.5 space-y-3">
            {activeMode === 'notes' && (
              <div className="space-y-3">
                <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {activeBundle.plainSummary}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {activeBundle.keyConcepts.map((kc, i) => (
                    <div
                      key={`${kc.term}-${i}`}
                      className="p-3 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1"
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{kc.term}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {kc.plainExplanation}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Why it matters: {kc.whyItMatters}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeMode === '3d' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    3D Interactive Model Ready
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {activeBundle.threeDPrompt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onRecordDnaSignal?.('visual_3d', activeBundle.title, true);
                    onOpen3DWithPrompt(activeBundle.threeDPrompt);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 shrink-0"
                >
                  <Box className="w-3.5 h-3.5" />
                  Launch Explodable 3D Twin
                </button>
              </div>
            )}

            {activeMode === 'audio' && (
              <div className="space-y-2.5">
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {activeBundle.audioLessonScript}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (isSpeaking) {
                        stopSpeaking();
                      } else {
                        onRecordDnaSignal?.('audio_story', activeBundle.title, true);
                        void speak(activeBundle.audioLessonScript);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-cyan-600 text-white"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    {isSpeaking ? 'Stop Audio' : 'Listen Right Now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAudioCoach(activeBundle.title, activeBundle.courseCode)}
                    className="text-xs font-semibold text-blue-700 dark:text-cyan-300 hover:underline"
                  >
                    Open Interactive Audio Story Coach →
                  </button>
                </div>
              </div>
            )}

            {activeMode === 'mindmap' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {activeBundle.mindMapNodes.map((node, idx) => (
                  <div
                    key={`${node.id}-${idx}`}
                    className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      {idx + 1}. {node.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {node.relation}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {activeMode === 'shorts' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {activeBundle.shortHooks.map((sh, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1"
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{sh.hook}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{sh.body}</p>
                      <p className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                        Takeaway: {sh.takeaway}
                      </p>
                    </div>
                  ))}
                </div>
                {onSaveStudyShorts && (
                  <button
                    type="button"
                    onClick={handleSaveAsShorts}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800"
                  >
                    <Flame className="w-3.5 h-3.5" />
                    Save to Study Shorts Feed
                  </button>
                )}
              </div>
            )}

            {activeMode === 'flashcards' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activeBundle.flashcards.map((card, idx) => {
                    const flipped = flippedCardIdx === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setFlippedCardIdx(flipped ? null : idx);
                          onRecordDnaSignal?.('flashcards', card.front, true);
                        }}
                        className="text-left p-3 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-cyan-500/60 transition-colors space-y-1"
                      >
                        <p className="text-[10px] font-mono uppercase text-slate-400">
                          Card {idx + 1} · {flipped ? 'Answer' : 'Prompt (Tap to flip)'}
                        </p>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          {flipped ? card.back : card.front}
                        </p>
                        {!flipped && card.hint && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Hint: {card.hint}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
                {onCreateStudySet && (
                  <button
                    type="button"
                    onClick={handleSaveAsDeck}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Save as Spaced Repetition Study Set
                  </button>
                )}
              </div>
            )}

            {activeMode === 'code' && (
              <div className="space-y-2.5">
                {activeBundle.codeSnippetHtml ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {activeBundle.codeSnippetTitle}
                      </p>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Sandboxed Live Preview
                      </span>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                      <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-[11px] font-mono overflow-auto max-h-60 border border-slate-800">
                        <code>{activeBundle.codeSnippetHtml}</code>
                      </pre>
                      <iframe
                        title={activeBundle.codeSnippetTitle}
                        sandbox="allow-scripts"
                        srcDoc={activeBundle.codeSnippetHtml}
                        className="w-full h-60 rounded-lg bg-white border border-slate-200 dark:border-slate-800"
                      />
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    No code demo generated for this topic. Open Visual Lab → Code Sandbox to run HTML, CSS, JS, or Python directly.
                  </p>
                )}
              </div>
            )}

            {activeMode === 'quiz' && (
              <div className="space-y-3">
                {activeBundle.quizQuestions.map((q, qIdx) => {
                  const chosen = quizSelections[qIdx];
                  const answered = typeof chosen === 'number';
                  const isCorrect = answered && chosen === q.correctOptionIndex;
                  return (
                    <div
                      key={qIdx}
                      className="p-3 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {qIdx + 1}. {q.prompt}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {q.options.map((opt, oIdx) => {
                          const selected = chosen === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => {
                                setQuizSelections((prev) => ({ ...prev, [qIdx]: oIdx }));
                                onRecordDnaSignal?.(
                                  'socratic_ai',
                                  activeBundle.title,
                                  oIdx === q.correctOptionIndex,
                                );
                              }}
                              className={`text-left px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                                !answered
                                  ? 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-200'
                                  : oIdx === q.correctOptionIndex
                                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 font-semibold'
                                    : selected
                                      ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/15 text-rose-900 dark:text-rose-200'
                                      : 'border-slate-200 dark:border-slate-800 text-slate-400'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span
                            className={
                              isCorrect
                                ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                                : 'text-rose-700 dark:text-rose-300 font-medium'
                            }
                          >
                            {isCorrect ? 'Mastered! ' : 'Not quite — '}
                            {q.explanation}
                          </span>
                          {!isCorrect && (
                            <button
                              type="button"
                              disabled={reexplainLoading}
                              onClick={() =>
                                void handleTriggerAdaptiveReexplain(q.prompt, 'visual_analogy')
                              }
                              className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-cyan-300 hover:underline"
                            >
                              <RefreshCw className={`w-3 h-3 ${reexplainLoading ? 'animate-spin' : ''}`} />
                              Explain Differently
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {reexplainData && (
                  <div className="p-3 rounded-lg border border-cyan-500/40 bg-cyan-50/70 dark:bg-cyan-500/10 space-y-1.5 text-xs">
                    <p className="font-bold text-slate-900 dark:text-white">
                      Adaptive Re-Explanation
                    </p>
                    <p className="text-slate-700 dark:text-slate-200">
                      {reexplainData.alternativeExplanation}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">
                      Example: {reexplainData.concreteExample}
                    </p>
                    <p className="font-semibold text-cyan-800 dark:text-cyan-300">
                      Memory Anchor: {reexplainData.memoryAnchor}
                    </p>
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
