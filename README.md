# ATS AI Fullstack — Simple Applicant Tracking System

Aplikasi ATS (Applicant Tracking System) sederhana dengan penyaringan CV berbasis AI.
Ada dua antarmuka:

- **Kandidat** — melihat daftar lowongan; wajib login untuk membuka detail lowongan
  dan melamar dengan mengunggah CV PDF.
- **Akun demo kandidat** — login untuk melihat status lamaran (tidak menampilkan skor atau hasil AI).
- **HR** — membuat lowongan, melihat kandidat terurut berdasarkan skor AI, meninjau
  penilaian per-requirement beserta bukti kutipan dari CV, mengubah status, dan
  menjalankan ulang analisis. AI juga memberi rekomendasi penolakan bila 3+ requirement
  Wajib tidak terpenuhi; keputusan status tetap di tangan HR.

Repo ini berbentuk **monorepo pnpm** dengan dua aplikasi:

```
ats/
├─ apps/
│  ├─ api/     # Backend: Hono + Drizzle ORM + SQLite + integrasi LLM
│  └─ web/     # Frontend: Next.js (App Router) + TypeScript + Tailwind
├─ dataset/    # jobs.json (2 lowongan) + cvs/ (8 CV PDF dummy)
├─ docker-compose.yml
└─ .env.example
```

---

## 1. Cara Menjalankan

### Prasyarat

- **Node.js ≥ 20** (diuji pada Node 24)
- **pnpm 10** — `corepack enable` atau `npm i -g pnpm@10`
- (Opsional) **Docker + Docker Compose** untuk menjalankan lewat container
- **API key LLM gratis** — Google AI Studio (Gemini) **atau** OpenRouter (wajib untuk analisis AI nyata)

### 1a. Menjalankan secara lokal (tanpa Docker)

```bash
# 1. Install dependensi (dari root repo)
pnpm install

# 2. Siapkan environment
cp .env.example .env
#    Buka .env lalu pilih provider LLM:
#    LLM_PROVIDER=gemini       + GEMINI_API_KEY=...        (rekomendasi, gratis)
#    LLM_PROVIDER=openrouter   + OPENROUTER_API_KEY=...    (model :free)
#    LLM_PROVIDER=mock         (tanpa API key; hanya demo/test offline, bukan AI nyata)
#    Isi juga HR_ADMIN_EMAIL dan HR_ADMIN_PASSWORD untuk mengaktifkan portal HR.

# 3. Terapkan migrasi + seed 2 lowongan & 8 kandidat dari dataset
pnpm db:migrate          # membuat tabel di SQLite
pnpm seed                # menambah 2 lowongan (kandidat dummy opsional, lihat di bawah)

# 4. Jalankan backend + frontend sekaligus
pnpm dev
```

- Backend (Hono): <http://localhost:8787> — cek `GET /api/health`
- Frontend (Next.js): <http://localhost:3000>

> **Penting:** provider nyata (`gemini`/`openrouter`) memerlukan API key. Jika key
> belum diisi, backend berhenti saat startup dengan pesan konfigurasi yang jelas;
> aplikasi tidak diam-diam mengganti analisis AI dengan heuristik `mock`. Gunakan
> `LLM_PROVIDER=mock` hanya untuk demo/test offline. Pastikan `/api/health` menampilkan
> `gemini/...` atau `openrouter/...` sebelum mendemokan analisis AI.

Untuk ikut menganalisis 8 CV dummy dari dataset saat seeding:

```bash
SEED_CANDIDATES=true pnpm seed
```

Perintah `pnpm seed` membuat akun demo dari 8 CV dataset. Login menggunakan email
`nama.depan.nama.belakang@example.com`; password awal adalah nama depan dalam huruf
kecil (contoh: `sinta.maharani@example.com` / `sinta`). Kredensial ini sengaja hanya
untuk dataset fiktif dan **tidak aman untuk data nyata**. Gunakan
`SEED_CANDIDATES=true pnpm seed` jika ingin sekaligus mengimpor dan menganalisis PDF
dataset sebagai lamaran kandidat.

### 1b. Menjalankan dengan Docker

```bash
cp .env.example .env     # isi API key LLM di sini (TIDAK di-bake ke image)
docker compose up --build
```

- Frontend: <http://localhost:3000>
- Backend:  <http://localhost:8787>

Yang terjadi saat `docker compose up --build`:

1. **api** dibangun dari `apps/api/Dockerfile`, menjalankan migrasi, melakukan seed
   2 lowongan (idempoten), lalu menyalakan server Hono di port `8787`.
2. **web** dibangun dari `apps/web/Dockerfile` (Next.js production build) dan
   mengakses API lewat jaringan internal Compose (`API_URL=http://api:8787`).
3. Database SQLite (`/app/data/ats.db`) dan PDF CV asli (`/app/data/resumes`)
   disimpan pada **named volume** `ats-data`, sehingga data tetap ada setelah
   restart atau rebuild.

**Rahasia tidak masuk ke image.** API key di-inject saat runtime lewat
`env_file: .env` di `docker-compose.yml`, bukan ditulis ke Dockerfile/image.
File `.env` juga dikecualikan oleh `.dockerignore`.

Hentikan dan bersihkan (termasuk data persisten):

```bash
docker compose down          # stop container (data tetap tersimpan di volume)
docker compose down -v       # stop + hapus volume (reset data)
```

### 1c. Perintah lain

```bash
pnpm test          # menjalankan seluruh test backend (vitest)
pnpm typecheck     # type-check kedua aplikasi
pnpm build         # build backend (tsc) + frontend (next build)
pnpm db:generate   # generate migrasi baru dari perubahan schema Drizzle
```

---

## 2. Arsitektur & Alur Data Analisis CV

### Tumpukan teknologi

| Lapisan     | Teknologi                                                   |
| ----------- | ----------------------------------------------------------- |
| Frontend    | Next.js 16 (App Router, Server Components), React 19, TypeScript, Tailwind CSS v4 |
| Backend     | Hono + `@hono/node-server`, TypeScript (dijalankan via `tsx`) |
| Validasi    | Zod v4 (`@hono/zod-validator` untuk request, schema terpisah untuk output LLM) |
| Database    | SQLite (`better-sqlite3`) + Drizzle ORM (migrasi via drizzle-kit) |
| Ekstraksi PDF | `unpdf`                                                   |
| LLM         | Google Gemini 3.5 Flash-Lite (structured output), OpenRouter, atau `mock` (offline) |

### Struktur backend (`apps/api/src`)

```
app.ts              # rakit Hono: CORS, logger, onError, mount router
index.ts            # bootstrap: env, migrasi, pilih provider LLM, serve
env.ts              # validasi environment dengan Zod + pemeriksaan konfigurasi provider
routes/jobs.ts      # GET/POST /api/jobs, GET /:id, GET /:id/candidates, POST /:id/apply
routes/candidates.ts# GET /:id, PATCH /:id/status, POST /:id/reanalyze
services/pdf.ts     # cek magic-byte %PDF + ekstraksi teks (deteksi PDF scan)
services/analyze.ts # orkestrasi analisis + persistensi atomik
services/llm/       # abstraksi provider: gemini.ts | openrouter.ts | mock.ts | index.ts
schemas/analysis.ts # skema output LLM + normalisasi toleran
db/schema.ts        # tabel jobs, requirements, candidates, requirement_analyses
```

### Model data

- `jobs` — lowongan (judul, deskripsi, tanggung jawab, ketentuan tambahan, dan benefit opsional).
- `requirements` — requirement milik lowongan, `type` ∈ {`must`,`preferred`,`optional`,`bonus`}, berurutan (`position`).
- `candidates` — lamaran: identitas, teks CV, `status` ∈ {`new`,`shortlisted`,`rejected`},
  `analysis_status` ∈ {`pending`,`success`,`failed`}, `score`, `summary`, `profile` (JSON),
  jumlah percobaan, dan pesan error terakhir.
- `candidate_accounts` / `candidate_sessions` — akun demo kandidat dan sesi login
  berbasis cookie `HttpOnly`; kandidat hanya melihat status lamaran milik email akunnya.
- `hr_sessions` — sesi akun HR yang diizinkan, dengan hash token dan waktu kedaluwarsa.
- `candidates.resume_storage_key` — referensi UUID untuk PDF asli yang disimpan di
  `RESUME_STORAGE_PATH`; database tidak menyimpan isi berkas.
- `requirement_analyses` — hasil per-requirement (`verdict` ∈ {`met`,`partial`,`not_met`} +
  `evidence` berupa kutipan CV).

### Alur data analisis CV (end-to-end)

1. **Kandidat melamar** → `POST /api/jobs/:id/apply` (multipart: `name`, `email`, `resume`).
2. Backend memvalidasi input (Zod) lalu memeriksa berkas:
   - Bukan PDF (`magic byte` ≠ `%PDF-`) → **415** dengan pesan "Hanya file PDF yang diterima…".
   - PDF rusak / hasil scan tanpa text layer → **422** dengan pesan jelas.
   - Terlalu besar (> `MAX_UPLOAD_BYTES`, default 5 MB) → **413**.
3. Teks CV diekstrak dengan `unpdf`; PDF asli disimpan terpisah di direktori
   `RESUME_STORAGE_PATH`, sedangkan database menyimpan storage key dan teks CV.
   Lamaran disimpan dengan `analysis_status = pending`, lalu **respons HTTP langsung
   dikembalikan** (analisis dijadwalkan _fire-and-forget_).
4. **Analisis berjalan di latar belakang** (`scheduleAnalysis`):
   - Backend mengirim prompt berisi deskripsi lowongan + daftar requirement + teks CV.
     Penilaian dan skor hanya memakai requirement eksplisit; ketentuan tambahan dan
     benefit ditampilkan sebagai informasi lowongan, bukan kriteria penilaian otomatis.
   - Permintaan LLM dibungkus **hard timeout** (`AbortController`) dan **retry dengan
     exponential backoff + jitter** untuk kegagalan yang bisa dicoba ulang
     (timeout, 429, 5xx, output tidak sesuai skema).
   - Output divalidasi dengan Zod; nilai "kotor" (`"MET"`, `"3 years"`, skill berupa
     string koma) dinormalisasi. Verdict hasil model **direkonsiliasi** dengan daftar
     requirement agar selalu lengkap & berurutan.
   - Sukses → simpan `score`, `summary`, `profile`, dan verdict per-requirement
     **dalam satu transaksi**; `analysis_status = success`.
   - Gagal (timeout berulang, rate limit, output invalid, _refusal_) → simpan status
     `failed` + pesan error (tanpa melempar exception), sehingga **lamaran tetap tersimpan**.
5. **HR memantau** dashboard: daftar kandidat terurut skor tertinggi (analisis
   `pending`/`failed` diletakkan di bawah), dengan filter status. Halaman akan
   **auto-refresh** selama masih ada analisis `pending`.
6. **HR dapat menjalankan ulang** analisis kandidat yang gagal →
   `POST /api/candidates/:id/reanalyze` (mengembalikan **202**, status kembali `pending`).

### Kontrak output LLM

```jsonc
{
  "profile": { "name": "…", "years_experience": 3, "skills": ["React"], "education": "S1 …" },
  "requirements": [
    { "requirement": "…", "type": "must", "verdict": "met", "evidence": "kutipan dari CV" }
  ],
  "summary": "…",
  "score": 0
}
```

`evidence` hanya ditampilkan jika cocok dengan **kutipan langsung dari teks CV**
(pencocokan mengabaikan kapitalisasi dan perbedaan whitespace). Bukti yang tidak dapat
diverifikasi dikosongkan. Hasil AI hanya dapat dilihat HR — halaman kandidat tidak pernah
menampilkan skor/verdict.

### Autentikasi HR dan akses CV

- Hanya satu akun HR yang diizinkan: `HR_ADMIN_EMAIL` dan `HR_ADMIN_PASSWORD`
  berasal dari environment, bukan kode atau database. Set keduanya pada `.env`
  lokal dan secrets environment di hosting; jangan commit password.
- Login membuat cookie sesi `HttpOnly`, `SameSite=Lax`, dan `Secure` di production.
  Database hanya menyimpan hash token; sesi kedaluwarsa setelah 8 jam.
- Halaman `/hr`, daftar kandidat, detail kandidat, perubahan status, analisis ulang,
  dan unduhan PDF dilindungi di frontend **dan** API. Daftar/detail lowongan tetap
  publik untuk portal kandidat.
- PDF lama yang tidak pernah disimpan tidak dapat dipulihkan dari teks ekstraksi.
  Jika kandidat dataset sudah ada tanpa berkas, `SEED_CANDIDATES=true pnpm seed`
  dapat mengisi berkas dari PDF dataset yang cocok.
- Penyimpanan berkas memerlukan disk persisten. Docker memakai named volume `ats-data`;
  untuk hosting, arahkan `RESUME_STORAGE_PATH` ke volume persisten. Filesystem sementara
  serverless seperti Vercel tidak cocok untuk penyimpanan PDF jangka panjang.

### Frontend: server components + proxy same-origin

- Halaman kandidat dan HR adalah **Server Components**. Halaman HR memvalidasi sesi
  dengan backend dan meneruskan cookie HR pada request server-side ke endpoint privat.
  `API_URL` hanya dikenal di server.
- Mutasi dari browser (buat lowongan, ubah status, kirim lamaran, analisis ulang)
  melewati **proxy same-origin** `/api/backend/*` (`apps/web/src/app/api/backend/[...path]/route.ts`).
  Proxy meneruskan cookie sesi dan header unduhan CV; **URL backend maupun API key
  tidak pernah bocor ke browser**.
- Kedua antarmuka memuat **state loading / error / empty**.

---

## 3. Keputusan Teknis Kunci & Trade-off

- **Monorepo pnpm + dua aplikasi terpisah.** Memisahkan backend Hono dan frontend
  Next.js menegakkan batas yang jelas: **semua panggilan LLM hanya terjadi di backend**
  dan API key tidak pernah menyentuh browser. Trade-off: butuh konfigurasi workspace,
  tapi ini mencerminkan pemisahan production yang nyata.

- **SQLite + Drizzle (bukan Postgres).** SQLite tanpa server membuat repo benar-benar
  _runnable_ dengan satu perintah dan mudah di-Docker. Drizzle memberi schema type-safe
  + migrasi SQL. Trade-off: kurang cocok untuk konkurensi tulis tinggi; mudah dipindah ke
  Postgres dengan mengubah driver Drizzle bila dibutuhkan.

- **Analisis asinkron (fire-and-forget) + polling.** Mengembalikan respons `201` segera
  setelah unggah membuat UX terasa cepat; frontend melakukan auto-refresh saat status
  `pending`. Trade-off: tanpa job queue persisten (mis. Redis), tugas belum tentu
  "terlihat" lintas proses — untuk skala ini cukup, namun analisis tidak akan otomatis
  dilanjutkan ulang jika proses restart di tengah jalan (HR dapat menekan "Analisis ulang").

- **Abstraksi provider LLM + mock eksplisit untuk offline.** Satu antarmuka `LlmProvider` dengan
  implementasi `gemini`, `openrouter`, dan `mock` memudahkan pengujian offline
  (tanpa API key, deterministik) sekaligus fleksibel. Provider nyata memerlukan API key
  dan backend gagal saat startup jika key belum diatur; `mock` harus dipilih secara
  eksplisit. Trade-off: hasil `mock` bersifat heuristik, bukan penilaian semantik sesungguhnya.

- **Ketahanan LLM yang eksplisit.** Hard timeout per permintaan, retry dengan backoff
  untuk kegagalan sementara, validasi Zod + **normalisasi toleran** atas output model,
  serta rekonsiliasi verdict dengan daftar requirement. Kegagalan **tidak** membuat
  backend crash: status dicatat sebagai `failed` dan bisa diulang.
- **Prioritas requirement dengan bobot berbeda.** Requirement wajib (`must`) berbobot
  tertinggi, diutamakan (`preferred`) berbobot menengah, dan opsional (`optional`)
  berbobot rendah. `bonus` hanya menambah skor jika terpenuhi dan tidak mengurangi skor
  jika tidak terpenuhi. Data lama bertipe `nice` dimigrasikan menjadi `optional`.

- **Validasi berlapis dengan Zod.** `@hono/zod-validator` untuk seluruh input request,
  dan skema terpisah untuk **output LLM** (dengan koersi: `"3 tahun"` → `3`,
  `"MET"` → `met`, skill string → array). Ini titik tunggal yang menjaga data tetap bersih.

- **PDF: cek magic byte + deteksi text layer.** `isPdfFile()` memeriksa `%PDF-` (lebih
  andal dari MIME `Content-Type` yang mudah dipalsukan), lalu `extractPdfText()`
  memastikan ada teks yang bisa dianalisis — menolak **scan** dengan pesan yang jelas.

- **Proxy same-origin di frontend.** Semua mutasi browser diproksikan lewat route handler
  Next.js, sehingga backend URL & kredensial tetap server-side (tanpa CORS/secret bocor).
- **Sesi HR server-side.** Satu akun HR berasal dari environment; cookie memuat token
  acak, sementara database hanya menyimpan hash. Trade-off: belum ada multi-user,
  role, MFA, atau rate limiting login.
- **PDF asli di disk persisten.** Berkas disimpan di luar database dengan UUID, dan
  endpoint unduhan hanya tersedia untuk HR terautentikasi. Trade-off: deployment
  memerlukan volume persisten atau object storage; filesystem ephemeral tidak cukup.

- **Next.js 16 App Router + Server Components.** Mengambil data di server menghindari
  waterfall di client dan menjaga bundle kecil; Tailwind v4 untuk styling cepat.

---

## 4. Yang Belum Selesai / Batasan

- **Autentikasi HR masih minimal.** Saat ini hanya satu akun dari environment;
  belum ada pengelolaan banyak akun, role, MFA, atau pembatasan percobaan login.
- **Belum ada job queue persisten.** Analisis asinkron berjalan dalam proses yang sama;
  belum ada retry otomatis lintas-restart atau pembatasan konkurensi berjenjang.
- **Belum ada manajemen/edit lowongan penuh.** Lowongan hanya bisa dibuat dan dilihat;
  belum ada edit/hapus requirement atau hapus lowongan dari UI.
- **Belum ada notifikasi real-time (SSE/WebSocket).** Pembaruan status analisis memakai
  polling/auto-refresh berkala, bukan push.
- **Belum ada paginasi/pencarian** pada daftar kandidat dan lowongan (cukup untuk dataset ini).
- **Storage CV bergantung pada disk persisten.** Docker sudah memakai named volume.
  Untuk deployment serverless seperti Vercel, perlu mengganti penyimpanan lokal dengan
  object storage agar PDF tidak hilang saat instance berubah.
- **Docker sudah diverifikasi.** `docker compose build` berhasil, dan smoke test dengan
  provider `mock` mengonfirmasi API health check serta halaman web merespons HTTP 200.
  Compose menggunakan named volume untuk database dan menginjeksikan API key saat runtime.
  Smoke test tersebut memvalidasi container/API, bukan panggilan ke provider LLM nyata;
  analisis AI nyata memerlukan API key Gemini atau OpenRouter di `.env`.
- **Postgres belum disiapkan sebagai opsi resmi** (walau skema & Drizzle memudahkan migrasi).

---

## 5. Pengujian

Backend dilindungi oleh test (Vitest):

```bash
pnpm test
```

Mencakup:

- **`api.test.ts`** — alur integrasi end-to-end lewat `createApp`: health, CRUD/validasi
  lowongan, lamaran (sukses + analisis berjalan), penolakan non-PDF (415), validasi
  email/input, pengurutan skor + filter status, ubah status, dan alur kegagalan
  LLM → `failed` → reanalyze.
- **`llm-service.test.ts`** — `analyzeResume`: sukses percobaan pertama, retry pada
  kegagalan sementara, tidak retry pada kegagalan permanen, menyerah setelah retry habis,
  retry saat skema tidak cocok, abort pada respons lambat (timeout), pengisian verdict
  yang hilang, rekonsiliasi by-text, dan parsing JSON "kotor" (dengan code fence/prosa).
- **`pdf.test.ts`** — `isPdfFile`, `normalizeResumeText`, dan `extractPdfText`
  (PDF valid, non-PDF → 415, PDF tanpa text layer → 422).
- **`analysis-schema.test.ts`** — normalisasi & validasi skema output LLM.
