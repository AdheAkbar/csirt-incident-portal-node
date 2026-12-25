# ERD · Portal Pelaporan Insiden CSIRT Lampung

[PRD](PRD.md) · [Desain implementasi](DESIGN.md) · [Audit](security_best_practices_report.md)

**Draf skema target MySQL** — diagram memakai Mermaid. Nama tabel dan kolom adalah kontrak usulan, belum berupa migrasi yang dijalankan. Verifikasi versi MySQL, tipe, panjang, indeks, zona waktu dan collation dari skema aktual sebelum menulis DDL. Pertahankan tipe PK lama beserta signedness pada semua FK terkait.

## 1. Kondisi sekarang

Query di `src/routes/public.js` dan `src/routes/admin.js` membaca atau menulis tabel `incidents`. Kolom yang terlihat dari kode adalah `id`, `reporter_name`, `reporter_email`, `agency_name`, `incident_title`, `description`, `severity_level`, `attachment_path`, `status`, `reported_at`, `admin_notes`, `admin_response` dan `certificate_path`. Tanggal kejadian tersisip di awal deskripsi. Tidak ditemukan migrasi SQL yang bisa membuktikan keseluruhan struktur aktual.

## 2. Laporan, identitas dan dokumen · R1

```mermaid
erDiagram
    reporters ||--o{ incidents : melaporkan
    reporters ||--o{ email_challenges : menerima
    incidents ||--o{ attachments : memiliki
    incidents ||--o{ certificates : memperoleh
    incidents ||--o{ incident_events : merekam
    admins o|--o{ incident_events : melakukan
    admins o|--o{ audit_logs : melakukan
    incidents o|--o{ audit_logs : dirujuk
    incidents o|--o{ jobs : memicu

    sessions {
        varchar sid PK
        varchar realm
        json session_data
        datetime expires_at
    }
    otp_limits {
        varchar bucket_key PK
        int attempts
        datetime window_end
    }
    reporters {
        bigint id PK
        varchar email_normalized UK
        datetime last_verified_at
    }
    email_challenges {
        bigint id PK
        bigint reporter_id FK
        varchar challenge_ref UK
        varchar code_digest
        smallint attempts
        datetime expires_at
        datetime consumed_at
    }
    admins {
        bigint id PK
        varchar username UK
        varchar password_hash
        varchar role
        boolean is_active
        datetime created_at
    }
    incidents {
        bigint id PK
        varchar ticket_ref UK
        varchar submission_key UK
        char(64) submission_payload_hash
        bigint reporter_id FK
        varchar reporter_name
        varchar agency_name
        varchar incident_title
        text description
        date incident_date
        varchar severity_level
        varchar review_status
        varchar handling_status
        int approval_version
        int row_version
        datetime reported_at
        datetime reviewed_at
        datetime archived_at
    }
    attachments {
        bigint id PK
        bigint incident_id FK
        varchar storage_key UK
        bigint size_bytes
        varchar inspection_status
        datetime created_at
        datetime removed_at
    }
    certificates {
        bigint id PK
        bigint incident_id FK
        int approval_version
        varchar state
        varchar storage_key UK
        datetime issued_at
        datetime revoked_at
        varchar failure_code
    }
    incident_events {
        bigint id PK
        bigint incident_id FK
        bigint admin_id FK
        varchar event_type
        varchar from_state
        varchar to_state
        text internal_note
        text public_message
        datetime created_at
    }
    audit_logs {
        bigint id PK
        bigint admin_id FK
        bigint incident_id FK
        varchar actor_type
        varchar action
        varchar outcome
        varchar request_ref
        datetime created_at
    }
    jobs {
        bigint id PK
        bigint incident_id FK
        varchar dedupe_key UK
        varchar kind
        varchar state
        int attempts
        datetime available_at
        datetime finished_at
        varchar failure_code
    }
```

**Cara membaca** — satu pelapor memiliki nol atau lebih laporan. Setiap laporan menunjuk satu pelapor. Satu laporan dapat memiliki beberapa versi sertifikat sepanjang riwayatnya. Aktor kosong pada peristiwa sistem atau migrasi tidak diartikan sebagai tindakan koordinator.

| Entitas | Ketentuan |
|---|---|
| reporters | Gunakan normalisasi email yang sama dengan aplikasi lama, yaitu trim dan huruf kecil. Nama dan instansi disimpan per laporan sebagai informasi saat pengiriman. Waktu verifikasi terakhir tidak menggantikan sesi aktif. |
| email_challenges | Tidak menyimpan kode asli. Konsumsi satu kali secara atomik. Batasi percobaan dan kedaluwarsa. Jangan membuat identitas baru karena permintaan pencarian. |
| admins | Satu peran per akun pada tahap awal, yaitu coordinator, officer atau auditor. Nonaktifkan akun tanpa menghapus aktivitas historis. |
| incidents | Kolom wajib kecuali tanggal historis yang tidak diketahui, waktu keputusan sebelum ditinjau dan waktu arsip. Nomor tiket untuk referensi, bukan pemberi hak akses. submission_key unik untuk deduplikasi kiriman. |
| attachments | Satu bukti aktif per laporan pada R1. Status QUARANTINED, READY, BLOCKED atau REMOVED. storage_key adalah penunjuk privat. Jangan simpan URL publik atau nama asli sebagai lokasi. |
| certificates | UNIQUE(incident_id, approval_version). Status QUEUED, ISSUED, FAILED atau REVOKED. storage_key dan issued_at boleh kosong sebelum terbit. Hanya versi persetujuan terkini dengan state ISSUED dan keputusan ACCEPTED boleh diunduh. |
| incident_events | Riwayat bisnis hanya ditambah. Jenis peristiwa membedakan keputusan, tahapan, tanggapan dan impor. Hanya public_message yang boleh diproyeksikan ke pelapor, bersama waktu dan label publik yang diizinkan. |
| audit_logs | Catat tindakan admin, unduhan, ekspor dan hasil penolakan akses. actor_type membedakan admin, pelapor dan sistem. Hindari isi dokumen, alamat email, kode, token dan kronologi. |
| jobs | Antrean persisten untuk penerbitan, pemeriksaan berkas, pembersihan, dan pencadangan. Status QUEUED, RUNNING, SUCCEEDED atau FAILED. dedupe_key mengidentifikasi satu tugas logis. Gunakan referensi objek dalam kunci tugas, tanpa data pribadi. |
| sessions | Penyimpanan infrastruktur MySQL untuk P02 dan P09. sid dipisahkan menurut realm (reporter atau admin). session_data hanya memuat identitas server yang sesuai, waktu sesi dan data CSRF. Indeks expires_at untuk pembersihan. |
| otp_limits | Penghitung bersama P02. bucket_key membedakan operasi, jendela waktu, serta pengenal tersamarkan per email atau IP. Perbarui secara atomik, termasuk untuk alamat tak dikenal. |

### 2.1. Integritas pengiriman dan bukti

- **P01** — incidents.submission_payload_hash bertipe `CHAR(64) NOT NULL` berisi SHA-256 heksadesimal huruf kecil dari representasi kanonis pada [kontrak pengiriman](DESIGN.md#pengiriman). Simpan bersama submission_key unik dalam satu transaksi. Hash tidak unik. Kunci sama dengan hash sama mengembalikan tiket awal (200), hash berbeda menghasilkan 409. Hanya satu INSERT boleh menang saat dua permintaan bersamaan. Kunci dan hash tidak masuk proyeksi riwayat.
- **P04** — buat attachments dalam transaksi pengiriman. Awali QUARANTINED lalu tetapkan READY jika seluruh pemeriksaan sinkron lulus atau BLOCKED jika gagal. Tolak pengiriman yang tidak valid dan batalkan transaksi tanpa memublikasikan berkas. Untuk impor atau pemulihan yang sudah memiliki baris, simpan hasil akhir dan audit. REMOVED menandai pembersihan sesuai retensi. jobs hanya diperlukan untuk rekonsiliasi atau pemeriksaan ulang bukti yang tertunda.
- **P05–P07** — simpan alasan reset, pengalihan dan pembukaan kembali dalam incident_events.internal_note dengan event_type yang sesuai. Penolakan menggunakan public_message. Penutupan menggunakan kedua kolom. Catat event_type RESOLVED pada setiap penutupan untuk rekap P10. Akhiri penugasan saat penutupan dan buat baris baru ketika kasus dibuka kembali.

## 3. Penanganan dan operasional · R2–R3

Kotak incidents dan admins berikut memperlihatkan bagian yang terkait dengan perluasan. Keduanya adalah tabel yang sama dengan diagram pertama.

```mermaid
erDiagram
    categories o|--o{ incidents : mengelompokkan
    incidents ||--o{ assignments : ditugaskan
    admins ||--o{ assignments : bertugas
    admins ||--o{ assignments : menunjuk
    admins ||--o{ notifications : menerima
    incidents o|--o{ notifications : terkait
    admins ||--o{ settings : memperbarui
    incidents {
        bigint id PK
        bigint category_id FK
        datetime response_due_at
        datetime first_response_at
        datetime resolved_at
    }
    categories {
        bigint id PK
        varchar code UK
        varchar name
        boolean is_active
    }
    assignments {
        bigint id PK
        bigint incident_id FK
        bigint officer_id FK
        bigint assigned_by FK
        datetime started_at
        datetime ended_at
    }
    admins {
        bigint id PK
    }
    notifications {
        bigint id PK
        bigint admin_id FK
        bigint incident_id FK
        varchar kind
        datetime created_at
        datetime read_at
    }
    settings {
        varchar setting_key PK
        json value_json
        bigint updated_by FK
        datetime updated_at
    }
```

- **Penugasan** — officer_id dan assigned_by menunjuk admins.id. ended_at kosong berarti penugasan aktif. Terapkan indeks unik pada kolom terhitung yang berisi incident_id bila ended_at kosong dan NULL selain itu, jika didukung versi MySQL. Kunci baris laporan selama pengalihan dan tutup penugasan sebelumnya sebelum menambah baris baru.
- **Kategori** — boleh kosong sebelum penugasan. Nonaktifkan kategori lama agar referensi historis tetap utuh. Statistik instansi tetap memakai agency_name sampai tersedia daftar instansi resmi.
- **Waktu** — simpan waktu operasional sebagai UTC dan tampilkan dalam Asia/Jakarta. incident_date berupa DATE lokal. response_due_at adalah salinan tenggat saat laporan dibuat, NULL jika target belum ditetapkan. first_response_at diisi sekali ketika petugas pertama kali mengirim tanggapan publik. resolved_at dikosongkan saat pembukaan kembali. Riwayat penutupan tetap ada di incident_events.
- **Pengaturan dan notifikasi** — batasi kunci konfigurasi ke daftar yang disetujui. Rahasia infrastruktur tetap di luar settings. Status backup berasal dari jobs, notifikasi hanya menunjuk hasil. Rekap bulanan dihitung dari data sumber tanpa menyimpan salinan identitas.
- **Tahapan skema** — sediakan handling_status sejak R1 agar persetujuan baru langsung bernilai UNASSIGNED. Aktifkan penugasan pada R2 bersama kategori dan kolom waktu respons. Saat migrasi R2, isi first_response_at hanya dari event tanggapan manusia yang waktunya terverifikasi. Jangan menerapkan tenggat secara surut. Sediakan settings untuk membaca target pada R2. Antarmuka perubahan pengaturan dan notifications menyusul pada R3.
- **P08 dan P11** — settings.setting_key bernilai `response_minutes`, value_json memetakan tingkat keparahan ke jumlah menit positif atau null. Pengaturan yang belum ada berarti tanpa tenggat. jobs.kind bernilai BACKUP untuk pekerjaan cadangan. Gunakan jobs.state dan finished_at sebagai sumber hasil, bukan notifications.read_at.

## 4. Kamus status dan aturan transaksi

| Kolom | Nilai | Aturan |
|---|---|---|
| severity_level | Critical, High, Medium, Low | Dipertahankan dari versi lama |
| review_status | PENDING, ACCEPTED, REJECTED | Hanya koordinator yang memutuskan |
| handling_status | NULL, UNASSIGNED, ASSIGNED, INVESTIGATING, MITIGATING, RECOVERING, RESOLVED | NULL bila belum diterima. Saat R2 diaktifkan, laporan diterima menunggu penugasan atau ditinjau manual bila historis. |
| approval_version | Bilangan mulai 0 | Bertambah setiap persetujuan baru. Koreksi mencabut versi aktif. Percobaan ulang memakai versi sama. |
| row_version | Bilangan mulai 1 | Bertambah pada setiap perubahan kasus. Tolak penyimpanan versi usang. |

Gunakan InnoDB dan FK dengan RESTRICT untuk jejak kasus. Tabel di kedua diagram memakai PK non-null. Waktu akhir, waktu baca, waktu berhasil, kode gagal, catatan, teks publik dan referensi opsional boleh NULL sesuai keadaan. Terapkan batas nilai di aplikasi dan CHECK bila didukung.

**Transaksi persetujuan** — periksa peran dan versi, kunci laporan, ubah keputusan, simpan event dan audit, buat baris sertifikat dan job dalam satu komit. Generator memeriksa kembali versi sebelum menerbitkan. Jika sudah dicabut, bersihkan hasil sementara dan jangan aktifkan PDF.

**Indeks awal** — incidents(reporter_id, reported_at, id), incidents(review_status, reported_at, id), incidents(reported_at), incident_events(incident_id, created_at, id), incident_events(event_type, created_at), assignments(officer_id, ended_at), audit_logs(created_at, id), jobs(state, available_at), notifications(admin_id, read_at, created_at). Tinjau rencana query dengan volume data sintetis yang representatif.

## 5. Migrasi tanpa kehilangan data

| Sumber lama | Tujuan dan pengecekan |
|---|---|
| id, reported_at | Pertahankan ID. Buat ticket_ref dan submission_key unik berawalan khusus impor yang tidak dapat dipakai klien. Sebelum menerapkan NOT NULL, isi submission_payload_hash dari representasi impor berversi dengan ID dan data yang tersedia. Jangan anggap sebagai permintaan yang dapat diulang. Pastikan zona waktu sumber sebelum konversi. |
| reporter_email | Bentuk reporters setelah meninjau duplikasi, alamat tidak valid, dan kotak bersama. Jangan menandai identitas sebagai terverifikasi karena ada riwayat. |
| status | Pending → PENDING, Approved → ACCEPTED, Rejected → REJECTED. Jangan mengisi resolved_at atau menciptakan riwayat teknis. |
| description | Ambil hanya awalan tanggal yang valid dan tidak ambigu. Pertahankan teks asli selama rekonsiliasi. Sisanya tetap NULL dan ditandai untuk pemeriksaan. |
| admin_notes, admin_response | Buat event impor dengan kolom internal dan publik terpisah. Jangan mengarang pelaku atau waktu respons pertama. |
| attachment_path, certificate_path | Inventarisasi dan salin ke penyimpanan privat. Periksa kecocokan file. Sertifikat lama hanya aktif setelah keputusan dan berkas diverifikasi. Pisahkan berkas hilang, ganda atau kedaluwarsa untuk pemeriksaan. |

1. Ambil cadangan database dan dokumen berpasangan. Uji pemulihan pada salinan terisolasi. Catat jumlah laporan per status, jumlah file dan pengecualian.
2. Tambah tabel dan kolom baru secara aditif. Jalankan pengisian ulang dalam kelompok yang bisa diulang berdasarkan ID. Jangan mengirim notifikasi atau menerbitkan sertifikat saat impor.
3. Jeda penulisan saat sinkronisasi akhir. Cocokkan ID, total per status, FK, izin unduh, dan pemisahan catatan. Tahan aktivasi bila ada selisih yang belum dijelaskan.
4. Alihkan pembacaan dan penulisan bersama-sama. Nonaktifkan rute statis dan pencarian email lama. Uji dua pelapor dan petugas dengan izin berbeda sebelum membuka layanan.
5. Jika gagal, pertahankan mode pemeliharaan, simpan perubahan terbaru dan pulihkan pasangan cadangan yang telah diuji. Jangan membuka ulang akses publik lama. Hapus kolom lama hanya pada rilis terpisah setelah rekonsiliasi dan persetujuan retensi.
