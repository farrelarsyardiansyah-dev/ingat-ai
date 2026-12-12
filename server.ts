import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  GeminiInvalidOutputError,
  GeminiUnavailableError,
  geminiService,
} from './server/services/GeminiService.ts';
import { knowledgeGraphService } from './server/services/KnowledgeGraphService.ts';
import { progressService } from './server/services/ProgressService.ts';
import { remediationService } from './server/services/RemediationService.ts';
import { sessionService } from './server/services/SessionService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function ok<T>(res: Response, data: T, status = 200) {
  return res.status(status).json({
    success: true,
    data,
    error: null,
  });
}

function fail(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({
    success: false,
    data: null,
    error: { code, message },
  });
}

// Simple sliding-window rate limiter per IP for API protection
const rateWindowMs = 60_000;
const requestHits = new Map<string, number[]>();

function createRateLimiter(maxRequests: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || 'local';
    const now = Date.now();
    const history = (requestHits.get(ip) || []).filter((ts) => now - ts < rateWindowMs);
    if (history.length >= maxRequests) {
      return fail(res, 429, 'RATE_LIMITED', 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.');
    }
    history.push(now);
    requestHits.set(ip, history);
    next();
  };
}

const CreateSessionSchema = z.object({
  education_level: z.string().min(1).max(40),
  grade: z.string().min(1).max(40),
  subject_id: z.string().min(1).max(60),
  curriculum: z.string().min(1).max(80),
  topic_id: z.string().min(1).max(60),
  perceived_difficulty: z.string().min(1).max(120),
});

const StartAssessmentSchema = z.object({
  session_id: z.string().min(1).max(80),
});

const SubmitAnswerSchema = z.object({
  session_id: z.string().min(1).max(80),
  question_id: z.string().min(1).max(60),
  submitted_answer: z.string().min(1).max(200),
  response_time_ms: z.number().int().nonnegative().max(3_600_000).optional(),
});

const RetestSchema = z.object({
  session_id: z.string().min(1).max(80),
  concept_id: z.string().min(1).max(80),
});

const AnalyzeDiagnosisSchema = z.object({
  session_id: z.string().min(1).max(80),
});

const ConversationSchema = z.object({
  session_id: z.string().min(1).max(80),
  message: z.string().min(1).max(1200),
  concept_id: z.string().min(1).max(80).optional(),
});

const GenerateRemedialSchema = z.object({
  session_id: z.string().min(1).max(80),
  concept_id: z.string().min(1).max(80),
});

const CompleteRemedialSchema = z.object({
  session_id: z.string().min(1).max(80),
  concept_id: z.string().min(1).max(80),
});

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers & body size limit
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  const generalLimiter = createRateLimiter(120);
  const aiLimiter = createRateLimiter(25);

  app.use('/api', generalLimiter);

  app.get('/api/health', (_req, res) => {
    return ok(res, {
      status: 'healthy',
      ai_configured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/curriculum/metadata', (_req, res) => {
    return ok(res, {
      subjects: knowledgeGraphService.getSubjects(),
      topics: knowledgeGraphService.getTopics(),
      concepts: knowledgeGraphService.getConcepts(),
      relationships: knowledgeGraphService.getRelationships(),
    });
  });

  app.post('/api/sessions', (req, res) => {
    const parsed = CreateSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return fail(res, 400, 'INVALID_REQUEST', 'Data pengaturan belajar tidak lengkap atau tidak valid.');
    }

    const topic = knowledgeGraphService.getTopicById(parsed.data.topic_id);
    if (!topic || !topic.available) {
      return fail(res, 400, 'TOPIC_UNAVAILABLE', 'Topik yang dipilih belum tersedia pada rilis MVP ini.');
    }

    const session = sessionService.createSession(parsed.data);
    return ok(res, sessionService.toSnapshot(session), 201);
  });

  app.get('/api/sessions/:sessionId', (req, res) => {
    const session = sessionService.getSession(req.params.sessionId);
    if (!session) {
      return fail(res, 404, 'SESSION_NOT_FOUND', 'Sesi belajar tidak ditemukan atau telah kedaluwarsa.');
    }
    return ok(res, sessionService.toSnapshot(session));
  });

  app.post('/api/assessments/start', (req, res) => {
    const parsed = StartAssessmentSchema.safeParse(req.body);
    if (!parsed.success) {
      return fail(res, 400, 'INVALID_REQUEST', 'session_id wajib disertakan.');
    }

    try {
      const session = sessionService.startAssessment(parsed.data.session_id);
      return ok(res, {
        session: sessionService.toSnapshot(session),
        question: session.current_question,
      });
    } catch (err: unknown) {
      if ((err as Error).message === 'SESSION_NOT_FOUND') {
        return fail(res, 404, 'SESSION_NOT_FOUND', 'Sesi tidak ditemukan. Silakan mulai sesi baru.');
      }
      return fail(res, 500, 'INTERNAL_ERROR', 'Gagal memulai asesmen.');
    }
  });

  app.post('/api/assessments/answer', (req, res) => {
    const parsed = SubmitAnswerSchema.safeParse(req.body);
    if (!parsed.success) {
      return fail(res, 400, 'INVALID_REQUEST', 'Jawaban tidak valid atau kosong.');
    }

    try {
      const result = sessionService.submitAnswer({
        sessionId: parsed.data.session_id,
        questionId: parsed.data.question_id,
        submittedAnswer: parsed.data.submitted_answer,
        responseTimeMs: parsed.data.response_time_ms,
      });

      const earliestGapId = knowledgeGraphService.getEarliestUnresolvedConcept(
        result.session.concept_states,
        result.session.target_concept_id
      );

      return ok(res, {
        evidence: result.evidence,
        next_question: result.nextQuestion,
        completed: result.completed,
        earliest_unresolved_concept_id: earliestGapId,
        session: sessionService.toSnapshot(result.session),
      });
    } catch (err: unknown) {
      const msg = (err as Error).message;
      if (msg === 'SESSION_NOT_FOUND') {
        return fail(res, 404, 'SESSION_NOT_FOUND', 'Sesi belajar tidak ditemukan.');
      }
      if (msg === 'QUESTION_NOT_FOUND') {
        return fail(res, 404, 'QUESTION_NOT_FOUND', 'Soal tidak dikenali oleh sistem.');
      }
      return fail(res, 500, 'INTERNAL_ERROR', 'Gagal mengevaluasi jawaban.');
    }
  });

  app.post('/api/assessments/retest', (req, res) => {
    const parsed = RetestSchema.safeParse(req.body);
    if (!parsed.success) {
      return fail(res, 400, 'INVALID_REQUEST', 'Parameter retest tidak valid.');
    }

    try {
      const session = sessionService.startRetest(parsed.data.session_id, parsed.data.concept_id);
      return ok(res, {
        session: sessionService.toSnapshot(session),
        question: session.current_question,
      });
    } catch (err: unknown) {
      const msg = (err as Error).message;
      if (msg === 'SESSION_NOT_FOUND') {
        return fail(res, 404, 'SESSION_NOT_FOUND', 'Sesi tidak ditemukan.');
      }
      if (msg === 'CONCEPT_NOT_FOUND') {
        return fail(res, 404, 'CONCEPT_NOT_FOUND', 'Konsep tidak ditemukan dalam graf pengetahuan.');
      }
      return fail(res, 500, 'INTERNAL_ERROR', 'Gagal menyiapkan soal retest.');
    }
  });

  app.post('/api/diagnosis/analyze', aiLimiter, async (req, res) => {
    const parsed = AnalyzeDiagnosisSchema.safeParse(req.body);
    if (!parsed.success) {
      return fail(res, 400, 'INVALID_REQUEST', 'session_id tidak valid.');
    }

    const session = sessionService.getSession(parsed.data.session_id);
    if (!session) {
      return fail(res, 404, 'SESSION_NOT_FOUND', 'Sesi tidak ditemukan.');
    }

    const earliestGapId =
      knowledgeGraphService.getEarliestUnresolvedConcept(
        session.concept_states,
        session.target_concept_id
      ) ?? session.target_concept_id;

    try {
      const aiSummary = await geminiService.generateDiagnosisSummary(
        sessionService.toSnapshot(session),
        session.concept_states,
        earliestGapId
      );
      sessionService.setDiagnosisSummary(session.session_id, aiSummary);
      return ok(res, {
        ai_summary: aiSummary,
        earliest_unresolved_concept_id: earliestGapId,
        concept_states: session.concept_states,
      });
    } catch (err: unknown) {
      if (err instanceof GeminiUnavailableError || err instanceof GeminiInvalidOutputError) {
        return fail(res, err.statusCode, err.code, err.message);
      }
      return fail(res, 503, 'GEMINI_ERROR', 'Ringkasan AI sedang tidak tersedia.');
    }
  });

  app.post('/api/ai/conversation', aiLimiter, async (req, res) => {
    const parsed = ConversationSchema.safeParse(req.body);
    if (!parsed.success) {
      return fail(res, 400, 'INVALID_REQUEST', 'Pesan tidak boleh kosong atau terlalu panjang.');
    }

    const session = sessionService.getSession(parsed.data.session_id);
    if (!session) {
      return fail(res, 404, 'SESSION_NOT_FOUND', 'Sesi tidak ditemukan.');
    }

    const focusConceptId =
      parsed.data.concept_id && knowledgeGraphService.hasConcept(parsed.data.concept_id)
        ? parsed.data.concept_id
        : knowledgeGraphService.getEarliestUnresolvedConcept(
            session.concept_states,
            session.target_concept_id
          ) ?? session.target_concept_id;

    try {
      const aiOutput = await geminiService.runTutorConversation({
        session: sessionService.toSnapshot(session),
        studentMessage: parsed.data.message.trim(),
        focusConceptId,
      });

      const { studentEntry, aiEntry } = sessionService.appendConversation(
        session.session_id,
        parsed.data.message.trim(),
        aiOutput,
        focusConceptId
      );

      return ok(res, {
        student_message: studentEntry,
        assistant_message: aiEntry,
        structured_analysis: aiOutput,
        conversation: session.conversation,
      });
    } catch (err: unknown) {
      if (err instanceof GeminiUnavailableError || err instanceof GeminiInvalidOutputError) {
        return fail(res, err.statusCode, err.code, err.message);
      }
      return fail(res, 503, 'GEMINI_ERROR', 'Tutor AI tidak dapat dihubungi saat ini.');
    }
  });

  app.get('/api/learning-map/:sessionId', (req, res) => {
    const session = sessionService.getSession(req.params.sessionId);
    if (!session) {
      return fail(res, 404, 'SESSION_NOT_FOUND', 'Sesi tidak ditemukan.');
    }
    return ok(res, progressService.buildLearningMap(session));
  });

  app.post('/api/remediation/generate', aiLimiter, async (req, res) => {
    const parsed = GenerateRemedialSchema.safeParse(req.body);
    if (!parsed.success) {
      return fail(res, 400, 'INVALID_REQUEST', 'Parameter remedial tidak valid.');
    }

    const session = sessionService.getSession(parsed.data.session_id);
    if (!session) {
      return fail(res, 404, 'SESSION_NOT_FOUND', 'Sesi tidak ditemukan.');
    }

    try {
      const remedial = await remediationService.generateWithGemini(session, parsed.data.concept_id);
      return ok(res, remedial);
    } catch (err: unknown) {
      if ((err as Error).message === 'CONCEPT_NOT_FOUND') {
        return fail(res, 404, 'CONCEPT_NOT_FOUND', 'Konsep tidak ditemukan.');
      }
      if (err instanceof GeminiUnavailableError || err instanceof GeminiInvalidOutputError) {
        return fail(res, err.statusCode, err.code, err.message);
      }
      return fail(res, 503, 'GEMINI_ERROR', 'Gagal membuat materi remedial dengan Gemini AI.');
    }
  });

  app.get('/api/remediation/curated/:conceptId', (req, res) => {
    const sessionId = typeof req.query.session_id === 'string' ? req.query.session_id : undefined;
    const session = sessionId ? sessionService.getSession(sessionId) : undefined;
    try {
      const guide = remediationService.getCuratedGuide(session, req.params.conceptId);
      return ok(res, guide);
    } catch {
      return fail(res, 404, 'CONCEPT_NOT_FOUND', 'Panduan konsep tidak ditemukan.');
    }
  });

  app.post('/api/remediation/complete', (req, res) => {
    const parsed = CompleteRemedialSchema.safeParse(req.body);
    if (!parsed.success) {
      return fail(res, 400, 'INVALID_REQUEST', 'Parameter tidak valid.');
    }

    try {
      const session = sessionService.markRemediationCompleted(
        parsed.data.session_id,
        parsed.data.concept_id
      );
      return ok(res, { session: sessionService.toSnapshot(session) });
    } catch {
      return fail(res, 404, 'SESSION_NOT_FOUND', 'Sesi tidak ditemukan.');
    }
  });

  app.get('/api/progress/:sessionId', (req, res) => {
    const session = sessionService.getSession(req.params.sessionId);
    if (!session) {
      return fail(res, 404, 'SESSION_NOT_FOUND', 'Sesi tidak ditemukan.');
    }
    return ok(res, progressService.buildProgressSummary(session));
  });

  // Catch invalid JSON bodies cleanly
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if ((err as { type?: string })?.type === 'entity.parse.failed') {
      return fail(res, 400, 'INVALID_JSON', 'Body JSON tidak valid.');
    }
    return fail(res, 500, 'INTERNAL_ERROR', 'Terjadi kesalahan internal pada server.');
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`ingat.ai server listening on http://0.0.0.0:${port}`);
  });
}

// Only start listening when executed directly (allows unit/integration tests to import createApp)
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
