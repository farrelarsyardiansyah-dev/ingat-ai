import { useState, type FormEvent } from 'react';
import { ArrowRight, BookOpen, CheckCircle2 } from 'lucide-react';
import type { StudentSetupInput, SubjectDefinition, TopicDefinition } from '../../shared/types';

interface StudentSetupPageProps {
  subjects: SubjectDefinition[];
  topics: TopicDefinition[];
  onSubmitSetup: (setup: StudentSetupInput) => Promise<void>;
  isSubmitting: boolean;
  errorMessage: string | null;
}

const DIFFICULTY_OPTIONS = [
  'Sulit menentukan langkah awal dari soal cerita',
  'Bingung mengubah persen ke desimal (misal 5% vs 0,5)',
  'Sering keliru menyamakan satuan waktu (bulan vs tahun)',
  'Sangat kesulitan di dasar perhitungan',
  'Ingin menguji kesiapan penuh topik Bunga Tunggal',
];

export function StudentSetupPage({
  subjects,
  topics,
  onSubmitSetup,
  isSubmitting,
  errorMessage,
}: StudentSetupPageProps) {
  const [educationLevel, setEducationLevel] = useState('SMA/SMK');
  const [grade, setGrade] = useState('Kelas X');
  const [subjectId, setSubjectId] = useState('mathematics');
  const [curriculum, setCurriculum] = useState('Kurikulum Merdeka');
  const [topicId, setTopicId] = useState('simple_interest');
  const [perceivedDifficulty, setPerceivedDifficulty] = useState(DIFFICULTY_OPTIONS[0]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSubmitSetup({
      education_level: educationLevel,
      grade,
      subject_id: subjectId,
      curriculum,
      topic_id: topicId,
      perceived_difficulty: perceivedDifficulty,
    });
  };

  const selectedTopic = topics.find((t) => t.topic_id === topicId);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="mb-8">
        <p className="text-xs font-medium text-slate-500 mb-2">
          Langkah Persiapan · Sesi Anonim Tanpa Registrasi
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
          Atur Konteks Belajarmu
        </h1>
        <p className="text-slate-600 mt-2 max-w-2xl">
          Pilih jenjang, mata pelajaran, dan topik yang terasa sulit agar sistem menyusun jalur
          pelacakan prasyarat yang paling relevan.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6"
      >
        {errorMessage && (
          <div
            role="alert"
            className="p-4 rounded-lg border border-rose-200 bg-rose-50 text-sm text-rose-800"
          >
            {errorMessage}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div>
            <label htmlFor="edu-level" className="block text-sm font-medium text-slate-800 mb-2">
              Jenjang Pendidikan
            </label>
            <select
              id="edu-level"
              value={educationLevel}
              onChange={(e) => setEducationLevel(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none min-h-[44px]"
            >
              <option value="SMA/SMK">SMA / SMK</option>
              <option value="SMP" disabled>
                SMP (Rencana Berikutnya)
              </option>
            </select>
          </div>

          <div>
            <label htmlFor="grade-select" className="block text-sm font-medium text-slate-800 mb-2">
              Kelas
            </label>
            <select
              id="grade-select"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none min-h-[44px]"
            >
              <option value="Kelas X">Kelas X</option>
              <option value="Kelas XI">Kelas XI</option>
              <option value="Kelas XII">Kelas XII</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="curriculum-select"
              className="block text-sm font-medium text-slate-800 mb-2"
            >
              Kurikulum Acuan
            </label>
            <select
              id="curriculum-select"
              value={curriculum}
              onChange={(e) => setCurriculum(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none min-h-[44px]"
            >
              <option value="Kurikulum Merdeka">Kurikulum Merdeka</option>
            </select>
          </div>
        </div>

        {/* Subject Selector */}
        <div>
          <span className="block text-sm font-medium text-slate-800 mb-2">Mata Pelajaran</span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {subjects.map((subj) => {
              const selected = subjectId === subj.subject_id;
              return (
                <button
                  key={subj.subject_id}
                  type="button"
                  disabled={!subj.available}
                  onClick={() => setSubjectId(subj.subject_id)}
                  className={`p-3.5 rounded-lg border text-left transition-colors min-h-[44px] flex items-center justify-between ${
                    !subj.available
                      ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                      : selected
                        ? 'border-blue-700 bg-blue-50/40 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span className="text-sm font-medium">{subj.subject_name}</span>
                  {selected && subj.available && (
                    <CheckCircle2 className="h-4 w-4 text-blue-700 shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Topic Selector */}
        <div>
          <span className="block text-sm font-medium text-slate-800 mb-2">Topik Target</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {topics.map((topic) => {
              const selected = topicId === topic.topic_id;
              return (
                <button
                  key={topic.topic_id}
                  type="button"
                  disabled={!topic.available}
                  onClick={() => setTopicId(topic.topic_id)}
                  className={`p-4 rounded-lg border text-left transition-colors ${
                    !topic.available
                      ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                      : selected
                        ? 'border-blue-700 bg-blue-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-blue-700 shrink-0" aria-hidden="true" />
                      <span className="font-display text-sm font-semibold text-slate-900">
                        {topic.topic_name}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{topic.subtitle}</p>
                </button>
              );
            })}
          </div>
          {selectedTopic && (
            <p className="text-xs text-slate-500 mt-2">
              Referensi: {selectedTopic.curriculum_reference}
            </p>
          )}
        </div>

        {/* Perceived Difficulty */}
        <div>
          <label
            htmlFor="perceived-difficulty"
            className="block text-sm font-medium text-slate-800 mb-2"
          >
            Bagian mana yang paling sering membuatmu ragu?
          </label>
          <select
            id="perceived-difficulty"
            value={perceivedDifficulty}
            onChange={(e) => setPerceivedDifficulty(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none min-h-[44px]"
          >
            {DIFFICULTY_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs text-slate-500">
            Asesmen ini adalah alat diagnosis belajar (sekitar 5–7 soal adaptif), bukan ujian nilai
            akademik.
          </p>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
          >
            <span>{isSubmitting ? 'Menyiapkan Sesi...' : 'Mulai Asesmen Diagnostik'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
}
