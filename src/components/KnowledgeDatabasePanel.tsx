import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  BookmarkPlus,
  Check,
  Database,
  ExternalLink,
  GraduationCap,
  Headphones,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
  Video,
} from 'lucide-react';
import {
  CURATED_KNOWLEDGE_DIRECTORY,
  KNOWLEDGE_SUBJECT_OPTIONS,
  type KnowledgeSubjectId,
} from '../lib/knowledgeCatalog';
import { safeFetchJson } from '../lib/safeFetchJson';
import type {
  Course,
  ExternalKnowledgeResult,
  KnowledgeTrustTier,
  SmartNoteCard,
} from '../types';

type DbFilterTab = 'all' | 'verified' | 'scholarships' | 'books' | 'media';

interface KnowledgeDatabasePanelProps {
  courses: Course[];
  initialQuery?: string;
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string>;
  onListenToTopic?: (topic: string, courseCode?: string) => void;
  onStartQuizTopic?: (courseCode: string, materialId: string, topicFocus: string) => void;
  onAskTutorTopic?: (courseCode: string, question: string) => void;
}

const TRUST_BADGE_MAP: Record<
  KnowledgeTrustTier,
  { label: string; className: string; isVerified: boolean }
> = {
  verified_gov: {
    label: 'Verified Official .gov',
    className:
      'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-200 dark:border-emerald-700',
    isVerified: true,
  },
  verified_edu_org: {
    label: 'Verified Academic / .org',
    className:
      'bg-teal-100 text-teal-900 border-teal-300 dark:bg-teal-900/40 dark:text-teal-200 dark:border-teal-700',
    isVerified: true,
  },
  verified_peer_reviewed: {
    label: 'Verified Peer-Reviewed DB',
    className:
      'bg-blue-100 text-blue-900 border-blue-300 dark:bg-blue-900/40 dark:text-blue-200 dark:border-blue-700',
    isVerified: true,
  },
  verified_book: {
    label: 'Verified Textbook / Book',
    className:
      'bg-indigo-100 text-indigo-900 border-indigo-300 dark:bg-indigo-900/40 dark:text-indigo-200 dark:border-indigo-700',
    isVerified: true,
  },
  unverified_web_media: {
    label: 'Unverified Media / Web',
    className:
      'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-700',
    isVerified: false,
  },
};

const QUICK_SEARCH_CHIPS = [
  'APA 7th & MLA 9th citations Purdue OWL',
  'Special Ed IDEA IEP & STEM teaching',
  'Accounting 10-Ks, FRED Econ & Supply Chain',
  'Electrical Robotics & NREL Renewable Energy',
  'Nursing NCLEX, HealthIT FHIR & Counseling',
  'Google AI/ML, Data Science & CS50 Cybersecurity',
  'MIT Algebra, Calculus & Statistics',
  'Federal .gov scholarships & TEACH Grant',
];

function matchesSubject(item: ExternalKnowledgeResult, subject: KnowledgeSubjectId): boolean {
  if (subject === 'all') return true;
  const hay = `${item.title} ${item.summary} ${item.subjectArea || ''} ${item.authorsOrAgency} ${item.sourceDatabase} ${item.domain}`.toLowerCase();
  switch (subject) {
    case 'grammar_citation':
      return /apa|mla|chicago|ieee|citation|purdue owl|excelsior|grammar|rhetoric|plagiarism|works cited|writing/.test(hay);
    case 'education':
      return /special education|idea|iep|fape|udl|stem teaching|early childhood|elementary|phonics|iris|ies\.ed\.gov|sites\.ed\.gov|pedagogy/.test(hay);
    case 'business_econ_ops':
      return /business|accounting|finance|economics|macro|micro|fred|sec\.gov|edgar|bls|supply chain|logistics|analytics|operations|information systems/.test(hay);
    case 'engineering_energy':
      return /engineering|electrical|mechanical|robotics|civil|chemical|renewable|nrel|energy\.gov|thermodynamics|kinematics|statics/.test(hay);
    case 'healthcare_admin':
      return /nursing|dentistry|healthit|informatics|fhir|hipaa|healthcare administration|mental health|counseling|samhsa|cbt|nclex|clinical/.test(hay);
    case 'cs_coding':
      return /cs50|computer science|python|html|angular|typescript|rust|coding|ai|machine learning|data science|mit|stanford|software|developer|react|sql|programming|w3schools|freecodecamp/.test(hay);
    case 'world_languages':
      return /spanish|greek|latin|italian|french|chinese|mandarin|japanese|portuguese|korean|cervantes|perseus|nhk|sejong|treccani|tv5monde|dickinson|camões|world language/.test(hay);
    case 'calculus':
      return /calculus|algebra|statistics|probability|18\.01|18\.02|18\.06|integral|derivative|limit|multivariable|lamar|paul|openstax\.org\/subjects\/math/.test(hay);
    case 'cybersecurity':
      return /cyber|security|nist|cisa|owasp|cybercorps|infosec/.test(hay);
    case 'big_tech':
      return /google|microsoft|meta|cloudskillsboost|learn\.microsoft|developers\.facebook|developers\.google|grow\.google/.test(hay);
    case 'universities':
      return /harvard|mit|stanford|yale|cornell|purdue|vanderbilt|excelsior|colorado|openstax|\.edu/.test(hay);
    case 'law':
      return /law|legal|constitution|congress|legislation|politics|supreme court|cornell/.test(hay);
    case 'math':
      return /math|calculus|linear algebra|algebra|statistics|probability|openstax\.org\/subjects\/math/.test(hay);
    case 'english':
      return /english|writing|owl|purdue|excelsior|apa|mla|rhetoric|grammar|literature|poetry/.test(hay);
    case 'physics':
      return /physics|phet|mechanics|optics|electromagnetism|quantum/.test(hay);
    case 'biology_med':
      return /biology|anatomy|physiology|nursing|dentistry|nclex|pubmed|medline|clinical|health/.test(hay);
    case 'chemistry':
      return /chem|pubchem|biochem|molecule|titration/.test(hay);
    case 'scholarships':
      return item.category === 'scholarship_grant' || /scholarship|grant|fafsa|hrsa|teach grant|cybercorps/.test(hay);
    default:
      return true;
  }
}

export function KnowledgeDatabasePanel({
  courses,
  initialQuery = '',
  onSaveSmartNote,
  onListenToTopic,
  onStartQuizTopic,
  onAskTutorTopic,
}: KnowledgeDatabasePanelProps) {
  const [query, setQuery] = useState(initialQuery);
  const [subject, setSubject] = useState<KnowledgeSubjectId>('all');
  const [filter, setFilter] = useState<DbFilterTab>('all');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [liveResults, setLiveResults] = useState<ExternalKnowledgeResult[]>([]);
  const [sourcesQueried, setSourcesQueried] = useState<string[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    if (initialQuery.trim()) {
      setQuery(initialQuery.trim());
    }
  }, [initialQuery]);

  const handleLiveSearch = async (
    overrideQuery?: string,
    overrideFilter?: DbFilterTab,
    overrideSubject?: KnowledgeSubjectId,
  ) => {
    const f = overrideFilter ?? filter;
    const s = overrideSubject ?? subject;
    const subjectOption = KNOWLEDGE_SUBJECT_OPTIONS.find((opt) => opt.id === s);
    let q = (overrideQuery ?? query).trim();
    if (q.length < 2 && s !== 'all' && subjectOption?.defaultQuery) {
      q = subjectOption.defaultQuery;
    }
    if (q.length < 2) {
      setSearchError('Enter at least 2 characters to search OpenAlex, Harvard/MIT/Big Tech academies, PubMed/MedlinePlus, and .gov databases.');
      return;
    }
    setQuery(q);
    if (overrideFilter) setFilter(overrideFilter);
    if (overrideSubject) setSubject(overrideSubject);
    setSearching(true);
    setSearchError(null);
    setHasSearched(true);

    try {
      const { ok, data } = await safeFetchJson<{
        results?: ExternalKnowledgeResult[];
        sourcesQueried?: string[];
        error?: string;
      }>('/api/knowledge/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, filter: f, subject: s }),
      });
      if (!ok) {
        throw new Error(data.error || 'Could not query external knowledge databases.');
      }
      setLiveResults(Array.isArray(data.results) ? data.results : []);
      setSourcesQueried(Array.isArray(data.sourcesQueried) ? data.sourcesQueried : []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'External database search failed.');
    } finally {
      setSearching(false);
    }
  };

  const filteredCurated = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CURATED_KNOWLEDGE_DIRECTORY.filter((item) => {
      if (!matchesSubject(item, subject)) return false;
      if (filter === 'verified' && !item.verified) return false;
      if (filter === 'scholarships' && item.category !== 'scholarship_grant') return false;
      if (filter === 'books' && item.category !== 'textbook_research') return false;
      if (filter === 'media' && item.verified) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.sourceDatabase.toLowerCase().includes(q) ||
        (item.subjectArea || '').toLowerCase().includes(q) ||
        item.authorsOrAgency.toLowerCase().includes(q) ||
        item.domain.toLowerCase().includes(q)
      );
    });
  }, [filter, query, subject]);

  const displayedResults = useMemo(() => {
    if (!hasSearched || liveResults.length === 0) {
      return filteredCurated;
    }
    const liveUrls = new Set(liveResults.map((r) => r.url));
    const filteredLive = liveResults.filter((item) => {
      if (filter === 'verified') return item.verified;
      if (filter === 'scholarships') return item.category === 'scholarship_grant';
      if (filter === 'books') {
        return item.category === 'textbook_research';
      }
      if (filter === 'media') return !item.verified;
      return true;
    });
    return [...filteredLive, ...filteredCurated.filter((c) => !liveUrls.has(c.url))];
  }, [filter, filteredCurated, hasSearched, liveResults]);

  const verifiedCount = useMemo(
    () => displayedResults.filter((r) => r.verified).length,
    [displayedResults],
  );
  const unverifiedCount = displayedResults.length - verifiedCount;

  const handleSaveAsSmartNote = async (item: ExternalKnowledgeResult) => {
    if (savingId) return;
    setSavingId(item.id);
    try {
      const badge = TRUST_BADGE_MAP[item.trustTier];
      await onSaveSmartNote({
        courseCode: courses[0]?.code || 'RESEARCH',
        title: `${item.title} (${item.sourceDatabase})`,
        cardType: 'note',
        colorTag: item.verified ? 'emerald' : 'amber',
        pinned: false,
        content: [
          `## Source Trust Classification`,
          `**${badge.label}** · \`${item.domain}\``,
          item.authorsOrAgency ? `**Agency / Authors:** ${item.authorsOrAgency}` : '',
          item.publishedYear ? `**Published / Cycle:** ${item.publishedYear}` : '',
          '',
          `## Key Summary`,
          item.summary,
          '',
          `## Citation & Verification Note`,
          item.citationNote,
          `[Open Original Source](${item.url})`,
        ]
          .filter(Boolean)
          .join('\n'),
        codeLanguage: 'markdown',
        codeSettings: { theme: 'dark', showLineNumbers: false, wordWrap: true, fontSize: 'md' },
        checklistItems: [],
        keywords: [
          item.verified ? 'verified-source' : 'unverified-media',
          item.sourceDatabase,
          item.domain,
        ],
        reminderAt: '',
        sourceLabel: `${item.sourceDatabase} · ${item.url}`,
        taxonomyFolder: 'School',
      });
      setSavedIds((prev) => ({ ...prev, [item.id]: true }));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Live Multi-Database Search Bar */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <Database className="w-4 h-4" />
              Universities · Google/Meta/Microsoft · Open Textbooks · Federal .gov
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              Universal Course Knowledge Base &amp; Verified Databases
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Business, Accounting, Economics, Education, Engineering &amp; Energy, Nursing/Medicine/Informatics, Counseling, Tech/AI, Algebra/Calculus/Stats, Grammar &amp; Citations (APA/MLA/IEEE), Law &amp; Federal .gov Scholarships.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold tabular-nums shrink-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-200 dark:border-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              {verifiedCount} Verified
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-900/30 dark:text-amber-200 dark:border-amber-700">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              {unverifiedCount} Unverified Media
            </span>
          </div>
        </div>

        {/* Subject / Discipline / Academy Filter Strip */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Browse by Subject, University, or Tech Company
          </div>
          <div className="flex flex-wrap gap-1.5">
            {KNOWLEDGE_SUBJECT_OPTIONS.map((opt) => {
              const active = subject === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSearchError(null);
                    if (opt.id === 'all') {
                      setSubject('all');
                      setQuery('');
                      setHasSearched(false);
                      setLiveResults([]);
                    } else if (hasSearched) {
                      void handleLiveSearch(opt.defaultQuery, filter, opt.id);
                    } else {
                      setSubject(opt.id);
                      setQuery('');
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    active
                      ? 'bg-emerald-700 dark:bg-emerald-600 text-white border-emerald-700 dark:border-emerald-500'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleLiveSearch();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search CS50 Harvard, MIT physics, Google/Meta/Microsoft courses, constitutional law, calculus, chemistry, or .gov scholarships..."
              aria-label="Search external knowledge databases, university courses, tech academies, and scholarships"
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap"
          >
            {searching ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Querying Databases...
              </>
            ) : (
              <>
                <Search className="w-3.5 h-3.5" />
                Search Live Databases
              </>
            )}
          </button>
        </form>

        {/* Quick Preset Query Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
            Try:
          </span>
          {QUICK_SEARCH_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => void handleLiveSearch(chip)}
              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'all', label: 'All Sources', icon: Database },
              { id: 'verified', label: 'Verified Only (.gov / .edu / Peer-Reviewed)', icon: ShieldCheck },
              { id: 'scholarships', label: '.gov Scholarships & Grants', icon: GraduationCap },
              { id: 'books', label: 'Books & Textbooks', icon: BookOpen },
              { id: 'media', label: 'Web & Media (Unverified)', icon: Video },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-blue-700 text-white border-slate-900 dark:border-blue-600'
                    : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {sourcesQueried.length > 0 && (
          <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
            Live feeds returned from: {sourcesQueried.join(' · ')}
          </p>
        )}

        {searchError && (
          <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200">
            {searchError}
          </div>
        )}
      </section>

      {/* Results Grid */}
      {displayedResults.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            No matching results under this filter yet.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click "Search Live Databases" to fetch fresh results from PubMed, OpenAlex Books, NIH MedlinePlus, or .gov scholarships.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {displayedResults.map((item) => {
            const badge = TRUST_BADGE_MAP[item.trustTier] || TRUST_BADGE_MAP.unverified_web_media;
            const saved = Boolean(savedIds[item.id]);
            const saving = savingId === item.id;
            return (
              <article
                key={`${item.id}-${item.url}`}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${badge.className}`}
                    >
                      {badge.isVerified ? (
                        <ShieldCheck className="w-3 h-3" />
                      ) : (
                        <AlertTriangle className="w-3 h-3" />
                      )}
                      {badge.label}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                      {item.domain}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-[11px] font-medium text-blue-700 dark:text-cyan-300 mt-0.5">
                      {item.sourceDatabase}
                      {item.subjectArea ? ` · ${item.subjectArea}` : ''}
                      {item.authorsOrAgency ? ` · ${item.authorsOrAgency}` : ''}
                      {item.publishedYear ? ` · ${item.publishedYear}` : ''}
                    </p>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {item.summary}
                  </p>

                  <p
                    className={`text-[11px] rounded-lg px-2.5 py-1.5 border ${
                      item.verified
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
                        : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/60 text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    {item.citationNote}
                  </p>
                </div>

                {/* Action Row */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-[11px] font-semibold"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Open Source
                  </a>

                  <button
                    type="button"
                    disabled={saving || saved}
                    onClick={() => void handleSaveAsSmartNote(item)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                      saved
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {saving ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : saved ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <BookmarkPlus className="w-3 h-3" />
                    )}
                    {saved ? 'Saved Note' : 'Save Note'}
                  </button>

                  {onStartQuizTopic && (
                    <button
                      type="button"
                      onClick={() =>
                        onStartQuizTopic(
                          courses[0]?.code || 'GENERAL',
                          `ext-${item.id}`,
                          `${item.title}: ${item.summary.slice(0, 140)}`,
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-[11px] font-semibold"
                    >
                      <Sparkles className="w-3 h-3" />
                      Quiz Me
                    </button>
                  )}

                  {onListenToTopic && (
                    <button
                      type="button"
                      onClick={() =>
                        onListenToTopic(
                          `${item.title}. ${item.summary}`,
                          courses[0]?.code,
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold"
                    >
                      <Headphones className="w-3 h-3" />
                      Listen
                    </button>
                  )}

                  {onAskTutorTopic && (
                    <button
                      type="button"
                      onClick={() =>
                        onAskTutorTopic(
                          courses[0]?.code || 'GENERAL',
                          `Explain and verify key takeaways from "${item.title}" (${item.domain}): ${item.summary}`,
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold"
                    >
                      Ask Tutor
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
