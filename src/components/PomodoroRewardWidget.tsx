import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Timer,
  X,
} from 'lucide-react';
import { useAccessibility } from './AccessibilityContext';

interface PomodoroRewardWidgetProps {
  onJumpToShorts: () => void;
  onCompleteSprint?: (minutes: number) => void;
}

const PRESET_MINUTES = [10, 15, 25] as const;

function playGentleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const startAt = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.14, startAt + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.58);
    });
  } catch {
    // Ignore autoplay or Web Audio restrictions
  }
}

export function PomodoroRewardWidget({
  onJumpToShorts,
  onCompleteSprint,
}: PomodoroRewardWidgetProps) {
  const { announce } = useAccessibility();
  const [selectedMinutes, setSelectedMinutes] = useState<number>(15);
  const [secondsLeft, setSecondsLeft] = useState<number>(15 * 60);
  const [running, setRunning] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [rewardUnlocked, setRewardUnlocked] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!panelOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setPanelOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [panelOpen]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setRunning(false);
          setRewardUnlocked(true);
          setPanelOpen(true);
          playGentleChime();
          announce(
            `Kaizen focus sprint of ${selectedMinutes} minutes finished! Study Shorts reward break unlocked.`,
            true,
          );
          if (onCompleteSprint) {
            onCompleteSprint(selectedMinutes);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, selectedMinutes, announce, onCompleteSprint]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const totalSec = Math.max(1, selectedMinutes * 60);
  const progressPct = Math.min(100, Math.round(((totalSec - secondsLeft) / totalSec) * 100));

  const choosePreset = (m: number) => {
    setRunning(false);
    setRewardUnlocked(false);
    setSelectedMinutes(m);
    setSecondsLeft(m * 60);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setPanelOpen((v) => !v)}
        aria-expanded={panelOpen}
        aria-label={`Pomodoro focus timer: ${formatted}${running ? ' running' : ''}`}
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
          rewardUnlocked
            ? 'bg-amber-500 text-slate-950 border-amber-300'
            : running
              ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
              : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
        }`}
      >
        <Timer className="w-3.5 h-3.5" />
        <span>{running || secondsLeft !== selectedMinutes * 60 ? formatted : 'Focus'}</span>
      </button>

      {panelOpen && (
        <div
          role="dialog"
          aria-label="Kaizen Focus Timer & Shorts Reward Break"
          className="absolute right-0 mt-2 w-72 rounded-xl bg-slate-950/96 border border-cyan-500/35 shadow-2xl p-3.5 space-y-3 backdrop-blur-xl z-50 text-slate-100"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5" />
              Study &amp; Binge Focus Timer
            </span>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              aria-label="Close focus timer"
              className="p-1 rounded text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-2xl font-extrabold font-mono text-white tabular-nums">
              {formatted}
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums">{progressPct}% done</span>
          </div>

          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              style={{ width: `${Math.max(3, progressPct)}%` }}
              className="h-full bg-emerald-400 transition-all duration-300"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {PRESET_MINUTES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => choosePreset(m)}
                className={`py-1.5 rounded-lg text-xs font-semibold border ${
                  selectedMinutes === m
                    ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRewardUnlocked(false);
                setRunning((r) => !r);
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
                running
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              }`}
            >
              {running ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Start Focus
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => choosePreset(selectedMinutes)}
              aria-label="Reset focus timer"
              className="p-2 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {rewardUnlocked ? (
            <div className="rounded-xl bg-amber-500/20 border border-amber-400/50 p-2.5 space-y-2">
              <p className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                Sprint Complete! +35 XP Earned
              </p>
              <button
                type="button"
                onClick={() => {
                  setPanelOpen(false);
                  onJumpToShorts();
                }}
                className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
              >
                <Flame className="w-3.5 h-3.5" />
                Launch Study Shorts Reward Break
              </button>
            </div>
          ) : (
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Finish a sprint to earn +35 XP and unlock a guilt-free Study Shorts dopamine break.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
