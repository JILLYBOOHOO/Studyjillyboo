import { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  Loader2,
  Play,
  RotateCcw,
  Save,
} from 'lucide-react';
import type { Course, SmartNoteCard } from '../types';
import { InfoHint } from './InfoTooltip';

type SnippetMode = 'html' | 'js' | 'python';

const STARTER_SNIPPETS: Record<SnippetMode, { label: string; code: string }> = {
  html: {
    label: 'HTML / CSS / JS',
    code: `<style>
  body { font-family: system-ui, sans-serif; margin: 0; padding: 14px; background: #090f22; color: #e2e8f0; }
  .card { border: 1px solid #22d3ee66; border-radius: 12px; padding: 14px; background: #0f172a; }
  button { background: #22d3ee; color: #020617; border: 0; padding: 6px 12px; border-radius: 8px; font-weight: 700; cursor: pointer; }
</style>
<div class="card">
  <h3 style="margin:0 0 6px;color:#67e8f9;">AI Study Card Preview</h3>
  <p style="margin:0 0 10px;font-size:13px;">Edit HTML, CSS, or JS and see live output instantly.</p>
  <button onclick="document.getElementById('out').textContent='Mastery score: ' + Math.floor(85 + Math.random()*15) + '%'">
    Test Interaction
  </button>
  <p id="out" style="margin:8px 0 0;font-size:12px;color:#a3e635;"></p>
</div>`,
  },
  js: {
    label: 'JavaScript',
    code: `// Quick JS logic tester (output renders below)
const scores = [78, 86, 92, 95];
const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
console.log("Course scores:", scores.join(", "));
console.log("Average mastery:", avg.toFixed(1) + "%");`,
  },
  python: {
    label: 'Python Notes',
    code: `# AIL1002 Python Quick Reference
def bayes_update(prior, likelihood, evidence):
    return (likelihood * prior) / evidence

p_spam = bayes_update(prior=0.3, likelihood=0.8, evidence=0.4)
print(f"Posterior probability: {p_spam:.2f}")`,
  },
};

interface MiniCodePreviewWidgetProps {
  courses: Course[];
  onSaveSmartNote?: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onOpenFullStudio?: () => void;
}

export function MiniCodePreviewWidget({
  courses,
  onSaveSmartNote,
  onOpenFullStudio,
}: MiniCodePreviewWidgetProps) {
  const [mode, setMode] = useState<SnippetMode>('html');
  const [codeByMode, setCodeByMode] = useState<Record<SnippetMode, string>>({
    html: STARTER_SNIPPETS.html.code,
    js: STARTER_SNIPPETS.js.code,
    python: STARTER_SNIPPETS.python.code,
  });
  const [title, setTitle] = useState('Quick Code Lab');
  const [courseCode, setCourseCode] = useState(courses[0]?.code || 'AIL1002');
  const [runNonce, setRunNonce] = useState(0);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const currentCode = codeByMode[mode];

  const previewDoc = useMemo(() => {
    if (mode === 'html') {
      return `<!doctype html><html><head><meta charset="utf-8" /></head><body>${currentCode}</body></html>`;
    }
    if (mode === 'js') {
      const escaped = currentCode.replace(/<\/script>/gi, '<\\/script>');
      return `<!doctype html><html><head><meta charset="utf-8" /><style>
        body { margin: 0; padding: 12px; background: #070d1d; color: #e2e8f0; font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; }
        .line { padding: 3px 0; border-bottom: 1px solid #1e293b; color: #67e8f9; }
        .err { color: #fb7185; font-weight: 600; }
      </style></head><body><div id="console"></div><script>
        const out = document.getElementById('console');
        const log = (...args) => {
          const el = document.createElement('div');
          el.className = 'line';
          el.textContent = '> ' + args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ');
          out.appendChild(el);
        };
        console.log = log;
        console.info = log;
        console.warn = log;
        try {
          ${escaped}
          if (!out.children.length) log('Executed cleanly (no console.log output).');
        } catch (err) {
          const el = document.createElement('div');
          el.className = 'line err';
          el.textContent = 'Error: ' + (err && err.message ? err.message : String(err));
          out.appendChild(el);
        }
      </script></body></html>`;
    }
    return '';
  }, [mode, currentCode, runNonce]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  const handleSaveAsNote = async () => {
    if (!onSaveSmartNote || !currentCode.trim()) return;
    setSaving(true);
    setSaveFeedback(null);
    try {
      await onSaveSmartNote({
        title: title.trim() || `${STARTER_SNIPPETS[mode].label} Snippet`,
        courseCode: courseCode || courses[0]?.code || 'AIL1002',
        cardType: 'code',
        colorTag: 'blue',
        pinned: false,
        content: currentCode,
        codeLanguage: mode === 'html' ? 'html' : mode === 'js' ? 'javascript' : 'python',
        codeSettings: {
          theme: 'dark',
          showLineNumbers: true,
          wordWrap: true,
          fontSize: 'sm',
        },
        checklistItems: [],
        keywords: ['code', mode, 'mini-editor'],
        reminderAt: '',
        sourceLabel: 'Mini Code Preview',
        taxonomyFolder: 'Code',
      });
      setSaveFeedback('Saved to Cloud Smart Notes (Code folder)!');
      window.setTimeout(() => setSaveFeedback(null), 3000);
    } catch (err) {
      setSaveFeedback(err instanceof Error ? err.message : 'Could not save snippet.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Code2 className="w-4 h-4 text-cyan-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Mini Code Editor &amp; Live Preview
          </h3>
          <InfoHint
            title="Live Code Sandbox"
            content="Write HTML/CSS/JS or JavaScript and preview it live immediately, or jot down Python class snippets and save them straight to your Cloud Smart Notes."
          />
        </div>

        <div className="flex items-center gap-1">
          {(['html', 'js', 'python'] as SnippetMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-2 py-1 text-[11px] font-semibold rounded-lg border transition-colors ${
                mode === m
                  ? 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 border-cyan-400/60'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {m === 'html' ? 'HTML/UI' : m === 'js' ? 'JS Run' : 'Python'}
            </button>
          ))}
        </div>
      </div>

      {/* Snippet Title + Course + Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Snippet title"
          placeholder="Snippet title..."
          className="flex-1 min-w-[140px] h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
        />
        <select
          aria-label="Select course for snippet"
          value={courseCode}
          onChange={(e) => setCourseCode(e.target.value)}
          className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
        >
          {courses.length === 0 ? (
            <option value="AIL1002">AIL1002</option>
          ) : (
            courses.map((c) => (
              <option key={c.id} value={c.code}>
                {c.code}
              </option>
            ))
          )}
        </select>

        <button
          type="button"
          onClick={() => setRunNonce((n) => n + 1)}
          className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
        >
          <Play className="w-3 h-3 fill-current" />
          Run
        </button>

        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label="Copy code"
          className="h-8 px-2 inline-flex items-center gap-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={() =>
            setCodeByMode((prev) => ({ ...prev, [mode]: STARTER_SNIPPETS[mode].code }))
          }
          aria-label="Reset starter snippet"
          className="h-8 px-2 inline-flex items-center rounded-lg text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white bg-slate-100 dark:bg-slate-800"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Split Mini Editor + Live Preview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <div className="flex flex-col">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
            Editor ({STARTER_SNIPPETS[mode].label})
          </span>
          <textarea
            value={currentCode}
            onChange={(e) =>
              setCodeByMode((prev) => ({ ...prev, [mode]: e.target.value }))
            }
            spellCheck={false}
            rows={7}
            aria-label="Mini code editor"
            className="w-full h-44 rounded-xl border border-slate-300 dark:border-cyan-500/30 bg-slate-950 text-cyan-100 font-mono text-xs p-3 leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-cyan-400/50"
          />
        </div>

        <div className="flex flex-col">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1 inline-flex items-center gap-1">
            <Eye className="w-3 h-3 text-cyan-500" />
            {mode === 'python' ? 'Formatted Code Preview' : 'Live Sandboxed Output'}
          </span>
          {mode === 'python' ? (
            <div className="w-full h-44 rounded-xl border border-slate-200 dark:border-cyan-500/30 bg-slate-900 p-3 overflow-auto font-mono text-xs text-emerald-300 space-y-1">
              {currentCode.split('\n').map((line, i) => (
                <div key={i} className="flex gap-2.5">
                  <span className="text-slate-500 select-none w-5 text-right shrink-0 tabular-nums">
                    {i + 1}
                  </span>
                  <span className="whitespace-pre text-slate-100">{line || ' '}</span>
                </div>
              ))}
            </div>
          ) : (
            <iframe
              key={`${mode}-${runNonce}`}
              title="Mini code live preview"
              sandbox="allow-scripts"
              srcDoc={previewDoc}
              className="w-full h-44 rounded-xl border border-slate-200 dark:border-cyan-500/30 bg-slate-950"
            />
          )}
        </div>
      </div>

      {/* Footer Save + Full Studio Link */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-2">
          {onSaveSmartNote && (
            <button
              type="button"
              disabled={saving || !currentCode.trim()}
              onClick={() => void handleSaveAsNote()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white transition-colors"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Save to Cloud Notes
            </button>
          )}
          {saveFeedback && (
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              {saveFeedback}
            </span>
          )}
        </div>

        {onOpenFullStudio && (
          <button
            type="button"
            onClick={onOpenFullStudio}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-cyan-300 hover:underline"
          >
            Open Full Code &amp; Study Studio
            <ExternalLink className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
}
