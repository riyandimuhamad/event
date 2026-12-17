# EventOps

Sistem operasional event untuk EO (event organizer): organisasi & tim, event, divisi, panitia, volunteer
(seleksi, shift, ID card QR, check-in Hari H), kebutuhan antar divisi, vendor & kru, sponsor, talent,
tugas, rundown, anggaran, insiden, notifikasi, laporan akhir, dan ekspor CSV.

- **Aplikasi:** Next.js (App Router) di `apps/web`
- **Database:** PostgreSQL + Prisma di `packages/db`
- **Kode bersama:** validasi & aturan di `packages/shared`

Dokumen lain ada di `docs/`: [AKUN.md](docs/AKUN.md) (akun uji), [prd.md](docs/prd.md),
[architecture.md](docs/architecture.md), [schema.md](docs/schema.md), [CHANGELOG.md](docs/CHANGELOG.md).

## Menjalankan di komputer sendiri

Butuh **Node.js 20+** dan **PostgreSQL 14+**. Cara termudah untuk PostgreSQL adalah Docker.

### 1. Ambil kode dan pasang paket

```bash
git clone https://github.com/riyandimuhamad/event.git
cd event
npm install
```

### 2. Nyalakan database

Dengan Docker (memakai `docker-compose.yml` di repo ini):

```bash
docker compose up -d postgres
```

Tanpa Docker: pasang PostgreSQL sendiri lalu buat database bernama `eventops`.

### 3. Buat file `.env`

Prisma membaca `.env` di `packages/db`, Next.js membaca `.env` di `apps/web`. Salin contoh ke ketiganya:

```bash
cp .env.example .env
```

Buka `.env`, lalu sesuaikan `DATABASE_URL`. Untuk database dari Docker di atas:

```
DATABASE_URL="postgresql://postgres:postgrespassword@localhost:5432/eventops?schema=public"
```

```bash
cp .env packages/db/.env && cp .env apps/web/.env
```

Nilai `AUTH_SECRET` dan `DATA_ENCRYPTION_KEY` di contoh hanya untuk lokal. Untuk server sungguhan, buat yang baru:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. Siapkan tabel dan akun uji

```bash
npm run db:generate
```

```bash
npx --workspace=packages/db prisma migrate deploy
```

```bash
npm run db:seed
```

`db:seed` **mengosongkan database** lalu membuat 9 akun uji (lihat di bawah).

### 5. Jalankan

```bash
npm run dev
```

Buka http://localhost:3000/login.

## Akun untuk masuk (lokal)

Semua akun uji memakai kata sandi yang sama: **`eventops2026`**

| Email | Untuk |
|---|---|
| `owner@eventops.local` | **Owner EO** (akun utama/admin). Masuk pertama kali → buat organisasi |
| `manager@eventops.local` | Admin / Event Manager (setelah ditambahkan Owner ke tim) |
| `kadiv.acara@eventops.local`, `kadiv.logistik@eventops.local` | Kepala divisi |
| `panitia@eventops.local` | Panitia |
| `volunteer@eventops.local` | Volunteer |
| `vendor@eventops.local`, `sponsor@eventops.local`, `talent@eventops.local` | Mitra |

Peran tidak melekat pada akun; peran muncul dari data yang dibuat di aplikasi. Urutan menyiapkan EO dari nol
ada di [docs/AKUN.md](docs/AKUN.md). Akun ini hanya untuk lokal: seed menolak berjalan di production.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan (http://localhost:3000) |
| `npm run build` | Build production |
| `npm test` | Unit test (`packages/shared` dan `apps/web`) |
| `npm run typecheck` | Pemeriksaan TypeScript |
| `npm run db:migrate` | Membuat migrasi baru saat skema diubah (`prisma migrate dev`) |
| `npm run db:seed` | Hapus semua data lalu buat ulang akun uji |

## Catatan

- Berkas unggahan disimpan di folder `.storage` (atau `STORAGE_DIR` bila diset).
- Jangan commit file `.env` mana pun.
