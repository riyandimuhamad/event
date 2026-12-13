# Akun Pengembangan

Seed lokal (`npm run db:seed`) **hanya membuat akun pengguna**. Tidak ada organisasi (EO), event, divisi,
atau data operasional. Sistem langsung bisa dipakai: masuk, buat EO, lalu bangun event dari nol.

Semua akun memakai kata sandi yang sama:

```
eventops2026
```

| Email | Nama | Dipakai sebagai |
|---|---|---|
| `owner@eventops.local` | Rina Wulandari | Owner EO (membuat organisasi) |
| `manager@eventops.local` | Andi Pratama | Admin / Event Manager |
| `kadiv.acara@eventops.local` | Dewi Lestari | Kepala Divisi Acara |
| `kadiv.logistik@eventops.local` | Bayu Saputra | Kepala Divisi Logistik |
| `panitia@eventops.local` | Fajar Nugroho | Panitia |
| `volunteer@eventops.local` | Putri Maharani | Volunteer |
| `vendor@eventops.local` | Hendra Gunawan | Admin Vendor |
| `sponsor@eventops.local` | Maya Safira | Perwakilan Sponsor |
| `talent@eventops.local` | Yoga Prasetyo | Manajer Talent |

Peran **tidak** melekat pada akun. Peran muncul dari data yang Anda buat di aplikasi, sama seperti di
produksi. Sebelum langkah di bawah dijalankan, semua akun selain Owner akan diarahkan ke halaman
onboarding ("Akun Anda belum tergabung di organisasi mana pun") saat masuk.

> Akun ini hanya untuk lingkungan lokal. Seed menolak berjalan saat `NODE_ENV=production`
> kecuali `SEED_ALLOW_PRODUCTION=true` diset secara sadar.

## Alur menyiapkan EO dari nol

1. **Masuk sebagai Owner** (`owner@eventops.local`) di `/login`. Karena belum punya organisasi, Anda diarahkan
   ke `/onboarding` → isi nama EO → **Buat organisasi**.
2. **Buat event** dari halaman Event (tombol *Buat event*). Setelah tersimpan Anda langsung dibawa ke halaman Divisi.
3. **Tambah tim inti** di *Pengaturan › Tim › Tambah anggota*:
   - `manager@eventops.local` dengan peran **Admin** → bisa mengelola semua event.
   - `kadiv.acara@…` dan `kadiv.logistik@…` dengan peran **Anggota**.
   - Email yang sudah terdaftar langsung tertaut. Email baru dibuatkan akun dengan kata sandi sementara
     yang ditampilkan **sekali** di layar.
4. **Buat divisi** (mis. Acara `ACR`, Logistik `LOG`) dan pilih kepala divisinya dari daftar anggota tim.
5. **Tambahkan orang lain lewat modulnya masing-masing, memakai email di tabel**. Akun otomatis
   tertaut ke data tersebut, saat data dibuat atau saat orangnya masuk berikutnya:

   | Modul | Isi email di kolom | Akun yang tertaut |
   |---|---|---|
   | Panitia | Email | `panitia@eventops.local` |
   | Volunteer | Email | `volunteer@eventops.local` |
   | Vendor & kru | Email kontak vendor | `vendor@eventops.local` |
   | Sponsor | Email perwakilan | `sponsor@eventops.local` |
   | Talent | Email manajemen | `talent@eventops.local` |

6. Keluar, lalu masuk dengan akun lain untuk melihat aplikasi dari sudut pandang peran tersebut:
   - **Kepala divisi** melihat kebutuhan masuk divisinya dan volunteer divisinya.
   - **Volunteer** melihat beranda pribadi: shift, ID card dengan QR, dan status fee/sertifikat.
   - **Vendor, sponsor, talent** hanya melihat modul miliknya sendiri.

## Mendaftar akun baru

`/register` membuat akun kosong (nama, email, kata sandi). Akun baru bisa membuat organisasinya sendiri,
atau menunggu ditambahkan oleh pengelola EO lain memakai email yang sama.

## Mengatur ulang data

```bash
npm run db:seed
```

Perintah di atas **menghapus seluruh isi database** lalu membuat ulang sembilan akun di atas.
