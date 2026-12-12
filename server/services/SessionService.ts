import crypto from 'node:crypto';
import type {
  AnswerEvidence,
  ChatMessage,
  ConceptAssessmentState,
  PublicQuestion,
  SessionSnapshot,
  StructuredDiagnosisAIOutput,
  StudentSetupInput,
} from '../../shared/types.ts';
import { assessmentService } from './AssessmentService.ts';
import { diagnosisService } from './DiagnosisService.ts';
import { knowledgeGraphService } from './KnowledgeGraphService.ts';

export interface ServerSessionRecord extends SessionSnapshot {
  target_concept_id: string;
  recent_activities: Array<{
    id: string;
    type: 'answer' | 'diagnosis' | 'remediation' | 'retest' | 'conversation';
    description: string;
    timestamp: string;
  }>;
}

export class SessionService {
  private sessions = new Map<string, ServerSessionRecord>();

  public createSession(setup: StudentSetupInput): ServerSessionRecord {
    const topic = knowledgeGraphService.getTopicById(setup.topic_id);
    const targetConceptId = topic?.target_concept_id ?? 'simple_interest_calc';
    const now = new Date().toISOString();
    const sessionId = `SES_${crypto.randomUUID().slice(0, 12)}`;

    const initialStates = diagnosisService.computeAllConceptStates([], targetConceptId);

    const record: ServerSessionRecord = {
      session_id: sessionId,
      setup,
      target_concept_id: targetConceptId,
      status: 'setup',
      created_at: now,
      updated_at: now,
      current_question: null,
      question_queue_remaining: 0,
      retest_mode: false,
      retest_concept_id: null,
      evidence: [],
      concept_states: initialStates,
      remediated_concept_ids: [],
      conversation: [],
      ai_diagnosis_summary: null,
      recent_activities: [],
    };

    this.sessions.set(sessionId, record);
    return record;
  }

  public getSession(sessionId: string): ServerSessionRecord | undefined {
    return this.sessions.get(sessionId);
  }

  public startAssessment(sessionId: string): ServerSessionRecord {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error('SESSION_NOT_FOUND');
    }

    const firstQuestion = assessmentService.getInitialQuestion(
      session.target_concept_id,
      session.setup.perceived_difficulty
    );

    session.status = 'in_progress';
    session.retest_mode = false;
    session.retest_concept_id = null;
    session.current_question = firstQuestion;
    session.question_queue_remaining = 5;
    session.updated_at = new Date().toISOString();
    session.recent_activities.unshift({
      id: `ACT_${crypto.randomUUID().slice(0, 8)}`,
      type: 'answer',
      description: `Memulai asesmen diagnostik pada topik ${session.setup.topic_id}.`,
      timestamp: session.updated_at,
    });

    return session;
  }

  public submitAnswer(params: {
    sessionId: string;
    questionId: string;
    submittedAnswer: string;
    responseTimeMs?: number;
  }): {
    session: ServerSessionRecord;
    evidence: AnswerEvidence;
    nextQuestion: PublicQuestion | null;
    completed: boolean;
  } {
    const { sessionId, questionId, submittedAnswer, responseTimeMs } = params;
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error('SESSION_NOT_FOUND');
    }

    const question = assessmentService.getQuestionById(questionId);
    if (!question) {
      throw new Error('QUESTION_NOT_FOUND');
    }

    const evidence = diagnosisService.evaluateAnswer(
      question,
      submittedAnswer,
      responseTimeMs,
      session.retest_mode
    );

    session.evidence.push(evidence);
    session.concept_states = diagnosisService.computeAllConceptStates(
      session.evidence,
      session.target_concept_id
    );

    const { nextQuestion, remainingEstimate } = assessmentService.selectNextQuestion({
      targetConceptId: session.target_concept_id,
      evidence: session.evidence,
      conceptStates: session.concept_states,
      retestMode: session.retest_mode,
      retestConceptId: session.retest_concept_id,
    });

    const now = new Date().toISOString();
    session.current_question = nextQuestion;
    session.question_queue_remaining = remainingEstimate;
    session.updated_at = now;

    const conceptName =
      knowledgeGraphService.getConceptById(question.concept_id)?.short_label ?? question.concept_id;

    session.recent_activities.unshift({
      id: `ACT_${crypto.randomUUID().slice(0, 8)}`,
      type: session.retest_mode ? 'retest' : 'answer',
      description: `${session.retest_mode ? '[Retest] ' : ''}Menjawab soal ${conceptName} (${evidence.is_correct ? 'Benar' : 'Perlu ditinjau'}).`,
      timestamp: now,
    });

    const completed = nextQuestion === null;
    if (completed) {
      session.status = 'completed';
      session.retest_mode = false;
      session.retest_concept_id = null;
    }

    return { session, evidence, nextQuestion, completed };
  }

  public startRetest(sessionId: string, conceptId: string): ServerSessionRecord {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error('SESSION_NOT_FOUND');
    }
    if (!knowledgeGraphService.hasConcept(conceptId)) {
      throw new Error('CONCEPT_NOT_FOUND');
    }

    session.retest_mode = true;
    session.retest_concept_id = conceptId;

    const { nextQuestion, remainingEstimate } = assessmentService.selectNextQuestion({
      targetConceptId: session.target_concept_id,
      evidence: session.evidence,
      conceptStates: session.concept_states,
      retestMode: true,
      retestConceptId: conceptId,
    });

    if (!nextQuestion) {
      // Allow a fresh retest round if earlier retest questions were already exhausted
      const nonRetestOrOther = session.evidence.filter(
        (e) => !(e.is_retest && e.concept_id === conceptId)
      );
      session.evidence = nonRetestOrOther;
      const retrySelection = assessmentService.selectNextQuestion({
        targetConceptId: session.target_concept_id,
        evidence: session.evidence,
        conceptStates: session.concept_states,
        retestMode: true,
        retestConceptId: conceptId,
      });
      session.current_question = retrySelection.nextQuestion;
      session.question_queue_remaining = retrySelection.remainingEstimate;
    } else {
      session.current_question = nextQuestion;
      session.question_queue_remaining = remainingEstimate;
    }

    session.status = 'in_progress';
    session.updated_at = new Date().toISOString();
    const conceptName = knowledgeGraphService.getConceptById(conceptId)?.concept_name ?? conceptId;
    session.recent_activities.unshift({
      id: `ACT_${crypto.randomUUID().slice(0, 8)}`,
      type: 'retest',
      description: `Memulai uji ulang (retest) untuk konsep "${conceptName}".`,
      timestamp: session.updated_at,
    });

    return session;
  }

  public markRemediationCompleted(sessionId: string, conceptId: string): ServerSessionRecord {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error('SESSION_NOT_FOUND');
    }
    if (!session.remediated_concept_ids.includes(conceptId)) {
      session.remediated_concept_ids.push(conceptId);
    }
    session.updated_at = new Date().toISOString();
    const conceptName = knowledgeGraphService.getConceptById(conceptId)?.concept_name ?? conceptId;
    session.recent_activities.unshift({
      id: `ACT_${crypto.randomUUID().slice(0, 8)}`,
      type: 'remediation',
      description: `Menyelesaikan materi remedial "${conceptName}".`,
      timestamp: session.updated_at,
    });
    return session;
  }

  public appendConversation(
    sessionId: string,
    studentMsg: string,
    aiOutput: StructuredDiagnosisAIOutput,
    focusConceptId: string
  ): { studentEntry: ChatMessage; aiEntry: ChatMessage } {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error('SESSION_NOT_FOUND');
    }

    const now = new Date().toISOString();
    const studentEntry: ChatMessage = {
      id: `MSG_${crypto.randomUUID().slice(0, 8)}`,
      role: 'student',
      content: studentMsg,
      timestamp: now,
      related_concept_id: focusConceptId,
    };

    const combinedText = aiOutput.follow_up_question
      ? `${aiOutput.student_feedback}\n\n${aiOutput.follow_up_question}`
      : aiOutput.student_feedback;

    const aiEntry: ChatMessage = {
      id: `MSG_${crypto.randomUUID().slice(0, 8)}`,
      role: 'assistant',
      content: combinedText,
      timestamp: new Date().toISOString(),
      related_concept_id: aiOutput.diagnosis.concept_id,
      structured_insight: aiOutput,
    };

    session.conversation.push(studentEntry, aiEntry);
    session.updated_at = aiEntry.timestamp;
    session.recent_activities.unshift({
      id: `ACT_${crypto.randomUUID().slice(0, 8)}`,
      type: 'conversation',
      description: `Berdiskusi dengan Tutor AI mengenai "${knowledgeGraphService.getConceptById(focusConceptId)?.short_label ?? focusConceptId}".`,
      timestamp: aiEntry.timestamp,
    });

    return { studentEntry, aiEntry };
  }

  public setDiagnosisSummary(sessionId: string, summary: StructuredDiagnosisAIOutput): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    session.ai_diagnosis_summary = summary;
    session.updated_at = new Date().toISOString();
    session.recent_activities.unshift({
      id: `ACT_${crypto.randomUUID().slice(0, 8)}`,
      type: 'diagnosis',
      description: 'Menghasilkan ringkasan diagnosis berbasis bukti dengan Gemini AI.',
      timestamp: session.updated_at,
    });
  }

  public toSnapshot(session: ServerSessionRecord): SessionSnapshot {
    return {
      session_id: session.session_id,
      setup: session.setup,
      status: session.status,
      created_at: session.created_at,
      updated_at: session.updated_at,
      current_question: session.current_question,
      question_queue_remaining: session.question_queue_remaining,
      retest_mode: session.retest_mode,
      retest_concept_id: session.retest_concept_id,
      evidence: session.evidence,
      concept_states: session.concept_states,
      remediated_concept_ids: session.remediated_concept_ids,
      conversation: session.conversation,
      ai_diagnosis_summary: session.ai_diagnosis_summary,
    };
  }
}

export const sessionService = new SessionService();
