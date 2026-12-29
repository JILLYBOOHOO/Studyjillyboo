import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Send,
  ShieldCheck,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import {
  acceptCommunityAnswerDoc,
  createCommunityAnswerDoc,
  createCommunityQuestionDoc,
  deleteCommunityAnswerDoc,
  deleteCommunityQuestionDoc,
  loadCommunityQuestions,
  loadQuestionAnswers,
  toggleAnswerUpvoteDoc,
  toggleQuestionUpvoteDoc,
} from '../lib/firestoreStore';
import type {
  CommunityAnswer,
  CommunityQuestion,
  Course,
  SmartNoteCard,
} from '../types';

interface CommunityQnaPanelProps {
  uid: string;
  studentName: string;
  courses: Course[];
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onLogStudyActivity: (source: 'tutor', label: string, xp: number) => void;
}

function isOfficialVerifiedCitation(url: string): boolean {
  if (!url.trim()) return false;
  try {
    const host = new URL(url.trim()).hostname.toLowerCase().replace(/^www\./, '');
    return (
      host.endsWith('.gov') ||
      host.endsWith('.edu') ||
      host.endsWith('.mil') ||
      host.includes('openstax.org') ||
      host.includes('who.int') ||
      host.includes('ncsbn.org') ||
      host.includes('heart.org') ||
      host.includes('nih.gov')
    );
  } catch {
    return false;
  }
}

export function CommunityQnaPanel({
  uid,
  studentName,
  courses,
  onSaveSmartNote,
  onLogStudyActivity,
}: CommunityQnaPanelProps) {
  const [questions, setQuestions] = useState<CommunityQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string>('');
  const [answers, setAnswers] = useState<CommunityAnswer[]>([]);
  const [loadingAnswers, setLoadingAnswers] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'answered'>('all');
  const [askOpen, setAskOpen] = useState(false);

  // Ask question form
  const [qTitle, setQTitle] = useState('');
  const [qCourse, setQCourse] = useState(courses[0]?.code || 'NURS-101');
  const [qBody, setQBody] = useState('');
  const [qSourceUrl, setQSourceUrl] = useState('');
  const [qTags, setQTags] = useState('');
  const [postingQuestion, setPostingQuestion] = useState(false);

  // Answer form
  const [aBody, setABody] = useState('');
  const [aCitation, setACitation] = useState('');
  const [postingAnswer, setPostingAnswer] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshQuestions = async (selectId?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await loadCommunityQuestions();
      setQuestions(list);
      if (selectId) {
        setSelectedId(selectId);
      } else if (!selectedId && list[0]) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load community questions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshQuestions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setAnswers([]);
      return;
    }
    setLoadingAnswers(true);
    loadQuestionAnswers(selectedId)
      .then(setAnswers)
      .catch(() => setAnswers([]))
      .finally(() => setLoadingAnswers(false));
  }, [selectedId]);

  const filteredQuestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return questions.filter((item) => {
      if (statusFilter === 'open' && item.acceptedAnswerId) return false;
      if (statusFilter === 'answered' && !item.acceptedAnswerId && item.answersCount === 0) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q) ||
        item.courseCode.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [questions, search, statusFilter]);

  const activeQuestion = useMemo(
    () => questions.find((q) => q.id === selectedId) || null,
    [questions, selectedId],
  );

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (qTitle.trim().length < 3 || qBody.trim().length < 3) {
      setErrorMsg('Please enter both a clear question title and details.');
      return;
    }
    setPostingQuestion(true);
    setErrorMsg(null);
    try {
      const urlClean = qSourceUrl.trim();
      const newId = await createCommunityQuestionDoc(uid, studentName || 'StudyTrack Student', {
        courseCode: qCourse || 'GEN-101',
        title: qTitle.trim(),
        body: qBody.trim(),
        tags: qTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 6),
        sourceUrl: urlClean,
        sourceVerified: isOfficialVerifiedCitation(urlClean),
      });
      setQTitle('');
      setQBody('');
      setQSourceUrl('');
      setQTags('');
      setAskOpen(false);
      onLogStudyActivity('tutor', 'Posted community peer question', 15);
      await refreshQuestions(newId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not post question.');
    } finally {
      setPostingQuestion(false);
    }
  };

  const handlePostAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuestion || aBody.trim().length < 2) return;
    setPostingAnswer(true);
    setErrorMsg(null);
    try {
      const urlClean = aCitation.trim();
      await createCommunityAnswerDoc(
        activeQuestion.id,
        uid,
        studentName || 'StudyTrack Peer',
        {
          body: aBody.trim(),
          citationUrl: urlClean,
          citationVerified: isOfficialVerifiedCitation(urlClean),
        },
      );
      setABody('');
      setACitation('');
      onLogStudyActivity('tutor', `Answered community question: ${activeQuestion.title}`, 25);
      const updatedAnswers = await loadQuestionAnswers(activeQuestion.id);
      setAnswers(updatedAnswers);
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === activeQuestion.id ? { ...q, answersCount: q.answersCount + 1 } : q,
        ),
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit answer.');
    } finally {
      setPostingAnswer(false);
    }
  };

  const handleSaveThreadNote = async () => {
    if (!activeQuestion) return;
    const answerBlocks = answers
      .map(
        (a, i) =>
          `### Answer ${i + 1} by ${a.authorName}${a.isAccepted ? ' (Accepted Best Answer)' : ''}\n${a.body}${a.citationUrl ? `\nSource: ${a.citationUrl} (${a.citationVerified ? 'Verified .gov/.edu/.org' : 'Unverified external link'})` : ''}`,
      )
      .join('\n\n');
    await onSaveSmartNote({
      courseCode: activeQuestion.courseCode,
      title: `Peer Q&A: ${activeQuestion.title}`,
      cardType: 'note',
      colorTag: 'blue',
      pinned: false,
      content: `## Question (by ${activeQuestion.authorName})\n${activeQuestion.body}\n\n${answerBlocks || '_No answers recorded yet._'}`,
      codeLanguage: 'markdown',
      codeSettings: { theme: 'dark', showLineNumbers: false, wordWrap: true, fontSize: 'md' },
      checklistItems: [],
      keywords: ['peer-qa', activeQuestion.courseCode, ...activeQuestion.tags],
      reminderAt: '',
      sourceLabel: 'Community Peer Q&A',
      taxonomyFolder: 'School',
    });
    setNotice('Saved Q&A thread to Smart Notes');
    setTimeout(() => setNotice(null), 2600);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/90 p-4 sm:p-5 space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
              <MessageSquare className="w-4.5 h-4.5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Community Q&amp;A Board — Ask Peers &amp; Verify Answers
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Post tough exam questions, help fellow nursing &amp; STEM students with cited explanations, upvote helpful replies, and accept best answers.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {notice && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <Check className="w-3.5 h-3.5 inline mr-1" />
                {notice}
              </span>
            )}
            <button
              type="button"
              onClick={() => setAskOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              {askOpen ? 'Close Question Form' : 'Ask a Question'}
            </button>
          </div>
        </div>

        {/* Post Question Drawer */}
        {askOpen && (
          <form
            onSubmit={(e) => void handleAskQuestion(e)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={qTitle}
                onChange={(e) => setQTitle(e.target.value)}
                placeholder="Question title (e.g. Why does furosemide require potassium monitoring?)"
                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <select
                value={qCourse}
                onChange={(e) => setQCourse(e.target.value)}
                aria-label="Course code for question"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
              >
                <option value="NURS-101">NURS-101</option>
                <option value="NURS-201">NURS-201</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={3}
              required
              value={qBody}
              onChange={(e) => setQBody(e.target.value)}
              placeholder="Explain what part of the concept, lab value, diagram, or code has you stuck..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="url"
                value={qSourceUrl}
                onChange={(e) => setQSourceUrl(e.target.value)}
                placeholder="Optional reference link (.gov, .edu, OpenStax, or web URL)"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={qTags}
                onChange={(e) => setQTags(e.target.value)}
                placeholder="Comma-separated tags (e.g. pharmacology, cardiac, nclex)"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={postingQuestion}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-60"
            >
              {postingQuestion ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Post Question to Community
            </button>
          </form>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* Filter & Search Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `All Questions (${questions.length})` },
                { id: 'open', label: 'Needs Accepted Answer' },
                { id: 'answered', label: 'Has Replies' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  statusFilter === tab.id
                    ? 'bg-slate-900 dark:bg-cyan-600 text-white border-slate-900 dark:border-cyan-500'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search questions or course..."
              aria-label="Search community Q&A questions"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Two-Column Questions List & Thread Inspector */}
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading Community Q&amp;A...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Questions List */}
            <div className="lg:col-span-5 space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
              {filteredQuestions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    No peer questions posted yet.
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Ask a question above so classmates can answer and share verified textbook or .gov references.
                  </p>
                </div>
              ) : (
                filteredQuestions.map((q) => {
                  const active = q.id === selectedId;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setSelectedId(q.id)}
                      className={`w-full text-left rounded-xl border p-3.5 transition-colors space-y-1.5 ${
                        active
                          ? 'bg-blue-50/90 dark:bg-slate-900 border-blue-500 dark:border-cyan-500'
                          : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-blue-700 dark:text-cyan-300">
                          {q.courseCode}
                        </span>
                        <div className="flex items-center gap-2 tabular-nums text-slate-500 dark:text-slate-400">
                          <span>{q.upvotes} upvotes</span>
                          <span>{q.answersCount} replies</span>
                        </div>
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                        {q.title}
                      </p>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate">by {q.authorName}</span>
                        {q.acceptedAnswerId && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            Solved
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Thread Detail */}
            <div className="lg:col-span-7">
              {!activeQuestion ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Select a question on the left or click &ldquo;Ask a Question&rdquo; to start a study thread.
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/70 p-4 space-y-4">
                  <div className="space-y-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-cyan-300">
                        {activeQuestion.courseCode} · Asked by {activeQuestion.authorName}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSaveThreadNote()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                        >
                          <BookmarkPlus className="w-3 h-3" />
                          Save to Notes
                        </button>
                        {activeQuestion.authorId === uid && (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteCommunityQuestionDoc(activeQuestion.id);
                              setSelectedId('');
                              await refreshQuestions();
                            }}
                            aria-label="Delete your question"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {activeQuestion.title}
                    </h3>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {activeQuestion.body}
                    </p>

                    {activeQuestion.sourceUrl && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <a
                          href={activeQuestion.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-cyan-300 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Reference Link
                        </a>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${
                            activeQuestion.sourceVerified
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-200 dark:border-emerald-700'
                              : 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-700'
                          }`}
                        >
                          {activeQuestion.sourceVerified ? (
                            <ShieldCheck className="w-3 h-3" />
                          ) : (
                            <AlertTriangle className="w-3 h-3" />
                          )}
                          {activeQuestion.sourceVerified ? 'Verified .gov/.edu/.org' : 'Unverified External URL'}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const hasUpvoted = activeQuestion.upvotedBy.includes(uid);
                          await toggleQuestionUpvoteDoc(activeQuestion.id, uid, hasUpvoted);
                          setQuestions((prev) =>
                            prev.map((q) => {
                              if (q.id !== activeQuestion.id) return q;
                              return {
                                ...q,
                                upvotes: Math.max(0, q.upvotes + (hasUpvoted ? -1 : 1)),
                                upvotedBy: hasUpvoted
                                  ? q.upvotedBy.filter((x) => x !== uid)
                                  : [...q.upvotedBy, uid],
                              };
                            }),
                          );
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold tabular-nums ${
                          activeQuestion.upvotedBy.includes(uid)
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        Helpful ({activeQuestion.upvotes})
                      </button>

                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {answers.length} peer {answers.length === 1 ? 'answer' : 'answers'}
                      </span>
                    </div>
                  </div>

                  {/* Answers List */}
                  <div className="space-y-2.5">
                    {loadingAnswers ? (
                      <div className="py-4 flex items-center gap-2 text-xs text-slate-500">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Loading answers...
                      </div>
                    ) : answers.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        No answers yet — post the first explanation below!
                      </p>
                    ) : (
                      answers.map((ans) => {
                        const upvoted = ans.upvotedBy.includes(uid);
                        return (
                          <div
                            key={ans.id}
                            className={`rounded-xl border p-3.5 space-y-2 ${
                              ans.isAccepted
                                ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-700'
                                : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="font-bold text-slate-800 dark:text-slate-100">
                                {ans.authorName}
                                {ans.isAccepted && (
                                  <span className="ml-2 inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-bold">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Accepted Answer
                                  </span>
                                )}
                              </span>

                              <div className="flex items-center gap-2">
                                {activeQuestion.authorId === uid && !ans.isAccepted && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await acceptCommunityAnswerDoc(
                                        activeQuestion.id,
                                        ans.id,
                                        activeQuestion.acceptedAnswerId || undefined,
                                      );
                                      setQuestions((prev) =>
                                        prev.map((q) =>
                                          q.id === activeQuestion.id
                                            ? { ...q, acceptedAnswerId: ans.id }
                                            : q,
                                        ),
                                      );
                                      setAnswers((prev) =>
                                        prev.map((a) => ({
                                          ...a,
                                          isAccepted: a.id === ans.id,
                                        })),
                                      );
                                    }}
                                    className="px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-semibold"
                                  >
                                    Accept Answer
                                  </button>
                                )}
                                {ans.authorId === uid && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteCommunityAnswerDoc(activeQuestion.id, ans.id);
                                      setAnswers((prev) => prev.filter((a) => a.id !== ans.id));
                                    }}
                                    aria-label="Delete your answer"
                                    className="text-slate-400 hover:text-rose-500"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                              {ans.body}
                            </p>

                            {ans.citationUrl && (
                              <div className="flex flex-wrap items-center gap-2">
                                <a
                                  href={ans.citationUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-cyan-300 hover:underline"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  Source Citation
                                </a>
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${
                                    ans.citationVerified
                                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-200 dark:border-emerald-700'
                                      : 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-700'
                                  }`}
                                >
                                  {ans.citationVerified ? 'Verified .gov/.edu/.org' : 'Unverified Source'}
                                </span>
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={async () => {
                                await toggleAnswerUpvoteDoc(activeQuestion.id, ans.id, uid, upvoted);
                                setAnswers((prev) =>
                                  prev.map((a) => {
                                    if (a.id !== ans.id) return a;
                                    return {
                                      ...a,
                                      upvotes: Math.max(0, a.upvotes + (upvoted ? -1 : 1)),
                                      upvotedBy: upvoted
                                        ? a.upvotedBy.filter((x) => x !== uid)
                                        : [...a.upvotedBy, uid],
                                    };
                                  }),
                                );
                              }}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold tabular-nums ${
                                upvoted
                                  ? 'bg-blue-700 text-white border-blue-700'
                                  : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <ThumbsUp className="w-3 h-3" />
                              {ans.upvotes}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Reply Form */}
                  <form
                    onSubmit={(e) => void handlePostAnswer(e)}
                    className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <textarea
                      rows={2}
                      required
                      value={aBody}
                      onChange={(e) => setABody(e.target.value)}
                      placeholder="Write a helpful peer answer or clinical rationale..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        value={aCitation}
                        onChange={(e) => setACitation(e.target.value)}
                        placeholder="Optional source link (.gov, .edu, OpenStax, PubMed)"
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        disabled={postingAnswer || aBody.trim().length < 2}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-50 whitespace-nowrap"
                      >
                        {postingAnswer ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        Post Answer
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
