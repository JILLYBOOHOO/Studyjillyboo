import { useMemo, useState } from 'react';
import {
  Accessibility,
  ArrowUpRight,
  Award,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronDown,
  Code2,
  Compass,
  Flame,
  GitBranch,
  Headphones,
  HelpCircle,
  Highlighter,
  Layers,
  Lock,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Trophy,
  Video,
  Zap,
} from 'lucide-react';
import type { EvaluatedBadgeStatus, StudyLevelInfo } from '../lib/gamificationEngine';
import {
  STREAK_FREEZE_COST_XP,
  getPreviousDateKey,
  getTodayDateKey,
} from '../lib/gamificationEngine';
import type {
  BadgeDefinition,
  GamificationCategory,
  GamificationEventRecord,
} from '../types';
import { useAccessibility } from './AccessibilityContext';

interface GamificationShowcaseProps {
  streakDays: number;
  longestStreakDays: number;
  streakFreezes?: number;
  freezeDates?: string[];
  atRiskYesterday?: boolean;
  totalXp: number;
  level: StudyLevelInfo;
  badges: EvaluatedBadgeStatus[];
  unlockedCount: number;
  tutorEngagementCount: number;
  libraryEngagementCount: number;
  meetingsEngagementCount: number;
  roadmapsCount: number;
  activeDates: string[];
  recentEvents: GamificationEventRecord[];
  onBuyStreakFreeze?: () => Promise<void>;
  onApplyYesterdayFreeze?: () => Promise<void>;
  onNavigateTool: (
    tab: 'tutor' | 'library' | 'meetings',
    subTab?: 'studysets' | 'audio' | 'roadmap' | 'mistakes' | 'bossrush' | 'duels' | 'materials' | 'resources',
  ) => void;
}

const CATEGORY_TABS: Array<{ id: 'all' | GamificationCategory; label: string }> = [
  { id: 'all', label: 'All Badges' },
  { id: 'streak', label: 'Streaks' },
  { id: 'tutor', label: 'Tutor' },
  { id: 'library', label: 'Library' },
  { id: 'meetings', label: 'Meetings' },
  { id: 'mastery', label: 'Roadmaps' },
  { id: 'accessibility', label: 'Inclusive' },
];

function renderBadgeIcon(iconKey: BadgeDefinition['iconKey'], className: string) {
  switch (iconKey) {
    case 'flame':
      return <Flame className={className} />;
    case 'brain':
      return <Brain className={className} />;
    case 'quiz':
      return <HelpCircle className={className} />;
    case 'cards':
      return <Layers className={className} />;
    case 'audio':
      return <Headphones className={className} />;
    case 'book':
      return <BookOpen className={className} />;
    case 'highlighter':
      return <Highlighter className={className} />;
    case 'code':
      return <Code2 className={className} />;
    case 'video':
      return <Video className={className} />;
    case 'kanji':
      return <Compass className={className} />;
    case 'shield':
      return <ShieldCheck className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
    case 'accessibility':
      return <Accessibility className={className} />;
    default:
      return <Award className={className} />;
  }
}

export function GamificationShowcase({
  streakDays,
  longestStreakDays,
  streakFreezes = 1,
  freezeDates = [],
  atRiskYesterday = false,
  totalXp,
  level,
  badges,
  unlockedCount,
  tutorEngagementCount,
  libraryEngagementCount,
  meetingsEngagementCount,
  roadmapsCount,
  activeDates,
  recentEvents,
  onBuyStreakFreeze,
  onApplyYesterdayFreeze,
  onNavigateTool,
}: GamificationShowcaseProps) {
  const { announce, speak, simplifiedFocusMode } = useAccessibility();
  const [category, setCategory] = useState<'all' | GamificationCategory>('all');
  const [showActivityLog, setShowActivityLog] = useState(false);
  const [freezeBusy, setFreezeBusy] = useState(false);

  const activeSet = useMemo(() => new Set(activeDates), [activeDates]);
  const freezeSet = useMemo(() => new Set(freezeDates), [freezeDates]);

  const last7Days = useMemo(() => {
    const today = getTodayDateKey();
    const list: Array<{ dateKey: string; shortLabel: string; active: boolean; frozen: boolean }> = [];
    let cursor = today;
    for (let i = 0; i < 7; i++) {
      const [y, m, d] = cursor.split('-').map(Number);
      const dt = new Date(y, (m || 1) - 1, d || 1);
      const shortLabel = dt.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2);
      list.unshift({
        dateKey: cursor,
        shortLabel,
        active: activeSet.has(cursor),
        frozen: !activeSet.has(cursor) && freezeSet.has(cursor),
      });
      cursor = getPreviousDateKey(cursor);
    }
    return list;
  }, [activeSet, freezeSet]);

  const visibleBadges = useMemo(() => {
    const filtered =
      category === 'all' ? badges : badges.filter((b) => b.badge.category === category);
    // Show unlocked first, then closest to completion
    return [...filtered].sort((a, b) => {
      if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
      return b.percent - a.percent;
    });
  }, [badges, category]);

  const handleHearSummary = () => {
    const msg = `Study Achievements: ${streakDays}-day active study streak, longest streak ${longestStreakDays} days. Level ${level.level} ${level.title} with ${totalXp} experience points. You have unlocked ${unlockedCount} of ${badges.length} Knowledge Badges.`;
    void speak(msg, { hd: true });
  };

  const handleActionForCategory = (cat: GamificationCategory) => {
    if (cat === 'tutor') onNavigateTool('tutor', 'studysets');
    else if (cat === 'library') onNavigateTool('library', 'materials');
    else if (cat === 'meetings') onNavigateTool('meetings');
    else if (cat === 'mastery') onNavigateTool('tutor', 'roadmap');
    else onNavigateTool('tutor', 'audio');
  };

  return (
    <section
      data-tour="gamification-hub"
      aria-labelledby="gamification-heading"
      className="rounded-2xl border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-slate-950/85 p-4 sm:p-5 space-y-4"
    >
      {/* Top Streak + Level Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
            <h2
              id="gamification-heading"
              className="text-sm sm:text-base font-bold text-slate-900 dark:text-white"
            >
              Study Streaks &amp; Unlockable Knowledge Badges
            </h2>
            <span className="text-[11px] font-mono text-slate-500 dark:text-cyan-300 tabular-nums">
              {unlockedCount} / {badges.length} Unlocked
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Consistent engagement across Tutor, Library, Meetings, and Mastery Roadmaps builds your
            streak and unlocks tiered Knowledge Badges.
          </p>
        </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleHearSummary}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Headphones className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
              Hear Progress
            </button>

            <button
              type="button"
              onClick={() => onNavigateTool('tutor', 'bossrush')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] text-xs font-bold rounded-xl bg-amber-600 hover:bg-amber-700 text-white transition-colors"
            >
              <Zap className="w-3.5 h-3.5" />
              60s Boss Rush
            </button>

            <button
              type="button"
              onClick={() => onNavigateTool('tutor', 'mistakes')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <GitBranch className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Skill Tree
            </button>

            <button
              type="button"
              onClick={() => onNavigateTool('tutor', 'roadmap')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
            >
              <Compass className="w-3.5 h-3.5" />
              Mastery Roadmap
            </button>
          </div>
      </div>

      {/* Metrics & 7-Day Consistency Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        {/* Streak Card + Streak Freeze Shield */}
        <div className="md:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/75 p-3.5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Active Study Streak
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Best: {longestStreakDays}d
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums leading-none">
                {streakDays}
              </span>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                consecutive day{streakDays === 1 ? '' : 's'}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 dark:text-sky-300 tabular-nums">
              <Snowflake className="w-3.5 h-3.5" />
              {streakFreezes} Freeze{streakFreezes === 1 ? '' : 's'}
            </span>
          </div>

          <div aria-label="Last 7 days study consistency" className="grid grid-cols-7 gap-1.5">
            {last7Days.map((day) => (
              <div
                key={day.dateKey}
                title={`${day.dateKey}: ${day.active ? 'Studied' : day.frozen ? 'Protected by Streak Freeze' : 'No logged activity'}`}
                className={`rounded-lg py-1.5 text-center border text-[10px] font-semibold tabular-nums ${
                  day.active
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-800 dark:text-emerald-200'
                    : day.frozen
                      ? 'bg-sky-500/20 border-sky-500/50 text-sky-800 dark:text-sky-200'
                      : 'bg-white dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500'
                }`}
              >
                <div>{day.shortLabel}</div>
                {day.frozen && (
                  <div className="text-[9px] font-bold leading-none mt-0.5">Ice</div>
                )}
                <div className="sr-only">
                  {day.dateKey}: {day.active ? 'Active' : day.frozen ? 'Streak Freeze' : 'Inactive'}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-800">
            {onBuyStreakFreeze && (
              <button
                type="button"
                disabled={freezeBusy || totalXp < STREAK_FREEZE_COST_XP || streakFreezes >= 20}
                onClick={async () => {
                  setFreezeBusy(true);
                  try {
                    await onBuyStreakFreeze();
                  } finally {
                    setFreezeBusy(false);
                  }
                }}
                className="flex-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 disabled:opacity-45 transition-colors"
              >
                <Snowflake className="w-3 h-3" />
                Buy Freeze ({STREAK_FREEZE_COST_XP} XP)
              </button>
            )}
            {atRiskYesterday && streakFreezes > 0 && onApplyYesterdayFreeze && (
              <button
                type="button"
                disabled={freezeBusy}
                onClick={async () => {
                  setFreezeBusy(true);
                  try {
                    await onApplyYesterdayFreeze();
                  } finally {
                    setFreezeBusy(false);
                  }
                }}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold"
              >
                Shield Yesterday
              </button>
            )}
          </div>
        </div>

        {/* XP & Scholar Level Card */}
        <div className="md:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/75 p-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-600 dark:text-cyan-300 shrink-0" />
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Lv. {level.level} · {level.title}
              </span>
            </div>
            <span className="text-xs font-mono font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
              {totalXp.toLocaleString()} XP
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
              <span>Progress to Lv. {level.level + 1}</span>
              <span>
                {level.progressPct}% ({level.nextLevelXp.toLocaleString()} XP)
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={level.progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Experience progress toward next level"
              className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
            >
              <div
                style={{ width: `${Math.max(4, level.progressPct)}%` }}
                className="h-full rounded-full bg-cyan-600 dark:bg-cyan-400 transition-all duration-300"
              />
            </div>
          </div>

          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            Earn XP by completing Tutor coaching, PDF highlights, Meeting recaps, and Roadmap stages.
          </p>
        </div>

        {/* Tool Breakdown Card */}
        <div className="md:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/75 p-3.5 flex flex-col justify-between gap-2">
          <span className="text-xs font-bold text-slate-900 dark:text-white">
            Tool Mastery Activity
          </span>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => onNavigateTool('tutor', 'studysets')}
              className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 px-2.5 py-2 hover:border-cyan-400/60 transition-colors"
            >
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">Tutor</span>
              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                {tutorEngagementCount} actions
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTool('library', 'materials')}
              className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 px-2.5 py-2 hover:border-cyan-400/60 transition-colors"
            >
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">Library</span>
              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                {libraryEngagementCount} items
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTool('meetings')}
              className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 px-2.5 py-2 hover:border-cyan-400/60 transition-colors"
            >
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                Meetings
              </span>
              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                {meetingsEngagementCount} analyzed
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTool('tutor', 'roadmap')}
              className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 px-2.5 py-2 hover:border-cyan-400/60 transition-colors"
            >
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                Roadmaps
              </span>
              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                {roadmapsCount} active
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div
        role="tablist"
        aria-label="Filter Knowledge Badges by tool category"
        className="flex flex-wrap items-center gap-1.5"
      >
        {CATEGORY_TABS.map((tab) => {
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setCategory(tab.id);
                announce(`Showing ${tab.label} badges.`);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                active
                  ? 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 border-cyan-400/60'
                  : 'bg-slate-50 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Knowledge Badges Grid */}
      <div
        className={`grid grid-cols-1 ${
          simplifiedFocusMode ? 'md:grid-cols-2 gap-3' : 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5'
        }`}
      >
        {visibleBadges.map((item) => {
          const { badge, currentValue, targetValue, percent, unlocked } = item;
          return (
            <article
              key={badge.id}
              className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
                unlocked
                  ? 'border-emerald-400/60 dark:border-emerald-500/45 bg-emerald-50/45 dark:bg-emerald-950/20'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                        unlocked
                          ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {renderBadgeIcon(badge.iconKey, 'w-4 h-4')}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                        {badge.title}
                      </h3>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {badge.tier} · {badge.category}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                      unlocked
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {unlocked ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Unlocked</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Locked</span>
                      </>
                    )}
                  </span>
                </div>

                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {badge.description}
                </p>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-slate-200/80 dark:border-slate-800/80">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="truncate">{badge.criteriaText}</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums shrink-0">
                    {currentValue}/{targetValue}
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-valuenow={percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${badge.title} progress ${percent}%`}
                  className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
                >
                  <div
                    style={{ width: `${Math.max(unlocked ? 100 : percent, 4)}%` }}
                    className={`h-full rounded-full transition-all duration-300 ${
                      unlocked
                        ? 'bg-emerald-600 dark:bg-emerald-400'
                        : 'bg-slate-500 dark:bg-cyan-400'
                    }`}
                  />
                </div>

                {!unlocked && (
                  <button
                    type="button"
                    onClick={() => handleActionForCategory(badge.category)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-cyan-300 hover:underline pt-0.5"
                  >
                    Work toward badge
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Collapsible Recent XP Activity Log */}
      {recentEvents.length > 0 && (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setShowActivityLog((v) => !v)}
            aria-expanded={showActivityLog}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${showActivityLog ? 'rotate-180' : ''}`}
            />
            Recent XP &amp; Streak Activity ({recentEvents.length})
          </button>

          {showActivityLog && (
            <ul className="mt-2.5 divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/70 dark:bg-slate-900/60">
              {recentEvents.slice(0, 8).map((ev) => (
                <li
                  key={ev.id}
                  className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {ev.label}
                    </span>
                    <span className="ml-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {ev.source} · {ev.dateIso.slice(0, 10)}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
                    +{ev.xpEarned} XP
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
