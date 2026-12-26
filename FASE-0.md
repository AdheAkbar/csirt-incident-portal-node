# Fase 0 — Boot dan peta arsitektur CSIRT Lampung

> Catatan historis. Pengguna telah mengizinkan seluruh fase berikutnya. Lihat [panduan aktif](PANDUAN-PORTAL.md) untuk perubahan alur pratinjau dan hasil uji akhir.

Status gerbang teknis boot lulus. Peta ini menunggu persetujuan sebelum Fase 1. Gunakan data uji saja. Formulir dan panel di layar masih memakai simulasi peramban, termasuk nomor tiket, OTP, dan tanda terima. Jangan gunakan untuk pelaporan resmi.

## Cara menjalankan

| Mode | Perintah | Sumber data |
| --- | --- | --- |
| Express utama | Aktifkan MySQL XAMPP lalu jalankan `npm.cmd start` | `.env`, `csirt_db`, port 3000. API dan sesi menggunakan MariaDB. |
| Pratinjau UI | `buka-preview.bat` atau `npm.cmd run preview` | `scripts/preview.js`, port 3100, tanpa MySQL. Hanya berkas BAT yang membuka peramban. |
| Demo database terisolasi | `npm.cmd run local` | `scripts/local.js`, profil di `storage/demo`, MariaDB melalui named pipe. Port bawaan 3100. |

Buka [formulir utama](http://127.0.0.1:3000/lapor), [halaman admin](http://127.0.0.1:3000/masuk-admin), atau [kesiapan database](http://127.0.0.1:3000/health/ready). Profil pratinjau dan demo berbagi port bawaan. Untuk menjalankannya bersamaan, tetapkan `$env:PREVIEW_PORT = '3110'` sebelum menjalankan `.\buka-preview.bat`. Untuk menghentikan proses di terminal, gunakan Ctrl+C.

Setelah menyalin proyek, gunakan `npm.cmd ci`. CSS siap pakai ada di repositori. Jalankan `npm.cmd run css` setelah menambah kelas utilitas di templat atau JavaScript. Pada instalasi baru, `npm.cmd run db:migrate` memerlukan tabel awal `incidents`. Untuk database kosong saja, gunakan definisi CREATE TABLE pertama dari `scripts/demo.sql` tanpa bagian INSERT. Jangan jalankan data contoh di database utama.

## Diagnosa dan perubahan

- `AGENTS.md` menggambarkan versi PHP lama. `package.json` dan impor server menunjukkan Node.js + Express + EJS yang aktif. Arsip PHP dan kedua ZIP pengguna dibiarkan utuh.
- Saat diuji, peluncur lama berjalan di 3100. Peluncur membuka URL dengan jeda tetap dua detik dan mengabaikan port khusus. Sekarang URL dibuka setelah Express mendengarkan, port diperiksa, dan konflik dilaporkan tanpa membuka layanan lain.
- Pada 3000, HTML berstatus 200 tetapi Chrome memblokir aset sehingga kelima panel tampil bersamaan. Dua templat sekarang berbagi JS dan CSS lokal. Chart.js dilayani sebagai satu berkas. Skrip dan gaya inline tidak perlu diizinkan.
- MySQL awalnya mati. Kesiapan mengembalikan 503, penyimpanan sesi menghasilkan ECONNREFUSED lalu ERR_HTTP_HEADERS_SENT. MariaDB XAMPP dijalankan pada 127.0.0.1. Basis data lokal yang sebelumnya tidak ada dibuat kosong, diikuti migrasi 001 dan 002. Hasil akhir 12 tabel, 0 insiden. Sesi baru disimpan sebelum respons. Kegagalan simpan pertama menghasilkan 503.
- `.env` diabaikan Git. Kunci 9Router yang sebelumnya tertulis di sumber dihapus dari salinan kerja. Riwayat Git belum dibersihkan. Cabut kunci lama dan ganti secara lokal. Mode koneksi langsung yang meminta kunci di peramban dan kata sandi demo dihapus. Tombol contoh tidak membuat sesi admin server.

## Peta berkas yang diajukan

| Tanggung jawab | Berkas aktif | Rencana |
| --- | --- | --- |
| HTTP, keamanan respons dan aset | `src/server.js`, `src/routes/assets.js`, `src/routes/ready.js` | Pertahankan satu server utama. Pisahkan pratinjau dari pemeriksaan kesiapan database. |
| Antarmuka | `public/index.html`, `src/views/admin.ejs`, `public/js/pratinjau.js`, `public/css/pratinjau.css`, `public/css/utilitas.css` | Fase 1 memakai navigasi, gaya dan komponen yang sama untuk kedua halaman. Pisahkan perilaku modul bertahap. `public/js/portal.js` serta CSS portal dan admin lama belum dimuat. |
| Laporan dan riwayat | `src/routes/public.js`, `src/services/incidentService.js`, `src/services/reportAccessService.js`, `src/repositories/` | Fase 2 menghubungkan formulir ke POST /api/incidents. Fase 3 memakai /api/report-access dan /api/reports dengan sesi pelapor untuk detail, catatan dan dokumen. |
| Penyimpanan dan sesi | `src/config/`, `src/middleware/`, `src/utils/privateStorage.js`, `migrations/` | Pertahankan sesi admin dan pelapor terpisah. Gunakan penyimpanan privat untuk bukti. Verifikasi akses dokumen lama sebelum produksi. |
| Asisten | `src/routes/ai.js` belum terpasang di server | Fase 4 memasang /api/ai setelah konfigurasi aman tersedia. Hanya server membaca kunci. Batasi konteks ke tiket yang berhak diakses pengguna. |
| Panel | `src/routes/admin.js`, `src/views/admin.ejs` | Fase 5 menghubungkan tampilan ke autentikasi server dan menyelaraskan status lama dengan riwayat insiden. Data contoh tidak boleh menjadi data operasional. |

Untuk rancangan berikutnya, gunakan [Apple Mail](https://support.apple.com/en-au/guide/mail/cpmlprefview/mac) sebagai referensi daftar dan pratinjau tiket, serta [Linear Triage](https://linear.app/docs/triage) untuk urutan peninjauan dan prioritas laporan. Pertahankan identitas Lampung dan teks Indonesia. Formulir menjadi tugas utama. Uji fokus papan ketik, ukuran sasaran sentuh, dan kontras sebelum persetujuan visual.

## Hasil verifikasi lokal

| Perintah atau pemeriksaan | Hasil |
| --- | --- |
| `rg --files`, `git status --short --branch`, `npm.cmd ls --depth=0` | Inventaris dibaca, cabang main, Node v24.16.0, npm 11.13.0. Dependensi terpasang. |
| `git check-ignore -v .env` dan `git ls-files -- .env` | Cocok dengan baris 2 .gitignore. Tidak ada berkas terlacak. Pemeriksaan pola kunci pada sumber aktif tidak menemukan kecocokan setelah perbaikan. |
| `npm.cmd run db:migrate` | 001_r1_core_schema dan 002_public_access berhasil. Pengulangan sukses. |
| `npm.cmd run css` dan `git diff --check` | Keduanya sukses. Ada peringatan data Browserslist lama dan normalisasi LF ke CRLF di Windows. |
| `buka-preview.bat`, `npm.cmd start`, `curl.exe` | Di 3000 dan 3100, GET /, /index.html, /lapor, /masuk-admin, /api/portal, /health/ready merespons 200. GET /admin tanpa sesi merespons 302 di 3000 dan 200 di simulasi 3100. |
| `npm.cmd run test:boot` | 4 lulus, 0 gagal. Konflik port, gagal simpan sesi, pemblokiran HTTP eksternal untuk kunci AI, dan pemuatan halaman di Chrome tanpa aset eksternal. |
| `npm.cmd run test:r1` | 1 lulus, 0 gagal pada profil biasa. |
| `npm.cmd run test:public` | 11 lulus, 1 gagal. Di tests/public.test.js baris 176, Chrome menunggu 5 detik untuk kolom g-recaptcha-response yang belum ada di HTML awal maupun sekarang. Uji tidak diubah atau dilewati. Bagian UI pengiriman, OTP dan keluar setelah titik ini belum terverifikasi. |
| Playwright di 3000 | Kelima tab berpindah dan lebar dokumen sama dengan lebar layar pada 375 serta 1440 piksel. Dua grafik tampil dalam demo. |

Belum diuji dengan layanan 9Router, Google reCAPTCHA atau SMTP nyata. Port 3100 hanya melaporkan kesiapan simulasi. Lulus uji boot tidak membuktikan kesiapan produksi.

## Berkas berubah

- Peluncuran dan sesi — `buka-preview.bat`, `scripts/preview.js`, `src/server.js`, `src/middleware/auth.js`, `src/routes/assets.js`.
- Aset dan tampilan — `package.json`, `package-lock.json`, `public/index.html`, `src/views/admin.ejs`, `public/css/pratinjau.css`, `public/css/utilitas.css`, `public/js/pratinjau.js`.
- Konfigurasi dan verifikasi — `.env.example`, `src/routes/ai.js`, `tests/boot.test.js`, `FASE-0.md`.
