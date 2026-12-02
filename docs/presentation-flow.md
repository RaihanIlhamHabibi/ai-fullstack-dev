# Panduan Presentasi ATS AI

Dokumen ini berisi narasi, alur demo, arsitektur, dan cuplikan kode untuk
mempresentasikan proyek ATS AI. Perkiraan durasi: **7–10 menit**.

## 1. Pembuka: masalah dan solusi

**Narasi:**

> Proses screening CV secara manual memakan waktu dan sulit dibandingkan secara
> konsisten. Aplikasi ini membantu HR mengelola lowongan, mengekstrak teks CV,
> lalu membandingkan isi CV dengan requirement lowongan menggunakan LLM. AI
> memberi skor, ringkasan, dan bukti per requirement; keputusan akhir tetap
> dibuat oleh HR.

Sistem memiliki dua area:

- **Portal kandidat** untuk melihat lowongan, masuk dengan akun kandidat, melamar
  menggunakan PDF, dan melihat status lamaran.
- **Portal HR** untuk membuat lowongan, meninjau kandidat, melihat hasil analisis,
  memperbarui status, dan meminta analisis ulang jika proses gagal.

## 2. Arsitektur singkat

```mermaid
flowchart LR
  C[Kandidat / HR] --> W[Next.js :3000]
  W -->|GET data| A[Hono API :8787]
  W -->|mutasi browser| P[Next.js same-origin proxy]
  P --> A
  A --> D[(SQLite + Drizzle)]
  A --> X[Ekstraksi teks PDF]
  X --> A
  A --> L[LLM provider: Gemini / OpenRouter / mock]
  L --> A
```

| Lapisan | Teknologi dan tanggung jawab |
| --- | --- |
| Web | Next.js App Router, React, TypeScript, Tailwind |
| API | Hono, validasi input menggunakan Zod |
| Database | SQLite dengan Drizzle ORM dan migrasi |
| Dokumen | `unpdf` mengekstrak text layer dari CV PDF |
| AI | Provider Gemini, OpenRouter, atau mock offline |

Frontend berjalan di `http://localhost:3000`; API di `http://localhost:8787`.
Health check API tersedia di `/api/health`.

## 3. Alur HR membuat lowongan

1. HR login ke `/hr/login` menggunakan satu akun yang dikonfigurasi melalui
   `HR_ADMIN_EMAIL` dan `HR_ADMIN_PASSWORD`. Kredensial tidak disimpan di source code.
2. Sesi dibuat sebagai cookie `HttpOnly`, `SameSite=Lax` (dan `Secure` di production),
   sementara API hanya menyimpan hash token selama maksimal 8 jam.
3. Halaman HR dan endpoint privat API memvalidasi sesi sebelum menampilkan atau mengubah
   data kandidat.
4. HR membuka dashboard dan memilih **Buat lowongan baru**.
5. HR mengisi judul, deskripsi, serta informasi opsional seperti tanggung jawab,
   ketentuan tambahan, dan benefit.
6. HR menambahkan requirement dan jenisnya: **Wajib**, **Opsional**, atau
   **Point Plus**.
7. Form mengirim `POST /api/jobs` melalui proxy Next.js.
8. API memvalidasi data dan menyimpan lowongan serta requirement dalam satu
   transaksi database.
9. Lowongan baru langsung muncul di daftar kandidat.

Cuplikan pengiriman data dari form:

```ts
await requestJson('/api/backend/jobs', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    title,
    description,
    responsibilities,
    additionalConditions,
    benefits,
    requirements,
  }),
});
```

Sumber: [`CreateJobForm.tsx`](../apps/web/src/components/CreateJobForm.tsx) dan
[`jobs.ts`](../apps/api/src/routes/jobs.ts).

## 4. Alur kandidat melihat lowongan dan login

1. Kandidat dapat melihat daftar lowongan tanpa login.
2. Saat membuka `/jobs/:id`, server memeriksa cookie sesi kandidat.
3. Jika belum login, kandidat diarahkan ke `/candidate/login` dengan URL lowongan
   tujuan disimpan sebagai `next`.
4. Login memeriksa email dan password terhadap akun demo yang password-nya
   disimpan sebagai hash. API membuat token acak, menyimpan hash token di database,
   lalu mengirim cookie `HttpOnly`, `SameSite=Lax`, dengan masa berlaku 7 hari.
5. Sesudah login, kandidat kembali ke lowongan yang dipilih. Nama dan email pada
   form lamaran berasal dari akun dan tidak dapat diubah pada form itu.

Cuplikan penjagaan halaman detail:

```ts
const loginUrl = `/candidate/login?next=${encodeURIComponent(`/jobs/${id}`)}`;
const token = (await cookies()).get('ats_candidate_session')?.value;

if (!token) redirect(loginUrl);

const candidateAccount = await getCandidateAccount(token);
```

Sumber: [`jobs/[id]/page.tsx`](../apps/web/src/app/jobs/[id]/page.tsx),
[`candidate-auth.ts`](../apps/api/src/routes/candidate-auth.ts), dan
[`CandidateLoginForm.tsx`](../apps/web/src/components/CandidateLoginForm.tsx).

## 5. Alur kandidat mengirim CV

1. Kandidat memilih file CV PDF dan mengirim form lamaran.
2. Web mengirim multipart form ke `POST /api/jobs/:id/apply` melalui proxy
   same-origin `/api/backend/*`.
3. API memvalidasi lowongan, identitas, ukuran file (maksimal 5 MB), dan
   signature PDF `%PDF-`; validasi tidak hanya mengandalkan MIME type browser.
4. `unpdf` mengekstrak text layer. PDF rusak atau PDF scan tanpa teks yang cukup
   ditolak dengan pesan yang jelas.
5. API menyimpan lamaran dengan `analysisStatus: 'pending'`, menjadwalkan analisis
   di latar belakang, lalu segera mengembalikan HTTP `201`.

Cuplikan inti setelah file divalidasi:

```ts
const resumeText = await extractPdfText(buffer);
const resumeStorageKey = await saveResume(
  deps.resumeStoragePath,
  candidateId,
  buffer,
);

await db.insert(candidates).values({
  id: candidateId,
  jobId: id,
  name: parsed.data.name,
  email: parsed.data.email,
  resumeFileName: file.name || 'cv.pdf',
  resumeStorageKey,
  resumeText,
  analysisStatus: 'pending',
});

scheduleAnalysis(deps.analysis, candidateId);
```

Sumber: [`ApplyForm.tsx`](../apps/web/src/components/ApplyForm.tsx),
[`jobs.ts`](../apps/api/src/routes/jobs.ts), dan
[`pdf.ts`](../apps/api/src/services/pdf.ts).

## 6. Alur analisis AI

1. `analyzeCandidate` memuat lamaran, lowongan, dan daftar requirement dari
   database.
2. Backend mengirim judul, deskripsi, requirement, dan maksimal 12.000 karakter
   teks CV ke provider LLM.
3. Instruksi AI meminta satu verdict untuk setiap requirement:
   `met`, `partial`, atau `not_met`, disertai bukti berupa kutipan langsung dari CV.
4. Output diperiksa dengan skema Zod. Requirement yang hilang direkonsiliasi;
   bukti dikosongkan jika tidak dapat diverifikasi sebagai kutipan CV.
5. Jika provider gagal sementara, sistem mencoba ulang dengan timeout dan
   exponential backoff. Jika tetap gagal, status dan pesan error dicatat agar HR
   dapat menjalankan analisis ulang.
6. Jika sukses, skor, ringkasan, profil, dan hasil tiap requirement disimpan dalam
   transaksi database.

Contoh bentuk hasil analisis:

```json
{
  "profile": {
    "name": "Nama Kandidat",
    "years_experience": 2,
    "skills": ["React", "TypeScript"],
    "education": "S1 Informatika"
  },
  "requirements": [
    {
      "index": 0,
      "requirement": "Pengalaman menggunakan React",
      "verdict": "met",
      "evidence": "Mengembangkan antarmuka menggunakan React."
    }
  ],
  "summary": "Kandidat sesuai dengan sebagian besar requirement utama.",
  "score": 82
}
```

Bobot yang diinstruksikan ke LLM: **Wajib = 5**, **Diutamakan = 3**,
**Opsional = 1**. **Point Plus** dapat menambah skor jika terpenuhi dan tidak
mengurangi skor jika tidak terpenuhi. Provider `mock` memakai heuristik keyword
untuk demo offline; hasilnya bukan penilaian semantik setara provider LLM nyata.

Sumber: [`analyze.ts`](../apps/api/src/services/analyze.ts),
[`llm/index.ts`](../apps/api/src/services/llm/index.ts),
[`llm/prompt.ts`](../apps/api/src/services/llm/prompt.ts), dan
[`analysis.ts`](../apps/api/src/schemas/analysis.ts).

## 7. Alur HR meninjau hasil

1. Dashboard HR menampilkan kandidat untuk setiap lowongan. Kandidat dengan skor
   tertinggi tampil lebih dulu; analisis pending/gagal tanpa skor berada di bawah.
2. Saat analisis masih pending, halaman memperbarui data secara otomatis.
3. HR membuka detail untuk melihat skor, ringkasan AI, profil, verdict per
   requirement, dan bukti dari CV. HR dapat mengunduh PDF asli jika berkas tersedia.
4. Jika minimal **3 requirement Wajib** memiliki verdict `not_met`, sistem
   menampilkan rekomendasi untuk mempertimbangkan penolakan.
5. Rekomendasi tidak mengubah status otomatis. HR tetap memilih status
   `new`, `shortlisted`, atau `rejected`.
6. Jika analisis gagal, HR dapat menekan **Analisis ulang**.

Cuplikan aturan rekomendasi:

```ts
return analysisStatus === 'success' && notMetMustRequirementCount >= 3;
```

Sumber: [`recommendation.ts`](../apps/api/src/services/recommendation.ts),
[`candidates.ts`](../apps/api/src/routes/candidates.ts), dan
[`hr/candidates/[id]/page.tsx`](../apps/web/src/app/hr/candidates/[id]/page.tsx).

## 8. Alur kandidat melihat status

1. Kandidat membuka **Status lamaran**.
2. API memvalidasi cookie sesi dan hanya mengambil lamaran yang email-nya cocok
   dengan akun kandidat.
3. Kandidat melihat nama lowongan dan status proses HR.
4. Skor, verdict requirement, dan analisis internal HR tidak dikirim ke halaman
   kandidat.

Endpoint utama: `GET /api/candidate-auth/applications`.

## 9. Urutan demo yang disarankan

1. Tunjukkan daftar lowongan di `http://localhost:3000/jobs`.
2. Buka salah satu lowongan tanpa sesi; tunjukkan bahwa halaman meminta login.
3. Login menggunakan akun demo yang sudah dibuat oleh `pnpm seed`.
4. Tunjukkan halaman kembali ke lowongan dan unggah CV PDF berbasis teks.
5. Tunjukkan pesan lamaran berhasil; jelaskan bahwa analisis berlangsung di
   background.
6. Buka portal HR di `/hr`, login dengan kredensial dari `.env`, pilih lowongan,
   lalu buka kandidat.
7. Jelaskan skor, bukti per requirement, status analisis, rekomendasi AI, dan
   tombol unduh PDF asli.
8. Kembali ke portal kandidat dan tunjukkan status lamaran tanpa membocorkan
   penilaian internal AI.

Pastikan API key tidak ditampilkan saat presentasi. Untuk demonstrasi offline,
konfigurasikan `LLM_PROVIDER=mock`; untuk hasil LLM nyata, backend perlu provider
dan API key yang valid.

## 10. Keputusan teknis dan batasan yang perlu dijelaskan

- **Analisis berjalan asynchronous** agar kandidat tidak menunggu LLM pada request
  upload. Konsekuensinya, belum ada antrean job persisten jika proses backend mati.
- **SQLite** membuat proyek mudah dijalankan secara lokal; untuk beban tulis besar,
  database server seperti PostgreSQL lebih sesuai.
- **Satu akun HR dari environment.** Endpoint privat sudah dilindungi, tetapi
  belum ada multi-user, role, MFA, atau rate limiting login.
- **PDF asli disimpan pada disk persisten.** Docker memakai named volume; deployment
  serverless seperti Vercel memerlukan object storage agar berkas bertahan.
- **AI memberi bantuan, bukan keputusan otomatis.** HR memegang keputusan status
  akhir; hasil AI perlu ditinjau manusia.
- **Akun demo bukan kredensial produksi.** Gunakan hanya dengan dataset fiktif.

## 11. Jawaban singkat untuk pertanyaan umum

**Apakah AI tetap bekerja untuk lowongan baru?**

Ya. Analisis mengambil detail lowongan dan requirement dari database saat lamaran
diproses. Setiap lowongan baru yang dibuat HR ikut menjadi konteks penilaian CV.

**Apakah AI otomatis menolak kandidat?**

Tidak. AI memberi rekomendasi jika setidaknya tiga requirement Wajib tidak
terpenuhi. Status tetap ditetapkan HR.

**Apa yang terjadi jika provider AI gagal?**

Lamaran tetap tersimpan. Analisis ditandai gagal dengan pesan error, dan HR dapat
menekan **Analisis ulang**.

**Apakah CV scan dapat dianalisis?**

Saat ini PDF harus memiliki text layer yang cukup. PDF yang hanya berisi gambar
ditolak karena belum ada OCR.
