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
│  ├─ api/     # Backend: Hono + Drizzle ORM + PostgreSQL + integrasi LLM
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
- **API key LLM** — Google AI Studio (Gemini) atau OpenRouter tersedia dengan free tier
  (kuota dan ketersediaan dapat berubah; wajib untuk analisis AI nyata)

### 1a. Menjalankan aplikasi lokal (database via Docker atau Neon)

```bash
# 1. Install dependensi (dari root repo)
pnpm install

# 2. Siapkan PostgreSQL lokal (atau gunakan Neon)
docker compose up -d db

# 3. Siapkan environment
cp .env.example .env
#    Buka .env lalu pilih provider LLM:
#    LLM_PROVIDER=gemini       + GEMINI_API_KEY=...        (tersedia free tier)
#    LLM_PROVIDER=openrouter   + OPENROUTER_API_KEY=...    (model :free)
#    LLM_PROVIDER=mock         (tanpa API key; hanya demo/test offline, bukan AI nyata)
#    Isi DATABASE_URL, HR_ADMIN_EMAIL, dan HR_ADMIN_PASSWORD.

# 4. Terapkan migrasi + seed 2 lowongan & akun demo kandidat
pnpm db:migrate
pnpm seed                # menambah 2 lowongan (kandidat dummy opsional, lihat di bawah)

# 5. Jalankan backend + frontend sekaligus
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

Perintah `pnpm seed` membuat akun demo dari 8 CV dataset. Password setiap akun adalah
nama depan dalam huruf kecil. Kredensial ini hanya untuk dataset fiktif dan **tidak
aman untuk data nyata**.

| Kandidat | Email | Password |
| --- | --- | --- |
| Raka Pratama | `raka.pratama@example.com` | `raka` |
| Sinta Maharani | `sinta.maharani@example.com` | `sinta` |
| Ayu Lestari | `ayu.lestari@example.com` | `ayu` |
| Bima Santoso | `bima.santoso@example.com` | `bima` |
| Fajar Nugroho | `fajar.nugroho@example.com` | `fajar` |
| Putri Anggraini | `putri.anggraini@example.com` | `putri` |
| Rina Wulandari | `rina.wulandari@example.com` | `rina` |
| Andre Wijaya | `andre.wijaya@example.com` | `andre` |

Gunakan `SEED_CANDIDATES=true pnpm seed` jika ingin sekaligus mengimpor dan
menganalisis PDF dataset sebagai lamaran kandidat.

### 1b. Menjalankan dengan Docker

```bash
cp .env.example .env     # isi API key LLM di sini (TIDAK di-bake ke image)
docker compose up --build
```

- Frontend: <http://localhost:3000>
- Backend:  <http://localhost:8787>

Yang terjadi saat `docker compose up --build`:

1. **db** memakai PostgreSQL dengan volume bernama `ats-postgres-data`.
2. **api** dibangun dari `apps/api/Dockerfile`, menunggu PostgreSQL sehat, menjalankan migrasi, melakukan seed
   2 lowongan (idempoten), lalu menyalakan server Hono di port `8787`.
3. **web** dibangun dari `apps/web/Dockerfile` (Next.js production build) dan
   mengakses API lewat jaringan internal Compose (`API_URL=http://api:8787`).
4. Database PostgreSQL dan PDF CV asli masing-masing disimpan pada named volume
   agar tetap ada setelah restart atau rebuild.

**Rahasia tidak masuk ke image.** API key di-inject saat runtime lewat
`env_file: .env` di `docker-compose.yml`, bukan ditulis ke Dockerfile/image.
File `.env` juga dikecualikan oleh `.dockerignore`.

Hentikan dan bersihkan (termasuk data persisten):

```bash
docker compose down          # stop container (data tetap tersimpan di volume)
docker compose down -v       # stop + hapus volume (reset data)
```

### 1c. Deploy ke Vercel melalui GitHub

1. Import repository GitHub ke Vercel. Atur **Root Directory** ke `apps/web` dan
   **Framework Preset** ke `Next.js`. Build command harus `pnpm run vercel-build`,
   install command `pnpm install --frozen-lockfile`, dan output directory gunakan
   default Next.js (jangan set ke `public`). `apps/web/vercel.json` menyediakan
   pengaturan ini.
2. Build Vercel menjalankan build API, migrasi PostgreSQL, seed idempoten untuk
   lowongan/akun demo, lalu build Next.js.
3. Hubungkan Neon dan Vercel Blob, lalu set environment variables:
   - `DATABASE_URL` (atau `POSTGRES_URL`) — connection string Neon, gunakan pooled URL.
   - `RESUME_STORAGE_PROVIDER=vercel_blob`.
   - Hubungkan **private Vercel Blob store** ke environment Production (dan Development
     bila diperlukan). Store harus bertipe `Private` karena CV berisi data pribadi;
     gunakan kredensial store private tersebut. Menggunakan token store public akan
     membuat upload CV gagal.
   - `LLM_PROVIDER=gemini` dan `GEMINI_API_KEY`.
   - `HR_ADMIN_EMAIL` dan `HR_ADMIN_PASSWORD` — kredensial HR rahasia.
   - `LLM_TIMEOUT_MS=12000` dan `LLM_MAX_RETRIES=1` agar analisis background
     tetap di bawah batas durasi function 60 detik.
4. Atur variabel untuk Production dan Preview. Gunakan database Neon **dan private
   Vercel Blob store yang terpisah** untuk Preview agar data uji tidak bercampur dengan
   Production. Hubungkan store Preview hanya ke environment Preview; jangan gunakan
   token store Production di Preview. Koneksi OIDC Vercel menyediakan `BLOB_STORE_ID`
   otomatis; jangan menyalin kredensial rahasia ke source code. Free tier provider LLM
   memiliki kuota yang dapat berubah, jadi pantau pemakaiannya.
5. Setelah import, push ke branch production yang dipilih (umumnya `main`) akan memicu
   deployment otomatis. URL production saat ini adalah
   <https://ai-fullstack-dev.vercel.app/>. `API_URL` tidak diperlukan di Vercel karena
   Hono dijalankan dalam route handler Next.js.

Jangan commit `.env` atau menaruh API key di variabel `NEXT_PUBLIC_*`.

### 1d. Perintah lain

```bash
pnpm test          # menjalankan seluruh test backend (vitest)
pnpm typecheck     # type-check kedua aplikasi
pnpm build         # build backend (tsc) + frontend (next build)
pnpm db:generate   # generate migrasi baru dari perubahan schema Drizzle
pnpm db:migrate    # terapkan migrasi PostgreSQL
```

---

## 2. Arsitektur & Alur Data Analisis CV

### Tumpukan teknologi

| Lapisan     | Teknologi                                                   |
| ----------- | ----------------------------------------------------------- |
| Frontend    | Next.js 16 (App Router, Server Components), React 19, TypeScript, Tailwind CSS v4 |
| Backend     | Hono + `@hono/node-server`, TypeScript (dijalankan via `tsx`) |
| Validasi    | Zod v4 (`@hono/zod-validator` untuk request, schema terpisah untuk output LLM) |
| Database    | PostgreSQL (Neon di Vercel, PostgreSQL lokal di Docker) + Drizzle ORM |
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
db/schema.ts        # skema PostgreSQL: jobs, requirements, candidates, sessions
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
- `candidates.resume_storage_key` — referensi UUID untuk PDF asli; database tidak
  menyimpan isi berkas. Docker memakai disk pada volume, Vercel memakai private Blob.
- `requirement_analyses` — hasil per-requirement (`verdict` ∈ {`met`,`partial`,`not_met`} +
  `evidence` berupa kutipan CV).

### Alur data analisis CV (end-to-end)

1. **Kandidat yang sudah login melamar** → `POST /api/jobs/:id/apply` (multipart:
   `resume`). Nama dan email diambil dari sesi kandidat, bukan dari data form.
2. Backend memvalidasi ID lowongan dan sesi kandidat, lalu memeriksa berkas:
   - Bukan PDF (`magic byte` ≠ `%PDF-`) → **415** dengan pesan "Hanya file PDF yang diterima…".
   - PDF rusak / hasil scan tanpa text layer → **422** dengan pesan jelas.
   - Terlalu besar (> `MAX_UPLOAD_BYTES`, default 5 MB) → **413**.
3. Teks CV diekstrak dengan `unpdf`; PDF asli disimpan terpisah di disk lokal
   (Docker) atau private Vercel Blob, sedangkan database menyimpan storage key dan teks CV.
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
  pratinjau/unduhan PDF dilindungi di frontend **dan** API. HR dapat melihat PDF asli
  langsung di detail kandidat atau mengunduhnya. Endpoint daftar/detail lowongan
  dapat diakses publik oleh portal kandidat, tetapi halaman web `/jobs/[id]` meminta
  sesi kandidat sebelum menampilkan detail dan formulir lamaran. Endpoint
  `POST /api/jobs/:id/apply` juga mewajibkan sesi kandidat aktif dan mengambil identitas
  pelamar dari akun sesi. Halaman status lamaran hanya menampilkan data milik akun yang
  sedang login.
- PDF lama yang tidak pernah disimpan tidak dapat dipulihkan dari teks ekstraksi.
  Jika kandidat dataset sudah ada tanpa berkas, `SEED_CANDIDATES=true pnpm seed`
  dapat mengisi berkas dari PDF dataset yang cocok.
- Docker menyimpan berkas pada named volume; Vercel memakai Blob private. Endpoint
  unduhan tetap memeriksa sesi HR sebelum membaca file.

### Frontend: server components + proxy same-origin

- Halaman kandidat dan HR adalah **Server Components**. Halaman HR memvalidasi sesi
  dengan backend dan meneruskan cookie HR pada request server-side ke endpoint privat.
  `API_URL` hanya dikenal di server.
- Mutasi dari browser (buat lowongan, ubah status, kirim lamaran, analisis ulang)
  melewati **proxy same-origin** `/api/backend/*` (`apps/web/src/app/api/backend/[...path]/route.ts`).
  Proxy meneruskan cookie sesi dan header unduhan CV; **URL backend maupun API key
  tidak pernah bocor ke browser**. Di Vercel, route tersebut memanggil Hono langsung
  dalam runtime Node serverless; saat lokal/Docker, request diteruskan ke `API_URL`.
- Kedua antarmuka memuat **state loading / error / empty**.

---

## 3. Keputusan Teknis Kunci & Trade-off

- **Monorepo pnpm + dua aplikasi terpisah.** Memisahkan backend Hono dan frontend
  Next.js menegakkan batas yang jelas: **semua panggilan LLM hanya terjadi di backend**
  dan API key tidak pernah menyentuh browser. Trade-off: butuh konfigurasi workspace,
  tapi ini mencerminkan pemisahan production yang nyata.

- **PostgreSQL + Drizzle.** Neon menyediakan PostgreSQL terkelola untuk Vercel, sedangkan
  Docker Compose menjalankan PostgreSQL lokal. Drizzle memberi schema type-safe dan
  migrasi SQL; PGlite menjalankan tes integrasi tanpa server eksternal. Trade-off:
  proses lokal memerlukan PostgreSQL (atau Neon) dan `DATABASE_URL`.

- **Analisis asinkron (fire-and-forget) + polling.** Mengembalikan respons `201` segera
  setelah unggah membuat UX terasa cepat; frontend melakukan auto-refresh saat status
  `pending`. Vercel memakai `waitUntil` agar analisis berlanjut setelah respons.
  Trade-off: belum ada queue persisten untuk pemulihan otomatis setelah crash.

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
- **PDF asli di penyimpanan privat.** Docker memakai disk persisten; Vercel memakai
  Blob private dengan akses unduh lewat endpoint yang dilindungi sesi HR. Trade-off:
  hosting memerlukan konfigurasi token Blob.

- **Next.js 16 App Router + Server Components.** Mengambil data di server menghindari
  waterfall di client dan menjaga bundle kecil; Tailwind v4 untuk styling cepat.

---

## 4. Yang Belum Selesai / Batasan

- **Autentikasi HR masih minimal.** Saat ini hanya satu akun dari environment;
  belum ada pengelolaan banyak akun, role, MFA, atau pembatasan percobaan login.
- **Belum ada job queue persisten.** Analisis asinkron memakai Vercel `waitUntil`;
  belum ada retry otomatis lintas-restart atau pembatasan konkurensi berjenjang.
- **Belum ada manajemen/edit lowongan penuh.** Lowongan hanya bisa dibuat dan dilihat;
  belum ada edit/hapus requirement atau hapus lowongan dari UI.
- **Belum ada notifikasi real-time (SSE/WebSocket).** Pembaruan status analisis memakai
  polling/auto-refresh berkala, bukan push.
- **Belum ada paginasi/pencarian** pada daftar kandidat dan lowongan (cukup untuk dataset ini).
- **Vercel production sudah aktif dan terhubung ke GitHub.** Branch `main` memicu
  deployment otomatis di <https://ai-fullstack-dev.vercel.app/>. Project memakai root
  `apps/web`, PostgreSQL Neon, Gemini, dan private Vercel Blob. Domain lama
  `ai-fullstack-dev-beta.vercel.app` tidak terhubung ke project ini.
- **Smoke test deployment berhasil.** Health API melaporkan provider Gemini, daftar
  lowongan dapat dimuat, upload private Blob berhasil, dan halaman HR menampilkan hasil
  analisis kandidat demo.
- **Data SQLite lokal lama tidak otomatis dipindahkan ke Neon.** File database lama
  tetap dibiarkan di disk; seed hanya menambahkan data demo dan bukan mekanisme impor.
- **Docker sudah diverifikasi setelah beralih ke PostgreSQL.** `docker compose build`
  dan smoke test dengan provider `mock` berhasil untuk API health check dan halaman web.
  Smoke test Docker ini tidak melakukan panggilan ke Gemini; analisis AI nyata
  memerlukan API key pada environment Docker.

---

## 5. Pengujian

Backend dilindungi oleh test (Vitest):

```bash
pnpm test
```

Test integrasi memakai PGlite agar berjalan tanpa server PostgreSQL eksternal. Cakupan
test meliputi:

- **API dan autentikasi** (`api.test.ts`, `candidate-auth.test.ts`) — health, lowongan,
  lamaran, validasi input/PDF, sesi kandidat dan HR, status kandidat, serta reanalyze.
- **Analisis LLM** (`llm-service.test.ts`, `mock.test.ts`) — keberhasilan, retry,
  timeout, kegagalan provider, normalisasi output, dan provider mock deterministik.
- **PDF dan skema analisis** (`pdf.test.ts`, `analysis-schema.test.ts`) — validasi PDF,
  ekstraksi teks, penolakan PDF tanpa text layer, serta normalisasi hasil model.
- **Penyimpanan dan Vercel** (`resume-storage.test.ts`, `vercel-handler.test.ts`) —
  penyimpanan CV privat/lokal dan dispatch request API untuk route handler Vercel.
