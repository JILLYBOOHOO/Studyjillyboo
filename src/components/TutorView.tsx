import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, AudioLines, Camera, CheckCircle2, Compass, Dna, ExternalLink, Flame, GitBranch, Globe, GraduationCap, Headphones, HelpCircle, Lightbulb, Loader2, MessageSquare, Mic, Network, RotateCcw, Send, Sigma, Sliders, Square, Store, Trash2, Users, Zap, AlarmClock } from 'lucide-react';
import { AdaptiveLearningDnaPanel } from './AdaptiveLearningDnaPanel';
import { AudioStoryCoachPanel } from './AudioStoryCoachPanel';
import { BossRushPanel } from './BossRushPanel';
import { CommunityQnaPanel } from './CommunityQnaPanel';
import { EmergencyExamPanel } from './EmergencyExamPanel';
import { InteractiveQuizPanel } from './InteractiveQuizPanel';
import { LearningMarketplacePanel } from './LearningMarketplacePanel';
import { LiveCameraTutorPanel } from './LiveCameraTutorPanel';
import { LiveDuelsPanel } from './LiveDuelsPanel';
import { LiveVoiceTutorPanel } from './LiveVoiceTutorPanel';
import { LATEX_SNIPPETS, MathText, containsLatex } from './MathText';
import { MistakeSkillTreePanel } from './MistakeSkillTreePanel';
import { NotebookLMStudioPanel } from './NotebookLMStudioPanel';
import { QuizletStudyStudio } from './QuizletStudyStudio';
import { StudyRoadmapPanel } from './StudyRoadmapPanel';
import { StudyShortsFeed } from './StudyShortsFeed';
import { TeachAiPanel } from './TeachAiPanel';
import { UniversalKnowledgeMapPanel } from './UniversalKnowledgeMapPanel';
import { safeFetchJson } from '../lib/safeFetchJson';
import type {
  AdaptiveDnaModality,
  AdaptiveDnaProfile,
  AudioLessonPersona,
  AudioLessonTurn,
  AudioLessonVoice,
  Course,
  DevResourceItem,
  EmailMessageSummary,
  EmergencyExamPlan,
  InteractiveQuiz,
  LearnerStyle,
  LectureAnalysis,
  MeetingRecord,
  MistakeSourceMode,
  MistakeVaultItem,
  ModuleGuide,
  OptimalStudyGuide,
  QuizAnswerRecord,
  RoadmapStage,
  SharedChallenge,
  SmartNoteCard,
  SpacedRepetitionCard,
  StudyRoadmap,
  StudySetRecord,
  StudyShortItem,
  TutorCitation,
  TutorMessage,
  TutorMode,
  TutorThread,
  TutorWebSource,
  UniversalKnowledgeMap,
  UserStudyPreferences,
  VoiceLessonSession,
} from '../types';

export type TutorSubTab =
  | 'shorts'
  | 'studysets'
  | 'audio'
  | 'roadmap'
  | 'qa'
  | 'live'
  | 'socratic'
  | 'quiz'
  | 'studio'
  | 'mistakes'
  | 'bossrush'
  | 'duels'
  | 'dna'
  | 'kmap'
  | 'teachai'
  | 'examsos'
  | 'camera'
  | 'marketplace'
  | 'community_qna';

const CHAT_PERSONA_PRESETS = [
  {
    id: 'mentor',
    label: 'Course Study Mentor',
    instruction:
      'Explain concepts clearly with step-by-step intuition, relatable analogies, and direct links to the student’s uploaded lectures and modules.',
  },
  {
    id: 'coder',
    label: 'Coding & Debug Partner',
    instruction:
      'Focus on clean, runnable code examples, root-cause debugging explanations, time/space complexity, and practical implementation patterns.',
  },
  {
    id: 'exam',
    label: 'Exam Prep Coach',
    instruction:
      'Highlight high-yield exam takeaways, common pitfalls, concise formulas, and finish each explanation with 1 quick self-check question.',
  },
  {
    id: 'research',
    label: 'Web Research Fact-Checker',
    instruction:
      'Prioritize verified, up-to-date facts, current library versions, and clear source citations with concise bullet takeaways.',
  },
] as const;

interface TutorViewProps {
  courses: Course[];
  lectures: LectureAnalysis[];
  modules: ModuleGuide[];
  smartNotes: SmartNoteCard[];
  meetings: MeetingRecord[];
  studySets: StudySetRecord[];
  emails: EmailMessageSummary[];
  qaThread: TutorThread | null;
  socraticThread: TutorThread | null;
  quizzes: InteractiveQuiz[];
  activeSubTab: TutorSubTab;
  onChangeSubTab: (tab: TutorSubTab) => void;
  initialPrompt: { courseCode: string; question: string } | null;
  onClearInitialPrompt: () => void;
  initialSocraticFocus: {
    courseCode: string;
    topicFocus: string;
    materialId?: string;
  } | null;
  onClearInitialSocraticFocus: () => void;
  initialQuizRequest: {
    courseCode: string;
    materialId?: string;
    topicFocus?: string;
  } | null;
  onClearInitialQuizRequest: () => void;
  onSaveThread: (
    mode: TutorMode,
    payload: {
      focusCourse: string;
      masteredConcepts: string[];
      messages: TutorMessage[];
      title?: string;
    },
  ) => Promise<void>;
  onClearThread: (mode: TutorMode) => Promise<void>;
  onCreateQuiz: (quiz: Omit<InteractiveQuiz, 'id' | 'createdAt'>) => Promise<string>;
  onUpdateQuizProgress: (
    quizId: string,
    updates: { answers: QuizAnswerRecord[]; score: number; completed: boolean },
  ) => Promise<void>;
  onDeleteQuiz: (quizId: string) => Promise<void>;
  onCreateStudySet: (set: Omit<StudySetRecord, 'id' | 'createdAt'>) => Promise<string>;
  onUpdateStudySet: (
    studySetId: string,
    updates: {
      cards?: SpacedRepetitionCard[];
      bestMatchSeconds?: number;
      optimalGuide?: OptimalStudyGuide;
      title?: string;
    },
  ) => Promise<void>;
  onDeleteStudySet: (studySetId: string) => Promise<void>;
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onOpenCitation: (citation: TutorCitation) => void;
  voiceSessions: VoiceLessonSession[];
  initialAudioLesson: { courseCode?: string; topic: string } | null;
  onClearInitialAudioLesson: () => void;
  onCreateVoiceSession: (
    session: Omit<VoiceLessonSession, 'id' | 'createdAt'>,
  ) => Promise<string>;
  onUpdateVoiceSession: (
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
  ) => Promise<void>;
  onDeleteVoiceSession: (lessonId: string) => Promise<void>;
  onOpenResourceLibrary: (query?: string) => void;
  studyRoadmaps: StudyRoadmap[];
  devResources: DevResourceItem[];
  onCreateStudyRoadmap: (roadmap: Omit<StudyRoadmap, 'id' | 'createdAt'>) => Promise<string>;
  onUpdateStudyRoadmap: (
    roadmapId: string,
    updates: { stages?: RoadmapStage[]; resourcesAddedCount?: number },
  ) => Promise<void>;
  onDeleteStudyRoadmap: (roadmapId: string) => Promise<void>;
  onCreateDevResource: (
    resource: Omit<DevResourceItem, 'id' | 'createdAt' | 'isBuiltIn'>,
  ) => Promise<string>;
  onLogStudyActivity: (source: 'roadmap' | 'library' | 'tutor', label: string, xp: number) => void;
  onOpenVisualLab?: () => void;
  uid: string;
  studentName: string;
  mistakes: MistakeVaultItem[];
  initialDuelId?: string | null;
  onClearInitialDuelId?: () => void;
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
  savedStudyShorts: StudyShortItem[];
  onSaveStudyShorts: (
    shorts: Array<Omit<StudyShortItem, 'id' | 'createdAt'> & { id?: string; createdAt?: string }>,
  ) => Promise<string[]>;
  onDeleteStudyShort: (shortId: string) => Promise<void>;
  userPreferences: UserStudyPreferences;
  onUpdateUserPreferences: (partial: Partial<UserStudyPreferences>) => void;
  dnaProfile: AdaptiveDnaProfile;
  onChangeDnaStyle: (style: LearnerStyle) => void;
  onRecordDnaSignal: (modality: AdaptiveDnaModality, topic: string, correct: boolean) => void;
  knowledgeMaps: UniversalKnowledgeMap[];
  onSaveKnowledgeMap: (map: Omit<UniversalKnowledgeMap, 'id' | 'createdAt'>) => Promise<string>;
  onDeleteKnowledgeMap: (mapId: string) => Promise<void>;
  examPlans: EmergencyExamPlan[];
  onSaveExamPlan: (plan: Omit<EmergencyExamPlan, 'id' | 'createdAt'>) => Promise<string>;
  onDeleteExamPlan: (planId: string) => Promise<void>;
  onOpenSimLabs?: () => void;
  hideSubTabBar?: boolean;
}

export function TutorView({
  courses,
  lectures,
  modules,
  smartNotes,
  meetings,
  studySets,
  emails,
  qaThread,
  socraticThread,
  quizzes,
  activeSubTab,
  onChangeSubTab,
  initialPrompt,
  onClearInitialPrompt,
  initialSocraticFocus,
  onClearInitialSocraticFocus,
  initialQuizRequest,
  onClearInitialQuizRequest,
  onSaveThread,
  onClearThread,
  onCreateQuiz,
  onUpdateQuizProgress,
  onDeleteQuiz,
  onCreateStudySet,
  onUpdateStudySet,
  onDeleteStudySet,
  onSaveSmartNote,
  onOpenCitation,
  voiceSessions,
  initialAudioLesson,
  onClearInitialAudioLesson,
  onCreateVoiceSession,
  onUpdateVoiceSession,
  onDeleteVoiceSession,
  onOpenResourceLibrary,
  studyRoadmaps,
  devResources,
  onCreateStudyRoadmap,
  onUpdateStudyRoadmap,
  onDeleteStudyRoadmap,
  onCreateDevResource,
  onLogStudyActivity,
  onOpenVisualLab,
  uid,
  studentName,
  mistakes,
  initialDuelId,
  onClearInitialDuelId,
  onRecordMistake,
  onUpdateMistake,
  onDeleteMistake,
  savedStudyShorts,
  onSaveStudyShorts,
  onDeleteStudyShort,
  userPreferences,
  onUpdateUserPreferences,
  dnaProfile,
  onChangeDnaStyle,
  onRecordDnaSignal,
  knowledgeMaps,
  onSaveKnowledgeMap,
  onDeleteKnowledgeMap,
  examPlans,
  onSaveExamPlan,
  onDeleteExamPlan,
  onOpenSimLabs,
  hideSubTabBar = false,
}: TutorViewProps) {
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [qaInput, setQaInput] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);
  const [showQaMath, setShowQaMath] = useState(false);
  const [chatModel, setChatModel] = useState<'gemini-4-hydrogen' | 'gemini-3.1-flash-lite'>(
    'gemini-4-hydrogen',
  );
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [chatPersonaId, setChatPersonaId] = useState<string>('mentor');
  const [customSystemPrompt, setCustomSystemPrompt] = useState<string>(
    CHAT_PERSONA_PRESETS[0].instruction,
  );
  const [showSystemPromptEditor, setShowSystemPromptEditor] = useState(false);
  const [qaMicState, setQaMicState] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const qaRecorderRef = useRef<MediaRecorder | null>(null);
  const qaMicChunksRef = useRef<Blob[]>([]);

  // Socratic Mastery Coach state
  const [socraticTopicInput, setSocraticTopicInput] = useState('');
  const [socraticMaterialId, setSocraticMaterialId] = useState('');
  const [socraticAnswerInput, setSocraticAnswerInput] = useState('');
  const [socraticLoading, setSocraticLoading] = useState(false);
  const [socraticError, setSocraticError] = useState<string | null>(null);
  const [showSocraticMath, setShowSocraticMath] = useState(false);
  const [studioQuizRequest, setStudioQuizRequest] = useState<{
    courseCode: string;
    materialId?: string;
    topicFocus?: string;
  } | null>(null);

  const qaEndRef = useRef<HTMLDivElement | null>(null);
  const socraticEndRef = useRef<HTMLDivElement | null>(null);

  const qaMessages = qaThread?.messages || [];
  const socraticMessages = socraticThread?.messages || [];
  const masteredConcepts = socraticThread?.masteredConcepts || [];

  useEffect(() => {
    if (activeSubTab === 'qa') {
      qaEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else if (activeSubTab === 'socratic') {
      socraticEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeSubTab, qaMessages.length, socraticMessages.length, qaLoading, socraticLoading]);

  const materialOptions = useMemo(() => {
    const filterFn = (code: string) =>
      courseFilter === 'ALL' || code.toUpperCase() === courseFilter.toUpperCase();
    return [
      ...lectures
        .filter((l) => filterFn(l.courseCode))
        .map((l) => ({ id: l.id, title: l.title, courseCode: l.courseCode, label: `Zoom: ${l.courseCode} · ${l.title}` })),
      ...modules
        .filter((m) => filterFn(m.courseCode))
        .map((m) => ({ id: m.id, title: m.title, courseCode: m.courseCode, label: `Module: ${m.courseCode} · ${m.title}` })),
    ];
  }, [lectures, modules, courseFilter]);

  const sendQaQuestion = async (questionText: string, filterOverride?: string) => {
    const q = questionText.trim();
    if (!q || qaLoading) return;

    setQaError(null);
    const activeFilter = filterOverride ?? courseFilter;
    const nextUserMessages: TutorMessage[] = [...qaMessages, { role: 'user', text: q }];
    setQaInput('');
    setQaLoading(true);

    try {
      await onSaveThread('qa', {
        focusCourse: activeFilter,
        masteredConcepts: [],
        messages: nextUserMessages,
      });

      const { ok, data } = await safeFetchJson<{
        answer: string;
        citations?: TutorCitation[];
        webSources?: TutorWebSource[];
        modelUsed?: string;
      }>('/api/tutor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          courseFilter: activeFilter,
          model: chatModel,
          useWebSearch,
          systemInstruction: customSystemPrompt,
          history: nextUserMessages,
          lectures,
          modules,
          smartNotes,
          emails,
        }),
      });

      if (!ok) {
        throw new Error(data.error || 'Could not get response from course chatbot.');
      }

      const finalMessages: TutorMessage[] = [
        ...nextUserMessages,
        {
          role: 'assistant',
          text: data.answer,
          citations: Array.isArray(data.citations) ? data.citations : [],
          webSources: Array.isArray(data.webSources) ? data.webSources : [],
          modelUsed: data.modelUsed || (useWebSearch ? 'gemini-4-hydrogen (Google Search)' : chatModel),
        },
      ];
      await onSaveThread('qa', {
        focusCourse: activeFilter,
        masteredConcepts: [],
        messages: finalMessages,
      });
    } catch (err) {
      setQaError(err instanceof Error ? err.message : 'Chatbot request failed.');
    } finally {
      setQaLoading(false);
    }
  };

  const toggleQaMicTranscribe = async () => {
    if (qaMicState === 'recording') {
      qaRecorderRef.current?.stop();
      return;
    }
    if (qaMicState === 'transcribing') return;
    setQaError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      qaRecorderRef.current = recorder;
      qaMicChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) qaMicChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(qaMicChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size === 0) {
          setQaMicState('idle');
          return;
        }
        setQaMicState('transcribing');
        try {
          const fd = new FormData();
          fd.append('audio', blob, 'chat-voice.webm');
          const { ok, data } = await safeFetchJson<{ transcript: string }>(
            '/api/audio/transcribe',
            { method: 'POST', body: fd },
          );
          if (!ok || !data.transcript) {
            throw new Error(data.error || 'Could not transcribe audio.');
          }
          setQaInput((prev) => (prev ? `${prev} ${data.transcript}` : data.transcript));
        } catch (err) {
          setQaError(err instanceof Error ? err.message : 'Audio transcription failed.');
        } finally {
          setQaMicState('idle');
        }
      };
      recorder.start(250);
      setQaMicState('recording');
    } catch (err) {
      setQaError(
        err instanceof Error ? err.message : 'Allow microphone access to dictate questions.',
      );
      setQaMicState('idle');
    }
  };

  const runSocraticTurn = async (params: {
    action: 'start' | 'respond' | 'hint';
    studentInput?: string;
    topicFocus?: string;
    courseOverride?: string;
    materialOverride?: string;
    resetHistory?: boolean;
  }) => {
    if (socraticLoading) return;
    setSocraticError(null);

    const activeFilter = params.courseOverride ?? courseFilter;
    const activeMatId = params.materialOverride ?? socraticMaterialId;
    const baseHistory = params.resetHistory ? [] : socraticMessages;
    const baseMastered = params.resetHistory ? [] : masteredConcepts;

    let workingMessages = [...baseHistory];
    if (params.action === 'respond' && params.studentInput?.trim()) {
      workingMessages = [...workingMessages, { role: 'user', text: params.studentInput.trim() }];
      setSocraticAnswerInput('');
    } else if (params.action === 'hint') {
      workingMessages = [...workingMessages, { role: 'user', text: 'Can I get a hint for this question?' }];
    }

    setSocraticLoading(true);
    try {
      if (workingMessages.length > 0) {
        await onSaveThread('socratic', {
          focusCourse: activeFilter,
          masteredConcepts: baseMastered,
          messages: workingMessages,
          title: params.topicFocus ? `Mastery Coach: ${params.topicFocus}` : socraticThread?.title,
        });
      }

      const resp = await fetch('/api/tutor/socratic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: params.action,
          studentInput: params.studentInput?.trim() || '',
          topicFocus: params.topicFocus?.trim() || socraticTopicInput.trim(),
          courseFilter: activeFilter,
          targetMaterialId: activeMatId,
          masteredConcepts: baseMastered,
          history: workingMessages,
          lectures,
          modules,
          emails,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not reach Mastery Coach.');
      }

      const nextMastered =
        data.evaluationStatus === 'mastered' && data.masteredConcept
          ? Array.from(new Set([...baseMastered, String(data.masteredConcept)]))
          : baseMastered;

      const assistantMsg: TutorMessage = {
        role: 'assistant',
        text: data.reply,
        evaluationStatus: data.evaluationStatus,
        conceptFocus: data.conceptFocus,
        hintText: data.hintText || '',
        citations: Array.isArray(data.citations) ? data.citations : [],
      };

      await onSaveThread('socratic', {
        focusCourse: activeFilter,
        masteredConcepts: nextMastered,
        messages: [...workingMessages, assistantMsg],
        title: params.topicFocus
          ? `Mastery Coach: ${params.topicFocus}`
          : socraticThread?.title || `Mastery Coach: ${data.conceptFocus}`,
      });
    } catch (err) {
      setSocraticError(err instanceof Error ? err.message : 'Mastery Coach failed.');
    } finally {
      setSocraticLoading(false);
    }
  };

  useEffect(() => {
    if (initialPrompt) {
      setCourseFilter(initialPrompt.courseCode || 'ALL');
      onChangeSubTab('qa');
      void sendQaQuestion(initialPrompt.question, initialPrompt.courseCode || 'ALL');
      onClearInitialPrompt();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  useEffect(() => {
    if (initialSocraticFocus) {
      const nextCourse = initialSocraticFocus.courseCode || 'ALL';
      setCourseFilter(nextCourse);
      setSocraticTopicInput(initialSocraticFocus.topicFocus || '');
      setSocraticMaterialId(initialSocraticFocus.materialId || '');
      onChangeSubTab('socratic');
      void runSocraticTurn({
        action: 'start',
        topicFocus: initialSocraticFocus.topicFocus,
        courseOverride: nextCourse,
        materialOverride: initialSocraticFocus.materialId || '',
        resetHistory: true,
      });
      onClearInitialSocraticFocus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSocraticFocus]);

  const handleLaunchCoachFromQuiz = (courseCode: string, topicFocus: string) => {
    const nextCourse = courseCode || 'ALL';
    setCourseFilter(nextCourse);
    setSocraticTopicInput(topicFocus);
    setSocraticMaterialId('');
    onChangeSubTab('socratic');
    void runSocraticTurn({
      action: 'start',
      topicFocus,
      courseOverride: nextCourse,
      materialOverride: '',
      resetHistory: true,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header + Sub-Mode Switcher */}
      {!hideSubTabBar && (
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Interactive Study Tutor &amp; Quizzes
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Ask questions across your Zoom transcripts and modules, practice with a Brisk-style
            ask-back mastery coach, or take interactive quizzes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => onChangeSubTab('shorts')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'shorts'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              Study Shorts Feed
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('studysets')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'studysets'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Study Sets &amp; Voice Notes
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('audio')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'audio'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Headphones className="w-3.5 h-3.5 text-blue-600" />
              Audio Story Coach ({voiceSessions.length})
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('roadmap')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'roadmap'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Compass className="w-3.5 h-3.5 text-indigo-600 dark:text-cyan-400" />
              Mastery Roadmap ({studyRoadmaps.length})
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('qa')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'qa'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Gemini Chatbot &amp; Search
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('live')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'live'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <AudioLines className="w-3.5 h-3.5 text-blue-600" />
              Live Voice &amp; Transcribe
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('socratic')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'socratic'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Mastery Coach (Ask-Back)
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('quiz')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'quiz'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Interactive Quizzes
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('studio')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'studio'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              NotebookLM Studio
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('mistakes')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'mistakes'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5 text-rose-500" />
              Skill Tree &amp; Vault ({mistakes.filter((m) => !m.mastered).length})
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('bossrush')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'bossrush'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              60s Boss Rush
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('duels')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'duels'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-cyan-500" />
              Live Duels &amp; Decks
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('dna')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'dna'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Dna className="w-3.5 h-3.5 text-indigo-500" />
              Learning DNA
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('kmap')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'kmap'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Network className="w-3.5 h-3.5 text-cyan-500" />
              Knowledge Map
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('teachai')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'teachai'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 text-rose-500" />
              Teach AI
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('examsos')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'examsos'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <AlarmClock className="w-3.5 h-3.5 text-amber-500" />
              Exam SOS
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('camera')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'camera'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5 text-emerald-500" />
              Camera Tutor
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('marketplace')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'marketplace'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Store className="w-3.5 h-3.5 text-purple-500" />
              Share Quizzes &amp; Decks
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('community_qna')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSubTab === 'community_qna'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 text-teal-500" />
              Community Q&amp;A
            </button>
          </div>
        </div>
      </div>
      )}

      {/* TAB -1: TikTok / YouTube Shorts Vertical Study Feed */}
      {activeSubTab === 'shorts' && (
        <StudyShortsFeed
          courses={courses}
          lectures={lectures}
          modules={modules}
          smartNotes={smartNotes}
          studySets={studySets}
          quizzes={quizzes}
          meetings={meetings}
          studyRoadmaps={studyRoadmaps}
          devResources={devResources}
          onSaveSmartNote={onSaveSmartNote}
          onCoachTopic={(code, focus) => handleLaunchCoachFromQuiz(code, focus)}
          onOpenAudioCoach={(topic, code) => {
            void onCreateVoiceSession({
              title: topic.slice(0, 180),
              courseCode: code || 'GENERAL',
              topic: topic.slice(0, 220),
              persona: 'gossip',
              learnerStyle: 'auditory',
              voiceName: 'Kore',
              playbackSpeed: 1,
              lastSummary: `Started spoken story from Study Shorts: ${topic}.`,
              turns: [],
            }).then(() => onChangeSubTab('audio'));
          }}
          onLogStudyActivity={onLogStudyActivity}
          onRecordMistake={onRecordMistake}
          savedStudyShorts={savedStudyShorts}
          onSaveStudyShorts={onSaveStudyShorts}
          onDeleteStudyShort={onDeleteStudyShort}
          userPreferences={userPreferences}
          onUpdateUserPreferences={onUpdateUserPreferences}
        />
      )}

      {/* TAB 0: Quizlet-Inspired Study Sets, Spaced Repetition & Live Voice Typing */}
      {activeSubTab === 'studysets' && (
        <QuizletStudyStudio
          courses={courses}
          lectures={lectures}
          modules={modules}
          smartNotes={smartNotes}
          meetings={meetings}
          studySets={studySets}
          onCreateStudySet={onCreateStudySet}
          onUpdateStudySet={onUpdateStudySet}
          onDeleteStudySet={onDeleteStudySet}
          onSaveSmartNote={onSaveSmartNote}
          onCoachConcept={handleLaunchCoachFromQuiz}
        />
      )}

      {/* TAB 0B: Auditory Story Studio & Memory Voice Tutor */}
      {activeSubTab === 'audio' && (
        <AudioStoryCoachPanel
          courses={courses}
          lectures={lectures}
          modules={modules}
          voiceSessions={voiceSessions}
          initialTopicRequest={initialAudioLesson}
          onClearInitialTopicRequest={onClearInitialAudioLesson}
          onCreateSession={onCreateVoiceSession}
          onUpdateSession={onUpdateVoiceSession}
          onDeleteSession={onDeleteVoiceSession}
          onSaveSmartNote={onSaveSmartNote}
          onOpenResourceLibrary={onOpenResourceLibrary}
        />
      )}

      {/* TAB 0C: Adaptive Mastery Roadmap (Syllabus/Topic -> Verified Library Sources + Eastern Pedagogy + SRS) */}
      {activeSubTab === 'roadmap' && (
        <StudyRoadmapPanel
          courses={courses}
          modules={modules}
          roadmaps={studyRoadmaps}
          existingDevResources={devResources}
          onCreateRoadmap={onCreateStudyRoadmap}
          onUpdateRoadmap={onUpdateStudyRoadmap}
          onDeleteRoadmap={onDeleteStudyRoadmap}
          onAddDevResource={onCreateDevResource}
          onCreateStudySet={onCreateStudySet}
          onOpenAudioCoach={(topic, code) => {
            void onCreateVoiceSession({
              title: topic.slice(0, 180),
              courseCode: code || 'GENERAL',
              topic: topic.slice(0, 220),
              persona: 'storyteller',
              learnerStyle: 'auditory',
              voiceName: 'Kore',
              playbackSpeed: 1,
              lastSummary: `Started spoken walkthrough for ${topic}.`,
              turns: [],
            }).then(() => onChangeSubTab('audio'));
          }}
          onOpenResourceLibrary={onOpenResourceLibrary}
          onOpenStudySetsTab={() => onChangeSubTab('studysets')}
          onOpenShorts={() => onChangeSubTab('shorts')}
          onOpenBossRush={() => onChangeSubTab('bossrush')}
          onOpenVisualLab={onOpenVisualLab}
          onLogStudyActivity={onLogStudyActivity}
        />
      )}

      {/* TAB 1B: Real-Time Gemini Live Voice (gemini-3.8-live) & Mic Audio Transcription (gemini-3.5-transcribe) */}
      {activeSubTab === 'live' && (
        <LiveVoiceTutorPanel
          courses={courses}
          voiceSessions={voiceSessions}
          onSaveSmartNote={onSaveSmartNote}
          onSendTranscriptToChat={(text, code) => {
            if (code && code !== 'ALL') setCourseFilter(code);
            setQaInput(text);
            onChangeSubTab('qa');
          }}
        />
      )}

      {/* TAB 1: Multi-Source Gemini Chatbot + Google Search Grounding */}
      {activeSubTab === 'qa' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <BookOpen className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                <span className="tabular-nums">
                  {useWebSearch
                    ? 'Google Search Grounding active (live web data + citations)'
                    : `Grounded in ${lectures.length} Zoom lecture${lectures.length === 1 ? '' : 's'}, ${modules.length} module guide${modules.length === 1 ? '' : 's'}, and ${emails.length} email${emails.length === 1 ? '' : 's'}`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUseWebSearch((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                    useWebSearch
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  {useWebSearch ? 'Google Search: ON' : 'Google Search: OFF'}
                </button>

                <select
                  value={useWebSearch ? 'gemini-4-hydrogen' : chatModel}
                  disabled={useWebSearch}
                  onChange={(e) =>
                    setChatModel(e.target.value as 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite')
                  }
                  aria-label="Select Gemini chatbot model"
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 bg-white disabled:opacity-60"
                >
                  <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Balanced)</option>
                  <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (Fast)</option>
                </select>

                <select
                  value={chatPersonaId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setChatPersonaId(nextId);
                    const found = CHAT_PERSONA_PRESETS.find((p) => p.id === nextId);
                    if (found) setCustomSystemPrompt(found.instruction);
                  }}
                  aria-label="Select chatbot role"
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 bg-white"
                >
                  {CHAT_PERSONA_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      Role: {p.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setShowSystemPromptEditor((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border ${
                    showSystemPromptEditor
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  System Prompt
                </button>

                <select
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  aria-label="Filter chatbot course context"
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 bg-white"
                >
                  <option value="ALL">All Courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.code} · {c.title}
                    </option>
                  ))}
                </select>

                {qaMessages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void onClearThread('qa')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 border border-slate-300 bg-white rounded-lg whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    New Chat
                  </button>
                )}
              </div>
            </div>

            {showSystemPromptEditor && (
              <div className="pt-2 border-t border-slate-200 space-y-1.5">
                <label htmlFor="chat-system-instruction" className="block text-[11px] font-semibold text-slate-700">
                  Custom Chatbot System Instruction (Role &amp; Tone)
                </label>
                <textarea
                  id="chat-system-instruction"
                  rows={2}
                  value={customSystemPrompt}
                  onChange={(e) => setCustomSystemPrompt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="Define the chatbot's role, teaching style, or output format..."
                />
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col min-h-[520px]">
            <div className="flex-1 p-5 sm:p-6 space-y-6 overflow-y-auto max-h-[500px]">
              {qaMessages.length === 0 ? (
                <div className="py-10 text-center space-y-5 max-w-xl mx-auto">
                  <MessageSquare className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-base font-semibold text-slate-900">
                      Ask anything about your classes, modules, or assignments
                    </p>
                    <p className="text-sm text-slate-600">
                      Every answer references the exact lecture transcript, module file, or email it
                      came from so you can jump straight to the source.
                    </p>
                  </div>

                  <div className="flex flex-wrap justify-center gap-2">
                    {[
                      'Summarize what I missed across my uploaded lectures and modules',
                      'Explain supervised learning vs NumPy arrays simply',
                      'What assignments or deadlines were mentioned recently?',
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendQaQuestion(prompt)}
                        className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors text-left"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                qaMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-3xl rounded-xl px-4 py-3 space-y-2.5 ${
                        msg.role === 'user'
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-50 border border-slate-200 text-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs font-semibold opacity-75">
                          {msg.role === 'user' ? 'You' : 'Gemini Study Chatbot'}
                        </p>
                        {msg.role === 'assistant' && msg.modelUsed && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200/80 text-slate-700">
                            {msg.modelUsed}
                          </span>
                        )}
                      </div>
                      <MathText text={msg.text} className="text-sm leading-relaxed" />

                      {msg.role === 'assistant' && msg.citations && msg.citations.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2">
                          <span className="text-xs text-slate-500">Course Sources:</span>
                          {msg.citations.map((cit, cIdx) => (
                            <button
                              key={cIdx}
                              type="button"
                              onClick={() => onOpenCitation(cit)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-white border border-slate-200 hover:bg-blue-50 rounded-md transition-colors"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span>
                                {cit.courseCode} · {cit.title}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {msg.role === 'assistant' && msg.webSources && msg.webSources.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                            <Globe className="w-3 h-3 text-blue-600" />
                            Google Search Sources:
                          </span>
                          {msg.webSources.map((src, sIdx) => (
                            <a
                              key={sIdx}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-md transition-colors max-w-[260px]"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span className="truncate">{src.title}</span>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}

              {qaLoading && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                  Searching your lecture transcripts and module files...
                </div>
              )}
              <div ref={qaEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQaQuestion(qaInput);
              }}
              className="p-4 border-t border-slate-200 bg-white space-y-2"
            >
              {qaError && (
                <p className="text-xs font-medium text-red-700" role="alert">
                  {qaError}
                </p>
              )}
              {containsLatex(qaInput) && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 space-y-1">
                  <span className="block text-[11px] font-medium text-slate-500">
                    LaTeX Math Preview
                  </span>
                  <MathText text={qaInput} className="text-sm text-slate-900" />
                </div>
              )}
              {showQaMath && (
                <div className="flex flex-wrap items-center gap-1.5 pb-1">
                  {LATEX_SNIPPETS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() =>
                        setQaInput((prev) => (prev ? `${prev} ${item.snippet}` : item.snippet))
                      }
                      className="px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowQaMath((v) => !v)}
                  title="Insert LaTeX math formula"
                  className={`inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    showQaMath
                      ? 'bg-blue-50 text-blue-800 border-blue-300'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Sigma className="w-3.5 h-3.5" />
                  LaTeX
                </button>
                <button
                  type="button"
                  onClick={() => void toggleQaMicTranscribe()}
                  disabled={qaMicState === 'transcribing'}
                  title="Record microphone and transcribe with gemini-3.5-transcribe"
                  className={`inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    qaMicState === 'recording'
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {qaMicState === 'transcribing' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : qaMicState === 'recording' ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                  {qaMicState === 'recording'
                    ? 'Stop'
                    : qaMicState === 'transcribing'
                      ? 'Transcribing...'
                      : 'Voice'}
                </button>
                <input
                  type="text"
                  value={qaInput}
                  onChange={(e) => setQaInput(e.target.value)}
                  placeholder={
                    useWebSearch
                      ? 'Ask anything to verify with live Google Search...'
                      : 'Ask a question or paste LaTeX ($...$ / $$...$$) about any lecture or module...'
                  }
                  className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
                <button
                  type="submit"
                  disabled={qaLoading || !qaInput.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: Brisk-Style Socratic Mastery Coach (Ask-Back Until Correct) */}
      {activeSubTab === 'socratic' && (
        <div className="space-y-4">
          {/* Session Setup & Mastery Strip */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">Course</label>
                <select
                  value={courseFilter}
                  onChange={(e) => {
                    setCourseFilter(e.target.value);
                    setSocraticMaterialId('');
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  <option value="ALL">All Courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.code} · {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Study Material (Optional)
                </label>
                <select
                  value={socraticMaterialId}
                  onChange={(e) => setSocraticMaterialId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  <option value="">All materials in scope</option>
                  {materialOptions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Concept or Topic
                </label>
                <input
                  type="text"
                  value={socraticTopicInput}
                  onChange={(e) => setSocraticTopicInput(e.target.value)}
                  placeholder="e.g., Regression loss, NumPy shape..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div className="md:col-span-2 flex gap-2">
                <button
                  type="button"
                  disabled={socraticLoading}
                  onClick={() =>
                    void runSocraticTurn({
                      action: 'start',
                      topicFocus: socraticTopicInput,
                      resetHistory: true,
                    })
                  }
                  className="flex-1 px-3 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  {socraticMessages.length > 0 ? 'New Session' : 'Start Coaching'}
                </button>
              </div>
            </div>

            {/* Quiet Unboxed Mastery Counter */}
            <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="font-medium text-slate-800 tabular-nums">
                  {masteredConcepts.length} concept{masteredConcepts.length === 1 ? '' : 's'}{' '}
                  mastered
                </span>
                {masteredConcepts.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-600">{masteredConcepts.join(' · ')}</span>
                  </>
                )}
              </div>

              {socraticMessages.length > 0 && (
                <button
                  type="button"
                  onClick={() => void onClearThread('socratic')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-700"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear Session
                </button>
              )}
            </div>
          </div>

          {/* Socratic Coach Dialogue Container */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col min-h-[480px]">
            <div className="flex-1 p-5 sm:p-6 space-y-6 overflow-y-auto max-h-[480px]">
              {socraticMessages.length === 0 ? (
                <div className="py-8 text-center space-y-5 max-w-xl mx-auto">
                  <HelpCircle className="w-8 h-8 text-blue-700 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-base font-semibold text-slate-900">
                      Master concepts by answering back — step by step
                    </p>
                    <p className="text-sm text-slate-600">
                      Instead of just reading notes, your Mastery Coach tests you one concept at a
                      time. If you get something wrong, it gives a clear hint and asks you back
                      until you nail it.
                    </p>
                  </div>

                  <div className="flex flex-wrap justify-center gap-2">
                    {[
                      ...lectures.slice(0, 2).map((l) => ({
                        courseCode: l.courseCode,
                        topicFocus: l.moduleTopic || l.title,
                        materialId: l.id,
                        label: `Check me on ${l.courseCode}: ${l.title}`,
                      })),
                      ...modules.slice(0, 2).map((m) => ({
                        courseCode: m.courseCode,
                        topicFocus: m.moduleTopic || m.title,
                        materialId: m.id,
                        label: `Check me on ${m.courseCode}: ${m.title}`,
                      })),
                    ].map((starter, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={socraticLoading}
                        onClick={() => {
                          setCourseFilter(starter.courseCode);
                          setSocraticMaterialId(starter.materialId);
                          setSocraticTopicInput(starter.topicFocus);
                          void runSocraticTurn({
                            action: 'start',
                            topicFocus: starter.topicFocus,
                            courseOverride: starter.courseCode,
                            materialOverride: starter.materialId,
                            resetHistory: true,
                          });
                        }}
                        className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors text-left"
                      >
                        {starter.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                socraticMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-3xl rounded-xl px-4 py-3 space-y-2 ${
                        msg.role === 'user'
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-50 border border-slate-200 text-slate-900'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <p className="text-xs font-semibold opacity-75">Your Answer</p>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                          {msg.evaluationStatus === 'mastered' ? (
                            <span className="inline-flex items-center gap-1.5 text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              Mastered · Next Question
                            </span>
                          ) : msg.evaluationStatus === 'retry' ? (
                            <span className="inline-flex items-center gap-1.5 text-amber-700">
                              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                              Hint &amp; Try Again
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-blue-700">
                              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                              Understanding Check
                            </span>
                          )}
                          {msg.conceptFocus && (
                            <>
                              <span aria-hidden="true" className="text-slate-400">
                                ·
                              </span>
                              <span className="text-slate-600 font-medium">{msg.conceptFocus}</span>
                            </>
                          )}
                        </div>
                      )}

                      <MathText text={msg.text} className="text-sm leading-relaxed" />

                      {msg.role === 'assistant' && msg.citations && msg.citations.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2">
                          <span className="text-xs text-slate-500">Reference:</span>
                          {msg.citations.map((cit, cIdx) => (
                            <button
                              key={cIdx}
                              type="button"
                              onClick={() => onOpenCitation(cit)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-white border border-slate-200 hover:bg-blue-50 rounded-md transition-colors"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span>
                                {cit.courseCode} · {cit.title}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}

              {socraticLoading && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                  Checking your reasoning against your course notes...
                </div>
              )}
              <div ref={socraticEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (socraticMessages.length === 0) {
                  void runSocraticTurn({
                    action: 'start',
                    topicFocus: socraticAnswerInput || socraticTopicInput,
                    resetHistory: true,
                  });
                  setSocraticAnswerInput('');
                } else {
                  void runSocraticTurn({
                    action: 'respond',
                    studentInput: socraticAnswerInput,
                  });
                }
              }}
              className="p-4 border-t border-slate-200 bg-white space-y-2"
            >
              {socraticError && (
                <p className="text-xs font-medium text-red-700" role="alert">
                  {socraticError}
                </p>
              )}

              {containsLatex(socraticAnswerInput) && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 space-y-1">
                  <span className="block text-[11px] font-medium text-slate-500">
                    LaTeX Math Preview
                  </span>
                  <MathText text={socraticAnswerInput} className="text-sm text-slate-900" />
                </div>
              )}

              {showSocraticMath && (
                <div className="flex flex-wrap items-center gap-1.5 pb-1">
                  {LATEX_SNIPPETS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() =>
                        setSocraticAnswerInput((prev) =>
                          prev ? `${prev} ${item.snippet}` : item.snippet,
                        )
                      }
                      className="px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => setShowSocraticMath((v) => !v)}
                  title="Insert LaTeX math formula"
                  className={`inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    showSocraticMath
                      ? 'bg-blue-50 text-blue-800 border-blue-300'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Sigma className="w-3.5 h-3.5" />
                  LaTeX
                </button>
                <input
                  type="text"
                  value={socraticAnswerInput}
                  onChange={(e) => setSocraticAnswerInput(e.target.value)}
                  placeholder={
                    socraticMessages.length === 0
                      ? 'Type a topic you want to master (or click Start Coaching above)...'
                      : 'Explain your answer here (supports LaTeX $...$ math)...'
                  }
                  className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />

                <div className="flex gap-2 shrink-0">
                  {socraticMessages.length > 0 && (
                    <button
                      type="button"
                      disabled={socraticLoading}
                      onClick={() => void runSocraticTurn({ action: 'hint' })}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      Need a Hint
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={socraticLoading || (!socraticAnswerInput.trim() && socraticMessages.length > 0)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Send className="w-4 h-4" />
                    {socraticMessages.length === 0 ? 'Start' : 'Check Answer'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: Interactive Quizzes */}
      {activeSubTab === 'quiz' && (
        <InteractiveQuizPanel
          courses={courses}
          lectures={lectures}
          modules={modules}
          emails={emails}
          quizzes={quizzes}
          initialRequest={studioQuizRequest || initialQuizRequest}
          onClearInitialRequest={() => {
            setStudioQuizRequest(null);
            onClearInitialQuizRequest();
          }}
          onCreateQuiz={onCreateQuiz}
          onUpdateQuizProgress={onUpdateQuizProgress}
          onDeleteQuiz={onDeleteQuiz}
          onCoachMistake={handleLaunchCoachFromQuiz}
          onRecordMistake={onRecordMistake}
          masteryUntil100={userPreferences.quizMasteryUntil100}
          onToggleMasteryUntil100={(enabled) =>
            onUpdateUserPreferences({ quizMasteryUntil100: enabled })
          }
        />
      )}

      {/* TAB 4: NotebookLM Study Studio */}
      {activeSubTab === 'studio' && (
        <NotebookLMStudioPanel
          courses={courses}
          lectures={lectures}
          modules={modules}
          smartNotes={smartNotes}
          onStartCoachTopic={(courseCode, topicFocus) =>
            handleLaunchCoachFromQuiz(courseCode, topicFocus)
          }
          onStartQuizTopic={(courseCode, topicFocus) => {
            setCourseFilter(courseCode || 'ALL');
            setStudioQuizRequest({
              courseCode: courseCode || 'ALL',
              topicFocus,
            });
            onChangeSubTab('quiz');
          }}
        />
      )}

      {/* TAB 5: Mistake Vault (Cuòtíběn) & Visual Skill Tree */}
      {activeSubTab === 'mistakes' && (
        <MistakeSkillTreePanel
          courses={courses}
          mistakes={mistakes}
          quizzes={quizzes}
          studySets={studySets}
          studyRoadmaps={studyRoadmaps}
          modules={modules}
          onRecordMistake={onRecordMistake}
          onUpdateMistake={onUpdateMistake}
          onDeleteMistake={onDeleteMistake}
          onCoachTopic={(courseCode, topicFocus) => handleLaunchCoachFromQuiz(courseCode, topicFocus)}
          onLaunchBossRush={() => onChangeSubTab('bossrush')}
          onLogStudyActivity={(source, label, xp) => onLogStudyActivity(source, label, xp)}
        />
      )}

      {/* TAB 6: 60-Second Boss Rush Speed Gauntlet */}
      {activeSubTab === 'bossrush' && (
        <BossRushPanel
          courses={courses}
          mistakes={mistakes}
          quizzes={quizzes}
          studySets={studySets}
          onRecordMistake={onRecordMistake}
          onLogStudyActivity={(source, label, xp) => onLogStudyActivity(source, label, xp)}
          onOpenMistakeVault={() => onChangeSubTab('mistakes')}
        />
      )}

      {/* TAB 7: Live Classmate Duels & Shared Flashcard Decks */}
      {activeSubTab === 'duels' && (
        <LiveDuelsPanel
          uid={uid}
          studentName={studentName}
          courses={courses}
          quizzes={quizzes}
          studySets={studySets}
          initialChallengeId={initialDuelId}
          onClearInitialChallengeId={onClearInitialDuelId}
          onImportSharedDeck={async (challenge: SharedChallenge) => {
            const nowIso = new Date().toISOString();
            const cards: SpacedRepetitionCard[] =
              challenge.cards.length > 0
                ? challenge.cards.map((c, idx) => ({
                    id: `shared_${challenge.id}_${idx}`,
                    term: c.term,
                    definition: c.definition,
                    hint: c.hint || 'Imported from Shared Classmate Deck',
                    exampleOrFormula: '',
                    repetitions: 0,
                    intervalDays: 0,
                    easeFactor: 2.5,
                    nextReviewAt: nowIso,
                    lapses: 0,
                  }))
                : challenge.questions.map((q, idx) => ({
                    id: `shared_q_${challenge.id}_${idx}`,
                    term: q.prompt,
                    definition: q.options[q.correctIndex] || q.explanation,
                    hint: q.explanation,
                    exampleOrFormula: '',
                    repetitions: 0,
                    intervalDays: 0,
                    easeFactor: 2.5,
                    nextReviewAt: nowIso,
                    lapses: 0,
                  }));
            await onCreateStudySet({
              courseCode: challenge.courseCode || 'GENERAL',
              title: `${challenge.title} (Classmate Import)`,
              sourceType: 'StudyTrack Library',
              sourceExcerpt: `Imported from ${challenge.creatorName}'s shared deck (${challenge.id}).`,
              optimalGuide: {
                bestStrategy: 'feynman_visual',
                strategyLabel: 'Peer Shared Deck Review',
                whyBestForTopic: 'Spaced repetition flashcards shared from a classmate duel room.',
                estimatedStudyMinutes: Math.max(5, cards.length * 2),
                quickSummary: `${cards.length} flashcards imported from ${challenge.creatorName}.`,
                sections: [
                  {
                    heading: challenge.title,
                    cueOrKey: challenge.courseCode || 'GENERAL',
                    content: `Practice active recall with ${cards.length} peer-curated cards.`,
                  },
                ],
                commonMistakes: [],
                memoryShortcuts: [],
              },
              cards,
              practiceTest: [],
            });
            onChangeSubTab('studysets');
          }}
          onLogStudyActivity={(source, label, xp) => onLogStudyActivity(source, label, xp)}
        />
      )}

      {/* TAB 8: Adaptive Learning DNA */}
      {activeSubTab === 'dna' && (
        <AdaptiveLearningDnaPanel
          profile={dnaProfile}
          onChangePreferredStyle={onChangeDnaStyle}
          onLaunchModality={(mod) => {
            if (mod === 'visual_3d' || mod === 'code_lab') {
              onOpenVisualLab?.();
            } else if (mod === 'sim_labs') {
              onOpenSimLabs?.();
            } else if (mod === 'audio_story') {
              onChangeSubTab('audio');
            } else if (mod === 'shorts_feed') {
              onChangeSubTab('shorts');
            } else if (mod === 'flashcards') {
              onChangeSubTab('studysets');
            } else if (mod === 'teach_ai') {
              onChangeSubTab('teachai');
            } else {
              onChangeSubTab('socratic');
            }
          }}
        />
      )}

      {/* TAB 9: Universal Knowledge Map */}
      {activeSubTab === 'kmap' && (
        <UniversalKnowledgeMapPanel
          courses={courses}
          lectures={lectures}
          modules={modules}
          mistakes={mistakes}
          savedMaps={knowledgeMaps}
          onSaveMap={onSaveKnowledgeMap}
          onDeleteMap={onDeleteKnowledgeMap}
          onLaunchNodeTool={(tool, node) => {
            if (tool === '3d' || tool === 'code') {
              onOpenVisualLab?.();
            } else if (tool === 'sim_lab') {
              onOpenSimLabs?.();
            } else if (tool === 'audio') {
              onChangeSubTab('audio');
            } else if (tool === 'teach_ai') {
              onChangeSubTab('teachai');
            } else {
              handleLaunchCoachFromQuiz(node.courseCode, node.label);
            }
          }}
        />
      )}

      {/* TAB 10: Teach the AI (Feynman Mode) */}
      {activeSubTab === 'teachai' && (
        <TeachAiPanel
          courses={courses}
          onSaveSmartNote={onSaveSmartNote}
          onRecordDnaSignal={onRecordDnaSignal}
        />
      )}

      {/* TAB 11: Emergency Exam Mode */}
      {activeSubTab === 'examsos' && (
        <EmergencyExamPanel
          courses={courses}
          mistakes={mistakes}
          savedPlans={examPlans}
          onSavePlan={onSaveExamPlan}
          onDeletePlan={onDeleteExamPlan}
          onRecordDnaSignal={onRecordDnaSignal}
          onLaunchActionMode={(mode, code, topic) => {
            if (mode === 'sim_lab') {
              onOpenSimLabs?.();
            } else if (mode === 'code') {
              onOpenVisualLab?.();
            } else if (mode === 'flashcards') {
              onChangeSubTab('studysets');
            } else if (mode === 'audio') {
              onChangeSubTab('audio');
            } else if (mode === 'teach_ai') {
              onChangeSubTab('teachai');
            } else {
              setCourseFilter(code || 'ALL');
              setStudioQuizRequest({ courseCode: code || 'ALL', topicFocus: topic });
              onChangeSubTab('quiz');
            }
          }}
        />
      )}

      {/* TAB 12: Live Camera Tutor */}
      {activeSubTab === 'camera' && (
        <LiveCameraTutorPanel
          courses={courses}
          onSaveSmartNote={onSaveSmartNote}
        />
      )}

      {/* TAB 13: Learning Marketplace */}
      {activeSubTab === 'marketplace' && (
        <LearningMarketplacePanel
          uid={uid}
          studentName={studentName}
          courses={courses}
          studySets={studySets}
          quizzes={quizzes}
          onImportStudySet={onCreateStudySet}
          onImportQuiz={onCreateQuiz}
          onOpenQuizTab={() => onChangeSubTab('quiz')}
          onImportSmartNote={onSaveSmartNote}
          onImport3DPrompt={() => onOpenVisualLab?.()}
          onImportSimulationTab={() => onOpenSimLabs?.()}
        />
      )}

      {/* TAB 14: Community Peer Q&A */}
      {activeSubTab === 'community_qna' && (
        <CommunityQnaPanel
          uid={uid}
          studentName={studentName}
          courses={courses}
          onSaveSmartNote={onSaveSmartNote}
          onLogStudyActivity={(source, label, xp) => onLogStudyActivity(source, label, xp)}
        />
      )}
    </div>
  );
}
