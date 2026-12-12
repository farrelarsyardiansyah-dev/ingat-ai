import { ArrowRight, RotateCcw, Trash2 } from 'lucide-react';
import type { AssessmentHistoryItem, SessionSnapshot } from '../../shared/types';
import type { LocalProgressStore } from '../lib/storage';
import { StatusIndicator } from '../components/StatusIndicator';

interface ProgressDashboardPageProps {
  localStore: LocalProgressStore;
  activeSession: SessionSnapshot | null;
  conceptNames: Record<string, string>;
  onStartNewAssessment: () => void;
  onOpenRemedial: (conceptId: string) => void;
  onStartRetest: (conceptId: string) => void;
  onOpenMap: () => void;
  onClearProgress: () => void;
}

export function ProgressDashboardPage({
  localStore,
  activeSession,
  conceptNames,
  onStartNewAssessment,
  onOpenRemedial,
  onStartRetest,
  onOpenMap,
  onClearProgress,
}: ProgressDashboardPageProps) {
  const snapshot = activeSession ?? localStore.lastSnapshot;
  const states = snapshot ? Object.values(snapshot.concept_states) : [];
  const mastered = states.filter((s) => s.status === 'MASTERED');
  const developing = states.filter((s) => s.status === 'DEVELOPING');
  const gaps = states.filter((s) => s.status === 'LEARNING_GAP');
  const remediatedIds = snapshot?.remediated_concept_ids ?? [];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Penyimpanan Lokal Browser · Sesi Anonim (Tanpa Sinkronisasi Lintas Perangkat)
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            Dasbor Progres Belajar
          </h1>
        </div>
        <div className="flex flex-wrap gap-3">
          {localStore.history.length > 0 && (
            <button
              type="button"
              onClick={onClearProgress}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[40px]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hapus Riwayat Lokal</span>
            </button>
          )}
          <button
            type="button"
            onClick={onStartNewAssessment}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 min-h-[40px]"
          >
            <span>Mulai Diagnosis Baru</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Sesi Asesmen</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {localStore.history.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Konsep Dikuasai</p>
          <p className="font-mono text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            {mastered.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Konsep Berkembang</p>
          <p className="font-mono text-2xl font-bold text-amber-700 mt-1 tabular-nums">
            {developing.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Celah Terdeteksi</p>
          <p className="font-mono text-2xl font-bold text-rose-700 mt-1 tabular-nums">
            {gaps.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 col-span-2 lg:col-span-1">
          <p className="text-xs text-slate-500">Remedial Selesai</p>
          <p className="font-mono text-2xl font-bold text-blue-700 mt-1 tabular-nums">
            {remediatedIds.length}
          </p>
        </div>
      </div>

      {!snapshot ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Belum Ada Riwayat Belajar Tersimpan
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Mulai diagnosis pertamamu pada topik Bunga Tunggal untuk mencatat status pemahaman dan
            riwayat remedial secara otomatis di browser ini.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Concept Status Overview */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Status Konsep Terkini
              </h2>
              {activeSession && (
                <button
                  type="button"
                  onClick={onOpenMap}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-800"
                >
                  Lihat Peta Lengkap
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-200">
              {[...gaps, ...developing, ...mastered].length === 0 ? (
                <div className="p-6 text-sm text-slate-500">
                  Belum ada soal yang diselesaikan pada sesi terakhir.
                </div>
              ) : (
                [...gaps, ...developing, ...mastered].map((st) => (
                  <div
                    key={st.concept_id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-display font-semibold text-sm text-slate-900">
                          {conceptNames[st.concept_id] ?? st.concept_id}
                        </span>
                        <StatusIndicator status={st.status} />
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {remediatedIds.includes(st.concept_id)
                          ? 'Materi remedial selesai · Siap/telah diuji ulang'
                          : st.confidence_note}
                      </p>
                    </div>

                    {activeSession && st.status !== 'MASTERED' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenRemedial(st.concept_id)}
                          className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 rounded-md hover:bg-blue-100"
                        >
                          Remedial
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartRetest(st.concept_id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          <span>Retest</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Column: Recent Activity & Previous Assessment History */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
                Aktivitas Terbaru
              </h2>
              {localStore.recentActivity.length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada aktivitas tercatat.</p>
              ) : (
                <ul className="space-y-3">
                  {localStore.recentActivity.slice(0, 8).map((act) => (
                    <li
                      key={act.id}
                      className="text-xs text-slate-700 pb-3 border-b border-slate-100 last:border-b-0 last:pb-0"
                    >
                      <p>{act.description}</p>
                      <p className="text-slate-400 font-mono mt-0.5">
                        {new Date(act.timestamp).toLocaleString('id-ID')}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
                Riwayat Sesi Sebelumnya
              </h2>
              <div className="space-y-3">
                {localStore.history.map((item: AssessmentHistoryItem) => (
                  <div
                    key={item.session_id}
                    className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span>{item.topic_name}</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {item.answered_count} soal
                      </span>
                    </div>
                    <p className="text-slate-600 font-mono tabular-nums">
                      Dikuasai: {item.mastered_count} · Berkembang: {item.developing_count} · Celah:{' '}
                      {item.learning_gap_count}
                    </p>
                    {item.earliest_gap_name && (
                      <p className="text-rose-700">Akar celah: {item.earliest_gap_name}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
