import type { ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { AppIcon } from '../lib/customIcons';
import { InfoHint, Tooltip } from './InfoTooltip';

interface OrbitalAction {
  id: string;
  label: string;
  shortHint: string;
  color: string;
  glow: string;
  icon: ReactNode;
  /** Position in % on the 320x320 radial canvas */
  x: number;
  y: number;
  onClick: () => void;
}

interface RadialQuickActionsHubProps {
  onAddCatchUp: () => void;
  onOpenSchedule: () => void;
  onOpenMeetings: () => void;
  onOpenLibrary: () => void;
  onOpenVisualLab: () => void;
  onOpenThemeStudio: () => void;
  onOpenTutorSets: () => void;
}

function SegmentedNeonRing({ color }: { color: string }) {
  return (
    <svg
      viewBox="0 0 80 80"
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    >
      {/* Outer solid neon ring */}
      <circle
        cx="40"
        cy="40"
        r="36"
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeOpacity="0.92"
      />
      {/* Precision radial HUD tick marks */}
      <circle
        cx="40"
        cy="40"
        r="30.5"
        fill="none"
        stroke={color}
        strokeWidth="3.5"
        strokeDasharray="2.2 4.18"
        strokeOpacity="0.72"
      />
      {/* Top & bottom cap arcs */}
      <path
        d="M 28 5.2 A 36 36 0 0 1 52 5.2"
        fill="none"
        stroke={color}
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <path
        d="M 28 74.8 A 36 36 0 0 0 52 74.8"
        fill="none"
        stroke={color}
        strokeWidth="4.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Compact Radial Quick Actions Orbital Hub inspired by cyber HUD navigation dials.
 * Places every core study workflow within one tap from the Overview screen.
 */
export function RadialQuickActionsHub({
  onAddCatchUp,
  onOpenSchedule,
  onOpenMeetings,
  onOpenLibrary,
  onOpenVisualLab,
  onOpenThemeStudio,
  onOpenTutorSets,
}: RadialQuickActionsHubProps) {
  const actions: OrbitalAction[] = [
    {
      id: 'schedule',
      label: 'Schedule',
      shortHint: 'Drag & drop class deadlines onto your weekly Google Calendar grid.',
      color: '#22d3ee',
      glow: 'rgba(34, 211, 238, 0.45)',
      icon: <AppIcon slot="workspace" className="w-5 h-5" />,
      x: 50,
      y: 13,
      onClick: onOpenSchedule,
    },
    {
      id: 'meetings',
      label: 'Live Meeting',
      shortHint: 'Join classes for live captions, slide carousel screenshots & teacher chat capture.',
      color: '#f43f5e',
      glow: 'rgba(244, 63, 94, 0.45)',
      icon: <AppIcon slot="meetings" className="w-5 h-5" />,
      x: 84,
      y: 31,
      onClick: onOpenMeetings,
    },
    {
      id: 'library',
      label: 'Study Library',
      shortHint: 'Upload Zoom recordings, PDFs, notes & clips sorted by course.',
      color: '#a855f7',
      glow: 'rgba(168, 85, 247, 0.45)',
      icon: <AppIcon slot="library" className="w-5 h-5" />,
      x: 84,
      y: 69,
      onClick: onOpenLibrary,
    },
    {
      id: 'visual-lab',
      label: '3D Visual Lab',
      shortHint: 'Turn notes or PDFs into explodable 3D models, mind maps & study posters.',
      color: '#84cc16',
      glow: 'rgba(132, 204, 22, 0.45)',
      icon: <AppIcon slot="studio" className="w-5 h-5" />,
      x: 50,
      y: 87,
      onClick: onOpenVisualLab,
    },
    {
      id: 'theme-studio',
      label: 'Theme Studio',
      shortHint: 'Customize neon colors, gradients, glassmorphism, image or looping video backdrops.',
      color: '#14b8a6',
      glow: 'rgba(20, 184, 166, 0.45)',
      icon: <AppIcon slot="theme" className="w-5 h-5" />,
      x: 16,
      y: 69,
      onClick: onOpenThemeStudio,
    },
    {
      id: 'tutor-sets',
      label: 'Study Sets',
      shortHint: 'Create flashcards, spaced repetition drills, live voice typing & smart quizzes.',
      color: '#c084fc',
      glow: 'rgba(192, 132, 252, 0.45)',
      icon: <AppIcon slot="tutor" className="w-5 h-5" />,
      x: 16,
      y: 31,
      onClick: onOpenTutorSets,
    },
  ];

  return (
    <section
      data-tour="quick-actions-hub"
      aria-label="Quick Actions Radial Hub"
      className="rounded-2xl border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-slate-950/80 p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
            Quick Actions
          </h2>
          <InfoHint
            title="One-Tap Command Wheel"
            content="Tap any glowing ring to jump straight into a tool. Tap the glowing center orb anytime to add a new assignment, exam, or course."
          />
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Tap any dial to jump in
        </span>
      </div>

      {/* Radial Orbital Canvas */}
      <div className="relative mx-auto w-full max-w-[340px] aspect-square my-1 select-none">
        {/* Subtle curved orbital arcs linking the 6 stations */}
        <svg
          viewBox="0 0 320 320"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="orbArc1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.55" />
              <stop offset="50%" stopColor="#f43f5e" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0.55" />
            </linearGradient>
            <linearGradient id="orbArc2" x1="100%" y1="100%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#84cc16" stopOpacity="0.55" />
              <stop offset="50%" stopColor="#14b8a6" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#c084fc" stopOpacity="0.55" />
            </linearGradient>
          </defs>
          <circle
            cx="160"
            cy="160"
            r="116"
            fill="none"
            stroke="url(#orbArc1)"
            strokeWidth="1.25"
            strokeDasharray="64 26"
            className="opacity-70"
          />
          <circle
            cx="160"
            cy="160"
            r="116"
            fill="none"
            stroke="url(#orbArc2)"
            strokeWidth="1.25"
            strokeDasharray="48 42"
            strokeDashoffset="44"
            className="opacity-65"
          />
          <circle
            cx="160"
            cy="160"
            r="68"
            fill="none"
            stroke="rgba(34,211,238,0.18)"
            strokeWidth="1"
          />
        </svg>

        {/* Central Glowing Primary Orb */}
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10"
        >
          <Tooltip
            title="Add Catch-Up Item"
            content="Quickly add a missed assignment, quiz deadline, project, or new course to your tracker."
          >
            <button
              type="button"
              onClick={onAddCatchUp}
              aria-label="Add new catch-up task or course"
              className="group relative w-28 h-28 sm:w-32 sm:h-32 rounded-full flex flex-col items-center justify-center gap-1.5 text-center transition-transform duration-200 hover:scale-105 active:scale-95 bg-slate-900 dark:bg-slate-950/90 text-white border border-cyan-400/55 shadow-[0_0_28px_rgba(34,211,238,0.34),inset_0_0_18px_rgba(34,211,238,0.2)]"
            >
              <span
                aria-hidden="true"
                className="w-7 h-1 rounded-full bg-cyan-400/80 absolute top-2.5 shadow-[0_0_10px_#22d3ee]"
              />
              <Plus className="w-6 h-6 text-cyan-300 group-hover:rotate-90 transition-transform duration-200" />
              <span className="text-[11px] font-semibold tracking-tight text-slate-100 leading-tight px-2">
                Add Task
              </span>
              <span
                aria-hidden="true"
                className="w-9 h-1 rounded-full bg-cyan-400 absolute bottom-2.5 shadow-[0_0_10px_#22d3ee]"
              />
            </button>
          </Tooltip>
        </div>

        {/* 6 Orbital Neon-Ringed Action Dials */}
        {actions.map((act) => (
          <div
            key={act.id}
            style={{ left: `${act.x}%`, top: `${act.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
          >
            <Tooltip title={act.label} content={act.shortHint}>
              <button
                type="button"
                onClick={act.onClick}
                aria-label={`${act.label}: ${act.shortHint}`}
                className="group flex flex-col items-center gap-1 focus:outline-none"
              >
                <span
                  style={{
                    boxShadow: `0 0 18px -4px ${act.glow}`,
                  }}
                  className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-slate-950/95 text-white flex items-center justify-center transition-transform duration-200 group-hover:scale-110 group-active:scale-95"
                >
                  <SegmentedNeonRing color={act.color} />
                  <span style={{ color: act.color }} className="relative z-10">
                    {act.icon}
                  </span>
                </span>
                <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap leading-none bg-white/85 dark:bg-slate-950/80 px-1.5 py-0.5 rounded">
                  {act.label}
                </span>
              </button>
            </Tooltip>
          </div>
        ))}
      </div>
    </section>
  );
}
