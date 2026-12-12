import type {
  AssessmentHistoryItem,
  ConceptAssessmentState,
  SessionSnapshot,
} from '../../shared/types';

const STORAGE_KEY = 'ingat_ai_local_progress_v1';

export interface LocalProgressStore {
  activeSessionId: string | null;
  lastSnapshot: SessionSnapshot | null;
  history: AssessmentHistoryItem[];
  recentActivity: Array<{
    id: string;
    type: string;
    description: string;
    timestamp: string;
  }>;
}

const EMPTY_STORE: LocalProgressStore = {
  activeSessionId: null,
  lastSnapshot: null,
  history: [],
  recentActivity: [],
};

export function loadLocalProgress(): LocalProgressStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STORE;
    const parsed = JSON.parse(raw) as Partial<LocalProgressStore>;
    return {
      activeSessionId: parsed.activeSessionId ?? null,
      lastSnapshot: parsed.lastSnapshot ?? null,
      history: Array.isArray(parsed.history) ? parsed.history : [],
      recentActivity: Array.isArray(parsed.recentActivity) ? parsed.recentActivity : [],
    };
  } catch {
    return EMPTY_STORE;
  }
}

export function saveSessionToLocal(
  snapshot: SessionSnapshot,
  conceptNames: Record<string, string>,
  earliestGapId: string | null,
  activityDescription?: string
): LocalProgressStore {
  const current = loadLocalProgress();
  const states: ConceptAssessmentState[] = Object.values(snapshot.concept_states);
  const masteredCount = states.filter((s) => s.status === 'MASTERED').length;
  const developingCount = states.filter((s) => s.status === 'DEVELOPING').length;
  const gapCount = states.filter((s) => s.status === 'LEARNING_GAP').length;

  const historyItem: AssessmentHistoryItem = {
    session_id: snapshot.session_id,
    topic_id: snapshot.setup.topic_id,
    topic_name:
      snapshot.setup.topic_id === 'simple_interest'
        ? 'Bunga Tunggal (Simple Interest)'
        : snapshot.setup.topic_id,
    created_at: snapshot.created_at,
    updated_at: snapshot.updated_at,
    status: snapshot.status,
    answered_count: snapshot.evidence.length,
    mastered_count: masteredCount,
    developing_count: developingCount,
    learning_gap_count: gapCount,
    earliest_gap_name: earliestGapId ? conceptNames[earliestGapId] ?? earliestGapId : null,
  };

  const filteredHistory = current.history.filter((h) => h.session_id !== snapshot.session_id);
  const nextActivity = activityDescription
    ? [
        {
          id: `LOC_${Date.now()}`,
          type: snapshot.retest_mode ? 'retest' : 'assessment',
          description: activityDescription,
          timestamp: new Date().toISOString(),
        },
        ...current.recentActivity,
      ].slice(0, 20)
    : current.recentActivity;

  const updated: LocalProgressStore = {
    activeSessionId: snapshot.session_id,
    lastSnapshot: snapshot,
    history: [historyItem, ...filteredHistory].slice(0, 15),
    recentActivity: nextActivity,
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors gracefully
  }

  return updated;
}

export function clearLocalProgress(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
