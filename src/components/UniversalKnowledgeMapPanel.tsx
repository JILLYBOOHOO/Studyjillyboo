import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Loader2,
  Network,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  Course,
  KnowledgeMapNode,
  LectureAnalysis,
  MistakeVaultItem,
  ModuleGuide,
  UniversalKnowledgeMap,
} from '../types';

interface UniversalKnowledgeMapPanelProps {
  courses: Course[];
  lectures: LectureAnalysis[];
  modules: ModuleGuide[];
  mistakes: MistakeVaultItem[];
  savedMaps: UniversalKnowledgeMap[];
  onSaveMap: (map: Omit<UniversalKnowledgeMap, 'id' | 'createdAt'>) => Promise<string>;
  onDeleteMap: (mapId: string) => Promise<void>;
  onLaunchNodeTool: (tool: KnowledgeMapNode['recommendedTool'], node: KnowledgeMapNode) => void;
}

const BUILTIN_AI_KNOWLEDGE_MAP: UniversalKnowledgeMap = {
  id: 'builtin_ai_degree',
  mapTitle: 'AI & Data Foundations Cross-Subject Map',
  synthesisInsight:
    'Neural networks unify four subjects: Python handles tensor pipelines, Linear Algebra scales matrix weights, Calculus drives gradient descent, and Statistics calibrates probability outputs.',
  createdAt: '',
  nodes: [
    {
      id: 'py-structures',
      label: 'Python Loops & Lists',
      courseCode: 'AIL1002',
      cluster: 'Code',
      masteryPct: 82,
      summary: 'Iteration, functions, and NumPy array transformations powering ML training loops.',
      recommendedTool: 'code',
    },
    {
      id: 'stats-prob',
      label: 'Probability & Bayes',
      courseCode: 'STAT101',
      cluster: 'Statistics',
      masteryPct: 68,
      summary: 'Distributions, variance, and log-likelihood loss functions.',
      recommendedTool: 'quiz',
    },
    {
      id: 'lin-alg-vec',
      label: 'Vectors & Dot Products',
      courseCode: 'AIL1003',
      cluster: 'Linear Algebra',
      masteryPct: 61,
      summary: 'Dot products measure similarity between feature vectors and attention queries.',
      recommendedTool: '3d',
    },
    {
      id: 'nn-forward',
      label: 'Neural Network Layers',
      courseCode: 'AIL1001',
      cluster: 'Neural Nets',
      masteryPct: 74,
      summary: 'Weighted sums + nonlinear activations transforming raw inputs into representations.',
      recommendedTool: '3d',
    },
    {
      id: 'grad-descent',
      label: 'Gradient Descent',
      courseCode: 'AIL1001',
      cluster: 'Optimization',
      masteryPct: 55,
      summary: 'Adjusting weights step by step along the negative loss gradient.',
      recommendedTool: 'sim_lab',
    },
    {
      id: 'ai-ethics',
      label: 'Fairness & Bias Audits',
      courseCode: 'ETH101',
      cluster: 'Ethics',
      masteryPct: 88,
      summary: 'Measuring false-positive disparities and dataset sampling skew.',
      recommendedTool: 'teach_ai',
    },
  ],
  edges: [
    {
      fromId: 'py-structures',
      toId: 'nn-forward',
      relationship: 'implements',
      whyItConnects: 'Python/NumPy vectorizes forward passes across batches.',
    },
    {
      fromId: 'lin-alg-vec',
      toId: 'nn-forward',
      relationship: 'computes',
      whyItConnects: 'Every dense layer is matrix multiplication Wx + b.',
    },
    {
      fromId: 'stats-prob',
      toId: 'grad-descent',
      relationship: 'defines loss',
      whyItConnects: 'Cross-entropy loss comes directly from probability likelihood.',
    },
    {
      fromId: 'nn-forward',
      toId: 'grad-descent',
      relationship: 'trains via',
      whyItConnects: 'Backpropagation applies chain rule through each layer.',
    },
    {
      fromId: 'stats-prob',
      toId: 'ai-ethics',
      relationship: 'audits',
      whyItConnects: 'Statistical parity metrics verify unbiased predictions.',
    },
  ],
};

export function UniversalKnowledgeMapPanel({
  courses,
  lectures,
  modules,
  mistakes,
  savedMaps,
  onSaveMap,
  onDeleteMap,
  onLaunchNodeTool,
}: UniversalKnowledgeMapPanelProps) {
  const [selectedMapId, setSelectedMapId] = useState<string>('builtin_ai_degree');
  const [focusGoal, setFocusGoal] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('nn-forward');

  const allMaps = useMemo(
    () => [BUILTIN_AI_KNOWLEDGE_MAP, ...savedMaps],
    [savedMaps],
  );
  const activeMap = useMemo(
    () => allMaps.find((m) => m.id === selectedMapId) || allMaps[0],
    [allMaps, selectedMapId],
  );
  const selectedNode = useMemo(
    () => activeMap.nodes.find((n) => n.id === selectedNodeId) || activeMap.nodes[0] || null,
    [activeMap, selectedNodeId],
  );

  // Lay out nodes smoothly on SVG coordinates
  const positionedNodes = useMemo(() => {
    const count = Math.max(1, activeMap.nodes.length);
    return activeMap.nodes.map((node, i) => {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      const rx = 215;
      const ry = 118;
      const cx = 300 + Math.cos(angle) * rx;
      const cy = 165 + Math.sin(angle) * ry;
      return { ...node, cx, cy };
    });
  }, [activeMap.nodes]);

  const handleSynthesizeMap = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setError(null);
    try {
      const concepts = [
        ...modules.slice(0, 8).map((m) => m.moduleTopic || m.title),
        ...lectures.slice(0, 6).map((l) => l.moduleTopic || l.title),
        ...mistakes.filter((m) => !m.mastered).slice(0, 6).map((m) => m.topic),
      ];
      const resp = await fetch('/api/knowledge-map/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courses: courses.map((c) => ({ code: c.code, title: c.title })),
          concepts,
          focusGoal,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not generate knowledge map.');

      const newId = await onSaveMap({
        mapTitle: data.mapTitle,
        synthesisInsight: data.synthesisInsight,
        nodes: data.nodes,
        edges: data.edges,
      });
      setSelectedMapId(newId);
      if (Array.isArray(data.nodes) && data.nodes[0]?.id) {
        setSelectedNodeId(data.nodes[0].id);
      }
      setFocusGoal('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build knowledge map.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/85 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
              <Network className="w-4.5 h-4.5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Universal Knowledge Map
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                See how concepts connect across courses — click any node to inspect links or launch practice.
              </p>
            </div>
          </div>

          <form onSubmit={handleSynthesizeMap} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="text"
              value={focusGoal}
              onChange={(e) => setFocusGoal(e.target.value)}
              placeholder="Goal: e.g. Connect Python, Stats & Neural Nets"
              aria-label="Cross-subject synthesis focus goal"
              className="w-full sm:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 shrink-0"
            >
              {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>{generating ? 'Mapping...' : 'Synthesize My Map'}</span>
            </button>
          </form>
        </div>

        {error && (
          <p role="alert" className="text-xs text-rose-700 dark:text-rose-400 font-medium">
            {error}
          </p>
        )}

        {/* Saved Maps Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          {allMaps.map((m) => (
            <div key={m.id} className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedMapId(m.id);
                  if (m.nodes[0]?.id) setSelectedNodeId(m.nodes[0].id);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                  activeMap.id === m.id
                    ? 'bg-slate-900 dark:bg-cyan-500/20 text-white dark:text-cyan-200 border-slate-900 dark:border-cyan-400/60'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                {m.mapTitle}
              </button>
              {m.id !== 'builtin_ai_degree' && (
                <button
                  type="button"
                  onClick={() => void onDeleteMap(m.id)}
                  aria-label={`Delete ${m.mapTitle}`}
                  className="p-1 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
          {activeMap.synthesisInsight}
        </p>

        {/* Interactive Graph Canvas + Selected Node Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 p-2 overflow-hidden">
            <svg
              viewBox="0 0 600 330"
              role="img"
              aria-label={`Concept graph for ${activeMap.mapTitle}`}
              className="w-full h-auto"
            >
              {activeMap.edges.map((edge, idx) => {
                const from = positionedNodes.find((n) => n.id === edge.fromId);
                const to = positionedNodes.find((n) => n.id === edge.toId);
                if (!from || !to) return null;
                const activeEdge =
                  from.id === selectedNode?.id || to.id === selectedNode?.id;
                return (
                  <g key={`${edge.fromId}-${edge.toId}-${idx}`}>
                    <line
                      x1={from.cx}
                      y1={from.cy}
                      x2={to.cx}
                      y2={to.cy}
                      stroke={activeEdge ? '#22d3ee' : '#334155'}
                      strokeWidth={activeEdge ? 2.2 : 1.2}
                      strokeDasharray={activeEdge ? undefined : '4 3'}
                    />
                  </g>
                );
              })}

              {positionedNodes.map((node) => {
                const isSelected = selectedNode?.id === node.id;
                return (
                  <g
                    key={node.id}
                    onClick={() => setSelectedNodeId(node.id)}
                    className="cursor-pointer"
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedNodeId(node.id);
                      }
                    }}
                  >
                    <circle
                      cx={node.cx}
                      cy={node.cy}
                      r={isSelected ? 24 : 19}
                      fill={isSelected ? '#0891b2' : '#0f172a'}
                      stroke={
                        node.masteryPct >= 80
                          ? '#10b981'
                          : node.masteryPct >= 60
                            ? '#22d3ee'
                            : '#f59e0b'
                      }
                      strokeWidth={isSelected ? 3 : 2}
                    />
                    <text
                      x={node.cx}
                      y={node.cy + 4}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#f8fafc"
                    >
                      {node.masteryPct}%
                    </text>
                    <text
                      x={node.cx}
                      y={node.cy + 34}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="600"
                      fill={isSelected ? '#67e8f9' : '#cbd5e1'}
                    >
                      {node.label.slice(0, 22)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {selectedNode && (
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 space-y-3">
              <div>
                <p className="text-[11px] font-mono text-cyan-700 dark:text-cyan-300">
                  {selectedNode.courseCode} · {selectedNode.cluster} · {selectedNode.masteryPct}% mastery
                </p>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {selectedNode.label}
                </h3>
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {selectedNode.summary}
              </p>

              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Cross-Subject Connections
                </p>
                {activeMap.edges
                  .filter((e) => e.fromId === selectedNode.id || e.toId === selectedNode.id)
                  .map((edge, idx) => {
                    const otherId = edge.fromId === selectedNode.id ? edge.toId : edge.fromId;
                    const other = activeMap.nodes.find((n) => n.id === otherId);
                    return (
                      <div key={idx} className="text-xs text-slate-700 dark:text-slate-300">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {other?.label || otherId}
                        </span>{' '}
                        ({edge.relationship}) — {edge.whyItConnects}
                      </div>
                    );
                  })}
              </div>

              <button
                type="button"
                onClick={() => onLaunchNodeTool(selectedNode.recommendedTool, selectedNode)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 transition-colors"
              >
                <span>Open Recommended Practice ({selectedNode.recommendedTool.replace('_', ' ')})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
