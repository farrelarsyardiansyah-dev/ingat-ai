import { useState } from 'react';
import { ArrowRight, GitBranch, Layers, RefreshCw, SearchCheck } from 'lucide-react';
import { StatusIndicator } from '../components/StatusIndicator';
import type { ConceptStatus } from '../../shared/types';

interface LandingPageProps {
  onStartSetup: () => void;
  onResumeLastSession?: () => void;
  hasLastSession: boolean;
}

interface SampleNode {
  id: string;
  name: string;
  layerLabel: string;
  status: ConceptStatus;
  evidenceText: string;
  insight: string;
}

const SAMPLE_TRACE_NODES: SampleNode[] = [
  {
    id: 'simple_interest',
    name: 'Perhitungan Bunga Tunggal',
    layerLabel: 'Topik Target',
    status: 'DEVELOPING',
    evidenceText: 'Jawaban: Rp2.000.000 (seharusnya Rp200.000)',
    insight:
      'Siswa sudah paham rumus B = M₀ × i × t dan memasukkan modal serta waktu dengan benar, namun hasil akhir meleset 10× lipat.',
  },
  {
    id: 'percentage_to_decimal',
    name: 'Konversi Persentase ke Desimal',
    layerLabel: 'Prasyarat Kunci',
    status: 'LEARNING_GAP',
    evidenceText: '2 bukti konsisten: 5% ditulis 0,5 dan 8% ditulis 0,8',
    insight:
      'Titik terputus ditemukan di sini: siswa menggeser koma 1 langkah (÷ 10) bukan 2 langkah (÷ 100). Remedial dimulai dari konsep ini.',
  },
  {
    id: 'decimal_numbers',
    name: 'Nilai Tempat Desimal',
    layerLabel: 'Fondasi Dasar',
    status: 'MASTERED',
    evidenceText: '2 jawaban benar · Paham perbedaan 0,5 dan 0,05 saat dijelaskan pecahan',
    insight:
      'Fondasi nilai tempat sudah dikuasai. Siswa tidak perlu mengulang dari awal, cukup memperbaiki aturan konversi persen.',
  },
];

export function LandingPage({
  onStartSetup,
  onResumeLastSession,
  hasLastSession,
}: LandingPageProps) {
  const [selectedSampleId, setSelectedSampleId] = useState<string>('percentage_to_decimal');
  const activeSample =
    SAMPLE_TRACE_NODES.find((n) => n.id === selectedSampleId) ?? SAMPLE_TRACE_NODES[1];

  return (
    <div>
      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-slate-500 mb-4">
              Matematika SMA/SMK · Kurikulum Merdeka · Diagnosis Berbasis Bukti
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] text-balance mb-5">
              Temukan di mana pemahamanmu terputus. Mulai belajar dari sana.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
              Kesulitan mengerjakan soal Bunga Tunggal sering kali bukan karena lupa rumusnya—melainkan
              celah pada konsep prasyarat seperti mengubah 5% menjadi desimal atau menyamakan satuan bulan
              ke tahun. ingat.ai melacak pemahamanmu ke belakang untuk menemukan akar masalahnya.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onStartSetup}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <span>Mulai Diagnosis</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              {hasLastSession && onResumeLastSession && (
                <button
                  type="button"
                  onClick={onResumeLastSession}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors min-h-[44px]"
                >
                  Lanjutkan Sesi Terakhir
                </button>
              )}
            </div>

            <p className="mt-5 text-xs text-slate-500">
              Tanpa wajib daftar akun · Sesi anonim langsung jalan · Fokus awal: Bunga Tunggal
            </p>
          </div>

          {/* Interactive Example Learning-Gap Tracing Preview */}
          <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <div>
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Contoh Pelacakan Celah Prasyarat
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Klik tiap konsep untuk melihat cara sistem membaca bukti jawaban
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-500 tabular-nums">3 Simpul Contoh</span>
              </div>

              <div className="mt-5 space-y-3">
                {SAMPLE_TRACE_NODES.map((node, index) => {
                  const isSelected = node.id === activeSample.id;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setSelectedSampleId(node.id)}
                      className={`w-full text-left p-4 rounded-lg border transition-colors ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/40'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-slate-500">
                          0{index + 1}. {node.layerLabel}
                        </span>
                        <StatusIndicator status={node.status} />
                      </div>
                      <p className="font-display font-semibold text-slate-900 text-sm mt-1">
                        {node.name}
                      </p>
                      <p className="font-mono text-xs text-slate-500 mt-1 tabular-nums">
                        {node.evidenceText}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-200">
              <p className="text-xs font-medium text-slate-500 mb-1">
                Interpretasi Bukti ({activeSample.name})
              </p>
              <p className="text-sm text-slate-700 leading-relaxed">{activeSample.insight}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Core Value Proposition Comparison */}
      <section className="border-t border-slate-200 bg-white py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
              Bukan sekadar memberi kunci jawaban atau menjelaskan ulang topik yang sama
            </h2>
            <p className="text-slate-600 mt-3 leading-relaxed">
              ingat.ai memisahkan validasi jawaban objektif dari percakapan AI sehingga setiap
              rekomendasi belajar berdiri di atas bukti nyata.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-xl border border-slate-200 bg-slate-50/60">
              <p className="text-xs font-medium text-slate-500 mb-2">Platform Belajar Biasa</p>
              <p className="font-display text-lg font-semibold text-slate-900 mb-3">
                “Ini jawaban yang benar.”
              </p>
              <p className="text-sm text-slate-600 leading-relaxed">
                Hanya menandai benar atau salah di akhir kuis tanpa membedakan antara salah hitung dan
                miskonsepsi konsep prasyarat.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-slate-50/60">
              <p className="text-xs font-medium text-slate-500 mb-2">Tutor AI Generik</p>
              <p className="font-display text-lg font-semibold text-slate-900 mb-3">
                “Ini penjelasan materi Bunga Tunggal.”
              </p>
              <p className="text-sm text-slate-600 leading-relaxed">
                Cenderung langsung mengulang definisi topik utama padahal hambatan siswa ada pada
                pecahan, desimal, atau persentase.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-blue-200 bg-blue-50/30">
              <p className="text-xs font-medium text-blue-700 mb-2">Pendekatan ingat.ai</p>
              <p className="font-display text-lg font-semibold text-slate-900 mb-3">
                “Konsep ini yang belum kamu pahami, dan ini langkah awalnya.”
              </p>
              <p className="text-sm text-slate-700 leading-relaxed">
                Melacak ke belakang lewat peta prasyarat, memverifikasi dengan soal adaptif, lalu
                memulai remedial tepat dari titik terputus terdalam.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="border-t border-slate-200 py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                Bagaimana Diagnosis Bekerja
              </h2>
              <p className="text-slate-600 mt-2 max-w-xl">
                Empat tahapan terukur dari pemetaan topik hingga uji ulang untuk memastikan celah benar-benar tertutup.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartSetup}
              className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              <span>Coba Asesmen Sekarang</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <SearchCheck className="h-5 w-5 text-blue-700 mb-4" aria-hidden="true" />
              <h3 className="font-display font-semibold text-slate-900 mb-2">
                01. Asesmen Adaptif
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Sistem menguji topik target dengan pilihan ganda & isian angka. Jawaban divalidasi
                objektif di backend untuk mendeteksi pola kesalahan.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <GitBranch className="h-5 w-5 text-blue-700 mb-4" aria-hidden="true" />
              <h3 className="font-display font-semibold text-slate-900 mb-2">
                02. Pelacakan Graf Prasyarat
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Saat muncul indikasi miskonsepsi, mesin diagnostik menelusuri konsep prasyarat ke
                belakang dan membedakan salah hitung dari celah konsep.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <Layers className="h-5 w-5 text-blue-700 mb-4" aria-hidden="true" />
              <h3 className="font-display font-semibold text-slate-900 mb-2">
                03. Tutor AI & Peta Celah
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Tutor AI menggali langkah berpikirmu dalam Bahasa Indonesia, sementara Peta Celah
                menunjukkan status Dikuasai, Berkembang, atau Celah Pemahaman.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <RefreshCw className="h-5 w-5 text-blue-700 mb-4" aria-hidden="true" />
              <h3 className="font-display font-semibold text-slate-900 mb-2">
                04. Remedial & Uji Ulang
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Belajar dimulai dari prasyarat terawal yang belum tuntas, dilanjutkan soal retest baru
                untuk memperbarui status di peta & dasbor.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
