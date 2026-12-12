import { QUESTION_BANK, type ServerQuestion } from '../data/questionBank.ts';
import type {
  AnswerEvidence,
  ConceptAssessmentState,
  PublicQuestion,
} from '../../shared/types.ts';
import { knowledgeGraphService } from './KnowledgeGraphService.ts';

export function toPublicQuestion(q: ServerQuestion, isRetest = false): PublicQuestion {
  const concept = knowledgeGraphService.getConceptById(q.concept_id);
  return {
    question_id: q.question_id,
    concept_id: q.concept_id,
    concept_name: concept?.concept_name ?? q.concept_id,
    question_text: q.question_text,
    answer_type: q.answer_type,
    options: q.options,
    unit_hint: q.unit_hint,
    difficulty: q.difficulty,
    prerequisite_concept_ids: q.prerequisite_concept_ids,
    is_retest: isRetest,
  };
}

export class AssessmentService {
  private questionMap: Map<string, ServerQuestion>;

  constructor() {
    this.questionMap = new Map(QUESTION_BANK.map((q) => [q.question_id, q]));
  }

  public getQuestionById(questionId: string): ServerQuestion | undefined {
    return this.questionMap.get(questionId);
  }

  /**
   * Selects the initial diagnostic question based on student's target topic and perceived difficulty.
   */
  public getInitialQuestion(targetConceptId: string, perceivedDifficulty: string): PublicQuestion {
    const startConceptId =
      perceivedDifficulty === 'Sangat kesulitan di dasar perhitungan'
        ? 'percentage_to_decimal'
        : targetConceptId;

    const candidate =
      QUESTION_BANK.find((q) => q.concept_id === startConceptId && !q.is_retest_pool) ??
      QUESTION_BANK.find((q) => q.concept_id === targetConceptId && !q.is_retest_pool)!;

    return toPublicQuestion(candidate, false);
  }

  /**
   * Adaptive next-question engine:
   * 1. In retest mode: only draws unseen questions for the target retest concept (up to 2 fresh questions).
   * 2. In diagnostic mode:
   *    - If latest answer implicated a prerequisite concept, probe that prerequisite & its parent immediately.
   *    - If a concept has only 1 correct answer (DEVELOPING), ask a verification question to guard against guessing (TC-04).
   *    - Prioritize unresolved foundational concepts along the backward prerequisite path.
   *    - Stop cleanly once sufficient diagnostic evidence is collected (max 7 questions per round).
   */
  public selectNextQuestion(params: {
    targetConceptId: string;
    evidence: AnswerEvidence[];
    conceptStates: Record<string, ConceptAssessmentState>;
    retestMode: boolean;
    retestConceptId: string | null;
    maxQuestionsPerSession?: number;
  }): { nextQuestion: PublicQuestion | null; remainingEstimate: number } {
    const {
      targetConceptId,
      evidence,
      conceptStates,
      retestMode,
      retestConceptId,
      maxQuestionsPerSession = 7,
    } = params;

    const answeredIds = new Set(evidence.map((e) => e.question_id));

    if (retestMode && retestConceptId) {
      const retestEvidenceForConcept = evidence.filter(
        (e) => e.is_retest && e.concept_id === retestConceptId
      );
      // Require 2 retest questions for confident re-evaluation
      if (retestEvidenceForConcept.length >= 2) {
        return { nextQuestion: null, remainingEstimate: 0 };
      }

      const freshRetestQuestions = QUESTION_BANK.filter(
        (q) =>
          q.concept_id === retestConceptId &&
          !answeredIds.has(q.question_id) &&
          q.is_retest_pool
      );
      const fallbackUnseen = QUESTION_BANK.filter(
        (q) => q.concept_id === retestConceptId && !answeredIds.has(q.question_id)
      );
      const pool = freshRetestQuestions.length > 0 ? freshRetestQuestions : fallbackUnseen;

      if (pool.length === 0) {
        return { nextQuestion: null, remainingEstimate: 0 };
      }

      const remaining = Math.max(0, 2 - retestEvidenceForConcept.length - 1);
      return {
        nextQuestion: toPublicQuestion(pool[0], true),
        remainingEstimate: remaining,
      };
    }

    // Diagnostic mode
    const nonRetestAnsweredCount = evidence.filter((e) => !e.is_retest).length;
    if (nonRetestAnsweredCount >= maxQuestionsPerSession) {
      return { nextQuestion: null, remainingEstimate: 0 };
    }

    const latest = evidence[evidence.length - 1];
    const priorityConcepts: string[] = [];

    // 1. If latest answer implicated a specific prerequisite (e.g. percentage_to_decimal or time_period)
    if (latest && !latest.is_correct && latest.implicated_concept_id) {
      priorityConcepts.push(latest.implicated_concept_id);
      const implicatedNode = knowledgeGraphService.getConceptById(latest.implicated_concept_id);
      if (implicatedNode) {
        priorityConcepts.push(...implicatedNode.prerequisite_ids);
      }
    }

    // 2. If latest answer had guessing risk or single-answer DEVELOPING on same concept, verify it!
    if (latest && latest.is_correct) {
      const st = conceptStates[latest.concept_id];
      if (st && st.status === 'DEVELOPING' && st.correct_count === 1) {
        priorityConcepts.push(latest.concept_id);
      }
    }

    // 3. Key core concepts on the Bunga Tunggal path to ensure balanced diagnosis
    const coreCheckpointOrder = [
      targetConceptId,
      'percentage_to_decimal',
      'time_period',
      'basic_multiplication',
      'decimal_numbers',
      'principal',
      'substitution',
      'variables',
    ];
    for (const cid of coreCheckpointOrder) {
      if (!priorityConcepts.includes(cid)) {
        priorityConcepts.push(cid);
      }
    }

    // Find the highest-priority concept that still needs evidence and has unseen non-retest questions
    for (const cid of priorityConcepts) {
      const state = conceptStates[cid];
      const needsMoreEvidence =
        !state ||
        state.status === 'NOT_TESTED' ||
        (state.status === 'DEVELOPING' && state.correct_count + state.incorrect_count < 2) ||
        (state.status === 'LEARNING_GAP' && state.incorrect_count < 2);

      if (!needsMoreEvidence) continue;

      const candidate = QUESTION_BANK.find(
        (q) => q.concept_id === cid && !q.is_retest_pool && !answeredIds.has(q.question_id)
      );
      if (candidate) {
        const remainingEstimate = Math.max(0, Math.min(maxQuestionsPerSession - nonRetestAnsweredCount - 1, 4));
        return {
          nextQuestion: toPublicQuestion(candidate, false),
          remainingEstimate,
        };
      }
    }

    return { nextQuestion: null, remainingEstimate: 0 };
  }
}

export const assessmentService = new AssessmentService();
