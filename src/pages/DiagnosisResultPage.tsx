import { useState } from 'react';
import { AlertTriangle, ArrowRight, GitBranch, MessageSquare, Sparkles } from 'lucide-react';
import type {
  ConceptAssessmentState,
  SessionSnapshot,
  StructuredDiagnosisAIOutput,
} from '../../shared/types';
import {
  StatusIndicator,
  formatConfidence,
  formatErrorType,
} from '../components/StatusIndicator';

interface DiagnosisResultPageProps {
  session: SessionSnapshot | null;
  conceptNames: Record<string, string>;
  earliestGapId: string | null;
  onRequestAISummary: () => Promise<StructuredDiagnosisAIOutput>;
  onOpenMap: () => void;
  onStartRemedial: (conceptId: string) => void;
  onOpenTutor: (conceptId: string) => void;
}

export function DiagnosisResultPage({
  session,
  conceptNames,
  earliestGapId,
  onRequestAISummary,
  onOpenMap,
  onStartRemedial,
  onOpenTutor,
}: DiagnosisResultPageProps) {
  const [loadingAI, setLoadingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  if (!session) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Belum Ada Hasil Diagnosis
        </h1>
        <p className="text-slate-600 mt-2">
          Selesaikan sesi asesmen terlebih dahulu untuk melihat laporan diagnosis berbasis bukti.
        </p>
      </div>
    );
  }

  const allStates: ConceptAssessmentState[] = Object.values(session.concept_states);
  const mastered = allStates.filter((s) => s.status === 'MASTERED');
  const developing = allStates.filter((s) => s.status === 'DEVELOPING');
  const gaps = allStates.filter((s) => s.status === 'LEARNING_GAP');
  const testedStates = allStates.filter((s) => s.status !== 'NOT_TESTED');

  const recommendedStartId = earliestGapId ?? gaps[0]?.concept_id ?? developing[0]?.concept_id ?? null;

  const handleGenerateSummary = async () => {
    setLoadingAI(true);
    setAiError(null);
    try {
      await onRequestAISummary();
    } catch (err: unknown) {
      setAiError((err as Error).message || 'Ringkasan Gemini AI sedang tidak dapat diakses.');
    } finally {
      setLoadingAI(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Laporan Diagnosis Berbasis Bukti · {session.evidence.length} Bukti Terkumpul
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            Ringkasan Pemahaman & Celah Prasyarat
          </h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onOpenMap}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[44px]"
          >
            <GitBranch className="h-4 w-4" aria-hidden="true" />
            <span>Buka Peta Celah Belajar</span>
          </button>
          {recommendedStartId && (
            <button
              type="button"
              onClick={() => onStartRemedial(recommendedStartId)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 min-h-[44px]"
            >
              <span>Mulai Remedial Terarah</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* 4-column Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Dikuasai (Mastered)</p>
          <p className="font-mono text-3xl font-bold text-emerald-700 mt-1 tabular-nums">
            {mastered.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Berkembang (Developing)</p>
          <p className="font-mono text-3xl font-bold text-amber-700 mt-1 tabular-nums">
            {developing.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Celah Pemahaman</p>
          <p className="font-mono text-3xl font-bold text-rose-700 mt-1 tabular-nums">
            {gaps.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Total Bukti Jawaban</p>
          <p className="font-mono text-3xl font-bold text-slate-900 mt-1 tabular-nums">
            {session.evidence.length}
          </p>
        </div>
      </div>

      {/* Recommended Starting Point Banner */}
      {recommendedStartId ? (
        <div className="bg-white border border-blue-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-blue-700">
              Titik Awal Belajar yang Direkomendasikan
            </p>
            <h2 className="font-display text-lg font-bold text-slate-900">
              {conceptNames[recommendedStartId] ?? recommendedStartId}
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              {session.concept_states[recommendedStartId]?.explanation} Kamu tidak perlu mengulang
              konsep lain yang sudah berstatus Dikuasai.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenTutor(recommendedStartId)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[44px]"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              <span>Tanya Tutor AI</span>
            </button>
            <button
              type="button"
              onClick={() => onStartRemedial(recommendedStartId)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 min-h-[44px]"
            >
              <span>Pelajari Konsep Ini</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-emerald-200 rounded-xl p-6">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Tidak Ditemukan Celah Prasyarat
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Berdasarkan bukti jawabanmu sejauh ini, tidak ada celah prasyarat yang terdeteksi.
            Sistem tidak mengada-adakan celah belajar apabila pemahamanmu sudah konsisten.
          </p>
        </div>
      )}

      {/* Gemini AI Narrative Summary Section */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-700 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Penjelasan Naratif Gemini AI (Berbasis Bukti)
            </h2>
          </div>
          <button
            type="button"
            disabled={loadingAI}
            onClick={handleGenerateSummary}
            className="px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 disabled:opacity-60 self-start sm:self-auto min-h-[36px]"
          >
            {loadingAI
              ? 'Menyusun Ringkasan...'
              : session.ai_diagnosis_summary
                ? 'Perbarui Ringkasan AI'
                : 'Buat Ringkasan Naratif AI'}
          </button>
        </div>

        {aiError && (
          <div
            role="alert"
            className="p-4 rounded-lg border border-rose-200 bg-rose-50 text-sm text-rose-800 flex items-start gap-2.5"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">Ringkasan AI Tidak Tersedia</p>
              <p className="text-xs mt-0.5">{aiError}</p>
            </div>
          </div>
        )}

        {session.ai_diagnosis_summary ? (
          <div className="space-y-3 text-sm text-slate-700">
            <p className="leading-relaxed">{session.ai_diagnosis_summary.student_feedback}</p>
            <p className="text-xs text-slate-500">
              Alasan terstruktur: {session.ai_diagnosis_summary.diagnosis.reason}
              {session.ai_diagnosis_summary.diagnosis.evidence_ids.length > 0 && (
                <>
                  {' '}
                  · Bukti:{' '}
                  <span className="font-mono">
                    {session.ai_diagnosis_summary.diagnosis.evidence_ids.join(', ')}
                  </span>
                </>
              )}
            </p>
          </div>
        ) : (
          !aiError && (
            <p className="text-sm text-slate-500">
              Klik “Buat Ringkasan Naratif AI” jika ingin meminta Gemini menjelaskan pola jawabanmu
              dalam bahasa yang lebih personal.
            </p>
          )
        )}
      </div>

      {/* Per-Concept Evidence Breakdown */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Rincian Status Konsep yang Telah Diuji ({testedStates.length})
          </h2>
        </div>

        {testedStates.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            Belum ada konsep yang diuji pada sesi ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {testedStates.map((st) => (
              <div
                key={st.concept_id}
                className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="font-display font-semibold text-slate-900">
                      {conceptNames[st.concept_id] ?? st.concept_id}
                    </h3>
                    <StatusIndicator status={st.status} />
                  </div>
                  <p className="text-sm text-slate-600">{st.explanation}</p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    Benar: {st.correct_count} · Keliru: {st.incorrect_count} · Keyakinan:{' '}
                    {formatConfidence(st.confidence)} · Tipe dominan:{' '}
                    {formatErrorType(st.dominant_error_type)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {st.status !== 'MASTERED' && (
                    <button
                      type="button"
                      onClick={() => onStartRemedial(st.concept_id)}
                      className="px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 min-h-[38px]"
                    >
                      Remedial Konsep
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenTutor(st.concept_id)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[38px]"
                  >
                    Tanya AI
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
