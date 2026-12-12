export type ConceptStatus = 'MASTERED' | 'DEVELOPING' | 'LEARNING_GAP' | 'NOT_TESTED';

export type ConfidenceLevel = 'low' | 'medium' | 'high';

export type ErrorClassification =
  | 'none'
  | 'conceptual_misunderstanding'
  | 'calculation_mistake'
  | 'misreading_question'
  | 'guessing_risk'
  | 'incomplete_understanding'
  | 'insufficient_evidence';

export type RelationshipType = 'prerequisite' | 'related' | 'extension';

export type AnswerType = 'multiple_choice' | 'numerical';

export type DifficultyLevel = 'foundational' | 'intermediate' | 'target';

export interface SubjectDefinition {
  subject_id: string;
  subject_name: string;
  education_levels: string[];
  curricula: string[];
  available: boolean;
}

export interface TopicDefinition {
  topic_id: string;
  subject_id: string;
  topic_name: string;
  subtitle: string;
  education_level: string;
  recommended_grades: string[];
  curriculum_reference: string;
  target_concept_id: string;
  available: boolean;
}

export interface ConceptNode {
  concept_id: string;
  concept_name: string;
  short_label: string;
  category:
    | 'Aritmetika Dasar'
    | 'Representasi Bilangan'
    | 'Hubungan Matematis'
    | 'Fondasi Aljabar'
    | 'Topik Target: Bunga Tunggal'
    | 'Konsep Terkait (Pengayaan)';
  description: string;
  education_level: string;
  grade: string;
  subject_id: string;
  topic_id: string;
  curriculum_reference: string;
  learning_objectives: string[];
  prerequisite_ids: string[];
  related_concept_ids: string[];
  extension_concept_ids: string[];
  assessment_ids: string[];
  remedial_content_ids: string[];
  layer: number;
}

export interface ConceptRelationship {
  from_concept_id: string;
  to_concept_id: string;
  type: RelationshipType;
  rationale: string;
}

export interface QuestionOption {
  id: string;
  label: string;
  value: string;
}

export interface PublicQuestion {
  question_id: string;
  concept_id: string;
  concept_name: string;
  question_text: string;
  answer_type: AnswerType;
  options?: QuestionOption[];
  unit_hint?: string;
  difficulty: DifficultyLevel;
  prerequisite_concept_ids: string[];
  is_retest?: boolean;
}

export interface AnswerEvidence {
  evidence_id: string;
  question_id: string;
  concept_id: string;
  submitted_answer: string;
  is_correct: boolean;
  error_classification: ErrorClassification;
  misconception_tag?: string;
  implicated_concept_id?: string;
  response_time_ms?: number;
  is_retest: boolean;
  explanation: string;
  timestamp: string;
}

export interface ConceptAssessmentState {
  concept_id: string;
  status: ConceptStatus;
  confidence: ConfidenceLevel;
  confidence_note: string;
  correct_count: number;
  incorrect_count: number;
  retest_correct_count: number;
  retest_incorrect_count: number;
  evidence: AnswerEvidence[];
  dominant_error_type: ErrorClassification;
  misconception_tags: string[];
  explanation: string;
  recommended_action: string;
}

export interface LearningMapNode extends ConceptNode {
  state: ConceptAssessmentState;
  is_on_target_path: boolean;
  is_earliest_unresolved: boolean;
}

export interface LearningMapData {
  session_id: string;
  target_concept_id: string;
  nodes: LearningMapNode[];
  relationships: ConceptRelationship[];
  backward_path_ids: string[];
  earliest_unresolved_concept_id: string | null;
}

export interface StudentSetupInput {
  education_level: string;
  grade: string;
  subject_id: string;
  curriculum: string;
  topic_id: string;
  perceived_difficulty: string;
}

export interface ChatMessage {
  id: string;
  role: 'assistant' | 'student';
  content: string;
  timestamp: string;
  related_concept_id?: string;
  structured_insight?: StructuredDiagnosisAIOutput | null;
}

export interface StructuredDiagnosisAIOutput {
  diagnosis: {
    concept_id: string;
    status: 'mastered' | 'developing' | 'learning_gap' | 'insufficient_evidence';
    confidence: ConfidenceLevel;
    reason: string;
    evidence_ids: string[];
  };
  misconceptions: Array<{
    description: string;
    explanation: string;
  }>;
  recommended_actions: Array<{
    concept_id: string;
    action: 'review' | 'practice' | 'retest' | 'advance';
    reason: string;
  }>;
  student_feedback: string;
  follow_up_question?: string;
}

export interface RemedialContent {
  remedial_id: string;
  concept_id: string;
  concept_name: string;
  source: 'gemini' | 'curated_fallback';
  concept_explanation: string;
  why_it_matters: string;
  everyday_analogy: string;
  worked_example: {
    problem: string;
    step_by_step_solution: string[];
    final_answer: string;
  };
  practice_questions: Array<{
    practice_id: string;
    question_text: string;
    options: string[];
    correct_option: string;
    feedback_correct: string;
    feedback_incorrect: string;
  }>;
  recommended_next_concept: {
    concept_id: string | null;
    concept_name: string;
    reason: string;
  };
}

export interface AssessmentHistoryItem {
  session_id: string;
  topic_id: string;
  topic_name: string;
  created_at: string;
  updated_at: string;
  status: 'setup' | 'in_progress' | 'completed' | 'remediating';
  answered_count: number;
  mastered_count: number;
  developing_count: number;
  learning_gap_count: number;
  earliest_gap_name: string | null;
}

export interface SessionSnapshot {
  session_id: string;
  setup: StudentSetupInput;
  status: 'setup' | 'in_progress' | 'completed' | 'remediating';
  created_at: string;
  updated_at: string;
  current_question: PublicQuestion | null;
  question_queue_remaining: number;
  retest_mode: boolean;
  retest_concept_id: string | null;
  evidence: AnswerEvidence[];
  concept_states: Record<string, ConceptAssessmentState>;
  remediated_concept_ids: string[];
  conversation: ChatMessage[];
  ai_diagnosis_summary: StructuredDiagnosisAIOutput | null;
}

export interface ProgressSummary {
  session_id: string;
  completed_assessments: number;
  mastered_concepts: ConceptAssessmentState[];
  developing_concepts: ConceptAssessmentState[];
  learning_gap_concepts: ConceptAssessmentState[];
  not_tested_count: number;
  remediated_concept_ids: string[];
  recent_activities: Array<{
    id: string;
    type: 'answer' | 'diagnosis' | 'remediation' | 'retest' | 'conversation';
    description: string;
    timestamp: string;
  }>;
  concept_names: Record<string, string>;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: {
    code: string;
    message: string;
  } | null;
}
