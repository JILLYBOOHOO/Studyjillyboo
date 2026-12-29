import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  Loader2,
  Sparkles,
  Upload,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { useAccessibility } from './AccessibilityContext';
import type { Course, SmartNoteCard } from '../types';

interface CameraAnalysisResult {
  detectedSubject: string;
  plainEnglishExplanation: string;
  stepByStepBreakdown: string[];
  commonPitfalls: string[];
  flashcardFront: string;
  flashcardBack: string;
  noteTitle: string;
}

interface LiveCameraTutorPanelProps {
  courses: Course[];
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
}

export function LiveCameraTutorPanel({
  courses,
  onSaveSmartNote,
}: LiveCameraTutorPanelProps) {
  const { speak } = useAccessibility();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [courseCode, setCourseCode] = useState(courses[0]?.code || 'AIL1001');
  const [cameraActive, setCameraActive] = useState(false);
  const [question, setQuestion] = useState('Explain this step by step and check my work.');
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CameraAnalysisResult | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => stopCamera, []);

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera stream unavailable in this browser. Upload or drop a photo instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setError('Camera permission blocked or unavailable — use Upload Snapshot below instead.');
    }
  };

  const captureAndAnalyze = async (overrideDataUrl?: string) => {
    let imageDataUrl = overrideDataUrl || capturedDataUrl;
    if (!overrideDataUrl && cameraActive && videoRef.current) {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 960;
      canvas.height = video.videoHeight || 540;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        imageDataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setCapturedDataUrl(imageDataUrl);
      }
    }

    if (!imageDataUrl) {
      setError('Start the camera or upload a photo of your textbook, equation, or diagram first.');
      return;
    }

    setAnalyzing(true);
    setError(null);
    try {
      const resp = await fetch('/api/camera-tutor/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          question: question.trim(),
          courseCode,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not inspect image.');
      setResult(data as CameraAnalysisResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Camera analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handlePhotoUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (dataUrl) {
        setCapturedDataUrl(dataUrl);
        void captureAndAnalyze(dataUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveToNotes = async () => {
    if (!result) return;
    await onSaveSmartNote({
      title: result.noteTitle || `Camera Tutor: ${result.detectedSubject}`,
      courseCode,
      cardType: 'note',
      colorTag: 'emerald',
      pinned: false,
      taxonomyFolder: 'Images',
      content: [
        result.plainEnglishExplanation,
        '',
        ...result.stepByStepBreakdown.map((s, i) => `${i + 1}. ${s}`),
        '',
        `Flashcard Q: ${result.flashcardFront}\nA: ${result.flashcardBack}`,
      ].join('\n'),
      codeLanguage: '',
      codeSettings: { theme: 'dark', showLineNumbers: true, wordWrap: true, fontSize: 'sm' },
      checklistItems: [],
      keywords: ['camera-tutor', courseCode],
      reminderAt: '',
      sourceLabel: 'Live Camera Tutor',
    });
    setSavedMsg('Saved visual explanation to Smart Notes');
    setTimeout(() => setSavedMsg(null), 2500);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/85 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Camera className="w-4.5 h-4.5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Live Camera Tutor
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Point your camera (or snap a photo) at a textbook page, handwritten math, circuit, or anatomy model.
              </p>
            </div>
          </div>

          <select
            aria-label="Course context for Live Camera Tutor"
            value={courseCode}
            onChange={(e) => setCourseCode(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.code}>
                {c.code} · {c.title}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Camera Feed & Controls */}
          <div className="lg:col-span-6 space-y-3">
            <div className="relative rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 overflow-hidden aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
              />
              {!cameraActive && capturedDataUrl && (
                <img
                  src={capturedDataUrl}
                  alt="Captured study material snapshot"
                  className="w-full h-full object-contain"
                />
              )}
              {!cameraActive && !capturedDataUrl && (
                <p className="text-xs text-slate-400 px-4 text-center">
                  Start live camera or upload a photo of handwritten notes, code, diagrams, or textbooks.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800"
                >
                  <Video className="w-3.5 h-3.5" />
                  Start Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-slate-700 hover:bg-slate-800"
                >
                  <VideoOff className="w-3.5 h-3.5" />
                  Stop Camera
                </button>
              )}

              <button
                type="button"
                disabled={analyzing || (!cameraActive && !capturedDataUrl)}
                onClick={() => void captureAndAnalyze()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-45"
              >
                {analyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{cameraActive ? 'Snap & Teach Me' : 'Analyze Snapshot'}</span>
              </button>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Photo
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handlePhotoUpload(file);
                  e.target.value = '';
                }}
              />
            </div>

            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about what the camera sees..."
              aria-label="Question for the Live Camera Tutor"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
            {error && (
              <p role="alert" className="text-xs text-rose-700 dark:text-rose-400 font-medium">
                {error}
              </p>
            )}
          </div>

          {/* Analysis Result Column */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 space-y-3 min-h-[260px]">
            {result ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-mono text-cyan-700 dark:text-cyan-300">
                      Detected: {result.detectedSubject}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {result.noteTitle}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void speak(
                          `${result.plainEnglishExplanation}. ${result.stepByStepBreakdown.join('. ')}`,
                        )
                      }
                      aria-label="Listen to visual tutor explanation"
                      className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveToNotes}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      Save Note
                    </button>
                  </div>
                </div>

                {savedMsg && (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    ✓ {savedMsg}
                  </p>
                )}

                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {result.plainEnglishExplanation}
                </p>

                {result.stepByStepBreakdown.length > 0 && (
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Step-by-Step Walkthrough
                    </p>
                    <ol className="list-decimal pl-4 text-slate-700 dark:text-slate-300 space-y-1">
                      {result.stepByStepBreakdown.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {result.commonPitfalls.length > 0 && (
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-amber-800 dark:text-amber-300">
                      Watch Out For
                    </p>
                    <ul className="list-disc pl-4 text-slate-700 dark:text-slate-300 space-y-0.5">
                      {result.commonPitfalls.map((pit, i) => (
                        <li key={i}>{pit}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Snap a live frame or upload an image to inspect equations, code, diagrams, or physical lab objects.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
