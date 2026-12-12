import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { z } from 'zod';
import type {
  ChatMessage,
  ConceptAssessmentState,
  ConceptNode,
  RemedialContent,
  SessionSnapshot,
  StructuredDiagnosisAIOutput,
} from '../../shared/types.ts';
import { knowledgeGraphService } from './KnowledgeGraphService.ts';

export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

export class GeminiUnavailableError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(message: string, code = 'GEMINI_UNAVAILABLE', statusCode = 503) {
    super(message);
    this.name = 'GeminiUnavailableError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class GeminiInvalidOutputError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(message: string) {
    super(message);
    this.name = 'GeminiInvalidOutputError';
    this.code = 'GEMINI_INVALID_OUTPUT';
    this.statusCode = 502;
  }
}

const StructuredDiagnosisSchema = z.object({
  diagnosis: z.object({
    concept_id: z.string().min(1),
    status: z.enum(['mastered', 'developing', 'learning_gap', 'insufficient_evidence']),
    confidence: z.enum(['low', 'medium', 'high']),
    reason: z.string().min(1),
    evidence_ids: z.array(z.string()),
  }),
  misconceptions: z.array(
    z.object({
      description: z.string().min(1),
      explanation: z.string().min(1),
    })
  ),
  recommended_actions: z.array(
    z.object({
      concept_id: z.string().min(1),
      action: z.enum(['review', 'practice', 'retest', 'advance']),
      reason: z.string().min(1),
    })
  ),
  student_feedback: z.string().min(1),
  follow_up_question: z.string().optional(),
});

const RemedialSchema = z.object({
  concept_explanation: z.string().min(10),
  why_it_matters: z.string().min(10),
  everyday_analogy: z.string().min(10),
  worked_example: z.object({
    problem: z.string().min(5),
    step_by_step_solution: z.array(z.string().min(2)).min(2),
    final_answer: z.string().min(1),
  }),
  practice_questions: z
    .array(
      z.object({
        practice_id: z.string().min(1),
        question_text: z.string().min(5),
        options: z.array(z.string().min(1)).length(4),
        correct_option: z.string().min(1),
        feedback_correct: z.string().min(3),
        feedback_incorrect: z.string().min(3),
      })
    )
    .min(2),
});

export interface GenAIClientLike {
  models: {
    generateContent(params: unknown): Promise<{ text?: string }>;
  };
}

export class GeminiService {
  private overrideClient: GenAIClientLike | null = null;

  public setClientForTesting(client: GenAIClientLike | null): void {
    this.overrideClient = client;
  }

  private getClient(): GenAIClientLike {
    if (this.overrideClient) {
      return this.overrideClient;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      throw new GeminiUnavailableError(
        'Layanan AI Gemini belum dikonfigurasi pada server (GEMINI_API_KEY belum tersedia di Settings > Secrets).',
        'GEMINI_KEY_MISSING',
        503
      );
    }

    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  private async callWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (err: unknown) {
        lastError = err;
        if (err instanceof GeminiUnavailableError || err instanceof GeminiInvalidOutputError) {
          throw err;
        }
        const status = (err as { status?: number })?.status;
        const message = (err as { message?: string })?.message ?? '';
        const isTransient = status === 429 || status === 503 || /timeout|network|ECONNRESET/i.test(message);
        if (!isTransient || attempt === maxRetries) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 400 * Math.pow(2, attempt)));
      }
    }

    const errMsg = (lastError as { message?: string })?.message ?? 'Kesalahan tidak diketahui';
    const status = (lastError as { status?: number })?.status;

    if (status === 403 || status === 400 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(errMsg)) {
      throw new GeminiUnavailableError(
        'API key Gemini tidak valid atau tidak memiliki izin. Periksa Settings > Secrets.',
        'GEMINI_AUTH_ERROR',
        503
      );
    }
    if (status === 429 || /RESOURCE_EXHAUSTED/i.test(errMsg)) {
      throw new GeminiUnavailableError(
        'Batas kuota Gemini API sementara tercapai. Silakan coba beberapa saat lagi.',
        'GEMINI_RATE_LIMITED',
        429
      );
    }

    throw new GeminiUnavailableError(
      'Layanan AI Gemini sedang tidak dapat dijangkau. Hasil diagnosis deterministik tetap aman digunakan.',
      'GEMINI_UNAVAILABLE',
      503
    );
  }

  private parseJsonSafely(rawText: string | undefined): unknown {
    if (!rawText || !rawText.trim()) {
      throw new GeminiInvalidOutputError('Respons AI kosong dan tidak dapat diproses.');
    }
    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      throw new GeminiInvalidOutputError('Format JSON dari layanan AI tidak valid.');
    }
  }

  private sanitizeStructuredDiagnosis(
    parsed: z.infer<typeof StructuredDiagnosisSchema>,
    validEvidenceIds: Set<string>,
    fallbackConceptId: string
  ): StructuredDiagnosisAIOutput {
    const safeConceptId = knowledgeGraphService.hasConcept(parsed.diagnosis.concept_id)
      ? parsed.diagnosis.concept_id
      : fallbackConceptId;

    const safeActions = parsed.recommended_actions
      .filter((a) => knowledgeGraphService.hasConcept(a.concept_id))
      .slice(0, 4);

    if (safeActions.length === 0) {
      safeActions.push({
        concept_id: safeConceptId,
        action: parsed.diagnosis.status === 'mastered' ? 'advance' : 'review',
        reason: 'Rekomendasi diselaraskan dengan konsep valid pada peta prasyarat.',
      });
    }

    const filteredEvidence = parsed.diagnosis.evidence_ids.filter((id) => validEvidenceIds.has(id));

    return {
      diagnosis: {
        concept_id: safeConceptId,
        status: parsed.diagnosis.status,
        confidence: parsed.diagnosis.confidence,
        reason: parsed.diagnosis.reason,
        evidence_ids: filteredEvidence,
      },
      misconceptions: parsed.misconceptions.slice(0, 3),
      recommended_actions: safeActions,
      student_feedback: parsed.student_feedback,
      follow_up_question: parsed.follow_up_question,
    };
  }

  public async runTutorConversation(params: {
    session: SessionSnapshot;
    studentMessage: string;
    focusConceptId: string;
  }): Promise<StructuredDiagnosisAIOutput> {
    const { session, studentMessage, focusConceptId } = params;
    const client = this.getClient();

    const validConcepts = knowledgeGraphService
      .getConcepts()
      .map((c) => `${c.concept_id} (${c.concept_name})`)
      .join('; ');

    const evidenceSummary = session.evidence
      .slice(-10)
      .map(
        (e) =>
          `[${e.evidence_id}] concept=${e.concept_id}, question=${e.question_id}, answer="${e.submitted_answer}", correct=${e.is_correct}, error_type=${e.error_classification}, tag=${e.misconception_tag ?? 'none'}`
      )
      .join('\n');

    const recentChat = session.conversation
      .slice(-6)
      .map((m: ChatMessage) => `${m.role === 'assistant' ? 'Tutor' : 'Siswa'}: ${m.content}`)
      .join('\n');

    const systemInstruction = `Kamu adalah Tutor Diagnostik ingat.ai berbahasa Indonesia untuk siswa SMA/SMK.
Tugasmu adalah MENGGALI cara berpikir siswa dengan ramah, sabar, tanpa menghakimi, dan tidak langsung menyimpulkan penguasaan tanpa bukti.
Aturan ketat:
1. Gunakan Bahasa Indonesia yang natural, sopan, dan mudah dipahami remaja SMA/SMK.
2. JANGAN mengarang concept_id baru. Gunakan HANYA concept_id dari daftar ini: ${validConcepts}.
3. JANGAN mengklaim siswa sudah MASTERED jika bukti masih sedikit atau ada kesalahan yang belum terjelaskan.
4. Jika siswa membuat kesalahan seperti mengubah 5% menjadi 0,5, tuntun langkah demi langkah (misalnya: "Jika 100% adalah 1, berapa nilai 5%?").
5. Hanya referensikan evidence_id yang benar-benar ada di catatan bukti.
6. Kembalikan output JSON sesuai skema.`;

    const prompt = `Fokus konsep saat ini: ${focusConceptId}
Setup siswa: ${session.setup.education_level} ${session.setup.grade}, Topik: ${session.setup.topic_id}

Bukti Asesmen Objektif:
${evidenceSummary || '(Belum ada jawaban soal)'}

Riwayat Percakapan Sebelumnya:
${recentChat || '(Baru dimulai)'}

Pesan Terbaru Siswa:
"${studentMessage}"

Berikan respons tutor dalam student_feedback dan follow_up_question (jika perlu menggali lebih dalam), serta analisis terstruktur mengenai dugaan miskonsepsi dan langkah berikutnya.`;

    const raw = await this.callWithRetry(async () => {
      const response = await client.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnosis: {
                type: Type.OBJECT,
                properties: {
                  concept_id: { type: Type.STRING },
                  status: { type: Type.STRING },
                  confidence: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  evidence_ids: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['concept_id', 'status', 'confidence', 'reason', 'evidence_ids'],
              },
              misconceptions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    description: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['description', 'explanation'],
                },
              },
              recommended_actions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    concept_id: { type: Type.STRING },
                    action: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: ['concept_id', 'action', 'reason'],
                },
              },
              student_feedback: { type: Type.STRING },
              follow_up_question: { type: Type.STRING },
            },
            required: ['diagnosis', 'misconceptions', 'recommended_actions', 'student_feedback'],
          },
        },
      });
      return response.text;
    });

    const parsedJson = this.parseJsonSafely(raw);
    const validated = StructuredDiagnosisSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new GeminiInvalidOutputError('Struktur JSON diagnosis AI tidak sesuai skema yang dibutuhkan.');
    }

    const validEvidenceIds = new Set(session.evidence.map((e) => e.evidence_id));
    return this.sanitizeStructuredDiagnosis(validated.data, validEvidenceIds, focusConceptId);
  }

  public async generateDiagnosisSummary(
    session: SessionSnapshot,
    conceptStates: Record<string, ConceptAssessmentState>,
    focusConceptId: string
  ): Promise<StructuredDiagnosisAIOutput> {
    const client = this.getClient();

    const stateLines = Object.values(conceptStates)
      .filter((s) => s.status !== 'NOT_TESTED')
      .map(
        (s) =>
          `- ${s.concept_id}: status=${s.status}, confidence=${s.confidence}, benar=${s.correct_count}, salah=${s.incorrect_count}, error_dominan=${s.dominant_error_type}, catatan="${s.explanation}"`
      )
      .join('\n');

    const evidenceLines = session.evidence
      .map(
        (e) =>
          `[${e.evidence_id}] ${e.question_id} (${e.concept_id}): jawab="${e.submitted_answer}", benar=${e.is_correct}, tipe=${e.error_classification}`
      )
      .join('\n');

    const systemInstruction = `Kamu adalah analis diagnostik pendidikan ingat.ai.
Ringkas bukti asesmen siswa dalam Bahasa Indonesia secara jujur, empatik, dan berbasis bukti.
JANGAN mengarang gap belajar jika siswa sudah benar semua. JANGAN mengklaim kepastian tinggi jika confidence rendah.
Gunakan HANYA concept_id dan evidence_id yang ada di data.`;

    const prompt = `Fokus konsep utama/gap terdalam: ${focusConceptId}

Status Deterministik per Konsep:
${stateLines || '(Belum ada data)'}

Daftar Bukti Jawaban:
${evidenceLines || '(Kosong)'}

Susun ringkasan diagnosis terstruktur (JSON) untuk siswa.`;

    const raw = await this.callWithRetry(async () => {
      const response = await client.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnosis: {
                type: Type.OBJECT,
                properties: {
                  concept_id: { type: Type.STRING },
                  status: { type: Type.STRING },
                  confidence: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  evidence_ids: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['concept_id', 'status', 'confidence', 'reason', 'evidence_ids'],
              },
              misconceptions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    description: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['description', 'explanation'],
                },
              },
              recommended_actions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    concept_id: { type: Type.STRING },
                    action: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: ['concept_id', 'action', 'reason'],
                },
              },
              student_feedback: { type: Type.STRING },
            },
            required: ['diagnosis', 'misconceptions', 'recommended_actions', 'student_feedback'],
          },
        },
      });
      return response.text;
    });

    const parsedJson = this.parseJsonSafely(raw);
    const validated = StructuredDiagnosisSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new GeminiInvalidOutputError('Ringkasan diagnosis AI tidak valid.');
    }

    const validEvidenceIds = new Set(session.evidence.map((e) => e.evidence_id));
    return this.sanitizeStructuredDiagnosis(validated.data, validEvidenceIds, focusConceptId);
  }

  public async generateRemedialLesson(params: {
    concept: ConceptNode;
    state: ConceptAssessmentState | undefined;
    nextConcept: { concept_id: string | null; concept_name: string; reason: string };
  }): Promise<RemedialContent> {
    const { concept, state, nextConcept } = params;
    const client = this.getClient();

    const systemInstruction = `Kamu adalah guru Matematika SMA/SMK Kurikulum Merdeka di platform ingat.ai.
Buat materi pembelajaran remedial yang singkat, jernih, ramah remaja, tanpa merendahkan siswa, serta akurat secara matematis dalam Bahasa Indonesia.
Setiap soal latihan harus memiliki tepat 4 pilihan jawaban, dan correct_option HARUS sama persis dengan salah satu string di array options.`;

    const prompt = `Konsep yang perlu diperkuat: ${concept.concept_name} (${concept.concept_id})
Deskripsi konsep: ${concept.description}
Tujuan belajar: ${concept.learning_objectives.join('; ')}
Bukti kesulitan siswa sebelumnya: ${state?.explanation ?? 'Siswa ingin memperkuat pemahaman prasyarat ini.'}
Miskonsepsi terdeteksi: ${state?.misconception_tags.join(', ') || 'Belum spesifik'}

Hasilkan JSON berisi:
- concept_explanation (penjelasan inti konsep yang mudah dipahami)
- why_it_matters (mengapa konsep ini penting untuk menghitung Bunga Tunggal)
- everyday_analogy (analogi sehari-hari yang dekat dengan kehidupan pelajar Indonesia)
- worked_example (1 contoh soal kontekstual dengan langkah penyelesaian urut dan jawaban akhir)
- practice_questions (2 soal latihan baru untuk memastikan pemahaman, masing-masing 4 pilihan)`;

    const raw = await this.callWithRetry(async () => {
      const response = await client.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              concept_explanation: { type: Type.STRING },
              why_it_matters: { type: Type.STRING },
              everyday_analogy: { type: Type.STRING },
              worked_example: {
                type: Type.OBJECT,
                properties: {
                  problem: { type: Type.STRING },
                  step_by_step_solution: { type: Type.ARRAY, items: { type: Type.STRING } },
                  final_answer: { type: Type.STRING },
                },
                required: ['problem', 'step_by_step_solution', 'final_answer'],
              },
              practice_questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    practice_id: { type: Type.STRING },
                    question_text: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correct_option: { type: Type.STRING },
                    feedback_correct: { type: Type.STRING },
                    feedback_incorrect: { type: Type.STRING },
                  },
                  required: [
                    'practice_id',
                    'question_text',
                    'options',
                    'correct_option',
                    'feedback_correct',
                    'feedback_incorrect',
                  ],
                },
              },
            },
            required: [
              'concept_explanation',
              'why_it_matters',
              'everyday_analogy',
              'worked_example',
              'practice_questions',
            ],
          },
        },
      });
      return response.text;
    });

    const parsedJson = this.parseJsonSafely(raw);
    const validated = RemedialSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new GeminiInvalidOutputError('Materi remedial dari AI tidak sesuai skema JSON.');
    }

    const normalizedPractice = validated.data.practice_questions.map((pq, idx) => ({
      ...pq,
      practice_id: pq.practice_id || `PRAC_${concept.concept_id}_${idx + 1}`,
      correct_option: pq.options.includes(pq.correct_option) ? pq.correct_option : pq.options[0],
    }));

    return {
      remedial_id: `REM_AI_${concept.concept_id}`,
      concept_id: concept.concept_id,
      concept_name: concept.concept_name,
      source: 'gemini',
      concept_explanation: validated.data.concept_explanation,
      why_it_matters: validated.data.why_it_matters,
      everyday_analogy: validated.data.everyday_analogy,
      worked_example: validated.data.worked_example,
      practice_questions: normalizedPractice,
      recommended_next_concept: nextConcept,
    };
  }
}

export const geminiService = new GeminiService();
