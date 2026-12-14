# Audit Sistem — Desember 2026

Audit menyeluruh atas alur, keamanan, dan UI EventOps, dijalankan dari database kosong: daftar akun → buat EO →
buat event → tim → divisi → semua modul → login per peran. Perubahan rinci ada di `CHANGELOG.md` versi 0.4.0.

## Temuan dan status

| # | Area | Temuan | Dampak | Status |
|---|---|---|---|---|
| 1 | Keamanan | `getCurrentActor` tidak memeriksa bahwa `eventId` milik organisasi di URL | Owner EO A bisa menulis ke event EO B dengan perannya sendiri | Diperbaiki, diuji manual: akses lintas EO menghasilkan 404 |
| 2 | Keamanan | Tambah kru vendor tidak memeriksa vendor milik organisasi | Kru bisa ditempel ke vendor organisasi lain | Diperbaiki |
| 3 | Keamanan | Login/daftar tanpa batas percobaan; `AUTH_SECRET` punya nilai bawaan | Tebak kata sandi; sesi bisa dipalsukan bila env lupa diisi | Diperbaiki: rate limit dan `AUTH_SECRET` wajib di produksi |
| 4 | Alur | Slot konsumsi hanya bisa berasal dari seed | Fitur konsumsi Hari H tidak bisa dipakai di event baru | Diperbaiki: buat slot dari halaman Hari H |
| 5 | Alur | Pesanan vendor hanya ditampilkan, tidak bisa dibuat | Modul vendor setengah jadi | Diperbaiki: buat pesanan dan alur status |
| 6 | Alur | Daftar akun otomatis membuat organisasi; tidak ada cara menambah anggota tim | Panitia/volunteer yang mendaftar malah punya EO sendiri | Diperbaiki: onboarding dan Pengaturan › Tim |
| 7 | Alur | Akun tidak tertaut ke data panitia/volunteer/mitra yang dibuat dengan email yang sama | Peran tidak muncul saat orangnya masuk | Diperbaiki: penautan otomatis lewat email |
| 8 | Bug | Respons berisi `BigInt` gagal diserialisasi | Tambah talent dengan fee tampil gagal padahal tersimpan | Diperbaiki terpusat di `jsonSuccess` |
| 9 | Bug | Nomor kode volunteer dihitung di luar transaksi | Kode ganda saat input bersamaan | Diperbaiki: advisory lock |
| 10 | Bug | Ubah volunteer menimpa shift yang sudah check-in | Riwayat kehadiran hilang | Diperbaiki |
| 11 | Bug | Jam check-in di daftar volunteer tidak memakai WIB | Jam berbeda antar halaman, hydration mismatch | Diperbaiki |
| 12 | Bug | Halaman 404 kustom error karena memanggil fungsi modul klien di server | Pengguna tanpa akses melihat "Terjadi kesalahan" | Diperbaiki |
| 13 | UI | Halaman Ringkasan melebar horizontal di 375 px; tabel tidak berubah menjadi kartu | Sulit dipakai di HP saat Hari H | Diperbaiki untuk Ringkasan, Volunteer, Panitia, Vendor |
| 14 | Tes | Tes integrasi bergantung pada data seed lama | Tes gagal setelah seed dibersihkan; sebagian tes lolos diam-diam | Diperbaiki: fixture sendiri |

## Matriks akses yang diverifikasi

Dijalankan dengan akun di `AKUN.md` setelah alur penyiapan selesai.

| Peran | Halaman yang terbuka | Lainnya |
|---|---|---|
| Owner, Admin | Semua modul, Pengaturan lengkap | — |
| Kepala divisi | Semua modul event | Pengaturan: hanya Akun saya |
| Panitia | Semua modul kecuali Pasca-event | 404 untuk Pasca-event |
| Volunteer | Beranda pribadi (ID card, shift, perlengkapan, fee) | 404 untuk modul lain |
| Admin vendor | Vendor (hanya vendornya), Hari H | 404 untuk lainnya |
| Perwakilan sponsor | Sponsor (hanya sponsornya) | 404 untuk lainnya |
| Manajer talent | Talent (hanya talentnya) | 404 untuk lainnya |

## Audit kelengkapan fitur (v0.5.0)

Dibandingkan dengan PRD dan sistem sejenis (platform manajemen event, manajemen volunteer, dan run-of-show).

| Area | Sebelum | Sekarang |
|---|---|---|
| Tugas divisi (PRD M2) | Model ada, tanpa UI | Papan tugas, penanggung jawab, tenggat, prioritas, notifikasi |
| Rundown / run of show | Hanya jadwal talent | Rundown seluruh acara, status live, cetak, CSV |
| Anggaran | Tidak ada | Rencana vs realisasi + pesanan vendor, fee talent, sponsor |
| Insiden Hari H | Tidak ada | Log insiden, tingkat, penanganan, notifikasi tingkat tinggi |
| Pendaftaran volunteer (PRD M4) | Hanya input/impor oleh panitia | Formulir publik dengan buka/tutup dan seleksi |
| Check-out volunteer (M4) | Kolom ada, tanpa UI | Mode check-out di Hari H |
| Kehadiran kru vendor (M9) | Model ada, tanpa UI | Tab Kru vendor di Hari H |
| Komunikasi talent (M10) | Model ada, tanpa UI | Riwayat komunikasi per talent |
| Komentar kebutuhan (M8) | Model ada, tanpa UI | Diskusi di detail kebutuhan |
| Notifikasi (M12) | Model ada, tanpa UI | Lonceng notifikasi di header |
| Laporan akhir & ekspor | Tidak ada | Ringkasan cetak/PDF, log aktivitas, 7 jenis CSV |

Masih di luar cakupan: tiket/penjualan untuk penonton, kirim email/WhatsApp otomatis, aplikasi mobile native.

## Belum dikerjakan / keputusan yang perlu diketahui

- **Login dengan kata sandi menyimpang dari `rules.md` C4** (magic link / Google OAuth, tanpa penyimpanan kata sandi).
  Dipilih atas permintaan pemilik produk agar login seperti sistem pada umumnya. Kata sandi di-hash `scrypt`. Bila C4 tetap
  berlaku untuk produksi, magic link perlu layanan email yang belum ada.
- **Autentikasi ulang untuk aksi sensitif** (C4: pencairan, ubah peran) belum dibuat.
- **Lupa kata sandi** ditangani Owner/Admin lewat atur ulang di Pengaturan › Tim, karena belum ada pengiriman email.
- **Notifikasi** hanya di dalam aplikasi (polling 60 detik); belum ada push, email, atau WhatsApp.
- **Rate limit disimpan di memori**: cukup untuk satu instance. Untuk beberapa instance perlu Redis.
- **Penyimpanan file** masih driver lokal; driver S3/MinIO sesuai `architecture.md` belum dibuat.
- Halaman event memakai `loading.tsx` (streaming), sehingga halaman tanpa akses tampil sebagai 404 tetapi dengan
  status HTTP 200. Tidak berpengaruh pada keamanan (data tidak dikirim).
- Scan QR kamera hanya berjalan di browser yang mendukung `BarcodeDetector` (Chrome/Edge Android, ChromeOS, macOS).
  Di iOS Safari tetap pakai ketik kode atau pemindai USB.

## Cara verifikasi ulang

```bash
npm run db:seed
```

```bash
npm test
```

```bash
cd apps/web && npx next build
```

Lalu ikuti alur di `docs/AKUN.md` dari langkah 1.
