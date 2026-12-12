import type { RemedialContent } from '../../shared/types.ts';

interface StaticRemedialEntry {
  concept_explanation: string;
  why_it_matters: string;
  everyday_analogy: string;
  worked_example: {
    problem: string;
    step_by_step_solution: string[];
    final_answer: string;
  };
  practice_questions: RemedialContent['practice_questions'];
}

export const STATIC_REMEDIAL_GUIDES: Record<string, StaticRemedialEntry> = {
  percentage_to_decimal: {
    concept_explanation:
      'Persen (%) artinya "per seratus". Untuk mengubah angka persen menjadi bilangan desimal, bagi angka tersebut dengan 100—artinya geser tanda koma dua langkah ke kiri. Jadi 5% = 5 ÷ 100 = 0,05 (bukan 0,5 karena 0,5 = 50%).',
    why_it_matters:
      'Dalam rumus Bunga Tunggal B = M₀ × i × t, suku bunga i harus diubah menjadi desimal atau pecahan per seratus terlebih dahulu. Kesalahan menggeser koma (misalnya menulis 5% sebagai 0,5) membuat hasil bunga meleset 10 kali lipat!',
    everyday_analogy:
      'Bayangkan uang Rp100.000 terdiri dari 100 lembar seribuan. Kalau kamu mendapat bonus 5%, artinya kamu mendapat 5 bagian dari 100 bagian (5/100 = 0,05), bukan separuhnya (0,5 = 50%).',
    worked_example: {
      problem: 'Ubahlah suku bunga 6% dan 12% menjadi bentuk desimal.',
      step_by_step_solution: [
        'Tulis persen sebagai pecahan berpenyebut 100: 6% = 6/100 dan 12% = 12/100.',
        'Untuk 6/100: geser koma 2 langkah ke kiri dari 6,0 → 0,06.',
        'Untuk 12/100: geser koma 2 langkah ke kiri dari 12,0 → 0,12.',
      ],
      final_answer: '6% = 0,06 dan 12% = 0,12',
    },
    practice_questions: [
      {
        practice_id: 'CUR_P2D_1',
        question_text: 'Bentuk desimal yang benar dari 4% adalah ...',
        options: ['0,4', '0,04', '0,004', '4,0'],
        correct_option: '0,04',
        feedback_correct: 'Tepat! 4% = 4/100 = 0,04.',
        feedback_incorrect: 'Belum tepat. Ingat: persen selalu dibagi 100 (geser koma 2 langkah ke kiri), jadi 4 ÷ 100 = 0,04.',
      },
      {
        practice_id: 'CUR_P2D_2',
        question_text: 'Jika suku bunga adalah 15% per tahun, nilai desimal i yang dimasukkan ke rumus adalah ...',
        options: ['1,5', '0,15', '0,015', '15'],
        correct_option: '0,15',
        feedback_correct: 'Benar! 15% = 15/100 = 0,15.',
        feedback_incorrect: 'Perhatikan nilai tempat: 1,5 sama dengan 150%, sedangkan 15% adalah 15/100 = 0,15.',
      },
    ],
  },
  time_period: {
    concept_explanation:
      'Satuan waktu (t) pada rumus bunga tunggal harus selalu sama dengan satuan periode suku bunga. Jika suku bunga berlaku "per tahun", maka waktu dalam bulan harus dibagi 12 (t = jumlah bulan / 12 tahun).',
    why_it_matters:
      'Banyak siswa keliru mengalikan langsung angka bulan (misalnya 6 bulan dikali 6) padahal suku bunganya per tahun. Menyamakan satuan mencegah kesalahan besar 12 kali lipat.',
    everyday_analogy:
      'Jika tarif sewa kamar adalah Rp1.200.000 per tahun dan kamu hanya menyewa 6 bulan (setengah tahun), tentu kamu membayar 6/12 = 1/2 dari tarif tahunan, bukan 6 kali tarif tahunan.',
    worked_example: {
      problem: 'Nyatakan lama menabung 8 bulan dalam satuan tahun untuk suku bunga tahunan.',
      step_by_step_solution: [
        '1 tahun terdiri atas 12 bulan.',
        'Bentuk pecahan tahun: t = 8 / 12 tahun.',
        'Sederhanakan dengan membagi pembilang dan penyebut dengan 4: 8/12 = 2/3 tahun.',
      ],
      final_answer: 't = 2/3 tahun (atau sekitar 0,67 tahun)',
    },
    practice_questions: [
      {
        practice_id: 'CUR_TIME_1',
        question_text: 'Suku bunga berlaku per tahun. Nilai t untuk menabung selama 6 bulan adalah ...',
        options: ['6 tahun', '0,5 tahun', '0,6 tahun', '2 tahun'],
        correct_option: '0,5 tahun',
        feedback_correct: 'Benar! 6 bulan = 6/12 = 0,5 tahun.',
        feedback_incorrect: 'Ingat 1 tahun = 12 bulan, jadi 6 bulan = 6/12 = 1/2 = 0,5 tahun.',
      },
      {
        practice_id: 'CUR_TIME_2',
        question_text: 'Untuk jangka waktu 3 bulan dengan suku bunga tahunan, pecahan t yang tepat adalah ...',
        options: ['3/10', '3/12 atau 1/4', '3', '12/3'],
        correct_option: '3/12 atau 1/4',
        feedback_correct: 'Tepat sekali! 3/12 tahun = 1/4 tahun.',
        feedback_incorrect: 'Selalu bagi jumlah bulan dengan 12 bulan (bukan 10). Jadi 3/12 = 1/4 tahun.',
      },
    ],
  },
  basic_multiplication: {
    concept_explanation:
      'Saat mengalikan bilangan jutaan dengan desimal seperti 0,05, kamu dapat mengalikan bilangan bulatnya terlebih dahulu lalu membagi 100 (mencoret dua angka nol di belakang) sesuai jumlah angka di belakang koma.',
    why_it_matters:
      'Walaupun rumus dan konversi persen sudah benar, selip hitung perkalian nol atau koma tetap membuat jawaban akhir salah.',
    everyday_analogy:
      'Membagi 100 pada bilangan rupiah ribuan/jutaan sama seperti menutup dua nol terakhir pada uang Rp2.000.000 sehingga tersisa Rp20.000 untuk tiap 1%-nya.',
    worked_example: {
      problem: 'Hitung hasil dari 2.500.000 × 0,04 × 2.',
      step_by_step_solution: [
        'Ubah 0,04 menjadi 4/100: 2.500.000 × (4/100) = 25.000 × 4.',
        'Hitung 25.000 × 4 = 100.000.',
        'Kalikan dengan 2: 100.000 × 2 = 200.000.',
      ],
      final_answer: '200.000',
    },
    practice_questions: [
      {
        practice_id: 'CUR_MUL_1',
        question_text: 'Hasil dari 1.500.000 × 0,04 adalah ...',
        options: ['6.000', '60.000', '600.000', '15.000'],
        correct_option: '60.000',
        feedback_correct: 'Benar! 15.000 × 4 = 60.000.',
        feedback_incorrect: 'Coba coret dua angka nol (÷100) dulu: 15.000 × 4 = 60.000.',
      },
      {
        practice_id: 'CUR_MUL_2',
        question_text: 'Hasil dari 24 × 5 adalah ...',
        options: ['100', '120', '140', '110'],
        correct_option: '120',
        feedback_correct: 'Tepat! (20×5) + (4×5) = 100 + 20 = 120.',
        feedback_incorrect: 'Pecah menjadi (20 × 5) + (4 × 5) = 100 + 20 = 120.',
      },
    ],
  },
};

export function buildCuratedFallbackRemedial(
  conceptId: string,
  conceptName: string,
  description: string,
  nextConcept: { concept_id: string | null; concept_name: string; reason: string }
): RemedialContent {
  const entry = STATIC_REMEDIAL_GUIDES[conceptId];
  if (entry) {
    return {
      remedial_id: `REM_CUR_${conceptId}`,
      concept_id: conceptId,
      concept_name: conceptName,
      source: 'curated_fallback',
      ...entry,
      recommended_next_concept: nextConcept,
    };
  }

  return {
    remedial_id: `REM_CUR_${conceptId}`,
    concept_id: conceptId,
    concept_name: conceptName,
    source: 'curated_fallback',
    concept_explanation: description,
    why_it_matters: `Konsep "${conceptName}" merupakan bagian dari rantai prasyarat untuk memahami dan menghitung Bunga Tunggal secara akurat.`,
    everyday_analogy: `Bayangkan menyusun langkah menghitung tabungan bank secara bertahap: setiap konsep dasar memastikan angka yang dimasukkan ke rumus tidak keliru.`,
    worked_example: {
      problem: `Penerapan langsung konsep "${conceptName}" pada perhitungan sederhana.`,
      step_by_step_solution: [
        'Identifikasi informasi yang diketahui dari soal secara teliti.',
        'Terapkan aturan dasar konsep sebelum melakukan substitusi ke rumus utama.',
        'Periksa kembali satuan dan ketepatan nilai tempat angka.',
      ],
      final_answer: 'Hasil terverifikasi sesuai konsep dasar',
    },
    practice_questions: [
      {
        practice_id: `CUR_GEN_${conceptId}_1`,
        question_text: `Manakah langkah paling aman sebelum menggunakan konsep "${conceptName}" dalam rumus Bunga Tunggal?`,
        options: [
          'Memastikan arti besaran, satuan, dan nilai desimalnya sudah sesuai',
          'Langsung mengalikan semua angka yang terlihat di soal',
          'Mengabaikan satuan bulan atau tahun',
          'Menebak angka perkiraan terdekat',
        ],
        correct_option: 'Memastikan arti besaran, satuan, dan nilai desimalnya sudah sesuai',
        feedback_correct: 'Benar! Memeriksa besaran dan satuan mencegah kesalahan konsep.',
        feedback_incorrect: 'Selalu pastikan arti besaran, satuan, dan bentuk bilangannya sesuai sebelum menghitung.',
      },
    ],
    recommended_next_concept: nextConcept,
  };
}
