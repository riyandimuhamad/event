# Changelog — EventOps

Dokumentasi perubahan, penambahan dependensi, dan pencatatan keputusan per milestone sesuai aturan di `rules.md`.

## [0.5.1] - 2026-12-14

### Changed
- Tampilan baru yang lebih bersih: latar abu-lavender lembut, kartu putih melayang dengan bayangan halus, sudut membulat.
- Sidebar melayang dengan item aktif berbentuk pil gelap (ink); header transparan dengan blur.
- Halaman masuk/daftar/onboarding: panel navy melayang dan formulir di kartu putih.
- Tab di semua halaman kini berbentuk pil (aktif = pil gelap); pos check-in Hari H diberi area pindai tersendiri dan daftar check-in memakai avatar.
- Metrik ringkasan kini berupa ubin terpisah; tombol, input, dan tab disamakan ukurannya (h-8/h-10/h-11).

### Added
- Pencarian cepat di header (tekan `/` atau Ctrl/⌘+K) untuk berpindah antar menu dan event.
- Grafik di ringkasan event: donut status volunteer dan grafik batang kehadiran per divisi (SVG, tanpa dependensi baru).
- Kartu ringkas di ringkasan: agenda berikutnya, insiden terbuka, tugas lewat tenggat.

## [0.5.0] - 2026-12-14

Pelengkapan fitur berdasarkan PRD dan perbandingan dengan sistem sejenis (manajemen event, volunteer, dan run-of-show). Tidak ada dependensi baru.

### Modul baru
- **Tugas** (`/tasks`): papan Belum mulai / Dikerjakan / Selesai per divisi, penanggung jawab dari anggota tim, tenggat (WIB), prioritas, penanda lewat tenggat, filter "Divisi saya / Ditugaskan ke saya". Ketua divisi dan panitia hanya mengubah tugas divisinya. Penanggung jawab mendapat notifikasi.
- **Rundown** (`/rundown`): susunan acara per hari dengan lokasi, divisi PIC, catatan cue; kartu "Sekarang / Berikutnya"; tombol Mulai/Selesai/Lewati untuk manajer; cetak dan CSV. Bisa dilihat seluruh tim termasuk volunteer, talent, dan vendor.
- **Anggaran** (`/budget`): pos pengeluaran/pemasukan, rencana vs realisasi per kategori dan divisi. Pesanan vendor, fee talent, dan nilai sponsor ikut terhitung otomatis (read-only).
- **Insiden** (`/incidents`): catatan kejadian Hari H (medis, keamanan, teknis, kerumunan, barang hilang) dengan tingkat, lokasi, dan penanganan. Insiden tingkat tinggi langsung dinotifikasikan ke Owner/Admin dan ketua divisi.
- **Laporan** (`/report`): ringkasan akhir event (tim, kehadiran, tugas, konsumsi, kebutuhan, keuangan, mitra, insiden) yang bisa dicetak/simpan PDF, **log aktivitas** dari audit log, dan **ekspor CSV** (volunteer, kehadiran, fee & sertifikat, tugas, insiden, anggaran, rundown). CSV aman dibuka di Excel (BOM UTF-8, netralisasi formula).
- **Pendaftaran volunteer online**: tautan publik `/daftar/[eventId]` yang bisa dibuka/ditutup Event Manager dari halaman Volunteer, dengan pesan khusus. Pendaftar masuk berstatus "Menunggu seleksi"; dibatasi 10×/10 menit per IP dan honeypot anti-bot. Motivasi pendaftar tampil di daftar volunteer.
- **Notifikasi dalam aplikasi**: lonceng di header (polling 60 detik) untuk kebutuhan baru/disetujui/ditolak/terpenuhi, komentar, tugas, insiden tinggi, dan pendaftar baru.

### Modul yang dilengkapi
- **Kebutuhan**: diskusi/komentar di detail kebutuhan; tautan notifikasi membuka detail langsung (`?open=`).
- **Hari H**: mode **check-out** volunteer (`POST /api/v1/volunteers/checkout`) dan tab **Kru vendor** untuk mencatat kehadiran datang/pulang (`CrewAttendance`).
- **Talent**: riwayat komunikasi dengan manajemen (WhatsApp, telepon, email, tatap muka).

### Basis data
- Migrasi `20261214063459_add_rundown_budget_incidents_tasks_registration`: tabel `rundown_items`, `budget_items`, `incidents`; kolom tugas (`description`, `priority`, `created_by`, `completed_at`, timestamps); `events.registration_open`, `events.registration_note`.
- RBAC: resource baru `task`, `rundown`, `budget`, `incident`, `report` (lihat `packages/shared/src/rbac.ts`).

## [0.4.0] - 2026-12-13

### Mulai dari nol: tanpa EO dan event bawaan
- **Seed hanya berisi akun** (9 akun, satu per peran, kata sandi `eventops2026`). Tidak ada organisasi, event, atau data operasional; semua dibuat lewat aplikasi. Daftar akun dan langkah menyiapkan EO ada di `docs/AKUN.md`. Seed menolak berjalan di `NODE_ENV=production` kecuali `SEED_ALLOW_PRODUCTION=true`.
- **Login standar**: tombol "masuk sebagai" (akun demo) dihapus dari halaman login. Halaman masuk/daftar dengan tata letak dua kolom, petunjuk "Lupa kata sandi?".
- **Daftar akun tidak lagi membuat organisasi**. Akun baru diarahkan ke `/onboarding`: membuat EO sendiri (menjadi Owner) atau menunggu ditambahkan oleh pengelola EO. Organisasi tambahan lewat `/onboarding/new`.
- **Penautan akun lewat email**: saat panitia, volunteer, sponsor, vendor, atau talent dibuat dengan email akun yang sudah terdaftar, akun langsung tertaut dan masuk ke organisasi. Akun yang mendaftar belakangan ditautkan saat masuk pertama (`MembershipService.claimPendingLinks`).

### Manajemen organisasi & tim
- Halaman **Pengaturan** (`/[org]/settings`): profil organisasi, anggota tim, akun saya.
- Tambah anggota dengan peran Owner/Admin/Anggota. Email baru dibuatkan akun dengan kata sandi sementara yang ditampilkan sekali. Ubah peran, keluarkan anggota (minimal satu Owner, hanya Owner yang mengelola Owner, tidak bisa mengeluarkan diri sendiri).
- **Atur ulang kata sandi anggota** oleh Owner/Admin (tidak ada kanal email). Ditolak jika akun juga dipakai di organisasi lain, supaya admin satu EO tidak bisa mengambil alih akun di EO lain.
- Ubah profil dan kata sandi sendiri. Semua perubahan tercatat di audit log (`organization.updated`, `member.added`, `member.role_changed`, `member.removed`, `member.password_reset`).
- Endpoint: `POST /api/v1/organizations`, `PATCH /api/v1/organizations/[slug]`, `GET|POST /api/v1/organizations/[slug]/members`, `PATCH|DELETE /api/v1/organizations/[slug]/members/[memberId]`, `POST …/members/[memberId]/reset-password`, `PATCH /api/v1/account`, `POST /api/v1/account/password`.

### Fitur yang sebelumnya hanya ada di seed
- **Slot konsumsi** kini bisa dibuat Event Manager dari halaman Hari H (`POST /api/v1/consumption/slots`). Sebelumnya slot hanya berasal dari seed, sehingga konsumsi tidak bisa dipakai pada event baru.
- **Pesanan vendor** bisa dibuat dan statusnya dijalankan `DRAFT → CONFIRMED → DELIVERED → PAID` (atau dibatalkan) dari halaman Vendor (`POST /api/v1/vendors/[id]/orders`, `PATCH …/orders/[orderId]`).
- **Scan QR dengan kamera** di pos check-in memakai `BarcodeDetector` bawaan browser (tanpa dependensi baru); browser yang belum mendukung mendapat petunjuk untuk mengetik kode.

### Keamanan & perbaikan bug
- **Isolasi tenant**: `getCurrentActor` kini memastikan `eventId` milik organisasi di URL. Sebelumnya Owner EO lain bisa mengirim `eventId` milik EO lain dan bertindak dengan perannya sendiri. Penambahan kru vendor juga memeriksa vendor milik organisasi.
- Pembatasan percobaan: login 8×/15 menit per IP+email, daftar 10×/jam per IP, ganti kata sandi dibatasi. `AUTH_SECRET` wajib (≥ 32 karakter) di produksi.
- Respons API dengan nilai `BigInt` (fee talent, nilai sponsor, ukuran file) gagal diserialisasi dan mengembalikan error 400 walau data tersimpan; kini dikonversi di `jsonSuccess`.
- Kode volunteer dibuat di dalam transaksi dengan advisory lock (sebelumnya bisa bentrok saat dua orang menambah bersamaan); impor CSV berjalan dalam satu transaksi.
- Ubah volunteer tidak lagi menimpa shift yang sudah check-in, ukuran kaos tidak bisa diganti setelah kaos diambil (B5), divisi/shift divalidasi milik event yang sama.
- Jam check-in di daftar volunteer kini memakai WIB (sebelumnya zona server/browser, berbeda dengan halaman Hari H).
- Halaman 404 kustom gagal dirender karena memanggil fungsi dari modul klien; `buttonClass` dipindah ke modul bersama.
- Tata letak mobile: grid tidak lagi melebar karena tabel (horizontal scroll di Ringkasan), tabel Volunteer dan Panitia menjadi kartu di layar kecil, baris aksi vendor tidak terpotong.

### Desain
- Sistem desain v2: palet stone hangat dengan aksen indigo (`#4338CA`, menggantikan maroon; juga di sertifikat dan ID card), bayangan tipis hanya di kartu/menu/modal, metrik dalam satu panel bergaris (`MetricGrid`), tab bergaris bawah, input 36 px.
- App shell: pemilih organisasi, breadcrumb Organisasi › Event › Halaman dengan pemilih event di header, menu akun, logo baru.
- Halaman Event kosong menampilkan langkah awal (buat event, undang tim, divisi & shift, rekrut volunteer).
- Skeleton saat memuat halaman event, halaman error dan 404.
- Istilah "relawan" diseragamkan menjadi "Volunteer"; "password" menjadi "kata sandi".

### Tes
- Tes integrasi layanan tidak lagi bergantung pada seed: organisasi, event, divisi, shift, volunteer, slot, vendor, dan benefit dibuat di `beforeAll` dan dihapus di `afterAll`. Tes yang sebelumnya dilewati diam-diam bila data tidak ada (`if (benefit)`) kini gagal jika fixture hilang.

### Dependensi baru
- Tidak ada.

## [0.3.0] - 2026-12-13

### Alur end-to-end & perapian UI/UX
- **Autentikasi nyata** menggantikan pengalih peran (role switcher):
  - Login, daftar (membuat organisasi + Owner), dan logout: `POST /api/v1/auth/{login,register,logout}`.
  - Sesi berupa cookie bertanda tangan HMAC (`AUTH_SECRET`), password di-hash dengan `scrypt` bawaan Node (tanpa dependensi baru).
  - Middleware mengarahkan halaman non-publik ke `/login`. Pengguna non-anggota organisasi tidak lagi dibuatkan akun otomatis.
  - Peran mitra eksternal ditentukan dari data, bukan dari teks email: sponsor lewat `sponsors.rep_user_id`, talent lewat `management_email`, vendor lewat `contact_email`. Mitra hanya melihat datanya sendiri.
  - Migrasi: `20261213090000_add_user_password_hash` (kolom `users.password_hash`).
- **Sistem desain baru**: palet netral dengan satu aksen maroon, token warna RGB (mendukung opacity Tailwind), komponen bersama di `components/ui/kit.tsx` (Button, Card, Modal, Tabs, Badge, StatCard, EmptyState, dst.). Dialog konfirmasi dan toast menggantikan `alert()`/`confirm()`. Mode gelap dan tema lama dihapus.
- **App shell**: sidebar dengan pemilih event, navigasi dikelompokkan per fase dan difilter RBAC; drawer di mobile. Setiap halaman modul kini mengembalikan 404 jika peran tidak berhak membacanya (sebelumnya sebagian error 500 atau membocorkan data).
- **Ringkasan event**: metrik dihitung dari data nyata (angka analitik fiktif dihapus), checklist persiapan untuk manajer, aktivitas terbaru dari audit log. Volunteer mendapat halaman pribadi (kode, ID card, shift, perlengkapan, fee & sertifikat).
- **Divisi**: ubah divisi dan kepala divisi (`PATCH /api/v1/divisions/[id]`), kode divisi unik per event.
- **Panitia**: UI "hak akses modul" fiktif dihapus; kontak disamarkan untuk non-manajer.
- **Volunteer**: impor CSV dengan pratinjau, ID card dengan QR yang bisa dicetak, manajemen shift dengan kapasitas.
- **Kebutuhan antar-divisi**: aksi transisi mengikuti `RequisitionStateMachine`, penolakan wajib alasan ≥ 10 karakter, riwayat status.
- **Talent / Sponsor**: ubah status kontrak (`PATCH /api/v1/talents/[id]`), talent `CANCELLED` tidak bisa dijadwalkan (B10); status deliverable (`PATCH /api/v1/sponsors/[id]/deliverables`), tidak bisa `DELIVERED` jika sponsor belum bayar (B10).
- **Pra-event (logistik)**: tambah barang, ubah stok dengan audit log dan batas minimal jumlah yang sudah diambil (B5), pos pengambilan berdasarkan kode volunteer dengan row lock `SELECT … FOR UPDATE` sehingga stok tidak bisa negatif, kebutuhan kaos per ukuran. Endpoint: `/api/v1/inventory`, `/api/v1/inventory/[id]`, `/api/v1/inventory/pickup`.
- **Hari H**: check-in per hari (zona Asia/Jakarta) terhadap shift yang ditugaskan, check-in kedua hanya peringatan (B7), volunteer `PENDING` ditolak; pembagian konsumsi hanya untuk yang sudah check-in hari itu (B6); tutup/buka kembali slot (`PATCH /api/v1/consumption/slots/[id]`, buka kembali hanya Event Manager); antrean offline disimpan di `localStorage` dan dikirim otomatis saat online.
- **Pasca-event**: buat daftar fee & sertifikat untuk volunteer yang hadir (`POST /api/v1/benefits`), alur fee `UNPAID → PROCESSING → PAID` dengan unggah bukti transfer wajib (B8), nomor sertifikat `CERT/{KODE}/{TAHUN}/{NOMOR}` diterbitkan sekali saat pertama dicetak dengan advisory lock, sertifikat hanya untuk volunteer yang hadir, cetak sertifikat A4.
- **Penyimpanan file**: driver lokal (`STORAGE_DIR`, bawaan `.storage/`, di-ignore git) untuk PDF/JPG/PNG ≤ 5 MB dengan nama acak dan SHA-256; unduh lewat `GET /api/v1/files/[id]` khusus anggota organisasi. Driver S3/MinIO sesuai `architecture.md` belum dibuat.
- **Seed**: semua akun demo memakai password `demo1234`; setiap divisi volunteer punya shift dan setiap volunteer diterima ditugaskan; tanggal event diselaraskan ke tengah malam WIB; data fiktif yang melanggar aturan dihapus (porsi terlayani tanpa distribusi, fee `PAID` tanpa bukti, nomor sertifikat sebelum dicetak).
- **Tes**: tes pencairan fee diperbarui mengikuti alur B8 (proses → bukti → lunas) dan kini juga memastikan lompatan `UNPAID → PAID` ditolak.

### Dependensi baru
- `qrcode` (^1.5.4) dan `@types/qrcode` (dev) di `apps/web`: membuat QR berisi kode volunteer pada ID card agar bisa dipindai di pos check-in. Dipilih karena kecil, tanpa dependensi native, dan berjalan di browser.

## [0.2.0] - 2026-10-09

### Full-Stack Relational CRUD across Core Operational Modules
- **Divisi (`/divisions`)**:
  - `POST /api/v1/divisions`: Pembuatan divisi baru dengan pemilihan Kepala Divisi (`divisionHeadId`) dari anggota organisasi.
  - `DELETE /api/v1/divisions/[id]`: Penegakan aturan **Rule B2** (pencegahan penghapusan divisi jika memiliki committee aktif, volunteer, atau requisition terkait).
  - UI Modal interaktif dengan validasi form dan feedback error 409 Conflict.
- **Panitia Resmi (`/committee`)**:
  - `POST /api/v1/committee`: Pendaftaran panitia resmi yang tertaut langsung ke `Division` aktif dalam event.
  - `DELETE /api/v1/committee/[id]`: Penghapusan panitia resmi dengan audit log otomatis.
- **Volunteer / Relawan (`/volunteers`)**:
  - `POST /api/v1/volunteers`: Pendaftaran relawan dengan penugasan divisi, pemilihan ukuran kaos, dan kontak darurat.
  - Status lifecycle (Approve, Reject, Delete) terhubung ke relasi divisi dan rekap kuota.
- **Kebutuhan Antar-Divisi (`/requisitions`)**:
  - Pembuatan requisition (`POST /api/v1/requisitions`) dengan relasi `fromDivision` dan `toDivision`, item barang, serta transisi state machine berbasis izin RBAC.
- **Vendor & Kru Lapangan (`/vendors`)**:
  - `POST /api/v1/vendors`: Registrasi mitra vendor dengan kategori layanan dan kontak PIC.
  - `POST /api/v1/vendors/[id]/crews`: Pendaftaran kru lapangan terpaut ke vendor mitra.
  - `DELETE /api/v1/vendors/[id]`: Penghapusan vendor beserta data terasosiasi.
- **Talent & Showtime (`/talents`)**:
  - `POST /api/v1/talents`: Penambahan artis/talent panggung, PIC pendamping, dan rider teknis.
  - `POST /api/v1/talents/[id]/shows`: Penjadwalan tampil panggung (*showtime*) dengan panggung, waktu mulai, dan selesai.
  - `DELETE /api/v1/talents/[id]`: Penghapusan data talent.
- **Sponsor & Deliverables (`/sponsors`)**:
  - `POST /api/v1/sponsors`: Registrasi sponsor mitra dengan paket tier (Platinum, Gold, Silver), nominal kontrak, dan status pelunasan.
  - `POST /api/v1/sponsors/[id]/deliverables`: Pendaftaran deliverables kemitraan (logo panggung, banner, mention media sosial).
  - `DELETE /api/v1/sponsors/[id]`: Penghapusan sponsor mitra.
- **Tema & Desain UI**:
  - Seluruh modal input, tombol aksi, dan tabel data konsisten mengadopsi tema **Warm Linen & Royal Maroon Light Mode** dengan estetika Soft UI.

## [0.1.0] - 2026-10-09

### Fondasi & Arsitektur (M0)
- Inisialisasi struktur monorepo (`packages/shared`, `packages/db`, `apps/web`).
- Konfigurasi Prisma ORM dengan PostgreSQL, model lengkap 36 entitas bisnis sesuai `schema.md`.
- Migrasi database awal: `20261009100737_init_schema`.
- Script seed pengembangan (`packages/db/src/seed.ts`):
  - 1 Organisasi: Nusantara Creative Event Organizer
  - 1 Event: Festival Musik Nusantara 2026
  - 6 Divisi: Acara, Logistik, Konsumsi, Sponsorship, Humas, Keuangan
  - 10 Akun pengujian RBAC (Owner, Event Manager, 3 Head Divisi, Committee, Volunteer, Talent Mgr, Sponsor Rep, Vendor Admin)
  - 20 Committee resmi & 150 Volunteer dengan kode `VOL-0001` s/d `VOL-0150`
  - 4 Vendor & 10 kru lapangan
  - 2 Talent (Kunto Aji, Nadin Amizah) & jadwal pertunjukan
  - 3 Sponsor (Telkomsel, BCA, Hydro Coco) beserta paket & deliverables
  - 6 Slot konsumsi untuk 2 hari pelaksanaan
  - 10 Requisition dengan berbagai status dan prioritas
- Enkripsi AES-256-GCM (`lib/security/crypto.ts`) untuk perlindungan data identitas dan kontak personal.
- Helper isolasi tenant `withOrgScope` di `@eventops/db` dan verifikasi event-organization di domain services.

### Event & Divisi (M1)
- Dashboard event overview dengan metrik agregasi: progres fase, kebutuhan terbuka, kehadiran relawan, persentase konsumsi, dan 10 riwayat audit log append-only terbaru.
- Manajemen 6 divisi dengan aturan Rule B2: divisi tidak dapat dihapus jika masih memiliki committee, volunteer, atau kebutuhan aktif.

### Committee & Volunteer (M2)
- Modul pendaftaran dan penugasan shift relawan.
- Fitur approval / reject relawan oleh Head Divisi atau Event Manager.
- Presensi check-in relawan dengan pencegahan check-in ganda di hari yang sama dan penolakan relawan yang berstatus `REJECTED`/`WITHDRAWN`.
- Perlindungan privasi kontak personal di tabel Committee sesuai matriks RBAC.

### Pre-event & Logistik (M3)
- Pelacakan stok fisik kaos (berdasarkan varian ukuran), ID card, dan perlengkapan.
- Perhitungan stok terdistribusi vs sisa stok secara real-time.

### Kebutuhan Antar-Divisi & Vendor (M4)
- State machine formal `RequisitionStateMachine` untuk transisi status:
  - `DRAFT` ➔ `SUBMITTED` ➔ `APPROVED` / `REJECTED` ➔ `IN_PROGRESS` ➔ `FULFILLED` ➔ `CLOSED`
  - Validasi penolakan (`REJECTED`) wajib menyertakan alasan minimal 10 karakter.
  - Pembatasan hak persetujuan hanya untuk Kepala Divisi tujuan.
  - Setiap transisi memicu pencatatan ke `requisition_events` dan `audit_logs`.
- Manajemen vendor, pemesanan logistik, dan absensi kru lapangan.

### Talent & Sponsor (M5)
- Manajemen talent, jadwal tampil panggung (rundown), dan riders teknis.
- Manajemen paket sponsor, pemantauan pembayaran, dan status pemenuhan deliverable.

### Operasional Hari H (M6)
- Distribusi konsumsi per slot waktu dengan validasi relawan harus sudah check-in hari ini.
- Pencegahan distribusi makanan ganda (`ALREADY_SERVED`) per slot per penerima.
- Stasiun presensi check-in via input kode QR.
- Dukungan antrean offline (`client_op_id` & `client_timestamp`) dengan endpoint sinkronisasi idempoten (`/api/v1/sync`).

### Post-event, Benefit & Audit (M7)
- Manajemen pencairan fee panitia/relawan dengan verifikasi file bukti transfer dan jejak audit.
- Restriksi pencairan fee hanya untuk Owner atau Event Manager.
- Pengelolaan nomor sertifikat unik dengan format `CERT/{EVENT}/{YEAR}/{NUM}` dan status cetak.
- Audit logger append-only (`AuditLogger`) dengan sanitasi otomatis data sensitif (phone, email, password, token).

### Pengujian & Kualitas Kode
- 24 unit & integration test melewati Vitest:
  - State machine transisi valid dan invalid.
  - Matriks hak akses RbacGuard dan tenant isolation.
  - Integrasi Requisition, Volunteer, Consumption, Benefit, dan Tenant Scope.
- Typecheck TypeScript strict tanpa error di seluruh workspace.
- Kompilasi production Next.js berhasil.

## [0.2.0] - 2026-10-09 - Audit UI/UX & Cross-Module Synchronization

### Audit & Benchmarking (Komparasi Industri: Cvent, Linear Ops, Rosterfy)
- **Eliminasi UI Bentrok & Collision**: Merombak seluruh kartu kebutuhan (*requisition cards*), tabel relawan, dan aksi pencairan benefit menjadi layout adaptif modular tanpa tabrakan tombol.
- **Sinkronisasi Reaktif Lintas-Modul**:
  - Check-in relawan pada stasiun presensi hari H kini secara instan mengaktifkan hak kelayakan jatah makan pada slot konsumsi tanpa reload halaman.
  - Distribusi makanan langsung menginkrementasi kuota slot konsumsi dan memperbarui kartu metrik secara reaktif.
  - Transisi status kebutuhan langsung memperbarui status badge dan linimasa audit secara optimistik.

### Redesain Command Center & Visual Polishing
- **Executive Command Center (Overview)**:
  - Phase Stepper 3 Tahap (Pre-Event ➔ Hari H ➔ Pasca-Event) dengan indikator aktif & persentase kesiapan operasional (*Readiness Dial*).
  - Quick Action Command Hub untuk navigasi instan antar-modul lapangan.
- **Requisition Management (Pengadaan)**:
  - KPI Stat Bar (Total Kebutuhan, Menunggu Approval, Sedang Dikerjakan, Terpenuhi/Ditutup).
  - Filter chips multi-kategori (Arah Pengajuan, Status workflow, Prioritas, Pencarian teks).
  - Drawer / Modal Linimasa Jejak Audit (*Audit History Timeline*) yang menampilkan seluruh aktor dan riwayat perubahan status.
- **Staff & Volunteer Operations**:
  - Filter presensi multi-kondisi (Semua, Sudah Check-in, Belum Check-in).
  - Modal **Official Volunteer Pass / Lanyard ID Card** dengan kode QR terintegrasi dan opsi cetak.
  - Layout kartu adaptif untuk perangkat mobile (<640px).
- **Post-Event & Finance Hub**:
  - Dialog verifikasi pencairan honorarium dengan unggah bukti transfer dan kanal perbankan.
  - Modal **Piagam Penghargaan / Digital Certificate of Appreciation** berstandar resmi dengan ornamen emas dan nomor registrasi kriptografis.
- **Executive Account Popover**:
  - Penggantian elemen `<select>` akun kasar dengan Role Switcher dropdown berdesain executive card lengkap dengan avatar, role badge, dan deskripsi peran.

## [0.3.0] - 2026-10-09 - Soft UI Dashboard React Layout & Maroon Luxury Palette Harmonization

### Soft UI Dashboard React Architecture
- **Struktur Tata Letak 4-Tier**: Mengadopsi arsitektur hierarki visual referensi Soft UI Dashboard React (`21st.dev/@creativetimofficial/templates/soft-ui-dashboard-react`):
  1. **Tier 1 (4 Mini Stat KPI Cards)**: Grid 4 kartu metrik (Fase Berjalan, Permintaan Logistik, Presensi Relawan, Distribusi Konsumsi) dengan indikator tren dan kotak ikon gradien rounded-square di sisi kanan.
  2. **Tier 2 (Featured Banner & Rocket Card)**: 
     - *Built by Developers Card* (7 kolom): Banner komando event dengan deskripsi orkestrasi 6 divisi, tanggal/venue badge, tautan pengadaan logistik, dan kartu ilustrasi target hadirin di sisi kanan.
     - *Work with the Rockets Card* (5 kolom): Kartu highlight gelap (Maroon Night) dengan indikator radial circular kesiapan Hari-H operasional, metrik presensi/konsumsi, dan inspeksi posko lapangan.
  3. **Tier 3 (Analytics & Charts)**:
     - *Active Users Card* (5 kolom): Kontainer gelap dengan SVG Bar Chart interaktif distribusi beban shift relawan (pagi-malam) + 4 mini metric badge di baris bawah.
     - *Sales Overview Card* (7 kolom): SVG Dual-Line & Area Chart kurva bezier halus dengan gradien Amber Glow & Wine Maroon untuk memantau arus permintaan vs realisasi logistik.
  4. **Tier 4 (Data Tables & Timelines)**:
     - *Projects Table* (8 kolom): Tabel status pemenuhan tugas per divisi lengkap dengan badge inisial divisi, koordinator/anggota tim, jumlah logistik, dan bar progres persentase Soft UI.
     - *Orders Overview Timeline* (4 kolom): Linimasa vertikal histori log audit append-only dengan node lingkaran berwarna dan timestamp WIB.

### Floating Inset Sidebar & Header
- **Floating Sidebar**: Menransformasi sidebar menjadi kartu mengambang (*floating inset card*) dengan radius `rounded-2xl`, border halus, 32x32px square icon box pada setiap menu navigasi, dan widget panduan operasional (SOP & Docs) di bagian bawah.
- **Floating Glass Header**: Mengambang di atas konten dengan breadcrumbs home, input pencarian berestetika Soft UI, pill status online, dan integrasi role switcher.

### Harmonisasi Palet Warna Landing Page (Maroon Luxury & Warm Linen)
- Mengadopsi warna brand landing page secara konsisten di seluruh dashboard:
  - Background kanvas: `#F7F4EE` (Warm Linen)
  - Dark Surface / Header: `#2A1411` (Maroon Night)
  - Brand Accent: `#7A2E33` (Royal Maroon) & `#FFC46B` (Warm Amber Glow)
  - Typography: Espresso ink `#1C1412` dan kontras linen `#EFE9DF`
- Harmonisasi seluruh sub-halaman dashboard (Divisi, Panitia, Relawan, Kebutuhan Antar-Divisi, Vendor, Talent, Pre-Event, Hari H, dan Pasca-Event).

## [0.3.1] - 2026-10-09 - Eye-Friendly Ergonomic Dark Mode Overhaul

### Ergonomic Dark Palette (Anti-Eye Strain / Anti Sakit Mata)
- **Eliminasi Kanvas Coklat-Merah Keruh**: Mengganti palet dark mode yang sebelumnya berbasis *deep chocolate red* (`#1B0E0D`, `#241312`, `#3D2422`) yang menyebabkan *chromatic aberration* dan silau mata, dengan **Slate Obsidian Palette berstandar industri modern**:
  - Background kanvas: `#0D1117` (Deep Soft Obsidian / Slate Matte)
  - Surface kartu & kontainer: `#161B22` (Soft Layered Surface)
  - Surface interaktif & baris tabel: `#1F2631` (Subtle Neutral Hover)
  - Elevated popover & modal: `#282E3D`
  - Border garis: `#2B3342` (Garis netral tegas tanpa kilau merah yang menyilaukan)
  - Tipografi: Off-white alami `#F0F3F6` dan slate muted `#94A3B8` dengan kontras WCAG AAA.

### Kalibrasi Aksen Wine Maroon & Amber
- Aksen warna maroon dikalibrasi menjadi *Soft Wine Rose* (`#C94B54`) yang sejuk di mata pada latar gelap dan tidak menimbulkan *glare*.
- Tombol widget SOP pada sidebar yang sebelumnya putih pekat diubah menjadi tombol aksen bertema serasi (`bg-accent hover:bg-accent-hover text-white`).
- Area chart & bar chart pada halaman overview dikalibrasi menggunakan gradien lembut slate dan rose-amber tanpa warna saturasi tajam.

### Standarisasi Token Desain Komponen
- Menyelaraskan seluruh kelas hardcoded `zinc-` pada tabel `VolunteersClient`, `RequisitionsClient`, dan `PostEventClient` ke token desain semantik (`bg-surface`, `bg-surface-muted`, `border-border`, `text-text`, `text-text-muted`) sehingga transisi antara Light dan Dark mode berjalan serasi dan nyaman di mata.

## [0.3.2] - 2026-10-09 - Integrasi Grafik Backend Nyata & Pemaksimalan Pure Light Mode

### Integrasi Backend Database untuk Seluruh Grafik Analitik
- **Distribusi Beban Shift Relawan (Bar Chart)**:
  - Mengganti data dummy estimasi dengan kalkulasi langsung dari tabel Prisma `Shift` dan `VolunteerShift`.
  - Sistem menghitung relawan yang bertugas pada setiap jendela operasional per 2 jam (07:00 s/d 21:00 WIB) sesuai jadwal shift hari H, persentase beban terhadap kapasitas total, serta tooltip jumlah personil aktif.
- **Arus Distribusi Logistik & Konsumsi (Dual-Line & Area Chart)**:
  - Mengganti koordinat kurva SVG statis prototype dengan fungsi generator kurva bezier dinamis `buildSmoothSvgPath` yang menghitung posisi `x, y` secara matematis langsung dari `analytics.flowPoints`.
  - Titik data akumulasi dihitung dari target dan realisasi `ConsumptionSlot` (Sarapan, Makan Siang, Makan Malam) serta status pemenuhan pada tabel `Requisition`.
  - Titik interaktif `<circle>` dilengkapi tooltip informatif real-time saat diarahkan kursor.

### Pemaksimalan Pure Light Mode (Warm Linen & Royal Maroon)
- **Eliminasi Kotak Gelap / Hitam yang Tertinggal**:
  - Kartu **Kesiapan Lapangan** (5 kolom) dirombak dari kontainer hitam legam menjadi kartu Light Mode berlatar `bg-surface` dengan ornamen border warm linen dan indikator gauge lingkaran elegan.
  - Kartu ilustrasi **Target Acara** diselaraskan ke gradien brand Royal Maroon (`#7A2E33` ke `#5C1E23`) dengan aksen teks emas `#FFC46B`.
  - Kontainer **Distribusi Beban Shift** dirombak dari latar hitam menjadi kontainer berlatar terang lembut `#FAF7F2` dengan batang bar gradien Maroon-ke-Amber yang kontras dan bersih.
- **Pembersihan Residual Dark Mode**:
  - Menambahkan script inisialisasi pada `<head>` di `layout.tsx` untuk menghapus paksa kelas `.dark` dan membersihkan `eventops_theme` dari `localStorage`, menjamin tampilan tetap konsisten di Mode Terang.

### Presisi Simetri Layout & Eliminasi Tombol Collapse
- Header atas kini berada dalam kontainer yang sama persis dengan konten di bawahnya (`max-w-[1600px]`, padding simetris kiri-kanan, dan tinggi atas yang sejajar dengan floating sidebar).
- Menghilangkan tombol collapse panel kiri pada header desktop dan sidebar brand area sesuai arahan pengguna.


