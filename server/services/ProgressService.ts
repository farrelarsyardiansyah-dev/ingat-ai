import type { LearningMapData, LearningMapNode, ProgressSummary } from '../../shared/types.ts';
import { knowledgeGraphService } from './KnowledgeGraphService.ts';
import type { ServerSessionRecord } from './SessionService.ts';

export class ProgressService {
  public buildLearningMap(session: ServerSessionRecord): LearningMapData {
    const concepts = knowledgeGraphService.getConcepts();
    const relationships = knowledgeGraphService.getRelationships();
    const backwardPath = knowledgeGraphService.traceBackwardPrerequisites(session.target_concept_id);
    const backwardSet = new Set(backwardPath);
    const earliestUnresolvedId = knowledgeGraphService.getEarliestUnresolvedConcept(
      session.concept_states,
      session.target_concept_id
    );

    const nodes: LearningMapNode[] = concepts.map((concept) => ({
      ...concept,
      state: session.concept_states[concept.concept_id],
      is_on_target_path: backwardSet.has(concept.concept_id),
      is_earliest_unresolved: concept.concept_id === earliestUnresolvedId,
    }));

    return {
      session_id: session.session_id,
      target_concept_id: session.target_concept_id,
      nodes,
      relationships,
      backward_path_ids: backwardPath,
      earliest_unresolved_concept_id: earliestUnresolvedId,
    };
  }

  public buildProgressSummary(session: ServerSessionRecord): ProgressSummary {
    const allStates = Object.values(session.concept_states);
    const mastered = allStates.filter((s) => s.status === 'MASTERED');
    const developing = allStates.filter((s) => s.status === 'DEVELOPING');
    const gaps = allStates.filter((s) => s.status === 'LEARNING_GAP');
    const notTested = allStates.filter((s) => s.status === 'NOT_TESTED').length;

    const conceptNames: Record<string, string> = {};
    for (const c of knowledgeGraphService.getConcepts()) {
      conceptNames[c.concept_id] = c.concept_name;
    }

    return {
      session_id: session.session_id,
      completed_assessments: session.status === 'completed' || session.evidence.length > 0 ? 1 : 0,
      mastered_concepts: mastered,
      developing_concepts: developing,
      learning_gap_concepts: gaps,
      not_tested_count: notTested,
      remediated_concept_ids: session.remediated_concept_ids,
      recent_activities: session.recent_activities.slice(0, 15),
      concept_names: conceptNames,
    };
  }
}

export const progressService = new ProgressService();
