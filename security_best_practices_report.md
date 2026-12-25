# Audit Portal Insiden CSIRT Lampung v2

## Ringkasan

Alur pelaporan dan peninjauan sudah diimplementasikan. Gunakan data sintetis untuk demo sampai akses riwayat dan dokumen dibatasi. Dua risiko tertinggi menyangkut kerahasiaan kronologi, identitas pelapor, dan bukti insiden. Audit ini tidak menemukan bukti bahwa kebocoran sudah terjadi. Log produksi tidak diperiksa.

## Cara kerja

1. `package.json:5–8` menjalankan Express lewat `src/server.js`. Antarmuka publik memakai HTML dan JavaScript, panel admin memakai EJS, data disimpan di MySQL. README baris 44–58 menjelaskan cara menjalankan versi ini. AGENTS.md baris 9–18 masih menggambarkan PHP yang kini diarsipkan.
2. Pelapor mengisi formulir di /lapor. Browser menggabungkan tanggal kejadian dengan kronologi. Server memeriksa kolom, email, tingkat keparahan, honeypot, dan reCAPTCHA. Bukti PDF opsional dibatasi 5 MB. Laporan masuk sebagai Pending dan server mengembalikan nomor tiket. Lihat `public/index.html:443–469`, `src/routes/public.js:39–126`, dan `src/middleware/upload.js:12–55`.
3. Admin masuk melalui /masuk-admin. Panel menyediakan statistik, kotak masuk, arsip, dan rincian. Admin menulis catatan internal serta tanggapan terpisah. Approved memicu pembuatan PDF dengan PDFKit. Approved dan Rejected masuk arsip. Lihat `src/routes/admin.js:98–138,197–337` dan `src/utils/certificate.js:21–92`.
4. Pelapor melihat status, tanggapan, dan sertifikat melalui pencarian email. Catatan internal tidak ikut dikirim. Lihat `src/routes/public.js:138–158` dan `public/index.html:480–568`.

Kontrol yang perlu dipertahankan meliputi parameter SQL, bcrypt, regenerasi sesi, verifikasi CSRF pada tindakan admin, pembatasan permintaan, dan pemeriksaan awal PDF. Pemeriksaan awalan PDF belum membuktikan keamanan seluruh isi dokumen.

## Prioritas 0 — kerahasiaan sebelum memakai data asli

**01 · Kritis — Riwayat laporan belum memverifikasi pemilik.** Di `src/routes/public.js:138–158`, pencarian hanya memeriksa format email sebelum mengembalikan semua laporan yang cocok, termasuk kronologi, identitas, tanggapan dan lokasi dokumen. Orang yang mengetahui alamat email pelapor dapat membaca informasi insiden. Pembatasan permintaan tidak membuktikan kepemilikan email. Gunakan tautan sekali pakai atau kode yang dikirim ke alamat tersebut, buat sesi terbatas, lalu batasi hasil pada pemilik terverifikasi. Tampilkan ringkasan seperlunya. Hilangkan email dari URL sukses dan pencarian di `public/index.html:465,480` agar tidak tersimpan di riwayat atau log URL.

**02 · Kritis — Dokumen dilayani sebagai berkas statis.** Di `src/server.js:89–101`, direktori unggahan disajikan tanpa pemeriksaan hak akses. Siapa pun yang memegang tautan bisa membaca dokumen selama berkas tersedia. Pindahkan unduhan ke rute yang memeriksa sesi, kepemilikan dan status setiap kali dokumen diminta. Batasi bukti sesuai kebijakan instansi dan hentikan akses langsung ke lokasi lama. Terapkan [panduan otorisasi OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

**Uji kelulusan 01–02.** Gunakan dua akun simulasi A dan B. Pengunjung anonim tidak menerima data pribadi. A hanya melihat laporannya sendiri. Tautan lama tidak membuka dokumen privat. Admin berwenang tetap bisa membaca bukti. Kode kedaluwarsa atau sudah dipakai ditolak.

## Prioritas 1 — integritas dan operasional

**03 · Tinggi — Status dan sertifikat dapat berbeda.** Di `src/routes/admin.js:321–337`, perubahan ke Rejected atau Pending mempertahankan berkas lama. Menyimpan Approved berulang kali membuat PDF baru. Jika generator gagal, pembaruan tetap dilanjutkan dengan catatan galat dan lokasi sebelumnya. UI publik menyembunyikan tombol saat ditolak, tetapi akses berkas lama tetap perlu dicabut. Pisahkan status penerbitan dari keputusan admin, cegah penerbitan ganda, sediakan percobaan ulang dan cabut akses saat status berubah. Uji persetujuan pertama, simpan ulang, pembatalan, kegagalan generator, dan dua pembaruan bersamaan.

**04 · Tinggi — Penghapusan dan penyimpanan dapat meninggalkan data tidak konsisten.** Bukti ditulis sebelum INSERT di `src/routes/public.js:94–132`. Saat penghapusan, berkas dihapus sebelum DELETE di `src/routes/admin.js:352–366`. Kegagalan penghapusan berkas hanya dicatat di `src/middleware/upload.js:70–76`. Akibatnya berkas dapat tertinggal tanpa laporan atau laporan kehilangan bukti. Gunakan penyimpanan sementara, pembersihan bila INSERT gagal, dan antrean penghapusan setelah komit database. Tentukan masa retensi bukti bersama instansi. Uji kegagalan database dan penyimpanan secara terpisah.

**05 · Tinggi — Riwayat tindakan dan status cadangan belum dapat dipercaya.** Di `src/views/admin.ejs:362–369`, Audit Log hanya menampilkan akses saat ini dan notifikasi keberhasilan cadangan berupa teks tetap. Tidak ada pencatatan tindakan dalam penanganan pembaruan dan penghapusan yang ditinjau. Jangan jadikan notifikasi itu bukti cadangan berhasil. Catat identitas operator, waktu, ID laporan, perubahan status dan hasil tindakan tanpa menyalin kronologi. Gunakan akun individual bila ada beberapa petugas. Hubungkan notifikasi ke hasil pekerjaan cadangan dan uji pemulihan database beserta dokumen di lingkungan terisolasi.

**06 · Sedang — Sesi dan kesiapan server.** `src/server.js:64–77,118–132` memakai penyimpanan sesi bawaan dan tetap membuka port setelah pemeriksaan MySQL gagal. Gunakan penyimpanan sesi produksi dengan masa berlaku dan pemeriksaan kesiapan yang gagal bila basis data tidak tersedia. Periksa konfigurasi HTTPS dan proxy sesuai lingkungan. Uji restart dan pemutusan MySQL. Lihat [dokumentasi express-session](https://expressjs.com/en/resources/middleware/session.html).

## Prioritas 2 — kelengkapan dan kemudahan pemeliharaan

**07 · Sedang — Pengiriman ulang dan tanggal kejadian.** `public/index.html:443–469` mengubah isi deskripsi sebelum pengiriman. `src/routes/public.js:48–80,107–121` tidak memvalidasi atau menyimpan tanggal terpisah. Statistik berdasarkan reported_at menghitung waktu penerimaan. Simpan tanggal kejadian sebagai kolom DATE dan beri label dasar waktu pada grafik. Setelah verifikasi berhasil tetapi penyimpanan gagal, minta token baru sebelum mencoba lagi karena [token reCAPTCHA hanya berlaku sekali](https://developers.google.com/recaptcha/docs/verify). Uji pengiriman ulang tanpa duplikasi tanggal.

**08 · Sedang — Fitur demo masih muncul.** `src/views/admin.ejs:356–372` berisi kategori statis, pengaturan yang hanya memunculkan pemberitahuan, dan unduhan bulanan yang belum menghasilkan PDF. Sembunyikan atau tandai fitur demo. Jika dibutuhkan, uji bahwa perubahan bertahan setelah muat ulang dan angka PDF cocok dengan data bulan terpilih. PDF bulanan berbeda dari sertifikat per laporan.

**09 · Sedang — Instalasi dan pengujian belum dapat diulang dari folder proyek.** Tidak ditemukan migrasi atau skema SQL dalam berkas proyek yang diperiksa. README mengasumsikan database tersedia. `package.json:6–9` hanya menyediakan start dan dev. Sediakan migrasi, data contoh sintetis, pengujian otomatis dan petunjuk versi aktif. Pastikan instalasi baru dapat menyelesaikan satu siklus laporan tanpa salinan database produksi.

## Verifikasi dan batas audit

- Node v24.16.0. Pemeriksaan sintaks 11 berkas JS dan satu skrip inline lulus. npm ls --depth=0 mengenali 10 dependensi langsung. Pemeriksaan ini tidak menilai kerentanan versi paket.
- EJS berhasil merender login dan 11 tampilan admin dengan data simulasi. Pengujian memanggil penangan halaman secara langsung sehingga tidak menguji autentikasi HTTP, tampilan visual atau interaksi browser.
- Simulasi pembaruan laporan Approved ke Rejected mempertahankan lokasi sertifikat lama dalam parameter UPDATE. Simulasi generator gagal saat menyimpan ulang Approved tetap menghasilkan UPDATE dengan lokasi lama dan catatan galat.
- Tidak ada perubahan kode, akses data pelapor, pengujian penetrasi, atau penerapan ke server. Koneksi MySQL, layanan Google, penulisan PDF, konfigurasi produksi dan pemulihan cadangan belum diuji langsung.

## Batas selesai

Sebelum peluncuran, selesaikan 01–06 dan uji alur menyeluruh pada database terisolasi, termasuk pengiriman, penolakan, persetujuan, penerbitan, pencabutan, dan pemulihan. Selesaikan 07–09 sesuai cakupan rilis. Jika tujuan instansi mencakup penanganan teknis insiden, tentukan juga petugas penanggung jawab, tenggat respons, bukti mitigasi dan kriteria penutupan. Persetujuan laporan saja belum mendokumentasikan bahwa insiden sudah ditangani.
