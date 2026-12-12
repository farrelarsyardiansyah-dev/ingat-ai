import { useEffect, useMemo, useState } from 'react';
import type {
  ConceptNode,
  LearningMapData,
  SessionSnapshot,
  StudentSetupInput,
  SubjectDefinition,
  TopicDefinition,
} from '../shared/types';
import { AppLayout, type AppPage } from './components/AppLayout';
import { apiClient } from './lib/api';
import {
  clearLocalProgress,
  loadLocalProgress,
  saveSessionToLocal,
  type LocalProgressStore,
} from './lib/storage';
import { AssessmentPage } from './pages/AssessmentPage';
import { DiagnosisResultPage } from './pages/DiagnosisResultPage';
import { LandingPage } from './pages/LandingPage';
import { LearningGapMapPage } from './pages/LearningGapMapPage';
import { ProgressDashboardPage } from './pages/ProgressDashboardPage';
import { RemedialPage } from './pages/RemedialPage';
import { StudentSetupPage } from './pages/StudentSetupPage';
import { TutorConversationPage } from './pages/TutorConversationPage';

const DEFAULT_SUBJECTS: SubjectDefinition[] = [
  {
    subject_id: 'mathematics',
    subject_name: 'Matematika',
    education_levels: ['SMA/SMK'],
    curricula: ['Kurikulum Merdeka'],
    available: true,
  },
];

const DEFAULT_TOPICS: TopicDefinition[] = [
  {
    topic_id: 'simple_interest',
    subject_id: 'mathematics',
    topic_name: 'Bunga Tunggal (Simple Interest)',
    subtitle: 'Menghitung bunga, suku bunga, modal awal, dan periode waktu.',
    education_level: 'SMA/SMK',
    recommended_grades: ['Kelas X', 'Kelas XI', 'Kelas XII'],
    curriculum_reference: 'Kurikulum Merdeka — Fase E/F',
    target_concept_id: 'simple_interest_calc',
    available: true,
  },
];

export default function App() {
  const [page, setPage] = useState<AppPage>('landing');
  const [subjects, setSubjects] = useState<SubjectDefinition[]>(DEFAULT_SUBJECTS);
  const [topics, setTopics] = useState<TopicDefinition[]>(DEFAULT_TOPICS);
  const [concepts, setConcepts] = useState<ConceptNode[]>([]);

  const [session, setSession] = useState<SessionSnapshot | null>(null);
  const [learningMap, setLearningMap] = useState<LearningMapData | null>(null);
  const [earliestGapId, setEarliestGapId] = useState<string | null>(null);
  const [tutorFocusConceptId, setTutorFocusConceptId] = useState<string>('percentage_to_decimal');
  const [remedialConceptId, setRemedialConceptId] = useState<string>('percentage_to_decimal');

  const [localStore, setLocalStore] = useState<LocalProgressStore>(() => loadLocalProgress());
  const [setupSubmitting, setSetupSubmitting] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  const conceptNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of concepts) {
      map[c.concept_id] = c.concept_name;
    }
    return map;
  }, [concepts]);

  useEffect(() => {
    let active = true;
    apiClient
      .getCurriculumMetadata()
      .then((meta) => {
        if (!active) return;
        setSubjects(meta.subjects);
        setTopics(meta.topics);
        setConcepts(meta.concepts);
      })
      .catch(() => {
        // Keep safe defaults if initial metadata fetch fails transiently
      });

    // Try reconnecting to active server session if stored locally
    const stored = loadLocalProgress();
    if (stored.activeSessionId) {
      apiClient
        .getSession(stored.activeSessionId)
        .then((snap) => {
          if (!active) return;
          setSession(snap);
          return apiClient.getLearningMap(snap.session_id);
        })
        .then((mapData) => {
          if (!active || !mapData) return;
          setLearningMap(mapData);
          setEarliestGapId(mapData.earliest_unresolved_concept_id);
        })
        .catch(() => {
          // Server memory may have reset; localStore.lastSnapshot still preserves progress history
        });
    }

    return () => {
      active = false;
    };
  }, []);

  const syncMapAndStorage = async (
    updatedSession: SessionSnapshot,
    activityMessage?: string,
    overrideEarliestGap?: string | null
  ) => {
    let resolvedEarliest = overrideEarliestGap ?? earliestGapId;
    try {
      const mapData = await apiClient.getLearningMap(updatedSession.session_id);
      setLearningMap(mapData);
      resolvedEarliest = mapData.earliest_unresolved_concept_id;
      setEarliestGapId(resolvedEarliest);
    } catch {
      // Ignore transient map refresh failure
    }
    const updatedStore = saveSessionToLocal(
      updatedSession,
      conceptNames,
      resolvedEarliest,
      activityMessage
    );
    setLocalStore(updatedStore);
  };

  const handleSetupSubmit = async (setup: StudentSetupInput) => {
    setSetupSubmitting(true);
    setSetupError(null);
    try {
      const created = await apiClient.createSession(setup);
      const started = await apiClient.startAssessment(created.session_id);
      setSession(started.session);
      await syncMapAndStorage(
        started.session,
        `Memulai sesi diagnosis Bunga Tunggal (${setup.education_level} ${setup.grade}).`,
        null
      );
      setPage('assessment');
    } catch (err: unknown) {
      setSetupError((err as Error).message || 'Gagal memulai sesi belajar.');
    } finally {
      setSetupSubmitting(false);
    }
  };

  const handleSubmitAnswer = async (params: {
    questionId: string;
    submittedAnswer: string;
    responseTimeMs: number;
  }) => {
    if (!session) throw new Error('Sesi tidak aktif.');
    const res = await apiClient.submitAnswer({
      session_id: session.session_id,
      question_id: params.questionId,
      submitted_answer: params.submittedAnswer,
      response_time_ms: params.responseTimeMs,
    });
    setSession(res.session);
    setEarliestGapId(res.earliest_unresolved_concept_id);
    const label = conceptNames[res.evidence.concept_id] ?? res.evidence.concept_id;
    await syncMapAndStorage(
      res.session,
      `${res.evidence.is_retest ? '[Retest] ' : ''}${label}: ${res.evidence.is_correct ? 'Benar' : 'Perlu penguatan'}`,
      res.earliest_unresolved_concept_id
    );
    return {
      evidence: res.evidence,
      next_question: res.next_question,
      completed: res.completed,
    };
  };

  const handleSendTutorMessage = async (message: string, conceptId: string) => {
    if (!session) throw new Error('Sesi tidak aktif.');
    const res = await apiClient.sendTutorMessage({
      session_id: session.session_id,
      message,
      concept_id: conceptId,
    });
    const updatedSession: SessionSnapshot = {
      ...session,
      conversation: res.conversation,
    };
    setSession(updatedSession);
    await syncMapAndStorage(
      updatedSession,
      `Berdiskusi dengan Tutor AI mengenai ${conceptNames[conceptId] ?? conceptId}.`
    );
  };

  const handleRequestAISummary = async () => {
    if (!session) throw new Error('Sesi tidak aktif.');
    const res = await apiClient.analyzeDiagnosis(session.session_id);
    const updatedSession: SessionSnapshot = {
      ...session,
      concept_states: res.concept_states,
      ai_diagnosis_summary: res.ai_summary,
    };
    setSession(updatedSession);
    setEarliestGapId(res.earliest_unresolved_concept_id);
    await syncMapAndStorage(
      updatedSession,
      'Menyusun ringkasan diagnosis dengan Gemini AI.',
      res.earliest_unresolved_concept_id
    );
    return res.ai_summary;
  };

  const handleStartRemedial = (conceptId: string) => {
    setRemedialConceptId(conceptId);
    setPage('remedial');
  };

  const handleStartRetest = async (conceptId: string) => {
    if (!session) return;
    const res = await apiClient.startRetest(session.session_id, conceptId);
    setSession(res.session);
    await syncMapAndStorage(
      res.session,
      `Memulai uji ulang (retest) untuk ${conceptNames[conceptId] ?? conceptId}.`
    );
    setPage('assessment');
  };

  const handleCompleteRemedialAndRetest = async (conceptId: string) => {
    if (!session) return;
    await apiClient.completeRemedial(session.session_id, conceptId);
    await handleStartRetest(conceptId);
  };

  const handleOpenMap = async () => {
    if (session) {
      try {
        const mapData = await apiClient.getLearningMap(session.session_id);
        setLearningMap(mapData);
        setEarliestGapId(mapData.earliest_unresolved_concept_id);
      } catch {
        // Keep existing map if available
      }
    }
    setPage('map');
  };

  const handleResumeLastSession = () => {
    if (session?.current_question) {
      setPage('assessment');
    } else if (session) {
      setPage('diagnosis');
    } else {
      setPage('progress');
    }
  };

  const handleClearProgress = () => {
    clearLocalProgress();
    setLocalStore(loadLocalProgress());
  };

  return (
    <AppLayout
      activePage={page}
      onNavigate={(target) => {
        if (target === 'map') {
          void handleOpenMap();
        } else {
          setPage(target);
        }
      }}
      hasActiveSession={Boolean(session)}
    >
      {page === 'landing' && (
        <LandingPage
          onStartSetup={() => setPage('setup')}
          onResumeLastSession={handleResumeLastSession}
          hasLastSession={Boolean(session || localStore.lastSnapshot)}
        />
      )}

      {page === 'setup' && (
        <StudentSetupPage
          subjects={subjects}
          topics={topics}
          onSubmitSetup={handleSetupSubmit}
          isSubmitting={setupSubmitting}
          errorMessage={setupError}
        />
      )}

      {page === 'assessment' && (
        <AssessmentPage
          session={session}
          onSubmitAnswer={handleSubmitAnswer}
          onOpenTutorWithContext={(cid) => {
            setTutorFocusConceptId(cid);
            setPage('tutor');
          }}
          onFinishToDiagnosis={() => {
            void syncMapAndStorage(session!);
            setPage('diagnosis');
          }}
          onStartNewSetup={() => setPage('setup')}
        />
      )}

      {page === 'tutor' && (
        <TutorConversationPage
          session={session}
          focusConceptId={tutorFocusConceptId}
          conceptNames={conceptNames}
          onSendMessage={handleSendTutorMessage}
          onGoToAssessment={() => setPage('assessment')}
          onGoToDiagnosis={() => setPage('diagnosis')}
          onGoToRemedial={handleStartRemedial}
        />
      )}

      {page === 'diagnosis' && (
        <DiagnosisResultPage
          session={session}
          conceptNames={conceptNames}
          earliestGapId={earliestGapId}
          onRequestAISummary={handleRequestAISummary}
          onOpenMap={() => void handleOpenMap()}
          onStartRemedial={handleStartRemedial}
          onOpenTutor={(cid) => {
            setTutorFocusConceptId(cid);
            setPage('tutor');
          }}
        />
      )}

      {page === 'map' && (
        <LearningGapMapPage
          mapData={learningMap}
          onStartRemedial={handleStartRemedial}
          onStartRetest={(cid) => void handleStartRetest(cid)}
          onBackToDiagnosis={() => setPage('diagnosis')}
        />
      )}

      {page === 'remedial' && (
        <RemedialPage
          session={session}
          conceptId={remedialConceptId}
          conceptNames={conceptNames}
          onSelectConcept={(cid) => setRemedialConceptId(cid)}
          onCompleteAndRetest={handleCompleteRemedialAndRetest}
          onBackToMap={() => void handleOpenMap()}
        />
      )}

      {page === 'progress' && (
        <ProgressDashboardPage
          localStore={localStore}
          activeSession={session}
          conceptNames={conceptNames}
          onStartNewAssessment={() => setPage('setup')}
          onOpenRemedial={handleStartRemedial}
          onStartRetest={(cid) => void handleStartRetest(cid)}
          onOpenMap={() => void handleOpenMap()}
          onClearProgress={handleClearProgress}
        />
      )}
    </AppLayout>
  );
}
