import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  BookmarkPlus,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  ExternalLink,
  Globe,
  GraduationCap,
  Headphones,
  Layers,
  Loader2,
  RotateCw,
  Search,
  ShieldCheck,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  MASTERY_LIBRARY_SUMMARY,
  MASTERY_LIBRARY_TRACKS,
  type MasteryDomain,
  type MasteryFlashcard,
  type MasteryQuickChallenge,
  type MasterySourceLink,
  type MasteryTrack,
} from '../lib/masteryLibraryCatalog';
import { safeFetchJson } from '../lib/safeFetchJson';
import type { Course, SmartNoteCard } from '../types';
import { CalculusInteractiveGraph } from './CalculusInteractiveGraph';
import { MathText } from './MathText';

interface MasteryLibraryStudioProps {
  courses: Course[];
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onListenToTopic?: (topic: string, courseCode?: string) => void;
  onStartQuizTopic?: (courseCode: string, materialId: string, topicFocus: string) => void;
  onRecordPracticeXp?: (source: 'library' | 'tutor', label: string, xp: number) => void;
}

type StageMode = 'cheatsheet' | 'flashcards' | 'sprint' | 'turbo';

interface CustomTurboPack {
  topic: string;
  trackName: string;
  memoryTrick: string;
  cheatSheet: string;
  flashcards: MasteryFlashcard[];
  challenges: MasteryQuickChallenge[];
  sources: MasterySourceLink[];
}

interface PersistedLibraryState {
  domain: MasteryDomain;
  trackId: string;
  masteredCardIds: string[];
  solvedChallengeIds: string[];
  turboPacksByTrack: Record<string, CustomTurboPack>;
}

const STORAGE_KEY = 'studytrack_mastery_library_v1';

const DEFAULT_PERSISTED: PersistedLibraryState = {
  domain: 'coding',
  trackId: 'code-python',
  masteredCardIds: [],
  solvedChallengeIds: [],
  turboPacksByTrack: {},
};

function readPersistedState(): PersistedLibraryState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PERSISTED;
    const parsed = JSON.parse(raw) as Partial<PersistedLibraryState>;
    return {
      domain:
        parsed.domain === 'coding' ||
        parsed.domain === 'language' ||
        parsed.domain === 'calculus' ||
        parsed.domain === 'academics' ||
        parsed.domain === 'professions'
          ? parsed.domain
          : 'coding',
      trackId: typeof parsed.trackId === 'string' ? parsed.trackId : 'code-python',
      masteredCardIds: Array.isArray(parsed.masteredCardIds)
        ? parsed.masteredCardIds.slice(0, 400)
        : [],
      solvedChallengeIds: Array.isArray(parsed.solvedChallengeIds)
        ? parsed.solvedChallengeIds.slice(0, 400)
        : [],
      turboPacksByTrack:
        parsed.turboPacksByTrack && typeof parsed.turboPacksByTrack === 'object'
          ? parsed.turboPacksByTrack
          : {},
    };
  } catch {
    return DEFAULT_PERSISTED;
  }
}

function speakTextAloud(text: string, lang: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang || 'en-US';
    utter.rate = lang.startsWith('en') ? 1.0 : 0.9;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech synthesis fallback failures
  }
}

export function MasteryLibraryStudio({
  courses,
  onSaveSmartNote,
  onListenToTopic,
  onStartQuizTopic,
  onRecordPracticeXp,
}: MasteryLibraryStudioProps) {
  const initialState = useMemo(() => readPersistedState(), []);
  const [domain, setDomain] = useState<MasteryDomain>(initialState.domain);
  const [trackId, setTrackId] = useState<string>(initialState.trackId);
  const [searchQuery, setSearchQuery] = useState('');
  const [stageMode, setStageMode] = useState<StageMode>('cheatsheet');

  // Interactive drill state
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [masteredCardIds, setMasteredCardIds] = useState<string[]>(initialState.masteredCardIds);
  const [solvedChallengeIds, setSolvedChallengeIds] = useState<string[]>(
    initialState.solvedChallengeIds,
  );
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [savingNote, setSavingNote] = useState(false);
  const [savedTrackNoteId, setSavedTrackNoteId] = useState<string | null>(null);
  const [speakingNotice, setSpeakingNotice] = useState<string | null>(null);

  // Custom AI Turbo Pack state
  const [turboTopicInput, setTurboTopicInput] = useState('');
  const [turboLoading, setTurboLoading] = useState(false);
  const [turboError, setTurboError] = useState<string | null>(null);
  const [turboPacksByTrack, setTurboPacksByTrack] = useState<Record<string, CustomTurboPack>>(
    initialState.turboPacksByTrack,
  );

  useEffect(() => {
    try {
      const payload: PersistedLibraryState = {
        domain,
        trackId,
        masteredCardIds: masteredCardIds.slice(-300),
        solvedChallengeIds: solvedChallengeIds.slice(-300),
        turboPacksByTrack,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }, [domain, trackId, masteredCardIds, solvedChallengeIds, turboPacksByTrack]);

  const domainTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MASTERY_LIBRARY_TRACKS.filter((t) => {
      if (!q && t.domain !== domain) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.subtitleTag.toLowerCase().includes(q) ||
        t.oneLineHook.toLowerCase().includes(q)
      );
    });
  }, [domain, searchQuery]);

  const activeTrack: MasteryTrack = useMemo(() => {
    const direct = MASTERY_LIBRARY_TRACKS.find((t) => t.id === trackId);
    if (direct && (searchQuery.trim() || direct.domain === domain)) return direct;
    return domainTracks[0] || MASTERY_LIBRARY_TRACKS[0];
  }, [trackId, domain, domainTracks, searchQuery]);

  const activeTurboPack = turboPacksByTrack[activeTrack.id] || null;

  const combinedFlashcards = useMemo(() => {
    return activeTurboPack
      ? [...activeTurboPack.flashcards, ...activeTrack.flashcards]
      : activeTrack.flashcards;
  }, [activeTrack, activeTurboPack]);

  const combinedChallenges = useMemo(() => {
    return activeTurboPack
      ? [...activeTurboPack.challenges, ...activeTrack.challenges]
      : activeTrack.challenges;
  }, [activeTrack, activeTurboPack]);

  const combinedSources = useMemo(() => {
    if (!activeTurboPack?.sources?.length) return activeTrack.bestSources;
    const seen = new Set(activeTrack.bestSources.map((s) => s.url));
    return [
      ...activeTrack.bestSources,
      ...activeTurboPack.sources.filter((s) => s.url && !seen.has(s.url)),
    ];
  }, [activeTrack, activeTurboPack]);

  const currentCard =
    combinedFlashcards[cardIndex % Math.max(1, combinedFlashcards.length)] || null;

  const handleSelectDomain = (nextDomain: MasteryDomain) => {
    setDomain(nextDomain);
    setSearchQuery('');
    const first = MASTERY_LIBRARY_TRACKS.find((t) => t.domain === nextDomain);
    if (first) {
      setTrackId(first.id);
      setCardIndex(0);
      setCardFlipped(false);
    }
  };

  const handleSelectTrack = (t: MasteryTrack) => {
    setDomain(t.domain);
    setTrackId(t.id);
    setCardIndex(0);
    setCardFlipped(false);
    setTurboError(null);
  };

  const handlePlayAudio = (text: string, lang: string) => {
    speakTextAloud(text, lang);
    setSpeakingNotice(lang);
    window.setTimeout(() => setSpeakingNotice(null), 1800);
  };

  const handleMarkCardMastered = (cardId: string) => {
    if (!masteredCardIds.includes(cardId)) {
      setMasteredCardIds((prev) => [...prev, cardId]);
      onRecordPracticeXp?.('library', `Mastered card in ${activeTrack.name}`, 10);
    }
    setCardFlipped(false);
    setCardIndex((prev) => (prev + 1) % Math.max(1, combinedFlashcards.length));
  };

  const handlePickChallengeOption = (challenge: MasteryQuickChallenge, optIdx: number) => {
    setSelectedAnswers((prev) => ({ ...prev, [challenge.id]: optIdx }));
    if (optIdx === challenge.correctIndex && !solvedChallengeIds.includes(challenge.id)) {
      setSolvedChallengeIds((prev) => [...prev, challenge.id]);
      onRecordPracticeXp?.('library', `Solved ${activeTrack.name} quick sprint`, 15);
    }
  };

  const handleSaveTrackCheatSheet = async () => {
    if (savingNote) return;
    setSavingNote(true);
    try {
      const targetCourse = courses[0]?.code || 'GENERAL';
      await onSaveSmartNote({
        courseCode: targetCourse,
        title: `${activeTrack.name} — Smart Cheat Sheet & Best Sources`,
        cardType: activeTrack.domain === 'coding' ? 'code' : 'note',
        colorTag:
          activeTrack.domain === 'coding'
            ? 'blue'
            : activeTrack.domain === 'language'
              ? 'emerald'
              : activeTrack.domain === 'calculus'
                ? 'amber'
                : activeTrack.domain === 'academics'
                  ? 'rose'
                  : 'slate',
        pinned: false,
        content: [
          `## Quick Intuition`,
          activeTrack.oneLineHook,
          '',
          `## 15-Second Memory Trick`,
          activeTrack.funMemoryTrick,
          '',
          `## High-Yield Cheat Sheet`,
          activeTrack.quickCheatSheet,
          '',
          `## Best Verified Places to Study`,
          ...combinedSources.map((s) => `- **${s.title}** (${s.sourceType}): ${s.url}`),
        ].join('\n'),
        codeLanguage: activeTrack.domain === 'coding' ? 'typescript' : 'markdown',
        codeSettings: {
          theme: 'dark',
          showLineNumbers: activeTrack.domain === 'coding',
          wordWrap: true,
          fontSize: 'md',
        },
        checklistItems: [],
        keywords: [activeTrack.name, activeTrack.domain, 'mastery-library'],
        reminderAt: '',
        sourceLabel: 'Dedicated Knowledge & Mastery Library',
        taxonomyFolder: 'School',
      });
      setSavedTrackNoteId(activeTrack.id);
      window.setTimeout(() => setSavedTrackNoteId(null), 2200);
    } finally {
      setSavingNote(false);
    }
  };

  const handleGenerateTurboPack = async (e: React.FormEvent) => {
    e.preventDefault();
    const subtopic = turboTopicInput.trim() || `${activeTrack.name} core fundamentals & shortcuts`;
    setTurboLoading(true);
    setTurboError(null);
    try {
      const { ok, data } = await safeFetchJson<{
        pack?: CustomTurboPack;
        error?: string;
      }>('/api/academy/quick-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: activeTrack.domain,
          trackName: activeTrack.name,
          speechLang: activeTrack.speechLang,
          subtopic,
        }),
      });
      if (!ok || !data.pack) {
        throw new Error(data.error || 'Could not gather custom quick pack.');
      }
      setTurboPacksByTrack((prev) => ({
        ...prev,
        [activeTrack.id]: data.pack!,
      }));
      setStageMode('cheatsheet');
      onRecordPracticeXp?.('library', `Generated Turbo Pack for ${activeTrack.name}`, 20);
    } catch (err) {
      setTurboError(err instanceof Error ? err.message : 'Turbo pack request failed.');
    } finally {
      setTurboLoading(false);
    }
  };

  const totalMasteredHere = useMemo(() => {
    const fcCount = combinedFlashcards.filter((c) => masteredCardIds.includes(c.id)).length;
    const chCount = combinedChallenges.filter((c) => solvedChallengeIds.includes(c.id)).length;
    return {
      done: fcCount + chCount,
      total: combinedFlashcards.length + combinedChallenges.length,
    };
  }, [combinedFlashcards, combinedChallenges, masteredCardIds, solvedChallengeIds]);

  return (
    <div className="space-y-5">
      {/* Top Workspace Control Deck */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Dedicated Knowledge &amp; Speed-Learning Library · Verified Docs, University Courses, .gov Standards &amp; Citations
            </p>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white text-balance">
              All-Majors Knowledge &amp; Mastery Library
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Authoritative cheat sheets, citations (APA/MLA/Chicago/IEEE), flashcards, graphs &amp; sprints across Tech/AI/Cybersecurity, 9 World Languages, Math &amp; Calculus, Education, Business/Accounting/Economics, Engineering/Energy, and Nursing/Healthcare.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectDomain('coding')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                domain === 'coding'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              Tech, AI &amp; Coding (<span className="tabular-nums">{MASTERY_LIBRARY_SUMMARY.codingCount}</span>)
            </button>
            <button
              type="button"
              onClick={() => handleSelectDomain('language')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                domain === 'language'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              World Languages (<span className="tabular-nums">{MASTERY_LIBRARY_SUMMARY.languageCount}</span>)
            </button>
            <button
              type="button"
              onClick={() => handleSelectDomain('calculus')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                domain === 'calculus'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Math &amp; Calculus (<span className="tabular-nums">{MASTERY_LIBRARY_SUMMARY.calculusCount}</span>)
            </button>
            <button
              type="button"
              onClick={() => handleSelectDomain('academics')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                domain === 'academics'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Grammar, Citations &amp; Ed (<span className="tabular-nums">{MASTERY_LIBRARY_SUMMARY.academicsCount}</span>)
            </button>
            <button
              type="button"
              onClick={() => handleSelectDomain('professions')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                domain === 'professions'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              Business, Eng &amp; Health (<span className="tabular-nums">{MASTERY_LIBRARY_SUMMARY.professionsCount}</span>)
            </button>
          </div>
        </div>

        {/* Search + Track Selector Bar */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center pt-1 border-t border-slate-200 dark:border-slate-800">
          <div className="relative sm:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Jump to Python, APA/MLA, Accounting, Nursing, Robotics..."
              aria-label="Filter library tracks across coding, languages, math, citations, education, business, engineering, and healthcare"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {domainTracks.map((t) => {
              const active = t.id === activeTrack.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectTrack(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {t.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Two-Zone Interactive Sandbox + Best Verified Places Companion */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT / MAIN STAGE (7 cols on lg, 8 on xl) */}
        <div className="lg:col-span-7 xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
          {/* Active Track Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{activeTrack.difficulty}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Quick Mastery {totalMasteredHere.done}/{totalMasteredHere.total}
                </span>
                {activeTrack.domain === 'language' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{activeTrack.speechLang}</span>
                  </>
                )}
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                {activeTrack.name}
              </h3>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                <MathText text={activeTrack.subtitleTag} as="span" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeTrack.flashcards[0]?.speakText && (
                <button
                  type="button"
                  onClick={() =>
                    handlePlayAudio(
                      activeTrack.flashcards[0].speakText || activeTrack.name,
                      activeTrack.speechLang,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-900 dark:text-white whitespace-nowrap shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400" />
                  {speakingNotice ? 'Speaking...' : 'Hear Native Sample'}
                </button>
              )}

              <button
                type="button"
                disabled={savingNote}
                onClick={() => void handleSaveTrackCheatSheet()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-700 hover:bg-slate-800 dark:hover:bg-blue-600 text-white text-xs font-medium whitespace-nowrap shrink-0"
              >
                {savedTrackNoteId === activeTrack.id ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Saved to Notebook
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    {savingNote ? 'Saving...' : 'Save Cheat Sheet'}
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Stage Learning Mode Switcher */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setStageMode('cheatsheet')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                stageMode === 'cheatsheet'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              60-Sec Cheat Sheet{activeTrack.domain === 'calculus' ? ' & Live Curve' : ''}
            </button>
            <button
              type="button"
              onClick={() => setStageMode('flashcards')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                stageMode === 'flashcards'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Flip Cards (<span className="tabular-nums">{combinedFlashcards.length}</span>)
            </button>
            <button
              type="button"
              onClick={() => setStageMode('sprint')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                stageMode === 'sprint'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Quick Sprint (<span className="tabular-nums">{combinedChallenges.length}</span>)
            </button>
            <button
              type="button"
              onClick={() => setStageMode('turbo')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                stageMode === 'turbo'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400" />
              Fetch Fresh Topic Pack
            </button>
          </div>

          {/* MODE 1: 60-Second Cheat Sheet + Optional Interactive Calculus Graph */}
          {stageMode === 'cheatsheet' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1">
                  <div className="text-[11px] font-semibold text-blue-700 dark:text-cyan-300">
                    Why It Clicks Fast
                  </div>
                  <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    <MathText text={activeTrack.oneLineHook} />
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1">
                  <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    15-Second Memory Trick
                  </div>
                  <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    <MathText text={activeTrack.funMemoryTrick} />
                  </div>
                </div>
              </div>

              {activeTurboPack && (
                <div className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-blue-900 dark:text-blue-200">
                      Custom Topic Pack: {activeTurboPack.topic}
                    </span>
                    <span className="text-[11px] text-blue-700 dark:text-blue-300">
                      Grounded &amp; Saved
                    </span>
                  </div>
                  <div className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                    <MathText text={activeTurboPack.memoryTrick} />
                  </div>
                  <div className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                    <MathText text={activeTurboPack.cheatSheet} />
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 overflow-x-auto">
                <div className="text-xs font-semibold text-slate-900 dark:text-white mb-2">
                  High-Yield Patterns &amp; Essentials
                </div>
                <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  <MathText text={activeTrack.quickCheatSheet} />
                </div>
              </div>

              {activeTrack.domain === 'calculus' && (
                <CalculusInteractiveGraph
                  key={activeTrack.id}
                  initialPreset={activeTrack.calculusPresetId || 'cubic'}
                />
              )}
            </div>
          )}

          {/* MODE 2: Interactive Speed Flip Cards */}
          {stageMode === 'flashcards' && currentCard && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span className="tabular-nums font-medium">
                  Card {(cardIndex % combinedFlashcards.length) + 1} of {combinedFlashcards.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCardFlipped(false);
                      setCardIndex((prev) =>
                        prev === 0 ? combinedFlashcards.length - 1 : prev - 1,
                      );
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCardFlipped(false);
                      setCardIndex((prev) => (prev + 1) % combinedFlashcards.length);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div
                role="button"
                tabIndex={0}
                onClick={() => setCardFlipped((f) => !f)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setCardFlipped((f) => !f);
                  }
                }}
                className="min-h-[210px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-6 flex flex-col justify-between gap-4 cursor-pointer transition-colors hover:border-blue-500"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{cardFlipped ? 'Answer & Explanation' : 'Prompt (Tap card to flip)'}</span>
                  <RotateCw className="w-3.5 h-3.5" />
                </div>

                <div className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-relaxed">
                  <MathText text={cardFlipped ? currentCard.back : currentCard.front} />
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Hint: {currentCard.hint}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {currentCard.speakText && (
                    <button
                      type="button"
                      onClick={() =>
                        handlePlayAudio(currentCard.speakText!, activeTrack.speechLang)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400" />
                      Hear Aloud
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCardFlipped((f) => !f)}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    {cardFlipped ? 'Show Prompt' : 'Reveal Answer'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleMarkCardMastered(currentCard.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {masteredCardIds.includes(currentCard.id)
                    ? 'Mastered · Next Card'
                    : 'Got It (+10 XP)'}
                </button>
              </div>
            </div>
          )}

          {/* MODE 3: Quick Brain Sprint */}
          {stageMode === 'sprint' && (
            <div className="space-y-4">
              {combinedChallenges.map((ch, idx) => {
                const chosen = selectedAnswers[ch.id];
                const answered = chosen !== undefined;
                const isCorrect = answered && chosen === ch.correctIndex;
                return (
                  <div
                    key={ch.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums font-semibold">Challenge {idx + 1}</span>
                      {solvedChallengeIds.includes(ch.id) && (
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          Completed
                        </span>
                      )}
                    </div>

                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      <MathText text={ch.prompt} />
                    </div>

                    {ch.snippet && (
                      <pre className="rounded-lg bg-slate-900 text-slate-100 p-3 text-xs font-mono overflow-x-auto">
                        <code>{ch.snippet}</code>
                      </pre>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {ch.options.map((opt, optIdx) => {
                        const isThisChosen = chosen === optIdx;
                        const isRightOpt = ch.correctIndex === optIdx;
                        let style =
                          'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800';
                        if (answered) {
                          if (isRightOpt) {
                            style =
                              'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-200';
                          } else if (isThisChosen) {
                            style =
                              'bg-amber-50 dark:bg-amber-950/50 border-amber-500 text-amber-900 dark:text-amber-200';
                          }
                        }
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => handlePickChallengeOption(ch, optIdx)}
                            className={`text-left px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors ${style}`}
                          >
                            <MathText text={opt} as="span" />
                          </button>
                        );
                      })}
                    </div>

                    {answered && (
                      <div className="text-xs text-slate-700 dark:text-slate-300 pt-1">
                        <strong className={isCorrect ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                          {isCorrect ? 'Correct: ' : 'Try Again / Note: '}
                        </strong>
                        <MathText text={ch.explanation} as="span" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* MODE 4: Gather Custom AI Turbo Pack + Live Grounded Sources */}
          {stageMode === 'turbo' && (
            <form onSubmit={handleGenerateTurboPack} className="space-y-4">
              <div className="space-y-1">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Gather a Smart Fun Pack for Any {activeTrack.name} Sub-Topic
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Pulls fresh high-yield cheat sheets, flashcards, mini-puzzles, and live verified web references for whatever you want to master next.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={turboTopicInput}
                  onChange={(e) => setTurboTopicInput(e.target.value)}
                  placeholder={
                    activeTrack.domain === 'coding'
                      ? `e.g., ${activeTrack.name} async/await, transformers, SQL window functions, or Zero Trust...`
                      : activeTrack.domain === 'language'
                        ? `e.g., ${activeTrack.name} travel phrases, past tense, particles, or alphabet...`
                        : activeTrack.domain === 'calculus'
                          ? `e.g., ${activeTrack.name} Integration by parts, Bayes theorem, or eigenvalues...`
                          : activeTrack.domain === 'academics'
                            ? `e.g., ${activeTrack.name} APA 7th DOI format, IEP measurable goals, or 5E lesson plan...`
                            : `e.g., ${activeTrack.name} DCF valuation, Little's Law, PID tuning, or NCLEX ABCs...`
                  }
                  className="flex-1 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
                <button
                  type="submit"
                  disabled={turboLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  {turboLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Gathering Best Data...
                    </>
                  ) : (
                    <>
                      <Zap className="w-3.5 h-3.5" />
                      Build Smart Pack
                    </>
                  )}
                </button>
              </div>

              {turboError && (
                <p className="text-xs text-red-700 dark:text-red-300" role="alert">
                  {turboError}
                </p>
              )}
            </form>
          )}
        </div>

        {/* RIGHT COMPANION DECK (5 cols on lg, 4 on xl): Best Authoritative Places + 1-Click Actions */}
        <aside className="lg:col-span-5 xl:col-span-4 space-y-4">
          {/* Best Verified Places */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Best Places to Learn {activeTrack.name}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Curated official docs, universities, cultural institutes &amp; practice hubs
              </p>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {combinedSources.map((src, i) => (
                <div key={`${src.url}-${i}`} className="py-3 first:pt-1 last:pb-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        src.verified
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      {src.sourceType}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
                      {src.domain}
                    </span>
                  </div>

                  <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                    {src.title}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {src.whyBest}
                  </p>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-cyan-300 hover:underline pt-0.5"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Open Resource
                  </a>
                </div>
              ))}
            </div>
          </div>

          {/* Smart Launchpad Actions */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-2.5">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Practice Faster in StudyTrack
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Turn this {activeTrack.name} guide into an adaptive quiz until mastered or an audio story lesson.
            </p>

            <div className="space-y-2 pt-1">
              {onStartQuizTopic && (
                <button
                  type="button"
                  onClick={() =>
                    onStartQuizTopic(
                      courses[0]?.code || 'GENERAL',
                      `mastery-${activeTrack.id}`,
                      `${activeTrack.name}: ${activeTrack.oneLineHook}`,
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Quiz Me Until Mastered ({activeTrack.name})
                </button>
              )}

              {onListenToTopic && (
                <button
                  type="button"
                  onClick={() =>
                    onListenToTopic(
                      `${activeTrack.name}: ${activeTrack.oneLineHook} ${activeTrack.funMemoryTrick}`,
                      courses[0]?.code,
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-semibold"
                >
                  <Headphones className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400" />
                  Generate Full Audio Lesson
                </button>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
