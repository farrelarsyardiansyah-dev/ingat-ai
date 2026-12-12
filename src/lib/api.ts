import type {
  ApiResponse,
  AssessmentHistoryItem,
  ChatMessage,
  ConceptAssessmentState,
  LearningMapData,
  ProgressSummary,
  PublicQuestion,
  RemedialContent,
  SessionSnapshot,
  StructuredDiagnosisAIOutput,
  StudentSetupInput,
  SubjectDefinition,
  TopicDefinition,
  ConceptNode,
  ConceptRelationship,
  AnswerEvidence,
} from '../../shared/types';

async function requestApi<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
    },
    ...options,
  });

  let payload: ApiResponse<T>;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new Error('Respons server tidak dapat dibaca.');
  }

  if (!response.ok || !payload.success || payload.data === null) {
    const message = payload.error?.message || `Terjadi kesalahan (${response.status}).`;
    const err = new Error(message) as Error & { code?: string; status?: number };
    err.code = payload.error?.code;
    err.status = response.status;
    throw err;
  }

  return payload.data;
}

export const apiClient = {
  getCurriculumMetadata: () =>
    requestApi<{
      subjects: SubjectDefinition[];
      topics: TopicDefinition[];
      concepts: ConceptNode[];
      relationships: ConceptRelationship[];
    }>('/api/curriculum/metadata'),

  createSession: (setup: StudentSetupInput) =>
    requestApi<SessionSnapshot>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(setup),
    }),

  getSession: (sessionId: string) => requestApi<SessionSnapshot>(`/api/sessions/${sessionId}`),

  startAssessment: (sessionId: string) =>
    requestApi<{ session: SessionSnapshot; question: PublicQuestion }>('/api/assessments/start', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId }),
    }),

  submitAnswer: (params: {
    session_id: string;
    question_id: string;
    submitted_answer: string;
    response_time_ms?: number;
  }) =>
    requestApi<{
      evidence: AnswerEvidence;
      next_question: PublicQuestion | null;
      completed: boolean;
      earliest_unresolved_concept_id: string | null;
      session: SessionSnapshot;
    }>('/api/assessments/answer', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  startRetest: (sessionId: string, conceptId: string) =>
    requestApi<{ session: SessionSnapshot; question: PublicQuestion }>('/api/assessments/retest', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId, concept_id: conceptId }),
    }),

  analyzeDiagnosis: (sessionId: string) =>
    requestApi<{
      ai_summary: StructuredDiagnosisAIOutput;
      earliest_unresolved_concept_id: string;
      concept_states: Record<string, ConceptAssessmentState>;
    }>('/api/diagnosis/analyze', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId }),
    }),

  sendTutorMessage: (params: { session_id: string; message: string; concept_id?: string }) =>
    requestApi<{
      student_message: ChatMessage;
      assistant_message: ChatMessage;
      structured_analysis: StructuredDiagnosisAIOutput;
      conversation: ChatMessage[];
    }>('/api/ai/conversation', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  getLearningMap: (sessionId: string) =>
    requestApi<LearningMapData>(`/api/learning-map/${sessionId}`),

  generateRemedial: (sessionId: string, conceptId: string) =>
    requestApi<RemedialContent>('/api/remediation/generate', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId, concept_id: conceptId }),
    }),

  getCuratedRemedial: (conceptId: string, sessionId?: string) =>
    requestApi<RemedialContent>(
      `/api/remediation/curated/${conceptId}${sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : ''}`
    ),

  completeRemedial: (sessionId: string, conceptId: string) =>
    requestApi<{ session: SessionSnapshot }>('/api/remediation/complete', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId, concept_id: conceptId }),
    }),

  getProgress: (sessionId: string) =>
    requestApi<ProgressSummary>(`/api/progress/${sessionId}`),
};

export type { AssessmentHistoryItem };
