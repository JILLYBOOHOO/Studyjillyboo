import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Box,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileImage,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Network,
  Play,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Explodable3DTwinViewer } from './Explodable3DTwinViewer';
import { MathText } from './MathText';
import { useAccessibility } from './AccessibilityContext';
import { MEDICAL_ANATOMY_PACKS, type MedicalAnatomyPreset } from '../lib/anatomyAtlasData';
import { safeFetchJson } from '../lib/safeFetchJson';
import type {
  CodeLineWalkthrough,
  Course,
  DigitalTwinBlueprint,
  LectureAnalysis,
  MeetingRecord,
  ModuleGuide,
  SmartNoteCard,
  UniversalVisualizationPack,
  VisualDiagramBlueprint,
} from '../types';

interface VisualizeAnythingStudioProps {
  courses: Course[];
  notes: SmartNoteCard[];
  lectures: LectureAnalysis[];
  modules: ModuleGuide[];
  meetings: MeetingRecord[];
  onSaveSmartNote?: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<unknown>;
  onExportToGoogleViewer?: (glbUrl: string, title: string, description: string) => void;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
}

type InputSourceTab = 'upload' | 'library' | 'link' | 'text';
type OutputModeTab = 'twin3d' | 'codewalk' | 'poster' | 'diagram' | 'mindmap';

const DEFAULT_SHOWCASE_PACK: UniversalVisualizationPack = {
  title: 'Transformer Self-Attention Engine (3D Digital Twin)',
  courseCode: 'AIL1001',
  sourceLabel: 'Interactive Starter Blueprint',
  sourceSummary:
    'See how modern AI models turn words into vectors, compare every word against every other word using Query-Key-Value attention, and produce intelligent predictions.',
  twin3d: {
    title: 'Transformer Self-Attention Engine',
    subtitle: 'Explode this 7-part 3D Digital Twin to see how tokens flow from raw text to AI predictions',
    domainTag: 'Deep Learning Architecture',
    systemOverview:
      'A Transformer reads all words in parallel instead of one by one. Slide Explode to 100% to separate the Token Embeddings, Positional Ring, Query/Key/Value Attention Core, Feed-Forward Network, and Output Predictor.',
    assemblyTip:
      'Click any 3D component to inspect its role, everyday analogy, and formula—or ask the AI Iterator below to split a part into deeper sub-layers.',
    parts: [
      {
        id: 'token-embed',
        name: 'Token Embedding Slab',
        role: 'Converts words into dense number vectors',
        layer: 'Input Layer',
        shape: 'layered_slab',
        colorHex: '#0ea5e9',
        accentHex: '#38bdf8',
        position: [0, 0.72, 0],
        explodedOffset: [0, -0.3, 2.3],
        scale: [1.35, 1, 1.2],
        plainEnglishExplanation:
          'Computers cannot read English directly. The Embedding Slab looks up each word token in a giant coordinate dictionary so words with similar meanings sit close together in vector space.',
        realWorldAnalogy:
          'Like turning every book title into a GPS coordinate inside a huge 3D library so related topics sit on the same shelf.',
        formulaOrCode: '$$E(x) = W_{\\text{embed}} \\cdot \\text{one\\_hot}(x)$$',
        keyFacts: [
          'Maps discrete token IDs into continuous floating-point vectors',
          'Learned automatically during training via backpropagation',
        ],
      },
      {
        id: 'pos-ring',
        name: 'Positional Encoding Ring',
        role: 'Stamps word-order waves onto every token',
        layer: 'Order Layer',
        shape: 'torus_ring',
        colorHex: '#f59e0b',
        accentHex: '#fde047',
        position: [0, 1.32, 0],
        explodedOffset: [-2.4, 0.45, 1.4],
        scale: [1.35, 1.1, 1.35],
        plainEnglishExplanation:
          'Because Transformers read all words simultaneously, they need a built-in clock signal to know which word came 1st, 2nd, or 10th. Sine and cosine waves encode exact positions.',
        realWorldAnalogy:
          'Like printing seat numbers on concert tickets so even if everyone enters at once, you know the exact order.',
        formulaOrCode: '$$PE_{(pos, 2i)} = \\sin\\left(\\frac{pos}{10000^{2i/d}}\\right)$$',
        keyFacts: [
          'Distinguishes "Dog bites man" from "Man bites dog"',
          'Added directly onto the embedding vector before attention',
        ],
      },
      {
        id: 'qkv-core',
        name: 'Multi-Head Attention Core',
        role: 'Lets every word spotlight the most relevant context words',
        layer: 'Core Engine',
        shape: 'core_cube',
        colorHex: '#8b5cf6',
        accentHex: '#eab308',
        position: [0, 2.1, 0],
        explodedOffset: [0, 1.25, 0],
        scale: [1.18, 1.18, 1.18],
        plainEnglishExplanation:
          'Each word creates three projections: a Query (what I am looking for), a Key (what I offer), and a Value (my meaning). Multiplying Queries by Keys calculates attention weights so pronouns find the right noun.',
        realWorldAnalogy:
          'Like a team of detectives shining multiple flashlights across a crime board at the same time—one tracks grammar, another tracks who did what.',
        formulaOrCode: '$$\\text{Attention}(Q,K,V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V$$',
        keyFacts: [
          'Multiple heads learn different relationships in parallel',
          'Dividing by sqrt(d_k) keeps gradients stable during training',
        ],
      },
      {
        id: 'residual-shield',
        name: 'Residual & LayerNorm Shield',
        role: 'Prevents gradients from vanishing across deep stacks',
        layer: 'Stability Shell',
        shape: 'hex_shield',
        colorHex: '#10b981',
        accentHex: '#34d399',
        position: [1.45, 2.15, 0.25],
        explodedOffset: [2.55, 0.95, 0.9],
        scale: [1.05, 1.05, 1.05],
        plainEnglishExplanation:
          'Creates a highway skip-connection that adds the original input back to the attention output, then rescales numbers to a healthy zero-mean range.',
        realWorldAnalogy:
          'Like keeping a clean photocopy of your original draft beside your edits so important facts never get accidentally erased.',
        formulaOrCode: '$$y = \\text{LayerNorm}(x + \\text{Sublayer}(x))$$',
        keyFacts: [
          'Allows stacking dozens of Transformer blocks cleanly',
          'Stabilizes activations so training converges faster',
        ],
      },
      {
        id: 'ffn-tower',
        name: 'Feed-Forward MLP Tower',
        role: 'Processes and enriches each token representation deeply',
        layer: 'Reasoning Layer',
        shape: 'prism_tower',
        colorHex: '#ec4899',
        accentHex: '#f472b6',
        position: [-1.4, 2.35, -0.35],
        explodedOffset: [-2.55, 1.6, -1.45],
        scale: [1.05, 1.05, 1.05],
        plainEnglishExplanation:
          'After tokens share information via attention, this two-layer neural network expands each token vector to 4x width, applies a nonlinear activation (GELU/ReLU), and distills higher-level facts.',
        realWorldAnalogy:
          'If Attention is the group meeting where teammates share clues, the Feed-Forward Tower is quiet solo thinking time to connect the dots.',
        formulaOrCode: '$$\\text{FFN}(x) = W_2 \\cdot \\text{GELU}(W_1 x + b_1) + b_2$$',
        keyFacts: [
          'Runs identically and independently on every token position',
          'Stores a large share of factual knowledge inside model weights',
        ],
      },
      {
        id: 'kv-cache',
        name: 'KV-Cache Memory Cylinder',
        role: 'Stores past Keys and Values for fast real-time replies',
        layer: 'Memory Accelerator',
        shape: 'cylinder_node',
        colorHex: '#06b6d4',
        accentHex: '#eab308',
        position: [1.1, 1.15, -1.25],
        explodedOffset: [2.2, 0.2, -2.35],
        scale: [0.95, 1.05, 0.95],
        plainEnglishExplanation:
          'Instead of recomputing attention for the whole prompt every time the AI generates a new word, the KV-Cache saves prior Keys and Values in GPU memory for instant reuse.',
        realWorldAnalogy:
          'Like keeping sticky-note summaries of earlier chapters so you do not have to reread the whole book before writing the next sentence.',
        keyFacts: [
          'Cuts token generation cost from quadratic to linear per step',
          'Main factor determining GPU VRAM usage on long documents',
        ],
      },
      {
        id: 'softmax-hub',
        name: 'Softmax Output Hub',
        role: 'Turns final hidden state into next-word probabilities',
        layer: 'Output Head',
        shape: 'sphere_hub',
        colorHex: '#f97316',
        accentHex: '#facc15',
        position: [0, 3.35, 0],
        explodedOffset: [0, 2.55, 0],
        scale: [1.05, 1.05, 1.05],
        plainEnglishExplanation:
          'Projects the final refined vector across the entire vocabulary and converts raw scores (logits) into clean percentages that add up to 100%, picking the best next token.',
        realWorldAnalogy:
          'Like a ranked scoreboard showing the exact confidence percentage for every possible next word before choosing the winner.',
        formulaOrCode: '$$P(w_i) = \\frac{e^{z_i / T}}{\\sum_j e^{z_j / T}}$$',
        keyFacts: [
          'Temperature T controls creativity vs. deterministic precision',
          'Loops output token back as next input during generation',
        ],
      },
    ],
    connections: [
      { fromPartId: 'token-embed', toPartId: 'pos-ring', label: 'Vectors', colorHex: '#38bdf8' },
      { fromPartId: 'pos-ring', toPartId: 'qkv-core', label: 'Ordered Tokens', colorHex: '#f59e0b' },
      { fromPartId: 'kv-cache', toPartId: 'qkv-core', label: 'Cached K, V', colorHex: '#06b6d4' },
      { fromPartId: 'qkv-core', toPartId: 'residual-shield', label: 'Attention Out', colorHex: '#10b981' },
      { fromPartId: 'residual-shield', toPartId: 'ffn-tower', label: 'Normalized', colorHex: '#ec4899' },
      { fromPartId: 'ffn-tower', toPartId: 'softmax-hub', label: 'Logits', colorHex: '#f97316' },
    ],
  },
  poster: {
    headline: 'Transformer Self-Attention Visual Cheat Sheet',
    tagline: 'How parallel attention turns raw words into deep contextual intelligence',
    courseLabel: 'AIL1001 · AI Foundations',
    bigIdea:
      'Instead of reading left-to-right like older RNNs, a Transformer lets every word directly look at every other word at the same time using Query-Key-Value dot products.',
    pillars: [
      {
        title: '1. Embeddings + Position',
        summary: 'Words become dense meaning vectors and receive sine/cosine order stamps.',
        keyFormulaOrCode: '$x_i = E(w_i) + PE(i)$',
      },
      {
        title: '2. Multi-Head Attention',
        summary: 'Multiple parallel heads score how strongly each token attends to every other token.',
        keyFormulaOrCode: '$\\text{softmax}(QK^T/\\sqrt{d_k})V$',
      },
      {
        title: '3. Residual + Feed-Forward',
        summary: 'Skip highways keep gradients healthy while the MLP tower refines each token.',
        keyFormulaOrCode: '$\\text{LayerNorm}(x + \\text{Sublayer}(x))$',
      },
    ],
    memoryHooks: [
      { term: 'Query (Q)', hook: 'What this word is searching for right now' },
      { term: 'Key (K)', hook: 'The label tag each word advertises to others' },
      { term: 'Value (V)', hook: 'The actual payload of meaning passed along' },
      { term: 'KV-Cache', hook: 'Saved sticky notes so the model never rereads old words' },
    ],
    workedExample: {
      title: 'Resolving Pronoun Meaning in "The robot lifted the box because it was heavy"',
      steps: [
        'Tokenize the sentence and attach positional waves to each word.',
        'The word "it" emits a Query searching for a physical object that can be heavy.',
        'The Key for "box" produces the highest dot-product match with "it".',
        'Softmax puts high weight on "box", blending its Value vector directly into "it".',
      ],
      codeOrMath: 'scores = (Q @ K.T) / math.sqrt(d_k)\nweights = softmax(scores)\noutput = weights @ V',
    },
    homeworkSpotlight: [
      'Upload your own PDF lecture, note, or link above to generate a custom explodable 3D Digital Twin!',
      'Try asking the 3D Twin Iterator: "Break Multi-Head Attention Core into Q, K, and V prisms".',
    ],
  },
  diagram: {
    headline: 'Transformer Attention Dataflow Architecture',
    caption: '4-stage end-to-end visual flow from raw input tokens to next-token probabilities',
    nodes: [
      { id: 'd1', label: 'Raw Input Tokens', sublabel: 'Word & subword IDs', stage: 0, accentHex: '#0ea5e9' },
      { id: 'd2', label: 'Positional Waves', sublabel: 'Sin/Cos sequence order', stage: 0, accentHex: '#f59e0b' },
      { id: 'd3', label: 'Q · K · V Attention', sublabel: 'Context spotlight weights', stage: 1, accentHex: '#8b5cf6' },
      { id: 'd4', label: 'KV-Cache Store', sublabel: 'Fast past-token reuse', stage: 1, accentHex: '#06b6d4' },
      { id: 'd5', label: 'Add & LayerNorm', sublabel: 'Residual gradient highway', stage: 2, accentHex: '#10b981' },
      { id: 'd6', label: 'Feed-Forward MLP', sublabel: 'Per-token reasoning layer', stage: 2, accentHex: '#ec4899' },
      { id: 'd7', label: 'Softmax Output', sublabel: 'Next-word probabilities', stage: 3, accentHex: '#f97316' },
    ],
    edges: [
      { fromId: 'd1', toId: 'd3', label: 'Embeddings' },
      { fromId: 'd2', toId: 'd3', label: 'Order' },
      { fromId: 'd4', toId: 'd3', label: 'Cached K,V' },
      { fromId: 'd3', toId: 'd5', label: 'Weighted V' },
      { fromId: 'd5', toId: 'd6', label: 'Normalized' },
      { fromId: 'd6', toId: 'd7', label: 'Logits' },
    ],
  },
  mindMap: {
    rootTitle: 'Transformer Self-Attention',
    rootSummary: 'Parallel contextual understanding using embeddings, QKV attention, residuals, and softmax prediction.',
    branches: [
      {
        title: 'Input Preparation',
        summary: 'Turns text into ordered numeric vectors',
        courseCode: 'AIL1001',
        children: [
          { label: 'Tokenization', detail: 'Splits text into subword units' },
          { label: 'Positional Encoding', detail: 'Adds order waves since all tokens run in parallel' },
        ],
      },
      {
        title: 'Self-Attention Engine',
        summary: 'Matches Queries against Keys to weight Values',
        courseCode: 'AIL1001',
        children: [
          { label: 'Multi-Head Parallelism', detail: 'Tracks grammar, entities, and long-range logic together' },
          { label: 'Scaled Dot-Product', detail: 'Divides by sqrt(d_k) to prevent softmax saturation' },
        ],
      },
      {
        title: 'Stability & Speed',
        summary: 'Keeps deep networks trainable and fast',
        courseCode: 'AIL1001',
        children: [
          { label: 'Residual + LayerNorm', detail: 'Prevents vanishing gradients across stacked layers' },
          { label: 'KV-Cache', detail: 'Caches past Keys/Values for rapid token-by-token generation' },
        ],
      },
    ],
  },
  domainKind: 'general',
  codeWalkthrough: {
    language: 'html',
    title: 'Interactive Self-Attention Slider Demo (CodePen / W3Schools Style)',
    summary:
      'See how a Query score turns into attention percentages with live HTML + CSS + JavaScript and line-by-line plain-English explanations.',
    runnableHtml: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body { font-family: system-ui, sans-serif; background: #090f1e; color: #f8fafc; margin: 0; padding: 18px; }
    .card { max-width: 460px; margin: 0 auto; background: #111827; border: 1px solid #1e293b; border-radius: 14px; padding: 16px; }
    h2 { margin: 0 0 6px; font-size: 16px; color: #38bdf8; }
    label { display: flex; justify-content: space-between; font-size: 12px; color: #cbd5e1; margin-top: 10px; }
    input[type="range"] { width: 100%; accent-color: #22d3ee; }
    .bar-bg { height: 14px; background: #1e293b; border-radius: 8px; overflow: hidden; margin-top: 6px; }
    .bar-fill { height: 100%; background: linear-gradient(90deg, #06b6d4, #10b981); transition: width 0.2s ease; }
  </style>
</head>
<body>
  <div class="card">
    <h2>Attention Spotlight Simulator</h2>
    <p style="font-size:12px;color:#94a3b8;margin:0 0 10px;">Slide how strongly "it" matches "box" vs "robot".</p>
    <label>Match with "box" <span id="pctBox">78%</span></label>
    <div class="bar-bg"><div id="fillBox" class="bar-fill" style="width:78%"></div></div>
    <label>Match Strength <span id="rawScore">2.4</span></label>
    <input id="scoreSlider" type="range" min="-2" max="4" step="0.2" value="2.4" />
  </div>
  <script>
    const slider = document.getElementById('scoreSlider');
    slider.addEventListener('input', () => {
      const s = parseFloat(slider.value);
      const prob = 1 / (1 + Math.exp(-s));
      const pct = Math.round(prob * 100) + '%';
      document.getElementById('rawScore').textContent = s.toFixed(1);
      document.getElementById('pctBox').textContent = pct;
      document.getElementById('fillBox').style.width = pct;
    });
  </script>
</body>
</html>`,
    lines: [
      {
        lineNumber: 1,
        code: '<div class="card">',
        comment: 'Creates a dark container card on the page that holds our interactive attention meter.',
        conceptTag: 'HTML Layout',
      },
      {
        lineNumber: 2,
        code: '<input id="scoreSlider" type="range" min="-2" max="4" step="0.2" value="2.4" />',
        comment: 'Renders a draggable slider between -2 and 4 so the learner can adjust the Query-Key dot-product score.',
        conceptTag: 'DOM Input',
      },
      {
        lineNumber: 3,
        code: "const slider = document.getElementById('scoreSlider');",
        comment: 'Finds that slider element in memory by its unique id so JavaScript can listen to user movement.',
        conceptTag: 'DOM Query',
      },
      {
        lineNumber: 4,
        code: "slider.addEventListener('input', () => {",
        comment: 'Runs the callback function instantly every pixel the user drags the slider.',
        conceptTag: 'Event Listener',
      },
      {
        lineNumber: 5,
        code: 'const prob = 1 / (1 + Math.exp(-s));',
        comment: 'Applies the Sigmoid / Softmax curve to turn the raw similarity score into a 0%–100% attention weight.',
        conceptTag: 'Math / Softmax',
      },
      {
        lineNumber: 6,
        code: "document.getElementById('fillBox').style.width = pct;",
        comment: 'Updates the glowing progress bar width live in the browser without reloading the page.',
        conceptTag: 'Live UI Update',
      },
    ],
  },
};

const QUICK_TOPIC_STARTERS = [
  {
    title: 'CodePen Live: Animated Neon Flexbox Profile Card (HTML/CSS/JS)',
    courseCode: 'WEB101',
    text: `<!DOCTYPE html>
<html>
<head>
<style>
  body { background:#090f1e; color:#f8fafc; font-family:system-ui; display:flex; justify-content:center; padding:24px; }
  .card { width:320px; background:#111827; border:1px solid #38bdf8; border-radius:16px; padding:18px; transition:transform .25s; }
  .card:hover { transform:translateY(-4px); }
  .row { display:flex; justify-content:space-between; align-items:center; margin-top:12px; }
  button { background:#06b6d4; color:#090f1e; border:0; border-radius:8px; padding:8px 14px; font-weight:700; cursor:pointer; }
</style>
</head>
<body>
  <div class="card">
    <h2 id="role">Visual Learner</h2>
    <p>Flexbox + CSS transitions make UI responsive and smooth.</p>
    <div class="row">
      <span id="xp">120 XP</span>
      <button id="boost">Level Up</button>
    </div>
  </div>
  <script>
    let xp = 120;
    document.getElementById('boost').addEventListener('click', () => {
      xp += 50;
      document.getElementById('xp').textContent = xp + ' XP';
    });
  </script>
</body>
</html>`,
  },
  {
    title: 'Python Memory, Call Stack & Heap',
    courseCode: 'PRG1001',
    text: 'Visualize how Python executes a recursive function: Stack Frames in the Call Stack, Local Variables pointing to Objects on the Heap, Reference Counting & Garbage Collector, Bytecode Interpreter (PVM), and Return Value unwinding.',
  },
  {
    title: 'Neural Network Backpropagation & Gradient Descent',
    courseCode: 'AIL1001',
    text: 'Visualize Forward Pass through Input, Hidden Weights, Activation Function, Loss Landscape Calculator, Chain-Rule Gradient Backpropagator, and Optimizer Weight Updater.',
  },
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPosterHtmlDocument(pack: UniversalVisualizationPack): string {
  const { poster } = pack;
  const pillarsHtml = poster.pillars
    .map(
      (p) => `
      <div class="card">
        <h3>${escapeHtml(p.title)}</h3>
        <p>${escapeHtml(p.summary)}</p>
        ${p.keyFormulaOrCode ? `<pre>${escapeHtml(p.keyFormulaOrCode)}</pre>` : ''}
      </div>`,
    )
    .join('');

  const hooksHtml = poster.memoryHooks
    .map(
      (h) => `<li><strong>${escapeHtml(h.term)}:</strong> ${escapeHtml(h.hook)}</li>`,
    )
    .join('');

  const stepsHtml = poster.workedExample.steps
    .map((s, idx) => `<li><strong>Step ${idx + 1}:</strong> ${escapeHtml(s)}</li>`)
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(poster.headline)} — StudyTrack Visual Poster</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #0f172a; color: #f8fafc; padding: 32px; }
  .sheet { max-width: 960px; margin: 0 auto; background: #111827; border: 2px solid #eab308; border-radius: 20px; padding: 32px; }
  .eyebrow { color: #fbbf24; text-transform: uppercase; letter-spacing: 0.12em; font-size: 12px; font-weight: 700; }
  h1 { margin: 8px 0 6px; font-size: 30px; color: #ffffff; }
  .tagline { color: #cbd5e1; margin: 0 0 22px; font-size: 15px; }
  .big-idea { background: #1e293b; border-left: 4px solid #38bdf8; padding: 16px 20px; border-radius: 10px; margin-bottom: 24px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 24px; }
  .card { background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 16px; }
  .card h3 { margin: 0 0 8px; color: #38bdf8; font-size: 16px; }
  .card p { margin: 0; color: #e2e8f0; font-size: 13px; line-height: 1.5; }
  pre { background: #020617; color: #facc15; padding: 10px; border-radius: 8px; overflow-x: auto; font-size: 12px; margin-top: 10px; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
  ul, ol { padding-left: 20px; color: #e2e8f0; font-size: 13px; line-height: 1.6; }
  @media print { body { background: #ffffff; color: #0f172a; padding: 0; } .sheet { background: #ffffff; color: #0f172a; border-color: #0f172a; } .card, .big-idea { background: #f8fafc; color: #0f172a; } h1, .card h3 { color: #0f172a; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="eyebrow">${escapeHtml(poster.courseLabel)} · StudyTrack AI Visual Poster</div>
    <h1>${escapeHtml(poster.headline)}</h1>
    <p class="tagline">${escapeHtml(poster.tagline)}</p>
    <div class="big-idea"><strong>Big Idea:</strong> ${escapeHtml(poster.bigIdea)}</div>
    <div class="grid">${pillarsHtml}</div>
    <div class="two-col">
      <div class="card">
        <h3>Memory Hooks</h3>
        <ul>${hooksHtml}</ul>
      </div>
      <div class="card">
        <h3>Worked Example: ${escapeHtml(poster.workedExample.title)}</h3>
        <ol>${stepsHtml}</ol>
        ${poster.workedExample.codeOrMath ? `<pre>${escapeHtml(poster.workedExample.codeOrMath)}</pre>` : ''}
      </div>
    </div>
  </div>
</body>
</html>`;
}

function VisualConceptDiagramCard({ diagram }: { diagram: VisualDiagramBlueprint }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [downloadingPng, setDownloadingPng] = useState(false);

  const layout = useMemo(() => {
    const svgW = 1040;
    const svgH = 540;
    const stageCols = [0, 1, 2, 3];
    const grouped: Record<number, typeof diagram.nodes> = { 0: [], 1: [], 2: [], 3: [] };
    diagram.nodes.forEach((n) => {
      const s = Math.max(0, Math.min(3, Math.round(n.stage || 0)));
      grouped[s].push(n);
    });

    const activeStages = stageCols.filter((s) => grouped[s].length > 0);
    const colCount = Math.max(activeStages.length, 1);
    const cardW = 198;
    const cardH = 88;
    const padX = 48;
    const usableW = svgW - padX * 2;

    const positioned = new Map<
      string,
      { x: number; y: number; cx: number; cy: number; node: (typeof diagram.nodes)[number] }
    >();

    activeStages.forEach((stageNum, colIdx) => {
      const items = grouped[stageNum];
      const cx =
        colCount === 1
          ? svgW / 2
          : padX + cardW / 2 + (colIdx / (colCount - 1)) * (usableW - cardW);
      const topPad = 94;
      const bottomPad = 48;
      const availH = svgH - topPad - bottomPad;
      items.forEach((node, rowIdx) => {
        const cy = topPad + ((rowIdx + 0.5) / Math.max(items.length, 1)) * availH;
        positioned.set(node.id, {
          x: cx - cardW / 2,
          y: cy - cardH / 2,
          cx,
          cy,
          node,
        });
      });
    });

    return { svgW, svgH, cardW, cardH, positioned };
  }, [diagram]);

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const svgText = serializer.serializeToString(svgRef.current);
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${diagram.headline.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 44)}-diagram.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const handleDownloadPng = async () => {
    if (!svgRef.current) return;
    setDownloadingPng(true);
    try {
      const serializer = new XMLSerializer();
      const svgText = serializer.serializeToString(svgRef.current);
      const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      const svgUrl = URL.createObjectURL(svgBlob);

      const img = new window.Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image render failed'));
        img.src = svgUrl;
      });

      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = layout.svgW * scale;
      canvas.height = layout.svgH * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, layout.svgW, layout.svgH);
        const pngUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${diagram.headline.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 44)}-diagram.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      URL.revokeObjectURL(svgUrl);
    } finally {
      setDownloadingPng(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">{diagram.headline}</h3>
          <p className="text-xs text-slate-600 mt-0.5">{diagram.caption}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={downloadingPng}
            onClick={() => void handleDownloadPng()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-50"
          >
            {downloadingPng ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileImage className="w-3.5 h-3.5" />
            )}
            Download PNG Image
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            SVG
          </button>
        </div>
      </div>

      <div className="rounded-xl overflow-x-auto border border-slate-800 bg-[#0b1220]">
        <svg
          ref={svgRef}
          xmlns="http://www.w3.org/2000/svg"
          viewBox={`0 0 ${layout.svgW} ${layout.svgH}`}
          className="w-full h-auto min-w-[720px] block"
        >
          <defs>
            <linearGradient id="st-bg-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0b1220" />
              <stop offset="100%" stopColor="#131c31" />
            </linearGradient>
            <marker
              id="st-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
            </marker>
          </defs>

          <rect x="0" y="0" width={layout.svgW} height={layout.svgH} fill="url(#st-bg-grad)" />
          <text x="36" y="42" fill="#ffffff" fontSize="20" fontWeight="700" fontFamily="system-ui, sans-serif">
            {diagram.headline.slice(0, 68)}
          </text>
          <text x="36" y="64" fill="#94a3b8" fontSize="12" fontFamily="system-ui, sans-serif">
            {diagram.caption.slice(0, 105)}
          </text>
          <line x1="36" y1="78" x2={layout.svgW - 36} y2="78" stroke="#1e293b" strokeWidth="1.5" />

          {/* Edges */}
          {diagram.edges.map((edge, idx) => {
            const from = layout.positioned.get(edge.fromId);
            const to = layout.positioned.get(edge.toId);
            if (!from || !to) return null;
            const startX = from.cx < to.cx ? from.x + layout.cardW : from.cx;
            const startY = from.cy;
            const endX = from.cx < to.cx ? to.x - 4 : to.cx;
            const endY = to.cy;
            const midX = (startX + endX) / 2;
            const d = `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`;
            const labelX = (startX + endX) / 2;
            const labelY = (startY + endY) / 2 - 7;
            return (
              <g key={`${edge.fromId}-${edge.toId}-${idx}`}>
                <path
                  d={d}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="2.2"
                  strokeOpacity="0.78"
                  markerEnd="url(#st-arrow)"
                />
                {edge.label && (
                  <text
                    x={labelX}
                    y={labelY}
                    textAnchor="middle"
                    fill="#fde68a"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="system-ui, sans-serif"
                  >
                    {edge.label.slice(0, 22)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {Array.from(layout.positioned.values()).map(({ x, y, node }) => (
            <g key={node.id}>
              <rect
                x={x}
                y={y}
                width={layout.cardW}
                height={layout.cardH}
                rx="12"
                fill="#0f172a"
                stroke={node.accentHex || '#38bdf8'}
                strokeWidth="2"
              />
              <rect
                x={x}
                y={y}
                width={layout.cardW}
                height="6"
                rx="3"
                fill={node.accentHex || '#38bdf8'}
              />
              <text
                x={x + 14}
                y={y + 34}
                fill="#ffffff"
                fontSize="13.5"
                fontWeight="700"
                fontFamily="system-ui, sans-serif"
              >
                {node.label.slice(0, 24)}
              </text>
              <text
                x={x + 14}
                y={y + 56}
                fill="#cbd5e1"
                fontSize="11"
                fontFamily="system-ui, sans-serif"
              >
                {node.sublabel.slice(0, 30)}
              </text>
              <text
                x={x + 14}
                y={y + 74}
                fill="#94a3b8"
                fontSize="10"
                fontFamily="monospace"
              >
                STAGE {node.stage + 1}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

function buildFallbackRunnableHtml(walkthrough: CodeLineWalkthrough): string {
  const joinedCode = walkthrough.lines.map((l) => l.code).join('\n');
  const escapedCode = escapeHtml(joinedCode);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body { font-family: system-ui, sans-serif; background: #090f1e; color: #f8fafc; margin: 0; padding: 18px; }
    .box { background: #111827; border: 1px solid #334155; border-radius: 12px; padding: 16px; }
    h3 { margin: 0 0 8px; color: #38bdf8; font-size: 15px; }
    p { margin: 0 0 10px; color: #cbd5e1; font-size: 12px; line-height: 1.5; }
    pre { background: #020617; color: #fde68a; padding: 12px; border-radius: 8px; overflow-x: auto; font-size: 12px; }
  </style>
</head>
<body>
  <div class="box">
    <h3>${escapeHtml(walkthrough.title)} (${escapeHtml(walkthrough.language.toUpperCase())})</h3>
    <p>${escapeHtml(walkthrough.summary)}</p>
    <pre>${escapedCode}</pre>
  </div>
</body>
</html>`;
}

function CodePenLineExplainer({
  walkthrough,
  onJumpTo3D,
}: {
  walkthrough: CodeLineWalkthrough;
  onJumpTo3D: () => void;
}) {
  const { speak, stopSpeaking } = useAccessibility();
  const initialHtml = useMemo(
    () => walkthrough.runnableHtml?.trim() || buildFallbackRunnableHtml(walkthrough),
    [walkthrough],
  );
  const [editableHtml, setEditableHtml] = useState<string>(initialHtml);
  const [appliedHtml, setAppliedHtml] = useState<string>(initialHtml);
  const [paneMode, setPaneMode] = useState<'lines' | 'editor'>('lines');
  const [selectedLineIdx, setSelectedLineIdx] = useState<number>(0);
  const [speakingIdx, setSpeakingIdx] = useState<number | 'all' | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  useEffect(() => {
    setEditableHtml(initialHtml);
    setAppliedHtml(initialHtml);
    setSelectedLineIdx(0);
    setSpeakingIdx(null);
  }, [initialHtml]);

  const selectedLine = walkthrough.lines[selectedLineIdx] || walkthrough.lines[0];

  const handleSpeakLine = (idx: number) => {
    const line = walkthrough.lines[idx];
    if (!line) return;
    if (speakingIdx === idx) {
      stopSpeaking();
      setSpeakingIdx(null);
      return;
    }
    setSelectedLineIdx(idx);
    setSpeakingIdx(idx);
    void speak(
      `Line ${line.lineNumber}: ${line.code}. Here is what it does: ${line.comment}`,
      { interrupt: true },
    ).finally(() => {
      setSpeakingIdx((prev) => (prev === idx ? null : prev));
    });
  };

  const handleSpeakAllLines = () => {
    if (speakingIdx === 'all') {
      stopSpeaking();
      setSpeakingIdx(null);
      return;
    }
    setSpeakingIdx('all');
    const fullSpeech = `${walkthrough.title}. ${walkthrough.summary}. ` +
      walkthrough.lines
        .map((l) => `Line ${l.lineNumber}: ${l.comment}`)
        .join(' ');
    void speak(fullSpeech, { interrupt: true }).finally(() => {
      setSpeakingIdx((prev) => (prev === 'all' ? null : prev));
    });
  };

  const handleCopyAll = async () => {
    const text =
      paneMode === 'editor'
        ? editableHtml
        : walkthrough.lines.map((l) => `${l.code}  // ${l.comment}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
      {/* Header Toolbar */}
      <div className="px-4 py-3 bg-slate-950 text-slate-100 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              CodePen &amp; W3Schools Live Studio · {walkthrough.language.toUpperCase()}
            </span>
          </div>
          <h3 className="text-sm font-bold text-white truncate mt-0.5">{walkthrough.title}</h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaneMode('lines')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              paneMode === 'lines'
                ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            Line-by-Line Comments ({walkthrough.lines.length})
          </button>
          <button
            type="button"
            onClick={() => setPaneMode('editor')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              paneMode === 'editor'
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            Edit Live Code
          </button>
          <button
            type="button"
            onClick={handleSpeakAllLines}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              speakingIdx === 'all'
                ? 'bg-blue-600 border-blue-400 text-white'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-cyan-400'
            }`}
          >
            {speakingIdx === 'all' ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-400" />}
            {speakingIdx === 'all' ? 'Stop Audio' : 'Hear Full Walkthrough'}
          </button>
          <button
            type="button"
            onClick={() => void handleCopyAll()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800"
          >
            <Copy className="w-3.5 h-3.5" />
            {copiedCode ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={onJumpTo3D}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white"
          >
            <Box className="w-3.5 h-3.5" />
            3D Hologram View
          </button>
        </div>
      </div>

      {/* Split W3Schools / CodePen Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left Pane: Line-by-Line Commented Walkthrough OR Editable HTML/CSS/JS */}
        <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 flex flex-col">
          {paneMode === 'lines' ? (
            <>
              <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2">
                <p className="text-xs text-slate-300">
                  Click any line to inspect or press <span className="text-cyan-300 font-semibold">Listen</span> to hear what that exact line does.
                </p>
              </div>

              {/* Active Focused Line Banner */}
              {selectedLine && (
                <div className="px-4 py-3 bg-cyan-950/60 border-b border-cyan-500/30 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-cyan-300">
                      Line {selectedLine.lineNumber} Breakdown
                      {selectedLine.conceptTag ? ` · ${selectedLine.conceptTag}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSpeakLine(selectedLineIdx)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500 text-slate-950 text-[11px] font-bold"
                    >
                      <Volume2 className="w-3 h-3" />
                      {speakingIdx === selectedLineIdx ? 'Stop' : 'Listen to Line'}
                    </button>
                  </div>
                  <p className="text-xs text-slate-100 leading-relaxed">{selectedLine.comment}</p>
                </div>
              )}

              {/* Scrollable Line-by-Line Table */}
              <div className="max-h-[440px] overflow-y-auto divide-y divide-slate-800/80">
                {walkthrough.lines.map((line, idx) => {
                  const active = idx === selectedLineIdx;
                  return (
                    <div
                      key={`${line.lineNumber}-${idx}`}
                      onClick={() => setSelectedLineIdx(idx)}
                      className={`px-3 py-2.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-slate-900 border-l-4 border-l-cyan-400'
                          : 'hover:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <span className="font-mono text-[11px] tabular-nums text-slate-500 w-7 shrink-0 pt-0.5 select-none">
                            {line.lineNumber}
                          </span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <pre className="font-mono text-xs text-amber-200 whitespace-pre-wrap break-all leading-snug">
                              {line.code}
                            </pre>
                            <p className="text-[11px] text-emerald-300 leading-snug">
                              <span className="font-mono text-emerald-500 mr-1">//</span>
                              {line.comment}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSpeakLine(idx);
                          }}
                          aria-label={`Listen to line ${line.lineNumber}`}
                          className={`p-1.5 rounded-md border shrink-0 ${
                            speakingIdx === idx
                              ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                          }`}
                        >
                          {speakingIdx === idx ? (
                            <VolumeX className="w-3 h-3" />
                          ) : (
                            <Volume2 className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex flex-col flex-1">
              <div className="px-4 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-300">
                  Editable CodePen HTML / CSS / JS
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditableHtml(initialHtml);
                      setAppliedHtml(initialHtml);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-700 text-xs text-slate-300 hover:text-white"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppliedHtml(editableHtml)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
                  >
                    <Play className="w-3 h-3" />
                    Run Preview
                  </button>
                </div>
              </div>
              <textarea
                value={editableHtml}
                onChange={(e) => setEditableHtml(e.target.value)}
                spellCheck={false}
                aria-label="Live interactive HTML CSS JS editor"
                className="w-full flex-1 min-h-[440px] bg-slate-950 text-cyan-100 font-mono text-xs p-4 focus:outline-none resize-y leading-relaxed"
              />
            </div>
          )}
        </div>

        {/* Right Pane: W3Schools / CodePen Sandboxed Live Preview */}
        <div className="lg:col-span-5 bg-slate-100 dark:bg-slate-950 flex flex-col">
          <div className="px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Live Interactive Result (Try Clicking Controls!)
            </span>
            <button
              type="button"
              onClick={() => setAppliedHtml(editableHtml)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Play className="w-3 h-3 text-emerald-600" />
              Refresh Output
            </button>
          </div>
          <iframe
            title={`Live preview for ${walkthrough.title}`}
            sandbox="allow-scripts"
            srcDoc={appliedHtml}
            className="w-full flex-1 min-h-[440px] bg-slate-950 border-0"
          />
        </div>
      </div>
    </section>
  );
}

export function VisualizeAnythingStudio({
  courses,
  notes,
  lectures,
  modules,
  meetings,
  onSaveSmartNote,
  onExportToGoogleViewer,
  initialPrompt,
  onClearInitialPrompt,
}: VisualizeAnythingStudioProps) {
  const { speak, stopSpeaking } = useAccessibility();
  const [sourceTab, setSourceTab] = useState<InputSourceTab>(initialPrompt ? 'text' : 'upload');
  const [outputTab, setOutputTab] = useState<OutputModeTab>('twin3d');

  // Input controls
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceText, setSourceText] = useState(initialPrompt || '');
  const [sourceTitle, setSourceTitle] = useState('');

  useEffect(() => {
    if (initialPrompt) {
      setSourceTab('text');
      setOutputTab('twin3d');
      setSourceText(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [initialPrompt, onClearInitialPrompt]);
  const [selectedCourseCode, setSelectedCourseCode] = useState(courses[0]?.code || 'AIL1001');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [selectedLibraryKey, setSelectedLibraryKey] = useState<string>('');

  // Active Visualization Pack & instant Medical 3D Atlas preset selection
  const [pack, setPack] = useState<UniversalVisualizationPack>(DEFAULT_SHOWCASE_PACK);
  const [activeAnatomyId, setActiveAnatomyId] = useState<string | null>(null);
  const [sourceContextText, setSourceContextText] = useState<string>(
    DEFAULT_SHOWCASE_PACK.sourceSummary,
  );
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [speakingPoster, setSpeakingPoster] = useState(false);

  const handleLoadAnatomyPreset = (preset: MedicalAnatomyPreset) => {
    setErrorMsg(null);
    setSavedNotice(null);
    setActiveAnatomyId(preset.id);
    setPack(preset.pack);
    setSourceContextText(preset.pack.sourceSummary);
    setOutputTab('twin3d');
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Unified searchable StudyTrack Library items (Notes, Lectures, Modules, Past Meetings)
  const libraryItems = useMemo(() => {
    const items: Array<{
      key: string;
      kind: 'Smart Note' | 'Lecture' | 'Module Guide' | 'Past Meeting';
      title: string;
      courseCode: string;
      snippet: string;
      fullText: string;
    }> = [];

    notes.forEach((n) => {
      items.push({
        key: `note:${n.id}`,
        kind: 'Smart Note',
        title: n.title,
        courseCode: n.courseCode || 'NOTE',
        snippet: n.content.slice(0, 120),
        fullText: `Smart Note: ${n.title}\nCourse: ${n.courseCode}\nTags: ${(n.keywords || []).join(', ')}\n\n${n.content}`,
      });
    });

    lectures.forEach((l) => {
      const concepts = (l.keyConcepts || [])
        .map((c) => `- ${c.term}: ${c.simpleExplanation} (${c.analogyOrExample})`)
        .join('\n');
      items.push({
        key: `lecture:${l.id}`,
        kind: 'Lecture',
        title: l.title,
        courseCode: l.courseCode || 'LECTURE',
        snippet: l.plainEnglishSummary.slice(0, 120),
        fullText: `Lecture: ${l.title}\nCourse: ${l.courseCode}\nSummary: ${l.plainEnglishSummary}\n\nKey Concepts:\n${concepts}\n\nExcerpt:\n${l.rawExcerpt}`,
      });
    });

    modules.forEach((m) => {
      const topics = (m.topicBreakdowns || [])
        .map((t) => `- ${t.topic}: ${t.plainEnglish}\nExample: ${t.exampleOrCode}`)
        .join('\n');
      items.push({
        key: `module:${m.id}`,
        kind: 'Module Guide',
        title: m.title,
        courseCode: m.courseCode || 'MODULE',
        snippet: m.overview.slice(0, 120),
        fullText: `Module Guide: ${m.title}\nCourse: ${m.courseCode}\nOverview: ${m.overview}\n\nTopics:\n${topics}\n\nPreview:\n${m.extractedTextPreview}`,
      });
    });

    meetings.forEach((m) => {
      const concepts = (m.keyConcepts || [])
        .map((c) => `- ${c.term}: ${c.plainEnglish}`)
        .join('\n');
      items.push({
        key: `meeting:${m.id}`,
        kind: 'Past Meeting',
        title: m.title,
        courseCode: m.courseCode || 'MEETING',
        snippet: m.executiveOverview.slice(0, 120),
        fullText: `Class Meeting: ${m.title}\nCourse: ${m.courseCode || 'General'}\nOverview: ${m.executiveOverview}\n\nKey Concepts:\n${concepts}\n\nTranscript Excerpt:\n${m.transcriptExcerpt}`,
      });
    });

    const q = libraryQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        it.courseCode.toLowerCase().includes(q) ||
        it.kind.toLowerCase().includes(q) ||
        it.snippet.toLowerCase().includes(q),
    );
  }, [notes, lectures, modules, meetings, libraryQuery]);

  const handleBuildVisualization = async (override?: {
    text?: string;
    title?: string;
    courseCode?: string;
  }) => {
    setErrorMsg(null);
    setSavedNotice(null);
    setGenerating(true);

    try {
      const form = new FormData();
      const effectiveCourse = override?.courseCode || selectedCourseCode || 'VISUAL';
      form.append('courseCode', effectiveCourse);

      if (override?.text) {
        form.append('sourceTitle', override.title || 'Custom Concept');
        form.append('sourceText', override.text);
        setSourceContextText(override.text.slice(0, 5000));
      } else if (sourceTab === 'upload') {
        if (!selectedFile) {
          throw new Error('Choose a PDF, image, note, or code file to visualize first.');
        }
        const MAX_WEB_UPLOAD_BYTES = 28 * 1024 * 1024;
        if (selectedFile.size > MAX_WEB_UPLOAD_BYTES) {
          throw new Error(
            `"${selectedFile.name}" is ${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB, which exceeds the 28 MB web upload limit. Compress the PDF or upload the original .py / .txt / .md file instead.`,
          );
        }
        form.append('file', selectedFile);
        form.append('sourceTitle', sourceTitle.trim() || selectedFile.name);
        if (sourceText.trim()) form.append('sourceText', sourceText.trim());
        setSourceContextText(`${selectedFile.name}\n${sourceText.trim()}`.slice(0, 5000));
      } else if (sourceTab === 'library') {
        const picked = libraryItems.find((i) => i.key === selectedLibraryKey);
        if (!picked) {
          throw new Error('Select a Smart Note, Lecture, Module Guide, or Past Meeting from your library.');
        }
        form.append('sourceTitle', picked.title);
        form.append('courseCode', picked.courseCode);
        form.append('sourceText', picked.fullText);
        setSourceContextText(picked.fullText.slice(0, 5000));
      } else if (sourceTab === 'link') {
        if (!sourceUrl.trim()) {
          throw new Error('Paste a public web link (https://...) to visualize.');
        }
        form.append('sourceUrl', sourceUrl.trim());
        if (sourceTitle.trim()) form.append('sourceTitle', sourceTitle.trim());
        setSourceContextText(`Web link: ${sourceUrl.trim()}`);
      } else {
        if (sourceText.trim().length < 15) {
          throw new Error('Paste at least a sentence or pick a quick starter topic below.');
        }
        form.append('sourceTitle', sourceTitle.trim() || 'Visual Study Concept');
        form.append('sourceText', sourceText.trim());
        setSourceContextText(sourceText.trim().slice(0, 5000));
      }

      const { ok, data } = await safeFetchJson<UniversalVisualizationPack>('/api/visualize/build', {
        method: 'POST',
        body: form,
      });
      if (!ok) {
        throw new Error(data.error || 'Could not generate visualization.');
      }
      const nextPack = data as UniversalVisualizationPack;
      setActiveAnatomyId(null);
      setPack(nextPack);
      if (nextPack.domainKind === 'code' && nextPack.codeWalkthrough?.lines?.length) {
        setOutputTab('codewalk');
      } else {
        setOutputTab('twin3d');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Visualization failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleTwinUpdated = (nextTwin: DigitalTwinBlueprint) => {
    setPack((prev) => ({
      ...prev,
      twin3d: nextTwin,
    }));
  };

  const handleSaveToNotes = async () => {
    if (!onSaveSmartNote || savingNote) return;
    setSavingNote(true);
    setSavedNotice(null);
    try {
      const partsMarkdown = pack.twin3d.parts
        .map(
          (p, i) =>
            `${i + 1}. **${p.name}** (${p.layer}) — ${p.role}\n   - ${p.plainEnglishExplanation}\n   - Analogy: ${p.realWorldAnalogy}`,
        )
        .join('\n');
      await onSaveSmartNote({
        courseCode: pack.courseCode || courses[0]?.code || 'AIL1001',
        title: `3D Visual Twin: ${pack.title}`,
        cardType: 'note',
        colorTag: 'blue',
        pinned: false,
        content: `## Big Idea\n${pack.poster.bigIdea}\n\n## Explodable 3D Digital Twin Parts (${pack.twin3d.parts.length})\n${partsMarkdown}\n\n## Memory Hooks\n${pack.poster.memoryHooks.map((h) => `- **${h.term}**: ${h.hook}`).join('\n')}`,
        codeLanguage: 'markdown',
        codeSettings: { theme: 'dark', showLineNumbers: false, wordWrap: true, fontSize: 'md' },
        checklistItems: pack.poster.homeworkSpotlight.map((t) => ({ text: t, done: false })),
        keywords: ['3D Twin', 'Visual Poster', pack.twin3d.domainTag, pack.courseCode].filter(Boolean),
        reminderAt: '',
        sourceLabel: `Visualize Anything · ${pack.sourceLabel}`,
        taxonomyFolder: 'School',
      });
      setSavedNotice('Saved 3D Twin & Visual Poster breakdown to Smart Notes!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save visualization to Smart Notes.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDownloadPosterHtml = () => {
    const html = buildPosterHtmlDocument(pack);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pack.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}-poster.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const handleTogglePosterSpeech = () => {
    if (speakingPoster) {
      stopSpeaking();
      setSpeakingPoster(false);
      return;
    }
    setSpeakingPoster(true);
    const text = `${pack.poster.headline}. Big idea: ${pack.poster.bigIdea}. ${pack.poster.pillars
      .map((p) => `${p.title}: ${p.summary}`)
      .join('. ')}`;
    void speak(text, { interrupt: true }).finally(() => {
      setSpeakingPoster(false);
    });
  };

  return (
    <div className="space-y-6">
      {/* Source Picker Card — Upload PDF/Doc/Image, Pick StudyTrack Note/Module/Meeting, Paste Link, or Paste Concept */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
              Visual Learner Studio · Grid 360-Style 3D Digital Twin
            </p>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              Visualize Anything — PDF, Note, Link, or Mastered Concept
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Turn any document, link, or saved study item into an explodable 3D Digital Twin you can
              inspect &amp; iterate on, plus a Visual Poster, downloadable PNG Diagram, and Mind Map.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedCourseCode}
              onChange={(e) => setSelectedCourseCode(e.target.value)}
              aria-label="Course tag"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code} · {c.title.slice(0, 26)}
                </option>
              ))}
              {courses.length === 0 && <option value="AIL1001">AIL1001 · General AI</option>}
            </select>
          </div>
        </div>

        {/* Source Input Mode Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {(
            [
              { id: 'upload', label: 'Upload Any Study File', icon: Upload },
              {
                id: 'library',
                label: `My StudyTrack Library (${libraryItems.length})`,
                icon: BookOpen,
              },
              { id: 'link', label: 'Paste Web Link (URL)', icon: Link2 },
              { id: 'text', label: 'Paste Code, Anatomy or Topic', icon: FileText },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = sourceTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSourceTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Upload Any Study, Code, Anatomy, or Media File */}
        {sourceTab === 'upload' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) {
                  setSelectedFile(dropped);
                  if (!sourceTitle) setSourceTitle(dropped.name.replace(/\.[^.]+$/, ''));
                }
              }}
              className="lg:col-span-7 border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-5 bg-slate-50 cursor-pointer transition-colors flex items-center gap-4"
            >
              <div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {selectedFile
                    ? `${selectedFile.name} (${selectedFile.size >= 1024 * 1024 ? `${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(selectedFile.size / 1024))} KB`})`
                    : 'Click or drop ANY work, study, code, or anatomy file to digitize'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Any format: PDF, DOCX, HTML/CSS/JS/TS/Python/SQL, slide images, notes, JSON, CSV, or lecture audio/video (up to 28 MB)
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const picked = e.target.files?.[0] || null;
                  setSelectedFile(picked);
                  if (picked && !sourceTitle) {
                    setSourceTitle(picked.name.replace(/\.[^.]+$/, ''));
                  }
                }}
              />
            </div>

            <div className="lg:col-span-5 space-y-2.5">
              <input
                type="text"
                value={sourceTitle}
                onChange={(e) => setSourceTitle(e.target.value)}
                placeholder="Optional custom title (e.g., Week 6 Neural Nets)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
              <button
                type="button"
                disabled={generating || !selectedFile}
                onClick={() => void handleBuildVisualization()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Building 3D Twin, Poster &amp; Diagram...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Visualize File in 3D + Poster
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: Pick Any Saved StudyTrack Note, Lecture, Module Guide, or Past Meeting */}
        {sourceTab === 'library' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={libraryQuery}
                  onChange={(e) => setLibraryQuery(e.target.value)}
                  placeholder="Search your Smart Notes, Lectures, Module Guides, or Past Meetings..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900"
                />
              </div>
              <button
                type="button"
                disabled={generating || !selectedLibraryKey}
                onClick={() => void handleBuildVisualization()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Visualizing...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Visualize Selected Item
                  </>
                )}
              </button>
            </div>

            {libraryItems.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                No matching StudyTrack items yet. Save a note, lecture, module, or meeting—or upload a PDF or paste text above.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                {libraryItems.slice(0, 18).map((item) => {
                  const active = selectedLibraryKey === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setSelectedLibraryKey(item.key)}
                      className={`text-left p-2.5 rounded-lg border transition-colors ${
                        active
                          ? 'bg-blue-50 border-blue-500 ring-1 ring-blue-500'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        <span>{item.kind}</span>
                        <span className="text-blue-700">{item.courseCode}</span>
                      </div>
                      <p className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                        {item.snippet}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Paste Public Web Link */}
        {sourceTab === 'link' && (
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="Paste any public article, docs, or Wikipedia link (https://...)"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <button
              type="button"
              disabled={generating || !sourceUrl.trim()}
              onClick={() => void handleBuildVisualization()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
            >
              {generating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Fetching &amp; Visualizing...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Visualize Web Link
                </>
              )}
            </button>
          </div>
        )}

        {/* Tab 4: Paste Any Concept / Text + Instant STEM Starters */}
        {sourceTab === 'text' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-9 space-y-2">
                <input
                  type="text"
                  value={sourceTitle}
                  onChange={(e) => setSourceTitle(e.target.value)}
                  placeholder="Topic title (e.g., Python Recursion & Call Stack, Discrete Math Sets)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
                <textarea
                  rows={3}
                  value={sourceText}
                  onChange={(e) => setSourceText(e.target.value)}
                  placeholder="Paste lecture notes, Python code, a concept you just mastered, or a topic you want explained visually as an explodable 3D Digital Twin..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 resize-y"
                />
              </div>
              <div className="lg:col-span-3 flex flex-col justify-end">
                <button
                  type="button"
                  disabled={generating || sourceText.trim().length < 15}
                  onClick={() => void handleBuildVisualization()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {generating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Build 3D Twin &amp; Poster
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">
                Quick Visual Starters:
              </span>
              {QUICK_TOPIC_STARTERS.map((starter) => (
                <button
                  key={starter.title}
                  type="button"
                  disabled={generating}
                  onClick={() =>
                    void handleBuildVisualization({
                      title: starter.title,
                      courseCode: starter.courseCode,
                      text: starter.text,
                    })
                  }
                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-[11px] font-medium text-slate-700"
                >
                  {starter.title}
                </button>
              ))}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {savedNotice && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 flex items-center gap-2 text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{savedNotice}</span>
          </div>
        )}
      </section>

      {/* Pre-Loaded Nursing & Medical 3D Anatomy Atlas (Instant Offline Models) */}
      <section className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-slate-900/90 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-rose-800 dark:text-rose-300">
              Nursing &amp; Medical 3D Anatomy Atlas (Instant Offline Specimens)
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
              Switch immediately between sculpted 3D Heart, Skeleton, Muscles, Brain, Lungs, and Abdominal/Renal organs with clinical nursing pearls.
            </p>
          </div>
          {activeAnatomyId && (
            <button
              type="button"
              onClick={() => {
                setActiveAnatomyId(null);
                setPack(DEFAULT_SHOWCASE_PACK);
                setSourceContextText(DEFAULT_SHOWCASE_PACK.sourceSummary);
              }}
              className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              Back to AI Showcase
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {MEDICAL_ANATOMY_PACKS.map((preset) => {
            const active = activeAnatomyId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleLoadAnatomyPreset(preset)}
                className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                  active
                    ? 'bg-rose-700 dark:bg-rose-600 text-white border-rose-700 dark:border-rose-500 shadow-sm'
                    : 'bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 border-rose-200/80 dark:border-slate-700 hover:border-rose-400 dark:hover:border-rose-500'
                }`}
              >
                <p className="text-xs font-bold leading-tight">{preset.shortLabel}</p>
                <p
                  className={`text-[10px] mt-0.5 truncate ${
                    active ? 'text-rose-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {preset.systemTag}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Visual Starters Bar (CodePen, Python & AI Demos) */}
      <div className="flex flex-wrap items-center gap-1.5 px-1">
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
          Instant Coding &amp; AI Lab Starters:
        </span>
        {QUICK_TOPIC_STARTERS.map((starter) => (
          <button
            key={starter.title}
            type="button"
            disabled={generating}
            onClick={() =>
              void handleBuildVisualization({
                title: starter.title,
                courseCode: starter.courseCode,
                text: starter.text,
              })
            }
            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-slate-800 hover:border-blue-300 text-[11px] font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50"
          >
            {starter.title}
          </button>
        ))}
      </div>

      {/* Output Mode Switcher Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'twin3d', label: 'Holographic 3D Twin', icon: Box },
              ...(pack.codeWalkthrough?.lines?.length
                ? [{ id: 'codewalk', label: 'CodePen + Line-by-Line', icon: Code2 } as const]
                : []),
              { id: 'poster', label: 'Visual Study Poster', icon: Layers },
              { id: 'diagram', label: 'Diagram Image (.PNG / .SVG)', icon: ImageIcon },
              { id: 'mindmap', label: 'Mind Map', icon: Network },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = outputTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setOutputTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-cyan-600 text-white border-slate-900 dark:border-cyan-500'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {onSaveSmartNote && (
          <button
            type="button"
            disabled={savingNote}
            onClick={() => void handleSaveToNotes()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 disabled:opacity-50"
          >
            {savingNote ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5 text-blue-700 dark:text-cyan-400" />
            )}
            Save Visualization to Smart Notes
          </button>
        )}
      </div>

      {/* Output 1: Explodable Interactive Holographic 3D Digital Twin */}
      {outputTab === 'twin3d' && (
        <Explodable3DTwinViewer
          blueprint={pack.twin3d}
          sourceContext={sourceContextText}
          onBlueprintChange={handleTwinUpdated}
          onExportToGoogleViewer={onExportToGoogleViewer}
        />
      )}

      {/* Output 1B: CodePen / W3Schools Interactive Live Preview + Line-by-Line Explainer */}
      {outputTab === 'codewalk' && pack.codeWalkthrough && (
        <CodePenLineExplainer
          walkthrough={pack.codeWalkthrough}
          onJumpTo3D={() => setOutputTab('twin3d')}
        />
      )}

      {/* Output 2: NotebookLM-Style High-Contrast Visual Study Poster */}
      {outputTab === 'poster' && (
        <article className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 text-slate-100 p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
                {pack.poster.courseLabel} · Visual Study Poster
              </p>
              <h3 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                {pack.poster.headline}
              </h3>
              <p className="text-sm text-slate-300 max-w-2xl">{pack.poster.tagline}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePosterSpeech}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white"
              >
                {speakingPoster ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-amber-400" />
                    Stop Audio
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                    Read Poster Aloud
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadPosterHtml}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                Download Printable Poster (.html)
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-slate-900 border-l-4 border-cyan-400 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300 mb-1">
              The Big Idea
            </p>
            <div className="text-sm sm:text-base text-slate-100 leading-relaxed">
              <MathText text={pack.poster.bigIdea} />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {pack.poster.pillars.map((pillar, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-2"
              >
                <h4 className="text-sm font-bold text-cyan-300">{pillar.title}</h4>
                <div className="text-xs text-slate-300 leading-relaxed">
                  <MathText text={pillar.summary} />
                </div>
                {pillar.keyFormulaOrCode && (
                  <div className="rounded-lg bg-slate-950 border border-slate-800 p-2.5 text-xs font-mono text-amber-300 overflow-x-auto">
                    <MathText text={pillar.keyFormulaOrCode} />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-2.5">
              <h4 className="text-sm font-bold text-amber-300">Visual Memory Hooks</h4>
              <ul className="space-y-2">
                {pack.poster.memoryHooks.map((hook, idx) => (
                  <li key={idx} className="text-xs text-slate-200 leading-relaxed">
                    <span className="font-bold text-white">{hook.term}:</span> {hook.hook}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-2.5">
              <h4 className="text-sm font-bold text-emerald-300">
                Worked Example: {pack.poster.workedExample.title}
              </h4>
              <ol className="space-y-1.5 list-decimal pl-4 text-xs text-slate-200 leading-relaxed">
                {pack.poster.workedExample.steps.map((step, idx) => (
                  <li key={idx}>
                    <MathText text={step} />
                  </li>
                ))}
              </ol>
              {pack.poster.workedExample.codeOrMath && (
                <pre className="rounded-lg bg-slate-950 border border-slate-800 p-3 text-xs font-mono text-cyan-200 overflow-x-auto whitespace-pre-wrap">
                  {pack.poster.workedExample.codeOrMath}
                </pre>
              )}
            </div>
          </div>
        </article>
      )}

      {/* Output 3: Exportable Architecture & Flow Diagram (.PNG & .SVG) */}
      {outputTab === 'diagram' && <VisualConceptDiagramCard diagram={pack.diagram} />}

      {/* Output 4: Interactive Branching Mind Map */}
      {outputTab === 'mindmap' && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="rounded-xl bg-slate-900 text-white p-4 text-center space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-amber-300">
              Central Concept
            </p>
            <h3 className="text-lg font-bold">{pack.mindMap.rootTitle}</h3>
            <p className="text-xs text-slate-300 max-w-2xl mx-auto">{pack.mindMap.rootSummary}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pack.mindMap.branches.map((branch, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
              >
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                    Branch {idx + 1} · {branch.courseCode}
                  </span>
                  <h4 className="text-sm font-bold text-slate-900 mt-0.5">{branch.title}</h4>
                  <p className="text-xs text-slate-600 mt-0.5">{branch.summary}</p>
                </div>
                <div className="space-y-2 border-l-2 border-blue-300 pl-3">
                  {branch.children.map((leaf, lIdx) => (
                    <div key={lIdx} className="bg-white border border-slate-200 rounded-lg p-2.5">
                      <p className="text-xs font-semibold text-slate-900">{leaf.label}</p>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        <MathText text={leaf.detail} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
