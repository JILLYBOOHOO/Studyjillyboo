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

export interface TutorMessage {
  role: 'user' | 'assistant';
  text: string;
  citations?: TutorCitation[];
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
  | 'hex_shield';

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

export interface UniversalVisualizationPack {
  title: string;
  courseCode: string;
  sourceLabel: string;
  sourceSummary: string;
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




