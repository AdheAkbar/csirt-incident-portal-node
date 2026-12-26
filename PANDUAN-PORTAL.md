# Portal CSIRT Lampung — panduan operasional

## Menjalankan di Windows

Gunakan Node.js 18 atau lebih baru, npm dan MySQL atau MariaDB dari XAMPP. Pengujian lokal memakai Node.js 24.16.0 dan MariaDB 10.4.32. Aplikasi memakai Express, HTML, JavaScript, EJS, CSS lokal, dan Chart.js. Tidak perlu menjalankan Firebase, Apache atau kompilasi Tailwind.

1. Aktifkan MySQL XAMPP. Instal dependensi dengan `npm.cmd ci` pada salinan baru.
2. Pertahankan `.env` yang sudah ada. Jika belum ada, salin `.env.example` menjadi `.env` dan isi konfigurasi di komputer lokal. Gunakan nilai acak yang berbeda untuk kedua rahasia sesi. Gunakan hash bcrypt untuk akun admin.
3. Basis data lokal `csirt_db` sudah diinisialisasi. Untuk instalasi kosong, buat basis data utf8mb4 dan tabel awal `incidents` dari definisi CREATE TABLE di `scripts/demo.sql` saja. Jangan impor INSERT contoh ke basis data operasional. Cadangkan data lama sebelum migrasi. Jalankan `npm.cmd run db:migrate`. Skrip menerapkan migrasi 001, 002, dan 003. Pada data PHP lama, tinjau [panduan migrasi](PANDUAN-R1.md) untuk backfill dan rekonsiliasi sebelum mengaktifkan pelaporan.
4. Jalankan `npm.cmd start`. Buka [Lapor Insiden](http://127.0.0.1:3000/lapor), [Lacak Tiket](http://127.0.0.1:3000/lapor#lacak), [Asisten AI](http://127.0.0.1:3000/lapor#asisten), [Panduan](http://127.0.0.1:3000/lapor#panduan) dan [Panel Admin](http://127.0.0.1:3000/masuk-admin).
5. Periksa [kesiapan MySQL](http://127.0.0.1:3000/health/ready). Status 200 menunjukkan koneksi database tersedia. Gunakan Ctrl+C untuk menghentikan proses yang Anda mulai di terminal.

| Cara membuka | Efek |
| --- | --- |
| `npm.cmd start` | Server utama, port dari `.env`, saat ini 3000 |
| `buka-preview.bat` atau `npm.cmd run preview` | Aplikasi yang sama di 3100, memakai **database utama**. Berkas BAT membuka dua halaman ketika server siap. Ubah `PREVIEW_PORT` di PowerShell untuk memilih port lain. |
| `buka-lokal.bat` atau `npm.cmd run local` | Profil latihan terpisah di `storage/demo`. Memakai named pipe MariaDB, data contoh, dan akun latihan yang dibuat secara lokal. Port awal 3100. Hentikan pratinjau di port tersebut sebelum memulai latihan. |

## Alur kerja

- Isi identitas, judul, tanggal, tingkat dampak dan kronologi. Lampirkan satu PDF hingga 5 MB jika perlu. Draf teks tersimpan di perangkat hingga 24 jam dan dibersihkan ketika formulir dibuka kembali setelah kedaluwarsa. PDF tidak disimpan dalam draf. Gunakan **Hapus draf** pada perangkat bersama.
- Setelah mengirim, simpan nomor tiket. Pilih **Lacak Tiket**, lalu verifikasi alamat email dengan OTP enam digit. Pemilik tiket dapat menambah catatan. Detail yang sedang dibuka diperiksa ulang setiap 30 detik saat tidak sedang diedit.
- Dalam mode simulasi email, buka berkas terbaru di `storage/mail` pada mesin server. Kode hanya dibuat untuk alamat yang mempunyai laporan dan berlaku sepuluh menit. Jangan membagikan folder tersebut. Produksi memerlukan `MAIL_MODE=smtp` dan pengaturan SMTP yang sah.
- Masuk dengan akun admin pada `.env`. Pilih laporan, baca bukti, tulis catatan internal dan tanggapan publik secara terpisah. Draf dari asisten perlu diperiksa sebelum disimpan. Perubahan tahap **Selesai** menerbitkan PDF privat. Membuka kembali tiket atau menerbitkan revisi mencabut akses ke versi sebelumnya. Pengarsipan terpisah dari status. Tombol **Urungkan** tersedia selama sembilan detik.
- Gunakan Ctrl+K atau ⌘K untuk mencari halaman dan tiket yang sudah dimuat. Tombol panah memilih hasil. Escape menutup dialog. Gunakan Tab untuk berpindah antaraksi.

## Konfigurasi yang masih memerlukan layanan eksternal

**Chat lokal untuk pelapor.** Pada mesin pengembangan ini, `LOCAL_CHAT=1` di `.env` memilih Qwen2.5 1.5B Instruct untuk percakapan pelapor. Model dijalankan oleh proses Node di CPU, satu permintaan sekaligus. Draf admin tetap memakai pengaturan 9Router. Produksi mengabaikan opsi ini. Untuk kembali ke 9Router, siapkan HTTPS atau tunnel, atur `LOCAL_CHAT=0` dan mulai ulang portal.

Berkas model dan runtime berada di folder yang diabaikan Git. Untuk memasang ulang dengan Node 24, jalankan `npm install --prefix storage/ai node-llama-cpp@3.22.5 --ignore-scripts`. Simpan [model resmi Qwen](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf) di `storage/ai/qwen.gguf` dan verifikasi SHA-256 `6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e`. Jalankan `npm start`, lalu `node --test tests/local-chat.test.js` dari terminal lain untuk memeriksa jawaban dua giliran di Chrome.

**9Router.** Isi `NINEROUTER_BASE_URL`, `NINEROUTER_API_KEY`, dan `NINEROUTER_MODEL` hanya di lingkungan proses server atau `.env` yang diabaikan Git. Gunakan HTTPS dengan sertifikat sah atau tunnel terautentikasi yang berakhir di loopback. Alamat dasar harus berakhir dengan `/v1`. Cabut kunci lama yang pernah masuk riwayat Git. Riwayat belum ditulis ulang. Setelah mengganti konfigurasi, mulai ulang server dan gunakan **Integrasi 9Router → Uji koneksi**. Model awal AdheRouter dapat diubah oleh admin. Pilihan admin di database diutamakan.

`GET /api/ai/health?provider=router` memeriksa daftar model. Bila layanan tidak tersedia, status 503 tidak menghentikan portal. Indikator UI membaca nilai `ok`. Percakapan memakai `POST /api/ai/chat`, sesi dan token CSRF. Bila diaktifkan, pesan pengguna dikirim ke penyedia. Konteks tiket dari database dibatasi ke status dan tingkat keparahan milik pelapor. Draf admin memakai jenis, tingkat keparahan dan tahap. Jangan kirim informasi rahasia. Saat koneksi tidak tersedia, bantuan lokal menggunakan aturan dan contoh kalimat, tanpa model generatif.

**Google reCAPTCHA.** Profil lokal memakai `RECAPTCHA_ENABLED=0` karena localhost tidak terdaftar untuk kunci situs saat ini. Setelah mendaftarkan domain, atur `RECAPTCHA_ENABLED=1`, lengkapi pasangan kunci, lalu mulai ulang. Dalam produksi, verifikasi dan pasangan kunci wajib walaupun opsi lokal dinonaktifkan.

**Layanan resmi.** Waktu 15 menit, 1 jam, 4 jam dan 24 jam adalah estimasi dari prototipe proyek. Belum ada verifikasi bahwa nilai ini merupakan SLA resmi BSSN atau komitmen instansi. Verifikasi kontak dan kewenangan penerbitan surat sebelum publikasi. PDF lokal ditandai simulasi dan tidak ditandatangani secara elektronik.

## Perubahan utama Fase 1–7

| Area | Berkas |
| --- | --- |
| Desain dan navigasi | `MASTER.md`, `public/index.html`, `public/css/apple-csirt.css`, `public/assets/siger.svg`, `public/assets/teluk.svg`, `public/js/shell.js`, `src/routes/assets.js` |
| Pelapor | `public/js/pelapor.js`, `src/routes/public.js`, `src/services/incidentService.js`, `src/services/reportAccessService.js`, `src/repositories/incidentRepo.js`, `src/services/mailService.js`, `src/utils/recaptcha.js` |
| Admin dan dokumen | `src/views/admin.ejs`, `public/js/studio.js`, `src/routes/admin.js`, `src/services/adminService.js`, `src/utils/certificate.js`, `src/utils/privateStorage.js`, `src/middleware/auth.js` |
| Server dan proksi | `src/routes/ai.js`, `src/server.js`, `src/config/env.js`, `.env.example`, `scripts/preview.js`, `buka-preview.bat` |
| Skema dan pengujian | `migrations/003_operasional.sql`, `scripts/migrate.js`, `package.json`, `package-lock.json`, `tests/boot.test.js`, `tests/public.test.js` |

Akses statis lama ke `/uploads` dihentikan. Dokumen harus melalui pemeriksaan sesi dan kepemilikan. Templat tidak lagi menjalankan prototipe pratinjau atau login demo di peramban. Dokumen [Fase 0](FASE-0.md) mencatat keadaan awal dan hasil sebelum integrasi.

## Verifikasi

| Perintah | Hasil lokal |
| --- | --- |
| `npm.cmd run test:boot` | 4/4. Konflik port, penyimpanan sesi gagal, penolakan HTTP eksternal dan pengujian Chrome. Termasuk pencarian, Escape, asisten lokal, tiga ukuran layar dan axe-core pada lima halaman awal desktop. |
| `npm.cmd run test:public` | 13/13 dalam database latihan baru. Termasuk kirim PDF, transaksi, OTP, dua pengguna, login, draf, catatan, grafik, CSV, arsip, urungkan, penerbitan, cetak, pencabutan dan keluar. Pesan INTERNAL berasal dari simulasi kegagalan komit yang disengaja. |
| `npm.cmd run test:r1` | 1/1 pada profil biasa. Uji R1 dengan database termasuk dalam rangkaian di atas. |
| `npm.cmd audit --omit=dev` | 0 kerentanan dependensi produksi yang dilaporkan saat dijalankan. |
| `node --check`, `git diff --check` | Pemeriksaan sintaks JavaScript dan perubahan terlacak lulus. |

Uji integrasi memakai Chrome, MariaDB XAMPP, pengganti verifikasi Google dan kotak surat uji, serta server lokal dengan kontrak API 9Router. Koneksi HTTP tanpa kunci ke endpoint yang diberikan mengembalikan 401. Negosiasi HTTPS pada port yang sama gagal. Belum ada jawaban langsung dari 9Router, pengiriman SMTP nyata, uji beban, pengukuran 60 fps di perangkat fisik atau sertifikasi kepatuhan aksesibilitas. Jangan gunakan data insiden sungguhan sebelum konfigurasi produksi dan pengujian layanan eksternal selesai.
