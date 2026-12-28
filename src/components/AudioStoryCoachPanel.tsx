import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  BookOpen,
  Check,
  ExternalLink,
  Flame,
  Headphones,
  History,
  Loader2,
  Mic,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MathText } from './MathText';
import { safeFetchJson } from '../lib/safeFetchJson';
import type {
  AudioLessonPersona,
  AudioLessonTurn,
  AudioLessonVoice,
  Course,
  LearnerStyle,
  LectureAnalysis,
  ModuleGuide,
  RecommendedResourceLink,
  SmartNoteCard,
  VoiceLessonSession,
} from '../types';

interface AudioStoryCoachPanelProps {
  courses: Course[];
  lectures: LectureAnalysis[];
  modules: ModuleGuide[];
  voiceSessions: VoiceLessonSession[];
  initialTopicRequest?: { courseCode?: string; topic: string } | null;
  onClearInitialTopicRequest?: () => void;
  onCreateSession: (session: Omit<VoiceLessonSession, 'id' | 'createdAt'>) => Promise<string>;
  onUpdateSession: (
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
  onDeleteSession: (lessonId: string) => Promise<void>;
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onOpenResourceLibrary?: (query?: string) => void;
}

const PERSONA_OPTIONS: Array<{
  id: AudioLessonPersona;
  label: string;
  tagline: string;
  ttsStyle: string;
}> = [
  {
    id: 'gossip',
    label: 'Juicy Gossip',
    tagline: 'Playful bestie tea & memorable drama between concepts',
    ttsStyle:
      'Speak like an expressive, warm friend spilling unforgettable tea—playful timing, lively pitch shifts, crystal clear.',
  },
  {
    id: 'mc',
    label: 'Event MC',
    tagline: 'Charismatic stage host energy on beat',
    ttsStyle:
      'Deliver like an upbeat stage MC—punchy emphasis on main points, rhythmic flow, warm crowd energy.',
  },
  {
    id: 'sports',
    label: 'World Cup / Olympics',
    tagline: 'High-stakes championship play-by-play call',
    ttsStyle:
      'Deliver like a thrilling World Cup or Olympic sports broadcaster—dynamic build-up, vivid play-by-play excitement.',
  },
  {
    id: 'storyteller',
    label: 'Storyteller',
    tagline: 'Cinematic narrative movie in your head',
    ttsStyle:
      'Speak like an engaging documentary narrator—warm, vivid imagery, smooth dramatic pauses.',
  },
  {
    id: 'mentor',
    label: 'Calm Friend',
    tagline: 'Patient, everyday plain-English tutoring',
    ttsStyle:
      'Speak calmly, clearly, and encouragingly like a helpful friend explaining one step at a time.',
  },
];

const LEARNER_STYLE_OPTIONS: Array<{
  id: LearnerStyle;
  label: string;
  hint: string;
}> = [
  { id: 'auditory', label: 'Auditory (Listen)', hint: 'Spoken hooks, rhythm & quick Q&A' },
  { id: 'visual', label: 'Visual (Picture It)', hint: 'Mental models, shapes & flow imagery' },
  { id: 'hands_on', label: 'Hands-On (Build)', hint: 'Mini code, SQL & Python experiments' },
  { id: 'reading', label: 'Structured Notes', hint: 'Clear numbered takeaways & rules' },
];

const VOICE_OPTIONS: Array<{ id: AudioLessonVoice; label: string }> = [
  { id: 'Kore', label: 'Kore (Crisp & Expressive)' },
  { id: 'Puck', label: 'Puck (Upbeat & Lively)' },
  { id: 'Zephyr', label: 'Zephyr (Warm & Natural)' },
  { id: 'Aoede', label: 'Aoede (Bright & Engaging)' },
  { id: 'Charon', label: 'Charon (Deep Broadcast)' },
  { id: 'Fenrir', label: 'Fenrir (Bold Announcer)' },
];

const SPEED_PRESETS = [0.75, 0.9, 1.0, 1.15, 1.3, 1.5];

const STARTER_TOPICS = [
  { label: 'Statistics: Mean, Variance & Outliers', courseCode: 'STAT101' },
  { label: 'Python: Loops, Lists & File Handling', courseCode: 'AIL1002' },
  { label: 'SQL: SELECT, WHERE & Table JOINs', courseCode: 'DSA101' },
  { label: 'React: Components, State & useEffect', courseCode: 'ALL' },
  { label: 'AI & NLP: How Transformers Pay Attention', courseCode: 'AIL1001' },
];

function stripSpeechNoise(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' See the code snippet on screen. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\$\$?([^$]+)\$\$?/g, '$1')
    .replace(/[#*_>~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function AudioStoryCoachPanel({
  courses,
  lectures,
  modules,
  voiceSessions,
  initialTopicRequest,
  onClearInitialTopicRequest,
  onCreateSession,
  onUpdateSession,
  onDeleteSession,
  onSaveSmartNote,
  onOpenResourceLibrary,
}: AudioStoryCoachPanelProps) {
  const [courseCode, setCourseCode] = useState<string>('ALL');
  const [topicInput, setTopicInput] = useState<string>('');
  const [persona, setPersona] = useState<AudioLessonPersona>('gossip');
  const [learnerStyle, setLearnerStyle] = useState<LearnerStyle>('auditory');
  const [voiceName, setVoiceName] = useState<AudioLessonVoice>('Kore');
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(true);
  const [useHdVoice, setUseHdVoice] = useState<boolean>(true);

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [questionInput, setQuestionInput] = useState<string>('');
  const [generating, setGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Audio playback & full conversation replay state
  const [audioLoadingTurnId, setAudioLoadingTurnId] = useState<string | null>(null);
  const [speakingTurnId, setSpeakingTurnId] = useState<string | null>(null);
  const [replayActiveSessionId, setReplayActiveSessionId] = useState<string | null>(null);

  // Mic dictation state
  const [micState, setMicState] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [savedNoteTurnId, setSavedNoteTurnId] = useState<string | null>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const playbackSpeedRef = useRef<number>(playbackSpeed);
  const replayAbortRef = useRef<boolean>(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<Blob[]>([]);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
    if (audioElRef.current) {
      audioElRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  const activeSession = useMemo(
    () => voiceSessions.find((s) => s.id === activeSessionId) || null,
    [voiceSessions, activeSessionId],
  );

  // Select latest session on initial load if none picked yet
  useEffect(() => {
    if (!activeSessionId && voiceSessions.length > 0 && !initialTopicRequest) {
      const latest = voiceSessions[0];
      setActiveSessionId(latest.id);
      setPersona(latest.persona);
      setLearnerStyle(latest.learnerStyle);
      setVoiceName(latest.voiceName);
      setPlaybackSpeed(latest.playbackSpeed || 1.0);
      setCourseCode(latest.courseCode || 'ALL');
      setTopicInput(latest.topic || '');
    }
  }, [voiceSessions, activeSessionId, initialTopicRequest]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSession?.turns.length, generating]);

  const stopAllAudio = useCallback(() => {
    replayAbortRef.current = true;
    setReplayActiveSessionId(null);

    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.onended = null;
        audioElRef.current.onerror = null;
        audioElRef.current.src = '';
      } catch {
        // ignore audio teardown errors
      }
      audioElRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingTurnId(null);
    setAudioLoadingTurnId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopAllAudio();
    };
  }, [stopAllAudio]);

  const speakWithBrowserFallback = useCallback((text: string): Promise<void> => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(stripSpeechNoise(text));
      utterance.rate = playbackSpeedRef.current;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
    });
  }, []);

  const playTurnAudio = useCallback(
    async (
      turn: AudioLessonTurn,
      options?: {
        voiceOverride?: AudioLessonVoice;
        personaOverride?: AudioLessonPersona;
        prefixText?: string;
        keepReplayRunning?: boolean;
      },
    ): Promise<boolean> => {
      if (!options?.keepReplayRunning) {
        stopAllAudio();
      } else {
        if (audioElRef.current) {
          audioElRef.current.pause();
          audioElRef.current = null;
        }
        if (audioUrlRef.current) {
          URL.revokeObjectURL(audioUrlRef.current);
          audioUrlRef.current = null;
        }
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      }

      const rawText = turn.spokenScript || turn.text;
      const speechText = stripSpeechNoise(
        options?.prefixText ? `${options.prefixText} ${rawText}` : rawText,
      ).slice(0, 3400);
      if (!speechText) return true;

      const targetPersona = options?.personaOverride || turn.personaUsed || persona;
      const personaMeta = PERSONA_OPTIONS.find((p) => p.id === targetPersona);
      const targetVoice =
        options?.voiceOverride ||
        (turn.role === 'user' ? 'Charon' : voiceName);

      setAudioLoadingTurnId(turn.id);

      try {
        if (useHdVoice) {
          const { ok, data } = await safeFetchJson<{
            mimeType: string;
            audioBase64: string;
          }>('/api/tts/speak', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: speechText,
              voiceName: targetVoice,
              style:
                turn.role === 'user'
                  ? 'Read back what the student asked clearly and naturally.'
                  : personaMeta?.ttsStyle || '',
            }),
          });

          if (ok && data.audioBase64) {
            const binary = atob(data.audioBase64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
              bytes[i] = binary.charCodeAt(i);
            }
            const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
            const url = URL.createObjectURL(blob);
            audioUrlRef.current = url;

            const audio = new Audio(url);
            audio.playbackRate = playbackSpeedRef.current;
            audioElRef.current = audio;
            setAudioLoadingTurnId(null);
            setSpeakingTurnId(turn.id);

            await new Promise<void>((resolve) => {
              audio.onended = () => resolve();
              audio.onerror = () => resolve();
              audio.play().catch(() => resolve());
            });

            if (audioUrlRef.current === url) {
              URL.revokeObjectURL(url);
              audioUrlRef.current = null;
            }
            setSpeakingTurnId((prev) => (prev === turn.id ? null : prev));
            return true;
          }
        }
      } catch {
        // Fall through cleanly to browser speech synthesis
      }

      setAudioLoadingTurnId(null);
      setSpeakingTurnId(turn.id);
      await speakWithBrowserFallback(speechText);
      setSpeakingTurnId((prev) => (prev === turn.id ? null : prev));
      return true;
    },
    [persona, voiceName, useHdVoice, stopAllAudio, speakWithBrowserFallback],
  );

  const replaySessionConversation = useCallback(
    async (session: VoiceLessonSession, startIdx = 0) => {
      if (!session.turns || session.turns.length === 0) return;
      stopAllAudio();
      setActiveSessionId(session.id);
      replayAbortRef.current = false;
      setReplayActiveSessionId(session.id);

      for (let i = startIdx; i < session.turns.length; i++) {
        if (replayAbortRef.current) break;
        const turn = session.turns[i];
        const prefix = turn.role === 'user' ? 'You asked:' : '';
        await playTurnAudio(turn, {
          voiceOverride: turn.role === 'user' ? 'Charon' : session.voiceName,
          personaOverride: turn.personaUsed || session.persona,
          prefixText: prefix,
          keepReplayRunning: true,
        });
        if (replayAbortRef.current) break;
      }

      if (!replayAbortRef.current) {
        setReplayActiveSessionId(null);
        setSpeakingTurnId(null);
      }
    },
    [playTurnAudio, stopAllAudio],
  );

  const generateLessonTurn = useCallback(
    async (opts: {
      topicOverride?: string;
      courseOverride?: string;
      questionOverride?: string;
      resumeSession?: VoiceLessonSession | null;
      startFreshSession?: boolean;
    }) => {
      if (generating) return;
      setErrorMsg(null);

      const targetSession =
        opts.startFreshSession ? null : opts.resumeSession ?? activeSession;
      const effectiveTopic = (
        opts.topicOverride ??
        targetSession?.topic ??
        topicInput
      ).trim();
      const effectiveCourse = opts.courseOverride ?? targetSession?.courseCode ?? courseCode;
      const effectiveQuestion = (opts.questionOverride ?? '').trim();

      if (!effectiveTopic && !effectiveQuestion && voiceSessions.length === 0) {
        setErrorMsg('Enter any topic (e.g., Statistics, Python loops, SQL JOINs) or pick one above.');
        return;
      }

      setGenerating(true);
      const userTurnText =
        effectiveQuestion ||
        (opts.resumeSession
          ? `Let's pick up right where we left off on "${effectiveTopic}"!`
          : `Explain "${effectiveTopic}" using ${PERSONA_OPTIONS.find((p) => p.id === persona)?.label || 'Story'} mode.`);

      const nowIso = new Date().toISOString();
      const userTurn: AudioLessonTurn = {
        id: `u_${Date.now()}`,
        role: 'user',
        text: userTurnText,
        createdAt: nowIso,
      };

      const existingTurns = targetSession?.turns || [];
      const nextWithUser = [...existingTurns, userTurn];

      try {
        const previousMemoryPayload = voiceSessions.slice(0, 4).map((s) => ({
          id: s.id,
          title: s.title,
          topic: s.topic,
          courseCode: s.courseCode,
          lastSummary: s.lastSummary,
          turns: s.turns.slice(-4).map((t) => ({ role: t.role, text: t.text })),
        }));

        const { ok, data } = await safeFetchJson<{
          sessionTitle: string;
          spokenScript: string;
          writtenBreakdown: string;
          memorySummary: string;
          followUpPrompts?: string[];
          recommendedLinks?: RecommendedResourceLink[];
        }>('/api/audio-lesson/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: effectiveTopic || voiceSessions[0]?.topic || 'Coding & AI Foundations',
            courseCode: effectiveCourse,
            persona,
            learnerStyle,
            question: effectiveQuestion,
            resumeMode: Boolean(opts.resumeSession) || /where we left off|continue|pick up|last time/i.test(effectiveQuestion),
            currentTurns: nextWithUser.slice(-12),
            previousSessions: previousMemoryPayload,
            lectures: lectures.slice(0, 6).map((l) => ({
              courseCode: l.courseCode,
              title: l.title,
              plainEnglishSummary: l.plainEnglishSummary,
            })),
            modules: modules.slice(0, 6).map((m) => ({
              courseCode: m.courseCode,
              title: m.title,
              overview: m.overview,
            })),
          }),
        });

        if (!ok || !data.spokenScript) {
          throw new Error(data.error || 'Could not generate spoken lesson.');
        }

        const assistantTurn: AudioLessonTurn = {
          id: `a_${Date.now() + 1}`,
          role: 'assistant',
          text: data.writtenBreakdown || data.spokenScript,
          spokenScript: data.spokenScript,
          personaUsed: persona,
          createdAt: new Date().toISOString(),
          suggestedLinks: Array.isArray(data.recommendedLinks) ? data.recommendedLinks : [],
        };

        const updatedTurns = [...nextWithUser, assistantTurn];
        const summary = data.memorySummary || effectiveTopic;

        if (targetSession) {
          await onUpdateSession(targetSession.id, {
            title: data.sessionTitle || targetSession.title,
            persona,
            learnerStyle,
            voiceName,
            playbackSpeed,
            lastSummary: summary,
            turns: updatedTurns,
          });
          setActiveSessionId(targetSession.id);
        } else {
          const newId = await onCreateSession({
            title: data.sessionTitle || effectiveTopic || 'Voice Lesson',
            courseCode: effectiveCourse || 'GENERAL',
            topic: effectiveTopic || data.sessionTitle || 'Study Session',
            persona,
            learnerStyle,
            voiceName,
            playbackSpeed,
            lastSummary: summary,
            turns: updatedTurns,
          });
          setActiveSessionId(newId);
        }

        setTopicInput(effectiveTopic || data.sessionTitle || '');
        setQuestionInput('');

        if (autoSpeak) {
          void playTurnAudio(assistantTurn);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to generate audio lesson.');
      } finally {
        setGenerating(false);
      }
    },
    [
      generating,
      activeSession,
      topicInput,
      courseCode,
      voiceSessions,
      persona,
      learnerStyle,
      voiceName,
      playbackSpeed,
      lectures,
      modules,
      autoSpeak,
      onUpdateSession,
      onCreateSession,
      playTurnAudio,
    ],
  );

  // Handle launches coming from Resource Library or elsewhere
  useEffect(() => {
    if (initialTopicRequest && initialTopicRequest.topic) {
      const nextTopic = initialTopicRequest.topic;
      const nextCourse = initialTopicRequest.courseCode || 'ALL';
      setTopicInput(nextTopic);
      setCourseCode(nextCourse);
      void generateLessonTurn({
        topicOverride: nextTopic,
        courseOverride: nextCourse,
        startFreshSession: true,
      });
      onClearInitialTopicRequest?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTopicRequest]);

  const toggleMicAsk = async () => {
    if (micState === 'recording') {
      mediaRecorderRef.current?.stop();
      return;
    }
    if (micState === 'transcribing') return;
    setErrorMsg(null);
    stopAllAudio();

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
      mediaRecorderRef.current = recorder;
      micChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) micChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(micChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size === 0) {
          setMicState('idle');
          return;
        }
        setMicState('transcribing');
        try {
          const fd = new FormData();
          fd.append('audio', blob, 'voice-question.webm');
          const { ok, data } = await safeFetchJson<{ transcript: string }>(
            '/api/audio/transcribe',
            { method: 'POST', body: fd },
          );
          if (!ok || !data.transcript) {
            throw new Error(data.error || 'Could not transcribe voice question.');
          }
          const spokenQuestion = data.transcript.trim();
          setQuestionInput(spokenQuestion);
          void generateLessonTurn({
            questionOverride: spokenQuestion,
          });
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Voice question failed.');
        } finally {
          setMicState('idle');
        }
      };

      recorder.start(250);
      setMicState('recording');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Allow microphone access to ask aloud.');
      setMicState('idle');
    }
  };

  const materialTopics = useMemo(() => {
    const items: Array<{ label: string; courseCode: string; topic: string }> = [];
    for (const l of lectures.slice(0, 6)) {
      items.push({ label: `${l.courseCode}: ${l.title}`, courseCode: l.courseCode, topic: l.title });
    }
    for (const m of modules.slice(0, 6)) {
      items.push({ label: `${m.courseCode}: ${m.title}`, courseCode: m.courseCode, topic: m.title });
    }
    return items;
  }, [lectures, modules]);

  const mostRecentSession = voiceSessions[0] || null;

  return (
    <div className="space-y-5">
      {/* Studio Controls Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/10 border border-blue-600/20 flex items-center justify-center text-blue-700 shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                Auditory Story Studio &amp; Memory Voice Tutor
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Hear complex coding, statistics, or AI lessons told as juicy gossip, a hype stage MC,
                or a World Cup broadcast—with customizable voices, speed, full replay, and memory
                across sessions.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {mostRecentSession && (
              <button
                type="button"
                disabled={generating}
                onClick={() => {
                  setPersona(mostRecentSession.persona);
                  setLearnerStyle(mostRecentSession.learnerStyle);
                  setVoiceName(mostRecentSession.voiceName);
                  setPlaybackSpeed(mostRecentSession.playbackSpeed || 1.0);
                  void generateLessonTurn({ resumeSession: mostRecentSession });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Pick Up Where We Left Off
              </button>
            )}

            {mostRecentSession && (
              <button
                type="button"
                onClick={() => {
                  if (replayActiveSessionId === mostRecentSession.id) {
                    stopAllAudio();
                  } else {
                    void replaySessionConversation(mostRecentSession);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium whitespace-nowrap shrink-0"
              >
                {replayActiveSessionId === mostRecentSession.id ? (
                  <>
                    <Square className="w-3.5 h-3.5 text-red-600 fill-current" />
                    Stop Replay
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-blue-700" />
                    Replay Last Chat
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Row 1: Delivery Persona Modes */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-700">1. Choose How It&apos;s Told</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {PERSONA_OPTIONS.map((p) => {
              const selected = persona === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPersona(p.id)}
                  className={`text-left rounded-xl border p-2.5 transition-colors ${
                    selected
                      ? 'bg-blue-50 border-blue-500 text-blue-950'
                      : 'bg-slate-50/70 border-slate-200 text-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    {p.id === 'gossip' && <Flame className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                    {p.id === 'mc' && <Radio className="w-3.5 h-3.5 text-violet-600 shrink-0" />}
                    {p.id === 'sports' && <Trophy className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                    {p.id === 'storyteller' && (
                      <Sparkles className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                    )}
                    {p.id === 'mentor' && (
                      <Headphones className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    )}
                    <span>{p.label}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-snug">{p.tagline}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 2: Learner Style + Voice + Playback Speed */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1">
          <div className="lg:col-span-5 space-y-1.5">
            <span className="block text-xs font-semibold text-slate-700">
              2. Learner Type Accommodation
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {LEARNER_STYLE_OPTIONS.map((ls) => (
                <button
                  key={ls.id}
                  type="button"
                  onClick={() => setLearnerStyle(ls.id)}
                  title={ls.hint}
                  className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                    learnerStyle === ls.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-[11px] font-semibold truncate">{ls.label}</p>
                  <p
                    className={`text-[10px] truncate ${
                      learnerStyle === ls.id ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {ls.hint}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3 space-y-1.5">
            <label htmlFor="audio-story-voice" className="block text-xs font-semibold text-slate-700">
              3. Narrator Voice
            </label>
            <select
              id="audio-story-voice"
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value as AudioLessonVoice)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-600">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSpeak}
                  onChange={(e) => setAutoSpeak(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Auto-speak replies
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useHdVoice}
                  onChange={(e) => setUseHdVoice(e.target.checked)}
                  className="rounded border-slate-300"
                />
                HD AI Voice
              </label>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">4. Speaking Speed</span>
              <span className="font-mono font-semibold text-blue-700 tabular-nums">
                {playbackSpeed.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.65}
              step={0.05}
              value={playbackSpeed}
              onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
              aria-label="Adjust speaking speed"
              className="w-full accent-blue-700"
            />
            <div className="flex flex-wrap items-center gap-1">
              {SPEED_PRESETS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaybackSpeed(spd)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors ${
                    Math.abs(playbackSpeed - spd) < 0.03
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 3: Topic / Uploaded Material Launcher */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void generateLessonTurn({
              topicOverride: topicInput,
              startFreshSession: true,
            });
          }}
          className="pt-2 border-t border-slate-200 space-y-2.5"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <select
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              aria-label="Select course"
              className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              <option value="ALL">All Topics &amp; Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code} · {c.title}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder="What do you want spoken simply? e.g., Standard Deviation, Python Dictionaries, React Hooks, SQL JOINs..."
              className="md:col-span-7 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400"
            />

            <button
              type="submit"
              disabled={generating || !topicInput.trim()}
              className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {generating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              Speak Lesson
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 mr-1">Quick Lessons:</span>
            {STARTER_TOPICS.map((st) => (
              <button
                key={st.label}
                type="button"
                disabled={generating}
                onClick={() => {
                  setTopicInput(st.label);
                  setCourseCode(st.courseCode);
                  void generateLessonTurn({
                    topicOverride: st.label,
                    courseOverride: st.courseCode,
                    startFreshSession: true,
                  });
                }}
                className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-[11px] font-medium text-slate-700 transition-colors"
              >
                {st.label}
              </button>
            ))}

            {materialTopics.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  const chosen = materialTopics[Number(e.target.value)];
                  if (!chosen) return;
                  setTopicInput(chosen.topic);
                  setCourseCode(chosen.courseCode);
                  void generateLessonTurn({
                    topicOverride: chosen.topic,
                    courseOverride: chosen.courseCode,
                    startFreshSession: true,
                  });
                }}
                aria-label="Pick from your uploaded lectures or PDFs"
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] text-slate-800"
              >
                <option value="">Or explain my uploaded file...</option>
                {materialTopics.map((m, idx) => (
                  <option key={`${m.label}_${idx}`} value={idx}>
                    {m.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </form>

        {errorMsg && (
          <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Main Split: Conversation Player + Saved Sessions Memory Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Conversation & Voice Stage */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col min-h-[480px]">
          {/* Active Session Banner */}
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {activeSession ? activeSession.title : 'Ready for a Spoken Lesson'}
              </p>
              <p className="text-[11px] text-slate-600 truncate">
                {activeSession
                  ? `${activeSession.courseCode} · ${PERSONA_OPTIONS.find((p) => p.id === activeSession.persona)?.label || 'Story'} · Memory: ${activeSession.lastSummary || 'Saved'}`
                  : 'Every spoken lesson and question you ask is remembered for next time'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {(speakingTurnId || audioLoadingTurnId || replayActiveSessionId) && (
                <button
                  type="button"
                  onClick={stopAllAudio}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  Stop Audio
                </button>
              )}

              {activeSession && activeSession.turns.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (replayActiveSessionId === activeSession.id) {
                      stopAllAudio();
                    } else {
                      void replaySessionConversation(activeSession);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 whitespace-nowrap"
                >
                  {replayActiveSessionId === activeSession.id ? (
                    <>
                      <Pause className="w-3.5 h-3.5 text-red-600" />
                      Stop Replay
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 text-blue-700" />
                      Replay Session
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Turns Feed */}
          <div className="flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto max-h-[540px]">
            {!activeSession || activeSession.turns.length === 0 ? (
              <div className="py-12 text-center space-y-3 max-w-lg mx-auto">
                <Headphones className="w-9 h-9 text-blue-700 mx-auto" />
                <h3 className="text-base font-semibold text-slate-900">
                  Learn by Listening, Not Staring at Dense Textbooks
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Pick a delivery style above like <strong>Juicy Gossip</strong> or{' '}
                  <strong>World Cup Broadcaster</strong>, choose any topic (Statistics, Python,
                  React, SQL, HTML/CSS), and talk back naturally. Everything you say is saved so you
                  can replay the conversation or say &ldquo;Let&apos;s begin where we left off&rdquo;
                  next week.
                </p>
              </div>
            ) : (
              activeSession.turns.map((turn, idx) => {
                const isSpeaking = speakingTurnId === turn.id;
                const isAudioLoading = audioLoadingTurnId === turn.id;
                const isUser = turn.role === 'user';

                return (
                  <div
                    key={turn.id || idx}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-3xl rounded-xl px-4 py-3 space-y-2.5 transition-shadow ${
                        isUser
                          ? 'bg-blue-700 text-white'
                          : isSpeaking
                            ? 'bg-amber-50/90 border border-amber-400 text-slate-900 shadow-sm'
                            : 'bg-slate-50 border border-slate-200 text-slate-900'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold opacity-80">
                          {isUser
                            ? 'You'
                            : `${PERSONA_OPTIONS.find((p) => p.id === (turn.personaUsed || persona))?.label || 'Coach'} · Spoken Note`}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (isSpeaking) {
                                stopAllAudio();
                              } else {
                                void playTurnAudio(turn);
                              }
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                              isUser
                                ? 'bg-blue-600 hover:bg-blue-500 text-white'
                                : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-800'
                            }`}
                          >
                            {isAudioLoading ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : isSpeaking ? (
                              <Square className="w-3 h-3 fill-current text-red-600" />
                            ) : (
                              <Volume2 className="w-3 h-3" />
                            )}
                            {isAudioLoading ? 'Loading...' : isSpeaking ? 'Stop' : 'Speak'}
                          </button>

                          {!isUser && (
                            <button
                              type="button"
                              onClick={async () => {
                                await onSaveSmartNote({
                                  courseCode: activeSession.courseCode || 'GENERAL',
                                  title: `${activeSession.topic} (Audio Lesson)`,
                                  cardType: 'note',
                                  colorTag: 'amber',
                                  pinned: false,
                                  content: `${turn.text}\n\n---\nSpoken Version:\n${turn.spokenScript || ''}`,
                                  codeLanguage: 'python',
                                  codeSettings: {
                                    theme: 'dark',
                                    showLineNumbers: true,
                                    wordWrap: true,
                                    fontSize: 'md',
                                  },
                                  checklistItems: [],
                                  keywords: ['audio-lesson', activeSession.persona],
                                  reminderAt: '',
                                  sourceLabel: 'Auditory Story Coach',
                                  taxonomyFolder: 'School',
                                });
                                setSavedNoteTurnId(turn.id);
                                window.setTimeout(() => setSavedNoteTurnId(null), 1800);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-medium text-slate-700"
                            >
                              {savedNoteTurnId === turn.id ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <BookmarkPlus className="w-3 h-3" />
                              )}
                              {savedNoteTurnId === turn.id ? 'Saved' : 'Save Note'}
                            </button>
                          )}
                        </div>
                      </div>

                      <MathText text={turn.text} className="text-sm leading-relaxed" />

                      {!isUser && turn.suggestedLinks && turn.suggestedLinks.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-600">
                              Verified Learning Links (W3Schools &amp; Official Docs):
                            </span>
                            {onOpenResourceLibrary && (
                              <button
                                type="button"
                                onClick={() => onOpenResourceLibrary(activeSession.topic)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                              >
                                <BookOpen className="w-3 h-3" />
                                Browse Full Dev Library
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {turn.suggestedLinks.map((lnk) => (
                              <a
                                key={lnk.url}
                                href={lnk.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-blue-400 text-xs font-medium text-blue-700"
                              >
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                <span>{lnk.title}</span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {generating && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                Crafting spoken lesson in{' '}
                {PERSONA_OPTIONS.find((p) => p.id === persona)?.label || 'Story'} style...
              </div>
            )}
            <div ref={threadEndRef} />
          </div>

          {/* Interactive Voice & Text Ask Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!questionInput.trim()) return;
              void generateLessonTurn({ questionOverride: questionInput });
            }}
            className="p-3.5 border-t border-slate-200 bg-white space-y-2"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                "Wait, slow down and break that down simpler",
                "Give me a sports/real-world example of this",
                "Let's begin where we left off last time",
              ].map((nudge) => (
                <button
                  key={nudge}
                  type="button"
                  disabled={generating}
                  onClick={() => void generateLessonTurn({ questionOverride: nudge })}
                  className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-[11px] font-medium text-slate-700 transition-colors"
                >
                  {nudge}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={micState === 'transcribing' || generating}
                onClick={() => void toggleMicAsk()}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  micState === 'recording'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {micState === 'transcribing' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : micState === 'recording' ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Mic className="w-3.5 h-3.5 text-blue-700" />
                )}
                {micState === 'recording'
                  ? 'Stop & Ask'
                  : micState === 'transcribing'
                    ? 'Listening...'
                    : 'Ask Aloud'}
              </button>

              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="Ask a follow-up question or say 'Let's pick up where we left off on statistics'..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm text-slate-900 bg-white"
              />

              <button
                type="submit"
                disabled={generating || !questionInput.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Ask
              </button>
            </div>
          </form>
        </div>

        {/* Saved Memory & Conversation Replay Sidebar */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-blue-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                Saved Voice History ({voiceSessions.length})
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">Memory &amp; Replay</span>
          </div>

          {voiceSessions.length === 0 ? (
            <div className="py-10 text-center space-y-2 text-xs text-slate-500">
              <p>No saved voice conversations yet.</p>
              <p>Click &ldquo;Speak Lesson&rdquo; to start your first saved auditory session.</p>
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto max-h-[540px] pr-0.5">
              {voiceSessions.map((sess) => {
                const isSelected = sess.id === activeSessionId;
                const isReplaying = replayActiveSessionId === sess.id;
                return (
                  <div
                    key={sess.id}
                    className={`rounded-xl border p-3 space-y-2 transition-colors ${
                      isSelected
                        ? 'bg-blue-50/70 border-blue-400'
                        : 'bg-slate-50/60 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSessionId(sess.id);
                          setPersona(sess.persona);
                          setLearnerStyle(sess.learnerStyle);
                          setVoiceName(sess.voiceName);
                          setPlaybackSpeed(sess.playbackSpeed || 1.0);
                          setCourseCode(sess.courseCode || 'ALL');
                          setTopicInput(sess.topic);
                        }}
                        className="text-left min-w-0 flex-1"
                      >
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {sess.title}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {sess.courseCode} · {sess.turns.length} turn
                          {sess.turns.length === 1 ? '' : 's'} ·{' '}
                          {PERSONA_OPTIONS.find((p) => p.id === sess.persona)?.label || sess.persona}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (activeSessionId === sess.id) setActiveSessionId(null);
                          void onDeleteSession(sess.id);
                        }}
                        title="Delete saved conversation"
                        className="p-1 text-slate-400 hover:text-red-700 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {sess.lastSummary && (
                      <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">
                        {sess.lastSummary}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (isReplaying) {
                            stopAllAudio();
                          } else {
                            void replaySessionConversation(sess);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-medium text-slate-800"
                      >
                        {isReplaying ? (
                          <>
                            <Square className="w-3 h-3 text-red-600 fill-current" />
                            Stop
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3 text-blue-700" />
                            Replay Audio
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={generating}
                        onClick={() => {
                          setActiveSessionId(sess.id);
                          setPersona(sess.persona);
                          setLearnerStyle(sess.learnerStyle);
                          setVoiceName(sess.voiceName);
                          setPlaybackSpeed(sess.playbackSpeed || 1.0);
                          void generateLessonTurn({ resumeSession: sess });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-medium disabled:opacity-50"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Resume Here
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
