import type { RemedialContent } from '../../shared/types.ts';
import { buildCuratedFallbackRemedial } from '../data/remedialFallback.ts';
import { geminiService } from './GeminiService.ts';
import { knowledgeGraphService } from './KnowledgeGraphService.ts';
import type { ServerSessionRecord } from './SessionService.ts';

export class RemediationService {
  public async generateWithGemini(
    session: ServerSessionRecord,
    conceptId: string
  ): Promise<RemedialContent> {
    const concept = knowledgeGraphService.getConceptById(conceptId);
    if (!concept) {
      throw new Error('CONCEPT_NOT_FOUND');
    }

    const state = session.concept_states[conceptId];
    const nextConcept = knowledgeGraphService.getNextConceptAfter(
      conceptId,
      session.concept_states,
      session.target_concept_id
    );

    return geminiService.generateRemedialLesson({
      concept,
      state,
      nextConcept,
    });
  }

  public getCuratedGuide(
    session: ServerSessionRecord | undefined,
    conceptId: string
  ): RemedialContent {
    const concept = knowledgeGraphService.getConceptById(conceptId);
    if (!concept) {
      throw new Error('CONCEPT_NOT_FOUND');
    }
    const nextConcept = session
      ? knowledgeGraphService.getNextConceptAfter(
          conceptId,
          session.concept_states,
          session.target_concept_id
        )
      : {
          concept_id: 'simple_interest_calc',
          concept_name: 'Perhitungan Bunga Tunggal (B = M₀ × i × t)',
          reason: 'Kembali ke topik utama setelah memperkuat prasyarat ini.',
        };

    return buildCuratedFallbackRemedial(
      concept.concept_id,
      concept.concept_name,
      concept.description,
      nextConcept
    );
  }
}

export const remediationService = new RemediationService();
