import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  BookmarkPlus,
  Check,
  Copy,
  FileAudio,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  Square,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { safeFetchJson } from '../lib/safeFetchJson';
import type { Course, SmartNoteCard, VoiceLessonSession } from '../types';

interface LiveVoiceTutorPanelProps {
  courses: Course[];
  voiceSessions?: VoiceLessonSession[];
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onSendTranscriptToChat?: (text: string, courseCode: string) => void;
}

interface LiveTranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

const LIVE_VOICES = [
  { id: 'Zephyr', label: 'Zephyr (Warm & Clear)' },
  { id: 'Kore', label: 'Kore (Crisp & Focused)' },
  { id: 'Puck', label: 'Puck (Energetic & Upbeat)' },
  { id: 'Charon', label: 'Charon (Calm & Deep)' },
  { id: 'Fenrir', label: 'Fenrir (Bold & Direct)' },
] as const;

const LIVE_ROLES = [
  {
    id: 'tutor',
    label: 'Friendly AI Study Coach',
    instruction:
      'You are StudyTrack AI, an encouraging, concise college study coach. Explain AI, coding, and math concepts aloud in plain English using vivid analogies, check understanding with short follow-up questions, and keep spoken responses natural and well-paced.',
  },
  {
    id: 'interview',
    label: 'Oral Exam & Viva Examiner',
    instruction:
      'You are a supportive technical viva examiner. Ask one focused conceptual question at a time about the student’s chosen course, listen to their spoken answer, give quick constructive feedback, and probe deeper.',
  },
  {
    id: 'rubberduck',
    label: 'Code Debugging Partner',
    instruction:
      'You are a sharp pair-programming partner. Help the student talk through bugs, algorithms, and architecture aloud, identify root causes step-by-step, and suggest concrete fixes cleanly.',
  },
] as const;

function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === 16000) return input;
  const ratio = inputSampleRate / 16000;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    result[i] = count > 0 ? sum / count : input[Math.min(start, input.length - 1)];
  }
  return result;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const bytes = new Uint8Array(float32.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    const sample = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(i * 2, sample, true);
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function pcm24Base64ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(len / 2);
  const float32 = new Float32Array(new ArrayBuffer(sampleCount * 4));
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export function LiveVoiceTutorPanel({
  courses,
  voiceSessions = [],
  onSaveSmartNote,
  onSendTranscriptToChat,
}: LiveVoiceTutorPanelProps) {
  // --- Live Voice Session (gemini-3.8-live) ---
  const [selectedVoice, setSelectedVoice] = useState<string>('Zephyr');
  const [selectedRoleId, setSelectedRoleId] = useState<string>('tutor');
  const [selectedCourse, setSelectedCourse] = useState<string>('ALL');
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [liveEntries, setLiveEntries] = useState<LiveTranscriptEntry[]>([]);
  const [textNudge, setTextNudge] = useState('');
  const [savedLiveNote, setSavedLiveNote] = useState(false);

  // Refs to prevent stale closures in onaudioprocess & WebSocket callbacks
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const micMutedRef = useRef<boolean>(false);
  const speakerMutedRef = useRef<boolean>(false);
  const liveReadyRef = useRef<boolean>(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // --- Microphone Audio Transcription Studio (gemini-3.5-transcribe) ---
  const [recState, setRecState] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [recSeconds, setRecSeconds] = useState(0);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);
  const [transcriptText, setTranscriptText] = useState('');
  const [transcribeMeta, setTranscribeMeta] = useState<string | null>(null);
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [savedTranscriptNote, setSavedTranscriptNote] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recStreamRef = useRef<MediaStream | null>(null);
  const recTimerRef = useRef<number | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
  }, [speakerMuted]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [liveEntries]);

  const activeRole = useMemo(
    () => LIVE_ROLES.find((r) => r.id === selectedRoleId) || LIVE_ROLES[0],
    [selectedRoleId],
  );

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const schedulePcm24Chunk = useCallback((base64Audio: string) => {
    if (speakerMutedRef.current) return;
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;

    if (outCtx.state === 'suspended') {
      void outCtx.resume();
    }

    const samples = pcm24Base64ToFloat32(base64Audio);
    if (samples.length === 0) return;

    const buffer = outCtx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples, 0);

    const source = outCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };
    source.start(startAt);
  }, []);

  const appendLiveTranscript = useCallback((role: 'user' | 'assistant', chunk: string) => {
    const clean = chunk.trim();
    if (!clean) return;
    setLiveEntries((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        const merged = last.text.endsWith(' ') || clean.startsWith(' ')
          ? `${last.text}${clean}`
          : `${last.text} ${clean}`;
        return [...prev.slice(0, -1), { ...last, text: merged.trim() }];
      }
      return [
        ...prev,
        {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          role,
          text: clean,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ];
    });
  }, []);

  const stopLiveSession = useCallback(() => {
    liveReadyRef.current = false;
    stopPlaybackQueue();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setMicLevel(0);
    setLiveStatus('idle');
  }, [stopPlaybackQueue]);

  useEffect(() => {
    return () => {
      stopLiveSession();
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      if (recStreamRef.current) {
        recStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [stopLiveSession]);

  const startLiveSession = async () => {
    if (liveStatus === 'connecting' || liveStatus === 'live') return;
    setLiveError(null);
    setSavedLiveNote(false);
    setLiveStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${wsProto}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      const courseObj = courses.find((c) => c.code === selectedCourse);
      const courseContext = courseObj
        ? ` The student is currently focusing on ${courseObj.code}: ${courseObj.title}.`
        : '';
      const recentMemory = voiceSessions
        .slice(0, 3)
        .map((s) => `${s.topic} (${s.courseCode}): ${s.lastSummary}`)
        .filter(Boolean)
        .join(' | ');
      const memoryContext = recentMemory
        ? ` Recent saved study memory (if the student asks to continue where they left off, pick up seamlessly from here): ${recentMemory.slice(0, 800)}`
        : '';

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            voiceName: selectedVoice,
            systemInstruction: `${activeRole.instruction}${courseContext}${memoryContext}`,
          }),
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            data?: string;
            text?: string;
            message?: string;
          };

          if (msg.type === 'ready') {
            liveReadyRef.current = true;
            setLiveStatus('live');
            return;
          }
          if (msg.type === 'audio' && msg.data) {
            schedulePcm24Chunk(msg.data);
            return;
          }
          if (msg.type === 'interrupted') {
            stopPlaybackQueue();
            return;
          }
          if (msg.type === 'inputTranscript' && msg.text) {
            appendLiveTranscript('user', msg.text);
            return;
          }
          if (msg.type === 'outputTranscript' && msg.text) {
            appendLiveTranscript('assistant', msg.text);
            return;
          }
          if (msg.type === 'error') {
            setLiveError(msg.message || 'Live voice session encountered an error.');
            setLiveStatus('error');
            stopLiveSession();
            return;
          }
          if (msg.type === 'closed') {
            if (liveReadyRef.current) {
              stopLiveSession();
            }
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => {
        setLiveError('Could not connect to the real-time voice WebSocket (/ws/live). Refresh the preview and try again.');
        setLiveStatus('error');
        stopLiveSession();
      };

      ws.onclose = () => {
        if (liveReadyRef.current) {
          stopLiveSession();
        }
      };

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      // Silent sink keeps ScriptProcessor alive without echoing mic audio
      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;
      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);

      processor.onaudioprocess = (ev) => {
        if (!liveReadyRef.current || micMutedRef.current) {
          setMicLevel(0);
          return;
        }
        const socket = wsRef.current;
        if (!socket || socket.readyState !== WebSocket.OPEN) return;

        const rawChannel = ev.inputBuffer.getChannelData(0);
        let sumSq = 0;
        for (let i = 0; i < rawChannel.length; i++) {
          sumSq += rawChannel[i] * rawChannel[i];
        }
        const rms = Math.sqrt(sumSq / rawChannel.length);
        setMicLevel(Math.min(100, Math.round(rms * 420)));

        const pcm16k = downsampleTo16k(rawChannel, inputCtx.sampleRate);
        const base64 = float32ToPcm16Base64(pcm16k);
        socket.send(JSON.stringify({ type: 'audio', audio: base64 }));
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Microphone access was denied or unavailable. Please allow microphone permission.';
      setLiveError(msg);
      setLiveStatus('error');
      stopLiveSession();
    }
  };

  const handleSendTextNudge = () => {
    const clean = textNudge.trim();
    if (!clean || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
    appendLiveTranscript('user', clean);
    setTextNudge('');
  };

  const handleSaveLiveTranscript = async () => {
    if (liveEntries.length === 0) return;
    const body = liveEntries
      .map((e) => `[${e.timestamp}] ${e.role === 'user' ? 'You' : 'Gemini Live'}: ${e.text}`)
      .join('\n\n');
    await onSaveSmartNote({
      courseCode: selectedCourse === 'ALL' ? 'GENERAL' : selectedCourse,
      title: `Live Voice Session (${activeRole.label})`,
      cardType: 'note',
      colorTag: 'blue',
      pinned: false,
      content: body,
      codeLanguage: 'plaintext',
      codeSettings: {
        theme: 'dark',
        showLineNumbers: false,
        wordWrap: true,
        fontSize: 'sm',
      },
      checklistItems: [],
      keywords: ['live-voice', 'gemini-3.8-live', activeRole.id],
      reminderAt: '',
      sourceLabel: 'Live Voice Tutor (gemini-3.8-live)',
      taxonomyFolder: 'AI Chat',
    });
    setSavedLiveNote(true);
  };

  // --- Dedicated Audio Transcription (gemini-3.5-transcribe) ---
  const submitAudioForTranscription = async (blob: Blob, filename: string) => {
    setRecState('transcribing');
    setTranscribeError(null);
    setSavedTranscriptNote(false);
    try {
      const fd = new FormData();
      fd.append('audio', blob, filename);
      const { ok, data } = await safeFetchJson<{
        transcript: string;
        model: string;
        bytes: number;
      }>('/api/audio/transcribe', {
        method: 'POST',
        body: fd,
      });
      if (!ok || !data.transcript) {
        throw new Error(data.error || 'Could not transcribe audio.');
      }
      setTranscriptText(data.transcript);
      setTranscribeMeta(
        `${data.model} · ${(Math.max(1, data.bytes) / 1024).toFixed(1)} KB`,
      );
    } catch (err) {
      setTranscribeError(err instanceof Error ? err.message : 'Transcription failed.');
    } finally {
      setRecState('idle');
    }
  };

  const startMicRecording = async () => {
    if (recState !== 'idle') return;
    setTranscribeError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recChunksRef.current = [];
      setRecSeconds(0);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        if (recTimerRef.current) {
          window.clearInterval(recTimerRef.current);
          recTimerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        recStreamRef.current = null;
        const finalBlob = new Blob(recChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (finalBlob.size > 0) {
          void submitAudioForTranscription(finalBlob, 'mic-recording.webm');
        } else {
          setRecState('idle');
          setTranscribeError('Recording was empty. Please speak for at least 1 second.');
        }
      };

      recorder.start(250);
      setRecState('recording');
      recTimerRef.current = window.setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setTranscribeError(
        err instanceof Error ? err.message : 'Microphone permission is required to record audio.',
      );
      setRecState('idle');
    }
  };

  const stopMicRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleCopyTranscript = async () => {
    if (!transcriptText.trim()) return;
    try {
      await navigator.clipboard.writeText(transcriptText);
      setCopiedTranscript(true);
      window.setTimeout(() => setCopiedTranscript(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveTranscriptNote = async () => {
    if (!transcriptText.trim()) return;
    await onSaveSmartNote({
      courseCode: selectedCourse === 'ALL' ? 'GENERAL' : selectedCourse,
      title: `Audio Transcript (${new Date().toLocaleDateString()})`,
      cardType: 'note',
      colorTag: 'emerald',
      pinned: false,
      content: transcriptText.trim(),
      codeLanguage: 'plaintext',
      codeSettings: {
        theme: 'dark',
        showLineNumbers: false,
        wordWrap: true,
        fontSize: 'sm',
      },
      checklistItems: [],
      keywords: ['transcription', 'gemini-3.5-transcribe'],
      reminderAt: '',
      sourceLabel: 'Audio Transcription (gemini-3.5-transcribe)',
      taxonomyFolder: 'School',
    });
    setSavedTranscriptNote(true);
  };

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* LEFT / MAIN: Real-Time Gemini Live Voice Tutor (gemini-3.8-live) */}
      <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
        <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-blue-600/10 border border-blue-600/20 flex items-center justify-center text-blue-700">
                <AudioLines className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Real-Time Live Voice Conversation
                </h2>
                <p className="text-xs text-slate-600">
                  Powered by <span className="font-mono font-medium">gemini-3.8-live</span> · Full-duplex 16kHz / 24kHz audio with instant interruption
                </p>
              </div>
            </div>

            <span
              className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                liveStatus === 'live'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : liveStatus === 'connecting'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : liveStatus === 'error'
                      ? 'bg-red-50 text-red-800 border-red-200'
                      : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {liveStatus === 'live'
                ? 'Live Connected'
                : liveStatus === 'connecting'
                  ? 'Connecting...'
                  : liveStatus === 'error'
                    ? 'Disconnected'
                    : 'Ready'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="text-xs text-slate-600 space-y-1">
              <span className="font-medium">Voice Persona</span>
              <select
                value={selectedVoice}
                disabled={liveStatus === 'live' || liveStatus === 'connecting'}
                onChange={(e) => setSelectedVoice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 disabled:opacity-60"
              >
                {LIVE_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-slate-600 space-y-1">
              <span className="font-medium">Coach Role</span>
              <select
                value={selectedRoleId}
                disabled={liveStatus === 'live' || liveStatus === 'connecting'}
                onChange={(e) => setSelectedRoleId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 disabled:opacity-60"
              >
                {LIVE_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-slate-600 space-y-1">
              <span className="font-medium">Course Focus</span>
              <select
                value={selectedCourse}
                disabled={liveStatus === 'live' || liveStatus === 'connecting'}
                onChange={(e) => setSelectedCourse(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 disabled:opacity-60"
              >
                <option value="ALL">All Courses</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.code}>
                    {c.code} · {c.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {liveStatus === 'live' || liveStatus === 'connecting' ? (
              <button
                type="button"
                onClick={stopLiveSession}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors"
              >
                <PhoneOff className="w-4 h-4" />
                End Voice Call
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startLiveSession()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
              >
                <PhoneCall className="w-4 h-4" />
                Start Live Voice Conversation
              </button>
            )}

            <button
              type="button"
              disabled={liveStatus !== 'live'}
              onClick={() => setMicMuted((m) => !m)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium disabled:opacity-50 ${
                micMuted
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              {micMuted ? 'Mic Muted' : 'Mic Active'}
            </button>

            <button
              type="button"
              disabled={liveStatus !== 'live'}
              onClick={() => {
                setSpeakerMuted((s) => {
                  const next = !s;
                  if (next) stopPlaybackQueue();
                  return next;
                });
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium disabled:opacity-50 ${
                speakerMuted
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {speakerMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              {speakerMuted ? 'Audio Muted' : 'Speaker On'}
            </button>

            {liveEntries.length > 0 && (
              <button
                type="button"
                onClick={() => void handleSaveLiveTranscript()}
                className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
              >
                {savedLiveNote ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <BookmarkPlus className="w-3.5 h-3.5" />
                )}
                {savedLiveNote ? 'Saved to Notes' : 'Save Transcript'}
              </button>
            )}
          </div>

          {/* Live Mic Input Level Meter */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Microphone Signal (16 kHz PCM)</span>
              <span className="tabular-nums">{liveStatus === 'live' ? `${micLevel}%` : 'Idle'}</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-[width] duration-75"
                style={{ width: `${liveStatus === 'live' ? micLevel : 0}%` }}
              />
            </div>
          </div>

          {liveError && (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">
              {liveError}
            </p>
          )}
        </div>

        {/* Live Transcript Thread */}
        <div className="flex-1 p-4 sm:p-5 space-y-3 overflow-y-auto min-h-[260px] max-h-[380px] bg-slate-50/60">
          {liveEntries.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4 space-y-2">
              <AudioLines className="w-8 h-8 text-slate-400" />
              <p className="text-sm font-medium text-slate-800">
                Click &ldquo;Start Live Voice Conversation&rdquo; and speak naturally
              </p>
              <p className="text-xs text-slate-500 max-w-md">
                Ask questions about algorithms, practice for an oral exam, or talk through a bug.
                You can interrupt Gemini mid-sentence anytime just by speaking.
              </p>
            </div>
          ) : (
            liveEntries.map((entry) => (
              <div
                key={entry.id}
                className={`flex flex-col ${
                  entry.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm ${
                    entry.role === 'user'
                      ? 'bg-blue-700 text-white'
                      : 'bg-white border border-slate-200 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-1 text-[11px] opacity-75">
                    <span className="font-semibold">
                      {entry.role === 'user' ? 'You' : `Gemini Live (${selectedVoice})`}
                    </span>
                    <span className="tabular-nums">{entry.timestamp}</span>
                  </div>
                  <p className="leading-relaxed whitespace-pre-wrap">{entry.text}</p>
                </div>
              </div>
            ))
          )}
          <div ref={transcriptEndRef} />
        </div>

        {/* Optional text nudge during live session */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendTextNudge();
          }}
          className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
        >
          <input
            type="text"
            value={textNudge}
            disabled={liveStatus !== 'live'}
            onChange={(e) => setTextNudge(e.target.value)}
            placeholder={
              liveStatus === 'live'
                ? 'Type a formula, code snippet, or quick question to speak about...'
                : 'Start a live voice session above to talk or send live nudges'
            }
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white disabled:bg-slate-50"
          />
          <button
            type="submit"
            disabled={liveStatus !== 'live' || !textNudge.trim()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            Send
          </button>
        </form>
      </div>

      {/* RIGHT: Dedicated Microphone Audio Transcriber (gemini-3.5-transcribe) */}
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-cyan-600/10 border border-cyan-600/20 flex items-center justify-center text-cyan-700">
            <FileAudio className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Microphone &amp; Audio Transcription
            </h2>
            <p className="text-xs text-slate-600">
              Powered by <span className="font-mono font-medium">gemini-3.5-transcribe</span> · Dictate notes or upload lecture audio
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {recState === 'recording' ? (
              <button
                type="button"
                onClick={stopMicRecording}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop &amp; Transcribe ({formatTimer(recSeconds)})
              </button>
            ) : (
              <button
                type="button"
                disabled={recState === 'transcribing'}
                onClick={() => void startMicRecording()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
              >
                {recState === 'transcribing' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
                {recState === 'transcribing' ? 'Transcribing Audio...' : 'Record Microphone'}
              </button>
            )}

            <input
              ref={audioFileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  void submitAudioForTranscription(file, file.name);
                }
              }}
            />
            <button
              type="button"
              disabled={recState !== 'idle'}
              onClick={() => audioFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Audio File
            </button>
          </div>

          <p className="text-[11px] text-slate-500">
            Supports live mic capture plus <span className="font-mono">.mp3, .wav, .m4a, .webm, .ogg</span>. Accurate for technical CS, math, and AI terminology.
          </p>
        </div>

        {transcribeError && (
          <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">
            {transcribeError}
          </p>
        )}

        <div className="flex-1 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label htmlFor="transcribe-output" className="text-xs font-semibold text-slate-800">
              Transcript Output
            </label>
            {transcribeMeta && (
              <span className="text-[11px] font-mono text-slate-500">{transcribeMeta}</span>
            )}
          </div>
          <textarea
            id="transcribe-output"
            value={transcriptText}
            onChange={(e) => setTranscriptText(e.target.value)}
            rows={9}
            placeholder="Your transcribed speech will appear here. You can edit it, copy it, send it directly to the Gemini Chatbot, or save it to Smart Notes."
            className="w-full flex-1 rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={!transcriptText.trim()}
              onClick={() => void handleCopyTranscript()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 disabled:opacity-50"
            >
              {copiedTranscript ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedTranscript ? 'Copied' : 'Copy'}
            </button>

            <button
              type="button"
              disabled={!transcriptText.trim()}
              onClick={() => void handleSaveTranscriptNote()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 disabled:opacity-50"
            >
              {savedTranscriptNote ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <BookmarkPlus className="w-3.5 h-3.5" />
              )}
              {savedTranscriptNote ? 'Saved Note' : 'Save Note'}
            </button>

            {onSendTranscriptToChat && (
              <button
                type="button"
                disabled={!transcriptText.trim()}
                onClick={() =>
                  onSendTranscriptToChat(
                    transcriptText.trim(),
                    selectedCourse === 'ALL' ? 'ALL' : selectedCourse,
                  )
                }
                className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium disabled:opacity-50"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Ask Chatbot
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
