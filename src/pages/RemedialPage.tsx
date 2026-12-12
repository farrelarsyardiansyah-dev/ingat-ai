import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { RemedialContent, SessionSnapshot } from '../../shared/types';
import { apiClient } from '../lib/api';

interface RemedialPageProps {
  session: SessionSnapshot | null;
  conceptId: string;
  conceptNames: Record<string, string>;
  onSelectConcept: (conceptId: string) => void;
  onCompleteAndRetest: (conceptId: string) => Promise<void>;
  onBackToMap: () => void;
}

export function RemedialPage({
  session,
  conceptId,
  conceptNames,
  onSelectConcept,
  onCompleteAndRetest,
  onBackToMap,
}: RemedialPageProps) {
  const [content, setContent] = useState<RemedialContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [practiceAnswers, setPracticeAnswers] = useState<Record<string, string>>({});
  const [startingRetest, setStartingRetest] = useState(false);

  const loadGeminiRemedial = async (targetId: string) => {
    if (!session) return;
    setLoading(true);
    setApiError(null);
    setContent(null);
    setPracticeAnswers({});
    try {
      const data = await apiClient.generateRemedial(session.session_id, targetId);
      setContent(data);
    } catch (err: unknown) {
      setApiError((err as Error).message || 'Gagal memuat materi remedial dari Gemini AI.');
    } finally {
      setLoading(false);
    }
  };

  const loadCuratedOfflineGuide = async (targetId: string) => {
    setLoading(true);
    setApiError(null);
    setPracticeAnswers({});
    try {
      const data = await apiClient.getCuratedRemedial(targetId, session?.session_id);
      setContent(data);
    } catch (err: unknown) {
      setApiError((err as Error).message || 'Panduan konsep tidak tersedia.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (session && conceptId) {
      void loadGeminiRemedial(conceptId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.session_id, conceptId]);

  if (!session) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Materi Remedial Membutuhkan Sesi
        </h1>
        <p className="text-slate-600 mt-2">
          Silakan mulai diagnosis agar sistem mengetahui prasyarat mana yang perlu dipelajari.
        </p>
      </div>
    );
  }

  const actionableConcepts = Object.values(session.concept_states).filter(
    (s) => s.status === 'LEARNING_GAP' || s.status === 'DEVELOPING'
  );

  const handleRetestClick = async () => {
    setStartingRetest(true);
    try {
      await onCompleteAndRetest(conceptId);
    } finally {
      setStartingRetest(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Pembelajaran Remedial Terarah · Prasyarat Terawal
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            {conceptNames[conceptId] ?? conceptId}
          </h1>
        </div>

        <button
          type="button"
          onClick={onBackToMap}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 self-start sm:self-auto min-h-[40px]"
        >
          Lihat Peta Celah
        </button>
      </div>

      {/* Switcher if multiple unresolved concepts exist */}
      {actionableConcepts.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 mr-1">Konsep perlu penguatan:</span>
          {actionableConcepts.map((c) => (
            <button
              key={c.concept_id}
              type="button"
              onClick={() => onSelectConcept(c.concept_id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                c.concept_id === conceptId
                  ? 'border-blue-700 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
              }`}
            >
              {conceptNames[c.concept_id] ?? c.concept_id}
            </button>
          ))}
        </div>
      )}

      {loading && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
          <p className="font-display font-semibold text-slate-900">
            Menyusun Penjelasan & Contoh Soal Personal...
          </p>
          <p className="text-sm text-slate-500">
            Gemini AI sedang menyesuaikan materi dengan bukti kesalahan belajarmu.
          </p>
        </div>
      )}

      {apiError && !loading && (
        <div
          role="alert"
          className="bg-white border border-rose-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Materi Personal AI Tidak Dapat Dimuat
              </h2>
              <p className="text-sm text-rose-800 mt-1">{apiError}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => loadGeminiRemedial(conceptId)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[40px]"
            >
              Coba Lagi dengan Gemini AI
            </button>
            <button
              type="button"
              onClick={() => loadCuratedOfflineGuide(conceptId)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 min-h-[40px]"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Buka Panduan Konsep Kurikulum (Mode Offline)</span>
            </button>
          </div>
        </div>
      )}

      {content && !loading && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200 text-xs text-slate-500">
              <span>
                Sumber Materi:{' '}
                {content.source === 'gemini'
                  ? 'Disusun Personal oleh Gemini AI'
                  : 'Panduan Kurikulum Referensi (Mode Offline)'}
              </span>
              <span className="font-mono">{content.concept_id}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 mb-2">
                  1. Penjelasan Inti Konsep
                </h2>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {content.concept_explanation}
                </p>
              </div>
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 mb-2">
                  2. Mengapa Ini Penting?
                </h2>
                <p className="text-sm text-slate-700 leading-relaxed">{content.why_it_matters}</p>
              </div>
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 mb-2">
                  3. Analogi Sehari-hari
                </h2>
                <p className="text-sm text-slate-700 leading-relaxed">{content.everyday_analogy}</p>
              </div>
            </div>

            {/* Worked Example */}
            <div className="pt-6 border-t border-slate-200 space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                4. Contoh Soal & Langkah Penyelesaian
              </h2>
              <p className="text-sm font-medium text-slate-900">{content.worked_example.problem}</p>
              <ol className="space-y-2 pl-5 list-decimal text-sm text-slate-700">
                {content.worked_example.step_by_step_solution.map((step, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ol>
              <p className="text-sm font-semibold text-blue-800 pt-1">
                Jawaban Akhir: {content.worked_example.final_answer}
              </p>
            </div>
          </div>

          {/* Interactive Practice Questions */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                5. Latihan Singkat Sebelum Uji Ulang
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Coba kerjakan soal latihan berikut untuk memastikan kamu siap menghadapi soal retest.
              </p>
            </div>

            <div className="space-y-6">
              {content.practice_questions.map((pq, qIdx) => {
                const chosen = practiceAnswers[pq.practice_id];
                const isCorrect = chosen === pq.correct_option;

                return (
                  <div
                    key={pq.practice_id}
                    className="p-5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3"
                  >
                    <p className="text-sm font-semibold text-slate-900">
                      Latihan {qIdx + 1}. {pq.question_text}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {pq.options.map((opt) => {
                        const selected = chosen === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              setPracticeAnswers((prev) => ({
                                ...prev,
                                [pq.practice_id]: opt,
                              }))
                            }
                            className={`p-3 rounded-lg border text-left text-sm transition-colors min-h-[44px] ${
                              selected
                                ? opt === pq.correct_option
                                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-medium'
                                  : 'border-rose-600 bg-rose-50 text-rose-900 font-medium'
                                : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>

                    {chosen && (
                      <div
                        className={`flex items-start gap-2 text-xs pt-1 ${
                          isCorrect ? 'text-emerald-800' : 'text-rose-800'
                        }`}
                      >
                        {isCorrect ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                        <span>{isCorrect ? pq.feedback_correct : pq.feedback_incorrect}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Next Step & Retest CTA */}
            <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">Langkah Berikutnya Setelah Uji Ulang</p>
                <p className="text-sm font-semibold text-slate-900">
                  {content.recommended_next_concept.concept_name}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {content.recommended_next_concept.reason}
                </p>
              </div>

              <button
                type="button"
                disabled={startingRetest}
                onClick={handleRetestClick}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 min-h-[44px] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>
                  {startingRetest ? 'Menyiapkan Soal Baru...' : 'Selesai Belajar & Uji Ulang (Retest)'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
