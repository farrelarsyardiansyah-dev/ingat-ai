import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  MessageSquare,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { AnswerEvidence, PublicQuestion, SessionSnapshot } from '../../shared/types';
import { formatErrorType } from '../components/StatusIndicator';

interface AssessmentPageProps {
  session: SessionSnapshot | null;
  onSubmitAnswer: (params: {
    questionId: string;
    submittedAnswer: string;
    responseTimeMs: number;
  }) => Promise<{
    evidence: AnswerEvidence;
    next_question: PublicQuestion | null;
    completed: boolean;
  }>;
  onOpenTutorWithContext: (conceptId: string) => void;
  onFinishToDiagnosis: () => void;
  onStartNewSetup: () => void;
}

export function AssessmentPage({
  session,
  onSubmitAnswer,
  onOpenTutorWithContext,
  onFinishToDiagnosis,
  onStartNewSetup,
}: AssessmentPageProps) {
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [numericalInput, setNumericalInput] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFeedback, setLastFeedback] = useState<{
    evidence: AnswerEvidence;
    completed: boolean;
    hasNext: boolean;
  } | null>(null);

  const questionStartRef = useRef<number>(Date.now());
  const activeQuestion = session?.current_question ?? null;

  useEffect(() => {
    questionStartRef.current = Date.now();
    setSelectedOption('');
    setNumericalInput('');
    setErrorMsg(null);
  }, [activeQuestion?.question_id]);

  if (!session) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">Belum Ada Sesi Asesmen</h1>
        <p className="text-slate-600 mt-2">
          Silakan pilih jenjang dan topik belajar terlebih dahulu sebelum memulai diagnosis.
        </p>
        <button
          type="button"
          onClick={onStartNewSetup}
          className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
        >
          Atur Sesi Belajar
        </button>
      </div>
    );
  }

  // Assessment Completed State
  if (!activeQuestion && (!lastFeedback || lastFeedback.completed)) {
    const totalAnswered = session.evidence.length;
    const totalCorrect = session.evidence.filter((e) => e.is_correct).length;
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-4">
            <CheckCircle2 className="h-6 w-6 text-emerald-700 shrink-0" aria-hidden="true" />
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {session.retest_mode ? 'Uji Ulang (Retest) Selesai' : 'Rangkaian Soal Diagnostik Selesai'}
            </h1>
          </div>
          <p className="text-slate-600 leading-relaxed mb-6">
            Sistem telah mencatat{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {totalAnswered}
            </span>{' '}
            bukti jawaban (
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {totalCorrect}
            </span>{' '}
            benar) dan memperbarui status konsep prasyarat berdasarkan pola jawabanmu.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onFinishToDiagnosis}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 min-h-[44px]"
            >
              <span>Lihat Hasil Diagnosis & Peta Celah</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onOpenTutorWithContext('percentage_to_decimal')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[44px]"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              <span>Diskusi dengan Tutor AI</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeQuestion) return;

    const answer =
      activeQuestion.answer_type === 'multiple_choice' ? selectedOption : numericalInput.trim();
    if (!answer) {
      setErrorMsg('Pilih atau tuliskan jawabanmu terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const elapsedMs = Math.max(200, Math.round(Date.now() - questionStartRef.current));

    try {
      const res = await onSubmitAnswer({
        questionId: activeQuestion.question_id,
        submittedAnswer: answer,
        responseTimeMs: elapsedMs,
      });
      setLastFeedback({
        evidence: res.evidence,
        completed: res.completed,
        hasNext: Boolean(res.next_question),
      });
    } catch (err: unknown) {
      setErrorMsg((err as Error).message || 'Gagal mengirim jawaban.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleContinueNext = () => {
    if (lastFeedback?.completed) {
      onFinishToDiagnosis();
      return;
    }
    setLastFeedback(null);
  };

  const answeredCount = session.evidence.length;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* Assessment Progress Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {session.retest_mode ? 'Mode Uji Ulang Konsep (Retest)' : 'Asesmen Diagnostik Adaptif'}
            <span aria-hidden="true"> · </span>
            <span>{session.setup.education_level}</span>
            <span aria-hidden="true"> · </span>
            <span>{session.setup.grade}</span>
          </p>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            {activeQuestion ? activeQuestion.concept_name : 'Evaluasi Jawaban'}
          </h1>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-600 font-mono tabular-nums">
          <span>Bukti tercatat: {answeredCount}</span>
          {session.question_queue_remaining > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>Estimasi sisa: {session.question_queue_remaining} soal</span>
            </>
          )}
        </div>
      </div>

      {/* Feedback State after submitting current question */}
      {lastFeedback ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            {lastFeedback.evidence.is_correct ? (
              <CheckCircle2 className="h-6 w-6 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <XCircle className="h-6 w-6 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <p className="font-display text-lg font-bold text-slate-900">
                {lastFeedback.evidence.is_correct
                  ? 'Jawaban Kamu Tepat'
                  : 'Jawaban Perlu Ditinjau Kembali'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Klasifikasi diagnostik:{' '}
                <span className="font-medium text-slate-800">
                  {formatErrorType(lastFeedback.evidence.error_classification)}
                </span>
                {lastFeedback.evidence.implicated_concept_id &&
                  !lastFeedback.evidence.is_correct && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>
                        Prasyarat terkait yang akan diselidiki:{' '}
                        <span className="font-mono text-slate-800">
                          {lastFeedback.evidence.implicated_concept_id}
                        </span>
                      </span>
                    </>
                  )}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
            <p className="text-xs font-medium text-slate-500">Pembahasan Konsep</p>
            <p className="text-sm text-slate-800 leading-relaxed">
              {lastFeedback.evidence.explanation}
            </p>
          </div>

          {lastFeedback.evidence.error_classification === 'guessing_risk' && (
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900">
              Kamu menjawab sangat cepat. Sistem tidak langsung menyimpulkan penguasaan penuh dari
              satu jawaban dan akan memberikan soal verifikasi tambahan.
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onOpenTutorWithContext(lastFeedback.evidence.concept_id)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[44px]"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              <span>Tanyakan Langkah Ini ke Tutor AI</span>
            </button>

            <button
              type="button"
              onClick={handleContinueNext}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 min-h-[44px]"
            >
              <span>
                {lastFeedback.completed
                  ? 'Lihat Hasil Diagnosis Lengkap'
                  : 'Lanjut ke Soal Berikutnya'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        activeQuestion && (
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 text-xs text-slate-500">
              <span>
                Soal <span className="font-mono">{activeQuestion.question_id}</span>
                <span aria-hidden="true"> · </span>
                Tingkat:{' '}
                {activeQuestion.difficulty === 'target'
                  ? 'Topik Target'
                  : activeQuestion.difficulty === 'intermediate'
                    ? 'Prasyarat Menengah'
                    : 'Fondasi Dasar'}
              </span>
              {activeQuestion.is_retest && (
                <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Soal Baru Uji Ulang
                </span>
              )}
            </div>

            <p className="text-base sm:text-lg text-slate-900 font-medium leading-relaxed">
              {activeQuestion.question_text}
            </p>

            {activeQuestion.answer_type === 'multiple_choice' && activeQuestion.options ? (
              <div className="space-y-3" role="radiogroup" aria-label="Pilihan jawaban">
                {activeQuestion.options.map((opt) => {
                  const checked = selectedOption === opt.value;
                  return (
                    <label
                      key={opt.id}
                      className={`flex items-center gap-3 p-4 rounded-lg border cursor-pointer transition-colors min-h-[48px] ${
                        checked
                          ? 'border-blue-700 bg-blue-50/40'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`q_${activeQuestion.question_id}`}
                        value={opt.value}
                        checked={checked}
                        onChange={() => setSelectedOption(opt.value)}
                        className="h-4 w-4 text-blue-700 focus:ring-blue-600"
                      />
                      <span className="font-mono text-xs font-semibold text-slate-500 w-5">
                        {opt.id}.
                      </span>
                      <span className="text-sm sm:text-base text-slate-900">{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <div>
                <label
                  htmlFor="numerical-answer"
                  className="block text-sm font-medium text-slate-700 mb-2"
                >
                  Jawaban Angka
                </label>
                <input
                  id="numerical-answer"
                  type="text"
                  inputMode="decimal"
                  value={numericalInput}
                  onChange={(e) => setNumericalInput(e.target.value)}
                  placeholder="Ketik jawabanmu di sini..."
                  className="w-full sm:max-w-md rounded-lg border border-slate-300 px-4 py-3 font-mono text-base text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none min-h-[44px]"
                />
                {activeQuestion.unit_hint && (
                  <p className="mt-2 text-xs text-slate-500 flex items-center gap-1.5">
                    <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{activeQuestion.unit_hint}</span>
                  </p>
                )}
              </div>
            )}

            {errorMsg && (
              <p role="alert" className="text-sm text-rose-700">
                {errorMsg}
              </p>
            )}

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onOpenTutorWithContext(activeQuestion.concept_id)}
                className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 min-h-[44px]"
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                <span>Bingung cara mengerjakannya? Tanya Tutor AI</span>
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 min-h-[44px]"
              >
                <span>{submitting ? 'Memeriksa Jawaban...' : 'Periksa Jawaban'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        )
      )}
    </div>
  );
}
