# Portal CSIRT · Paket lokal R1 Tahap 3

## Pelaporan dan riwayat privat

Gunakan `npm.cmd run test:public` untuk menjalankan uji integrasi di salinan sintetis terpisah. Uji ini memakai pengganti reCAPTCHA dan SMTP khusus proses pengujian. Untuk uji antarmuka, sediakan Chrome di lokasi standar Windows atau tentukan variabel CHROME_PATH. Hasil tangkapan layar sintetis tersimpan di storage. Pesan INTERNAL saat simulasi kegagalan komit memang diharapkan.

Di **Laporan Saya**, masukkan `demo-b@example.test`. Kode simulasi muncul di terminal yang menjalankan server lokal. Kode berlaku 10 menit dan hanya bisa digunakan sekali. Jangan gunakan alamat asli untuk simulasi. Pencarian melalui URL email telah dihentikan.

Untuk mencoba pengiriman langsung, siapkan RECAPTCHA_SITE_KEY dan RECAPTCHA_SECRET_KEY v2 yang sah untuk domain lokal dalam .env. Jalankan `npm.cmd run local -- --captcha` sebagai pengganti `npm.cmd run local`. Pilihan ini hanya membaca pasangan reCAPTCHA dari .env dan tetap memakai database demo. Tanpa konfigurasi, riwayat demo dapat dicoba tetapi pengiriman yang membutuhkan Google belum tersedia.

Produksi memakai MAIL_MODE=smtp, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS dan SMTP_FROM. Gunakan TLS, rahasia sesi terpisah, reCAPTCHA v2 dan direktori privat. Aplikasi menolak mode OTP simulasi di produksi. Jalankan db:migrate untuk menerapkan 002_public_access sebelum memulai server baru. Layanan SMTP dan Google memerlukan pengujian tersendiri.

Untuk klien API, ambil csrf_token melalui GET /api/portal dan pertahankan cookie. Kirim csrf_token di badan JSON permintaan request, verify dan logout di bawah /api/report-access. Sesudah verifikasi gunakan token dan cookie baru. Riwayat hanya berasal dari sesi. Unduhan sertifikat dan integrasi pembaruan keputusan admin ke model R1 menunggu tahap berikutnya. Jangan gunakan instalasi ini untuk data produksi selama akses statis dokumen lama belum ditutup.

## Demo mandiri dengan data sintetis

Gunakan Windows, Node.js 18 atau lebih baru dengan npm, dan MariaDB dari XAMPP (diuji pada 10.4.32). Ekstrak ZIP ke folder yang bisa ditulis. Tidak perlu mengaktifkan Apache atau MySQL dari panel XAMPP. Buka PowerShell di folder yang memiliki package.json.

```powershell
npm.cmd ci
npm.cmd run local
```

Jika XAMPP ada di lokasi lain, atur `$env:MYSQL_BIN_DIR = 'D:\xampp\mysql\bin'` sebelum menjalankan perintah kedua. Bila port 3100 sudah dipakai, atur `$env:LOCAL_PORT = '3110'` sebelum inisialisasi pertama. Setelah itu port dibaca dari storage/demo/local.env.

- Formulir di http://127.0.0.1:3100/lapor, panel di http://127.0.0.1:3100/masuk-admin dan kesiapan di http://127.0.0.1:3100/health/ready.
- Baca akun acak lokal di `storage/demo/akses-lokal.txt` setelah inisialisasi. Jangan bagikan berkas ini. Untuk memeriksa riwayat contoh gunakan `demo-b@example.test`. Contoh bertanggal Februari 2025.
- Server MariaDB memakai named pipe acak di Windows dengan TCP database dimatikan. Data, PDF contoh, rahasia dan sesi berada di storage/demo. Demo mengabaikan .env proyek. Gunakan Ctrl+C untuk berhenti. Jalankan lagi dari folder sama untuk mempertahankan perubahan.
- Data awal terdiri atas tiga tiket fiktif, satu bukti contoh dan satu PDF arsip. Dua berkas dibuat oleh penyiapan demo sebelum impor. Backfill hanya menyalin. Tidak ada email yang dikirim.
- Paket memerlukan internet untuk npm ci, reCAPTCHA dan aset CDN panel admin. Font halaman publik tersedia lokal setelah instalasi. Berkas baru tidak disimpan di /uploads. Akses /uploads lama masih aktif selama transisi.
- Bagikan ZIP bersih saja. Jangan mengirim ulang folder kerja berisi storage, .env, unggahan, akun atau database lokal.

### Verifikasi

Pada ekstraksi baru, jalankan `npm.cmd run local -- --check` untuk menginisialisasi, menguji, lalu menghentikan demo. Jangan membuka dua proses demo pada satu direktori data. Untuk memeriksa instance yang sudah hidup, buka PowerShell kedua di folder proyek.

```powershell
$env:CSIRT_LOCAL = '1'
npm.cmd run db:migrate
npm.cmd run db:seed-admin
npm.cmd run db:backfill
npm.cmd run db:reconcile
npm.cmd run test:r1
Remove-Item Env:CSIRT_LOCAL
```

Pengujian integrasi mengasumsikan data contoh asli. Tanpa CSIRT_LOCAL, test:r1 hanya menguji kesiapan secara terisolasi. Gunakan test:public untuk rangkaian lengkap. Saat login, masing-masing sesi memakai cookie tersendiri.

## Penerapan pada database lama

Gunakan salinan uji dan cadangan berpasangan database serta unggahan. Tutup terminal demo atau hapus variabel CSIRT_LOCAL. Salin .env.example menjadi .env hanya jika belum ada. Isi konfigurasi proyek sendiri, dua rahasia sesi acak berbeda minimal 32 karakter di produksi dan lokasi privat yang tidak disajikan server. Profil ini membutuhkan tabel incidents lama dengan PK id bilangan bulat dan InnoDB. Jangan menjalankan scripts/demo.sql pada database pengguna.

1. Hentikan sementara penulisan selama migrasi akhir. Jalankan empat perintah db di atas tanpa CSIRT_LOCAL. Pastikan tipe PK, versi, charset, collation dan zona waktu yang ditampilkan sesuai. DDL MySQL dapat melakukan komit implisit. Jangan menghapus tabel lama atau mengandalkan rollback DDL.
2. db:migrate menambah tabel, indeks dan kolom. db:seed-admin tidak mengganti akun. db:backfill memproses 100 ID per batch, satu transaksi per tiket. Pengecualian dilaporkan ke stderr dengan ID dan kode. Tanggal ambigu tetap NULL. Waktu IMPORT adalah waktu impor. Nilai reported_at dan teks lama dipertahankan.
3. db:reconcile harus keluar dengan 0. Bila keluar dengan 1, periksa ID bermasalah, metadata dan salinan privat. Pulihkan sumber yang hilang sebelum mengulang. Baris yang berubah setelah IMPORT ditandai LEGACY_CHANGED untuk tinjauan manual agar riwayat tidak ditimpa. Tinjau juga peringatan tanggal dan dokumen yang dicabut. Periksa berkas yatim jika proses terputus saat penyalinan.
4. Jalankan npm start. GET /health/ready mengembalikan 200 dengan status ready atau 503 dengan status unavailable. Kesiapan memeriksa koneksi, bukan kelengkapan skema. Periksa juga login, arsip dan dokumen setelah pemulihan.
5. Sampai pengalihan berikutnya, login lama tetap memakai akun konfigurasi. FK RESTRICT melindungi laporan yang sudah memiliki riwayat. Permintaan hapus untuk laporan terlindungi mengembalikan 409 dan mempertahankan berkas. Tidak ada sinkronisasi langsung antarversi kolom status. Ulangi rekonsiliasi sebelum pengalihan dan selesaikan selisih.

Bila migrasi harus dibatalkan, pertahankan mode pemeliharaan, simpan perubahan terbaru dan pulihkan pasangan cadangan yang telah diuji. Jangan menghapus berkas sumber atau kolom lama.
