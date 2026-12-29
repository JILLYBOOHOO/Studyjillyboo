import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Flame,
  Layers,
  Loader2,
  Play,
  Plus,
  Send,
  Share2,
  Stethoscope,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  createSharedChallengeDoc,
  createStudyBuddyDoc,
  deleteStudyBuddyDoc,
  incrementStudyBuddyInviteDoc,
  listMySharedChallenges,
  loadStudyBuddies,
  subscribeSharedChallenge,
  submitSharedChallengeEntryDoc,
} from '../lib/firestoreStore';
import type {
  Course,
  InteractiveQuiz,
  SharedChallenge,
  SharedChallengeCard,
  SharedChallengeEntry,
  SharedChallengeMode,
  SharedChallengeQuestion,
  StudyBuddyContact,
  StudySetRecord,
} from '../types';

interface LiveDuelsPanelProps {
  uid: string;
  studentName: string;
  courses: Course[];
  quizzes: InteractiveQuiz[];
  studySets: StudySetRecord[];
  initialChallengeId?: string | null;
  onClearInitialChallengeId?: () => void;
  onImportSharedDeck: (challenge: SharedChallenge) => Promise<void>;
  onLogStudyActivity: (source: 'tutor', label: string, xp: number) => void;
}

const DEFAULT_DUEL_QUESTIONS: SharedChallengeQuestion[] = [
  {
    prompt: 'Which Python snippet safely opens and closes a CSV file automatically?',
    options: [
      'with open("data.csv") as f:',
      'open("data.csv").keep()',
      'file.read_csv("data.csv")',
      'try open("data.csv") end',
    ],
    correctIndex: 0,
    explanation: 'A `with` context manager guarantees clean file closure even if an exception occurs.',
  },
  {
    prompt: 'In Transformers, Self-Attention compares each token using which three projections?',
    options: [
      'Query, Key, Value',
      'Input, Hidden, Output',
      'Precision, Recall, F1',
      'Filter, Map, Reduce',
    ],
    correctIndex: 0,
    explanation: 'Scaled dot-product attention uses Q, K, and V projections.',
  },
  {
    prompt: 'Which SQL clause filters groups AFTER `GROUP BY` and `COUNT(*)`?',
    options: ['HAVING', 'WHERE', 'ORDER BY', 'LIMIT'],
    correctIndex: 0,
    explanation: 'HAVING filters grouped aggregate rows; WHERE runs prior to grouping.',
  },
  {
    prompt: 'Why does React prefer `setCount(c => c + 1)` over `setCount(count + 1)` for chained updates?',
    options: [
      'The updater receives the latest queued state instead of a stale closure',
      'Arrow functions skip DOM re-rendering altogether',
      'React forbids adding numbers directly to state',
      'It saves values directly to localStorage',
    ],
    correctIndex: 0,
    explanation: 'Functional state updates read the most recent pending state.',
  },
  {
    prompt: 'What spacing pattern is built into Japanese/Chinese Kumon & Cuòtíběn review?',
    options: [
      'Day 1, Day 3, Day 7, Day 21 active recall on weak traps',
      'Highlighting every sentence in neon yellow',
      'Cramming 6 hours the night before finals only',
      'Skipping explanations after wrong answers',
    ],
    correctIndex: 0,
    explanation: 'Spaced re-testing targeted at recorded mistakes solidifies neural recall.',
  },
];

const NURSING_DUEL_QUESTIONS: SharedChallengeQuestion[] = [
  {
    prompt: 'Where is the mitral valve Point of Maximal Impulse (PMI) auscultated in an adult?',
    options: [
      '5th intercostal space, left midclavicular line',
      '2nd intercostal space, right sternal border',
      '2nd intercostal space, left sternal border',
      '4th intercostal space, right midclavicular line',
    ],
    correctIndex: 0,
    explanation: 'The cardiac apex / mitral listening post sits at the 5th ICS left midclavicular line.',
  },
  {
    prompt: 'A patient on IV furosemide shows flattened T waves and prominent U waves. Which electrolyte should you check first?',
    options: [
      'Serum Potassium (K+)',
      'Serum Sodium (Na+)',
      'Serum Magnesium only',
      'Total Bilirubin',
    ],
    correctIndex: 0,
    explanation: 'Loop diuretics deplete potassium; hypokalemia produces U waves and ventricular dysrhythmia risk.',
  },
  {
    prompt: 'Before giving digoxin, an adult patient’s 60-second apical pulse is 52 bpm. What is the priority nursing action?',
    options: [
      'Hold digoxin and notify the provider',
      'Give half the prescribed tablet now',
      'Re-check blood pressure and administer',
      'Instruct the patient to jog in place',
    ],
    correctIndex: 0,
    explanation: 'Hold digoxin when the adult apical heart rate is under 60 bpm to avoid bradycardia and toxicity.',
  },
  {
    prompt: 'During elbow flexion, the biceps brachii and triceps brachii function respectively as:',
    options: [
      'Agonist (prime mover) and Antagonist',
      'Both ligaments stabilizing the radius',
      'Synergist tendon and smooth muscle',
      'Sympathetic and parasympathetic nerves',
    ],
    correctIndex: 0,
    explanation: 'Skeletal muscles pull in opposing pairs: biceps contracts (agonist) while triceps relaxes (antagonist).',
  },
  {
    prompt: 'Which microscopic kidney structure directly filters blood plasma across Bowman capsule?',
    options: [
      'Glomerulus',
      'Collecting duct',
      'Ureteral sphincter',
      'Loop of Henle ascending limb',
    ],
    correctIndex: 0,
    explanation: 'High-pressure capillaries in the glomerulus drive ultrafiltration into Bowman space.',
  },
];

export function LiveDuelsPanel({
  uid,
  studentName,
  courses,
  quizzes,
  studySets,
  initialChallengeId,
  onClearInitialChallengeId,
  onImportSharedDeck,
  onLogStudyActivity,
}: LiveDuelsPanelProps) {
  const [mode, setMode] = useState<SharedChallengeMode>('duel_quiz');
  const [starterDeckPreset, setStarterDeckPreset] = useState<'ai_code' | 'nursing_med'>('ai_code');
  const [roomTitle, setRoomTitle] = useState('AI & Python 5-Question Speed Duel');
  const [courseCode, setCourseCode] = useState(courses[0]?.code || 'AIL1001');
  const [sourceQuizId, setSourceQuizId] = useState('');
  const [sourceSetId, setSourceSetId] = useState('');
  const [creating, setCreating] = useState(false);

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [activeRoomId, setActiveRoomId] = useState<string>(initialChallengeId || '');
  const [roomChallenge, setRoomChallenge] = useState<SharedChallenge | null>(null);
  const [roomEntries, setRoomEntries] = useState<SharedChallengeEntry[]>([]);
  const [myRooms, setMyRooms] = useState<SharedChallenge[]>([]);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Study Buddies roster state
  const [buddies, setBuddies] = useState<StudyBuddyContact[]>([]);
  const [loadingBuddies, setLoadingBuddies] = useState(false);
  const [addBuddyOpen, setAddBuddyOpen] = useState(false);
  const [buddyName, setBuddyName] = useState('');
  const [buddyHandle, setBuddyHandle] = useState('');
  const [buddyFocus, setBuddyFocus] = useState(courses[0]?.code || 'NURS-201');
  const [savingBuddy, setSavingBuddy] = useState(false);
  const [invitingBuddyId, setInvitingBuddyId] = useState<string | null>(null);
  const [inviteStatusMessage, setInviteStatusMessage] = useState<string | null>(null);

  // Duel gameplay inside active room
  const [playingDuel, setPlayingDuel] = useState(false);
  const [qIdx, setQIdx] = useState(0);
  const [duelScore, setDuelScore] = useState(0);
  const [duelCorrect, setDuelCorrect] = useState(0);
  const [duelCombo, setDuelCombo] = useState(0);
  const [duelBestCombo, setDuelBestCombo] = useState(0);
  const [startedAtMs, setStartedAtMs] = useState(0);
  const [lastPick, setLastPick] = useState<number | null>(null);
  const [submittingScore, setSubmittingScore] = useState(false);
  const [importedDeckDone, setImportedDeckDone] = useState(false);

  useEffect(() => {
    if (initialChallengeId) {
      setActiveRoomId(initialChallengeId);
      setJoinCodeInput(initialChallengeId);
      if (onClearInitialChallengeId) onClearInitialChallengeId();
    }
  }, [initialChallengeId, onClearInitialChallengeId]);

  useEffect(() => {
    if (!uid) return;
    listMySharedChallenges(uid)
      .then(setMyRooms)
      .catch(() => {});
    setLoadingBuddies(true);
    loadStudyBuddies(uid)
      .then(setBuddies)
      .catch(() => {})
      .finally(() => setLoadingBuddies(false));
  }, [uid]);

  useEffect(() => {
    if (!activeRoomId) {
      setRoomChallenge(null);
      setRoomEntries([]);
      return;
    }
    setRoomError(null);
    setPlayingDuel(false);
    setImportedDeckDone(false);
    const unsub = subscribeSharedChallenge(activeRoomId, {
      onChallenge: (ch) => setRoomChallenge(ch),
      onEntries: (entries) => setRoomEntries(entries),
      onError: (err) => setRoomError(err.message),
    });
    return () => unsub();
  }, [activeRoomId]);

  const buildQuestionsAndCards = (): {
    questions: SharedChallengeQuestion[];
    cards: SharedChallengeCard[];
  } => {
    const selectedQuiz = quizzes.find((q) => q.id === sourceQuizId);
    const selectedSet = studySets.find((s) => s.id === sourceSetId);

    const questions: SharedChallengeQuestion[] = [];
    if (selectedQuiz) {
      for (const q of selectedQuiz.questions || []) {
        if (q.type === 'mcq' && Array.isArray(q.options) && q.options.length >= 2) {
          questions.push({
            prompt: q.prompt,
            options: q.options.slice(0, 4),
            correctIndex: q.correctOptionIndex ?? 0,
            explanation: q.explanation || q.modelAnswer,
          });
        }
      }
    }
    if (questions.length < 3 && selectedSet && selectedSet.cards.length >= 3) {
      for (const c of selectedSet.cards.slice(0, 5)) {
        const wrong = selectedSet.cards
          .filter((o) => o.id !== c.id)
          .map((o) => o.definition.slice(0, 140))
          .slice(0, 3);
        if (wrong.length >= 2) {
          const right = c.definition.slice(0, 140);
          const opts = [right, ...wrong];
          const shift = c.term.length % opts.length;
          const rotated = [...opts.slice(shift), ...opts.slice(0, shift)];
          questions.push({
            prompt: `Define "${c.term}":`,
            options: rotated,
            correctIndex: rotated.indexOf(right),
            explanation: c.hint || right,
          });
        }
      }
    }
    if (questions.length === 0) {
      questions.push(
        ...(starterDeckPreset === 'nursing_med' ? NURSING_DUEL_QUESTIONS : DEFAULT_DUEL_QUESTIONS),
      );
    }

    const cards: SharedChallengeCard[] = selectedSet
      ? selectedSet.cards.slice(0, 15).map((c) => ({
          term: c.term,
          definition: c.definition,
          hint: c.hint,
        }))
      : questions.map((q, idx) => ({
          term: `Challenge #${idx + 1}`,
          definition: q.options[q.correctIndex] || q.explanation,
          hint: q.explanation,
        }));

    return { questions: questions.slice(0, 8), cards };
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoomError(null);
    setCreating(true);
    try {
      const { questions, cards } = buildQuestionsAndCards();
      const newId = await createSharedChallengeDoc(uid, studentName || 'StudyTrack Student', {
        title: roomTitle.trim() || 'Live Classmate Speed Duel',
        courseCode: courseCode || 'GENERAL',
        mode,
        questions,
        cards,
      });
      setActiveRoomId(newId);
      setJoinCodeInput(newId);
      const refreshed = await listMySharedChallenges(uid).catch(() => []);
      if (refreshed.length > 0) setMyRooms(refreshed);
      onLogStudyActivity('tutor', `Created live challenge room ${newId}`, 20);
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Could not create challenge room.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinByInput = (e: React.FormEvent) => {
    e.preventDefault();
    let raw = joinCodeInput.trim();
    if (!raw) return;
    if (raw.includes('duel=')) {
      try {
        const url = new URL(raw);
        raw = url.searchParams.get('duel') || raw;
      } catch {
        const match = raw.match(/duel=([A-Za-z0-9_\-]+)/);
        if (match) raw = match[1];
      }
    }
    const normalized = /^[a-z0-9-]+$/i.test(raw) ? raw.toUpperCase() : raw;
    setActiveRoomId(normalized);
  };

  const copyShareLink = async (roomId: string) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?duel=${encodeURIComponent(roomId)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(roomId);
      window.setTimeout(() => setCopiedId(null), 2400);
    } catch {
      // Ignore clipboard denials
    }
  };

  const handleAddStudyBuddy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !buddyName.trim()) return;
    setSavingBuddy(true);
    setRoomError(null);
    try {
      await createStudyBuddyDoc(uid, {
        buddyName: buddyName.trim(),
        buddyHandle: buddyHandle.trim(),
        courseFocus: buddyFocus.trim() || 'GENERAL',
      });
      const updated = await loadStudyBuddies(uid);
      setBuddies(updated);
      setBuddyName('');
      setBuddyHandle('');
      setAddBuddyOpen(false);
      onLogStudyActivity('tutor', `Added Study Buddy: ${buddyName.trim()}`, 10);
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Could not save study buddy.');
    } finally {
      setSavingBuddy(false);
    }
  };

  const handleInviteBuddyToDuel = async (buddy: StudyBuddyContact) => {
    if (!uid) return;
    setInvitingBuddyId(buddy.id);
    setRoomError(null);
    try {
      let targetRoomId = activeRoomId;
      if (!targetRoomId) {
        const { questions, cards } = buildQuestionsAndCards();
        targetRoomId = await createSharedChallengeDoc(uid, studentName || 'StudyTrack Student', {
          title:
            roomTitle.trim() ||
            `Study Buddy Duel vs ${buddy.buddyName} (${buddy.courseFocus})`,
          courseCode: buddy.courseFocus || courseCode || 'GENERAL',
          mode: 'duel_quiz',
          questions,
          cards,
        });
        setActiveRoomId(targetRoomId);
        setJoinCodeInput(targetRoomId);
        const refreshed = await listMySharedChallenges(uid).catch(() => []);
        if (refreshed.length > 0) setMyRooms(refreshed);
      }

      await copyShareLink(targetRoomId);
      await incrementStudyBuddyInviteDoc(uid, buddy.id, targetRoomId);
      const updatedBuddies = await loadStudyBuddies(uid);
      setBuddies(updatedBuddies);
      setInviteStatusMessage(
        `Invite link for room ${targetRoomId} copied! Share it with ${buddy.buddyName}${buddy.buddyHandle ? ` (${buddy.buddyHandle})` : ''} to start the head-to-head race.`,
      );
      window.setTimeout(() => setInviteStatusMessage(null), 6000);
      onLogStudyActivity('tutor', `Invited Study Buddy ${buddy.buddyName} to Duel ${targetRoomId}`, 15);
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Could not send study buddy invite.');
    } finally {
      setInvitingBuddyId(null);
    }
  };

  const handleDeleteStudyBuddy = async (buddyId: string) => {
    if (!uid) return;
    try {
      await deleteStudyBuddyDoc(uid, buddyId);
      setBuddies((prev) => prev.filter((b) => b.id !== buddyId));
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Could not remove study buddy.');
    }
  };

  const startDuelAttempt = () => {
    setQIdx(0);
    setDuelScore(0);
    setDuelCorrect(0);
    setDuelCombo(0);
    setDuelBestCombo(0);
    setLastPick(null);
    setStartedAtMs(Date.now());
    setPlayingDuel(true);
  };

  const activeQuestion =
    roomChallenge && playingDuel ? roomChallenge.questions[qIdx] || null : null;

  const handleDuelAnswer = async (optIdx: number) => {
    if (!roomChallenge || !activeQuestion || lastPick !== null) return;
    setLastPick(optIdx);
    const isCorrect = optIdx === activeQuestion.correctIndex;
    const nextCombo = isCorrect ? duelCombo + 1 : 0;
    const nextBest = Math.max(duelBestCombo, nextCombo);
    const earned = isCorrect ? 100 + nextCombo * 25 : 0;
    const nextScore = duelScore + earned;
    const nextCorrect = duelCorrect + (isCorrect ? 1 : 0);

    setDuelCombo(nextCombo);
    setDuelBestCombo(nextBest);
    setDuelScore(nextScore);
    setDuelCorrect(nextCorrect);

    window.setTimeout(async () => {
      const nextIndex = qIdx + 1;
      if (nextIndex >= roomChallenge.questions.length) {
        setPlayingDuel(false);
        setLastPick(null);
        setSubmittingScore(true);
        try {
          const total = Math.max(1, roomChallenge.questions.length);
          const elapsed = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));
          await submitSharedChallengeEntryDoc(roomChallenge.id, uid, {
            displayName: studentName || 'Classmate',
            score: nextScore,
            correctCount: nextCorrect,
            totalQuestions: total,
            accuracyPct: Math.round((nextCorrect / total) * 100),
            bestCombo: nextBest,
            elapsedSeconds: elapsed,
          });
          onLogStudyActivity('tutor', `Finished Live Duel (${roomChallenge.id})`, 35);
        } finally {
          setSubmittingScore(false);
        }
      } else {
        setQIdx(nextIndex);
        setLastPick(null);
      }
    }, 650);
  };

  const myShareLink = useMemo(
    () =>
      activeRoomId
        ? `${typeof window !== 'undefined' ? window.location.origin : ''}${typeof window !== 'undefined' ? window.location.pathname : ''}?duel=${encodeURIComponent(activeRoomId)}`
        : '',
    [activeRoomId],
  );

  return (
    <div className="space-y-6">
      {/* Study Buddy Arena Header + Roster */}
      <section
        aria-label="Study Buddies Roster"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
              Study Buddy Live Arena — Invite Friends &amp; Compete
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Save regular study partners, send instant 1-click duel invite links for shared study sessions, and race head-to-head on quizzes &amp; flashcards.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddBuddyOpen((v) => !v)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            {addBuddyOpen ? 'Close Form' : 'Add Study Buddy'}
          </button>
        </div>

        {addBuddyOpen && (
          <form
            onSubmit={(e) => void handleAddStudyBuddy(e)}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-3.5 rounded-xl border border-cyan-500/35 bg-slate-50 dark:bg-slate-950"
          >
            <input
              type="text"
              required
              value={buddyName}
              onChange={(e) => setBuddyName(e.target.value)}
              placeholder="Friend's name (e.g. Jordan Lee)"
              aria-label="Study buddy name"
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={buddyHandle}
              onChange={(e) => setBuddyHandle(e.target.value)}
              placeholder="Handle or email (optional)"
              aria-label="Study buddy handle or email"
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={buddyFocus}
              onChange={(e) => setBuddyFocus(e.target.value)}
              placeholder="Course / track (e.g. NURS-201)"
              aria-label="Study buddy course focus"
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={savingBuddy || !buddyName.trim()}
              className="min-h-[40px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {savingBuddy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              Save Buddy
            </button>
          </form>
        )}

        {inviteStatusMessage && (
          <div
            role="status"
            className="rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{inviteStatusMessage}</span>
          </div>
        )}

        {loadingBuddies ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Loading your study buddies...
          </p>
        ) : buddies.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No saved study buddies yet. Add a classmate or lab partner above to send 1-click duel invites.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {buddies.map((buddy) => (
              <div
                key={buddy.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/75 p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {buddy.buddyName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {buddy.courseFocus}
                    {buddy.buddyHandle ? ` · ${buddy.buddyHandle}` : ''}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {buddy.invitesSent} invites sent
                    {buddy.lastDuelRoomId ? ` · Last room: ${buddy.lastDuelRoomId}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={invitingBuddyId === buddy.id}
                    onClick={() => void handleInviteBuddyToDuel(buddy)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    {invitingBuddyId === buddy.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Send className="w-3 h-3" />
                    )}
                    Invite to Duel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteStudyBuddy(buddy.id)}
                    aria-label={`Remove study buddy ${buddy.buddyName}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Create or Join Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={(e) => void handleCreateRoom(e)}
          className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 space-y-3.5"
        >
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Host Live Classmate Duel or Shared Deck
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create a live Firestore room link classmates can open to race on the leaderboard or
                import your cards.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('duel_quiz')}
              className={`min-h-[40px] rounded-xl text-xs font-bold border transition-colors ${
                mode === 'duel_quiz'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-cyan-500 dark:text-slate-950'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              Live Speed Duel
            </button>
            <button
              type="button"
              onClick={() => setMode('shared_deck')}
              className={`min-h-[40px] rounded-xl text-xs font-bold border transition-colors ${
                mode === 'shared_deck'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-cyan-500 dark:text-slate-950'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              Shareable Study Deck
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={roomTitle}
              onChange={(e) => setRoomTitle(e.target.value)}
              placeholder="Room title..."
              className="sm:col-span-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
            />
            <select
              aria-label="Course code for challenge"
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="GENERAL">GENERAL</option>
              <option value="NURS-201">NURS-201</option>
              {courses.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>

          {!sourceQuizId && !sourceSetId && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setStarterDeckPreset('ai_code');
                  setRoomTitle('AI & Python 5-Question Speed Duel');
                }}
                className={`min-h-[36px] rounded-xl text-xs font-semibold border transition-colors ${
                  starterDeckPreset === 'ai_code'
                    ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-200'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300'
                }`}
              >
                AI &amp; Code Starter Deck
              </button>
              <button
                type="button"
                onClick={() => {
                  setStarterDeckPreset('nursing_med');
                  setCourseCode('NURS-201');
                  setRoomTitle('NCLEX Cardiac & Anatomy Speed Duel');
                }}
                className={`min-h-[36px] rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors ${
                  starterDeckPreset === 'nursing_med'
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5" />
                Nursing &amp; Anatomy Deck
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              aria-label="Pull questions from existing quiz"
              value={sourceQuizId}
              onChange={(e) => setSourceQuizId(e.target.value)}
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="">
                Starter Pack ({starterDeckPreset === 'nursing_med' ? 'Nursing & Anatomy' : 'AI & Code'})
              </option>
              {quizzes.map((q) => (
                <option key={q.id} value={q.id}>
                  Quiz: {q.title}
                </option>
              ))}
            </select>

            <select
              aria-label="Attach cards from Study Set"
              value={sourceSetId}
              onChange={(e) => setSourceSetId(e.target.value)}
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="">Auto Cards from Questions</option>
              {studySets.map((s) => (
                <option key={s.id} value={s.id}>
                  Deck: {s.title} ({s.cards.length} cards)
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full min-h-[44px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
            Create Live Room &amp; Share Link
          </button>
        </form>

        {/* Join Existing Room & My Hosted Rooms */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Join Classmate Room by Code or Link
          </h3>

          <form onSubmit={handleJoinByInput} className="flex gap-2">
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value)}
              placeholder="Paste Room Code (e.g. DUEL-A8K2P9) or ?duel= link"
              aria-label="Room code or invite link"
              className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-bold shrink-0"
            >
              Join Room
            </button>
          </form>

          {myRooms.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Your Recent Hosted Rooms
              </p>
              <div className="space-y-1.5 max-h-[150px] overflow-y-auto">
                {myRooms.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRoomId(r.id);
                        setJoinCodeInput(r.id);
                      }}
                      className="text-left min-w-0 flex-1 font-semibold text-slate-800 dark:text-slate-100 hover:underline truncate"
                    >
                      {r.id} · {r.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyShareLink(r.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold shrink-0"
                    >
                      {copiedId === r.id ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedId === r.id ? 'Copied' : 'Copy Link'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {roomError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-800 dark:text-rose-200"
        >
          {roomError}
        </div>
      )}

      {/* Active Real-Time Room Arena & Live Leaderboard */}
      {activeRoomId && roomChallenge && (
        <section
          aria-label={`Live Room ${roomChallenge.id}`}
          className="rounded-2xl border border-cyan-500/35 bg-white dark:bg-slate-950/90 p-5 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs font-mono font-bold text-cyan-700 dark:text-cyan-300">
                ROOM {roomChallenge.id} · Hosted by {roomChallenge.creatorName} ·{' '}
                {roomChallenge.courseCode}
              </p>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                {roomChallenge.title}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void copyShareLink(roomChallenge.id)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                {copiedId === roomChallenge.id ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId === roomChallenge.id ? 'Invite Link Copied!' : 'Copy Duel Link'}
              </button>

              {roomChallenge.cards.length > 0 && (
                <button
                  type="button"
                  disabled={importedDeckDone}
                  onClick={async () => {
                    await onImportSharedDeck(roomChallenge);
                    setImportedDeckDone(true);
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60"
                >
                  <Layers className="w-3.5 h-3.5" />
                  {importedDeckDone
                    ? 'Imported into Study Sets!'
                    : `Save ${roomChallenge.cards.length} Cards to My Sets`}
                </button>
              )}
            </div>
          </div>

          {myShareLink && (
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 border border-slate-200 dark:border-slate-800">
              Share URL: {myShareLink}
            </p>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Playable Duel Stage */}
            <div className="lg:col-span-7 space-y-4">
              {!playingDuel ? (
                <div className="rounded-2xl bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 text-white p-6 text-center space-y-4">
                  <Flame className="w-9 h-9 text-amber-400 mx-auto" />
                  <div>
                    <h4 className="text-lg font-extrabold">
                      {roomChallenge.questions.length}-Question Classmate Speed Sprint
                    </h4>
                    <p className="text-xs text-slate-300 mt-1">
                      Build answer combos to maximize your points and claim #1 on the live room
                      scoreboard.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={submittingScore}
                    onClick={startDuelAttempt}
                    className="min-h-[46px] px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm inline-flex items-center gap-2"
                  >
                    {submittingScore ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Play className="w-4 h-4 fill-current" />
                    )}
                    {roomEntries.some((e) => e.uid === uid) ? 'Re-Run Duel for Higher Score' : 'Start Duel'}
                  </button>
                </div>
              ) : activeQuestion ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-5 space-y-4">
                  <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                    <span className="text-cyan-700 dark:text-cyan-300">
                      Question {qIdx + 1} / {roomChallenge.questions.length}
                    </span>
                    <span className="text-amber-600 dark:text-amber-400">
                      Score: {duelScore} pts · Combo: {duelCombo}x
                    </span>
                  </div>
                  <p className="text-base font-bold text-slate-900 dark:text-white">
                    {activeQuestion.prompt}
                  </p>
                  <div className="space-y-2">
                    {activeQuestion.options.map((opt, idx) => {
                      const picked = lastPick !== null;
                      const isRight = idx === activeQuestion.correctIndex;
                      const isChosen = lastPick === idx;
                      let style =
                        'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 hover:border-cyan-500';
                      if (picked) {
                        if (isRight) {
                          style =
                            'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-100';
                        } else if (isChosen) {
                          style =
                            'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-100';
                        }
                      }
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={picked}
                          onClick={() => void handleDuelAnswer(idx)}
                          className={`w-full min-h-[46px] text-left rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-medium flex items-center justify-between gap-2 ${style}`}
                        >
                          <span>
                            <strong className="mr-2 text-cyan-700 dark:text-cyan-300">
                              {String.fromCharCode(65 + idx)}.
                            </strong>
                            {opt}
                          </span>
                          {picked && isRight && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                          {picked && isChosen && !isRight && (
                            <XCircle className="w-4 h-4 text-rose-500" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Live Realtime Firestore Leaderboard */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  Live Scoreboard ({roomEntries.length})
                </h4>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Real-Time Sync
                </span>
              </div>

              {roomEntries.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                  No scores submitted yet — finish the sprint to claim #1!
                </p>
              ) : (
                <div className="space-y-2">
                  {roomEntries.map((entry, idx) => (
                    <div
                      key={entry.id}
                      className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-xs ${
                        entry.uid === uid
                          ? 'border-cyan-500/60 bg-cyan-50/70 dark:bg-cyan-950/35'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950'
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-mono font-bold text-amber-600 dark:text-amber-400 w-5 shrink-0 tabular-nums">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white truncate">
                            {entry.displayName} {entry.uid === uid ? '(You)' : ''}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {entry.accuracyPct}% · {entry.bestCombo}x combo · {entry.elapsedSeconds}s
                          </p>
                        </div>
                      </div>
                      <span className="font-extrabold text-sm text-cyan-700 dark:text-cyan-300 tabular-nums shrink-0">
                        {entry.score} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
