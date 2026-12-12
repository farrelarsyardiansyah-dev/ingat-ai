import {
  CONCEPTS,
  RELATIONSHIPS,
  SUBJECTS,
  TOPICS,
} from '../data/knowledgeGraph.ts';
import { QUESTION_BANK } from '../data/questionBank.ts';
import type {
  ConceptAssessmentState,
  ConceptNode,
  ConceptRelationship,
  SubjectDefinition,
  TopicDefinition,
} from '../../shared/types.ts';

export class KnowledgeGraphService {
  private conceptMap: Map<string, ConceptNode>;

  constructor() {
    this.conceptMap = new Map(CONCEPTS.map((c) => [c.concept_id, c]));
    this.validateIntegrity();
  }

  public validateIntegrity(): void {
    // 1. Verify every prerequisite, related, and extension ID exists
    for (const concept of CONCEPTS) {
      for (const pid of concept.prerequisite_ids) {
        if (!this.conceptMap.has(pid)) {
          throw new Error(`Invalid prerequisite_id "${pid}" on concept "${concept.concept_id}"`);
        }
      }
      for (const rid of concept.related_concept_ids) {
        if (!this.conceptMap.has(rid)) {
          throw new Error(`Invalid related_concept_id "${rid}" on concept "${concept.concept_id}"`);
        }
      }
      for (const eid of concept.extension_concept_ids) {
        if (!this.conceptMap.has(eid)) {
          throw new Error(`Invalid extension_concept_id "${eid}" on concept "${concept.concept_id}"`);
        }
      }
    }

    // 2. Verify zero cycles in prerequisite DAG
    const visiting = new Set<string>();
    const visited = new Set<string>();

    const checkCycle = (conceptId: string): void => {
      if (visited.has(conceptId)) return;
      if (visiting.has(conceptId)) {
        throw new Error(`Cycle detected in prerequisite graph involving "${conceptId}"`);
      }
      visiting.add(conceptId);
      const node = this.conceptMap.get(conceptId);
      if (node) {
        for (const pid of node.prerequisite_ids) {
          checkCycle(pid);
        }
      }
      visiting.delete(conceptId);
      visited.add(conceptId);
    };

    for (const concept of CONCEPTS) {
      checkCycle(concept.concept_id);
    }

    // 3. Verify every question references a valid concept
    for (const q of QUESTION_BANK) {
      if (!this.conceptMap.has(q.concept_id)) {
        throw new Error(`Question "${q.question_id}" references unknown concept "${q.concept_id}"`);
      }
      for (const pid of q.prerequisite_concept_ids) {
        if (!this.conceptMap.has(pid)) {
          throw new Error(`Question "${q.question_id}" references unknown prerequisite "${pid}"`);
        }
      }
    }
  }

  public getSubjects(): SubjectDefinition[] {
    return SUBJECTS;
  }

  public getTopics(): TopicDefinition[] {
    return TOPICS;
  }

  public getTopicById(topicId: string): TopicDefinition | undefined {
    return TOPICS.find((t) => t.topic_id === topicId);
  }

  public getConcepts(): ConceptNode[] {
    return CONCEPTS;
  }

  public getConceptById(conceptId: string): ConceptNode | undefined {
    return this.conceptMap.get(conceptId);
  }

  public hasConcept(conceptId: string): boolean {
    return this.conceptMap.has(conceptId);
  }

  public getRelationships(): ConceptRelationship[] {
    return RELATIONSHIPS;
  }

  /**
   * Backward prerequisite traversal starting from targetConceptId.
   * Returns concepts ordered from foundational prerequisites up to targetConceptId.
   * Handles cycles and deduplication safely via visited tracking.
   */
  public traceBackwardPrerequisites(targetConceptId: string): string[] {
    const visited = new Set<string>();
    const ordered: string[] = [];

    const visit = (conceptId: string, stack: Set<string>): void => {
      if (visited.has(conceptId) || stack.has(conceptId)) return;
      const node = this.conceptMap.get(conceptId);
      if (!node) return;

      const nextStack = new Set(stack);
      nextStack.add(conceptId);

      for (const prereqId of node.prerequisite_ids) {
        visit(prereqId, nextStack);
      }

      visited.add(conceptId);
      ordered.push(conceptId);
    };

    visit(targetConceptId, new Set<string>());
    return ordered;
  }

  /**
   * Finds direct prerequisites of a concept.
   */
  public getDirectPrerequisites(conceptId: string): ConceptNode[] {
    const node = this.conceptMap.get(conceptId);
    if (!node) return [];
    return node.prerequisite_ids
      .map((id) => this.conceptMap.get(id))
      .filter((c): c is ConceptNode => Boolean(c));
  }

  /**
   * Returns the earliest unresolved prerequisite concept along the backward path.
   * Prioritizes LEARNING_GAP first (deepest/earliest layer), then DEVELOPING.
   */
  public getEarliestUnresolvedConcept(
    conceptStates: Record<string, ConceptAssessmentState>,
    targetConceptId: string
  ): string | null {
    const backwardPath = this.traceBackwardPrerequisites(targetConceptId);

    // 1. Earliest LEARNING_GAP in topological prerequisite order
    for (const cid of backwardPath) {
      if (conceptStates[cid]?.status === 'LEARNING_GAP') {
        return cid;
      }
    }

    // 2. Earliest DEVELOPING concept (partial/inconsistent)
    for (const cid of backwardPath) {
      if (conceptStates[cid]?.status === 'DEVELOPING') {
        return cid;
      }
    }

    return null;
  }

  /**
   * Recommends the next concept to learn after completing a given concept.
   */
  public getNextConceptAfter(
    completedConceptId: string,
    conceptStates: Record<string, ConceptAssessmentState>,
    targetConceptId: string
  ): { concept_id: string | null; concept_name: string; reason: string } {
    const backwardPath = this.traceBackwardPrerequisites(targetConceptId);
    const idx = backwardPath.indexOf(completedConceptId);

    // Look forward along the path for the next non-mastered concept
    for (let i = idx + 1; i < backwardPath.length; i++) {
      const cid = backwardPath[i];
      const state = conceptStates[cid];
      if (!state || state.status !== 'MASTERED') {
        const node = this.conceptMap.get(cid);
        if (node) {
          return {
            concept_id: node.concept_id,
            concept_name: node.concept_name,
            reason: `Setelah menguasai konsep sebelumnya, "${node.concept_name}" adalah langkah lanjutan terdekat menuju topik utama.`,
          };
        }
      }
    }

    const targetNode = this.conceptMap.get(targetConceptId);
    return {
      concept_id: targetConceptId,
      concept_name: targetNode?.concept_name ?? 'Perhitungan Bunga Tunggal',
      reason: 'Semua prasyarat utama telah ditangani. Kamu siap menguji kembali pemahaman pada topik utama.',
    };
  }
}

export const knowledgeGraphService = new KnowledgeGraphService();
