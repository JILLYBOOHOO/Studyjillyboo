import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileAudio,
  FileText,
  Gamepad2,
  Layers,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Save,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { useAccessibility } from './AccessibilityContext';
import { MathText } from './MathText';
import type {
  Course,
  LectureAnalysis,
  MeetingRecord,
  ModuleGuide,
  OptimalStudyGuide,
  SmartNoteCard,
  SpacedRepetitionCard,
  SrsRating,
  StudyGuideStrategyId,
  StudySetRecord,
  StudySetSourceType,
} from '../types';

interface QuizletStudyStudioProps {
  courses: Course[];
  lectures: LectureAnalysis[];
  modules: ModuleGuide[];
  smartNotes: SmartNoteCard[];
  meetings: MeetingRecord[];
  studySets: StudySetRecord[];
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
  onCoachConcept?: (courseCode: string, topicFocus: string) => void;
}

type InputTab = 'dictate' | 'audio' | 'upload' | 'typed';
type StudyMode = 'guide' | 'flashcards' | 'match' | 'test';

const GUIDE_STRATEGIES: Array<{ id: StudyGuideStrategyId; label: string; shortDesc: string }> = [
  { id: 'cornell', label: 'Cornell Smart Notes', shortDesc: 'Cue questions + crisp answers' },
  { id: 'feynman_visual', label: 'Feynman Visual Guide', shortDesc: 'Simple analogies & mental pictures' },
  { id: 'comparison_matrix', label: 'Comparison Matrix', shortDesc: 'Side-by-side differences & use cases' },
  { id: 'step_playbook', label: 'Step-by-Step Playbook', shortDesc: 'Ordered algorithms & formulas' },
  { id: 'concept_hierarchy', label: 'Concept Hierarchy', shortDesc: 'Big-picture tree to atomic facts' },
];

// True SM-2 Spaced Repetition Scheduler
function computeSm2NextCard(card: SpacedRepetitionCard, rating: SrsRating): SpacedRepetitionCard {
  const now = Date.now();
  let ease = card.easeFactor || 2.5;
  let reps = card.repetitions || 0;
  let interval = card.intervalDays || 0;
  let lapses = card.lapses || 0;

  let nextMs: number;

  if (rating === 'again') {
    reps = 0;
    interval = 0;
    lapses += 1;
    ease = Math.max(1.3, Number((ease - 0.2).toFixed(2)));
    nextMs = now + 60 * 1000; // Review again in 1 minute
  } else if (rating === 'hard') {
    reps = Math.max(1, reps);
    interval = interval <= 0 ? 1 : Math.max(1, Math.round(interval * 1.2));
    ease = Math.max(1.3, Number((ease - 0.15).toFixed(2)));
    nextMs = now + interval * 24 * 60 * 60 * 1000;
  } else if (rating === 'good') {
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 6;
    else interval = Math.max(1, Math.round(interval * ease));
    nextMs = now + interval * 24 * 60 * 60 * 1000;
  } else {
    // easy
    reps += 1;
    if (reps === 1) interval = 4;
    else if (reps === 2) interval = 10;
    else interval = Math.max(4, Math.round(interval * ease * 1.3));
    ease = Math.min(4.0, Number((ease + 0.15).toFixed(2)));
    nextMs = now + interval * 24 * 60 * 60 * 1000;
  }

  return {
    ...card,
    easeFactor: ease,
    intervalDays: interval,
    repetitions: reps,
    lapses,
    nextReviewAt: new Date(nextMs).toISOString(),
    lastRating: rating,
  };
}

function previewSm2IntervalLabel(card: SpacedRepetitionCard, rating: SrsRating): string {
  const sim = computeSm2NextCard(card, rating);
  if (rating === 'again') return '< 1 min';
  if (sim.intervalDays === 1) return '1 day';
  return `${sim.intervalDays} days`;
}

function applyVoiceCommands(rawChunk: string): string {
  return rawChunk
    .replace(/\bnew paragraph\b/gi, '\n\n')
    .replace(/\bnew line\b/gi, '\n')
    .replace(/\s+\bperiod\b/gi, '.')
    .replace(/\s+\bfull stop\b/gi, '.')
    .replace(/\s+\bcomma\b/gi, ',')
    .replace(/\s+\bquestion mark\b/gi, '?')
    .replace(/\s+\bexclamation mark\b/gi, '!')
    .replace(/\s+\bcolon\b/gi, ':');
}

interface MatchTile {
  tileId: string;
  cardId: string;
  kind: 'term' | 'definition';
  text: string;
  matched: boolean;
}

export function QuizletStudyStudio({
  courses,
  lectures,
  modules,
  smartNotes,
  meetings,
  studySets,
  onCreateStudySet,
  onUpdateStudySet,
  onDeleteStudySet,
  onSaveSmartNote,
  onCoachConcept,
}: QuizletStudyStudioProps) {
  const { speak, stopSpeaking } = useAccessibility();

  const [inputTab, setInputTab] = useState<InputTab>('dictate');
  const [studyMode, setStudyMode] = useState<StudyMode>('guide');
  const [activeSetId, setActiveSetId] = useState<string>('');

  // Shared Forge metadata
  const [titleInput, setTitleInput] = useState('');
  const [courseCode, setCourseCode] = useState(courses[0]?.code || 'AIL1001');
  const [generating, setGenerating] = useState(false);
  const [forgeError, setForgeError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Tab 1: Google Docs-style Live Class Voice Dictation Pad
  const [teacherName, setTeacherName] = useState('');
  const [dictatedText, setDictatedText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isDictating, setIsDictating] = useState(false);
  const [dictationSeconds, setDictationSeconds] = useState(0);
  const [recordedAudioBlob, setRecordedAudioBlob] = useState<Blob | null>(null);
  const [cleaningTranscript, setCleaningTranscript] = useState(false);

  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const keepDictatingRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const dictationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Tab 2 & 3: Audio / Handwritten / File Uploads
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [docFile, setDocFile] = useState<File | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);

  // Tab 4: Typed Notes / Library Picker
  const [typedText, setTypedText] = useState('');
  const [librarySearch, setLibrarySearch] = useState('');

  // Study Mode 1: Optimal Guide switcher
  const [reformattingGuide, setReformattingGuide] = useState(false);
  const [speakingGuide, setSpeakingGuide] = useState(false);

  // Study Mode 2: Spaced Repetition Flashcards (SM-2)
  const [srsFilter, setSrsFilter] = useState<'due' | 'all' | 'hard'>('all');
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [speakingCard, setSpeakingCard] = useState(false);

  // Study Mode 3: Timed Match Game
  const [matchTiles, setMatchTiles] = useState<MatchTile[]>([]);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [mismatchPair, setMismatchPair] = useState<[string, string] | null>(null);
  const [matchRunning, setMatchRunning] = useState(false);
  const [matchElapsedMs, setMatchElapsedMs] = useState(0);
  const [matchStreak, setMatchStreak] = useState(0);
  const [matchCompleted, setMatchCompleted] = useState(false);
  const matchStartRef = useRef<number>(0);
  const matchPenaltyMsRef = useRef<number>(0);

  // Study Mode 4: Mixed Practice Test
  const [testMcqAnswers, setTestMcqAnswers] = useState<Record<string, number>>({});
  const [testTfAnswers, setTestTfAnswers] = useState<Record<string, boolean>>({});
  const [testWrittenAnswers, setTestWrittenAnswers] = useState<Record<string, string>>({});
  const [testSubmitted, setTestSubmitted] = useState(false);
  const [missedOnlyIds, setMissedOnlyIds] = useState<string[] | null>(null);

  // Select latest study set automatically
  useEffect(() => {
    if (studySets.length === 0) {
      setActiveSetId('');
      return;
    }
    if (!activeSetId || !studySets.some((s) => s.id === activeSetId)) {
      setActiveSetId(studySets[0].id);
    }
  }, [studySets, activeSetId]);

  const activeSet = useMemo(
    () => studySets.find((s) => s.id === activeSetId) || studySets[0] || null,
    [studySets, activeSetId],
  );

  // Cleanup live recording resources on unmount
  useEffect(() => {
    return () => {
      keepDictatingRef.current = false;
      recognitionRef.current?.stop();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (dictationTimerRef.current) clearInterval(dictationTimerRef.current);
    };
  }, []);

  // Reset test & flashcard state when switching study sets
  useEffect(() => {
    setCardIndex(0);
    setFlipped(false);
    setShowHint(false);
    setTestMcqAnswers({});
    setTestTfAnswers({});
    setTestWrittenAnswers({});
    setTestSubmitted(false);
    setMissedOnlyIds(null);
  }, [activeSet?.id]);

  // Unified StudyTrack Library Picker items
  const libraryItems = useMemo(() => {
    const list: Array<{ id: string; kind: string; title: string; courseCode: string; text: string }> = [];
    smartNotes.forEach((n) =>
      list.push({
        id: `note_${n.id}`,
        kind: 'Smart Note',
        title: n.title,
        courseCode: n.courseCode || 'GENERAL',
        text: `${n.title}\n\n${n.content}`,
      }),
    );
    lectures.forEach((l) =>
      list.push({
        id: `lec_${l.id}`,
        kind: 'Lecture',
        title: l.title,
        courseCode: l.courseCode || 'GENERAL',
        text: `${l.title}\n${l.plainEnglishSummary}\n\n${(l.keyConcepts || [])
          .map((c) => `${c.term}: ${c.simpleExplanation}`)
          .join('\n')}\n\n${l.rawExcerpt}`,
      }),
    );
    modules.forEach((m) =>
      list.push({
        id: `mod_${m.id}`,
        kind: 'Module Guide',
        title: m.title,
        courseCode: m.courseCode || 'GENERAL',
        text: `${m.title}\n${m.overview}\n\n${(m.topicBreakdowns || [])
          .map((t) => `${t.topic}: ${t.plainEnglish}\n${t.exampleOrCode}`)
          .join('\n')}`,
      }),
    );
    meetings.forEach((m) =>
      list.push({
        id: `mtg_${m.id}`,
        kind: 'Past Meeting',
        title: m.title,
        courseCode: m.courseCode || 'GENERAL',
        text: `${m.title}\n${m.executiveOverview}\n\n${m.transcriptExcerpt}`,
      }),
    );
    const q = librarySearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        it.courseCode.toLowerCase().includes(q) ||
        it.kind.toLowerCase().includes(q),
    );
  }, [smartNotes, lectures, modules, meetings, librarySearch]);

  // Google Docs-style Live Voice Dictation + Parallel Audio Recording
  const startLiveDictation = async () => {
    setForgeError(null);
    setStatusNote(null);
    setRecordedAudioBlob(null);
    audioChunksRef.current = [];
    setDictationSeconds(0);

    // 1. Start parallel MediaRecorder audio capture so Gemini AI can also clean up accented speech
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';
        const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        recorder.onstop = () => {
          if (audioChunksRef.current.length > 0) {
            setRecordedAudioBlob(new Blob(audioChunksRef.current, { type: mime || 'audio/webm' }));
          }
          stream.getTracks().forEach((t) => t.stop());
        };
        recorder.start(1000);
        mediaRecorderRef.current = recorder;
      } catch {
        setForgeError('Microphone permission was blocked. Allow microphone access in your browser to dictate live.');
        return;
      }
    }

    // 2. Start continuous Web Speech Recognition (Google Docs Voice Typing style)
    const SpeechRec = (
      window as unknown as {
        SpeechRecognition?: new () => {
          continuous: boolean;
          interimResults: boolean;
          lang: string;
          onresult: ((e: {
            resultIndex: number;
            results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
          }) => void) | null;
          onerror: (() => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
        webkitSpeechRecognition?: new () => {
          continuous: boolean;
          interimResults: boolean;
          lang: string;
          onresult: ((e: {
            resultIndex: number;
            results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
          }) => void) | null;
          onerror: (() => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
      }
    ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => {
            continuous: boolean;
            interimResults: boolean;
            lang: string;
            onresult: ((e: {
              resultIndex: number;
              results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
            }) => void) | null;
            onerror: (() => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
        }
      ).webkitSpeechRecognition;

    keepDictatingRef.current = true;
    setIsDictating(true);
    dictationTimerRef.current = setInterval(() => {
      setDictationSeconds((s) => s + 1);
    }, 1000);

    if (SpeechRec) {
      const startRecLoop = () => {
        if (!keepDictatingRef.current) return;
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';
        rec.onresult = (event) => {
          let finalAppend = '';
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const chunk = event.results[i][0]?.transcript || '';
            if (event.results[i].isFinal) {
              finalAppend += `${applyVoiceCommands(chunk)} `;
            } else {
              interim += chunk;
            }
          }
          setInterimText(interim);
          if (finalAppend.trim()) {
            const prefix = teacherName.trim() ? `[${teacherName.trim()}] ` : '';
            setDictatedText((prev) => {
              const needsNewLine = prev.length > 0 && !prev.endsWith('\n') && !prev.endsWith(' ');
              const lead = prev.trim().length === 0 ? prefix : needsNewLine ? ' ' : '';
              return `${prev}${lead}${finalAppend}`;
            });
          }
        };
        rec.onerror = () => {
          // Keep audio recorder running even if Web Speech pauses
        };
        rec.onend = () => {
          setInterimText('');
          if (keepDictatingRef.current) {
            setTimeout(startRecLoop, 250);
          }
        };
        try {
          rec.start();
          recognitionRef.current = rec;
        } catch {
          // Fallback to audio recorder only
        }
      };
      startRecLoop();
    } else {
      setStatusNote(
        'Recording audio live! After you stop, click "AI Clean Transcript from Recording" to convert speech to clean text.',
      );
    }
  };

  const stopLiveDictation = () => {
    keepDictatingRef.current = false;
    setIsDictating(false);
    setInterimText('');
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (dictationTimerRef.current) {
      clearInterval(dictationTimerRef.current);
      dictationTimerRef.current = null;
    }
  };

  const handleCleanAudioWithGemini = async () => {
    if (!recordedAudioBlob || cleaningTranscript) return;
    setCleaningTranscript(true);
    setForgeError(null);
    try {
      const form = new FormData();
      form.append('audio', recordedAudioBlob, `class-dictation-${Date.now()}.webm`);
      form.append('teacherName', teacherName.trim() || 'Teacher');
      form.append('courseCode', courseCode);
      const resp = await fetch('/api/meetings/transcribe-audio', {
        method: 'POST',
        body: form,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not transcribe recording.');
      const cleanLines = Array.isArray(data.entries)
        ? data.entries
            .map(
              (e: { speaker?: string; timestamp?: string; text?: string }) =>
                `[${e.timestamp || '00:00'}] ${e.speaker || teacherName || 'Teacher'}: ${e.text || ''}`,
            )
            .join('\n')
        : String(data.transcript || '').trim();
      if (cleanLines) {
        setDictatedText(cleanLines);
        setStatusNote('AI cleaned and transcribed your class recording into clear notes!');
      }
    } catch (err) {
      setForgeError(err instanceof Error ? err.message : 'Audio cleanup failed.');
    } finally {
      setCleaningTranscript(false);
    }
  };

  const handleSaveDictatedNotes = async () => {
    if (!dictatedText.trim()) return;
    try {
      await onSaveSmartNote({
        courseCode,
        title: titleInput.trim() || `Live Class Dictation · ${new Date().toLocaleDateString()}`,
        cardType: 'note',
        colorTag: 'blue',
        pinned: false,
        content: dictatedText.trim(),
        codeLanguage: 'markdown',
        codeSettings: { theme: 'dark', showLineNumbers: false, wordWrap: true, fontSize: 'md' },
        checklistItems: [],
        keywords: ['Live Dictation', courseCode, teacherName.trim()].filter(Boolean),
        reminderAt: '',
        sourceLabel: 'Live Class Voice Typing',
        taxonomyFolder: 'Meeting Notes',
      });
      setStatusNote('Saved your live dictated class notes to Smart Notes!');
    } catch (err) {
      setForgeError(err instanceof Error ? err.message : 'Could not save notes.');
    }
  };

  // Forge Complete Quizlet-Style Study Set (Guide + SM-2 Cards + Match + Practice Test)
  const handleForgeStudySet = async (override?: {
    text: string;
    title: string;
    courseCode: string;
    sourceType: StudySetSourceType;
  }) => {
    setForgeError(null);
    setStatusNote(null);
    setGenerating(true);

    try {
      const form = new FormData();
      const effectiveCourse = override?.courseCode || courseCode;
      form.append('courseCode', effectiveCourse);

      let effectiveSource: StudySetSourceType = override?.sourceType || 'Typed Notes';

      if (override) {
        form.append('title', override.title);
        form.append('sourceType', effectiveSource);
        form.append('text', override.text);
      } else if (inputTab === 'dictate') {
        effectiveSource = 'Live Dictation';
        form.append('sourceType', effectiveSource);
        if (titleInput.trim()) form.append('title', titleInput.trim());
        if (dictatedText.trim().length >= 15) {
          form.append('text', dictatedText.trim());
        } else if (recordedAudioBlob) {
          form.append('file', recordedAudioBlob, `live-class-${Date.now()}.webm`);
        } else {
          throw new Error('Start live voice typing or type at least a few sentences first.');
        }
      } else if (inputTab === 'audio') {
        if (!audioFile) throw new Error('Choose a recorded audio file (.mp3, .wav, .m4a, .webm, .ogg).');
        effectiveSource = 'Recorded Audio';
        form.append('sourceType', effectiveSource);
        form.append('file', audioFile);
        form.append('title', titleInput.trim() || audioFile.name.replace(/\.[^.]+$/, ''));
      } else if (inputTab === 'upload') {
        if (!docFile) throw new Error('Upload a handwritten notes photo, whiteboard image, PDF, or text file.');
        effectiveSource = 'Handwritten / File';
        form.append('sourceType', effectiveSource);
        form.append('file', docFile);
        form.append('title', titleInput.trim() || docFile.name.replace(/\.[^.]+$/, ''));
      } else {
        if (typedText.trim().length < 15) {
          throw new Error('Paste or type at least a few lines of notes, or pick an item from your library.');
        }
        effectiveSource = 'Typed Notes';
        form.append('sourceType', effectiveSource);
        if (titleInput.trim()) form.append('title', titleInput.trim());
        form.append('text', typedText.trim());
      }

      const resp = await fetch('/api/study-sets/generate', {
        method: 'POST',
        body: form,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not generate study set.');

      const newId = await onCreateStudySet({
        title: data.title,
        courseCode: data.courseCode || effectiveCourse,
        sourceType: effectiveSource,
        sourceExcerpt: data.sourceExcerpt || '',
        optimalGuide: data.optimalGuide,
        cards: data.cards || [],
        practiceTest: data.practiceTest || [],
      });
      setActiveSetId(newId);
      setStudyMode('guide');
      setStatusNote(
        `Created "${data.title}" with ${data.cards?.length || 0} SM-2 flashcards, optimal ${data.optimalGuide?.strategyLabel || 'Study Guide'}, Match Game & Practice Test!`,
      );
    } catch (err) {
      setForgeError(err instanceof Error ? err.message : 'Study set generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  // Switch study guide strategy on demand
  const handleSwitchGuideStrategy = async (targetStrategy: StudyGuideStrategyId) => {
    if (!activeSet || reformattingGuide) return;
    if (activeSet.optimalGuide.bestStrategy === targetStrategy) return;
    setReformattingGuide(true);
    setForgeError(null);
    try {
      const resp = await fetch('/api/study-sets/guide-format', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: activeSet.title,
          courseCode: activeSet.courseCode,
          sourceExcerpt: activeSet.sourceExcerpt || activeSet.optimalGuide.quickSummary,
          targetStrategy,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not reformat study guide.');
      if (data.optimalGuide) {
        await onUpdateStudySet(activeSet.id, { optimalGuide: data.optimalGuide });
      }
    } catch (err) {
      setForgeError(err instanceof Error ? err.message : 'Guide reformatting failed.');
    } finally {
      setReformattingGuide(false);
    }
  };

  // Spaced Repetition filtered deck
  const srsCards = useMemo(() => {
    if (!activeSet) return [];
    const now = Date.now();
    if (srsFilter === 'due') {
      return activeSet.cards.filter((c) => new Date(c.nextReviewAt).getTime() <= now);
    }
    if (srsFilter === 'hard') {
      return activeSet.cards.filter((c) => c.lapses > 0 || c.lastRating === 'again' || c.lastRating === 'hard');
    }
    return activeSet.cards;
  }, [activeSet, srsFilter]);

  const dueCount = useMemo(() => {
    if (!activeSet) return 0;
    const now = Date.now();
    return activeSet.cards.filter((c) => new Date(c.nextReviewAt).getTime() <= now).length;
  }, [activeSet]);

  const masteredCount = useMemo(() => {
    if (!activeSet) return 0;
    return activeSet.cards.filter((c) => c.repetitions >= 2 && c.intervalDays >= 4).length;
  }, [activeSet]);

  const currentCard = srsCards.length > 0 ? srsCards[Math.min(cardIndex, srsCards.length - 1)] : null;

  const handleRateSrsCard = useCallback(
    async (rating: SrsRating) => {
      if (!activeSet || !currentCard) return;
      const updatedCard = computeSm2NextCard(currentCard, rating);
      const nextCards = activeSet.cards.map((c) => (c.id === currentCard.id ? updatedCard : c));
      setFlipped(false);
      setShowHint(false);
      setCardIndex((prev) => (srsCards.length > 1 ? (prev + 1) % srsCards.length : 0));
      await onUpdateStudySet(activeSet.id, { cards: nextCards });
    },
    [activeSet, currentCard, onUpdateStudySet, srsCards.length],
  );

  // Keyboard shortcuts for flashcards (Space flip, 1-4 rate)
  useEffect(() => {
    if (studyMode !== 'flashcards' || !currentCard) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (flipped && e.key === '1') {
        void handleRateSrsCard('again');
      } else if (flipped && e.key === '2') {
        void handleRateSrsCard('hard');
      } else if (flipped && e.key === '3') {
        void handleRateSrsCard('good');
      } else if (flipped && e.key === '4') {
        void handleRateSrsCard('easy');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [studyMode, currentCard, flipped, handleRateSrsCard]);

  // Match Game initializer
  const startMatchRound = useCallback(() => {
    if (!activeSet || activeSet.cards.length === 0) return;
    const shuffledCards = [...activeSet.cards].sort(() => Math.random() - 0.5).slice(0, 6);
    const tiles: MatchTile[] = [];
    shuffledCards.forEach((c) => {
      tiles.push({ tileId: `t_${c.id}`, cardId: c.id, kind: 'term', text: c.term, matched: false });
      tiles.push({
        tileId: `d_${c.id}`,
        cardId: c.id,
        kind: 'definition',
        text: c.definition.slice(0, 125) + (c.definition.length > 125 ? '...' : ''),
        matched: false,
      });
    });
    tiles.sort(() => Math.random() - 0.5);
    setMatchTiles(tiles);
    setSelectedTileId(null);
    setMismatchPair(null);
    setMatchStreak(0);
    setMatchCompleted(false);
    matchPenaltyMsRef.current = 0;
    matchStartRef.current = performance.now();
    setMatchElapsedMs(0);
    setMatchRunning(true);
  }, [activeSet]);

  useEffect(() => {
    if (studyMode === 'match' && activeSet && matchTiles.length === 0) {
      startMatchRound();
    }
  }, [studyMode, activeSet, matchTiles.length, startMatchRound]);

  useEffect(() => {
    if (!matchRunning) return;
    const id = setInterval(() => {
      setMatchElapsedMs(performance.now() - matchStartRef.current + matchPenaltyMsRef.current);
    }, 80);
    return () => clearInterval(id);
  }, [matchRunning]);

  const handleClickMatchTile = (tile: MatchTile) => {
    if (!matchRunning || tile.matched || mismatchPair) return;
    if (!selectedTileId) {
      setSelectedTileId(tile.tileId);
      return;
    }
    if (selectedTileId === tile.tileId) {
      setSelectedTileId(null);
      return;
    }

    const first = matchTiles.find((t) => t.tileId === selectedTileId);
    if (!first) return;

    if (first.cardId === tile.cardId && first.kind !== tile.kind) {
      const nextTiles = matchTiles.map((t) =>
        t.cardId === tile.cardId ? { ...t, matched: true } : t,
      );
      setMatchTiles(nextTiles);
      setSelectedTileId(null);
      setMatchStreak((s) => s + 1);

      if (nextTiles.every((t) => t.matched)) {
        const finalSec = Number(
          ((performance.now() - matchStartRef.current + matchPenaltyMsRef.current) / 1000).toFixed(2),
        );
        setMatchElapsedMs(finalSec * 1000);
        setMatchRunning(false);
        setMatchCompleted(true);
        if (
          activeSet &&
          (typeof activeSet.bestMatchSeconds !== 'number' || finalSec < activeSet.bestMatchSeconds)
        ) {
          void onUpdateStudySet(activeSet.id, { bestMatchSeconds: finalSec });
        }
      }
    } else {
      matchPenaltyMsRef.current += 1000;
      setMatchStreak(0);
      setMismatchPair([first.tileId, tile.tileId]);
      setSelectedTileId(null);
      setTimeout(() => setMismatchPair(null), 500);
    }
  };

  // Practice Test evaluation
  const visibleQuestions = useMemo(() => {
    if (!activeSet) return [];
    if (!missedOnlyIds) return activeSet.practiceTest;
    return activeSet.practiceTest.filter((q) => missedOnlyIds.includes(q.id));
  }, [activeSet, missedOnlyIds]);

  const evaluateQuestion = (q: StudySetRecord['practiceTest'][number]): boolean => {
    if (q.kind === 'mcq') {
      return testMcqAnswers[q.id] === q.correctIndex;
    }
    if (q.kind === 'true_false') {
      return testTfAnswers[q.id] === q.correctBoolean;
    }
    const userAns = (testWrittenAnswers[q.id] || '').trim().toLowerCase();
    const expected = q.expectedAnswer.trim().toLowerCase();
    if (!userAns) return false;
    if (userAns === expected || expected.includes(userAns) || userAns.includes(expected)) return true;
    const expectedTokens = expected.split(/\W+/).filter((w) => w.length > 3);
    if (expectedTokens.length === 0) return false;
    const matched = expectedTokens.filter((w) => userAns.includes(w)).length;
    return matched / expectedTokens.length >= 0.5;
  };

  const testScoreSummary = useMemo(() => {
    if (!testSubmitted) return null;
    const total = visibleQuestions.length;
    const missed: string[] = [];
    let correct = 0;
    visibleQuestions.forEach((q) => {
      if (evaluateQuestion(q)) correct += 1;
      else missed.push(q.id);
    });
    return { correct, total, missed };
  }, [testSubmitted, visibleQuestions, testMcqAnswers, testTfAnswers, testWrittenAnswers]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* TOP FORGE CARD: Any Input -> Instant Study Materials */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-blue-700 dark:text-cyan-400">
              Any Input · Instant Study Materials · Spaced Repetition
            </p>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5 text-balance">
              Turn Recorded, Live-Dictated, Handwritten, or Typed Notes Into a Study Set
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Automatically picks the neatest &amp; quickest study guide format for your topic, plus SM-2
              spaced repetition flashcards, a timed Match Game, and a mixed Practice Test.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              aria-label="Course code for new study set"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code} · {c.title.slice(0, 24)}
                </option>
              ))}
              {courses.length === 0 && <option value="AIL1001">AIL1001 · General AI</option>}
            </select>
          </div>
        </div>

        {/* Input Mode Segmented Bar */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg w-fit">
          {(
            [
              { id: 'dictate', label: 'Live Voice Typing (Class)', icon: Mic },
              { id: 'audio', label: 'Recorded Audio', icon: FileAudio },
              { id: 'upload', label: 'Handwritten / PDF', icon: Upload },
              { id: 'typed', label: 'Typed Notes / Library', icon: FileText },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = inputTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInputTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* INPUT 1: Google Docs-Style Live Class Voice Dictation Pad */}
        {inputTab === 'dictate' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Class or topic title (e.g., Discrete Math — Graph Trees)"
                className="md:col-span-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="Teacher name (optional, e.g., Prof. Rajesh)"
                className="md:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <div className="md:col-span-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => (isDictating ? stopLiveDictation() : void startLiveDictation())}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    isDictating
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-blue-700 hover:bg-blue-800 text-white'
                  }`}
                >
                  {isDictating ? (
                    <>
                      <MicOff className="w-3.5 h-3.5" />
                      Stop Voice Typing ({formatTimer(dictationSeconds)})
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" />
                      Start Live Voice Typing
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Live Dictation Document Canvas */}
            <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden">
              <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  {isDictating && (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-400">
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                      Listening live as teacher speaks
                    </span>
                  )}
                  {!isDictating && (
                    <span>
                      Voice commands supported: &ldquo;new paragraph&rdquo;, &ldquo;new line&rdquo;,
                      &ldquo;period&rdquo;, &ldquo;comma&rdquo;, &ldquo;question mark&rdquo;
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 tabular-nums">
                  <button
                    type="button"
                    onClick={() =>
                      setDictatedText(
                        (prev) => `${prev}${prev ? '\n' : ''}[${formatTimer(dictationSeconds)}] `,
                      )
                    }
                    className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-700 dark:text-slate-200"
                  >
                    + Timestamp
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDictatedText((prev) => `${prev}${prev ? '\n' : ''}★ EXAM TIP: `)
                    }
                    className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-700 dark:text-slate-200"
                  >
                    + Exam Tip
                  </button>
                  <span>
                    {dictatedText.trim() ? dictatedText.trim().split(/\s+/).length : 0} words
                  </span>
                </div>
              </div>

              <textarea
                rows={5}
                value={dictatedText}
                onChange={(e) => setDictatedText(e.target.value)}
                placeholder="Click 'Start Live Voice Typing' to record your teacher live—words appear here automatically just like Google Docs Voice Typing, and you can edit or add notes anytime..."
                className="w-full p-3.5 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none resize-y leading-relaxed"
              />

              {interimText && (
                <div className="px-3.5 py-2 border-t border-slate-200 dark:border-slate-800 bg-blue-50/70 dark:bg-slate-900 text-xs italic text-blue-800 dark:text-cyan-300">
                  Hearing: {interimText}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {recordedAudioBlob && !isDictating && (
                  <button
                    type="button"
                    disabled={cleaningTranscript}
                    onClick={() => void handleCleanAudioWithGemini()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-300 dark:border-cyan-700 bg-blue-50 dark:bg-cyan-950/40 text-blue-800 dark:text-cyan-200 text-xs font-semibold hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap"
                  >
                    {cleaningTranscript ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5" />
                    )}
                    AI Clean Transcript from Audio Recording
                  </button>
                )}

                {dictatedText.trim() && (
                  <button
                    type="button"
                    onClick={() => void handleSaveDictatedNotes()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Dictated Note
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={generating || (dictatedText.trim().length < 15 && !recordedAudioBlob)}
                onClick={() => void handleForgeStudySet()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Building Study Set...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Turn Into Study Guide, Flashcards &amp; Games
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* INPUT 2: Recorded Audio Upload */}
        {inputTab === 'audio' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
            <div
              onClick={() => audioInputRef.current?.click()}
              className="lg:col-span-7 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 rounded-xl p-5 bg-slate-50 dark:bg-slate-950 cursor-pointer flex items-center gap-4"
            >
              <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-cyan-400 flex items-center justify-center shrink-0">
                <FileAudio className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {audioFile ? audioFile.name : 'Upload a recorded lecture or voice memo'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Supports .mp3, .m4a, .wav, .webm, .ogg, .aac
                </p>
              </div>
              <input
                ref={audioInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg,.aac"
                className="hidden"
                onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
              />
            </div>

            <div className="lg:col-span-5 space-y-2">
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Optional study set title"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={generating || !audioFile}
                onClick={() => void handleForgeStudySet()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Transcribing &amp; Forging Set...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Transcribe Audio &amp; Build Study Set
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* INPUT 3: Handwritten Photo / Whiteboard / PDF Upload */}
        {inputTab === 'upload' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
            <div
              onClick={() => docInputRef.current?.click()}
              className="lg:col-span-7 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 rounded-xl p-5 bg-slate-50 dark:bg-slate-950 cursor-pointer flex items-center gap-4"
            >
              <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-cyan-400 flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {docFile ? docFile.name : 'Upload handwritten notebook photo, whiteboard, or PDF'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  AI Vision reads handwriting, diagrams, PDFs, .txt, .md, .py, and .ipynb
                </p>
              </div>
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.py,.ipynb"
                className="hidden"
                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              />
            </div>

            <div className="lg:col-span-5 space-y-2">
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Optional study set title"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={generating || !docFile}
                onClick={() => void handleForgeStudySet()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Reading File &amp; Building Set...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Extract &amp; Build Instant Study Set
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* INPUT 4: Typed Notes OR Pick Existing StudyTrack Library Material */}
        {inputTab === 'typed' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 space-y-2.5">
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Study set title (e.g., Python Dictionaries & List Comprehensions)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <textarea
                rows={4}
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                placeholder="Paste typed notes, textbook paragraphs, code, or a list of exam concepts..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-slate-100 resize-y"
              />
              <button
                type="button"
                disabled={generating || typedText.trim().length < 15}
                onClick={() => void handleForgeStudySet()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Generate Study Set
                  </>
                )}
              </button>
            </div>

            <div className="lg:col-span-5 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  placeholder="Or forge from saved Note, Lecture, Module, or Meeting..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {libraryItems.slice(0, 12).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={generating}
                    onClick={() =>
                      void handleForgeStudySet({
                        title: item.title,
                        courseCode: item.courseCode,
                        sourceType: 'StudyTrack Library',
                        text: item.text,
                      })
                    }
                    className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-blue-500 transition-colors"
                  >
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.kind} · {item.courseCode}
                    </p>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {item.title}
                    </p>
                  </button>
                ))}
                {libraryItems.length === 0 && (
                  <p className="text-xs text-slate-500 p-2">
                    No saved library items match yet. Paste notes on the left or record live above.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {forgeError && (
          <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 flex items-start gap-2 text-xs text-red-800 dark:text-red-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{forgeError}</span>
          </div>
        )}

        {statusNote && (
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3 flex items-center gap-2 text-xs text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{statusNote}</span>
          </div>
        )}
      </section>

      {/* SAVED STUDY SETS LIBRARY BAR */}
      {studySets.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Your Saved Study Sets ({studySets.length})
            </h3>
          </div>
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
            {studySets.map((set) => {
              const active = set.id === activeSet?.id;
              const setDue = set.cards.filter(
                (c) => new Date(c.nextReviewAt).getTime() <= Date.now(),
              ).length;
              return (
                <div
                  key={set.id}
                  className={`shrink-0 w-64 rounded-xl border p-3 transition-colors flex flex-col justify-between gap-2 ${
                    active
                      ? 'bg-blue-50/70 dark:bg-slate-800 border-blue-600'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveSetId(set.id)}
                    className="text-left space-y-1"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {set.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {set.courseCode} · {set.cards.length} cards · {setDue} due now
                    </p>
                    <p className="text-[11px] text-blue-700 dark:text-cyan-400 truncate">
                      Best guide: {set.optimalGuide.strategyLabel}
                    </p>
                  </button>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200/70 dark:border-slate-700/60 text-[11px] text-slate-500">
                    <span className="tabular-nums">
                      {typeof set.bestMatchSeconds === 'number'
                        ? `Best Match: ${set.bestMatchSeconds.toFixed(1)}s`
                        : set.sourceType}
                    </span>
                    <button
                      type="button"
                      aria-label={`Delete study set ${set.title}`}
                      onClick={() => void onDeleteStudySet(set.id)}
                      className="text-slate-400 hover:text-rose-600 p-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ACTIVE STUDY SET WORKSPACE */}
      {!activeSet ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No Study Sets Created Yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Click <strong>Start Live Voice Typing</strong> while your teacher talks, upload a
            handwritten photo or audio clip, or pick a saved lecture above to instantly generate your
            optimal study guide, spaced-repetition flashcards, Match Game, and practice test.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Active Set Header + 4-Mode Switcher */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {activeSet.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                {activeSet.courseCode} · {activeSet.sourceType} · {activeSet.cards.length} flashcards ·{' '}
                {dueCount} due for spaced repetition · {masteredCount} mastered
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  { id: 'guide', label: 'Best Study Guide', icon: BookOpen },
                  { id: 'flashcards', label: `Flashcards & SRS (${dueCount})`, icon: Layers },
                  { id: 'match', label: 'Match Game', icon: Gamepad2 },
                  { id: 'test', label: 'Practice Test', icon: ClipboardCheck },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = studyMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setStudyMode(m.id);
                      if (m.id === 'match') startMatchRound();
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* MODE 1: OPTIMAL STUDY GUIDE (NEATEST & QUICKEST FORMAT FOR THIS TOPIC) */}
          {studyMode === 'guide' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6">
              {/* Recommended Strategy Banner */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-blue-700 dark:text-cyan-400 font-semibold">
                    <span>Fastest &amp; Neatest Format for This Topic</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      ~{activeSet.optimalGuide.estimatedStudyMinutes} min review
                    </span>
                  </div>
                  <h4 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    {activeSet.optimalGuide.strategyLabel}
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeSet.optimalGuide.whyBestForTopic}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (speakingGuide) {
                        stopSpeaking();
                        setSpeakingGuide(false);
                      } else {
                        setSpeakingGuide(true);
                        const speech = `${activeSet.title}. Recommended method: ${activeSet.optimalGuide.strategyLabel}. ${activeSet.optimalGuide.quickSummary}`;
                        void speak(speech, { interrupt: true }).finally(() =>
                          setSpeakingGuide(false),
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                  >
                    {speakingGuide ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    {speakingGuide ? 'Stop' : 'Read Aloud'}
                  </button>
                </div>
              </div>

              {/* Format Switcher Bar */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Try another study format:
                </span>
                {GUIDE_STRATEGIES.map((strat) => {
                  const isCurrent = activeSet.optimalGuide.bestStrategy === strat.id;
                  return (
                    <button
                      key={strat.id}
                      type="button"
                      disabled={reformattingGuide || isCurrent}
                      onClick={() => void handleSwitchGuideStrategy(strat.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                        isCurrent
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-blue-400'
                      }`}
                    >
                      {strat.label}
                    </button>
                  );
                })}
                {reformattingGuide && (
                  <span className="inline-flex items-center gap-1 text-xs text-blue-700 dark:text-cyan-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Reformatting guide...
                  </span>
                )}
              </div>

              {/* Quick Summary */}
              <div className="space-y-1.5">
                <h5 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Executive Summary
                </h5>
                <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  <MathText text={activeSet.optimalGuide.quickSummary} />
                </div>
              </div>

              {/* Structured Sections */}
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                {activeSet.optimalGuide.sections.map((sec, idx) => (
                  <div key={idx} className="py-4 grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-4 space-y-1">
                      <p className="text-xs font-semibold text-blue-700 dark:text-cyan-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}. {sec.heading}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{sec.cueOrKey}</p>
                    </div>
                    <div className="md:col-span-8 space-y-2">
                      <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                        <MathText text={sec.content} />
                      </div>
                      {sec.exampleOrFormula && (
                        <div className="rounded-lg bg-slate-950 text-cyan-200 px-3 py-2 text-xs font-mono overflow-x-auto">
                          <MathText text={sec.exampleOrFormula} />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Comparison Table (if present) */}
              {activeSet.optimalGuide.comparisonTable &&
                activeSet.optimalGuide.comparisonTable.length > 0 && (
                  <div className="space-y-2">
                    <h5 className="text-sm font-bold text-slate-900 dark:text-white">
                      Quick Comparison Matrix
                    </h5>
                    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                          <tr>
                            <th className="px-3.5 py-2.5 font-semibold">Concept / Method</th>
                            <th className="px-3.5 py-2.5 font-semibold">Key Trait</th>
                            <th className="px-3.5 py-2.5 font-semibold">When to Use</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {activeSet.optimalGuide.comparisonTable.map((row, idx) => (
                            <tr key={idx}>
                              <td className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-white">
                                {row.item}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
                                <MathText text={row.keyTrait} />
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
                                <MathText text={row.whenToUse} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

              {/* Memory Shortcuts & Common Exam Mistakes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <h5 className="text-sm font-bold text-slate-900 dark:text-white">
                    Fast Memory Shortcuts
                  </h5>
                  <ul className="space-y-1.5 list-disc pl-4 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                    {activeSet.optimalGuide.memoryShortcuts.map((m, i) => (
                      <li key={i}>
                        <MathText text={m} />
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <h5 className="text-sm font-bold text-slate-900 dark:text-white">
                    Exam Traps &amp; Common Mistakes
                  </h5>
                  <ul className="space-y-1.5 list-disc pl-4 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                    {activeSet.optimalGuide.commonMistakes.map((m, i) => (
                      <li key={i}>
                        <MathText text={m} />
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* MODE 2: SM-2 SPACED REPETITION FLASHCARDS */}
          {studyMode === 'flashcards' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {(
                    [
                      { id: 'all', label: `All Cards (${activeSet.cards.length})` },
                      { id: 'due', label: `Due Now (${dueCount})` },
                      { id: 'hard', label: 'Needs Practice' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setSrsFilter(f.id);
                        setCardIndex(0);
                        setFlipped(false);
                        setShowHint(false);
                      }}
                      className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                        srsFilter === f.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Space = Flip · Keys 1–4 = Rate recall (SM-2 Spaced Repetition)
                </p>
              </div>

              {!currentCard ? (
                <div className="py-12 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                  <p className="text-base font-bold text-slate-900 dark:text-white">
                    You&apos;re all caught up for now!
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Every card in this filter is scheduled for future spaced-repetition review.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSrsFilter('all')}
                    className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold"
                  >
                    Practice All Cards
                  </button>
                </div>
              ) : (
                <div className="max-w-2xl mx-auto space-y-4">
                  {/* Card Counter & Stats */}
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      Card {Math.min(cardIndex + 1, srsCards.length)} of {srsCards.length}
                    </span>
                    <span>
                      Ease {currentCard.easeFactor.toFixed(2)} · Interval {currentCard.intervalDays}d ·
                      Reps {currentCard.repetitions}
                    </span>
                  </div>

                  {/* Interactive Flip Card */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setFlipped((v) => !v)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setFlipped((v) => !v);
                    }}
                    className="min-h-[260px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-6 sm:p-8 flex flex-col justify-between cursor-pointer select-none transition-transform hover:scale-[1.005]"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold">
                        {flipped ? 'Definition & Answer' : 'Term / Prompt'}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (speakingCard) {
                            stopSpeaking();
                            setSpeakingCard(false);
                          } else {
                            setSpeakingCard(true);
                            void speak(
                              flipped ? currentCard.definition : currentCard.term,
                              { interrupt: true },
                            ).finally(() => setSpeakingCard(false));
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                      >
                        {speakingCard ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                        Listen
                      </button>
                    </div>

                    <div className="my-6 text-center space-y-3">
                      {!flipped ? (
                        <>
                          <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
                            <MathText text={currentCard.term} />
                          </div>
                          {showHint && currentCard.hint && (
                            <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2 inline-block">
                              Hint: {currentCard.hint}
                            </p>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="text-base sm:text-lg text-slate-900 dark:text-slate-100 leading-relaxed">
                            <MathText text={currentCard.definition} />
                          </div>
                          {currentCard.exampleOrFormula && (
                            <div className="rounded-lg bg-slate-900 text-cyan-200 px-3 py-2 text-xs font-mono text-left overflow-x-auto">
                              <MathText text={currentCard.exampleOrFormula} />
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500">
                      {!flipped && currentCard.hint ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowHint((v) => !v);
                          }}
                          className="text-blue-700 dark:text-cyan-400 font-medium hover:underline"
                        >
                          {showHint ? 'Hide Hint' : 'Show Hint'}
                        </button>
                      ) : (
                        <span />
                      )}
                      <span>Click card or press Space to flip</span>
                    </div>
                  </div>

                  {/* SM-2 Rating Controls */}
                  {flipped ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          { rating: 'again', label: '1 · Again', cls: 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200' },
                          { rating: 'hard', label: '2 · Hard', cls: 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200' },
                          { rating: 'good', label: '3 · Good', cls: 'border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200' },
                          { rating: 'easy', label: '4 · Easy', cls: 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200' },
                        ] as const
                      ).map((btn) => (
                        <button
                          key={btn.rating}
                          type="button"
                          onClick={() => void handleRateSrsCard(btn.rating)}
                          className={`rounded-xl border px-3 py-2.5 text-center transition-colors hover:opacity-90 ${btn.cls}`}
                        >
                          <p className="text-xs font-bold">{btn.label}</p>
                          <p className="text-[11px] opacity-80 tabular-nums mt-0.5">
                            {previewSm2IntervalLabel(currentCard, btn.rating)}
                          </p>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => setFlipped(true)}
                        className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                      >
                        Reveal Answer
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* MODE 3: QUIZLET-STYLE TIMED MATCH GAME */}
          {studyMode === 'match' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    Term-to-Definition Match Game
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Click a Term and its matching Definition to clear the board. Wrong match adds +1.0s.
                  </p>
                </div>

                <div className="flex items-center gap-4 text-xs tabular-nums">
                  <span className="font-mono text-base font-bold text-blue-700 dark:text-cyan-400">
                    {(matchElapsedMs / 1000).toFixed(1)}s
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">Streak: {matchStreak}</span>
                  {typeof activeSet.bestMatchSeconds === 'number' && (
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                      <Trophy className="w-3.5 h-3.5" />
                      Best: {activeSet.bestMatchSeconds.toFixed(1)}s
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={startMatchRound}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    New Round
                  </button>
                </div>
              </div>

              {matchCompleted ? (
                <div className="py-10 text-center space-y-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                  <Trophy className="w-10 h-10 text-amber-500 mx-auto" />
                  <h5 className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                    Board Cleared in {(matchElapsedMs / 1000).toFixed(2)} seconds!
                  </h5>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {typeof activeSet.bestMatchSeconds === 'number'
                      ? `Personal Best saved to Firestore: ${activeSet.bestMatchSeconds.toFixed(2)}s`
                      : 'Great recall speed!'}
                  </p>
                  <button
                    type="button"
                    onClick={startMatchRound}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Play Again to Beat Your Time
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {matchTiles.map((tile) => {
                    const isSelected = selectedTileId === tile.tileId;
                    const isMismatch =
                      mismatchPair !== null &&
                      (mismatchPair[0] === tile.tileId || mismatchPair[1] === tile.tileId);

                    return (
                      <button
                        key={tile.tileId}
                        type="button"
                        disabled={tile.matched}
                        onClick={() => handleClickMatchTile(tile)}
                        className={`min-h-[104px] p-3 rounded-xl border text-left text-xs leading-relaxed transition-all flex flex-col justify-between ${
                          tile.matched
                            ? 'opacity-20 border-emerald-400 bg-emerald-50 dark:bg-emerald-950/20 cursor-default'
                            : isMismatch
                              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200'
                              : isSelected
                                ? 'border-blue-600 ring-2 ring-blue-600/30 bg-blue-50 dark:bg-blue-950/50 text-slate-900 dark:text-white'
                                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-blue-400 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <span className="text-[10px] font-semibold text-slate-400">
                          {tile.kind === 'term' ? 'Term' : 'Definition'}
                        </span>
                        <span className={tile.kind === 'term' ? 'font-bold' : 'font-normal'}>
                          <MathText text={tile.text} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* MODE 4: AUTO-GRADED MIXED PRACTICE TEST */}
          {studyMode === 'test' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    Mixed Practice Test ({visibleQuestions.length} Questions)
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Multiple Choice, True/False, and Written Recall auto-graded with explanations.
                  </p>
                </div>

                {testSubmitted && testScoreSummary && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                      Score: {testScoreSummary.correct} / {testScoreSummary.total} (
                      {Math.round((testScoreSummary.correct / Math.max(1, testScoreSummary.total)) * 100)}%)
                    </span>
                    {testScoreSummary.missed.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setMissedOnlyIds(testScoreSummary.missed);
                          setTestSubmitted(false);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold"
                      >
                        Retry Missed Only ({testScoreSummary.missed.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMissedOnlyIds(null);
                        setTestMcqAnswers({});
                        setTestTfAnswers({});
                        setTestWrittenAnswers({});
                        setTestSubmitted(false);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      Reset Test
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                {visibleQuestions.map((q, idx) => {
                  const isCorrect = testSubmitted ? evaluateQuestion(q) : null;
                  return (
                    <div
                      key={q.id}
                      className={`rounded-xl border p-4 space-y-3 ${
                        isCorrect === true
                          ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20'
                          : isCorrect === false
                            ? 'border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          <span className="text-slate-400 mr-1.5 tabular-nums">Q{idx + 1}.</span>
                          <MathText text={q.prompt} />
                        </div>
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {q.kind === 'mcq'
                            ? 'Multiple Choice'
                            : q.kind === 'true_false'
                              ? 'True / False'
                              : 'Written'}
                        </span>
                      </div>

                      {q.kind === 'mcq' && q.options && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, oIdx) => {
                            const picked = testMcqAnswers[q.id] === oIdx;
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                disabled={testSubmitted}
                                onClick={() =>
                                  setTestMcqAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                                }
                                className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                                  picked
                                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-950 dark:text-white font-semibold'
                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-400'
                                }`}
                              >
                                <MathText text={opt} />
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.kind === 'true_false' && (
                        <div className="flex items-center gap-2">
                          {[true, false].map((val) => {
                            const picked = testTfAnswers[q.id] === val;
                            return (
                              <button
                                key={String(val)}
                                type="button"
                                disabled={testSubmitted}
                                onClick={() =>
                                  setTestTfAnswers((prev) => ({ ...prev, [q.id]: val }))
                                }
                                className={`px-4 py-2 rounded-lg border text-xs font-semibold ${
                                  picked
                                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-950 dark:text-white'
                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {val ? 'True' : 'False'}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.kind === 'written' && (
                        <input
                          type="text"
                          disabled={testSubmitted}
                          value={testWrittenAnswers[q.id] || ''}
                          onChange={(e) =>
                            setTestWrittenAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder="Type your concise answer..."
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                      )}

                      {testSubmitted && (
                        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5 text-xs">
                          <p
                            className={`font-semibold ${
                              isCorrect
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {isCorrect
                              ? 'Correct'
                              : `Expected answer: ${q.expectedAnswer}`}
                          </p>
                          <div className="text-slate-700 dark:text-slate-300">
                            <MathText text={q.explanation} />
                          </div>
                          {!isCorrect && onCoachConcept && (
                            <button
                              type="button"
                              onClick={() =>
                                onCoachConcept(activeSet.courseCode, `${activeSet.title}: ${q.prompt}`)
                              }
                              className="text-blue-700 dark:text-cyan-400 font-semibold hover:underline"
                            >
                              Practice this concept with Mastery Coach →
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {!testSubmitted && visibleQuestions.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setTestSubmitted(true)}
                    className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                  >
                    Grade Practice Test
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
