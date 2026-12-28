import { useEffect, useMemo, useState } from 'react';
import {
  Accessibility,
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  Box,
  CheckCircle2,
  Circle,
  Compass,
  ExternalLink,
  FileText,
  Flame,
  Gamepad2,
  Headphones,
  Layers,
  ListChecks,
  Loader2,
  Play,
  Repeat,
  RotateCw,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  Zap,
} from 'lucide-react';
import { safeFetchJson } from '../lib/safeFetchJson';
import type {
  Course,
  DevResourceItem,
  LearnerStyle,
  ModuleGuide,
  PedagogyTechniqueId,
  RoadmapStage,
  RoadmapVerifiedResource,
  SpacedRepetitionCard,
  StudyRoadmap,
  StudySetRecord,
} from '../types';
import { useAccessibility } from './AccessibilityContext';
import { MathText } from './MathText';

interface StudyRoadmapPanelProps {
  courses: Course[];
  modules?: ModuleGuide[];
  roadmaps: StudyRoadmap[];
  existingDevResources: DevResourceItem[];
  onCreateRoadmap: (roadmap: Omit<StudyRoadmap, 'id' | 'createdAt'>) => Promise<string>;
  onUpdateRoadmap: (
    roadmapId: string,
    updates: { stages?: RoadmapStage[]; resourcesAddedCount?: number },
  ) => Promise<void>;
  onDeleteRoadmap: (roadmapId: string) => Promise<void>;
  onAddDevResource: (
    resource: Omit<DevResourceItem, 'id' | 'createdAt' | 'isBuiltIn'>,
  ) => Promise<string>;
  onCreateStudySet: (studySet: Omit<StudySetRecord, 'id' | 'createdAt'>) => Promise<string>;
  onOpenAudioCoach: (topic: string, courseCode?: string) => void;
  onOpenResourceLibrary: (query?: string) => void;
  onOpenStudySetsTab: () => void;
  onOpenShorts?: () => void;
  onOpenBossRush?: () => void;
  onOpenVisualLab?: () => void;
  onLogStudyActivity: (source: 'roadmap' | 'library' | 'tutor', label: string, xp: number) => void;
}

const PEDAGOGY_LABELS: Record<PedagogyTechniqueId, string> = {
  kaizen: 'Kaizen (改善) · Daily Micro-Win',
  kumon_scaffolding: 'Kumon Incremental Mastery',
  radical_chunking: 'Radical Pattern Chunking',
  bansho_visual: 'Bansho (板書) · Visual Map',
  hansei_cuotiben: 'Cuòtíběn (錯題本) · Error Log',
  spaced_repetition: 'SM-2 Spaced Repetition',
};

const LEARNING_STYLE_CARDS: Array<{
  id: LearnerStyle;
  title: string;
  tagline: string;
  experienceLabel: string;
  icon: typeof Compass;
}> = [
  {
    id: 'visual',
    title: 'Visual Mapper',
    tagline: 'Interactive SVG constellation map, blueprints & 3D links',
    experienceLabel: 'Visual Map',
    icon: Layers,
  },
  {
    id: 'auditory',
    title: 'Audio Storyteller',
    tagline: 'Auto-playing story playlist, live MC voice & talk-back',
    experienceLabel: 'Audio Playlist',
    icon: Headphones,
  },
  {
    id: 'hands_on',
    title: 'Hands-On Arcade',
    tagline: '10-min speed wins, recall puzzles & 60s Boss Rush',
    experienceLabel: 'Fun Drills',
    icon: Gamepad2,
  },
  {
    id: 'reading',
    title: '60s Flip Cards',
    tagline: 'Sticky-hook flashcards, chunked notes & SM-2 deck',
    experienceLabel: 'Flip Deck',
    icon: BookOpen,
  },
];

const SAMPLE_SYLLABUS_TEXT = `Week 1: Python Foundations — Variables, lists, dictionaries & list comprehensions
Week 2: Probability & Bayes Intuition — Conditional probability, prior vs posterior belief updates
Week 3: Linear Algebra & Vectors — Dot products, cosine similarity & matrix transformations
Week 4: Gradient Descent & Neural Nets — Loss surfaces, backpropagation & activation functions
Week 5: Transformers & Attention — Query, Key, Value projections & context windows`;

export function StudyRoadmapPanel({
  courses,
  modules = [],
  roadmaps,
  existingDevResources,
  onCreateRoadmap,
  onUpdateRoadmap,
  onDeleteRoadmap,
  onAddDevResource,
  onCreateStudySet,
  onOpenAudioCoach,
  onOpenResourceLibrary,
  onOpenStudySetsTab,
  onOpenShorts,
  onOpenBossRush,
  onOpenVisualLab,
  onLogStudyActivity,
}: StudyRoadmapPanelProps) {
  const {
    announce,
    speak,
    stopSpeaking,
    isSpeaking,
    speechRate,
    setSpeechRate,
    dyslexiaFriendly,
    setDyslexiaFriendly,
    simplifiedFocusMode,
    setSimplifiedFocusMode,
  } = useAccessibility();

  const [selectedRoadmapId, setSelectedRoadmapId] = useState<string>('');
  const [topicGoal, setTopicGoal] = useState('');
  const [syllabusText, setSyllabusText] = useState('');
  const [selectedModuleId, setSelectedModuleId] = useState('');
  const [courseCode, setCourseCode] = useState('AUTO');
  const [learnerStyle, setLearnerStyle] = useState<LearnerStyle>('visual');
  const [experienceMode, setExperienceMode] = useState<LearnerStyle>('visual');
  const [minutesPerDay, setMinutesPerDay] = useState<number>(20);
  const [syllabusFile, setSyllabusFile] = useState<File | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showAssistiveOptions, setShowAssistiveOptions] = useState(false);
  const [assistiveOptions, setAssistiveOptions] = useState({
    screenReaderScripts: true,
    dyslexiaSpacing: dyslexiaFriendly,
    stepFocusMode: simplifiedFocusMode,
    shortChunks: true,
  });

  const [generating, setGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectedStageIdx, setSelectedStageIdx] = useState<number>(0);
  const [reflectionDrafts, setReflectionDrafts] = useState<Record<string, string>>({});
  const [recallAnswers, setRecallAnswers] = useState<Record<string, string>>({});
  const [revealedPrompts, setRevealedPrompts] = useState<Record<string, boolean>>({});
  const [cardIndex, setCardIndex] = useState<number>(0);
  const [cardFlipped, setCardFlipped] = useState<boolean>(false);
  const [playlistActive, setPlaylistActive] = useState<boolean>(false);
  const [creatingDeck, setCreatingDeck] = useState(false);
  const [showAllStagesList, setShowAllStagesList] = useState(false);

  const activeRoadmap = useMemo(
    () => roadmaps.find((r) => r.id === selectedRoadmapId) || roadmaps[0] || null,
    [roadmaps, selectedRoadmapId],
  );

  // Sync the interactive experience mode to the roadmap's tailored style when switching roadmaps
  useEffect(() => {
    if (activeRoadmap?.learnerStyle) {
      setExperienceMode(activeRoadmap.learnerStyle);
    }
    setSelectedStageIdx(0);
    setCardIndex(0);
    setCardFlipped(false);
    setPlaylistActive(false);
  }, [activeRoadmap?.id, activeRoadmap?.learnerStyle]);

  const activeStages = activeRoadmap?.stages || [];
  const safeStageIdx = Math.min(selectedStageIdx, Math.max(0, activeStages.length - 1));
  const currentStage = activeStages[safeStageIdx] || null;

  const completedStagesCount = useMemo(
    () => activeStages.filter((s) => s.completed).length,
    [activeStages],
  );

  const starterCards = activeRoadmap?.starterCards || [];
  const safeCardIdx = Math.min(cardIndex, Math.max(0, starterCards.length - 1));
  const currentCard = starterCards[safeCardIdx] || null;

  const handleLoadLibraryModule = (moduleId: string) => {
    setSelectedModuleId(moduleId);
    const mod = modules.find((m) => m.id === moduleId);
    if (!mod) return;
    setTopicGoal(mod.title);
    if (mod.courseCode) setCourseCode(mod.courseCode);
    const unitLines = (mod.topicBreakdowns || [])
      .map((t, i) => `Unit ${i + 1}: ${t.topic} — ${t.keyTakeaway || t.plainEnglish}`)
      .join('\n');
    const summaryBlock = [
      mod.overview,
      mod.learningObjectives?.length
        ? `Objectives: ${mod.learningObjectives.join('; ')}`
        : '',
      unitLines,
    ]
      .filter(Boolean)
      .join('\n\n');
    setSyllabusText(summaryBlock || mod.extractedTextPreview || mod.title);
    setStatusMessage(`Loaded "${mod.title}" from your Library. Pick a learning style and build!`);
  };

  const handleLoadSampleSyllabus = () => {
    setTopicGoal('Applied AI, Python & Transformers');
    setSyllabusText(SAMPLE_SYLLABUS_TEXT);
    setCourseCode('AIL1001');
    setErrorMessage(null);
    setStatusMessage('Loaded sample syllabus. Choose your learning style and click Map My Syllabus.');
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!syllabusFile && !topicGoal.trim() && !syllabusText.trim()) {
      setErrorMessage(
        'Upload a syllabus file (.pdf, .txt, .md), load one from Library, or enter a topic goal.',
      );
      return;
    }

    setGenerating(true);
    try {
      const needsList = [
        assistiveOptions.screenReaderScripts && 'TalkBack/screen-reader plain-English audio scripts',
        assistiveOptions.dyslexiaSpacing && 'Easy-read dyslexia-friendly spacing',
        assistiveOptions.stepFocusMode && 'One-step switch-scanning focus',
        assistiveOptions.shortChunks && 'Short low-overload micro-chunks',
      ]
        .filter(Boolean)
        .join('; ');

      if (assistiveOptions.dyslexiaSpacing && !dyslexiaFriendly) {
        setDyslexiaFriendly(true);
      }
      if (assistiveOptions.stepFocusMode && !simplifiedFocusMode) {
        setSimplifiedFocusMode(true);
      }

      const formData = new FormData();
      if (syllabusFile) formData.append('file', syllabusFile);
      formData.append('topicGoal', topicGoal.trim());
      formData.append('syllabusText', syllabusText.trim());
      formData.append('courseCode', courseCode);
      formData.append('learnerStyle', learnerStyle);
      formData.append('minutesPerDay', String(minutesPerDay));
      formData.append('assistiveNeeds', needsList);
      formData.append(
        'courses',
        JSON.stringify(courses.map((c) => ({ code: c.code, title: c.title }))),
      );

      const { ok, data: generated } = await safeFetchJson<{
        title: string;
        courseCode: string;
        topicGoal: string;
        sourceLabel: string;
        learnerStyle: LearnerStyle;
        assistiveModeNotes: string;
        topicSummary: string;
        detectedSyllabusUnits: string[];
        stages: RoadmapStage[];
        verifiedResources: RoadmapVerifiedResource[];
        starterCards: StudyRoadmap['starterCards'];
      }>('/api/roadmap/generate', {
        method: 'POST',
        body: formData,
      });

      if (!ok) {
        throw new Error(generated.error || 'Failed to map syllabus.');
      }

      // Auto-save verified sources to user's Dev & AI Resource Library
      const knownUrls = new Set(existingDevResources.map((r) => r.url.trim().toLowerCase()));
      let addedCount = 0;
      for (const resItem of generated.verifiedResources || []) {
        const normalizedUrl = String(resItem.url || '').trim().toLowerCase();
        if (!normalizedUrl || knownUrls.has(normalizedUrl)) continue;
        knownUrls.add(normalizedUrl);
        try {
          await onAddDevResource({
            title: resItem.title,
            url: resItem.url,
            category: resItem.category,
            description: `${resItem.whyRecommended} (Auto-curated for "${generated.title}")`,
            tags: [generated.courseCode, resItem.domain, 'Verified Source', 'Syllabus Map'],
            learnerFit: resItem.learnerFit?.length ? resItem.learnerFit : [learnerStyle],
            level: 'All Levels',
            howToUseSteps: [
              `Open ${resItem.domain} and study the section aligned with ${generated.title}.`,
              'Summarize 3 takeaways using your preferred learning style.',
              'Review in Study Sets at Day 1, Day 3, Day 7, and Day 21 intervals.',
            ],
          });
          addedCount += 1;
        } catch {
          // continue cleanly
        }
      }

      const newId = await onCreateRoadmap({
        ...generated,
        resourcesAddedCount: addedCount,
      });

      setSelectedRoadmapId(newId);
      setExperienceMode(generated.learnerStyle || learnerStyle);
      setSelectedStageIdx(0);
      setTopicGoal('');
      setSyllabusText('');
      setSyllabusFile(null);
      setSelectedModuleId('');

      const msg = `Mapped "${generated.title}" into ${generated.stages.length} interactive stages tailored to ${learnerStyle.replace('_', '-')} learning, plus ${addedCount} verified Library resource${addedCount === 1 ? '' : 's'}.`;
      setStatusMessage(msg);
      announce(msg, true);
      onLogStudyActivity('roadmap', `Mapped Syllabus: ${generated.title}`, 60);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to map syllabus.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleStageCompleted = async (roadmap: StudyRoadmap, stageNumber: number) => {
    const nextStages = roadmap.stages.map((st) =>
      st.stageNumber === stageNumber ? { ...st, completed: !st.completed } : st,
    );
    await onUpdateRoadmap(roadmap.id, { stages: nextStages });
    const updated = nextStages.find((s) => s.stageNumber === stageNumber);
    if (updated?.completed) {
      announce(`Stage ${stageNumber}: ${updated.title} mastered!`, true);
      onLogStudyActivity('roadmap', `Mastered Syllabus Stage: ${updated.title}`, 40);
    }
  };

  const handleSaveReflection = async (roadmap: StudyRoadmap, stageNumber: number) => {
    const key = `${roadmap.id}_${stageNumber}`;
    const note = (reflectionDrafts[key] ?? '').trim();
    if (!note) return;
    const nextStages = roadmap.stages.map((st) =>
      st.stageNumber === stageNumber ? { ...st, reflectionNote: note } : st,
    );
    await onUpdateRoadmap(roadmap.id, { stages: nextStages });
    setStatusMessage(`Saved aha insight for Stage ${stageNumber}.`);
    announce(`Saved reflection note for Stage ${stageNumber}.`);
  };

  const handlePlayStageAudio = async (idx: number, autoAdvance = false) => {
    const st = activeStages[idx];
    if (!st) {
      setPlaylistActive(false);
      return;
    }
    setSelectedStageIdx(idx);
    setPlaylistActive(true);
    await speak(
      `Stage ${st.stageNumber}: ${st.title}. ${st.auditoryScript}`,
      { hd: true },
    );
    if (autoAdvance && idx + 1 < activeStages.length) {
      // Keep simple explicit user control after single read unless they tap Next
      setPlaylistActive(false);
    } else {
      setPlaylistActive(false);
    }
  };

  const handleCreateSpacedRepetitionDeck = async (roadmap: StudyRoadmap) => {
    if (creatingDeck) return;
    setCreatingDeck(true);
    setErrorMessage(null);
    try {
      const nowIso = new Date().toISOString();
      const cards: SpacedRepetitionCard[] = (roadmap.starterCards || []).map((c, idx) => ({
        id: `rm_card_${Date.now()}_${idx}`,
        term: c.term,
        definition: c.definition,
        hint: c.hint,
        ...(c.exampleOrFormula ? { exampleOrFormula: c.exampleOrFormula } : {}),
        easeFactor: 2.5,
        intervalDays: 1,
        repetitions: 0,
        lapses: 0,
        nextReviewAt: nowIso,
      }));

      await onCreateStudySet({
        title: `${roadmap.title} · Spaced Repetition Deck`,
        courseCode: roadmap.courseCode || 'GENERAL',
        sourceType: 'StudyTrack Library',
        sourceExcerpt: roadmap.topicSummary,
        optimalGuide: {
          bestStrategy: 'feynman_visual',
          strategyLabel: 'Visual Bansho + SM-2 Spaced Repetition',
          whyBestForTopic:
            'Combines memorable analogies, visual diagrams, and spaced recall intervals.',
          estimatedStudyMinutes: Math.max(
            20,
            roadmap.stages.reduce((s, st) => s + (st.estimatedMinutes || 20), 0),
          ),
          quickSummary: roadmap.topicSummary,
          sections: roadmap.stages.slice(0, 5).map((st) => ({
            heading: `Stage ${st.stageNumber}: ${st.title}`,
            cueOrKey: st.methodTitle,
            content: `${st.focusOutcome}\nQuick Win: ${st.kaizenMicroStep}`,
            exampleOrFormula: st.radicalDecomposition,
          })),
          commonMistakes: roadmap.stages.map((s) => s.errorReflectionPrompt).slice(0, 5),
          memoryShortcuts: roadmap.stages.map((s) => s.radicalDecomposition).slice(0, 5),
        },
        cards,
        practiceTest: roadmap.stages.slice(0, 4).map((st, idx) => ({
          id: `rm_q_${idx}`,
          kind: 'written' as const,
          prompt: st.activeRecallQuestions[0] || `Explain ${st.title} in your own words.`,
          expectedAnswer: st.focusOutcome,
          explanation: st.methodExplanation,
        })),
      });

      onLogStudyActivity('tutor', `Created SRS Deck from Syllabus: ${roadmap.title}`, 35);
      announce('Saved Spaced Repetition Deck from your mapped syllabus.', true);
      onOpenStudySetsTab();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not save Study Set.');
    } finally {
      setCreatingDeck(false);
    }
  };

  // Interactive SVG Node Layout coordinates across a clean 720x260 viewBox
  const svgNodes = useMemo(() => {
    const count = activeStages.length;
    if (count === 0) return [];
    const paddingX = 82;
    const width = 720 - paddingX * 2;
    return activeStages.map((stage, i) => {
      const x = count === 1 ? 360 : paddingX + (width * i) / (count - 1);
      const y = i % 2 === 0 ? 92 : 168;
      return { stage, idx: i, x, y };
    });
  }, [activeStages]);

  return (
    <div className="space-y-5">
      {/* 1. Syllabus Upload & Learning-Style Builder */}
      <section className="rounded-2xl border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-slate-950/85 p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight text-balance">
              Upload Syllabus &amp; Map Your Unforgettable Learning Path
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              Drop any PDF or course syllabus, pick how your brain learns best, and turn dry units
              into an interactive visual map, story-style audio playlist, quick-win drills, or 60s
              flip cards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleLoadSampleSyllabus}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/20 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Try Sample Syllabus
            </button>
            <button
              type="button"
              onClick={() => onOpenResourceLibrary()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <BookMarked className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Verified Library ({existingDevResources.length})
            </button>
          </div>
        </div>

        <form onSubmit={handleGenerate} className="space-y-4">
          {/* Step A: Learning Style Selector Cards */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              1. Pick how you learn fastest &amp; remember best
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {LEARNING_STYLE_CARDS.map((card) => {
                const Icon = card.icon;
                const active = learnerStyle === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setLearnerStyle(card.id)}
                    aria-pressed={active}
                    className={`text-left rounded-xl border p-3 transition-all flex items-start gap-2.5 ${
                      active
                        ? 'border-cyan-500 bg-cyan-50/70 dark:bg-cyan-500/15 ring-1 ring-cyan-500/40'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-cyan-600 text-white'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                        {card.title}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug mt-0.5">
                        {card.tagline}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step B: Drag-and-Drop Upload + Library Picker + Topic Goal */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-5 space-y-1.5">
              <label
                htmlFor="roadmap-syllabus-file"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                2. Upload Syllabus (.pdf, .txt, .md, .csv, .json)
              </label>
              <label
                htmlFor="roadmap-syllabus-file"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) setSyllabusFile(dropped);
                }}
                className={`flex items-center justify-between gap-2 rounded-xl border-2 border-dashed px-3.5 py-3 text-xs cursor-pointer transition-colors ${
                  isDraggingFile
                    ? 'border-cyan-500 bg-cyan-50/70 dark:bg-cyan-500/15 text-cyan-900 dark:text-cyan-100'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:border-cyan-500'
                }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Upload className="w-4 h-4 text-cyan-600 dark:text-cyan-300 shrink-0" />
                  <span className="truncate font-medium">
                    {syllabusFile
                      ? syllabusFile.name
                      : 'Drop syllabus file here or click to browse'}
                  </span>
                </span>
                {syllabusFile && (
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.preventDefault();
                      setSyllabusFile(null);
                    }}
                    className="text-rose-600 dark:text-rose-400 font-semibold shrink-0"
                  >
                    Clear
                  </button>
                )}
                <input
                  id="roadmap-syllabus-file"
                  type="file"
                  accept=".pdf,.txt,.md,.csv,.json"
                  className="sr-only"
                  onChange={(e) => setSyllabusFile(e.target.files?.[0] || null)}
                />
              </label>

              {modules.length > 0 && (
                <div className="pt-1">
                  <select
                    aria-label="Or import an existing uploaded PDF or module from Library"
                    value={selectedModuleId}
                    onChange={(e) => handleLoadLibraryModule(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <option value="">Or pick an already-uploaded Library PDF ({modules.length})...</option>
                    {modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.courseCode} · {m.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-7 space-y-1">
                  <label
                    htmlFor="roadmap-topic-goal"
                    className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    Course / Topic Goal
                  </label>
                  <input
                    id="roadmap-topic-goal"
                    type="text"
                    value={topicGoal}
                    onChange={(e) => setTopicGoal(e.target.value)}
                    placeholder="e.g., Probability & Statistics, Python OOP, React Hooks..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                  />
                </div>

                <div className="sm:col-span-3 space-y-1">
                  <label
                    htmlFor="roadmap-course-select"
                    className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    Course Tag
                  </label>
                  <select
                    id="roadmap-course-select"
                    value={courseCode}
                    onChange={(e) => setCourseCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="AUTO">Auto</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label
                    htmlFor="roadmap-daily-minutes"
                    className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    Pace
                  </label>
                  <select
                    id="roadmap-daily-minutes"
                    value={minutesPerDay}
                    onChange={(e) => setMinutesPerDay(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
                  >
                    <option value={15}>15m</option>
                    <option value={20}>20m</option>
                    <option value={30}>30m</option>
                    <option value={45}>45m</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="roadmap-syllabus-text"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Paste Weekly Topics or Exam Outline (optional if uploading PDF)
                </label>
                <textarea
                  id="roadmap-syllabus-text"
                  rows={2}
                  value={syllabusText}
                  onChange={(e) => setSyllabusText(e.target.value)}
                  placeholder="Week 1: Vectors & Matrices · Week 2: Derivatives · Week 3: Neural Nets..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                />
              </div>
            </div>
          </div>

          {/* Optional Assistive Accommodations Drawer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => setShowAssistiveOptions((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              <Accessibility className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
              {showAssistiveOptions
                ? 'Hide assistive & focus options'
                : 'Assistive device & dyslexia options'}
            </button>

            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] text-xs font-bold rounded-xl bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Mapping Your Syllabus...
                </>
              ) : (
                <>
                  <Compass className="w-4 h-4" />
                  Map My Syllabus ({LEARNING_STYLE_CARDS.find((c) => c.id === learnerStyle)?.experienceLabel})
                </>
              )}
            </button>
          </div>

          {showAssistiveOptions && (
            <fieldset className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assistiveOptions.screenReaderScripts}
                  onChange={(e) =>
                    setAssistiveOptions((p) => ({ ...p, screenReaderScripts: e.target.checked }))
                  }
                />
                <span>TalkBack Audio Scripts</span>
              </label>
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assistiveOptions.dyslexiaSpacing}
                  onChange={(e) =>
                    setAssistiveOptions((p) => ({ ...p, dyslexiaSpacing: e.target.checked }))
                  }
                />
                <span>Easy-Read Spacing</span>
              </label>
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assistiveOptions.stepFocusMode}
                  onChange={(e) =>
                    setAssistiveOptions((p) => ({ ...p, stepFocusMode: e.target.checked }))
                  }
                />
                <span>Switch 1-Step Focus</span>
              </label>
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assistiveOptions.shortChunks}
                  onChange={(e) =>
                    setAssistiveOptions((p) => ({ ...p, shortChunks: e.target.checked }))
                  }
                />
                <span>Short Micro-Chunks</span>
              </label>
            </fieldset>
          )}

          {errorMessage && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 rounded-xl px-3 py-2"
            >
              {errorMessage}
            </p>
          )}

          {statusMessage && (
            <p
              role="status"
              className="text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 rounded-xl px-3 py-2"
            >
              {statusMessage}
            </p>
          )}
        </form>
      </section>

      {/* 2. Mapped Syllabus Interactive Experience Studio */}
      {roadmaps.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/75 p-8 text-center space-y-2.5">
          <Compass className="w-8 h-8 text-cyan-600 dark:text-cyan-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No syllabus mapped yet — upload one or test the sample above
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Once mapped, switch anytime between Visual Constellation Map, Audio Story Playlist,
            Fun Recall Drills, and 60s Flip Cards.
          </p>
        </div>
      ) : (
        activeRoadmap && (
          <div className="space-y-4">
            {/* Saved Syllabus Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {roadmaps.map((rm) => {
                  const isActive = rm.id === activeRoadmap.id;
                  return (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => setSelectedRoadmapId(rm.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 border-cyan-400/60'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-cyan-400/50'
                      }`}
                    >
                      {rm.courseCode} · {rm.title}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => void onDeleteRoadmap(activeRoadmap.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg border border-slate-200 dark:border-slate-800"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Map
              </button>
            </div>

            {/* Active Mapped Syllabus Hub */}
            <section className="rounded-2xl border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-slate-950/85 p-4 sm:p-6 space-y-5">
              {/* Header + Live Experience Mode Switcher */}
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-cyan-300">
                    <span className="font-mono font-semibold">{activeRoadmap.courseCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeRoadmap.sourceLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums font-medium">
                      {completedStagesCount}/{activeStages.length} Mastered
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                    {activeRoadmap.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeRoadmap.topicSummary}
                  </p>
                </div>

                {/* Instant Learning-Style Switcher */}
                <div
                  role="tablist"
                  aria-label="Switch learning experience style"
                  className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full shrink-0"
                >
                  {LEARNING_STYLE_CARDS.map((card) => {
                    const Icon = card.icon;
                    const active = experienceMode === card.id;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setExperienceMode(card.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
                        {card.experienceLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* MODE 1: VISUAL CONSTELLATION MAP (Two-Zone Split) */}
              {experienceMode === 'visual' && activeStages.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                  {/* Left 7 Cols: Interactive SVG Constellation Canvas */}
                  <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/75 p-4 flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          Interactive Syllabus Journey Map
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Click any milestone node to inspect its visual blueprint &amp; sticky analogy
                        </p>
                      </div>
                      {onOpenVisualLab && (
                        <button
                          type="button"
                          onClick={onOpenVisualLab}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-lime-600/15 text-lime-800 dark:text-lime-300 border border-lime-500/40 hover:bg-lime-600/25 whitespace-nowrap shrink-0"
                        >
                          <Box className="w-3.5 h-3.5" />
                          Open 3D Visual Lab
                        </button>
                      )}
                    </div>

                    <div className="w-full overflow-x-auto">
                      <svg
                        viewBox="0 0 720 260"
                        className="w-full min-w-[540px] h-auto"
                        role="img"
                        aria-label="Interactive syllabus mastery map"
                      >
                        <defs>
                          <linearGradient id="roadmap-line-grad" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="#0284c7" />
                            <stop offset="100%" stopColor="#10b981" />
                          </linearGradient>
                        </defs>

                        {/* Background Grid Lines */}
                        {[65, 130, 195].map((gy) => (
                          <line
                            key={gy}
                            x1="24"
                            y1={gy}
                            x2="696"
                            y2={gy}
                            stroke="currentColor"
                            strokeOpacity="0.08"
                            strokeDasharray="4 4"
                          />
                        ))}

                        {/* Connecting Curved Paths */}
                        {svgNodes.slice(0, -1).map((node, i) => {
                          const next = svgNodes[i + 1];
                          const midX = (node.x + next.x) / 2;
                          const done = node.stage.completed && next.stage.completed;
                          return (
                            <path
                              key={`edge_${node.stage.stageNumber}`}
                              d={`M ${node.x} ${node.y} C ${midX} ${node.y}, ${midX} ${next.y}, ${next.x} ${next.y}`}
                              fill="none"
                              stroke={done ? 'url(#roadmap-line-grad)' : '#64748b'}
                              strokeOpacity={done ? 0.95 : 0.45}
                              strokeWidth={done ? 3.5 : 2.5}
                              strokeDasharray={done ? undefined : '6 5'}
                            />
                          );
                        })}

                        {/* Clickable Nodes */}
                        {svgNodes.map(({ stage, idx, x, y }) => {
                          const isSelected = idx === safeStageIdx;
                          const isDone = stage.completed;
                          const shortTitle =
                            stage.title.length > 20
                              ? `${stage.title.slice(0, 19)}…`
                              : stage.title;
                          return (
                            <g
                              key={stage.stageNumber}
                              transform={`translate(${x}, ${y})`}
                              onClick={() => setSelectedStageIdx(idx)}
                              className="cursor-pointer"
                              role="button"
                              tabIndex={0}
                              aria-label={`Stage ${stage.stageNumber}: ${stage.title}`}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedStageIdx(idx);
                                }
                              }}
                            >
                              {isSelected && (
                                <circle
                                  r="32"
                                  fill="none"
                                  stroke="#06b6d4"
                                  strokeWidth="2.5"
                                  strokeOpacity="0.85"
                                />
                              )}
                              <circle
                                r="24"
                                fill={
                                  isDone
                                    ? '#059669'
                                    : isSelected
                                      ? '#0284c7'
                                      : '#1e293b'
                                }
                                stroke={isDone ? '#6ee7b7' : isSelected ? '#67e8f9' : '#475569'}
                                strokeWidth="2.5"
                              />
                              <text
                                textAnchor="middle"
                                dy="5"
                                fill="#ffffff"
                                fontSize="13"
                                fontWeight="700"
                              >
                                {isDone ? '✓' : stage.stageNumber}
                              </text>
                              <text
                                textAnchor="middle"
                                y={y < 130 ? -36 : 44}
                                fill="currentColor"
                                fontSize="11.5"
                                fontWeight={isSelected ? '700' : '600'}
                                className="text-slate-800 dark:text-slate-200"
                              >
                                {shortTitle}
                              </text>
                              <text
                                textAnchor="middle"
                                y={y < 130 ? -24 : 57}
                                fill="#64748b"
                                fontSize="9.5"
                              >
                                {stage.estimatedMinutes}m
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>

                    {currentStage && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/80 p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-cyan-300">
                            Bansho Visual Mental Blueprint — Stage {currentStage.stageNumber}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {PEDAGOGY_LABELS[currentStage.japaneseChineseMethod]}
                          </span>
                        </div>
                        <pre className="whitespace-pre-wrap font-mono text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
                          {currentStage.banshoVisualModel}
                        </pre>
                      </div>
                    )}
                  </div>

                  {/* Right 5 Cols: Selected Stage Sticky Analogy & Action Deck */}
                  {currentStage && (
                    <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 p-4 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-mono text-cyan-700 dark:text-cyan-300">
                              Stage {currentStage.stageNumber} of {activeStages.length} · ~{currentStage.estimatedMinutes} min
                            </p>
                            <h4 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                              {currentStage.title}
                            </h4>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void handleToggleStageCompleted(
                                activeRoadmap,
                                currentStage.stageNumber,
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold shrink-0 ${
                              currentStage.completed
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950'
                            }`}
                          >
                            {currentStage.completed ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <Circle className="w-3.5 h-3.5" />
                            )}
                            {currentStage.completed ? 'Mastered' : 'Mark Done'}
                          </button>
                        </div>

                        <div className="rounded-xl border border-amber-300/60 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-1">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                            Unforgettable Sticky Analogy
                          </p>
                          <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                            <MathText text={currentStage.methodExplanation} />
                          </p>
                        </div>

                        <div className="space-y-1 text-xs">
                          <p className="font-bold text-slate-900 dark:text-white">
                            Quick Fun Win (Kaizen):
                          </p>
                          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                            <MathText text={currentStage.kaizenMicroStep} />
                          </p>
                        </div>

                        <div className="space-y-1 text-xs">
                          <p className="font-bold text-slate-900 dark:text-white">
                            Building Blocks (Radical Chunking):
                          </p>
                          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                            <MathText text={currentStage.radicalDecomposition} />
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() =>
                            isSpeaking
                              ? stopSpeaking()
                              : void handlePlayStageAudio(safeStageIdx)
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                        >
                          {isSpeaking ? (
                            <Square className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
                          )}
                          {isSpeaking ? 'Stop' : 'Hear It'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onOpenAudioCoach(
                              `${activeRoadmap.title} — ${currentStage.title}`,
                              activeRoadmap.courseCode,
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white"
                        >
                          <Headphones className="w-3.5 h-3.5" />
                          Voice Story Coach
                        </button>

                        {onOpenShorts && (
                          <button
                            type="button"
                            onClick={onOpenShorts}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/40"
                          >
                            <Flame className="w-3.5 h-3.5" />
                            Play Shorts
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* MODE 2: AUDIO STORYTELLER PLAYLIST */}
              {experienceMode === 'auditory' && currentStage && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                  <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Syllabus Story Playlist ({activeStages.length} Episodes)
                      </span>
                      <select
                        aria-label="Audio narration speed"
                        value={speechRate}
                        onChange={(e) => setSpeechRate(Number(e.target.value))}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-white tabular-nums"
                      >
                        <option value={0.85}>0.85x Calm</option>
                        <option value={1}>1.0x Normal</option>
                        <option value={1.25}>1.25x Fast</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      {activeStages.map((st, idx) => {
                        const isSelected = idx === safeStageIdx;
                        return (
                          <button
                            key={st.stageNumber}
                            type="button"
                            onClick={() => setSelectedStageIdx(idx)}
                            className={`w-full text-left rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                              isSelected
                                ? 'border-cyan-500 bg-cyan-50/80 dark:bg-cyan-500/15'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 hover:border-slate-300'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                Ep {st.stageNumber}. {st.title}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {st.estimatedMinutes} min · {st.completed ? 'Mastered' : 'Ready to listen'}
                              </p>
                            </div>
                            <Play className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/80 p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold text-cyan-700 dark:text-cyan-300">
                          Now Playing · Episode {currentStage.stageNumber} of {activeStages.length}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              isSpeaking || playlistActive
                                ? (() => {
                                    stopSpeaking();
                                    setPlaylistActive(false);
                                  })()
                                : void handlePlayStageAudio(safeStageIdx, true)
                            }
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-blue-700 hover:bg-blue-800 text-white"
                          >
                            {isSpeaking ? (
                              <>
                                <Square className="w-3.5 h-3.5 fill-current" />
                                Pause Story
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5 fill-current" />
                                Listen to Episode
                              </>
                            )}
                          </button>

                          {safeStageIdx + 1 < activeStages.length && (
                            <button
                              type="button"
                              onClick={() => void handlePlayStageAudio(safeStageIdx + 1)}
                              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                            >
                              <SkipForward className="w-3.5 h-3.5" />
                              Next Ep
                            </button>
                          )}
                        </div>
                      </div>

                      <h4 className="text-lg font-bold text-slate-900 dark:text-white">
                        {currentStage.title}
                      </h4>

                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-4 space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-cyan-300">
                          Engaging Story Transcript (Assistive TalkBack Ready)
                        </p>
                        <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                          {currentStage.auditoryScript}
                        </p>
                      </div>

                      <div className="rounded-xl border border-amber-300/60 dark:border-amber-500/35 bg-amber-50/60 dark:bg-amber-950/20 p-3 text-xs text-slate-800 dark:text-slate-200">
                        <span className="font-bold">Unforgettable Hook: </span>
                        {currentStage.methodExplanation}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenAudioCoach(
                            `${activeRoadmap.title} — ${currentStage.title}`,
                            activeRoadmap.courseCode,
                          )
                        }
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white"
                      >
                        <Headphones className="w-4 h-4" />
                        Ask Questions Live (Juicy Gossip / MC / Sports Voice)
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void handleToggleStageCompleted(activeRoadmap, currentStage.stageNumber)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {currentStage.completed ? 'Mastered' : 'Mark Episode Mastered'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* MODE 3: HANDS-ON FUN DRILLS & ARCADE */}
              {experienceMode === 'hands_on' && currentStage && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeStages.map((st, idx) => (
                        <button
                          key={st.stageNumber}
                          type="button"
                          onClick={() => setSelectedStageIdx(idx)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                            idx === safeStageIdx
                              ? 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 border-cyan-400/60'
                              : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {st.completed ? '✓ ' : ''}Challenge {st.stageNumber}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      {onOpenShorts && (
                        <button
                          type="button"
                          onClick={onOpenShorts}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/40"
                        >
                          <Flame className="w-3.5 h-3.5" />
                          Fix-the-Bug &amp; Shorts
                        </button>
                      )}
                      {onOpenBossRush && (
                        <button
                          type="button"
                          onClick={onOpenBossRush}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-rose-500/20 text-rose-900 dark:text-rose-200 border border-rose-500/40"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          60s Boss Rush
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-4 space-y-3">
                      <p className="text-xs font-mono text-cyan-700 dark:text-cyan-300">
                        Speed-Win Challenge #{currentStage.stageNumber}
                      </p>
                      <h4 className="text-base font-bold text-slate-900 dark:text-white">
                        {currentStage.title}
                      </h4>
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 space-y-1.5 text-xs">
                        <p className="font-bold text-emerald-700 dark:text-emerald-300">
                          10-Minute Build / Action Win:
                        </p>
                        <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                          <MathText text={currentStage.kaizenMicroStep} />
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 space-y-1.5 text-xs">
                        <p className="font-bold text-indigo-700 dark:text-indigo-300">
                          Kumon Pattern Drill:
                        </p>
                        <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                          <MathText text={currentStage.kumonDrill} />
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/80 p-4 space-y-3">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        Interactive Recall Check (Type from memory — no peeking!)
                      </p>
                      {(currentStage.activeRecallQuestions.length > 0
                        ? currentStage.activeRecallQuestions.slice(0, 2)
                        : [`Explain the core rule of ${currentStage.title} in 1 sentence.`]
                      ).map((q, qIdx) => {
                        const rKey = `${activeRoadmap.id}_${currentStage.stageNumber}_${qIdx}`;
                        const isRevealed = Boolean(revealedPrompts[rKey]);
                        return (
                          <div
                            key={rKey}
                            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 space-y-2 text-xs"
                          >
                            <p className="font-semibold text-slate-900 dark:text-white">
                              <MathText text={q} />
                            </p>
                            <input
                              type="text"
                              value={recallAnswers[rKey] || ''}
                              onChange={(e) =>
                                setRecallAnswers((p) => ({ ...p, [rKey]: e.target.value }))
                              }
                              placeholder="Type your quick answer..."
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                            />
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedPrompts((p) => ({ ...p, [rKey]: !isRevealed }))
                                }
                                className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline"
                              >
                                {isRevealed ? 'Hide Clue & Goal' : 'Check Against Key Outcome'}
                              </button>
                            </div>
                            {isRevealed && (
                              <p className="text-[11px] text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 rounded-lg p-2">
                                <MathText text={currentStage.focusOutcome} />
                              </p>
                            )}
                          </div>
                        );
                      })}

                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            void handleToggleStageCompleted(
                              activeRoadmap,
                              currentStage.stageNumber,
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {currentStage.completed
                            ? 'Stage Completed!'
                            : 'Complete Challenge (+40 XP)'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* MODE 4: 60-SECOND FLIP FLASHCARDS & CHUNK CHEAT SHEET */}
              {experienceMode === 'reading' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                  <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-4 flex flex-col justify-between gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                        60s Flip Card {starterCards.length > 0 ? safeCardIdx + 1 : 0} of{' '}
                        {starterCards.length}
                      </span>
                      <button
                        type="button"
                        disabled={creatingDeck}
                        onClick={() => void handleCreateSpacedRepetitionDeck(activeRoadmap)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60"
                      >
                        {creatingDeck ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Repeat className="w-3.5 h-3.5" />
                        )}
                        Save Full SM-2 Study Set
                      </button>
                    </div>

                    {currentCard ? (
                      <button
                        type="button"
                        onClick={() => setCardFlipped((f) => !f)}
                        className="w-full min-h-[210px] rounded-2xl border border-cyan-500/40 bg-white dark:bg-slate-950 p-6 text-center flex flex-col items-center justify-center gap-3 hover:border-cyan-400 transition-colors"
                      >
                        <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-700 dark:text-cyan-300 inline-flex items-center gap-1">
                          <RotateCw className="w-3 h-3" />
                          {cardFlipped ? 'Answer & Formula — Tap to Flip' : 'Prompt — Tap to Flip'}
                        </span>
                        <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white max-w-lg">
                          <MathText
                            text={cardFlipped ? currentCard.definition : currentCard.term}
                          />
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md">
                          {cardFlipped
                            ? currentCard.exampleOrFormula || currentCard.hint
                            : `Memory Hook: ${currentCard.hint}`}
                        </p>
                      </button>
                    ) : (
                      <p className="text-xs text-slate-500 py-8 text-center">
                        No flashcards attached to this map yet.
                      </p>
                    )}

                    {starterCards.length > 0 && (
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCardFlipped(false);
                            setCardIndex((i) =>
                              (i - 1 + starterCards.length) % starterCards.length,
                            );
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          Prev Card
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCardFlipped(false);
                            setCardIndex((i) => (i + 1) % starterCards.length);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950"
                        >
                          Next Card
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/80 p-4 space-y-2.5 overflow-y-auto max-h-[340px]">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Radical Chunking Cheat Notes
                    </p>
                    {activeStages.map((st) => (
                      <div
                        key={st.stageNumber}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-2.5 space-y-1 text-xs"
                      >
                        <p className="font-bold text-slate-900 dark:text-cyan-300">
                          {st.stageNumber}. {st.title}
                        </p>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                          <MathText text={st.radicalDecomposition} />
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Hansei Reflection + Verified Library Sources + Optional All-Stages List */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                {currentStage && (
                  <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 p-3.5 space-y-2 text-xs">
                    <label
                      htmlFor={`cuotiben-${activeRoadmap.id}-${currentStage.stageNumber}`}
                      className="block font-bold text-slate-900 dark:text-amber-300"
                    >
                      Stage {currentStage.stageNumber} Error Trap &amp; Aha Insight:{' '}
                      <span className="font-normal text-slate-600 dark:text-slate-300">
                        {currentStage.errorReflectionPrompt}
                      </span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        id={`cuotiben-${activeRoadmap.id}-${currentStage.stageNumber}`}
                        type="text"
                        value={
                          reflectionDrafts[
                            `${activeRoadmap.id}_${currentStage.stageNumber}`
                          ] ??
                          currentStage.reflectionNote ??
                          ''
                        }
                        onChange={(e) =>
                          setReflectionDrafts((prev) => ({
                            ...prev,
                            [`${activeRoadmap.id}_${currentStage.stageNumber}`]: e.target.value,
                          }))
                        }
                        placeholder="Write what made this click for you..."
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void handleSaveReflection(activeRoadmap, currentStage.stageNumber)
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold hover:opacity-90 shrink-0"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}

                <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Verified Sources Auto-Saved ({activeRoadmap.verifiedResources.length})
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowAllStagesList((v) => !v)}
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300 hover:underline inline-flex items-center gap-1"
                      >
                        <ListChecks className="w-3.5 h-3.5" />
                        {showAllStagesList ? 'Hide Outline' : 'Full Outline'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenResourceLibrary(activeRoadmap.courseCode)}
                        className="text-xs font-semibold text-blue-700 dark:text-cyan-300 hover:underline"
                      >
                        Open Library
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeRoadmap.verifiedResources.slice(0, 4).map((res, idx) => (
                      <a
                        key={`${res.url}_${idx}`}
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 hover:border-cyan-400"
                      >
                        <span className="truncate max-w-[180px] font-medium">{res.title}</span>
                        <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>

              {showAllStagesList && (
                <div className="pt-2 space-y-2 border-t border-slate-200 dark:border-slate-800">
                  {activeStages.map((st, idx) => (
                    <div
                      key={st.stageNumber}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white">
                          Stage {st.stageNumber}: {st.title}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 truncate">
                          {st.focusOutcome}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedStageIdx(idx)}
                        className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline shrink-0"
                      >
                        Focus Stage
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )
      )}
    </div>
  );
}
