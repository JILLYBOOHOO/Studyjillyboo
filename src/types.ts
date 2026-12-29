export type ClassworkType =
  | 'Assignment'
  | 'Lab'
  | 'Quiz'
  | 'Module Reading'
  | 'Lecture Catch-Up'
  | 'Project';

export type ClassworkStatus =
  | 'Urgent Catch-Up'
  | 'In Progress'
  | 'Upcoming'
  | 'Completed';

export type ClassworkSource =
  | 'Manual'
  | 'Zoom Transcript'
  | 'Zoom Recording'
  | 'Module File'
  | 'Gmail'
  | 'Smart Note'
  | 'Meeting Bot';

export interface Course {
  id: string;
  code: string;
  title: string;
  lecturer: string;
  semester: string;
}

export interface ClassworkItem {
  id: string;
  courseCode: string;
  courseTitle: string;
  title: string;
  type: ClassworkType;
  status: ClassworkStatus;
  dueDate: string;
  estimatedMinutes: number;
  source: ClassworkSource;
  notes: string;
  createdAt: string;
}

export interface LectureConcept {
  term: string;
  simpleExplanation: string;
  analogyOrExample: string;
}

export interface LectureActionItem {
  title: string;
  type: ClassworkType;
  dueHint: string;
  estimatedMinutes: number;
  addedToTracker?: boolean;
}

export interface LectureQuestion {
  question: string;
  answer: string;
}

export type VideoMomentCategory =
  | 'Key Point'
  | 'Tip / Warning'
  | 'Code Shown'
  | 'Action Item'
  | 'Name Mentioned'
  | 'Concept';

export interface StudentNameMention {
  timestamp: string;
  startSeconds: number;
  context: string;
  reason: string;
}

export interface VideoClassifiedMoment {
  timestamp: string;
  startSeconds: number;
  endSeconds: number;
  category: VideoMomentCategory;
  title: string;
  summary: string;
  codeSnippet?: string;
  codeLanguage?: string;
  screenshotNeeded?: boolean;
}

export interface VideoScreenshotItem {
  index: number;
  timestamp: string;
  seconds: number;
  category: VideoMomentCategory;
  caption: string;
  imageUrl: string;
  codeSnippet?: string;
  codeLanguage?: string;
}

export interface VideoMediaStats {
  originalSizeMb: number;
  compressedSizeMb: number;
  durationSeconds: number;
  durationFormatted: string;
  wasCompressed: boolean;
  isAudioOnly: boolean;
}

export interface VideoSessionResult {
  sessionId: string;
  videoStats: VideoMediaStats;
  screenshots: VideoScreenshotItem[];
  lecture: Omit<LectureAnalysis, 'id' | 'createdAt'>;
  savedLectureId?: string;
}

export interface VideoAskResponse {
  answer: string;
  timestampRefs: Array<{
    timestamp: string;
    seconds: number;
    note: string;
  }>;
}

export interface LectureAnalysis {
  id: string;
  courseCode: string;
  moduleTopic: string;
  keywords: string[];
  title: string;
  lectureDate: string;
  sourceType: 'Transcript' | 'Recording';
  fileName: string;
  durationOrLines: string;
  plainEnglishSummary: string;
  keyConcepts: LectureConcept[];
  actionItems: LectureActionItem[];
  checkQuestions: LectureQuestion[];
  rawExcerpt: string;
  studentNameMentions?: StudentNameMention[];
  classifiedMoments?: VideoClassifiedMoment[];
  tipsAndWarnings?: string[];
  fullTranscript?: string;
  createdAt: string;
}

export interface ModuleTopicBreakdown {
  topic: string;
  plainEnglish: string;
  keyTakeaway: string;
  exampleOrCode: string;
}

export interface ModuleGuide {
  id: string;
  courseCode: string;
  moduleTopic: string;
  keywords: string[];
  title: string;
  fileName: string;
  overview: string;
  learningObjectives: string[];
  topicBreakdowns: ModuleTopicBreakdown[];
  difficultyNote: string;
  extractedTextPreview: string;
  createdAt: string;
}

export type PdfAnnotationKind = 'highlight' | 'sticky_note';
export type PdfAnnotationColor = 'amber' | 'emerald' | 'sky' | 'rose';
export type PdfAnnotationSurface = 'pdf_page' | 'document_text';

export interface PdfHighlightRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ModuleAnnotation {
  id: string;
  moduleId: string;
  kind: PdfAnnotationKind;
  color: PdfAnnotationColor;
  pageNumber: number;
  selectedText: string;
  noteText: string;
  targetSurface: PdfAnnotationSurface;
  anchorX: number;
  anchorY: number;
  rects: PdfHighlightRect[];
  sectionKey: string;
  startOffset: number;
  endOffset: number;
  createdAt: string;
}

export interface SprintStep {
  order: number;
  taskId?: string;
  title: string;
  courseCode: string;
  durationMinutes: number;
  reason: string;
  strategyTip: string;
  completed: boolean;
}

export interface CatchUpSprint {
  id: string;
  generatedAt: string;
  hoursAvailable: number;
  focusMessage: string;
  steps: SprintStep[];
}

export interface LinkedMaterialRef {
  kind: 'lecture' | 'module' | 'task' | 'email';
  targetId: string;
  label: string;
}

export interface CourseProgressSummary {
  courseCode: string;
  courseTitle: string;
  statusLabel: 'On Track' | 'Catching Up' | 'Needs Focus';
  completedCount: number;
  openCount: number;
  behindAreas: string[];
}

export interface PrioritizedCatchUpTopic {
  priorityRank: number;
  urgency: 'Critical' | 'High' | 'Medium';
  courseCode: string;
  topic: string;
  whyBehind: string;
  recommendedAction: string;
  estimatedMinutes: number;
  linkedMaterials: LinkedMaterialRef[];
}

export interface ProgressReport {
  id: string;
  createdAt: string;
  overallStatusSummary: string;
  analyzedEmailCount: number;
  courseProgress: CourseProgressSummary[];
  prioritizedTopics: PrioritizedCatchUpTopic[];
}

export type TutorMode = 'qa' | 'socratic';

export type SocraticEvaluationStatus = 'question' | 'retry' | 'mastered';

export interface TutorCitation {
  kind: 'lecture' | 'module' | 'email';
  id: string;
  title: string;
  courseCode: string;
}

export interface TutorWebSource {
  uri: string;
  title: string;
}

export interface TutorMessage {
  role: 'user' | 'assistant';
  text: string;
  citations?: TutorCitation[];
  webSources?: TutorWebSource[];
  modelUsed?: string;
  evaluationStatus?: SocraticEvaluationStatus;
  conceptFocus?: string;
  hintText?: string;
}

export interface TutorThread {
  id: string;
  mode: TutorMode;
  focusCourse: string;
  masteredConcepts: string[];
  title: string;
  messages: TutorMessage[];
  createdAt: string;
}

export type QuizDifficulty = 'Review' | 'Standard' | 'Challenge';
export type QuizQuestionType = 'mcq' | 'short';

export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  prompt: string;
  options?: string[];
  correctOptionIndex?: number;
  modelAnswer: string;
  explanation: string;
  conceptFocus: string;
  courseCode: string;
  sourceTitle: string;
}

export interface QuizAnswerRecord {
  questionId: string;
  selectedOptionIndex?: number;
  textResponse?: string;
  isCorrect: boolean;
  status: 'correct' | 'partial' | 'incorrect';
  feedback: string;
  attempts: number;
}

export interface InteractiveQuiz {
  id: string;
  title: string;
  courseCode: string;
  topicFocus: string;
  difficulty: QuizDifficulty;
  questions: QuizQuestion[];
  answers: QuizAnswerRecord[];
  score: number;
  totalQuestions: number;
  completed: boolean;
  createdAt: string;
}

export interface EmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  bodyText: string;
}

export interface ExtractedEmailAction {
  title: string;
  type: ClassworkType;
  courseCode: string;
  dueDate: string;
  estimatedMinutes: number;
  notes: string;
  addedToTracker?: boolean;
}

export interface ExtractedEmailWork {
  summary: string;
  urgency: 'High' | 'Medium' | 'Low';
  zoomLinks: string[];
  actionItems: ExtractedEmailAction[];
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  start: string;
  end: string;
  htmlLink?: string;
  isAllDay?: boolean;
}

export interface GoogleDocSummary {
  id: string;
  name: string;
  modifiedTime: string;
  webViewLink?: string;
}

export interface GoogleDocContent {
  documentId: string;
  title: string;
  plainText: string;
  revisionId?: string;
  webViewLink?: string;
}

export type SmartNoteCardType = 'code' | 'checklist' | 'note' | 'flashcard' | 'template';
export type SmartNoteColorTag = 'slate' | 'blue' | 'amber' | 'emerald' | 'rose';

export interface SmartNoteCodeSettings {
  theme: 'dark' | 'light';
  showLineNumbers: boolean;
  wordWrap: boolean;
  fontSize: 'sm' | 'md' | 'lg';
}

export interface SmartNoteChecklistItem {
  text: string;
  done: boolean;
}

export const TAXONOMY_FOLDERS = [
  'Work',
  'School',
  'Code',
  'Images',
  'Receipts',
  'Passwords',
  'Links',
  'Contacts',
  'Addresses',
  'Meeting Notes',
  'Screenshots',
  'AI Chat',
] as const;

export type TaxonomyFolder = (typeof TAXONOMY_FOLDERS)[number];

export interface SmartNoteCard {
  id: string;
  courseCode: string;
  title: string;
  cardType: SmartNoteCardType;
  colorTag: SmartNoteColorTag;
  pinned: boolean;
  content: string;
  codeLanguage: string;
  codeSettings: SmartNoteCodeSettings;
  checklistItems: SmartNoteChecklistItem[];
  keywords: string[];
  reminderAt: string;
  sourceLabel: string;
  emailSubject?: string;
  flashcardHint?: string;
  taxonomyFolder?: TaxonomyFolder;
  createdAt: string;
}

export type SmartActionIntent =
  | 'date_reminder'
  | 'email_letter'
  | 'definition_flashcard'
  | 'code_snippet'
  | 'checklist_tasks'
  | 'study_note';

export interface SmartClipActionOption {
  actionId:
    | 'set_reminder'
    | 'add_classwork'
    | 'open_calendar'
    | 'send_email'
    | 'save_template'
    | 'save_flashcard'
    | 'practice_coach'
    | 'save_code'
    | 'save_checklist'
    | 'save_note';
  label: string;
  description: string;
}

export interface SmartClipAnalysis {
  handoffId?: string;
  extractedText: string;
  intent: SmartActionIntent;
  intentSummary: string;
  detectedDateIso: string;
  reminderTitle: string;
  emailSubject: string;
  emailTo: string;
  emailBody: string;
  flashcardFront: string;
  flashcardBack: string;
  flashcardHint: string;
  smartCard: Omit<SmartNoteCard, 'id' | 'createdAt'>;
  recommendedActions: SmartClipActionOption[];
}

export interface PodcastTurn {
  speaker: 'Alex' | 'Sam';
  line: string;
}

export interface MindMapLeaf {
  label: string;
  detail: string;
}

export interface MindMapBranch {
  title: string;
  summary: string;
  courseCode: string;
  children: MindMapLeaf[];
}

export interface MindMapData {
  rootTitle: string;
  rootSummary: string;
  branches: MindMapBranch[];
}

export interface StudioFlashcard {
  id: string;
  front: string;
  back: string;
  hint: string;
  courseCode: string;
}

export interface NotebookStudioBundle {
  briefingTitle: string;
  briefingSummary: string;
  podcastDialogue: PodcastTurn[];
  mindMap: MindMapData;
  flashcards: StudioFlashcard[];
}

export type MeetingPlatform = 'Google Meet' | 'Zoom' | 'Microsoft Teams' | 'Webex';
export type MeetingSttProvider = 'Whisper V3' | 'Google Speech' | 'Deepgram';

export interface MeetingCaptionEntry {
  id: string;
  timestamp: string;
  speaker: string;
  text: string;
  isDecision?: boolean;
  isActionItem?: boolean;
}

export interface MeetingSlideCapture {
  id: string;
  timestamp: string;
  title: string;
  caption: string;
  autoTriggered: boolean;
  /** Session-only data URL preview (never written to Firestore to keep docs well under 1MB) */
  dataUrl?: string;
  /** Vision-extracted text, code, and plain-English explanation */
  extractedText?: string;
  extractedCode?: string;
  codeLanguage?: string;
  plainEnglishExplanation?: string;
  analyzing?: boolean;
}

export interface MeetingTeacherChatEntry {
  id: string;
  timestamp: string;
  sender: string;
  text: string;
  isTeacher: boolean;
  extractedCode?: string;
  codeLanguage?: string;
  summaryNote?: string;
  savedToNotes?: boolean;
}

export interface MeetingConceptCard {
  term: string;
  plainEnglish: string;
  analogy: string;
  codeOrFormula?: string;
}

export interface MeetingQaPair {
  question: string;
  answer: string;
}

export interface MeetingStudyPoster {
  headline: string;
  tagline: string;
  courseLabel: string;
  bigIdea: string;
  pillars: Array<{
    title: string;
    summary: string;
    keyFormulaOrCode?: string;
  }>;
  memoryHooks: Array<{
    term: string;
    hook: string;
  }>;
  workedExample: {
    title: string;
    steps: string[];
    codeOrMath?: string;
  };
  homeworkSpotlight: string[];
}

export interface MeetingMasteryQuestion {
  id: string;
  concept: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  hint: string;
  plainEnglishExplanation: string;
  codeOrMath?: string;
}

export interface MeetingActionItem {
  id: string;
  text: string;
  assignee: string;
  dueDate: string;
  completed: boolean;
  syncedToTasks?: boolean;
  syncedToJira?: boolean;
}

export interface MeetingRecord {
  id: string;
  title: string;
  courseCode?: string;
  teacherName?: string;
  platform: MeetingPlatform;
  meetingLink: string;
  meetingIdCode: string;
  sttProvider: MeetingSttProvider;
  diarizationEnabled: boolean;
  autoSlideCapture: boolean;
  e2eeVerified: boolean;
  durationSeconds: number;
  executiveOverview: string;
  keyDecisions: string[];
  openQuestions: string[];
  actionItems: MeetingActionItem[];
  slidePreviews: Omit<MeetingSlideCapture, 'dataUrl' | 'analyzing'>[];
  transcriptExcerpt: string;
  keyConcepts?: MeetingConceptCard[];
  classQa?: MeetingQaPair[];
  teacherChatNotes?: Array<{
    sender: string;
    timestamp: string;
    text: string;
    extractedCode?: string;
    codeLanguage?: string;
  }>;
  mindMap?: MindMapData;
  studyPoster?: MeetingStudyPoster;
  flashcards?: StudioFlashcard[];
  taxonomyFolder: TaxonomyFolder;
  createdAt: string;
}

export interface SmartActionClassification {
  taxonomyFolder: TaxonomyFolder;
  confidence: number;
  summary: string;
  containsSensitiveSecret: boolean;
  extractedEntities: Array<{ label: string; value: string }>;
  suggestedActions: Array<{
    id:
      | 'save_to_folder'
      | 'add_classwork_task'
      | 'copy_markdown'
      | 'copy_vcard'
      | 'open_link'
      | 'open_map'
      | 'read_aloud';
    label: string;
    description: string;
  }>;
  smartCard: Omit<SmartNoteCard, 'id' | 'createdAt'>;
}

export type DigitalTwinPartShape =
  | 'core_cube'
  | 'layered_slab'
  | 'cylinder_node'
  | 'sphere_hub'
  | 'torus_ring'
  | 'prism_tower'
  | 'capsule_module'
  | 'hex_shield'
  | 'organ_chamber'
  | 'muscle_bundle'
  | 'heart_chamber'
  | 'aorta_arch'
  | 'cranium_skull'
  | 'ribcage_thorax'
  | 'spine_vertebrae'
  | 'pelvis_bone'
  | 'long_bone_femur'
  | 'lung_lobe'
  | 'brain_cortex'
  | 'digestive_organ'
  | 'kidney_bean'
  | 'muscle_striated';

export interface DigitalTwinPart {
  id: string;
  name: string;
  role: string;
  layer: string;
  shape: DigitalTwinPartShape;
  colorHex: string;
  accentHex?: string;
  position: [number, number, number];
  explodedOffset: [number, number, number];
  scale: [number, number, number];
  plainEnglishExplanation: string;
  realWorldAnalogy: string;
  formulaOrCode?: string;
  keyFacts: string[];
}

export interface DigitalTwinConnection {
  fromPartId: string;
  toPartId: string;
  label: string;
  colorHex?: string;
}

export interface DigitalTwinBlueprint {
  title: string;
  subtitle: string;
  domainTag: string;
  systemOverview: string;
  assemblyTip: string;
  parts: DigitalTwinPart[];
  connections: DigitalTwinConnection[];
  iterationNote?: string;
  modelPresetId?: string;
}

export interface VisualDiagramNode {
  id: string;
  label: string;
  sublabel: string;
  stage: number;
  accentHex: string;
}

export interface VisualDiagramEdge {
  fromId: string;
  toId: string;
  label: string;
}

export interface VisualDiagramBlueprint {
  headline: string;
  caption: string;
  nodes: VisualDiagramNode[];
  edges: VisualDiagramEdge[];
}

export interface CodeWalkthroughLine {
  lineNumber: number;
  code: string;
  comment: string;
  conceptTag?: string;
}

export interface CodeLineWalkthrough {
  language: 'html' | 'css' | 'javascript' | 'python' | 'sql' | 'other';
  title: string;
  summary: string;
  runnableHtml?: string;
  lines: CodeWalkthroughLine[];
}

export interface UniversalVisualizationPack {
  title: string;
  courseCode: string;
  sourceLabel: string;
  sourceSummary: string;
  domainKind?: 'general' | 'code' | 'anatomy';
  codeWalkthrough?: CodeLineWalkthrough | null;
  twin3d: DigitalTwinBlueprint;
  poster: MeetingStudyPoster;
  diagram: VisualDiagramBlueprint;
  mindMap: MindMapData;
}

export type StudyGuideStrategyId =
  | 'cornell'
  | 'feynman_visual'
  | 'comparison_matrix'
  | 'step_playbook'
  | 'concept_hierarchy';

export type SrsRating = 'again' | 'hard' | 'good' | 'easy';

export interface StudyGuideSection {
  heading: string;
  cueOrKey: string;
  content: string;
  exampleOrFormula?: string;
}

export interface StudyGuideComparisonRow {
  item: string;
  keyTrait: string;
  whenToUse: string;
}

export interface OptimalStudyGuide {
  bestStrategy: StudyGuideStrategyId;
  strategyLabel: string;
  whyBestForTopic: string;
  estimatedStudyMinutes: number;
  quickSummary: string;
  sections: StudyGuideSection[];
  comparisonTable?: StudyGuideComparisonRow[];
  commonMistakes: string[];
  memoryShortcuts: string[];
}

export interface SpacedRepetitionCard {
  id: string;
  term: string;
  definition: string;
  hint: string;
  exampleOrFormula?: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  nextReviewAt: string;
  lastRating?: SrsRating;
}

export interface StudySetPracticeQuestion {
  id: string;
  kind: 'mcq' | 'true_false' | 'written';
  prompt: string;
  options?: string[];
  correctIndex?: number;
  correctBoolean?: boolean;
  expectedAnswer: string;
  explanation: string;
}

export type StudySetSourceType =
  | 'Live Dictation'
  | 'Recorded Audio'
  | 'Handwritten / File'
  | 'Typed Notes'
  | 'StudyTrack Library';

export interface StudySetRecord {
  id: string;
  title: string;
  courseCode: string;
  sourceType: StudySetSourceType;
  sourceExcerpt: string;
  optimalGuide: OptimalStudyGuide;
  cards: SpacedRepetitionCard[];
  practiceTest: StudySetPracticeQuestion[];
  bestMatchSeconds?: number;
  createdAt: string;
}

export type LearnerStyle = 'auditory' | 'visual' | 'hands_on' | 'reading';

export type AudioLessonPersona = 'gossip' | 'mc' | 'sports' | 'storyteller' | 'mentor';

export type AudioLessonVoice = 'Kore' | 'Puck' | 'Aoede' | 'Charon' | 'Fenrir' | 'Zephyr';

export interface RecommendedResourceLink {
  title: string;
  url: string;
  category: string;
}

export interface AudioLessonTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  spokenScript?: string;
  personaUsed?: AudioLessonPersona;
  createdAt: string;
  suggestedLinks?: RecommendedResourceLink[];
}

export interface VoiceLessonSession {
  id: string;
  title: string;
  courseCode: string;
  topic: string;
  persona: AudioLessonPersona;
  learnerStyle: LearnerStyle;
  voiceName: AudioLessonVoice;
  playbackSpeed: number;
  lastSummary: string;
  turns: AudioLessonTurn[];
  createdAt: string;
}

export type DevResourceCategory =
  | 'Web Basics (HTML/CSS/JS)'
  | 'React, Vite & Angular'
  | 'Node, Backend & SQL'
  | 'Python, AI & Statistics'
  | 'UI & Animation Inspiration'
  | 'GitHub Repos & Playgrounds'
  | 'Entry-Level Software Guides';

export interface DevResourceItem {
  id: string;
  title: string;
  url: string;
  category: DevResourceCategory;
  description: string;
  tags: string[];
  learnerFit: LearnerStyle[];
  level: 'Beginner' | 'Intermediate' | 'All Levels';
  howToUseSteps?: string[];
  isBuiltIn?: boolean;
  createdAt?: string;
}

export type GamificationCategory =
  | 'tutor'
  | 'library'
  | 'meetings'
  | 'streak'
  | 'mastery'
  | 'accessibility';

export type BadgeTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum';

export type GamificationActivitySource =
  | 'tutor'
  | 'library'
  | 'meetings'
  | 'roadmap'
  | 'accessibility';

export interface UnlockedBadgeRecord {
  id: string;
  unlockedAt: string;
}

export interface GamificationEventRecord {
  id: string;
  source: GamificationActivitySource;
  label: string;
  xpEarned: number;
  dateIso: string;
}

export interface GamificationProfile {
  id: string;
  currentStreakDays: number;
  longestStreakDays: number;
  lastStudyDate: string;
  activeDates: string[];
  streakFreezes?: number;
  freezeDates?: string[];
  totalXp: number;
  tutorActionsCount: number;
  libraryActionsCount: number;
  meetingActionsCount: number;
  roadmapActionsCount: number;
  accessibilityActionsCount: number;
  unlockedBadges: UnlockedBadgeRecord[];
  recentEvents: GamificationEventRecord[];
  createdAt: string;
}

export interface BadgeDefinition {
  id: string;
  title: string;
  category: GamificationCategory;
  tier: BadgeTier;
  description: string;
  criteriaText: string;
  iconKey:
    | 'flame'
    | 'brain'
    | 'quiz'
    | 'cards'
    | 'audio'
    | 'book'
    | 'highlighter'
    | 'code'
    | 'video'
    | 'map'
    | 'kanji'
    | 'shield'
    | 'trophy'
    | 'accessibility';
  targetValue: number;
  evaluateProgress: (ctx: {
    profile: GamificationProfile | null;
    tutorTotal: number;
    quizzesCompleted: number;
    highScoreQuizzes: number;
    studySetsCount: number;
    dueReviewedCards: number;
    audioSessionsCount: number;
    libraryTotal: number;
    annotationsCount: number;
    savedDevResourcesCount: number;
    meetingsCount: number;
    completedRoadmapStages: number;
    roadmapsCount: number;
    streakDays: number;
  }) => number;
}

export type PedagogyTechniqueId =
  | 'kaizen'
  | 'kumon_scaffolding'
  | 'radical_chunking'
  | 'bansho_visual'
  | 'hansei_cuotiben'
  | 'spaced_repetition';

export interface RoadmapVerifiedResource {
  title: string;
  url: string;
  domain: string;
  category: DevResourceCategory;
  whyRecommended: string;
  learnerFit: LearnerStyle[];
}

export interface RoadmapStage {
  stageNumber: number;
  title: string;
  focusOutcome: string;
  japaneseChineseMethod: PedagogyTechniqueId;
  methodTitle: string;
  methodExplanation: string;
  banshoVisualModel: string;
  auditoryScript: string;
  kaizenMicroStep: string;
  kumonDrill: string;
  radicalDecomposition: string;
  activeRecallQuestions: string[];
  errorReflectionPrompt: string;
  spacedReviewDays: number[];
  estimatedMinutes: number;
  completed: boolean;
  reflectionNote?: string;
}

export interface RoadmapFlashcardSeed {
  term: string;
  definition: string;
  hint: string;
  exampleOrFormula?: string;
}

export interface StudyRoadmap {
  id: string;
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
  starterCards: RoadmapFlashcardSeed[];
  resourcesAddedCount: number;
  createdAt: string;
}

export type StudyShortKind =
  | 'concept_hook'
  | 'quiz_challenge'
  | 'flashcard_flip'
  | 'code_output'
  | 'fix_bug'
  | 'audio_story'
  | 'roadmap_step';

export type StudyShortVibe =
  | 'hype_mc'
  | 'juicy_gossip'
  | 'sports_cast'
  | 'rapid_exam'
  | 'visual_story';

export type FixBugLanguage = 'python' | 'javascript' | 'sql' | 'react';

export type StudyShortMediaKind = 'none' | 'video_clip' | 'audio_clip' | 'image_slide';

export type StudyShortSourceFormat =
  | 'topic'
  | 'video_clip'
  | 'audio_clip'
  | 'flashcards'
  | 'screenshot'
  | 'document'
  | 'workspace';

export interface StudyShortItem {
  id: string;
  kind: StudyShortKind;
  courseCode: string;
  topic: string;
  hookLine: string;
  headline: string;
  body: string;
  spokenScript: string;
  takeaway: string;
  codeOrFormula?: string;
  buggyCode?: string;
  fixedHint?: string;
  expectedCheck?: string;
  codeLanguage?: FixBugLanguage;
  options?: string[];
  correctIndex?: number;
  cardFront?: string;
  cardBack?: string;
  cardHint?: string;
  sourceLabel: string;
  visualTheme: 'obsidian' | 'cobalt' | 'emerald' | 'crimson' | 'amber' | 'violet';
  durationSec: number;
  isAiGenerated?: boolean;
  mediaKind?: StudyShortMediaKind;
  sourceFormat?: StudyShortSourceFormat;
  videoSessionId?: string;
  clipStartSec?: number;
  clipEndSec?: number;
  mediaUrl?: string;
  posterFrameUrl?: string;
  createdAt?: string;
}

export interface UserStudyPreferences {
  shortsVibe: StudyShortVibe;
  shortsAutoSpeak: boolean;
  shortsAutoAdvance: boolean;
  shortsFilterKind: string;
  shortsCourseCode: string;
  shortsLikedIds: string[];
  shortsSavedIds: string[];
  quizMasteryUntil100: boolean;
  colorMode: 'light' | 'dark';
  themePresetId: string;
  fontTheme: string;
  textScale: number;
  speechRate: number;
  dyslexiaFriendly: boolean;
  highContrast: boolean;
  simplifiedFocusMode: boolean;
  reducedMotion: boolean;
  powerToolsEnabled?: boolean;
  firstWinCompleted?: boolean;
  preferredLearningVibe?: LearnerStyle;
  updatedAt?: string;
}

export type MistakeSourceMode = 'quiz' | 'shorts' | 'boss_rush' | 'coach';

export interface MistakeVaultItem {
  id: string;
  courseCode: string;
  topic: string;
  prompt: string;
  userWrongAnswer: string;
  correctAnswer: string;
  reflectionNote: string;
  sourceMode: MistakeSourceMode;
  mistakeCount: number;
  mastered: boolean;
  nextReviewAt: string;
  createdAt: string;
}

export type SharedChallengeMode = 'duel_quiz' | 'shared_deck';

export interface SharedChallengeQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface SharedChallengeCard {
  term: string;
  definition: string;
  hint: string;
}

export interface SharedChallenge {
  id: string;
  creatorId: string;
  creatorName: string;
  title: string;
  courseCode: string;
  mode: SharedChallengeMode;
  questions: SharedChallengeQuestion[];
  cards: SharedChallengeCard[];
  createdAt: string;
}

export interface SharedChallengeEntry {
  id: string;
  challengeId: string;
  uid: string;
  displayName: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  accuracyPct: number;
  bestCombo: number;
  elapsedSeconds: number;
  createdAt: string;
}

export type LearningBundleDomain =
  | 'medical_anatomy'
  | 'code_cs'
  | 'math_ai'
  | 'science_chem'
  | 'business_law'
  | 'general';

export type LearningBundleMode =
  | '3d'
  | 'audio'
  | 'mindmap'
  | 'shorts'
  | 'flashcards'
  | 'code'
  | 'quiz'
  | 'notes';

export interface IngestedLearningBundle {
  bundleId: string;
  courseCode: string;
  sourceLabel: string;
  createdAt: string;
  title: string;
  domain: LearningBundleDomain;
  plainSummary: string;
  audioLessonScript: string;
  threeDPrompt: string;
  codeSnippetTitle: string;
  codeSnippetHtml: string;
  keyConcepts: Array<{
    term: string;
    plainExplanation: string;
    whyItMatters: string;
  }>;
  mindMapNodes: Array<{
    id: string;
    label: string;
    relation: string;
  }>;
  flashcards: Array<{
    front: string;
    back: string;
    hint: string;
  }>;
  quizQuestions: Array<{
    prompt: string;
    options: string[];
    correctOptionIndex: number;
    explanation: string;
  }>;
  shortHooks: Array<{
    hook: string;
    body: string;
    takeaway: string;
  }>;
  recommendedStartingMode: LearningBundleMode;
}

export type AdaptiveDnaModality =
  | 'visual_3d'
  | 'audio_story'
  | 'shorts_feed'
  | 'flashcards'
  | 'socratic_ai'
  | 'code_lab'
  | 'sim_labs'
  | 'teach_ai';

export interface AdaptiveDnaModalityStats {
  attempts: number;
  wins: number;
  masteryScore: number; // 0..100
  lastUsedAt: string;
}

export interface AdaptiveDnaProfile {
  id: string;
  preferredStyle: LearnerStyle;
  strongestModality: AdaptiveDnaModality;
  modalities: Record<AdaptiveDnaModality, AdaptiveDnaModalityStats>;
  recentSignals: Array<{
    modality: AdaptiveDnaModality;
    topic: string;
    correct: boolean;
    deltaPct: number;
    timestamp: string;
  }>;
  updatedAt: string;
}

export interface KnowledgeMapNode {
  id: string;
  label: string;
  courseCode: string;
  cluster: string;
  masteryPct: number;
  summary: string;
  recommendedTool: '3d' | 'sim_lab' | 'code' | 'quiz' | 'teach_ai' | 'audio';
}

export interface KnowledgeMapEdge {
  fromId: string;
  toId: string;
  relationship: string;
  whyItConnects: string;
}

export interface UniversalKnowledgeMap {
  id: string;
  mapTitle: string;
  synthesisInsight: string;
  nodes: KnowledgeMapNode[];
  edges: KnowledgeMapEdge[];
  createdAt: string;
}

export interface EmergencyExamBlock {
  step: number;
  title: string;
  minutes: number;
  priority: 'Critical' | 'High Yield' | 'Verify';
  focusReason: string;
  actionMode: 'quiz' | 'flashcards' | 'teach_ai' | 'audio' | 'sim_lab' | 'code';
  completed?: boolean;
}

export interface EmergencyExamPlan {
  id: string;
  courseCode: string;
  examTitle: string;
  hoursRemaining: number;
  strategyHeadline: string;
  triageSummary: string;
  blocks: EmergencyExamBlock[];
  cheatSheetPoints: string[];
  survivalQuestions: Array<{
    prompt: string;
    options: string[];
    correctOptionIndex: number;
    whyItShowsUpOnExams: string;
  }>;
  createdAt: string;
}

export type MarketplaceItemKind =
  | 'study_deck'
  | 'quiz'
  | 'exam'
  | 'model_3d'
  | 'theme'
  | 'template'
  | 'simulation'
  | 'roadmap';

export interface MarketplaceItem {
  id: string;
  creatorId: string;
  creatorName: string;
  title: string;
  description: string;
  kind: MarketplaceItemKind;
  courseCode: string;
  tags: string[];
  payloadJson: string;
  likesCount: number;
  importsCount: number;
  published: boolean;
  isBuiltIn?: boolean;
  createdAt: string;
}

export type KnowledgeTrustTier =
  | 'verified_gov'
  | 'verified_edu_org'
  | 'verified_peer_reviewed'
  | 'verified_book'
  | 'unverified_web_media';

export interface ExternalKnowledgeResult {
  id: string;
  title: string;
  url: string;
  domain: string;
  sourceDatabase:
    | 'PubMed / NCBI'
    | 'MedlinePlus (.gov)'
    | 'OpenAlex Books & Journals'
    | 'Gov Scholarships (.gov)'
    | 'Accredited Medical / .org'
    | 'Free University Course'
    | 'Big Tech Free Academy'
    | 'General Web / Media';
  verified: boolean;
  trustTier: KnowledgeTrustTier;
  category:
    | 'clinical_database'
    | 'scholarship_grant'
    | 'textbook_research'
    | 'web_media';
  subjectArea?: string;
  authorsOrAgency: string;
  publishedYear?: string;
  summary: string;
  citationNote: string;
}

export interface CommunityQuestion {
  id: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  courseCode: string;
  tags: string[];
  sourceUrl?: string;
  sourceVerified?: boolean;
  answersCount: number;
  upvotes: number;
  upvotedBy: string[];
  acceptedAnswerId?: string;
  createdAt: string;
}

export interface CommunityAnswer {
  id: string;
  questionId: string;
  authorId: string;
  authorName: string;
  body: string;
  citationUrl?: string;
  citationVerified?: boolean;
  upvotes: number;
  upvotedBy: string[];
  isAccepted: boolean;
  createdAt: string;
}

export interface StudyBuddyContact {
  id: string;
  buddyName: string;
  buddyHandle: string;
  courseFocus: string;
  invitesSent: number;
  lastDuelRoomId: string;
  createdAt: string;
}





