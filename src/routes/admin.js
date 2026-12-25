'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const config = require('../config/env');
const { encryptId, decryptId } = require('../utils/crypto');
const { generateCertificatePdf } = require('../utils/certificate');
const { deleteUploadedFile } = require('../middleware/upload');
const { loginLimiter } = require('../middleware/rateLimit');
const {
    ensureCsrfToken,
    requireCsrf,
    requireAdmin,
    getLockoutState,
    recordFailedLogin,
    clearLoginAttempts,
} = require('../middleware/auth');

const router = express.Router();

const ALLOWED_STATUSES = new Set(['Pending', 'Approved', 'Rejected']);
const VALID_PAGES = new Set([
    'dashboard',
    'notifications',
    'inbox',
    'archive',
    'daily',
    'agencies',
    'categories',
    'audit',
    'monthly',
    'settings',
]);
const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

function pad2(n) {
    return String(n).padStart(2, '0');
}

function formatDateTimeShort(dateVal) {
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return '-';
    return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function formatDateTimeFull(dateVal) {
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return '-';
    return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${String(d.getFullYear()).slice(-2)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function formatTimeNow() {
    const d = new Date();
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function parsePositiveInt(val, min, max) {
    const s = String(val || '').trim();
    if (!/^\d+$/.test(s)) return null;
    const n = parseInt(s, 10);
    if (n < min || n > max) return null;
    return n;
}

function renderLogin(res, csrfToken, loginError = '') {
    return res.render('admin', {
        isLoggedIn: false,
        csrfToken,
        loginError,
        page: 'login',
    });
}

// Semua route admin menyiapkan CSRF token
router.use(require('../middleware/session').adminSession, ensureCsrfToken);

// Alias URL login ramah
router.get('/masuk-admin', (req, res) => {
    if (req.session.adminLoggedIn === true) {
        return res.redirect('/admin');
    }
    const lockout = getLockoutState(req);
    const loginError = lockout.locked
        ? `⛔ Terkunci. Tunggu ${lockout.minutesLeft} menit lagi.`
        : '';
    return renderLogin(res, res.locals.csrfToken, loginError);
});

// Proses login admin (CSRF + IP Rate Limit + Lockout 3x/5mnt + delay 1s + bcrypt + regenerate session)
router.post('/masuk-admin', loginLimiter, requireCsrf, async (req, res) => {
    const lockout = getLockoutState(req);
    if (lockout.locked) {
        return renderLogin(res, res.locals.csrfToken, `⛔ Terkunci. Tunggu ${lockout.minutesLeft} menit lagi.`);
    }

    await sleep(1000);

    const username = String((req.body && req.body.username) || '');
    const password = String((req.body && req.body.password) || '');

    const userMatch = username === config.admin.username;
    let passMatch = false;
    try {
        // bcryptjs mendukung hash $2a$, $2b$, dan $2y$ (kompatibel penuh dengan PHP password_hash)
        const normalizedHash = config.admin.passwordHash.replace(/^\$2y\$/, '$2a$');
        passMatch = await bcrypt.compare(password, normalizedHash);
    } catch {
        passMatch = false;
    }

    if (userMatch && passMatch) {
        clearLoginAttempts(req);
        return req.session.regenerate((err) => {
            if (err) {
                console.error('Session regenerate error:', err.message);
                return renderLogin(res, res.locals.csrfToken, 'Gagal membuat sesi login.');
            }
            req.session.adminLoggedIn = true;
            req.session.csrfToken = require('crypto').randomBytes(32).toString('hex');
            return res.redirect('/admin');
        });
    }

    const msg = recordFailedLogin(req);
    return renderLogin(res, res.locals.csrfToken, msg);
});

// Logout admin (POST + CSRF)
router.post('/admin/logout', requireAdmin, requireCsrf, (req, res) => {
    req.session.destroy((err) => {
        if (err) return res.status(503).send('Gagal mengakhiri sesi.');
        res.clearCookie('csirt_admin_sid');
        res.redirect('/masuk-admin');
    });
});

// Halaman utama admin panel (mendukung ?page=... dan ?action=edit&id=...)
router.get('/admin', requireAdmin, async (req, res) => {
    try {
        const action = String(req.query.action || '');
        let page = String(req.query.page || 'dashboard');
        if (action === 'edit') {
            page = 'edit';
        } else if (!VALID_PAGES.has(page)) {
            page = 'dashboard';
        }

        const statusFlash = String(req.query.status || '');

        // Badge global untuk menu Laporan Masuk (tidak terpengaruh filter dashboard)
        const [[pendingRow]] = await db.query(
            "SELECT COALESCE(SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END), 0) AS pending FROM incidents"
        );

        const [yearRows] = await db.query(
            'SELECT DISTINCT YEAR(reported_at) AS year FROM incidents ORDER BY year DESC'
        );
        const availableYears = yearRows.map((r) => r.year).filter(Boolean);

        const viewData = {
            isLoggedIn: true,
            csrfToken: res.locals.csrfToken,
            page,
            statusFlash,
            statsSeverity: { critical: 0, high: 0, medium: 0, low: 0 },
            statsStatus: { pending: 0, approved: 0, rejected: 0 },
            badgePending: Number(pendingRow.pending || 0),
            availableYears,
            monthNames: MONTH_NAMES,
            formatDateTimeShort,
            formatDateTimeFull,
            formatTimeNow,
            encryptId,
            // Default kosong per halaman
            filterYear: String(req.query.filter_year || ''),
            filterMonth: String(req.query.filter_month || ''),
            filterDate: String(req.query.filter_date || ''),
            hasActiveFilter: false,
            filterLabel: '',
            dashboardStats: { p: 0, a: 0, c: 0 },
            recentReports: [],
            listData: [],
            incident: null,
            agencies: [],
            todayTotal: 0,
            clientIp: req.ip || '127.0.0.1',
            adminUsername: config.admin.username,
        };

        if (page === 'dashboard') {
            const conditions = ['1=1'];
            const params = [];
            const labelParts = [];

            const filterDate = viewData.filterDate;
            if (/^\d{4}-\d{2}-\d{2}$/.test(filterDate)) {
                conditions.push('DATE(reported_at) = ?');
                params.push(filterDate);
                labelParts.push(filterDate);
                viewData.hasActiveFilter = true;
            } else {
                const m = parsePositiveInt(viewData.filterMonth, 1, 12);
                const y = parsePositiveInt(viewData.filterYear, 2000, 2100);
                if (m) {
                    conditions.push('MONTH(reported_at) = ?');
                    params.push(m);
                    labelParts.push(MONTH_NAMES[m - 1]);
                    viewData.hasActiveFilter = true;
                }
                if (y) {
                    conditions.push('YEAR(reported_at) = ?');
                    params.push(y);
                    labelParts.push(String(y));
                    viewData.hasActiveFilter = true;
                }
            }
            viewData.filterLabel = labelParts.join(' ');

            const whereClause = `WHERE ${conditions.join(' AND ')}`;

            // KPI & data chart ikut terfilter sesuai periode yang dipilih
            const [[filteredSeverity]] = await db.execute(
                `SELECT
                    COALESCE(SUM(CASE WHEN severity_level = 'Critical' THEN 1 ELSE 0 END), 0) AS critical,
                    COALESCE(SUM(CASE WHEN severity_level = 'High' THEN 1 ELSE 0 END), 0) AS high,
                    COALESCE(SUM(CASE WHEN severity_level = 'Medium' THEN 1 ELSE 0 END), 0) AS medium,
                    COALESCE(SUM(CASE WHEN severity_level = 'Low' THEN 1 ELSE 0 END), 0) AS low
                 FROM incidents ${whereClause}`,
                params
            );
            viewData.statsSeverity = filteredSeverity;

            const [[filteredStatus]] = await db.execute(
                `SELECT
                    COALESCE(SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END), 0) AS pending,
                    COALESCE(SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END), 0) AS approved,
                    COALESCE(SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END), 0) AS rejected
                 FROM incidents ${whereClause}`,
                params
            );
            viewData.statsStatus = filteredStatus;

            viewData.dashboardStats = {
                p: Number(filteredStatus.pending || 0),
                a: Number(filteredStatus.approved || 0),
                c: Number(filteredSeverity.critical || 0),
            };

            const [recent] = await db.execute(
                `SELECT * FROM incidents ${whereClause} ORDER BY reported_at DESC LIMIT 5`,
                params
            );
            viewData.recentReports = recent;
        } else if (page === 'inbox' || page === 'archive') {
            const statusFilter = page === 'inbox' ? "status = 'Pending'" : "status != 'Pending'";
            const conditions = [statusFilter];
            const params = [];
            const y = parsePositiveInt(viewData.filterYear, 2000, 2100);
            if (y) {
                conditions.push('YEAR(reported_at) = ?');
                params.push(y);
            }
            const [rows] = await db.execute(
                `SELECT * FROM incidents WHERE ${conditions.join(' AND ')} ORDER BY reported_at DESC`,
                params
            );
            viewData.listData = rows;
        } else if (page === 'edit') {
            const id = decryptId(String(req.query.id || ''));
            if (id) {
                const [rows] = await db.execute('SELECT * FROM incidents WHERE id = ?', [id]);
                viewData.incident = rows[0] || null;
            }
        } else if (page === 'agencies') {
            const [rows] = await db.query(
                'SELECT agency_name, COUNT(*) AS tot FROM incidents GROUP BY agency_name ORDER BY tot DESC'
            );
            viewData.agencies = rows;
        } else if (page === 'daily') {
            const [[row]] = await db.query(
                'SELECT COUNT(*) AS total FROM incidents WHERE DATE(reported_at) = CURDATE()'
            );
            viewData.todayTotal = Number(row.total || 0);
        }

        return res.render('admin', viewData);
    } catch (err) {
        console.error('Admin Page Error:', err.message);
        return res.status(500).send('Terjadi kesalahan server saat memuat halaman admin.');
    }
});

// Update laporan (ACC / Reject / Pending + Generate Sertifikat PDF)
router.post('/admin/incidents/update', requireAdmin, requireCsrf, async (req, res) => {
    try {
        const idUpd = parsePositiveInt(req.body.id, 1, Number.MAX_SAFE_INTEGER);
        const status = String(req.body.status || '').trim();
        let notes = String(req.body.admin_notes || '');
        const responseText = String(req.body.admin_response || '');

        if (!idUpd || !ALLOWED_STATUSES.has(status)) {
            return res.status(400).send('Data pembaruan tidak valid.');
        }

        const [rows] = await db.execute(
            'SELECT status, reporter_name, certificate_path FROM incidents WHERE id = ?',
            [idUpd]
        );
        const current = rows[0];
        if (!current) {
            return res.status(404).send('Laporan tidak ditemukan.');
        }

        let certificateDbPath = current.certificate_path;

        if (status === 'Approved') {
            try {
                certificateDbPath = await generateCertificatePdf(idUpd, current.reporter_name);
            } catch (certErr) {
                notes += ` [CERT ERROR: ${certErr.message}]`;
            }
        }

        await db.execute(
            'UPDATE incidents SET status = ?, admin_notes = ?, admin_response = ?, certificate_path = ? WHERE id = ?',
            [status, notes, responseText, certificateDbPath, idUpd]
        );

        const redir = status === 'Pending' ? 'inbox' : 'archive';
        return res.redirect(`/admin?page=${redir}&status=updated`);
    } catch (err) {
        console.error('Update Incident Error:', err.message);
        return res.status(500).send('Gagal memperbarui laporan.');
    }
});

// Hapus laporan (POST + CSRF + hapus file lampiran & sertifikat secara aman)
router.post('/admin/incidents/delete', requireAdmin, requireCsrf, async (req, res) => {
    try {
        const idDel = parsePositiveInt(req.body.id, 1, Number.MAX_SAFE_INTEGER);
        if (!idDel) {
            return res.status(400).send('ID laporan tidak valid.');
        }

        // Berkas lama tetap utuh jika FK melindungi riwayat hasil migrasi.
        const paths = await db.withTransaction(async conn => {
            const [rows] = await conn.execute(
                'SELECT attachment_path, certificate_path FROM incidents WHERE id = ? FOR UPDATE', [idDel]);
            if (rows.length) await conn.execute('DELETE FROM incidents WHERE id = ?', [idDel]);
            return rows[0];
        });
        if (paths) {
            await deleteUploadedFile(paths.attachment_path);
            await deleteUploadedFile(paths.certificate_path);
        }

        return res.redirect('/admin?page=inbox&status=deleted');
    } catch (err) {
        if (err.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(409).send('Riwayat laporan dilindungi. Laporan tidak dihapus.');
        }
        console.error('Delete Incident Error:', err.message);
        return res.status(500).send('Gagal menghapus laporan.');
    }
});

module.exports = router;
