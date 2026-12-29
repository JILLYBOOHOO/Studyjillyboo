import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db } from './firebaseClient';
import { deletePdfBlob } from './pdfStorage';

const HEART_AMBER_PROGRAM_LABEL = 'Associate Degree in Artificial Intelligence';

const HEART_AMBER_COURSES = [
  { id: 'ail1001', code: 'AIL1001', title: 'Introduction to Artificial Intelligence', lecturer: 'B.C. Rajesh', semester: 'Semester 1' },
  { id: 'ail1002', code: 'AIL1002', title: 'Programming I (Python)', lecturer: 'B.M. Rajesh', semester: 'Semester 1' },
  { id: 'ail1003', code: 'AIL1003', title: 'Discrete Mathematics', lecturer: 'B.C. Rajesh & B.M. Rajesh', semester: 'Semester 1' },
  { id: 'stat101', code: 'STAT101', title: 'Statistics & Probability', lecturer: 'Faculty', semester: 'Semester 1' },
  { id: 'ail1004', code: 'AIL1004', title: 'Communication Skills for Engineers', lecturer: 'S. Moffatt', semester: 'Semester 1' },
  { id: 'eth101', code: 'ETH101', title: 'AI Law & Ethics', lecturer: 'S. Moffatt', semester: 'Semester 1' },
  { id: 'agd101', code: 'AGD101', title: 'Agentic Development', lecturer: 'B.C. Rajesh & B.M. Rajesh', semester: 'Semester 1' },
  { id: 'dsa101', code: 'DSA101', title: 'Data Structures & AI Project Work Labs', lecturer: 'J. Burrowes', semester: 'Semester 1' },
];

const HEART_STARTER_TASKS = [
  {
    id: 'task_starter_py',
    courseCode: 'AIL1002',
    courseTitle: 'Programming I (Python)',
    title: 'Complete Python File Handling & CSV Lab Review',
    type: 'Lab' as const,
    status: 'Urgent Catch-Up' as const,
    dueDate: '2026-12-03',
    estimatedMinutes: 60,
    source: 'Module File' as const,
    notes: 'Focus on functions, file handling, NumPy arrays, and Pandas DataFrames.',
  },
  {
    id: 'task_starter_nlp',
    courseCode: 'AIL1001',
    courseTitle: 'Introduction to Artificial Intelligence',
    title: 'Review NLP Tokenization & Transformer Pipeline',
    type: 'Lecture Catch-Up' as const,
    status: 'In Progress' as const,
    dueDate: '2026-12-04',
    estimatedMinutes: 45,
    source: 'Zoom Transcript' as const,
    notes: 'Review tokenization, stemming vs. lemmatization, NER, and BERT concepts.',
  },
];
import {
  TAXONOMY_FOLDERS,
  type AudioLessonPersona,
  type AudioLessonTurn,
  type AudioLessonVoice,
  type CatchUpSprint,
  type ClassworkItem,
  type ClassworkStatus,
  type Course,
  type DevResourceCategory,
  type DevResourceItem,
  type FixBugLanguage,
  type GamificationEventRecord,
  type GamificationProfile,
  type InteractiveQuiz,
  type LearnerStyle,
  type LectureAnalysis,
  type MeetingActionItem,
  type MeetingPlatform,
  type MeetingRecord,
  type MeetingSttProvider,
  type MistakeSourceMode,
  type MistakeVaultItem,
  type ModuleAnnotation,
  type ModuleGuide,
  type OptimalStudyGuide,
  type PdfAnnotationColor,
  type PdfAnnotationKind,
  type PdfAnnotationSurface,
  type PdfHighlightRect,
  type PedagogyTechniqueId,
  type ProgressReport,
  type QuizAnswerRecord,
  type RoadmapFlashcardSeed,
  type RoadmapStage,
  type RoadmapVerifiedResource,
  type SharedChallenge,
  type SharedChallengeCard,
  type SharedChallengeEntry,
  type SharedChallengeMode,
  type SharedChallengeQuestion,
  type SmartNoteCard,
  type SmartNoteCodeSettings,
  type SpacedRepetitionCard,
  type StudyGuideStrategyId,
  type StudyRoadmap,
  type StudySetPracticeQuestion,
  type StudySetRecord,
  type StudySetSourceType,
  type StudyShortItem,
  type StudyShortKind,
  type StudyShortMediaKind,
  type StudyShortSourceFormat,
  type StudyShortVibe,
  type TaxonomyFolder,
  type TutorMessage,
  type TutorMode,
  type TutorThread,
  type UnlockedBadgeRecord,
  type UserStudyPreferences,
  type VoiceLessonSession,
  type AdaptiveDnaModality,
  type AdaptiveDnaModalityStats,
  type AdaptiveDnaProfile,
  type UniversalKnowledgeMap,
  type EmergencyExamPlan,
  type MarketplaceItem,
  type MarketplaceItemKind,
  type CommunityQuestion,
  type CommunityAnswer,
  type StudyBuddyContact,
} from '../types';

const TAXONOMY_SET = new Set<string>(TAXONOMY_FOLDERS);
function normalizeTaxonomyFolder(val: unknown): TaxonomyFolder | undefined {
  const s = String(val || '').trim();
  return TAXONOMY_SET.has(s) ? (s as TaxonomyFolder) : undefined;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '_');
}

function clampStr(val: string | undefined | null, maxLen: number, fallback = ''): string {
  const cleaned = String(val ?? '').trim();
  return (cleaned || fallback).slice(0, maxLen);
}

function clampKeywords(list: string[] | undefined): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((k) => clampStr(k, 40, ''))
    .filter(Boolean)
    .slice(0, 12);
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function ensureUserProfileAndSeed(user: User): Promise<void> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: clampStr(user.displayName || 'AI Student', 120, 'AI Student'),
        program: clampStr(HEART_AMBER_PROGRAM_LABEL, 160, 'Associate Degree in AI'),
        starterSeeded: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await seedStarterWorkspace(user.uid);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function syncAmberHeartCurriculumDoc(uid: string): Promise<{
  coursesAdded: number;
  coursesUpdated: number;
  tasksAdded: number;
}> {
  let coursesAdded = 0;
  let coursesUpdated = 0;
  let tasksAdded = 0;

  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      await updateDoc(userRef, {
        program: clampStr(HEART_AMBER_PROGRAM_LABEL, 160, 'Associate Degree in AI'),
        updatedAt: serverTimestamp(),
      });
    }

    const [existingCoursesSnap, existingTasksSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'courses'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'users', uid, 'tasks'), where('ownerId', '==', uid))),
    ]);

    const existingCourseById = new Map<string, string>();
    const existingCourseByCode = new Map<string, string>();
    for (const d of existingCoursesSnap.docs) {
      existingCourseById.set(d.id, d.id);
      const code = String(d.data().code || '').trim().toUpperCase();
      if (code) existingCourseByCode.set(code, d.id);
    }

    const existingTaskIds = new Set(existingTasksSnap.docs.map((d) => d.id));
    const existingTaskTitles = new Set(
      existingTasksSnap.docs.map((d) => String(d.data().title || '').trim().toLowerCase()),
    );

    const batch = writeBatch(db);

    for (const c of HEART_AMBER_COURSES) {
      const targetId =
        existingCourseById.get(c.id) || existingCourseByCode.get(c.code.toUpperCase()) || null;
      const payload = {
        code: clampStr(c.code, 24, 'COURSE'),
        title: clampStr(c.title, 160, 'Course'),
        lecturer: clampStr(c.lecturer, 120, 'TBA'),
        semester: clampStr(c.semester, 120, 'HEART/NSTA Amber Academy'),
      };

      if (targetId) {
        batch.update(doc(db, 'users', uid, 'courses', targetId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        coursesUpdated++;
      } else {
        batch.set(doc(db, 'users', uid, 'courses', c.id), {
          ownerId: uid,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        coursesAdded++;
      }
    }

    for (const t of HEART_STARTER_TASKS) {
      if (existingTaskIds.has(t.id) || existingTaskTitles.has(t.title.trim().toLowerCase())) {
        continue;
      }
      batch.set(doc(db, 'users', uid, 'tasks', t.id), {
        ownerId: uid,
        courseCode: clampStr(t.courseCode, 24, 'AIL1001'),
        courseTitle: clampStr(t.courseTitle, 160, 'AI Associate Degree'),
        title: clampStr(t.title, 240, 'Classwork Task'),
        type: t.type,
        status: t.status,
        dueDate: clampStr(t.dueDate, 32, 'TBD'),
        estimatedMinutes: Math.max(1, Math.min(600, Math.round(t.estimatedMinutes))),
        source: t.source,
        notes: clampStr(t.notes, 2000, ''),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tasksAdded++;
    }

    await batch.commit();
    return { coursesAdded, coursesUpdated, tasksAdded };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function seedStarterWorkspace(uid: string): Promise<void> {
  try {
    await syncAmberHeartCurriculumDoc(uid);

    const [existingLecturesSnap, existingModulesSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'lectures'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'users', uid, 'modules'), where('ownerId', '==', uid))),
    ]);

    const existingLecIds = new Set(existingLecturesSnap.docs.map((d) => d.id));
    const existingModIds = new Set(existingModulesSnap.docs.map((d) => d.id));

    const batch = writeBatch(db);
    let hasWrites = false;

    if (!existingLecIds.has('lec_starter_amber_1')) {
      hasWrites = true;
      batch.set(doc(db, 'users', uid, 'lectures', 'lec_starter_amber_1'), {
        ownerId: uid,
        courseCode: 'AIL1001',
        moduleTopic: 'Phase 3 · NLP (Weeks 17–20) & Supervised Learning',
        keywords: [
          'tokenization',
          'stemming',
          'lemmatization',
          'NER',
          'BERT',
          'supervised learning',
        ],
        title: 'NLP Foundations (Weeks 17–20): Tokenization, Embeddings & Chatbots',
        lectureDate: '2026-11-30',
        sourceType: 'Transcript',
        fileName: 'AIL1001_NLP_Weeks17_20_Sample.vtt',
        durationOrLines: 'Sample syllabus note',
        plainEnglishSummary:
          'Covers how machines clean raw human text and convert sentences into tokens, vectors, and meaning. Connects text preprocessing (cleaning, stemming, lemmatization, NER) to modern BERT encoders and conversational AI chatbots.',
        keyConcepts: [
          {
            term: 'Tokenization & Stemming vs. Lemmatization',
            simpleExplanation:
              'Tokenization splits sentences into pieces; stemming chops word endings quickly while lemmatization uses grammar rules to find the true dictionary root word.',
            analogyOrExample:
              'Stemming turns "running" and "studies" into "run" / "studi", whereas lemmatization cleanly gives "run" and "study".',
          },
          {
            term: 'Transformer Flow & Self-Attention',
            simpleExplanation:
              'Instead of reading one word at a time like older RNNs, Transformers inspect every word in a sentence together so the model knows which words relate.',
            analogyOrExample:
              'In "The bank by the river flooded", self-attention links "bank" strongly to "river" rather than money.',
          },
        ],
        actionItems: [
          {
            title: 'Review AIL1001 Introduction to AI & NLP Chatbot Pipeline before Friday Revision',
            type: 'Lecture Catch-Up',
            dueHint: 'Friday 8:30 AM Revision (B.C. Rajesh)',
            estimatedMinutes: 40,
            addedToTracker: false,
          },
        ],
        checkQuestions: [
          {
            question: 'Why do Transformers process text more accurately over long sentences than older RNNs or LSTMs?',
            answer:
              'They use parallel processing and Multi-Head Self-Attention to connect distant words directly instead of passing memory sequentially step by step.',
          },
        ],
        rawExcerpt:
          'Starter syllabus guide aligned to your HEART/NSTA Amber Academy NLP (Weeks 17–20) and Transformer slides.',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (!existingModIds.has('mod_starter_amber_1')) {
      hasWrites = true;
      batch.set(doc(db, 'users', uid, 'modules', 'mod_starter_amber_1'), {
        ownerId: uid,
        courseCode: 'AIL1002',
        moduleTopic: 'Phase 1 · Python Foundations, File Handling & NumPy/Pandas',
        keywords: ['Python', 'file handling', 'CSV', 'NumPy', 'Pandas', 'Jupyter'],
        title: 'AIL1002 Programming I (Python): Core Foundations & Data Analysis',
        fileName: 'AIL1002_Python_Foundations_Guide.pdf',
        overview:
          'Focused revision guide for bringing Programming I (Python) from 50% to 100%, covering loops, functions, file handling, CSV reading, NumPy arrays, and Pandas DataFrames.',
        learningObjectives: [
          'Write clean Python functions, conditionals, and loops without syntax errors.',
          'Read and analyze CSV datasets safely using Python file handling and Pandas.',
          'Create NumPy arrays and check .shape before feeding data into ML models.',
        ],
        topicBreakdowns: [
          {
            topic: 'File Handling & CSV Analysis',
            plainEnglish:
              'Always open files using a "with open(...) as f:" block so Python closes the file automatically even if an error happens.',
            keyTakeaway: 'Use csv or pandas.read_csv() to turn raw spreadsheet text into structured tables.',
            exampleOrCode:
              "import pandas as pd\ndf = pd.read_csv('students.csv')\nprint(df.head())",
          },
          {
            topic: 'NumPy Arrays vs. Python Lists',
            plainEnglish:
              'NumPy packs numbers tightly in memory so you can calculate averages or scale entire columns in one fast operation.',
            keyTakeaway: 'Always inspect array.shape first—most beginner AI errors come from mismatched shapes.',
            exampleOrCode:
              'import numpy as np\nscores = np.array([72, 85, 90])\nprint(scores.mean(), scores.shape)',
          },
        ],
        difficultyNote:
          'Common hurdle before B.M. Rajesh Thursday revision: forgetting to return values from functions (printing instead of returning) and confusing list indexing with Pandas .loc/.iloc.',
        extractedTextPreview:
          'Starter guide aligned to HEART/NSTA Amber Academy Python Foundations (Variables, Conditionals, Loops & Functions, File Handling, NumPy, Pandas, CSV Reader, Student Record System).',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (hasWrites) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export function subscribeWorkspace(
  uid: string,
  callbacks: {
    onCourses: (courses: Course[]) => void;
    onTasks: (tasks: ClassworkItem[]) => void;
    onLectures: (lectures: LectureAnalysis[]) => void;
    onModules: (modules: ModuleGuide[]) => void;
    onSprint: (sprint: CatchUpSprint | null) => void;
    onProgressReport: (report: ProgressReport | null) => void;
    onTutorThreads: (threads: TutorThread[]) => void;
    onQuizzes: (quizzes: InteractiveQuiz[]) => void;
    onNotes: (notes: SmartNoteCard[]) => void;
    onMeetings?: (meetings: MeetingRecord[]) => void;
    onStudySets?: (studySets: StudySetRecord[]) => void;
    onModuleAnnotations?: (annotations: ModuleAnnotation[]) => void;
    onVoiceLessons?: (lessons: VoiceLessonSession[]) => void;
    onDevResources?: (resources: DevResourceItem[]) => void;
    onGamification?: (profile: GamificationProfile | null) => void;
    onStudyRoadmaps?: (roadmaps: StudyRoadmap[]) => void;
    onMistakes?: (mistakes: MistakeVaultItem[]) => void;
    onStudyShorts?: (shorts: StudyShortItem[]) => void;
    onUserPreferences?: (prefs: UserStudyPreferences | null) => void;
    onError: (err: Error) => void;
  },
): () => void {
  const unsubCourses = onSnapshot(
    query(collection(db, 'users', uid, 'courses'), where('ownerId', '==', uid), orderBy('code', 'asc')),
    (snap) => {
      callbacks.onCourses(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            code: String(data.code || ''),
            title: String(data.title || ''),
            lecturer: String(data.lecturer || ''),
            semester: String(data.semester || ''),
          };
        }),
      );
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/courses`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubTasks = onSnapshot(
    query(collection(db, 'users', uid, 'tasks'), where('ownerId', '==', uid), orderBy('createdAt', 'desc')),
    (snap) => {
      callbacks.onTasks(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            courseCode: String(data.courseCode || ''),
            courseTitle: String(data.courseTitle || ''),
            title: String(data.title || ''),
            type: data.type,
            status: data.status,
            dueDate: String(data.dueDate || 'TBD'),
            estimatedMinutes: Number(data.estimatedMinutes || 30),
            source: data.source,
            notes: String(data.notes || ''),
            createdAt: timestampToIso(data.createdAt),
          };
        }),
      );
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/tasks`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubLectures = onSnapshot(
    query(collection(db, 'users', uid, 'lectures'), where('ownerId', '==', uid), orderBy('createdAt', 'desc')),
    (snap) => {
      callbacks.onLectures(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            courseCode: String(data.courseCode || ''),
            moduleTopic: String(data.moduleTopic || 'General Lecture'),
            keywords: Array.isArray(data.keywords) ? data.keywords.map(String) : [],
            title: String(data.title || ''),
            lectureDate: String(data.lectureDate || ''),
            sourceType: data.sourceType,
            fileName: String(data.fileName || ''),
            durationOrLines: String(data.durationOrLines || ''),
            plainEnglishSummary: String(data.plainEnglishSummary || ''),
            keyConcepts: Array.isArray(data.keyConcepts) ? data.keyConcepts : [],
            actionItems: Array.isArray(data.actionItems) ? data.actionItems : [],
            checkQuestions: Array.isArray(data.checkQuestions) ? data.checkQuestions : [],
            rawExcerpt: String(data.rawExcerpt || ''),
            studentNameMentions: Array.isArray(data.studentNameMentions)
              ? data.studentNameMentions
              : [],
            classifiedMoments: Array.isArray(data.classifiedMoments)
              ? data.classifiedMoments
              : [],
            tipsAndWarnings: Array.isArray(data.tipsAndWarnings)
              ? data.tipsAndWarnings.map(String)
              : [],
            fullTranscript: typeof data.fullTranscript === 'string' ? data.fullTranscript : '',
            createdAt: timestampToIso(data.createdAt),
          };
        }),
      );
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/lectures`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubModules = onSnapshot(
    query(collection(db, 'users', uid, 'modules'), where('ownerId', '==', uid), orderBy('createdAt', 'desc')),
    (snap) => {
      callbacks.onModules(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            courseCode: String(data.courseCode || ''),
            moduleTopic: String(data.moduleTopic || 'General Module'),
            keywords: Array.isArray(data.keywords) ? data.keywords.map(String) : [],
            title: String(data.title || ''),
            fileName: String(data.fileName || ''),
            overview: String(data.overview || ''),
            learningObjectives: Array.isArray(data.learningObjectives) ? data.learningObjectives : [],
            topicBreakdowns: Array.isArray(data.topicBreakdowns) ? data.topicBreakdowns : [],
            difficultyNote: String(data.difficultyNote || ''),
            extractedTextPreview: String(data.extractedTextPreview || ''),
            createdAt: timestampToIso(data.createdAt),
          };
        }),
      );
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/modules`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubSprints = onSnapshot(
    query(collection(db, 'users', uid, 'sprints'), where('ownerId', '==', uid), orderBy('createdAt', 'desc')),
    (snap) => {
      const first = snap.docs[0];
      if (!first) {
        callbacks.onSprint(null);
        return;
      }
      const data = first.data();
      callbacks.onSprint({
        id: first.id,
        generatedAt: timestampToIso(data.createdAt),
        hoursAvailable: Number(data.hoursAvailable || 2),
        focusMessage: String(data.focusMessage || ''),
        steps: Array.isArray(data.steps) ? data.steps : [],
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/sprints`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubProgress = onSnapshot(
    query(collection(db, 'users', uid, 'progressReports'), where('ownerId', '==', uid), orderBy('createdAt', 'desc')),
    (snap) => {
      const first = snap.docs[0];
      if (!first) {
        callbacks.onProgressReport(null);
        return;
      }
      const data = first.data();
      callbacks.onProgressReport({
        id: first.id,
        createdAt: timestampToIso(data.createdAt),
        overallStatusSummary: String(data.overallStatusSummary || ''),
        analyzedEmailCount: Number(data.analyzedEmailCount || 0),
        courseProgress: Array.isArray(data.courseProgress) ? data.courseProgress : [],
        prioritizedTopics: Array.isArray(data.prioritizedTopics) ? data.prioritizedTopics : [],
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/progressReports`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubTutor = onSnapshot(
    query(collection(db, 'users', uid, 'tutorThreads'), where('ownerId', '==', uid), orderBy('updatedAt', 'desc')),
    (snap) => {
      callbacks.onTutorThreads(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            mode: data.mode === 'socratic' ? 'socratic' : 'qa',
            focusCourse: String(data.focusCourse || 'ALL'),
            masteredConcepts: Array.isArray(data.masteredConcepts)
              ? data.masteredConcepts.map(String)
              : [],
            title: String(data.title || 'Course Study Assistant'),
            messages: Array.isArray(data.messages) ? data.messages : [],
            createdAt: timestampToIso(data.createdAt),
          };
        }),
      );
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/tutorThreads`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubQuizzes = onSnapshot(
    query(collection(db, 'users', uid, 'quizzes'), where('ownerId', '==', uid), orderBy('createdAt', 'desc')),
    (snap) => {
      callbacks.onQuizzes(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || 'Course Practice Quiz'),
            courseCode: String(data.courseCode || 'ALL'),
            topicFocus: String(data.topicFocus || 'Course Review'),
            difficulty:
              data.difficulty === 'Review' || data.difficulty === 'Challenge'
                ? data.difficulty
                : 'Standard',
            questions: Array.isArray(data.questions) ? data.questions : [],
            answers: Array.isArray(data.answers) ? data.answers : [],
            score: Number(data.score || 0),
            totalQuestions: Number(data.totalQuestions || 1),
            completed: Boolean(data.completed),
            createdAt: timestampToIso(data.createdAt),
          };
        }),
      );
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/quizzes`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubNotes = onSnapshot(
    query(collection(db, 'users', uid, 'notes'), where('ownerId', '==', uid)),
    (snap) => {
      const items: Array<SmartNoteCard & { _sortTime: string }> = snap.docs.map((d) => {
        const data = d.data();
        const rawSettings = (data.codeSettings || {}) as Partial<SmartNoteCodeSettings>;
        const taxonomyFolder = normalizeTaxonomyFolder(data.taxonomyFolder);
        const cardType: SmartNoteCard['cardType'] =
          data.cardType === 'code' ||
          data.cardType === 'checklist' ||
          data.cardType === 'flashcard' ||
          data.cardType === 'template'
            ? data.cardType
            : 'note';
        const colorTag: SmartNoteCard['colorTag'] =
          data.colorTag === 'blue' ||
          data.colorTag === 'amber' ||
          data.colorTag === 'emerald' ||
          data.colorTag === 'rose'
            ? data.colorTag
            : 'slate';
        const theme: SmartNoteCodeSettings['theme'] =
          rawSettings.theme === 'light' ? 'light' : 'dark';
        const fontSize: SmartNoteCodeSettings['fontSize'] =
          rawSettings.fontSize === 'sm' || rawSettings.fontSize === 'lg'
            ? rawSettings.fontSize
            : 'md';
        return {
          id: d.id,
          courseCode: String(data.courseCode || 'AIL1001'),
          title: String(data.title || 'Untitled Note'),
          cardType,
          colorTag,
          pinned: Boolean(data.pinned),
          content: String(data.content || ''),
          codeLanguage: String(data.codeLanguage || 'python'),
          codeSettings: {
            theme,
            showLineNumbers: rawSettings.showLineNumbers !== false,
            wordWrap: Boolean(rawSettings.wordWrap),
            fontSize,
          },
          checklistItems: Array.isArray(data.checklistItems)
            ? data.checklistItems.map((item: { text?: unknown; done?: unknown }) => ({
                text: String(item.text || ''),
                done: Boolean(item.done),
              }))
            : [],
          keywords: Array.isArray(data.keywords) ? data.keywords.map(String) : [],
          reminderAt: String(data.reminderAt || ''),
          sourceLabel: String(data.sourceLabel || 'Smart Notebook'),
          emailSubject: typeof data.emailSubject === 'string' ? data.emailSubject : '',
          flashcardHint: typeof data.flashcardHint === 'string' ? data.flashcardHint : '',
          ...(taxonomyFolder ? { taxonomyFolder } : {}),
          createdAt: timestampToIso(data.createdAt),
          _sortTime: timestampToIso(data.updatedAt || data.createdAt),
        };
      });
      items.sort((a, b) => b._sortTime.localeCompare(a._sortTime));
      callbacks.onNotes(items.map(({ _sortTime: _unused, ...rest }) => rest));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/notes`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubMeetings = onSnapshot(
    query(collection(db, 'users', uid, 'meetings'), where('ownerId', '==', uid)),
    (snap) => {
      if (!callbacks.onMeetings) return;
      const records: MeetingRecord[] = snap.docs.map((d) => {
        const data = d.data();
        const platform: MeetingPlatform =
          data.platform === 'Zoom' ||
          data.platform === 'Microsoft Teams' ||
          data.platform === 'Webex'
            ? data.platform
            : 'Google Meet';
        const sttProvider: MeetingSttProvider =
          data.sttProvider === 'Google Speech' || data.sttProvider === 'Deepgram'
            ? data.sttProvider
            : 'Whisper V3';
        const courseCode = String(data.courseCode || '').trim();
        const teacherName = String(data.teacherName || '').trim();
        return {
          id: d.id,
          title: String(data.title || 'Recorded Meeting'),
          ...(courseCode ? { courseCode } : {}),
          ...(teacherName ? { teacherName } : {}),
          platform,
          meetingLink: String(data.meetingLink || ''),
          meetingIdCode: String(data.meetingIdCode || ''),
          sttProvider,
          diarizationEnabled: data.diarizationEnabled !== false,
          autoSlideCapture: data.autoSlideCapture !== false,
          e2eeVerified: data.e2eeVerified !== false,
          durationSeconds: Math.max(0, Math.round(Number(data.durationSeconds) || 0)),
          executiveOverview: String(data.executiveOverview || ''),
          keyDecisions: Array.isArray(data.keyDecisions) ? data.keyDecisions.map(String) : [],
          openQuestions: Array.isArray(data.openQuestions) ? data.openQuestions.map(String) : [],
          actionItems: Array.isArray(data.actionItems)
            ? data.actionItems.map((item: Record<string, unknown>, idx: number) => ({
                id: String(item.id || `act_${idx}`),
                text: String(item.text || ''),
                assignee: String(item.assignee || 'Unassigned'),
                dueDate: String(item.dueDate || 'TBD'),
                completed: Boolean(item.completed),
                syncedToTasks: Boolean(item.syncedToTasks),
                syncedToJira: Boolean(item.syncedToJira),
              }))
            : [],
          slidePreviews: Array.isArray(data.slidePreviews)
            ? data.slidePreviews.map((s: Record<string, unknown>, idx: number) => ({
                id: String(s.id || `slide_${idx}`),
                timestamp: String(s.timestamp || '00:00'),
                title: String(s.title || `Slide ${idx + 1}`),
                caption: String(s.caption || ''),
                autoTriggered: Boolean(s.autoTriggered),
                ...(typeof s.extractedText === 'string' && s.extractedText
                  ? { extractedText: s.extractedText }
                  : {}),
                ...(typeof s.extractedCode === 'string' && s.extractedCode
                  ? { extractedCode: s.extractedCode }
                  : {}),
                ...(typeof s.codeLanguage === 'string' && s.codeLanguage
                  ? { codeLanguage: s.codeLanguage }
                  : {}),
                ...(typeof s.plainEnglishExplanation === 'string' && s.plainEnglishExplanation
                  ? { plainEnglishExplanation: s.plainEnglishExplanation }
                  : {}),
              }))
            : [],
          transcriptExcerpt: String(data.transcriptExcerpt || ''),
          ...(Array.isArray(data.keyConcepts) ? { keyConcepts: data.keyConcepts } : {}),
          ...(Array.isArray(data.classQa) ? { classQa: data.classQa } : {}),
          ...(Array.isArray(data.teacherChatNotes) ? { teacherChatNotes: data.teacherChatNotes } : {}),
          ...(data.mindMap && typeof data.mindMap === 'object' ? { mindMap: data.mindMap } : {}),
          ...(data.studyPoster && typeof data.studyPoster === 'object'
            ? { studyPoster: data.studyPoster }
            : {}),
          ...(Array.isArray(data.flashcards) ? { flashcards: data.flashcards } : {}),
          taxonomyFolder: normalizeTaxonomyFolder(data.taxonomyFolder) || 'Meeting Notes',
          createdAt: timestampToIso(data.createdAt),
        };
      });
      records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onMeetings(records);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/meetings`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubStudySets = onSnapshot(
    query(collection(db, 'users', uid, 'studySets'), where('ownerId', '==', uid)),
    (snap) => {
      if (!callbacks.onStudySets) return;
      const sets: StudySetRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || 'Study Set'),
          courseCode: String(data.courseCode || 'GENERAL'),
          sourceType: (data.sourceType as StudySetSourceType) || 'Typed Notes',
          sourceExcerpt: String(data.sourceExcerpt || ''),
          optimalGuide: data.optimalGuide as OptimalStudyGuide,
          cards: Array.isArray(data.cards) ? (data.cards as SpacedRepetitionCard[]) : [],
          practiceTest: Array.isArray(data.practiceTest)
            ? (data.practiceTest as StudySetPracticeQuestion[])
            : [],
          ...(typeof data.bestMatchSeconds === 'number'
            ? { bestMatchSeconds: data.bestMatchSeconds }
            : {}),
          createdAt: timestampToIso(data.createdAt),
        };
      });
      sets.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onStudySets(sets);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/studySets`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubModuleAnnotations = onSnapshot(
    query(collection(db, 'users', uid, 'moduleAnnotations'), where('ownerId', '==', uid)),
    (snap) => {
      if (!callbacks.onModuleAnnotations) return;
      const list: ModuleAnnotation[] = snap.docs.map((d) => {
        const data = d.data();
        const kind: PdfAnnotationKind = data.kind === 'sticky_note' ? 'sticky_note' : 'highlight';
        const color: PdfAnnotationColor =
          data.color === 'emerald' || data.color === 'sky' || data.color === 'rose'
            ? data.color
            : 'amber';
        const targetSurface: PdfAnnotationSurface =
          data.targetSurface === 'pdf_page' ? 'pdf_page' : 'document_text';
        const rects: PdfHighlightRect[] = Array.isArray(data.rects)
          ? data.rects.slice(0, 60).map((r: Record<string, unknown>) => ({
              x: Number(r.x) || 0,
              y: Number(r.y) || 0,
              w: Number(r.w) || 0,
              h: Number(r.h) || 0,
            }))
          : [];
        return {
          id: d.id,
          moduleId: String(data.moduleId || ''),
          kind,
          color,
          pageNumber: Math.max(1, Math.min(500, Math.round(Number(data.pageNumber) || 1))),
          selectedText: String(data.selectedText || ''),
          noteText: String(data.noteText || ''),
          targetSurface,
          anchorX: Math.max(0, Math.min(100, Number(data.anchorX) || 0)),
          anchorY: Math.max(0, Math.min(100, Number(data.anchorY) || 0)),
          rects,
          sectionKey: String(data.sectionKey || ''),
          startOffset: Math.max(0, Math.min(20000, Math.round(Number(data.startOffset) || 0))),
          endOffset: Math.max(0, Math.min(20000, Math.round(Number(data.endOffset) || 0))),
          createdAt: timestampToIso(data.createdAt),
        };
      });
      list.sort(
        (a, b) => a.pageNumber - b.pageNumber || a.createdAt.localeCompare(b.createdAt),
      );
      callbacks.onModuleAnnotations(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/moduleAnnotations`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubVoiceLessons = onSnapshot(
    query(collection(db, 'users', uid, 'voiceLessons'), where('ownerId', '==', uid)),
    (snap) => {
      if (!callbacks.onVoiceLessons) return;
      const items: Array<VoiceLessonSession & { _sortTime: string }> = snap.docs.map((d) => {
        const data = d.data();
        const persona: AudioLessonPersona =
          data.persona === 'gossip' ||
          data.persona === 'mc' ||
          data.persona === 'sports' ||
          data.persona === 'storyteller'
            ? data.persona
            : 'mentor';
        const learnerStyle: LearnerStyle =
          data.learnerStyle === 'visual' ||
          data.learnerStyle === 'hands_on' ||
          data.learnerStyle === 'reading'
            ? data.learnerStyle
            : 'auditory';
        const voiceName: AudioLessonVoice =
          data.voiceName === 'Puck' ||
          data.voiceName === 'Aoede' ||
          data.voiceName === 'Charon' ||
          data.voiceName === 'Fenrir' ||
          data.voiceName === 'Zephyr'
            ? data.voiceName
            : 'Kore';
        return {
          id: d.id,
          title: String(data.title || 'Audio Lesson'),
          courseCode: String(data.courseCode || 'GENERAL'),
          topic: String(data.topic || 'Study Topic'),
          persona,
          learnerStyle,
          voiceName,
          playbackSpeed: Math.max(0.5, Math.min(2.0, Number(data.playbackSpeed) || 1.0)),
          lastSummary: String(data.lastSummary || ''),
          turns: Array.isArray(data.turns) ? (data.turns as AudioLessonTurn[]) : [],
          createdAt: timestampToIso(data.createdAt),
          _sortTime: timestampToIso(data.updatedAt || data.createdAt),
        };
      });
      items.sort((a, b) => b._sortTime.localeCompare(a._sortTime));
      callbacks.onVoiceLessons(items.map(({ _sortTime: _unused, ...rest }) => rest));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/voiceLessons`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubDevResources = onSnapshot(
    query(collection(db, 'users', uid, 'devResources'), where('ownerId', '==', uid)),
    (snap) => {
      if (!callbacks.onDevResources) return;
      const list: DevResourceItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || 'Developer Resource'),
          url: String(data.url || 'https://developer.mozilla.org'),
          category: (data.category as DevResourceCategory) || 'Web Basics (HTML/CSS/JS)',
          description: String(data.description || ''),
          tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
          learnerFit: Array.isArray(data.learnerFit) ? (data.learnerFit as LearnerStyle[]) : ['reading'],
          level:
            data.level === 'Beginner' || data.level === 'Intermediate' ? data.level : 'All Levels',
          howToUseSteps: Array.isArray(data.howToUseSteps) ? data.howToUseSteps.map(String) : [],
          isBuiltIn: false,
          createdAt: timestampToIso(data.createdAt),
        };
      });
      list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      callbacks.onDevResources(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/devResources`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubGamification = onSnapshot(
    query(collection(db, 'users', uid, 'gamification'), where('ownerId', '==', uid)),
    (snap) => {
      if (!callbacks.onGamification) return;
      const first = snap.docs[0];
      if (!first) {
        callbacks.onGamification(null);
        return;
      }
      const data = first.data();
      callbacks.onGamification({
        id: first.id,
        currentStreakDays: Math.max(0, Number(data.currentStreakDays || 0)),
        longestStreakDays: Math.max(0, Number(data.longestStreakDays || 0)),
        lastStudyDate: String(data.lastStudyDate || ''),
        activeDates: Array.isArray(data.activeDates) ? data.activeDates.map(String) : [],
        streakFreezes: Math.max(0, Number(data.streakFreezes || 0)),
        freezeDates: Array.isArray(data.freezeDates) ? data.freezeDates.map(String) : [],
        totalXp: Math.max(0, Number(data.totalXp || 0)),
        tutorActionsCount: Math.max(0, Number(data.tutorActionsCount || 0)),
        libraryActionsCount: Math.max(0, Number(data.libraryActionsCount || 0)),
        meetingActionsCount: Math.max(0, Number(data.meetingActionsCount || 0)),
        roadmapActionsCount: Math.max(0, Number(data.roadmapActionsCount || 0)),
        accessibilityActionsCount: Math.max(0, Number(data.accessibilityActionsCount || 0)),
        unlockedBadges: Array.isArray(data.unlockedBadges)
          ? (data.unlockedBadges as UnlockedBadgeRecord[])
          : [],
        recentEvents: Array.isArray(data.recentEvents)
          ? (data.recentEvents as GamificationEventRecord[])
          : [],
        createdAt: timestampToIso(data.createdAt),
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/gamification`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubStudyRoadmaps = onSnapshot(
    query(collection(db, 'users', uid, 'studyRoadmaps'), where('ownerId', '==', uid)),
    (snap) => {
      if (!callbacks.onStudyRoadmaps) return;
      const items: StudyRoadmap[] = snap.docs.map((d) => {
        const data = d.data();
        const learnerStyle: LearnerStyle =
          data.learnerStyle === 'auditory' ||
          data.learnerStyle === 'visual' ||
          data.learnerStyle === 'hands_on'
            ? data.learnerStyle
            : 'reading';
        return {
          id: d.id,
          title: String(data.title || 'Mastery Roadmap'),
          courseCode: String(data.courseCode || 'GENERAL'),
          topicGoal: String(data.topicGoal || ''),
          sourceLabel: String(data.sourceLabel || 'Topic Goal'),
          learnerStyle,
          assistiveModeNotes: String(data.assistiveModeNotes || ''),
          topicSummary: String(data.topicSummary || ''),
          detectedSyllabusUnits: Array.isArray(data.detectedSyllabusUnits)
            ? data.detectedSyllabusUnits.map(String)
            : [],
          stages: Array.isArray(data.stages) ? (data.stages as RoadmapStage[]) : [],
          verifiedResources: Array.isArray(data.verifiedResources)
            ? (data.verifiedResources as RoadmapVerifiedResource[])
            : [],
          starterCards: Array.isArray(data.starterCards)
            ? (data.starterCards as RoadmapFlashcardSeed[])
            : [],
          resourcesAddedCount: Math.max(0, Number(data.resourcesAddedCount || 0)),
          createdAt: timestampToIso(data.createdAt),
        };
      });
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onStudyRoadmaps(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/studyRoadmaps`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubMistakes = onSnapshot(
    query(collection(db, 'users', uid, 'mistakes'), where('ownerId', '==', uid), limit(60)),
    (snap) => {
      if (!callbacks.onMistakes) return;
      const items: MistakeVaultItem[] = snap.docs.map((d) => {
        const data = d.data();
        const sourceMode: MistakeSourceMode =
          data.sourceMode === 'shorts' ||
          data.sourceMode === 'boss_rush' ||
          data.sourceMode === 'coach'
            ? data.sourceMode
            : 'quiz';
        return {
          id: d.id,
          courseCode: String(data.courseCode || 'GENERAL'),
          topic: String(data.topic || 'Core Concept'),
          prompt: String(data.prompt || ''),
          userWrongAnswer: String(data.userWrongAnswer || ''),
          correctAnswer: String(data.correctAnswer || ''),
          reflectionNote: String(data.reflectionNote || ''),
          sourceMode,
          mistakeCount: Math.max(1, Number(data.mistakeCount || 1)),
          mastered: Boolean(data.mastered),
          nextReviewAt: String(data.nextReviewAt || new Date().toISOString()),
          createdAt: timestampToIso(data.createdAt),
        };
      });
      items.sort((a, b) => {
        if (a.mastered !== b.mastered) return a.mastered ? 1 : -1;
        return b.createdAt.localeCompare(a.createdAt);
      });
      callbacks.onMistakes(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/mistakes`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubStudyShorts = onSnapshot(
    query(collection(db, 'users', uid, 'studyShorts'), where('ownerId', '==', uid), limit(80)),
    (snap) => {
      if (!callbacks.onStudyShorts) return;
      const items: StudyShortItem[] = snap.docs.map((d) => {
        const data = d.data();
        const kind: StudyShortKind =
          data.kind === 'quiz_challenge' ||
          data.kind === 'flashcard_flip' ||
          data.kind === 'code_output' ||
          data.kind === 'fix_bug' ||
          data.kind === 'audio_story' ||
          data.kind === 'roadmap_step'
            ? data.kind
            : 'concept_hook';
        const visualTheme: StudyShortItem['visualTheme'] =
          data.visualTheme === 'obsidian' ||
          data.visualTheme === 'emerald' ||
          data.visualTheme === 'crimson' ||
          data.visualTheme === 'amber' ||
          data.visualTheme === 'violet'
            ? data.visualTheme
            : 'cobalt';
        return {
          id: d.id,
          kind,
          courseCode: String(data.courseCode || 'GENERAL'),
          topic: String(data.topic || 'Study Short'),
          hookLine: String(data.hookLine || ''),
          headline: String(data.headline || 'Study Short'),
          body: String(data.body || ''),
          spokenScript: String(data.spokenScript || ''),
          takeaway: String(data.takeaway || ''),
          ...(typeof data.codeOrFormula === 'string' && data.codeOrFormula
            ? { codeOrFormula: data.codeOrFormula }
            : {}),
          ...(typeof data.buggyCode === 'string' && data.buggyCode
            ? { buggyCode: data.buggyCode }
            : {}),
          ...(typeof data.fixedHint === 'string' && data.fixedHint
            ? { fixedHint: data.fixedHint }
            : {}),
          ...(typeof data.expectedCheck === 'string' && data.expectedCheck
            ? { expectedCheck: data.expectedCheck }
            : {}),
          ...(typeof data.codeLanguage === 'string' && data.codeLanguage
            ? { codeLanguage: data.codeLanguage as FixBugLanguage }
            : {}),
          ...(Array.isArray(data.options) ? { options: data.options.map(String).slice(0, 4) } : {}),
          ...(typeof data.correctIndex === 'number' ? { correctIndex: data.correctIndex } : {}),
          ...(typeof data.cardFront === 'string' && data.cardFront ? { cardFront: data.cardFront } : {}),
          ...(typeof data.cardBack === 'string' && data.cardBack ? { cardBack: data.cardBack } : {}),
          ...(typeof data.cardHint === 'string' && data.cardHint ? { cardHint: data.cardHint } : {}),
          sourceLabel: String(data.sourceLabel || 'Saved Short'),
          visualTheme,
          durationSec: Math.max(5, Math.min(300, Number(data.durationSec || 20))),
          isAiGenerated: data.isAiGenerated !== false,
          ...(typeof data.mediaKind === 'string'
            ? { mediaKind: data.mediaKind as StudyShortMediaKind }
            : {}),
          ...(typeof data.sourceFormat === 'string'
            ? { sourceFormat: data.sourceFormat as StudyShortSourceFormat }
            : {}),
          ...(typeof data.videoSessionId === 'string' && data.videoSessionId
            ? { videoSessionId: data.videoSessionId }
            : {}),
          ...(typeof data.clipStartSec === 'number' ? { clipStartSec: data.clipStartSec } : {}),
          ...(typeof data.clipEndSec === 'number' ? { clipEndSec: data.clipEndSec } : {}),
          ...(typeof data.mediaUrl === 'string' && data.mediaUrl ? { mediaUrl: data.mediaUrl } : {}),
          ...(typeof data.posterFrameUrl === 'string' && data.posterFrameUrl
            ? { posterFrameUrl: data.posterFrameUrl }
            : {}),
          createdAt: timestampToIso(data.createdAt),
        };
      });
      items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      callbacks.onStudyShorts(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/studyShorts`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  const unsubPreferences = onSnapshot(
    doc(db, 'users', uid, 'preferences', 'settings'),
    (snap) => {
      if (!callbacks.onUserPreferences) return;
      if (!snap.exists()) {
        callbacks.onUserPreferences(null);
        return;
      }
      const data = snap.data();
      const vibe: StudyShortVibe =
        data.shortsVibe === 'juicy_gossip' ||
        data.shortsVibe === 'sports_cast' ||
        data.shortsVibe === 'rapid_exam' ||
        data.shortsVibe === 'visual_story'
          ? data.shortsVibe
          : 'hype_mc';
        const vibeLevel: LearnerStyle =
          data.preferredLearningVibe === 'auditory' ||
          data.preferredLearningVibe === 'hands_on' ||
          data.preferredLearningVibe === 'reading'
            ? data.preferredLearningVibe
            : 'visual';
        callbacks.onUserPreferences({
          shortsVibe: vibe,
          shortsAutoSpeak: Boolean(data.shortsAutoSpeak),
          shortsAutoAdvance: Boolean(data.shortsAutoAdvance),
          shortsFilterKind: String(data.shortsFilterKind || 'all'),
          shortsCourseCode: String(data.shortsCourseCode || 'ALL'),
          shortsLikedIds: Array.isArray(data.shortsLikedIds) ? data.shortsLikedIds.map(String) : [],
          shortsSavedIds: Array.isArray(data.shortsSavedIds) ? data.shortsSavedIds.map(String) : [],
          quizMasteryUntil100: data.quizMasteryUntil100 !== false,
          colorMode: data.colorMode === 'dark' ? 'dark' : 'light',
          themePresetId: String(data.themePresetId || 'ivory_gold_editorial'),
          fontTheme: String(data.fontTheme || 'modern'),
          textScale: Math.max(0.85, Math.min(2.0, Number(data.textScale || 1))),
          speechRate: Math.max(0.75, Math.min(2.0, Number(data.speechRate || 1))),
          dyslexiaFriendly: Boolean(data.dyslexiaFriendly),
          highContrast: Boolean(data.highContrast),
          simplifiedFocusMode: Boolean(data.simplifiedFocusMode),
          reducedMotion: Boolean(data.reducedMotion),
          powerToolsEnabled: Boolean(data.powerToolsEnabled),
          firstWinCompleted: Boolean(data.firstWinCompleted),
          preferredLearningVibe: vibeLevel,
          updatedAt: timestampToIso(data.updatedAt),
        });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `users/${uid}/preferences/settings`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    },
  );

  return () => {
    unsubCourses();
    unsubTasks();
    unsubLectures();
    unsubModules();
    unsubSprints();
    unsubProgress();
    unsubTutor();
    unsubQuizzes();
    unsubNotes();
    unsubMeetings();
    unsubStudySets();
    unsubModuleAnnotations();
    unsubVoiceLessons();
    unsubDevResources();
    unsubGamification();
    unsubStudyRoadmaps();
    unsubMistakes();
    unsubStudyShorts();
    unsubPreferences();
  };
}

export async function createCourseDoc(uid: string, course: Omit<Course, 'id'>): Promise<void> {
  const id = makeDocId('course');
  const path = `users/${uid}/courses/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'courses', id), {
      ownerId: uid,
      code: clampStr(course.code, 24, 'COURSE'),
      title: clampStr(course.title, 160, 'Untitled Course'),
      lecturer: clampStr(course.lecturer, 120, 'TBA'),
      semester: clampStr(course.semester, 120, 'Semester 1'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCourseDoc(uid: string, courseId: string): Promise<void> {
  const path = `users/${uid}/courses/${courseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'courses', courseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTaskDoc(
  uid: string,
  task: Omit<ClassworkItem, 'id' | 'createdAt'>,
): Promise<void> {
  const id = makeDocId('task');
  const path = `users/${uid}/tasks/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'tasks', id), {
      ownerId: uid,
      courseCode: clampStr(task.courseCode, 24, 'AI-101'),
      courseTitle: clampStr(task.courseTitle, 160, 'AI Associate Degree'),
      title: clampStr(task.title, 240, 'Classwork Task'),
      type: task.type,
      status: task.status,
      dueDate: clampStr(task.dueDate, 32, 'TBD'),
      estimatedMinutes: Math.max(1, Math.min(600, Math.round(Number(task.estimatedMinutes) || 30))),
      source: task.source,
      notes: clampStr(task.notes, 2000, ''),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskStatusDoc(
  uid: string,
  taskId: string,
  status: ClassworkStatus,
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTaskScheduleDoc(
  uid: string,
  taskId: string,
  updates: { dueDate?: string; notes?: string; estimatedMinutes?: number },
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.dueDate === 'string' && updates.dueDate.trim()) {
      payload.dueDate = clampStr(updates.dueDate, 32, 'TBD');
    }
    if (typeof updates.notes === 'string') {
      payload.notes = clampStr(updates.notes, 2000, '');
    }
    if (typeof updates.estimatedMinutes === 'number' && Number.isFinite(updates.estimatedMinutes)) {
      payload.estimatedMinutes = Math.max(1, Math.min(600, Math.round(updates.estimatedMinutes)));
    }
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTaskDoc(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createLectureDoc(
  uid: string,
  lecture: Omit<LectureAnalysis, 'id' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('lec');
  const path = `users/${uid}/lectures/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'lectures', id), {
      ownerId: uid,
      courseCode: clampStr(lecture.courseCode, 24, 'AI-101'),
      moduleTopic: clampStr(lecture.moduleTopic, 160, 'General Lecture'),
      keywords: clampKeywords(lecture.keywords),
      title: clampStr(lecture.title, 240, 'Zoom Class'),
      lectureDate: clampStr(lecture.lectureDate, 32, new Date().toISOString().slice(0, 10)),
      sourceType: lecture.sourceType,
      fileName: clampStr(lecture.fileName, 240, 'Transcript'),
      durationOrLines: clampStr(lecture.durationOrLines, 80, 'Analyzed'),
      plainEnglishSummary: clampStr(lecture.plainEnglishSummary, 4000, 'Summary generated.'),
      keyConcepts: (lecture.keyConcepts || []).slice(0, 25),
      actionItems: (lecture.actionItems || []).slice(0, 25),
      checkQuestions: (lecture.checkQuestions || []).slice(0, 15),
      rawExcerpt: clampStr(lecture.rawExcerpt, 8000, ''),
      ...(Array.isArray(lecture.studentNameMentions)
        ? {
            studentNameMentions: lecture.studentNameMentions.slice(0, 25).map((m) => ({
              timestamp: clampStr(m.timestamp, 24, '00:00'),
              startSeconds: Math.max(0, Math.round(Number(m.startSeconds) || 0)),
              context: clampStr(m.context, 800, ''),
              reason: clampStr(m.reason, 400, ''),
            })),
          }
        : {}),
      ...(Array.isArray(lecture.classifiedMoments)
        ? {
            classifiedMoments: lecture.classifiedMoments.slice(0, 50).map((m) => ({
              timestamp: clampStr(m.timestamp, 24, '00:00'),
              startSeconds: Math.max(0, Math.round(Number(m.startSeconds) || 0)),
              endSeconds: Math.max(0, Math.round(Number(m.endSeconds) || 0)),
              category: m.category || 'Key Point',
              title: clampStr(m.title, 200, 'Key Moment'),
              summary: clampStr(m.summary, 1000, ''),
              codeSnippet: clampStr(m.codeSnippet, 3000, ''),
              codeLanguage: clampStr(m.codeLanguage, 32, ''),
              screenshotNeeded: Boolean(m.screenshotNeeded),
            })),
          }
        : {}),
      ...(Array.isArray(lecture.tipsAndWarnings)
        ? {
            tipsAndWarnings: lecture.tipsAndWarnings
              .slice(0, 25)
              .map((t) => clampStr(t, 480, ''))
              .filter(Boolean),
          }
        : {}),
      ...(typeof lecture.fullTranscript === 'string' && lecture.fullTranscript.trim()
        ? { fullTranscript: clampStr(lecture.fullTranscript, 24900, '') }
        : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateLectureActionsDoc(
  uid: string,
  lectureId: string,
  actionItems: LectureAnalysis['actionItems'],
): Promise<void> {
  const path = `users/${uid}/lectures/${lectureId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'lectures', lectureId), {
      actionItems: actionItems.slice(0, 25),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLectureOrganizationDoc(
  uid: string,
  lectureId: string,
  updates: { courseCode: string; moduleTopic: string; keywords: string[]; title: string },
): Promise<void> {
  const path = `users/${uid}/lectures/${lectureId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'lectures', lectureId), {
      courseCode: clampStr(updates.courseCode, 24, 'AI-101'),
      moduleTopic: clampStr(updates.moduleTopic, 160, 'General Lecture'),
      keywords: clampKeywords(updates.keywords),
      title: clampStr(updates.title, 240, 'Zoom Class'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLectureDoc(uid: string, lectureId: string): Promise<void> {
  const path = `users/${uid}/lectures/${lectureId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'lectures', lectureId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createModuleDoc(
  uid: string,
  mod: Omit<ModuleGuide, 'id' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('mod');
  const path = `users/${uid}/modules/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'modules', id), {
      ownerId: uid,
      courseCode: clampStr(mod.courseCode, 24, 'AI-101'),
      moduleTopic: clampStr(mod.moduleTopic, 160, 'General Module'),
      keywords: clampKeywords(mod.keywords),
      title: clampStr(mod.title, 240, 'Course Module'),
      fileName: clampStr(mod.fileName, 240, 'Module File'),
      overview: clampStr(mod.overview, 4000, 'Overview generated.'),
      learningObjectives: (mod.learningObjectives || [])
        .slice(0, 20)
        .map((s) => clampStr(s, 500, 'Objective')),
      topicBreakdowns: (mod.topicBreakdowns || []).slice(0, 30),
      difficultyNote: clampStr(mod.difficultyNote, 2000, ''),
      extractedTextPreview: clampStr(mod.extractedTextPreview, 8000, ''),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateModuleOrganizationDoc(
  uid: string,
  moduleId: string,
  updates: { courseCode: string; moduleTopic: string; keywords: string[]; title: string },
): Promise<void> {
  const path = `users/${uid}/modules/${moduleId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'modules', moduleId), {
      courseCode: clampStr(updates.courseCode, 24, 'AI-101'),
      moduleTopic: clampStr(updates.moduleTopic, 160, 'General Module'),
      keywords: clampKeywords(updates.keywords),
      title: clampStr(updates.title, 240, 'Course Module'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteModuleDoc(uid: string, moduleId: string): Promise<void> {
  const path = `users/${uid}/modules/${moduleId}`;
  try {
    const annSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'moduleAnnotations'),
        where('ownerId', '==', uid),
        where('moduleId', '==', moduleId),
      ),
    );
    if (annSnap.empty) {
      await deleteDoc(doc(db, 'users', uid, 'modules', moduleId));
    } else {
      const batch = writeBatch(db);
      for (const annDoc of annSnap.docs) {
        batch.delete(annDoc.ref);
      }
      batch.delete(doc(db, 'users', uid, 'modules', moduleId));
      await batch.commit();
    }
    void deletePdfBlob(moduleId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function clampPct(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Number(n.toFixed(3))));
}

export async function createModuleAnnotationDoc(
  uid: string,
  annotation: Omit<ModuleAnnotation, 'id' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('ann');
  const path = `users/${uid}/moduleAnnotations/${id}`;
  const kind: PdfAnnotationKind = annotation.kind === 'sticky_note' ? 'sticky_note' : 'highlight';
  const color: PdfAnnotationColor =
    annotation.color === 'emerald' || annotation.color === 'sky' || annotation.color === 'rose'
      ? annotation.color
      : 'amber';
  const targetSurface: PdfAnnotationSurface =
    annotation.targetSurface === 'pdf_page' ? 'pdf_page' : 'document_text';
  const selectedText =
    kind === 'highlight'
      ? clampStr(annotation.selectedText, 2000, 'Highlighted passage')
      : String(annotation.selectedText || '').trim().slice(0, 2000);
  const noteText =
    kind === 'sticky_note'
      ? clampStr(annotation.noteText, 2000, 'Study note')
      : String(annotation.noteText || '').trim().slice(0, 2000);
  const safeRects: PdfHighlightRect[] = Array.isArray(annotation.rects)
    ? annotation.rects.slice(0, 60).map((r) => ({
        x: clampPct(r.x),
        y: clampPct(r.y),
        w: clampPct(r.w),
        h: clampPct(r.h),
      }))
    : [];

  try {
    await setDoc(doc(db, 'users', uid, 'moduleAnnotations', id), {
      ownerId: uid,
      moduleId: clampStr(annotation.moduleId, 128, 'mod_unknown'),
      kind,
      color,
      pageNumber: Math.max(1, Math.min(500, Math.round(Number(annotation.pageNumber) || 1))),
      selectedText,
      noteText,
      targetSurface,
      anchorX: clampPct(annotation.anchorX),
      anchorY: clampPct(annotation.anchorY),
      rects: safeRects,
      sectionKey: String(annotation.sectionKey || '').trim().slice(0, 120),
      startOffset: Math.max(0, Math.min(20000, Math.round(Number(annotation.startOffset) || 0))),
      endOffset: Math.max(0, Math.min(20000, Math.round(Number(annotation.endOffset) || 0))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateModuleAnnotationDoc(
  uid: string,
  annotationId: string,
  updates: {
    noteText?: string;
    color?: PdfAnnotationColor;
    anchorX?: number;
    anchorY?: number;
  },
  kind?: PdfAnnotationKind,
): Promise<void> {
  const path = `users/${uid}/moduleAnnotations/${annotationId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.noteText !== undefined) {
    payload.noteText =
      kind === 'sticky_note'
        ? clampStr(updates.noteText, 2000, 'Study note')
        : String(updates.noteText || '').trim().slice(0, 2000);
  }
  if (updates.color) {
    payload.color =
      updates.color === 'emerald' || updates.color === 'sky' || updates.color === 'rose'
        ? updates.color
        : 'amber';
  }
  if (typeof updates.anchorX === 'number' && Number.isFinite(updates.anchorX)) {
    payload.anchorX = clampPct(updates.anchorX);
  }
  if (typeof updates.anchorY === 'number' && Number.isFinite(updates.anchorY)) {
    payload.anchorY = clampPct(updates.anchorY);
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'moduleAnnotations', annotationId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteModuleAnnotationDoc(uid: string, annotationId: string): Promise<void> {
  const path = `users/${uid}/moduleAnnotations/${annotationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'moduleAnnotations', annotationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createSprintDoc(
  uid: string,
  sprint: Omit<CatchUpSprint, 'id' | 'generatedAt'>,
): Promise<void> {
  const id = makeDocId('sprint');
  const path = `users/${uid}/sprints/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'sprints', id), {
      ownerId: uid,
      hoursAvailable: Math.max(0.5, Math.min(24, Number(sprint.hoursAvailable) || 2)),
      focusMessage: clampStr(sprint.focusMessage, 1000, 'Focus on one step at a time.'),
      steps: (sprint.steps || []).slice(0, 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSprintStepsDoc(
  uid: string,
  sprintId: string,
  steps: CatchUpSprint['steps'],
): Promise<void> {
  const path = `users/${uid}/sprints/${sprintId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'sprints', sprintId), {
      steps: steps.slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createProgressReportDoc(
  uid: string,
  report: Omit<ProgressReport, 'id' | 'createdAt'>,
): Promise<void> {
  const id = makeDocId('report');
  const path = `users/${uid}/progressReports/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'progressReports', id), {
      ownerId: uid,
      overallStatusSummary: clampStr(
        report.overallStatusSummary,
        2000,
        'Progress report generated.',
      ),
      analyzedEmailCount: Math.max(0, Math.min(100, Math.round(Number(report.analyzedEmailCount) || 0))),
      courseProgress: (report.courseProgress || []).slice(0, 20),
      prioritizedTopics: (report.prioritizedTopics || []).slice(0, 25),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveTutorThreadMessagesDoc(
  uid: string,
  existingThreadId: string | null,
  payload: {
    mode: TutorMode;
    focusCourse: string;
    masteredConcepts: string[];
    messages: TutorMessage[];
    title?: string;
  },
): Promise<string> {
  const sanitized = payload.messages.slice(-40).map((m) => ({
    role: m.role,
    text: clampStr(m.text, 6000, ''),
    citations: Array.isArray(m.citations) ? m.citations.slice(0, 8) : [],
    ...(m.evaluationStatus ? { evaluationStatus: m.evaluationStatus } : {}),
    ...(m.conceptFocus ? { conceptFocus: clampStr(m.conceptFocus, 160, '') } : {}),
    ...(m.hintText ? { hintText: clampStr(m.hintText, 1200, '') } : {}),
  }));

  const safeMastered = Array.from(
    new Set(
      (payload.masteredConcepts || [])
        .map((c) => clampStr(c, 120, ''))
        .filter(Boolean),
    ),
  ).slice(0, 30);

  const threadTitle = clampStr(
    payload.title ||
      sanitized.find((m) => m.role === 'user')?.text ||
      (payload.mode === 'socratic' ? 'Mastery Coach Session' : 'Course Study Assistant'),
    160,
    'Course Study Assistant',
  );

  const safeCourse = clampStr(payload.focusCourse, 24, 'ALL');

  if (existingThreadId) {
    const path = `users/${uid}/tutorThreads/${existingThreadId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'tutorThreads', existingThreadId), {
        mode: payload.mode,
        focusCourse: safeCourse,
        masteredConcepts: safeMastered,
        messages: sanitized,
        title: threadTitle,
        updatedAt: serverTimestamp(),
      });
      return existingThreadId;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const id = makeDocId('thread');
    const path = `users/${uid}/tutorThreads/${id}`;
    try {
      await setDoc(doc(db, 'users', uid, 'tutorThreads', id), {
        ownerId: uid,
        mode: payload.mode,
        focusCourse: safeCourse,
        masteredConcepts: safeMastered,
        title: threadTitle,
        messages: sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function clearTutorThreadDoc(uid: string, threadId: string): Promise<void> {
  const path = `users/${uid}/tutorThreads/${threadId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tutorThreads', threadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createQuizDoc(
  uid: string,
  quiz: Omit<InteractiveQuiz, 'id' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('quiz');
  const path = `users/${uid}/quizzes/${id}`;
  const safeQuestions = (quiz.questions || []).slice(0, 35);
  const safeTotal = Math.max(1, Math.min(35, safeQuestions.length || quiz.totalQuestions || 1));
  try {
    await setDoc(doc(db, 'users', uid, 'quizzes', id), {
      ownerId: uid,
      title: clampStr(quiz.title, 200, 'Course Practice Quiz'),
      courseCode: clampStr(quiz.courseCode, 24, 'ALL'),
      topicFocus: clampStr(quiz.topicFocus, 200, 'Course Review'),
      difficulty: quiz.difficulty,
      questions: safeQuestions,
      answers: (quiz.answers || []).slice(0, 35),
      score: Math.max(0, Math.min(35, Math.round(Number(quiz.score) || 0))),
      totalQuestions: safeTotal,
      completed: Boolean(quiz.completed),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateQuizProgressDoc(
  uid: string,
  quizId: string,
  updates: {
    answers: QuizAnswerRecord[];
    score: number;
    completed: boolean;
  },
): Promise<void> {
  const path = `users/${uid}/quizzes/${quizId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'quizzes', quizId), {
      answers: (updates.answers || []).slice(0, 35),
      score: Math.max(0, Math.min(35, Math.round(Number(updates.score) || 0))),
      completed: Boolean(updates.completed),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteQuizDoc(uid: string, quizId: string): Promise<void> {
  const path = `users/${uid}/quizzes/${quizId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'quizzes', quizId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function sanitizeNotePayload(
  note: Omit<SmartNoteCard, 'id' | 'createdAt'>,
): Record<string, unknown> {
  const cardType =
    note.cardType === 'code' ||
    note.cardType === 'checklist' ||
    note.cardType === 'flashcard' ||
    note.cardType === 'template'
      ? note.cardType
      : 'note';
  const colorTag =
    note.colorTag === 'blue' ||
    note.colorTag === 'amber' ||
    note.colorTag === 'emerald' ||
    note.colorTag === 'rose'
      ? note.colorTag
      : 'slate';
  const settings = note.codeSettings || {
    theme: 'dark',
    showLineNumbers: true,
    wordWrap: false,
    fontSize: 'md',
  };
  return {
    courseCode: clampStr(note.courseCode, 24, 'AIL1001'),
    title: clampStr(note.title, 200, 'Untitled Note'),
    cardType,
    colorTag,
    pinned: Boolean(note.pinned),
    content: String(note.content ?? '').slice(0, 12000),
    codeLanguage: clampStr(note.codeLanguage, 32, 'python'),
    codeSettings: {
      theme: settings.theme === 'light' ? 'light' : 'dark',
      showLineNumbers: Boolean(settings.showLineNumbers),
      wordWrap: Boolean(settings.wordWrap),
      fontSize:
        settings.fontSize === 'sm' || settings.fontSize === 'lg' ? settings.fontSize : 'md',
    },
    checklistItems: (note.checklistItems || []).slice(0, 40).map((item) => ({
      text: clampStr(item.text, 300, 'Item'),
      done: Boolean(item.done),
    })),
    keywords: clampKeywords(note.keywords),
    reminderAt: clampStr(note.reminderAt, 40, ''),
    sourceLabel: clampStr(note.sourceLabel, 160, 'Smart Notebook'),
    emailSubject: String(note.emailSubject ?? '').trim().slice(0, 240),
    flashcardHint: String(note.flashcardHint ?? '').trim().slice(0, 400),
    ...(normalizeTaxonomyFolder(note.taxonomyFolder)
      ? { taxonomyFolder: normalizeTaxonomyFolder(note.taxonomyFolder) }
      : {}),
  };
}

export async function createSmartNoteDoc(
  uid: string,
  note: Omit<SmartNoteCard, 'id' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('note');
  const path = `users/${uid}/notes/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'notes', id), {
      ownerId: uid,
      ...sanitizeNotePayload(note),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSmartNoteDoc(
  uid: string,
  noteId: string,
  note: Omit<SmartNoteCard, 'id' | 'createdAt'>,
): Promise<void> {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    const clean = sanitizeNotePayload(note);
    delete clean.sourceLabel;
    await updateDoc(doc(db, 'users', uid, 'notes', noteId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSmartNoteDoc(uid: string, noteId: string): Promise<void> {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function sanitizeMeetingActionItems(items: MeetingActionItem[]): MeetingActionItem[] {
  return (items || []).slice(0, 30).map((item, idx) => ({
    id: clampStr(item.id, 64, `act_${idx + 1}`),
    text: clampStr(item.text, 400, 'Follow-up action item'),
    assignee: clampStr(item.assignee, 80, 'Unassigned'),
    dueDate: clampStr(item.dueDate, 32, 'TBD'),
    completed: Boolean(item.completed),
    syncedToTasks: Boolean(item.syncedToTasks),
    syncedToJira: Boolean(item.syncedToJira),
  }));
}

export async function createMeetingDoc(
  uid: string,
  meeting: Omit<MeetingRecord, 'id' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('mtg');
  const path = `users/${uid}/meetings/${id}`;
  const platform: MeetingPlatform =
    meeting.platform === 'Zoom' ||
    meeting.platform === 'Microsoft Teams' ||
    meeting.platform === 'Webex'
      ? meeting.platform
      : 'Google Meet';
  const sttProvider: MeetingSttProvider =
    meeting.sttProvider === 'Google Speech' || meeting.sttProvider === 'Deepgram'
      ? meeting.sttProvider
      : 'Whisper V3';

  const safeCourseCode = String(meeting.courseCode || '').trim().slice(0, 24);
  const safeTeacherName = String(meeting.teacherName || '').trim().slice(0, 120);
  const safeKeyConcepts = Array.isArray(meeting.keyConcepts)
    ? meeting.keyConcepts.slice(0, 25).map((c) => ({
        term: clampStr(c.term, 140, 'Concept'),
        plainEnglish: clampStr(c.plainEnglish, 800, ''),
        analogy: clampStr(c.analogy, 500, ''),
        ...(c.codeOrFormula ? { codeOrFormula: String(c.codeOrFormula).slice(0, 1200) } : {}),
      }))
    : undefined;
  const safeClassQa = Array.isArray(meeting.classQa)
    ? meeting.classQa.slice(0, 25).map((qa) => ({
        question: clampStr(qa.question, 400, 'Question'),
        answer: clampStr(qa.answer, 1200, ''),
      }))
    : undefined;
  const safeTeacherChatNotes = Array.isArray(meeting.teacherChatNotes)
    ? meeting.teacherChatNotes.slice(0, 40).map((entry) => ({
        sender: clampStr(entry.sender, 80, safeTeacherName || 'Teacher'),
        timestamp: clampStr(entry.timestamp, 24, '00:00'),
        text: clampStr(entry.text, 1200, ''),
        ...(entry.extractedCode ? { extractedCode: String(entry.extractedCode).slice(0, 3000) } : {}),
        ...(entry.codeLanguage ? { codeLanguage: clampStr(entry.codeLanguage, 32, 'python') } : {}),
      }))
    : undefined;
  const safeMindMap =
    meeting.mindMap && typeof meeting.mindMap === 'object'
      ? {
          rootTitle: clampStr(meeting.mindMap.rootTitle, 200, meeting.title || 'Class Mind Map'),
          rootSummary: clampStr(meeting.mindMap.rootSummary, 1000, ''),
          branches: (meeting.mindMap.branches || []).slice(0, 12).map((b) => ({
            title: clampStr(b.title, 140, 'Topic'),
            summary: clampStr(b.summary, 400, ''),
            courseCode: clampStr(b.courseCode, 24, safeCourseCode || 'GENERAL'),
            children: (b.children || []).slice(0, 6).map((ch) => ({
              label: clampStr(ch.label, 120, 'Detail'),
              detail: clampStr(ch.detail, 400, ''),
            })),
          })),
        }
      : undefined;
  const safeStudyPoster =
    meeting.studyPoster && typeof meeting.studyPoster === 'object'
      ? {
          headline: clampStr(meeting.studyPoster.headline, 200, meeting.title || 'Class Study Poster'),
          tagline: clampStr(meeting.studyPoster.tagline, 300, ''),
          courseLabel: clampStr(meeting.studyPoster.courseLabel, 120, safeCourseCode || 'Class Notes'),
          bigIdea: clampStr(meeting.studyPoster.bigIdea, 1500, ''),
          pillars: (meeting.studyPoster.pillars || []).slice(0, 8).map((p) => ({
            title: clampStr(p.title, 120, 'Pillar'),
            summary: clampStr(p.summary, 500, ''),
            ...(p.keyFormulaOrCode
              ? { keyFormulaOrCode: String(p.keyFormulaOrCode).slice(0, 800) }
              : {}),
          })),
          memoryHooks: (meeting.studyPoster.memoryHooks || []).slice(0, 12).map((h) => ({
            term: clampStr(h.term, 100, 'Term'),
            hook: clampStr(h.hook, 320, ''),
          })),
          workedExample: {
            title: clampStr(meeting.studyPoster.workedExample?.title, 160, 'Worked Example'),
            steps: (meeting.studyPoster.workedExample?.steps || [])
              .slice(0, 8)
              .map((s) => clampStr(s, 360, ''))
              .filter(Boolean),
            ...(meeting.studyPoster.workedExample?.codeOrMath
              ? { codeOrMath: String(meeting.studyPoster.workedExample.codeOrMath).slice(0, 1500) }
              : {}),
          },
          homeworkSpotlight: (meeting.studyPoster.homeworkSpotlight || [])
            .slice(0, 15)
            .map((s) => clampStr(s, 480, ''))
            .filter(Boolean),
        }
      : undefined;
  const safeFlashcards = Array.isArray(meeting.flashcards)
    ? meeting.flashcards.slice(0, 30).map((fc, idx) => ({
        id: clampStr(fc.id, 64, `fc_${idx + 1}`),
        front: clampStr(fc.front, 260, 'Key Term'),
        back: clampStr(fc.back, 800, ''),
        hint: clampStr(fc.hint, 260, ''),
        courseCode: clampStr(fc.courseCode, 24, safeCourseCode || 'GENERAL'),
      }))
    : undefined;

  try {
    await setDoc(doc(db, 'users', uid, 'meetings', id), {
      ownerId: uid,
      title: clampStr(meeting.title, 200, 'AI Meeting Session'),
      ...(safeCourseCode ? { courseCode: safeCourseCode } : {}),
      ...(safeTeacherName ? { teacherName: safeTeacherName } : {}),
      platform,
      meetingLink: String(meeting.meetingLink || '').trim().slice(0, 500),
      meetingIdCode: String(meeting.meetingIdCode || '').trim().slice(0, 80),
      sttProvider,
      diarizationEnabled: Boolean(meeting.diarizationEnabled),
      autoSlideCapture: Boolean(meeting.autoSlideCapture),
      e2eeVerified: meeting.e2eeVerified !== false,
      durationSeconds: Math.max(0, Math.min(43200, Math.round(Number(meeting.durationSeconds) || 0))),
      executiveOverview: String(meeting.executiveOverview || '').trim().slice(0, 4000),
      keyDecisions: (meeting.keyDecisions || [])
        .slice(0, 25)
        .map((s) => String(s || '').trim().slice(0, 500))
        .filter(Boolean),
      openQuestions: (meeting.openQuestions || [])
        .slice(0, 25)
        .map((s) => String(s || '').trim().slice(0, 500))
        .filter(Boolean),
      actionItems: sanitizeMeetingActionItems(meeting.actionItems),
      slidePreviews: (meeting.slidePreviews || []).slice(0, 30).map((s, idx) => ({
        id: clampStr(s.id, 64, `slide_${idx + 1}`),
        timestamp: clampStr(s.timestamp, 24, '00:00'),
        title: clampStr(s.title, 160, `Slide ${idx + 1}`),
        caption: String(s.caption || '').trim().slice(0, 400),
        autoTriggered: Boolean(s.autoTriggered),
        ...(s.extractedText ? { extractedText: String(s.extractedText).slice(0, 2000) } : {}),
        ...(s.extractedCode ? { extractedCode: String(s.extractedCode).slice(0, 3000) } : {}),
        ...(s.codeLanguage ? { codeLanguage: clampStr(s.codeLanguage, 32, 'python') } : {}),
        ...(s.plainEnglishExplanation
          ? { plainEnglishExplanation: String(s.plainEnglishExplanation).slice(0, 1200) }
          : {}),
      })),
      transcriptExcerpt: String(meeting.transcriptExcerpt || '').trim().slice(0, 12000),
      ...(safeKeyConcepts && safeKeyConcepts.length > 0 ? { keyConcepts: safeKeyConcepts } : {}),
      ...(safeClassQa && safeClassQa.length > 0 ? { classQa: safeClassQa } : {}),
      ...(safeTeacherChatNotes && safeTeacherChatNotes.length > 0
        ? { teacherChatNotes: safeTeacherChatNotes }
        : {}),
      ...(safeMindMap ? { mindMap: safeMindMap } : {}),
      ...(safeStudyPoster ? { studyPoster: safeStudyPoster } : {}),
      ...(safeFlashcards && safeFlashcards.length > 0 ? { flashcards: safeFlashcards } : {}),
      taxonomyFolder: normalizeTaxonomyFolder(meeting.taxonomyFolder) || 'Meeting Notes',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMeetingActionsDoc(
  uid: string,
  meetingId: string,
  actionItems: MeetingActionItem[],
): Promise<void> {
  const path = `users/${uid}/meetings/${meetingId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'meetings', meetingId), {
      actionItems: sanitizeMeetingActionItems(actionItems),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMeetingDoc(uid: string, meetingId: string): Promise<void> {
  const path = `users/${uid}/meetings/${meetingId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'meetings', meetingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_GUIDE_STRATEGIES = new Set<StudyGuideStrategyId>([
  'cornell',
  'feynman_visual',
  'comparison_matrix',
  'step_playbook',
  'concept_hierarchy',
]);

function sanitizeOptimalGuide(guide: OptimalStudyGuide): OptimalStudyGuide {
  const bestStrategy: StudyGuideStrategyId = VALID_GUIDE_STRATEGIES.has(guide?.bestStrategy)
    ? guide.bestStrategy
    : 'cornell';
  const comparisonTable = Array.isArray(guide?.comparisonTable) && guide.comparisonTable.length > 0
    ? guide.comparisonTable.slice(0, 12).map((row) => ({
        item: clampStr(row.item, 120, 'Item'),
        keyTrait: clampStr(row.keyTrait, 280, ''),
        whenToUse: clampStr(row.whenToUse, 280, ''),
      }))
    : undefined;

  return {
    bestStrategy,
    strategyLabel: clampStr(guide?.strategyLabel, 120, 'Structured Study Guide'),
    whyBestForTopic: clampStr(
      guide?.whyBestForTopic,
      1000,
      'Organized to maximize recall in the shortest possible review time.',
    ),
    estimatedStudyMinutes: Math.max(1, Math.min(240, Math.round(Number(guide?.estimatedStudyMinutes) || 15))),
    quickSummary: clampStr(guide?.quickSummary, 2000, 'Core concept summary.'),
    sections: (guide?.sections || []).slice(0, 15).map((s, i) => ({
      heading: clampStr(s.heading, 140, `Section ${i + 1}`),
      cueOrKey: clampStr(s.cueOrKey, 180, 'Key Cue'),
      content: clampStr(s.content, 1200, ''),
      ...(s.exampleOrFormula ? { exampleOrFormula: String(s.exampleOrFormula).slice(0, 800) } : {}),
    })),
    ...(comparisonTable ? { comparisonTable } : {}),
    commonMistakes: (guide?.commonMistakes || [])
      .slice(0, 12)
      .map((s) => clampStr(s, 480, ''))
      .filter(Boolean),
    memoryShortcuts: (guide?.memoryShortcuts || [])
      .slice(0, 12)
      .map((s) => clampStr(s, 480, ''))
      .filter(Boolean),
  };
}

function sanitizeSrsCards(cards: SpacedRepetitionCard[]): SpacedRepetitionCard[] {
  return (cards || []).slice(0, 40).map((c, idx) => ({
    id: clampStr(c.id, 64, `card_${idx + 1}`),
    term: clampStr(c.term, 260, `Term ${idx + 1}`),
    definition: clampStr(c.definition, 900, ''),
    hint: clampStr(c.hint, 260, ''),
    ...(c.exampleOrFormula ? { exampleOrFormula: String(c.exampleOrFormula).slice(0, 600) } : {}),
    easeFactor: Math.max(1.3, Math.min(4.0, Number(c.easeFactor) || 2.5)),
    intervalDays: Math.max(0, Math.min(3650, Number(c.intervalDays) || 0)),
    repetitions: Math.max(0, Math.min(500, Math.round(Number(c.repetitions) || 0))),
    lapses: Math.max(0, Math.min(500, Math.round(Number(c.lapses) || 0))),
    nextReviewAt: clampStr(c.nextReviewAt, 48, new Date().toISOString()),
    ...(c.lastRating === 'again' ||
    c.lastRating === 'hard' ||
    c.lastRating === 'good' ||
    c.lastRating === 'easy'
      ? { lastRating: c.lastRating }
      : {}),
  }));
}

function sanitizePracticeQuestions(questions: StudySetPracticeQuestion[]): StudySetPracticeQuestion[] {
  return (questions || []).slice(0, 20).map((q, idx) => ({
    id: clampStr(q.id, 64, `pq_${idx + 1}`),
    kind: q.kind === 'true_false' || q.kind === 'written' ? q.kind : 'mcq',
    prompt: clampStr(q.prompt, 480, `Question ${idx + 1}`),
    ...(Array.isArray(q.options) && q.options.length > 0
      ? { options: q.options.slice(0, 6).map((o) => clampStr(o, 220, '')) }
      : {}),
    ...(typeof q.correctIndex === 'number' ? { correctIndex: Math.max(0, Math.min(5, Math.round(q.correctIndex))) } : {}),
    ...(typeof q.correctBoolean === 'boolean' ? { correctBoolean: q.correctBoolean } : {}),
    expectedAnswer: clampStr(q.expectedAnswer, 480, ''),
    explanation: clampStr(q.explanation, 700, ''),
  }));
}

export async function createStudySetDoc(
  uid: string,
  studySet: Omit<StudySetRecord, 'id' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('set');
  const path = `users/${uid}/studySets/${id}`;
  const validSources: StudySetSourceType[] = [
    'Live Dictation',
    'Recorded Audio',
    'Handwritten / File',
    'Typed Notes',
    'StudyTrack Library',
  ];
  const sourceType: StudySetSourceType = validSources.includes(studySet.sourceType)
    ? studySet.sourceType
    : 'Typed Notes';

  try {
    await setDoc(doc(db, 'users', uid, 'studySets', id), {
      ownerId: uid,
      title: clampStr(studySet.title, 200, 'Instant Study Set'),
      courseCode: clampStr(studySet.courseCode, 24, 'GENERAL'),
      sourceType,
      sourceExcerpt: String(studySet.sourceExcerpt || '').trim().slice(0, 6000),
      optimalGuide: sanitizeOptimalGuide(studySet.optimalGuide),
      cards: sanitizeSrsCards(studySet.cards),
      practiceTest: sanitizePracticeQuestions(studySet.practiceTest),
      ...(typeof studySet.bestMatchSeconds === 'number'
        ? { bestMatchSeconds: Math.max(0, Math.min(3600, Number(studySet.bestMatchSeconds.toFixed(2)))) }
        : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudySetDoc(
  uid: string,
  studySetId: string,
  updates: {
    cards?: SpacedRepetitionCard[];
    bestMatchSeconds?: number;
    optimalGuide?: OptimalStudyGuide;
    title?: string;
  },
): Promise<void> {
  const path = `users/${uid}/studySets/${studySetId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.cards) payload.cards = sanitizeSrsCards(updates.cards);
  if (typeof updates.bestMatchSeconds === 'number') {
    payload.bestMatchSeconds = Math.max(0, Math.min(3600, Number(updates.bestMatchSeconds.toFixed(2))));
  }
  if (updates.optimalGuide) payload.optimalGuide = sanitizeOptimalGuide(updates.optimalGuide);
  if (updates.title) payload.title = clampStr(updates.title, 200, 'Study Set');

  try {
    await updateDoc(doc(db, 'users', uid, 'studySets', studySetId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudySetDoc(uid: string, studySetId: string): Promise<void> {
  const path = `users/${uid}/studySets/${studySetId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studySets', studySetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_AUDIO_PERSONAS = new Set<AudioLessonPersona>([
  'gossip',
  'mc',
  'sports',
  'storyteller',
  'mentor',
]);
const VALID_LEARNER_STYLES = new Set<LearnerStyle>([
  'auditory',
  'visual',
  'hands_on',
  'reading',
]);
const VALID_AUDIO_VOICES = new Set<AudioLessonVoice>([
  'Kore',
  'Puck',
  'Aoede',
  'Charon',
  'Fenrir',
  'Zephyr',
]);
const VALID_RESOURCE_CATEGORIES = new Set<DevResourceCategory>([
  'Web Basics (HTML/CSS/JS)',
  'React, Vite & Angular',
  'Node, Backend & SQL',
  'Python, AI & Statistics',
  'UI & Animation Inspiration',
  'GitHub Repos & Playgrounds',
  'Entry-Level Software Guides',
]);

function sanitizeAudioTurns(turns: AudioLessonTurn[]): AudioLessonTurn[] {
  return (turns || []).slice(-50).map((t, idx) => ({
    id: clampStr(t.id, 64, `turn_${idx + 1}`),
    role: t.role === 'user' ? 'user' : 'assistant',
    text: clampStr(t.text, 5000, ''),
    ...(t.spokenScript ? { spokenScript: clampStr(t.spokenScript, 4000, '') } : {}),
    ...(t.personaUsed && VALID_AUDIO_PERSONAS.has(t.personaUsed)
      ? { personaUsed: t.personaUsed }
      : {}),
    createdAt: clampStr(t.createdAt, 48, new Date().toISOString()),
    ...(Array.isArray(t.suggestedLinks) && t.suggestedLinks.length > 0
      ? {
          suggestedLinks: t.suggestedLinks
            .filter((lnk) => /^https?:\/\/.+/i.test(String(lnk.url || '').trim()))
            .slice(0, 6)
            .map((lnk) => ({
              title: clampStr(lnk.title, 120, 'Resource'),
              url: clampStr(lnk.url, 400, 'https://www.w3schools.com'),
              category: clampStr(lnk.category, 60, 'Reference'),
            })),
        }
      : {}),
  }));
}

export async function createVoiceLessonDoc(
  uid: string,
  lesson: Omit<VoiceLessonSession, 'id' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('vlesson');
  const path = `users/${uid}/voiceLessons/${id}`;
  const persona: AudioLessonPersona = VALID_AUDIO_PERSONAS.has(lesson.persona)
    ? lesson.persona
    : 'mentor';
  const learnerStyle: LearnerStyle = VALID_LEARNER_STYLES.has(lesson.learnerStyle)
    ? lesson.learnerStyle
    : 'auditory';
  const voiceName: AudioLessonVoice = VALID_AUDIO_VOICES.has(lesson.voiceName)
    ? lesson.voiceName
    : 'Kore';

  try {
    await setDoc(doc(db, 'users', uid, 'voiceLessons', id), {
      ownerId: uid,
      title: clampStr(lesson.title, 200, 'Audio Story Session'),
      courseCode: clampStr(lesson.courseCode, 24, 'GENERAL'),
      topic: clampStr(lesson.topic, 240, 'Study Topic'),
      persona,
      learnerStyle,
      voiceName,
      playbackSpeed: Math.max(0.5, Math.min(2.0, Number(lesson.playbackSpeed) || 1.0)),
      lastSummary: clampStr(lesson.lastSummary, 2000, ''),
      turns: sanitizeAudioTurns(lesson.turns),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVoiceLessonDoc(
  uid: string,
  lessonId: string,
  updates: {
    title?: string;
    persona?: AudioLessonPersona;
    learnerStyle?: LearnerStyle;
    voiceName?: AudioLessonVoice;
    playbackSpeed?: number;
    lastSummary?: string;
    turns?: AudioLessonTurn[];
  },
): Promise<void> {
  const path = `users/${uid}/voiceLessons/${lessonId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.title) payload.title = clampStr(updates.title, 200, 'Audio Story Session');
  if (updates.persona && VALID_AUDIO_PERSONAS.has(updates.persona)) {
    payload.persona = updates.persona;
  }
  if (updates.learnerStyle && VALID_LEARNER_STYLES.has(updates.learnerStyle)) {
    payload.learnerStyle = updates.learnerStyle;
  }
  if (updates.voiceName && VALID_AUDIO_VOICES.has(updates.voiceName)) {
    payload.voiceName = updates.voiceName;
  }
  if (typeof updates.playbackSpeed === 'number') {
    payload.playbackSpeed = Math.max(0.5, Math.min(2.0, Number(updates.playbackSpeed) || 1.0));
  }
  if (typeof updates.lastSummary === 'string') {
    payload.lastSummary = clampStr(updates.lastSummary, 2000, '');
  }
  if (updates.turns) {
    payload.turns = sanitizeAudioTurns(updates.turns);
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'voiceLessons', lessonId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVoiceLessonDoc(uid: string, lessonId: string): Promise<void> {
  const path = `users/${uid}/voiceLessons/${lessonId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'voiceLessons', lessonId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createDevResourceDoc(
  uid: string,
  resource: Omit<DevResourceItem, 'id' | 'createdAt' | 'isBuiltIn'>,
): Promise<string> {
  const cleanUrl = String(resource.url || '').trim();
  if (!/^https?:\/\/.+/i.test(cleanUrl)) {
    throw new Error('Resource URL must start with https:// or http://');
  }
  const id = makeDocId('res');
  const path = `users/${uid}/devResources/${id}`;
  const category: DevResourceCategory = VALID_RESOURCE_CATEGORIES.has(resource.category)
    ? resource.category
    : 'Web Basics (HTML/CSS/JS)';
  const learnerFit = Array.isArray(resource.learnerFit)
    ? resource.learnerFit.filter((l) => VALID_LEARNER_STYLES.has(l)).slice(0, 4)
    : ['reading'];
  const level: DevResourceItem['level'] =
    resource.level === 'Beginner' || resource.level === 'Intermediate'
      ? resource.level
      : 'All Levels';

  try {
    await setDoc(doc(db, 'users', uid, 'devResources', id), {
      ownerId: uid,
      title: clampStr(resource.title, 160, 'Developer Resource'),
      url: cleanUrl.slice(0, 600),
      category,
      description: clampStr(resource.description, 1200, 'Verified study and developer resource.'),
      tags: clampKeywords(resource.tags),
      learnerFit: learnerFit.length > 0 ? learnerFit : ['reading'],
      level,
      howToUseSteps: (resource.howToUseSteps || [])
        .slice(0, 12)
        .map((s) => clampStr(s, 300, ''))
        .filter(Boolean),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteDevResourceDoc(uid: string, resourceId: string): Promise<void> {
  const path = `users/${uid}/devResources/${resourceId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'devResources', resourceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertGamificationDoc(
  uid: string,
  state: Omit<GamificationProfile, 'id' | 'createdAt'>,
): Promise<void> {
  const docId = 'main';
  const ref = doc(db, 'users', uid, 'gamification', docId);
  const path = `users/${uid}/gamification/${docId}`;

  const payload = {
    currentStreakDays: Math.max(0, Math.min(3650, Math.round(state.currentStreakDays))),
    longestStreakDays: Math.max(0, Math.min(3650, Math.round(state.longestStreakDays))),
    lastStudyDate: clampStr(state.lastStudyDate, 32, ''),
    activeDates: (state.activeDates || [])
      .map((d) => clampStr(d, 32, ''))
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .slice(-365),
    streakFreezes: Math.max(0, Math.min(20, Math.round(state.streakFreezes ?? 0))),
    freezeDates: (state.freezeDates || [])
      .map((d) => clampStr(d, 32, ''))
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .slice(-60),
    totalXp: Math.max(0, Math.min(10000000, Math.round(state.totalXp))),
    tutorActionsCount: Math.max(0, Math.min(100000, Math.round(state.tutorActionsCount))),
    libraryActionsCount: Math.max(0, Math.min(100000, Math.round(state.libraryActionsCount))),
    meetingActionsCount: Math.max(0, Math.min(100000, Math.round(state.meetingActionsCount))),
    roadmapActionsCount: Math.max(0, Math.min(100000, Math.round(state.roadmapActionsCount))),
    accessibilityActionsCount: Math.max(
      0,
      Math.min(100000, Math.round(state.accessibilityActionsCount)),
    ),
    unlockedBadges: (state.unlockedBadges || []).slice(0, 50).map((b) => ({
      id: clampStr(b.id, 64, 'badge'),
      unlockedAt: clampStr(b.unlockedAt, 48, new Date().toISOString()),
    })),
    recentEvents: (state.recentEvents || []).slice(0, 40).map((ev, idx) => ({
      id: clampStr(ev.id, 64, `evt_${idx}`),
      source: ev.source,
      label: clampStr(ev.label, 120, 'Study activity'),
      xpEarned: Math.max(1, Math.min(500, Math.round(ev.xpEarned))),
      dateIso: clampStr(ev.dateIso, 48, new Date().toISOString()),
    })),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const VALID_PEDAGOGY_METHODS = new Set<PedagogyTechniqueId>([
  'kaizen',
  'kumon_scaffolding',
  'radical_chunking',
  'bansho_visual',
  'hansei_cuotiben',
  'spaced_repetition',
]);

function sanitizeRoadmapStages(stages: RoadmapStage[]): RoadmapStage[] {
  return (stages || []).slice(0, 12).map((st, idx) => ({
    stageNumber: Math.max(1, Math.min(20, Math.round(Number(st.stageNumber) || idx + 1))),
    title: clampStr(st.title, 180, `Stage ${idx + 1}`),
    focusOutcome: clampStr(st.focusOutcome, 400, ''),
    japaneseChineseMethod: VALID_PEDAGOGY_METHODS.has(st.japaneseChineseMethod)
      ? st.japaneseChineseMethod
      : 'kaizen',
    methodTitle: clampStr(st.methodTitle, 140, 'Kaizen Micro-Mastery'),
    methodExplanation: clampStr(st.methodExplanation, 900, ''),
    banshoVisualModel: clampStr(st.banshoVisualModel, 1000, ''),
    auditoryScript: clampStr(st.auditoryScript, 1500, ''),
    kaizenMicroStep: clampStr(st.kaizenMicroStep, 500, ''),
    kumonDrill: clampStr(st.kumonDrill, 800, ''),
    radicalDecomposition: clampStr(st.radicalDecomposition, 800, ''),
    activeRecallQuestions: (st.activeRecallQuestions || [])
      .slice(0, 5)
      .map((q) => clampStr(q, 320, ''))
      .filter(Boolean),
    errorReflectionPrompt: clampStr(st.errorReflectionPrompt, 400, ''),
    spacedReviewDays: Array.isArray(st.spacedReviewDays)
      ? st.spacedReviewDays
          .slice(0, 6)
          .map((d) => Math.max(1, Math.min(180, Math.round(Number(d) || 1))))
      : [1, 3, 7, 21],
    estimatedMinutes: Math.max(5, Math.min(240, Math.round(Number(st.estimatedMinutes) || 25))),
    completed: Boolean(st.completed),
    ...(st.reflectionNote ? { reflectionNote: clampStr(st.reflectionNote, 800, '') } : {}),
  }));
}

export async function createStudyRoadmapDoc(
  uid: string,
  roadmap: Omit<StudyRoadmap, 'id' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('roadmap');
  const path = `users/${uid}/studyRoadmaps/${id}`;
  const learnerStyle: LearnerStyle = VALID_LEARNER_STYLES.has(roadmap.learnerStyle)
    ? roadmap.learnerStyle
    : 'visual';

  const verifiedResources = (roadmap.verifiedResources || [])
    .filter((r) => /^https?:\/\/.+/i.test(String(r.url || '').trim()))
    .slice(0, 16)
    .map((r) => ({
      title: clampStr(r.title, 160, 'Verified Resource'),
      url: String(r.url).trim().slice(0, 600),
      domain: clampStr(r.domain, 120, 'reputable.org'),
      category: VALID_RESOURCE_CATEGORIES.has(r.category)
        ? r.category
        : 'Python, AI & Statistics',
      whyRecommended: clampStr(r.whyRecommended, 400, 'Verified curriculum source'),
      learnerFit: Array.isArray(r.learnerFit)
        ? r.learnerFit.filter((l) => VALID_LEARNER_STYLES.has(l)).slice(0, 4)
        : ['reading'],
    }));

  const starterCards = (roadmap.starterCards || []).slice(0, 20).map((c) => ({
    term: clampStr(c.term, 240, 'Key Concept'),
    definition: clampStr(c.definition, 800, ''),
    hint: clampStr(c.hint, 240, ''),
    ...(c.exampleOrFormula ? { exampleOrFormula: clampStr(c.exampleOrFormula, 500, '') } : {}),
  }));

  try {
    await setDoc(doc(db, 'users', uid, 'studyRoadmaps', id), {
      ownerId: uid,
      title: clampStr(roadmap.title, 200, 'Mastery Roadmap'),
      courseCode: clampStr(roadmap.courseCode, 24, 'GENERAL'),
      topicGoal: clampStr(roadmap.topicGoal, 400, 'Mastery Plan'),
      sourceLabel: clampStr(roadmap.sourceLabel, 200, 'Topic Goal'),
      learnerStyle,
      assistiveModeNotes: clampStr(roadmap.assistiveModeNotes, 1200, ''),
      topicSummary: clampStr(roadmap.topicSummary, 3000, 'Personalized adaptive study roadmap.'),
      detectedSyllabusUnits: (roadmap.detectedSyllabusUnits || [])
        .slice(0, 24)
        .map((u) => clampStr(u, 200, ''))
        .filter(Boolean),
      stages: sanitizeRoadmapStages(roadmap.stages),
      verifiedResources,
      starterCards,
      resourcesAddedCount: Math.max(0, Math.min(30, Math.round(roadmap.resourcesAddedCount || 0))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudyRoadmapDoc(
  uid: string,
  roadmapId: string,
  updates: {
    stages?: RoadmapStage[];
    resourcesAddedCount?: number;
    assistiveModeNotes?: string;
  },
): Promise<void> {
  const path = `users/${uid}/studyRoadmaps/${roadmapId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.stages) payload.stages = sanitizeRoadmapStages(updates.stages);
  if (typeof updates.resourcesAddedCount === 'number') {
    payload.resourcesAddedCount = Math.max(0, Math.min(30, Math.round(updates.resourcesAddedCount)));
  }
  if (typeof updates.assistiveModeNotes === 'string') {
    payload.assistiveModeNotes = clampStr(updates.assistiveModeNotes, 1200, '');
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'studyRoadmaps', roadmapId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudyRoadmapDoc(uid: string, roadmapId: string): Promise<void> {
  const path = `users/${uid}/studyRoadmaps/${roadmapId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studyRoadmaps', roadmapId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_MISTAKE_SOURCES = new Set<MistakeSourceMode>(['quiz', 'shorts', 'boss_rush', 'coach']);

export async function upsertMistakeDoc(
  uid: string,
  existingMistakes: MistakeVaultItem[],
  item: {
    courseCode: string;
    topic: string;
    prompt: string;
    userWrongAnswer: string;
    correctAnswer: string;
    reflectionNote?: string;
    sourceMode: MistakeSourceMode;
  },
): Promise<string> {
  const cleanPrompt = clampStr(item.prompt, 1000, 'Concept check');
  const norm = cleanPrompt.toLowerCase().replace(/\s+/g, ' ').trim();
  const match = existingMistakes.find(
    (m) => m.prompt.toLowerCase().replace(/\s+/g, ' ').trim() === norm,
  );
  const nextReviewAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  if (match) {
    const path = `users/${uid}/mistakes/${match.id}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'mistakes', match.id), {
        userWrongAnswer: clampStr(item.userWrongAnswer, 500, match.userWrongAnswer),
        reflectionNote: clampStr(
          item.reflectionNote || match.reflectionNote,
          1000,
          match.reflectionNote,
        ),
        mistakeCount: Math.max(1, Math.min(500, match.mistakeCount + 1)),
        mastered: false,
        nextReviewAt,
        updatedAt: serverTimestamp(),
      });
      return match.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const id = makeDocId('err');
  const path = `users/${uid}/mistakes/${id}`;
  const sourceMode: MistakeSourceMode = VALID_MISTAKE_SOURCES.has(item.sourceMode)
    ? item.sourceMode
    : 'quiz';

  try {
    await setDoc(doc(db, 'users', uid, 'mistakes', id), {
      ownerId: uid,
      courseCode: clampStr(item.courseCode, 24, 'GENERAL'),
      topic: clampStr(item.topic, 180, 'Core Concept'),
      prompt: cleanPrompt,
      userWrongAnswer: clampStr(item.userWrongAnswer, 500, ''),
      correctAnswer: clampStr(item.correctAnswer, 800, 'Review explanation'),
      reflectionNote: clampStr(item.reflectionNote, 1000, ''),
      sourceMode,
      mistakeCount: 1,
      mastered: false,
      nextReviewAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMistakeDoc(
  uid: string,
  mistakeId: string,
  updates: {
    reflectionNote?: string;
    mastered?: boolean;
    mistakeCount?: number;
    nextReviewAt?: string;
  },
): Promise<void> {
  const path = `users/${uid}/mistakes/${mistakeId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.reflectionNote === 'string') {
    payload.reflectionNote = clampStr(updates.reflectionNote, 1000, '');
  }
  if (typeof updates.mastered === 'boolean') {
    payload.mastered = updates.mastered;
  }
  if (typeof updates.mistakeCount === 'number') {
    payload.mistakeCount = Math.max(1, Math.min(500, Math.round(updates.mistakeCount)));
  }
  if (typeof updates.nextReviewAt === 'string') {
    payload.nextReviewAt = clampStr(updates.nextReviewAt, 48, new Date().toISOString());
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'mistakes', mistakeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMistakeDoc(uid: string, mistakeId: string): Promise<void> {
  const path = `users/${uid}/mistakes/${mistakeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'mistakes', mistakeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function makeRoomCodeId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `DUEL-${suffix}`;
}

export async function createSharedChallengeDoc(
  uid: string,
  creatorName: string,
  challenge: {
    title: string;
    courseCode: string;
    mode: SharedChallengeMode;
    questions: SharedChallengeQuestion[];
    cards: SharedChallengeCard[];
  },
): Promise<string> {
  const id = makeRoomCodeId();
  const path = `sharedChallenges/${id}`;
  const safeMode: SharedChallengeMode =
    challenge.mode === 'shared_deck' ? 'shared_deck' : 'duel_quiz';

  const safeQuestions = (challenge.questions || []).slice(0, 10).map((q) => {
    const opts = (q.options || []).slice(0, 4).map((o) => clampStr(o, 180, 'Option'));
    while (opts.length < 2) opts.push('Concept Check');
    return {
      prompt: clampStr(q.prompt, 400, 'Quick recall check'),
      options: opts,
      correctIndex: Math.max(0, Math.min(opts.length - 1, Math.round(Number(q.correctIndex) || 0))),
      explanation: clampStr(q.explanation, 500, 'Review key concept.'),
    };
  });

  const safeCards = (challenge.cards || []).slice(0, 20).map((c) => ({
    term: clampStr(c.term, 200, 'Concept'),
    definition: clampStr(c.definition, 600, ''),
    hint: clampStr(c.hint, 200, ''),
  }));

  try {
    await setDoc(doc(db, 'sharedChallenges', id), {
      creatorId: uid,
      creatorName: clampStr(creatorName, 80, 'StudyTrack Student'),
      title: clampStr(challenge.title, 180, 'Live Classmate Duel'),
      courseCode: clampStr(challenge.courseCode, 24, 'GENERAL'),
      mode: safeMode,
      questions: safeQuestions,
      cards: safeCards,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listMySharedChallenges(uid: string): Promise<SharedChallenge[]> {
  const path = 'sharedChallenges';
  try {
    const snap = await getDocs(
      query(
        collection(db, 'sharedChallenges'),
        where('creatorId', '==', uid),
        limit(12),
      ),
    );
    const items: SharedChallenge[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        creatorId: String(data.creatorId || ''),
        creatorName: String(data.creatorName || 'Student'),
        title: String(data.title || 'Shared Challenge'),
        courseCode: String(data.courseCode || 'GENERAL'),
        mode: data.mode === 'shared_deck' ? 'shared_deck' : 'duel_quiz',
        questions: Array.isArray(data.questions) ? (data.questions as SharedChallengeQuestion[]) : [],
        cards: Array.isArray(data.cards) ? (data.cards as SharedChallengeCard[]) : [],
        createdAt: timestampToIso(data.createdAt),
      };
    });
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeSharedChallenge(
  challengeId: string,
  callbacks: {
    onChallenge: (challenge: SharedChallenge | null) => void;
    onEntries: (entries: SharedChallengeEntry[]) => void;
    onError: (err: Error) => void;
  },
): () => void {
  const cleanId = clampStr(challengeId, 128, '');
  if (!cleanId) {
    callbacks.onChallenge(null);
    callbacks.onEntries([]);
    return () => {};
  }

  const unsubDoc = onSnapshot(
    doc(db, 'sharedChallenges', cleanId),
    (snap) => {
      if (!snap.exists()) {
        callbacks.onChallenge(null);
        return;
      }
      const data = snap.data();
      callbacks.onChallenge({
        id: snap.id,
        creatorId: String(data.creatorId || ''),
        creatorName: String(data.creatorName || 'Student'),
        title: String(data.title || 'Shared Challenge'),
        courseCode: String(data.courseCode || 'GENERAL'),
        mode: data.mode === 'shared_deck' ? 'shared_deck' : 'duel_quiz',
        questions: Array.isArray(data.questions) ? (data.questions as SharedChallengeQuestion[]) : [],
        cards: Array.isArray(data.cards) ? (data.cards as SharedChallengeCard[]) : [],
        createdAt: timestampToIso(data.createdAt),
      });
    },
    (err) => {
      callbacks.onError(err instanceof Error ? err : new Error(String(err)));
    },
  );

  const unsubEntries = onSnapshot(
    query(
      collection(db, 'sharedChallenges', cleanId, 'entries'),
      where('challengeId', '==', cleanId),
      limit(25),
    ),
    (snap) => {
      const list: SharedChallengeEntry[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          challengeId: String(data.challengeId || cleanId),
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'Classmate'),
          score: Math.max(0, Number(data.score || 0)),
          correctCount: Math.max(0, Number(data.correctCount || 0)),
          totalQuestions: Math.max(1, Number(data.totalQuestions || 1)),
          accuracyPct: Math.max(0, Math.min(100, Number(data.accuracyPct || 0))),
          bestCombo: Math.max(0, Number(data.bestCombo || 0)),
          elapsedSeconds: Math.max(0, Number(data.elapsedSeconds || 0)),
          createdAt: timestampToIso(data.createdAt),
        };
      });
      list.sort((a, b) => b.score - a.score || a.elapsedSeconds - b.elapsedSeconds);
      callbacks.onEntries(list);
    },
    (err) => {
      callbacks.onError(err instanceof Error ? err : new Error(String(err)));
    },
  );

  return () => {
    unsubDoc();
    unsubEntries();
  };
}

export async function submitSharedChallengeEntryDoc(
  challengeId: string,
  uid: string,
  entry: {
    displayName: string;
    score: number;
    correctCount: number;
    totalQuestions: number;
    accuracyPct: number;
    bestCombo: number;
    elapsedSeconds: number;
  },
): Promise<void> {
  const cleanChallengeId = clampStr(challengeId, 128, '');
  const ref = doc(db, 'sharedChallenges', cleanChallengeId, 'entries', uid);
  const path = `sharedChallenges/${cleanChallengeId}/entries/${uid}`;
  const payload = {
    challengeId: cleanChallengeId,
    uid,
    displayName: clampStr(entry.displayName, 80, 'Classmate'),
    score: Math.max(0, Math.min(5000, Math.round(entry.score))),
    correctCount: Math.max(0, Math.min(20, Math.round(entry.correctCount))),
    totalQuestions: Math.max(1, Math.min(20, Math.round(entry.totalQuestions))),
    accuracyPct: Math.max(0, Math.min(100, Math.round(entry.accuracyPct))),
    bestCombo: Math.max(0, Math.min(20, Math.round(entry.bestCombo))),
    elapsedSeconds: Math.max(0, Math.min(3600, Math.round(entry.elapsedSeconds))),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const VALID_SHORT_KINDS = new Set<StudyShortKind>([
  'concept_hook',
  'quiz_challenge',
  'flashcard_flip',
  'code_output',
  'fix_bug',
  'audio_story',
  'roadmap_step',
]);
const VALID_SHORT_THEMES = new Set<StudyShortItem['visualTheme']>([
  'obsidian',
  'cobalt',
  'emerald',
  'crimson',
  'amber',
  'violet',
]);
const VALID_SHORT_LANGS = new Set<FixBugLanguage>(['python', 'javascript', 'sql', 'react']);
const VALID_SHORT_MEDIA = new Set<StudyShortMediaKind>([
  'none',
  'video_clip',
  'audio_clip',
  'image_slide',
]);
const VALID_SHORT_FORMATS = new Set<StudyShortSourceFormat>([
  'topic',
  'video_clip',
  'audio_clip',
  'flashcards',
  'screenshot',
  'document',
  'workspace',
]);
const VALID_SHORT_VIBES = new Set<StudyShortVibe>([
  'hype_mc',
  'juicy_gossip',
  'sports_cast',
  'rapid_exam',
  'visual_story',
]);

export async function createStudyShortsBatchDoc(
  uid: string,
  shorts: Array<Omit<StudyShortItem, 'id' | 'createdAt'> & { id?: string; createdAt?: string }>,
): Promise<string[]> {
  const safeBatch = (shorts || []).slice(0, 8);
  if (safeBatch.length === 0) return [];
  const path = `users/${uid}/studyShorts`;
  try {
    const batch = writeBatch(db);
    const createdIds: string[] = [];
    for (const s of safeBatch) {
      const safeId =
        s.id && /^[a-zA-Z0-9_-]{1,128}$/.test(s.id) ? s.id : makeDocId('short');
      createdIds.push(safeId);
      const kind: StudyShortKind = VALID_SHORT_KINDS.has(s.kind) ? s.kind : 'concept_hook';
      const visualTheme: StudyShortItem['visualTheme'] = VALID_SHORT_THEMES.has(s.visualTheme)
        ? s.visualTheme
        : 'cobalt';

      const docPayload: Record<string, unknown> = {
        ownerId: uid,
        kind,
        courseCode: clampStr(s.courseCode, 24, 'GENERAL'),
        topic: clampStr(s.topic, 120, 'Study Concept'),
        hookLine: clampStr(s.hookLine, 240, 'Quick takeaway'),
        headline: clampStr(s.headline, 240, 'Key Study Short'),
        body: clampStr(s.body, 1200, ''),
        spokenScript: clampStr(s.spokenScript || s.body, 1500, ''),
        takeaway: clampStr(s.takeaway, 300, ''),
        sourceLabel: clampStr(s.sourceLabel, 160, 'Study Shorts Studio'),
        visualTheme,
        durationSec: Math.max(5, Math.min(300, Math.round(Number(s.durationSec) || 20))),
        isAiGenerated: s.isAiGenerated !== false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (s.codeOrFormula) docPayload.codeOrFormula = String(s.codeOrFormula).slice(0, 800);
      if (s.buggyCode) docPayload.buggyCode = String(s.buggyCode).slice(0, 800);
      if (s.fixedHint) docPayload.fixedHint = String(s.fixedHint).slice(0, 300);
      if (s.expectedCheck) docPayload.expectedCheck = String(s.expectedCheck).slice(0, 400);
      if (s.codeLanguage && VALID_SHORT_LANGS.has(s.codeLanguage)) {
        docPayload.codeLanguage = s.codeLanguage;
      }
      if (Array.isArray(s.options) && s.options.length > 0) {
        docPayload.options = s.options.slice(0, 4).map((o) => clampStr(o, 220, 'Choice'));
        docPayload.correctIndex = Math.max(
          0,
          Math.min(3, Math.round(Number(s.correctIndex) || 0)),
        );
      }
      if (s.cardFront) docPayload.cardFront = String(s.cardFront).slice(0, 300);
      if (s.cardBack) docPayload.cardBack = String(s.cardBack).slice(0, 800);
      if (s.cardHint) docPayload.cardHint = String(s.cardHint).slice(0, 240);
      if (s.mediaKind && VALID_SHORT_MEDIA.has(s.mediaKind)) docPayload.mediaKind = s.mediaKind;
      if (s.sourceFormat && VALID_SHORT_FORMATS.has(s.sourceFormat)) {
        docPayload.sourceFormat = s.sourceFormat;
      }
      if (s.videoSessionId) docPayload.videoSessionId = String(s.videoSessionId).slice(0, 120);
      if (typeof s.clipStartSec === 'number') {
        docPayload.clipStartSec = Math.max(0, Math.min(43200, Math.round(s.clipStartSec)));
      }
      if (typeof s.clipEndSec === 'number') {
        docPayload.clipEndSec = Math.max(0, Math.min(43200, Math.round(s.clipEndSec)));
      }
      if (s.mediaUrl) docPayload.mediaUrl = String(s.mediaUrl).slice(0, 300);
      if (s.posterFrameUrl) docPayload.posterFrameUrl = String(s.posterFrameUrl).slice(0, 300);

      batch.set(doc(db, 'users', uid, 'studyShorts', safeId), docPayload);
    }
    await batch.commit();
    return createdIds;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStudyShortDoc(uid: string, shortId: string): Promise<void> {
  const path = `users/${uid}/studyShorts/${shortId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studyShorts', shortId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertUserPreferencesDoc(
  uid: string,
  prefs: UserStudyPreferences,
): Promise<void> {
  const ref = doc(db, 'users', uid, 'preferences', 'settings');
  const path = `users/${uid}/preferences/settings`;
  const shortsVibe: StudyShortVibe = VALID_SHORT_VIBES.has(prefs.shortsVibe)
    ? prefs.shortsVibe
    : 'hype_mc';

  const preferredLearningVibe: LearnerStyle =
    prefs.preferredLearningVibe === 'auditory' ||
    prefs.preferredLearningVibe === 'hands_on' ||
    prefs.preferredLearningVibe === 'reading'
      ? prefs.preferredLearningVibe
      : 'visual';

  const payload = {
    shortsVibe,
    shortsAutoSpeak: Boolean(prefs.shortsAutoSpeak),
    shortsAutoAdvance: Boolean(prefs.shortsAutoAdvance),
    shortsFilterKind: clampStr(prefs.shortsFilterKind, 40, 'all'),
    shortsCourseCode: clampStr(prefs.shortsCourseCode, 24, 'ALL'),
    shortsLikedIds: (prefs.shortsLikedIds || [])
      .slice(0, 120)
      .map((s) => clampStr(s, 140, ''))
      .filter(Boolean),
    shortsSavedIds: (prefs.shortsSavedIds || [])
      .slice(0, 120)
      .map((s) => clampStr(s, 140, ''))
      .filter(Boolean),
    quizMasteryUntil100: Boolean(prefs.quizMasteryUntil100),
    colorMode: prefs.colorMode === 'dark' ? 'dark' : 'light',
    themePresetId: clampStr(prefs.themePresetId, 80, 'ivory_gold_editorial'),
    fontTheme: clampStr(prefs.fontTheme, 40, 'modern'),
    textScale: Math.max(0.85, Math.min(2.0, Number(prefs.textScale) || 1)),
    speechRate: Math.max(0.5, Math.min(2.5, Number(prefs.speechRate) || 1)),
    dyslexiaFriendly: Boolean(prefs.dyslexiaFriendly),
    highContrast: Boolean(prefs.highContrast),
    simplifiedFocusMode: Boolean(prefs.simplifiedFocusMode),
    reducedMotion: Boolean(prefs.reducedMotion),
    powerToolsEnabled: Boolean(prefs.powerToolsEnabled),
    firstWinCompleted: Boolean(prefs.firstWinCompleted),
    preferredLearningVibe,
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearAllUserData(uid: string): Promise<void> {
  const subcollections = [
    'courses',
    'tasks',
    'lectures',
    'modules',
    'sprints',
    'progressReports',
    'tutorThreads',
    'quizzes',
    'notes',
    'meetings',
    'studySets',
    'moduleAnnotations',
    'voiceLessons',
    'devResources',
    'gamification',
    'studyRoadmaps',
    'mistakes',
    'studyShorts',
    'preferences',
    'learningDna',
    'knowledgeMaps',
    'examPlans',
    'studyBuddies',
  ] as const;
  try {
    const batch = writeBatch(db);
    for (const sub of subcollections) {
      const snap = await getDocs(
        query(collection(db, 'users', uid, sub), where('ownerId', '==', uid)),
      );
      for (const d of snap.docs) {
        batch.delete(d.ref);
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

const VALID_DNA_MODALITIES: AdaptiveDnaModality[] = [
  'visual_3d',
  'audio_story',
  'shorts_feed',
  'flashcards',
  'socratic_ai',
  'code_lab',
  'sim_labs',
  'teach_ai',
];

export function createDefaultAdaptiveDnaProfile(preferredStyle: LearnerStyle = 'visual'): AdaptiveDnaProfile {
  const now = new Date().toISOString();
  const emptyStats = (): AdaptiveDnaModalityStats => ({
    attempts: 0,
    wins: 0,
    masteryScore: 60,
    lastUsedAt: now,
  });
  return {
    id: 'profile',
    preferredStyle,
    strongestModality: preferredStyle === 'auditory' ? 'audio_story' : preferredStyle === 'hands_on' ? 'sim_labs' : 'visual_3d',
    modalities: {
      visual_3d: emptyStats(),
      audio_story: emptyStats(),
      shorts_feed: emptyStats(),
      flashcards: emptyStats(),
      socratic_ai: emptyStats(),
      code_lab: emptyStats(),
      sim_labs: emptyStats(),
      teach_ai: emptyStats(),
    },
    recentSignals: [],
    updatedAt: now,
  };
}

export async function loadAdaptiveDnaProfile(uid: string): Promise<AdaptiveDnaProfile> {
  const path = `users/${uid}/learningDna/profile`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'learningDna', 'profile'));
    if (!snap.exists()) return createDefaultAdaptiveDnaProfile();
    const d = snap.data();
    const base = createDefaultAdaptiveDnaProfile(
      (d.preferredStyle as LearnerStyle) || 'visual',
    );
    const modRaw = (d.modalities || {}) as Record<string, Partial<AdaptiveDnaModalityStats>>;
    for (const key of VALID_DNA_MODALITIES) {
      if (modRaw[key]) {
        base.modalities[key] = {
          attempts: Math.max(0, Math.round(Number(modRaw[key].attempts) || 0)),
          wins: Math.max(0, Math.round(Number(modRaw[key].wins) || 0)),
          masteryScore: Math.max(0, Math.min(100, Math.round(Number(modRaw[key].masteryScore) || 60))),
          lastUsedAt: String(modRaw[key].lastUsedAt || base.updatedAt),
        };
      }
    }
    if (VALID_DNA_MODALITIES.includes(d.strongestModality as AdaptiveDnaModality)) {
      base.strongestModality = d.strongestModality as AdaptiveDnaModality;
    }
    base.recentSignals = Array.isArray(d.recentSignals) ? d.recentSignals.slice(0, 20) : [];
    base.updatedAt = timestampToIso(d.updatedAt);
    return base;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAdaptiveDnaProfile(
  uid: string,
  profile: AdaptiveDnaProfile,
): Promise<void> {
  const path = `users/${uid}/learningDna/profile`;
  const ref = doc(db, 'users', uid, 'learningDna', 'profile');
  const sanitizedModalities: Record<string, AdaptiveDnaModalityStats> = {};
  for (const key of VALID_DNA_MODALITIES) {
    const s = profile.modalities[key];
    sanitizedModalities[key] = {
      attempts: Math.max(0, Math.min(50000, Math.round(Number(s?.attempts) || 0))),
      wins: Math.max(0, Math.min(50000, Math.round(Number(s?.wins) || 0))),
      masteryScore: Math.max(0, Math.min(100, Math.round(Number(s?.masteryScore) || 60))),
      lastUsedAt: clampStr(s?.lastUsedAt, 64, new Date().toISOString()),
    };
  }
  const payload = {
    preferredStyle: profile.preferredStyle,
    strongestModality: VALID_DNA_MODALITIES.includes(profile.strongestModality)
      ? profile.strongestModality
      : 'visual_3d',
    modalities: sanitizedModalities,
    recentSignals: (profile.recentSignals || []).slice(0, 20).map((sig) => ({
      modality: VALID_DNA_MODALITIES.includes(sig.modality) ? sig.modality : 'flashcards',
      topic: clampStr(sig.topic, 140, 'General Topic'),
      correct: Boolean(sig.correct),
      deltaPct: Math.max(-50, Math.min(50, Math.round(Number(sig.deltaPct) || 0))),
      timestamp: clampStr(sig.timestamp, 64, new Date().toISOString()),
    })),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadKnowledgeMaps(uid: string): Promise<UniversalKnowledgeMap[]> {
  const path = `users/${uid}/knowledgeMaps`;
  try {
    const q = query(
      collection(db, 'users', uid, 'knowledgeMaps'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(15),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        mapTitle: String(data.mapTitle || 'Universal Knowledge Map'),
        synthesisInsight: String(data.synthesisInsight || ''),
        nodes: Array.isArray(data.nodes) ? data.nodes : [],
        edges: Array.isArray(data.edges) ? data.edges : [],
        createdAt: timestampToIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveKnowledgeMapDoc(
  uid: string,
  map: Omit<UniversalKnowledgeMap, 'id' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('kmap');
  const path = `users/${uid}/knowledgeMaps/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'knowledgeMaps', id), {
      ownerId: uid,
      mapTitle: clampStr(map.mapTitle, 180, 'Universal Knowledge Map'),
      synthesisInsight: clampStr(map.synthesisInsight, 1200, ''),
      nodes: (map.nodes || []).slice(0, 14).map((n) => ({
        id: clampStr(n.id, 64, 'node'),
        label: clampStr(n.label, 120, 'Concept'),
        courseCode: clampStr(n.courseCode, 24, 'GEN-101'),
        cluster: clampStr(n.cluster, 64, 'Core'),
        masteryPct: Math.max(0, Math.min(100, Math.round(Number(n.masteryPct) || 50))),
        summary: clampStr(n.summary, 400, ''),
        recommendedTool: clampStr(n.recommendedTool, 24, 'quiz'),
      })),
      edges: (map.edges || []).slice(0, 20).map((e) => ({
        fromId: clampStr(e.fromId, 64, 'node'),
        toId: clampStr(e.toId, 64, 'node'),
        relationship: clampStr(e.relationship, 80, 'connects to'),
        whyItConnects: clampStr(e.whyItConnects, 320, ''),
      })),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteKnowledgeMapDoc(uid: string, mapId: string): Promise<void> {
  const path = `users/${uid}/knowledgeMaps/${mapId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'knowledgeMaps', mapId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadExamPlans(uid: string): Promise<EmergencyExamPlan[]> {
  const path = `users/${uid}/examPlans`;
  try {
    const q = query(
      collection(db, 'users', uid, 'examPlans'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(15),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        courseCode: String(data.courseCode || 'GEN-101'),
        examTitle: String(data.examTitle || 'Exam Plan'),
        hoursRemaining: Number(data.hoursRemaining || 6),
        strategyHeadline: String(data.strategyHeadline || ''),
        triageSummary: String(data.triageSummary || ''),
        blocks: Array.isArray(data.blocks) ? data.blocks : [],
        cheatSheetPoints: Array.isArray(data.cheatSheetPoints) ? data.cheatSheetPoints : [],
        survivalQuestions: Array.isArray(data.survivalQuestions) ? data.survivalQuestions : [],
        createdAt: timestampToIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveExamPlanDoc(
  uid: string,
  plan: Omit<EmergencyExamPlan, 'id' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('exam');
  const path = `users/${uid}/examPlans/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'examPlans', id), {
      ownerId: uid,
      courseCode: clampStr(plan.courseCode, 24, 'GEN-101'),
      examTitle: clampStr(plan.examTitle, 160, 'Upcoming Exam'),
      hoursRemaining: Math.max(0.5, Math.min(168, Number(plan.hoursRemaining) || 6)),
      strategyHeadline: clampStr(plan.strategyHeadline, 200, 'High-Yield Triage Plan'),
      triageSummary: clampStr(plan.triageSummary, 1000, ''),
      blocks: (plan.blocks || []).slice(0, 10).map((b, idx) => ({
        step: Math.max(1, Math.round(Number(b.step) || idx + 1)),
        title: clampStr(b.title, 160, `Block ${idx + 1}`),
        minutes: Math.max(5, Math.min(240, Math.round(Number(b.minutes) || 20))),
        priority: b.priority === 'High Yield' || b.priority === 'Verify' ? b.priority : 'Critical',
        focusReason: clampStr(b.focusReason, 320, ''),
        actionMode: clampStr(b.actionMode, 24, 'quiz'),
        completed: Boolean(b.completed),
      })),
      cheatSheetPoints: (plan.cheatSheetPoints || []).slice(0, 12).map((s) => clampStr(s, 300, '')),
      survivalQuestions: (plan.survivalQuestions || []).slice(0, 8).map((q) => ({
        prompt: clampStr(q.prompt, 400, ''),
        options: (q.options || []).slice(0, 5).map((o) => clampStr(o, 200, '')),
        correctOptionIndex: Math.max(0, Math.min(4, Math.round(Number(q.correctOptionIndex) || 0))),
        whyItShowsUpOnExams: clampStr(q.whyItShowsUpOnExams, 400, ''),
      })),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteExamPlanDoc(uid: string, planId: string): Promise<void> {
  const path = `users/${uid}/examPlans/${planId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'examPlans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_MARKETPLACE_KINDS = new Set<MarketplaceItemKind>([
  'study_deck',
  'quiz',
  'exam',
  'model_3d',
  'theme',
  'template',
  'simulation',
  'roadmap',
]);

export async function loadMarketplaceItems(kind?: MarketplaceItemKind): Promise<MarketplaceItem[]> {
  const path = 'marketplaceItems';
  try {
    const q = kind
      ? query(
          collection(db, 'marketplaceItems'),
          where('published', '==', true),
          where('kind', '==', kind),
          orderBy('createdAt', 'desc'),
          limit(40),
        )
      : query(
          collection(db, 'marketplaceItems'),
          where('published', '==', true),
          orderBy('createdAt', 'desc'),
          limit(40),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        creatorId: String(data.creatorId || ''),
        creatorName: String(data.creatorName || 'Student Creator'),
        title: String(data.title || 'Community Study Pack'),
        description: String(data.description || ''),
        kind: VALID_MARKETPLACE_KINDS.has(data.kind as MarketplaceItemKind)
          ? (data.kind as MarketplaceItemKind)
          : 'study_deck',
        courseCode: String(data.courseCode || 'GEN-101'),
        tags: Array.isArray(data.tags) ? data.tags.map(String).slice(0, 8) : [],
        payloadJson: String(data.payloadJson || '{}'),
        likesCount: Math.max(0, Math.round(Number(data.likesCount) || 0)),
        importsCount: Math.max(0, Math.round(Number(data.importsCount) || 0)),
        published: Boolean(data.published),
        createdAt: timestampToIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function publishMarketplaceItemDoc(
  uid: string,
  creatorName: string,
  item: {
    title: string;
    description: string;
    kind: MarketplaceItemKind;
    courseCode: string;
    tags: string[];
    payloadJson: string;
  },
): Promise<string> {
  const id = makeDocId('mkt');
  const path = `marketplaceItems/${id}`;
  try {
    await setDoc(doc(db, 'marketplaceItems', id), {
      creatorId: uid,
      creatorName: clampStr(creatorName, 80, 'StudyTrack Creator'),
      title: clampStr(item.title, 140, 'Untitled Study Asset'),
      description: clampStr(item.description, 600, ''),
      kind: VALID_MARKETPLACE_KINDS.has(item.kind) ? item.kind : 'study_deck',
      courseCode: clampStr(item.courseCode, 24, 'GEN-101'),
      tags: (item.tags || []).slice(0, 6).map((t) => clampStr(t, 32, '')).filter(Boolean),
      payloadJson: clampStr(item.payloadJson, 24000, '{}'),
      likesCount: 0,
      importsCount: 0,
      published: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function incrementMarketplaceMetricDoc(
  itemId: string,
  metric: 'likesCount' | 'importsCount',
): Promise<void> {
  const path = `marketplaceItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'marketplaceItems', itemId), {
      [metric]: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMarketplaceItemDoc(itemId: string): Promise<void> {
  const path = `marketplaceItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'marketplaceItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// COMMUNITY Q&A FORUM
// ============================================================================

export async function loadCommunityQuestions(): Promise<CommunityQuestion[]> {
  const path = 'communityQuestions';
  try {
    const q = query(
      collection(db, 'communityQuestions'),
      where('authorId', '>=', ''),
      orderBy('authorId'),
      limit(50),
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        authorId: String(data.authorId || ''),
        authorName: String(data.authorName || 'Student'),
        courseCode: String(data.courseCode || 'GEN-101'),
        title: String(data.title || 'Study Question'),
        body: String(data.body || ''),
        tags: Array.isArray(data.tags) ? data.tags.map(String).slice(0, 6) : [],
        sourceUrl: String(data.sourceUrl || ''),
        sourceVerified: Boolean(data.sourceVerified),
        upvotes: Math.max(0, Math.round(Number(data.upvotes) || 0)),
        upvotedBy: Array.isArray(data.upvotedBy) ? data.upvotedBy.map(String) : [],
        answersCount: Math.max(0, Math.round(Number(data.answersCount) || 0)),
        acceptedAnswerId: String(data.acceptedAnswerId || ''),
        createdAt: timestampToIso(data.createdAt),
      };
    });
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCommunityQuestionDoc(
  uid: string,
  authorName: string,
  input: {
    courseCode: string;
    title: string;
    body: string;
    tags: string[];
    sourceUrl?: string;
    sourceVerified?: boolean;
  },
): Promise<string> {
  const id = makeDocId('qna');
  const path = `communityQuestions/${id}`;
  try {
    await setDoc(doc(db, 'communityQuestions', id), {
      authorId: uid,
      authorName: clampStr(authorName, 80, 'StudyTrack Student'),
      courseCode: clampStr(input.courseCode, 24, 'GEN-101'),
      title: clampStr(input.title, 200, 'Study Question'),
      body: clampStr(input.body, 3000, 'Question details'),
      tags: (input.tags || []).slice(0, 6).map((t) => clampStr(t, 32, '')).filter(Boolean),
      sourceUrl: clampStr(input.sourceUrl, 400, ''),
      sourceVerified: Boolean(input.sourceVerified),
      upvotes: 0,
      upvotedBy: [],
      answersCount: 0,
      acceptedAnswerId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleQuestionUpvoteDoc(
  questionId: string,
  uid: string,
  currentlyUpvoted: boolean,
): Promise<void> {
  const path = `communityQuestions/${questionId}`;
  try {
    await updateDoc(doc(db, 'communityQuestions', questionId), {
      upvotes: increment(currentlyUpvoted ? -1 : 1),
      upvotedBy: currentlyUpvoted ? arrayRemove(uid) : arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCommunityQuestionDoc(questionId: string): Promise<void> {
  const path = `communityQuestions/${questionId}`;
  try {
    await deleteDoc(doc(db, 'communityQuestions', questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadQuestionAnswers(questionId: string): Promise<CommunityAnswer[]> {
  const path = `communityQuestions/${questionId}/answers`;
  try {
    const q = query(
      collection(db, 'communityQuestions', questionId, 'answers'),
      where('questionId', '==', questionId),
      orderBy('createdAt', 'asc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        questionId: String(data.questionId || questionId),
        authorId: String(data.authorId || ''),
        authorName: String(data.authorName || 'Peer'),
        body: String(data.body || ''),
        citationUrl: String(data.citationUrl || ''),
        citationVerified: Boolean(data.citationVerified),
        upvotes: Math.max(0, Math.round(Number(data.upvotes) || 0)),
        upvotedBy: Array.isArray(data.upvotedBy) ? data.upvotedBy.map(String) : [],
        isAccepted: Boolean(data.isAccepted),
        createdAt: timestampToIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCommunityAnswerDoc(
  questionId: string,
  uid: string,
  authorName: string,
  input: {
    body: string;
    citationUrl?: string;
    citationVerified?: boolean;
  },
): Promise<string> {
  const answerId = makeDocId('ans');
  const path = `communityQuestions/${questionId}/answers/${answerId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'communityQuestions', questionId, 'answers', answerId), {
      questionId,
      authorId: uid,
      authorName: clampStr(authorName, 80, 'StudyTrack Peer'),
      body: clampStr(input.body, 3000, 'Answer'),
      citationUrl: clampStr(input.citationUrl, 400, ''),
      citationVerified: Boolean(input.citationVerified),
      upvotes: 0,
      upvotedBy: [],
      isAccepted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'communityQuestions', questionId), {
      answersCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return answerId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleAnswerUpvoteDoc(
  questionId: string,
  answerId: string,
  uid: string,
  currentlyUpvoted: boolean,
): Promise<void> {
  const path = `communityQuestions/${questionId}/answers/${answerId}`;
  try {
    await updateDoc(doc(db, 'communityQuestions', questionId, 'answers', answerId), {
      upvotes: increment(currentlyUpvoted ? -1 : 1),
      upvotedBy: currentlyUpvoted ? arrayRemove(uid) : arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function acceptCommunityAnswerDoc(
  questionId: string,
  answerId: string,
  previousAcceptedId?: string,
): Promise<void> {
  const path = `communityQuestions/${questionId}`;
  try {
    const batch = writeBatch(db);
    if (previousAcceptedId && previousAcceptedId !== answerId) {
      batch.update(doc(db, 'communityQuestions', questionId, 'answers', previousAcceptedId), {
        isAccepted: false,
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'communityQuestions', questionId, 'answers', answerId), {
      isAccepted: true,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'communityQuestions', questionId), {
      acceptedAnswerId: answerId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCommunityAnswerDoc(
  questionId: string,
  answerId: string,
): Promise<void> {
  const path = `communityQuestions/${questionId}/answers/${answerId}`;
  try {
    await deleteDoc(doc(db, 'communityQuestions', questionId, 'answers', answerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// STUDY BUDDIES ROSTER
// ============================================================================

export async function loadStudyBuddies(uid: string): Promise<StudyBuddyContact[]> {
  const path = `users/${uid}/studyBuddies`;
  try {
    const q = query(
      collection(db, 'users', uid, 'studyBuddies'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        buddyName: String(data.buddyName || 'Study Buddy'),
        buddyHandle: String(data.buddyHandle || 'Classmate'),
        courseFocus: String(data.courseFocus || 'GEN-101'),
        invitesSent: Math.max(0, Math.round(Number(data.invitesSent) || 0)),
        lastDuelRoomId: String(data.lastDuelRoomId || ''),
        createdAt: timestampToIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createStudyBuddyDoc(
  uid: string,
  input: { buddyName: string; buddyHandle: string; courseFocus: string },
): Promise<string> {
  const id = makeDocId('buddy');
  const path = `users/${uid}/studyBuddies/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'studyBuddies', id), {
      ownerId: uid,
      buddyName: clampStr(input.buddyName, 80, 'Study Buddy'),
      buddyHandle: clampStr(input.buddyHandle, 80, 'Classmate'),
      courseFocus: clampStr(input.courseFocus, 24, 'GEN-101'),
      invitesSent: 0,
      lastDuelRoomId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function incrementStudyBuddyInviteDoc(
  uid: string,
  buddyId: string,
  roomId: string,
): Promise<void> {
  const path = `users/${uid}/studyBuddies/${buddyId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'studyBuddies', buddyId), {
      invitesSent: increment(1),
      lastDuelRoomId: clampStr(roomId, 64, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudyBuddyDoc(uid: string, buddyId: string): Promise<void> {
  const path = `users/${uid}/studyBuddies/${buddyId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studyBuddies', buddyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


