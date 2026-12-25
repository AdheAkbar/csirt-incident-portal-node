# AGENTS.md

## What this is

CSIRT Incident Response Portal — a government cybersecurity incident reporting system for Diskominfotik Lampung (Indonesia). Users submit incident reports via a public form; admins review, approve/reject, and generate certificates via an admin panel.

**Language**: All UI text and code comments are in Bahasa Indonesia.

## Architecture (read this first)

This is a **dual-stack** app with dead code. Understand which parts are real:

| Layer | Active code | Dead/unused code |
|-------|------------|-----------------|
| Frontend | `public/index.html` (vanilla HTML/CSS/JS, inline `<script>`) | `src/` (React components + `app.js`) — **not wired up, no build step** |
| Backend | `server/*.php` (MySQL via PDO) | `functions/` — **has `package.json` but no `index.js`**, Cloud Functions are not implemented |
| Admin | `admin/index.php` (monolithic PHP file) | — |

The `src/` React code, `firebase-config.js`, and `realtime-listener.js` are vestigial. Firebase config has placeholder values. **Do not treat `src/` as the active frontend.**

## Dev environment

- **Local server**: XAMPP (Apache + MySQL) at `C:\xampp\htdocs\`
- **Database**: MySQL `csirt_db`, user `root`, no password (XAMPP defaults) — see `server/config.php`
- **Start dev**: `firebase serve` (serves `public/` via Firebase Hosting emulator)
- **Deploy**: `firebase deploy`
- **Functions deploy**: `cd functions && firebase deploy --only functions` (but `functions/` is currently empty)
- **Friendly URLs** (via root `.htaccess`): `/lapor` → public form, `/masuk-admin` → admin login, `/server/get_reports` → PHP endpoint (`.php` extension hidden)

## Broken things to know about

- `package.json` scripts.build is circular: `"build": "npm run build"` — will infinite-loop. There is no real build step.
- `package.json` scripts.test is a no-op: `echo "No tests specified" && exit 0`
- `functions/package.json` references `index.js` as main, but the file does not exist
- No ESLint config file exists despite `eslint` being a devDependency
- No `.gitignore` at root (the README references one)

## Key files

- `public/index.html` — the entire public frontend (single page, inline JS, ~560 lines)
- `server/submit_incident.php` — form submission endpoint (POST, multipart/form-data, reCAPTCHA verification, PDF upload)
- `server/get_reports.php` — report lookup by email (returns JSON)
- `server/config.php` — **DB credentials, encryption key, reCAPTCHA secret** (blocked by `.htaccess` from direct access)
- `admin/index.php` — monolithic admin panel (login, dashboard, inbox, archive, certificate generation, ~394 lines)
- `admin/approve_incident.php` — standalone approval script with GD-based certificate generation

## Security: do not touch

- `server/config.php` contains hardcoded encryption key, reCAPTCHA secret, and DB credentials. The `.htaccess` files block browser access. **Never log, expose, or commit these values.**
- `admin/index.php` has a hardcoded bcrypt password hash for admin login
- Incident IDs are encrypted (AES-256-CBC) in admin URLs via `encrypt_id()`/`decrypt_id()` in `config.php`
- `server/buat_hash.php` is a utility to generate new bcrypt hashes — not part of the app

## Database schema (inferred from queries)

Table `incidents` columns: `id`, `reporter_name`, `reporter_email`, `agency_name`, `incident_title`, `description`, `severity_level` (Critical/High/Medium/Low), `attachment_path`, `status` (Pending/Approved/Rejected), `reported_at`, `admin_notes`, `admin_response`, `certificate_path`

## PHP dependencies

- PHP GD extension (`imagecreatefromjpeg`, `imagettftext`) — required for certificate generation
- PHP OpenSSL extension — required for incident ID encryption
- PHP cURL — required for reCAPTCHA verification
- Font file: `admin/GreatVibes-Regular-webfont.ttf`
- Certificate template: `admin/assets/template.jpg`

## If you modify `public/index.html`

- All JS is inline in the `<script>` tag at the bottom. There are no external JS modules.
- The form POSTs to `../server/submit_incident.php` (relative path from `public/`)
- Report lookup fetches from `../server/get_reports.php?email=...`
- Tab navigation is handled by `setActiveTab()` showing/hiding `<section>` elements
- Rate limiting uses `localStorage` (client-side only, 60-second cooldown)
- Uses Tailwind CSS via CDN (`cdn.tailwindcss.com`) — no build step
- Form includes a hidden honeypot field (`honeypot_field`) for anti-spam — any value = reject
- `incident_date` is **not** stored as a DB column — the JS prepends `[Waktu Kejadian: ...]` to `description` before POST

## If you modify PHP backend

- All PHP files use PDO with `ERRMODE_EXCEPTION` and `FETCH_ASSOC`
- `config.php` is shared — included by `submit_incident.php`, `get_reports.php`, `approve_incident.php`, and `admin/index.php`
- File uploads go to `uploads/` directory (relative to project root)
- Certificate output goes to `uploads/certificates/`
- `server/.htaccess` blocks direct browser access to `config.php`
- Root `.htaccess` hides `.php` extensions via mod_rewrite

## Firebase

- `.firebaserc` project: `csirt-incident-portal`
- `firebase.json` hosts `public/` directory and references `functions/` source
- Firebase is configured but the actual data backend is PHP/MySQL, not Firestore
- The Firestore code in `src/js/realtime-listener.js` is unused