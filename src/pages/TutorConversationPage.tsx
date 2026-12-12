import { useState, type FormEvent } from 'react';
import { AlertTriangle, ArrowRight, Send, Sparkles } from 'lucide-react';
import type { ChatMessage, SessionSnapshot, StructuredDiagnosisAIOutput } from '../../shared/types';
import { formatConfidence } from '../components/StatusIndicator';

interface TutorConversationPageProps {
  session: SessionSnapshot | null;
  focusConceptId: string;
  conceptNames: Record<string, string>;
  onSendMessage: (message: string, conceptId: string) => Promise<void>;
  onGoToAssessment: () => void;
  onGoToDiagnosis: () => void;
  onGoToRemedial: (conceptId: string) => void;
}

const STARTER_PROMPTS = [
  'Ketika menghitung 5%, saya biasanya mengubahnya menjadi 0,5. Apakah itu benar?',
  'Mengapa lama menabung 6 bulan harus dibagi 12 saat suku bunga tahunan?',
  'Saya masih bingung membedakan Modal Awal (M₀) dan Modal Akhir (Mₜ).',
];

export function TutorConversationPage({
  session,
  focusConceptId,
  conceptNames,
  onSendMessage,
  onGoToAssessment,
  onGoToDiagnosis,
  onGoToRemedial,
}: TutorConversationPageProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  if (!session) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">Tutor AI Membutuhkan Sesi</h1>
        <p className="text-slate-600 mt-2">
          Mulai sesi diagnosis terlebih dahulu agar Tutor AI dapat membaca konteks soal dan bukti
          jawabanmu.
        </p>
      </div>
    );
  }

  const latestInsight: StructuredDiagnosisAIOutput | null =
    [...session.conversation]
      .reverse()
      .find((m) => m.role === 'assistant' && m.structured_insight)?.structured_insight ?? null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setApiError(null);
    try {
      await onSendMessage(trimmed, focusConceptId);
      setInput('');
    } catch (err: unknown) {
      setApiError((err as Error).message || 'Layanan Gemini AI sedang tidak tersedia.');
    } finally {
      setSending(false);
    }
  };

  const handleQuickPrompt = async (promptText: string) => {
    if (sending) return;
    setSending(true);
    setApiError(null);
    try {
      await onSendMessage(promptText, focusConceptId);
    } catch (err: unknown) {
      setApiError((err as Error).message || 'Layanan Gemini AI sedang tidak tersedia.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Percakapan Diagnostik Socratic · Fokus: {conceptNames[focusConceptId] ?? focusConceptId}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
            Diskusi Cara Berpikir dengan Tutor AI
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {session.current_question && (
            <button
              type="button"
              onClick={onGoToAssessment}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[40px]"
            >
              Kembali ke Soal
            </button>
          )}
          <button
            type="button"
            onClick={onGoToDiagnosis}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 min-h-[40px]"
          >
            Lihat Hasil Diagnosis
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Chat Thread */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[480px]">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Riwayat Diskusi</span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {session.conversation.length} pesan
            </span>
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[460px]">
            {session.conversation.length === 0 ? (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-700 leading-relaxed">
                  Halo! Ceritakan langkah yang kamu gunakan saat menghitung Bunga Tunggal atau
                  persentase. Aku tidak hanya memberi jawaban akhir, tetapi membantu menemukan bagian
                  mana yang membuat langkahmu terhenti.
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 mb-2">
                    Atau pilih contoh pertanyaan untuk memulai:
                  </p>
                  <div className="space-y-2">
                    {STARTER_PROMPTS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        disabled={sending}
                        onClick={() => handleQuickPrompt(sp)}
                        className="w-full text-left p-3 rounded-lg border border-slate-200 text-sm text-slate-700 hover:border-blue-400 hover:bg-blue-50/30 transition-colors"
                      >
                        “{sp}”
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              session.conversation.map((msg: ChatMessage) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'student' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                      msg.role === 'student'
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-100 text-slate-900 border border-slate-200'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-xl px-4 py-3 bg-slate-100 border border-slate-200 text-sm text-slate-500">
                  Tutor AI sedang memeriksa alasanmu...
                </div>
              </div>
            )}
          </div>

          {apiError && (
            <div
              role="alert"
              className="mx-4 mb-3 p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-xs sm:text-sm text-rose-800 flex items-start gap-2.5"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">Layanan Gemini AI Tidak Tersedia</p>
                <p className="mt-0.5">{apiError}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-4 border-t border-slate-200 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Jelaskan cara kamu menghitung atau bagian yang membingungkan..."
              className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none min-h-[44px]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Kirim pesan"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 min-h-[44px] whitespace-nowrap shrink-0"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Kirim</span>
            </button>
          </form>
        </div>

        {/* Structured AI Insight Sidebar */}
        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
            <Sparkles className="h-4 w-4 text-blue-700 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Interpretasi Terstruktur AI
            </h2>
          </div>

          {!latestInsight ? (
            <p className="text-sm text-slate-600 leading-relaxed">
              Kirim penjelasan langkah pengerjaanmu di kolom chat. Sistem akan menampilkan dugaan
              miskonsepsi yang terdeteksi serta rekomendasi konsep yang paling relevan tanpa
              menebak tanpa bukti.
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-slate-500">Konsep Terkait</p>
                <p className="font-display font-semibold text-slate-900 mt-0.5">
                  {conceptNames[latestInsight.diagnosis.concept_id] ??
                    latestInsight.diagnosis.concept_id}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Keyakinan analisis: {formatConfidence(latestInsight.diagnosis.confidence)}
                  {latestInsight.diagnosis.evidence_ids.length > 0 && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono">
                        Bukti: {latestInsight.diagnosis.evidence_ids.join(', ')}
                      </span>
                    </>
                  )}
                </p>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">
                {latestInsight.diagnosis.reason}
              </p>

              {latestInsight.misconceptions.length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <p className="text-xs font-medium text-slate-500">Indikasi Miskonsepsi</p>
                  {latestInsight.misconceptions.map((m, idx) => (
                    <div key={idx} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <p className="text-xs font-semibold text-slate-900">{m.description}</p>
                      <p className="text-xs text-slate-600 mt-1">{m.explanation}</p>
                    </div>
                  ))}
                </div>
              )}

              {latestInsight.recommended_actions.length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <p className="text-xs font-medium text-slate-500">Rekomendasi Langkah</p>
                  {latestInsight.recommended_actions.map((act, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {conceptNames[act.concept_id] ?? act.concept_id}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">{act.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onGoToRemedial(act.concept_id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 rounded-md hover:bg-blue-100 shrink-0"
                      >
                        <span>Pelajari</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
