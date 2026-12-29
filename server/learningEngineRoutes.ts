import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import type multer from 'multer';

export interface LearningEngineRouteDeps {
  upload: multer.Multer;
  createInteractionTextResilient: (opts: {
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
  }) => Promise<string>;
  buildInputBlockFromUploadedFile: (
    file: Express.Multer.File,
  ) => Promise<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'document'; mime_type: 'application/pdf'; data: string }
    | { type: 'audio'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  >;
  extractGeminiError: (err: unknown) => { status: number; message: string };
  safeUnlink: (filePath?: string) => void;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const ingestCache = new Map<string, CacheEntry<Record<string, unknown>>>();

function setCachedIngest(key: string, value: Record<string, unknown>) {
  if (ingestCache.size >= 60) {
    const oldestKey = ingestCache.keys().next().value;
    if (oldestKey) ingestCache.delete(oldestKey);
  }
  ingestCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

function getCachedIngest(key: string): Record<string, unknown> | null {
  const hit = ingestCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    ingestCache.delete(key);
    return null;
  }
  return hit.value;
}

function parseJsonSafe<T>(raw: string, fallback: T): T {
  const trimmed = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

export function registerLearningEngineRoutes(
  app: Express,
  deps: LearningEngineRouteDeps,
): void {
  const {
    upload,
    createInteractionTextResilient,
    buildInputBlockFromUploadedFile,
    extractGeminiError,
    safeUnlink,
  } = deps;

  // 1. Central Smart Learning Engine ("Upload Once -> Transform Into Anything")
  app.post(
    '/api/engine/ingest',
    upload.array('files', 4),
    async (req: Request, res: Response) => {
      const files = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
      try {
        const prompt = String(req.body?.prompt || '').trim().slice(0, 18000);
        const courseCode = String(req.body?.courseCode || 'GEN-101').trim().slice(0, 24) || 'GEN-101';
        const learnerStyle = String(req.body?.learnerStyle || 'visual').trim().slice(0, 24);

        if (!prompt && files.length === 0) {
          res.status(400).json({
            error: 'Paste notes, ask a question, or attach a file (PDF, slides, code, audio, video, image).',
          });
          return;
        }

        // Build deterministic content hash for upload-once caching
        const hasher = crypto.createHash('sha256');
        hasher.update(`${courseCode}|${learnerStyle}|${prompt}`);
        for (const f of files) {
          const stat = fs.statSync(f.path);
          hasher.update(`|${f.originalname}:${stat.size}`);
        }
        const cacheKey = hasher.digest('hex');
        const cached = getCachedIngest(cacheKey);
        if (cached) {
          res.json({ ...cached, cached: true });
          return;
        }

        const inputBlocks: Array<
          | { type: 'text'; text: string }
          | { type: 'image'; mime_type: string; data: string }
          | { type: 'audio'; mime_type: string; data: string }
          | { type: 'document'; mime_type: 'application/pdf'; data: string }
        > = [];

        const fileSummaries: string[] = [];
        for (const f of files) {
          fileSummaries.push(`${f.originalname} (${path.extname(f.originalname) || f.mimetype})`);
          const block = await buildInputBlockFromUploadedFile(f);
          inputBlocks.push(block);
        }

        inputBlocks.push({
          type: 'text',
          text: [
            `Course Code: ${courseCode}`,
            `Preferred Learner Style: ${learnerStyle}`,
            fileSummaries.length > 0 ? `Attached Files: ${fileSummaries.join(', ')}` : '',
            prompt ? `Student Prompt / Pasted Material:\n${prompt}` : 'Analyze the attached file(s) thoroughly.',
            '',
            'Transform this SINGLE upload into one cohesive multi-modal Learning Bundle.',
            'Be strictly accurate to the source material. Keep study explanations crystal clear for a student.',
            'If anatomical/biological/scientific/hardware/engineering, set domain appropriately and write a concrete threeDPrompt for a labeled 3D explodable model.',
            'If code or algorithmic, provide concise line-by-line commented codeSnippetHtml (self-contained HTML/CSS/JS demo with console output) so they can inspect it live.',
          ]
            .filter(Boolean)
            .join('\n'),
        });

        const schema = {
          type: 'object',
          properties: {
            title: { type: 'string' },
            domain: {
              type: 'string',
              enum: ['medical_anatomy', 'code_cs', 'math_ai', 'science_chem', 'business_law', 'general'],
            },
            plainSummary: { type: 'string' },
            audioLessonScript: { type: 'string' },
            threeDPrompt: { type: 'string' },
            codeSnippetTitle: { type: 'string' },
            codeSnippetHtml: { type: 'string' },
            keyConcepts: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  term: { type: 'string' },
                  plainExplanation: { type: 'string' },
                  whyItMatters: { type: 'string' },
                },
                required: ['term', 'plainExplanation', 'whyItMatters'],
              },
            },
            mindMapNodes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  label: { type: 'string' },
                  relation: { type: 'string' },
                },
                required: ['id', 'label', 'relation'],
              },
            },
            flashcards: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  front: { type: 'string' },
                  back: { type: 'string' },
                  hint: { type: 'string' },
                },
                required: ['front', 'back', 'hint'],
              },
            },
            quizQuestions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  prompt: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctOptionIndex: { type: 'number' },
                  explanation: { type: 'string' },
                },
                required: ['prompt', 'options', 'correctOptionIndex', 'explanation'],
              },
            },
            shortHooks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  hook: { type: 'string' },
                  body: { type: 'string' },
                  takeaway: { type: 'string' },
                },
                required: ['hook', 'body', 'takeaway'],
              },
            },
            recommendedStartingMode: {
              type: 'string',
              enum: ['3d', 'audio', 'mindmap', 'shorts', 'flashcards', 'code', 'quiz', 'notes'],
            },
          },
          required: [
            'title',
            'domain',
            'plainSummary',
            'audioLessonScript',
            'threeDPrompt',
            'codeSnippetTitle',
            'codeSnippetHtml',
            'keyConcepts',
            'mindMapNodes',
            'flashcards',
            'quizQuestions',
            'shortHooks',
            'recommendedStartingMode',
          ],
        };

        const raw = await createInteractionTextResilient({
          input: inputBlocks,
          system_instruction:
            'You are the StudyTrack Smart Learning Engine. Convert uploaded coursework, syllabi, code, medical anatomy, or questions into structured multi-modal learning assets without inventing unsupported facts.',
          schema,
        });

        const parsed = parseJsonSafe<Record<string, unknown>>(raw, {});
        const bundle = {
          bundleId: `bundle_${cacheKey.slice(0, 12)}`,
          courseCode,
          sourceLabel:
            fileSummaries.length > 0
              ? fileSummaries.join(', ')
              : prompt.slice(0, 64) + (prompt.length > 64 ? '…' : ''),
          createdAt: new Date().toISOString(),
          title: String(parsed.title || `${courseCode} Study Bundle`).slice(0, 160),
          domain: String(parsed.domain || 'general'),
          plainSummary: String(parsed.plainSummary || 'Extracted and organized into your study modes.'),
          audioLessonScript: String(parsed.audioLessonScript || parsed.plainSummary || ''),
          threeDPrompt: String(
            parsed.threeDPrompt || `Interactive explodable 3D model visualizing ${parsed.title || courseCode}`,
          ),
          codeSnippetTitle: String(parsed.codeSnippetTitle || 'Interactive Line-by-Line Lab'),
          codeSnippetHtml: String(parsed.codeSnippetHtml || ''),
          keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts.slice(0, 8) : [],
          mindMapNodes: Array.isArray(parsed.mindMapNodes) ? parsed.mindMapNodes.slice(0, 8) : [],
          flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards.slice(0, 8) : [],
          quizQuestions: Array.isArray(parsed.quizQuestions) ? parsed.quizQuestions.slice(0, 6) : [],
          shortHooks: Array.isArray(parsed.shortHooks) ? parsed.shortHooks.slice(0, 4) : [],
          recommendedStartingMode: String(parsed.recommendedStartingMode || 'quiz'),
        };

        setCachedIngest(cacheKey, bundle);
        res.json({ ...bundle, cached: false });
      } catch (err) {
        const gErr = extractGeminiError(err);
        res.status(gErr.status).json({ error: gErr.message });
      } finally {
        for (const f of files) safeUnlink(f.path);
      }
    },
  );

  // 2. Adaptive Mastery Engine: Re-explain a missed or fuzzy concept in a different modality
  app.post('/api/engine/reexplain', async (req: Request, res: Response) => {
    try {
      const concept = String(req.body?.concept || '').trim().slice(0, 300);
      const userMistakeOrQuestion = String(req.body?.userMistakeOrQuestion || '').trim().slice(0, 1200);
      const targetStyle = String(req.body?.targetStyle || 'visual_analogy').trim().slice(0, 60);
      const courseCode = String(req.body?.courseCode || 'GEN-101').trim().slice(0, 24);

      if (!concept) {
        res.status(400).json({ error: 'Concept is required.' });
        return;
      }

      const schema = {
        type: 'object',
        properties: {
          alternativeExplanation: { type: 'string' },
          concreteExample: { type: 'string' },
          memoryAnchor: { type: 'string' },
          checkQuestion: {
            type: 'object',
            properties: {
              prompt: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              correctOptionIndex: { type: 'number' },
              explanation: { type: 'string' },
            },
            required: ['prompt', 'options', 'correctOptionIndex', 'explanation'],
          },
        },
        required: ['alternativeExplanation', 'concreteExample', 'memoryAnchor', 'checkQuestion'],
      };

      const raw = await createInteractionTextResilient({
        input: [
          `Course: ${courseCode}`,
          `Concept needing mastery: ${concept}`,
          userMistakeOrQuestion ? `Student confusion / wrong attempt: ${userMistakeOrQuestion}` : '',
          `Explain using teaching modality: ${targetStyle}.`,
          'Provide a fresh explanation that directly resolves any misconception, one concrete worked example, a memorable hook, and a 1-question mastery check.',
        ]
          .filter(Boolean)
          .join('\n'),
        system_instruction:
          'You are the Adaptive Mastery Engine. Never repeat textbook jargon verbatim; adapt your teaching method to bridge the exact gap.',
        schema,
      });

      const parsed = parseJsonSafe<Record<string, unknown>>(raw, {});
      res.json(parsed);
    } catch (err) {
      const gErr = extractGeminiError(err);
      res.status(gErr.status).json({ error: gErr.message });
    }
  });

  // 3. Teach the AI (Protégé / Feynman Coach)
  app.post('/api/teach-ai/turn', async (req: Request, res: Response) => {
    try {
      const topic = String(req.body?.topic || '').trim().slice(0, 240);
      const courseCode = String(req.body?.courseCode || 'GEN-101').trim().slice(0, 24);
      const studentExplanation = String(req.body?.studentExplanation || '').trim().slice(0, 4000);
      const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];

      if (!topic || !studentExplanation) {
        res.status(400).json({ error: 'Topic and your explanation are required.' });
        return;
      }

      const historyText = history
        .map((m: { role?: string; text?: string }) => `${m.role === 'ai' ? 'Beginner AI' : 'Student Teacher'}: ${String(m.text || '').slice(0, 600)}`)
        .join('\n');

      const schema = {
        type: 'object',
        properties: {
          beginnerReply: { type: 'string' },
          nextProbeQuestion: { type: 'string' },
          clarityScore: { type: 'number' },
          strengths: { type: 'array', items: { type: 'string' } },
          knowledgeGaps: { type: 'array', items: { type: 'string' } },
          misconceptions: { type: 'array', items: { type: 'string' } },
          coveredSubtopics: { type: 'array', items: { type: 'string' } },
          readyForMastery: { type: 'boolean' },
        },
        required: [
          'beginnerReply',
          'nextProbeQuestion',
          'clarityScore',
          'strengths',
          'knowledgeGaps',
          'misconceptions',
          'coveredSubtopics',
          'readyForMastery',
        ],
      };

      const raw = await createInteractionTextResilient({
        input: [
          `Course: ${courseCode} | Concept being taught: ${topic}`,
          historyText ? `Conversation so far:\n${historyText}` : '',
          `Student Teacher latest explanation:\n${studentExplanation}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        system_instruction:
          'You play TWO coordinated parts in JSON: (1) beginnerReply + nextProbeQuestion as a curious beginner student trying to understand the concept and gently poking at edge cases, analogies, or missing steps; (2) an honest instructional evaluator grading clarityScore (0-100), strengths, knowledgeGaps, misconceptions, and coveredSubtopics.',
        schema,
      });

      const parsed = parseJsonSafe<Record<string, unknown>>(raw, {});
      res.json({
        beginnerReply: String(parsed.beginnerReply || 'Oh interesting! Let me make sure I follow that step.'),
        nextProbeQuestion: String(parsed.nextProbeQuestion || 'Could you give a real example of how that works in practice?'),
        clarityScore: Math.max(0, Math.min(100, Math.round(Number(parsed.clarityScore) || 65))),
        strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 4) : [],
        knowledgeGaps: Array.isArray(parsed.knowledgeGaps) ? parsed.knowledgeGaps.slice(0, 4) : [],
        misconceptions: Array.isArray(parsed.misconceptions) ? parsed.misconceptions.slice(0, 4) : [],
        coveredSubtopics: Array.isArray(parsed.coveredSubtopics) ? parsed.coveredSubtopics.slice(0, 6) : [],
        readyForMastery: Boolean(parsed.readyForMastery),
      });
    } catch (err) {
      const gErr = extractGeminiError(err);
      res.status(gErr.status).json({ error: gErr.message });
    }
  });

  // 4. Emergency Exam Mode (Countdown Triage Plan + Survival Drills)
  app.post('/api/exam/emergency-plan', async (req: Request, res: Response) => {
    try {
      const hoursRemaining = Math.max(0.5, Math.min(168, Number(req.body?.hoursRemaining) || 6));
      const courseCode = String(req.body?.courseCode || 'GEN-101').trim().slice(0, 24);
      const examTitle = String(req.body?.examTitle || 'Upcoming Exam').trim().slice(0, 140);
      const topics = String(req.body?.topics || '').trim().slice(0, 2500);
      const weakAreas = Array.isArray(req.body?.weakAreas)
        ? req.body.weakAreas.slice(0, 15).map((w: unknown) => String(w).slice(0, 140))
        : [];

      const schema = {
        type: 'object',
        properties: {
          strategyHeadline: { type: 'string' },
          triageSummary: { type: 'string' },
          blocks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                step: { type: 'number' },
                title: { type: 'string' },
                minutes: { type: 'number' },
                priority: { type: 'string', enum: ['Critical', 'High Yield', 'Verify'] },
                focusReason: { type: 'string' },
                actionMode: {
                  type: 'string',
                  enum: ['quiz', 'flashcards', 'teach_ai', 'audio', 'sim_lab', 'code'],
                },
              },
              required: ['step', 'title', 'minutes', 'priority', 'focusReason', 'actionMode'],
            },
          },
          cheatSheetPoints: { type: 'array', items: { type: 'string' } },
          survivalQuestions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                prompt: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctOptionIndex: { type: 'number' },
                whyItShowsUpOnExams: { type: 'string' },
              },
              required: ['prompt', 'options', 'correctOptionIndex', 'whyItShowsUpOnExams'],
            },
          },
        },
        required: ['strategyHeadline', 'triageSummary', 'blocks', 'cheatSheetPoints', 'survivalQuestions'],
      };

      const raw = await createInteractionTextResilient({
        input: [
          `Course: ${courseCode}`,
          `Exam: ${examTitle}`,
          `Hours Remaining Until Exam: ${hoursRemaining}`,
          topics ? `Topics / Syllabus Scope: ${topics}` : 'Prioritize core foundational concepts for this course.',
          weakAreas.length > 0 ? `Student Known Weak Spots / Past Mistakes:\n- ${weakAreas.join('\n- ')}` : '',
          'Allocate the exact time realistically (including short 5-min active recall breaks if >2h). Focus strictly on highest-yield exam points and fixing weak spots first.',
        ]
          .filter(Boolean)
          .join('\n\n'),
        system_instruction:
          'You are Emergency Exam Mode inside StudyTrack AI. Build an ultra-focused, realistic, stress-reducing triage plan and high-yield survival practice questions.',
        schema,
      });

      const parsed = parseJsonSafe<Record<string, unknown>>(raw, {});
      res.json({
        courseCode,
        examTitle,
        hoursRemaining,
        strategyHeadline: String(parsed.strategyHeadline || `${hoursRemaining}h High-Yield Triage Plan`),
        triageSummary: String(parsed.triageSummary || ''),
        blocks: Array.isArray(parsed.blocks) ? parsed.blocks.slice(0, 8) : [],
        cheatSheetPoints: Array.isArray(parsed.cheatSheetPoints) ? parsed.cheatSheetPoints.slice(0, 10) : [],
        survivalQuestions: Array.isArray(parsed.survivalQuestions) ? parsed.survivalQuestions.slice(0, 6) : [],
      });
    } catch (err) {
      const gErr = extractGeminiError(err);
      res.status(gErr.status).json({ error: gErr.message });
    }
  });

  // 5. Live Camera Tutor (Analyze captured frame from webcam or mobile camera)
  app.post('/api/camera-tutor/analyze', async (req: Request, res: Response) => {
    try {
      const imageDataUrl = String(req.body?.imageDataUrl || '').trim();
      const question = String(req.body?.question || 'Explain clearly what is shown here and check for errors.').trim().slice(0, 1000);
      const courseCode = String(req.body?.courseCode || 'GEN-101').trim().slice(0, 24);

      const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Please capture a valid camera snapshot or upload a PNG/JPG photo.' });
        return;
      }

      const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
      const base64Data = match[2];
      if (base64Data.length > 8 * 1024 * 1024) {
        res.status(413).json({ error: 'Captured frame is too large. Please try a closer/smaller frame.' });
        return;
      }

      const schema = {
        type: 'object',
        properties: {
          detectedSubject: { type: 'string' },
          plainEnglishExplanation: { type: 'string' },
          stepByStepBreakdown: { type: 'array', items: { type: 'string' } },
          commonPitfalls: { type: 'array', items: { type: 'string' } },
          flashcardFront: { type: 'string' },
          flashcardBack: { type: 'string' },
          noteTitle: { type: 'string' },
        },
        required: [
          'detectedSubject',
          'plainEnglishExplanation',
          'stepByStepBreakdown',
          'commonPitfalls',
          'flashcardFront',
          'flashcardBack',
          'noteTitle',
        ],
      };

      const raw = await createInteractionTextResilient({
        input: [
          { type: 'image', mime_type: mimeType, data: base64Data },
          {
            type: 'text',
            text: `Course context: ${courseCode}\nStudent question about what the camera sees: ${question}\nRead any handwritten equations, code, diagrams, textbooks, or lab/anatomy visuals carefully and teach step by step.`,
          },
        ],
        system_instruction:
          'You are the StudyTrack Live Camera Tutor. Only describe and solve what is genuinely visible in the image; if blurry or cut off, say so clearly and ask the student to frame it closer.',
        schema,
      });

      const parsed = parseJsonSafe<Record<string, unknown>>(raw, {});
      res.json(parsed);
    } catch (err) {
      const gErr = extractGeminiError(err);
      res.status(gErr.status).json({ error: gErr.message });
    }
  });

  // 6. Universal Knowledge Map (Cross-subject concept graph)
  app.post('/api/knowledge-map/generate', async (req: Request, res: Response) => {
    try {
      const courses = Array.isArray(req.body?.courses) ? req.body.courses.slice(0, 12) : [];
      const concepts = Array.isArray(req.body?.concepts) ? req.body.concepts.slice(0, 35) : [];
      const focusGoal = String(req.body?.focusGoal || '').trim().slice(0, 240);

      const schema = {
        type: 'object',
        properties: {
          mapTitle: { type: 'string' },
          synthesisInsight: { type: 'string' },
          nodes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                label: { type: 'string' },
                courseCode: { type: 'string' },
                cluster: { type: 'string' },
                masteryPct: { type: 'number' },
                summary: { type: 'string' },
                recommendedTool: {
                  type: 'string',
                  enum: ['3d', 'sim_lab', 'code', 'quiz', 'teach_ai', 'audio'],
                },
              },
              required: ['id', 'label', 'courseCode', 'cluster', 'masteryPct', 'summary', 'recommendedTool'],
            },
          },
          edges: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                fromId: { type: 'string' },
                toId: { type: 'string' },
                relationship: { type: 'string' },
                whyItConnects: { type: 'string' },
              },
              required: ['fromId', 'toId', 'relationship', 'whyItConnects'],
            },
          },
        },
        required: ['mapTitle', 'synthesisInsight', 'nodes', 'edges'],
      };

      const raw = await createInteractionTextResilient({
        input: [
          `Enrolled Courses: ${courses.map((c: { code?: string; title?: string }) => `${c.code}: ${c.title}`).join('; ') || 'AI, Python, Statistics, Linear Algebra, Neural Networks'}`,
          concepts.length > 0 ? `Known Topics & Weak Areas: ${concepts.join(', ')}` : '',
          focusGoal ? `Student Focus Goal: ${focusGoal}` : 'Show rich cross-subject prerequisite & application bridges connecting all courses.',
          'Generate 8 to 12 distinct concept nodes across different subjects and 9 to 15 edges explaining HOW concepts connect (e.g., Linear Algebra dot products -> Neural Network weights; Python loops -> Data pipelines; Probability -> Model calibration).',
        ]
          .filter(Boolean)
          .join('\n'),
        system_instruction:
          'You generate the Universal Knowledge Map connecting concepts across subjects cleanly in JSON. Keep node IDs short kebab-case (e.g., "lin-alg-vectors") and ensure every edge references valid node IDs.',
        schema,
      });

      const parsed = parseJsonSafe<Record<string, unknown>>(raw, {});
      res.json({
        mapTitle: String(parsed.mapTitle || 'Universal Cross-Subject Knowledge Map'),
        synthesisInsight: String(parsed.synthesisInsight || ''),
        nodes: Array.isArray(parsed.nodes) ? parsed.nodes.slice(0, 14) : [],
        edges: Array.isArray(parsed.edges) ? parsed.edges.slice(0, 20) : [],
      });
    } catch (err) {
      const gErr = extractGeminiError(err);
      res.status(gErr.status).json({ error: gErr.message });
    }
  });
}
