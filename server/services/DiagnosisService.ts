import crypto from 'node:crypto';
import type {
  AnswerEvidence,
  ConceptAssessmentState,
  ConceptStatus,
  ConfidenceLevel,
  ErrorClassification,
} from '../../shared/types.ts';
import type { ServerQuestion } from '../data/questionBank.ts';
import { knowledgeGraphService } from './KnowledgeGraphService.ts';

/**
 * Normalizes student input for objective comparison while supporting
 * both Indonesian formatting ("0,05", "Rp 200.000", "2.000.000") and
 * standard decimal notation ("0.05", "200000").
 */
export function normalizeObjectiveAnswer(rawInput: string, answerType: 'multiple_choice' | 'numerical'): string {
  const trimmed = rawInput.trim();
  if (answerType === 'multiple_choice') {
    return trimmed;
  }

  // Remove currency prefixes and whitespace
  let cleaned = trimmed.replace(/^rp\.?\s*/i, '').replace(/\s+/g, '');

  // Handle combined thousands (.) and decimal (,) e.g., 2.000.000,5
  if (cleaned.includes('.') && cleaned.includes(',')) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    // Single comma used as Indonesian decimal separator (e.g., 0,05 or 2,5)
    cleaned = cleaned.replace(/,/g, '.');
  } else if ((cleaned.match(/\./g) || []).length > 1) {
    // Multiple dots used as Indonesian thousands separator (e.g., 2.000.000)
    cleaned = cleaned.replace(/\./g, '');
  } else if (cleaned.includes('.')) {
    // Single dot: e.g., 200.000 (thousands) vs 0.05 (decimal)
    const parts = cleaned.split('.');
    if (parts.length === 2 && parts[0] !== '0' && parts[1].length === 3 && /^\d+$/.test(parts[0]) && /^\d{3}$/.test(parts[1])) {
      cleaned = parts[0] + parts[1];
    }
  }

  return cleaned;
}

export class DiagnosisService {
  public evaluateAnswer(
    question: ServerQuestion,
    submittedRaw: string,
    responseTimeMs?: number,
    isRetest = false
  ): AnswerEvidence {
    const normalizedSubmitted = normalizeObjectiveAnswer(submittedRaw, question.answer_type);
    const normalizedExpected = normalizeObjectiveAnswer(question.correct_answer, question.answer_type);

    let isCorrect = false;
    if (question.answer_type === 'multiple_choice') {
      isCorrect = normalizedSubmitted.toLowerCase() === normalizedExpected.toLowerCase();
    } else {
      const subNum = Number(normalizedSubmitted);
      const expNum = Number(normalizedExpected);
      if (Number.isFinite(subNum) && Number.isFinite(expNum)) {
        const tolerance = question.numeric_tolerance ?? 0.0001;
        isCorrect = Math.abs(subNum - expNum) <= tolerance;
      } else {
        isCorrect = normalizedSubmitted.toLowerCase() === normalizedExpected.toLowerCase();
      }
    }

    let errorClassification: ErrorClassification = 'none';
    let misconceptionTag: string | undefined;
    let implicatedConceptId: string | undefined;

    if (isCorrect) {
      // Flag potential guessing when answered unusually fast on multi-step or MC items
      if (typeof responseTimeMs === 'number' && responseTimeMs > 0 && responseTimeMs < 1800) {
        errorClassification = 'guessing_risk';
      }
    } else {
      // Check structured distractor rules first
      const matchedRule = question.distractor_rules.find((rule) =>
        rule.match_values.some((v) => {
          if (question.answer_type === 'numerical') {
            const a = Number(normalizedSubmitted);
            const b = Number(normalizeObjectiveAnswer(v, 'numerical'));
            return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 0.0001;
          }
          return normalizedSubmitted.toLowerCase() === v.toLowerCase();
        })
      );

      if (matchedRule) {
        errorClassification = matchedRule.error_classification;
        misconceptionTag = matchedRule.misconception_tag;
        implicatedConceptId = matchedRule.implicated_concept_id;
      } else if (question.answer_type === 'numerical') {
        const subNum = Number(normalizedSubmitted);
        const expNum = Number(normalizedExpected);

        if (Number.isFinite(subNum) && Number.isFinite(expNum) && expNum !== 0) {
          const ratio = subNum / expNum;
          // 10x scale error strongly indicates decimal/percentage place-value issue
          if (Math.abs(ratio - 10) < 0.01 || Math.abs(ratio - 0.1) < 0.001) {
            errorClassification = 'conceptual_misunderstanding';
            misconceptionTag = 'percent_to_decimal_place_value';
            implicatedConceptId =
              question.concept_id === 'simple_interest_calc' || question.concept_id === 'interest_rate'
                ? 'percentage_to_decimal'
                : question.concept_id;
          } else if (
            question.concept_id === 'basic_multiplication' ||
            question.concept_id === 'basic_addition_subtraction' ||
            question.concept_id === 'basic_division'
          ) {
            errorClassification = 'calculation_mistake';
            misconceptionTag = 'arithmetic_slip';
            implicatedConceptId = question.concept_id;
          } else if (Math.abs(ratio - 1) <= 0.25) {
            // Same scale / order of magnitude, close numerical value -> arithmetic slip, NOT conceptual gap!
            errorClassification = 'calculation_mistake';
            misconceptionTag = 'arithmetic_slip';
            implicatedConceptId = 'basic_multiplication';
          } else {
            errorClassification = 'incomplete_understanding';
            implicatedConceptId = question.concept_id;
          }
        } else {
          errorClassification = 'incomplete_understanding';
          implicatedConceptId = question.concept_id;
        }
      } else {
        errorClassification = 'conceptual_misunderstanding';
        misconceptionTag = question.misconception_tags[0];
        implicatedConceptId = question.concept_id;
      }
    }

    return {
      evidence_id: `EV_${crypto.randomUUID().slice(0, 8)}`,
      question_id: question.question_id,
      concept_id: question.concept_id,
      submitted_answer: submittedRaw.trim(),
      is_correct: isCorrect,
      error_classification: errorClassification,
      misconception_tag: misconceptionTag,
      implicated_concept_id: implicatedConceptId,
      response_time_ms: responseTimeMs,
      is_retest: isRetest,
      explanation: question.explanation,
      timestamp: new Date().toISOString(),
    };
  }

  public computeAllConceptStates(
    evidenceList: AnswerEvidence[],
    targetConceptId: string
  ): Record<string, ConceptAssessmentState> {
    const concepts = knowledgeGraphService.getConcepts();
    const states: Record<string, ConceptAssessmentState> = {};

    for (const concept of concepts) {
      const directEvidence = evidenceList.filter((e) => e.concept_id === concept.concept_id);
      const implicatedEvidence = evidenceList.filter(
        (e) =>
          !e.is_correct &&
          e.implicated_concept_id === concept.concept_id &&
          e.concept_id !== concept.concept_id
      );

      const correctCount = directEvidence.filter((e) => e.is_correct).length;
      const incorrectCount = directEvidence.filter((e) => !e.is_correct).length;
      const retestCorrect = directEvidence.filter((e) => e.is_retest && e.is_correct).length;
      const retestIncorrect = directEvidence.filter((e) => e.is_retest && !e.is_correct).length;
      const verifiedCorrectCount = directEvidence.filter(
        (e) => e.is_correct && e.error_classification !== 'guessing_risk'
      ).length;

      const allRelatedEvidence = [...directEvidence, ...implicatedEvidence];
      const misconceptionTags = Array.from(
        new Set(
          allRelatedEvidence
            .map((e) => e.misconception_tag)
            .filter((t): t is string => Boolean(t))
        )
      );

      const conceptualErrors = allRelatedEvidence.filter(
        (e) => !e.is_correct && e.error_classification === 'conceptual_misunderstanding'
      ).length;
      const calcErrors = allRelatedEvidence.filter(
        (e) => !e.is_correct && e.error_classification === 'calculation_mistake'
      ).length;
      const misreadErrors = allRelatedEvidence.filter(
        (e) => !e.is_correct && e.error_classification === 'misreading_question'
      ).length;

      let status: ConceptStatus = 'NOT_TESTED';
      let confidence: ConfidenceLevel = 'low';
      let confidenceNote = 'Belum ada bukti jawaban untuk konsep ini.';
      let dominantErrorType: ErrorClassification = 'insufficient_evidence';
      let explanation = 'Konsep ini belum diuji secara langsung pada sesi ini.';
      let recommendedAction = 'Kerjakan soal diagnostik untuk mengumpulkan bukti pemahaman.';

      const totalSignals = directEvidence.length + implicatedEvidence.length;

      if (totalSignals === 0) {
        status = 'NOT_TESTED';
      } else if (retestCorrect >= 2 && retestIncorrect === 0) {
        // Post-remedial retest resolved earlier gaps!
        status = 'MASTERED';
        confidence = retestCorrect >= 2 && directEvidence.length >= 3 ? 'high' : 'medium';
        dominantErrorType = 'none';
        confidenceNote = `Dikuasai setelah remedial (${retestCorrect} jawaban retest benar berturut-turut).`;
        explanation = `Pemahaman pada "${concept.concept_name}" meningkat signifikan berdasarkan ${retestCorrect} bukti soal retest yang benar.`;
        recommendedAction = 'Lanjutkan ke konsep berikutnya pada jalur belajar.';
      } else if (retestCorrect >= 1 && retestIncorrect === 0 && incorrectCount > 0) {
        status = 'DEVELOPING';
        confidence = 'low';
        dominantErrorType = 'incomplete_understanding';
        confidenceNote = 'Baru 1 bukti benar pasca-remedial; selesaikan 1 soal verifikasi lagi.';
        explanation = `Menunjukkan kemajuan pada "${concept.concept_name}", namun masih perlu 1 bukti konsistensi tambahan.`;
        recommendedAction = 'Selesaikan 1 soal retest tambahan untuk memastikan penguasaan.';
      } else if (
        // Strong evidence of learning gap: repeated conceptual errors or repeated direct failures
        (conceptualErrors >= 2 && retestCorrect < 2) ||
        (incorrectCount >= 2 && correctCount <= 1 && retestCorrect < 2) ||
        (incorrectCount >= 1 && implicatedEvidence.length >= 1 && correctCount === 0)
      ) {
        status = 'LEARNING_GAP';
        confidence = conceptualErrors >= 2 || incorrectCount >= 2 ? 'medium' : 'low';
        if (conceptualErrors >= 3 || (incorrectCount >= 2 && implicatedEvidence.length >= 1)) {
          confidence = 'high';
        }
        dominantErrorType =
          conceptualErrors > 0 ? 'conceptual_misunderstanding' : 'incomplete_understanding';
        confidenceNote = `Didukung ${incorrectCount + implicatedEvidence.length} bukti kesalahan konseptual yang konsisten.`;
        explanation = buildGapExplanation(concept.concept_name, misconceptionTags, directEvidence, implicatedEvidence);
        recommendedAction = 'Pelajari materi remedial konsep ini lalu kerjakan uji ulang (retest).';
      } else if (verifiedCorrectCount >= 2 && incorrectCount === 0 && implicatedEvidence.length === 0) {
        status = 'MASTERED';
        confidence = verifiedCorrectCount >= 3 ? 'high' : 'medium';
        dominantErrorType = 'none';
        confidenceNote = `Didukung ${verifiedCorrectCount} bukti jawaban benar tanpa indikasi miskonsepsi.`;
        explanation = `Siswa konsisten menjawab benar pada "${concept.concept_name}" (${verifiedCorrectCount} bukti terverifikasi).`;
        recommendedAction = 'Konsep sudah dikuasai; tidak perlu mengulang materi ini.';
      } else {
        // Developing / Mixed / Single-evidence / Guessing-risk / Isolated calculation slip
        status = 'DEVELOPING';
        confidence = 'low';

        if (correctCount === 1 && incorrectCount === 0) {
          const hadGuessRisk = directEvidence.some((e) => e.error_classification === 'guessing_risk');
          dominantErrorType = hadGuessRisk ? 'guessing_risk' : 'insufficient_evidence';
          confidenceNote = hadGuessRisk
            ? 'Dijawab sangat cepat (<1,8 detik); berisiko tebakan dan perlu soal verifikasi tambahan.'
            : 'Baru 1 bukti jawaban benar; satu jawaban saja belum cukup untuk menyimpulkan penguasaan penuh.';
          explanation = `Baru ada 1 jawaban benar pada "${concept.concept_name}". Diperlukan minimal 1 verifikasi lagi.`;
          recommendedAction = 'Jawab 1 soal verifikasi tambahan untuk mengonfirmasi penguasaan.';
        } else if (calcErrors > 0 && conceptualErrors === 0) {
          dominantErrorType = 'calculation_mistake';
          confidenceNote = 'Terdeteksi kekeliruan hitung aritmetika, bukan miskonsepsi konsep utama.';
          explanation = `Pemahaman konsep "${concept.concept_name}" cenderung tepat, namun terdapat selip perhitungan angka.`;
          recommendedAction = 'Latih ketelitian perhitungan angka dan periksa ulang hasil kali/bagi.';
        } else if (misreadErrors > 0 && conceptualErrors === 0) {
          dominantErrorType = 'misreading_question';
          confidenceNote = 'Indikasi kurang teliti membaca syarat soal (misal durasi waktu atau yang ditanyakan).';
          explanation = `Kekeliruan pada "${concept.concept_name}" kemungkinan berasal dari salah membaca informasi soal.`;
          recommendedAction = 'Biasakan menandai data diketahui & ditanya sebelum menghitung.';
        } else {
          dominantErrorType = 'incomplete_understanding';
          confidenceNote = `Bukti masih beragam (${correctCount} benar, ${incorrectCount} salah).`;
          explanation = `Pemahaman pada "${concept.concept_name}" belum konsisten (${correctCount} benar, ${incorrectCount} salah).`;
          recommendedAction = 'Diskusikan langkah berpikirmu dengan Tutor AI atau selesaikan soal lanjutan.';
        }
      }

      states[concept.concept_id] = {
        concept_id: concept.concept_id,
        status,
        confidence,
        confidence_note: confidenceNote,
        correct_count: correctCount,
        incorrect_count: incorrectCount,
        retest_correct_count: retestCorrect,
        retest_incorrect_count: retestIncorrect,
        evidence: allRelatedEvidence,
        dominant_error_type: dominantErrorType,
        misconception_tags: misconceptionTags,
        explanation,
        recommended_action: recommendedAction,
      };
    }

    // Ensure target concept note reflects prerequisite gaps if target wasn't mastered
    const targetState = states[targetConceptId];
    if (targetState && targetState.status === 'LEARNING_GAP') {
      const earliestGapId = knowledgeGraphService.getEarliestUnresolvedConcept(states, targetConceptId);
      if (earliestGapId && earliestGapId !== targetConceptId) {
        const earliestName = knowledgeGraphService.getConceptById(earliestGapId)?.concept_name ?? earliestGapId;
        targetState.recommended_action = `Mulai perbaikan dari konsep prasyarat "${earliestName}" terlebih dahulu.`;
      }
    }

    return states;
  }
}

function buildGapExplanation(
  conceptName: string,
  tags: string[],
  direct: AnswerEvidence[],
  implicated: AnswerEvidence[]
): string {
  if (tags.includes('percent_to_decimal_place_value')) {
    return `Terdeteksi pola miskonsepsi pada "${conceptName}": persen seperti 5% atau 8% sering diubah menjadi 0,5 atau 0,8 (dibagi 10, seharusnya dibagi 100 menjadi 0,05 atau 0,08).`;
  }
  if (tags.includes('time_unit_mismatch')) {
    return `Terdeteksi kesulitan pada "${conceptName}": satuan waktu bulan belum dikonversi ke satuan tahun (dibagi 12) agar selaras dengan suku bunga tahunan.`;
  }
  if (tags.includes('arithmetic_slip') || tags.includes('decimal_multiplication_shift')) {
    return `Terdeteksi kendala berulang pada "${conceptName}" saat melakukan operasi perkalian bilangan besar atau penempatan koma desimal.`;
  }
  return `Terdapat ${direct.filter((e) => !e.is_correct).length} jawaban keliru langsung dan ${implicated.length} indikasi prasyarat terkait pada "${conceptName}".`;
}

export const diagnosisService = new DiagnosisService();
