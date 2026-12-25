# PRD · Portal Pelaporan Insiden CSIRT Lampung

**Draf 1 untuk pengembangan** · [Model data](ERD.md) · [Desain produk dan teknis](DESIGN.md) · [Audit awal](security_best_practices_report.md)

## 1. Tujuan dan batas produk

Pelapor harus bisa menyerahkan bukti, memperoleh nomor tiket, dan melihat perkembangan kasusnya secara privat. Petugas harus dapat menunjukkan siapa yang menangani kasus, tindakan apa yang sudah dilakukan, dan mengapa kasus ditutup. Koordinator perlu membedakan jumlah laporan diterima dari jumlah insiden yang benar-benar selesai.

Versi 2 saat ini memakai HTML dan JavaScript di `public/index.html`, Express di `src/server.js`, MySQL dan EJS. Status lama adalah Pending, Approved dan Rejected. Pengembangan dilakukan bertahap pada aplikasi ini. Arsip PHP tidak menjadi target. Semua fitur baru di bawah masih berupa usulan.

**Keputusan utama** — penerimaan laporan, penanganan insiden, dan penerbitan sertifikat punya status masing-masing. Laporan diterima dapat menunggu penugasan. Kegagalan PDF tidak mengubah keputusan petugas.

### Urutan rilis

| Tahap | Hasil yang harus dapat digunakan | Syarat keluar |
|---|---|---|
| R1 · Privasi dan integritas | Pengiriman, verifikasi email, riwayat privat, dokumen privat, akun individual, keputusan, audit, sertifikat konsisten | P01–P06 dan P09 lulus di lingkungan uji, data lama direkonsiliasi, akses lama ditutup |
| R2 · Penanganan | Kategori, penugasan, perkembangan, penutupan, pengukuran waktu respons | P07–P08 lulus termasuk konflik antarpetugas |
| R3 · Pelaporan | Rekap bulanan, ekspor agregat, notifikasi dan pengaturan operasional | P10–P11 lulus, angka cocok dengan sampel acuan |

R1 mempertahankan persetujuan dan penolakan yang sudah ada. Sampai R2 aktif, jangan tampilkan metrik penyelesaian teknis. Integrasi SIEM, pengambilan bukti otomatis dari perangkat, aplikasi seluler terpisah, dan publikasi daftar insiden berada di luar ketiga tahap.

## 2. Pengguna dan hak akses yang diusulkan

| Kemampuan | Pelapor terverifikasi | Petugas | Koordinator | Auditor |
|---|---|---|---|---|
| Mengirim laporan | Juga boleh tanpa sesi | — | — | — |
| Melihat kasus | Milik sendiri, bagian publik | Ditugaskan kepadanya | Semua | Metadata audit saja |
| Mengunduh bukti | Tidak secara bawaan | Kasus tugasnya | Semua kasus aktif yang berwenang | Tidak |
| Memutuskan, menugaskan, membuka kembali | Tidak | Tidak | Ya | Tidak |
| Menulis perkembangan dan menutup kasus | Tidak | Kasus tugasnya | Ya | Tidak |
| Mengunduh sertifikat aktif | Milik sendiri | Tidak | Ya | Tidak |
| Akses audit, ekspor agregat | Tidak | Tidak | Ya | Audit saja |

Koordinator melakukan triase awal termasuk sebelum ada penugasan. R1 memetakan admin lama ke koordinator setelah identitas operator dikonfirmasi. Penambahan akun istimewa dilakukan melalui prosedur administrasi terbatas. Setiap izin diuji di server. Peran tidak diwarisi dari alamat email atau instansi pelapor.

## 3. Persyaratan yang dapat diuji

| ID | Kebutuhan | Kriteria penerimaan |
|---|---|---|
| P01 | Kirim laporan | Nama, email, instansi, judul, tanggal kejadian, kronologi dan keparahan wajib. Server menolak tanggal tidak valid atau setelah hari ini di WIB. Maksimal satu PDF opsional 5 MB. Kirim ulang permintaan identik menghasilkan satu tiket. Kegagalan tidak meninggalkan bukti yang dapat diakses. |
| P02 | Verifikasi email | Respons permintaan kode sama untuk alamat yang terdaftar dan tidak. Kode berlaku satu kali. Setelah verifikasi, sesi hanya dapat melihat laporan untuk email tersebut. Setelah keluar atau kedaluwarsa, riwayat tidak terlihat lagi. |
| P03 | Riwayat privat | Ringkasan memuat tiket, judul, waktu masuk dan status. Detail berisi kronologi milik pelapor, tanggapan publik, dan sertifikat aktif. Catatan internal, lokasi penyimpanan dan data pelapor lain tidak pernah dikirim. |
| P04 | Dokumen privat | Tautan statis lama tidak menyajikan berkas. Setiap unduhan memeriksa sesi, hak atas kasus dan status dokumen. Pengalihan tugas segera menghentikan akses petugas sebelumnya. Bukti belum lolos pemeriksaan tidak dapat diunduh. |
| P05 | Triase dan audit | Hanya koordinator dapat menerima atau menolak laporan. Penolakan wajib disertai alasan publik. Keputusan, pelaku dan waktu dicatat bersama perubahan. Konflik versi tidak menimpa keputusan yang lebih baru. |
| P06 | Sertifikat | Persetujuan pertama menjadwalkan satu penerbitan. Simpan ulang tidak menerbitkan ulang. Jika gagal, tampilkan status gagal kepada koordinator dan sediakan coba lagi. Pembatalan persetujuan mencabut akses versi lama, termasuk saat PDF sedang dibuat. |
| P07 | Penanganan | Koordinator memilih kategori dan satu petugas aktif. Riwayat perpindahan dipertahankan. Penutupan memerlukan ringkasan mitigasi internal dan tanggapan akhir publik. Pembukaan kembali memerlukan alasan dan petugas aktif. |
| P08 | Waktu respons | Hitung dari penerimaan server sampai tanggapan publik pertama oleh manusia. Balasan sistem tidak dihitung. Kasus tanpa balasan ditampilkan terpisah. Label terlambat hanya aktif setelah target instansi dikonfigurasi. |
| P09 | Operasional | Sesi petugas tersimpan di penyimpanan produksi. Ketika MySQL tidak tersedia, pemeriksaan kesiapan gagal. Uji pemulihan mencocokkan tiket, dokumen dan log. Penghapusan permanen manual dinonaktifkan hingga ada kebijakan retensi. |
| P10 | Rekap | Filter bulan WIB memakai waktu laporan masuk. Jumlah diterima, ditolak, dan menunggu cocok dengan total pada saat ekspor. Jumlah penutupan selama bulan ditampilkan terpisah. PDF dan CSV agregat tidak memuat identitas atau kronologi. |
| P11 | Notifikasi dan pengaturan | Kategori nonaktif tidak bisa dipilih untuk kasus baru tetapi riwayat tetap terbaca. Perubahan target respons berlaku untuk laporan berikutnya. Status cadangan hanya muncul dari hasil pekerjaan tercatat. Tanpa data tampilkan “Belum ada hasil”. |

## 4. Aturan keputusan

| Peristiwa | Prasyarat | Hasil yang terlihat |
|---|---|---|
| Kirim | Validasi berhasil | Menunggu verifikasi, tiket tersedia |
| Terima | Menunggu verifikasi | Diterima, menunggu penugasan, PDF dalam antrean |
| Tolak | Menunggu verifikasi | Ditolak beserta alasan, tanpa sertifikat |
| Tugaskan | Diterima dan petugas aktif | Ditugaskan, satu penanggung jawab |
| Proses | Ditugaskan | Investigasi → Mitigasi → Pemulihan → Selesai |
| Buka kembali | Selesai dan ada alasan | Investigasi, riwayat penutupan terdahulu tetap ada |
| Koreksi keputusan | Ditolak atau diterima sebelum penugasan, alasan wajib | Kembali menunggu verifikasi, sertifikat lama dicabut |
 
Kasus yang sudah ditugaskan tidak bisa dikembalikan lewat koreksi biasa. Koordinator harus meninjau kasus tersebut. Pengalihan petugas mempertahankan tahap teknis. Sertifikat menghargai pelaporan yang diterima dan tidak menyatakan insiden telah selesai.

## 5. Contoh uji penerimaan lintas fitur

1. **Pelapor A dan B.** Keduanya berasal dari instansi sama dan memakai email berbeda. Verifikasi A hanya membuka kasus A. B tidak bisa membuka detail atau dokumen A. Setelah keluar, tombol kembali tidak menampilkan data privat.
2. **Gangguan penerbitan.** Terima tiket sintetis, simulasikan generator gagal, coba lagi lalu simpan ulang. Harus tersisa satu sertifikat aktif. Koreksi keputusan sebelum penugasan harus langsung memutus akses PDF.
3. **Pergantian petugas.** Alihkan kasus dari petugas satu ke dua ketika formulir lama masih terbuka. Penyimpanan dari formulir lama ditolak. Riwayat mencatat pengalihan tanpa isi bukti.
4. **Batas bulan.** Dua laporan masuk pukul 23.59 dan 00.01 WIB pada bulan berbeda. Hanya satu masuk setiap rekap. Kasus bulan lalu yang ditutup bulan ini hanya menambah angka penutupan bulan ini.
5. **Pemulihan.** Pulihkan cadangan sintetis ke lingkungan terpisah. Cocokkan jumlah per status, keberadaan berkas dan izin akses. Dokumen yang dicabut tetap tidak bisa diunduh.

## 6. Ukuran keberhasilan dan keputusan terbuka

Gerbang rilis mensyaratkan nol akses silang dalam matriks pengujian, nol sertifikat aktif ganda, dan semua tindakan perubahan status memiliki jejak audit. Ukur persentase pengiriman berhasil, median waktu respons pertama, jumlah tanpa respons, serta rasio penerbitan gagal. Gunakan data agregat. Tetapkan sasaran layanan setelah data dasar tersedia.

| Keputusan sebelum digunakan | Pemilik keputusan | Asumsi rancangan sementara |
|---|---|---|
| Akses pelapor dan email bersama | Penanggung jawab layanan | Satu kotak email mewakili satu pemilik riwayat. Jika kotak bersama tidak boleh berbagi riwayat, gunakan akses per tiket sebelum rilis. |
| Masa simpan dan pemusnahan bukti | Pengelola arsip dan CSIRT | Tidak ada pemusnahan otomatis hingga kebijakan disetujui |
| Target respons dan jam layanan | Koordinator CSIRT | Ukur durasi kalender, tanpa klaim SLA |
| Pengiriman kode, sesi dan cadangan | Tim infrastruktur | Penyedia dipilih sebelum uji integrasi R1 |
| Waktu penerbitan sertifikat | Pemilik produk | Saat laporan diterima, mengikuti perilaku versi sekarang |

**Definisi selesai** — migrasi dan pemulihan diuji, seluruh kriteria tahap terkait lulus, panduan operator diperbarui, layanan dipantau, dan petugas menyetujui uji penerimaan. Gunakan data sintetis selama pengembangan.
