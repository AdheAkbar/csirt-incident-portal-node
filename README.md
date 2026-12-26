# CSIRT Incident Response Portal (Node.js + MySQL)

## Menjalankan portal dan chatbot di Windows

Siapkan Node.js 24 x64, Git, curl.exe dan XAMPP dengan MariaDB di `C:\xampp\mysql\bin` (atau atur `MYSQL_BIN_DIR`). Jalankan dari folder proyek setelah clone atau pull.

```powershell
npm ci
npm run local:ai
```

Buka [Asisten AI](http://127.0.0.1:3100/lapor#asisten) setelah alamat muncul di terminal. Biarkan terminal terbuka. Instalasi pertama mengunduh runtime dan model Qwen 1,1 GB melalui HTTPS serta memeriksa SHA-256 model. Untuk memulai lagi cukup jalankan `npm run local:ai`.

Mode demo membuat database terpisah, akun di `storage/demo/akses-lokal.txt` dan simulasi email. Tidak perlu menyalin .env, data pelapor atau kunci. Chat pelapor memakai CPU setempat. Integrasi 9Router dan draf generatif admin memerlukan konfigurasi terpisah. Untuk pengujian Chrome di terminal kedua gunakan `$env:LOCAL_PORT=3100` lalu `node --test tests/local-chat.test.js`.


**Panduan aktif** — [Portal CSIRT Lampung, Fase 1–7](PANDUAN-PORTAL.md). Gunakan panduan ini untuk konfigurasi, peluncur, pengujian, dan batasan integrasi saat ini. Bagian di bawah mendokumentasikan versi migrasi awal.

Portal pelaporan insiden keamanan siber untuk Diskominfotik Provinsi Lampung — dimigrasikan dari PHP ke **Node.js + Express + MySQL** dengan seluruh fitur keamanan (VAPT) dan tampilan UI/UX yang tetap dipertahankan.

## Struktur Folder

```text
csirt-incident-portal/
├── .env                    # Konfigurasi rahasia (tidak di-commit)
├── .env.example            # Template konfigurasi environment
├── .gitignore
├── package.json
├── fonts/
│   └── GreatVibes-Regular-webfont.ttf
├── public/
│   ├── index.html          # Halaman publik (UI/UX asli + escapeHtml anti-XSS)
│   ├── favicon.ico
│   └── assets/
│       ├── logodiskominfo.png
│       └── template.jpg
├── src/
│   ├── server.js           # Entry point Express + Helmet CSP + Session
│   ├── config/
│   │   ├── env.js          # Loader & validator .env
│   │   └── db.js           # Pool koneksi MySQL (mysql2/promise)
│   ├── middleware/
│   │   ├── auth.js         # Auth admin, CSRF (timingSafeEqual), lockout 3x/5mnt
│   │   ├── rateLimit.js    # Rate limit server-side (submit, lookup, login)
│   │   └── upload.js       # Validasi PDF (max 5MB + magic bytes %PDF-)
│   ├── utils/
│   │   ├── crypto.js       # AES-256-CBC encryptId / decryptId (URL-safe)
│   │   ├── recaptcha.js    # Verifikasi Google reCAPTCHA v2 server-side
│   │   └── certificate.js  # Generator sertifikat PDF (pdfkit + template.jpg)
│   ├── routes/
│   │   ├── public.js       # /, /lapor, POST /api/incidents, GET /api/reports
│   │   └── admin.js        # /masuk-admin, /admin, update & delete laporan
│   └── views/
│       └── admin.ejs       # Panel admin (UI/UX asli + auto-escape EJS)
├── uploads/                # Bukti PDF & sertifikat (disajikan dengan nosniff)
│   └── certificates/
└── _legacy_php/            # Cadangan file PHP & Firebase lama
```

## Cara Menjalankan

1. Pastikan **MySQL** di XAMPP sudah menyala (`csirt_db` aktif). *(Apache tidak lagi diperlukan!)*
2. Pastikan file `.env` sudah terisi (atau salin dari `.env.example`).
3. Jalankan server:
   ```powershell
   npm start
   ```
   atau mode pengembangan (auto-reload):
   ```powershell
   npm run dev
   ```
4. Buka di browser:
   - **Portal Publik:** `http://localhost:3000/lapor`
   - **Panel Admin:** `http://localhost:3000/masuk-admin`

## Fitur Keamanan (VAPT)

- **Helmet Security Headers**: CSP terarah, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, dan menonaktifkan header `X-Powered-By`.
- **SQL Injection Prevention**: seluruh query MySQL memakai *prepared statement* (`mysql2`).
- **XSS Prevention**: auto-escape EJS (`<%= %>`) di panel admin dan `escapeHtml()` di frontend publik.
- **CSRF Protection**: token kriptografis per sesi dengan `crypto.timingSafeEqual` pada login, logout, update, dan delete.
- **Brute-Force Protection**: delay 1 detik, lockout 5 menit setelah 3x gagal login, serta `express-rate-limit` per IP.
- **Session Hardening**: cookie `HttpOnly`, `SameSite=Lax`, `Secure` di produksi (`NODE_ENV=production`), dan `session.regenerate()` saat login.
- **Secure File Upload**: `multer` v2, batas 5MB, whitelist ekstensi & MIME, verifikasi *magic bytes* (`%PDF-`), nama file acak, dan proteksi *path traversal*.
- **ID Encryption**: AES-256-CBC dengan IV acak (`base64url`) pada parameter edit admin.
- **Anti-Spam**: *honeypot field* + verifikasi Google reCAPTCHA v2 di sisi server + rate limit pengiriman.
- **Privasi API Publik**: kolom internal `admin_notes` tidak dikembalikan pada `GET /api/reports`.

## Mengganti Password Admin

Buat hash bcrypt baru, lalu simpan hasilnya di `ADMIN_PASSWORD_HASH` dalam `.env`:

```powershell
node -e "console.log(require('bcryptjs').hashSync('PasswordBaruKuat!', 10))"
```
