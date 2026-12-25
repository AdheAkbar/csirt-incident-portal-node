# DESIGN · Portal Pelaporan Insiden CSIRT Lampung

[PRD](PRD.md) · [Skema dan migrasi](ERD.md) · [Audit awal](security_best_practices_report.md)

**Spesifikasi target · Tahap 1**

Dokumen ini memandu implementasi pada HTML dan JavaScript publik, Express, EJS serta MySQL. R1 mencakup P01–P06 dan P09, R2 menambah P07–P08, R3 melengkapi P10–P11. Menu muncul setelah layanan terkait tersedia dan pengguna berwenang.

Pelapor perlu mengetahui apakah laporan sudah masuk dan bagaimana tindak lanjutnya. Koordinator perlu membedakan tiga fakta pada satu tiket. Misalnya, laporan **Diterima**, penanganan **Investigasi**, dan sertifikat **Terbit**. Hanya tahap teknis yang menentukan apakah insiden selesai.

## 1. Sistem visual

### Warna dan hierarki

| Peran | Nilai | Aturan |
|---|---|---|
| Publik | Warm Alabaster `#F6F5F1`, permukaan `#FFFFFF`, garis `#E2E0D8` | Gunakan garis untuk membagi kelompok formulir. |
| Petugas | Cool Stone `#F3F4F6`, Deep Lampung Navy `#0D1B2A` | Navigasi samping gelap dengan teks putih. Area kerja tetap terang. |
| Teks | Utama `#0D1B2A`, sekunder `#475569` | Batas kontrol interaktif `#64748B`. Garis dekoratif tidak menjadi satu-satunya batas input. |
| Tindakan utama | Institutional Navy `#1B3B6F`, saat penunjuk di atasnya `#142C54` | Teks putih. Fokus keyboard memakai cincin `2px #1B3B6F` dengan celah putih `2px`. |
| Identitas | Tapis Gold `#B5852A` | Hanya untuk garis header resmi 2–3 px, penanda menu aktif dan identitas Diskominfotik Lampung. |

| Makna | Teks | Latar | Garis aksen | Label contoh |
|---|---|---|---|---|
| Bahaya | `#8A1C1C` | `#FBEAEA` | `#C53030` | Kritis, Ditolak, Diblokir, Terlambat |
| Peringatan | `#7C4A03` | `#FDF5E6` | `#C07A12` | Menunggu, Mendekati tenggat |
| Berhasil | `#14532D` | `#EAF6EE` | `#1F7A44` | Diterima, Terbit, Siap diunduh |
| Netral | `#334155` | `#ECEFF3` | `#64748B` | Selesai, Arsip, Belum diatur |

Selalu sertakan teks. Setiap baris antrean memiliki garis vertikal kiri 3 px (*severity rail*) yang mengikuti keparahan, terpisah dari label keputusan. Kritis memakai garis bahaya, Tinggi peringatan, Sedang netral, Rendah garis pemisah. Tulis tingkat lengkap. Semua teks biasa menargetkan kontras minimal 4,5 banding 1.

### Tipografi dan geometri

- **Plus Jakarta Sans**, cadangan `system-ui, sans-serif`, untuk antarmuka dan editorial Bahasa Indonesia. Judul halaman 28/36 px bobot 700, bagian 20/28 bobot 600, isi 16/24 bobot 400, label 14/20 bobot 600.
- **JetBrains Mono**, cadangan `ui-monospace, monospace`, dengan `font-variant-numeric: tabular-nums` untuk nomor tiket (`LMP-7K4M`), stempel waktu WIB, OTP, ukuran berkas dan seluruh kolom log audit. Gunakan 14/20 px pada tabel, 24/32 px untuk OTP. Angka statistik rata kanan.
- Gunakan spasi 4, 8, 12, 16, 24, 32 dan 48 px. Garis tepi panel 1 px, radius panel maksimal 10 px dan input 6 px. Elevasi datar. Bayangan halus hanya untuk modal atau popover.
- **Dilarang** memakai gradasi biru-ungu, glow atau neon siber, ilustrasi 3D atau kartun generik, bayangan tebal mengambang, sudut berlebihan, serta tata letak empat kartu KPI berwarna-warni.
- Sasaran sentuh minimal 44 × 44 px. Label input selalu terlihat. Hubungkan pesan kesalahan ke kontrolnya. Sediakan tautan lewati navigasi, urutan fokus sesuai urutan baca, serta pengumuman status lewat `aria-live`. Hormati preferensi pengurangan gerak.
- Di bawah 768 px pakai tepi 16 px, satu kolom dan menu lipat. Pada 768–1023 px pasangkan input pendek. Mulai 1024 px gunakan tepi 32 px. Pada lebar kerja terbatas atau pembesaran 200%, lepaskan posisi melekat sebelum konten tertutup.

## 2. Layar dan interaksi

### L1 · Laporkan insiden · P01

Di `/lapor`, letakkan logo resmi dengan proporsi asli, tautan Laporkan Insiden dan Laporan Saya, serta menu Bantuan berisi Panduan, Tips, FAQ dan Kontak. Batasi area isi desktop hingga 1080 px. Gunakan kolom kiri 340 px yang melekat di bawah header, sela 32 px, dan kolom kanan fleksibel.

```text
CSIRT Lampung                    Laporkan Insiden    Laporan Saya    Bantuan
───────────────────────────────────────────────────────────────────────────
Cara melapor                     Identitas
1  Isi identitas dan kronologi   [Nama lengkap          ] [Email aktif    ]
2  Periksa bukti dan kirim       [Instansi                                ]
3  Simpan nomor tiket
                                 Detail insiden
Kerahasiaan                      [Judul                                   ]
Riwayat hanya tersedia setelah   [Tanggal kejadian      ] [Keparahan      ]
verifikasi email. Akses bukti    [Kronologi                               ]
dibatasi untuk petugas yang      Jangan sertakan kata sandi atau kode akses.
berwenang.
                                 Bukti PDF · opsional
Kontak darurat CSIRT             [Letakkan PDF di sini atau Pilih berkas  ]
[Saluran resmi instansi]         bukti.pdf · 824 KB                [Hapus]
                                 [Verifikasi antispam]     [Kirim laporan]
```

Gunakan kontak darurat yang disahkan instansi sebelum rilis. Di ponsel tampilkan ringkasan langkah yang bisa dilipat, pemberitahuan kerahasiaan dan kontak sebelum formulir. Area unggah mendukung seret dan lepas serta pemilih berkas melalui keyboard. Tampilkan nama sebagai teks, ukuran dan tindakan Ganti atau Hapus. Jangan merender isi PDF di browser sebelum pemeriksaan.

Saat gagal, fokuskan ringkasan kesalahan dan pertahankan input di memori tab. Sesudah berhasil, tampilkan “Laporan masuk. Simpan nomor tiket Anda.” beserta tombol **Salin nomor tiket** dan **Periksa perkembangan**. Jangan letakkan email, kronologi atau kode di URL, log, judul halaman maupun penyimpanan lokal.

### L2 · Laporan Saya · P02–P04, P06

1. **Email.** Tampilkan satu input dan Kirim kode. Gunakan teks yang sama untuk semua alamat valid, “Jika alamat ini memiliki laporan, kode akan dikirim ke email tersebut.”
2. **Verifikasi.** Satu input teks enam digit dengan `inputmode="numeric"`, `autocomplete="one-time-code"` dan `maxlength="6"`. Dukung tempel langsung, pertahankan nol awal dan sediakan Verifikasi, Kirim ulang serta Ganti email. Pesan gagal berbunyi “Kode tidak valid atau sudah kedaluwarsa.”
3. **Daftar tiket.** Gunakan tabel dengan kepala kolom Tiket, Judul, Masuk (WIB), Keputusan, dan Buka detail. Di ponsel pertahankan label per baris. Sediakan Keluar. Pengguna dari instansi sama tidak berbagi riwayat kecuali menggunakan kotak email yang sama, sesuai asumsi PRD yang masih perlu pengesahan.
4. **Detail.** Tampilkan kronologi milik pelapor dan linimasa vertikal publik dari terlama hingga terbaru. Setiap entri berisi waktu WIB, label publik dan tanggapan yang diizinkan. Sediakan panel sertifikat terpisah dengan tombol Unduh sertifikat hanya untuk versi aktif. Saat antre tampilkan “Sertifikat sedang dibuat”. Saat gagal tampilkan “Sertifikat belum tersedia”. Jangan tampilkan bukti, identitas petugas, catatan internal atau lokasi berkas.
5. **Keluar dan kedaluwarsa.** Hapus data privat dari tampilan dan memori, lalu kembali ke langkah email. Respons privat memakai `Cache-Control: no-store`. Sembunyikan isi saat halaman ditinggalkan dan periksa ulang sesi sebelum menampilkan halaman yang dipulihkan oleh tombol kembali.

### L3 · Ringkasan dan antrean petugas · P05, P07–P08

Sesudah `/masuk-admin`, tampilkan `/admin` dengan navigasi 240 px pada desktop. Koordinator melihat Ringkasan, Laporan Masuk, Arsip, Statistik dan Administrasi. Petugas hanya melihat Tugas Saya dan kasus tugas aktifnya. Auditor langsung menuju Log Audit. Gunakan label halaman Bahasa Indonesia.

```text
Ringkasan                                [Bulan] [Tahun] [Terapkan] [Bersihkan]
Keputusan atas 43 laporan masuk                              Bagian dari 43
Menunggu  12     │     Diterima  28     │     Ditolak  3     ║     Kritis  4
──────────────────────────────────────────────────────────────────────────────
Perlu ditindaklanjuti                            [Keparahan] [Tahap] [Petugas]
  Tiket       Masuk (WIB)        Tingkat    Penanganan     Respons pertama
▌ LMP-7K4M    08 Jul 09.15       Tinggi     Investigasi    Tenggat 14.00 WIB
▌ LMP-9Q2B    08 Jul 10.20       Sedang     Ditugaskan     Belum diatur
```

Gunakan satu pita ringkasan bersegmen (*Segmented Summary Strip*) dengan pemisah vertikal dan pemisah ganda sebelum subset Kritis. Ketiga keputusan harus berjumlah total laporan masuk. Di ponsel tempatkan subset di baris kedua dengan label “Dari total tersebut”. Tampilkan rentang filter dan jumlah hasil. Urutkan berdasarkan waktu masuk lalu ID, keduanya menurun. R1 menyembunyikan penanganan dan target respons hingga R2.

### L4 · Ruang kerja kasus · P04–P08

Gunakan dua panel (*Split Workspace*) bila lebar isi setelah navigasi minimal 960 px. Bagi ruang tersisa setelah sela 24 px dengan rasio 60% dan 40%. Panel kanan melekat selama seluruh kontrol dapat dijangkau. Bila ruang tidak cukup, susun panel kiri lalu kanan tanpa posisi melekat.

```text
← Daftar    LMP-7K4M                                      Tinggi
──────────────────────────────────────────────────────────────────
Keputusan    Diterima                  Penugasan
Penanganan   Investigasi               [Kategori] [Petugas aktif]
Sertifikat   Terbit                    [Alihkan tugas]

Kronologi dan waktu kejadian           [Tahap berikutnya]
Bukti · 824 KB · Siap diunduh          Catatan Internal
[Unduh bukti]                          [Gembok] Hanya Petugas
                                       [Ringkasan mitigasi       ]
Aktivitas
10.10 WIB   Investigasi dimulai        Tanggapan Publik
09.45 WIB   Petugas ditunjuk           [Terlihat oleh Pelapor]
09.30 WIB   Laporan diterima           [Tanggapan untuk pelapor  ]
09.15 WIB   Laporan masuk              [Pratinjau] [Simpan]
```

- **Catatan Internal** wajib memakai latar `#FFFBEB`, border 1 px `#D97706` dan ikon gembok dengan label **Hanya Petugas**.
- **Tanggapan Publik** wajib memakai latar `#FFFFFF`, border 1 px `#1B3B6F` dan lencana tegas **Terlihat oleh Pelapor**. Pratinjau hanya mengambil kolom publik. Hindari penyalinan otomatis antarzona.
- Keputusan tersedia untuk koordinator sesuai status. Saat menolak, ganti label tanggapan menjadi “Alasan penolakan untuk pelapor”. Saat menutup, wajibkan kedua kolom. Koreksi dan pembukaan kembali memakai alasan internal tersendiri.
- Bukti menampilkan Memeriksa, Siap diunduh, Diblokir atau Dihapus. Hanya READY dengan izin yang benar menghasilkan tombol. Koordinator melihat **Coba lagi** bila penerbitan sertifikat gagal.

### L5 · Audit dan operasi · P05, P09, P11

Log Audit menampilkan waktu WIB, pelaku, tindakan, referensi tiket, hasil dan referensi permintaan. Sediakan filter periode, tindakan dan hasil serta paginasi. Tampilan hanya baca tanpa tautan menuju isi kasus bagi auditor. Koordinator melihat panel Kesiapan layanan dan hasil cadangan terakhir. Bila database putus, halaman masuk dapat menampilkan “Layanan sementara tidak tersedia” tanpa memerlukan sesi baru. Pemantau eksternal membaca endpoint kesiapan secara terpisah.

### L6 · Rekap bulanan · P10

Pemilih bulan WIB, waktu pengambilan data, total masuk, rincian tiga keputusan, jumlah penutupan dan tiket unik yang ditutup. Pisahkan penutupan dari kelompok laporan masuk. Tampilkan pratinjau, **Unduh PDF** dan **Unduh CSV**. Jika data berubah sebelum unduh, tampilkan waktu aktual pada berkas dan segarkan pratinjau. Tabel agregat tidak memiliki tautan ke kasus.

### L7 · Administrasi · P08, P11

- **Kategori** menampilkan kode, nama, status dan tindakan Tambah, Ubah, Nonaktifkan atau Aktifkan. Kategori lama tetap terbaca di riwayat.
- **Target respons** menampilkan menit kalender per tingkat keparahan. Nilai kosong berarti tanpa target. Sebelum simpan tampilkan “Perubahan hanya berlaku untuk laporan baru”.
- **Notifikasi** menampilkan waktu, jenis, status baca dan tindakan Tandai dibaca. Hasil cadangan berasal dari pekerjaan BACKUP. Tanpa hasil tampilkan “Belum ada hasil”. Pekerjaan berjalan tidak menggantikan hasil terakhir yang sudah final.

### Keadaan antarmuka wajib

| Kondisi | Respons dan pemulihan |
|---|---|
| Memuat | Tampilkan kerangka abu-abu statis sesuai bentuk baris atau panel, `aria-busy="true"` dan teks “Memuat…”. Jangan tampilkan angka nol sebelum respons. |
| Kosong | Bedakan “Belum ada laporan” dari “Tidak ada hasil untuk filter ini”. Sediakan Buat laporan atau Bersihkan filter sesuai konteks. |
| Sedang menyimpan | Kunci tombol kirim, pertahankan fokus dan cegah pengiriman ganda. Jika hasil jaringan tidak pasti, tawarkan Coba lagi dengan kunci yang sama. |
| 409 · versi berubah | Banner “Kasus diperbarui petugas lain. Draf Anda belum disimpan.” Pertahankan draf di memori tab, ambil versi terbaru, tampilkan perbedaan dan minta konfirmasi sebelum simpan ulang. Jangan otomatis mengganti `row_version` pada draf. |
| 409 · isi kiriman berbeda | Tampilkan “Isi kiriman berubah. Periksa kiriman sebelumnya sebelum membuat laporan baru.” Jangan membuat kunci baru diam-diam. |
| Izin dicabut atau sesi habis | Dahulukan pemeriksaan izin sebelum konflik versi. Bersihkan data dan draf jika akses hilang. Kembalikan ke daftar yang diizinkan atau layar masuk. |
| Konfirmasi tindakan berisiko | Modal menyebut tiket, perubahan, akibat dan penerima tugas baru jika ada. Tolak, koreksi, tutup, buka kembali, alihkan dan nonaktifkan kategori memakai tombol spesifik. Fokus awal pada Batal, tahan fokus dalam dialog, Escape membatalkan, kembalikan fokus ke pemicu. |
| Gangguan layanan | Pisahkan kegagalan memuat dari hasil kosong. Berikan Coba lagi dan referensi permintaan. Jangan tampilkan pesan SQL, rahasia atau lokasi fisik. |

## 3. Batas layanan dan otorisasi

Server Express memisahkan rute publik, panel EJS dan unduhan. Aturan transisi berada di layanan kasus bersama. Gunakan transaksi MySQL untuk perubahan terkait, penyimpanan dokumen privat di luar direktori statis, serta pekerja antrean untuk sertifikat. Pertahankan HTML dan JavaScript biasa. Halaman memakai layanan yang sama dengan API agar izin dan hasil hitung konsisten.

### Identitas dan sesi

| Lingkup | Cookie | Identitas dan aturan |
|---|---|---|
| Pelapor | `csirt_reporter_sid` | `realm=reporter`, reporter_id dari verifikasi kode. Hanya membaca proyeksi miliknya. |
| Petugas | `csirt_admin_sid` | `realm=admin`, admin_id dari login. Baca kembali is_active, role dan penugasan pada setiap permintaan terkait. |

Kedua sesi memakai penyimpanan MySQL produksi di `sessions`, ruang kunci dan rahasia penandatanganan terpisah, cookie host-only, Path=/, HttpOnly, Secure pada HTTPS produksi dan SameSite=Lax. Regenerasi ID setelah masuk, kedaluwarsa di server dan cookie, dan hapus hanya sesi terkait ketika keluar. Usulan batas sesi absolut 30 menit pelapor dan 2 jam petugas. Lindungi perubahan bersesi termasuk logout dengan CSRF, serta login dengan token pramasuk. Periksa asal permintaan dan batasi percobaan. Jangan menyimpulkan identitas dari badan permintaan.

Untuk unduhan bersama, `scope=reporter` atau `scope=admin` memilih **satu** konteks sesi. Cocokkan dengan cookie, peran dan objek. Tolak scope hilang atau tidak sah. Jangan beralih ke cookie lain jika pemeriksaan gagal. Pengujian harus mencakup dua cookie aktif dalam browser yang sama.

**ID admin.** Semua `:id`, `id`, `officer_id`, `category_id` dan ID notifikasi adalah bilangan bulat desimal positif tanpa tanda atau pecahan. Validasi rentang PK MySQL dan pertahankan presisi BIGINT sebagai string desimal saat melewati JavaScript. Periksa peran dan akses objek sebelum membaca, mengubah atau mengunduh. `ticket_ref` hanya referensi publik. Saat migrasi, ganti tautan edit terenkripsi dengan `/admin/incidents/:id`. Arahkan tautan edit lama ke daftar setelah login. Hentikan pemakaian `src/utils/crypto.js` untuk ID, lalu hapus utilitas dan konfigurasi terkait hanya setelah semua pemanggil dan kebutuhan migrasi diperiksa.

### Konvensi rute

Rute berikut adalah target implementasi. Semua pembacaan privat memakai `no-store`. Daftar memakai `cursor` buram, `limit` bawaan 25 maksimal 100 dan hasil `items, next_cursor`. Mutasi kasus yang sudah ada mengirim `row_version` dan mengembalikan versi hasil komit. Kode kesalahan stabil disertai pesan Bahasa Indonesia dan `request_ref`. Gunakan 400 untuk input tidak valid, 401 untuk sesi tidak tersedia, 403 untuk tindakan tanpa izin, 404 untuk objek di luar cakupan, 409 untuk konflik keadaan, 413 untuk ukuran berlebih, 429 untuk pembatasan dan 503 untuk dependensi tidak siap.

| ID | Metode dan rute publik | Kontrak |
|---|---|---|
| A01 | `GET /lapor` | Halaman L1 dan tab L2. Pertahankan `/` sebagai pintu masuk. |
| A02 | `POST /api/incidents` | Multipart publik, validasi dan deduplikasi sesuai §4. Kembalikan `ticket_ref`. |
| A03 | `POST /api/report-access/request` | `email` di badan permintaan. Balas 202 dengan pesan generik dan `challenge_ref` acak untuk setiap alamat valid, termasuk alamat tanpa riwayat. |
| A04 | `POST /api/report-access/verify` | `challenge_ref` dan `code` enam digit sebagai teks. Berhasil 204 dan cookie pelapor baru. Kegagalan kode, kedaluwarsa atau referensi asing memakai pesan sama. |
| A05 | `POST /api/report-access/logout` | Hapus sesi pelapor, 204. |
| A06 | `GET /api/reports` | Ambil reporter_id dari sesi saja. Tolak filter email lama. Kembalikan ticket_ref, incident_title, reported_at dan review_status milik pelapor. |
| A07 | `GET /api/reports/:ticket` | Batasi query dengan pemilik dan ticket_ref. Tambahkan description, incident_date, label tahap, linimasa publik dan referensi sertifikat aktif. Saring kolom di server. |
| A08 | `GET /api/documents/:kind/:id` | Wajib scope. Jenis evidence atau certificate, ID dokumen. Periksa izin §4 sebelum mengalirkan berkas privat sebagai lampiran. |
| A09 | `GET /health/ready` | Tanpa sesi. Jalankan `SELECT 1` lewat pool MySQL aplikasi dengan batas 2 detik. Berhasil 200 `{"ready":true}`, gagal atau habis waktu 503 `{"ready":false}`. Tanpa detail internal. |

| ID | Metode dan rute petugas | Izin dan kontrak |
|---|---|---|
| B01 | `GET /masuk-admin`, `POST /masuk-admin`, `POST /admin/logout` | Formulir dan login akun individual aktif, pembatasan percobaan, regenerasi sesi dan logout petugas. |
| B02 | `GET /admin` | Tampilan berbasis peran. Parameter page, bulan, status, keparahan dan cursor sesuai daftar yang diizinkan. Koordinator melihat semua kasus, petugas hanya tugas aktif, auditor hanya log. |
| B03 | `GET /admin/incidents/:id` | Koordinator atau petugas yang sedang ditugaskan. Berikan status, riwayat, izin tindakan dan row_version. Koordinator juga memperoleh pilihan petugas aktif. |
| B04 | `POST /admin/incidents/update` | Koordinator. id, row_version, action. accept hanya dari PENDING. reject wajib public_message. reset wajib reason dan ditolak setelah penugasan. Lihat §5. |
| B05 | `POST /admin/incidents/:id/assign` | Koordinator. officer_id, category_id, row_version. Untuk pengalihan wajib reason. |
| B06 | `POST /admin/incidents/:id/progress` | Koordinator atau petugas yang ditugaskan. row_version dan action. advance ke RESOLVED wajib internal_note dan public_message. reopen khusus coordinator, wajib reason dan officer_id aktif. |
| B07 | `POST /admin/incidents/:id/certificate/retry` | Koordinator. row_version dan approval_version. Hanya FAILED pada persetujuan aktif, kembalikan 202. |
| B08 | `GET /admin/audit-logs` | Koordinator dan auditor. Filter from, to, action, outcome. Proyeksi metadata saja. |
| B09 | `GET /admin/reports/monthly` | Koordinator. month berbentuk YYYY-MM, format json, pdf atau csv. Pratinjau dan ekspor memakai perhitungan yang sama. |
| B10 | `GET /admin/categories`, `POST /admin/categories`, `PATCH /admin/categories` | Koordinator. GET daftar termasuk kategori nonaktif. POST code unik dan name menghasilkan 201. PATCH id beserta name atau is_active. Kode tetap. |
| B11 | `GET /admin/settings`, `PATCH /admin/settings` | Koordinator. Baca atau ubah response_minutes per keparahan. Tolak kunci tak dikenal, menit nonpositif atau pecahan. null menghapus target untuk laporan berikutnya. |
| B12 | `GET /admin/notifications`, `POST /admin/notifications` | Koordinator. GET daftar milik akun dan hasil BACKUP terakhir. POST id untuk menandai milik sendiri dibaca, 204. Pengulangan mempertahankan read_at pertama. |

Catat perubahan, penolakan akses, unduhan dan ekspor di audit. Saat peralihan R1, tutup akses statis `/uploads`, pencarian lama lewat email, dan `POST /admin/incidents/delete`. Hapus tombol pemusnahan. Pertahankan arsip dan bukti hingga kebijakan retensi disahkan.

## 4. Pengiriman, verifikasi dan dokumen

<a id="pengiriman"></a>
### Pengiriman

1. Buat `submission_key` acak per kiriman logis. Pertahankan di memori untuk percobaan ulang. Validasi skalar wajib `reporter_name` (maksimal 150 karakter), `reporter_email` (254, format valid), `agency_name` (200), `incident_title` (255), `incident_date` (YYYY-MM-DD nyata, paling lambat hari ini di Asia/Jakarta), `description` dan `severity_level` (Critical, High, Medium, Low). Tolak kolom ganda dan honeypot terisi. Batasi deskripsi sesuai kapasitas TEXT, maksimal 65.535 byte UTF-8. Simpan tanggal terpisah.
2. Hitung SHA-256 atas byte PDF bila ada. Bentuk larik JSON berurutan dari tujuh nilai di atas diikuti digest PDF heksadesimal kecil atau null. Normalisasi teks ke Unicode NFC, ubah CRLF atau CR menjadi LF, pangkas spasi tepi dan ubah email menjadi huruf kecil. Serialisasikan dengan `JSON.stringify` tanpa indentasi dalam UTF-8. Simpan SHA-256 hasilnya sebagai `submission_payload_hash`. Abaikan nama berkas, token antispam, batas multipart dan kunci kiriman dalam perhitungan.
3. Batasi permintaan dan verifikasi reCAPTCHA dengan token baru pada percobaan berikutnya. Periksa `submission_key` dan hash. Kunci baru menghasilkan 201 setelah komit. Kunci sama dan hash sama menghasilkan 200 dengan tiket semula tanpa baris, tugas atau berkas tambahan. Isi berbeda menghasilkan `409 SUBMISSION_MISMATCH`. Jika INSERT bersamaan bertabrakan pada indeks unik kunci, batalkan transaksi yang kalah, bersihkan berkas miliknya dan baca ulang pemenang untuk menentukan 200 atau 409.
4. Simpan laporan PENDING, waktu server, tenggat bila berlaku, event penerimaan dan metadata bukti bersama. Berkas wajib sudah siap di penyimpanan privat sebelum komit berhasil. Bila komit gagal, bersihkan objek sementara milik permintaan. Bila hasil komit belum pasti, rekonsiliasi referensi database sebelum menghapus objek.

### Pemeriksaan PDF dan unduhan

`incident_file` opsional, maksimal satu berkas 5 MB (5.242.880 byte). Periksa batas sambil menerima data. Gunakan kunci penyimpanan acak privat. Pemeriksaan awal sinkron menjadi bagian pengiriman dan tidak menunggu pekerja sertifikat.

| Dari | Kondisi | Hasil |
|---|---|---|
| QUARANTINED | Ekstensi .pdf, MIME application/pdf, ukuran 1–5.242.880 byte, awalan byte `%PDF-`, baris header versi PDF valid, penanda akhir `%%EOF` setelah mengabaikan spasi akhir, struktur dapat dibaca parser PDF dengan batas sumber daya | READY segera dalam transaksi yang sama. |
| QUARANTINED | Salah satu syarat gagal | BLOCKED, tolak 400 atau 413 untuk ukuran. Batalkan kiriman baru dan bersihkan objek. Untuk baris impor yang sudah tersimpan, pertahankan BLOCKED dan catat hasilnya. |
| QUARANTINED | Pemeriksa gagal beroperasi atau kehabisan waktu | Tutup akses, batalkan kiriman baru dengan 503. Baris pemulihan diperiksa ulang melalui jobs dengan batas tiga upaya, lalu BLOCKED dan beri tahu koordinator. |

Berkas yang ditolak sebelum terbentuk baris tidak perlu disimpan. Rekonsiliasi berkala mengambil baris QUARANTINED tertinggal dan objek yatim. Pemeriksaan format tidak menjamin isi bebas ancaman. Bila kebijakan mewajibkan pemindaian tambahan, tunggu hasil lulus sebelum READY.

A08 mengambil relasi dokumen ke kasus dari database pada setiap permintaan. Bukti hanya untuk koordinator berwenang atau petugas dengan penugasan aktif, kasus dapat diakses, status READY dan removed_at kosong. Sertifikat hanya untuk koordinator atau pemilik terverifikasi, keputusan ACCEPTED, versi sama dengan approval_version terkini, state ISSUED dan revoked_at kosong. Gunakan `Content-Disposition: attachment`, `nosniff` dan nama unduhan yang dibentuk server. Jangan memberikan URL permanen. Pengalihan dan pencabutan memutus permintaan berikutnya.

### Kode verifikasi

Batas awal yang diusulkan untuk uji R1 adalah masa berlaku 10 menit dan maksimal lima percobaan per kode. Dalam jendela 15 menit batasi permintaan kode hingga 3 per email dan 15 per IP, serta verifikasi hingga 10 per email dan 30 per IP. Terapkan kedua penghitung independen secara atomik di MySQL. Gunakan IP dari rantai proxy tepercaya. Pembatasan berlaku seragam, termasuk alamat tanpa riwayat, dengan 429 dan `Retry-After`. Referensi asing tetap dihitung per IP.

Normalisasi email seperti saat pengiriman. Pisahkan pengiriman email dari waktu respons permintaan. Kode dikirim hanya untuk identitas yang ada. Simpan digest kode dengan rahasia server, tanpa kode asli di database maupun log. Batalkan kode lama saat kirim ulang. Konsumsi tantangan benar yang belum kedaluwarsa dan belum terpakai secara atomik sebelum membuka sesi. Jangan membuat akun dari permintaan pencarian.

## 5. Aturan perubahan kasus

Untuk B04–B07, kunci baris kasus dalam transaksi. Periksa ulang akun, cakupan penugasan dan `row_version`. Tolak versi usang dengan `409 VERSION_CONFLICT`. Periksa nilai wajib setelah pemangkasan spasi. Simpan perubahan, kenaikan versi, event, identitas pelaku dan audit dalam satu komit. Kegagalan audit wajib membatalkan perubahan. Tindakan yang ditolak dicatat terpisah tanpa menyimpan isi draf.

| Aksi | Prasyarat | Hasil |
|---|---|---|
| accept | PENDING | ACCEPTED dan UNASSIGNED. Tambah approval_version satu kali. Buat satu sertifikat QUEUED dan satu job unik per kasus dan versi. |
| reject | PENDING dan public_message berisi alasan | REJECTED, tahap teknis NULL. Alasan muncul di linimasa publik. |
| reset | REJECTED dengan tahap NULL atau ACCEPTED dengan UNASSIGNED. Wajib reason dan belum pernah ditugaskan. | PENDING, tahap NULL, reviewed_at kosong. Cabut versi sertifikat terkait termasuk yang sedang dibuat. Tolak 409 bila tahap sudah ASSIGNED atau lebih lanjut, atau ada riwayat penugasan. |
| assign | ACCEPTED, UNASSIGNED, kategori dan petugas aktif | ASSIGNED. Satu penanggung jawab. Untuk pengalihan sebelum RESOLVED, tutup tugas terdahulu, simpan alasan dan buka penugasan baru tanpa mengubah tahap. Kategori historis nonaktif boleh dipertahankan tanpa dipilih ulang. |
| advance | ACCEPTED, penugasan aktif dan next_state tepat satu langkah | ASSIGNED → INVESTIGATING → MITIGATING → RECOVERING → RESOLVED. Langkah akhir wajib internal_note tentang mitigasi dan public_message akhir. Isi resolved_at, catat event RESOLVED dan tutup penugasan. |
| comment | Kasus diterima dengan penugasan aktif, internal_note atau public_message terisi | Tambah event tanpa mengubah tahap. |
| reopen | Koordinator, RESOLVED, reason dan petugas aktif yang dipilih | Buat penugasan baru dan kembali ke INVESTIGATING. Kosongkan resolved_at tanpa menghapus event penutupan. |

**Sertifikat.** Pekerja mengklaim tugas secara atomik dan membuat PDF privat. Sebelum menerbitkan, kunci kembali laporan dan sertifikat. Hanya ubah QUEUED menjadi ISSUED bila keputusan dan versi masih cocok. Jika sudah dicabut, pertahankan REVOKED dan bersihkan hasil sementara. Saat gagal, simpan FAILED beserta kode galat terbatas hanya untuk versi yang masih berlaku. B07 mengantrekan kembali tugas yang sama. Simpan ulang atau pengulangan accept tidak membuat sertifikat tambahan. Penerbitan tidak mengubah penanganan.

**Respons pertama.** Gunakan `reported_at` dari server. Isi `first_response_at` satu kali ketika petugas manusia pertama kali mengirim public_message, termasuk alasan penolakan. Abaikan impor, perubahan status otomatis dan catatan internal. Salin target ke `response_due_at` saat kiriman dibuat. Gunakan menit kalender. Tanpa target tampilkan “Belum diatur”. Untuk tiket tanpa balasan dan dengan target, tandai Mendekati tenggat ketika tersisa paling banyak 20% dari durasi awal dan Terlambat setelah tenggat. Ambang 20% adalah usulan tampilan. Pisahkan jumlah tanpa balasan dari median durasi tiket yang sudah dijawab.

**Rekap dan pemulihan.** Gunakan rentang dari awal bulan WIB inklusif sampai awal bulan berikutnya eksklusif, konversikan batas ke UTC. Ambil satu snapshot konsisten per ekspor. Kelompokkan laporan masuk berdasarkan reported_at dan keputusan pada waktu ekspor. Hitung seluruh event RESOLVED berdasarkan created_at, serta jumlah incident_id unik terpisah. Dua penutupan tiket yang dibuka kembali menghasilkan dua peristiwa dan satu tiket unik. Jangan mengambil data identitas atau kronologi untuk ekspor. Uji pemulihan MySQL, dokumen dan audit bersama di lingkungan terisolasi, cabut sesi hasil pemulihan dan pastikan sertifikat yang dicabut tetap tertutup.

## 6. Matriks penerimaan

Kode layar L1–L7 merujuk §2. Kode rute A dan B merujuk §3. Kolom mengacu pada [ERD](ERD.md). Setiap baris adalah skenario uji untuk implementasi mendatang.

| PRD | Layar | Rute | Kolom kunci | Bukti yang harus diperoleh |
|---|---|---|---|---|
| P01 | L1 | A01, A02 | incidents.submission_key, incidents.submission_payload_hash, incidents.incident_date | Dua kiriman identik bersamaan memberi satu tiket. PDF berubah dengan kunci sama menghasilkan 409. Tanggal esok ditolak. |
| P02 | L2 | A03, A04, A05 | email_challenges.consumed_at, otp_limits.attempts, sessions.realm | Kode satu kali, batas email dan IP independen, sesi keluar tidak tampil lewat tombol kembali. |
| P03 | L2 | A06, A07 | incidents.reporter_id, incidents.ticket_ref, incident_events.public_message | Dua email satu instansi tidak melihat kasus satu sama lain. Respons tidak memuat internal_note. |
| P04 | L2, L4 | A08, B05 | attachments.inspection_status, assignments.ended_at, certificates.revoked_at | PDF valid segera READY. Bukti gagal, jalur lama dan akses petugas terdahulu ditolak. |
| P05 | L3, L4, L5 | B01, B02, B03, B04, B08 | incidents.row_version, incidents.review_status, incident_events.admin_id, audit_logs.created_at | Dua keputusan bersamaan menghasilkan satu komit. Penolakan kosong dan reset sesudah penugasan gagal. |
| P06 | L2, L4 | A07, A08, B04, B07 | certificates.approval_version, certificates.state, jobs.dedupe_key | Gagal, coba lagi dan pembatalan saat pembuatan tidak menyisakan dua sertifikat aktif. |
| P07 | L3, L4 | B03, B05, B06 | assignments.officer_id, incidents.handling_status, incident_events.internal_note, incident_events.public_message | Pengalihan mempertahankan tahap. Penutupan tanpa salah satu catatan dan pembukaan tanpa petugas ditolak. |
| P08 | L3, L7 | B02, B04, B06, B11 | incidents.reported_at, incidents.first_response_at, incidents.response_due_at | Balasan otomatis tidak dihitung. Tanpa target tidak ada label terlambat. |
| P09 | L5 | A09, B01, B08 | sessions.expires_at, attachments.storage_key, audit_logs.request_ref | Putus MySQL menghasilkan 503. Pulihkan tiket, izin, berkas dan audit. Tidak ada hapus manual. |
| P10 | L6 | B09 | incidents.reported_at, incidents.review_status, incident_events.event_type, incident_events.created_at | Uji 23.59 dan 00.01 WIB, kasus lintas bulan dan tutup ulang. Angka PDF dan CSV cocok pada snapshot sama. |
| P11 | L5, L7 | B10, B11, B12 | categories.is_active, settings.value_json, notifications.read_at, jobs.state, jobs.finished_at | Kategori lama terbaca, target lama tetap dan tanpa pekerjaan cadangan muncul “Belum ada hasil”. |

Sebelum rilis, uji keyboard, pembaca layar, lebar 360, 768 dan 1440 px, pembesaran 200%, kontras, kegagalan jaringan, dua sesi berbeda dan pengalihan saat formulir terbuka. Gunakan data sintetis dan ikuti urutan migrasi ERD. Konfirmasikan kontak darurat, akses kotak email bersama, penyedia pengiriman kode, batas operasional dan retensi dengan pemilik layanan.
