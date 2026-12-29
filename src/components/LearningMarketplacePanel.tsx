import { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  Heart,
  Loader2,
  Plus,
  Search,
  Store,
  Trash2,
} from 'lucide-react';
import {
  deleteMarketplaceItemDoc,
  incrementMarketplaceMetricDoc,
  loadMarketplaceItems,
  publishMarketplaceItemDoc,
} from '../lib/firestoreStore';
import type {
  Course,
  InteractiveQuiz,
  MarketplaceItem,
  MarketplaceItemKind,
  QuizQuestion,
  SmartNoteCard,
  StudySetRecord,
} from '../types';

interface LearningMarketplacePanelProps {
  uid: string;
  studentName: string;
  courses: Course[];
  studySets: StudySetRecord[];
  quizzes?: InteractiveQuiz[];
  onImportStudySet: (set: Omit<StudySetRecord, 'id' | 'createdAt'>) => Promise<string>;
  onImportQuiz?: (quiz: Omit<InteractiveQuiz, 'id' | 'createdAt'>) => Promise<string>;
  onOpenQuizTab?: () => void;
  onImportSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onImport3DPrompt: (prompt: string) => void;
  onImportSimulationTab: () => void;
}

const KIND_LABELS: Array<{ id: 'all' | MarketplaceItemKind; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'study_deck', label: 'Study Decks' },
  { id: 'quiz', label: 'Shared Quizzes' },
  { id: 'exam', label: 'Practice Exams' },
  { id: 'model_3d', label: '3D Models' },
  { id: 'theme', label: 'Themes' },
  { id: 'simulation', label: 'Simulations' },
  { id: 'roadmap', label: 'Roadmaps' },
  { id: 'template', label: 'Templates' },
];

const BUILTIN_MARKETPLACE_ITEMS: MarketplaceItem[] = [
  {
    id: 'mkt_builtin_nclex_exam',
    creatorId: 'studytrack',
    creatorName: 'Nursing Faculty Guild',
    title: 'NCLEX Cardiac, Pharmacology & Priority Exam (5 Questions)',
    description:
      'Practice exam covering furosemide potassium safety, digoxin toxicity cues, acute chest pain triage, and S1/S2 heart sound landmarks.',
    kind: 'exam',
    courseCode: 'NURS-201',
    tags: ['nursing', 'nclex', 'cardiac', 'exam'],
    payloadJson: JSON.stringify({
      difficulty: 'Exam-Style',
      questions: [
        {
          prompt:
            'A patient receiving IV furosemide (Lasix) for acute heart failure shows flattened T waves and U waves on telemetry. Which lab value should the nurse check first?',
          options: [
            'Serum potassium (K+)',
            'Serum calcium (Ca2+)',
            'Serum amylase',
            'Hemoglobin A1c',
          ],
          correctOptionIndex: 0,
          explanation:
            'Loop diuretics waste potassium; hypokalemia classically causes flattened T waves and prominent U waves with dysrhythmia risk.',
          topicTag: 'Cardiovascular Pharmacology',
        },
        {
          prompt:
            'Before administering digoxin to an adult patient, the nurse counts an apical pulse for 60 seconds and obtains 52 bpm. What is the priority nursing action?',
          options: [
            'Hold the dose and notify the healthcare provider',
            'Give half the prescribed dose with food',
            'Encourage ambulation for 5 minutes and recheck',
            'Administer the dose if BP is 124/78 mmHg',
          ],
          correctOptionIndex: 0,
          explanation:
            'Hold digoxin for an adult apical heart rate below 60 bpm to prevent symptomatic bradycardia and digoxin toxicity.',
          topicTag: 'Safe Medication Administration',
        },
        {
          prompt:
            'Where is the Point of Maximal Impulse (PMI) best palpated and auscultated for mitral valve closure in an adult?',
          options: [
            '5th intercostal space at the left midclavicular line',
            '2nd intercostal space at the right sternal border',
            '2nd intercostal space at the left sternal border',
            '4th intercostal space along the right midaxillary line',
          ],
          correctOptionIndex: 0,
          explanation:
            'The left ventricular apex (mitral area) lies at the 5th ICS left midclavicular line.',
          topicTag: 'Cardiac Assessment',
        },
        {
          prompt:
            'Which physiological change produces the normal S1 ("lub") heart sound at the start of ventricular systole?',
          options: [
            'Closure of the mitral and tricuspid (AV) valves',
            'Closure of the aortic and pulmonic semilunar valves',
            'Rapid ventricular filling during late diastole',
            'Contraction of the left atrium against stiff walls',
          ],
          correctOptionIndex: 0,
          explanation:
            'S1 marks systole onset as the AV valves snap shut; S2 ("dub") reflects semilunar valve closure.',
          topicTag: 'Heart Physiology',
        },
      ],
    }),
    likesCount: 92,
    importsCount: 245,
    published: true,
    isBuiltIn: true,
    createdAt: '',
  },
  {
    id: 'mkt_builtin_anat_quiz',
    creatorId: 'studytrack',
    creatorName: 'Pre-Med & Nursing Peer Team',
    title: 'Human Skeletal & Muscular Anatomy Checkpoint Quiz',
    description:
      'High-yield Quizlet-style check on axial vs. appendicular bones, biceps/triceps antagonism, and nephron filtration.',
    kind: 'quiz',
    courseCode: 'NURS-101',
    tags: ['anatomy', 'skeleton', 'muscles', 'quiz'],
    payloadJson: JSON.stringify({
      difficulty: 'Standard',
      questions: [
        {
          prompt:
            'Which bone forms the posterior and inferior base of the cranium containing the foramen magnum?',
          options: ['Occipital bone', 'Frontal bone', 'Zygomatic bone', 'Mandible'],
          correctOptionIndex: 0,
          explanation:
            'The occipital bone surrounds the foramen magnum where the brainstem joins the spinal cord.',
          topicTag: 'Skeletal System',
        },
        {
          prompt:
            'During elbow flexion against resistance, what are the roles of the biceps brachii and triceps brachii?',
          options: [
            'Biceps brachii is the agonist; triceps brachii is the antagonist',
            'Triceps brachii is the agonist; biceps brachii relaxes completely',
            'Deltoid initiates flexion while pronator teres extends the humerus',
            'Both muscles contract isometrically to lock the scapula',
          ],
          correctOptionIndex: 0,
          explanation:
            'Paired skeletal muscles act oppositely across hinge joints: biceps flexes (agonist) while triceps extends (antagonist).',
          topicTag: 'Muscular System',
        },
        {
          prompt:
            'Which structure inside the kidney serves as the functional filtration unit where plasma enters Bowman capsule?',
          options: ['Nephron glomerulus', 'Renal pyramid calyx', 'Ureteral orifice', 'Trigone sphincter'],
          correctOptionIndex: 0,
          explanation:
            'Each kidney contains ~1 million nephrons; hydrostatic pressure drives filtrate across glomerular capillaries into Bowman capsule.',
          topicTag: 'Renal Physiology',
        },
      ],
    }),
    likesCount: 71,
    importsCount: 168,
    published: true,
    isBuiltIn: true,
    createdAt: '',
  },
  {
    id: 'mkt_builtin_nn',
    creatorId: 'studytrack',
    creatorName: 'StudyTrack Curated',
    title: 'Neural Networks & Backprop Core Deck (6 Cards)',
    description:
      'High-yield flashcards and intuition checks covering activation functions, loss, and gradient descent.',
    kind: 'study_deck',
    courseCode: 'AIL1001',
    tags: ['neural-nets', 'ai', 'exam-ready'],
    payloadJson: JSON.stringify({
      cards: [
        { term: 'ReLU Activation', definition: 'f(x) = max(0, x); prevents vanishing gradients in deep layers.', hint: 'Zero for negatives' },
        { term: 'Cross-Entropy Loss', definition: 'Measures divergence between predicted class probabilities and true labels.', hint: 'Used in classification' },
        { term: 'Learning Rate (η)', definition: 'Step size multiplier applied when updating weights opposite the gradient.', hint: 'Too high = diverges' },
        { term: 'Epoch vs Batch', definition: 'One epoch is a full pass through the dataset; a batch is a subset per step.', hint: 'Mini-batches speed up SGD' },
      ],
    }),
    likesCount: 48,
    importsCount: 132,
    published: true,
    isBuiltIn: true,
    createdAt: '',
  },
  {
    id: 'mkt_builtin_heart',
    creatorId: 'studytrack',
    creatorName: 'Nursing Anatomy Guild',
    title: '3D Human Heart Chambers & Valves Exploded Blueprint',
    description:
      'Interactive 3D prompt labeling left/right atria, ventricles, mitral/tricuspid valves, and aorta blood flow.',
    kind: 'model_3d',
    courseCode: 'NURS-101',
    tags: ['anatomy', '3d-twin', 'nursing'],
    payloadJson: JSON.stringify({
      threeDPrompt:
        'Detailed anatomical 3D exploded diagram of the human heart showing right atrium, right ventricle, left atrium, left ventricle, mitral valve, tricuspid valve, aorta, and pulmonary artery with blood flow steps.',
    }),
    likesCount: 64,
    importsCount: 190,
    published: true,
    isBuiltIn: true,
    createdAt: '',
  },
  {
    id: 'mkt_builtin_triage',
    creatorId: 'studytrack',
    creatorName: 'Clinical Sim Team',
    title: 'Acute Hypoxia & Sepsis Triage Simulation Checklist',
    description:
      'Step-by-step clinical protocol template paired with the Nursing Triage Simulation Lab.',
    kind: 'simulation',
    courseCode: 'NURS-201',
    tags: ['triage', 'vitals', 'nursing-sim'],
    payloadJson: JSON.stringify({
      summary: '1. Assess airway & SpO2 -> 2. Elevate HOB 45 deg -> 3. Titrate O2 to 92-96% -> 4. Administer bronchodilator / isotonic fluid bolus.',
    }),
    likesCount: 39,
    importsCount: 87,
    published: true,
    isBuiltIn: true,
    createdAt: '',
  },
  {
    id: 'mkt_builtin_py_template',
    creatorId: 'studytrack',
    creatorName: 'CS Honors Studio',
    title: 'Python Clean Function & Exam Checklist Template',
    description:
      'Reusable study template for tracing loops, dictionary lookups, Big-O runtime, and edge cases.',
    kind: 'template',
    courseCode: 'AIL1002',
    tags: ['python', 'template', 'algorithms'],
    payloadJson: JSON.stringify({
      summary: 'Check inputs -> Trace base case -> Verify loop invariant -> State time O(n) and space O(1) complexity -> Write 2 edge-case tests.',
    }),
    likesCount: 29,
    importsCount: 74,
    published: true,
    isBuiltIn: true,
    createdAt: '',
  },
];

interface DraftMcqItem {
  prompt: string;
  options: [string, string, string, string];
  correctOptionIndex: number;
  explanation: string;
}

export function LearningMarketplacePanel({
  uid,
  studentName,
  courses,
  studySets,
  quizzes = [],
  onImportStudySet,
  onImportQuiz,
  onOpenQuizTab,
  onImportSmartNote,
  onImport3DPrompt,
  onImportSimulationTab,
}: LearningMarketplacePanelProps) {
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [kindFilter, setKindFilter] = useState<'all' | MarketplaceItemKind>('all');
  const [search, setSearch] = useState('');
  const [publishOpen, setPublishOpen] = useState(false);

  // Publish Form
  const [pubTitle, setPubTitle] = useState('');
  const [pubDesc, setPubDesc] = useState('');
  const [pubKind, setPubKind] = useState<MarketplaceItemKind>('study_deck');
  const [pubCourse, setPubCourse] = useState(courses[0]?.code || 'AIL1001');
  const [pubSourceSetId, setPubSourceSetId] = useState(studySets[0]?.id || '');
  const [pubSourceQuizId, setPubSourceQuizId] = useState(quizzes[0]?.id || '');
  const [pubCustomContent, setPubCustomContent] = useState('');
  const [customQuizDrafts, setCustomQuizDrafts] = useState<DraftMcqItem[]>([
    { prompt: '', options: ['', '', '', ''], correctOptionIndex: 0, explanation: '' },
  ]);
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshItems = async () => {
    setLoading(true);
    try {
      const community = await loadMarketplaceItems(
        kindFilter === 'all' ? undefined : kindFilter,
      );
      setItems(community);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kindFilter]);

  const displayed = useMemo(() => {
    const builtIns = BUILTIN_MARKETPLACE_ITEMS.filter(
      (b) => kindFilter === 'all' || b.kind === kindFilter,
    );
    const merged = [...items, ...builtIns];
    const q = search.trim().toLowerCase();
    if (!q) return merged;
    return merged.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.courseCode.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }, [items, kindFilter, search]);

  const handleImportItem = async (item: MarketplaceItem) => {
    try {
      const payload = JSON.parse(item.payloadJson || '{}') as {
        cards?: Array<{ term: string; definition: string; hint?: string }>;
        questions?: Array<{
          prompt: string;
          options?: string[];
          correctOptionIndex?: number;
          explanation?: string;
          topicTag?: string;
        }>;
        difficulty?: string;
        threeDPrompt?: string;
        summary?: string;
      };

      if (
        (item.kind === 'quiz' || item.kind === 'exam') &&
        Array.isArray(payload.questions) &&
        payload.questions.length > 0 &&
        onImportQuiz
      ) {
        const mappedQuestions: QuizQuestion[] = payload.questions.map((q, idx) => {
          const opts = Array.isArray(q.options) && q.options.length >= 2
            ? q.options.slice(0, 4)
            : ['Option A', 'Option B', 'Option C', 'Option D'];
          const correctIdx = Math.max(0, Math.min(opts.length - 1, Number(q.correctOptionIndex) || 0));
          return {
            id: `mktq_${item.id}_${idx}`,
            type: 'mcq',
            prompt: q.prompt,
            options: opts,
            correctOptionIndex: correctIdx,
            modelAnswer: opts[correctIdx] || '',
            explanation: q.explanation || '',
            conceptFocus: q.topicTag || item.courseCode,
            courseCode: item.courseCode,
            sourceTitle: item.title,
          };
        });
        await onImportQuiz({
          courseCode: item.courseCode,
          topicFocus: item.title,
          title: item.title,
          difficulty: (payload.difficulty === 'Challenge' || payload.difficulty === 'Foundational'
            ? payload.difficulty
            : 'Standard') as InteractiveQuiz['difficulty'],
          questions: mappedQuestions,
          answers: [],
          score: 0,
          totalQuestions: mappedQuestions.length,
          completed: false,
        });
        setNotice(`Imported "${item.title}" to Practice Quizzes!`);
        onOpenQuizTab?.();
      } else if (item.kind === 'study_deck' && Array.isArray(payload.cards) && payload.cards.length > 0) {
        const now = new Date().toISOString();
        await onImportStudySet({
          title: item.title,
          courseCode: item.courseCode,
          sourceType: 'StudyTrack Library',
          sourceExcerpt: item.description,
          optimalGuide: {
            bestStrategy: 'feynman_visual',
            strategyLabel: 'Marketplace Community Deck',
            whyBestForTopic: `Imported from ${item.creatorName}.`,
            estimatedStudyMinutes: Math.max(5, payload.cards.length * 2),
            quickSummary: item.description,
            sections: [
              {
                heading: item.title,
                cueOrKey: item.courseCode,
                content: item.description,
              },
            ],
            commonMistakes: [],
            memoryShortcuts: [],
          },
          cards: payload.cards.map((c, idx) => ({
            id: `mkt_${item.id}_${idx}`,
            term: c.term,
            definition: c.definition,
            hint: c.hint || '',
            exampleOrFormula: '',
            repetitions: 0,
            intervalDays: 1,
            easeFactor: 2.5,
            nextReviewAt: now,
            lapses: 0,
          })),
          practiceTest: [],
        });
        setNotice(`Imported "${item.title}" to Study Sets`);
      } else if (item.kind === 'model_3d' && payload.threeDPrompt) {
        onImport3DPrompt(payload.threeDPrompt);
        setNotice('Loaded 3D blueprint in Visual Lab');
      } else if (item.kind === 'simulation') {
        await onImportSmartNote({
          title: item.title,
          courseCode: item.courseCode,
          cardType: 'note',
          colorTag: 'amber',
          pinned: false,
          taxonomyFolder: 'School',
          content: payload.summary || item.description,
          codeLanguage: '',
          codeSettings: { theme: 'dark', showLineNumbers: true, wordWrap: true, fontSize: 'sm' },
          checklistItems: [],
          keywords: ['marketplace', ...item.tags],
          reminderAt: '',
          sourceLabel: `Marketplace (${item.creatorName})`,
        });
        onImportSimulationTab();
      } else {
        await onImportSmartNote({
          title: item.title,
          courseCode: item.courseCode,
          cardType: 'note',
          colorTag: 'blue',
          pinned: false,
          taxonomyFolder: 'School',
          content: payload.summary || item.description,
          codeLanguage: '',
          codeSettings: { theme: 'dark', showLineNumbers: true, wordWrap: true, fontSize: 'sm' },
          checklistItems: [],
          keywords: ['marketplace', ...item.tags],
          reminderAt: '',
          sourceLabel: `Marketplace (${item.creatorName})`,
        });
        setNotice(`Imported "${item.title}" to Smart Notes`);
      }

      if (!item.isBuiltIn) {
        void incrementMarketplaceMetricDoc(item.id, 'importsCount');
        setItems((prev) =>
          prev.map((x) => (x.id === item.id ? { ...x, importsCount: x.importsCount + 1 } : x)),
        );
      }
      setTimeout(() => setNotice(null), 2600);
    } catch {
      setNotice('Imported summary to Notes');
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pubTitle.trim()) return;
    setPublishing(true);
    try {
      let payloadObj: Record<string, unknown> = { summary: pubCustomContent.trim() || pubDesc.trim() };
      if (pubKind === 'study_deck' && pubSourceSetId) {
        const deck = studySets.find((s) => s.id === pubSourceSetId);
        if (deck) {
          payloadObj = {
            cards: deck.cards.slice(0, 18).map((c) => ({
              term: c.term,
              definition: c.definition,
              hint: c.hint || '',
            })),
          };
        }
      } else if (pubKind === 'quiz' || pubKind === 'exam') {
        const pickedQuiz = pubSourceQuizId !== '__custom__'
          ? quizzes.find((q) => q.id === pubSourceQuizId)
          : undefined;
        if (pickedQuiz && pickedQuiz.questions.length > 0) {
          payloadObj = {
            difficulty: pickedQuiz.difficulty,
            questions: pickedQuiz.questions.slice(0, 15).map((q) => ({
              prompt: q.prompt,
              options: (q.options && q.options.length >= 2
                ? q.options
                : [q.modelAnswer || 'Correct', 'Alternative']).slice(0, 4),
              correctOptionIndex: q.correctOptionIndex ?? 0,
              explanation: q.explanation || q.modelAnswer,
              topicTag: q.conceptFocus || pickedQuiz.courseCode,
            })),
          };
        } else {
          const validCustom = customQuizDrafts.filter(
            (q) => q.prompt.trim().length > 2 && q.options[0].trim() && q.options[1].trim(),
          );
          payloadObj = {
            difficulty: pubKind === 'exam' ? 'Challenge' : 'Standard',
            questions: validCustom.map((q) => {
              const opts = q.options.filter((o) => o.trim().length > 0);
              return {
                prompt: q.prompt.trim(),
                options: opts,
                correctOptionIndex: Math.min(q.correctOptionIndex, Math.max(0, opts.length - 1)),
                explanation: q.explanation.trim(),
                topicTag: pubCourse,
              };
            }),
          };
        }
      } else if (pubKind === 'model_3d') {
        payloadObj = { threeDPrompt: pubCustomContent.trim() || pubTitle.trim() };
      }

      await publishMarketplaceItemDoc(uid, studentName, {
        title: pubTitle.trim(),
        description: pubDesc.trim() || 'Shared from StudyTrack AI workspace.',
        kind: pubKind,
        courseCode: pubCourse,
        tags: [pubKind.replace('_', '-'), pubCourse.toLowerCase()],
        payloadJson: JSON.stringify(payloadObj),
      });
      setPubTitle('');
      setPubDesc('');
      setPubCustomContent('');
      setCustomQuizDrafts([
        { prompt: '', options: ['', '', '', ''], correctOptionIndex: 0, explanation: '' },
      ]);
      setPublishOpen(false);
      setNotice('Published to Learning Marketplace');
      await refreshItems();
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/85 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-purple-500/15 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
              <Store className="w-4.5 h-4.5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Quizlet-Style Hub — Share Decks, Quizzes &amp; Exams
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Publish your own Quizzes, Practice Exams, Flashcard Decks, or 3D blueprints and 1-click import peers&apos; study packs straight into Practice Quizzes.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {notice && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                ✓ {notice}
              </span>
            )}
            <button
              type="button"
              onClick={() => setPublishOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800"
            >
              <Plus className="w-3.5 h-3.5" />
              {publishOpen ? 'Close Publish' : 'Share Quiz / Deck'}
            </button>
          </div>
        </div>

        {/* Publish Form */}
        {publishOpen && (
          <form
            onSubmit={handlePublish}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={pubTitle}
                onChange={(e) => setPubTitle(e.target.value)}
                placeholder="Title (e.g. NURS-201 Pharmacology Exam)"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <select
                value={pubKind}
                onChange={(e) => setPubKind(e.target.value as MarketplaceItemKind)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
              >
                {KIND_LABELS.filter((k) => k.id !== 'all').map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label}
                  </option>
                ))}
              </select>
              <select
                value={pubCourse}
                onChange={(e) => setPubCourse(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              value={pubDesc}
              onChange={(e) => setPubDesc(e.target.value)}
              placeholder="Short description of what students practice in this quiz/deck..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />

            {pubKind === 'study_deck' && studySets.length > 0 ? (
              <select
                value={pubSourceSetId}
                onChange={(e) => setPubSourceSetId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {studySets.map((s) => (
                  <option key={s.id} value={s.id}>
                    Share Study Set: {s.title} ({s.cards.length} cards)
                  </option>
                ))}
              </select>
            ) : pubKind === 'quiz' || pubKind === 'exam' ? (
              <div className="space-y-3">
                {quizzes.length > 0 && (
                  <select
                    value={pubSourceQuizId}
                    onChange={(e) => setPubSourceQuizId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {quizzes.map((q) => (
                      <option key={q.id} value={q.id}>
                        Share Saved Quiz: {q.title} ({q.questions.length} questions)
                      </option>
                    ))}
                    <option value="__custom__">+ Write Custom Questions Inline Below</option>
                  </select>
                )}

                {(quizzes.length === 0 || pubSourceQuizId === '__custom__') && (
                  <div className="space-y-2.5">
                    {customQuizDrafts.map((q, qIdx) => (
                      <div
                        key={qIdx}
                        className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            Question #{qIdx + 1}
                          </span>
                          {customQuizDrafts.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setCustomQuizDrafts((prev) => prev.filter((_, i) => i !== qIdx))
                              }
                              className="text-[11px] text-rose-600 hover:underline"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={q.prompt}
                          onChange={(e) =>
                            setCustomQuizDrafts((prev) =>
                              prev.map((item, i) =>
                                i === qIdx ? { ...item, prompt: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Question prompt..."
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {q.options.map((opt, optIdx) => (
                            <div key={optIdx} className="flex items-center gap-1.5">
                              <input
                                type="radio"
                                name={`correct_${qIdx}`}
                                checked={q.correctOptionIndex === optIdx}
                                onChange={() =>
                                  setCustomQuizDrafts((prev) =>
                                    prev.map((item, i) =>
                                      i === qIdx ? { ...item, correctOptionIndex: optIdx } : item,
                                    ),
                                  )
                                }
                                aria-label={`Mark option ${optIdx + 1} as correct`}
                              />
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) =>
                                  setCustomQuizDrafts((prev) =>
                                    prev.map((item, i) => {
                                      if (i !== qIdx) return item;
                                      const nextOpts = [...item.options] as [
                                        string,
                                        string,
                                        string,
                                        string,
                                      ];
                                      nextOpts[optIdx] = e.target.value;
                                      return { ...item, options: nextOpts };
                                    }),
                                  )
                                }
                                placeholder={`Option ${String.fromCharCode(65 + optIdx)}${q.correctOptionIndex === optIdx ? ' (Correct)' : ''}`}
                                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
                              />
                            </div>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={q.explanation}
                          onChange={(e) =>
                            setCustomQuizDrafts((prev) =>
                              prev.map((item, i) =>
                                i === qIdx ? { ...item, explanation: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Rationale / clinical explanation (optional)..."
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    ))}

                    {customQuizDrafts.length < 10 && (
                      <button
                        type="button"
                        onClick={() =>
                          setCustomQuizDrafts((prev) => [
                            ...prev,
                            {
                              prompt: '',
                              options: ['', '', '', ''],
                              correctOptionIndex: 0,
                              explanation: '',
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Question
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <textarea
                rows={2}
                value={pubCustomContent}
                onChange={(e) => setPubCustomContent(e.target.value)}
                placeholder="Paste 3D prompt, template steps, simulation checklist, or roadmap outline..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            )}

            <button
              type="submit"
              disabled={publishing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50"
            >
              {publishing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Publish to Community
            </button>
          </form>
        )}

        {/* Filter & Search Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            {KIND_LABELS.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setKindFilter(k.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                  kindFilter === k.id
                    ? 'bg-slate-900 dark:bg-cyan-500/20 text-white dark:text-cyan-200 border-slate-900 dark:border-cyan-400/60'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search quizzes, decks, exams..."
              aria-label="Search marketplace assets"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Listings Grid */}
        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading Shared Quizzes &amp; Decks...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {displayed.map((item) => {
              const isQuizOrExam = item.kind === 'quiz' || item.kind === 'exam';
              return (
                <article
                  key={item.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                      {item.creatorId === uid && !item.isBuiltIn && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteMarketplaceItemDoc(item.id);
                            setItems((prev) => prev.filter((x) => x.id !== item.id));
                          }}
                          aria-label={`Delete ${item.title}`}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.courseCode} · {item.kind.replace('_', ' ')} · by {item.creatorName}
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed pt-1">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <button
                        type="button"
                        disabled={Boolean(item.isBuiltIn)}
                        onClick={() => {
                          void incrementMarketplaceMetricDoc(item.id, 'likesCount');
                          setItems((prev) =>
                            prev.map((x) =>
                              x.id === item.id ? { ...x, likesCount: x.likesCount + 1 } : x,
                            ),
                          );
                        }}
                        className="inline-flex items-center gap-1 hover:text-rose-500 disabled:opacity-70"
                      >
                        <Heart className="w-3.5 h-3.5" />
                        {item.likesCount}
                      </button>
                      <span>{item.importsCount} imports</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleImportItem(item)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white ${
                        isQuizOrExam
                          ? 'bg-emerald-700 hover:bg-emerald-800'
                          : 'bg-blue-700 hover:bg-blue-800'
                      }`}
                    >
                      {isQuizOrExam ? (
                        <CheckSquare className="w-3.5 h-3.5" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      {isQuizOrExam ? 'Import & Take' : 'Import'}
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
