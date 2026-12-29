import 'dotenv/config';
import http from 'http';
import express from 'express';
import type { Request, Response } from 'express';
import helmet from 'helmet';
import fs from 'fs';
import path from 'path';
import dns from 'dns/promises';
import net from 'net';
import { execFile } from 'child_process';
import { promisify } from 'util';
import multer from 'multer';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  Type,
  createPartFromUri,
  type LiveServerMessage,
} from '@google/genai';
import { buildChromeExtensionZip } from './server/extensionBundle.ts';
import {
  SESSION_TTL_MS,
  createVideoSessionId,
  cutVideoClip,
  extractFrameJpg,
  formatDurationClock,
  getVideoSession,
  getVideoSessionsRoot,
  prepareLectureMedia,
  pruneVideoSessions,
  registerVideoSession,
} from './server/videoProcessor.ts';
import { registerLearningEngineRoutes } from './server/learningEngineRoutes.ts';

const app = express();
const PORT = 3000;
const ROOT_DIR = process.cwd();
const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Helmet security headers tuned for iframe preview, Firebase Auth popups, WebGL & sandboxed code previews
app.use(
  helmet({
    contentSecurityPolicy: false,
    frameguard: false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: {
      maxAge: 15552000,
      includeSubDomains: true,
    },
  }),
);
app.disable('x-powered-by');

app.use((req: Request, res: Response, next) => {
  if (
    req.path.startsWith('/api/clip') ||
    req.path.startsWith('/api/extension') ||
    req.path === '/api/analyze/screenshot'
  ) {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
  }
  next();
});

app.use(express.json({ limit: '15mb' }));

const upload = multer({
  dest: UPLOADS_DIR,
  limits: {
    fileSize: 1500 * 1024 * 1024, // Up to 1.5 GB for 1-hour+ Zoom / Webex HD recordings
  },
});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const MODEL_NAME = 'gemini-4-hydrogen';
const FALLBACK_MODEL_NAME = 'gemini-3.1-flash-lite';
const TRANSCRIBE_MODEL = MODEL_NAME;

async function generateContentResilient(
  params: Parameters<typeof ai.models.generateContent>[0],
) {
  const primary = params.model || MODEL_NAME;
  const modelsToTry = primary === FALLBACK_MODEL_NAME ? [primary] : [primary, FALLBACK_MODEL_NAME];
  let lastErr: unknown;
  for (const model of modelsToTry) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await ai.models.generateContent({ ...params, model });
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient =
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('429') ||
          msg.includes('RESOURCE_EXHAUSTED');
        if (!isTransient) throw err;
        await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

const LATEX_GUIDANCE =
  ' When writing mathematical formulas, Discrete Math logic/set expressions (e.g., $\\forall x \\in S$, $p \\rightarrow q$, $A \\subseteq B$), Probability/Statistics equations (e.g., $P(A|B) = \\frac{P(B|A)P(A)}{P(B)}$, $\\mu$, $\\sigma^2$), linear algebra ($\\mathbf{W}\\mathbf{x} + \\mathbf{b}$), or ML loss/gradient formulas ($$\\nabla_\\theta J(\\theta)$$), format math using standard KaTeX-compatible LaTeX wrapped in $...$ for inline math and $$...$$ for display equations. Never wrap plain dollar currency amounts (like $50) or programming source code in LaTeX math delimiters.';

function cleanTranscriptText(rawText: string): string {
  const lines = rawText.split(/\r?\n/);
  const cleaned: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed === 'WEBVTT') continue;
    if (/^\d+$/.test(trimmed)) continue;
    if (/^\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[.,]\d{3}/.test(trimmed)) continue;
    cleaned.push(trimmed);
  }
  return cleaned.join('\n');
}

function extractIpynbText(rawJson: string): string {
  try {
    const nb = JSON.parse(rawJson);
    if (!Array.isArray(nb.cells)) return rawJson;
    return nb.cells
      .map((cell: { cell_type?: string; source?: string[] | string }, idx: number) => {
        const src = Array.isArray(cell.source) ? cell.source.join('') : String(cell.source || '');
        return `[Cell ${idx + 1} - ${cell.cell_type || 'code'}]\n${src}`;
      })
      .join('\n\n');
  } catch {
    return rawJson;
  }
}

const execFileAsync = promisify(execFile);

function guessMimeType(filePath: string, originalName: string, providedMime?: string): string {
  const ext = path.extname(originalName || filePath).toLowerCase();
  const map: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.m4a': 'audio/mp4',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.aac': 'audio/aac',
    '.pdf': 'application/pdf',
    '.txt': 'text/plain',
    '.vtt': 'text/plain',
    '.srt': 'text/plain',
    '.md': 'text/markdown',
    '.csv': 'text/csv',
    '.py': 'text/plain',
    '.ipynb': 'text/plain',
    '.json': 'application/json',
    '.html': 'text/html',
    '.htm': 'text/html',
    '.css': 'text/css',
    '.scss': 'text/plain',
    '.js': 'text/javascript',
    '.jsx': 'text/plain',
    '.mjs': 'text/javascript',
    '.ts': 'text/plain',
    '.tsx': 'text/plain',
    '.sql': 'text/plain',
    '.java': 'text/plain',
    '.c': 'text/plain',
    '.cpp': 'text/plain',
    '.h': 'text/plain',
    '.cs': 'text/plain',
    '.go': 'text/plain',
    '.rs': 'text/plain',
    '.rb': 'text/plain',
    '.php': 'text/plain',
    '.sh': 'text/plain',
    '.yaml': 'text/plain',
    '.yml': 'text/plain',
    '.xml': 'text/xml',
    '.svg': 'text/plain',
    '.rtf': 'text/plain',
    '.tex': 'text/plain',
    '.r': 'text/plain',
    '.swift': 'text/plain',
    '.kt': 'text/plain',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
  };
  if (map[ext]) return map[ext];
  if (providedMime && providedMime !== 'application/octet-stream') return providedMime;
  return 'text/plain';
}

async function extractReadableTextFromUpload(filePath: string, ext: string): Promise<string> {
  if (ext === '.docx') {
    try {
      const { stdout } = await execFileAsync('unzip', ['-p', filePath, 'word/document.xml'], {
        maxBuffer: 8 * 1024 * 1024,
      });
      const cleaned = stdout
        .replace(/<\/w:p>/g, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/[ \t]+/g, ' ')
        .trim();
      if (cleaned.length >= 20) return cleaned;
    } catch {
      // fall through to generic UTF-8 scan
    }
  }
  const buf = fs.readFileSync(filePath);
  const raw = buf.toString('utf8');
  if (ext === '.ipynb') {
    return extractIpynbText(raw);
  }
  if (ext === '.rtf') {
    return raw
      .replace(/\\par[d]?/g, '\n')
      .replace(/\\[a-z]+-?\d* ?/g, ' ')
      .replace(/[{}]/g, '')
      .trim();
  }
  // Strip null bytes / unprintable control noise if a semi-binary doc format was dropped
  return raw.replace(/\u0000/g, '').replace(/[\x01-\x08\x0B\x0C\x0E-\x1F]/g, ' ');
}

function safeUnlink(filePath?: string) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore cleanup errors
  }
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const rawObj =
    err && typeof err === 'object'
      ? (err as { message?: unknown; error?: { message?: unknown } })
      : null;
  const msg =
    err instanceof Error
      ? err.message
      : typeof rawObj?.message === 'string' && rawObj.message
        ? rawObj.message
        : typeof rawObj?.error?.message === 'string' && rawObj.error.message
          ? rawObj.error.message
          : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API key issue. Please verify your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'AI rate limit temporarily reached. Please wait a moment and try again.',
    };
  }
  if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message: 'The AI service is temporarily experiencing high demand. Please retry in a few seconds.',
    };
  }
  return { status: 500, message: msg || 'Failed to process request with AI.' };
}

const HEART_AMBER_CURRICULUM_CONTEXT = `HEART/NSTA Trust · National AI Lab · Amber Academy (Jamaica) — Associate Degree in Artificial Intelligence (52 Weeks):
Enrolled Portal Courses & Lecturers:
- AIL1001: Introduction to AI (B.C. Rajesh) — Friday 8:30–11:30 AM Revision
- AIL1002: Programming I (Python) (B.M. Rajesh; portal shows 50% progress) — Thursday 8:30–11:30 AM Revision
- AIL1003: Discrete Mathematics (B.C. Rajesh & B.M. Rajesh alternating weekly) — Wednesday 8:30–11:30 AM Revision
- STAT101: Statistics & Probability (Completed)
- AIL1004: Communication Skills for Engineers (S. Moffatt) — Monday 12:30–3:30 PM Revision
- ETH101: AI Law & Ethics / Ethics and Responsible AI (S. Moffatt) — Thursday 12:30–3:30 PM Revision
- AGD101: Agentic Development (Mon 8:30 B.C. Rajesh, Tue 8:30 B.M. Rajesh, Wed 12:30 Lab S. Jones, Fri 12:30 Lab J. Burrowes)
- DSA101: Data Structures & AI Project Work Labs (J. Burrowes — DSA concluded; Tue 12:30–3:30 PM AI Project Work Labs; Week 18 afternoons Dec 7–11 = Revision & Holiday Project Work)

52-Week 4-Phase & 9-Stage Roadmap:
- Phase 1 (Weeks 1–12 Foundations): Python (variables, conditionals, loops/functions, file handling, NumPy, Pandas, CSV reader, calculator, student record system), Math for AI, Data Science (preprocessing, visualization, feature engineering), Machine Learning Basics (Supervised regression/classification, Unsupervised clustering), Mini Capstone.
- Phase 2 (Weeks 13–24 AI Product Development): MLOps (Collect->Train->Evaluate->Deploy->Monitor->Retrain, MLflow, CI/CD, Git/GitHub), Docker Containers, REST API/FastAPI, Cloud Deployment (Colab, AWS, Azure AI, Google Cloud AI), Real-time AI Apps.
- Phase 3 (Weeks 25–40 LLMs & Deep Learning): NLP (Weeks 17–20: text cleaning, tokenization, stemming/lemmatization, NER, sentiment, summarization, BERT, chatbots), Neural Networks & Deep Learning (neurons, activation functions, backpropagation, TensorFlow, PyTorch, CNNs, Hugging Face), Transformer Architecture (tokenizer, embeddings, positional encoding, multi-head self-attention, decoder), Prompt Engineering (zero-shot, few-shot, CoT, role, structured), Fine-tuning & RLHF, Responsible AI & Ethics (bias, fairness, XAI, privacy, security, hallucinations), Model Optimization (quantization, pruning, compression, distillation, Edge AI).
- Phase 4 (Weeks 41–52 Industry Capstone): Problem ID, dataset collection, preprocessing, model dev, testing, deployment, documentation, final presentation.`;

function parseCoursesField(rawCourses: unknown): string {
  try {
    const parsed = typeof rawCourses === 'string' ? JSON.parse(rawCourses) : rawCourses;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed
        .map((c: { code?: string; title?: string }) => `${c.code || 'COURSE'} (${c.title || ''})`)
        .join(', ');
    }
  } catch {
    // ignore
  }
  return 'AIL1001 (Introduction to AI), AIL1002 (Programming I Python), AIL1003 (Discrete Mathematics), STAT101 (Statistics & Probability), AIL1004 (Communication Skills for Engineers), ETH101 (AI Law & Ethics), AGD101 (Agentic Development), DSA101 (Data Structures & AI Project Work)';
}

// Analyze & Auto-Organize Zoom Transcript or Audio/Video Recording
app.post('/api/analyze/lecture', upload.single('file'), async (req: Request, res: Response) => {
  const file = req.file;
  let remoteFileName: string | undefined;

  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const requestedCourseCode = String(req.body.courseCode || 'AUTO').trim();
    const requestedTitle = String(req.body.title || '').trim();
    const lectureDate = String(req.body.lectureDate || new Date().toISOString().slice(0, 10)).trim();
    const pastedTranscript = String(req.body.transcriptText || '').trim();
    const knownCourses = parseCoursesField(req.body.courses);

    if (!file && !pastedTranscript) {
      res.status(400).json({ error: 'Please upload a Zoom recording/transcript file or paste transcript text.' });
      return;
    }

    const lectureSchema = {
      type: Type.OBJECT,
      properties: {
        detectedCourseCode: {
          type: Type.STRING,
          description: 'Best matching course code from the student course list, or a short inferred code like AI-101.',
        },
        moduleTopic: {
          type: Type.STRING,
          description: 'Clean module/topic label for file organization, e.g., "Module 4: Search Algorithms & Heuristics".',
        },
        suggestedTitle: {
          type: Type.STRING,
          description: 'Concise, descriptive title for the class session.',
        },
        keywords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '4 to 7 specific searchable keywords/concepts covered in this recording or transcript.',
        },
        plainEnglishSummary: {
          type: Type.STRING,
          description: 'Clear 2-4 sentence plain-English summary for a student catching up on what happened in class.',
        },
        keyConcepts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              term: { type: Type.STRING },
              simpleExplanation: { type: Type.STRING },
              analogyOrExample: { type: Type.STRING },
            },
            required: ['term', 'simpleExplanation', 'analogyOrExample'],
          },
        },
        actionItems: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              type: {
                type: Type.STRING,
                enum: ['Assignment', 'Lab', 'Quiz', 'Module Reading', 'Lecture Catch-Up', 'Project'],
              },
              dueHint: { type: Type.STRING },
              estimatedMinutes: { type: Type.INTEGER },
            },
            required: ['title', 'type', 'dueHint', 'estimatedMinutes'],
          },
        },
        checkQuestions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              answer: { type: Type.STRING },
            },
            required: ['question', 'answer'],
          },
        },
      },
      required: [
        'detectedCourseCode',
        'moduleTopic',
        'suggestedTitle',
        'keywords',
        'plainEnglishSummary',
        'keyConcepts',
        'actionItems',
        'checkQuestions',
      ],
    };

    const courseHint =
      requestedCourseCode === 'AUTO'
        ? `Automatically classify which course from [${knownCourses}] this belongs to based on the filename and content.`
        : `User selected course: ${requestedCourseCode} (from [${knownCourses}]).`;

    const systemInstruction =
      `You are an encouraging, crystal-clear tutor and academic organizer helping an Associate Degree in Artificial Intelligence student in Jamaica who fell behind. Automatically classify the file into the right course, assign a clear module topic folder name, tag 4-7 searchable keywords, explain concepts in plain English with everyday analogies or short Python/math examples, and extract every assignment or deadline mentioned.${LATEX_GUIDANCE}`;

    let sourceType: 'Transcript' | 'Recording' = 'Transcript';
    let fileName = 'Pasted Transcript';
    let durationOrLines = `${pastedTranscript.split('\n').length} lines`;
    let rawExcerpt = pastedTranscript.slice(0, 6000);
    let responseText = '';

    if (file) {
      fileName = file.originalname;
      const mimeType = guessMimeType(file.path, file.originalname, file.mimetype);
      const isMedia = mimeType.startsWith('audio/') || mimeType.startsWith('video/');

      if (isMedia) {
        sourceType = 'Recording';
        const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
        durationOrLines = `${sizeMb} MB ${mimeType.startsWith('video/') ? 'video' : 'audio'}`;
        rawExcerpt = `Analyzed Zoom media file: ${file.originalname} (${durationOrLines}).`;

        const promptText = `${courseHint}\nFilename: ${file.originalname}\nTitle hint: ${requestedTitle || 'Auto-detect from lecture'}\nDate: ${lectureDate}\n\nListen to this recorded Zoom class, organize it by course and module topic, tag relevant keywords, explain every main topic in simple terms with analogies/examples, extract all homework/deadlines mentioned, and create 3 short self-check questions with answers.`;

        if (file.size <= 12 * 1024 * 1024) {
          const base64Data = fs.readFileSync(file.path).toString('base64');
          const response = await ai.models.generateContent({
            model: MODEL_NAME,
            contents: {
              parts: [
                { inlineData: { mimeType, data: base64Data } },
                { text: promptText },
              ],
            },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: lectureSchema,
            },
          });
          responseText = response.text ?? '';
        } else {
          let uploaded = await ai.files.upload({
            file: file.path,
            config: { mimeType, displayName: file.originalname },
          });
          remoteFileName = uploaded.name;

          let attempts = 0;
          while (uploaded.state === 'PROCESSING' && attempts < 45) {
            await new Promise((r) => setTimeout(r, 2000));
            if (uploaded.name) {
              uploaded = await ai.files.get({ name: uploaded.name });
            }
            attempts++;
          }

          if (uploaded.state === 'FAILED') {
            throw new Error(
              'Recording file could not be processed. Try exporting audio-only (.m4a/.mp3) or uploading the Zoom .vtt transcript.',
            );
          }

          const filePart = createPartFromUri(uploaded.uri ?? '', uploaded.mimeType ?? mimeType);
          const response = await ai.models.generateContent({
            model: MODEL_NAME,
            contents: {
              parts: [filePart, { text: promptText }],
            },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: lectureSchema,
            },
          });
          responseText = response.text ?? '';
        }
      } else {
        const rawFileText = fs.readFileSync(file.path, 'utf8');
        const cleaned = cleanTranscriptText(rawFileText);
        durationOrLines = `${cleaned.split('\n').length} lines`;
        rawExcerpt = cleaned.slice(0, 7500);

        const response = await ai.models.generateContent({
          model: MODEL_NAME,
          contents: `${courseHint}\nFilename: ${file.originalname}\nTitle hint: ${requestedTitle || 'Auto-detect from transcript'}\nDate: ${lectureDate}\n\nZoom Transcript:\n${cleaned.slice(0, 90000)}`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: lectureSchema,
          },
        });
        responseText = response.text ?? '';
      }
    } else {
      const cleaned = cleanTranscriptText(pastedTranscript);
      durationOrLines = `${cleaned.split('\n').length} lines`;
      rawExcerpt = cleaned.slice(0, 7500);

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `${courseHint}\nTitle hint: ${requestedTitle || 'Auto-detect from transcript'}\nDate: ${lectureDate}\n\nZoom Transcript:\n${cleaned.slice(0, 90000)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: lectureSchema,
        },
      });
      responseText = response.text ?? '';
    }

    const parsed = JSON.parse(responseText || '{}');
    const finalCourseCode =
      requestedCourseCode === 'AUTO'
        ? String(parsed.detectedCourseCode || 'AIL1001').trim()
        : requestedCourseCode;

    res.json({
      courseCode: finalCourseCode,
      moduleTopic: String(parsed.moduleTopic || 'General Lecture').trim(),
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String).slice(0, 10) : [],
      title: requestedTitle || String(parsed.suggestedTitle || fileName).trim(),
      lectureDate,
      sourceType,
      fileName,
      durationOrLines,
      plainEnglishSummary: parsed.plainEnglishSummary || '',
      keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts : [],
      actionItems: Array.isArray(parsed.actionItems)
        ? parsed.actionItems.map((item: Record<string, unknown>) => ({
            ...item,
            addedToTracker: false,
          }))
        : [],
      checkQuestions: Array.isArray(parsed.checkQuestions) ? parsed.checkQuestions : [],
      rawExcerpt,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  } finally {
    safeUnlink(file?.path);
    if (remoteFileName) {
      try {
        await ai.files.delete({ name: remoteFileName });
      } catch {
        // ignore cleanup errors
      }
    }
  }
});

// Analyze & Auto-Organize Downloaded Course Module File (PDF, TXT, MD, PY, IPYNB, CSV)
app.post('/api/analyze/module', upload.single('file'), async (req: Request, res: Response) => {
  const file = req.file;
  let remoteFileName: string | undefined;

  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const requestedCourseCode = String(req.body.courseCode || 'AUTO').trim();
    const requestedTitle = String(req.body.title || '').trim();
    const pastedText = String(req.body.moduleText || '').trim();
    const knownCourses = parseCoursesField(req.body.courses);

    if (!file && !pastedText) {
      res.status(400).json({ error: 'Please upload a module file (PDF, TXT, MD, PY, IPYNB) or paste module notes.' });
      return;
    }

    const moduleSchema = {
      type: Type.OBJECT,
      properties: {
        detectedCourseCode: {
          type: Type.STRING,
          description: 'Best matching course code from the student course list.',
        },
        moduleTopic: {
          type: Type.STRING,
          description: 'Clean module topic folder name, e.g. "Module 4: Gradient Descent".',
        },
        suggestedTitle: {
          type: Type.STRING,
          description: 'Clean study guide title.',
        },
        keywords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '4 to 7 searchable technical keywords from this module.',
        },
        overview: { type: Type.STRING },
        learningObjectives: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        topicBreakdowns: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              topic: { type: Type.STRING },
              plainEnglish: { type: Type.STRING },
              keyTakeaway: { type: Type.STRING },
              exampleOrCode: { type: Type.STRING },
            },
            required: ['topic', 'plainEnglish', 'keyTakeaway', 'exampleOrCode'],
          },
        },
        difficultyNote: {
          type: Type.STRING,
          description: 'Common stumbling block students hit in this module and a practical tip to overcome it.',
        },
        extractedTextPreview: {
          type: Type.STRING,
          description: 'Factual summary of key definitions, code patterns, and formulas from the file for chatbot Q&A grounding.',
        },
      },
      required: [
        'detectedCourseCode',
        'moduleTopic',
        'suggestedTitle',
        'keywords',
        'overview',
        'learningObjectives',
        'topicBreakdowns',
        'difficultyNote',
        'extractedTextPreview',
      ],
    };

    const courseHint =
      requestedCourseCode === 'AUTO'
        ? `Automatically classify which course from [${knownCourses}] this module belongs to.`
        : `User selected course: ${requestedCourseCode} (from [${knownCourses}]).`;

    const systemInstruction =
      `You are a patient tutor and study library organizer helping an Associate Degree in Artificial Intelligence student in Jamaica understand downloaded course module files. Auto-classify the file by course code and module topic, tag 4-7 searchable keywords, translate academic jargon into plain English with worked Python/math examples, and capture key definitions for Q&A.${LATEX_GUIDANCE}`;

    let fileName = 'Pasted Module Notes';
    let responseText = '';

    if (file) {
      fileName = file.originalname;
      const ext = path.extname(file.originalname).toLowerCase();
      const mimeType = guessMimeType(file.path, file.originalname, file.mimetype);

      if (ext === '.pdf' || mimeType === 'application/pdf') {
        const promptText = `${courseHint}\nFilename: ${file.originalname}\nTitle hint: ${requestedTitle || 'Auto-detect from file'}\n\nBreak down this downloaded module PDF into a beginner-friendly catch-up study guide and organize it by course, module topic, and keywords.`;
        if (file.size <= 14 * 1024 * 1024) {
          const base64Data = fs.readFileSync(file.path).toString('base64');
          const response = await ai.models.generateContent({
            model: MODEL_NAME,
            contents: {
              parts: [
                { inlineData: { mimeType: 'application/pdf', data: base64Data } },
                { text: promptText },
              ],
            },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: moduleSchema,
            },
          });
          responseText = response.text ?? '';
        } else {
          const uploaded = await ai.files.upload({
            file: file.path,
            config: { mimeType: 'application/pdf', displayName: file.originalname },
          });
          remoteFileName = uploaded.name;
          const filePart = createPartFromUri(uploaded.uri ?? '', 'application/pdf');
          const response = await ai.models.generateContent({
            model: MODEL_NAME,
            contents: {
              parts: [filePart, { text: promptText }],
            },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: moduleSchema,
            },
          });
          responseText = response.text ?? '';
        }
      } else {
        let rawContent = fs.readFileSync(file.path, 'utf8');
        if (ext === '.ipynb') {
          rawContent = extractIpynbText(rawContent);
        }
        const response = await ai.models.generateContent({
          model: MODEL_NAME,
          contents: `${courseHint}\nFilename: ${file.originalname}\nTitle hint: ${requestedTitle || 'Auto-detect from file'}\n\nModule File Content:\n${rawContent.slice(0, 90000)}`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: moduleSchema,
          },
        });
        responseText = response.text ?? '';
      }
    } else {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `${courseHint}\nTitle hint: ${requestedTitle || 'Auto-detect from notes'}\n\nModule Notes:\n${pastedText.slice(0, 90000)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: moduleSchema,
        },
      });
      responseText = response.text ?? '';
    }

    const parsed = JSON.parse(responseText || '{}');
    const finalCourseCode =
      requestedCourseCode === 'AUTO'
        ? String(parsed.detectedCourseCode || 'AIL1001').trim()
        : requestedCourseCode;

    res.json({
      courseCode: finalCourseCode,
      moduleTopic: String(parsed.moduleTopic || 'General Module').trim(),
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String).slice(0, 10) : [],
      title: requestedTitle || String(parsed.suggestedTitle || fileName).trim(),
      fileName,
      overview: parsed.overview || '',
      learningObjectives: Array.isArray(parsed.learningObjectives) ? parsed.learningObjectives : [],
      topicBreakdowns: Array.isArray(parsed.topicBreakdowns) ? parsed.topicBreakdowns : [],
      difficultyNote: parsed.difficultyNote || '',
      extractedTextPreview: parsed.extractedTextPreview || '',
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  } finally {
    safeUnlink(file?.path);
    if (remoteFileName) {
      try {
        await ai.files.delete({ name: remoteFileName });
      } catch {
        // ignore cleanup errors
      }
    }
  }
});

// Portal Screenshot OCR & Coursework Extractor (Lens-style multimodal vision extraction)
app.post('/api/analyze/screenshot', upload.array('files', 6), async (req: Request, res: Response) => {
  const uploadedFiles = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];

  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    if (uploadedFiles.length === 0) {
      res.status(400).json({
        error: 'Please upload or paste at least one screenshot image (.png, .jpg, .webp).',
      });
      return;
    }

    const requestedCourseCode = String(req.body.courseCode || 'AUTO').trim();
    const requestedTitle = String(req.body.title || '').trim();
    const extraContext = String(req.body.extraContext || '').trim();
    const knownCourses = parseCoursesField(req.body.courses);

    const imageParts = uploadedFiles.map((f) => {
      const mimeType = guessMimeType(f.path, f.originalname, f.mimetype);
      const safeMime = mimeType.startsWith('image/') ? mimeType : 'image/png';
      const base64Data = fs.readFileSync(f.path).toString('base64');
      return {
        inlineData: {
          mimeType: safeMime,
          data: base64Data,
        },
      };
    });

    const screenshotSchema = {
      type: Type.OBJECT,
      properties: {
        extractedText: {
          type: Type.STRING,
          description:
            'Complete, cleanly formatted verbatim text read from all uploaded screenshot(s), preserving headings, bullet points, dates, percentages, and any code or tables.',
        },
        detectedCourseCode: {
          type: Type.STRING,
          description: 'Best matching course code from the student course list.',
        },
        moduleTopic: {
          type: Type.STRING,
          description:
            'Clean module topic folder name, e.g., "Portal Screenshot · Module 3 Progress" or "Slide Capture · NLP Pipelines".',
        },
        suggestedTitle: {
          type: Type.STRING,
          description: 'Concise, descriptive title for what the screenshot(s) show.',
        },
        keywords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '4 to 7 specific searchable keywords found in the screenshot.',
        },
        overview: {
          type: Type.STRING,
          description: 'Clear 2-3 sentence plain-English explanation of what the screenshot shows and what the student should do next.',
        },
        learningObjectives: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        topicBreakdowns: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              topic: { type: Type.STRING },
              plainEnglish: { type: Type.STRING },
              keyTakeaway: { type: Type.STRING },
              exampleOrCode: { type: Type.STRING },
            },
            required: ['topic', 'plainEnglish', 'keyTakeaway', 'exampleOrCode'],
          },
        },
        difficultyNote: {
          type: Type.STRING,
          description: 'Helpful tip on deadlines, incomplete modules, or tricky concepts visible in the screenshot.',
        },
        actionItems: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              type: {
                type: Type.STRING,
                enum: ['Assignment', 'Lab', 'Quiz', 'Module Reading', 'Lecture Catch-Up', 'Project'],
              },
              dueDate: { type: Type.STRING },
              estimatedMinutes: { type: Type.INTEGER },
              notes: { type: Type.STRING },
            },
            required: ['title', 'type', 'dueDate', 'estimatedMinutes', 'notes'],
          },
          description:
            'Any assignments, quizzes, incomplete modules, labs, or deadlines spotted in the screenshot(s). Empty array if none.',
        },
        detectedCardType: {
          type: Type.STRING,
          enum: ['code', 'checklist', 'note'],
          description:
            'Auto-categorize the main extracted content like Zoho Notebook: "code" if the screenshot primarily contains source code, terminal commands, SQL, JSON, or Jupyter cells; "checklist" if it is a list of assignments/steps/requirements; otherwise "note".',
        },
        codeLanguage: {
          type: Type.STRING,
          description:
            'Detected programming language when detectedCardType is "code" (e.g., "python", "javascript", "typescript", "sql", "bash", "json", "html", "css"), or "text" otherwise.',
        },
        formattedContent: {
          type: Type.STRING,
          description:
            'If detectedCardType is "code", output ONLY the cleanly formatted, properly indented source code extracted from the screenshot (preserve syntax accurately, no markdown fences). Otherwise output clean structured study notes.',
        },
        checklistItems: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            'If detectedCardType is "checklist" (or tasks exist), concise actionable checklist lines; otherwise empty array [].',
        },
      },
      required: [
        'extractedText',
        'detectedCourseCode',
        'moduleTopic',
        'suggestedTitle',
        'keywords',
        'overview',
        'learningObjectives',
        'topicBreakdowns',
        'difficultyNote',
        'actionItems',
        'detectedCardType',
        'codeLanguage',
        'formattedContent',
        'checklistItems',
      ],
    };

    const courseHint =
      requestedCourseCode === 'AUTO'
        ? `Automatically classify which course from [${knownCourses}] this screenshot belongs to.`
        : `User selected course: ${requestedCourseCode} (from [${knownCourses}]).`;

    const fileNames = uploadedFiles.map((f) => f.originalname).join(', ');
    const promptText = `${courseHint}
Uploaded Screenshot File(s): ${fileNames}
Title hint: ${requestedTitle || 'Auto-detect from screenshot'}
${extraContext ? `Student note: ${extraContext}` : ''}

Official Curriculum Reference:
${HEART_AMBER_CURRICULUM_CONTEXT}

Perform accurate OCR on every screenshot image:
1. Transcribe all visible text cleanly into "extractedText" (headings, bullet items, portal percentages, due dates, code, slide content).
2. Auto-categorize what kind of content was captured in "detectedCardType" ("code" for Python/JS/SQL/terminal/Jupyter snippets, "checklist" for task/module lists, or "note" for general slides/notes). If "code", set "codeLanguage" and place clean properly indented code in "formattedContent" without markdown backticks.
3. Auto-tag course code, moduleTopic, and searchable keywords.
4. Explain the captured concepts or portal instructions in plain English with topicBreakdowns.
5. Extract any incomplete modules, quizzes, labs, or deadlines into "actionItems".`;

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: {
        parts: [...imageParts, { text: promptText }],
      },
      config: {
        systemInstruction:
          `You are an accurate academic OCR scanner, smart note categorizer, and AI tutor for a HEART/NSTA Amber Academy AI Associate Degree student in Jamaica. Read every detail on school portal screenshots, IDE/Jupyter code captures, class slides, Moodle/LMS pages, and assignment prompts with high precision, extract the full readable text cleanly, auto-categorize code vs checklist vs note cleanly like Zoho Notebook, and surface any deadlines or catch-up items.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: screenshotSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    const finalCourseCode =
      requestedCourseCode === 'AUTO'
        ? String(parsed.detectedCourseCode || 'AIL1001').trim()
        : requestedCourseCode;

    const extractedText = String(parsed.extractedText || '').trim();
    const displayFileName =
      uploadedFiles.length === 1
        ? uploadedFiles[0].originalname
        : `${uploadedFiles[0].originalname} (+${uploadedFiles.length - 1} more)`;

    const cardType =
      parsed.detectedCardType === 'code' || parsed.detectedCardType === 'checklist'
        ? parsed.detectedCardType
        : 'note';
    const rawChecklist = Array.isArray(parsed.checklistItems)
      ? parsed.checklistItems.map(String).filter(Boolean).slice(0, 30)
      : [];

    res.json({
      extractedText,
      actionItems: Array.isArray(parsed.actionItems)
        ? parsed.actionItems.map((item: Record<string, unknown>) => ({
            ...item,
            addedToTracker: false,
          }))
        : [],
      smartCard: {
        courseCode: finalCourseCode,
        title: requestedTitle || String(parsed.suggestedTitle || displayFileName).trim(),
        cardType,
        colorTag: cardType === 'code' ? 'slate' : cardType === 'checklist' ? 'amber' : 'blue',
        pinned: false,
        content: String(parsed.formattedContent || extractedText).trim(),
        codeLanguage: String(parsed.codeLanguage || (cardType === 'code' ? 'python' : 'text')).toLowerCase(),
        codeSettings: {
          theme: 'dark',
          showLineNumbers: true,
          wordWrap: false,
          fontSize: 'md',
        },
        checklistItems: rawChecklist.map((text: string) => ({ text, done: false })),
        keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String).slice(0, 10) : [],
        reminderAt: '',
        sourceLabel: `Snip OCR · ${displayFileName}`,
      },
      moduleGuide: {
        courseCode: finalCourseCode,
        moduleTopic: String(parsed.moduleTopic || 'Portal Screenshot Scan').trim(),
        keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String).slice(0, 10) : [],
        title: requestedTitle || String(parsed.suggestedTitle || displayFileName).trim(),
        fileName: displayFileName,
        overview: String(parsed.overview || '').trim(),
        learningObjectives: Array.isArray(parsed.learningObjectives)
          ? parsed.learningObjectives
          : [],
        topicBreakdowns: Array.isArray(parsed.topicBreakdowns) ? parsed.topicBreakdowns : [],
        difficultyNote: String(parsed.difficultyNote || '').trim(),
        extractedTextPreview: extractedText.slice(0, 7500),
      },
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  } finally {
    for (const f of uploadedFiles) {
      safeUnlink(f.path);
    }
  }
});

// Cross-Source Progress & Catch-Up Gap Analysis (Emails + Study Materials + Tasks)
app.post('/api/progress/analyze', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const courses = Array.isArray(req.body.courses) ? req.body.courses : [];
    const tasks = Array.isArray(req.body.tasks) ? req.body.tasks : [];
    const lectures = Array.isArray(req.body.lectures) ? req.body.lectures : [];
    const modules = Array.isArray(req.body.modules) ? req.body.modules : [];
    const emails = Array.isArray(req.body.emails) ? req.body.emails : [];

    const compactLectures = lectures.map((l: Record<string, unknown>) => ({
      id: l.id,
      courseCode: l.courseCode,
      moduleTopic: l.moduleTopic,
      title: l.title,
      lectureDate: l.lectureDate,
      keywords: l.keywords,
      summary: String(l.plainEnglishSummary || '').slice(0, 500),
      actionItems: l.actionItems,
    }));

    const compactModules = modules.map((m: Record<string, unknown>) => ({
      id: m.id,
      courseCode: m.courseCode,
      moduleTopic: m.moduleTopic,
      title: m.title,
      keywords: m.keywords,
      overview: String(m.overview || '').slice(0, 500),
      learningObjectives: m.learningObjectives,
    }));

    const compactEmails = emails.slice(0, 12).map((e: Record<string, unknown>) => ({
      id: e.id,
      subject: e.subject,
      from: e.from,
      date: e.date,
      excerpt: String(e.bodyText || e.snippet || '').slice(0, 900),
    }));

    const progressSchema = {
      type: Type.OBJECT,
      properties: {
        overallStatusSummary: {
          type: Type.STRING,
          description: 'Encouraging 2-3 sentence diagnosis of overall academic progress and biggest catch-up priorities.',
        },
        courseProgress: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              courseCode: { type: Type.STRING },
              courseTitle: { type: Type.STRING },
              statusLabel: {
                type: Type.STRING,
                enum: ['On Track', 'Catching Up', 'Needs Focus'],
              },
              completedCount: { type: Type.INTEGER },
              openCount: { type: Type.INTEGER },
              behindAreas: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'courseCode',
              'courseTitle',
              'statusLabel',
              'completedCount',
              'openCount',
              'behindAreas',
            ],
          },
        },
        prioritizedTopics: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              priorityRank: { type: Type.INTEGER },
              urgency: { type: Type.STRING, enum: ['Critical', 'High', 'Medium'] },
              courseCode: { type: Type.STRING },
              topic: { type: Type.STRING },
              whyBehind: { type: Type.STRING },
              recommendedAction: { type: Type.STRING },
              estimatedMinutes: { type: Type.INTEGER },
              linkedMaterials: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    kind: {
                      type: Type.STRING,
                      enum: ['lecture', 'module', 'task', 'email'],
                    },
                    targetId: {
                      type: Type.STRING,
                      description: 'Exact id of the matching lecture, module, task, or email from the input.',
                    },
                    label: { type: Type.STRING },
                  },
                  required: ['kind', 'targetId', 'label'],
                },
              },
            },
            required: [
              'priorityRank',
              'urgency',
              'courseCode',
              'topic',
              'whyBehind',
              'recommendedAction',
              'estimatedMinutes',
              'linkedMaterials',
            ],
          },
        },
      },
      required: ['overallStatusSummary', 'courseProgress', 'prioritizedTopics'],
    };

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Today's date: ${new Date().toISOString().slice(0, 10)}\n\nProgram Syllabus Reference:\n${HEART_AMBER_CURRICULUM_CONTEXT}\n\nCourses:\n${JSON.stringify(courses)}\n\nTasks:\n${JSON.stringify(tasks)}\n\nUploaded Zoom Lectures:\n${JSON.stringify(compactLectures)}\n\nUploaded Module Files:\n${JSON.stringify(compactModules)}\n\nSynced Course Emails:\n${JSON.stringify(compactEmails)}`,
      config: {
        systemInstruction:
          'You are an academic progress advisor for a HEART/NSTA Trust · Amber Academy AI Associate Degree student in Jamaica. Cross-analyze their courses, open/completed tasks, uploaded Zoom lectures, uploaded module files, recent lecturer emails, and their 52-week curriculum & Week 17–18 revision schedule. Identify exact topics where the student is behind or missing prerequisite understanding, rank them from most urgent (#1) to least urgent, and attach exact linkedMaterials (using the real id values from lectures, modules, tasks, or emails) so the student can click directly into the right study material.',
        responseMimeType: 'application/json',
        responseSchema: progressSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    res.json({
      overallStatusSummary: parsed.overallStatusSummary || 'Progress analysis complete.',
      analyzedEmailCount: compactEmails.length,
      courseProgress: Array.isArray(parsed.courseProgress) ? parsed.courseProgress : [],
      prioritizedTopics: Array.isArray(parsed.prioritizedTopics) ? parsed.prioritizedTopics : [],
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Unified Course Material Chatbot (Processes ALL lecture transcripts, module files & emails)
app.post('/api/tutor/chat', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const question = String(req.body.question || '').trim();
    const courseFilter = String(req.body.courseFilter || 'ALL').trim();
    const requestedModel = String(req.body.model || 'gemini-4-hydrogen').trim();
    const customSystemInstruction = String(req.body.systemInstruction || '').trim().slice(0, 2000);
    const useWebSearch = Boolean(req.body.useWebSearch);
    const history = Array.isArray(req.body.history) ? req.body.history : [];
    const lectures = Array.isArray(req.body.lectures) ? req.body.lectures : [];
    const modules = Array.isArray(req.body.modules) ? req.body.modules : [];
    const emails = Array.isArray(req.body.emails) ? req.body.emails : [];
    const smartNotes = Array.isArray(req.body.smartNotes) ? req.body.smartNotes : [];

    if (!question) {
      res.status(400).json({ error: 'Please enter a question about your course materials.' });
      return;
    }

    const ALLOWED_FREE_CHAT_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
    const chosenModel = useWebSearch
      ? 'gemini-4-hydrogen'
      : ALLOWED_FREE_CHAT_MODELS.has(requestedModel)
        ? requestedModel
        : 'gemini-4-hydrogen';

    const roleDirective = customSystemInstruction
      ? `Active Chatbot Persona / Role Instruction: ${customSystemInstruction}\n\n`
      : '';

    // Google Search Grounding mode (uses gemini-4-hydrogen + { googleSearch: {} } with multi-turn contents)
    if (useWebSearch) {
      const priorTurns = history
        .slice(-12, -1)
        .filter(
          (m: { role?: string; text?: string }) =>
            m && typeof m.text === 'string' && m.text.trim().length > 0,
        )
        .map((m: { role: string; text: string }) => ({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.text.slice(0, 4000) }],
        }));

      const courseHint =
        courseFilter && courseFilter !== 'ALL' ? ` (Course Focus: ${courseFilter})` : '';

      const response = await generateContentResilient({
        model: 'gemini-4-hydrogen',
        contents: [
          ...priorTurns,
          { role: 'user', parts: [{ text: `${question}${courseHint}` }] },
        ],
        config: {
          systemInstruction: `${roleDirective}You are StudyTrack AI's live web-grounded study assistant. Use Google Search to verify up-to-date facts, libraries, documentation, research papers, or current events. Provide clear, accurate, beginner-friendly explanations with step-by-step clarity.${LATEX_GUIDANCE}`,
          tools: [{ googleSearch: {} }],
        },
      });

      const rawChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUris = new Set<string>();
      const webSources: Array<{ uri: string; title: string }> = [];
      for (const chunk of rawChunks) {
        const uri = chunk?.web?.uri;
        if (uri && !seenUris.has(uri)) {
          seenUris.add(uri);
          webSources.push({
            uri,
            title: String(chunk.web?.title || new URL(uri).hostname).slice(0, 140),
          });
        }
      }

      res.json({
        answer:
          (response.text || '').trim() ||
          'I could not generate a search-grounded answer right now. Please try rephrasing.',
        citations: [],
        webSources,
        modelUsed: 'gemini-4-hydrogen (Google Search)',
      });
      return;
    }

    const filterFn = (courseCode: unknown) =>
      courseFilter === 'ALL' || String(courseCode || '').toUpperCase() === courseFilter.toUpperCase();

    const noteDocs = smartNotes
      .filter((n: Record<string, unknown>) => filterFn(n.courseCode))
      .slice(0, 12)
      .map((n: Record<string, unknown>) => ({
        kind: 'note',
        id: String(n.id || ''),
        courseCode: String(n.courseCode || ''),
        title: String(n.title || ''),
        cardType: String(n.cardType || 'note'),
        codeLanguage: String(n.codeLanguage || ''),
        content: String(n.content || '').slice(0, 1800),
      }));

    const lectureDocs = lectures.filter((l: Record<string, unknown>) => filterFn(l.courseCode)).map((l: Record<string, unknown>) => ({
      kind: 'lecture',
      id: String(l.id || ''),
      courseCode: String(l.courseCode || ''),
      moduleTopic: String(l.moduleTopic || ''),
      title: String(l.title || ''),
      keywords: Array.isArray(l.keywords) ? l.keywords : [],
      content: `${l.plainEnglishSummary || ''}\nConcepts: ${JSON.stringify(l.keyConcepts || [])}\nTranscript Excerpt: ${String(l.rawExcerpt || '').slice(0, 3500)}`,
    }));

    const moduleDocs = modules.filter((m: Record<string, unknown>) => filterFn(m.courseCode)).map((m: Record<string, unknown>) => ({
      kind: 'module',
      id: String(m.id || ''),
      courseCode: String(m.courseCode || ''),
      moduleTopic: String(m.moduleTopic || ''),
      title: String(m.title || ''),
      keywords: Array.isArray(m.keywords) ? m.keywords : [],
      content: `${m.overview || ''}\nObjectives: ${JSON.stringify(m.learningObjectives || [])}\nTopics: ${JSON.stringify(m.topicBreakdowns || [])}\nNotes: ${String(m.extractedTextPreview || '').slice(0, 3500)}`,
    }));

    const emailDocs = emails.slice(0, 8).map((e: Record<string, unknown>) => ({
      kind: 'email',
      id: String(e.id || ''),
      courseCode: 'Email',
      title: String(e.subject || ''),
      content: `From: ${e.from || ''}\n${String(e.bodyText || e.snippet || '').slice(0, 1200)}`,
    }));

    const historyText = history
      .slice(-10)
      .map((m: { role: string; text: string }) => `${m.role === 'user' ? 'Student' : 'Chatbot'}: ${m.text}`)
      .join('\n');

    const chatSchema = {
      type: Type.OBJECT,
      properties: {
        answer: {
          type: Type.STRING,
          description: 'Clear, thorough, beginner-friendly answer grounded in the provided lecture transcripts, module files, and emails. Include short code or step-by-step math explanations when relevant.',
        },
        citations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              kind: { type: Type.STRING, enum: ['lecture', 'module', 'email'] },
              id: { type: Type.STRING },
              title: { type: Type.STRING },
              courseCode: { type: Type.STRING },
            },
            required: ['kind', 'id', 'title', 'courseCode'],
          },
          description: 'Exact sources from the provided materials used to answer the student question.',
        },
      },
      required: ['answer', 'citations'],
    };

    const response = await generateContentResilient({
      model: chosenModel,
      contents: `Course Focus: ${courseFilter}\n\nCurriculum Outline:\n${HEART_AMBER_CURRICULUM_CONTEXT}\n\nUploaded Zoom Lecture Transcripts & Summaries:\n${JSON.stringify(lectureDocs)}\n\nUploaded Module Files & Breakdowns:\n${JSON.stringify(moduleDocs)}\n\nSaved Smart Notebook Cards:\n${JSON.stringify(noteDocs)}\n\nRecent Course Emails:\n${JSON.stringify(emailDocs)}\n\nConversation History:\n${historyText}\n\nStudent Question: ${question}`,
      config: {
        systemInstruction:
          `${roleDirective}You are the student’s personal AI Associate Degree Study Chatbot for HEART/NSTA Amber Academy in Jamaica. Answer questions accurately using their uploaded Zoom lecture transcripts, module files, and lecturer emails whenever relevant. If a concept is from their official syllabus but not uploaded yet, explain it clearly from AI fundamentals and mention which file/module they can upload next. Always populate citations using the exact id, kind, title, and courseCode of the materials you referenced.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: chatSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    res.json({
      answer: parsed.answer || 'I could not generate an answer right now. Please try rephrasing.',
      citations: Array.isArray(parsed.citations) ? parsed.citations : [],
      webSources: [],
      modelUsed: chosenModel,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Helper to compact course materials for Socratic Mastery Coach & Quiz Generator
function buildCompactStudyContext(
  lectures: Array<Record<string, unknown>>,
  modules: Array<Record<string, unknown>>,
  emails: Array<Record<string, unknown>>,
  courseFilter: string,
  targetMaterialId?: string,
) {
  const filterCourse = (courseCode: unknown) =>
    courseFilter === 'ALL' || String(courseCode || '').toUpperCase() === courseFilter.toUpperCase();

  const filterTarget = (id: unknown) => !targetMaterialId || String(id || '') === targetMaterialId;

  const lectureDocs = lectures
    .filter((l) => (targetMaterialId ? filterTarget(l.id) : filterCourse(l.courseCode)))
    .map((l) => ({
      kind: 'lecture',
      id: String(l.id || ''),
      courseCode: String(l.courseCode || ''),
      moduleTopic: String(l.moduleTopic || ''),
      title: String(l.title || ''),
      keywords: Array.isArray(l.keywords) ? l.keywords : [],
      content: `${l.plainEnglishSummary || ''}\nConcepts: ${JSON.stringify(l.keyConcepts || [])}\nCheck Questions: ${JSON.stringify(l.checkQuestions || [])}\nTranscript Excerpt: ${String(l.rawExcerpt || '').slice(0, 3500)}`,
    }));

  const moduleDocs = modules
    .filter((m) => (targetMaterialId ? filterTarget(m.id) : filterCourse(m.courseCode)))
    .map((m) => ({
      kind: 'module',
      id: String(m.id || ''),
      courseCode: String(m.courseCode || ''),
      moduleTopic: String(m.moduleTopic || ''),
      title: String(m.title || ''),
      keywords: Array.isArray(m.keywords) ? m.keywords : [],
      content: `${m.overview || ''}\nObjectives: ${JSON.stringify(m.learningObjectives || [])}\nTopics: ${JSON.stringify(m.topicBreakdowns || [])}\nNotes: ${String(m.extractedTextPreview || '').slice(0, 3500)}`,
    }));

  const emailDocs = targetMaterialId
    ? []
    : emails.slice(0, 6).map((e) => ({
        kind: 'email',
        id: String(e.id || ''),
        courseCode: 'Email',
        title: String(e.subject || ''),
        content: String(e.bodyText || e.snippet || '').slice(0, 1000),
      }));

  return { lectureDocs, moduleDocs, emailDocs };
}

// Brisk-Style Socratic Mastery Chatbot (asks check questions, hints if wrong, loops until mastered)
app.post('/api/tutor/socratic', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const action = req.body.action === 'start' || req.body.action === 'hint' ? req.body.action : 'respond';
    const studentInput = String(req.body.studentInput || '').trim();
    const topicFocus = String(req.body.topicFocus || '').trim();
    const courseFilter = String(req.body.courseFilter || 'ALL').trim();
    const targetMaterialId = String(req.body.targetMaterialId || '').trim();
    const masteredConcepts = Array.isArray(req.body.masteredConcepts) ? req.body.masteredConcepts : [];
    const history = Array.isArray(req.body.history) ? req.body.history : [];
    const lectures = Array.isArray(req.body.lectures) ? req.body.lectures : [];
    const modules = Array.isArray(req.body.modules) ? req.body.modules : [];
    const emails = Array.isArray(req.body.emails) ? req.body.emails : [];

    if (action === 'respond' && !studentInput) {
      res.status(400).json({ error: 'Please type your answer so your coach can check it.' });
      return;
    }

    const { lectureDocs, moduleDocs, emailDocs } = buildCompactStudyContext(
      lectures,
      modules,
      emails,
      courseFilter,
      targetMaterialId || undefined,
    );

    const historyText = history
      .slice(-10)
      .map(
        (m: { role: string; text: string; conceptFocus?: string }) =>
          `${m.role === 'user' ? 'Student' : 'Mastery Coach'}${m.conceptFocus ? ` [${m.conceptFocus}]` : ''}: ${m.text}`,
      )
      .join('\n');

    const socraticSchema = {
      type: Type.OBJECT,
      properties: {
        evaluationStatus: {
          type: Type.STRING,
          enum: ['question', 'retry', 'mastered'],
          description:
            'Use "question" when starting a new session; "retry" if the student answer was wrong, incomplete, vague, or asked for a hint (do NOT advance yet—guide and ask back!); "mastered" ONLY when the student genuinely demonstrated understanding of the current concept.',
        },
        conceptFocus: {
          type: Type.STRING,
          description: 'Short 2-5 word name of the concept being checked right now.',
        },
        masteredConcept: {
          type: Type.STRING,
          description:
            'If evaluationStatus is "mastered", set this to the exact short concept name the student just mastered; otherwise empty string "".',
        },
        hintText: {
          type: Type.STRING,
          description:
            'Optional concise scaffolding hint or everyday analogy when evaluationStatus is "retry". Empty string if mastered or initial question.',
        },
        reply: {
          type: Type.STRING,
          description:
            'Warm, clear coach message ending with ONE clear question for the student to answer. When "retry", explain what was off or missing, give a clear clue/analogy without giving away the whole answer, and ask them back. When "mastered", briefly confirm why their answer was right, then ask the next check question on a new concept.',
        },
        citations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              kind: { type: Type.STRING, enum: ['lecture', 'module', 'email'] },
              id: { type: Type.STRING },
              title: { type: Type.STRING },
              courseCode: { type: Type.STRING },
            },
            required: ['kind', 'id', 'title', 'courseCode'],
          },
        },
      },
      required: ['evaluationStatus', 'conceptFocus', 'masteredConcept', 'hintText', 'reply', 'citations'],
    };

    const actionPrompt =
      action === 'start'
        ? `Start a new Mastery Coach session${topicFocus ? ` focused on: "${topicFocus}"` : ''}. Briefly introduce the first key concept in 1-2 sentences, then ask ONE clear diagnostic check question to test if the student understands it.`
        : action === 'hint'
          ? `The student asked for a hint on the current question. Give a helpful, concrete hint with an everyday analogy or small example (without just giving away the exact answer) and ask them back to try answering.`
          : `Student's latest answer: "${studentInput}". Evaluate whether it accurately explains/answers the current question. If wrong, incomplete, or "I don't know", set evaluationStatus="retry", help them understand what they missed with a hint, and ask them back (or ask a slightly simpler stepping-stone question) until they get it right. Only set evaluationStatus="mastered" when they truly got it right, then immediately ask a check question on the next concept.`;

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Course Scope: ${courseFilter}\nAlready Mastered Concepts: ${JSON.stringify(masteredConcepts)}\n\nOfficial Curriculum Context:\n${HEART_AMBER_CURRICULUM_CONTEXT}\n\nUploaded Zoom Lectures:\n${JSON.stringify(lectureDocs)}\n\nUploaded Module Files:\n${JSON.stringify(moduleDocs)}\n\nRecent Emails:\n${JSON.stringify(emailDocs)}\n\nConversation So Far:\n${historyText || '(New session)'}\n\nInstruction:\n${actionPrompt}`,
      config: {
        systemInstruction:
          `You are an encouraging Brisk-style Socratic Mastery Coach for a HEART/NSTA Amber Academy AI Associate Degree student in Jamaica. Your job is to ensure the student truly learns concepts by asking check-for-understanding questions one at a time. CRITICAL RULES: (1) Never accept a wrong, vague, or "I don't know" answer as mastered. (2) If the student gets it wrong or partially right, set evaluationStatus="retry", gently clarify the misconception with a plain-English hint/analogy, and ask them back until they get it right. (3) Only set evaluationStatus="mastered" when their explanation/answer is genuinely correct, affirm why, and immediately ask a check question on the next unmastered concept from their materials or official curriculum topics. (4) Keep replies concise, supportive, and cite uploaded lectures/modules whenever used.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: socraticSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    res.json({
      evaluationStatus: parsed.evaluationStatus || (action === 'start' ? 'question' : 'retry'),
      conceptFocus: parsed.conceptFocus || topicFocus || 'Course Concept',
      masteredConcept: parsed.evaluationStatus === 'mastered' ? String(parsed.masteredConcept || '') : '',
      hintText: parsed.hintText || '',
      reply: parsed.reply || 'Let us check your understanding: can you explain this concept in your own words?',
      citations: Array.isArray(parsed.citations) ? parsed.citations : [],
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Generate Interactive Quiz (Multiple Choice + Short Answer) from Uploaded Study Materials
app.post('/api/quiz/generate', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const courseFilter = String(req.body.courseFilter || 'ALL').trim();
    const targetMaterialId = String(req.body.targetMaterialId || '').trim();
    const topicFocus = String(req.body.topicFocus || '').trim();
    const difficulty =
      req.body.difficulty === 'Review' || req.body.difficulty === 'Challenge'
        ? req.body.difficulty
        : 'Standard';
    const questionCount = Math.max(3, Math.min(10, Math.round(Number(req.body.questionCount) || 5)));

    const lectures = Array.isArray(req.body.lectures) ? req.body.lectures : [];
    const modules = Array.isArray(req.body.modules) ? req.body.modules : [];
    const emails = Array.isArray(req.body.emails) ? req.body.emails : [];

    const { lectureDocs, moduleDocs } = buildCompactStudyContext(
      lectures,
      modules,
      emails,
      courseFilter,
      targetMaterialId || undefined,
    );

    const quizSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        courseCode: { type: Type.STRING },
        topicFocus: { type: Type.STRING },
        questions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              type: { type: Type.STRING, enum: ['mcq', 'short'] },
              prompt: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Exactly 4 distinct choices for "mcq" questions; empty array [] for "short" questions.',
              },
              correctOptionIndex: {
                type: Type.INTEGER,
                description: '0-based index (0 to 3) of the right option for "mcq" questions; 0 for "short" questions.',
              },
              modelAnswer: {
                type: Type.STRING,
                description: 'Clear ideal answer in plain English (used to grade short answers and show review).',
              },
              explanation: {
                type: Type.STRING,
                description: 'Helpful 1-2 sentence explanation of why the answer is right and common pitfalls.',
              },
              conceptFocus: { type: Type.STRING },
              courseCode: { type: Type.STRING },
              sourceTitle: { type: Type.STRING },
            },
            required: [
              'id',
              'type',
              'prompt',
              'options',
              'correctOptionIndex',
              'modelAnswer',
              'explanation',
              'conceptFocus',
              'courseCode',
              'sourceTitle',
            ],
          },
        },
      },
      required: ['title', 'courseCode', 'topicFocus', 'questions'],
    };

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Requested Course: ${courseFilter}\nRequested Topic Focus: ${topicFocus || 'Key concepts from the materials'}\nDifficulty: ${difficulty}\nTarget Question Count: ${questionCount}\n\nOfficial Curriculum Context:\n${HEART_AMBER_CURRICULUM_CONTEXT}\n\nUploaded Zoom Lectures:\n${JSON.stringify(lectureDocs)}\n\nUploaded Module Files:\n${JSON.stringify(moduleDocs)}`,
      config: {
        systemInstruction: `You are a HEART/NSTA Amber Academy AI Associate Degree instructor creating a practical, interactive study quiz. Generate exactly ${questionCount} questions grounded in the provided Zoom lectures and module guides (or aligned to the requested course/topic from the official curriculum if no files match yet). Mix ~70% "mcq" (multiple choice with exactly 4 distinct options and a valid correctOptionIndex 0..3) and ~30% "short" (explain-in-your-own-words questions). Adjust depth for difficulty="${difficulty}" ("Review" = approachable foundational checks; "Standard" = Associate exam readiness; "Challenge" = applied code/math/debugging scenarios). Give every question a unique id like "q1", "q2", etc.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: quizSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    const questions = Array.isArray(parsed.questions)
      ? parsed.questions.slice(0, 10).map((q: Record<string, unknown>, idx: number) => {
          const isMcq = q.type !== 'short';
          const rawOpts = Array.isArray(q.options) ? q.options.map(String).slice(0, 4) : [];
          return {
            id: String(q.id || `q${idx + 1}`),
            type: isMcq && rawOpts.length >= 2 ? 'mcq' : 'short',
            prompt: String(q.prompt || ''),
            ...(isMcq && rawOpts.length >= 2
              ? {
                  options: rawOpts,
                  correctOptionIndex: Math.max(
                    0,
                    Math.min(rawOpts.length - 1, Number(q.correctOptionIndex) || 0),
                  ),
                }
              : {}),
            modelAnswer: String(q.modelAnswer || ''),
            explanation: String(q.explanation || ''),
            conceptFocus: String(q.conceptFocus || topicFocus || 'Core Concept'),
            courseCode: String(q.courseCode || (courseFilter === 'ALL' ? 'AIL1001' : courseFilter)),
            sourceTitle: String(q.sourceTitle || 'Course Materials'),
          };
        })
      : [];

    res.json({
      title: String(parsed.title || `${courseFilter === 'ALL' ? 'AI Associate' : courseFilter} Practice Quiz`),
      courseCode: String(parsed.courseCode || courseFilter),
      topicFocus: String(parsed.topicFocus || topicFocus || 'Course Review'),
      difficulty,
      questions,
      answers: [],
      score: 0,
      totalQuestions: questions.length || 1,
      completed: false,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Grade Interactive Quiz Short-Answer Response with Constructive Retry Hint
app.post('/api/quiz/grade-short', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const questionPrompt = String(req.body.questionPrompt || '').trim();
    const modelAnswer = String(req.body.modelAnswer || '').trim();
    const conceptFocus = String(req.body.conceptFocus || '').trim();
    const courseCode = String(req.body.courseCode || 'AIL1001').trim();
    const studentAnswer = String(req.body.studentAnswer || '').trim();
    const attemptNumber = Math.max(1, Number(req.body.attemptNumber || 1));

    if (!studentAnswer) {
      res.status(400).json({ error: 'Please write a short answer before checking.' });
      return;
    }

    const gradeSchema = {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          enum: ['correct', 'partial', 'incorrect'],
        },
        feedback: {
          type: Type.STRING,
          description:
            'Encouraging 2-3 sentence evaluation. If incorrect or partial, explain what is missing and give a helpful hint so the student can retry or learn the concept.',
        },
      },
      required: ['status', 'feedback'],
    };

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Course: ${courseCode}\nConcept: ${conceptFocus}\nAttempt #: ${attemptNumber}\nQuestion: ${questionPrompt}\nReference Answer: ${modelAnswer}\nStudent's Answer: ${studentAnswer}`,
      config: {
        systemInstruction:
          `You are grading a short-answer quiz response from an AI Associate Degree student. Grade based on conceptual accuracy rather than exact wording (accept valid LaTeX or plain-text mathematical equivalents). Use "correct" when they clearly understand the core idea, "partial" when they got part of it right but missed an important detail, and "incorrect" when the reasoning is wrong or too vague. Provide helpful, encouraging feedback with a concrete hint if partial or incorrect.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: gradeSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    const status =
      parsed.status === 'correct' || parsed.status === 'partial' ? parsed.status : 'incorrect';
    res.json({
      status,
      isCorrect: status === 'correct',
      feedback: String(parsed.feedback || 'Keep going—review the key idea and give it another try!'),
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Single-Item Study Tutor Q&A grounded in module or lecture context
app.post('/api/tutor/ask', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const { question, contextTitle, contextContent, courseCode, history } = req.body;
    if (!question || typeof question !== 'string') {
      res.status(400).json({ error: 'Please type a question for your study tutor.' });
      return;
    }

    const historyText = Array.isArray(history)
      ? history
          .slice(-6)
          .map((m: { role: string; text: string }) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.text}`)
          .join('\n')
      : '';

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Course: ${courseCode || 'AI Associate Degree'}\nStudy Material: ${contextTitle || 'General Coursework'}\n\nReference Material:\n${String(contextContent || '').slice(0, 30000)}\n\nRecent Conversation:\n${historyText}\n\nStudent's Question: ${question}`,
      config: {
        systemInstruction:
          `You are a patient, supportive AI Associate Degree study tutor. Explain concepts clearly in plain language, step by step, using short concrete analogies or simple Python/math examples. Never make the student feel bad for being behind. Keep answers focused, well-structured, and easy to digest in 2-3 minutes.${LATEX_GUIDANCE}`,
      },
    });

    res.json({ answer: response.text ?? 'Sorry, I could not generate an explanation. Please try again.' });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Generate Realistic Catch-Up Sprint Plan
app.post('/api/catchup/plan', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const hoursAvailable = Math.max(0.5, Math.min(12, Number(req.body.hoursAvailable || 3)));
    const focusNote = String(req.body.focusNote || '').trim();
    const tasks = Array.isArray(req.body.tasks) ? req.body.tasks : [];
    const openTasks = tasks.filter((t: { status: string }) => t.status !== 'Completed');

    if (openTasks.length === 0) {
      res.status(400).json({ error: 'You have no open catch-up items right now! Add classwork or sync Gmail first.' });
      return;
    }

    const sprintSchema = {
      type: Type.OBJECT,
      properties: {
        focusMessage: { type: Type.STRING },
        steps: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              order: { type: Type.INTEGER },
              taskId: { type: Type.STRING },
              title: { type: Type.STRING },
              courseCode: { type: Type.STRING },
              durationMinutes: { type: Type.INTEGER },
              reason: { type: Type.STRING },
              strategyTip: { type: Type.STRING },
            },
            required: ['order', 'title', 'courseCode', 'durationMinutes', 'reason', 'strategyTip'],
          },
        },
      },
      required: ['focusMessage', 'steps'],
    };

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Student available study time today: ${hoursAvailable} hours (${Math.round(hoursAvailable * 60)} minutes).\nStudent note: ${focusNote || 'Feeling behind, need the highest-impact steps first.'}\n\nOpen Classwork Items:\n${JSON.stringify(openTasks, null, 2)}`,
      config: {
        systemInstruction:
          'You are an academic catch-up coach for a Jamaican AI Associate Degree student who has fallen behind. Pick the most urgent, high-impact tasks that fit realistically inside their available study minutes (leave short 5-10 min mental breathing room; never overload). Include exact taskId values from the input list when referencing a task, plus a practical micro-strategy tip for each step.',
        responseMimeType: 'application/json',
        responseSchema: sprintSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    res.json({
      hoursAvailable,
      focusMessage: parsed.focusMessage || 'Take it one focused block at a time.',
      steps: Array.isArray(parsed.steps)
        ? parsed.steps.map((s: Record<string, unknown>, idx: number) => ({
            ...s,
            order: typeof s.order === 'number' ? s.order : idx + 1,
            completed: false,
          }))
        : [],
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

function decodeBase64Url(data: string): string {
  const norm = data.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(norm, 'base64').toString('utf8');
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}

function extractGmailBody(payload?: GmailPart): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  if (payload.parts && Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        return decodeBase64Url(part.body.data);
      }
    }
    for (const part of payload.parts) {
      const nested = extractGmailBody(part);
      if (nested) return nested;
    }
  }
  if (payload.mimeType === 'text/html' && payload.body?.data) {
    return stripHtml(decodeBase64Url(payload.body.data));
  }
  if (payload.body?.data) {
    return stripHtml(decodeBase64Url(payload.body.data));
  }
  return '';
}

// Gmail Messages Endpoint (uses client-side Bearer token)
app.get('/api/gmail/messages', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Gmail authorization token. Please sign in with Google.' });
      return;
    }

    const q = String(req.query.q || '').trim();
    const listUrl = new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages');
    listUrl.searchParams.set('maxResults', '12');
    if (q) {
      listUrl.searchParams.set('q', q);
    }

    const listResp = await fetch(listUrl.toString(), {
      headers: { Authorization: authHeader },
    });

    if (listResp.status === 401 || listResp.status === 403) {
      res.status(listResp.status).json({
        error: 'Gmail session expired or permission needed. Please sign in with Google again.',
      });
      return;
    }

    if (!listResp.ok) {
      const errBody = await listResp.text();
      res.status(listResp.status).json({ error: `Gmail API error: ${errBody}` });
      return;
    }

    const listData = (await listResp.json()) as { messages?: Array<{ id: string; threadId: string }> };
    const refs = listData.messages || [];

    const detailed = await Promise.all(
      refs.slice(0, 12).map(async (ref) => {
        const msgResp = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${ref.id}?format=full`,
          { headers: { Authorization: authHeader } },
        );
        if (!msgResp.ok) return null;
        const msg = (await msgResp.json()) as {
          id: string;
          threadId: string;
          snippet?: string;
          payload?: GmailPart & { headers?: Array<{ name: string; value: string }> };
        };
        const headers = msg.payload?.headers || [];
        const getHeader = (name: string) =>
          headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
        const bodyText = extractGmailBody(msg.payload) || msg.snippet || '';
        return {
          id: msg.id,
          threadId: msg.threadId,
          subject: getHeader('Subject') || '(No Subject)',
          from: getHeader('From') || 'Unknown Sender',
          date: getHeader('Date') || '',
          snippet: msg.snippet || '',
          bodyText: bodyText.slice(0, 8000),
        };
      }),
    );

    res.json({ messages: detailed.filter(Boolean) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch Gmail messages' });
  }
});

// Extract Classwork, Deadlines & Zoom Links from Email or Pasted Announcement
app.post('/api/gmail/extract', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const { subject, from, date, bodyText, courses } = req.body;
    if (!bodyText || typeof bodyText !== 'string') {
      res.status(400).json({ error: 'Email content is required to extract classwork.' });
      return;
    }

    const courseCodes = Array.isArray(courses) && courses.length > 0
      ? courses.map((c: { code: string; title: string }) => `${c.code} (${c.title})`).join(', ')
      : 'AIL1001, AIL1002, AIL1003, STAT101, AIL1004, ETH101, AGD101, DSA101';

    const extractSchema = {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        urgency: { type: Type.STRING, enum: ['High', 'Medium', 'Low'] },
        zoomLinks: { type: Type.ARRAY, items: { type: Type.STRING } },
        actionItems: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              type: {
                type: Type.STRING,
                enum: ['Assignment', 'Lab', 'Quiz', 'Module Reading', 'Lecture Catch-Up', 'Project'],
              },
              courseCode: { type: Type.STRING },
              dueDate: {
                type: Type.STRING,
                description: 'YYYY-MM-DD if known or inferred, otherwise TBD',
              },
              estimatedMinutes: { type: Type.INTEGER },
              notes: { type: Type.STRING },
            },
            required: ['title', 'type', 'courseCode', 'dueDate', 'estimatedMinutes', 'notes'],
          },
        },
      },
      required: ['summary', 'urgency', 'zoomLinks', 'actionItems'],
    };

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Known courses: ${courseCodes}\nEmail From: ${from || 'Lecturer'}\nDate: ${date || 'Recent'}\nSubject: ${subject || 'Class Update'}\n\nBody:\n${bodyText.slice(0, 15000)}`,
      config: {
        systemInstruction:
          'Extract classwork tasks, quizzes, readings, Zoom recording/meeting links, and deadlines from this student email or class announcement. Keep summaries concise and calming.',
        responseMimeType: 'application/json',
        responseSchema: extractSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    res.json({
      summary: parsed.summary || '',
      urgency: parsed.urgency || 'Medium',
      zoomLinks: Array.isArray(parsed.zoomLinks) ? parsed.zoomLinks : [],
      actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems : [],
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Google Calendar Endpoints (uses client-side Bearer token)
app.get('/api/calendar/events', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Google Calendar authorization token. Please sign in with Google.' });
      return;
    }

    const timeMin = String(req.query.timeMin || new Date().toISOString());
    const timeMax = String(
      req.query.timeMax || new Date(Date.now() + 35 * 24 * 60 * 60 * 1000).toISOString(),
    );
    const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
    url.searchParams.set('singleEvents', 'true');
    url.searchParams.set('orderBy', 'startTime');
    url.searchParams.set('maxResults', '100');
    url.searchParams.set('timeMin', timeMin);
    url.searchParams.set('timeMax', timeMax);

    const resp = await fetch(url.toString(), {
      headers: { Authorization: authHeader },
    });

    if (resp.status === 401 || resp.status === 403) {
      res.status(resp.status).json({
        error: 'Google Calendar authorization expired or missing. Please re-authorize Google Workspace.',
      });
      return;
    }

    if (!resp.ok) {
      const errBody = await resp.text();
      res.status(resp.status).json({ error: `Google Calendar error: ${errBody}` });
      return;
    }

    const data = (await resp.json()) as {
      items?: Array<{
        id: string;
        summary?: string;
        description?: string;
        location?: string;
        htmlLink?: string;
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
      }>;
    };

    const events = (data.items || []).map((ev) => ({
      id: ev.id,
      summary: ev.summary || '(Untitled Event)',
      description: ev.description || '',
      location: ev.location || '',
      htmlLink: ev.htmlLink || '',
      start: ev.start?.dateTime || ev.start?.date || '',
      end: ev.end?.dateTime || ev.end?.date || '',
      isAllDay: Boolean(ev.start?.date && !ev.start?.dateTime),
    }));

    res.json({ events });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch Calendar events.' });
  }
});

app.post('/api/calendar/events', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Google Calendar authorization token.' });
      return;
    }

    const rawEvents = Array.isArray(req.body.events)
      ? req.body.events
      : req.body.summary
        ? [req.body]
        : [];

    if (rawEvents.length === 0) {
      res.status(400).json({ error: 'At least one calendar event payload is required.' });
      return;
    }

    const created: Array<Record<string, unknown>> = [];

    for (const item of rawEvents.slice(0, 20)) {
      const summary = String(item.summary || '').trim();
      const description = String(item.description || '').trim();
      const location = String(item.location || '').trim();
      const startTime = String(item.startDateTime || '').trim();
      const endTime = String(item.endDateTime || '').trim();
      const dateOnly = String(item.date || '').trim();

      if (!summary) continue;

      const bodyPayload: Record<string, unknown> = {
        summary,
        description,
        ...(location ? { location } : {}),
      };

      const wantsDayBefore = item.reminderDayBefore !== false;
      const customMinutes = Array.isArray(item.reminderMinutes)
        ? (item.reminderMinutes as unknown[])
            .map((m) => Number(m))
            .filter((m) => Number.isFinite(m) && m >= 0 && m <= 40320)
        : null;

      if (customMinutes && customMinutes.length > 0) {
        bodyPayload.reminders = {
          useDefault: false,
          overrides: customMinutes.slice(0, 5).flatMap((minutes) => [
            { method: 'popup', minutes },
          ]),
        };
      } else if (wantsDayBefore) {
        bodyPayload.reminders = {
          useDefault: false,
          overrides: [
            { method: 'popup', minutes: 1440 },
            { method: 'email', minutes: 1440 },
            { method: 'popup', minutes: 60 },
          ],
        };
      }

      if (startTime && endTime) {
        bodyPayload.start = { dateTime: startTime, timeZone: 'America/Jamaica' };
        bodyPayload.end = { dateTime: endTime, timeZone: 'America/Jamaica' };
      } else if (dateOnly) {
        bodyPayload.start = { date: dateOnly };
        bodyPayload.end = { date: dateOnly };
      } else {
        continue;
      }

      const resp = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(bodyPayload),
      });

      if (resp.status === 401 || resp.status === 403) {
        res.status(resp.status).json({
          error: 'Google Calendar write permission needed. Please re-authorize Google Workspace.',
        });
        return;
      }

      if (!resp.ok) {
        const errText = await resp.text();
        res.status(resp.status).json({ error: `Could not create calendar event: ${errText}` });
        return;
      }

      const ev = (await resp.json()) as {
        id: string;
        summary?: string;
        htmlLink?: string;
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
      };
      created.push({
        id: ev.id,
        summary: ev.summary || summary,
        htmlLink: ev.htmlLink || '',
        start: ev.start?.dateTime || ev.start?.date || '',
        end: ev.end?.dateTime || ev.end?.date || '',
      });
    }

    res.json({ created });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create Calendar events.' });
  }
});

app.patch('/api/calendar/events/:eventId', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Google Calendar authorization token.' });
      return;
    }

    const eventId = encodeURIComponent(String(req.params.eventId || '').trim());
    if (!eventId) {
      res.status(400).json({ error: 'Event ID is required.' });
      return;
    }

    const startDateTime = String(req.body.startDateTime || '').trim();
    const endDateTime = String(req.body.endDateTime || '').trim();
    const summary = typeof req.body.summary === 'string' ? req.body.summary.trim() : undefined;
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : undefined;

    if (!startDateTime || !endDateTime) {
      res.status(400).json({ error: 'startDateTime and endDateTime are required to reschedule.' });
      return;
    }

    const patchBody: Record<string, unknown> = {
      start: { dateTime: startDateTime, timeZone: 'America/Jamaica' },
      end: { dateTime: endDateTime, timeZone: 'America/Jamaica' },
      ...(summary ? { summary } : {}),
      ...(description !== undefined ? { description } : {}),
    };

    const resp = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventId}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(patchBody),
      },
    );

    if (resp.status === 401 || resp.status === 403) {
      res.status(resp.status).json({
        error: 'Google Calendar write permission expired or missing. Please re-authorize Google Workspace.',
      });
      return;
    }

    if (!resp.ok) {
      const errBody = await resp.text();
      res.status(resp.status).json({ error: `Failed to reschedule calendar event: ${errBody}` });
      return;
    }

    const ev = (await resp.json()) as {
      id: string;
      summary?: string;
      description?: string;
      location?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    };

    res.json({
      event: {
        id: ev.id,
        summary: ev.summary || '(Untitled Event)',
        description: ev.description || '',
        location: ev.location || '',
        htmlLink: ev.htmlLink || '',
        start: ev.start?.dateTime || ev.start?.date || '',
        end: ev.end?.dateTime || ev.end?.date || '',
        isAllDay: Boolean(ev.start?.date && !ev.start?.dateTime),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to reschedule Calendar event.' });
  }
});

app.delete('/api/calendar/events/:eventId', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Google Calendar authorization token.' });
      return;
    }

    const eventId = encodeURIComponent(String(req.params.eventId || '').trim());
    if (!eventId) {
      res.status(400).json({ error: 'Event ID is required.' });
      return;
    }

    const resp = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventId}`,
      {
        method: 'DELETE',
        headers: { Authorization: authHeader },
      },
    );

    if (resp.status === 401 || resp.status === 403) {
      res.status(resp.status).json({
        error: 'Google Calendar authorization expired or missing. Please re-authorize Google Workspace.',
      });
      return;
    }

    if (!resp.ok && resp.status !== 204) {
      const errBody = await resp.text();
      res.status(resp.status).json({ error: `Failed to delete calendar event: ${errBody}` });
      return;
    }

    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete Calendar event.' });
  }
});

// Helper to flatten Google Docs StructuralElement tree into readable plain text
function extractGoogleDocPlainText(docJson: {
  body?: {
    content?: Array<{
      paragraph?: { elements?: Array<{ textRun?: { content?: string } }> };
      table?: {
        tableRows?: Array<{
          tableCells?: Array<{
            content?: Array<{
              paragraph?: { elements?: Array<{ textRun?: { content?: string } }> };
            }>;
          }>;
        }>;
      };
    }>;
  };
}): { plainText: string; endIndex: number } {
  const parts: string[] = [];
  const content = docJson.body?.content || [];
  let maxEndIndex = 1;

  for (const item of content as Array<Record<string, unknown>>) {
    if (typeof item.endIndex === 'number' && item.endIndex > maxEndIndex) {
      maxEndIndex = item.endIndex;
    }
    const para = item.paragraph as
      | { elements?: Array<{ textRun?: { content?: string } }> }
      | undefined;
    if (para?.elements) {
      const line = para.elements.map((el) => el.textRun?.content || '').join('');
      if (line) parts.push(line);
    }
    const tbl = item.table as
      | {
          tableRows?: Array<{
            tableCells?: Array<{
              content?: Array<{
                paragraph?: { elements?: Array<{ textRun?: { content?: string } }> };
              }>;
            }>;
          }>;
        }
      | undefined;
    if (tbl?.tableRows) {
      for (const row of tbl.tableRows) {
        const rowCells: string[] = [];
        for (const cell of row.tableCells || []) {
          const cellText = (cell.content || [])
            .map((c) => (c.paragraph?.elements || []).map((e) => e.textRun?.content || '').join(''))
            .join(' ')
            .trim();
          if (cellText) rowCells.push(cellText);
        }
        if (rowCells.length > 0) parts.push(rowCells.join(' | ') + '\n');
      }
    }
  }

  return { plainText: parts.join('').trim(), endIndex: maxEndIndex };
}

// Google Docs & Drive Listing Endpoints (uses client-side Bearer token)
app.get('/api/docs/list', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Google Docs authorization token. Please sign in with Google.' });
      return;
    }

    const search = String(req.query.q || '').trim().replace(/'/g, "\\'");
    const qParts = ["mimeType='application/vnd.google-apps.document'", 'trashed=false'];
    if (search) {
      qParts.push(`name contains '${search}'`);
    }

    const url = new URL('https://www.googleapis.com/drive/v3/files');
    url.searchParams.set('q', qParts.join(' and '));
    url.searchParams.set('orderBy', 'modifiedTime desc');
    url.searchParams.set('pageSize', '20');
    url.searchParams.set('fields', 'files(id,name,modifiedTime,webViewLink)');

    const resp = await fetch(url.toString(), {
      headers: { Authorization: authHeader },
    });

    if (resp.status === 401 || resp.status === 403) {
      res.status(resp.status).json({
        error: 'Google Docs/Drive authorization expired or missing. Please re-authorize Google Workspace.',
      });
      return;
    }

    if (!resp.ok) {
      const errBody = await resp.text();
      res.status(resp.status).json({ error: `Google Drive error: ${errBody}` });
      return;
    }

    const data = (await resp.json()) as {
      files?: Array<{ id: string; name: string; modifiedTime?: string; webViewLink?: string }>;
    };
    res.json({
      files: (data.files || []).map((f) => ({
        id: f.id,
        name: f.name,
        modifiedTime: f.modifiedTime || '',
        webViewLink: f.webViewLink || '',
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list Google Docs.' });
  }
});

app.get('/api/docs/:documentId', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Google Docs authorization token.' });
      return;
    }

    const documentId = encodeURIComponent(String(req.params.documentId || '').trim());
    const resp = await fetch(`https://docs.googleapis.com/v1/documents/${documentId}`, {
      headers: { Authorization: authHeader },
    });

    if (resp.status === 401 || resp.status === 403) {
      res.status(resp.status).json({
        error: 'Google Docs permission needed. Please re-authorize Google Workspace.',
      });
      return;
    }

    if (!resp.ok) {
      const errBody = await resp.text();
      res.status(resp.status).json({ error: `Google Docs error: ${errBody}` });
      return;
    }

    const docJson = (await resp.json()) as {
      documentId: string;
      title?: string;
      revisionId?: string;
      body?: Record<string, unknown>;
    };
    const { plainText } = extractGoogleDocPlainText(docJson as never);

    res.json({
      documentId: docJson.documentId,
      title: docJson.title || 'Untitled Document',
      plainText,
      revisionId: docJson.revisionId || '',
      webViewLink: `https://docs.google.com/document/d/${docJson.documentId}/edit`,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to read Google Doc.' });
  }
});

app.post('/api/docs/create', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Google Docs authorization token.' });
      return;
    }

    const title = String(req.body.title || 'StudyTrack AI Catch-Up Notes').trim().slice(0, 200);
    const content = String(req.body.content || '').trim();

    const createResp = await fetch('https://docs.googleapis.com/v1/documents', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title }),
    });

    if (createResp.status === 401 || createResp.status === 403) {
      res.status(createResp.status).json({
        error: 'Google Docs creation permission needed. Please re-authorize Google Workspace.',
      });
      return;
    }

    if (!createResp.ok) {
      const errText = await createResp.text();
      res.status(createResp.status).json({ error: `Could not create Google Doc: ${errText}` });
      return;
    }

    const created = (await createResp.json()) as { documentId: string; title: string };

    if (content) {
      const batchResp = await fetch(
        `https://docs.googleapis.com/v1/documents/${created.documentId}:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            requests: [
              {
                insertText: {
                  location: { index: 1 },
                  text: content,
                },
              },
            ],
          }),
        },
      );
      if (!batchResp.ok) {
        const errText = await batchResp.text();
        res.status(batchResp.status).json({ error: `Created Doc but failed writing text: ${errText}` });
        return;
      }
    }

    res.json({
      documentId: created.documentId,
      title: created.title,
      webViewLink: `https://docs.google.com/document/d/${created.documentId}/edit`,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create Google Doc.' });
  }
});

app.post('/api/docs/:documentId/append', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Google Docs authorization token.' });
      return;
    }

    const documentId = encodeURIComponent(String(req.params.documentId || '').trim());
    const content = String(req.body.content || '').trim();
    if (!content) {
      res.status(400).json({ error: 'Content to append is required.' });
      return;
    }

    const getResp = await fetch(`https://docs.googleapis.com/v1/documents/${documentId}`, {
      headers: { Authorization: authHeader },
    });
    if (!getResp.ok) {
      const errText = await getResp.text();
      res.status(getResp.status).json({ error: `Could not inspect target Google Doc: ${errText}` });
      return;
    }

    const docJson = (await getResp.json()) as Record<string, unknown>;
    const { endIndex } = extractGoogleDocPlainText(docJson as never);
    const insertIndex = Math.max(1, endIndex - 1);

    const updateResp = await fetch(
      `https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: insertIndex },
                text: `\n\n${content}`,
              },
            },
          ],
        }),
      },
    );

    if (!updateResp.ok) {
      const errText = await updateResp.text();
      res.status(updateResp.status).json({ error: `Failed to append to Google Doc: ${errText}` });
      return;
    }

    res.json({
      documentId: String(docJson.documentId || req.params.documentId),
      webViewLink: `https://docs.google.com/document/d/${String(docJson.documentId || req.params.documentId)}/edit`,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update Google Doc.' });
  }
});

// Zoho Notebook-style Smart Auto-Categorization for Pasted Text or Code
app.post('/api/notes/categorize', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const rawText = String(req.body.rawText || '').trim();
    const requestedCourseCode = String(req.body.courseCode || 'AUTO').trim();
    const knownCourses = parseCoursesField(req.body.courses);

    if (!rawText) {
      res.status(400).json({ error: 'Paste code, checklist items, or study notes first.' });
      return;
    }

    const noteSchema = {
      type: Type.OBJECT,
      properties: {
        cardType: {
          type: Type.STRING,
          enum: ['code', 'checklist', 'note'],
          description:
            'Use "code" if the pasted content is source code, SQL, terminal commands, JSON, HTML/CSS, or a script; "checklist" if it is a list of tasks/steps/todo items; otherwise "note".',
        },
        codeLanguage: {
          type: Type.STRING,
          description:
            'Exact lowercase language identifier for code ("python", "javascript", "typescript", "sql", "bash", "json", "html", "css"), or "text" for non-code.',
        },
        title: {
          type: Type.STRING,
          description: 'Concise descriptive title for the card (3 to 8 words).',
        },
        courseCode: {
          type: Type.STRING,
          description: 'Best matching course code from the student course list.',
        },
        formattedContent: {
          type: Type.STRING,
          description:
            'If cardType is "code", output clean, properly indented source code with NO markdown backticks. If "note", clean structured note prose. If "checklist", a short 1-sentence intro.',
        },
        checklistItems: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Actionable checklist items if cardType is "checklist", else empty array [].',
        },
        keywords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '3 to 6 searchable keywords.',
        },
      },
      required: [
        'cardType',
        'codeLanguage',
        'title',
        'courseCode',
        'formattedContent',
        'checklistItems',
        'keywords',
      ],
    };

    const courseHint =
      requestedCourseCode === 'AUTO'
        ? `Pick the best course from [${knownCourses}].`
        : `Use course ${requestedCourseCode}.`;

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `${courseHint}\n\nPasted Student Content:\n${rawText.slice(0, 14000)}`,
      config: {
        systemInstruction:
          'You are a smart Zoho Notebook auto-organizer for an AI Associate Degree student. Inspect pasted text or OCR output, detect whether it is a Code Snippet, an interactive Checklist, or a Study Note, detect the programming language accurately, clean formatting/indentation without markdown fences, and tag it cleanly.',
        responseMimeType: 'application/json',
        responseSchema: noteSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    const cardType =
      parsed.cardType === 'code' || parsed.cardType === 'checklist' ? parsed.cardType : 'note';

    res.json({
      courseCode:
        requestedCourseCode === 'AUTO'
          ? String(parsed.courseCode || 'AIL1002').trim()
          : requestedCourseCode,
      title: String(parsed.title || 'Captured Study Card').trim(),
      cardType,
      colorTag: cardType === 'code' ? 'slate' : cardType === 'checklist' ? 'amber' : 'emerald',
      pinned: false,
      content: String(parsed.formattedContent || rawText).trim(),
      codeLanguage: String(parsed.codeLanguage || (cardType === 'code' ? 'python' : 'text')).toLowerCase(),
      codeSettings: {
        theme: 'dark',
        showLineNumbers: true,
        wordWrap: false,
        fontSize: 'md',
      },
      checklistItems: Array.isArray(parsed.checklistItems)
        ? parsed.checklistItems.map((t: unknown) => ({ text: String(t || ''), done: false })).filter((i: { text: string }) => i.text)
        : [],
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String).slice(0, 8) : [],
      reminderAt: '',
      sourceLabel: 'Smart Auto-Categorized Paste',
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// NotebookLM-Inspired Study Studio (Briefing, Dual-Host Podcast Script, Mind Map & Flip Flashcards)
app.post('/api/studio/notebooklm', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const courseFilter = String(req.body.courseFilter || 'ALL').trim();
    const lectures = Array.isArray(req.body.lectures) ? req.body.lectures : [];
    const modules = Array.isArray(req.body.modules) ? req.body.modules : [];
    const smartNotes = Array.isArray(req.body.smartNotes) ? req.body.smartNotes : [];

    const { lectureDocs, moduleDocs } = buildCompactStudyContext(
      lectures,
      modules,
      [],
      courseFilter,
    );

    const noteDocs = smartNotes
      .filter(
        (n: Record<string, unknown>) =>
          courseFilter === 'ALL' ||
          String(n.courseCode || '').toUpperCase() === courseFilter.toUpperCase(),
      )
      .slice(0, 12)
      .map((n: Record<string, unknown>) => ({
        courseCode: String(n.courseCode || ''),
        title: String(n.title || ''),
        cardType: String(n.cardType || 'note'),
        codeLanguage: String(n.codeLanguage || ''),
        content: String(n.content || '').slice(0, 1500),
      }));

    const studioSchema = {
      type: Type.OBJECT,
      properties: {
        briefingTitle: { type: Type.STRING },
        briefingSummary: {
          type: Type.STRING,
          description:
            'Focused 3-4 sentence NotebookLM-style study briefing tying together key themes across the selected materials.',
        },
        podcastDialogue: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              speaker: { type: Type.STRING, enum: ['Alex', 'Sam'] },
              line: {
                type: Type.STRING,
                description:
                  'Conversational 1-2 sentence spoken dialogue line explaining concepts clearly with real-world examples.',
              },
            },
            required: ['speaker', 'line'],
          },
          description: '8 to 10 alternating turns between Alex (energetic guide) and Sam (curious co-host).',
        },
        mindMap: {
          type: Type.OBJECT,
          properties: {
            rootTitle: { type: Type.STRING },
            rootSummary: { type: Type.STRING },
            branches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  courseCode: { type: Type.STRING },
                  children: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        detail: { type: Type.STRING },
                      },
                      required: ['label', 'detail'],
                    },
                  },
                },
                required: ['title', 'summary', 'courseCode', 'children'],
              },
              description: '4 to 6 main concept branches, each with 2 to 4 child concepts.',
            },
          },
          required: ['rootTitle', 'rootSummary', 'branches'],
        },
        flashcards: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              front: { type: Type.STRING },
              back: { type: Type.STRING },
              hint: { type: Type.STRING },
              courseCode: { type: Type.STRING },
            },
            required: ['id', 'front', 'back', 'hint', 'courseCode'],
          },
          description: '6 to 8 high-yield active-recall flashcards.',
        },
      },
      required: ['briefingTitle', 'briefingSummary', 'podcastDialogue', 'mindMap', 'flashcards'],
    };

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Course Filter: ${courseFilter}\n\nCurriculum Outline:\n${HEART_AMBER_CURRICULUM_CONTEXT}\n\nZoom Lectures:\n${JSON.stringify(lectureDocs)}\n\nModule Guides:\n${JSON.stringify(moduleDocs)}\n\nSmart Notebook Cards:\n${JSON.stringify(noteDocs)}`,
      config: {
        systemInstruction:
          `You are a NotebookLM-inspired Study Studio for a HEART/NSTA Amber Academy AI Associate Degree student. Synthesize the student’s uploaded lectures, modules, code snippets, and curriculum into: (1) an executive Study Briefing, (2) a natural, lively 2-host Audio Overview podcast script between Alex and Sam (8-10 turns, conversational, crisp, easy to follow while commuting—keep spoken podcastDialogue lines in plain spoken words without raw LaTeX backslashes), (3) a hierarchical Mind Map connecting concepts across courses, and (4) 6-8 sharp active-recall Flashcards.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: studioSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    res.json({
      briefingTitle: String(parsed.briefingTitle || 'Course Study Studio'),
      briefingSummary: String(parsed.briefingSummary || ''),
      podcastDialogue: Array.isArray(parsed.podcastDialogue) ? parsed.podcastDialogue.slice(0, 12) : [],
      mindMap: parsed.mindMap || { rootTitle: 'AI Study Map', rootSummary: '', branches: [] },
      flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards.slice(0, 10) : [],
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Synthesize Dual-Host NotebookLM Audio Overview WAV using gemini-3.8-flash-tts
app.post('/api/studio/audio-overview', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    type DialogueTurnInput = { speaker?: string; line?: string };
    const dialogue: DialogueTurnInput[] = Array.isArray(req.body.dialogue) ? req.body.dialogue : [];
    if (dialogue.length === 0) {
      res.status(400).json({ error: 'Generate a study briefing first before synthesizing audio.' });
      return;
    }

    const parts = dialogue.slice(0, 12).flatMap((turn) => {
      const speaker = turn.speaker === 'Sam' ? 'Sam' : 'Alex';
      const line = String(turn.line || '').trim();
      if (!line) return [];
      return [
        {
          text: `${speaker}: ${line}`,
          speechMetadata: {
            speaker,
            style:
              speaker === 'Alex'
                ? 'Warm, energetic study podcast host'
                : 'Curious, clear co-host asking sharp questions',
          },
        },
      ];
    });

    if (parts.length === 0) {
      res.status(400).json({ error: 'Dialogue lines were empty.' });
      return;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-tts',
      contents: [{ role: 'user', parts }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: [
              {
                speaker: 'Alex',
                voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } },
              },
              {
                speaker: 'Sam',
                voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
              },
            ],
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(500).json({ error: 'Audio synthesis did not return WAV data. Please try again.' });
      return;
    }

    res.json({
      audioBase64: base64Audio,
      mimeType: 'audio/wav',
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Bounded server-side handoff store for Chrome Extension -> Web App auto-save sync
const clipHandoffStore = new Map<string, { clip: unknown; expiresAt: number }>();

function storeClipHandoff(clip: unknown): string {
  const now = Date.now();
  for (const [key, entry] of clipHandoffStore.entries()) {
    if (entry.expiresAt <= now) clipHandoffStore.delete(key);
  }
  while (clipHandoffStore.size >= 200) {
    const oldestKey = clipHandoffStore.keys().next().value;
    if (!oldestKey) break;
    clipHandoffStore.delete(oldestKey);
  }
  const id = `clip_${now}_${Math.random().toString(36).slice(2, 8)}`;
  clipHandoffStore.set(id, { clip, expiresAt: now + 30 * 60 * 1000 });
  return id;
}

// Smart Clipboard & Screenshot Action Detector (Date->Reminder, Letter->Email/Template, Definition->Flashcard, Code->Code Card)
app.post('/api/clip/smart-action', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const rawText = String(req.body.text || '').trim();
    const imageBase64 = String(req.body.imageBase64 || '').trim();
    const mimeType = String(req.body.mimeType || 'image/png').trim();
    const pageUrl = String(req.body.pageUrl || '').trim();
    const pageTitle = String(req.body.pageTitle || '').trim();
    const requestedCourseCode = String(req.body.courseCode || 'AUTO').trim();
    const knownCourses = parseCoursesField(req.body.courses);

    if (!rawText && !imageBase64) {
      res.status(400).json({ error: 'Provide copied text or a screenshot image to analyze.' });
      return;
    }

    const smartSchema = {
      type: Type.OBJECT,
      properties: {
        extractedText: {
          type: Type.STRING,
          description:
            'Exact text extracted from the screenshot (or the cleaned input text if no image was provided).',
        },
        intent: {
          type: Type.STRING,
          enum: [
            'date_reminder',
            'email_letter',
            'definition_flashcard',
            'code_snippet',
            'checklist_tasks',
            'study_note',
          ],
          description:
            'Use "date_reminder" if text highlights a due date, exam/quiz date, schedule, or appointment; "email_letter" if it is a letter, email draft, formal message, or communication to send/reuse; "definition_flashcard" if it is a glossary term, vocabulary definition, formula, or concept explanation; "code_snippet" if it is source code, SQL, terminal command, or JSON; "checklist_tasks" if it is a todo/step list; otherwise "study_note".',
        },
        intentSummary: {
          type: Type.STRING,
          description: '1 concise sentence explaining what was detected and why these smart actions fit.',
        },
        courseCode: {
          type: Type.STRING,
          description: 'Best matching course code from the student course list.',
        },
        title: {
          type: Type.STRING,
          description: 'Short descriptive card title (3 to 8 words).',
        },
        detectedDateIso: {
          type: Type.STRING,
          description:
            'Local reminder datetime formatted strictly as YYYY-MM-DDTHH:MM (e.g. "2026-11-21T17:00") if a date/time is present, otherwise "".',
        },
        reminderTitle: {
          type: Type.STRING,
          description: 'Actionable reminder title if a date was detected, else "".',
        },
        emailSubject: {
          type: Type.STRING,
          description: 'Suggested email subject line if intent is email_letter, else "".',
        },
        emailTo: {
          type: Type.STRING,
          description: 'Email recipient address if visible in text, else "".',
        },
        emailBody: {
          type: Type.STRING,
          description: 'Clean formatted email/letter body ready to send or save as template, else "".',
        },
        flashcardFront: {
          type: Type.STRING,
          description: 'Concise term or question for the front of a flashcard if definition/concept.',
        },
        flashcardBack: {
          type: Type.STRING,
          description: 'Clear definition/answer for the back of the flashcard.',
        },
        flashcardHint: {
          type: Type.STRING,
          description: 'Short memory clue/hint for active recall.',
        },
        codeLanguage: {
          type: Type.STRING,
          description:
            'Lowercase language id ("python", "javascript", "typescript", "sql", "bash", "json", "html", "css") or "text".',
        },
        formattedContent: {
          type: Type.STRING,
          description:
            'Cleaned main content. If code_snippet, formatted code WITHOUT markdown backticks.',
        },
        checklistItems: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Checklist steps if checklist_tasks, else [].',
        },
        keywords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '3 to 6 searchable keywords.',
        },
      },
      required: [
        'extractedText',
        'intent',
        'intentSummary',
        'courseCode',
        'title',
        'detectedDateIso',
        'reminderTitle',
        'emailSubject',
        'emailTo',
        'emailBody',
        'flashcardFront',
        'flashcardBack',
        'flashcardHint',
        'codeLanguage',
        'formattedContent',
        'checklistItems',
        'keywords',
      ],
    };

    const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
    if (imageBase64) {
      parts.push({ inlineData: { mimeType, data: imageBase64 } });
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const courseHint =
      requestedCourseCode === 'AUTO'
        ? `Pick best matching course from [${knownCourses}].`
        : `Use course ${requestedCourseCode}.`;

    parts.push({
      text: `${courseHint}
Today's date is ${todayStr}.
${pageTitle ? `Page Title: ${pageTitle}\n` : ''}${pageUrl ? `Page URL: ${pageUrl}\n` : ''}
${rawText ? `Copied/Pasted Text:\n${rawText.slice(0, 14000)}` : 'Extract all readable text from this screenshot and detect the best smart actions.'}`,
    });

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: { parts },
      config: {
        systemInstruction:
          `You are the StudyTrack AI Smart Clipper & Action Engine. Inspect copied text or a browser screenshot, extract the text cleanly, and classify the smartest next action: (1) date/deadline -> date_reminder with exact YYYY-MM-DDTHH:MM; (2) letter/email -> email_letter with subject & template body; (3) definition/concept -> definition_flashcard with Front/Back/Hint; (4) source code/SQL/commands -> code_snippet with clean indentation and no markdown fences; (5) steps/todos -> checklist_tasks; (6) general notes -> study_note.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: smartSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    const intent = parsed.intent || 'study_note';
    const courseCode =
      requestedCourseCode === 'AUTO'
        ? String(parsed.courseCode || 'AIL1001').trim()
        : requestedCourseCode;

    let cardType: 'code' | 'checklist' | 'note' | 'flashcard' | 'template' = 'note';
    let colorTag: 'slate' | 'blue' | 'amber' | 'emerald' | 'rose' = 'slate';
    let cardTitle = String(parsed.title || 'Captured Clip').trim();
    let cardContent = String(parsed.formattedContent || parsed.extractedText || rawText).trim();

    if (intent === 'code_snippet') {
      cardType = 'code';
      colorTag = 'slate';
    } else if (intent === 'checklist_tasks') {
      cardType = 'checklist';
      colorTag = 'amber';
    } else if (intent === 'email_letter') {
      cardType = 'template';
      colorTag = 'blue';
      cardTitle = String(parsed.emailSubject || parsed.title || 'Email Template').trim();
      cardContent = String(parsed.emailBody || cardContent).trim();
    } else if (intent === 'definition_flashcard') {
      cardType = 'flashcard';
      colorTag = 'emerald';
      cardTitle = String(parsed.flashcardFront || parsed.title || 'Concept Flashcard').trim();
      cardContent = String(parsed.flashcardBack || cardContent).trim();
    } else if (intent === 'date_reminder') {
      cardType = 'note';
      colorTag = 'amber';
      cardTitle = String(parsed.reminderTitle || parsed.title || 'Study Reminder').trim();
    }

    const recommendedActions: Array<{ actionId: string; label: string; description: string }> = [];
    if (intent === 'date_reminder') {
      recommendedActions.push(
        {
          actionId: 'set_reminder',
          label: 'Set Study Reminder',
          description: 'Pin reminder card with date alert and schedule alarm.',
        },
        {
          actionId: 'open_calendar',
          label: 'Add to Google Calendar',
          description: 'Open Google Calendar event template with this date.',
        },
        {
          actionId: 'add_classwork',
          label: 'Add to Classwork',
          description: 'Create an open Classwork task with this due date.',
        },
      );
    } else if (intent === 'email_letter') {
      recommendedActions.push(
        {
          actionId: 'send_email',
          label: 'Open in Gmail (Send)',
          description: 'Launch Gmail compose pre-filled with subject and letter body.',
        },
        {
          actionId: 'save_template',
          label: 'Save as Email Template',
          description: 'Store reusable email template in Smart Notebook.',
        },
      );
    } else if (intent === 'definition_flashcard') {
      recommendedActions.push(
        {
          actionId: 'save_flashcard',
          label: 'Save as Flashcard',
          description: 'Add interactive flip flashcard to Smart Notebook.',
        },
        {
          actionId: 'practice_coach',
          label: 'Practice in Mastery Coach',
          description: 'Test understanding with the Socratic ask-back coach.',
        },
      );
    } else if (intent === 'code_snippet') {
      recommendedActions.push(
        {
          actionId: 'save_code',
          label: 'Save Formatted Code Card',
          description: 'Save with language formatting, line numbers, and theme settings.',
        },
        {
          actionId: 'practice_coach',
          label: 'Explain & Practice Code',
          description: 'Walk through this code step by step in AI Tutor.',
        },
      );
    } else if (intent === 'checklist_tasks') {
      recommendedActions.push(
        {
          actionId: 'save_checklist',
          label: 'Save Checklist Card',
          description: 'Create toggleable checklist card in Smart Notebook.',
        },
        {
          actionId: 'add_classwork',
          label: 'Add to Classwork',
          description: 'Create tracked Classwork item from these steps.',
        },
      );
    } else {
      recommendedActions.push(
        {
          actionId: 'save_note',
          label: 'Save Study Note',
          description: 'Save clean organized note card in Smart Notebook.',
        },
        {
          actionId: 'save_flashcard',
          label: 'Turn into Flashcard',
          description: 'Convert this excerpt into a flip flashcard.',
        },
      );
    }

    const smartCard = {
      courseCode,
      title: cardTitle.slice(0, 190),
      cardType,
      colorTag,
      pinned: intent === 'date_reminder',
      content: cardContent.slice(0, 11800),
      codeLanguage: String(parsed.codeLanguage || (cardType === 'code' ? 'python' : 'text'))
        .toLowerCase()
        .slice(0, 30),
      codeSettings: {
        theme: 'dark' as const,
        showLineNumbers: true,
        wordWrap: false,
        fontSize: 'md' as const,
      },
      checklistItems: Array.isArray(parsed.checklistItems)
        ? parsed.checklistItems
            .map((t: unknown) => ({ text: String(t || '').trim(), done: false }))
            .filter((i: { text: string }) => i.text)
            .slice(0, 30)
        : [],
      keywords: Array.isArray(parsed.keywords)
        ? parsed.keywords.map((k: unknown) => String(k || '').trim()).filter(Boolean).slice(0, 8)
        : [courseCode.toLowerCase()],
      reminderAt: String(parsed.detectedDateIso || '').trim().slice(0, 40),
      sourceLabel: imageBase64
        ? `Extension Screenshot${pageTitle ? ` · ${pageTitle.slice(0, 60)}` : ''}`
        : `Smart Clipboard${pageTitle ? ` · ${pageTitle.slice(0, 60)}` : ''}`,
      emailSubject: String(parsed.emailSubject || '').trim().slice(0, 240),
      flashcardHint: String(parsed.flashcardHint || '').trim().slice(0, 400),
    };

    const resultPayload = {
      extractedText: String(parsed.extractedText || rawText || '').trim(),
      intent,
      intentSummary: String(parsed.intentSummary || 'Smart actions ready for your captured content.').trim(),
      detectedDateIso: String(parsed.detectedDateIso || '').trim(),
      reminderTitle: String(parsed.reminderTitle || cardTitle).trim(),
      emailSubject: String(parsed.emailSubject || '').trim(),
      emailTo: String(parsed.emailTo || '').trim(),
      emailBody: String(parsed.emailBody || '').trim(),
      flashcardFront: String(parsed.flashcardFront || cardTitle).trim(),
      flashcardBack: String(parsed.flashcardBack || cardContent).trim(),
      flashcardHint: String(parsed.flashcardHint || '').trim(),
      smartCard,
      recommendedActions,
    };

    const handoffId = storeClipHandoff(resultPayload);
    res.json({
      handoffId,
      ...resultPayload,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Retrieve pending clip captured by Chrome Extension via ?clip=<handoffId>
app.get('/api/clip/handoff/:id', (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const entry = clipHandoffStore.get(id);
  if (!entry || entry.expiresAt <= Date.now()) {
    clipHandoffStore.delete(id);
    res.status(404).json({ error: 'Captured clip expired or already consumed.' });
    return;
  }
  res.json({ clip: entry.clip });
});

// Deep Large Video Catch-Up Pipeline:
// Auto-compress -> Accent-resilient transcription (gemini-3.5-transcribe) -> Webex summary & Name Mentions + Code/Moment Classification -> Up to 7 real JPG screenshots
app.post('/api/video/analyze-deep', upload.single('file'), async (req: Request, res: Response) => {
  req.setTimeout(0);
  res.setTimeout(0);
  const file = req.file;
  const remoteFilesToDelete: string[] = [];

  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    if (!file) {
      res.status(400).json({ error: 'Please choose a lecture video or audio recording to analyze.' });
      return;
    }

    const requestedCourseCode = String(req.body.courseCode || 'AUTO').trim();
    const requestedTitle = String(req.body.title || '').trim();
    const lectureDate = String(req.body.lectureDate || new Date().toISOString().slice(0, 10)).trim();
    const studentName = String(req.body.studentName || '').trim();
    const knownCourses = parseCoursesField(req.body.courses);

    pruneVideoSessions(UPLOADS_DIR);
    const sessionId = createVideoSessionId();
    const sessionDir = path.join(getVideoSessionsRoot(UPLOADS_DIR), sessionId);

    // 1. Probe, auto-compress huge video -> crisp slide-readable MP4, and extract 16kHz speech-enhanced MP3
    const prepared = await prepareLectureMedia(file.path, sessionDir, file.originalname);
    const durationSec = prepared.probe.durationSeconds;
    const durationFormatted = formatDurationClock(durationSec);

    // 2. Accent-resilient Speech-to-Text via gemini-3.5-transcribe
    let timestampedTranscript = '';
    const speechSource = prepared.audioPath || prepared.videoPath || file.path;
    const speechMime = prepared.audioPath ? 'audio/mpeg' : guessMimeType(file.path, file.originalname, file.mimetype);
    const speechSize = fs.statSync(speechSource).size;

    const transcribePrompt = `Transcribe this full university AI / Programming lecture recording into clean, accurate English.
Important acoustic context:
- The lecturer frequently speaks with an Indian English accent (e.g., B.C. Rajesh, B.M. Rajesh), and students may speak with Jamaican English accents.
- Preserve exact technical terminology: Python, NumPy, Pandas, TensorFlow, PyTorch, Hugging Face, Transformers, BERT, LLM, RLHF, MLOps, FastAPI, Docker, GitHub, Colab, tokenization, stemming, lemmatization, NER, backpropagation, quantization, gradient descent, hyperparameter.
- Output ONLY the clean transcript formatted with [MM:SS] timestamps at natural speaker/topic breaks every 20 to 40 seconds so timestamps match the timeline cleanly.
${studentName ? `- Listen closely for any mention of the student name "${studentName}" (or first/last name parts) and spell it accurately if spoken.` : ''}`;

    try {
      if (speechSize <= 12 * 1024 * 1024) {
        const audioBase64 = fs.readFileSync(speechSource).toString('base64');
        const transcribeResp = await ai.models.generateContent({
          model: TRANSCRIBE_MODEL,
          contents: {
            parts: [
              { inlineData: { mimeType: speechMime, data: audioBase64 } },
              { text: transcribePrompt },
            ],
          },
        });
        timestampedTranscript = String(transcribeResp.text || '').trim();
      } else {
        let uploadedAudio = await ai.files.upload({
          file: speechSource,
          config: { mimeType: speechMime, displayName: `${file.originalname}_speech` },
        });
        if (uploadedAudio.name) remoteFilesToDelete.push(uploadedAudio.name);
        let audioWait = 0;
        while (uploadedAudio.state === 'PROCESSING' && audioWait < 60) {
          await new Promise((r) => setTimeout(r, 2000));
          if (uploadedAudio.name) {
            uploadedAudio = await ai.files.get({ name: uploadedAudio.name });
          }
          audioWait++;
        }
        if (uploadedAudio.state !== 'FAILED') {
          const audioPart = createPartFromUri(uploadedAudio.uri ?? '', uploadedAudio.mimeType ?? speechMime);
          const transcribeResp = await ai.models.generateContent({
            model: TRANSCRIBE_MODEL,
            contents: { parts: [audioPart, { text: transcribePrompt }] },
          });
          timestampedTranscript = String(transcribeResp.text || '').trim();
        }
      }
    } catch {
      timestampedTranscript = '';
    }

    // 3. Multimodal Catch-Up Analysis (Compressed Video + Clean Timestamped Transcript) via gemini-4-hydrogen
    const deepVideoSchema = {
      type: Type.OBJECT,
      properties: {
        detectedCourseCode: { type: Type.STRING },
        moduleTopic: { type: Type.STRING },
        suggestedTitle: { type: Type.STRING },
        keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
        plainEnglishSummary: {
          type: Type.STRING,
          description:
            'Webex-style catch-up summary in clear, everyday plain English covering what was taught, why it matters, and key conclusions.',
        },
        studentNameMentions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              timestamp: { type: Type.STRING, description: 'MM:SS timestamp' },
              startSeconds: { type: Type.INTEGER },
              context: { type: Type.STRING, description: 'Exact quote or paraphrase of what was said.' },
              reason: { type: Type.STRING, description: 'Why the name was mentioned (e.g., attendance, question, task).' },
            },
            required: ['timestamp', 'startSeconds', 'context', 'reason'],
          },
        },
        tipsAndWarnings: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Important lecturer tips, exam warnings, common mistakes, or deadline reminders.',
        },
        classifiedMoments: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              timestamp: { type: Type.STRING, description: 'MM:SS timestamp' },
              startSeconds: { type: Type.INTEGER },
              endSeconds: { type: Type.INTEGER },
              category: {
                type: Type.STRING,
                enum: ['Key Point', 'Tip / Warning', 'Code Shown', 'Action Item', 'Name Mentioned', 'Concept'],
              },
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              codeSnippet: {
                type: Type.STRING,
                description: 'If code or terminal commands were shown or dictated here, transcribe the clean code; otherwise empty string.',
              },
              codeLanguage: {
                type: Type.STRING,
                description: 'e.g. python, bash, sql, json, or empty string if no code.',
              },
              screenshotNeeded: {
                type: Type.BOOLEAN,
                description: 'True for up to 7 highest-value visual timestamps (code on screen, key diagrams, exam tips, deadlines).',
              },
            },
            required: [
              'timestamp',
              'startSeconds',
              'endSeconds',
              'category',
              'title',
              'summary',
              'codeSnippet',
              'codeLanguage',
              'screenshotNeeded',
            ],
          },
        },
        keyConcepts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              term: { type: Type.STRING },
              simpleExplanation: { type: Type.STRING },
              analogyOrExample: { type: Type.STRING },
            },
            required: ['term', 'simpleExplanation', 'analogyOrExample'],
          },
        },
        actionItems: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              type: {
                type: Type.STRING,
                enum: ['Assignment', 'Lab', 'Quiz', 'Module Reading', 'Lecture Catch-Up', 'Project'],
              },
              dueHint: { type: Type.STRING },
              estimatedMinutes: { type: Type.INTEGER },
            },
            required: ['title', 'type', 'dueHint', 'estimatedMinutes'],
          },
        },
        checkQuestions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              answer: { type: Type.STRING },
            },
            required: ['question', 'answer'],
          },
        },
      },
      required: [
        'detectedCourseCode',
        'moduleTopic',
        'suggestedTitle',
        'keywords',
        'plainEnglishSummary',
        'studentNameMentions',
        'tipsAndWarnings',
        'classifiedMoments',
        'keyConcepts',
        'actionItems',
        'checkQuestions',
      ],
    };

    const courseHint =
      requestedCourseCode === 'AUTO'
        ? `Auto-classify which course from [${knownCourses}] this class recording belongs to.`
        : `Student selected course: ${requestedCourseCode} (from [${knownCourses}]).`;

    const analysisPrompt = `${courseHint}
Filename: ${file.originalname}
Title hint: ${requestedTitle || 'Auto-detect from lecture'}
Date: ${lectureDate}
Media Duration: ${durationFormatted} (${durationSec} seconds)
Student Name to Watch For: "${studentName || 'Student (check for any direct student callouts if visible/spoken)'}"

Official HEART/NSTA Amber Academy Context:
${HEART_AMBER_CURRICULUM_CONTEXT}

Accent-Cleaned Timestamped Transcript:
${timestampedTranscript.slice(0, 65000)}

Analyze BOTH the video frames (any slides, diagrams, or code shown on screen) AND the cleaned transcript:
1. Deliver a crisp Webex-style "Catch Me Up" summary in plain, understandable English.
2. Check carefully whether the student's name ("${studentName || 'N/A'}") was mentioned or called on in the lecture/chat—list every occurrence in studentNameMentions with exact timestamps and why. (Return [] if not mentioned.)
3. Extract practical lecturer tips, exam warnings, and common pitfalls in tipsAndWarnings.
4. Build a rich chronological timeline in classifiedMoments (around 6 to 18 key moments across the video) categorized into: "Key Point", "Tip / Warning", "Code Shown", "Action Item", "Name Mentioned", or "Concept". Include startSeconds and endSeconds (for snippet cutting), plus transcribed codeSnippet & codeLanguage whenever code or terminal commands appear on screen or are explained. Mark screenshotNeeded=true on up to 7 visually valuable timestamps.
5. Extract keyConcepts (simple explanation + everyday analogy/Python example), actionItems (assignments, labs, homework), and 3 checkQuestions.`;

    const analysisMediaPath = prepared.videoPath || prepared.audioPath || file.path;
    const analysisMime = prepared.videoPath
      ? 'video/mp4'
      : prepared.audioPath
        ? 'audio/mpeg'
        : guessMimeType(file.path, file.originalname, file.mimetype);
    const analysisSize = fs.statSync(analysisMediaPath).size;

    let responseText = '';
    if (analysisSize <= 12 * 1024 * 1024) {
      const mediaB64 = fs.readFileSync(analysisMediaPath).toString('base64');
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: {
          parts: [
            { inlineData: { mimeType: analysisMime, data: mediaB64 } },
            { text: analysisPrompt },
          ],
        },
        config: {
          systemInstruction:
            `You are an encouraging AI teaching assistant and Webex-style lecture summarizer helping an Associate Degree in AI student understand long classes even when the lecturer speaks fast or with a heavy accent. Always produce crystal-clear English, exact timestamps, accurate code extraction from screen shares, and zero fabricated mentions.${LATEX_GUIDANCE}`,
          responseMimeType: 'application/json',
          responseSchema: deepVideoSchema,
        },
      });
      responseText = response.text ?? '';
    } else {
      let uploadedMedia = await ai.files.upload({
        file: analysisMediaPath,
        config: { mimeType: analysisMime, displayName: file.originalname },
      });
      if (uploadedMedia.name) remoteFilesToDelete.push(uploadedMedia.name);

      let waitAttempts = 0;
      while (uploadedMedia.state === 'PROCESSING' && waitAttempts < 75) {
        await new Promise((r) => setTimeout(r, 2000));
        if (uploadedMedia.name) {
          uploadedMedia = await ai.files.get({ name: uploadedMedia.name });
        }
        waitAttempts++;
      }

      if (uploadedMedia.state === 'FAILED') {
        throw new Error('Could not process compressed media file with Gemini Files API.');
      }

      const filePart = createPartFromUri(
        uploadedMedia.uri ?? '',
        uploadedMedia.mimeType ?? analysisMime,
      );
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: { parts: [filePart, { text: analysisPrompt }] },
        config: {
          systemInstruction:
            `You are an encouraging AI teaching assistant and Webex-style lecture summarizer helping an Associate Degree in AI student understand long classes even when the lecturer speaks fast or with a heavy accent. Always produce crystal-clear English, exact timestamps, accurate code extraction from screen shares, and zero fabricated mentions.${LATEX_GUIDANCE}`,
          responseMimeType: 'application/json',
          responseSchema: deepVideoSchema,
        },
      });
      responseText = response.text ?? '';
    }

    const parsed = JSON.parse(responseText || '{}') as {
      detectedCourseCode?: string;
      moduleTopic?: string;
      suggestedTitle?: string;
      keywords?: unknown[];
      plainEnglishSummary?: string;
      studentNameMentions?: Array<{
        timestamp?: string;
        startSeconds?: number;
        context?: string;
        reason?: string;
      }>;
      tipsAndWarnings?: unknown[];
      classifiedMoments?: Array<{
        timestamp?: string;
        startSeconds?: number;
        endSeconds?: number;
        category?: string;
        title?: string;
        summary?: string;
        codeSnippet?: string;
        codeLanguage?: string;
        screenshotNeeded?: boolean;
      }>;
      keyConcepts?: Array<{ term: string; simpleExplanation: string; analogyOrExample: string }>;
      actionItems?: Array<Record<string, unknown>>;
      checkQuestions?: Array<{ question: string; answer: string }>;
    };

    const validCategories = new Set([
      'Key Point',
      'Tip / Warning',
      'Code Shown',
      'Action Item',
      'Name Mentioned',
      'Concept',
    ]);

    const rawMoments = Array.isArray(parsed.classifiedMoments) ? parsed.classifiedMoments : [];
    const classifiedMoments = rawMoments.slice(0, 45).map((m) => {
      const startSec = Math.max(0, Math.min(durationSec || 86400, Math.round(Number(m.startSeconds) || 0)));
      const endSec = Math.max(startSec + 10, Math.min(durationSec || startSec + 60, Math.round(Number(m.endSeconds) || startSec + 30)));
      const category = validCategories.has(String(m.category || ''))
        ? (String(m.category) as
            | 'Key Point'
            | 'Tip / Warning'
            | 'Code Shown'
            | 'Action Item'
            | 'Name Mentioned'
            | 'Concept')
        : 'Key Point';
      return {
        timestamp: String(m.timestamp || formatDurationClock(startSec)).trim(),
        startSeconds: startSec,
        endSeconds: endSec,
        category,
        title: String(m.title || category).trim(),
        summary: String(m.summary || '').trim(),
        codeSnippet: String(m.codeSnippet || '').trim(),
        codeLanguage: String(m.codeLanguage || '').trim(),
        screenshotNeeded: Boolean(m.screenshotNeeded),
      };
    });

    // 4. Auto-extract up to 7 real JPG screenshots from compressed video at key moments
    const screenshotPaths: string[] = [];
    const screenshots: Array<{
      index: number;
      timestamp: string;
      seconds: number;
      category: string;
      caption: string;
      imageUrl: string;
      codeSnippet?: string;
      codeLanguage?: string;
    }> = [];

    if (prepared.videoPath && fs.existsSync(prepared.videoPath)) {
      const prioritized = [
        ...classifiedMoments.filter((m) => m.category === 'Code Shown'),
        ...classifiedMoments.filter((m) => m.category !== 'Code Shown' && m.screenshotNeeded),
        ...classifiedMoments.filter((m) => m.category !== 'Code Shown' && !m.screenshotNeeded),
      ];

      const chosenMoments: typeof classifiedMoments = [];
      for (const candidate of prioritized) {
        if (chosenMoments.length >= 7) break;
        const tooClose = chosenMoments.some(
          (existing) => Math.abs(existing.startSeconds - candidate.startSeconds) < 4,
        );
        if (!tooClose) {
          chosenMoments.push(candidate);
        }
      }

      // Sort chosen screenshots chronologically
      chosenMoments.sort((a, b) => a.startSeconds - b.startSeconds);

      for (let i = 0; i < chosenMoments.length; i++) {
        const m = chosenMoments[i];
        const seekSec = Math.max(0, Math.min(Math.max(0, durationSec - 1), m.startSeconds + 1));
        const jpgPath = path.join(sessionDir, `frame_${i}.jpg`);
        const ok = await extractFrameJpg(prepared.videoPath, seekSec, jpgPath);
        if (ok) {
          const idx = screenshotPaths.length;
          screenshotPaths.push(jpgPath);
          screenshots.push({
            index: idx,
            timestamp: m.timestamp,
            seconds: m.startSeconds,
            category: m.category,
            caption: `${m.title} — ${m.summary}`.slice(0, 220),
            imageUrl: `/api/video/frame/${sessionId}/${idx}`,
            ...(m.codeSnippet ? { codeSnippet: m.codeSnippet, codeLanguage: m.codeLanguage } : {}),
          });
        }
      }
    }

    registerVideoSession({
      sessionId,
      dirPath: sessionDir,
      videoPath: prepared.videoPath,
      audioPath: prepared.audioPath,
      originalFileName: file.originalname,
      mimeType: prepared.videoPath ? 'video/mp4' : 'audio/mpeg',
      durationSeconds: durationSec,
      screenshotPaths,
      createdAt: Date.now(),
      expiresAt: Date.now() + SESSION_TTL_MS,
    });

    const finalCourseCode =
      requestedCourseCode === 'AUTO'
        ? String(parsed.detectedCourseCode || 'AIL1001').trim()
        : requestedCourseCode;

    const lecturePayload = {
      courseCode: finalCourseCode,
      moduleTopic: String(parsed.moduleTopic || 'Recorded Class Session').trim(),
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String).slice(0, 10) : [],
      title: requestedTitle || String(parsed.suggestedTitle || file.originalname).trim(),
      lectureDate,
      sourceType: 'Recording' as const,
      fileName: file.originalname,
      durationOrLines: `${durationFormatted} · ${prepared.originalSizeMb} MB${prepared.wasCompressed ? ` -> ${prepared.compressedSizeMb} MB` : ''}`,
      plainEnglishSummary: String(parsed.plainEnglishSummary || '').trim(),
      keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts : [],
      actionItems: Array.isArray(parsed.actionItems)
        ? parsed.actionItems.map((item) => ({
            ...item,
            addedToTracker: false,
          }))
        : [],
      checkQuestions: Array.isArray(parsed.checkQuestions) ? parsed.checkQuestions : [],
      rawExcerpt: (timestampedTranscript || parsed.plainEnglishSummary || '').slice(0, 7500),
      studentNameMentions: Array.isArray(parsed.studentNameMentions)
        ? parsed.studentNameMentions.slice(0, 25).map((m) => ({
            timestamp: String(m.timestamp || '00:00').trim(),
            startSeconds: Math.max(0, Math.round(Number(m.startSeconds) || 0)),
            context: String(m.context || '').trim(),
            reason: String(m.reason || '').trim(),
          }))
        : [],
      classifiedMoments,
      tipsAndWarnings: Array.isArray(parsed.tipsAndWarnings)
        ? parsed.tipsAndWarnings.map((t) => String(t || '').trim()).filter(Boolean).slice(0, 25)
        : [],
      fullTranscript: timestampedTranscript.slice(0, 24500),
    };

    res.json({
      sessionId,
      videoStats: {
        originalSizeMb: prepared.originalSizeMb,
        compressedSizeMb: prepared.compressedSizeMb,
        durationSeconds: durationSec,
        durationFormatted,
        wasCompressed: prepared.wasCompressed,
        isAudioOnly: !prepared.videoPath,
      },
      screenshots,
      lecture: lecturePayload,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  } finally {
    safeUnlink(file?.path);
    for (const remoteName of remoteFilesToDelete) {
      try {
        await ai.files.delete({ name: remoteName });
      } catch {
        // ignore cleanup errors
      }
    }
  }
});

// Range-enabled streaming endpoint for in-browser playback & timestamp seeking
app.get('/api/video/stream/:sessionId', (req: Request, res: Response) => {
  const sessionId = String(req.params.sessionId || '').trim();
  const rec = getVideoSession(sessionId);
  const mediaPath = rec?.videoPath || rec?.audioPath;
  if (!rec || !mediaPath || !fs.existsSync(mediaPath)) {
    res.status(404).json({ error: 'Video playback session expired or unavailable.' });
    return;
  }

  const stat = fs.statSync(mediaPath);
  const fileSize = stat.size;
  const contentType = rec.videoPath ? 'video/mp4' : 'audio/mpeg';
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    if (Number.isNaN(start) || start >= fileSize || end >= fileSize) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': contentType,
    });
    fs.createReadStream(mediaPath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
    });
    fs.createReadStream(mediaPath).pipe(res);
  }
});

// Serve extracted JPG frame screenshot for a key timestamp
app.get('/api/video/frame/:sessionId/:idx', (req: Request, res: Response) => {
  const sessionId = String(req.params.sessionId || '').trim();
  const idx = Number(req.params.idx);
  const rec = getVideoSession(sessionId);
  if (!rec || Number.isNaN(idx) || idx < 0 || idx >= rec.screenshotPaths.length) {
    res.status(404).json({ error: 'Screenshot not found or expired.' });
    return;
  }
  const jpgPath = rec.screenshotPaths[idx];
  if (!fs.existsSync(jpgPath)) {
    res.status(404).json({ error: 'Screenshot file missing.' });
    return;
  }
  res.setHeader('Content-Type', 'image/jpeg');
  res.sendFile(jpgPath);
});

// Cut & download an MP4 video snippet between [start, end] seconds
app.get('/api/video/cut/:sessionId', async (req: Request, res: Response) => {
  const sessionId = String(req.params.sessionId || '').trim();
  const rec = getVideoSession(sessionId);
  if (!rec || !rec.videoPath || !fs.existsSync(rec.videoPath)) {
    res.status(404).json({ error: 'Active video session not found for snippet cutting.' });
    return;
  }

  const startSec = Math.max(0, Math.round(Number(req.query.start) || 0));
  const rawEnd = Math.round(Number(req.query.end) || startSec + 30);
  const endSec = Math.max(startSec + 2, Math.min(startSec + 600, rawEnd));
  const outName = `snippet_${startSec}s_to_${endSec}s_${Date.now()}.mp4`;
  const outPath = path.join(rec.dirPath, outName);

  try {
    const ok = await cutVideoClip(rec.videoPath, startSec, endSec, outPath);
    if (!ok) {
      res.status(500).json({ error: 'Could not cut requested snippet range.' });
      return;
    }
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', `attachment; filename="lecture_clip_${startSec}s_${endSec}s.mp4"`);
    res.sendFile(outPath, () => {
      safeUnlink(outPath);
    });
  } catch (err) {
    safeUnlink(outPath);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to cut video snippet.',
    });
  }
});

// YouTube-Style "Ask Questions About This Video" with clickable timestamp citations
app.post('/api/video/ask', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const question = String(req.body.question || '').trim();
    const lectureTitle = String(req.body.lectureTitle || 'Recorded Lecture').trim();
    const courseCode = String(req.body.courseCode || 'AIL1001').trim();
    const fullTranscript = String(req.body.fullTranscript || '').trim();
    const plainEnglishSummary = String(req.body.plainEnglishSummary || '').trim();
    const classifiedMoments = Array.isArray(req.body.classifiedMoments) ? req.body.classifiedMoments : [];
    const history = Array.isArray(req.body.history) ? req.body.history : [];

    if (!question) {
      res.status(400).json({ error: 'Please ask a question about this video lecture.' });
      return;
    }

    const askSchema = {
      type: Type.OBJECT,
      properties: {
        answer: {
          type: Type.STRING,
          description:
            'Clear, plain-English answer grounded in the lecture transcript and moments. If the teacher used an accent or rushed, explain it simply with worked examples or exact code if asked.',
        },
        timestampRefs: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              timestamp: { type: Type.STRING, description: 'MM:SS timestamp where this was covered' },
              startSeconds: { type: Type.INTEGER },
              note: { type: Type.STRING, description: 'Short 4-8 word label of what happens at that timestamp' },
            },
            required: ['timestamp', 'startSeconds', 'note'],
          },
        },
      },
      required: ['answer', 'timestampRefs'],
    };

    const historyText = history
      .slice(-6)
      .map((m: { role?: string; text?: string }) => `${m.role === 'user' ? 'Student' : 'Assistant'}: ${m.text || ''}`)
      .join('\n');

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Lecture: [${courseCode}] ${lectureTitle}
Summary: ${plainEnglishSummary}

Classified Moments & Code Shown:
${JSON.stringify(classifiedMoments.slice(0, 45))}

Timestamped Transcript:
${fullTranscript.slice(0, 50000)}

${historyText ? `Recent Q&A:\n${historyText}\n` : ''}
Student Question: ${question}`,
      config: {
        systemInstruction:
          `You are an interactive YouTube-style video study assistant. Answer questions strictly from this recorded class lecture, translate any complex/fast instructor explanations into clear everyday English, include code snippets when asked about code shown, and ALWAYS attach accurate clickable timestampRefs (MM:SS + startSeconds) so the student can jump directly to that part of the video.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: askSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}') as {
      answer?: string;
      timestampRefs?: Array<{ timestamp?: string; startSeconds?: number; note?: string }>;
    };

    res.json({
      answer: String(parsed.answer || 'I could not find that topic in this video recording.').trim(),
      timestampRefs: Array.isArray(parsed.timestampRefs)
        ? parsed.timestampRefs.slice(0, 6).map((r) => ({
            timestamp: String(r.timestamp || '00:00').trim(),
            seconds: Math.max(0, Math.round(Number(r.startSeconds) || 0)),
            note: String(r.note || 'Jump to moment').trim(),
          }))
        : [],
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Transcribe a browser-recorded Voice Memo audio blob and convert it into a structured SmartNoteCard
app.post('/api/voice-memo/transcribe', upload.single('audio'), async (req: Request, res: Response) => {
  const file = req.file;
  let remoteFileName: string | undefined;

  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    if (!file || file.size === 0) {
      res.status(400).json({ error: 'No audio recording was received. Please try recording again.' });
      return;
    }

    const requestedCourseCode = String(req.body.courseCode || 'AUTO').trim();
    const durationSeconds = Math.max(0, Math.round(Number(req.body.durationSeconds) || 0));
    const knownCourses = parseCoursesField(req.body.courses);

    // Strip codec parameters like "audio/webm;codecs=opus" -> "audio/webm"
    const rawMime = String(file.mimetype || 'audio/webm').split(';')[0].trim().toLowerCase();
    const mimeType = rawMime.startsWith('audio/') || rawMime.startsWith('video/')
      ? rawMime === 'video/webm'
        ? 'audio/webm'
        : rawMime
      : 'audio/webm';

    const transcribePrompt =
      'Transcribe this student voice memo accurately in clear English. Preserve AI, Machine Learning, Python, math, and course terminology (e.g., AIL1001, AIL1002, AIL1003, AIL1004, ETH101, AGD101, DSA101, STAT101), dates/deadlines, and spoken equations. Output ONLY the clean transcript text.';

    let transcript = '';

    if (file.size <= 12 * 1024 * 1024) {
      const audioBase64 = fs.readFileSync(file.path).toString('base64');
      const transcribeResp = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: audioBase64 } },
            { text: transcribePrompt },
          ],
        },
      });
      transcript = String(transcribeResp.text || '').trim();
    } else {
      let uploadedAudio = await ai.files.upload({
        file: file.path,
        config: { mimeType, displayName: file.originalname || 'voice_memo.webm' },
      });
      remoteFileName = uploadedAudio.name;
      let audioWait = 0;
      while (uploadedAudio.state === 'PROCESSING' && audioWait < 45) {
        await new Promise((r) => setTimeout(r, 1500));
        if (uploadedAudio.name) {
          uploadedAudio = await ai.files.get({ name: uploadedAudio.name });
        }
        audioWait++;
      }
      if (uploadedAudio.state === 'FAILED' || !uploadedAudio.uri) {
        throw new Error('Could not process the voice memo audio file.');
      }
      const transcribeResp = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            createPartFromUri(uploadedAudio.uri, uploadedAudio.mimeType || mimeType),
            { text: transcribePrompt },
          ],
        },
      });
      transcript = String(transcribeResp.text || '').trim();
    }

    if (!transcript) {
      res.status(400).json({
        error: 'No clear speech was detected in your voice memo. Please speak closer to the mic and try again.',
      });
      return;
    }

    const noteSchema = {
      type: Type.OBJECT,
      properties: {
        courseCode: { type: Type.STRING },
        title: { type: Type.STRING },
        cardType: { type: Type.STRING },
        colorTag: { type: Type.STRING },
        content: { type: Type.STRING },
        codeLanguage: { type: Type.STRING },
        checklistItems: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        keywords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        reminderAt: { type: Type.STRING },
        flashcardHint: { type: Type.STRING },
      },
      required: ['courseCode', 'title', 'cardType', 'colorTag', 'content', 'keywords'],
    };

    const courseHint =
      requestedCourseCode && requestedCourseCode !== 'AUTO'
        ? `Target course code: ${requestedCourseCode}`
        : 'Infer the best matching courseCode from the student courses list (or GENERAL if unclear).';

    const structureResp = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Known courses: ${knownCourses}
${courseHint}

Student Voice Memo Transcript:
${transcript.slice(0, 24000)}`,
      config: {
        systemInstruction: `Convert this student voice memo transcript into a structured SmartNoteCard for StudyTrack AI.
Rules:
- cardType must be one of: "note", "checklist", "flashcard", "code", "template".
  - Use "checklist" if the student dictated tasks, action items, reminders, or study steps (populate checklistItems with concise tasks).
  - Use "flashcard" if the student dictated a definition, concept check, or "question / answer" study prompt (put the question in title or top of content, answer in content, and a short clue in flashcardHint).
  - Use "code" if the student dictated code or algorithm logic (set codeLanguage like "python", "sql", or "javascript").
  - Otherwise use "note" with clean structured takeaways followed by a "**Transcript:**" section containing the cleaned verbatim memo.
- colorTag must be one of: "slate", "blue", "amber", "emerald", "rose" ("amber" for reminders/checklists, "emerald" for flashcards, "slate" for code, "blue" for study notes).
- Include 3 to 6 relevant lowercase keywords (always include "voice-memo").
- If a specific date/deadline was spoken, put an ISO date/datetime string (YYYY-MM-DD or YYYY-MM-DDTHH:mm) in reminderAt, otherwise "".${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: noteSchema,
      },
    });

    const parsed = JSON.parse(structureResp.text ?? '{}') as {
      courseCode?: string;
      title?: string;
      cardType?: string;
      colorTag?: string;
      content?: string;
      codeLanguage?: string;
      checklistItems?: string[];
      keywords?: string[];
      reminderAt?: string;
      flashcardHint?: string;
    };

    const allowedTypes = new Set(['code', 'checklist', 'note', 'flashcard', 'template']);
    const allowedColors = new Set(['slate', 'blue', 'amber', 'emerald', 'rose']);
    const cardType = (
      allowedTypes.has(String(parsed.cardType || '')) ? String(parsed.cardType) : 'note'
    ) as 'code' | 'checklist' | 'note' | 'flashcard' | 'template';
    const colorTag = (
      allowedColors.has(String(parsed.colorTag || '')) ? String(parsed.colorTag) : 'blue'
    ) as 'slate' | 'blue' | 'amber' | 'emerald' | 'rose';

    const courseCode =
      requestedCourseCode && requestedCourseCode !== 'AUTO'
        ? requestedCourseCode
        : String(parsed.courseCode || 'GENERAL').trim() || 'GENERAL';

    const durationLabel =
      durationSeconds > 0
        ? `${Math.floor(durationSeconds / 60)}:${String(durationSeconds % 60).padStart(2, '0')}`
        : '';

    const rawKeywords = Array.isArray(parsed.keywords)
      ? parsed.keywords.map((k) => String(k || '').trim()).filter(Boolean)
      : [];
    if (!rawKeywords.some((k) => k.toLowerCase() === 'voice-memo')) {
      rawKeywords.unshift('voice-memo');
    }

    const smartCard = {
      courseCode,
      title: String(parsed.title || 'Voice Memo Note').trim().slice(0, 190),
      cardType,
      colorTag,
      pinned: Boolean(parsed.reminderAt && String(parsed.reminderAt).trim()),
      content: String(parsed.content || transcript).trim().slice(0, 11800),
      codeLanguage: String(parsed.codeLanguage || (cardType === 'code' ? 'python' : 'text'))
        .toLowerCase()
        .slice(0, 30),
      codeSettings: {
        theme: 'dark' as const,
        showLineNumbers: true,
        wordWrap: false,
        fontSize: 'md' as const,
      },
      checklistItems: Array.isArray(parsed.checklistItems)
        ? parsed.checklistItems
            .map((t) => ({ text: String(t || '').trim(), done: false }))
            .filter((i) => i.text)
            .slice(0, 30)
        : [],
      keywords: rawKeywords.slice(0, 8),
      reminderAt: String(parsed.reminderAt || '').trim().slice(0, 40),
      sourceLabel: durationLabel ? `Voice Memo · ${durationLabel}` : 'Voice Memo',
      emailSubject: '',
      flashcardHint: String(parsed.flashcardHint || '').trim().slice(0, 400),
    };

    res.json({
      transcript,
      smartCard,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  } finally {
    if (file?.path && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
    if (remoteFileName) {
      ai.files.delete({ name: remoteFileName }).catch(() => {});
    }
  }
});

function parseGitHubRepoSlug(input: string): { owner: string; repo: string } | null {
  const raw = String(input || '').trim();
  if (!raw) return null;
  const cleaned = raw
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0];
  const repo = parts[1];
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
    return null;
  }
  return { owner, repo };
}

function buildGitHubHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'StudyTrack-AI-Visual-Lab',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const trimmed = String(token || '').trim();
  if (trimmed) {
    headers.Authorization = `Bearer ${trimmed}`;
  }
  return headers;
}

// Visual-learner AI coding assistant + Antigravity/Codex task bundle generator
app.post('/api/code/assist', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const code = String(req.body.code || '').slice(0, 30000);
    const language = String(req.body.language || 'html').trim().slice(0, 40);
    const prompt = String(req.body.prompt || '').trim().slice(0, 4000);
    const action = String(req.body.action || 'visual_trace').trim();
    const githubContext = String(req.body.githubContext || '').trim().slice(0, 500);

    if (!code && !prompt) {
      res.status(400).json({ error: 'Provide either code in the editor or a coding prompt.' });
      return;
    }

    const assistSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        plainEnglishSummary: { type: Type.STRING },
        visualSteps: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              stepNumber: { type: Type.INTEGER },
              title: { type: Type.STRING },
              stateSummary: { type: Type.STRING },
              visualAnalogy: { type: Type.STRING },
              lineRange: { type: Type.STRING },
            },
            required: ['stepNumber', 'title', 'stateSummary', 'visualAnalogy', 'lineRange'],
          },
        },
        suggestedCode: { type: Type.STRING },
        antigravityCodexPrompt: { type: Type.STRING },
        speakableWalkthrough: { type: Type.STRING },
      },
      required: [
        'title',
        'plainEnglishSummary',
        'visualSteps',
        'suggestedCode',
        'antigravityCodexPrompt',
        'speakableWalkthrough',
      ],
    };

    const actionDirective: Record<string, string> = {
      explain:
        'Explain what this code does for a visual learner using vivid spatial/real-world analogies and clear step-by-step data flow. Keep suggestedCode equal to the cleaned/commented version of the user code.',
      debug:
        'Find any bugs, accessibility issues (WCAG contrast, missing aria labels, keyboard traps), or runtime issues. Fix them in suggestedCode and walk through every fix visually.',
      visual_trace:
        'Trace the execution step-by-step like a visual storyboard: show what inputs enter, how variables/tensors/DOM change at each step, and what renders on screen. Keep suggestedCode runnable or improved.',
      generate:
        'Generate clean, WCAG 2.1 AA accessible, visually engaging code matching the student prompt and language. For HTML, include clean self-contained styling and keyboard-accessible controls.',
      refactor:
        'Refactor this code for clarity, modularity, and WCAG 2.1 AA keyboard/screen-reader accessibility without breaking behavior.',
      antigravity_prompt:
        'Design a comprehensive engineering handoff specification and prompt bundle tailored for Antigravity, Codex, or GitHub Copilot workspace agents, including architecture steps, files, and accessibility verification checks.',
    };

    const directive = actionDirective[action] || actionDirective.visual_trace;

    const response = await generateContentResilient({
      model: MODEL_NAME,
      contents: `Action: ${action}
Target Language: ${language}
${githubContext ? `GitHub Repository Context: ${githubContext}\n` : ''}
Student Request / Prompt: ${prompt || 'Analyze and visually walk through the current code.'}

Current Code:
\`\`\`${language}
${code || '// (empty editor)'}
\`\`\``,
      config: {
        systemInstruction: `You are an expert AI/CS visual coding mentor inside StudyTrack AI.
${directive}

Output strict JSON matching the schema:
- title: Short descriptive title (under 80 chars).
- plainEnglishSummary: Clear 2-4 sentence summary written for a visual learner.
- visualSteps: 3 to 6 ordered storyboard nodes showing how execution flows visually (each with stepNumber, title, stateSummary, visualAnalogy, lineRange like "Lines 4-12").
- suggestedCode: Complete runnable ${language} code (never wrapped in markdown backticks inside the JSON string).
- antigravityCodexPrompt: A crisp, structured prompt & spec ready to paste into Antigravity, Codex, or GitHub Copilot CLI to extend or test this module, including WCAG 2.1 AA requirements.
- speakableWalkthrough: Natural 3-5 sentence spoken explanation suitable for text-to-speech TalkBack with no markdown symbols or backticks.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: assistSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}') as {
      title?: string;
      plainEnglishSummary?: string;
      visualSteps?: Array<{
        stepNumber?: number;
        title?: string;
        stateSummary?: string;
        visualAnalogy?: string;
        lineRange?: string;
      }>;
      suggestedCode?: string;
      antigravityCodexPrompt?: string;
      speakableWalkthrough?: string;
    };

    res.json({
      title: String(parsed.title || 'Visual Code Walkthrough').trim(),
      plainEnglishSummary: String(parsed.plainEnglishSummary || '').trim(),
      visualSteps: Array.isArray(parsed.visualSteps)
        ? parsed.visualSteps.slice(0, 8).map((step, idx) => ({
            stepNumber: Number(step.stepNumber) || idx + 1,
            title: String(step.title || `Step ${idx + 1}`).trim(),
            stateSummary: String(step.stateSummary || '').trim(),
            visualAnalogy: String(step.visualAnalogy || '').trim(),
            lineRange: String(step.lineRange || 'Full snippet').trim(),
          }))
        : [],
      suggestedCode: String(parsed.suggestedCode || code),
      antigravityCodexPrompt: String(parsed.antigravityCodexPrompt || '').trim(),
      speakableWalkthrough: String(parsed.speakableWalkthrough || parsed.plainEnglishSummary || '').trim(),
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// GitHub repository tree loader (code + .glb/.gltf 3D models)
app.post('/api/github/tree', async (req: Request, res: Response) => {
  try {
    const parsed = parseGitHubRepoSlug(String(req.body.repo || ''));
    if (!parsed) {
      res.status(400).json({
        error: 'Enter a valid GitHub repository like "owner/repo" or "https://github.com/owner/repo".',
      });
      return;
    }

    const token = String(req.body.githubToken || '').trim();
    const headers = buildGitHubHeaders(token);

    let branch = String(req.body.branch || '').trim();
    if (!branch) {
      const repoResp = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`,
        { headers },
      );
      const repoJson = (await repoResp.json()) as { default_branch?: string; message?: string };
      if (!repoResp.ok) {
        res.status(repoResp.status).json({
          error: repoJson.message || `Could not access GitHub repo ${parsed.owner}/${parsed.repo}.`,
        });
        return;
      }
      branch = repoJson.default_branch || 'main';
    }

    const treeResp = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
      { headers },
    );
    const treeJson = (await treeResp.json()) as {
      tree?: Array<{ path?: string; type?: string; size?: number }>;
      message?: string;
    };
    if (!treeResp.ok) {
      res.status(treeResp.status).json({
        error: treeJson.message || `Could not list files on branch "${branch}".`,
      });
      return;
    }

    const codeExt = /\.(html|htm|css|js|jsx|ts|tsx|py|json|md|glsl|sql|txt)$/i;
    const modelExt = /\.(glb|gltf)$/i;

    const allBlobs = (treeJson.tree || [])
      .filter((entry) => entry.type === 'blob' && entry.path)
      .map((entry) => {
        const filePath = String(entry.path);
        const is3DModel = modelExt.test(filePath);
        const isCode = codeExt.test(filePath);
        return {
          path: filePath,
          size: Number(entry.size) || 0,
          is3DModel,
          isCode,
        };
      })
      .filter((item) => item.is3DModel || item.isCode)
      .sort((a, b) => {
        if (a.is3DModel !== b.is3DModel) return a.is3DModel ? -1 : 1;
        return a.path.localeCompare(b.path);
      })
      .slice(0, 250);

    res.json({
      owner: parsed.owner,
      repo: parsed.repo,
      branch,
      files: allBlobs,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Could not fetch GitHub repository tree.',
    });
  }
});

// GitHub single file loader (code text or .glb/.gltf binary)
app.post('/api/github/file', async (req: Request, res: Response) => {
  try {
    const owner = String(req.body.owner || '').trim();
    const repo = String(req.body.repo || '').trim();
    const branch = String(req.body.branch || 'main').trim();
    const filePath = String(req.body.path || '').trim();
    const token = String(req.body.githubToken || '').trim();

    if (!owner || !repo || !filePath) {
      res.status(400).json({ error: 'owner, repo, and path are required.' });
      return;
    }

    const encodedPath = filePath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;
    const resp = await fetch(apiUrl, { headers: buildGitHubHeaders(token) });
    const data = (await resp.json()) as {
      content?: string;
      encoding?: string;
      download_url?: string;
      size?: number;
      message?: string;
    };

    if (!resp.ok) {
      res.status(resp.status).json({
        error: data.message || `Could not load "${filePath}" from GitHub.`,
      });
      return;
    }

    const isBinary = /\.(glb)$/i.test(filePath);
    if (Number(data.size) > 15 * 1024 * 1024) {
      res.status(413).json({ error: 'File exceeds the 15 MB browser preview limit.' });
      return;
    }

    let rawBuffer: Buffer | null = null;
    if (data.content && data.encoding === 'base64') {
      rawBuffer = Buffer.from(data.content.replace(/\s+/g, ''), 'base64');
    } else if (data.download_url) {
      const dlResp = await fetch(data.download_url, { headers: buildGitHubHeaders(token) });
      if (!dlResp.ok) {
        res.status(dlResp.status).json({ error: 'Could not download large file from GitHub.' });
        return;
      }
      rawBuffer = Buffer.from(await dlResp.arrayBuffer());
    }

    if (!rawBuffer) {
      res.status(422).json({ error: 'GitHub file had no readable content.' });
      return;
    }

    if (isBinary) {
      res.json({
        isBinary: true,
        path: filePath,
        mimeType: 'model/gltf-binary',
        base64: rawBuffer.toString('base64'),
      });
      return;
    }

    res.json({
      isBinary: false,
      path: filePath,
      size: rawBuffer.length,
      content: rawBuffer.toString('utf8'),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Could not fetch GitHub file.',
    });
  }
});

// Publish active code snippet as a GitHub Gist using a session PAT
app.post('/api/github/gist', async (req: Request, res: Response) => {
  try {
    const token = String(req.body.githubToken || '').trim();
    const filename = String(req.body.filename || 'studytrack_snippet.html').trim() || 'snippet.txt';
    const content = String(req.body.content || '');
    const description = String(req.body.description || 'Exported from StudyTrack AI Visual Lab').trim();
    const isPublic = Boolean(req.body.isPublic);

    if (!token) {
      res.status(400).json({ error: 'Provide a GitHub Personal Access Token (gist scope) to publish a Gist.' });
      return;
    }
    if (!content.trim()) {
      res.status(400).json({ error: 'Cannot publish an empty snippet.' });
      return;
    }

    const resp = await fetch('https://api.github.com/gists', {
      method: 'POST',
      headers: {
        ...buildGitHubHeaders(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        description,
        public: isPublic,
        files: {
          [filename]: { content },
        },
      }),
    });

    const data = (await resp.json()) as { html_url?: string; id?: string; message?: string };
    if (!resp.ok) {
      res.status(resp.status).json({
        error: data.message || 'GitHub rejected Gist creation. Check token permissions.',
      });
      return;
    }

    res.json({
      id: data.id || '',
      url: data.html_url || '',
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Could not create GitHub Gist.',
    });
  }
});

// Gemini Natural Text-to-Speech (TalkBack & Story Studio) returning WAV audio
app.post('/api/tts/speak', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const text = String(req.body.text || '').trim().slice(0, 3500);
    if (!text) {
      res.status(400).json({ error: 'Provide text to speak aloud.' });
      return;
    }

    const allowedVoices = new Set(['Kore', 'Puck', 'Aoede', 'Charon', 'Fenrir', 'Zephyr']);
    const voiceName = allowedVoices.has(String(req.body.voiceName || ''))
      ? String(req.body.voiceName)
      : 'Kore';
    const style = String(req.body.style || '').trim().slice(0, 260);

    let ttsResp;
    try {
      const contentsPayload = style
        ? ([
            {
              role: 'user',
              parts: [{ text, speechMetadata: { style } }],
            },
          ] as unknown as string)
        : `Read the following study walkthrough clearly and naturally:\n\n${text}`;

      ttsResp = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: contentsPayload,
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });
    } catch {
      ttsResp = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: style ? `[Style direction: ${style}]\n\n${text}` : text,
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });
    }

    const part = ttsResp.candidates?.[0]?.content?.parts?.[0];
    const inlineAudio = part?.inlineData;
    if (!inlineAudio?.data) {
      res.status(502).json({ error: 'TTS model did not return audio output.' });
      return;
    }

    res.json({
      mimeType: inlineAudio.mimeType || 'audio/wav',
      audioBase64: inlineAudio.data,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

const VERIFIED_RESOURCE_ALLOWLIST: Array<{
  title: string;
  url: string;
  category: string;
  keywords: string[];
}> = [
  {
    title: 'W3Schools · Python & Data Science',
    url: 'https://www.w3schools.com/python/',
    category: 'Python & AI',
    keywords: ['python', 'pandas', 'numpy', 'loop', 'function', 'list', 'dict', 'csv', 'file'],
  },
  {
    title: 'W3Schools · Statistics Tutorial',
    url: 'https://www.w3schools.com/statistics/',
    category: 'Statistics',
    keywords: ['statistics', 'stat', 'mean', 'median', 'std', 'variance', 'probability', 'regression', 'bayes', 'distribution', 'p-value', 'correlation'],
  },
  {
    title: 'Khan Academy · Statistics & Probability',
    url: 'https://www.khanacademy.org/math/statistics-probability',
    category: 'Statistics',
    keywords: ['statistics', 'stat', 'probability', 'bayes', 'hypothesis', 'chi', 'anova', 'normal', 'z-score'],
  },
  {
    title: 'StatQuest · Plain-English ML & Stats',
    url: 'https://statquest.org/',
    category: 'Statistics & ML',
    keywords: ['stat', 'machine learning', 'ml', 'pca', 'gradient', 'regression', 'classification', 'neural', 'decision tree'],
  },
  {
    title: 'W3Schools · HTML, CSS & JavaScript',
    url: 'https://www.w3schools.com/',
    category: 'Web Foundations',
    keywords: ['html', 'css', 'javascript', 'js', 'dom', 'flexbox', 'grid', 'web', 'frontend'],
  },
  {
    title: 'MDN Web Docs · Web Development',
    url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development',
    category: 'Web Foundations',
    keywords: ['html', 'css', 'javascript', 'js', 'dom', 'fetch', 'api', 'browser', 'accessibility', 'web'],
  },
  {
    title: 'React Official Docs (react.dev)',
    url: 'https://react.dev/learn',
    category: 'Frontend Frameworks',
    keywords: ['react', 'hook', 'usestate', 'useeffect', 'jsx', 'component', 'props', 'state'],
  },
  {
    title: 'Vite Official Guide',
    url: 'https://vite.dev/guide/',
    category: 'Frontend Frameworks',
    keywords: ['vite', 'react', 'bundler', 'frontend', 'npm', 'typescript'],
  },
  {
    title: 'Angular Official Tutorials',
    url: 'https://angular.dev/tutorials',
    category: 'Frontend Frameworks',
    keywords: ['angular', 'signals', 'typescript', 'component', 'spa'],
  },
  {
    title: 'Node.js Learn Portal',
    url: 'https://nodejs.org/en/learn/getting-started/introduction-to-nodejs',
    category: 'Backend & APIs',
    keywords: ['node', 'nodejs', 'express', 'server', 'backend', 'api', 'npm', 'rest'],
  },
  {
    title: 'W3Schools · SQL Interactive Tutorial',
    url: 'https://www.w3schools.com/sql/',
    category: 'Databases & SQL',
    keywords: ['sql', 'select', 'join', 'database', 'postgres', 'sqlite', 'table', 'query'],
  },
  {
    title: 'SQLBolt · Visual SQL Practice',
    url: 'https://sqlbolt.com/',
    category: 'Databases & SQL',
    keywords: ['sql', 'database', 'join', 'where', 'group by', 'postgres'],
  },
  {
    title: 'Kaggle Learn · Python, Pandas & ML',
    url: 'https://www.kaggle.com/learn',
    category: 'AI & Data Science',
    keywords: ['ai', 'ml', 'machine learning', 'kaggle', 'pandas', 'deep learning', 'python', 'nlp', 'data'],
  },
  {
    title: 'Hugging Face · Transformers & NLP Course',
    url: 'https://huggingface.co/learn',
    category: 'AI & NLP',
    keywords: ['nlp', 'transformer', 'bert', 'llm', 'tokenization', 'embedding', 'hugging face', 'chatbot', 'ai'],
  },
  {
    title: 'Scikit-learn User Guide',
    url: 'https://scikit-learn.org/stable/user_guide.html',
    category: 'AI & ML',
    keywords: ['scikit', 'sklearn', 'regression', 'classification', 'clustering', 'train', 'test', 'model'],
  },
  {
    title: 'Google Colab · Free Python Notebooks',
    url: 'https://colab.research.google.com/',
    category: 'AI & Python Tools',
    keywords: ['colab', 'jupyter', 'notebook', 'python', 'pytorch', 'gpu', 'ai'],
  },
  {
    title: 'CodePen · Interactive UI & CSS Snippets',
    url: 'https://codepen.io/trending',
    category: 'UI Inspiration',
    keywords: ['ui', 'animation', 'css', 'codepen', 'button', 'card', 'theme', 'layout'],
  },
  {
    title: 'Animista · CSS Keyframes Generator',
    url: 'https://animista.net/play/basic',
    category: 'UI Animations',
    keywords: ['animation', 'animista', 'css', 'keyframes', 'transition', 'hover', 'ui', 'button'],
  },
  {
    title: 'Uiverse · Open-Source Animated UI Components',
    url: 'https://uiverse.io/',
    category: 'UI Inspiration',
    keywords: ['button', 'ui', 'theme', 'card', 'toggle', 'css', 'tailwind', 'animation'],
  },
  {
    title: 'GitHub Trending · Open-Source Projects',
    url: 'https://github.com/trending',
    category: 'Open Source',
    keywords: ['github', 'repo', 'open source', 'library', 'code', 'project', 'git'],
  },
];

function matchVerifiedLinksForTopic(
  topic: string,
  question: string,
  extraKeywords: string[] = [],
): Array<{ title: string; url: string; category: string }> {
  const haystack = `${topic} ${question} ${extraKeywords.join(' ')}`.toLowerCase();
  const scored = VERIFIED_RESOURCE_ALLOWLIST.map((item) => {
    let score = 0;
    for (const kw of item.keywords) {
      if (haystack.includes(kw)) score += kw.length > 3 ? 3 : 2;
    }
    return { item, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map(({ item }) => ({ title: item.title, url: item.url, category: item.category }));

  if (scored.length > 0) return scored;
  return [
    {
      title: 'W3Schools · Coding & Statistics Tutorials',
      url: 'https://www.w3schools.com/',
      category: 'Foundations',
    },
    {
      title: 'MDN Web Docs · Web Development',
      url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development',
      category: 'Web Foundations',
    },
    {
      title: 'Kaggle Learn · Free AI & Python Courses',
      url: 'https://www.kaggle.com/learn',
      category: 'AI & Python',
    },
  ];
}

// Auditory Story & Persona Lesson Generator with Memory Continuation
app.post('/api/audio-lesson/generate', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const topic = String(req.body.topic || '').trim().slice(0, 240);
    const courseCode = String(req.body.courseCode || 'ALL').trim().slice(0, 24);
    const persona = String(req.body.persona || 'gossip').trim();
    const learnerStyle = String(req.body.learnerStyle || 'auditory').trim();
    const question = String(req.body.question || '').trim().slice(0, 1200);
    const resumeMode = Boolean(req.body.resumeMode);

    const currentTurns = Array.isArray(req.body.currentTurns) ? req.body.currentTurns.slice(-14) : [];
    const previousSessions = Array.isArray(req.body.previousSessions)
      ? req.body.previousSessions.slice(0, 5)
      : [];
    const lectures = Array.isArray(req.body.lectures) ? req.body.lectures.slice(0, 8) : [];
    const modules = Array.isArray(req.body.modules) ? req.body.modules.slice(0, 8) : [];

    if (!topic && !question && previousSessions.length === 0) {
      res.status(400).json({ error: 'Provide a topic, question, or previous session to continue.' });
      return;
    }

    const personaGuides: Record<string, { label: string; rules: string; ttsStyle: string }> = {
      gossip: {
        label: 'Juicy Gossip / Bestie Tea',
        rules:
          'Explain the concept like a playful, expressive best friend spilling unforgettable "tea" and behind-the-scenes drama between the concepts (e.g., "Okay listen—Mean and Median used to get along until that one Billionaire Outlier crashed the group chat..."). Super relatable, simple everyday words, funny yet 100% technically accurate.',
        ttsStyle:
          'Speak like an expressive, warm friend sharing exciting gossip—vivid pitch changes, playful pauses, clear enunciation, conversational rhythm.',
      },
      mc: {
        label: 'Hype Event MC',
        rules:
          'Explain like a charismatic stage MC hosting a live crowd—call-and-response energy, punchy rhythm, hyping each step of the code, math, or architecture so the listener remembers every move effortlessly.',
        ttsStyle:
          'Deliver with charismatic, rhythmic event MC energy—punchy emphasis on key terms, upbeat pacing, clean crowd-engaging cadence.',
      },
      sports: {
        label: 'World Cup / Olympics Broadcaster',
        rules:
          'Call the concept like high-stakes World Cup or Olympic championship commentary! Variables pass to functions, probabilities compete for the podium, neural nets sprint toward the goal—exciting play-by-play while keeping every technical rule crystal clear.',
        ttsStyle:
          'Deliver with thrilling World Cup / Olympic sports commentator excitement—dynamic build-up, crisp play-by-play clarity, celebratory emphasis on takeaways.',
      },
      storyteller: {
        label: 'Cinematic Storyteller',
        rules:
          'Turn the topic into a short vivid narrative with characters, tension, and an "aha!" resolution so the listener builds an effortless mental movie.',
        ttsStyle:
          'Speak like an engaging documentary/podcast storyteller—warm, smooth, vivid imagery, gentle dramatic pauses.',
      },
      mentor: {
        label: 'Calm Study Friend',
        rules:
          'Speak like a patient, crystal-clear study partner who breaks scary jargon down into everyday English with zero condescension.',
        ttsStyle:
          'Speak calmly, clearly, and encouragingly like a helpful tutor sitting beside the student.',
      },
    };

    const learnerGuides: Record<string, string> = {
      auditory:
        'AUDITORY LEARNER FIT: Use memorable soundbites, rhythmic analogies, verbal step cues ("First... Next... Finally..."), and ask one quick conversational check question at the end.',
      visual:
        'VISUAL LEARNER FIT: Paint concrete mental pictures, spatial shapes, flow arrows, and clear layout imagery so the learner can picture it in their head immediately.',
      hands_on:
        'HANDS-ON BUILDER FIT: Include a tiny 3–6 line runnable mini-experiment or quick step they can immediately test in Python, JS, HTML/CSS, or SQL.',
      reading:
        'STRUCTURED READER FIT: Organize the written breakdown with crisp numbered takeaways, clear definitions, and quick reference rules.',
    };

    const chosenPersona = personaGuides[persona] || personaGuides.gossip;
    const chosenLearnerGuide = learnerGuides[learnerStyle] || learnerGuides.auditory;

    const memoryContext = previousSessions
      .map((s: Record<string, unknown>, i: number) => {
        const sTurns = Array.isArray(s.turns) ? s.turns.slice(-4) : [];
        const snippets = sTurns
          .map(
            (t: Record<string, unknown>) =>
              `  - ${t.role === 'user' ? 'Student' : 'Tutor'}: ${String(t.text || '').slice(0, 260)}`,
          )
          .join('\n');
        return `Saved Session ${i + 1}: "${String(s.title || s.topic || 'Session')}" (Topic: ${String(s.topic || '')}, Course: ${String(s.courseCode || 'ALL')})\nSummary: ${String(s.lastSummary || '')}\nRecent turns:\n${snippets}`;
      })
      .join('\n\n');

    const currentHistoryBlock = currentTurns
      .map(
        (t: Record<string, unknown>) =>
          `${t.role === 'user' ? 'Student' : 'Tutor'}: ${String(t.text || '').slice(0, 500)}`,
      )
      .join('\n');

    const materialsSnippet = [
      ...lectures
        .filter((l: Record<string, unknown>) => courseCode === 'ALL' || l.courseCode === courseCode)
        .slice(0, 3)
        .map(
          (l: Record<string, unknown>) =>
            `Lecture (${String(l.courseCode || '')}): ${String(l.title || '')} — ${String(l.plainEnglishSummary || '').slice(0, 350)}`,
        ),
      ...modules
        .filter((m: Record<string, unknown>) => courseCode === 'ALL' || m.courseCode === courseCode)
        .slice(0, 3)
        .map(
          (m: Record<string, unknown>) =>
            `Module (${String(m.courseCode || '')}): ${String(m.title || '')} — ${String(m.overview || '').slice(0, 350)}`,
        ),
    ].join('\n');

    const audioLessonSchema = {
      type: Type.OBJECT,
      properties: {
        sessionTitle: { type: Type.STRING },
        spokenScript: { type: Type.STRING },
        writtenBreakdown: { type: Type.STRING },
        memorySummary: { type: Type.STRING },
        topicKeywords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        followUpPrompts: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        'sessionTitle',
        'spokenScript',
        'writtenBreakdown',
        'memorySummary',
        'topicKeywords',
        'followUpPrompts',
      ],
    };

    const prompt = `You are StudyTrack AI's engaging Voice Story Coach.

ACTIVE DELIVERY PERSONA: ${chosenPersona.label}
${chosenPersona.rules}

LEARNER STYLE ACCOMMODATION:
${chosenLearnerGuide}

STRICT RULES FOR "spokenScript":
- Write specifically to be SPOKEN ALOUD by text-to-speech!
- NO markdown asterisks (**), NO hashtags (##), NO backticks (\`), NO raw LaTeX slashes (say "x squared" or "the probability of A given B", never "\\frac{...}").
- Keep it punchy, warm, crystal clear, and engaging (roughly 140–240 words so audio generates quickly and keeps attention high).
- If the student asks to "begin where we left off", "continue", or references a past topic, explicitly acknowledge the exact last concept from MEMORY CONTEXT below and seamlessly teach the very next logical concept!

STRICT RULES FOR "writtenBreakdown":
- Clean, scannable study notes in Markdown (with short runnable code block or key formula if helpful) matching the spoken explanation, plus 1 tiny quick check question.

STRICT RULES FOR "memorySummary":
- 1–2 concise sentences capturing what concepts we just mastered and what logical next concept comes next so future sessions can pick up right where we left off.

COURSE MATERIALS CONTEXT:
${materialsSnippet || 'General Computer Science, Statistics, AI & Full-Stack Web Development'}

SAVED CONVERSATION MEMORY (MOST RECENT FIRST):
${memoryContext || 'None yet — this is a fresh session.'}

CURRENT SESSION CONVERSATION SO FAR:
${currentHistoryBlock || 'No turns in current session yet.'}

CURRENT TOPIC FOCUS: ${topic || 'Resume from previous session'}
COURSE: ${courseCode}
RESUME REQUESTED: ${resumeMode ? 'YES — Explicitly reconnect to saved session memory and advance to the next step!' : 'NO'}
STUDENT INPUT / QUESTION: ${question || (resumeMode ? 'Let us begin right where we left off last time!' : `Explain ${topic} in a simple, unforgettable way.`)}`;

    const response = await generateContentResilient({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: audioLessonSchema,
        temperature: 0.65,
      },
    });

    const rawText = (response.text ?? '{}')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '');
    const parsed = JSON.parse(rawText || '{}') as {
      sessionTitle: string;
      spokenScript: string;
      writtenBreakdown: string;
      memorySummary: string;
      topicKeywords?: string[];
      followUpPrompts?: string[];
    };

    const recommendedLinks = matchVerifiedLinksForTopic(
      topic || parsed.sessionTitle,
      question,
      Array.isArray(parsed.topicKeywords) ? parsed.topicKeywords : [],
    );

    res.json({
      sessionTitle: String(parsed.sessionTitle || topic || 'Audio Lesson').slice(0, 180),
      spokenScript: String(parsed.spokenScript || '').trim(),
      writtenBreakdown: String(parsed.writtenBreakdown || '').trim(),
      memorySummary: String(parsed.memorySummary || '').trim(),
      followUpPrompts: Array.isArray(parsed.followUpPrompts)
        ? parsed.followUpPrompts.slice(0, 3).map(String)
        : [],
      recommendedLinks,
      ttsStyle: chosenPersona.ttsStyle,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

const OMNI_TAXONOMY_FOLDERS = [
  'Work',
  'School',
  'Code',
  'Images',
  'Receipts',
  'Passwords',
  'Links',
  'Contacts',
  'Addresses',
  'Meeting Notes',
  'Screenshots',
  'AI Chat',
] as const;

// AI Meeting Assistant: Real-Time "What did they just say?" Live HUD Query
app.post('/api/meetings/live-ask', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const question = String(req.body.question || '').trim().slice(0, 1000);
    const platform = String(req.body.platform || 'Google Meet').trim().slice(0, 60);
    const meetingTitle = String(req.body.meetingTitle || 'Live Meeting').trim().slice(0, 200);
    const captions = Array.isArray(req.body.captions) ? req.body.captions.slice(-80) : [];
    const slideNotes = Array.isArray(req.body.slideNotes) ? req.body.slideNotes.slice(-20) : [];

    if (!question) {
      res.status(400).json({ error: 'Ask a live question about the meeting.' });
      return;
    }

    const transcriptBlock = captions
      .map(
        (c: Record<string, unknown>) =>
          `[${String(c.timestamp || '00:00')}] ${String(c.speaker || 'Speaker')}: ${String(c.text || '').slice(0, 500)}`,
      )
      .join('\n');

    const slidesBlock = slideNotes
      .map(
        (s: Record<string, unknown>) =>
          `[${String(s.timestamp || '00:00')}] ${String(s.title || 'Slide')}: ${String(s.caption || '').slice(0, 300)}`,
      )
      .join('\n');

    const liveAskSchema = {
      type: Type.OBJECT,
      properties: {
        answer: {
          type: Type.STRING,
          description: 'Direct, concise real-time answer to the live call question.',
        },
        keyDecisions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Decisions relevant to the question or made recently.',
        },
        urgentDeadlines: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Deadlines, dates, or deliverables mentioned in the transcript.',
        },
        relevantQuotes: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Short speaker-attributed snippets backing up the answer.',
        },
      },
      required: ['answer', 'keyDecisions', 'urgentDeadlines', 'relevantQuotes'],
    };

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Meeting: ${meetingTitle} (${platform})\n\nLive Captions:\n${transcriptBlock || '(No captions captured yet.)'}\n\nCaptured Slides:\n${slidesBlock || '(No slides captured yet.)'}\n\nLive User Question: ${question}`,
      config: {
        systemInstruction:
          'You are a real-time AI Meeting Assistant HUD embedded inside a live call. Answer "What did they just say?" and live decision/deadline questions with crisp, accurate precision based strictly on the provided captions and slides. If the transcript does not mention something yet, state that clearly.',
        responseMimeType: 'application/json',
        responseSchema: liveAskSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    res.json({
      answer: String(parsed.answer || 'No matching details were captured in the live transcript yet.'),
      keyDecisions: Array.isArray(parsed.keyDecisions) ? parsed.keyDecisions.map(String).slice(0, 8) : [],
      urgentDeadlines: Array.isArray(parsed.urgentDeadlines) ? parsed.urgentDeadlines.map(String).slice(0, 8) : [],
      relevantQuotes: Array.isArray(parsed.relevantQuotes) ? parsed.relevantQuotes.map(String).slice(0, 5) : [],
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// AI Meeting Assistant: Transcribe Audio Chunk / Upload with Speaker Diarization & Decision/Action Badges
app.post('/api/meetings/transcribe-audio', upload.single('audio'), async (req: Request, res: Response) => {
  const uploaded = req.file;
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }
    if (!uploaded) {
      res.status(400).json({ error: 'Attach a meeting audio recording to transcribe.' });
      return;
    }

    const sttProvider = String(req.body.sttProvider || 'Whisper V3').trim().slice(0, 40);
    const diarizationEnabled = String(req.body.diarizationEnabled ?? 'true') !== 'false';
    const teacherName = String(req.body.teacherName || '').trim().slice(0, 80);
    const accentBridge = String(req.body.accentBridge ?? 'true') !== 'false';
    const courseCode = String(req.body.courseCode || '').trim().slice(0, 24);
    const rawBuf = fs.readFileSync(uploaded.path);
    if (rawBuf.length > 18 * 1024 * 1024) {
      res.status(413).json({ error: 'Meeting audio chunk must be 18 MB or smaller.' });
      return;
    }
    const mimeType = uploaded.mimetype && uploaded.mimetype.startsWith('audio/')
      ? uploaded.mimetype
      : 'audio/webm';

    const captionSchema = {
      type: Type.OBJECT,
      properties: {
        segments: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              timestamp: { type: Type.STRING },
              speaker: { type: Type.STRING },
              text: { type: Type.STRING },
              isDecision: { type: Type.BOOLEAN },
              isActionItem: { type: Type.BOOLEAN },
            },
            required: ['timestamp', 'speaker', 'text', 'isDecision', 'isActionItem'],
          },
        },
      },
      required: ['segments'],
    };

    const accentHint = accentBridge
      ? ` The lecturer${teacherName ? ` (${teacherName})` : ''} may speak with a fast-paced Indian / South Asian English accent teaching STEM subjects (${courseCode || 'Python, Discrete Math, AI, Statistics'}). Carefully preserve technical terms (e.g., tuple, boolean, recursion, modulo, bijection, predicate, dictionary, NumPy, Pandas, matrix, lambda, indentation) in clear standard English without phonetic typos.`
      : '';

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: {
        parts: [
          {
            inlineData: {
              data: rawBuf.toString('base64'),
              mimeType,
            },
          },
          {
            text: `Transcribe this meeting audio accurately using ${sttProvider}-grade punctuation and formatting.${accentHint} ${
              diarizationEnabled
                ? `Enable speaker diarization: separate distinct speakers as ${teacherName ? `"${teacherName} (Teacher)"` : '"Teacher"'} and "Student" or by name if spoken.`
                : 'Label all turns as "Meeting Audio".'
            } Flag isDecision=true when a key concept rule or group decision is stated, and isActionItem=true when homework, a task, or a deadline is assigned.`,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are a high-accuracy classroom & meeting transcription and accent-bridging engine. Return clean, crystal-clear standard English speaker-identified caption segments with timestamps (MM:SS) and boolean tags for key decisions and action/homework items.',
        responseMimeType: 'application/json',
        responseSchema: captionSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    const segments = Array.isArray(parsed.segments)
      ? parsed.segments.slice(0, 50).map((seg: Record<string, unknown>, idx: number) => ({
          id: `cap_${Date.now()}_${idx}`,
          timestamp: String(seg.timestamp || '00:00').slice(0, 16),
          speaker: String(seg.speaker || (diarizationEnabled ? teacherName || 'Speaker 1' : 'Meeting Audio')).slice(0, 60),
          text: String(seg.text || '').trim().slice(0, 800),
          isDecision: Boolean(seg.isDecision),
          isActionItem: Boolean(seg.isActionItem),
        })).filter((s: { text: string }) => s.text.length > 0)
      : [];

    res.json({ segments });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  } finally {
    if (uploaded?.path) {
      safeUnlink(uploaded.path);
    }
  }
});

// AI Classroom Bridge: Vision OCR, Code Extraction, Plain-English Screen Explanation & Instant Flashcards
app.post('/api/meetings/analyze-slide', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const imageBase64 = typeof req.body.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const mimeType = typeof req.body.mimeType === 'string' && req.body.mimeType.startsWith('image/')
      ? req.body.mimeType
      : 'image/jpeg';
    const courseCode = String(req.body.courseCode || 'GENERAL').trim().slice(0, 24);
    const teacherName = String(req.body.teacherName || 'Teacher').trim().slice(0, 80);
    const meetingTitle = String(req.body.meetingTitle || 'Live Class').trim().slice(0, 160);
    const recentTranscript = String(req.body.recentTranscript || '').trim().slice(0, 2500);

    if (!imageBase64) {
      res.status(400).json({ error: 'A captured slide or screen image is required.' });
      return;
    }
    if (imageBase64.length > 10 * 1024 * 1024) {
      res.status(413).json({ error: 'Slide image is too large (max 7.5 MB).' });
      return;
    }

    const slideVisionSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Short 3-8 word title describing what is shown on the teacher screen.' },
        plainEnglishExplanation: {
          type: Type.STRING,
          description: 'Clear, beginner-friendly 2-4 sentence plain-English explanation of what the teacher is demonstrating on screen, bridging any dense math/code notation.',
        },
        extractedText: {
          type: Type.STRING,
          description: 'Accurate OCR transcription of visible slide headings, bullet points, definitions, or math formulas (use KaTeX LaTeX for math).',
        },
        hasCode: { type: Type.BOOLEAN },
        extractedCode: {
          type: Type.STRING,
          description: 'Clean runnable source code visible in IDE/Jupyter/slide/terminal (NO markdown backticks), or empty string if no code is visible.',
        },
        codeLanguage: { type: Type.STRING, description: 'Lowercase language name like python, sql, javascript, bash, or text.' },
        flashcards: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              front: { type: Type.STRING },
              back: { type: Type.STRING },
              hint: { type: Type.STRING },
            },
            required: ['front', 'back', 'hint'],
          },
          description: '1 to 3 high-yield active-recall flashcards for key terms, formulas, or syntax shown on this screen.',
        },
      },
      required: ['title', 'plainEnglishExplanation', 'extractedText', 'hasCode', 'extractedCode', 'codeLanguage', 'flashcards'],
    };

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: {
        parts: [
          { inlineData: { data: imageBase64, mimeType } },
          {
            text: `Course: ${courseCode} | Teacher: ${teacherName} | Class: ${meetingTitle}\nRecent Spoken Context:\n${recentTranscript || '(none yet)'}\n\nInspect this live screen capture from the teacher's shared screen. Extract all visible text/formulas (OCR), copy any visible Python/programming code cleanly without markdown fences, explain what is happening on screen in crystal-clear plain English for a visual learner, and generate 1-3 active-recall flashcards for the most important concepts shown.`,
          },
        ],
      },
      config: {
        systemInstruction:
          `You are a real-time Visual Classroom Bridge assistant helping an AI Associate Degree student understand fast-paced Python, Discrete Math, and AI lectures. Read every word, diagram, formula, and code line on screen accurately.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: slideVisionSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    const flashcards = Array.isArray(parsed.flashcards)
      ? parsed.flashcards.slice(0, 3).map((fc: Record<string, unknown>, idx: number) => ({
          id: `fc_slide_${Date.now()}_${idx}`,
          front: String(fc.front || '').trim().slice(0, 240),
          back: String(fc.back || '').trim().slice(0, 750),
          hint: String(fc.hint || '').trim().slice(0, 240),
          courseCode: courseCode || 'GENERAL',
        })).filter((f: { front: string; back: string }) => f.front && f.back)
      : [];

    res.json({
      title: String(parsed.title || 'Captured Teacher Screen').trim().slice(0, 140),
      plainEnglishExplanation: String(parsed.plainEnglishExplanation || '').trim().slice(0, 1200),
      extractedText: String(parsed.extractedText || '').trim().slice(0, 2000),
      hasCode: Boolean(parsed.hasCode && String(parsed.extractedCode || '').trim()),
      extractedCode: String(parsed.extractedCode || '').replace(/^```[a-zA-Z]*\n?|```$/g, '').trim().slice(0, 3000),
      codeLanguage: String(parsed.codeLanguage || 'python').trim().toLowerCase().slice(0, 24),
      flashcards,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// AI Classroom Bridge: Teacher Chat Watcher & Code Collector
app.post('/api/meetings/extract-teacher-chat', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const rawChatText = String(req.body.rawChatText || '').trim().slice(0, 12000);
    const teacherName = String(req.body.teacherName || '').trim().slice(0, 100);
    const courseCode = String(req.body.courseCode || 'GENERAL').trim().slice(0, 24);
    const meetingTitle = String(req.body.meetingTitle || 'Live Class').trim().slice(0, 160);

    if (!rawChatText) {
      res.status(400).json({ error: 'Paste meeting chat text or a teacher chat message first.' });
      return;
    }

    const chatSchema = {
      type: Type.OBJECT,
      properties: {
        entries: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              sender: { type: Type.STRING },
              timestamp: { type: Type.STRING },
              isTeacher: { type: Type.BOOLEAN },
              summaryNote: { type: Type.STRING, description: 'Clean plain-English note capturing what the teacher typed.' },
              extractedCode: { type: Type.STRING, description: 'Exact clean code pasted in chat (no markdown backticks), or empty string.' },
              codeLanguage: { type: Type.STRING },
            },
            required: ['sender', 'timestamp', 'isTeacher', 'summaryNote', 'extractedCode', 'codeLanguage'],
          },
        },
        flashcards: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              front: { type: Type.STRING },
              back: { type: Type.STRING },
              hint: { type: Type.STRING },
            },
            required: ['front', 'back', 'hint'],
          },
        },
        actionItems: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING },
              assignee: { type: Type.STRING },
              dueDate: { type: Type.STRING },
            },
            required: ['text', 'assignee', 'dueDate'],
          },
        },
      },
      required: ['entries', 'flashcards', 'actionItems'],
    };

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Course: ${courseCode} | Meeting: ${meetingTitle}\nTarget Teacher Name to Watch: ${teacherName || '(auto-detect instructor/host)'}\n\nRaw Meeting Chat:\n${rawChatText}`,
      config: {
        systemInstruction:
          `You are a Meeting Chat Watcher for a student. Focus heavily on messages sent by "${teacherName || 'the teacher/lecturer'}" (match partial names, initials, or "Host"/"Instructor" flexibly). Ignore casual student greetings like "good morning" or "present". For every substantive teacher message (or any shared code/link/homework), preserve the exact code cleanly in extractedCode without markdown backticks, write a crisp plain-English study note in summaryNote, and extract any flashcards or homework action items.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: chatSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    const entries = Array.isArray(parsed.entries)
      ? parsed.entries.slice(0, 20).map((e: Record<string, unknown>, idx: number) => ({
          id: `tchat_${Date.now()}_${idx}`,
          sender: String(e.sender || teacherName || 'Teacher').trim().slice(0, 80),
          timestamp: String(e.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })).slice(0, 24),
          isTeacher: Boolean(e.isTeacher),
          text: String(e.summaryNote || '').trim().slice(0, 1200),
          summaryNote: String(e.summaryNote || '').trim().slice(0, 1200),
          extractedCode: String(e.extractedCode || '').replace(/^```[a-zA-Z]*\n?|```$/g, '').trim().slice(0, 3000),
          codeLanguage: String(e.codeLanguage || 'python').trim().toLowerCase().slice(0, 24),
          savedToNotes: false,
        })).filter((e: { text: string; extractedCode: string }) => e.text || e.extractedCode)
      : [];

    const flashcards = Array.isArray(parsed.flashcards)
      ? parsed.flashcards.slice(0, 5).map((fc: Record<string, unknown>, idx: number) => ({
          id: `fc_chat_${Date.now()}_${idx}`,
          front: String(fc.front || '').trim().slice(0, 240),
          back: String(fc.back || '').trim().slice(0, 750),
          hint: String(fc.hint || '').trim().slice(0, 240),
          courseCode: courseCode || 'GENERAL',
        })).filter((f: { front: string; back: string }) => f.front && f.back)
      : [];

    const actionItems = Array.isArray(parsed.actionItems)
      ? parsed.actionItems.slice(0, 10).map((a: Record<string, unknown>, idx: number) => ({
          id: `act_chat_${Date.now()}_${idx}`,
          text: String(a.text || '').trim().slice(0, 400),
          assignee: String(a.assignee || 'Me').trim().slice(0, 80),
          dueDate: String(a.dueDate || 'TBD').trim().slice(0, 32),
          completed: false,
        })).filter((a: { text: string }) => a.text)
      : [];

    res.json({ entries, flashcards, actionItems });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// AI Classroom Bridge: Real-Time Accent Clarifier + Auto-Flashcards + Live Mind Map + Visual Study Poster
app.post('/api/meetings/live-bridge', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const meetingTitle = String(req.body.meetingTitle || 'Live Class').trim().slice(0, 160);
    const courseCode = String(req.body.courseCode || 'GENERAL').trim().slice(0, 24);
    const teacherName = String(req.body.teacherName || 'Teacher').trim().slice(0, 80);
    const accentBridgeEnabled = Boolean(req.body.accentBridgeEnabled ?? true);
    const includePoster = Boolean(req.body.includePoster ?? true);
    const captions = Array.isArray(req.body.captions) ? req.body.captions.slice(-140) : [];
    const slideNotes = Array.isArray(req.body.slideNotes) ? req.body.slideNotes.slice(-20) : [];
    const teacherChats = Array.isArray(req.body.teacherChats) ? req.body.teacherChats.slice(-25) : [];
    const existingFronts = Array.isArray(req.body.existingFlashcardFronts)
      ? req.body.existingFlashcardFronts.map(String).slice(-30)
      : [];

    const transcriptText = captions
      .map((c: Record<string, unknown>) => `[${String(c.timestamp || '00:00')}] ${String(c.speaker || 'Speaker')}: ${String(c.text || '').slice(0, 500)}`)
      .join('\n');
    const slidesText = slideNotes
      .map((s: Record<string, unknown>) => `[${String(s.timestamp || '00:00')}] ${String(s.title || 'Slide')}: ${String(s.plainEnglishExplanation || s.caption || '')}\nOCR: ${String(s.extractedText || '').slice(0, 400)}\nCode: ${String(s.extractedCode || '').slice(0, 500)}`)
      .join('\n---\n');
    const chatText = teacherChats
      .map((t: Record<string, unknown>) => `[${String(t.timestamp || '00:00')}] ${String(t.sender || teacherName)}: ${String(t.text || '')}${t.extractedCode ? `\nCode:\n${String(t.extractedCode).slice(0, 500)}` : ''}`)
      .join('\n');

    if (!transcriptText.trim() && !slidesText.trim() && !chatText.trim()) {
      res.status(400).json({ error: 'Capture captions, a screen slide, or teacher chat first so the Live Bridge can analyze your class.' });
      return;
    }

    const bridgeSchema = {
      type: Type.OBJECT,
      properties: {
        clarifiedTakeaways: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '2 to 4 crystal-clear plain-English bullets translating what the teacher is teaching right now (fixing any accent/STT confusion).',
        },
        newFlashcards: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              front: { type: Type.STRING },
              back: { type: Type.STRING },
              hint: { type: Type.STRING },
            },
            required: ['front', 'back', 'hint'],
          },
          description: '2 to 5 active-recall flashcards for key terms, Python syntax, or Discrete Math definitions introduced so far (avoid duplicates of already created fronts).',
        },
        keyConcepts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              term: { type: Type.STRING },
              plainEnglish: { type: Type.STRING },
              analogy: { type: Type.STRING },
              codeOrFormula: { type: Type.STRING },
            },
            required: ['term', 'plainEnglish', 'analogy', 'codeOrFormula'],
          },
        },
        classQa: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              answer: { type: Type.STRING },
            },
            required: ['question', 'answer'],
          },
          description: 'Questions asked in class and their plain-English answers.',
        },
        mindMap: {
          type: Type.OBJECT,
          properties: {
            rootTitle: { type: Type.STRING },
            rootSummary: { type: Type.STRING },
            branches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  courseCode: { type: Type.STRING },
                  children: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        detail: { type: Type.STRING },
                      },
                      required: ['label', 'detail'],
                    },
                  },
                },
                required: ['title', 'summary', 'courseCode', 'children'],
              },
            },
          },
          required: ['rootTitle', 'rootSummary', 'branches'],
        },
        studyPoster: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            tagline: { type: Type.STRING },
            courseLabel: { type: Type.STRING },
            bigIdea: { type: Type.STRING },
            pillars: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  keyFormulaOrCode: { type: Type.STRING },
                },
                required: ['title', 'summary', 'keyFormulaOrCode'],
              },
            },
            memoryHooks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  hook: { type: Type.STRING },
                },
                required: ['term', 'hook'],
              },
            },
            workedExample: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                steps: { type: Type.ARRAY, items: { type: Type.STRING } },
                codeOrMath: { type: Type.STRING },
              },
              required: ['title', 'steps', 'codeOrMath'],
            },
            homeworkSpotlight: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['headline', 'tagline', 'courseLabel', 'bigIdea', 'pillars', 'memoryHooks', 'workedExample', 'homeworkSpotlight'],
        },
      },
      required: ['clarifiedTakeaways', 'newFlashcards', 'keyConcepts', 'classQa', 'mindMap', 'studyPoster'],
    };

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Class: ${meetingTitle} | Course: ${courseCode} | Teacher: ${teacherName}\nAccent & Plain-English Bridge Active: ${accentBridgeEnabled ? 'YES — carefully untangle Indian/South Asian English speech-to-text quirks or dense technical phrasing into crystal-clear visual explanations.' : 'Standard'}\nAlready Generated Flashcards (skip duplicates): ${JSON.stringify(existingFronts)}\n\nLive Spoken Transcript:\n${transcriptText.slice(0, 14000) || '(none)'}\n\nCaptured Screen Slides & Code:\n${slidesText.slice(0, 6000) || '(none)'}\n\nTeacher Chat Messages & Code:\n${chatText.slice(0, 4000) || '(none)'}`,
      config: {
        systemInstruction:
          `You are a real-time NotebookLM-style Visual Classroom Bridge for a visual learner taking Python, Discrete Math, and AI classes. In real time, bridge comprehension gaps by: (1) turning raw/accented speech into crystal-clear plain-English takeaways, (2) creating crisp active-recall flashcards for key concepts, (3) building a connected interactive Mind Map, and (4) ${includePoster ? 'designing a rich, scannable one-page Visual Study Poster with pillars, memory hooks, and a worked step-by-step example.' : 'updating the Study Poster summary.'}${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: bridgeSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    const newFlashcards = Array.isArray(parsed.newFlashcards)
      ? parsed.newFlashcards.slice(0, 8).map((fc: Record<string, unknown>, idx: number) => ({
          id: `fc_live_${Date.now()}_${idx}`,
          front: String(fc.front || '').trim().slice(0, 240),
          back: String(fc.back || '').trim().slice(0, 750),
          hint: String(fc.hint || '').trim().slice(0, 240),
          courseCode: courseCode || 'GENERAL',
        })).filter((f: { front: string; back: string }) => f.front && f.back)
      : [];

    res.json({
      clarifiedTakeaways: Array.isArray(parsed.clarifiedTakeaways) ? parsed.clarifiedTakeaways.map(String).slice(0, 6) : [],
      newFlashcards,
      keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts.slice(0, 12) : [],
      classQa: Array.isArray(parsed.classQa) ? parsed.classQa.slice(0, 12) : [],
      mindMap: parsed.mindMap || { rootTitle: meetingTitle, rootSummary: '', branches: [] },
      studyPoster: parsed.studyPoster || null,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// AI Classroom Bridge: "Explain Further Until It Clicks" Deep-Dive Tutor
app.post('/api/meetings/explain-further', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const conceptOrQuestion = String(req.body.conceptOrQuestion || '').trim().slice(0, 1000);
    const mode = String(req.body.mode || 'simpler').trim();
    const courseCode = String(req.body.courseCode || 'GENERAL').trim().slice(0, 24);
    const teacherName = String(req.body.teacherName || 'the teacher').trim().slice(0, 80);
    const meetingContext = String(req.body.meetingContext || '').trim().slice(0, 12000);
    const history = Array.isArray(req.body.history) ? req.body.history.slice(-6) : [];

    if (!conceptOrQuestion) {
      res.status(400).json({ error: 'Ask a question or pick a concept to explain further.' });
      return;
    }

    const modeDirectives: Record<string, string> = {
      simpler: 'Explain like I am learning this for the very first time—zero jargon without defining it immediately, super clear short sentences.',
      analogy: 'Explain using a vivid real-world visual analogy (like everyday life, cooking, traffic, or building blocks) and map each piece of the analogy back to the technical concept.',
      python_walkthrough: 'Walk through a tiny, runnable Python example line by line so the student sees exact inputs, variables, and outputs.',
      math_step_by_step: 'Break down the Discrete Math / logic / probability formula one tiny algebraic or truth-table step at a time using clean KaTeX LaTeX.',
      custom: 'Answer the student’s exact follow-up patiently and visually.',
    };

    const explainSchema = {
      type: Type.OBJECT,
      properties: {
        explanation: { type: Type.STRING },
        visualSteps: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '3 to 5 bite-sized visual steps the student can follow in order.',
        },
        codeOrFormula: { type: Type.STRING },
        checkQuestion: { type: Type.STRING, description: 'One quick friendly self-check question so the student can verify they understood.' },
        checkHint: { type: Type.STRING },
      },
      required: ['explanation', 'visualSteps', 'codeOrFormula', 'checkQuestion', 'checkHint'],
    };

    const historyText = history
      .map((h: Record<string, unknown>) => `${String(h.role || 'student')}: ${String(h.text || '').slice(0, 600)}`)
      .join('\n');

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Course: ${courseCode} | Teacher: ${teacherName}\nExplanation Style: ${modeDirectives[mode] || modeDirectives.simpler}\n\nClass Meeting Context:\n${meetingContext || '(general class topic)'}\n\nPrior Follow-Up:\n${historyText || '(first question)'}\n\nStudent asks: ${conceptOrQuestion}`,
      config: {
        systemInstruction:
          `You are a warm, infinitely patient visual-learner tutor bridging a student’s understanding after a live class. Never make the student feel rushed. Give crystal-clear visual steps, concrete Python or Discrete Math examples, and one quick understanding check.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: explainSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    res.json({
      explanation: String(parsed.explanation || '').trim(),
      visualSteps: Array.isArray(parsed.visualSteps) ? parsed.visualSteps.map(String).slice(0, 6) : [],
      codeOrFormula: String(parsed.codeOrFormula || '').trim(),
      checkQuestion: String(parsed.checkQuestion || '').trim(),
      checkHint: String(parsed.checkHint || '').trim(),
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// AI Classroom Bridge: "Quiz Me Until I Get It Correct" Adaptive Mastery Drill
app.post('/api/meetings/mastery-drill', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const action = String(req.body.action || 'generate').trim();
    const courseCode = String(req.body.courseCode || 'GENERAL').trim().slice(0, 24);
    const meetingContext = String(req.body.meetingContext || '').trim().slice(0, 14000);

    if (action === 'generate') {
      if (!meetingContext) {
        res.status(400).json({ error: 'Need class transcript, slides, or concepts first to generate a Mastery Drill.' });
        return;
      }

      const genSchema = {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                concept: { type: Type.STRING },
                prompt: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
                hint: { type: Type.STRING },
                plainEnglishExplanation: { type: Type.STRING },
                codeOrMath: { type: Type.STRING },
              },
              required: ['concept', 'prompt', 'options', 'correctIndex', 'hint', 'plainEnglishExplanation', 'codeOrMath'],
            },
            description: '4 to 6 high-impact concept-mastery questions (each with 4 clear choices).',
          },
        },
        required: ['questions'],
      };

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Course: ${courseCode}\n\nClass Meeting Material (Transcript, Slides, Code, Teacher Chat):\n${meetingContext}`,
        config: {
          systemInstruction:
            `You are a mastery-focused tutor building a "Quiz Me Until I Get It Correct" drill from this exact class. Create 5 practical, crystal-clear 4-option multiple-choice questions testing real understanding (Python code output, Discrete Math logic/proofs, AI concepts). Each question must focus on one distinct concept, include a gentle hint, and have an encouraging plain-English explanation.${LATEX_GUIDANCE}`,
          responseMimeType: 'application/json',
          responseSchema: genSchema,
        },
      });

      const parsed = JSON.parse(response.text ?? '{}');
      const questions = Array.isArray(parsed.questions)
        ? parsed.questions.slice(0, 6).map((q: Record<string, unknown>, idx: number) => {
            const opts = Array.isArray(q.options) ? q.options.map(String).slice(0, 4) : [];
            const correctIndex = Math.max(0, Math.min(Math.max(0, opts.length - 1), Number(q.correctIndex) || 0));
            return {
              id: `mq_${Date.now()}_${idx}`,
              concept: String(q.concept || `Concept ${idx + 1}`).trim().slice(0, 120),
              prompt: String(q.prompt || '').trim(),
              options: opts,
              correctIndex,
              hint: String(q.hint || '').trim(),
              plainEnglishExplanation: String(q.plainEnglishExplanation || '').trim(),
              codeOrMath: String(q.codeOrMath || '').trim(),
            };
          }).filter((q: { prompt: string; options: string[] }) => q.prompt && q.options.length >= 2)
        : [];

      res.json({ questions });
      return;
    }

    if (action === 'evaluate') {
      const question = req.body.question as Record<string, unknown> | undefined;
      const selectedOptionIndex = typeof req.body.selectedOptionIndex === 'number' ? req.body.selectedOptionIndex : null;
      const typedAnswer = String(req.body.typedAnswer || '').trim().slice(0, 1500);
      const attemptNumber = Math.max(1, Number(req.body.attemptNumber) || 1);

      if (!question || !question.prompt) {
        res.status(400).json({ error: 'Question context is required to grade your answer.' });
        return;
      }

      const evalSchema = {
        type: Type.OBJECT,
        properties: {
          mastered: { type: Type.BOOLEAN, description: 'True ONLY if the student clearly answered correctly and understood the concept.' },
          feedback: { type: Type.STRING, description: 'Warm, plain-English feedback explaining why the answer is right or gently clarifying the misconception.' },
          coachingStep: { type: Type.STRING, description: 'A tiny step-by-step visual clue or analogy if mastered=false, or a celebratory reinforcement if mastered=true.' },
          retryQuestion: {
            type: Type.OBJECT,
            properties: {
              concept: { type: Type.STRING },
              prompt: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctIndex: { type: Type.INTEGER },
              hint: { type: Type.STRING },
              plainEnglishExplanation: { type: Type.STRING },
              codeOrMath: { type: Type.STRING },
            },
            required: ['concept', 'prompt', 'options', 'correctIndex', 'hint', 'plainEnglishExplanation', 'codeOrMath'],
            description: 'If mastered=false, provide a fresh, slightly simpler retry question on the EXACT SAME concept so the student can prove they now understand it.',
          },
        },
        required: ['mastered', 'feedback', 'coachingStep', 'retryQuestion'],
      };

      const opts = Array.isArray(question.options) ? question.options.map(String) : [];
      const chosenText =
        selectedOptionIndex !== null && opts[selectedOptionIndex]
          ? `Selected Option ${selectedOptionIndex + 1}: "${opts[selectedOptionIndex]}"`
          : `Typed Explanation: "${typedAnswer}"`;

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Course: ${courseCode} | Attempt #${attemptNumber}\nConcept: ${String(question.concept || '')}\nQuestion: ${String(question.prompt || '')}\nOptions: ${JSON.stringify(opts)}\nExpected Correct Option Index (0-based): ${Number(question.correctIndex) || 0}\nReference Explanation: ${String(question.plainEnglishExplanation || '')}\n\nStudent's Answer:\n${chosenText}\n\nClass Context Snippet:\n${meetingContext.slice(0, 4000)}`,
        config: {
          systemInstruction:
            `You are a "Quiz Me Until I Get It Correct" mastery tutor. Evaluate the student's answer honestly. If they chose the right option (or typed a conceptually accurate explanation/code), set mastered=true and congratulate them! If they missed it or only half-got it, set mastered=false, explain the misconception warmly in plain English without making them feel bad, give a visual coachingStep, and craft a BRAND-NEW 4-option retryQuestion testing the EXACT SAME concept from a clearer angle so they try again until they get it right!${LATEX_GUIDANCE}`,
          responseMimeType: 'application/json',
          responseSchema: evalSchema,
        },
      });

      const parsed = JSON.parse(response.text ?? '{}');
      const retryRaw = (parsed.retryQuestion || {}) as Record<string, unknown>;
      const retryOpts = Array.isArray(retryRaw.options) ? retryRaw.options.map(String).slice(0, 4) : [];
      res.json({
        mastered: Boolean(parsed.mastered),
        feedback: String(parsed.feedback || '').trim(),
        coachingStep: String(parsed.coachingStep || '').trim(),
        retryQuestion: !parsed.mastered && retryRaw.prompt && retryOpts.length >= 2
          ? {
              id: `mq_retry_${Date.now()}`,
              concept: String(retryRaw.concept || question.concept || 'Concept').trim().slice(0, 120),
              prompt: String(retryRaw.prompt).trim(),
              options: retryOpts,
              correctIndex: Math.max(0, Math.min(retryOpts.length - 1, Number(retryRaw.correctIndex) || 0)),
              hint: String(retryRaw.hint || '').trim(),
              plainEnglishExplanation: String(retryRaw.plainEnglishExplanation || '').trim(),
              codeOrMath: String(retryRaw.codeOrMath || '').trim(),
            }
          : null,
      });
      return;
    }

    res.status(400).json({ error: 'Unsupported mastery-drill action.' });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// AI Meeting Assistant: Automated Structured Meeting Minutes, Mind Map, Poster, Flashcards & Action Items
app.post('/api/meetings/summarize', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const title = String(req.body.title || 'AI Meeting Session').trim().slice(0, 200);
    const courseCode = String(req.body.courseCode || 'GENERAL').trim().slice(0, 24);
    const teacherName = String(req.body.teacherName || '').trim().slice(0, 100);
    const platform = String(req.body.platform || 'Google Meet').trim().slice(0, 60);
    const sttProvider = String(req.body.sttProvider || 'Whisper V3').trim().slice(0, 40);
    const captions = Array.isArray(req.body.captions) ? req.body.captions.slice(-200) : [];
    const slideNotes = Array.isArray(req.body.slideNotes) ? req.body.slideNotes.slice(-30) : [];
    const teacherChats = Array.isArray(req.body.teacherChats) ? req.body.teacherChats.slice(-40) : [];

    const transcriptText = captions
      .map(
        (c: Record<string, unknown>) =>
          `[${String(c.timestamp || '00:00')}] ${String(c.speaker || 'Speaker')}: ${String(c.text || '').slice(0, 600)}`,
      )
      .join('\n');

    const slidesText = slideNotes
      .map(
        (s: Record<string, unknown>) =>
          `[${String(s.timestamp || '00:00')}] ${String(s.title || 'Slide')} — ${String(s.plainEnglishExplanation || s.caption || '')}${s.extractedText ? ` | OCR: ${String(s.extractedText).slice(0, 400)}` : ''}${s.extractedCode ? ` | Code: ${String(s.extractedCode).slice(0, 500)}` : ''}`,
      )
      .join('\n');

    const chatText = teacherChats
      .map(
        (t: Record<string, unknown>) =>
          `[${String(t.timestamp || '00:00')}] ${String(t.sender || teacherName || 'Teacher')}: ${String(t.text || '')}${t.extractedCode ? ` | Code: ${String(t.extractedCode).slice(0, 400)}` : ''}`,
      )
      .join('\n');

    if (!transcriptText.trim() && !slidesText.trim() && !chatText.trim()) {
      res.status(400).json({ error: 'Capture at least one live caption, teacher chat, or slide note before generating minutes.' });
      return;
    }

    const minutesSchema = {
      type: Type.OBJECT,
      properties: {
        executiveOverview: {
          type: Type.STRING,
          description: 'Crisp 2-4 sentence plain-English overview of what was taught, key outcomes, and next milestone.',
        },
        keyDecisions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Concrete decisions, rules, or exam/project announcements made during the class.',
        },
        openQuestions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Unresolved questions, tricky concepts needing review, or follow-up items.',
        },
        actionItems: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING },
              assignee: { type: Type.STRING },
              dueDate: { type: Type.STRING, description: 'ISO YYYY-MM-DD or short timeframe like "This Friday" or "TBD".' },
            },
            required: ['text', 'assignee', 'dueDate'],
          },
        },
        keyConcepts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              term: { type: Type.STRING },
              plainEnglish: { type: Type.STRING },
              analogy: { type: Type.STRING },
              codeOrFormula: { type: Type.STRING },
            },
            required: ['term', 'plainEnglish', 'analogy', 'codeOrFormula'],
          },
        },
        classQa: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              answer: { type: Type.STRING },
            },
            required: ['question', 'answer'],
          },
        },
        flashcards: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              front: { type: Type.STRING },
              back: { type: Type.STRING },
              hint: { type: Type.STRING },
            },
            required: ['front', 'back', 'hint'],
          },
        },
        mindMap: {
          type: Type.OBJECT,
          properties: {
            rootTitle: { type: Type.STRING },
            rootSummary: { type: Type.STRING },
            branches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  courseCode: { type: Type.STRING },
                  children: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        detail: { type: Type.STRING },
                      },
                      required: ['label', 'detail'],
                    },
                  },
                },
                required: ['title', 'summary', 'courseCode', 'children'],
              },
            },
          },
          required: ['rootTitle', 'rootSummary', 'branches'],
        },
        studyPoster: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            tagline: { type: Type.STRING },
            courseLabel: { type: Type.STRING },
            bigIdea: { type: Type.STRING },
            pillars: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  keyFormulaOrCode: { type: Type.STRING },
                },
                required: ['title', 'summary', 'keyFormulaOrCode'],
              },
            },
            memoryHooks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  hook: { type: Type.STRING },
                },
                required: ['term', 'hook'],
              },
            },
            workedExample: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                steps: { type: Type.ARRAY, items: { type: Type.STRING } },
                codeOrMath: { type: Type.STRING },
              },
              required: ['title', 'steps', 'codeOrMath'],
            },
            homeworkSpotlight: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['headline', 'tagline', 'courseLabel', 'bigIdea', 'pillars', 'memoryHooks', 'workedExample', 'homeworkSpotlight'],
        },
        suggestedTags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        'executiveOverview',
        'keyDecisions',
        'openQuestions',
        'actionItems',
        'keyConcepts',
        'classQa',
        'flashcards',
        'mindMap',
        'studyPoster',
        'suggestedTags',
      ],
    };

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Today's date: ${new Date().toISOString().slice(0, 10)}\nMeeting Title: ${title}\nCourse: ${courseCode}\nTeacher: ${teacherName || 'Instructor'}\nPlatform: ${platform}\nSTT Engine: ${sttProvider}\n\nTranscript:\n${transcriptText.slice(0, 18000)}\n\nCaptured Slides & Vision OCR:\n${slidesText.slice(0, 5000)}\n\nTeacher Chat Messages & Code:\n${chatText.slice(0, 4000)}`,
      config: {
        systemInstruction:
          `You are a Classroom Bridge & Executive Meeting Minutes generator. Produce a complete end-of-class study pack grounded in the transcript, captured slides, and teacher chat: (1) plain-English executive overview, (2) key decisions & announcements, (3) open questions, (4) homework & action items with due dates, (5) key concepts with analogies & formulas/code, (6) class Q&A pairs, (7) active-recall flashcards, (8) an interactive Mind Map, and (9) a NotebookLM-style Visual Study Poster.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: minutesSchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    const actionItems = Array.isArray(parsed.actionItems)
      ? parsed.actionItems.slice(0, 25).map((a: Record<string, unknown>, idx: number) => ({
          id: `act_${Date.now()}_${idx}`,
          text: String(a.text || '').trim().slice(0, 400),
          assignee: String(a.assignee || 'Me').trim().slice(0, 80) || 'Me',
          dueDate: String(a.dueDate || 'TBD').trim().slice(0, 32) || 'TBD',
          completed: false,
          syncedToTasks: false,
          syncedToJira: false,
        })).filter((a: { text: string }) => a.text.length > 0)
      : [];

    const flashcards = Array.isArray(parsed.flashcards)
      ? parsed.flashcards.slice(0, 15).map((fc: Record<string, unknown>, idx: number) => ({
          id: `fc_end_${Date.now()}_${idx}`,
          front: String(fc.front || '').trim().slice(0, 240),
          back: String(fc.back || '').trim().slice(0, 750),
          hint: String(fc.hint || '').trim().slice(0, 240),
          courseCode: courseCode || 'GENERAL',
        })).filter((f: { front: string; back: string }) => f.front && f.back)
      : [];

    res.json({
      executiveOverview: String(parsed.executiveOverview || 'Meeting minutes generated.').trim().slice(0, 4000),
      keyDecisions: Array.isArray(parsed.keyDecisions)
        ? parsed.keyDecisions.map((s: unknown) => String(s).trim().slice(0, 500)).filter(Boolean).slice(0, 20)
        : [],
      openQuestions: Array.isArray(parsed.openQuestions)
        ? parsed.openQuestions.map((s: unknown) => String(s).trim().slice(0, 500)).filter(Boolean).slice(0, 20)
        : [],
      actionItems,
      keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts.slice(0, 15) : [],
      classQa: Array.isArray(parsed.classQa) ? parsed.classQa.slice(0, 15) : [],
      flashcards,
      mindMap: parsed.mindMap || undefined,
      studyPoster: parsed.studyPoster || undefined,
      suggestedTags: Array.isArray(parsed.suggestedTags)
        ? parsed.suggestedTags.map((s: unknown) => String(s).trim().slice(0, 40)).filter(Boolean).slice(0, 8)
        : ['Meeting Notes'],
      taxonomyFolder: 'Meeting Notes',
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// OmniBoard Smart Actions & 12-Taxonomy-Folder Dynamic Classification Pipeline
app.post('/api/smart-actions/classify', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const rawText = String(req.body.text || '').trim().slice(0, 14000);
    const imageBase64 = typeof req.body.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const mimeType = typeof req.body.mimeType === 'string' && req.body.mimeType.startsWith('image/')
      ? req.body.mimeType
      : 'image/png';
    const sourceHint = String(req.body.sourceHint || 'Smart Actions Pipeline').trim().slice(0, 100);
    const defaultCourseCode = String(req.body.courseCode || 'AIL1001').trim().slice(0, 24);

    if (!rawText && !imageBase64) {
      res.status(400).json({ error: 'Provide text, a link, a snippet, or an image to classify.' });
      return;
    }
    if (imageBase64.length > 10 * 1024 * 1024) {
      res.status(413).json({ error: 'Image attachment exceeds the 7.5 MB upload limit.' });
      return;
    }

    const classifySchema = {
      type: Type.OBJECT,
      properties: {
        taxonomyFolder: {
          type: Type.STRING,
          enum: [...OMNI_TAXONOMY_FOLDERS],
          description: 'Best-matching folder among the 12 OmniBoard taxonomy folders.',
        },
        confidence: {
          type: Type.NUMBER,
          description: 'Classification confidence between 0 and 100.',
        },
        title: { type: Type.STRING },
        summary: { type: Type.STRING },
        containsSensitiveSecret: {
          type: Type.BOOLEAN,
          description: 'True if input contains passwords, API keys, PINs, or private credentials.',
        },
        formattedContent: {
          type: Type.STRING,
          description: 'Clean formatted content ready for storage. CRITICAL: if containsSensitiveSecret is true, redact/mask password characters with •••••••• and store only hints/labels.',
        },
        detectedCardType: {
          type: Type.STRING,
          enum: ['code', 'checklist', 'note', 'flashcard', 'template'],
        },
        codeLanguage: { type: Type.STRING },
        keywords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        extractedEntities: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              value: { type: Type.STRING },
            },
            required: ['label', 'value'],
          },
        },
        suggestedActions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: {
                type: Type.STRING,
                enum: [
                  'save_to_folder',
                  'add_classwork_task',
                  'copy_markdown',
                  'copy_vcard',
                  'open_link',
                  'open_map',
                  'read_aloud',
                ],
              },
              label: { type: Type.STRING },
              description: { type: Type.STRING },
            },
            required: ['id', 'label', 'description'],
          },
        },
      },
      required: [
        'taxonomyFolder',
        'confidence',
        'title',
        'summary',
        'containsSensitiveSecret',
        'formattedContent',
        'detectedCardType',
        'codeLanguage',
        'keywords',
        'extractedEntities',
        'suggestedActions',
      ],
    };

    const parts: Array<{ text?: string; inlineData?: { data: string; mimeType: string } }> = [];
    if (imageBase64) {
      parts.push({ inlineData: { data: imageBase64, mimeType } });
    }
    parts.push({
      text: `Source Hint: ${sourceHint}\nInput Text:\n${rawText || '(Analyze the attached image/screenshot.)'}\n\nClassify this item into exactly ONE of the 12 OmniBoard taxonomy folders:\n${OMNI_TAXONOMY_FOLDERS.join(', ')}.\n\nExtract structured entities (e.g., Merchant/Total/Date for Receipts; URL/Domain for Links; Name/Email/Phone for Contacts; Street/City for Addresses; Language/Framework for Code; Course/Due Date for School; Service/Username for Passwords—ALWAYS masking the secret value itself). Recommend 2-4 Smart Actions.`,
    });

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: { parts },
      config: {
        systemInstruction:
          'You are the OmniBoard Smart Actions & Categorization Engine integrated into StudyTrack AI. Accurately classify text, URLs, receipts, contacts, addresses, code snippets, screenshots, images, AI chats, and meeting notes into the 12 taxonomy folders. For Passwords or credentials, ALWAYS set containsSensitiveSecret=true and mask raw secrets with •••••••• in formattedContent and extractedEntities.',
        responseMimeType: 'application/json',
        responseSchema: classifySchema,
      },
    });

    const parsed = JSON.parse(response.text ?? '{}');
    const folder = OMNI_TAXONOMY_FOLDERS.includes(parsed.taxonomyFolder)
      ? parsed.taxonomyFolder
      : imageBase64
        ? 'Screenshots'
        : 'Work';

    const cardType =
      parsed.detectedCardType === 'code' ||
      parsed.detectedCardType === 'checklist' ||
      parsed.detectedCardType === 'flashcard' ||
      parsed.detectedCardType === 'template'
        ? parsed.detectedCardType
        : folder === 'Code'
          ? 'code'
          : 'note';

    const colorTagMap: Record<string, 'slate' | 'blue' | 'amber' | 'emerald' | 'rose'> = {
      Work: 'blue',
      School: 'emerald',
      Code: 'slate',
      Images: 'blue',
      Receipts: 'amber',
      Passwords: 'rose',
      Links: 'blue',
      Contacts: 'emerald',
      Addresses: 'amber',
      'Meeting Notes': 'blue',
      Screenshots: 'slate',
      'AI Chat': 'emerald',
    };

    const containsSensitiveSecret = Boolean(parsed.containsSensitiveSecret) || folder === 'Passwords';
    let safeContent = String(parsed.formattedContent || rawText || parsed.summary || '').trim().slice(0, 11500);
    if (containsSensitiveSecret) {
      safeContent = safeContent.replace(
        /(password|passcode|secret|api[_ -]?key|token)\s*[:=]\s*\S+/gi,
        '$1: •••••••• (redacted)',
      );
    }

    res.json({
      taxonomyFolder: folder,
      confidence: Math.max(50, Math.min(100, Math.round(Number(parsed.confidence) || 90))),
      summary: String(parsed.summary || '').trim().slice(0, 600),
      containsSensitiveSecret,
      extractedEntities: Array.isArray(parsed.extractedEntities)
        ? parsed.extractedEntities.slice(0, 10).map((e: Record<string, unknown>) => ({
            label: String(e.label || 'Field').slice(0, 60),
            value: containsSensitiveSecret && /pass|secret|token|key|pin/i.test(String(e.label || ''))
              ? '•••••••• (redacted)'
              : String(e.value || '').slice(0, 240),
          }))
        : [],
      suggestedActions: Array.isArray(parsed.suggestedActions) && parsed.suggestedActions.length > 0
        ? parsed.suggestedActions.slice(0, 4)
        : [
            {
              id: 'save_to_folder',
              label: `Save to ${folder}`,
              description: `Store this structured card inside your ${folder} taxonomy folder.`,
            },
          ],
      smartCard: {
        courseCode: defaultCourseCode || 'AIL1001',
        title: String(parsed.title || `${folder} Smart Capture`).trim().slice(0, 190),
        cardType,
        colorTag: colorTagMap[folder] || 'blue',
        pinned: false,
        content: safeContent,
        codeLanguage: String(parsed.codeLanguage || (cardType === 'code' ? 'typescript' : 'text')).slice(0, 30),
        codeSettings: {
          theme: 'dark',
          showLineNumbers: true,
          wordWrap: true,
          fontSize: 'md',
        },
        checklistItems: [],
        keywords: Array.isArray(parsed.keywords)
          ? Array.from(new Set([folder, ...parsed.keywords.map(String)])).slice(0, 10)
          : [folder],
        reminderAt: '',
        sourceLabel: `Smart Actions · ${folder}`,
        taxonomyFolder: folder,
      },
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Jira Cloud REST API v3 Export for Meeting Action Items (Strict Atlassian Cloud host allowlist)
app.post('/api/integrations/jira/export', async (req: Request, res: Response) => {
  try {
    const rawDomain = String(req.body.jiraDomain || '')
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .toLowerCase();
    const jiraEmail = String(req.body.jiraEmail || '').trim();
    const jiraApiToken = String(req.body.jiraApiToken || '').trim();
    const projectKey = String(req.body.projectKey || '').trim().toUpperCase();
    const meetingTitle = String(req.body.meetingTitle || 'Meeting Action Item').trim().slice(0, 140);
    const actionItems = Array.isArray(req.body.actionItems) ? req.body.actionItems.slice(0, 15) : [];

    // Strict SSRF guard: allow only official Atlassian Jira Cloud hostnames
    if (!/^[a-z0-9][a-z0-9-]{0,62}\.atlassian\.net$/.test(rawDomain)) {
      res.status(400).json({
        error: 'Enter a valid Jira Cloud site domain ending in .atlassian.net (e.g., your-team.atlassian.net).',
      });
      return;
    }
    if (!jiraEmail || !jiraEmail.includes('@') || !jiraApiToken) {
      res.status(400).json({ error: 'Jira account email and session API token are required.' });
      return;
    }
    if (!/^[A-Z][A-Z0-9_]{1,15}$/.test(projectKey)) {
      res.status(400).json({ error: 'Enter a valid Jira Project Key (e.g., AI, PROJ, DEV).' });
      return;
    }
    if (actionItems.length === 0) {
      res.status(400).json({ error: 'Select at least one meeting action item to export to Jira.' });
      return;
    }

    const authBasic = Buffer.from(`${jiraEmail}:${jiraApiToken}`).toString('base64');
    const created: Array<{ actionId: string; issueKey: string; url: string }> = [];
    const errors: string[] = [];

    for (const item of actionItems) {
      const actionText = String((item as Record<string, unknown>).text || '').trim().slice(0, 220);
      const assignee = String((item as Record<string, unknown>).assignee || 'Unassigned').trim();
      const dueDate = String((item as Record<string, unknown>).dueDate || 'TBD').trim();
      const actionId = String((item as Record<string, unknown>).id || '');
      if (!actionText) continue;

      const jiraPayload = {
        fields: {
          project: { key: projectKey },
          summary: actionText,
          issuetype: { name: 'Task' },
          description: {
            type: 'doc',
            version: 1,
            content: [
              {
                type: 'paragraph',
                content: [
                  {
                    type: 'text',
                    text: `Synced from StudyTrack AI Meeting Assistant (${meetingTitle}). Assignee: ${assignee}. Target Due: ${dueDate}.`,
                  },
                ],
              },
            ],
          },
          ...(/^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? { duedate: dueDate } : {}),
        },
      };

      const jiraResp = await fetch(`https://${rawDomain}/rest/api/3/issue`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authBasic}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(jiraPayload),
      });

      const respJson = (await jiraResp.json().catch(() => ({}))) as {
        key?: string;
        errorMessages?: string[];
        errors?: Record<string, string>;
      };
      if (jiraResp.ok && respJson.key) {
        created.push({
          actionId,
          issueKey: respJson.key,
          url: `https://${rawDomain}/browse/${encodeURIComponent(respJson.key)}`,
        });
      } else {
        const msg =
          respJson.errorMessages?.[0] ||
          Object.values(respJson.errors || {})[0] ||
          `Jira returned HTTP ${jiraResp.status}`;
        errors.push(`"${actionText.slice(0, 40)}": ${msg}`);
      }
    }

    if (created.length === 0) {
      res.status(400).json({ error: errors[0] || 'Jira rejected issue creation. Check credentials and project key.' });
      return;
    }

    res.json({ created, errors });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Could not reach Jira Cloud API.',
    });
  }
});

// Download ready-to-load Manifest V3 Chrome Extension ZIP configured for this app origin
app.get('/api/extension/download.zip', (req: Request, res: Response) => {
  try {
    const requestedOrigin = String(req.query.origin || '').trim();
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').trim();
    const fallbackOrigin = `${proto}://${host}`;
    const targetOrigin = /^https?:\/\/.+/.test(requestedOrigin) ? requestedOrigin : fallbackOrigin;

    const zipBuf = buildChromeExtensionZip(targetOrigin);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="studytrack-ai-chrome-extension.zip"');
    res.setHeader('Content-Length', String(zipBuf.length));
    res.send(zipBuf);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Could not package Chrome Extension ZIP.',
    });
  }
});

// ============================================================================
// UNIVERSAL VISUALIZER & EXPLODABLE 3D DIGITAL TWIN ENGINE
// ============================================================================

const VALID_TWIN_SHAPES = new Set([
  'core_cube',
  'layered_slab',
  'cylinder_node',
  'sphere_hub',
  'torus_ring',
  'prism_tower',
  'capsule_module',
  'hex_shield',
  'organ_chamber',
  'muscle_bundle',
  'heart_chamber',
  'aorta_arch',
  'cranium_skull',
  'ribcage_thorax',
  'spine_vertebrae',
  'pelvis_bone',
  'long_bone_femur',
  'lung_lobe',
  'brain_cortex',
  'digestive_organ',
  'kidney_bean',
  'muscle_striated',
]);

function isPrivateOrDisallowedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (normalized.startsWith('::ffff:')) {
    return isPrivateOrDisallowedIp(normalized.slice(7));
  }
  const ipVersion = net.isIP(normalized);
  if (ipVersion === 4) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (ipVersion === 6) {
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
    if (
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb')
    ) {
      return true; // link-local
    }
    if (normalized.startsWith('ff')) return true; // multicast
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid web link starting with https:// or http://.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only public http:// or https:// web links can be visualized.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Links containing embedded credentials are not allowed.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Local or private network links cannot be fetched.');
  }
  if (net.isIP(host)) {
    if (isPrivateOrDisallowedIp(host)) {
      throw new Error('Private or reserved IP addresses cannot be fetched.');
    }
    return parsed;
  }
  const records = await dns.lookup(host, { all: true }).catch(() => []);
  if (!records.length) {
    throw new Error('Could not resolve that website address. Please check the link.');
  }
  for (const rec of records) {
    if (isPrivateOrDisallowedIp(rec.address)) {
      throw new Error('That link resolves to a private network address and was blocked for safety.');
    }
  }
  return parsed;
}

function htmlToReadablePlainText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<\/?(p|div|section|article|li|h[1-6]|br|tr|pre|code)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function fetchSafePublicUrlText(rawUrl: string): Promise<{ finalUrl: string; title: string; text: string }> {
  let currentUrl = await assertSafePublicUrl(rawUrl);
  let response: globalThis.Response | null = null;

  for (let hop = 0; hop < 4; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'StudyTrackAI-Visualizer/1.0 (+public-study-reader)',
          Accept: 'text/html,text/plain,application/json,text/markdown;q=0.9,*/*;q=0.5',
        },
      });
      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        if (!location) throw new Error('The link redirected without a destination.');
        const nextUrl = new URL(location, currentUrl);
        currentUrl = await assertSafePublicUrl(nextUrl.toString());
        continue;
      }
      response = resp;
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  if (!response) {
    throw new Error('Too many redirects while loading that link.');
  }
  if (!response.ok) {
    throw new Error(`Could not load link (HTTP ${response.status}).`);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (
    contentType &&
    !contentType.includes('text/') &&
    !contentType.includes('application/json') &&
    !contentType.includes('application/xml') &&
    !contentType.includes('application/xhtml')
  ) {
    throw new Error('That link points to a binary file rather than a readable webpage. Try downloading and uploading the file directly.');
  }

  const MAX_BYTES = 512 * 1024;
  const reader = response.body?.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        const remaining = MAX_BYTES - total;
        if (remaining <= 0) break;
        chunks.push(value.byteLength > remaining ? value.subarray(0, remaining) : value);
        total += Math.min(value.byteLength, remaining);
        if (total >= MAX_BYTES) {
          await reader.cancel().catch(() => {});
          break;
        }
      }
    }
  }
  const rawBody = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
  const titleMatch = rawBody.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = titleMatch
    ? htmlToReadablePlainText(titleMatch[1]).slice(0, 120)
    : currentUrl.hostname;
  const plainText = contentType.includes('text/plain') || contentType.includes('application/json')
    ? rawBody.trim()
    : htmlToReadablePlainText(rawBody);

  if (plainText.length < 40) {
    throw new Error('Could not extract enough readable text from that link (the page may require sign-in or JavaScript). Copy-paste the text or upload a PDF instead.');
  }

  return {
    finalUrl: currentUrl.toString(),
    title: pageTitle || currentUrl.hostname,
    text: plainText.slice(0, 45000),
  };
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Number(n.toFixed(2))));
}

function sanitizeHexColor(v: unknown, fallback: string): string {
  const s = String(v || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

const DEFAULT_TWIN_PALETTE = [
  '#0ea5e9',
  '#8b5cf6',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#6366f1',
  '#f97316',
  '#14b8a6',
];

function sanitizeTwinBlueprint(raw: unknown, fallbackTitle: string) {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawParts = Array.isArray(obj.parts) ? obj.parts.slice(0, 12) : [];

  const parts = rawParts.map((item, idx) => {
    const p = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const angle = (idx / Math.max(1, rawParts.length)) * Math.PI * 2;
    const defaultPos: [number, number, number] =
      idx === 0
        ? [0, 1.8, 0]
        : [
            Number((Math.cos(angle) * 1.45).toFixed(2)),
            Number((1.05 + (idx % 3) * 0.85).toFixed(2)),
            Number((Math.sin(angle) * 1.45).toFixed(2)),
          ];

    const posArr = Array.isArray(p.position) ? p.position : defaultPos;
    const px = clampNum(posArr[0], -3.0, 3.0, defaultPos[0]);
    const py = clampNum(posArr[1], 0.55, 4.4, defaultPos[1]);
    const pz = clampNum(posArr[2], -3.0, 3.0, defaultPos[2]);

    const expArr = Array.isArray(p.explodedOffset) ? p.explodedOffset : [];
    let ex = clampNum(expArr[0], -3.6, 3.6, Number((Math.cos(angle) * 2.1).toFixed(2)));
    let ey = clampNum(expArr[1], -0.4, 3.4, Number((0.45 + (idx % 4) * 0.55).toFixed(2)));
    let ez = clampNum(expArr[2], -3.6, 3.6, Number((Math.sin(angle) * 2.1).toFixed(2)));

    // Guarantee visible explosion separation for every part
    const expMag = Math.hypot(ex, ey, ez);
    if (expMag < 0.85) {
      ex = Number((Math.cos(angle + 0.35) * 1.85).toFixed(2));
      ey = Number((0.6 + (idx % 3) * 0.65).toFixed(2));
      ez = Number((Math.sin(angle + 0.35) * 1.85).toFixed(2));
    }

    const scaleArr = Array.isArray(p.scale) ? p.scale : [1, 1, 1];
    const sx = clampNum(scaleArr[0], 0.5, 2.0, 1);
    const sy = clampNum(scaleArr[1], 0.45, 2.0, 1);
    const sz = clampNum(scaleArr[2], 0.5, 2.0, 1);

    const rawShape = String(p.shape || '').trim();
    const shape = VALID_TWIN_SHAPES.has(rawShape)
      ? rawShape
      : Array.from(VALID_TWIN_SHAPES)[idx % VALID_TWIN_SHAPES.size];

    const colorHex = sanitizeHexColor(p.colorHex, DEFAULT_TWIN_PALETTE[idx % DEFAULT_TWIN_PALETTE.length]);
    const accentHex = sanitizeHexColor(p.accentHex, '#eab308');

    return {
      id: String(p.id || `part-${idx + 1}`).trim() || `part-${idx + 1}`,
      name: String(p.name || `Component ${idx + 1}`).trim().slice(0, 72),
      role: String(p.role || 'System Component').trim().slice(0, 90),
      layer: String(p.layer || (idx === 0 ? 'Core' : 'Subsystem')).trim().slice(0, 48),
      shape,
      colorHex,
      accentHex,
      position: [px, py, pz] as [number, number, number],
      explodedOffset: [ex, ey, ez] as [number, number, number],
      scale: [sx, sy, sz] as [number, number, number],
      plainEnglishExplanation: String(
        p.plainEnglishExplanation || 'Core functional component inside this system model.',
      ).trim(),
      realWorldAnalogy: String(
        p.realWorldAnalogy || 'Works like a specialized station in an assembly line.',
      ).trim(),
      formulaOrCode: p.formulaOrCode ? String(p.formulaOrCode).trim() : undefined,
      keyFacts: Array.isArray(p.keyFacts)
        ? p.keyFacts.map((f) => String(f).trim()).filter(Boolean).slice(0, 4)
        : [],
    };
  });

  const validIds = new Set(parts.map((p) => p.id));
  const rawConns = Array.isArray(obj.connections) ? obj.connections.slice(0, 18) : [];
  const connections = rawConns
    .map((item) => {
      const c = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        fromPartId: String(c.fromPartId || '').trim(),
        toPartId: String(c.toPartId || '').trim(),
        label: String(c.label || 'Data Flow').trim().slice(0, 64),
        colorHex: sanitizeHexColor(c.colorHex, '#38bdf8'),
      };
    })
    .filter((c) => validIds.has(c.fromPartId) && validIds.has(c.toPartId) && c.fromPartId !== c.toPartId);

  // Ensure at least sequential links if model returned none
  if (connections.length === 0 && parts.length > 1) {
    for (let i = 0; i < parts.length - 1; i += 1) {
      connections.push({
        fromPartId: parts[i].id,
        toPartId: parts[i + 1].id,
        label: 'Connects to',
        colorHex: parts[i].colorHex,
      });
    }
  }

  return {
    title: String(obj.title || fallbackTitle || 'Interactive 3D Digital Twin').trim().slice(0, 110),
    subtitle: String(
      obj.subtitle || 'Explodable multi-part 3D architecture built for visual learners',
    ).trim().slice(0, 150),
    domainTag: String(obj.domainTag || 'Visual Digital Twin').trim().slice(0, 48),
    systemOverview: String(
      obj.systemOverview || 'Explore each component by orbiting, clicking parts, or sliding into Exploded View.',
    ).trim(),
    assemblyTip: String(
      obj.assemblyTip || 'Drag the Explode slider to separate layers and inspect internal connections.',
    ).trim(),
    parts,
    connections,
    iterationNote: obj.iterationNote ? String(obj.iterationNote).trim() : undefined,
  };
}

const twin3dSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    subtitle: { type: Type.STRING },
    domainTag: { type: Type.STRING },
    systemOverview: { type: Type.STRING },
    assemblyTip: { type: Type.STRING },
    parts: {
      type: Type.ARRAY,
      description: '5 to 9 distinct interlocking 3D parts forming a meaningful composite physical/architectural twin.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          name: { type: Type.STRING },
          role: { type: Type.STRING },
          layer: { type: Type.STRING },
          shape: {
            type: Type.STRING,
            enum: [
              'core_cube',
              'layered_slab',
              'cylinder_node',
              'sphere_hub',
              'torus_ring',
              'prism_tower',
              'capsule_module',
              'hex_shield',
              'organ_chamber',
              'muscle_bundle',
              'heart_chamber',
              'aorta_arch',
              'cranium_skull',
              'ribcage_thorax',
              'spine_vertebrae',
              'pelvis_bone',
              'long_bone_femur',
              'lung_lobe',
              'brain_cortex',
              'digestive_organ',
              'kidney_bean',
              'muscle_striated',
            ],
          },
          colorHex: { type: Type.STRING, description: 'Rich vivid hex color like #0ea5e9, #8b5cf6, #10b981, #f59e0b' },
          accentHex: { type: Type.STRING, description: 'Metallic/gold/cyan rim hex like #eab308 or #38bdf8' },
          position: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description: '[x, y, z] assembled coordinates. Keep x,z in [-2.2, 2.2] and y in [0.7, 3.8] so parts sit compactly together when assembled.',
          },
          explodedOffset: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description: '[dx, dy, dz] displacement added at 100% Exploded View so every part spreads cleanly outward/upward without colliding (magnitudes 1.4 to 3.2).',
          },
          scale: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description: '[sx, sy, sz] proportional scale between 0.65 and 1.65.',
          },
          plainEnglishExplanation: { type: Type.STRING },
          realWorldAnalogy: { type: Type.STRING },
          formulaOrCode: { type: Type.STRING },
          keyFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'id',
          'name',
          'role',
          'layer',
          'shape',
          'colorHex',
          'position',
          'explodedOffset',
          'scale',
          'plainEnglishExplanation',
          'realWorldAnalogy',
          'keyFacts',
        ],
      },
    },
    connections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          fromPartId: { type: Type.STRING },
          toPartId: { type: Type.STRING },
          label: { type: Type.STRING },
          colorHex: { type: Type.STRING },
        },
        required: ['fromPartId', 'toPartId', 'label'],
      },
    },
  },
  required: ['title', 'subtitle', 'domainTag', 'systemOverview', 'assemblyTip', 'parts', 'connections'],
};

app.post('/api/visualize/build', upload.single('file'), async (req: Request, res: Response) => {
  const file = req.file;
  let remoteFileName: string | undefined;

  try {
    const sourceTitle = String(req.body.sourceTitle || '').trim();
    const courseCode = String(req.body.courseCode || 'VISUAL').trim() || 'VISUAL';
    const sourceUrl = String(req.body.sourceUrl || '').trim();
    let sourceText = String(req.body.sourceText || '').trim();
    let sourceLabel = sourceTitle || 'Custom Visualization';

    if (sourceUrl && !file) {
      const fetched = await fetchSafePublicUrlText(sourceUrl);
      sourceText = `Web Source URL: ${fetched.finalUrl}\nPage Title: ${fetched.title}\n\n${fetched.text}`;
      sourceLabel = sourceTitle || fetched.title || fetched.finalUrl;
    }

    if (!file && sourceText.length < 15) {
      res.status(400).json({
        error: 'Upload a document/PDF/image, paste a public web link, pick a StudyTrack item, or enter at least a few words to visualize.',
      });
      return;
    }

    const packSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        sourceSummary: { type: Type.STRING },
        domainKind: {
          type: Type.STRING,
          enum: ['general', 'code', 'anatomy'],
          description:
            'Use anatomy for nursing/medical/human body/organ/muscle/physiology; use code for programming/HTML/CSS/JS/Python/SQL/React/software; use general otherwise.',
        },
        codeWalkthrough: {
          type: Type.OBJECT,
          description:
            'REQUIRED when source is code/web/programming (HTML, CSS, JS, React, Python, SQL, C++, etc.). Provide an interactive W3Schools/CodePen-style live preview + line-by-line plain-English comments explaining EVERY key line.',
          properties: {
            language: {
              type: Type.STRING,
              enum: ['html', 'css', 'javascript', 'python', 'sql', 'other'],
            },
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
            runnableHtml: {
              type: Type.STRING,
              description:
                'Complete self-contained HTML+CSS+JS interactive live preview document (CodePen/W3Schools style) that visually demonstrates what the code does with interactive DOM elements or console output.',
            },
            lines: {
              type: Type.ARRAY,
              description: 'Line-by-line breakdown of the code (10 to 40 key lines) with clear beginner-friendly comments for each line.',
              items: {
                type: Type.OBJECT,
                properties: {
                  lineNumber: { type: Type.INTEGER },
                  code: { type: Type.STRING },
                  comment: { type: Type.STRING, description: 'Clear plain-English explanation of what THIS exact line does.' },
                  conceptTag: { type: Type.STRING },
                },
                required: ['lineNumber', 'code', 'comment'],
              },
            },
          },
          required: ['language', 'title', 'summary', 'lines'],
        },
        twin3d: twin3dSchema,
        poster: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            tagline: { type: Type.STRING },
            courseLabel: { type: Type.STRING },
            bigIdea: { type: Type.STRING },
            pillars: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  keyFormulaOrCode: { type: Type.STRING },
                },
                required: ['title', 'summary'],
              },
            },
            memoryHooks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  hook: { type: Type.STRING },
                },
                required: ['term', 'hook'],
              },
            },
            workedExample: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                steps: { type: Type.ARRAY, items: { type: Type.STRING } },
                codeOrMath: { type: Type.STRING },
              },
              required: ['title', 'steps'],
            },
            homeworkSpotlight: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['headline', 'tagline', 'courseLabel', 'bigIdea', 'pillars', 'memoryHooks', 'workedExample', 'homeworkSpotlight'],
        },
        diagram: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            caption: { type: Type.STRING },
            nodes: {
              type: Type.ARRAY,
              description: '5 to 8 concise architecture/concept flow nodes distributed across stages 0, 1, 2, 3.',
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  label: { type: Type.STRING },
                  sublabel: { type: Type.STRING },
                  stage: { type: Type.INTEGER },
                  accentHex: { type: Type.STRING },
                },
                required: ['id', 'label', 'sublabel', 'stage', 'accentHex'],
              },
            },
            edges: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  fromId: { type: Type.STRING },
                  toId: { type: Type.STRING },
                  label: { type: Type.STRING },
                },
                required: ['fromId', 'toId', 'label'],
              },
            },
          },
          required: ['headline', 'caption', 'nodes', 'edges'],
        },
        mindMap: {
          type: Type.OBJECT,
          properties: {
            rootTitle: { type: Type.STRING },
            rootSummary: { type: Type.STRING },
            branches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  courseCode: { type: Type.STRING },
                  children: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        detail: { type: Type.STRING },
                      },
                      required: ['label', 'detail'],
                    },
                  },
                },
                required: ['title', 'summary', 'courseCode', 'children'],
              },
            },
          },
          required: ['rootTitle', 'rootSummary', 'branches'],
        },
      },
      required: ['title', 'sourceSummary', 'domainKind', 'twin3d', 'poster', 'diagram', 'mindMap'],
    };

    const systemInstruction =
      `You are a Visual Learning Architect, 3D Digital Twin Designer, Medical Anatomy Visualizer, and Interactive Code Mentor.
Digitize & analyze ANY uploaded study material (code, PDF, nursing/anatomy notes, slides, web links, audio/video) into a rich, multi-modal learning pack:
1. domainKind: Classify as 'anatomy' (nursing, human body, organs, muscles, vessels, clinical physiology), 'code' (HTML, CSS, JavaScript, Python, SQL, React, software engineering), or 'general'.
2. twin3d: An Explodable Holographic 3D Digital Twin made of 6 to 9 distinct interlocking parts:
   - Assembled positions must form a cohesive, compact multi-layer 3D assembly centered around (0, 2.0, 0).
   - Every part MUST have a distinct outward/vertical explodedOffset vector (magnitude 1.5–3.2) so sliding Explode to 100% cleanly separates muscles, organs, vessels, or system layers!
   - ANATOMY MODE: When domainKind is 'anatomy', NEVER use generic cubes or plain blocks for biological tissues! Map structures to sculpted anatomical shapes: 'heart_chamber' (cardiac atria/ventricles), 'aorta_arch' (aortic arch, pulmonary trunk, major arteries/vessels), 'cranium_skull' (skull, mandible, facial/cranial bones), 'ribcage_thorax' (ribcage & sternum), 'spine_vertebrae' (vertebral column & discs), 'pelvis_bone' (pelvic girdle), 'long_bone_femur' (femur, humerus, tibia, joints), 'lung_lobe' (pulmonary lobes & bronchial tree), 'brain_cortex' (cerebral lobes, cerebellum, brainstem), 'digestive_organ' (stomach, liver, GI tract), 'kidney_bean' (renal nephron & kidneys), 'muscle_striated' (skeletal striated muscle bellies like biceps/deltoid/quads), and 'torus_ring' (cardiac valves, sphincters, intervertebral rings). Use clear anatomical layers (e.g., 'Skeletal Frame', 'Striated Musculature', 'Organ Chambers', 'Valves & Neurovascular') and nursing clinical pearls + memorable everyday analogies.
3. codeWalkthrough: Whenever source contains programming code or software concepts (domainKind === 'code'), generate:
   - runnableHtml: A complete, safe, self-contained HTML+CSS+JS CodePen/W3Schools live preview document showing visually what the code does (interactive sliders/buttons/cards/DOM readout).
   - lines: Complete line-by-line annotation breaking down the code line by line with 'lineNumber', 'code', 'comment' (what THAT exact line does in plain English), and 'conceptTag'. If the user uploaded/pasted source code, preserve and annotate their actual lines!
4. poster: A high-contrast Visual Study Poster (big idea, 3-4 core pillars, memory hooks, worked example, action takeaways).
5. diagram & mindMap: Clean 4-stage visual flow diagram (stages 0..3) and branching mind map.${LATEX_GUIDANCE}`;

    const promptText = `Course / Context: ${courseCode}\nTitle Hint: ${sourceLabel}\n\nDigitize, analyze, and transform this study material into a complete Interactive 3D Digital Twin + Study Pack (including CodePen live preview & line-by-line comments if programming/web code, or explodable organ/muscle anatomical layers if nursing/medical).`;

    let responseText = '';

    if (file) {
      sourceLabel = sourceTitle || file.originalname;
      const ext = path.extname(file.originalname).toLowerCase();
      const mimeType = guessMimeType(file.path, file.originalname, file.mimetype);
      const isPdf = ext === '.pdf' || mimeType === 'application/pdf';
      const isImage = mimeType.startsWith('image/');
      const isAudioOrVideo = mimeType.startsWith('audio/') || mimeType.startsWith('video/');

      if (isPdf || isImage || isAudioOrVideo) {
        if (file.size <= 4 * 1024 * 1024) {
          const base64Data = fs.readFileSync(file.path).toString('base64');
          const response = await generateContentResilient({
            model: MODEL_NAME,
            contents: {
              parts: [
                { inlineData: { mimeType, data: base64Data } },
                { text: `${promptText}\nFilename: ${file.originalname}${sourceText ? `\nExtra user notes: ${sourceText.slice(0, 6000)}` : ''}` },
              ],
            },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: packSchema,
            },
          });
          responseText = response.text ?? '';
        } else {
          let uploaded = await ai.files.upload({
            file: file.path,
            config: { mimeType, displayName: file.originalname },
          });
          remoteFileName = uploaded.name;
          let waitCount = 0;
          while (uploaded.state === 'PROCESSING' && uploaded.name && waitCount < 20) {
            await new Promise((r) => setTimeout(r, 1000));
            uploaded = await ai.files.get({ name: uploaded.name });
            waitCount++;
          }
          if (uploaded.state === 'FAILED') {
            throw new Error('Could not read this file. Please verify it is not password-protected or corrupted.');
          }
          const filePart = createPartFromUri(uploaded.uri ?? '', mimeType);
          const response = await generateContentResilient({
            model: MODEL_NAME,
            contents: {
              parts: [
                filePart,
                { text: `${promptText}\nFilename: ${file.originalname}${sourceText ? `\nExtra user notes: ${sourceText.slice(0, 6000)}` : ''}` },
              ],
            },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: packSchema,
            },
          });
          responseText = response.text ?? '';
        }
      } else {
        const rawContent = await extractReadableTextFromUpload(file.path, ext);
        const combined = `${rawContent.slice(0, 65000)}${sourceText ? `\n\nAdditional Notes:\n${sourceText.slice(0, 6000)}` : ''}`;
        const response = await generateContentResilient({
          model: MODEL_NAME,
          contents: `${promptText}\nFilename: ${file.originalname}\nFile Extension: ${ext || 'text'}\n\nDocument Content:\n${combined}`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: packSchema,
          },
        });
        responseText = response.text ?? '';
      }
    } else {
      const response = await generateContentResilient({
        model: MODEL_NAME,
        contents: `${promptText}\n\nSource Material:\n${sourceText.slice(0, 65000)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: packSchema,
        },
      });
      responseText = response.text ?? '';
    }

    const parsed = JSON.parse(responseText || '{}') as Record<string, unknown>;
    const finalTitle = String(parsed.title || sourceLabel || 'Visual Study Pack').trim();
    const twin3d = sanitizeTwinBlueprint(parsed.twin3d, finalTitle);
    const domainKind =
      parsed.domainKind === 'code' || parsed.domainKind === 'anatomy'
        ? parsed.domainKind
        : 'general';

    const rawCodeWalk =
      parsed.codeWalkthrough && typeof parsed.codeWalkthrough === 'object'
        ? (parsed.codeWalkthrough as Record<string, unknown>)
        : null;
    const sanitizedLines = rawCodeWalk && Array.isArray(rawCodeWalk.lines)
      ? rawCodeWalk.lines
          .slice(0, 80)
          .map((item, idx) => {
            const line = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
            return {
              lineNumber: Math.max(1, Math.round(Number(line.lineNumber ?? idx + 1) || idx + 1)),
              code: String(line.code ?? '').slice(0, 300),
              comment: String(line.comment || 'Executes this instruction step.').trim(),
              conceptTag: line.conceptTag ? String(line.conceptTag).trim().slice(0, 40) : undefined,
            };
          })
          .filter((l) => l.code.length > 0 || l.comment.length > 0)
      : [];

    const codeWalkthrough =
      rawCodeWalk && sanitizedLines.length > 0
        ? {
            language: (
              ['html', 'css', 'javascript', 'python', 'sql', 'other'].includes(
                String(rawCodeWalk.language || '').toLowerCase(),
              )
                ? String(rawCodeWalk.language).toLowerCase()
                : 'other'
            ) as 'html' | 'css' | 'javascript' | 'python' | 'sql' | 'other',
            title: String(rawCodeWalk.title || `${finalTitle} — Line-by-Line Lab`).trim(),
            summary: String(rawCodeWalk.summary || twin3d.systemOverview).trim(),
            runnableHtml: rawCodeWalk.runnableHtml
              ? String(rawCodeWalk.runnableHtml).slice(0, 30000)
              : undefined,
            lines: sanitizedLines,
          }
        : null;

    const rawDiagram = (parsed.diagram && typeof parsed.diagram === 'object'
      ? parsed.diagram
      : {}) as Record<string, unknown>;
    const rawNodes = Array.isArray(rawDiagram.nodes) ? rawDiagram.nodes.slice(0, 10) : [];
    const diagramNodes = rawNodes.map((n, idx) => {
      const node = (n && typeof n === 'object' ? n : {}) as Record<string, unknown>;
      return {
        id: String(node.id || `n${idx + 1}`).trim(),
        label: String(node.label || `Step ${idx + 1}`).trim().slice(0, 44),
        sublabel: String(node.sublabel || '').trim().slice(0, 72),
        stage: Math.max(0, Math.min(3, Math.round(Number(node.stage ?? idx % 4) || 0))),
        accentHex: sanitizeHexColor(node.accentHex, DEFAULT_TWIN_PALETTE[idx % DEFAULT_TWIN_PALETTE.length]),
      };
    });
    const diagramNodeIds = new Set(diagramNodes.map((n) => n.id));
    const diagramEdges = (Array.isArray(rawDiagram.edges) ? rawDiagram.edges.slice(0, 14) : [])
      .map((e) => {
        const edge = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>;
        return {
          fromId: String(edge.fromId || '').trim(),
          toId: String(edge.toId || '').trim(),
          label: String(edge.label || '').trim().slice(0, 32),
        };
      })
      .filter((e) => diagramNodeIds.has(e.fromId) && diagramNodeIds.has(e.toId) && e.fromId !== e.toId);

    res.json({
      title: finalTitle,
      courseCode,
      sourceLabel,
      sourceSummary: String(parsed.sourceSummary || twin3d.systemOverview).trim(),
      domainKind,
      codeWalkthrough,
      twin3d,
      poster: parsed.poster || {
        headline: finalTitle,
        tagline: twin3d.subtitle,
        courseLabel: courseCode,
        bigIdea: twin3d.systemOverview,
        pillars: twin3d.parts.slice(0, 4).map((p) => ({
          title: p.name,
          summary: p.plainEnglishExplanation,
          keyFormulaOrCode: p.formulaOrCode,
        })),
        memoryHooks: twin3d.parts.slice(0, 4).map((p) => ({
          term: p.name,
          hook: p.realWorldAnalogy,
        })),
        workedExample: {
          title: `Walking Through ${finalTitle}`,
          steps: twin3d.parts.slice(0, 4).map((p) => `${p.name}: ${p.role}`),
        },
        homeworkSpotlight: ['Explode the 3D Digital Twin to inspect every layer and connection.'],
      },
      diagram: {
        headline: String(rawDiagram.headline || `${finalTitle} — Visual Architecture`).trim(),
        caption: String(rawDiagram.caption || twin3d.subtitle).trim(),
        nodes: diagramNodes,
        edges: diagramEdges,
      },
      mindMap: parsed.mindMap || {
        rootTitle: finalTitle,
        rootSummary: twin3d.systemOverview,
        branches: twin3d.parts.slice(0, 5).map((p) => ({
          title: p.name,
          summary: p.role,
          courseCode,
          children: p.keyFacts.map((f) => ({ label: p.layer, detail: f })),
        })),
      },
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    const isClientErr =
      err instanceof Error &&
      /valid web link|private|localhost|redirect|binary file|readable text|Upload a document/i.test(err.message);
    res.status(isClientErr ? 400 : gErr.status).json({
      error: isClientErr && err instanceof Error ? err.message : gErr.message,
    });
  } finally {
    safeUnlink(file?.path);
    if (remoteFileName) {
      await ai.files.delete({ name: remoteFileName }).catch(() => {});
    }
  }
});

// Live Grid 360-Style 3D Digital Twin Iterator — evolve parts, layers, geometry, colors & explanations
app.post('/api/visualize/iterate-3d', async (req: Request, res: Response) => {
  try {
    const currentTwin = req.body.currentTwin;
    const instruction = String(req.body.instruction || '').trim();
    const selectedPartId = String(req.body.selectedPartId || '').trim();
    const sourceContext = String(req.body.sourceContext || '').trim();

    if (!currentTwin || typeof currentTwin !== 'object') {
      res.status(400).json({ error: 'No active 3D Digital Twin model provided to iterate on.' });
      return;
    }
    if (!instruction) {
      res.status(400).json({ error: 'Tell the 3D Twin Designer what you want to add, split, rearrange, or highlight.' });
      return;
    }

    const iterateSchema = {
      type: Type.OBJECT,
      properties: {
        changeSummary: {
          type: Type.STRING,
          description: '1-2 concise sentences summarizing exactly what changed in the 3D Digital Twin.',
        },
        twin3d: twin3dSchema,
      },
      required: ['changeSummary', 'twin3d'],
    };

    const response = await generateContentResilient({
      model: MODEL_NAME,
      contents: `Current 3D Digital Twin JSON:\n${JSON.stringify(currentTwin).slice(0, 28000)}\n\nCurrently Selected Part ID: ${selectedPartId || 'None'}\nSource Context: ${sourceContext.slice(0, 6000)}\n\nStudent's Iteration Request: "${instruction.slice(0, 1200)}"\n\nUpdate the 3D Digital Twin to fulfill the student's request precisely. Keep 5-11 well-proportioned parts, maintain clear assembled coordinates and wide non-overlapping explodedOffset vectors, update connections, and enrich plain-English explanations & analogies.`,
      config: {
        systemInstruction:
          `You are an interactive 3D Digital Twin Architect (Grid 360 style). Evolve an existing explodable 3D educational model in response to live student prompts—adding sub-components, splitting layers, rearranging geometry (e.g., vertical stack, radial orbit, linear pipeline), highlighting bottlenecks/key concepts, or deepening explanations.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: iterateSchema,
      },
    });

    const parsed = JSON.parse(response.text || '{}') as Record<string, unknown>;
    const updatedTwin = sanitizeTwinBlueprint(
      parsed.twin3d,
      String((currentTwin as Record<string, unknown>).title || 'Interactive 3D Twin'),
    );
    const changeSummary = String(
      parsed.changeSummary || `Updated 3D Digital Twin based on: "${instruction.slice(0, 80)}"`,
    ).trim();
    updatedTwin.iterationNote = changeSummary;

    res.json({
      changeSummary,
      twin3d: updatedTwin,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// ============================================================================
// QUIZLET-INSPIRED INSTANT STUDY SET FORGE & OPTIMAL STUDY GUIDE ENGINE
// ============================================================================

const optimalStudyGuideSchema = {
  type: Type.OBJECT,
  properties: {
    bestStrategy: {
      type: Type.STRING,
      enum: ['cornell', 'feynman_visual', 'comparison_matrix', 'step_playbook', 'concept_hierarchy'],
      description:
        'Pick the SINGLE best study guide strategy to learn THIS specific topic the neatest and quickest way.',
    },
    strategyLabel: {
      type: Type.STRING,
      description: 'Human-readable name of the chosen strategy, e.g., "Step-by-Step Algorithm Playbook" or "Feynman Visual Analogy Guide".',
    },
    whyBestForTopic: {
      type: Type.STRING,
      description: '2 concise sentences explaining WHY this exact format is the neatest and fastest way to master this topic.',
    },
    estimatedStudyMinutes: {
      type: Type.INTEGER,
      description: 'Realistic focused review time in minutes (5 to 60).',
    },
    quickSummary: {
      type: Type.STRING,
      description: 'Crystal-clear 2-3 sentence executive takeaway for fast recall.',
    },
    sections: {
      type: Type.ARRAY,
      description: '4 to 7 neatly structured study guide sections matched to the chosen strategy.',
      items: {
        type: Type.OBJECT,
        properties: {
          heading: { type: Type.STRING },
          cueOrKey: { type: Type.STRING, description: 'Short cue question, step label, or memory anchor.' },
          content: { type: Type.STRING },
          exampleOrFormula: { type: Type.STRING },
        },
        required: ['heading', 'cueOrKey', 'content'],
      },
    },
    comparisonTable: {
      type: Type.ARRAY,
      description: 'Optional 3-6 row quick-reference comparison table when concepts contrast with each other.',
      items: {
        type: Type.OBJECT,
        properties: {
          item: { type: Type.STRING },
          keyTrait: { type: Type.STRING },
          whenToUse: { type: Type.STRING },
        },
        required: ['item', 'keyTrait', 'whenToUse'],
      },
    },
    commonMistakes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3-4 exam traps or common misconceptions to avoid.',
    },
    memoryShortcuts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3-4 quick mnemonics, visual hooks, or rules of thumb.',
    },
  },
  required: [
    'bestStrategy',
    'strategyLabel',
    'whyBestForTopic',
    'estimatedStudyMinutes',
    'quickSummary',
    'sections',
    'commonMistakes',
    'memoryShortcuts',
  ],
};

app.post('/api/study-sets/generate', upload.single('file'), async (req: Request, res: Response) => {
  const file = req.file;
  let remoteFileName: string | undefined;

  try {
    const requestedTitle = String(req.body.title || '').trim();
    const courseCode = String(req.body.courseCode || 'GENERAL').trim() || 'GENERAL';
    const sourceType = String(req.body.sourceType || 'Typed Notes').trim() || 'Typed Notes';
    const rawText = String(req.body.text || '').trim();

    if (!file && rawText.length < 15) {
      res.status(400).json({
        error: 'Provide live dictated notes, typed notes, an audio recording, a handwritten photo, or a PDF/document to forge a study set.',
      });
      return;
    }

    const studySetSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        extractedNotesSummary: {
          type: Type.STRING,
          description: 'Clean condensed study notes extracted from the audio, handwriting, PDF, or typed input (up to 2000 chars).',
        },
        optimalGuide: optimalStudyGuideSchema,
        cards: {
          type: Type.ARRAY,
          description: '8 to 14 crisp, high-yield flashcards ideal for SM-2 spaced repetition AND a fast term-to-definition Match Game (keep terms <= 70 chars and definitions concise & unmistakable).',
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              term: { type: Type.STRING },
              definition: { type: Type.STRING },
              hint: { type: Type.STRING },
              exampleOrFormula: { type: Type.STRING },
            },
            required: ['id', 'term', 'definition', 'hint'],
          },
        },
        practiceTest: {
          type: Type.ARRAY,
          description: '8 mixed practice exam questions: 4 mcq, 2 true_false, and 2 written recall questions.',
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              kind: { type: Type.STRING, enum: ['mcq', 'true_false', 'written'] },
              prompt: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctIndex: { type: Type.INTEGER },
              correctBoolean: { type: Type.BOOLEAN },
              expectedAnswer: { type: Type.STRING },
              explanation: { type: Type.STRING },
            },
            required: ['id', 'kind', 'prompt', 'expectedAnswer', 'explanation'],
          },
        },
      },
      required: ['title', 'extractedNotesSummary', 'optimalGuide', 'cards', 'practiceTest'],
    };

    const systemInstruction =
      `You are an expert Study Coach & Quizlet-style Learning Designer helping a visual AI/CS student turn ANY raw input (live class voice dictation, recorded lecture audio, handwritten notes photo, PDF slides, or typed notes) into instant, ultra-clean study materials.
1. First, analyze the topic's structure and select the SINGLE BEST study guide strategy from [cornell, feynman_visual, comparison_matrix, step_playbook, concept_hierarchy] that teaches THIS topic in the neatest, quickest way—explicitly explain why that method beats generic notes for this topic!
2. Create 8-14 crystal-clear flashcards with punchy terms and distinct definitions so they work seamlessly for BOTH spaced repetition (SM-2) AND timed tile-matching games.
3. Build an 8-question mixed Practice Test (4 multiple-choice with 4 options + correctIndex 0-3, 2 true/false with correctBoolean, and 2 concise written recall questions).${LATEX_GUIDANCE}`;

    const promptText = `Course: ${courseCode}\nSource Type: ${sourceType}\nTitle Hint: ${requestedTitle || 'Auto-detect crisp study title'}\n\nTransform this input into an Optimal Study Guide, SM-2 Flashcard Deck, and Mixed Practice Test.`;

    let responseText = '';

    if (file) {
      const ext = path.extname(file.originalname).toLowerCase();
      const mimeType = guessMimeType(file.path, file.originalname, file.mimetype);
      const isBinaryMultimodal =
        ext === '.pdf' ||
        mimeType === 'application/pdf' ||
        mimeType.startsWith('image/') ||
        mimeType.startsWith('audio/') ||
        mimeType.startsWith('video/');

      if (isBinaryMultimodal) {
        if (file.size <= 14 * 1024 * 1024) {
          const base64Data = fs.readFileSync(file.path).toString('base64');
          const response = await ai.models.generateContent({
            model: MODEL_NAME,
            contents: {
              parts: [
                { inlineData: { mimeType, data: base64Data } },
                {
                  text: `${promptText}\nFilename: ${file.originalname}${rawText ? `\nExtra student notes:\n${rawText.slice(0, 6000)}` : ''}`,
                },
              ],
            },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: studySetSchema,
            },
          });
          responseText = response.text ?? '';
        } else {
          const uploaded = await ai.files.upload({
            file: file.path,
            config: { mimeType, displayName: file.originalname },
          });
          remoteFileName = uploaded.name;
          const filePart = createPartFromUri(uploaded.uri ?? '', mimeType);
          const response = await ai.models.generateContent({
            model: MODEL_NAME,
            contents: {
              parts: [
                filePart,
                { text: `${promptText}\nFilename: ${file.originalname}` },
              ],
            },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: studySetSchema,
            },
          });
          responseText = response.text ?? '';
        }
      } else {
        let content = fs.readFileSync(file.path, 'utf8');
        if (ext === '.ipynb') content = extractIpynbText(content);
        const response = await ai.models.generateContent({
          model: MODEL_NAME,
          contents: `${promptText}\nFilename: ${file.originalname}\n\nNotes Content:\n${content.slice(0, 65000)}`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: studySetSchema,
          },
        });
        responseText = response.text ?? '';
      }
    } else {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `${promptText}\n\nStudent Notes / Live Dictation:\n${rawText.slice(0, 65000)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: studySetSchema,
        },
      });
      responseText = response.text ?? '';
    }

    const parsed = JSON.parse(responseText || '{}') as Record<string, unknown>;
    const nowIso = new Date().toISOString();
    const rawCards = Array.isArray(parsed.cards) ? parsed.cards : [];
    const cards = rawCards.slice(0, 30).map((item, idx) => {
      const c = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        id: String(c.id || `card_${idx + 1}`).trim() || `card_${idx + 1}`,
        term: String(c.term || `Key Concept ${idx + 1}`).trim(),
        definition: String(c.definition || '').trim(),
        hint: String(c.hint || 'Think about the core rule from the study guide.').trim(),
        ...(c.exampleOrFormula ? { exampleOrFormula: String(c.exampleOrFormula).trim() } : {}),
        easeFactor: 2.5,
        intervalDays: 0,
        repetitions: 0,
        lapses: 0,
        nextReviewAt: nowIso,
      };
    });

    const rawQuestions = Array.isArray(parsed.practiceTest) ? parsed.practiceTest : [];
    const practiceTest = rawQuestions.slice(0, 15).map((item, idx) => {
      const q = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const kind = q.kind === 'true_false' || q.kind === 'written' ? q.kind : 'mcq';
      return {
        id: String(q.id || `pq_${idx + 1}`).trim() || `pq_${idx + 1}`,
        kind,
        prompt: String(q.prompt || `Question ${idx + 1}`).trim(),
        ...(kind === 'mcq' && Array.isArray(q.options)
          ? { options: q.options.map(String).slice(0, 4) }
          : {}),
        ...(kind === 'mcq'
          ? { correctIndex: Math.max(0, Math.min(3, Math.round(Number(q.correctIndex) || 0))) }
          : {}),
        ...(kind === 'true_false' ? { correctBoolean: Boolean(q.correctBoolean) } : {}),
        expectedAnswer: String(q.expectedAnswer || '').trim(),
        explanation: String(q.explanation || '').trim(),
      };
    });

    res.json({
      title: requestedTitle || String(parsed.title || file?.originalname || 'Instant Study Set').trim(),
      courseCode,
      sourceType,
      sourceExcerpt: String(parsed.extractedNotesSummary || rawText).trim().slice(0, 5500),
      optimalGuide: parsed.optimalGuide,
      cards,
      practiceTest,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  } finally {
    safeUnlink(file?.path);
    if (remoteFileName) {
      await ai.files.delete({ name: remoteFileName }).catch(() => {});
    }
  }
});

// Regenerate a Study Set's guide into another study format on demand
app.post('/api/study-sets/guide-format', async (req: Request, res: Response) => {
  try {
    const title = String(req.body.title || 'Study Topic').trim();
    const courseCode = String(req.body.courseCode || 'GENERAL').trim();
    const sourceExcerpt = String(req.body.sourceExcerpt || '').trim();
    const targetStrategy = String(req.body.targetStrategy || 'cornell').trim();

    if (!sourceExcerpt) {
      res.status(400).json({ error: 'Missing topic content to reformat.' });
      return;
    }

    const strategyDescriptions: Record<string, string> = {
      cornell: 'Cornell Smart Notes (Cue Question -> Concise Answer + Bottom Synthesis)',
      feynman_visual: 'Feynman Visual Analogy Guide (Explain like I am 12 + vivid everyday mental pictures)',
      comparison_matrix: 'Side-by-Side Comparison Matrix (Contrast rules, tradeoffs, and when to use each)',
      step_playbook: 'Step-by-Step Algorithm & Formula Playbook (Ordered recipe + worked steps)',
      concept_hierarchy: 'Concept Hierarchy Cheat Sheet (Big Picture Tree -> Core Branches -> Key Facts)',
    };

    const targetDesc = strategyDescriptions[targetStrategy] || strategyDescriptions.cornell;

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Topic: ${title} (${courseCode})\nTarget Study Guide Strategy: ${targetStrategy} — ${targetDesc}\n\nSource Material:\n${sourceExcerpt.slice(0, 12000)}\n\nBuild an ultra-clean, fast-to-study guide strictly formatted using "${targetStrategy}". Set bestStrategy to "${targetStrategy}".`,
      config: {
        systemInstruction: `You are a master Study Guide Designer. Reformat the study topic cleanly into the requested study strategy so the student can revise it neatly and quickly.${LATEX_GUIDANCE}`,
        responseMimeType: 'application/json',
        responseSchema: optimalStudyGuideSchema,
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json({ optimalGuide: parsed });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// ============================================================
// OFFLINE HEALTH PROBE & MULTI-AI / EXTERNAL APP INTEGRATIONS
// ============================================================

app.get('/api/health', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    serverTime: new Date().toISOString(),
  });
});

app.get('/api/integrations/providers', (_req: Request, res: Response) => {
  const appUrl = (process.env.APP_URL || '').replace(/\/+$/, '');
  res.json({
    gemini: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    openai: Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 8),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim().length > 8),
    notion: Boolean(
      process.env.NOTION_TOKEN?.trim() && process.env.NOTION_PARENT_PAGE_ID?.trim(),
    ),
    jira: Boolean(
      process.env.JIRA_BASE_URL?.trim() &&
        process.env.JIRA_EMAIL?.trim() &&
        process.env.JIRA_API_TOKEN?.trim() &&
        process.env.JIRA_PROJECT_KEY?.trim(),
    ),
    appUrl,
    openapiPath: '/api/integrations/openapi.json',
  });
});

app.post('/api/integrations/ask', async (req: Request, res: Response) => {
  try {
    const provider = String(req.body.provider || 'gemini').toLowerCase().trim();
    const prompt = String(req.body.prompt || '').trim();
    const context = String(req.body.context || '').trim().slice(0, 12000);

    if (!prompt) {
      res.status(400).json({ error: 'Please enter a study question or prompt.' });
      return;
    }

    const fullUserPrompt = context
      ? `Study Context:\n${context}\n\nStudent Request:\n${prompt}`
      : prompt;

    if (provider === 'gemini') {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Gemini is not configured in server secrets yet. Check Settings -> Secrets.',
        });
        return;
      }
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: fullUserPrompt,
        config: {
          systemInstruction:
            'You are StudyTrack AI Tutor. Give a clear, structured, visual-learner-friendly explanation with bullet points, analogies, and concise action steps.',
        },
      });
      res.json({
        provider: 'gemini',
        model: MODEL_NAME,
        reply: (response.text || '').trim(),
      });
      return;
    }

    if (provider === 'openai') {
      const apiKey = process.env.OPENAI_API_KEY?.trim();
      if (!apiKey) {
        res.status(503).json({
          error:
            'OpenAI (ChatGPT API) is not configured in server Secrets yet. Add OPENAI_API_KEY in Settings -> Secrets for direct in-app routing, or use the 1-Click ChatGPT Plus Subscription Bridge above with zero extra API billing.',
        });
        return;
      }
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content:
                'You are a helpful study tutor connected to StudyTrack AI. Explain clearly for a visual learner with concise headings and examples.',
            },
            { role: 'user', content: fullUserPrompt },
          ],
        }),
      });
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        error?: { message?: string };
      };
      if (!resp.ok) {
        res.status(resp.status).json({
          error: data.error?.message || 'OpenAI API request failed. Verify OPENAI_API_KEY in Secrets.',
        });
        return;
      }
      res.json({
        provider: 'openai',
        model: 'gpt-4o-mini',
        reply: String(data.choices?.[0]?.message?.content || '').trim(),
      });
      return;
    }

    if (provider === 'anthropic') {
      const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
      if (!apiKey) {
        res.status(503).json({
          error:
            'Anthropic (Claude API) is not configured in server Secrets yet. Add ANTHROPIC_API_KEY in Settings -> Secrets for direct in-app routing, or use the 1-Click Claude Pro Subscription Bridge above with zero extra API billing.',
        });
        return;
      }
      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 1400,
          system:
            'You are a helpful study tutor connected to StudyTrack AI. Explain clearly for a visual learner with concise headings and examples.',
          messages: [{ role: 'user', content: fullUserPrompt }],
        }),
      });
      const data = (await resp.json()) as {
        content?: Array<{ type?: string; text?: string }>;
        error?: { message?: string };
      };
      if (!resp.ok) {
        res.status(resp.status).json({
          error:
            data.error?.message || 'Anthropic API request failed. Verify ANTHROPIC_API_KEY in Secrets.',
        });
        return;
      }
      const textParts = (data.content || [])
        .filter((c) => c.type === 'text' && c.text)
        .map((c) => c.text)
        .join('\n');
      res.json({
        provider: 'anthropic',
        model: 'claude-sonnet-4-20250514',
        reply: textParts.trim(),
      });
      return;
    }

    res.status(400).json({ error: 'Unsupported provider. Choose gemini, openai, or anthropic.' });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Multi-AI request failed.',
    });
  }
});

const ALLOWED_WEBHOOK_HOSTS = new Set([
  'hooks.zapier.com',
  'hook.us1.make.com',
  'hook.us2.make.com',
  'hook.eu1.make.com',
  'hook.eu2.make.com',
  'hooks.slack.com',
  'discord.com',
  'discordapp.com',
  'maker.ifttt.com',
  'hooks.airtable.com',
]);

function isPrivateOrLoopbackIp(ip: string): boolean {
  if (ip === '::1' || ip === '0:0:0:0:0:0:0:1') return true;
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) return true;
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return false;
  if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  return false;
}

app.post('/api/integrations/webhook', async (req: Request, res: Response) => {
  try {
    const rawUrl = String(req.body.webhookUrl || '').trim();
    const title = String(req.body.title || 'StudyTrack AI Update').trim().slice(0, 140);
    const summary = String(req.body.summary || '').trim().slice(0, 3500);

    if (!rawUrl || !summary) {
      res.status(400).json({ error: 'Webhook URL and study summary are required.' });
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'Please enter a valid HTTPS webhook URL.' });
      return;
    }

    const hostname = parsedUrl.hostname.toLowerCase();
    if (parsedUrl.protocol !== 'https:' || net.isIP(hostname) !== 0) {
      res.status(400).json({ error: 'Only HTTPS webhook URLs on supported automation hosts are allowed.' });
      return;
    }

    if (!ALLOWED_WEBHOOK_HOSTS.has(hostname)) {
      res.status(400).json({
        error:
          'Supported webhook hosts: Zapier (hooks.zapier.com), Make (hook.*.make.com), Slack (hooks.slack.com), Discord (discord.com/api/webhooks/...), and IFTTT (maker.ifttt.com).',
      });
      return;
    }

    if (
      (hostname === 'discord.com' || hostname === 'discordapp.com') &&
      !parsedUrl.pathname.startsWith('/api/webhooks/')
    ) {
      res.status(400).json({ error: 'Discord webhooks must use the /api/webhooks/ path.' });
      return;
    }

    const resolved = await dns.lookup(hostname, { all: true }).catch(() => []);
    if (resolved.length === 0 || resolved.some((r) => isPrivateOrLoopbackIp(r.address))) {
      res.status(400).json({ error: 'Webhook host could not be verified as a public endpoint.' });
      return;
    }

    const isDiscord = hostname === 'discord.com' || hostname === 'discordapp.com';
    const isSlack = hostname === 'hooks.slack.com';
    const payload = isDiscord
      ? { content: `**${title}**\n${summary.slice(0, 1850)}` }
      : isSlack
        ? { text: `*${title}*\n${summary.slice(0, 2800)}` }
        : {
            source: 'StudyTrack AI',
            event: 'study_snapshot',
            title,
            summary,
            sentAt: new Date().toISOString(),
          };

    const upstream = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify(payload),
    });

    if (!upstream.ok) {
      res.status(502).json({
        error: `Webhook endpoint returned HTTP ${upstream.status}. Double-check your webhook URL.`,
      });
      return;
    }

    res.json({ ok: true, deliveredTo: hostname, sentAt: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to deliver webhook.',
    });
  }
});

app.post('/api/integrations/notion/sync', async (req: Request, res: Response) => {
  try {
    const notionToken = process.env.NOTION_TOKEN?.trim();
    const parentPageId = process.env.NOTION_PARENT_PAGE_ID?.trim();
    if (!notionToken || !parentPageId) {
      res.status(503).json({
        error:
          'Notion live sync is not configured in server Secrets yet. Add NOTION_TOKEN and NOTION_PARENT_PAGE_ID in Settings -> Secrets, or use the offline Notion Markdown (.md) export.',
      });
      return;
    }

    const title = String(req.body.title || 'StudyTrack AI Notes').trim().slice(0, 180);
    const content = String(req.body.content || '').trim().slice(0, 15000);
    if (!content) {
      res.status(400).json({ error: 'Study content is required to push a Notion page.' });
      return;
    }

    const cleanParentId = parentPageId.replace(/[^a-fA-F0-9-]/g, '');
    if (cleanParentId.length < 32) {
      res.status(400).json({ error: 'Invalid NOTION_PARENT_PAGE_ID configured in Secrets.' });
      return;
    }

    // Split into <= 1800-char chunks to satisfy Notion block size limits
    const chunks: string[] = [];
    for (let i = 0; i < content.length; i += 1800) {
      chunks.push(content.slice(i, i + 1800));
    }

    const upstream = await fetch('https://api.notion.com/v1/pages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${notionToken}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        parent: { page_id: cleanParentId },
        properties: {
          title: {
            title: [{ text: { content: title } }],
          },
        },
        children: chunks.slice(0, 20).map((chunk) => ({
          object: 'block',
          type: 'paragraph',
          paragraph: {
            rich_text: [{ type: 'text', text: { content: chunk } }],
          },
        })),
      }),
    });

    const data = (await upstream.json()) as { id?: string; url?: string; message?: string };
    if (!upstream.ok) {
      res.status(upstream.status).json({
        error: data.message || 'Notion API request failed. Check NOTION_TOKEN and page sharing access.',
      });
      return;
    }

    res.json({ ok: true, pageId: data.id || '', url: data.url || '' });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to sync page to Notion.',
    });
  }
});

app.post('/api/integrations/jira/create-issue', async (req: Request, res: Response) => {
  try {
    const jiraBase = process.env.JIRA_BASE_URL?.trim();
    const jiraEmail = process.env.JIRA_EMAIL?.trim();
    const jiraToken = process.env.JIRA_API_TOKEN?.trim();
    const projectKey = process.env.JIRA_PROJECT_KEY?.trim();

    if (!jiraBase || !jiraEmail || !jiraToken || !projectKey) {
      res.status(503).json({
        error:
          'Jira Cloud sync is not configured in server Secrets yet. Add JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN, and JIRA_PROJECT_KEY in Settings -> Secrets, or download the offline Jira CSV import.',
      });
      return;
    }

    let parsedBase: URL;
    try {
      parsedBase = new URL(jiraBase);
    } catch {
      res.status(400).json({ error: 'JIRA_BASE_URL in Secrets must be a valid https://*.atlassian.net URL.' });
      return;
    }

    const host = parsedBase.hostname.toLowerCase();
    if (
      parsedBase.protocol !== 'https:' ||
      net.isIP(host) !== 0 ||
      !host.endsWith('.atlassian.net')
    ) {
      res.status(400).json({
        error: 'JIRA_BASE_URL must use HTTPS on an official *.atlassian.net Jira Cloud domain.',
      });
      return;
    }

    const resolved = await dns.lookup(host, { all: true }).catch(() => []);
    if (resolved.length === 0 || resolved.some((r) => isPrivateOrLoopbackIp(r.address))) {
      res.status(400).json({ error: 'Jira host could not be verified as a public endpoint.' });
      return;
    }

    const summary = String(req.body.summary || '').trim().slice(0, 220);
    const description = String(req.body.description || 'Created from StudyTrack AI').trim().slice(0, 3500);
    const rawType = String(req.body.issueType || 'Task').trim();
    const issueType = ['Task', 'Story', 'Bug'].includes(rawType) ? rawType : 'Task';
    const rawDue = String(req.body.dueDate || '').trim();
    const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDue) ? rawDue : undefined;

    if (!summary) {
      res.status(400).json({ error: 'Issue summary is required.' });
      return;
    }

    const authHeader = Buffer.from(`${jiraEmail}:${jiraToken}`).toString('base64');
    const fields: Record<string, unknown> = {
      project: { key: projectKey },
      summary,
      issuetype: { name: issueType },
      description: {
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: description }],
          },
        ],
      },
    };
    if (dueDate) fields.duedate = dueDate;

    const upstream = await fetch(`${parsedBase.origin}/rest/api/3/issue`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({ fields }),
    });

    const data = (await upstream.json()) as {
      key?: string;
      id?: string;
      errorMessages?: string[];
    };
    if (!upstream.ok) {
      res.status(upstream.status).json({
        error:
          (data.errorMessages && data.errorMessages[0]) ||
          'Jira API rejected the issue creation. Verify JIRA_PROJECT_KEY and credentials in Secrets.',
      });
      return;
    }

    res.json({
      ok: true,
      key: data.key || data.id || '',
      url: data.key ? `${parsedBase.origin}/browse/${data.key}` : parsedBase.origin,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to create Jira issue.',
    });
  }
});

app.get('/api/integrations/openapi.json', (req: Request, res: Response) => {
  const baseUrl =
    (process.env.APP_URL || '').replace(/\/+$/, '') ||
    `${req.protocol}://${req.get('host')}`;
  res.json({
    openapi: '3.1.0',
    info: {
      title: 'StudyTrack AI Integration API',
      version: '1.0.0',
      description:
        'Connect StudyTrack AI with Custom GPT Actions, Zapier, Make, n8n, or Claude MCP bridge workflows.',
    },
    servers: [{ url: baseUrl }],
    paths: {
      '/api/health': {
        get: {
          operationId: 'checkHealth',
          summary: 'Verify StudyTrack AI service reachability',
          responses: { '200': { description: 'Service is online' } },
        },
      },
      '/api/integrations/providers': {
        get: {
          operationId: 'listAiProviders',
          summary: 'Check which server-side AI providers are enabled',
          responses: { '200': { description: 'Provider status flags' } },
        },
      },
      '/api/integrations/ask': {
        post: {
          operationId: 'askStudyAi',
          summary: 'Ask a study question through Gemini, OpenAI, or Claude server routes',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    provider: { type: 'string', enum: ['gemini', 'openai', 'anthropic'] },
                    prompt: { type: 'string' },
                    context: { type: 'string' },
                  },
                  required: ['prompt'],
                },
              },
            },
          },
          responses: { '200': { description: 'Structured AI study response' } },
        },
      },
    },
  });
});

// Direct microphone / audio file transcription using gemini-3.5-transcribe
app.post('/api/audio/transcribe', upload.single('audio'), async (req: Request, res: Response) => {
  const file = req.file;
  let remoteFileName: string | undefined;

  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }
    if (!file || file.size === 0) {
      res.status(400).json({ error: 'No audio recording was received. Please record or upload audio and try again.' });
      return;
    }

    const rawMime = String(file.mimetype || 'audio/webm').split(';')[0].trim().toLowerCase();
    const mimeType =
      rawMime.startsWith('audio/')
        ? rawMime
        : rawMime === 'video/webm'
          ? 'audio/webm'
          : guessMimeType(file.path, file.originalname, 'audio/webm');

    const promptText =
      String(req.body.prompt || '').trim() ||
      'Transcribe this audio accurately into clean, punctuated text. Preserve technical, coding, math, and course terms.';

    let transcript = '';
    if (file.size <= 10 * 1024 * 1024) {
      const audioBase64 = fs.readFileSync(file.path).toString('base64');
      const transcribeResp = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: audioBase64 } },
            { text: promptText },
          ],
        },
      });
      transcript = String(transcribeResp.text || '').trim();
    } else {
      let uploadedAudio = await ai.files.upload({
        file: file.path,
        config: { mimeType, displayName: file.originalname || 'mic_recording.webm' },
      });
      remoteFileName = uploadedAudio.name;
      let waitCount = 0;
      while (uploadedAudio.state === 'PROCESSING' && waitCount < 45) {
        await new Promise((r) => setTimeout(r, 1500));
        if (uploadedAudio.name) {
          uploadedAudio = await ai.files.get({ name: uploadedAudio.name });
        }
        waitCount++;
      }
      if (uploadedAudio.state === 'FAILED' || !uploadedAudio.uri) {
        throw new Error('Could not process the uploaded audio file.');
      }
      const transcribeResp = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            createPartFromUri(uploadedAudio.uri, uploadedAudio.mimeType || mimeType),
            { text: promptText },
          ],
        },
      });
      transcript = String(transcribeResp.text || '').trim();
    }

    if (!transcript) {
      res.status(400).json({ error: 'No clear speech was detected. Please speak closer to your mic and try again.' });
      return;
    }

    res.json({
      transcript,
      model: 'gemini-3.5-transcribe',
      mimeType,
      bytes: file.size,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  } finally {
    if (file?.path && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
    if (remoteFileName) {
      ai.files.delete({ name: remoteFileName }).catch(() => {});
    }
  }
});

// Adaptive Mastery Study Roadmap Generator (Syllabus upload or Topic -> Verified Sources + Eastern Pedagogy + Spaced Repetition + Assistive Mode)
const VERIFIED_ROADMAP_ALLOWLIST = [
  { domain: 'w3schools.com', title: 'W3Schools Interactive Web, Python & SQL Tutorials', url: 'https://www.w3schools.com/', category: 'Web Basics (HTML/CSS/JS)' },
  { domain: 'developer.mozilla.org', title: 'MDN Web Docs Complete Curriculum', url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development', category: 'Web Basics (HTML/CSS/JS)' },
  { domain: 'react.dev', title: 'React Official Documentation', url: 'https://react.dev/learn', category: 'React, Vite & Angular' },
  { domain: 'vite.dev', title: 'Vite Official Guide', url: 'https://vite.dev/guide/', category: 'React, Vite & Angular' },
  { domain: 'angular.dev', title: 'Angular Official Tutorials', url: 'https://angular.dev/tutorials', category: 'React, Vite & Angular' },
  { domain: 'nodejs.org', title: 'Node.js Official Learn Guide', url: 'https://nodejs.org/en/learn/getting-started/introduction-to-nodejs', category: 'Node, Backend & SQL' },
  { domain: 'postgresql.org', title: 'PostgreSQL Official Documentation & Tutorial', url: 'https://www.postgresql.org/docs/current/tutorial.html', category: 'Node, Backend & SQL' },
  { domain: 'docs.python.org', title: 'Python Official Tutorial', url: 'https://docs.python.org/3/tutorial/', category: 'Python, AI & Statistics' },
  { domain: 'khanacademy.org', title: 'Khan Academy Statistics, Calculus & Computing', url: 'https://www.khanacademy.org/math/statistics-probability', category: 'Python, AI & Statistics' },
  { domain: 'scikit-learn.org', title: 'Scikit-Learn Machine Learning User Guide', url: 'https://scikit-learn.org/stable/user_guide.html', category: 'Python, AI & Statistics' },
  { domain: 'pytorch.org', title: 'PyTorch Official Deep Learning Tutorials', url: 'https://pytorch.org/tutorials/', category: 'Python, AI & Statistics' },
  { domain: 'huggingface.co', title: 'Hugging Face NLP & LLM Course', url: 'https://huggingface.co/learn/nlp-course/chapter1/1', category: 'Python, AI & Statistics' },
  { domain: 'kaggle.com', title: 'Kaggle Free Micro-Courses (Python, Pandas, ML)', url: 'https://www.kaggle.com/learn', category: 'Python, AI & Statistics' },
  { domain: 'ocw.mit.edu', title: 'MIT OpenCourseWare Free Lectures & Syllabi', url: 'https://ocw.mit.edu/', category: 'Python, AI & Statistics' },
  { domain: 'w3.org', title: 'W3C Web Accessibility Initiative (WAI) Guides', url: 'https://www.w3.org/WAI/fundamentals/accessibility-intro/', category: 'Entry-Level Software Guides' },
];

const REPUTABLE_DOMAIN_KEYWORDS = [
  'w3schools.com',
  'developer.mozilla.org',
  'khanacademy.org',
  'ocw.mit.edu',
  'stanford.edu',
  'harvard.edu',
  'python.org',
  'react.dev',
  'vite.dev',
  'angular.dev',
  'nodejs.org',
  'postgresql.org',
  'kaggle.com',
  'scikit-learn.org',
  'pytorch.org',
  'tensorflow.org',
  'huggingface.co',
  'github.com',
  'typescriptlang.org',
  'fastapi.tiangolo.com',
  'w3.org',
  'freecodecamp.org',
  'geeksforgeeks.org',
  'statquest.org',
  'css-tricks.com',
  'javascript.info',
  'numpy.org',
  'pandas.pydata.org',
  'coursera.org',
  'edx.org',
];

function isTrustedAcademicOrDevUrl(rawUrl: string): { ok: boolean; domain: string } {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return { ok: false, domain: '' };
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const trusted =
      host.endsWith('.edu') ||
      host.endsWith('.gov') ||
      host.endsWith('.org') ||
      REPUTABLE_DOMAIN_KEYWORDS.some((d) => host === d || host.endsWith(`.${d}`));
    return { ok: trusted, domain: host };
  } catch {
    return { ok: false, domain: '' };
  }
}

app.post('/api/roadmap/generate', upload.single('file'), async (req: Request, res: Response) => {
  const file = req.file;
  let remoteFileName: string | undefined;

  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const topicGoal = String(req.body.topicGoal || '').trim().slice(0, 400);
    const courseCode = String(req.body.courseCode || 'GENERAL').trim().slice(0, 24);
    const learnerStyleRaw = String(req.body.learnerStyle || 'visual').trim();
    const learnerStyle =
      learnerStyleRaw === 'auditory' ||
      learnerStyleRaw === 'visual' ||
      learnerStyleRaw === 'hands_on' ||
      learnerStyleRaw === 'reading'
        ? learnerStyleRaw
        : 'visual';
    const assistiveNeeds = String(req.body.assistiveNeeds || '').trim().slice(0, 600);
    const minutesPerDay = Math.max(10, Math.min(240, Number(req.body.minutesPerDay) || 30));
    const pastedSyllabus = String(req.body.syllabusText || '').trim().slice(0, 60000);
    const knownCourses = parseCoursesField(req.body.courses);

    if (!file && !topicGoal && !pastedSyllabus) {
      res.status(400).json({
        error: 'Please enter a topic goal or upload a syllabus file (PDF, TXT, MD, CSV, or JSON).',
      });
      return;
    }

    // Step 1: Extract syllabus text if a file was uploaded
    let extractedSyllabus = pastedSyllabus;
    let sourceLabel = topicGoal ? `Topic: ${topicGoal}` : 'Pasted Syllabus';

    if (file) {
      sourceLabel = `Syllabus: ${file.originalname}`;
      const ext = path.extname(file.originalname).toLowerCase();
      const mimeType = guessMimeType(file.path, file.originalname, file.mimetype);
      const allowedExts = new Set(['.pdf', '.txt', '.md', '.csv', '.json']);
      if (!allowedExts.has(ext) && mimeType !== 'application/pdf') {
        res.status(400).json({
          error: 'Unsupported syllabus file format. Please upload .pdf, .txt, .md, .csv, or .json.',
        });
        return;
      }

      if (ext === '.pdf' || mimeType === 'application/pdf') {
        const extractPrompt =
          'Extract the full course syllabus outline, module titles, weekly topics, learning objectives, and key formulas/tools from this PDF in clean plain text.';
        if (file.size <= 14 * 1024 * 1024) {
          const base64Data = fs.readFileSync(file.path).toString('base64');
          const extractResp = await generateContentResilient({
            model: FALLBACK_MODEL_NAME,
            contents: {
              parts: [
                { inlineData: { mimeType: 'application/pdf', data: base64Data } },
                { text: extractPrompt },
              ],
            },
          });
          extractedSyllabus = `${extractedSyllabus}\n${extractResp.text || ''}`.trim().slice(0, 60000);
        } else {
          const uploaded = await ai.files.upload({
            file: file.path,
            config: { mimeType: 'application/pdf', displayName: file.originalname },
          });
          remoteFileName = uploaded.name;
          const filePart = createPartFromUri(uploaded.uri ?? '', 'application/pdf');
          const extractResp = await generateContentResilient({
            model: FALLBACK_MODEL_NAME,
            contents: {
              parts: [filePart, { text: extractPrompt }],
            },
          });
          extractedSyllabus = `${extractedSyllabus}\n${extractResp.text || ''}`.trim().slice(0, 60000);
        }
      } else {
        const rawText = fs.readFileSync(file.path, 'utf8');
        extractedSyllabus = `${extractedSyllabus}\n${rawText}`.trim().slice(0, 60000);
      }
    }

    // Step 2: Live Google Search Grounding to find verified authoritative documentation & learning URLs
    const discoveryQuery = topicGoal || extractedSyllabus.slice(0, 260);
    const searchCandidates: Array<{
      title: string;
      url: string;
      domain: string;
      category: string;
      whyRecommended: string;
    }> = [];
    const seenUrls = new Set<string>();

    try {
      const searchResp = await generateContentResilient({
        model: MODEL_NAME,
        contents: `Find the most reputable official documentation, university open-courseware, W3Schools, MDN, Khan Academy, Python.org, or interactive learning resources to master: "${discoveryQuery}". Return concise summaries of what each source teaches.`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });
      const chunks = searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      for (const ch of chunks) {
        const uri = ch?.web?.uri;
        if (!uri || seenUrls.has(uri)) continue;
        const check = isTrustedAcademicOrDevUrl(uri);
        if (check.ok) {
          seenUrls.add(uri);
          searchCandidates.push({
            title: String(ch.web?.title || check.domain).slice(0, 140),
            url: uri.slice(0, 500),
            domain: check.domain,
            category: 'Python, AI & Statistics',
            whyRecommended: `Verified search-grounded resource from ${check.domain}.`,
          });
        }
      }
    } catch {
      // Fallback cleanly to curated verified allowlist below if search grounding hits transient failure
    }

    // Merge relevant curated reputable resources so every topic always has rock-solid verified URLs
    const loweredQuery = `${topicGoal} ${extractedSyllabus.slice(0, 1200)}`.toLowerCase();
    for (const item of VERIFIED_ROADMAP_ALLOWLIST) {
      if (seenUrls.has(item.url)) continue;
      const isMatch =
        loweredQuery.includes('web') ||
        loweredQuery.includes('html') ||
        loweredQuery.includes('css') ||
        loweredQuery.includes('javascript') ||
        loweredQuery.includes('react') ||
        loweredQuery.includes('python') ||
        loweredQuery.includes('stat') ||
        loweredQuery.includes('ai') ||
        loweredQuery.includes('machine') ||
        loweredQuery.includes('sql') ||
        loweredQuery.includes('node');
      if (
        !isMatch ||
        loweredQuery.includes(item.domain.split('.')[0]) ||
        loweredQuery.includes(item.category.split(' ')[0].toLowerCase()) ||
        searchCandidates.length < 4
      ) {
        seenUrls.add(item.url);
        searchCandidates.push({
          title: item.title,
          url: item.url,
          domain: item.domain,
          category: item.category,
          whyRecommended: `Official reputable learning documentation on ${item.domain}.`,
        });
      }
      if (searchCandidates.length >= 10) break;
    }

    const roadmapSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        courseCode: { type: Type.STRING },
        topicSummary: { type: Type.STRING },
        detectedSyllabusUnits: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        stages: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              stageNumber: { type: Type.INTEGER },
              title: { type: Type.STRING },
              focusOutcome: { type: Type.STRING },
              japaneseChineseMethod: {
                type: Type.STRING,
                enum: [
                  'kaizen',
                  'kumon_scaffolding',
                  'radical_chunking',
                  'bansho_visual',
                  'hansei_cuotiben',
                  'spaced_repetition',
                ],
              },
              methodTitle: { type: Type.STRING },
              methodExplanation: { type: Type.STRING },
              banshoVisualModel: { type: Type.STRING },
              auditoryScript: { type: Type.STRING },
              kaizenMicroStep: { type: Type.STRING },
              kumonDrill: { type: Type.STRING },
              radicalDecomposition: { type: Type.STRING },
              activeRecallQuestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              errorReflectionPrompt: { type: Type.STRING },
              spacedReviewDays: {
                type: Type.ARRAY,
                items: { type: Type.INTEGER },
              },
              estimatedMinutes: { type: Type.INTEGER },
            },
            required: [
              'stageNumber',
              'title',
              'focusOutcome',
              'japaneseChineseMethod',
              'methodTitle',
              'methodExplanation',
              'banshoVisualModel',
              'auditoryScript',
              'kaizenMicroStep',
              'kumonDrill',
              'radicalDecomposition',
              'activeRecallQuestions',
              'errorReflectionPrompt',
              'spacedReviewDays',
              'estimatedMinutes',
            ],
          },
        },
        verifiedResources: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              url: { type: Type.STRING },
              domain: { type: Type.STRING },
              category: {
                type: Type.STRING,
                enum: [
                  'Web Basics (HTML/CSS/JS)',
                  'React, Vite & Angular',
                  'Node, Backend & SQL',
                  'Python, AI & Statistics',
                  'UI & Animation Inspiration',
                  'GitHub Repos & Playgrounds',
                  'Entry-Level Software Guides',
                ],
              },
              whyRecommended: { type: Type.STRING },
              learnerFit: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['title', 'url', 'domain', 'category', 'whyRecommended', 'learnerFit'],
          },
        },
        starterCards: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              term: { type: Type.STRING },
              definition: { type: Type.STRING },
              hint: { type: Type.STRING },
              exampleOrFormula: { type: Type.STRING },
            },
            required: ['term', 'definition', 'hint', 'exampleOrFormula'],
          },
        },
      },
      required: [
        'title',
        'courseCode',
        'topicSummary',
        'detectedSyllabusUnits',
        'stages',
        'verifiedResources',
        'starterCards',
      ],
    };

    const styleGuidance: Record<string, string> = {
      visual:
        'Lead with vivid spatial/diagram analogies, crisp box-and-arrow visual blueprints in banshoVisualModel, color/shape mental metaphors, and step-by-step visual flows.',
      auditory:
        'Lead with unforgettable storytelling, rhythmic spoken hooks, lively MC/coach energy in auditoryScript, everyday metaphors, and call-and-response memory cues.',
      hands_on:
        'Lead with fast interactive mini-challenges, build-it-yourself micro-tasks, code/problem puzzles, and trial-and-error intuition.',
      reading:
        'Lead with ultra-crisp 60-second cheat sheets, pattern breakdowns, side-by-side contrasts, and high-yield recall flashcards.',
    };

    const synthesisPrompt = `Design an adaptive, fun, engaging, and unforgettable mastery syllabus map for a student.
Student Courses: [${knownCourses}]
Course Code Hint: ${courseCode}
Topic Goal: ${topicGoal || 'Master uploaded syllabus'}
Primary Learner Style: ${learnerStyle} (${styleGuidance[learnerStyle]})
Assistive / Special Needs Accommodations: ${assistiveNeeds || 'Accessible screen-reader/TalkBack ready, clear auditory script, low cognitive clutter'}
Daily Focus Budget: ${minutesPerDay} minutes/day

Uploaded Syllabus / Reference Excerpt:
${extractedSyllabus ? extractedSyllabus.slice(0, 18000) : 'No uploaded syllabus — synthesize a progressive, fun curriculum from fundamentals to applied mastery.'}

Verified Reputable Sources Pool (YOU MUST ONLY pick URLs verbatim from this pool—never invent URLs):
${JSON.stringify(searchCandidates, null, 2)}

Requirements:
1. Build 4 to 6 sequential mastery stages mapped directly from the syllabus units, blending **Japanese & Chinese learning/teaching methods** with **unforgettable hooks, fun quick-wins, & SM-2 Spaced Repetition**:
   - \`methodExplanation\`: Open with a vivid, unforgettable **Sticky Analogy** (real-world story/picture) that makes the core concept click instantly and never leave memory.
   - **Kaizen Speed-Win (改善)**: a fun ${Math.min(10, minutesPerDay)}-minute interactive micro-win in \`kaizenMicroStep\` that gives immediate confidence.
   - **Kumon Incremental Scaffolding**: a clear solved example followed by a 1-step mastery challenge in \`kumonDrill\`.
   - **Chinese Hanzi / Radical Chunking**: break intimidating jargon, formulas, or syntax into 3–4 simple reusable building blocks in \`radicalDecomposition\`.
   - **Japanese Bansho (板書) Visual Blackboard**: an organized arrow-connected flow diagram in \`banshoVisualModel\` (e.g., \`[Input] ──▶ [Core Rule] ──▶ [Result]\`) tailored for visual learners.
   - **Hansei / Cuòtíběn (錯題本) Mistake Trap**: call out the #1 common misconception and ask a quick reflection check in \`errorReflectionPrompt\`.
   - **Spaced Repetition**: concrete day intervals (e.g., [1, 3, 7, 21]).
2. Write \`auditoryScript\` for EVERY stage as an energetic, memorable, plain-English spoken story (60–110 words) — like a charismatic host/coach using vivid analogies and conversational rhythm so auditory learners remember effortlessly.
3. Select 4 to 8 \`verifiedResources\` using ONLY the exact \`url\` values provided in the Verified Reputable Sources Pool above.
4. Generate 6 crisp \`starterCards\` with sticky hints ready for 60-second flip practice and SM-2 spaced repetition.${LATEX_GUIDANCE}`;

    const synthesisResp = await generateContentResilient({
      model: MODEL_NAME,
      contents: synthesisPrompt,
      config: {
        systemInstruction:
          'You are an inspiring, memorable curriculum architect who turns dry syllabi into fun, unforgettable learning experiences tailored to visual, auditory, hands-on, and reading styles, using Japanese/Chinese mastery pedagogy (Kaizen, Kumon, Bansho, Radical Chunking, Cuòtíběn) and inclusive assistive clarity.',
        responseMimeType: 'application/json',
        responseSchema: roadmapSchema,
      },
    });

    const parsed = JSON.parse(synthesisResp.text || '{}') as Record<string, unknown>;
    const allowedUrls = new Set(searchCandidates.map((c) => c.url));
    const rawVerified = Array.isArray(parsed.verifiedResources)
      ? (parsed.verifiedResources as Array<Record<string, unknown>>)
      : [];

    const filteredResources = rawVerified
      .filter((r) => allowedUrls.has(String(r.url || '').trim()))
      .slice(0, 10)
      .map((r) => ({
        title: String(r.title || 'Verified Resource').slice(0, 160),
        url: String(r.url || '').trim(),
        domain: String(r.domain || 'reputable.org').slice(0, 120),
        category: String(r.category || 'Python, AI & Statistics'),
        whyRecommended: String(r.whyRecommended || 'Verified curriculum source').slice(0, 400),
        learnerFit: Array.isArray(r.learnerFit) ? r.learnerFit.map(String).slice(0, 4) : [learnerStyle],
      }));

    // Ensure at least the top verified search candidates are included if model trimmed any
    const finalResources =
      filteredResources.length >= 2
        ? filteredResources
        : searchCandidates.slice(0, 5).map((c) => ({
            title: c.title,
            url: c.url,
            domain: c.domain,
            category: c.category,
            whyRecommended: c.whyRecommended,
            learnerFit: [learnerStyle, 'reading'],
          }));

    res.json({
      title: String(parsed.title || topicGoal || 'Mastery Roadmap').slice(0, 200),
      courseCode:
        courseCode === 'ALL' || courseCode === 'AUTO'
          ? String(parsed.courseCode || 'GENERAL').slice(0, 24)
          : courseCode,
      topicGoal: topicGoal || String(parsed.title || 'Syllabus Mastery'),
      sourceLabel,
      learnerStyle,
      assistiveModeNotes:
        assistiveNeeds ||
        'Includes spoken auditory walkthroughs, Bansho visual breakdowns, dyslexia-friendly spacing compatibility, and step-by-step focus mode.',
      topicSummary: String(parsed.topicSummary || '').slice(0, 3000),
      detectedSyllabusUnits: Array.isArray(parsed.detectedSyllabusUnits)
        ? parsed.detectedSyllabusUnits.map(String).slice(0, 24)
        : [],
      stages: Array.isArray(parsed.stages)
        ? (parsed.stages as Array<Record<string, unknown>>).slice(0, 10).map((s, idx) => ({
            ...s,
            stageNumber: Number(s.stageNumber) || idx + 1,
            completed: false,
          }))
        : [],
      verifiedResources: finalResources,
      starterCards: Array.isArray(parsed.starterCards) ? parsed.starterCards.slice(0, 12) : [],
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  } finally {
    safeUnlink(file?.path);
    if (remoteFileName) {
      try {
        await ai.files.delete({ name: remoteFileName });
      } catch {
        // ignore cleanup errors
      }
    }
  }
});

// Bite-sized TikTok / YouTube Shorts Study Reel Generator
app.post('/api/shorts/generate', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const topic = String(req.body.topic || '').trim().slice(0, 240);
    const courseCode = String(req.body.courseCode || 'ALL').trim().slice(0, 24);
    const vibe = String(req.body.vibe || 'hype_mc').trim();
    const count = Math.max(3, Math.min(8, Number(req.body.count) || 6));
    const courses = Array.isArray(req.body.courses) ? req.body.courses.slice(0, 6) : [];
    const lectures = Array.isArray(req.body.lectures) ? req.body.lectures.slice(0, 4) : [];
    const modules = Array.isArray(req.body.modules) ? req.body.modules.slice(0, 4) : [];

    const vibeGuide: Record<string, string> = {
      hype_mc:
        'Energetic stage-host MC vibe: sharp opening hooks, punchy momentum, crystal-clear everyday words.',
      juicy_gossip:
        'Playful gossip/bestie-tea storytelling: memorable drama and relatable analogies between concepts while keeping facts 100% accurate.',
      sports_cast:
        'World Cup / Olympic championship broadcaster vibe: vivid play-by-play energy and dramatic builds.',
      rapid_exam:
        'Fast-paced exam speedrun vibe: spotlight classic student traps, edge cases, and high-yield recall.',
      visual_story:
        'Japanese Bansho / visual mental-map vibe: paint concrete spatial mental models and clean step sequences.',
    };

    const contextSummary = [
      courses.length > 0
        ? `Courses: ${courses.map((c: Record<string, unknown>) => `${c.code} (${c.title})`).join(', ')}`
        : '',
      lectures.length > 0
        ? `Lectures: ${lectures.map((l: Record<string, unknown>) => `${l.courseCode}: ${l.title} — ${String(l.plainEnglishSummary || '').slice(0, 180)}`).join(' | ')}`
        : '',
      modules.length > 0
        ? `Modules: ${modules.map((m: Record<string, unknown>) => `${m.courseCode}: ${m.title} — ${String(m.overview || '').slice(0, 180)}`).join(' | ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const shortsSchema = {
      type: Type.OBJECT,
      properties: {
        shorts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              kind: {
                type: Type.STRING,
                enum: [
                  'concept_hook',
                  'quiz_challenge',
                  'flashcard_flip',
                  'code_output',
                  'fix_bug',
                  'audio_story',
                ],
              },
              courseCode: { type: Type.STRING },
              topic: { type: Type.STRING },
              hookLine: { type: Type.STRING },
              headline: { type: Type.STRING },
              body: { type: Type.STRING },
              spokenScript: { type: Type.STRING },
              takeaway: { type: Type.STRING },
              codeOrFormula: { type: Type.STRING },
              buggyCode: { type: Type.STRING },
              fixedHint: { type: Type.STRING },
              expectedCheck: { type: Type.STRING },
              codeLanguage: {
                type: Type.STRING,
                enum: ['python', 'javascript', 'sql', 'react'],
              },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctIndex: { type: Type.INTEGER },
              cardFront: { type: Type.STRING },
              cardBack: { type: Type.STRING },
              cardHint: { type: Type.STRING },
              visualTheme: {
                type: Type.STRING,
                enum: ['obsidian', 'cobalt', 'emerald', 'crimson', 'amber', 'violet'],
              },
              durationSec: { type: Type.INTEGER },
            },
            required: [
              'kind',
              'courseCode',
              'topic',
              'hookLine',
              'headline',
              'body',
              'spokenScript',
              'takeaway',
              'visualTheme',
              'durationSec',
            ],
          },
        },
      },
      required: ['shorts'],
    };

    const prompt = [
      `Create ${count} ultra-engaging, bite-sized TikTok / YouTube Shorts style learning reels for a student.`,
      `Vibe instruction: ${vibeGuide[vibe] || vibeGuide.hype_mc}`,
      topic
        ? `Primary requested topic: "${topic}"`
        : 'Pick varied high-impact topics across Python, Statistics, AI/ML, SQL, React/JS, and the student’s uploaded materials.',
      courseCode !== 'ALL' ? `Target course code: ${courseCode}` : '',
      contextSummary ? `Student workspace context:\n${contextSummary}` : '',
      `Mix reel kinds across quiz_challenge (MUST include 4 short options + valid correctIndex 0-3), fix_bug (MUST include buggyCode with a subtle 1-3 line Python/JS/React/SQL bug, codeLanguage, fixedHint, and expectedCheck describing the fix!), flashcard_flip (MUST include cardFront, cardBack, cardHint), code_output (include crisp 2-6 line snippet in codeOrFormula with a curiosity trap), concept_hook, and audio_story.`,
      `Include at least 1 fix_bug reel if the topic relates to coding, Python, SQL, JS, React, or AI. Keep every hookLine under 16 words, every body concise and punchy (2-3 sentences max), spokenScript natural to hear aloud in 15-25 seconds, and takeaway 1 memorable punchline.`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const response = await generateContentResilient({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: shortsSchema,
        temperature: 0.7,
      },
    });

    let parsed: { shorts?: Array<Record<string, unknown>> } = { shorts: [] };
    try {
      parsed = JSON.parse(response.text || '{}') as { shorts?: Array<Record<string, unknown>> };
    } catch {
      parsed = { shorts: [] };
    }

    const ts = Date.now().toString(36);
    const validThemes = new Set(['obsidian', 'cobalt', 'emerald', 'crimson', 'amber', 'violet']);
    const validKinds = new Set([
      'concept_hook',
      'quiz_challenge',
      'flashcard_flip',
      'code_output',
      'fix_bug',
      'audio_story',
    ]);
    const validLangs = new Set(['python', 'javascript', 'sql', 'react']);

    const rawShorts: Array<Record<string, unknown>> = Array.isArray(parsed.shorts)
      ? parsed.shorts
      : [];
    const shorts = rawShorts.slice(0, 8).map((s: Record<string, unknown>, idx: number) => {
      const kind = validKinds.has(String(s.kind)) ? String(s.kind) : 'concept_hook';
      const theme = validThemes.has(String(s.visualTheme)) ? String(s.visualTheme) : 'cobalt';
      const options = Array.isArray(s.options) ? s.options.map(String).slice(0, 4) : undefined;
      const correctIndex =
        typeof s.correctIndex === 'number' && options && options.length > 0
          ? Math.max(0, Math.min(options.length - 1, Math.round(s.correctIndex)))
          : 0;
      const codeLanguage = validLangs.has(String(s.codeLanguage)) ? String(s.codeLanguage) : 'python';

      return {
        id: `short_ai_${ts}_${idx}`,
        kind,
        courseCode: String(s.courseCode || (courseCode !== 'ALL' ? courseCode : 'GENERAL')).slice(0, 24),
        topic: String(s.topic || topic || 'Core Mastery').slice(0, 100),
        hookLine: String(s.hookLine || 'Wait—did you catch this detail?').slice(0, 220),
        headline: String(s.headline || 'Quick Concept Breakdown').slice(0, 220),
        body: String(s.body || '').slice(0, 900),
        spokenScript: String(s.spokenScript || s.body || '').slice(0, 1200),
        takeaway: String(s.takeaway || '').slice(0, 240),
        ...(s.codeOrFormula ? { codeOrFormula: String(s.codeOrFormula).slice(0, 600) } : {}),
        ...(kind === 'fix_bug' && s.buggyCode
          ? {
              buggyCode: String(s.buggyCode).slice(0, 600),
              fixedHint: String(s.fixedHint || 'Inspect syntax, boundary, or mutation behavior.').slice(0, 240),
              expectedCheck: String(s.expectedCheck || '').slice(0, 300),
              codeLanguage,
            }
          : {}),
        ...(kind === 'quiz_challenge' && options && options.length >= 2
          ? { options, correctIndex }
          : {}),
        ...(s.cardFront ? { cardFront: String(s.cardFront).slice(0, 240) } : {}),
        ...(s.cardBack ? { cardBack: String(s.cardBack).slice(0, 600) } : {}),
        ...(s.cardHint ? { cardHint: String(s.cardHint).slice(0, 180) } : {}),
        sourceLabel: `AI Shorts · ${topic || 'For You Mix'}`,
        visualTheme: theme,
        durationSec: Math.max(12, Math.min(35, Number(s.durationSec) || 20)),
        isAiGenerated: true,
      };
    });

    res.json({ shorts });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Evaluate a student's interactive Fix-the-Bug micro-challenge inside Study Shorts
app.post('/api/shorts/check-fix', async (req: Request, res: Response) => {
  try {
    const language = String(req.body.language || 'python').slice(0, 24);
    const buggyCode = String(req.body.buggyCode || '').trim().slice(0, 1000);
    const userCode = String(req.body.userCode || '').trim().slice(0, 1200);
    const expectedCheck = String(req.body.expectedCheck || '').trim().slice(0, 400);
    const topic = String(req.body.topic || '').trim().slice(0, 160);

    if (!userCode) {
      res.status(400).json({ error: 'Please write or edit the code fix before running the check.' });
      return;
    }

    if (userCode.replace(/\s+/g, ' ') === buggyCode.replace(/\s+/g, ' ')) {
      res.json({
        passed: false,
        feedback: 'You have not changed the buggy snippet yet! Look closely at the bug and edit the line before checking.',
        cleanSolution: '',
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const gradeSchema = {
      type: Type.OBJECT,
      properties: {
        passed: { type: Type.BOOLEAN },
        feedback: { type: Type.STRING },
        cleanSolution: { type: Type.STRING },
      },
      required: ['passed', 'feedback', 'cleanSolution'],
    };

    const gradePrompt = [
      `You are grading a tiny ${language} "Fix-the-Bug" learning short on topic "${topic}".`,
      `Original buggy code:\n${buggyCode}`,
      expectedCheck ? `What makes a valid fix:\n${expectedCheck}` : '',
      `Student's edited code:\n${userCode}`,
      `Determine if the student actually fixed the bug cleanly (ignoring minor formatting/whitespace/quotes differences).`,
      `Return passed=true if fixed correctly, otherwise passed=false with encouraging 1-2 sentence diagnostic feedback without giving away everything unless helpful, plus a clean 1-4 line reference cleanSolution.`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const response = await generateContentResilient({
      model: MODEL_NAME,
      contents: gradePrompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: gradeSchema,
        temperature: 0.1,
      },
    });

    let parsed: { passed?: boolean; feedback?: string; cleanSolution?: string } = {};
    try {
      parsed = JSON.parse(response.text || '{}') as {
        passed?: boolean;
        feedback?: string;
        cleanSolution?: string;
      };
    } catch {
      parsed = {
        passed: false,
        feedback: 'Could not verify the fix cleanly—check syntax and try again.',
        cleanSolution: '',
      };
    }

    res.json({
      passed: Boolean(parsed.passed),
      feedback: String(parsed.feedback || (parsed.passed ? 'Clean fix!' : 'Not quite yet—check the logic.')),
      cleanSolution: String(parsed.cleanSolution || ''),
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Shared Interactions API helper (gemini-4-hydrogen primary + fallback on transient 429/503)
async function createInteractionTextResilient(opts: {
  input:
    | string
    | Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'audio'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
        | { type: 'video'; mime_type: string; data: string }
      >;
  system_instruction?: string;
  schema?: Record<string, unknown>;
  model?: string;
}): Promise<string> {
  const primary = opts.model || MODEL_NAME;
  const modelsToTry =
    primary === FALLBACK_MODEL_NAME ? [primary] : [primary, FALLBACK_MODEL_NAME];
  let lastErr: unknown;

  for (const model of modelsToTry) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const interaction = await ai.interactions.create({
          model,
          input: opts.input as never,
          ...(opts.system_instruction ? { system_instruction: opts.system_instruction } : {}),
          ...(opts.schema
            ? {
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: opts.schema,
                },
              }
            : {}),
          store: false,
        } as never);
        const outText =
          (interaction as { output_text?: string }).output_text ??
          '';
        return outText;
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient =
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('429') ||
          msg.includes('RESOURCE_EXHAUSTED');
        if (!isTransient) throw err;
        await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

async function buildInputBlockFromUploadedFile(
  file: Express.Multer.File,
): Promise<
  | { type: 'image'; mime_type: string; data: string }
  | { type: 'document'; mime_type: 'application/pdf'; data: string }
  | { type: 'audio'; mime_type: string; data: string }
  | { type: 'text'; text: string }
> {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = String(file.mimetype || '').toLowerCase();

  if (
    mime.startsWith('image/') ||
    ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)
  ) {
    const safeMime =
      mime.startsWith('image/') && mime !== 'image/*'
        ? mime
        : ext === '.png'
          ? 'image/png'
          : ext === '.webp'
            ? 'image/webp'
            : 'image/jpeg';
    const data = fs.readFileSync(file.path).toString('base64');
    return { type: 'image', mime_type: safeMime, data };
  }

  if (mime === 'application/pdf' || ext === '.pdf') {
    const buf = fs.readFileSync(file.path);
    if (buf.length <= 20 * 1024 * 1024) {
      return { type: 'document', mime_type: 'application/pdf', data: buf.toString('base64') };
    }
  }

  if (
    mime.startsWith('audio/') ||
    ['.mp3', '.wav', '.m4a', '.ogg', '.aac', '.webm'].includes(ext)
  ) {
    const buf = fs.readFileSync(file.path);
    if (buf.length <= 16 * 1024 * 1024) {
      const safeMime =
        mime.startsWith('audio/')
          ? mime
          : ext === '.wav'
            ? 'audio/wav'
            : ext === '.ogg'
              ? 'audio/ogg'
              : 'audio/mpeg';
      return { type: 'audio', mime_type: safeMime, data: buf.toString('base64') };
    }
  }

  const extracted = await extractReadableTextFromUpload(file.path, file.originalname);
  return {
    type: 'text',
    text: `[Uploaded File: ${file.originalname}]\n${extracted.slice(0, 28000)}`,
  };
}

// 1. Prepare uploaded Video or Audio file inside Study Shorts Studio for timestamp clipping
app.post(
  '/api/shorts/prepare-media',
  upload.single('file'),
  async (req: Request, res: Response) => {
    const file = req.file;
    try {
      if (!file) {
        res.status(400).json({ error: 'Please select or drop a video or audio file first.' });
        return;
      }

      pruneVideoSessions(UPLOADS_DIR);
      const sessionId = createVideoSessionId();
      const sessionDir = path.join(getVideoSessionsRoot(UPLOADS_DIR), sessionId);
      const prepared = await prepareLectureMedia(file.path, sessionDir, file.originalname);
      const durationSec = Math.max(15, prepared.probe.durationSeconds || 60);

      const screenshotPaths: string[] = [];
      const frames: Array<{ index: number; seconds: number; timestamp: string; imageUrl: string }> =
        [];
      if (prepared.videoPath && fs.existsSync(prepared.videoPath)) {
        const slots = 6;
        for (let i = 0; i < slots; i++) {
          const seekSec = Math.max(
            0,
            Math.min(Math.max(1, durationSec - 2), Math.floor(((i + 0.5) / slots) * durationSec)),
          );
          const jpgPath = path.join(sessionDir, `short_frame_${i}.jpg`);
          const ok = await extractFrameJpg(prepared.videoPath, seekSec, jpgPath);
          if (ok) {
            const idx = screenshotPaths.length;
            screenshotPaths.push(jpgPath);
            frames.push({
              index: idx,
              seconds: seekSec,
              timestamp: formatDurationClock(seekSec),
              imageUrl: `/api/video/frame/${sessionId}/${idx}`,
            });
          }
        }
      }

      registerVideoSession({
        sessionId,
        dirPath: sessionDir,
        videoPath: prepared.videoPath,
        audioPath: prepared.audioPath,
        originalFileName: file.originalname,
        mimeType: prepared.videoPath ? 'video/mp4' : 'audio/mpeg',
        durationSeconds: durationSec,
        screenshotPaths,
        createdAt: Date.now(),
        expiresAt: Date.now() + SESSION_TTL_MS,
      });

      let suggestedClips: Array<{
        title: string;
        startSec: number;
        endSec: number;
        hook: string;
        takeaway: string;
      }> = [];

      if (process.env.GEMINI_API_KEY && prepared.audioPath && fs.existsSync(prepared.audioPath)) {
        try {
          const audioStats = fs.statSync(prepared.audioPath);
          if (audioStats.size <= 16 * 1024 * 1024) {
            const audioB64 = fs.readFileSync(prepared.audioPath).toString('base64');
            const clipSchema = {
              type: 'object',
              properties: {
                clips: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      startSec: { type: 'integer' },
                      endSec: { type: 'integer' },
                      hook: { type: 'string' },
                      takeaway: { type: 'string' },
                    },
                    required: ['title', 'startSec', 'endSec', 'hook', 'takeaway'],
                  },
                },
              },
              required: ['clips'],
            };

            const rawJson = await createInteractionTextResilient({
              model: MODEL_NAME,
              input: [
                { type: 'audio', mime_type: 'audio/mpeg', data: audioB64 },
                {
                  type: 'text',
                  text: `This recording "${file.originalname}" is ${durationSec} seconds long. Pick 3 to 5 high-yield 15-to-45 second clip segments that would make addictive TikTok / YouTube Shorts learning clips. Keep startSec and endSec strictly within [0, ${durationSec}].`,
                },
              ],
              schema: clipSchema,
            });
            const parsed = JSON.parse(rawJson || '{}') as {
              clips?: Array<Record<string, unknown>>;
            };
            if (Array.isArray(parsed.clips)) {
              suggestedClips = parsed.clips.slice(0, 5).map((c, idx) => {
                const start = Math.max(0, Math.min(durationSec - 5, Math.round(Number(c.startSec) || 0)));
                const end = Math.max(
                  start + 8,
                  Math.min(durationSec, Math.round(Number(c.endSec) || start + 25)),
                );
                return {
                  title: String(c.title || `Highlight Clip ${idx + 1}`).slice(0, 120),
                  startSec: start,
                  endSec: end,
                  hook: String(c.hook || 'Watch this key moment').slice(0, 160),
                  takeaway: String(c.takeaway || '').slice(0, 200),
                };
              });
            }
          }
        } catch {
          // Graceful fallback below if clip suggestion skips
        }
      }

      if (suggestedClips.length === 0) {
        const seg = Math.max(15, Math.min(35, Math.floor(durationSec / 3)));
        suggestedClips = [0, 1, 2].map((i) => {
          const start = Math.min(Math.max(0, durationSec - 10), i * seg);
          const end = Math.min(durationSec, start + seg);
          return {
            title: `Clip Part ${i + 1} (${formatDurationClock(start)} - ${formatDurationClock(end)})`,
            startSec: start,
            endSec: end,
            hook: 'Tap to clip and turn this exact segment into an interactive Short.',
            takeaway: `Focused highlight from ${file.originalname}`,
          };
        });
      }

      res.json({
        sessionId,
        originalFileName: file.originalname,
        durationSeconds: durationSec,
        durationFormatted: formatDurationClock(durationSec),
        hasVideo: Boolean(prepared.videoPath),
        streamUrl: `/api/video/stream/${sessionId}`,
        frames,
        suggestedClips,
      });
    } catch (err) {
      const gErr = extractGeminiError(err);
      res.status(gErr.status).json({ error: gErr.message });
    } finally {
      safeUnlink(file?.path);
    }
  },
);

// 2. Create Study Shorts from ANY source: video clip, audio clip, flashcards, screenshots, docs, or topic
app.post(
  '/api/shorts/from-media',
  upload.array('files', 6),
  async (req: Request, res: Response) => {
    const files = (Array.isArray(req.files) ? req.files : []) as Express.Multer.File[];
    const tempClipFiles: string[] = [];

    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
        return;
      }

      const sourceType = String(req.body.sourceType || 'topic').trim();
      const topic = String(req.body.topic || '').trim().slice(0, 240);
      const courseCode = String(req.body.courseCode || 'GENERAL').trim().slice(0, 24);
      const vibe = String(req.body.vibe || 'hype_mc').trim();
      const formatPreference = String(req.body.formatPreference || 'auto').trim();
      const count = Math.max(1, Math.min(6, Number(req.body.count) || 4));
      const pastedText = String(req.body.pastedText || '').trim().slice(0, 24000);
      const videoSessionId = String(req.body.videoSessionId || '').trim();
      const clipStartSec = Math.max(0, Math.round(Number(req.body.clipStartSec) || 0));
      const clipEndSec = Math.max(clipStartSec + 5, Math.round(Number(req.body.clipEndSec) || clipStartSec + 30));
      const clipTitle = String(req.body.clipTitle || '').trim().slice(0, 140);
      const flashcardsJson = String(req.body.flashcardsJson || '').trim().slice(0, 24000);

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'audio'; mime_type: string; data: string }
        | { type: 'document'; mime_type: 'application/pdf'; data: string }
      > = [];

      for (const f of files) {
        inputBlocks.push(await buildInputBlockFromUploadedFile(f));
      }

      let activeVideoRec: ReturnType<typeof getVideoSession> = null;
      let posterFrameUrl: string | undefined;

      if (videoSessionId) {
        activeVideoRec = getVideoSession(videoSessionId);
        if (activeVideoRec) {
          // Extract a clean poster frame right at clipStartSec so the reel card looks crisp
          if (activeVideoRec.videoPath && fs.existsSync(activeVideoRec.videoPath)) {
            const framePath = path.join(
              activeVideoRec.dirPath,
              `clip_poster_${clipStartSec}_${Date.now()}.jpg`,
            );
            const okFrame = await extractFrameJpg(
              activeVideoRec.videoPath,
              Math.min(Math.max(0, activeVideoRec.durationSeconds - 1), clipStartSec + 1),
              framePath,
            );
            if (okFrame) {
              const frameIdx = activeVideoRec.screenshotPaths.length;
              activeVideoRec.screenshotPaths.push(framePath);
              posterFrameUrl = `/api/video/frame/${videoSessionId}/${frameIdx}`;
            }

            // Cut small audio slice of that exact [clipStartSec, clipEndSec] clip for Gemini to hear
            const clipAudioPath = path.join(
              activeVideoRec.dirPath,
              `short_audio_${clipStartSec}_${clipEndSec}_${Date.now()}.mp4`,
            );
            try {
              const cutOk = await cutVideoClip(
                activeVideoRec.videoPath,
                clipStartSec,
                Math.min(clipStartSec + 90, clipEndSec),
                clipAudioPath,
              );
              if (cutOk && fs.statSync(clipAudioPath).size <= 16 * 1024 * 1024) {
                tempClipFiles.push(clipAudioPath);
                const audioB64 = fs.readFileSync(clipAudioPath).toString('base64');
                inputBlocks.push({
                  type: 'audio',
                  mime_type: 'video/mp4',
                  data: audioB64,
                });
              }
            } catch {
              // Fallback to thumbnail image + prompt metadata if clip cut fails
              if (posterFrameUrl) {
                const frameFile = activeVideoRec.screenshotPaths[activeVideoRec.screenshotPaths.length - 1];
                if (frameFile && fs.existsSync(frameFile)) {
                  inputBlocks.push({
                    type: 'image',
                    mime_type: 'image/jpeg',
                    data: fs.readFileSync(frameFile).toString('base64'),
                  });
                }
              }
            }
          } else if (activeVideoRec.audioPath && fs.existsSync(activeVideoRec.audioPath)) {
            const stat = fs.statSync(activeVideoRec.audioPath);
            if (stat.size <= 16 * 1024 * 1024) {
              inputBlocks.push({
                type: 'audio',
                mime_type: 'audio/mpeg',
                data: fs.readFileSync(activeVideoRec.audioPath).toString('base64'),
              });
            }
          }
        }
      }

      if (flashcardsJson) {
        inputBlocks.push({
          type: 'text',
          text: `Student Flashcards Deck to convert into swipeable Study Shorts:\n${flashcardsJson}`,
        });
      }

      if (pastedText) {
        inputBlocks.push({
          type: 'text',
          text: `Provided Notes / Material:\n${pastedText}`,
        });
      }

      if (inputBlocks.length === 0 && !topic) {
        res.status(400).json({
          error: 'Provide a topic, upload a screenshot/video/document, or select flashcards first.',
        });
        return;
      }

      const vibeHint =
        vibe === 'juicy_gossip'
          ? 'Playful, memorable storytelling drama with 100% factual accuracy.'
          : vibe === 'sports_cast'
            ? 'High-energy sports announcer play-by-play energy.'
            : vibe === 'rapid_exam'
              ? 'Fast exam speedrun highlighting traps and high-yield recall.'
              : vibe === 'visual_story'
                ? 'Vivid mental model / Bansho visual explanation.'
                : 'Sharp, addictive stage-host MC energy.';

      const formatInstruction =
        formatPreference !== 'auto'
          ? `Prefer reel kind="${formatPreference}" for all or most generated shorts.`
          : 'Vary across quiz_challenge (4 options + correctIndex), flashcard_flip (cardFront/cardBack/cardHint), concept_hook, audio_story, code_output, and fix_bug when code is shown.';

      const promptSummary = [
        `Create ${count} bite-sized TikTok / YouTube Shorts learning reels.`,
        `Source Mode: ${sourceType}`,
        courseCode !== 'ALL' ? `Course Code: ${courseCode}` : '',
        topic ? `Topic / Goal: ${topic}` : '',
        videoSessionId && activeVideoRec
          ? `Clip Window: ${formatDurationClock(clipStartSec)} to ${formatDurationClock(clipEndSec)} from "${activeVideoRec.originalFileName}"${clipTitle ? ` (${clipTitle})` : ''}. Focus specifically on what happens during this exact clip window!`
          : '',
        `Vibe: ${vibeHint}`,
        formatInstruction,
        `Make every hookLine punchy (<15 words), headline crisp, body 2-3 clear sentences, spokenScript natural to read aloud, and takeaway a sticky 1-line punchline.`,
      ]
        .filter(Boolean)
        .join('\n');

      inputBlocks.push({ type: 'text', text: promptSummary });

      const shortsSchema = {
        type: 'object',
        properties: {
          shorts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                kind: {
                  type: 'string',
                  enum: [
                    'concept_hook',
                    'quiz_challenge',
                    'flashcard_flip',
                    'code_output',
                    'fix_bug',
                    'audio_story',
                  ],
                },
                courseCode: { type: 'string' },
                topic: { type: 'string' },
                hookLine: { type: 'string' },
                headline: { type: 'string' },
                body: { type: 'string' },
                spokenScript: { type: 'string' },
                takeaway: { type: 'string' },
                codeOrFormula: { type: 'string' },
                buggyCode: { type: 'string' },
                fixedHint: { type: 'string' },
                expectedCheck: { type: 'string' },
                codeLanguage: {
                  type: 'string',
                  enum: ['python', 'javascript', 'sql', 'react'],
                },
                options: { type: 'array', items: { type: 'string' } },
                correctIndex: { type: 'integer' },
                cardFront: { type: 'string' },
                cardBack: { type: 'string' },
                cardHint: { type: 'string' },
                visualTheme: {
                  type: 'string',
                  enum: ['obsidian', 'cobalt', 'emerald', 'crimson', 'amber', 'violet'],
                },
                durationSec: { type: 'integer' },
              },
              required: [
                'kind',
                'courseCode',
                'topic',
                'hookLine',
                'headline',
                'body',
                'spokenScript',
                'takeaway',
                'visualTheme',
                'durationSec',
              ],
            },
          },
        },
        required: ['shorts'],
      };

      const rawJson = await createInteractionTextResilient({
        model: MODEL_NAME,
        input: inputBlocks,
        system_instruction: `You are StudyTrack AI's Shorts Studio director. Turn any uploaded video clip, audio, screenshot, PDF, flashcard deck, or topic into ultra-engaging vertical learning Shorts.${LATEX_GUIDANCE}`,
        schema: shortsSchema,
      });

      const parsed = JSON.parse(rawJson || '{}') as { shorts?: Array<Record<string, unknown>> };
      const ts = Date.now().toString(36);
      const validThemes = new Set(['obsidian', 'cobalt', 'emerald', 'crimson', 'amber', 'violet']);
      const validKinds = new Set([
        'concept_hook',
        'quiz_challenge',
        'flashcard_flip',
        'code_output',
        'fix_bug',
        'audio_story',
      ]);
      const validLangs = new Set(['python', 'javascript', 'sql', 'react']);

      const mediaKind =
        videoSessionId && activeVideoRec
          ? activeVideoRec.videoPath
            ? 'video_clip'
            : 'audio_clip'
          : sourceType === 'screenshot'
            ? 'image_slide'
            : 'none';

      const sourceLabelBase =
        videoSessionId && activeVideoRec
          ? `Clip ${formatDurationClock(clipStartSec)}–${formatDurationClock(clipEndSec)} · ${activeVideoRec.originalFileName}`
          : files.length > 0
            ? `Shorts Studio · ${files[0].originalname}`
            : sourceType === 'flashcards'
              ? 'Shorts Studio · Flashcards Deck'
              : `Shorts Studio · ${topic || 'Custom Topic'}`;

      const rawShorts = Array.isArray(parsed.shorts) ? parsed.shorts : [];
      const shorts = rawShorts.slice(0, 6).map((s, idx) => {
        const kind = validKinds.has(String(s.kind)) ? String(s.kind) : 'concept_hook';
        const theme = validThemes.has(String(s.visualTheme)) ? String(s.visualTheme) : 'cobalt';
        const options = Array.isArray(s.options) ? s.options.map(String).slice(0, 4) : undefined;
        const correctIndex =
          typeof s.correctIndex === 'number' && options && options.length > 0
            ? Math.max(0, Math.min(options.length - 1, Math.round(s.correctIndex)))
            : 0;
        const codeLanguage = validLangs.has(String(s.codeLanguage)) ? String(s.codeLanguage) : 'python';

        return {
          id: `short_custom_${ts}_${idx}`,
          kind,
          courseCode: String(s.courseCode || (courseCode !== 'ALL' ? courseCode : 'GENERAL')).slice(0, 24),
          topic: String(s.topic || topic || clipTitle || 'Custom Short').slice(0, 100),
          hookLine: String(s.hookLine || 'Watch this quick breakdown!').slice(0, 220),
          headline: String(s.headline || clipTitle || 'Key Concept Short').slice(0, 220),
          body: String(s.body || '').slice(0, 900),
          spokenScript: String(s.spokenScript || s.body || '').slice(0, 1200),
          takeaway: String(s.takeaway || '').slice(0, 240),
          ...(s.codeOrFormula ? { codeOrFormula: String(s.codeOrFormula).slice(0, 600) } : {}),
          ...(kind === 'fix_bug' && s.buggyCode
            ? {
                buggyCode: String(s.buggyCode).slice(0, 600),
                fixedHint: String(s.fixedHint || 'Inspect syntax or edge case.').slice(0, 240),
                expectedCheck: String(s.expectedCheck || '').slice(0, 300),
                codeLanguage,
              }
            : {}),
          ...(kind === 'quiz_challenge' && options && options.length >= 2
            ? { options, correctIndex }
            : {}),
          ...(s.cardFront ? { cardFront: String(s.cardFront).slice(0, 240) } : {}),
          ...(s.cardBack ? { cardBack: String(s.cardBack).slice(0, 600) } : {}),
          ...(s.cardHint ? { cardHint: String(s.cardHint).slice(0, 180) } : {}),
          sourceLabel: sourceLabelBase.slice(0, 140),
          visualTheme: theme,
          durationSec: Math.max(
            12,
            Math.min(
              60,
              videoSessionId ? Math.max(12, clipEndSec - clipStartSec) : Number(s.durationSec) || 20,
            ),
          ),
          isAiGenerated: true,
          mediaKind,
          sourceFormat: sourceType as
            | 'topic'
            | 'video_clip'
            | 'audio_clip'
            | 'flashcards'
            | 'screenshot'
            | 'document',
          ...(videoSessionId && activeVideoRec
            ? {
                videoSessionId,
                clipStartSec,
                clipEndSec,
                mediaUrl: `/api/video/stream/${videoSessionId}`,
                ...(posterFrameUrl ? { posterFrameUrl } : {}),
              }
            : {}),
        };
      });

      res.json({ shorts });
    } catch (err) {
      const gErr = extractGeminiError(err);
      res.status(gErr.status).json({ error: gErr.message });
    } finally {
      for (const f of files) safeUnlink(f.path);
      for (const t of tempClipFiles) safeUnlink(t);
    }
  },
);

// 3. Drag-and-Drop Quiz Bank / Completed Quiz Importer (Screenshots, PDF, DOCX, TXT, CSV, JSON, IPYNB)
app.post(
  '/api/quiz/import',
  upload.array('files', 6),
  async (req: Request, res: Response) => {
    const files = (Array.isArray(req.files) ? req.files : []) as Express.Multer.File[];
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
        return;
      }

      const courseCode = String(req.body.courseCode || 'ALL').trim().slice(0, 24);
      const titleHint = String(req.body.titleHint || '').trim().slice(0, 180);
      const pastedText = String(req.body.pastedText || '').trim().slice(0, 32000);
      const difficultyRaw = String(req.body.difficulty || 'Standard').trim();
      const difficulty =
        difficultyRaw === 'Review' || difficultyRaw === 'Challenge' ? difficultyRaw : 'Standard';

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'audio'; mime_type: string; data: string }
        | { type: 'document'; mime_type: 'application/pdf'; data: string }
      > = [];

      for (const f of files) {
        inputBlocks.push(await buildInputBlockFromUploadedFile(f));
      }

      if (pastedText) {
        inputBlocks.push({
          type: 'text',
          text: `Pasted Question Bank / Quiz Content:\n${pastedText}`,
        });
      }

      if (inputBlocks.length === 0) {
        res.status(400).json({
          error: 'Please drop at least one quiz file/screenshot or paste your question bank text.',
        });
        return;
      }

      inputBlocks.push({
        type: 'text',
        text: `Extract ALL quiz questions from the attached screenshots, PDFs, files, or text into a clean interactive mastery quiz.${courseCode !== 'ALL' ? ` Target courseCode: ${courseCode}.` : ''}${titleHint ? ` Preferred title: ${titleHint}.` : ''} For multiple-choice questions, preserve exact choices (up to 4 options; if the answer key is visible, use it, otherwise solve carefully and set correctOptionIndex 0..3). For open-ended questions without choices, set type="short", options=[], correctOptionIndex=0, and write a crystal-clear modelAnswer + explanation.`,
      });

      const importSchema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
          courseCode: { type: 'string' },
          topicFocus: { type: 'string' },
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                type: { type: 'string', enum: ['mcq', 'short'] },
                prompt: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctOptionIndex: { type: 'integer' },
                modelAnswer: { type: 'string' },
                explanation: { type: 'string' },
                conceptFocus: { type: 'string' },
                courseCode: { type: 'string' },
                sourceTitle: { type: 'string' },
              },
              required: [
                'id',
                'type',
                'prompt',
                'options',
                'correctOptionIndex',
                'modelAnswer',
                'explanation',
                'conceptFocus',
                'courseCode',
                'sourceTitle',
              ],
            },
          },
        },
        required: ['title', 'courseCode', 'topicFocus', 'questions'],
      };

      const rawJson = await createInteractionTextResilient({
        model: MODEL_NAME,
        input: inputBlocks,
        system_instruction: `You are an expert educational assessment parser. Faithfully digitize every question from screenshots, PDFs, Word docs, CSVs, text files, or pasted question banks (up to 35 questions). Always verify the factual right answer and write a warm, crystal-clear explanation so the student can master every concept.${LATEX_GUIDANCE}`,
        schema: importSchema,
      });

      const parsed = JSON.parse(rawJson || '{}') as {
        title?: string;
        courseCode?: string;
        topicFocus?: string;
        questions?: Array<Record<string, unknown>>;
      };

      const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions.slice(0, 35) : [];
      if (rawQuestions.length === 0) {
        res.status(422).json({
          error: 'Could not detect clear quiz questions in that upload. Try a clearer screenshot or paste the questions.',
        });
        return;
      }

      const fallbackSource = files[0]?.originalname || 'Uploaded Question Bank';
      const questions = rawQuestions.map((q, idx) => {
        const isMcq = q.type !== 'short';
        const rawOpts = Array.isArray(q.options) ? q.options.map(String).slice(0, 4) : [];
        return {
          id: String(q.id || `q${idx + 1}`).slice(0, 40),
          type: isMcq && rawOpts.length >= 2 ? ('mcq' as const) : ('short' as const),
          prompt: String(q.prompt || `Question ${idx + 1}`).slice(0, 1200),
          ...(isMcq && rawOpts.length >= 2
            ? {
                options: rawOpts,
                correctOptionIndex: Math.max(
                  0,
                  Math.min(rawOpts.length - 1, Math.round(Number(q.correctOptionIndex) || 0)),
                ),
              }
            : {}),
          modelAnswer: String(q.modelAnswer || rawOpts[Number(q.correctOptionIndex) || 0] || '').slice(
            0,
            1200,
          ),
          explanation: String(q.explanation || 'Review the core concept behind this question.').slice(
            0,
            1200,
          ),
          conceptFocus: String(q.conceptFocus || parsed.topicFocus || 'Imported Concept').slice(0, 140),
          courseCode: String(q.courseCode || (courseCode === 'ALL' ? 'GENERAL' : courseCode)).slice(
            0,
            24,
          ),
          sourceTitle: String(q.sourceTitle || fallbackSource).slice(0, 160),
        };
      });

      res.json({
        title: String(parsed.title || titleHint || `Imported: ${fallbackSource}`).slice(0, 180),
        courseCode: String(parsed.courseCode || (courseCode === 'ALL' ? 'GENERAL' : courseCode)).slice(
          0,
          24,
        ),
        topicFocus: String(parsed.topicFocus || 'Uploaded Question Bank').slice(0, 180),
        difficulty,
        questions,
        answers: [],
        score: 0,
        totalQuestions: questions.length,
        completed: false,
      });
    } catch (err) {
      const gErr = extractGeminiError(err);
      res.status(gErr.status).json({ error: gErr.message });
    } finally {
      for (const f of files) safeUnlink(f.path);
    }
  },
);

// 4. Concept Mastery Follow-Up Drill (Fresh angle check when user misses a quiz question)
app.post('/api/quiz/mastery-followup', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
      return;
    }

    const prompt = String(req.body.prompt || '').trim().slice(0, 1200);
    const wrongAnswer = String(req.body.wrongAnswer || '').trim().slice(0, 500);
    const modelAnswer = String(req.body.modelAnswer || '').trim().slice(0, 800);
    const conceptFocus = String(req.body.conceptFocus || 'Core Concept').trim().slice(0, 180);
    const courseCode = String(req.body.courseCode || 'GENERAL').trim().slice(0, 24);

    if (!prompt) {
      res.status(400).json({ error: 'Question prompt is required.' });
      return;
    }

    const masterySchema = {
      type: 'object',
      properties: {
        conceptBreakdown: { type: 'string' },
        followupQuestion: {
          type: 'object',
          properties: {
            prompt: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
            correctOptionIndex: { type: 'integer' },
            explanation: { type: 'string' },
          },
          required: ['prompt', 'options', 'correctOptionIndex', 'explanation'],
        },
      },
      required: ['conceptBreakdown', 'followupQuestion'],
    };

    const rawJson = await createInteractionTextResilient({
      model: MODEL_NAME,
      input: [
        `Course: ${courseCode}`,
        `Concept to Master: ${conceptFocus}`,
        `Missed Question: ${prompt}`,
        wrongAnswer ? `Student's Wrong Answer: ${wrongAnswer}` : '',
        modelAnswer ? `Correct Reference Answer: ${modelAnswer}` : '',
        `1. Explain in 2-3 friendly, super clear sentences why the misconception happens and the exact mental shortcut to get it right every time.`,
        `2. Create ONE brand-new 4-option multiple-choice verification question testing the SAME concept from a slightly different angle so the student proves they truly understand it.`,
      ]
        .filter(Boolean)
        .join('\n'),
      system_instruction: `You are an encouraging mastery tutor. Never let a student move past a missed concept confused—clarify it plainly and test them immediately with a fresh 4-option check.${LATEX_GUIDANCE}`,
      schema: masterySchema,
    });

    const parsed = JSON.parse(rawJson || '{}') as {
      conceptBreakdown?: string;
      followupQuestion?: {
        prompt?: string;
        options?: string[];
        correctOptionIndex?: number;
        explanation?: string;
      };
    };

    const fq = parsed.followupQuestion || {};
    const opts = Array.isArray(fq.options) ? fq.options.map(String).slice(0, 4) : [];
    while (opts.length < 2) {
      opts.push(opts.length === 0 ? modelAnswer || 'Apply the core principle' : 'Ignore the rule');
    }

    res.json({
      conceptBreakdown: String(
        parsed.conceptBreakdown ||
          `Focus on ${conceptFocus}: ${modelAnswer || 'review the key rule and try this fresh check.'}`,
      ),
      followupQuestion: {
        prompt: String(fq.prompt || `Quick Concept Check: What best describes ${conceptFocus}?`),
        options: opts,
        correctOptionIndex: Math.max(
          0,
          Math.min(opts.length - 1, Math.round(Number(fq.correctOptionIndex) || 0)),
        ),
        explanation: String(fq.explanation || modelAnswer || 'Nice work mastering this concept!'),
      },
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// ============================================================================
// CONNECTED EXTERNAL KNOWLEDGE DATABASES & GOV SCHOLARSHIPS SEARCH
// ============================================================================

const BIG_TECH_DOMAINS = [
  'learn.microsoft.com',
  'cloudskillsboost.google',
  'skills.google',
  'grow.google',
  'ai.google',
  'developers.google.com',
  'developers.facebook.com',
  'developer.mozilla.org',
  'pytorch.org',
];

const ACCREDITED_ORG_DOMAINS = [
  'openstax.org',
  'owasp.org',
  'who.int',
  'ncsbn.org',
  'nursingworld.org',
  'ana-nursing.org',
  'aha.org',
  'heart.org',
  'cancer.org',
  'careeronestop.org',
  'aacnnursing.org',
  'ama-assn.org',
  'khanacademy.org',
  'mit.edu',
  'ocw.mit.edu',
  'stanford.edu',
  'harvard.edu',
  'cs50.harvard.edu',
  'pll.harvard.edu',
  'yale.edu',
  'oyc.yale.edu',
  'cornell.edu',
  'law.cornell.edu',
  'purdue.edu',
  'owl.purdue.edu',
  'colorado.edu',
  'phet.colorado.edu',
  'ox.ac.uk',
  'cam.ac.uk',
  'ncbi.nlm.nih.gov',
  'pubchem.ncbi.nlm.nih.gov',
  'medlineplus.gov',
  'pubmed.ncbi.nlm.nih.gov',
  'cisa.gov',
  'nist.gov',
  'congress.gov',
  'loc.gov',
  'nasa.gov',
  'docs.python.org',
  'angular.dev',
  'react.dev',
  'typescriptlang.org',
  'go.dev',
  'doc.rust-lang.org',
  'kotlinlang.org',
  'docs.swift.org',
  'en.cppreference.com',
  'dev.java',
  'postgresql.org',
  'php.net',
  'ruby-lang.org',
  'r4ds.hadley.nz',
  'cvc.cervantes.es',
  'dle.rae.es',
  'greek-language.gr',
  'perseus.tufts.edu',
  'dcc.dickinson.edu',
  'treccani.it',
  'apprendre.tv5monde.com',
  'oli.cmu.edu',
  'nhk.or.jp',
  'instituto-camoes.pt',
  'coerll.utexas.edu',
  'nuri.iksi.or.kr',
  'tutorial.math.lamar.edu',
  'open.umn.edu',
  'apastyle.apa.org',
  'style.mla.org',
  'owl.excelsior.edu',
  'sites.ed.gov',
  'ies.ed.gov',
  'iris.peabody.vanderbilt.edu',
  'stemteachingtools.org',
  'fred.stlouisfed.org',
  'stlouisfed.org',
  'sec.gov',
  'bls.gov',
  'fasb.org',
  'nrel.gov',
  'energy.gov',
  'itl.nist.gov',
  'healthit.gov',
  'samhsa.gov',
  'cdc.gov',
  'hrsa.gov',
  'studentaid.gov',
  'sfs.opm.gov',
];

function classifyExternalTrust(rawUrl: string, defaultSource: string, categoryHint: string) {
  let hostname = '';
  try {
    hostname = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    hostname = '';
  }

  const isGov = hostname === 'gov' || hostname.endsWith('.gov') || hostname.endsWith('.mil');
  const isEdu = hostname.endsWith('.edu') || hostname.endsWith('.ac.uk');
  const isBigTechOfficial = BIG_TECH_DOMAINS.some(
    (d) => hostname === d || hostname.endsWith(`.${d}`),
  );
  const isAccreditedOrg = ACCREDITED_ORG_DOMAINS.some(
    (d) => hostname === d || hostname.endsWith(`.${d}`),
  );
  const isUniversityCourse =
    isEdu ||
    hostname.includes('harvard.edu') ||
    hostname.includes('mit.edu') ||
    hostname.includes('stanford.edu') ||
    hostname.includes('yale.edu') ||
    hostname.includes('cornell.edu') ||
    hostname.includes('purdue.edu') ||
    hostname.includes('phet.colorado.edu');

  const isSocialOrMedia =
    hostname.includes('youtube.com') ||
    hostname.includes('youtu.be') ||
    hostname.includes('reddit.com') ||
    hostname.includes('tiktok.com') ||
    hostname.includes('medium.com') ||
    hostname.includes('quizlet.com') ||
    hostname.includes('wikipedia.org') ||
    hostname.includes('osmosis.org') ||
    hostname.includes('freecodecamp.org') ||
    hostname.includes('w3schools.com');

  if (isGov) {
    return {
      domain: hostname || 'gov',
      verified: true,
      isBigTechOfficial: false,
      isUniversityCourse: false,
      trustTier: categoryHint === 'peer_reviewed' ? 'verified_peer_reviewed' : 'verified_gov',
      citationNote: `Verified official government domain (${hostname}).`,
    };
  }
  if (isEdu) {
    return {
      domain: hostname,
      verified: true,
      isBigTechOfficial: false,
      isUniversityCourse: true,
      trustTier: 'verified_edu_org',
      citationNote: `Verified accredited university / academic domain (${hostname}).`,
    };
  }
  if (isBigTechOfficial) {
    return {
      domain: hostname,
      verified: true,
      isBigTechOfficial: true,
      isUniversityCourse: false,
      trustTier: 'verified_edu_org',
      citationNote: `Verified official tech academy & engineering curriculum (${hostname}).`,
    };
  }
  if (isAccreditedOrg && !hostname.includes('khanacademy.org')) {
    return {
      domain: hostname,
      verified: true,
      isBigTechOfficial: false,
      isUniversityCourse: false,
      trustTier: hostname.includes('openstax.org') ? 'verified_book' : 'verified_edu_org',
      citationNote: `Verified accredited/peer-reviewed organization (${hostname}).`,
    };
  }

  return {
    domain: hostname || 'web',
    verified: false,
    isBigTechOfficial: false,
    isUniversityCourse: false,
    trustTier: 'unverified_web_media',
    citationNote: `Unverified external ${isSocialOrMedia ? 'media/video' : defaultSource} source — cross-check against accredited university syllabi, textbooks, or .gov standards.`,
  };
}

function stripXmlTags(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'StudyTrackAI-KnowledgeSearch/1.0',
        Accept: 'application/json,text/xml,application/xml,*/*',
      },
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs = 6500): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'StudyTrackAI-KnowledgeSearch/1.0' },
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    return await resp.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

app.post('/api/knowledge/search', async (req: Request, res: Response) => {
  try {
    const query = String(req.body?.query || '').trim().slice(0, 220);
    const filter = String(req.body?.filter || 'all').trim();
    const subject = String(req.body?.subject || 'all').trim();
    if (query.length < 2) {
      res.status(400).json({ error: 'Enter at least 2 characters to search external databases.' });
      return;
    }

    const encoded = encodeURIComponent(query);
    const wantScholarships =
      filter === 'scholarships' ||
      subject === 'scholarships' ||
      /scholarship|grant|fafsa|tuition|funding|hrsa|fellowship|stipend|cybercorps/i.test(query);

    const isMedicalBioChemQuery =
      subject === 'biology_med' ||
      subject === 'chemistry' ||
      subject === 'healthcare_admin' ||
      /nurs|med|heart|cardiac|anatom|skelet|muscle|organ|clinical|nclex|pharma|disease|biochem|chem|biology|pubmed|dentist|informatics|fhir|hipaa|counsel|mental health|cbt|samhsa|healthit/i.test(
        query,
      );
    const isNonMedicalSubject =
      [
        'cs_coding',
        'world_languages',
        'calculus',
        'grammar_citation',
        'education',
        'business_econ_ops',
        'engineering_energy',
        'cybersecurity',
        'big_tech',
        'law',
        'math',
        'english',
        'physics',
      ].includes(subject) ||
      /cs50|harvard|mit|stanford|yale|google|microsoft|meta|cyber|owasp|nist|cisa|law|legal|constitution|calculus|linear algebra|algebra|statistics|english|writing|physics|phet|coding|python|react|sql|apa|mla|ieee|citation|purdue owl|excelsior|special education|idea|iep|udl|early childhood|accounting|finance|economics|supply chain|logistics|fred|edgar|electrical|mechanical|robotics|civil|chemical|nrel|renewable|spanish|greek|latin|italian|french|chinese|japanese|portuguese|korean/i.test(
        query,
      );
    const runPubMedAndMedline = !wantScholarships && (isMedicalBioChemQuery || !isNonMedicalSubject);

    const subjectLabelMap: Record<string, string> = {
      all: 'All Subjects',
      grammar_citation: 'Grammar, Rhetoric & Citations (APA/MLA/Chicago/IEEE)',
      education: 'Education (Special Ed, STEM & Early Childhood)',
      business_econ_ops: 'Business, Accounting, Economics & Supply Chain/IS',
      engineering_energy: 'Engineering (Electrical/Mech/Civil/Chem) & Renewable Energy',
      healthcare_admin: 'Nursing, Dentistry, Health Informatics & Mental Health Counseling',
      cs_coding: 'Tech, AI, Data Science & Coding',
      world_languages: 'World Languages (Spanish, Greek, Latin, Italian, French, Chinese, Japanese, Portuguese, Korean)',
      calculus: 'Mathematics (Algebra, Calculus & Statistics)',
      cybersecurity: 'Cybersecurity & IT',
      big_tech: 'Google / Meta / Microsoft',
      universities: 'Free University Courses',
      law: 'Law & Pre-Law',
      math: 'Mathematics',
      english: 'English, Grammar & Citations',
      physics: 'Physics',
      biology_med: 'Biology, Anatomy, Nursing & Dentistry',
      chemistry: 'Chemistry',
      scholarships: '.gov Scholarships',
    };
    const resolvedSubjectLabel = subjectLabelMap[subject] || 'Academic & Course Search';

    const [pubmedTask, openAlexTask, medlineTask, groundedTask] = await Promise.allSettled([
      // 1. PubMed / NCBI E-utilities (.gov peer-reviewed clinical, biology & chemistry studies)
      !runPubMedAndMedline
        ? Promise.resolve([])
        : (async () => {
            const searchData = await fetchJsonWithTimeout<{
              esearchresult?: { idlist?: string[] };
            }>(
              `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=4&term=${encoded}`,
            );
            const ids = searchData?.esearchresult?.idlist || [];
            if (!ids.length) return [];
            const summaryData = await fetchJsonWithTimeout<{
              result?: Record<
                string,
                {
                  uid?: string;
                  title?: string;
                  fulljournalname?: string;
                  source?: string;
                  pubdate?: string;
                  authors?: Array<{ name?: string }>;
                }
              >;
            }>(
              `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(',')}`,
            );
            const resultObj = summaryData?.result || {};
            return ids
              .map((id) => {
                const rec = resultObj[id];
                if (!rec || !rec.title) return null;
                const url = `https://pubmed.ncbi.nlm.nih.gov/${id}/`;
                const authors = (rec.authors || [])
                  .slice(0, 3)
                  .map((a) => a.name)
                  .filter(Boolean)
                  .join(', ');
                return {
                  id: `pubmed-${id}`,
                  title: stripXmlTags(rec.title),
                  url,
                  domain: 'pubmed.ncbi.nlm.nih.gov',
                  sourceDatabase: 'PubMed / NCBI',
                  subjectArea: resolvedSubjectLabel,
                  verified: true,
                  trustTier: 'verified_peer_reviewed',
                  category: 'clinical_database',
                  authorsOrAgency: authors || rec.fulljournalname || rec.source || 'PubMed Indexed Journal',
                  publishedYear: String(rec.pubdate || '').slice(0, 12),
                  summary: `${rec.fulljournalname || rec.source || 'Peer-reviewed biomedical publication'} (PMID ${id}). Indexed in the U.S. National Library of Medicine.`,
                  citationNote: `Verified NCBI/PubMed peer-reviewed citation (PMID ${id}).`,
                };
              })
              .filter(Boolean);
          })(),

      // 2. OpenAlex Academic Books, Textbooks & Peer-Reviewed Works (All Disciplines)
      wantScholarships
        ? Promise.resolve([])
        : (async () => {
            const oa = await fetchJsonWithTimeout<{
              results?: Array<{
                id?: string;
                doi?: string;
                title?: string;
                type?: string;
                publication_year?: number;
                primary_location?: {
                  landing_page_url?: string;
                  source?: { display_name?: string; is_in_doaj?: boolean };
                };
                authorships?: Array<{ author?: { display_name?: string } }>;
              }>;
            }>(`https://api.openalex.org/works?search=${encoded}&per-page=5`);
            return (oa?.results || [])
              .map((w, idx) => {
                if (!w.title) return null;
                const targetUrl =
                  w.primary_location?.landing_page_url ||
                  (w.doi ? w.doi : '') ||
                  w.id ||
                  'https://openalex.org';
                const trust = classifyExternalTrust(targetUrl, 'OpenAlex', 'peer_reviewed');
                const isBook =
                  w.type === 'book' || w.type === 'book-chapter' || w.type === 'monograph';
                const venue = w.primary_location?.source?.display_name || 'Academic Press';
                const authors = (w.authorships || [])
                  .slice(0, 2)
                  .map((a) => a.author?.display_name)
                  .filter(Boolean)
                  .join(', ');
                const verified = trust.verified || Boolean(w.doi) || Boolean(w.primary_location?.source?.is_in_doaj);
                return {
                  id: `openalex-${idx}-${String(w.id || '').split('/').pop() || idx}`,
                  title: w.title.slice(0, 180),
                  url: targetUrl,
                  domain: trust.domain,
                  sourceDatabase: 'OpenAlex Books & Journals',
                  subjectArea: resolvedSubjectLabel,
                  verified,
                  trustTier: isBook ? 'verified_book' : verified ? 'verified_peer_reviewed' : 'unverified_web_media',
                  category: 'textbook_research',
                  authorsOrAgency: authors || venue,
                  publishedYear: w.publication_year ? String(w.publication_year) : undefined,
                  summary: `Published via ${venue}${w.type ? ` (${w.type})` : ''}. Direct scholarly work indexed by OpenAlex.`,
                  citationNote: w.doi
                    ? `Peer-reviewed academic work (${w.doi.replace('https://doi.org/', 'DOI: ')}).`
                    : trust.citationNote,
                };
              })
              .filter(Boolean);
          })(),

      // 3. MedlinePlus NIH (.gov) Consumer & Nursing Reference
      !runPubMedAndMedline
        ? Promise.resolve([])
        : (async () => {
            const xml = await fetchTextWithTimeout(
              `https://wsearch.nlm.nih.gov/ws/query?db=healthTopics&term=${encoded}&retmax=3`,
            );
            if (!xml) return [];
            const docs = Array.from(xml.matchAll(/<document\b[^>]*url="([^"]+)"[^>]*>([\s\S]*?)<\/document>/gi));
            return docs.slice(0, 3).map((m, idx) => {
              const url = m[1];
              const body = m[2];
              const titleMatch = body.match(/<content\s+name="title"[^>]*>([\s\S]*?)<\/content>/i);
              const summaryMatch = body.match(/<content\s+name="FullSummary"[^>]*>([\s\S]*?)<\/content>/i);
              const title = stripXmlTags(titleMatch?.[1] || 'MedlinePlus Clinical Topic');
              const summary = stripXmlTags(summaryMatch?.[1] || 'Official NIH clinical reference sheet.').slice(0, 260);
              return {
                id: `medline-${idx}`,
                title,
                url,
                domain: 'medlineplus.gov',
                sourceDatabase: 'MedlinePlus (.gov)',
                subjectArea: 'Biology, Anatomy & Nursing',
                verified: true,
                trustTier: 'verified_gov',
                category: 'clinical_database',
                authorsOrAgency: 'U.S. National Library of Medicine (NIH)',
                summary: summary || 'Official NIH MedlinePlus clinical reference.',
                citationNote: 'Verified U.S. government clinical guideline (medlineplus.gov).',
              };
            });
          })(),

      // 4. Gemini Google Search Grounding for Free University Courses (Harvard/MIT/Stanford/Yale), Big Tech Academies (Google/Meta/Microsoft), .gov Scholarships & Standards, plus Open Web/Media
      (async () => {
        if (!process.env.GEMINI_API_KEY) return [];
        const searchPrompt = wantScholarships
          ? `Find official U.S. government (.gov) and accredited (.org / .edu) scholarships, grants, fellowships, CyberCorps, HRSA, and FAFSA aid matching: "${query}". Summarize each real official program you found.`
          : `Subject focus: ${resolvedSubjectLabel}. Find official free courses and verified educational sources (.edu like Harvard CS50, MIT OpenCourseWare, Stanford, Open Yale, Cornell LII, Purdue OWL, PhET; .gov like NIST, CISA, Congress.gov, NIH/PubChem; official Big Tech free portals like Google Cloud Skills Boost / Grow with Google, Microsoft Learn, Meta Developers; OpenStax textbooks) AND helpful web/media study guides for: "${query}". Return real URLs and concise factual summaries.`;
        const resp = await generateContentResilient({
          model: MODEL_NAME,
          contents: [{ role: 'user', parts: [{ text: searchPrompt }] }],
          config: {
            systemInstruction:
              'Return concise, accurate summaries of real external courses, university syllabi, tech academies, textbooks, and web resources found via Google Search so students in any major can tell official .gov/.edu/big-tech courses from unverified web media.',
            tools: [{ googleSearch: {} }],
          },
        });

        const chunks =
          (
            resp as {
              candidates?: Array<{
                groundingMetadata?: {
                  groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
                };
              }>;
            }
          ).candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const overviewSnippet = String(resp.text || '').replace(/\s+/g, ' ').trim().slice(0, 220);

        const seenUrls = new Set<string>();
        const out: Array<Record<string, unknown>> = [];
        chunks.forEach((chunk, idx) => {
          const uri = chunk.web?.uri;
          const title = chunk.web?.title;
          if (!uri || !title || seenUrls.has(uri)) return;
          seenUrls.add(uri);
          const trust = classifyExternalTrust(uri, 'Web & Media', wantScholarships ? 'scholarship' : 'web');
          const resolvedSourceDb =
            wantScholarships && trust.verified
              ? 'Gov Scholarships (.gov)'
              : trust.isBigTechOfficial
                ? 'Big Tech Free Academy'
                : trust.isUniversityCourse
                  ? 'Free University Course'
                  : trust.verified
                    ? 'Accredited Medical / .org'
                    : 'General Web / Media';
          const resolvedCategory = wantScholarships
            ? 'scholarship_grant'
            : trust.isUniversityCourse || trust.isBigTechOfficial
              ? 'textbook_research'
              : trust.verified
                ? 'clinical_database'
                : 'web_media';
          out.push({
            id: `grounded-${idx}`,
            title: title.slice(0, 160),
            url: uri,
            domain: trust.domain,
            sourceDatabase: resolvedSourceDb,
            subjectArea: resolvedSubjectLabel,
            verified: trust.verified,
            trustTier: trust.trustTier,
            category: resolvedCategory,
            authorsOrAgency: trust.domain,
            summary: overviewSnippet || `External resource from ${trust.domain}.`,
            citationNote: trust.citationNote,
          });
        });
        return out.slice(0, 8);
      })(),
    ]);

    const combined: Array<Record<string, unknown>> = [];
    const seen = new Set<string>();
    const sourcesQueried: string[] = [];

    const collect = (resArr: unknown[], dbName: string) => {
      if (resArr.length > 0) sourcesQueried.push(dbName);
      resArr.forEach((item) => {
        if (!item || typeof item !== 'object') return;
        const rec = item as Record<string, unknown>;
        const u = String(rec.url || '');
        if (!u || seen.has(u)) return;
        seen.add(u);
        combined.push(rec);
      });
    };

    if (medlineTask.status === 'fulfilled') collect(medlineTask.value, 'MedlinePlus NIH (.gov)');
    if (pubmedTask.status === 'fulfilled') collect(pubmedTask.value, 'PubMed / NCBI');
    if (openAlexTask.status === 'fulfilled') collect(openAlexTask.value, 'OpenAlex Books & Papers');
    if (groundedTask.status === 'fulfilled') collect(groundedTask.value, 'Live Web & .gov Search');

    const filtered = combined.filter((item) => {
      if (filter === 'verified') return Boolean(item.verified);
      if (filter === 'scholarships') return item.category === 'scholarship_grant';
      if (filter === 'books') return item.category === 'textbook_research';
      if (filter === 'media') return !Boolean(item.verified);
      return true;
    });

    res.json({
      query,
      sourcesQueried,
      results: filtered,
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

// Dedicated Mastery Library Custom AI Turbo Pack + Grounded Sources Generator
app.post('/api/academy/quick-pack', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured on server.' });
      return;
    }

    const domain = String(req.body?.domain || 'coding').trim();
    const trackName = String(req.body?.trackName || 'Python').trim().slice(0, 80);
    const speechLang = String(req.body?.speechLang || 'en-US').trim().slice(0, 20);
    const subtopic = String(req.body?.subtopic || `${trackName} core essentials`).trim().slice(0, 180);

    const groundingTask = generateContentResilient({
      model: MODEL_NAME,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Find the 4 best official docs, university courses (.edu), cultural institutes, or free textbooks for learning "${trackName}: ${subtopic}". Summarize the highest-yield facts cleanly.`,
            },
          ],
        },
      ],
      config: {
        systemInstruction: 'Return real, verified educational links via Google Search.',
        tools: [{ googleSearch: {} }],
      },
    }).catch(() => null);

    const packSchema = {
      type: Type.OBJECT,
      properties: {
        memoryTrick: { type: Type.STRING },
        cheatSheet: { type: Type.STRING },
        flashcards: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              front: { type: Type.STRING },
              back: { type: Type.STRING },
              hint: { type: Type.STRING },
              speakText: { type: Type.STRING },
            },
            required: ['front', 'back', 'hint'],
          },
        },
        challenges: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              prompt: { type: Type.STRING },
              snippet: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
            },
            required: ['prompt', 'options', 'correctIndex', 'explanation'],
          },
        },
      },
      required: ['memoryTrick', 'cheatSheet', 'flashcards', 'challenges'],
    };

    const packPrompt =
      domain === 'language'
        ? `Create a fun, ultra-clear quick-mastery study pack for ${trackName} (${speechLang}) focused on "${subtopic}". Include:
- memoryTrick: a 1-2 sentence vivid shortcut/pattern rule
- cheatSheet: concise Markdown table with native script, pronunciation/romanization, and English meaning
- flashcards: 3 bite-sized cards (include speakText in native ${trackName} script for audio pronunciation!)
- challenges: 2 multiple-choice mini quizzes with 4 options each and crisp explanation.`
        : domain === 'calculus'
          ? `Create a fast visual-intuition math study pack for "${trackName}: ${subtopic}". Use LaTeX ($...$ / $$...$$) cleanly for math equations. Include:
- memoryTrick: 1-2 sentence memorable rule (like Russian Dolls, LIATE, Empirical Rule, etc.)
- cheatSheet: concise Markdown + LaTeX formula summary and worked example
- flashcards: 3 high-yield concept/trap cards
- challenges: 2 multiple-choice problems with 4 options each and step-by-step explanation.`
          : domain === 'academics'
            ? `Create an authoritative, practical quick-mastery pack for "${trackName}: ${subtopic}" grounded in official style/education standards (APA 7th, MLA 9th, Chicago, IEEE, Purdue OWL, IDEA/IEP/UDL, NGSS 5E, Science of Reading). Include:
- memoryTrick: 1-2 sentence crystal-clear rule of thumb or mnemonic
- cheatSheet: concise Markdown formatting table/checklist + exact citation or classroom template
- flashcards: 3 exam/practical distinction cards
- challenges: 2 realistic multiple-choice scenarios (fix the citation/grammar error or classroom compliance decision) with 4 options each and explanation.`
            : domain === 'professions'
              ? `Create an applied, exam-ready quick-mastery pack for "${trackName}: ${subtopic}" using authoritative university, .gov, and clinical/engineering standards (GAAP, FRED/BLS, Little's Law, IEEE/ASME/NREL, NCLEX ABCs, HL7 FHIR, HIPAA, CBT/OARS). Use LaTeX ($...$) for formulas if applicable. Include:
- memoryTrick: 1-2 sentence high-yield intuition or clinical/financial/engineering rule
- cheatSheet: concise Markdown key equations/protocols table + worked real-world scenario
- flashcards: 3 high-yield concept/exam-trap cards
- challenges: 2 applied case multiple-choice questions with 4 options each and crisp rationale.`
              : `Create a practical, quick-learning tech/programming study pack for "${trackName}: ${subtopic}". Include:
- memoryTrick: 1-2 sentence vivid mental model
- cheatSheet: crisp runnable code/formula block (\`\`\`...) + bullet points on when to use it
- flashcards: 3 high-yield cards
- challenges: 2 output-prediction or architecture/security multiple-choice scenarios with 4 options each and explanation.`;

    const packTask = generateContentResilient({
      model: MODEL_NAME,
      contents: [{ role: 'user', parts: [{ text: packPrompt }] }],
      config: {
        systemInstruction:
          'You are a world-class rapid learning coach. Output concise, accurate JSON matching the schema with zero filler.',
        responseMimeType: 'application/json',
        responseSchema: packSchema,
      },
    });

    const [packResp, groundedResp] = await Promise.all([packTask, groundingTask]);
    const parsed = JSON.parse(String(packResp.text || '{}')) as {
      memoryTrick?: string;
      cheatSheet?: string;
      flashcards?: Array<{ front?: string; back?: string; hint?: string; speakText?: string }>;
      challenges?: Array<{
        prompt?: string;
        snippet?: string;
        options?: string[];
        correctIndex?: number;
        explanation?: string;
      }>;
    };

    const chunks =
      (
        groundedResp as {
          candidates?: Array<{
            groundingMetadata?: {
              groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
            };
          }>;
        } | null
      )?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];

    const seen = new Set<string>();
    const sources: Array<Record<string, unknown>> = [];
    for (const chunk of chunks) {
      const uri = chunk.web?.uri;
      const title = chunk.web?.title;
      if (!uri || !title || seen.has(uri)) continue;
      seen.add(uri);
      const trust = classifyExternalTrust(uri, 'Web Resource', 'academic');
      sources.push({
        title: title.slice(0, 120),
        url: uri,
        domain: trust.domain,
        sourceType: trust.isUniversityCourse
          ? 'University (.edu)'
          : trust.isBigTechOfficial || trust.verified
            ? 'Official Docs'
            : 'Interactive Visual Media',
        verified: trust.verified,
        whyBest: trust.citationNote,
      });
      if (sources.length >= 4) break;
    }

    const stamp = Date.now();
    res.json({
      pack: {
        topic: subtopic,
        trackName,
        memoryTrick: String(parsed.memoryTrick || `${trackName}: focus on core patterns first.`),
        cheatSheet: String(parsed.cheatSheet || ''),
        flashcards: (parsed.flashcards || []).slice(0, 4).map((fc, idx) => ({
          id: `turbo-fc-${stamp}-${idx}`,
          front: String(fc.front || 'Prompt'),
          back: String(fc.back || 'Answer'),
          hint: String(fc.hint || 'Think about the core pattern'),
          speakText: fc.speakText ? String(fc.speakText) : undefined,
        })),
        challenges: (parsed.challenges || []).slice(0, 3).map((ch, idx) => ({
          id: `turbo-ch-${stamp}-${idx}`,
          prompt: String(ch.prompt || 'Question'),
          snippet: ch.snippet ? String(ch.snippet) : undefined,
          options: Array.isArray(ch.options) ? ch.options.slice(0, 4).map(String) : ['A', 'B', 'C', 'D'],
          correctIndex: Number.isInteger(ch.correctIndex) ? Number(ch.correctIndex) : 0,
          explanation: String(ch.explanation || ''),
        })),
        sources,
      },
    });
  } catch (err) {
    const gErr = extractGeminiError(err);
    res.status(gErr.status).json({ error: gErr.message });
  }
});

registerLearningEngineRoutes(app, {
  upload,
  createInteractionTextResilient,
  buildInputBlockFromUploadedFile,
  extractGeminiError,
  safeUnlink,
});

// Ensure unmatched /api/* endpoints NEVER fall through to HTML (index.html)
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global JSON error handler for Multer upload errors, payload limits, and malformed requests
app.use(
  (
    err: unknown,
    req: Request,
    res: Response,
    next: (err?: unknown) => void,
  ) => {
    if (!req.path.startsWith('/api/')) {
      next(err);
      return;
    }
    if (res.headersSent) {
      next(err);
      return;
    }
    const e = err as { name?: string; code?: string; status?: number; type?: string; message?: string };
    if (e?.code === 'LIMIT_FILE_SIZE' || e?.type === 'entity.too.large' || e?.status === 413) {
      res.status(413).json({
        error: 'Uploaded file is too large. Please compress the file or upload a smaller PDF.',
      });
      return;
    }
    if (e?.name === 'MulterError' || e?.code === 'LIMIT_UNEXPECTED_FILE') {
      res.status(400).json({
        error: e.message || 'Invalid file upload field. Please re-select the file and try again.',
      });
      return;
    }
    res.status(e?.status && e.status >= 400 && e.status < 600 ? e.status : 500).json({
      error: e?.message || 'Server error while handling API request.',
    });
  },
);

async function startServer() {
  const distDir = path.join(ROOT_DIR, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));
  const isRunningUnderTsx = process.execArgv.some((arg) => arg.includes('tsx'));
  const useProductionDist =
    process.env.NODE_ENV === 'production' || (!isRunningUnderTsx && hasBuiltDist);

  if (!useProductionDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Serve a zero-WebSocket /@vite/client shim in middleware mode so CSS & module helpers
    // work cleanly while HMR WebSockets remain disabled (prevents "WebSocket closed without opened").
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const data = {};
  return {
    data,
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);

  // Real-Time Gemini Live API WebSocket bridge (model: gemini-3.8-live)
  const liveWss = new WebSocketServer({ server: httpServer, path: '/ws/live' });
  const VALID_LIVE_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

  liveWss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
    let closed = false;
    let starting = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on('message', async (raw) => {
      if (closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          audio?: string;
          text?: string;
          voiceName?: string;
          systemInstruction?: string;
        };

        if (msg.type === 'start') {
          if (liveSession || starting) return;
          if (!process.env.GEMINI_API_KEY) {
            safeSend({ type: 'error', message: 'GEMINI_API_KEY is not configured in server secrets.' });
            return;
          }
          starting = true;
          const voiceName = VALID_LIVE_VOICES.has(String(msg.voiceName || ''))
            ? String(msg.voiceName)
            : 'Zephyr';
          const systemInstruction =
            String(msg.systemInstruction || '').trim().slice(0, 2500) ||
            'You are StudyTrack AI, a friendly, concise real-time voice tutor helping a college student study AI, coding, math, and coursework. Keep spoken answers clear, encouraging, and conversational.';

          try {
            const session = await ai.live.connect({
              model: 'gemini-3.8-live',
              config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: {
                  voiceConfig: { prebuiltVoiceConfig: { voiceName } },
                },
                inputAudioTranscription: {},
                outputAudioTranscription: {},
                systemInstruction,
              },
              callbacks: {
                onmessage: (message: LiveServerMessage) => {
                  const content = message.serverContent;
                  if (content?.inputTranscription?.text) {
                    safeSend({
                      type: 'inputTranscript',
                      text: content.inputTranscription.text,
                    });
                  }
                  if (content?.outputTranscription?.text) {
                    safeSend({
                      type: 'outputTranscript',
                      text: content.outputTranscription.text,
                    });
                  }
                  for (const part of content?.modelTurn?.parts ?? []) {
                    if (part.inlineData?.data) {
                      safeSend({
                        type: 'audio',
                        data: part.inlineData.data,
                        mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                      });
                    }
                  }
                  if (content?.interrupted) {
                    safeSend({ type: 'interrupted' });
                  }
                  if (content?.turnComplete) {
                    safeSend({ type: 'turnComplete' });
                  }
                },
                onerror: (err: unknown) => {
                  if (!liveSession) return;
                  const gErr = extractGeminiError(err);
                  safeSend({ type: 'error', message: gErr.message });
                },
                onclose: () => {
                  if (!liveSession) return;
                  liveSession = null;
                  safeSend({ type: 'closed' });
                },
              },
            });

            if (closed) {
              session.close();
              return;
            }
            liveSession = session;
            starting = false;
            safeSend({ type: 'ready', model: 'gemini-3.8-live', voiceName });
          } catch (err) {
            starting = false;
            const gErr = extractGeminiError(err);
            safeSend({ type: 'error', message: gErr.message });
          }
          return;
        }

        if (msg.type === 'audio' && msg.audio && liveSession) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
          return;
        }

        if (msg.type === 'text' && msg.text && liveSession) {
          liveSession.sendRealtimeInput({ text: String(msg.text).slice(0, 2000) });
          return;
        }

        if (msg.type === 'stop') {
          if (liveSession) {
            liveSession.close();
            liveSession = null;
          }
          safeSend({ type: 'closed' });
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Live session message error.';
        safeSend({ type: 'error', message: errMsg });
      }
    });

    clientWs.on('close', () => {
      closed = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore close race
        }
        liveSession = null;
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`StudyTrack AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
