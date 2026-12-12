# ingat.ai — AI-Powered Learning Gap Detection Platform

**"Temukan di mana pemahamanmu terputus. Mulai belajar dari sana."**

ingat.ai adalah platform diagnostik pendidikan yang membantu siswa SMA/SMK menemukan akar penyebab kesulitan belajar melalui pelacakan mundur (*backward prerequisite tracing*) pada graf pengetahuan, asesmen adaptif tervalidasi server, percakapan Socratic dengan Gemini AI, Peta Celah Belajar, pembelajaran remedial personal, serta uji ulang (*retest*).

---

## Fitur Utama (MVP — Matematika SMA/SMK: Bunga Tunggal)

1. **Alur Diagnosis Lengkap Tanpa Login Wajib**
   - Pengaturan belajar (jenjang SMA/SMK, kelas, mata pelajaran Matematika, Kurikulum Merdeka, topik Bunga Tunggal).
2. **Mesin Asesmen Adaptif & Validasi Server-Side**
   - Soal pilihan ganda dan isian angka (mendukung format Indonesia seperti `0,05` dan `200.000`).
   - Kunci jawaban disimpan eksklusif di server dan tidak pernah dikirim ke browser.
   - Membedakan **miskonsepsi konsep** (mis. mengubah `5%` menjadi `0,5`), **kesalahan hitung aritmetika**, **kurang teliti membaca soal**, serta **risiko tebakan cepat** (`< 1,8 detik` atau hanya 1 jawaban benar).
3. **Knowledge Graph Prasyarat (Kurikulum Merdeka)**
   - Graf DAG terstruktur dari aritmetika dasar, pecahan/desimal, rasio & persentase, variabel & substitusi aljabar, hingga perhitungan Bunga Tunggal.
   - Barisan Aritmetika dimodelkan sebagai konsep terkait/pengayaan (*extension*), bukan prasyarat wajib.
4. **Tutor AI Socratic & Ringkasan Berbasis Bukti (`@google/genai`)**
   - Integrasi server-side menggunakan `gemini-4-hydrogen` dengan output JSON tervalidasi `zod` dan pembatasan ID konsep terhadap graf resmi.
5. **Peta Celah Belajar (Learning Gap Map)**
   - Visualisasi status konsep (`MASTERED`, `DEVELOPING`, `LEARNING_GAP`, `NOT_TESTED`) beserta keyakinan dan bukti soal.
6. **Remedial Terarah, Uji Ulang (Retest), & Progres Lokal**
   - Remedial dimulai dari prasyarat terdalam yang belum tuntas, menyediakan contoh langkah demi langkah dan latihan interaktif, lalu membuka soal retest baru (tidak mengulang soal yang sama) dan menyimpan riwayat di `localStorage`.

---

## Arsitektur & Struktur Proyek

```text
├── server.ts                            # Entry point Express + Vite dev / production static server
├── shared/types.ts                      # Tipe data bersama frontend & backend
├── server/
│   ├── data/
│   │   ├── knowledgeGraph.ts            # Graf prasyarat Kurikulum Merdeka (Bunga Tunggal)
│   │   ├── questionBank.ts              # Bank soal diagnostik, retest, & aturan distraktor
│   │   └── remedialFallback.ts          # Panduan referensi kurikulum (mode offline eksplisit)
│   └── services/
│       ├── KnowledgeGraphService.ts     # Validasi DAG & backward prerequisite traversal
│       ├── DiagnosisService.ts          # Penilaian deterministik & aturan status penguasaan
│       ├── AssessmentService.ts         # Pemilihan soal adaptif & retest non-duplikat
│       ├── GeminiService.ts             # Integrasi server-side @google/genai + validasi skema
│       ├── RemediationService.ts        # Layanan materi remedial
│       ├── SessionService.ts            # Manajemen sesi belajar
│       └── ProgressService.ts           # Pembentuk peta celah & ringkasan progres
├── src/
│   ├── App.tsx                          # Orkestrasi alur 8 halaman siswa
│   ├── components/                      # AppLayout & StatusIndicator
│   ├── lib/                             # api.ts & storage.ts (localStorage)
│   └── pages/                           # Landing, Setup, Assessment, Tutor, Diagnosis, Map, Remedial, Progress
├── tests/diagnostic.test.ts             # Pengujian skenario TC-01 s.d. TC-08
├── Dockerfile                           # Konfigurasi container siap Google Cloud Run
└── .env.example                         # Contoh variabel lingkungan (tanpa rahasia)
```

---

## Menjalankan Secara Lokal

1. **Instal dependensi**
   ```bash
   npm install
   ```
2. **Siapkan variabel lingkungan**
   Salin `.env.example` menjadi `.env` (jangan pernah commit `.env` ke GitHub):
   ```bash
   cp .env.example .env
   ```
   Isi `GEMINI_API_KEY` dengan kunci Gemini Anda.
3. **Jalankan server pengembangan**
   ```bash
   npm run dev
   ```
   Aplikasi berjalan di `http://localhost:3000`.
4. **Jalankan pengujian otomatis & pemeriksaan tipe**
   ```bash
   npm test
   npm run lint
   npm run build
   ```

---

## Panduan Deployment ke Google Cloud Run (Pemula)

1. **Pilih Project Google Cloud**
   - Masuk ke [Google Cloud Console](https://console.cloud.google.com/) dan pilih project yang terhubung dengan akun penagihan / kredit DevFest Anda.
   - Pastikan kredit aktif di menu **Billing > Credits** (Cloud Run memiliki kuota gratis bulanan, namun pastikan pemakaian API Gemini dan Cloud Run dipantau).
2. **Aktifkan API yang Dibutuhkan**
   - Aktifkan **Cloud Run Admin API**, **Cloud Build API**, dan **Secret Manager API**.
3. **Simpan `GEMINI_API_KEY` Secara Aman**
   ```bash
   printf "ISI_API_KEY_ANDA" | gcloud secrets create GEMINI_API_KEY --data-file=-
   ```
4. **Build & Deploy ke Cloud Run**
   ```bash
   gcloud run deploy ingat-ai \
     --source . \
     --region asia-southeast1 \
     --allow-unauthenticated \
     --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest" \
     --set-env-vars="GEMINI_MODEL=gemini-4-hydrogen"
   ```
5. **Verifikasi Layanan**
   - Buka URL publik yang diberikan oleh Cloud Run (`https://ingat-ai-....run.app`).
   - Cek endpoint kesehatan: `/api/health`.
   - Pantau log melalui **Cloud Run > ingat-ai > Logs** jika terjadi kendala.
