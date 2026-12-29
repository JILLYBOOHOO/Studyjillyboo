import { ArrowUpRight, Dna, Sparkles, TrendingUp } from 'lucide-react';
import type { AdaptiveDnaModality, AdaptiveDnaProfile, LearnerStyle } from '../types';

interface AdaptiveLearningDnaPanelProps {
  profile: AdaptiveDnaProfile;
  onChangePreferredStyle: (style: LearnerStyle) => void;
  onLaunchModality: (modality: AdaptiveDnaModality) => void;
}

const MODALITY_META: Array<{
  key: AdaptiveDnaModality;
  label: string;
  hint: string;
}> = [
  { key: 'visual_3d', label: '3D Models & Visuals', hint: 'Explodable diagrams & WebGL scenes' },
  { key: 'audio_story', label: 'Audio Lessons', hint: 'Spoken breakdowns & live voice tutor' },
  { key: 'shorts_feed', label: 'Study Shorts', hint: 'Rapid vertical recall clips' },
  { key: 'flashcards', label: 'Flashcards (SM-2)', hint: 'Spaced repetition active recall' },
  { key: 'socratic_ai', label: 'Socratic & Quizzes', hint: 'Guided problem solving & drills' },
  { key: 'code_lab', label: 'Live Code Sandbox', hint: 'Line-by-line interactive execution' },
  { key: 'sim_labs', label: 'Simulation Labs', hint: 'Hands-on scenario labs' },
  { key: 'teach_ai', label: 'Teach the AI', hint: 'Feynman explanation check' },
];

export function AdaptiveLearningDnaPanel({
  profile,
  onChangePreferredStyle,
  onLaunchModality,
}: AdaptiveLearningDnaPanelProps) {
  const ranked = [...MODALITY_META].sort(
    (a, b) =>
      (profile.modalities[b.key]?.masteryScore ?? 60) -
      (profile.modalities[a.key]?.masteryScore ?? 60),
  );
  const topMode = ranked[0];
  const growthMode = ranked[ranked.length - 1];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/85 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
              <Dna className="w-4.5 h-4.5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Adaptive Learning DNA
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tracks which study methods actually raise your accuracy and retention — beyond self-reported style.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="dna-style-select" className="text-slate-500 dark:text-slate-400 font-medium">
              Baseline Style:
            </label>
            <select
              id="dna-style-select"
              value={profile.preferredStyle}
              onChange={(e) => onChangePreferredStyle(e.target.value as LearnerStyle)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100"
            >
              <option value="visual">Visual</option>
              <option value="auditory">Auditory</option>
              <option value="hands_on">Hands-On</option>
              <option value="reading">Reading / Writing</option>
            </select>
          </div>
        </div>

        {/* Empirical Summary Strip */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Highest Empirical Retention
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                {topMode.label} ({profile.modalities[topMode.key]?.masteryScore ?? 60}%)
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">{topMode.hint}</p>
            </div>
            <button
              type="button"
              onClick={() => onLaunchModality(topMode.key)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white shrink-0"
            >
              Launch <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" />
                Next Cross-Training Opportunity
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                {growthMode.label} ({profile.modalities[growthMode.key]?.masteryScore ?? 60}%)
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Try 1 short session here to diversify recall pathways.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onLaunchModality(growthMode.key)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              Try <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* All 8 Modality Effectiveness Bars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {ranked.map((m) => {
            const stat = profile.modalities[m.key] || {
              attempts: 0,
              wins: 0,
              masteryScore: 60,
              lastUsedAt: '',
            };
            const winRate =
              stat.attempts > 0 ? `${Math.round((stat.wins / stat.attempts) * 100)}% win` : 'Ready';
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => onLaunchModality(m.key)}
                className="text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 hover:border-cyan-500/50 transition-colors space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {m.label}
                  </span>
                  <span className="text-xs font-bold text-cyan-700 dark:text-cyan-300 tabular-nums shrink-0">
                    {stat.masteryScore}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${Math.max(8, stat.masteryScore)}%` }}
                    className="h-full rounded-full bg-cyan-600 dark:bg-cyan-400 transition-all"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {stat.attempts} sessions · {winRate}
                </p>
              </button>
            );
          })}
        </div>

        {/* Recent Empirical Signals */}
        {profile.recentSignals.length > 0 && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Recent Mastery Signals
            </h3>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {profile.recentSignals.slice(0, 5).map((sig, i) => (
                <div
                  key={`${sig.timestamp}-${i}`}
                  className="py-1.5 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-slate-800 dark:text-slate-200 truncate">
                    {sig.topic} · {MODALITY_META.find((m) => m.key === sig.modality)?.label || sig.modality}
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums shrink-0 ${
                      sig.deltaPct >= 0
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {sig.deltaPct >= 0 ? `+${sig.deltaPct}%` : `${sig.deltaPct}%`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
