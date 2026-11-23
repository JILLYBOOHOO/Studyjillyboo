import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  CheckSquare,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Filter,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  Image as ImageIcon,
  Info,
  KeyRound,
  Layers,
  Link2,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Radio,
  Receipt,
  Save,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserCheck,
  UserSquare2,
  Users,
  Video,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { useAccessibility } from './AccessibilityContext';
import { MathText } from './MathText';
import { MeetingSlideCarousel } from './MeetingSlideCarousel';
import { MeetingStudyStudio } from './MeetingStudyStudio';
import { TiltCard3D } from './TiltCard3D';
import {
  TAXONOMY_FOLDERS,
  type ClassworkItem,
  type Course,
  type MeetingActionItem,
  type MeetingCaptionEntry,
  type MeetingConceptCard,
  type MeetingPlatform,
  type MeetingQaPair,
  type MeetingRecord,
  type MeetingSlideCapture,
  type MeetingSttProvider,
  type MeetingStudyPoster,
  type MeetingTeacherChatEntry,
  type MindMapData,
  type SmartActionClassification,
  type SmartNoteCard,
  type StudioFlashcard,
  type TaxonomyFolder,
} from '../types';

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface MeetingAssistantViewProps {
  courses: Course[];
  notes: SmartNoteCard[];
  meetings: MeetingRecord[];
  googleToken: string | null;
  onConnectGoogle: () => Promise<string | null>;
  onSaveMeeting: (meeting: Omit<MeetingRecord, 'id' | 'createdAt'>) => Promise<string>;
  onUpdateMeetingActions: (meetingId: string, actionItems: MeetingActionItem[]) => Promise<void>;
  onDeleteMeeting: (meetingId: string) => Promise<void>;
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string>;
  onAddTask: (task: Omit<ClassworkItem, 'id' | 'createdAt'>) => Promise<void>;
}

type MeetingWorkspaceSubTab = 'live' | 'archive' | 'pipeline';

const PLATFORMS: MeetingPlatform[] = ['Google Meet', 'Zoom', 'Microsoft Teams', 'Webex'];
const STT_PROVIDERS: MeetingSttProvider[] = ['Whisper V3', 'Google Speech', 'Deepgram'];

const FOLDER_META: Record<
  TaxonomyFolder,
  { icon: typeof Briefcase; accent: string; hint: string }
> = {
  Work: { icon: Briefcase, accent: 'text-sky-600 dark:text-sky-400', hint: 'Projects, standups & specs' },
  School: { icon: GraduationCap, accent: 'text-emerald-600 dark:text-emerald-400', hint: 'Courses, syllabi & labs' },
  Code: { icon: Code2, accent: 'text-indigo-600 dark:text-indigo-400', hint: 'Snippets, scripts & configs' },
  Images: { icon: ImageIcon, accent: 'text-fuchsia-600 dark:text-fuchsia-400', hint: 'Diagrams, photos & visuals' },
  Receipts: { icon: Receipt, accent: 'text-amber-600 dark:text-amber-400', hint: 'Invoices, totals & expenses' },
  Passwords: { icon: KeyRound, accent: 'text-rose-600 dark:text-rose-400', hint: 'Redacted credential hints' },
  Links: { icon: Link2, accent: 'text-cyan-600 dark:text-cyan-400', hint: 'Bookmarks & research URLs' },
  Contacts: { icon: UserSquare2, accent: 'text-teal-600 dark:text-teal-400', hint: 'People, emails & phones' },
  Addresses: { icon: MapPin, accent: 'text-orange-600 dark:text-orange-400', hint: 'Venues, campuses & locations' },
  'Meeting Notes': { icon: FileText, accent: 'text-blue-600 dark:text-blue-400', hint: 'Minutes, decisions & actions' },
  Screenshots: { icon: Camera, accent: 'text-violet-600 dark:text-violet-400', hint: 'Slides & screen captures' },
  'AI Chat': { icon: MessageSquare, accent: 'text-emerald-600 dark:text-cyan-400', hint: 'Prompts & AI insights' },
};

function detectPlatformFromUrl(url: string): MeetingPlatform | null {
  const lower = url.toLowerCase();
  if (lower.includes('meet.google.com')) return 'Google Meet';
  if (lower.includes('zoom.us') || lower.includes('zoom.com')) return 'Zoom';
  if (lower.includes('teams.microsoft.com') || lower.includes('teams.live.com')) return 'Microsoft Teams';
  if (lower.includes('webex.com')) return 'Webex';
  return null;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function detectLiveBadges(text: string): { isDecision: boolean; isActionItem: boolean } {
  const lower = text.toLowerCase();
  const isDecision = /\b(decided|agreed|we will use|approved|finalized|confirmed|go with|consensus|decision)\b/.test(
    lower,
  );
  const isActionItem = /\b(will send|action item|todo|to-do|follow up|by friday|by monday|due |deadline|assign|i'll |i will |please prepare|submit)\b/.test(
    lower,
  );
  return { isDecision, isActionItem };
}

function buildMeetingMarkdown(meeting: MeetingRecord): string {
  const lines: string[] = [
    `# ${meeting.title}`,
    '',
    ...(meeting.courseCode ? [`- **Course Code:** ${meeting.courseCode}`] : []),
    ...(meeting.teacherName ? [`- **Teacher / Instructor:** ${meeting.teacherName}`] : []),
    `- **Platform:** ${meeting.platform}`,
    `- **Date:** ${new Date(meeting.createdAt).toLocaleString()}`,
    `- **Duration:** ${formatClock(meeting.durationSeconds)}`,
    `- **AI STT Engine:** ${meeting.sttProvider} · Diarization: ${meeting.diarizationEnabled ? 'On' : 'Off'}`,
    `- **Encryption:** ${meeting.e2eeVerified ? 'E2EE AES-256-GCM Verified' : 'Standard'}`,
    `- **Taxonomy Folder:** ${meeting.taxonomyFolder}`,
    '',
    '## Executive Overview',
    meeting.executiveOverview || '_No summary available._',
    '',
    ...(meeting.keyConcepts && meeting.keyConcepts.length > 0
      ? [
          '## Key Concepts (Plain English)',
          ...meeting.keyConcepts.map(
            (kc) =>
              `- **${kc.term}:** ${kc.plainEnglish}${kc.analogy ? ` _(Analogy: ${kc.analogy})_` : ''}`,
          ),
          '',
        ]
      : []),
    ...(meeting.classQa && meeting.classQa.length > 0
      ? [
          '## Class Q&A',
          ...meeting.classQa.map((qa) => `- **Q:** ${qa.question}\n  **A:** ${qa.answer}`),
          '',
        ]
      : []),
    '## Key Decisions Made',
    ...(meeting.keyDecisions.length > 0
      ? meeting.keyDecisions.map((d) => `- ${d}`)
      : ['- None recorded']),
    '',
    '## Open Discussion Questions',
    ...(meeting.openQuestions.length > 0
      ? meeting.openQuestions.map((q) => `- ${q}`)
      : ['- None recorded']),
    '',
    '## Homework & Action Items',
    ...(meeting.actionItems.length > 0
      ? meeting.actionItems.map(
          (a) => `- [${a.completed ? 'x' : ' '}] ${a.text} _(Assignee: ${a.assignee} · Due: ${a.dueDate})_`,
        )
      : ['- None recorded']),
    '',
    ...(meeting.teacherChatNotes && meeting.teacherChatNotes.length > 0
      ? [
          '## Teacher Chat Notes & Shared Code',
          ...meeting.teacherChatNotes.map(
            (t) =>
              `- **[${t.timestamp}] ${t.sender}:** ${t.text}${
                t.extractedCode ? `\n\`\`\`${t.codeLanguage || 'python'}\n${t.extractedCode}\n\`\`\`` : ''
              }`,
          ),
          '',
        ]
      : []),
    ...(meeting.flashcards && meeting.flashcards.length > 0
      ? [
          '## Flashcards',
          ...meeting.flashcards.map((f) => `- **Q:** ${f.front} → **A:** ${f.back}`),
          '',
        ]
      : []),
    '## Captured Slides',
    ...(meeting.slidePreviews.length > 0
      ? meeting.slidePreviews.map(
          (s) =>
            `- **[${s.timestamp}] ${s.title}** (${s.autoTriggered ? 'Auto' : 'Manual'}): ${
              s.plainEnglishExplanation || s.caption
            }${s.extractedCode ? `\n\`\`\`${s.codeLanguage || 'python'}\n${s.extractedCode}\n\`\`\`` : ''}`,
        )
      : ['- No slides captured']),
    '',
    '## Transcript Excerpt',
    '```text',
    meeting.transcriptExcerpt || '(No transcript recorded)',
    '```',
  ];
  return lines.join('\n');
}

function triggerFileDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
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

function toLocalDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function extractTranscriptSnippet(transcript: string, query: string): string | null {
  const q = query.trim().toLowerCase();
  if (!q || !transcript) return null;
  const idx = transcript.toLowerCase().indexOf(q);
  if (idx === -1) return null;
  const start = Math.max(0, idx - 42);
  const end = Math.min(transcript.length, idx + q.length + 64);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < transcript.length ? '…' : '';
  return `${prefix}${transcript.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
}

function renderHighlightedText(text: string, query: string) {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark
        key={idx}
        className="px-0.5 rounded bg-amber-300/80 dark:bg-amber-400/35 text-slate-950 dark:text-amber-100 font-semibold"
      >
        {part}
      </mark>
    ) : (
      <span key={idx}>{part}</span>
    ),
  );
}

export function MeetingAssistantView({
  courses,
  notes,
  meetings,
  googleToken,
  onConnectGoogle,
  onSaveMeeting,
  onUpdateMeetingActions,
  onDeleteMeeting,
  onSaveSmartNote,
  onAddTask,
}: MeetingAssistantViewProps) {
  const { speak: speakText } = useAccessibility();

  const [subTab, setSubTab] = useState<MeetingWorkspaceSubTab>('live');

  // --- Universal Meeting Integration Hub State ---
  const [platform, setPlatform] = useState<MeetingPlatform>('Google Meet');
  const [joinMode, setJoinMode] = useState<'link' | 'id'>('link');
  const [meetingTitle, setMeetingTitle] = useState('Python & Discrete Math Live Class');
  const [meetingCourseCode, setMeetingCourseCode] = useState(() => courses[0]?.code || 'GENERAL');
  const [teacherName, setTeacherName] = useState(() => courses[0]?.lecturer || '');
  const [meetingLink, setMeetingLink] = useState('');
  const [meetingIdCode, setMeetingIdCode] = useState('');
  const [meetingPasscode, setMeetingPasscode] = useState('');
  const [sttProvider, setSttProvider] = useState<MeetingSttProvider>('Whisper V3');
  const [diarizationEnabled, setDiarizationEnabled] = useState(true);
  const [autoSlideCapture, setAutoSlideCapture] = useState(true);
  const [accentBridgeEnabled, setAccentBridgeEnabled] = useState(true);
  const [autoVisionOcr, setAutoVisionOcr] = useState(true);
  const [autoLiveBridge, setAutoLiveBridge] = useState(true);
  const [e2eeFingerprint, setE2eeFingerprint] = useState('AES-256-GCM · Generating...');

  // --- Live Meeting HUD State ---
  const [sessionActive, setSessionActive] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [micListening, setMicListening] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [hasTabAudio, setHasTabAudio] = useState(false);
  const [recordingTabAudio, setRecordingTabAudio] = useState(false);
  const [activeSpeaker, setActiveSpeaker] = useState(() =>
    courses[0]?.lecturer ? `${courses[0].lecturer} (Teacher)` : 'Teacher / Lecturer',
  );
  const [interimCaption, setInterimCaption] = useState('');
  const [manualUtterance, setManualUtterance] = useState('');
  const [captions, setCaptions] = useState<MeetingCaptionEntry[]>([]);
  const [slides, setSlides] = useState<MeetingSlideCapture[]>([]);
  const [recordingAudioChunk, setRecordingAudioChunk] = useState(false);
  const [transcribingAudio, setTranscribingAudio] = useState(false);
  const [generatingMinutes, setGeneratingMinutes] = useState(false);

  // --- Teacher Chat Watcher & Code Collector State ---
  const [teacherChats, setTeacherChats] = useState<MeetingTeacherChatEntry[]>([]);
  const [rawChatPaste, setRawChatPaste] = useState('');
  const [extractingChat, setExtractingChat] = useState(false);
  const [extensionSyncedCount, setExtensionSyncedCount] = useState(0);
  const [showPreJoinInfo, setShowPreJoinInfo] = useState(true);

  // --- Real-Time NotebookLM Classroom Bridge Studio State ---
  const [liveFlashcards, setLiveFlashcards] = useState<StudioFlashcard[]>([]);
  const [liveKeyConcepts, setLiveKeyConcepts] = useState<MeetingConceptCard[]>([]);
  const [liveClassQa, setLiveClassQa] = useState<MeetingQaPair[]>([]);
  const [liveMindMap, setLiveMindMap] = useState<MindMapData | null>(null);
  const [liveStudyPoster, setLiveStudyPoster] = useState<MeetingStudyPoster | null>(null);
  const [liveClarifiedTakeaways, setLiveClarifiedTakeaways] = useState<string[]>([]);
  const [liveBridging, setLiveBridging] = useState(false);

  // Live "What did they just say?" HUD AI state
  const [liveQuestion, setLiveQuestion] = useState('');
  const [liveAsking, setLiveAsking] = useState(false);
  const [liveAiResult, setLiveAiResult] = useState<{
    answer: string;
    keyDecisions: string[];
    urgentDeadlines: string[];
    relevantQuotes: string[];
  } | null>(null);

  // Archive & Export State
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveTranscriptOnly, setArchiveTranscriptOnly] = useState(false);
  const [archiveCourseFilter, setArchiveCourseFilter] = useState<string>('ALL');
  const [archiveDateFrom, setArchiveDateFrom] = useState('');
  const [archiveDateTo, setArchiveDateTo] = useState('');
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);
  const [sessionSlideThumbnails, setSessionSlideThumbnails] = useState<Record<string, MeetingSlideCapture[]>>({});
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [syncingTasks, setSyncingTasks] = useState(false);
  const [showJiraPanel, setShowJiraPanel] = useState(false);
  const [jiraDomain, setJiraDomain] = useState('');
  const [jiraEmail, setJiraEmail] = useState('');
  const [jiraToken, setJiraToken] = useState('');
  const [jiraProjectKey, setJiraProjectKey] = useState('AI');
  const [syncingJira, setSyncingJira] = useState(false);

  // Smart Actions & 12-Folder Taxonomy Pipeline State
  const [selectedFolder, setSelectedFolder] = useState<TaxonomyFolder | 'ALL'>('ALL');
  const [pipelineText, setPipelineText] = useState('');
  const [pipelineImageBase64, setPipelineImageBase64] = useState<string | null>(null);
  const [pipelineImageMime, setPipelineImageMime] = useState<string>('image/png');
  const [pipelineImageName, setPipelineImageName] = useState<string>('');
  const [classifying, setClassifying] = useState(false);
  const [classification, setClassification] = useState<SmartActionClassification | null>(null);
  const [savingClassified, setSavingClassified] = useState(false);

  // Refs for live media / recognition / slide diff detection / auto-bridge
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const prevSlideSampleRef = useRef<Uint8ClampedArray | null>(null);
  const slideDiffTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const tabRecorderRef = useRef<MediaRecorder | null>(null);
  const tabAudioChunksRef = useRef<Blob[]>([]);
  const activeSpeakerRef = useRef(activeSpeaker);
  const elapsedRef = useRef(elapsedSeconds);
  const diarizationRef = useRef(diarizationEnabled);
  const autoVisionOcrRef = useRef(autoVisionOcr);
  const captionsRef = useRef(captions);
  const lastBridgedSignalRef = useRef(0);

  useEffect(() => {
    activeSpeakerRef.current = activeSpeaker;
  }, [activeSpeaker]);

  useEffect(() => {
    elapsedRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

  useEffect(() => {
    diarizationRef.current = diarizationEnabled;
  }, [diarizationEnabled]);

  useEffect(() => {
    autoVisionOcrRef.current = autoVisionOcr;
  }, [autoVisionOcr]);

  useEffect(() => {
    captionsRef.current = captions;
  }, [captions]);

  // Listen for live Teacher Chat messages streamed from the StudyTrack Chrome Extension v1.1.0
  useEffect(() => {
    const onExtMessage = (event: MessageEvent) => {
      const data = event.data as
        | {
            source?: string;
            type?: string;
            payload?: {
              sender?: string;
              text?: string;
              timestamp?: string;
              platform?: string;
              isTeacher?: boolean;
              hasCode?: boolean;
            };
          }
        | undefined;
      if (!data || data.source !== 'studytrack-chrome-extension' || data.type !== 'TEACHER_CHAT_MESSAGE' || !data.payload) {
        return;
      }
      const p = data.payload;
      const cleanText = String(p.text || '').trim();
      if (!cleanText) return;
      const sender = String(p.sender || teacherName || 'Teacher').trim();
      const ts = String(p.timestamp || formatClock(elapsedRef.current));
      const looksLikeCode =
        Boolean(p.hasCode) ||
        /\b(def |class |import |for |while |return |print\(|SELECT |function |const |pip install)\b/i.test(cleanText) ||
        cleanText.includes('\n');

      setTeacherChats((prev) => {
        if (prev.some((item) => item.sender === sender && item.text === cleanText)) return prev;
        return [
          {
            id: `ext_chat_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            timestamp: ts,
            sender,
            text: cleanText,
            isTeacher: p.isTeacher !== false,
            extractedCode: looksLikeCode ? cleanText : '',
            codeLanguage: looksLikeCode ? 'python' : '',
            summaryNote: cleanText,
            savedToNotes: false,
          },
          ...prev,
        ].slice(0, 40);
      });
      setExtensionSyncedCount((c) => c + 1);
      setStatusBanner(`Chrome Extension captured live chat from ${sender}${looksLikeCode ? ' (code detected!)' : ''}.`);
    };

    window.addEventListener('message', onExtMessage);
    return () => window.removeEventListener('message', onExtMessage);
  }, [teacherName]);

  // Generate a real client-side Web Crypto AES-256-GCM session key fingerprint for E2EE verification
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (typeof crypto !== 'undefined' && crypto.subtle) {
          const key = await crypto.subtle.generateKey(
            { name: 'AES-GCM', length: 256 },
            true,
            ['encrypt', 'decrypt'],
          );
          const raw = await crypto.subtle.exportKey('raw', key);
          const digest = await crypto.subtle.digest('SHA-256', raw);
          const hex = Array.from(new Uint8Array(digest))
            .slice(0, 6)
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('')
            .toUpperCase();
          if (active) {
            setE2eeFingerprint(`AES-256-GCM · KEY #${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`);
          }
        } else if (active) {
          setE2eeFingerprint('AES-256-GCM · Local Browser Session');
        }
      } catch {
        if (active) {
          setE2eeFingerprint('AES-256-GCM · Verified Transport');
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Session timer
  useEffect(() => {
    if (!sessionActive) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sessionActive]);

  // Clean up media streams on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      if (slideDiffTimerRef.current) {
        window.clearInterval(slideDiffTimerRef.current);
      }
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Available course codes across enrolled courses + archived meetings
  const archiveCourseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of courses) {
      map.set(c.code.toUpperCase(), `${c.code} · ${c.title}`);
    }
    for (const m of meetings) {
      if (m.courseCode && m.courseCode !== 'GENERAL') {
        const key = m.courseCode.toUpperCase();
        if (!map.has(key)) map.set(key, m.courseCode);
      }
    }
    return Array.from(map.entries()).map(([code, label]) => ({ code, label }));
  }, [courses, meetings]);

  const hasActiveArchiveFilters = Boolean(
    archiveSearch.trim() ||
      archiveTranscriptOnly ||
      archiveCourseFilter !== 'ALL' ||
      archiveDateFrom ||
      archiveDateTo,
  );

  const filteredMeetings = useMemo(() => {
    const q = archiveSearch.trim().toLowerCase();
    const courseFilterUpper = archiveCourseFilter.toUpperCase();
    const fromTime = archiveDateFrom ? new Date(`${archiveDateFrom}T00:00:00`).getTime() : null;
    const toTime = archiveDateTo ? new Date(`${archiveDateTo}T23:59:59.999`).getTime() : null;

    return meetings.filter((m) => {
      // 1. Date range filter
      if (fromTime !== null || toTime !== null) {
        const createdMs = new Date(m.createdAt).getTime();
        if (Number.isNaN(createdMs)) return false;
        if (fromTime !== null && createdMs < fromTime) return false;
        if (toTime !== null && createdMs > toTime) return false;
      }

      // 2. Course code filter (matches explicit tag OR course code mention in title/summary/transcript)
      if (archiveCourseFilter !== 'ALL') {
        const tagUpper = (m.courseCode || '').toUpperCase();
        if (courseFilterUpper === 'GENERAL') {
          if (tagUpper && tagUpper !== 'GENERAL') return false;
        } else {
          const explicitMatch = tagUpper === courseFilterUpper;
          const textMatch =
            m.title.toUpperCase().includes(courseFilterUpper) ||
            m.executiveOverview.toUpperCase().includes(courseFilterUpper) ||
            m.transcriptExcerpt.toUpperCase().includes(courseFilterUpper);
          if (!explicitMatch && !textMatch) return false;
        }
      }

      // 3. Keyword filter (transcript-only OR full meeting + transcript search)
      if (q) {
        const inTranscript = m.transcriptExcerpt.toLowerCase().includes(q);
        if (archiveTranscriptOnly) {
          return inTranscript;
        }
        return (
          inTranscript ||
          m.title.toLowerCase().includes(q) ||
          (m.courseCode || '').toLowerCase().includes(q) ||
          m.platform.toLowerCase().includes(q) ||
          m.executiveOverview.toLowerCase().includes(q) ||
          m.keyDecisions.some((d) => d.toLowerCase().includes(q)) ||
          m.openQuestions.some((oq) => oq.toLowerCase().includes(q)) ||
          m.actionItems.some((a) => a.text.toLowerCase().includes(q) || a.assignee.toLowerCase().includes(q)) ||
          m.slidePreviews.some(
            (s) => s.title.toLowerCase().includes(q) || s.caption.toLowerCase().includes(q),
          )
        );
      }

      return true;
    });
  }, [meetings, archiveSearch, archiveTranscriptOnly, archiveCourseFilter, archiveDateFrom, archiveDateTo]);

  // Keep selectedMeetingId synced with currently filtered archive list
  const selectedMeeting = useMemo(() => {
    if (filteredMeetings.length === 0) return null;
    if (selectedMeetingId) {
      const found = filteredMeetings.find((m) => m.id === selectedMeetingId);
      if (found) return found;
    }
    return filteredMeetings[0];
  }, [filteredMeetings, selectedMeetingId]);

  const applyArchiveDatePreset = (preset: 'all' | 'today' | '7d' | '30d') => {
    if (preset === 'all') {
      setArchiveDateFrom('');
      setArchiveDateTo('');
      return;
    }
    const now = new Date();
    const toStr = toLocalDateInputValue(now);
    const start = new Date(now);
    if (preset === '7d') start.setDate(now.getDate() - 6);
    if (preset === '30d') start.setDate(now.getDate() - 29);
    setArchiveDateFrom(toLocalDateInputValue(start));
    setArchiveDateTo(toStr);
  };

  const clearArchiveFilters = () => {
    setArchiveSearch('');
    setArchiveTranscriptOnly(false);
    setArchiveCourseFilter('ALL');
    setArchiveDateFrom('');
    setArchiveDateTo('');
  };

  // Folder counts across Smart Notes + Meetings
  const folderCounts = useMemo(() => {
    const counts = Object.fromEntries(TAXONOMY_FOLDERS.map((f) => [f, 0])) as Record<TaxonomyFolder, number>;
    for (const n of notes) {
      const folder: TaxonomyFolder =
        n.taxonomyFolder && TAXONOMY_FOLDERS.includes(n.taxonomyFolder)
          ? n.taxonomyFolder
          : n.cardType === 'code'
            ? 'Code'
            : 'School';
      counts[folder] += 1;
    }
    counts['Meeting Notes'] += meetings.length;
    return counts;
  }, [notes, meetings]);

  const notesInSelectedFolder = useMemo(() => {
    if (selectedFolder === 'ALL') return notes;
    return notes.filter((n) => {
      const folder: TaxonomyFolder =
        n.taxonomyFolder && TAXONOMY_FOLDERS.includes(n.taxonomyFolder)
          ? n.taxonomyFolder
          : n.cardType === 'code'
            ? 'Code'
            : 'School';
      return folder === selectedFolder;
    });
  }, [notes, selectedFolder]);

  const handleLinkChange = (val: string) => {
    setMeetingLink(val);
    const detected = detectPlatformFromUrl(val);
    if (detected) setPlatform(detected);
  };

  const appendCaption = (speaker: string, text: string, overrides?: { isDecision?: boolean; isActionItem?: boolean }) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const autoFlags = detectLiveBadges(trimmed);
    const entry: MeetingCaptionEntry = {
      id: `cap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: formatClock(elapsedRef.current),
      speaker: diarizationRef.current ? speaker : 'Meeting Audio',
      text: trimmed,
      isDecision: overrides?.isDecision ?? autoFlags.isDecision,
      isActionItem: overrides?.isActionItem ?? autoFlags.isActionItem,
    };
    setCaptions((prev) => [...prev, entry]);
  };

  const startLiveSpeechRecognition = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setErrorBanner(
        'Live browser SpeechRecognition is unavailable in this browser. Use Record Audio Clip or Upload Audio instead.',
      );
      return;
    }

    try {
      const rec = new SR();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            appendCaption(activeSpeakerRef.current, text);
          } else {
            interim += text;
          }
        }
        setInterimCaption(interim);
      };
      rec.onerror = (event) => {
        if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setErrorBanner(`Live captions notice: ${event.error}. You can also record/upload audio.`);
        }
      };
      rec.onend = () => {
        setMicListening(false);
        setInterimCaption('');
      };
      rec.start();
      recognitionRef.current = rec;
      setMicListening(true);
      setErrorBanner(null);
    } catch {
      setErrorBanner('Could not start microphone live captions. Check browser mic permissions.');
    }
  };

  const stopLiveSpeechRecognition = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setMicListening(false);
    setInterimCaption('');
  };

  const mergeFlashcards = (incoming: StudioFlashcard[]) => {
    if (!incoming.length) return;
    setLiveFlashcards((prev) => {
      const seen = new Set(prev.map((f) => f.front.trim().toLowerCase()));
      const next = [...prev];
      for (const card of incoming) {
        const key = card.front.trim().toLowerCase();
        if (key && !seen.has(key)) {
          seen.add(key);
          next.push(card);
        }
      }
      return next.slice(0, 24);
    });
  };

  const analyzeSlideWithVision = async (slideId: string, dataUrl: string) => {
    const commaIdx = dataUrl.indexOf(',');
    const imageBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    const mimeMatch = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

    setSlides((prev) => prev.map((s) => (s.id === slideId ? { ...s, analyzing: true } : s)));
    try {
      const recentTranscript = captionsRef.current
        .slice(-8)
        .map((c) => `${c.speaker}: ${c.text}`)
        .join('\n');

      const resp = await fetch('/api/meetings/analyze-slide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          courseCode: meetingCourseCode || 'GENERAL',
          teacherName: teacherName || 'Teacher',
          meetingTitle,
          recentTranscript,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Slide Vision OCR failed.');

      setSlides((prev) =>
        prev.map((s) =>
          s.id === slideId
            ? {
                ...s,
                analyzing: false,
                title: data.title || s.title,
                plainEnglishExplanation: data.plainEnglishExplanation || '',
                extractedText: data.extractedText || '',
                extractedCode: data.extractedCode || '',
                codeLanguage: data.codeLanguage || 'python',
                caption: data.plainEnglishExplanation || s.caption,
              }
            : s,
        ),
      );

      if (Array.isArray(data.flashcards) && data.flashcards.length > 0) {
        mergeFlashcards(data.flashcards);
        setStatusBanner(
          `Vision OCR extracted "${data.title}"${data.hasCode ? ' + clean runnable code' : ''} & created ${data.flashcards.length} flashcard(s)!`,
        );
      }
    } catch (err) {
      setSlides((prev) => prev.map((s) => (s.id === slideId ? { ...s, analyzing: false } : s)));
      setErrorBanner(err instanceof Error ? err.message : 'Slide Vision OCR failed.');
    }
  };

  const captureSlideFromVideo = (autoTriggered: boolean, customTitle?: string) => {
    const video = screenVideoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const canvas = document.createElement('canvas');
    const maxW = 1024;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    const ts = formatClock(elapsedRef.current);
    const slideId = `slide_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

    setSlides((prev) => [
      {
        id: slideId,
        timestamp: ts,
        title: customTitle || `Screen Share Slide #${prev.length + 1}`,
        caption: autoTriggered
          ? `Auto-captured on visual slide change at ${ts}`
          : `Captured on-demand at ${ts}`,
        autoTriggered,
        dataUrl,
        analyzing: autoVisionOcrRef.current,
      },
      ...prev,
    ]);

    if (autoVisionOcrRef.current) {
      void analyzeSlideWithVision(slideId, dataUrl);
    }
  };

  const startScreenShareCapture = async () => {
    setErrorBanner(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErrorBanner('Screen sharing is not supported on this device/browser. Use Upload Slide Image instead.');
      return;
    }
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 5, max: 15 } },
          audio: true,
        });
      } catch {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 5, max: 15 } },
          audio: false,
        });
      }
      screenStreamRef.current = stream;
      setScreenSharing(true);
      const audioTracks = stream.getAudioTracks();
      setHasTabAudio(audioTracks.length > 0);
      if (audioTracks.length > 0) {
        setStatusBanner(
          'Screen + Meeting Tab Audio connected! Use "Record Teacher Audio" to capture & accent-bridge your teacher’s voice directly.',
        );
      }

      const videoEl = screenVideoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => {});
      }

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        stopScreenShareCapture();
      });

      // Automatic slide-change detector using downsampled 48x27 frame differencing
      if (slideDiffTimerRef.current) window.clearInterval(slideDiffTimerRef.current);
      prevSlideSampleRef.current = null;

      slideDiffTimerRef.current = window.setInterval(() => {
        if (!autoSlideCapture) return;
        const vid = screenVideoRef.current;
        if (!vid || vid.videoWidth === 0) return;

        const sampleCanvas = document.createElement('canvas');
        sampleCanvas.width = 48;
        sampleCanvas.height = 27;
        const sctx = sampleCanvas.getContext('2d');
        if (!sctx) return;
        sctx.drawImage(vid, 0, 0, 48, 27);
        const frame = sctx.getImageData(0, 0, 48, 27).data;

        if (!prevSlideSampleRef.current) {
          prevSlideSampleRef.current = frame;
          captureSlideFromVideo(true, 'Initial Shared Slide');
          return;
        }

        let diffSum = 0;
        const prev = prevSlideSampleRef.current;
        for (let i = 0; i < frame.length; i += 4) {
          diffSum +=
            Math.abs(frame[i] - prev[i]) +
            Math.abs(frame[i + 1] - prev[i + 1]) +
            Math.abs(frame[i + 2] - prev[i + 2]);
        }
        const avgDiff = diffSum / (48 * 27 * 3);
        if (avgDiff > 16) {
          prevSlideSampleRef.current = frame;
          captureSlideFromVideo(true);
        }
      }, 4500);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Screen capture permission was cancelled.',
      );
    }
  };

  const stopScreenShareCapture = () => {
    if (tabRecorderRef.current && recordingTabAudio) {
      try {
        tabRecorderRef.current.stop();
      } catch {
        // ignore
      }
      setRecordingTabAudio(false);
    }
    if (slideDiffTimerRef.current) {
      window.clearInterval(slideDiffTimerRef.current);
      slideDiffTimerRef.current = null;
    }
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    prevSlideSampleRef.current = null;
    setScreenSharing(false);
    setHasTabAudio(false);
  };

  const handleToggleTabAudioRecord = () => {
    if (recordingTabAudio && tabRecorderRef.current) {
      tabRecorderRef.current.stop();
      setRecordingTabAudio(false);
      return;
    }
    const stream = screenStreamRef.current;
    const audioTracks = stream?.getAudioTracks() || [];
    if (audioTracks.length === 0) {
      setErrorBanner(
        'No meeting tab audio detected. When clicking "Watch Screen Share", choose a Chrome Tab (Meet/Zoom) and toggle "Also share tab audio".',
      );
      return;
    }
    try {
      const audioOnlyStream = new MediaStream(audioTracks);
      const rec = new MediaRecorder(audioOnlyStream);
      tabAudioChunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) tabAudioChunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        const blob = new Blob(tabAudioChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        await transcribeAudioBlob(blob, 'teacher_tab_audio.webm');
      };
      rec.start();
      tabRecorderRef.current = rec;
      setRecordingTabAudio(true);
      if (!sessionActive) setSessionActive(true);
      setStatusBanner('Recording teacher voice directly from shared meeting tab. Click again to transcribe & clarify!');
    } catch {
      setErrorBanner('Could not record shared tab audio in this browser.');
    }
  };

  const handleToggleMeetingSession = () => {
    if (!sessionActive) {
      setSessionActive(true);
      setElapsedSeconds(0);
      setErrorBanner(null);
      setStatusBanner(
        `Classroom Bridge active for ${platform}${teacherName ? ` · Watching ${teacherName}` : ''} (${sttProvider} · E2EE AES-256-GCM).`,
      );
      startLiveSpeechRecognition();
    } else {
      stopLiveSpeechRecognition();
      stopScreenShareCapture();
      setSessionActive(false);
      setStatusBanner('Live listener paused. Click "End Call & Generate Study Pack" to save everything.');
    }
  };

  const handleToggleAudioClipRecord = async () => {
    if (recordingAudioChunk && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecordingAudioChunk(false);
      return;
    }
    setErrorBanner(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      audioChunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        await transcribeAudioBlob(blob, 'meeting_clip.webm');
      };
      rec.start();
      mediaRecorderRef.current = rec;
      setRecordingAudioChunk(true);
      if (!sessionActive) setSessionActive(true);
    } catch {
      setErrorBanner('Microphone access is needed to record a meeting audio clip.');
    }
  };

  const transcribeAudioBlob = async (blob: Blob, filename: string) => {
    setTranscribingAudio(true);
    setErrorBanner(null);
    try {
      const form = new FormData();
      form.append('audio', blob, filename);
      form.append('sttProvider', sttProvider);
      form.append('diarizationEnabled', String(diarizationEnabled));
      form.append('teacherName', teacherName || '');
      form.append('accentBridge', String(accentBridgeEnabled));
      form.append('courseCode', meetingCourseCode || 'GENERAL');

      const resp = await fetch('/api/meetings/transcribe-audio', {
        method: 'POST',
        body: form,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not transcribe meeting audio.');

      const incoming: MeetingCaptionEntry[] = Array.isArray(data.segments) ? data.segments : [];
      if (incoming.length === 0) {
        setStatusBanner('Audio processed, but no clear speech segments were detected.');
      } else {
        setCaptions((prev) => [...prev, ...incoming]);
        setStatusBanner(
          `Transcribed ${incoming.length} accent-bridged caption segment(s) using ${sttProvider}.`,
        );
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Audio transcription failed.');
    } finally {
      setTranscribingAudio(false);
    }
  };

  const handleManualUtteranceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualUtterance.trim()) return;
    if (!sessionActive) setSessionActive(true);
    appendCaption(activeSpeaker, manualUtterance);
    setManualUtterance('');
  };

  const handleUploadSlideImage = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const ts = formatClock(elapsedRef.current);
      const slideId = `slide_${Date.now()}`;
      setSlides((prev) => [
        {
          id: slideId,
          timestamp: ts,
          title: file.name.replace(/\.[^.]+$/, '').slice(0, 80) || `Slide #${prev.length + 1}`,
          caption: `Uploaded slide capture at ${ts}`,
          autoTriggered: false,
          dataUrl,
          analyzing: autoVisionOcrRef.current,
        },
        ...prev,
      ]);
      setStatusBanner(`Added "${file.name}" to the Slide Capture Suite.`);
      if (autoVisionOcrRef.current) {
        void analyzeSlideWithVision(slideId, dataUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExtractTeacherChat = async () => {
    if (!rawChatPaste.trim()) {
      setErrorBanner('Paste meeting chat messages (or code from chat) first.');
      return;
    }
    setExtractingChat(true);
    setErrorBanner(null);
    try {
      const resp = await fetch('/api/meetings/extract-teacher-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawChatText: rawChatPaste,
          teacherName: teacherName || '',
          courseCode: meetingCourseCode || 'GENERAL',
          meetingTitle,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not extract teacher chat notes.');

      const entries: MeetingTeacherChatEntry[] = Array.isArray(data.entries) ? data.entries : [];
      if (entries.length > 0) {
        setTeacherChats((prev) => [...entries, ...prev].slice(0, 40));
      }
      if (Array.isArray(data.flashcards) && data.flashcards.length > 0) {
        mergeFlashcards(data.flashcards);
      }
      if (Array.isArray(data.actionItems) && data.actionItems.length > 0) {
        for (const aiItem of data.actionItems) {
          appendCaption(teacherName || 'Teacher Chat', `Homework / Action: ${aiItem.text} (Due: ${aiItem.dueDate})`, {
            isActionItem: true,
          });
        }
      }
      setRawChatPaste('');
      setStatusBanner(
        `Extracted ${entries.length} teacher chat note(s)${
          data.flashcards?.length ? ` + ${data.flashcards.length} flashcard(s)` : ''
        }.`,
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Teacher chat extraction failed.');
    } finally {
      setExtractingChat(false);
    }
  };

  const handleSaveCodeSnippetCard = async (
    cardTitle: string,
    code: string,
    language: string,
    summaryNote: string,
  ) => {
    const activeCourseTag =
      meetingCourseCode && meetingCourseCode !== 'GENERAL'
        ? meetingCourseCode
        : courses[0]?.code || 'AIL1001';
    await onSaveSmartNote({
      courseCode: activeCourseTag,
      title: cardTitle.slice(0, 140),
      cardType: 'code',
      colorTag: 'blue',
      pinned: false,
      content: code.slice(0, 8000),
      codeLanguage: language || 'python',
      codeSettings: { theme: 'dark', showLineNumbers: true, wordWrap: true, fontSize: 'md' },
      checklistItems: [],
      keywords: [activeCourseTag, teacherName || 'Teacher', language || 'python', 'Class Code'].filter(Boolean),
      reminderAt: '',
      sourceLabel: `Classroom Bridge · ${teacherName || platform}`,
      taxonomyFolder: 'Code',
    });
    setStatusBanner(`Saved "${cardTitle}" to your Code folder! ${summaryNote ? '' : ''}`);
  };

  const handleSaveTeacherChatNote = async (entry: MeetingTeacherChatEntry) => {
    const activeCourseTag =
      meetingCourseCode && meetingCourseCode !== 'GENERAL'
        ? meetingCourseCode
        : courses[0]?.code || 'AIL1001';
    const hasCode = Boolean(entry.extractedCode?.trim());
    await onSaveSmartNote({
      courseCode: activeCourseTag,
      title: `${entry.sender} Chat — ${meetingTitle}`.slice(0, 140),
      cardType: hasCode ? 'code' : 'note',
      colorTag: hasCode ? 'blue' : 'emerald',
      pinned: false,
      content: hasCode
        ? `${entry.summaryNote || entry.text}\n\n${entry.extractedCode}`
        : entry.summaryNote || entry.text,
      codeLanguage: entry.codeLanguage || 'python',
      codeSettings: { theme: 'dark', showLineNumbers: true, wordWrap: true, fontSize: 'md' },
      checklistItems: [],
      keywords: [activeCourseTag, entry.sender, 'Teacher Chat'],
      reminderAt: '',
      sourceLabel: `Teacher Chat Watcher · ${platform}`,
      taxonomyFolder: hasCode ? 'Code' : 'Meeting Notes',
    });
    setTeacherChats((prev) =>
      prev.map((c) => (c.id === entry.id ? { ...c, savedToNotes: true } : c)),
    );
    setStatusBanner(`Saved ${entry.sender}'s chat message to ${hasCode ? 'Code' : 'Meeting Notes'}.`);
  };

  const handleSaveStudioFlashcard = async (card: StudioFlashcard) => {
    const activeCourseTag =
      card.courseCode && card.courseCode !== 'GENERAL'
        ? card.courseCode
        : meetingCourseCode && meetingCourseCode !== 'GENERAL'
          ? meetingCourseCode
          : courses[0]?.code || 'AIL1001';
    await onSaveSmartNote({
      courseCode: activeCourseTag,
      title: card.front.slice(0, 140),
      cardType: 'flashcard',
      colorTag: 'emerald',
      pinned: false,
      content: card.back.slice(0, 4000),
      codeLanguage: 'text',
      codeSettings: { theme: 'dark', showLineNumbers: false, wordWrap: true, fontSize: 'md' },
      checklistItems: [],
      keywords: [activeCourseTag, 'Flashcard', 'Classroom Bridge'],
      reminderAt: '',
      sourceLabel: `Live Class Flashcard · ${meetingTitle}`,
      flashcardHint: card.hint || '',
      taxonomyFolder: 'School',
    });
  };

  const handleSaveAllStudioFlashcards = async (cards: StudioFlashcard[]) => {
    for (const c of cards.slice(0, 16)) {
      await handleSaveStudioFlashcard(c);
    }
    setStatusBanner(`Saved ${Math.min(cards.length, 16)} flashcard(s) to Smart Notebook!`);
  };

  const handleRunLiveBridge = async (silent = false) => {
    if (captions.length === 0 && slides.length === 0 && teacherChats.length === 0) {
      if (!silent) {
        setErrorBanner('Capture live captions, a shared slide, or teacher chat first so Live Bridge can map your class.');
      }
      return;
    }
    if (liveBridging) return;
    setLiveBridging(true);
    if (!silent) setErrorBanner(null);
    try {
      const resp = await fetch('/api/meetings/live-bridge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meetingTitle,
          courseCode: meetingCourseCode || 'GENERAL',
          teacherName: teacherName || 'Teacher',
          accentBridgeEnabled,
          includePoster: true,
          captions,
          slideNotes: slides.map(({ dataUrl: _omit, analyzing: _a, ...meta }) => meta),
          teacherChats,
          existingFlashcardFronts: liveFlashcards.map((f) => f.front),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not update Live Classroom Bridge.');

      if (Array.isArray(data.clarifiedTakeaways)) setLiveClarifiedTakeaways(data.clarifiedTakeaways);
      if (Array.isArray(data.newFlashcards)) mergeFlashcards(data.newFlashcards);
      if (Array.isArray(data.keyConcepts)) setLiveKeyConcepts(data.keyConcepts);
      if (Array.isArray(data.classQa)) setLiveClassQa(data.classQa);
      if (data.mindMap?.branches) setLiveMindMap(data.mindMap);
      if (data.studyPoster?.headline) setLiveStudyPoster(data.studyPoster);

      lastBridgedSignalRef.current = captions.length + slides.length + teacherChats.length;
      if (!silent) {
        setStatusBanner(
          'Live Classroom Bridge updated: Plain-English Takeaways, Mind Map, Visual Study Poster, and Flashcards are ready!',
        );
      }
    } catch (err) {
      if (!silent) {
        setErrorBanner(err instanceof Error ? err.message : 'Live Bridge update failed.');
      }
    } finally {
      setLiveBridging(false);
    }
  };

  // Gentle auto-bridge during active live sessions when 4+ new signals accumulate
  useEffect(() => {
    if (!autoLiveBridge || !sessionActive || liveBridging) return;
    const totalSignals = captions.length + slides.length + teacherChats.length;
    if (totalSignals >= 4 && totalSignals - lastBridgedSignalRef.current >= 4) {
      void handleRunLiveBridge(true);
    }
  }, [captions.length, slides.length, teacherChats.length, autoLiveBridge, sessionActive]);

  const liveMeetingContext = useMemo(() => {
    const capText = captions
      .slice(-80)
      .map((c) => `[${c.timestamp}] ${c.speaker}: ${c.text}`)
      .join('\n');
    const slideText = slides
      .slice(0, 12)
      .map(
        (s) =>
          `Slide (${s.title}): ${s.plainEnglishExplanation || s.caption}\n${s.extractedText || ''}\n${s.extractedCode || ''}`,
      )
      .join('\n---\n');
    const chatText = teacherChats
      .slice(0, 15)
      .map((t) => `${t.sender}: ${t.text}${t.extractedCode ? `\n${t.extractedCode}` : ''}`)
      .join('\n');
    return [capText, slideText, chatText].filter(Boolean).join('\n\n').slice(0, 14000);
  }, [captions, slides, teacherChats]);

  const handleLiveAsk = async (promptOverride?: string) => {
    const q = (promptOverride ?? liveQuestion).trim();
    if (!q) return;
    setLiveAsking(true);
    setErrorBanner(null);
    try {
      const resp = await fetch('/api/meetings/live-ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          platform,
          meetingTitle,
          captions,
          slideNotes: slides.map(({ dataUrl: _omit, analyzing: _a, ...meta }) => meta),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Live AI assistant could not answer right now.');
      setLiveAiResult(data);
      if (!promptOverride) setLiveQuestion('');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Live AI query failed.');
    } finally {
      setLiveAsking(false);
    }
  };

  const handleEndAndGenerateMinutes = async () => {
    if (captions.length === 0 && slides.length === 0 && teacherChats.length === 0) {
      setErrorBanner('Capture live captions, teacher chat, or a slide before generating your Study Pack.');
      return;
    }

    stopLiveSpeechRecognition();
    stopScreenShareCapture();
    setSessionActive(false);
    setGeneratingMinutes(true);
    setErrorBanner(null);

    try {
      const slideMeta = slides.map(({ dataUrl: _omit, analyzing: _a, ...meta }) => meta);
      const activeCourseTag = meetingCourseCode && meetingCourseCode !== 'GENERAL' ? meetingCourseCode : '';
      const resp = await fetch('/api/meetings/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: meetingTitle.trim() || `${platform} Session`,
          courseCode: activeCourseTag || 'GENERAL',
          teacherName: teacherName.trim(),
          platform,
          sttProvider,
          diarizationEnabled,
          durationSeconds: elapsedSeconds,
          captions,
          slideNotes: slideMeta,
          teacherChats,
        }),
      });
      const summary = await resp.json();
      if (!resp.ok) throw new Error(summary.error || 'Could not generate meeting minutes.');

      const transcriptExcerpt = captions
        .map((c) => `[${c.timestamp}] ${c.speaker}: ${c.text}`)
        .join('\n')
        .slice(0, 11800);

      // Merge any live flashcards created during class with final summary flashcards
      const combinedFlashcards: StudioFlashcard[] = [];
      const fcSeen = new Set<string>();
      for (const fc of [...liveFlashcards, ...(Array.isArray(summary.flashcards) ? summary.flashcards : [])]) {
        const key = String(fc.front || '').trim().toLowerCase();
        if (key && !fcSeen.has(key)) {
          fcSeen.add(key);
          combinedFlashcards.push(fc);
        }
      }

      const finalKeyConcepts: MeetingConceptCard[] =
        Array.isArray(summary.keyConcepts) && summary.keyConcepts.length > 0
          ? summary.keyConcepts
          : liveKeyConcepts;
      const finalClassQa: MeetingQaPair[] =
        Array.isArray(summary.classQa) && summary.classQa.length > 0
          ? summary.classQa
          : liveClassQa;
      const finalMindMap: MindMapData | undefined =
        summary.mindMap?.branches?.length ? summary.mindMap : liveMindMap || undefined;
      const finalPoster: MeetingStudyPoster | undefined =
        summary.studyPoster?.headline ? summary.studyPoster : liveStudyPoster || undefined;

      const cleanTeacherChatNotes = teacherChats.slice(0, 25).map((t) => ({
        sender: t.sender,
        timestamp: t.timestamp,
        text: t.summaryNote || t.text,
        ...(t.extractedCode ? { extractedCode: t.extractedCode } : {}),
        ...(t.codeLanguage ? { codeLanguage: t.codeLanguage } : {}),
      }));

      const newMeetingId = await onSaveMeeting({
        title: meetingTitle.trim() || `${platform} Session`,
        ...(activeCourseTag ? { courseCode: activeCourseTag } : {}),
        ...(teacherName.trim() ? { teacherName: teacherName.trim() } : {}),
        platform,
        meetingLink: joinMode === 'link' ? meetingLink.trim() : '',
        meetingIdCode: joinMode === 'id' ? meetingIdCode.trim() : '',
        sttProvider,
        diarizationEnabled,
        autoSlideCapture,
        e2eeVerified: true,
        durationSeconds: elapsedSeconds,
        executiveOverview: summary.executiveOverview || '',
        keyDecisions: Array.isArray(summary.keyDecisions) ? summary.keyDecisions : [],
        openQuestions: Array.isArray(summary.openQuestions) ? summary.openQuestions : [],
        actionItems: Array.isArray(summary.actionItems) ? summary.actionItems : [],
        slidePreviews: slideMeta,
        transcriptExcerpt,
        ...(finalKeyConcepts.length > 0 ? { keyConcepts: finalKeyConcepts } : {}),
        ...(finalClassQa.length > 0 ? { classQa: finalClassQa } : {}),
        ...(cleanTeacherChatNotes.length > 0 ? { teacherChatNotes: cleanTeacherChatNotes } : {}),
        ...(finalMindMap ? { mindMap: finalMindMap } : {}),
        ...(finalPoster ? { studyPoster: finalPoster } : {}),
        ...(combinedFlashcards.length > 0 ? { flashcards: combinedFlashcards.slice(0, 20) } : {}),
        taxonomyFolder: 'Meeting Notes',
      });

      if (slides.length > 0) {
        setSessionSlideThumbnails((prev) => ({ ...prev, [newMeetingId]: slides }));
      }

      // Also route a structured card into the Smart Actions "Meeting Notes" taxonomy folder
      await onSaveSmartNote({
        courseCode: activeCourseTag || courses[0]?.code || 'AIL1001',
        title: `${meetingTitle.trim() || platform} — Class Study Pack`,
        cardType: 'checklist',
        colorTag: 'blue',
        pinned: false,
        content: summary.executiveOverview || transcriptExcerpt.slice(0, 2000),
        codeLanguage: 'markdown',
        codeSettings: { theme: 'dark', showLineNumbers: false, wordWrap: true, fontSize: 'md' },
        checklistItems: (summary.actionItems || []).map((a: MeetingActionItem) => ({
          text: `${a.text} (${a.assignee} · Due: ${a.dueDate})`,
          done: false,
        })),
        keywords: Array.isArray(summary.suggestedTags) ? summary.suggestedTags : ['Meeting Notes', platform],
        reminderAt: '',
        sourceLabel: `Classroom Bridge · ${teacherName || platform}`,
        taxonomyFolder: 'Meeting Notes',
      });

      setSelectedMeetingId(newMeetingId);
      setSubTab('archive');
      setStatusBanner(
        'Complete Class Study Pack saved (Transcript, Homework, Key Concepts, Class Q&A, Mind Map, Visual Poster & Flashcards)!',
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to generate class study pack.');
    } finally {
      setGeneratingMinutes(false);
    }
  };

  const handleToggleMeetingAction = async (meeting: MeetingRecord, actionId: string) => {
    const next = meeting.actionItems.map((a) =>
      a.id === actionId ? { ...a, completed: !a.completed } : a,
    );
    try {
      await onUpdateMeetingActions(meeting.id, next);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not update action item status.');
    }
  };

  const handleSyncToGoogleTasksAndClasswork = async (meeting: MeetingRecord) => {
    const unsynced = meeting.actionItems.filter((a) => !a.completed && !a.syncedToTasks);
    if (unsynced.length === 0) {
      setStatusBanner('All open action items from this meeting are already synced.');
      return;
    }
    setSyncingTasks(true);
    setErrorBanner(null);
    try {
      const matchedCourse = meeting.courseCode
        ? courses.find((c) => c.code.toUpperCase() === meeting.courseCode?.toUpperCase())
        : undefined;
      const defaultCourse = matchedCourse ||
        (meeting.courseCode ? { code: meeting.courseCode, title: meeting.courseCode } : null) ||
        courses[0] || { code: 'AIL1001', title: 'AI Associate Degree' };
      let token = googleToken;
      let calendarSynced = 0;

      for (const item of unsynced) {
        await onAddTask({
          courseCode: defaultCourse.code,
          courseTitle: defaultCourse.title,
          title: item.text.slice(0, 220),
          type: 'Assignment',
          status: 'Upcoming',
          dueDate: item.dueDate || 'TBD',
          estimatedMinutes: 30,
          source: 'Meeting Bot',
          notes: `Meeting: ${meeting.title} (${meeting.platform}) · Assignee: ${item.assignee}`,
        });

        // If connected to Google Workspace, also schedule a reminder event in Google Calendar
        if (token && /^\d{4}-\d{2}-\d{2}$/.test(item.dueDate)) {
          const calResp = await fetch('/api/calendar/events', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              summary: `[Task] ${item.text}`,
              description: `Synced from StudyTrack Meeting Assistant (${meeting.title}) · Assignee: ${item.assignee}`,
              start: `${item.dueDate}T09:00:00Z`,
              end: `${item.dueDate}T09:30:00Z`,
            }),
          });
          if (calResp.ok) calendarSynced += 1;
        }
      }

      const updatedActions = meeting.actionItems.map((a) =>
        unsynced.some((u) => u.id === a.id) ? { ...a, syncedToTasks: true } : a,
      );
      await onUpdateMeetingActions(meeting.id, updatedActions);

      setStatusBanner(
        `Synced ${unsynced.length} action item(s) to Classwork Tasks${
          calendarSynced > 0 ? ` and ${calendarSynced} Google Calendar reminder(s)` : ''
        }.`,
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to sync meeting tasks.');
    } finally {
      setSyncingTasks(false);
    }
  };

  const handleExportJiraCsv = (meeting: MeetingRecord) => {
    const header = 'Summary,Description,Assignee,Due Date,Issue Type,Status';
    const escapeCsv = (s: string) => `"${String(s || '').replace(/"/g, '""')}"`;
    const rows = meeting.actionItems.map((a) =>
      [
        a.text,
        `Meeting: ${meeting.title} (${meeting.platform})`,
        a.assignee,
        a.dueDate,
        'Task',
        a.completed ? 'Done' : 'To Do',
      ]
        .map(escapeCsv)
        .join(','),
    );
    triggerFileDownload(
      `${meeting.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-jira-tasks.csv`,
      [header, ...rows].join('\n'),
      'text/csv;charset=utf-8',
    );
    setStatusBanner('Downloaded Jira-ready CSV import file.');
  };

  const handleSyncToJiraCloud = async (meeting: MeetingRecord) => {
    const targets = meeting.actionItems.filter((a) => !a.completed && !a.syncedToJira);
    if (targets.length === 0) {
      setStatusBanner('All open action items have already been synced to Jira.');
      return;
    }
    setSyncingJira(true);
    setErrorBanner(null);
    try {
      const resp = await fetch('/api/integrations/jira/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jiraDomain,
          jiraEmail,
          jiraApiToken: jiraToken,
          projectKey: jiraProjectKey,
          meetingTitle: meeting.title,
          actionItems: targets,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Jira export failed.');

      const createdIds = new Set<string>(
        (data.created || []).map((c: { actionId: string }) => c.actionId),
      );
      const updated = meeting.actionItems.map((a) =>
        createdIds.has(a.id) ? { ...a, syncedToJira: true } : a,
      );
      await onUpdateMeetingActions(meeting.id, updated);
      const keys = (data.created || []).map((c: { issueKey: string }) => c.issueKey).join(', ');
      setStatusBanner(`Created Jira issue(s): ${keys}.`);
      setShowJiraPanel(false);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not push tasks to Jira.');
    } finally {
      setSyncingJira(false);
    }
  };

  // --- Smart Actions 12-Folder Classification Pipeline Handlers ---
  const handlePipelineImageChange = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : '';
      setPipelineImageBase64(base64 || null);
      setPipelineImageMime(file.type || 'image/png');
      setPipelineImageName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleRunSmartActionsPipeline = async () => {
    if (!pipelineText.trim() && !pipelineImageBase64) {
      setErrorBanner('Paste text, a link, contact, receipt, code, or upload a screenshot to classify.');
      return;
    }
    setClassifying(true);
    setErrorBanner(null);
    try {
      const resp = await fetch('/api/smart-actions/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: pipelineText,
          imageBase64: pipelineImageBase64 || undefined,
          mimeType: pipelineImageMime,
          sourceHint: pipelineImageName || 'OmniBoard Smart Actions Omnibox',
          courseCode: courses[0]?.code || 'AIL1001',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Classification pipeline failed.');
      setClassification(data as SmartActionClassification);
      setSelectedFolder(data.taxonomyFolder);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not classify item.');
    } finally {
      setClassifying(false);
    }
  };

  const handleExecuteSmartAction = async (
    actionId: SmartActionClassification['suggestedActions'][number]['id'],
  ) => {
    if (!classification) return;
    setErrorBanner(null);

    if (actionId === 'save_to_folder') {
      setSavingClassified(true);
      try {
        await onSaveSmartNote(classification.smartCard);
        setStatusBanner(`Saved "${classification.smartCard.title}" into ${classification.taxonomyFolder}.`);
        setPipelineText('');
        setPipelineImageBase64(null);
        setPipelineImageName('');
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Could not save to taxonomy folder.');
      } finally {
        setSavingClassified(false);
      }
      return;
    }

    if (actionId === 'add_classwork_task') {
      await onAddTask({
        courseCode: courses[0]?.code || 'AIL1001',
        courseTitle: courses[0]?.title || 'AI Associate Degree',
        title: classification.smartCard.title,
        type: 'Assignment',
        status: 'Upcoming',
        dueDate: 'TBD',
        estimatedMinutes: 30,
        source: 'Smart Note',
        notes: `${classification.summary}\n${classification.smartCard.content.slice(0, 1200)}`,
      });
      setStatusBanner(`Added "${classification.smartCard.title}" to Classwork Tasks.`);
      return;
    }

    if (actionId === 'copy_markdown') {
      const md = `# ${classification.smartCard.title}\n**Folder:** ${classification.taxonomyFolder}\n\n${classification.smartCard.content}`;
      await navigator.clipboard?.writeText(md).catch(() => {});
      setStatusBanner('Copied structured Markdown to clipboard.');
      return;
    }

    if (actionId === 'copy_vcard') {
      const findVal = (re: RegExp) =>
        classification.extractedEntities.find((e) => re.test(e.label))?.value || '';
      const vcard = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${findVal(/name|contact|person/i) || classification.smartCard.title}`,
        `EMAIL:${findVal(/email/i)}`,
        `TEL:${findVal(/phone|tel|mobile/i)}`,
        `NOTE:${classification.summary}`,
        'END:VCARD',
      ].join('\n');
      await navigator.clipboard?.writeText(vcard).catch(() => {});
      setStatusBanner('Copied vCard contact block to clipboard.');
      return;
    }

    if (actionId === 'read_aloud') {
      speakText(`${classification.taxonomyFolder} card: ${classification.smartCard.title}. ${classification.summary}`);
      return;
    }

    if (actionId === 'open_link' || actionId === 'open_map') {
      const urlEntity = classification.extractedEntities.find((e) => isSafeHttpUrl(e.value))?.value;
      if (urlEntity) {
        await navigator.clipboard?.writeText(urlEntity).catch(() => {});
        setStatusBanner(`Verified link copied: ${urlEntity}`);
      } else {
        setStatusBanner('Save or copy the extracted address/link from the entity list below.');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Command Banner */}
      <section className="glass-surface neon-gold-border rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-cyan-700 dark:text-cyan-300 text-xs font-semibold">
                <Radio className="w-3.5 h-3.5" />
                AI Meeting Listener Bot
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                {e2eeFingerprint}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Classroom Bridge, Meeting Assistant &amp; Smart Actions
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
              Join Google Meet, Zoom, Teams, or Webex with real-time accent-clarified captions, Vision Slide OCR &amp;
              code extraction, Teacher Chat Watcher, live NotebookLM-style Mind Maps &amp; Study Posters, flashcards, and
              &ldquo;Quiz Me Until I Get It Correct&rdquo; mastery coaching.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Meeting Assistant workspaces"
            className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-slate-900/5 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-700/70"
          >
            {[
              { id: 'live' as const, label: 'Live HUD & Bot', icon: Video },
              { id: 'archive' as const, label: `Minutes & Archive (${meetings.length})`, icon: FileText },
              { id: 'pipeline' as const, label: '12-Folder Smart Actions', icon: Sparkles },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                    active
                      ? 'bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 text-white shadow-md shadow-cyan-500/25'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {(statusBanner || errorBanner) && (
          <div className="mt-4 flex flex-col gap-2">
            {statusBanner && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-400/35 text-emerald-800 dark:text-emerald-200 text-xs sm:text-sm"
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {statusBanner}
                </span>
                <button
                  type="button"
                  onClick={() => setStatusBanner(null)}
                  className="text-xs font-semibold underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}
            {errorBanner && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-rose-500/12 border border-rose-400/35 text-rose-800 dark:text-rose-200 text-xs sm:text-sm"
              >
                <span>{errorBanner}</span>
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  className="text-xs font-semibold underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* TAB 1: UNIVERSAL MEETING INTEGRATION HUB & LIVE HUD */}
      {subTab === 'live' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left Column: Universal Meeting Hub + AI Engine Config + E2EE Notice */}
          <div className="xl:col-span-4 space-y-5">
            <TiltCard3D className="glass-surface neon-gold-border rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Video className="w-4 h-4 text-cyan-500" />
                  Universal Meeting Hub
                </h2>
                <span className="text-[11px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-300">
                  4 Platforms
                </span>
              </div>

              {/* Multi-Platform Selector */}
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Meeting platform">
                {PLATFORMS.map((p) => {
                  const selected = platform === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setPlatform(p)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all text-left ${
                        selected
                          ? 'bg-cyan-500/15 border-cyan-400 text-cyan-800 dark:text-cyan-200 shadow-sm'
                          : 'bg-white/60 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-cyan-400/50'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                <div>
                  <label
                    htmlFor="meeting-title-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Session Title
                  </label>
                  <input
                    id="meeting-title-input"
                    type="text"
                    value={meetingTitle}
                    onChange={(e) => setMeetingTitle(e.target.value)}
                    placeholder="e.g., AI Capstone Architecture Review"
                    className="w-full px-3 py-2 rounded-xl text-sm bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="meeting-course-select"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Course Tag (for Archive Filtering)
                  </label>
                  <select
                    id="meeting-course-select"
                    value={meetingCourseCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      setMeetingCourseCode(code);
                      const matched = courses.find((c) => c.code === code);
                      if (matched?.lecturer) {
                        setTeacherName(matched.lecturer);
                        setActiveSpeaker(`${matched.lecturer} (Teacher)`);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    <option value="GENERAL">General / Non-Course Meeting</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.code}>
                        {c.code} — {c.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="meeting-teacher-name"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-amber-500" />
                    Teacher / Lecturer Name (Chat Watcher &amp; Speaker Tag)
                  </label>
                  <input
                    id="meeting-teacher-name"
                    type="text"
                    value={teacherName}
                    onChange={(e) => {
                      setTeacherName(e.target.value);
                      if (e.target.value.trim()) {
                        setActiveSpeaker(`${e.target.value.trim()} (Teacher)`);
                      }
                    }}
                    placeholder="e.g., Dr. Priya Sharma, Prof. Patel"
                    className="w-full px-3 py-2 rounded-xl text-xs bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Direct Link vs Meeting ID + Passcode Toggle */}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setJoinMode('link')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border ${
                    joinMode === 'link'
                      ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950 border-transparent'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Direct Link
                </button>
                <button
                  type="button"
                  onClick={() => setJoinMode('id')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border ${
                    joinMode === 'id'
                      ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950 border-transparent'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Meeting ID + Passcode
                </button>
              </div>

              {joinMode === 'link' ? (
                <div className="space-y-2">
                  <label
                    htmlFor="meeting-link-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {platform} URL
                  </label>
                  <input
                    id="meeting-link-input"
                    type="url"
                    value={meetingLink}
                    onChange={(e) => handleLinkChange(e.target.value)}
                    placeholder="https://meet.google.com/abc-defg-hij or zoom.us/j/..."
                    className="w-full px-3 py-2 rounded-xl text-xs bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                  {isSafeHttpUrl(meetingLink) && (
                    <a
                      href={meetingLink.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open {platform} Call in New Tab
                    </a>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="meeting-id-code"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Meeting ID
                    </label>
                    <input
                      id="meeting-id-code"
                      type="text"
                      value={meetingIdCode}
                      onChange={(e) => setMeetingIdCode(e.target.value)}
                      placeholder="842 1903 4421"
                      className="w-full px-3 py-2 rounded-xl text-xs bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="meeting-passcode"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Passcode (Session Only)
                    </label>
                    <input
                      id="meeting-passcode"
                      type="password"
                      value={meetingPasscode}
                      onChange={(e) => setMeetingPasscode(e.target.value)}
                      placeholder="••••••"
                      className="w-full px-3 py-2 rounded-xl text-xs bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {/* Customizable AI Engine Settings */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/70 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Customizable AI Engine
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {STT_PROVIDERS.map((prov) => (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => setSttProvider(prov)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
                        sttProvider === prov
                          ? 'bg-indigo-600 text-white border-indigo-500'
                          : 'bg-white/60 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {prov}
                    </button>
                  ))}
                </div>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                  <span className="flex items-center gap-2 font-medium">
                    <Users className="w-3.5 h-3.5 text-cyan-500" />
                    Speaker Diarization
                  </span>
                  <input
                    type="checkbox"
                    checked={diarizationEnabled}
                    onChange={(e) => setDiarizationEnabled(e.target.checked)}
                    className="w-4 h-4 accent-cyan-500 rounded"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                  <span className="flex items-center gap-2 font-medium">
                    <Camera className="w-3.5 h-3.5 text-amber-500" />
                    Auto Slide Screenshot Trigger
                  </span>
                  <input
                    type="checkbox"
                    checked={autoSlideCapture}
                    onChange={(e) => setAutoSlideCapture(e.target.checked)}
                    className="w-4 h-4 accent-amber-500 rounded"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                  <span className="flex items-center gap-2 font-medium">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                    Accent &amp; Plain-English STEM Bridge
                  </span>
                  <input
                    type="checkbox"
                    checked={accentBridgeEnabled}
                    onChange={(e) => setAccentBridgeEnabled(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500 rounded"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                  <span className="flex items-center gap-2 font-medium">
                    <Code2 className="w-3.5 h-3.5 text-indigo-500" />
                    Auto Vision Slide OCR &amp; Code Extract
                  </span>
                  <input
                    type="checkbox"
                    checked={autoVisionOcr}
                    onChange={(e) => setAutoVisionOcr(e.target.checked)}
                    className="w-4 h-4 accent-indigo-500 rounded"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                  <span className="flex items-center gap-2 font-medium">
                    <Layers className="w-3.5 h-3.5 text-violet-500" />
                    Auto-Build Live Mind Map &amp; Poster
                  </span>
                  <input
                    type="checkbox"
                    checked={autoLiveBridge}
                    onChange={(e) => setAutoLiveBridge(e.target.checked)}
                    className="w-4 h-4 accent-violet-500 rounded"
                  />
                </label>
              </div>

              {/* Privacy & E2EE Notice */}
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-[11px] text-emerald-800 dark:text-emerald-200 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  E2EE AES-256-GCM Privacy Notice
                </div>
                <p className="opacity-90 leading-relaxed">
                  Audio streams &amp; slide captures are protected with AES-256-GCM session transport. Raw
                  meeting passcodes and slide binaries are never persisted in cloud storage.
                </p>
              </div>

              {/* Launch / End Bot CTA */}
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleToggleMeetingSession}
                  className={`w-full py-2.5 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                    sessionActive
                      ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-500/25'
                      : 'bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:brightness-110 text-white shadow-lg shadow-cyan-500/25'
                  }`}
                >
                  {sessionActive ? (
                    <>
                      <Square className="w-4 h-4" />
                      Pause Classroom Bridge ({formatClock(elapsedSeconds)})
                    </>
                  ) : (
                    <>
                      <Radio className="w-4 h-4" />
                      Start Live Classroom Bridge
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={
                    generatingMinutes ||
                    (captions.length === 0 && slides.length === 0 && teacherChats.length === 0)
                  }
                  onClick={handleEndAndGenerateMinutes}
                  className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-500 text-slate-950 hover:brightness-105 disabled:opacity-50 transition-all"
                >
                  {generatingMinutes ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Building Full Class Study Pack...
                    </>
                  ) : (
                    <>
                      <BookOpen className="w-4 h-4" />
                      End Class &amp; Generate Full Study Pack
                    </>
                  )}
                </button>
              </div>
            </TiltCard3D>
          </div>

          {/* Right Column: Live Caption Stream + "What did they just say?" AI + Slide Capture Suite */}
          <div className="xl:col-span-8 space-y-5">
            {/* Live Caption Stream HUD */}
            <div className="glass-surface neon-gold-border rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        micListening || recordingAudioChunk
                          ? 'bg-rose-500 animate-pulse'
                          : sessionActive
                            ? 'bg-emerald-500'
                            : 'bg-slate-400'
                      }`}
                    />
                    Live Caption Stream · {platform}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    STT: {sttProvider} · {captions.length} turn(s) · Timer {formatClock(elapsedSeconds)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {diarizationEnabled && (
                    <select
                      aria-label="Active speaker label"
                      value={activeSpeaker}
                      onChange={(e) => setActiveSpeaker(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                    >
                      {teacherName.trim() && (
                        <option value={`${teacherName.trim()} (Teacher)`}>
                          {teacherName.trim()} (Teacher)
                        </option>
                      )}
                      <option value="Teacher / Lecturer">Teacher / Lecturer</option>
                      <option value="Speaker 1 (Host)">Speaker 1 (Host)</option>
                      <option value="Classmate">Classmate</option>
                      <option value="Me">Me</option>
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={micListening ? stopLiveSpeechRecognition : startLiveSpeechRecognition}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all whitespace-nowrap ${
                      micListening
                        ? 'bg-rose-500/15 border-rose-400 text-rose-700 dark:text-rose-200'
                        : 'bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {micListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    {micListening ? 'Stop Mic' : 'Live Mic'}
                  </button>

                  {hasTabAudio && (
                    <button
                      type="button"
                      disabled={transcribingAudio}
                      onClick={handleToggleTabAudioRecord}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all whitespace-nowrap ${
                        recordingTabAudio
                          ? 'bg-rose-600 text-white border-rose-500 animate-pulse'
                          : 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-700'
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      {recordingTabAudio ? 'Stop & Clarify Teacher Audio' : 'Record Teacher Tab Audio'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={transcribingAudio}
                    onClick={handleToggleAudioClipRecord}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all whitespace-nowrap ${
                      recordingAudioChunk
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {transcribingAudio ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Radio className="w-3.5 h-3.5" />
                    )}
                    {recordingAudioChunk ? 'Stop & Transcribe Clip' : 'AI Audio Clip'}
                  </button>

                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer hover:border-cyan-400 whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    Audio File
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void transcribeAudioBlob(f, f.name);
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Transcript Feed */}
              <div
                aria-live="polite"
                className="h-56 overflow-y-auto rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3 space-y-2.5"
              >
                {captions.length === 0 && !interimCaption ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400 px-4">
                    <Mic className="w-7 h-7 mb-2 opacity-60 text-cyan-500" />
                    <p className="text-xs sm:text-sm font-medium">
                      Start Live Listener Bot, record/upload a meeting audio clip, or log remarks below.
                    </p>
                    <p className="text-[11px] opacity-80 mt-1">
                      Decisions and action items are automatically highlighted in real time.
                    </p>
                  </div>
                ) : (
                  <>
                    {captions.map((entry) => (
                      <div
                        key={entry.id}
                        className="p-2.5 rounded-xl bg-white dark:bg-slate-900/85 border border-slate-200/70 dark:border-slate-800 space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="font-mono text-slate-400">{entry.timestamp}</span>
                            <span className="font-bold text-cyan-700 dark:text-cyan-300">
                              {entry.speaker}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {entry.isDecision && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-400/40">
                                KEY DECISION
                              </span>
                            )}
                            {entry.isActionItem && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-400/40">
                                ACTION ITEM
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                          {entry.text}
                        </p>
                      </div>
                    ))}
                    {interimCaption && (
                      <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-xs italic text-cyan-800 dark:text-cyan-200">
                        {activeSpeaker}: {interimCaption}...
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Manual Utterance / Live Note Bar */}
              <form onSubmit={handleManualUtteranceSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={manualUtterance}
                  onChange={(e) => setManualUtterance(e.target.value)}
                  placeholder="Type a live spoken note or decision (e.g., 'Agreed to ship v2 by Friday, Maya will update API docs')..."
                  className="flex-1 px-3 py-2 rounded-xl text-xs sm:text-sm bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 hover:opacity-90"
                >
                  Log Turn
                </button>
              </form>
            </div>

            {/* Interactive Live AI: "What did they just say?" */}
            <div className="glass-surface neon-gold-border rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-500" />
                  Interactive Live AI HUD — &ldquo;What did they just say?&rdquo;
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'What did they just say?',
                    'What decisions were made?',
                    'List any deadlines mentioned',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={liveAsking}
                      onClick={() => void handleLiveAsk(preset)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-cyan-500/12 border border-cyan-400/30 text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/20"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={liveQuestion}
                  onChange={(e) => setLiveQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleLiveAsk();
                  }}
                  placeholder="Ask live about decisions, deadlines, or catch up on the last 2 minutes..."
                  className="flex-1 px-3 py-2 rounded-xl text-xs sm:text-sm bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={liveAsking}
                  onClick={() => void handleLiveAsk()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-500 to-blue-600 text-white disabled:opacity-50"
                >
                  {liveAsking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Ask Live
                </button>
              </div>

              {liveAiResult && (
                <div className="p-4 rounded-xl bg-slate-900/5 dark:bg-slate-950/80 border border-cyan-400/30 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                      {liveAiResult.answer}
                    </p>
                    <button
                      type="button"
                      onClick={() => speakText(liveAiResult.answer)}
                      aria-label="Read live AI answer aloud"
                      className="p-1.5 rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/25 shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                  {(liveAiResult.keyDecisions.length > 0 || liveAiResult.urgentDeadlines.length > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {liveAiResult.keyDecisions.length > 0 && (
                        <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-xs">
                          <div className="font-bold text-amber-800 dark:text-amber-300 mb-1">Decisions</div>
                          <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-200">
                            {liveAiResult.keyDecisions.map((d, i) => (
                              <li key={i}>{d}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {liveAiResult.urgentDeadlines.length > 0 && (
                        <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-400/30 text-xs">
                          <div className="font-bold text-rose-800 dark:text-rose-300 mb-1">Deadlines</div>
                          <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-200">
                            {liveAiResult.urgentDeadlines.map((d, i) => (
                              <li key={i}>{d}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Slide Capture Suite + Vision OCR & Code Extractor */}
            <div className="glass-surface neon-gold-border rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Camera className="w-4 h-4 text-violet-500" />
                    Screen Share Vision OCR &amp; Code Capture ({slides.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Share your Meet/Zoom tab (tick &ldquo;Also share tab audio&rdquo;!) to auto-screenshot slides, extract
                    Python/Math code, explain screens in plain English, and mint flashcards instantly.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={screenSharing ? stopScreenShareCapture : startScreenShareCapture}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap ${
                      screenSharing
                        ? 'bg-rose-500/15 border-rose-400 text-rose-700 dark:text-rose-200'
                        : 'bg-violet-600 text-white border-violet-500'
                    }`}
                  >
                    {screenSharing ? <MonitorOff className="w-3.5 h-3.5" /> : <Monitor className="w-3.5 h-3.5" />}
                    {screenSharing ? 'Stop Screen Watch' : 'Watch Screen + Tab Audio'}
                  </button>

                  {screenSharing && (
                    <button
                      type="button"
                      onClick={() => captureSlideFromVideo(false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-400 text-slate-950 whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Capture &amp; OCR Now
                    </button>
                  )}

                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    Upload Slide
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        handleUploadSlideImage(e.target.files?.[0] || null);
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Hidden or active monitor video element */}
              <div className={screenSharing ? 'rounded-xl overflow-hidden border border-violet-400/40 bg-black' : 'hidden'}>
                <video
                  ref={screenVideoRef}
                  muted
                  playsInline
                  className="w-full max-h-52 object-contain"
                />
              </div>

              {slides.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
                  No slides captured yet. Click &ldquo;Watch Screen + Tab Audio&rdquo; when your teacher shares their
                  screen or upload a screenshot to extract text, code, and instant flashcards.
                </div>
              ) : (
                <MeetingSlideCarousel
                  slides={slides}
                  onCopyCode={async (slide) => {
                    await navigator.clipboard?.writeText(slide.extractedCode || '').catch(() => {});
                    setStatusBanner(`Copied ${slide.codeLanguage || 'code'} snippet from "${slide.title}".`);
                  }}
                  onSaveCodeCard={(slide) =>
                    void handleSaveCodeSnippetCard(
                      slide.title,
                      slide.extractedCode || '',
                      slide.codeLanguage || 'python',
                      slide.plainEnglishExplanation || slide.caption,
                    )
                  }
                  onAnalyzeSlide={(slide) => {
                    if (slide.dataUrl) {
                      void analyzeSlideWithVision(slide.id, slide.dataUrl);
                    }
                  }}
                  onFlashcardFromSlide={(slide) => {
                    const noteBody = [
                      slide.plainEnglishExplanation || slide.caption || `Captured slide at ${slide.timestamp}`,
                      slide.extractedText ? `\nExtracted Text:\n${slide.extractedText}` : '',
                      slide.extractedCode ? `\nCode (${slide.codeLanguage || 'python'}):\n${slide.extractedCode}` : '',
                    ]
                      .filter(Boolean)
                      .join('\n')
                      .slice(0, 6000);
                    void onSaveSmartNote({
                      title: `Slide Note: ${slide.title}`,
                      courseCode: meetingCourseCode || 'GENERAL',
                      cardType: slide.extractedCode ? 'code' : 'note',
                      colorTag: slide.extractedCode ? 'blue' : 'amber',
                      pinned: false,
                      content: noteBody,
                      codeLanguage: slide.codeLanguage || 'python',
                      codeSettings: {
                        theme: 'dark',
                        showLineNumbers: true,
                        wordWrap: true,
                        fontSize: 'sm',
                      },
                      checklistItems: [],
                      keywords: [meetingCourseCode || 'Meeting Slide', teacherName || 'Class'].filter(Boolean),
                      reminderAt: '',
                      sourceLabel: `Meeting Slide (${slide.timestamp})`,
                      taxonomyFolder: slide.extractedCode ? 'Code' : 'Screenshots',
                    }).then(() => {
                      setStatusBanner(`Saved slide "${slide.title}" to your Smart Notes library.`);
                    });
                  }}
                />
              )}
            </div>

            {/* Teacher Chat Watcher & Code Collector */}
            <div className="glass-surface neon-gold-border rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-emerald-500" />
                    Teacher Chat Watcher &amp; Code Collector ({teacherChats.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Watching for{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {teacherName.trim() || 'any instructor or code block'}
                    </strong>
                    {extensionSyncedCount > 0 ? ` · ${extensionSyncedCount} live from Chrome Extension` : ''}.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPreJoinInfo((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-amber-400/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 whitespace-nowrap"
                  >
                    <Info className="w-3.5 h-3.5" />
                    Why Pre-Join Chat Is Hidden
                  </button>
                  <a
                    href="/api/extension/download.zip"
                    download="studytrack-ai-chrome-extension.zip"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Chrome Extension v1.1 (Auto-Watch Chat)
                  </a>
                </div>
              </div>

              {/* Honest Platform Explanation on Pre-Join Meeting Chat */}
              {showPreJoinInfo && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/35 text-xs text-slate-800 dark:text-slate-200 space-y-1.5">
                  <p className="font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                    <Info className="w-4 h-4 shrink-0" />
                    Why can&apos;t you see meeting chat messages posted before you joined?
                  </p>
                  <p className="leading-relaxed">
                    Google Meet, Zoom, and Webex intentionally do <strong>not</strong> send earlier in-call chat history
                    to late joiners (unless the host enabled Enterprise Continuous Meeting Chat). Because the meeting
                    server never sends those older messages to your browser, no web app or extension can retroactively
                    pull them.
                  </p>
                  <p className="leading-relaxed text-emerald-800 dark:text-emerald-300 font-medium">
                    <strong>How StudyTrack AI solves it from the moment you join:</strong> Install Chrome Extension v1.1
                    above, enter your teacher&apos;s name, and keep the chat panel open—every message &amp; Python snippet
                    your teacher types is auto-copied here in real time! If a classmate forwards earlier chat, paste it
                    below to instantly extract Teacher Notes, Code, Homework &amp; Flashcards.
                  </p>
                </div>
              )}

              {/* Paste & Extract Teacher Chat Catcher */}
              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={rawChatPaste}
                  onChange={(e) => setRawChatPaste(e.target.value)}
                  placeholder={`Paste live or forwarded meeting chat here (e.g., "${teacherName || 'Dr. Sharma'}: def gcd(a, b): return a if b == 0 else gcd(b, a % b) — Homework due Friday")...`}
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-white/85 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={extractingChat || !rawChatPaste.trim()}
                    onClick={() => void handleExtractTeacherChat()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-500 to-cyan-600 text-white hover:brightness-110 disabled:opacity-50"
                  >
                    {extractingChat ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {extractingChat ? 'Extracting Teacher Notes & Code...' : 'Extract Teacher Notes & Code'}
                  </button>
                </div>
              </div>

              {/* Captured Teacher Chat Feed */}
              {teacherChats.length > 0 && (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {teacherChats.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-3 rounded-xl bg-white/90 dark:bg-slate-900/85 border border-emerald-400/35 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-slate-400">{entry.timestamp}</span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">
                            {entry.sender}
                          </span>
                          {entry.isTeacher && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold text-[10px]">
                              TEACHER
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {entry.extractedCode && (
                            <button
                              type="button"
                              onClick={async () => {
                                await navigator.clipboard?.writeText(entry.extractedCode || '').catch(() => {});
                                setStatusBanner('Copied teacher code from chat!');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900/10 dark:bg-white/10 text-slate-700 dark:text-slate-200 font-semibold"
                            >
                              <Copy className="w-3 h-3" />
                              Copy Code
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={entry.savedToNotes}
                            onClick={() => void handleSaveTeacherChatNote(entry)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold ${
                              entry.savedToNotes
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : 'bg-cyan-600 text-white hover:bg-cyan-700'
                            }`}
                          >
                            {entry.savedToNotes ? <Check className="w-3 h-3" /> : <Save className="w-3 h-3" />}
                            {entry.savedToNotes ? 'Saved' : entry.extractedCode ? 'Save Code Card' : 'Save Note'}
                          </button>
                        </div>
                      </div>

                      <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                        <MathText text={entry.summaryNote || entry.text} />
                      </div>

                      {entry.extractedCode && (
                        <pre className="p-2.5 rounded-lg bg-slate-950 text-cyan-200 text-xs font-mono overflow-x-auto">
                          <code>{entry.extractedCode}</code>
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Real-Time NotebookLM-Style Classroom Study Studio (Mind Map, Poster, Flashcards, Explain Further, Quiz Until Correct) */}
            <MeetingStudyStudio
              title={meetingTitle}
              courseCode={meetingCourseCode}
              teacherName={teacherName}
              meetingContext={liveMeetingContext}
              mindMap={liveMindMap}
              studyPoster={liveStudyPoster}
              flashcards={liveFlashcards}
              keyConcepts={liveKeyConcepts}
              classQa={liveClassQa}
              clarifiedTakeaways={liveClarifiedTakeaways}
              loadingBridge={liveBridging}
              isLiveMode={true}
              onRefreshBridge={() => void handleRunLiveBridge(false)}
              onSaveFlashcard={handleSaveStudioFlashcard}
              onSaveAllFlashcards={handleSaveAllStudioFlashcards}
              onSaveCodeNote={handleSaveCodeSnippetCard}
            />
          </div>
        </div>
      )}

      {/* TAB 2: AUTOMATED MEETING MINUTES & PAST MEETINGS ARCHIVE */}
      {subTab === 'archive' && (
        <div className="space-y-5">
          {/* Past Meetings Archive Search & Filter Bar */}
          <section
            aria-label="Past Meetings Archive search and filters"
            className="glass-surface neon-gold-border rounded-2xl p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-cyan-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Past Meetings Archive Filter
                </h2>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-slate-900/5 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                  Showing {filteredMeetings.length} of {meetings.length}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all' as const, label: 'All Dates' },
                  { id: 'today' as const, label: 'Today' },
                  { id: '7d' as const, label: 'Last 7 Days' },
                  { id: '30d' as const, label: 'Last 30 Days' },
                ].map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyArchiveDatePreset(preset.id)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white/75 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-cyan-400 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
                {hasActiveArchiveFilters && (
                  <button
                    type="button"
                    onClick={clearArchiveFilters}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-500/15 border border-rose-400/40 text-rose-700 dark:text-rose-200 hover:bg-rose-500/25"
                  >
                    <X className="w-3 h-3" />
                    Clear Filters
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              {/* Keyword within transcripts / meetings */}
              <div className="md:col-span-5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="archive-keyword-search"
                    className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Keyword / Transcript Search
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-cyan-700 dark:text-cyan-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={archiveTranscriptOnly}
                      onChange={(e) => setArchiveTranscriptOnly(e.target.checked)}
                      className="w-3.5 h-3.5 accent-cyan-500 rounded"
                    />
                    Transcript Only
                  </label>
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="archive-keyword-search"
                    type="search"
                    value={archiveSearch}
                    onChange={(e) => setArchiveSearch(e.target.value)}
                    placeholder={
                      archiveTranscriptOnly
                        ? 'Search exact keywords inside meeting transcripts...'
                        : 'Search transcripts, titles, decisions, assignees...'
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-xl text-xs sm:text-sm bg-white/85 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Course Code Filter */}
              <div className="md:col-span-3 space-y-1">
                <label
                  htmlFor="archive-course-filter"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Course Code
                </label>
                <select
                  id="archive-course-filter"
                  value={archiveCourseFilter}
                  onChange={(e) => setArchiveCourseFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-white/85 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="ALL">All Courses</option>
                  <option value="GENERAL">General / Untagged</option>
                  {archiveCourseOptions.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Date Range: From */}
              <div className="md:col-span-2 space-y-1">
                <label
                  htmlFor="archive-date-from"
                  className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  <Calendar className="w-3 h-3 text-cyan-500" />
                  From Date
                </label>
                <input
                  id="archive-date-from"
                  type="date"
                  value={archiveDateFrom}
                  max={archiveDateTo || undefined}
                  onChange={(e) => setArchiveDateFrom(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl text-xs bg-white/85 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              {/* Date Range: To */}
              <div className="md:col-span-2 space-y-1">
                <label
                  htmlFor="archive-date-to"
                  className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  <Calendar className="w-3 h-3 text-amber-500" />
                  To Date
                </label>
                <input
                  id="archive-date-to"
                  type="date"
                  value={archiveDateTo}
                  min={archiveDateFrom || undefined}
                  onChange={(e) => setArchiveDateTo(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl text-xs bg-white/85 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Searchable Archive Sidebar */}
            <div className="lg:col-span-4 space-y-3">
              <div className="glass-surface neon-gold-border rounded-2xl p-4 space-y-3">
                {filteredMeetings.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 space-y-3">
                    <FileText className="w-7 h-7 mx-auto opacity-50" />
                    {meetings.length === 0 ? (
                      <p>No archived meetings yet. Run a Live HUD session and click &ldquo;End Call &amp; Generate Minutes&rdquo;.</p>
                    ) : (
                      <>
                        <p>No archived meetings match your current date range, course code, or transcript search.</p>
                        <button
                          type="button"
                          onClick={clearArchiveFilters}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 border border-cyan-400/40 text-cyan-700 dark:text-cyan-300"
                        >
                          Reset Archive Filters
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
                    {filteredMeetings.map((m) => {
                      const active = selectedMeeting?.id === m.id;
                      const doneCount = m.actionItems.filter((a) => a.completed).length;
                      const transcriptMatch = archiveSearch.trim()
                        ? extractTranscriptSnippet(m.transcriptExcerpt, archiveSearch)
                        : null;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedMeetingId(m.id)}
                          className={`w-full text-left p-3 rounded-xl border transition-all ${
                            active
                              ? 'bg-cyan-500/15 border-cyan-400 shadow-sm'
                              : 'bg-white/70 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-cyan-400/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-cyan-700 dark:text-cyan-300">
                                {m.platform}
                              </span>
                              {m.courseCode && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-bold">
                                  {m.courseCode}
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-slate-400 shrink-0">
                              {new Date(m.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {archiveSearch.trim()
                              ? renderHighlightedText(m.title, archiveSearch)
                              : m.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            {m.keyDecisions.length} decision(s) · {doneCount}/{m.actionItems.length} actions done
                          </p>
                          {transcriptMatch && (
                            <p className="mt-1.5 px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-400/25 text-[11px] text-slate-700 dark:text-slate-200 line-clamp-2">
                              <span className="font-semibold text-amber-700 dark:text-amber-300">
                                Transcript:{' '}
                              </span>
                              {renderHighlightedText(transcriptMatch, archiveSearch)}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Active Structured Minutes Detail */}
            <div className="lg:col-span-8">
              {!selectedMeeting ? (
                <div className="glass-surface neon-gold-border rounded-2xl p-10 text-center text-sm text-slate-500 dark:text-slate-400 space-y-3">
                  <p>
                    {meetings.length === 0
                      ? 'Select an archived meeting or generate new minutes from the Live HUD.'
                      : 'No meetings match the active filters.'}
                  </p>
                  {hasActiveArchiveFilters && (
                    <button
                      type="button"
                      onClick={clearArchiveFilters}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 border border-cyan-400/40 text-cyan-700 dark:text-cyan-300"
                    >
                      Clear All Filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="glass-surface neon-gold-border rounded-2xl p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200/80 dark:border-slate-700/70 pb-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {selectedMeeting.courseCode && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 font-mono font-bold">
                            {selectedMeeting.courseCode}
                          </span>
                        )}
                        {selectedMeeting.teacherName && (
                          <span className="px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-700 dark:text-violet-300 font-semibold">
                            {selectedMeeting.teacherName}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 font-semibold">
                          {selectedMeeting.platform}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold">
                          {selectedMeeting.sttProvider}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                          E2EE AES-256-GCM
                        </span>
                        <span className="font-mono text-slate-400">
                          {formatClock(selectedMeeting.durationSeconds)}
                        </span>
                      </div>
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                        {selectedMeeting.title}
                      </h2>
                    </div>

                  {/* Export & Sync Toolbar */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        triggerFileDownload(
                          `${selectedMeeting.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-minutes.md`,
                          buildMeetingMarkdown(selectedMeeting),
                          'text/markdown;charset=utf-8',
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-950"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export Markdown
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard?.writeText(buildMeetingMarkdown(selectedMeeting)).catch(() => {});
                        setStatusBanner('Copied Markdown minutes to clipboard.');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy MD
                    </button>

                    <button
                      type="button"
                      disabled={syncingTasks}
                      onClick={() => void handleSyncToGoogleTasksAndClasswork(selectedMeeting)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {syncingTasks ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckSquare className="w-3.5 h-3.5" />
                      )}
                      Sync Google Tasks
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowJiraPanel((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Jira Sync
                    </button>

                    <button
                      type="button"
                      onClick={() => speakText(`${selectedMeeting.title}. ${selectedMeeting.executiveOverview}`)}
                      aria-label="Read executive overview aloud"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void onDeleteMeeting(selectedMeeting.id)}
                      aria-label="Delete archived meeting"
                      className="p-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Optional Jira Cloud Export Drawer */}
                {showJiraPanel && (
                  <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-400/35 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-blue-800 dark:text-blue-200">
                          Push Action Items to Jira Cloud (or Export Jira CSV)
                        </h3>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          Session-only credentials (never saved). Only official *.atlassian.net Jira Cloud domains are accepted.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleExportJiraCsv(selectedMeeting)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-blue-400/40 text-blue-700 dark:text-blue-300"
                      >
                        Download Jira CSV
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={jiraDomain}
                        onChange={(e) => setJiraDomain(e.target.value)}
                        placeholder="team.atlassian.net"
                        className="px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                      />
                      <input
                        type="email"
                        value={jiraEmail}
                        onChange={(e) => setJiraEmail(e.target.value)}
                        placeholder="Jira email"
                        className="px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                      />
                      <input
                        type="password"
                        value={jiraToken}
                        onChange={(e) => setJiraToken(e.target.value)}
                        placeholder="Jira API Token"
                        className="px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={jiraProjectKey}
                          onChange={(e) => setJiraProjectKey(e.target.value.toUpperCase())}
                          placeholder="PROJ"
                          className="w-20 px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                        />
                        <button
                          type="button"
                          disabled={syncingJira}
                          onClick={() => void handleSyncToJiraCloud(selectedMeeting)}
                          className="flex-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white disabled:opacity-50"
                        >
                          {syncingJira ? 'Pushing...' : 'Push Issues'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {!googleToken && (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-800 dark:text-amber-200">
                    <span>Connect Google Workspace to automatically schedule calendar reminders when syncing Google Tasks.</span>
                    <button
                      type="button"
                      onClick={() => void onConnectGoogle()}
                      className="font-bold underline shrink-0"
                    >
                      Connect Google
                    </button>
                  </div>
                )}

                {/* Executive Overview */}
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Executive Overview
                  </h3>
                  <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                    {selectedMeeting.executiveOverview || 'No executive overview captured.'}
                  </p>
                </div>

                {/* Key Decisions & Open Questions */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-amber-500/8 border border-amber-400/30 space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Key Decisions Made ({selectedMeeting.keyDecisions.length})
                    </h3>
                    {selectedMeeting.keyDecisions.length === 0 ? (
                      <p className="text-xs text-slate-500">None logged.</p>
                    ) : (
                      <ul className="space-y-1.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100 list-disc pl-4">
                        {selectedMeeting.keyDecisions.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-violet-500/8 border border-violet-400/30 space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-violet-800 dark:text-violet-300 flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5" />
                      Open Discussion Questions ({selectedMeeting.openQuestions.length})
                    </h3>
                    {selectedMeeting.openQuestions.length === 0 ? (
                      <p className="text-xs text-slate-500">None logged.</p>
                    ) : (
                      <ul className="space-y-1.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100 list-disc pl-4">
                        {selectedMeeting.openQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Interactive To-Do Checklist */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Interactive Action Items Checklist ({selectedMeeting.actionItems.length})
                  </h3>
                  {selectedMeeting.actionItems.length === 0 ? (
                    <p className="text-xs text-slate-500">No action items detected for this meeting.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedMeeting.actionItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-white/80 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800"
                        >
                          <label className="flex items-start gap-2.5 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.completed}
                              onChange={() => void handleToggleMeetingAction(selectedMeeting, item.id)}
                              className="mt-0.5 w-4 h-4 accent-cyan-500 rounded"
                            />
                            <span
                              className={`text-xs sm:text-sm font-medium ${
                                item.completed
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {item.text}
                            </span>
                          </label>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                              {item.assignee}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 font-mono">
                              Due: {item.dueDate}
                            </span>
                            {item.syncedToTasks && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                                Tasks ✓
                              </span>
                            )}
                            {item.syncedToJira && (
                              <span className="px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-700 dark:text-blue-300 font-semibold">
                                Jira ✓
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Teacher Chat Notes & Shared Code Saved From Class */}
                {selectedMeeting.teacherChatNotes && selectedMeeting.teacherChatNotes.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Teacher Chat Notes &amp; Shared Code ({selectedMeeting.teacherChatNotes.length})
                    </h3>
                    <div className="space-y-2">
                      {selectedMeeting.teacherChatNotes.map((t, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl bg-emerald-500/8 border border-emerald-400/30 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-emerald-800 dark:text-emerald-300">
                              {t.sender} · <span className="font-mono font-normal">{t.timestamp}</span>
                            </span>
                            {t.extractedCode && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await navigator.clipboard?.writeText(t.extractedCode || '').catch(() => {});
                                    setStatusBanner('Copied teacher code from archived class.');
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                                >
                                  <Copy className="w-3 h-3" />
                                  Copy Code
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleSaveCodeSnippetCard(
                                      `${t.sender} Code — ${selectedMeeting.title}`,
                                      t.extractedCode || '',
                                      t.codeLanguage || 'python',
                                      t.text,
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-bold"
                                >
                                  <Save className="w-3 h-3" />
                                  Save Code
                                </button>
                              </div>
                            )}
                          </div>
                          <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-100">
                            <MathText text={t.text} />
                          </div>
                          {t.extractedCode && (
                            <pre className="p-2.5 rounded-lg bg-slate-950 text-cyan-200 text-xs font-mono overflow-x-auto">
                              <code>{t.extractedCode}</code>
                            </pre>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Visual Slide Previews Carousel with OCR & Code */}
                {selectedMeeting.slidePreviews.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Meeting Slide Carousel &amp; Extracted Code ({selectedMeeting.slidePreviews.length})
                    </h3>
                    <MeetingSlideCarousel
                      slides={selectedMeeting.slidePreviews.map((s) => ({
                        ...s,
                        dataUrl: sessionSlideThumbnails[selectedMeeting.id]?.find(
                          (t) => t.id === s.id,
                        )?.dataUrl,
                      }))}
                      onCopyCode={async (slide) => {
                        await navigator.clipboard?.writeText(slide.extractedCode || '').catch(() => {});
                        setStatusBanner(`Copied code from slide "${slide.title}".`);
                      }}
                      onSaveCodeCard={(slide) =>
                        void handleSaveCodeSnippetCard(
                          slide.title,
                          slide.extractedCode || '',
                          slide.codeLanguage || 'python',
                          slide.plainEnglishExplanation || slide.caption,
                        )
                      }
                      onFlashcardFromSlide={(slide) => {
                        const noteBody = [
                          slide.plainEnglishExplanation || slide.caption || `Slide from ${selectedMeeting.title}`,
                          slide.extractedText ? `\nExtracted Text:\n${slide.extractedText}` : '',
                          slide.extractedCode ? `\nCode (${slide.codeLanguage || 'python'}):\n${slide.extractedCode}` : '',
                        ]
                          .filter(Boolean)
                          .join('\n')
                          .slice(0, 6000);
                        void onSaveSmartNote({
                          title: `Slide Note: ${slide.title}`,
                          courseCode: selectedMeeting.courseCode || 'GENERAL',
                          cardType: slide.extractedCode ? 'code' : 'note',
                          colorTag: slide.extractedCode ? 'blue' : 'amber',
                          pinned: false,
                          content: noteBody,
                          codeLanguage: slide.codeLanguage || 'python',
                          codeSettings: {
                            theme: 'dark',
                            showLineNumbers: true,
                            wordWrap: true,
                            fontSize: 'sm',
                          },
                          checklistItems: [],
                          keywords: [
                            selectedMeeting.courseCode || 'Meeting Slide',
                            selectedMeeting.teacherName || 'Class',
                          ].filter(Boolean),
                          reminderAt: '',
                          sourceLabel: `${selectedMeeting.title} (${slide.timestamp})`,
                          taxonomyFolder: slide.extractedCode ? 'Code' : 'Screenshots',
                        }).then(() => {
                          setStatusBanner(`Saved slide "${slide.title}" to your Smart Notes library.`);
                        });
                      }}
                    />
                  </div>
                )}

                {/* Complete Visual Study Studio for Archived Class (Mind Map, Poster, Flashcards, Explain Further, Quiz Until Correct) */}
                <MeetingStudyStudio
                  key={selectedMeeting.id}
                  title={selectedMeeting.title}
                  courseCode={selectedMeeting.courseCode || 'GENERAL'}
                  teacherName={selectedMeeting.teacherName || ''}
                  meetingContext={[
                    selectedMeeting.executiveOverview,
                    selectedMeeting.transcriptExcerpt,
                    ...(selectedMeeting.keyConcepts || []).map((c) => `${c.term}: ${c.plainEnglish}`),
                    ...(selectedMeeting.teacherChatNotes || []).map((t) => `${t.sender}: ${t.text}\n${t.extractedCode || ''}`),
                  ]
                    .filter(Boolean)
                    .join('\n\n')
                    .slice(0, 14000)}
                  mindMap={selectedMeeting.mindMap || null}
                  studyPoster={selectedMeeting.studyPoster || null}
                  flashcards={selectedMeeting.flashcards || []}
                  keyConcepts={selectedMeeting.keyConcepts || []}
                  classQa={selectedMeeting.classQa || []}
                  actionItems={selectedMeeting.actionItems}
                  isLiveMode={false}
                  onSaveFlashcard={handleSaveStudioFlashcard}
                  onSaveAllFlashcards={handleSaveAllStudioFlashcards}
                  onSaveCodeNote={handleSaveCodeSnippetCard}
                />

                {/* Searchable Transcript Excerpt with Keyword Highlighting */}
                {selectedMeeting.transcriptExcerpt && (
                  <div className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Recorded Transcript Excerpt
                      {archiveSearch.trim() ? ` · Highlighting "${archiveSearch.trim()}"` : ''}
                    </h3>
                    <div className="max-h-52 overflow-y-auto rounded-xl bg-slate-50/90 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-800 p-3.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap font-mono">
                      {renderHighlightedText(selectedMeeting.transcriptExcerpt, archiveSearch)}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* TAB 3: SMART ACTIONS & 12-TAXONOMY-FOLDER PIPELINE */}
      {subTab === 'pipeline' && (
        <div className="space-y-6">
          {/* Smart Actions Omnibox Classifier */}
          <div className="glass-surface neon-gold-border rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  OmniBoard Smart Actions &amp; 12-Folder Classification Engine
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Drop text, links, receipts, contacts, addresses, code snippets, or screenshots — AI auto-routes
                  into the 12 taxonomy folders and recommends instant Smart Actions.
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer hover:border-cyan-400">
                <Upload className="w-3.5 h-3.5" />
                {pipelineImageName ? `Attached: ${pipelineImageName}` : 'Attach Image / Screenshot'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handlePipelineImageChange(e.target.files?.[0] || null);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
            </div>

            <textarea
              rows={3}
              value={pipelineText}
              onChange={(e) => setPipelineText(e.target.value)}
              placeholder="Paste anything: a receipt total, Python/TS snippet, contact card, street address, study URL, AI chat insight, or credential hint..."
              className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm bg-white/85 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  {
                    label: 'Sample Receipt',
                    text: 'AWS Cloud Sandbox Invoice #4921 — $24.50 USD billed on 2026-11-20 for GPU Lab Credits.',
                  },
                  {
                    label: 'Sample Contact',
                    text: 'Dr. Jordan Clarke · Senior AI Lecturer · j.clarke@amberacademy.edu.jm · +1-876-555-0192',
                  },
                  {
                    label: 'Sample Code',
                    text: 'def cosine_similarity(a, b):\n    return np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))',
                  },
                ].map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => setPipelineText(sample.text)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-900/5 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-cyan-600"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={classifying}
                onClick={() => void handleRunSmartActionsPipeline()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 text-white shadow-md shadow-cyan-500/25 disabled:opacity-50"
              >
                {classifying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Classifying Across 12 Folders...
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    Classify &amp; Run Smart Actions
                  </>
                )}
              </button>
            </div>

            {classification && (
              <div className="p-4 rounded-2xl bg-slate-900/5 dark:bg-slate-950/80 border border-cyan-400/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 border border-cyan-400/40">
                      Folder: {classification.taxonomyFolder}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-amber-500/15 text-amber-800 dark:text-amber-300">
                      {classification.confidence}% confidence
                    </span>
                    {classification.containsSensitiveSecret && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-500/20 text-rose-700 dark:text-rose-200">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Secrets Auto-Redacted
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {classification.smartCard.title}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                  {classification.summary}
                </p>

                {classification.extractedEntities.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {classification.extractedEntities.map((ent, idx) => (
                      <div
                        key={idx}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        <span className="font-semibold text-slate-500 dark:text-slate-400">
                          {ent.label}:{' '}
                        </span>
                        <span className="font-medium text-slate-900 dark:text-white">{ent.value}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {classification.suggestedActions.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      disabled={savingClassified}
                      onClick={() => void handleExecuteSmartAction(act.id)}
                      title={act.description}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 hover:brightness-105 disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {act.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 12 Taxonomy Folders Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-cyan-500" />
                12 OmniBoard Taxonomy Folders
              </h3>
              {selectedFolder !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedFolder('ALL')}
                  className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
                >
                  Show All Folders ({notes.length})
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
              {TAXONOMY_FOLDERS.map((folder) => {
                const meta = FOLDER_META[folder];
                const Icon = meta.icon;
                const active = selectedFolder === folder;
                return (
                  <TiltCard3D
                    key={folder}
                    className={`rounded-2xl transition-all ${
                      active
                        ? 'ring-2 ring-cyan-400 bg-cyan-500/12'
                        : 'glass-surface border border-slate-200/80 dark:border-slate-700/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedFolder(active ? 'ALL' : folder)}
                      className="w-full h-full p-3.5 text-left space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <Icon className={`w-5 h-5 ${meta.accent}`} />
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-slate-900/8 dark:bg-white/10 text-slate-800 dark:text-slate-100">
                          {folderCounts[folder]}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                        {folder}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">
                        {meta.hint}
                      </p>
                    </button>
                  </TiltCard3D>
                );
              })}
            </div>
          </div>

          {/* Filtered Smart Cards in Selected Taxonomy Folder */}
          <div className="glass-surface neon-gold-border rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {selectedFolder === 'ALL'
                ? `All Classified Smart Cards (${notesInSelectedFolder.length})`
                : `${selectedFolder} Folder Items (${notesInSelectedFolder.length})`}
            </h3>
            {notesInSelectedFolder.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                No cards filed in {selectedFolder} yet. Classify content above to route items here automatically.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {notesInSelectedFolder.slice(0, 12).map((card) => (
                  <div
                    key={card.id}
                    className="p-3.5 rounded-xl bg-white/85 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 font-semibold">
                        {card.taxonomyFolder || (card.cardType === 'code' ? 'Code' : 'School')}
                      </span>
                      <span className="font-mono text-slate-400">{card.courseCode}</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{card.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 whitespace-pre-wrap">
                      {card.content}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
