import { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Code2,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Layers,
  Loader2,
  PenTool,
  Plug,
  Send,
  Sparkles,
  Terminal,
  Webhook,
} from 'lucide-react';
import type {
  ClassworkItem,
  Course,
  LectureAnalysis,
  MeetingRecord,
  ModuleGuide,
  SmartNoteCard,
  StudySetRecord,
} from '../types';

interface IntegrationsHubViewProps {
  courses: Course[];
  tasks: ClassworkItem[];
  lectures: LectureAnalysis[];
  modules: ModuleGuide[];
  notes: SmartNoteCard[];
  meetings: MeetingRecord[];
  studySets: StudySetRecord[];
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
}

interface ProviderStatus {
  gemini: boolean;
  openai: boolean;
  anthropic: boolean;
  notion?: boolean;
  jira?: boolean;
  appUrl: string;
  openapiPath: string;
}

const WEBHOOK_STORAGE_KEY = 'studytrack_saved_webhook_url_v1';

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function escapeXmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeCsvCell(text: string): string {
  const cleaned = text.replace(/\r?\n/g, ' ');
  return `"${cleaned.replace(/"/g, '""')}"`;
}

export function IntegrationsHubView({
  courses,
  tasks,
  lectures,
  modules,
  notes,
  meetings,
  studySets,
  onSaveSmartNote,
}: IntegrationsHubViewProps) {
  const [providers, setProviders] = useState<ProviderStatus>({
    gemini: true,
    openai: false,
    anthropic: false,
    notion: false,
    jira: false,
    appUrl: typeof window !== 'undefined' ? window.location.origin : '',
    openapiPath: '/api/integrations/openapi.json',
  });

  // 1-Click Subscription & Coding AI Bridge State
  const [selectedCourseCode, setSelectedCourseCode] = useState<string>('ALL');
  const [promptGoal, setPromptGoal] = useState<string>(
    'Explain these topics simply for a visual learner with analogies, step-by-step diagrams in text, and 3 quick mastery questions.',
  );
  const [builderGoal, setBuilderGoal] = useState<string>(
    'Build an interactive visual study demo / working code solution for the open assignment and topics below.',
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Paste-back AI response -> Save directly into Smart Notes
  const [importSourceAi, setImportSourceAi] = useState<
    'ChatGPT' | 'Claude' | 'Gemini' | 'Bolt' | 'Cursor' | 'Wordtune'
  >('ChatGPT');
  const [importTitle, setImportTitle] = useState('');
  const [importBody, setImportBody] = useState('');
  const [savingImport, setSavingImport] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  // Extension-Friendly Writing & Learning Workbench (Grammarly / Wordtune / Brisk AI / QuillBot)
  const [writingTitle, setWritingTitle] = useState('Assignment Draft & Reflection');
  const [writingDraft, setWritingDraft] = useState('');
  const [savingWriting, setSavingWriting] = useState(false);
  const [writingNotice, setWritingNotice] = useState<string | null>(null);

  // Direct Server-Side Multi-AI Router Test
  const [routerProvider, setRouterProvider] = useState<'gemini' | 'openai' | 'anthropic'>('gemini');
  const [routerPrompt, setRouterPrompt] = useState('');
  const [routerReply, setRouterReply] = useState<{ provider: string; model: string; reply: string } | null>(
    null,
  );
  const [routerError, setRouterError] = useState<string | null>(null);
  const [routerLoading, setRouterLoading] = useState(false);

  // Direct Notion Live Sync
  const [notionSyncing, setNotionSyncing] = useState(false);
  const [notionResult, setNotionResult] = useState<{ ok: boolean; msg: string; url?: string } | null>(
    null,
  );

  // Direct Jira Issue Sync
  const [selectedTaskIdForJira, setSelectedTaskIdForJira] = useState('');
  const [jiraSummary, setJiraSummary] = useState('');
  const [jiraSending, setJiraSending] = useState(false);
  const [jiraResult, setJiraResult] = useState<{ ok: boolean; msg: string; url?: string } | null>(null);

  // External App Automation Webhook (Zapier / Make / Slack / Discord / IFTTT / Airtable)
  const [webhookUrl, setWebhookUrl] = useState(() => {
    try {
      return typeof window !== 'undefined' ? window.localStorage.getItem(WEBHOOK_STORAGE_KEY) || '' : '';
    } catch {
      return '';
    }
  });
  const [webhookSending, setWebhookSending] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    fetch('/api/integrations/providers')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ProviderStatus | null) => {
        if (data) setProviders(data);
      })
      .catch(() => {
        // Offline fallback keeps defaults
      });
  }, []);

  const originUrl =
    providers.appUrl || (typeof window !== 'undefined' ? window.location.origin : '');
  const openApiUrl = `${originUrl}${providers.openapiPath || '/api/integrations/openapi.json'}`;

  // Build compact study context bundle from Firestore data for selected course
  const studyContextBundle = useMemo(() => {
    const scopedTasks =
      selectedCourseCode === 'ALL'
        ? tasks.filter((t) => t.status !== 'Completed').slice(0, 8)
        : tasks.filter((t) => t.courseCode === selectedCourseCode && t.status !== 'Completed').slice(0, 8);
    const scopedNotes =
      selectedCourseCode === 'ALL'
        ? notes.slice(0, 5)
        : notes.filter((n) => n.courseCode === selectedCourseCode).slice(0, 5);
    const scopedModules =
      selectedCourseCode === 'ALL'
        ? modules.slice(0, 3)
        : modules.filter((m) => m.courseCode === selectedCourseCode).slice(0, 3);
    const scopedMeetings =
      selectedCourseCode === 'ALL'
        ? meetings.slice(0, 2)
        : meetings.filter((m) => m.courseCode === selectedCourseCode).slice(0, 2);

    const lines: string[] = [
      `StudyTrack AI Context (${selectedCourseCode === 'ALL' ? 'All Courses' : selectedCourseCode})`,
    ];

    if (scopedTasks.length > 0) {
      lines.push(
        '\nOpen Deadlines:',
        ...scopedTasks.map((t) => `- [${t.courseCode}] ${t.title} (${t.status}, Due ${t.dueDate})`),
      );
    }
    if (scopedModules.length > 0) {
      lines.push(
        '\nModule Summaries:',
        ...scopedModules.map((m) => `- ${m.title}: ${m.overview.slice(0, 240)}`),
      );
    }
    if (scopedNotes.length > 0) {
      lines.push(
        '\nRecent Notes:',
        ...scopedNotes.map((n) => `- ${n.title}: ${n.content.slice(0, 240)}`),
      );
    }
    if (scopedMeetings.length > 0) {
      lines.push(
        '\nRecent Class Meetings:',
        ...scopedMeetings.map(
          (m) => `- ${m.title}: ${(m.executiveOverview || m.transcriptExcerpt || '').slice(0, 240)}`,
        ),
      );
    }

    return lines.join('\n').trim();
  }, [selectedCourseCode, tasks, notes, modules, meetings]);

  const fullSubscriptionPrompt = `${promptGoal}\n\n---\n${studyContextBundle}`.slice(0, 3200);
  const fullBuilderPrompt = `${builderGoal}\n\n---\n${studyContextBundle}`.slice(0, 2800);

  const chatGptDirectUrl = `https://chatgpt.com/?q=${encodeURIComponent(fullSubscriptionPrompt)}`;
  const claudeDirectUrl = `https://claude.ai/new?q=${encodeURIComponent(fullSubscriptionPrompt)}`;
  const geminiDirectUrl = 'https://gemini.google.com/app';
  const boltDirectUrl = `https://bolt.new/?prompt=${encodeURIComponent(fullBuilderPrompt)}`;
  const v0DirectUrl = `https://v0.dev/?q=${encodeURIComponent(fullBuilderPrompt)}`;
  const lovableDirectUrl = 'https://lovable.dev';

  const cursorRulesText = useMemo(() => {
    const courseTitle =
      selectedCourseCode === 'ALL'
        ? 'All Active Courses (HEART/NSTA Amber Academy)'
        : courses.find((c) => c.code === selectedCourseCode)?.title || selectedCourseCode;
    return [
      `# StudyTrack AI -> Cursor / Windsurf Rules (.cursorrules)`,
      `# Course Context: ${selectedCourseCode} — ${courseTitle}`,
      ``,
      `You are assisting a visual-learner student studying ${courseTitle}.`,
      `- Explain concepts clearly with step-by-step visual mental models and concise comments.`,
      `- Break code into clean, readable functions and avoid unnecessary complexity.`,
      `- When debugging, explain WHY the bug happened before showing the fix.`,
      ``,
      `## Current Study Context & Deadlines`,
      studyContextBundle,
    ].join('\n');
  }, [selectedCourseCode, courses, studyContextBundle]);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadCursorRules = () => {
    downloadTextFile('.cursorrules', cursorRulesText, 'text/plain;charset=utf-8');
  };

  const handleSaveImportedAiNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importBody.trim()) return;
    setSavingImport(true);
    setImportNotice(null);
    try {
      const courseCode =
        selectedCourseCode === 'ALL' ? courses[0]?.code || 'GENERAL' : selectedCourseCode;
      await onSaveSmartNote({
        courseCode,
        title: importTitle.trim() || `${importSourceAi} Study Note`,
        cardType: importSourceAi === 'Bolt' || importSourceAi === 'Cursor' ? 'code' : 'note',
        colorTag: 'blue',
        pinned: false,
        codeLanguage: importSourceAi === 'Bolt' || importSourceAi === 'Cursor' ? 'python' : 'text',
        codeSettings: {
          theme: 'dark',
          showLineNumbers: true,
          wordWrap: true,
          fontSize: 'md',
        },
        checklistItems: [],
        content: importBody.trim(),
        keywords: [importSourceAi.toLowerCase(), 'external-ai', courseCode.toLowerCase()],
        reminderAt: '',
        sourceLabel: `${importSourceAi} Bridge`,
        taxonomyFolder: 'AI Chat',
      });
      setImportTitle('');
      setImportBody('');
      setImportNotice(`Saved response from ${importSourceAi} directly into your Smart Notes!`);
    } catch (err) {
      setImportNotice(err instanceof Error ? err.message : 'Could not save Smart Note.');
    } finally {
      setSavingImport(false);
    }
  };

  const handleLoadIntoWritingSandbox = (value: string) => {
    if (!value) return;
    const [kind, id] = value.split(':');
    if (kind === 'note') {
      const n = notes.find((item) => item.id === id);
      if (n) {
        setWritingTitle(n.title);
        setWritingDraft(n.content);
      }
    } else if (kind === 'meeting') {
      const m = meetings.find((item) => item.id === id);
      if (m) {
        setWritingTitle(m.title);
        setWritingDraft(m.executiveOverview || m.transcriptExcerpt || '');
      }
    } else if (kind === 'task') {
      const t = tasks.find((item) => item.id === id);
      if (t) {
        setWritingTitle(`[${t.courseCode}] ${t.title}`);
        setWritingDraft(t.notes || `Assignment: ${t.title} (Due ${t.dueDate})`);
      }
    }
  };

  const handleSavePolishedWriting = async () => {
    if (!writingDraft.trim()) return;
    setSavingWriting(true);
    setWritingNotice(null);
    try {
      const courseCode =
        selectedCourseCode === 'ALL' ? courses[0]?.code || 'GENERAL' : selectedCourseCode;
      await onSaveSmartNote({
        courseCode,
        title: writingTitle.trim() || 'Polished Study Draft',
        cardType: 'note',
        colorTag: 'emerald',
        pinned: false,
        codeLanguage: 'text',
        codeSettings: {
          theme: 'dark',
          showLineNumbers: true,
          wordWrap: true,
          fontSize: 'md',
        },
        checklistItems: [],
        content: writingDraft.trim(),
        keywords: ['polished-draft', 'grammarly-wordtune', courseCode.toLowerCase()],
        reminderAt: '',
        sourceLabel: 'Writing & Extension Sandbox',
        taxonomyFolder: 'School',
      });
      setWritingNotice('Saved polished draft into your Smart Notes!');
    } catch (err) {
      setWritingNotice(err instanceof Error ? err.message : 'Could not save draft.');
    } finally {
      setSavingWriting(false);
    }
  };

  const handleRunMultiAiRouter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!routerPrompt.trim()) return;
    setRouterLoading(true);
    setRouterError(null);
    setRouterReply(null);
    try {
      const resp = await fetch('/api/integrations/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: routerProvider,
          prompt: routerPrompt.trim(),
          context: studyContextBundle,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Provider request failed.');
      }
      setRouterReply(data);
    } catch (err) {
      setRouterError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setRouterLoading(false);
    }
  };

  // Offline-ready Exports for Notion, Obsidian, Evernote (.enex), Anki, Quizlet, Jira (.csv), Calendar (.ics), JSON
  const handleExportMarkdown = () => {
    const lines: string[] = [
      '---',
      'source: StudyTrack AI',
      `exported_at: ${new Date().toISOString()}`,
      `courses: ${courses.length}`,
      '---',
      '',
      '# StudyTrack AI Knowledge Export (Notion & Obsidian Ready)',
      '',
      '## Open Classwork & Deadlines',
      ...tasks.map((t) => `- [${t.status === 'Completed' ? 'x' : ' '}] **${t.courseCode}** — ${t.title} *(Due: ${t.dueDate})*`),
      '',
      '## Smart Notes',
      ...notes.flatMap((n) => [`### [${n.courseCode}] ${n.title}`, '', n.content, '']),
      '## Module Study Guides',
      ...modules.flatMap((m) => [`### [${m.courseCode}] ${m.title}`, '', m.overview, '']),
      '## Class Meetings',
      ...meetings.flatMap((m) => [
        `### [${m.courseCode || 'CLASS'}] ${m.title}`,
        '',
        m.executiveOverview || m.transcriptExcerpt || '',
        '',
      ]),
    ];
    downloadTextFile(
      `StudyTrack-Notion-Obsidian-${new Date().toISOString().slice(0, 10)}.md`,
      lines.join('\n'),
      'text/markdown;charset=utf-8',
    );
  };

  const handleExportEvernoteEnex = () => {
    const enexDate = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const noteEntries: string[] = [];

    for (const n of notes) {
      const htmlLines = escapeXmlText(n.content || '')
        .split('\n')
        .map((line) => `<div>${line || '<br/>'}</div>`)
        .join('');
      noteEntries.push(
        `<note><title>${escapeXmlText(`[${n.courseCode}] ${n.title}`)}</title><content><![CDATA[<?xml version="1.0" encoding="UTF-8" standalone="no"?><!DOCTYPE en-note SYSTEM "http://xml.evernote.com/pub/enml2.dtd"><en-note>${htmlLines}</en-note>]]></content><created>${enexDate}</created><tag>${escapeXmlText(n.courseCode)}</tag><tag>StudyTrack</tag></note>`,
      );
    }

    for (const m of meetings) {
      const body = escapeXmlText(m.executiveOverview || m.transcriptExcerpt || '');
      noteEntries.push(
        `<note><title>${escapeXmlText(`[Meeting] ${m.title}`)}</title><content><![CDATA[<?xml version="1.0" encoding="UTF-8" standalone="no"?><!DOCTYPE en-note SYSTEM "http://xml.evernote.com/pub/enml2.dtd"><en-note><div>${body}</div></en-note>]]></content><created>${enexDate}</created><tag>${escapeXmlText(m.courseCode || 'Class')}</tag><tag>Meeting</tag></note>`,
      );
    }

    if (noteEntries.length === 0) {
      noteEntries.push(
        `<note><title>StudyTrack AI Starter Export</title><content><![CDATA[<?xml version="1.0" encoding="UTF-8" standalone="no"?><!DOCTYPE en-note SYSTEM "http://xml.evernote.com/pub/enml2.dtd"><en-note><div>${escapeXmlText(studyContextBundle)}</div></en-note>]]></content><created>${enexDate}</created><tag>StudyTrack</tag></note>`,
      );
    }

    const enex = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE en-export SYSTEM "http://xml.evernote.com/pub/evernote-export4.dtd">',
      `<en-export export-date="${enexDate}" application="StudyTrack AI" version="10.0">`,
      ...noteEntries,
      '</en-export>',
    ].join('\n');

    downloadTextFile(
      `StudyTrack-Evernote-${new Date().toISOString().slice(0, 10)}.enex`,
      enex,
      'application/xml;charset=utf-8',
    );
  };

  const buildFlashcardTsvRows = () => {
    const rows: string[] = [];
    for (const set of studySets) {
      for (const card of set.cards || []) {
        const front = `[${set.courseCode}] ${card.term}`.replace(/\t|\r?\n/g, ' ');
        const back = `${card.definition}${card.hint ? ` (Hint: ${card.hint})` : ''}`.replace(
          /\t|\r?\n/g,
          ' ',
        );
        rows.push(`${front}\t${back}\t${set.courseCode}`);
      }
    }
    for (const lec of lectures) {
      for (const kc of lec.keyConcepts || []) {
        const front = `[${lec.courseCode}] ${kc.term}`.replace(/\t|\r?\n/g, ' ');
        const back = `${kc.simpleExplanation} — Example: ${kc.analogyOrExample}`.replace(
          /\t|\r?\n/g,
          ' ',
        );
        rows.push(`${front}\t${back}\t${lec.courseCode}`);
      }
    }
    if (rows.length === 0) {
      rows.push('StudyTrack AI Sample Card\tCreate a Study Set or Lecture Analysis to populate flashcards.\tStudyTrack');
    }
    return rows;
  };

  const handleExportAnkiTsv = () => {
    downloadTextFile(
      `StudyTrack-Anki-Deck-${new Date().toISOString().slice(0, 10)}.tsv`,
      buildFlashcardTsvRows().join('\n'),
      'text/tab-separated-values;charset=utf-8',
    );
  };

  const handleCopyForQuizlet = () => {
    const quizletRows = buildFlashcardTsvRows().map((r) => {
      const [front, back] = r.split('\t');
      return `${front}\t${back}`;
    });
    void copyText('quizlet', quizletRows.join('\n'));
  };

  const handleExportJiraCsv = () => {
    const header = 'Summary,Description,Issue Type,Priority,Due Date,Labels';
    const rows = tasks
      .filter((t) => t.status !== 'Completed')
      .map((t) => {
        const priority = t.status === 'Urgent Catch-Up' ? 'High' : 'Medium';
        const due = /^\d{4}-\d{2}-\d{2}$/.test(t.dueDate) ? t.dueDate : '';
        return [
          escapeCsvCell(`[${t.courseCode}] ${t.title}`),
          escapeCsvCell(t.notes || `${t.type} for ${t.courseTitle}`),
          escapeCsvCell('Task'),
          escapeCsvCell(priority),
          escapeCsvCell(due),
          escapeCsvCell(t.courseCode),
        ].join(',');
      });
    downloadTextFile(
      `StudyTrack-Jira-Tasks-${new Date().toISOString().slice(0, 10)}.csv`,
      [header, ...rows].join('\n'),
      'text/csv;charset=utf-8',
    );
  };

  const handleExportIcsCalendar = () => {
    const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const open = tasks.filter((t) => t.status !== 'Completed');
    const vevents = open.map((t, idx) => {
      const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(t.dueDate)
        ? t.dueDate.replace(/-/g, '')
        : new Date(Date.now() + (idx + 1) * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
      return [
        'BEGIN:VEVENT',
        `UID:studytrack-${t.id}@studytrack.ai`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART;VALUE=DATE:${cleanDate}`,
        `SUMMARY:${escapeIcsText(`[${t.courseCode}] ${t.title}`)}`,
        `DESCRIPTION:${escapeIcsText(`Status: ${t.status}. ${t.notes || 'Exported from StudyTrack AI'}`)}`,
        'BEGIN:VALARM',
        'TRIGGER:-P1D',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(`Reminder: ${t.title} is due tomorrow!`)}`,
        'END:VALARM',
        'END:VEVENT',
      ].join('\r\n');
    });

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//StudyTrack AI//Class Deadlines//EN',
      ...vevents,
      'END:VCALENDAR',
    ].join('\r\n');

    downloadTextFile(
      `StudyTrack-Deadlines-24h-Reminders.ics`,
      ics,
      'text/calendar;charset=utf-8',
    );
  };

  const handleExportJsonBackup = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      courses,
      tasks,
      notes,
      meetings,
      studySets,
      modulesCount: modules.length,
      lecturesCount: lectures.length,
    };
    downloadTextFile(
      `StudyTrack-Backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(bundle, null, 2),
      'application/json;charset=utf-8',
    );
  };

  const handlePushLiveNotion = async () => {
    setNotionSyncing(true);
    setNotionResult(null);
    try {
      const resp = await fetch('/api/integrations/notion/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `StudyTrack AI · ${selectedCourseCode === 'ALL' ? 'All Courses' : selectedCourseCode} (${new Date().toLocaleDateString()})`,
          content: studyContextBundle,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not push to Notion.');
      setNotionResult({
        ok: true,
        msg: 'Created new live Notion page with your study snapshot!',
        url: data.url,
      });
    } catch (err) {
      setNotionResult({
        ok: false,
        msg: err instanceof Error ? err.message : 'Notion sync failed.',
      });
    } finally {
      setNotionSyncing(false);
    }
  };

  const handlePushLiveJiraIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    const picked = tasks.find((t) => t.id === selectedTaskIdForJira);
    const summary = jiraSummary.trim() || (picked ? `[${picked.courseCode}] ${picked.title}` : '');
    if (!summary) return;

    setJiraSending(true);
    setJiraResult(null);
    try {
      const resp = await fetch('/api/integrations/jira/create-issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary,
          description: picked?.notes || `Created from StudyTrack AI (${selectedCourseCode})`,
          issueType: 'Task',
          dueDate: picked && /^\d{4}-\d{2}-\d{2}$/.test(picked.dueDate) ? picked.dueDate : undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not create Jira issue.');
      setJiraSummary('');
      setSelectedTaskIdForJira('');
      setJiraResult({
        ok: true,
        msg: `Created Jira issue ${data.key}!`,
        url: data.url,
      });
    } catch (err) {
      setJiraResult({
        ok: false,
        msg: err instanceof Error ? err.message : 'Jira sync failed.',
      });
    } finally {
      setJiraSending(false);
    }
  };

  const handleSendWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = webhookUrl.trim();
    if (!cleaned) return;
    setWebhookSending(true);
    setWebhookStatus(null);
    try {
      window.localStorage.setItem(WEBHOOK_STORAGE_KEY, cleaned);
    } catch {
      // ignore
    }
    try {
      const resp = await fetch('/api/integrations/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: cleaned,
          title: `StudyTrack AI Snapshot (${selectedCourseCode === 'ALL' ? 'All Courses' : selectedCourseCode})`,
          summary: studyContextBundle,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Webhook delivery failed.');
      setWebhookStatus({
        ok: true,
        msg: `Delivered study snapshot to ${data.deliveredTo}!`,
      });
    } catch (err) {
      setWebhookStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'Failed to send webhook.',
      });
    } finally {
      setWebhookSending(false);
    }
  };

  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        'studytrack-ai': {
          openapi_schema: openApiUrl,
          endpoints: {
            health: `${originUrl}/api/health`,
            providers: `${originUrl}/api/integrations/providers`,
            ask: `${originUrl}/api/integrations/ask`,
            notionSync: `${originUrl}/api/integrations/notion/sync`,
            jiraCreate: `${originUrl}/api/integrations/jira/create-issue`,
          },
        },
      },
    },
    null,
    2,
  );

  return (
    <div className="space-y-6">
      {/* Section 1: Connect ChatGPT, Claude, Gemini, Bolt, Cursor, v0 & Lovable */}
      <section className="bg-white dark:bg-slate-950/85 border border-slate-200 dark:border-cyan-500/30 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
              <Bot className="w-4 h-4" />
              <span>Multi-AI &amp; Coding Assistant Hub</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Connect ChatGPT, Claude, Gemini, Bolt, Cursor, v0 &amp; Lovable
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              Launch your existing AI chat subscriptions or coding builders (<strong>Bolt.new</strong>,{' '}
              <strong>Cursor</strong>, <strong>v0</strong>, <strong>Lovable</strong>) pre-loaded with
              your exact course notes and deadlines at <strong>$0 extra API billing</strong>—or
              unlock direct in-app routing via <strong>Settings → Secrets</strong>.
            </p>
          </div>

          <select
            aria-label="Choose course context to share with external AI"
            value={selectedCourseCode}
            onChange={(e) => setSelectedCourseCode(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-slate-100 shrink-0"
          >
            <option value="ALL">All Courses Context</option>
            {courses.map((c) => (
              <option key={c.id} value={c.code}>
                {c.code} · {c.title}
              </option>
            ))}
          </select>
        </div>

        {/* Mode A: 1-Click Chat Subscription Bridge */}
        <div className="rounded-xl border border-cyan-500/30 bg-slate-50/80 dark:bg-slate-900/75 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-cyan-500" />
                1-Click Chat AI Subscription Bridge (ChatGPT Plus · Claude Pro · Gemini)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Packages your selected course deadlines, notes, modules &amp; meetings straight into
                your existing AI subscription.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void copyText('bundle', fullSubscriptionPrompt)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-cyan-400"
            >
              {copiedId === 'bundle' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <ClipboardCopy className="w-3.5 h-3.5" />
              )}
              {copiedId === 'bundle' ? 'Copied Bundle!' : 'Copy Study Bundle'}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              {
                label: 'Visual Explanation',
                prompt:
                  'Explain these topics simply for a visual learner using everyday analogies, ASCII diagrams, and 3 mastery check questions.',
              },
              {
                label: 'Practice Exam',
                prompt:
                  'Create a 10-question practice exam (multiple choice + code tracing) from my open tasks and notes below, with answer explanations.',
              },
              {
                label: 'Catch-Up Study Plan',
                prompt:
                  'Build a realistic 3-day catch-up plan prioritizing my urgent deadlines and weakest concepts below.',
              },
              {
                label: 'Flashcard Script',
                prompt:
                  'Turn the concepts in my notes below into concise Question -> Answer flashcards.',
              },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setPromptGoal(preset.prompt)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 hover:border-cyan-400 text-slate-700 dark:text-slate-200"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <textarea
            rows={2}
            value={promptGoal}
            onChange={(e) => setPromptGoal(e.target.value)}
            aria-label="Prompt instruction to send with your study context"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <a
              href={chatGptDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void copyText('chatgpt', fullSubscriptionPrompt)}
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-colors"
            >
              <div>
                <p className="text-xs font-bold">Open in ChatGPT</p>
                <p className="text-[10px] text-emerald-100">Pre-fills prompt in ChatGPT Plus</p>
              </div>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>

            <a
              href={claudeDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void copyText('claude', fullSubscriptionPrompt)}
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs transition-colors"
            >
              <div>
                <p className="text-xs font-bold">Open in Claude</p>
                <p className="text-[10px] text-amber-100">Pre-fills prompt in Claude Pro</p>
              </div>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>

            <a
              href={geminiDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void copyText('gemini', fullSubscriptionPrompt)}
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-colors"
            >
              <div>
                <p className="text-xs font-bold">Copy &amp; Open Gemini</p>
                <p className="text-[10px] text-blue-100">Copies bundle for Gemini Advanced</p>
              </div>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>
          </div>
        </div>

        {/* Mode A2: Send to Coding & AI App Builders (Bolt, Cursor, v0, Lovable, Replit) */}
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Terminal className="w-4 h-4 text-indigo-500" />
                Send to AI Coding &amp; App Builders (Bolt.new · Cursor · Windsurf · v0 · Lovable)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Send your Python, web dev, or Discrete Math lab requirements straight to Bolt.new
                or v0, or export a real <code className="font-mono">.cursorrules</code> file for
                Cursor &amp; Windsurf.
              </p>
            </div>
          </div>

          <input
            type="text"
            value={builderGoal}
            onChange={(e) => setBuilderGoal(e.target.value)}
            aria-label="Coding builder prompt instruction"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <a
              href={boltDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void copyText('bolt', fullBuilderPrompt)}
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-cyan-400/50 text-white text-xs transition-colors"
            >
              <div>
                <p className="font-bold">Send to Bolt.new</p>
                <p className="text-[10px] text-cyan-300">Launches Bolt pre-filled</p>
              </div>
              <ExternalLink className="w-4 h-4 text-cyan-300 shrink-0" />
            </a>

            <button
              type="button"
              onClick={handleDownloadCursorRules}
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-slate-900 hover:border-cyan-400 border border-slate-300 dark:border-slate-700 text-left text-xs transition-colors"
            >
              <div>
                <p className="font-bold text-slate-900 dark:text-white">Download .cursorrules</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  For Cursor, Windsurf &amp; Copilot
                </p>
              </div>
              <Download className="w-4 h-4 text-indigo-500 shrink-0" />
            </button>

            <a
              href={v0DirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void copyText('v0', fullBuilderPrompt)}
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-slate-900 hover:border-cyan-400 border border-slate-300 dark:border-slate-700 text-left text-xs transition-colors"
            >
              <div>
                <p className="font-bold text-slate-900 dark:text-white">Send to v0 by Vercel</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Pre-fills UI / code prompt
                </p>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-500 shrink-0" />
            </a>

            <a
              href={lovableDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void copyText('lovable', fullBuilderPrompt)}
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-slate-900 hover:border-cyan-400 border border-slate-300 dark:border-slate-700 text-left text-xs transition-colors"
            >
              <div>
                <p className="font-bold text-slate-900 dark:text-white">Copy &amp; Open Lovable</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {copiedId === 'lovable' ? 'Copied brief!' : 'Copies spec & opens Lovable'}
                </p>
              </div>
              <Code2 className="w-4 h-4 text-pink-500 shrink-0" />
            </a>
          </div>
        </div>

        {/* Bring Back Answer to Smart Notes */}
        <form
          onSubmit={handleSaveImportedAiNote}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Save Answer or Code Back into StudyTrack Smart Notes
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {(['ChatGPT', 'Claude', 'Gemini', 'Bolt', 'Cursor', 'Wordtune'] as const).map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setImportSourceAi(src)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                    importSourceAi === src
                      ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-200 border-cyan-400/60'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {src}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={importTitle}
              onChange={(e) => setImportTitle(e.target.value)}
              placeholder={`Note title (e.g., ${importSourceAi} Python Recursion Guide)`}
              className="sm:col-span-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              value={importBody}
              onChange={(e) => setImportBody(e.target.value)}
              placeholder={`Paste the reply or code you got from ${importSourceAi} here...`}
              className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-emerald-700 dark:text-emerald-300">
              {importNotice || 'Synced straight to Firestore & cached for offline reading.'}
            </span>
            <button
              type="submit"
              disabled={savingImport || !importBody.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-600 disabled:opacity-50 text-white whitespace-nowrap"
            >
              {savingImport ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Save to Smart Notes
            </button>
          </div>
        </form>

        {/* Mode B: Direct Multi-AI Server Router */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-3.5">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Plug className="w-4 h-4 text-indigo-500" />
              Direct In-App Multi-AI Server Router
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              All API credentials stay safely on the server in <strong>Settings → Secrets</strong>{' '}
              (never entered in the browser). Gemini works automatically; add{' '}
              <code className="font-mono text-[11px]">OPENAI_API_KEY</code> or{' '}
              <code className="font-mono text-[11px]">ANTHROPIC_API_KEY</code> in Secrets to unlock
              direct ChatGPT &amp; Claude routing inside the app.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                {
                  id: 'gemini',
                  name: 'Google Gemini',
                  active: providers.gemini,
                  detail: 'Active via server secret (GEMINI_API_KEY)',
                },
                {
                  id: 'openai',
                  name: 'OpenAI (ChatGPT API)',
                  active: providers.openai,
                  detail: providers.openai
                    ? 'Connected via OPENAI_API_KEY'
                    : 'Add OPENAI_API_KEY in Settings -> Secrets',
                },
                {
                  id: 'anthropic',
                  name: 'Anthropic (Claude API)',
                  active: providers.anthropic,
                  detail: providers.anthropic
                    ? 'Connected via ANTHROPIC_API_KEY'
                    : 'Add ANTHROPIC_API_KEY in Settings -> Secrets',
                },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setRouterProvider(p.id)}
                className={`p-3 rounded-xl border text-left transition-all ${
                  routerProvider === p.id
                    ? 'border-cyan-400 bg-cyan-500/10 ring-1 ring-cyan-400/40'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{p.name}</span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                      p.active
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {p.active ? 'Connected' : 'Optional'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{p.detail}</p>
              </button>
            ))}
          </div>

          <form onSubmit={handleRunMultiAiRouter} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={routerPrompt}
              onChange={(e) => setRouterPrompt(e.target.value)}
              placeholder={`Ask ${routerProvider.toUpperCase()} using your ${selectedCourseCode === 'ALL' ? 'course' : selectedCourseCode} context...`}
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={routerLoading || !routerPrompt.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white whitespace-nowrap"
            >
              {routerLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Ask {routerProvider === 'gemini' ? 'Gemini' : routerProvider === 'openai' ? 'ChatGPT' : 'Claude'}
            </button>
          </form>

          {routerError && (
            <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 rounded-xl p-3">
              {routerError}
            </p>
          )}

          {routerReply && (
            <div className="rounded-xl bg-white dark:bg-slate-950 border border-cyan-500/30 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-cyan-700 dark:text-cyan-300 font-semibold">
                <span>
                  Reply from {routerReply.provider.toUpperCase()} ({routerReply.model})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setImportSourceAi(
                      routerReply.provider === 'openai'
                        ? 'ChatGPT'
                        : routerReply.provider === 'anthropic'
                          ? 'Claude'
                          : 'Gemini',
                    );
                    setImportTitle(routerPrompt.slice(0, 60));
                    setImportBody(routerReply.reply);
                  }}
                  className="underline hover:opacity-80"
                >
                  Copy to Smart Note Box
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 dark:text-slate-200 leading-relaxed max-h-60 overflow-y-auto">
                {routerReply.reply}
              </pre>
            </div>
          )}
        </div>
      </section>

      {/* Section 2: Writing & Learning Extensions (Wordtune · Grammarly · Brisk AI · QuillBot) */}
      <section className="bg-white dark:bg-slate-950/85 border border-slate-200 dark:border-cyan-500/25 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <PenTool className="w-4 h-4 text-emerald-500" />
              Wordtune, Grammarly, Brisk Learning AI &amp; QuillBot Workspace
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-3xl">
              Load any note, meeting summary, or assignment into this standard{' '}
              <strong>extension-friendly editor</strong> so your <strong>Grammarly</strong> and{' '}
              <strong>Wordtune</strong> browser extensions work automatically right here—or 1-click
              launch their web editors or export straight to <strong>Google Docs</strong> where{' '}
              <strong>Brisk Teaching AI</strong> runs natively.
            </p>
          </div>

          <select
            aria-label="Load existing note, meeting, or assignment into writing sandbox"
            defaultValue=""
            onChange={(e) => handleLoadIntoWritingSandbox(e.target.value)}
            className="h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 shrink-0"
          >
            <option value="">Load existing note or meeting...</option>
            {notes.slice(0, 12).map((n) => (
              <option key={n.id} value={`note:${n.id}`}>
                Note: [{n.courseCode}] {n.title}
              </option>
            ))}
            {meetings.slice(0, 8).map((m) => (
              <option key={m.id} value={`meeting:${m.id}`}>
                Meeting: {m.title}
              </option>
            ))}
            {tasks.slice(0, 8).map((t) => (
              <option key={t.id} value={`task:${t.id}`}>
                Task: [{t.courseCode}] {t.title}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2.5">
          <input
            type="text"
            value={writingTitle}
            onChange={(e) => setWritingTitle(e.target.value)}
            placeholder="Draft title..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
          />
          <textarea
            rows={5}
            spellCheck
            value={writingDraft}
            onChange={(e) => setWritingDraft(e.target.value)}
            placeholder="Type or load your assignment, essay, or study notes here. Grammarly and Wordtune browser extensions attach automatically to this box, or use the quick launch buttons below..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="https://app.grammarly.com/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void copyText('grammarly', writingDraft || studyContextBundle)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
            >
              Copy &amp; Open Grammarly
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://app.wordtune.com/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void copyText('wordtune', writingDraft || studyContextBundle)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white"
            >
              Copy &amp; Open Wordtune
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://quillbot.com/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void copyText('quillbot', writingDraft || studyContextBundle)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white"
            >
              Copy &amp; Open QuillBot
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={() => void copyText('brisk', writingDraft || studyContextBundle)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-amber-400/50 bg-amber-500/15 text-amber-800 dark:text-amber-200 hover:bg-amber-500/25"
            >
              {copiedId === 'brisk' ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
              {copiedId === 'brisk' ? 'Copied for Google Docs + Brisk!' : 'Copy for Google Docs (Brisk AI)'}
            </button>
          </div>

          <button
            type="button"
            disabled={savingWriting || !writingDraft.trim()}
            onClick={() => void handleSavePolishedWriting()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-600 disabled:opacity-50 text-white"
          >
            {savingWriting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            Save Polished Draft to Notes
          </button>
        </div>

        {writingNotice && (
          <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">{writingNotice}</p>
        )}
      </section>

      {/* Section 3: Productivity & Note-Taking Apps (Notion · Evernote · Jira · Quizlet · Anki · Calendar) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Notion Live Sync + Jira Live Push + Offline Exports */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-950/85 border border-slate-200 dark:border-cyan-500/25 rounded-2xl p-5 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-500" />
              Evernote, Notion, Jira, Quizlet, Anki &amp; Calendar Sync
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Export native files offline anytime—or push straight to live <strong>Notion</strong>{' '}
              pages and <strong>Jira</strong> boards via optional Secrets.
            </p>
          </div>

          {/* Direct Live Notion & Jira Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">Notion Live Sync</span>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                    providers.notion
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {providers.notion ? 'Connected' : 'Secrets Optional'}
                </span>
              </div>
              <button
                type="button"
                disabled={notionSyncing}
                onClick={() => void handlePushLiveNotion()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50"
              >
                {notionSyncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Push Snapshot to Notion
              </button>
              {notionResult && (
                <p
                  className={`text-[11px] ${
                    notionResult.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {notionResult.msg}
                </p>
              )}
            </div>

            <form
              onSubmit={handlePushLiveJiraIssue}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">Jira Cloud Issue</span>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                    providers.jira
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {providers.jira ? 'Connected' : 'Secrets Optional'}
                </span>
              </div>
              <select
                value={selectedTaskIdForJira}
                onChange={(e) => {
                  setSelectedTaskIdForJira(e.target.value);
                  const found = tasks.find((t) => t.id === e.target.value);
                  if (found) setJiraSummary(`[${found.courseCode}] ${found.title}`);
                }}
                aria-label="Select task to push to Jira"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px]"
              >
                <option value="">Pick an open task or type below...</option>
                {tasks
                  .filter((t) => t.status !== 'Completed')
                  .slice(0, 10)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.courseCode}] {t.title}
                    </option>
                  ))}
              </select>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={jiraSummary}
                  onChange={(e) => setJiraSummary(e.target.value)}
                  placeholder="Jira issue summary..."
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px]"
                />
                <button
                  type="submit"
                  disabled={jiraSending || !jiraSummary.trim()}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-blue-700 hover:bg-blue-600 disabled:opacity-50 text-white shrink-0"
                >
                  {jiraSending ? '...' : 'Push'}
                </button>
              </div>
              {jiraResult && (
                <p
                  className={`text-[11px] ${
                    jiraResult.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {jiraResult.msg}
                </p>
              )}
            </form>
          </div>

          {/* Offline-Ready File Exports */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExportEvernoteEnex}
              className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-400 bg-slate-50/75 dark:bg-slate-900/70 text-left transition-colors"
            >
              <Download className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">Evernote Native (.enex)</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Import notes &amp; class recaps directly into Evernote
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleExportMarkdown}
              className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-400 bg-slate-50/75 dark:bg-slate-900/70 text-left transition-colors"
            >
              <FileText className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">Notion &amp; Obsidian (.md)</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Markdown notes, tasks &amp; guides with frontmatter
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleExportJiraCsv}
              className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-400 bg-slate-50/75 dark:bg-slate-900/70 text-left transition-colors"
            >
              <Download className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">Jira / Trello / Asana (.csv)</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Bulk-import open coursework into any PM board
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleCopyForQuizlet}
              className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-400 bg-slate-50/75 dark:bg-slate-900/70 text-left transition-colors"
            >
              <ClipboardCopy className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {copiedId === 'quizlet' ? 'Copied for Quizlet!' : 'Copy Cards for Quizlet'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Paste straight into Quizlet → Import Data
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleExportAnkiTsv}
              className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-400 bg-slate-50/75 dark:bg-slate-900/70 text-left transition-colors"
            >
              <Download className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">Anki Flashcards (.tsv)</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Import decks into Anki spaced repetition
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleExportIcsCalendar}
              className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-400 bg-slate-50/75 dark:bg-slate-900/70 text-left transition-colors"
            >
              <Calendar className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Apple / Outlook Cal (.ics)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Deadlines + automatic 24h before-due alerts
                </p>
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportJsonBackup}
            className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-400 bg-slate-50/75 dark:bg-slate-900/70 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <FileCode2 className="w-4 h-4 text-emerald-500" />
            Download Full Portable JSON Archive (Offline Backup)
          </button>
        </div>

        {/* Right: Automation Webhooks & Custom GPT / Cursor MCP Schema */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-950/85 border border-slate-200 dark:border-cyan-500/25 rounded-2xl p-5 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Webhook className="w-4 h-4 text-cyan-500" />
              Zapier, Make, Slack, Discord, Airtable &amp; MCP Bridge
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Connect StudyTrack to hundreds of apps (Todoist, Notion, Evernote, Slack, Discord)
              via Zapier/Make webhooks—or copy the OpenAPI &amp; MCP config for Cursor, Custom GPTs,
              and Claude Desktop.
            </p>
          </div>

          <form onSubmit={handleSendWebhook} className="space-y-2">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              Automation Webhook URL (Zapier · Make · Slack · Discord · IFTTT · Airtable)
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://hooks.zapier.com/... or https://discord.com/api/webhooks/..."
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={webhookSending || !webhookUrl.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-700 hover:bg-blue-600 disabled:opacity-50 text-white whitespace-nowrap"
              >
                {webhookSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Send Now
              </button>
            </div>
            {webhookStatus && (
              <p
                className={`text-xs flex items-center gap-1.5 ${
                  webhookStatus.ok
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-rose-700 dark:text-rose-300'
                }`}
              >
                {webhookStatus.ok && <CheckCircle2 className="w-3.5 h-3.5" />}
                {webhookStatus.msg}
              </p>
            )}
          </form>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Custom GPT Action / OpenAPI Schema URL
              </span>
              <button
                type="button"
                onClick={() => void copyText('openapi', openApiUrl)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:underline"
              >
                {copiedId === 'openapi' ? <Check className="w-3 h-3" /> : <ClipboardCopy className="w-3 h-3" />}
                {copiedId === 'openapi' ? 'Copied URL' : 'Copy Schema URL'}
              </button>
            </div>
            <div className="rounded-xl bg-slate-900 text-cyan-200 border border-slate-800 px-3 py-2 font-mono text-[11px] break-all">
              {openApiUrl}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Cursor / Claude Desktop Bridge Config (<code className="font-mono">mcp.json</code>)
              </span>
              <button
                type="button"
                onClick={() => void copyText('mcp', mcpSnippet)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:underline"
              >
                {copiedId === 'mcp' ? <Check className="w-3 h-3" /> : <ClipboardCopy className="w-3 h-3" />}
                {copiedId === 'mcp' ? 'Copied Config' : 'Copy JSON Bridge'}
              </button>
            </div>
            <pre className="rounded-xl bg-slate-900 text-slate-200 border border-slate-800 p-3 font-mono text-[11px] overflow-x-auto max-h-44">
              {mcpSnippet}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}
