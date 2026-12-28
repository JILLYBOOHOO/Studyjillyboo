import { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Compass,
  ExternalLink,
  Headphones,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEV_RESOURCE_CATEGORIES,
  VERIFIED_DEV_RESOURCES,
} from '../data/verifiedDevResources';
import type {
  DevResourceCategory,
  DevResourceItem,
  LearnerStyle,
  SmartNoteCard,
} from '../types';

interface DevResourceLibraryPanelProps {
  userResources: DevResourceItem[];
  initialSearchQuery?: string;
  onCreateResource: (
    resource: Omit<DevResourceItem, 'id' | 'createdAt' | 'isBuiltIn'>,
  ) => Promise<string>;
  onDeleteResource: (resourceId: string) => Promise<void>;
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onListenToTopic?: (topic: string, courseCode?: string) => void;
}

const LEARNER_LABELS: Record<LearnerStyle, string> = {
  auditory: 'Auditory',
  visual: 'Visual',
  hands_on: 'Hands-On',
  reading: 'Reading',
};

const LEVEL_OPTIONS: Array<DevResourceItem['level']> = [
  'Beginner',
  'Intermediate',
  'All Levels',
];

export function DevResourceLibraryPanel({
  userResources,
  initialSearchQuery = '',
  onCreateResource,
  onDeleteResource,
  onSaveSmartNote,
  onListenToTopic,
}: DevResourceLibraryPanelProps) {
  const [searchQuery, setSearchQuery] = useState<string>(initialSearchQuery);
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | DevResourceCategory>('ALL');
  const [learnerFilter, setLearnerFilter] = useState<'ALL' | LearnerStyle>('ALL');
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [expandedStepsIds, setExpandedStepsIds] = useState<Record<string, boolean>>({});
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);

  // Add Custom Resource Form State
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newCategory, setNewCategory] = useState<DevResourceCategory>(
    'Web Basics (HTML/CSS/JS)',
  );
  const [newLevel, setNewLevel] = useState<DevResourceItem['level']>('Beginner');
  const [newDescription, setNewDescription] = useState('');
  const [newTags, setNewTags] = useState('');
  const [newStepsText, setNewStepsText] = useState('');
  const [newLearnerFit, setNewLearnerFit] = useState<LearnerStyle[]>(['hands_on', 'visual']);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const allResources = useMemo(
    () => [...userResources, ...VERIFIED_DEV_RESOURCES],
    [userResources],
  );

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allResources.filter((item) => {
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
      if (learnerFilter !== 'ALL' && !item.learnerFit.includes(learnerFilter)) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [allResources, searchQuery, selectedCategory, learnerFilter]);

  const handleToggleLearnerFit = (style: LearnerStyle) => {
    setNewLearnerFit((prev) =>
      prev.includes(style) ? prev.filter((x) => x !== style) : [...prev, style],
    );
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanTitle = newTitle.trim();
    const cleanUrl = newUrl.trim();
    const cleanDesc = newDescription.trim();

    if (!cleanTitle) {
      setFormError('Enter a resource title (e.g., Tailwind Components or PyTorch Docs).');
      return;
    }
    if (!/^https?:\/\/.+\..+/i.test(cleanUrl)) {
      setFormError('Enter a valid URL starting with https:// or http://.');
      return;
    }
    if (!cleanDesc) {
      setFormError('Add a short description of what this resource helps learners do.');
      return;
    }

    setSaving(true);
    try {
      const tags = newTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 12);
      const howToUseSteps = newStepsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);

      await onCreateResource({
        title: cleanTitle,
        url: cleanUrl,
        category: newCategory,
        description: cleanDesc,
        tags: tags.length > 0 ? tags : ['Custom'],
        learnerFit: newLearnerFit.length > 0 ? newLearnerFit : ['hands_on'],
        level: newLevel,
        howToUseSteps,
      });

      setNewTitle('');
      setNewUrl('');
      setNewDescription('');
      setNewTags('');
      setNewStepsText('');
      setShowAddForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save resource.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Search Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Verified AI, Full-Stack &amp; UI Inspiration Library
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Curated, real open-source docs and tools covering HTML/CSS/JS, React, Vite, Angular,
              Node.js, SQL, Python, Statistics, AI/ML, CodePen &amp; Animista UI, and beginner
              software guides—tailored for every learning style.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {showAddForm ? 'Close Form' : 'Add Custom Resource'}
          </button>
        </div>

        {/* Add Custom Resource Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddSubmit}
            className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-900">
                Add Your Own Verified Link, Tool, Repo, or Guide
              </p>
              <span className="text-[11px] text-slate-500">Saved to your Firestore account</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., CSS Gradient Generator or Fast.ai"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div className="md:col-span-7">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Verified URL (https://...)
                </label>
                <input
                  type="url"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div className="md:col-span-5">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Category
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as DevResourceCategory)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {DEV_RESOURCE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Skill Level
                </label>
                <select
                  value={newLevel}
                  onChange={(e) => setNewLevel(e.target.value as DevResourceItem['level'])}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {LEVEL_OPTIONS.map((lv) => (
                    <option key={lv} value={lv}>
                      {lv}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder="React, CSS, AI, GitHub..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div className="md:col-span-12">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Why it&apos;s useful / What you learn
                </label>
                <input
                  type="text"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Short plain-English summary..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div className="md:col-span-12">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Optional How-To Quickstart Steps (one step per line)
                </label>
                <textarea
                  rows={2}
                  value={newStepsText}
                  onChange={(e) => setNewStepsText(e.target.value)}
                  placeholder={'Step 1: Open the playground...\nStep 2: Copy the snippet into your component...'}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                <span className="font-semibold">Best for learners:</span>
                {(Object.keys(LEARNER_LABELS) as LearnerStyle[]).map((style) => (
                  <label key={style} className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newLearnerFit.includes(style)}
                      onChange={() => handleToggleLearnerFit(style)}
                      className="rounded border-slate-300"
                    />
                    {LEARNER_LABELS[style]}
                  </label>
                ))}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save to Resource Library'}
              </button>
            </div>

            {formError && (
              <p className="text-xs font-medium text-red-700" role="alert">
                {formError}
              </p>
            )}
          </form>
        )}

        {/* Search & Learner Style Filter */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-7 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search HTML, CSS, React, Vite, Angular, Python, SQL, Animista, CodePen, VS Code..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400"
            />
          </div>

          <div className="md:col-span-5 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 mr-1">Learner Style:</span>
            {(['ALL', 'auditory', 'visual', 'hands_on', 'reading'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setLearnerFilter(st)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                  learnerFilter === st
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {st === 'ALL' ? 'All Learners' : LEARNER_LABELS[st]}
              </button>
            ))}
          </div>
        </div>

        {/* Category Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === 'ALL'
                ? 'bg-blue-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All ({allResources.length})
          </button>
          {DEV_RESOURCE_CATEGORIES.map((cat) => {
            const count = allResources.filter((r) => r.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Resource Cards Grid */}
      {filteredResources.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <Compass className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-800">
            No resources match that search or learner filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('ALL');
              setLearnerFilter('ALL');
            }}
            className="text-xs font-medium text-blue-700 hover:underline"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredResources.map((item) => {
            const hasSteps = Boolean(item.howToUseSteps && item.howToUseSteps.length > 0);
            const stepsOpen = Boolean(expandedStepsIds[item.id]);

            return (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className="text-[11px] font-medium text-slate-500 flex flex-wrap items-center gap-1.5">
                        {item.category === 'UI & Animation Inspiration' && (
                          <Sparkles className="w-3 h-3 text-fuchsia-600 shrink-0" />
                        )}
                        {item.category === 'Entry-Level Software Guides' && (
                          <Wrench className="w-3 h-3 text-amber-600 shrink-0" />
                        )}
                        {item.category === 'React, Vite & Angular' && (
                          <Layers className="w-3 h-3 text-blue-600 shrink-0" />
                        )}
                        {(item.category === 'Web Basics (HTML/CSS/JS)' ||
                          item.category === 'Node, Backend & SQL') && (
                          <Code2 className="w-3 h-3 text-emerald-600 shrink-0" />
                        )}
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.level}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.learnerFit.map((f) => LEARNER_LABELS[f]).join(' / ')}</span>
                        {!item.isBuiltIn && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-blue-700">Added by You</span>
                          </>
                        )}
                      </p>

                      <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                        {item.title}
                      </h3>
                    </div>

                    {!item.isBuiltIn && (
                      <button
                        type="button"
                        onClick={() => void onDeleteResource(item.id)}
                        title="Remove custom resource"
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded-lg shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {item.description}
                  </p>

                  {item.tags.length > 0 && (
                    <p className="text-[11px] text-slate-500">
                      Topics: {item.tags.join(' · ')}
                    </p>
                  )}

                  {hasSteps && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedStepsIds((prev) => ({
                            ...prev,
                            [item.id]: !prev[item.id],
                          }))
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                      >
                        {stepsOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        {stepsOpen
                          ? 'Hide Beginner Walkthrough'
                          : `Show How-To Walkthrough (${item.howToUseSteps!.length} steps)`}
                      </button>

                      {stepsOpen && (
                        <ol className="mt-2 rounded-lg bg-slate-50 border border-slate-200 p-3 list-decimal pl-7 space-y-1.5 text-xs text-slate-700 leading-relaxed">
                          {item.howToUseSteps!.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Site
                  </a>

                  {onListenToTopic && (
                    <button
                      type="button"
                      onClick={() => onListenToTopic(item.title, 'ALL')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0"
                    >
                      <Headphones className="w-3.5 h-3.5 text-blue-700" />
                      Hear Lesson
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={async () => {
                      await onSaveSmartNote({
                        courseCode: 'GENERAL',
                        title: item.title,
                        cardType: 'note',
                        colorTag: 'blue',
                        pinned: false,
                        content: `URL: ${item.url}\nCategory: ${item.category}\n\n${item.description}${
                          item.howToUseSteps && item.howToUseSteps.length > 0
                            ? `\n\nQuickstart Steps:\n${item.howToUseSteps
                                .map((s, idx) => `${idx + 1}. ${s}`)
                                .join('\n')}`
                            : ''
                        }`,
                        codeLanguage: 'plaintext',
                        codeSettings: {
                          theme: 'dark',
                          showLineNumbers: false,
                          wordWrap: true,
                          fontSize: 'md',
                        },
                        checklistItems: [],
                        keywords: item.tags.slice(0, 8),
                        reminderAt: '',
                        sourceLabel: 'Dev & AI Resource Library',
                        taxonomyFolder: 'Links',
                      });
                      setSavedNoteId(item.id);
                      window.setTimeout(() => setSavedNoteId(null), 1800);
                    }}
                    className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0"
                  >
                    {savedNoteId === item.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <BookmarkPlus className="w-3.5 h-3.5" />
                    )}
                    {savedNoteId === item.id ? 'Saved' : 'Save Note'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
