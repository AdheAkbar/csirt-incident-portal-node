'use strict';

const crypto = require('crypto');

const MAX_LOGIN_ATTEMPTS = 3;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 menit

function ensureCsrfToken(req, res, next) {
    if (!req.session) return next(new Error('Session tidak tersedia.'));
    if (!req.session.csrfToken) {
        req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    }
    res.locals.csrfToken = req.session.csrfToken;
    next();
}

function isValidCsrfToken(provided, expected) {
    if (typeof provided !== 'string' || typeof expected !== 'string') return false;
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

function requireCsrf(req, res, next) {
    const token = req.body && req.body.csrf_token;
    if (!isValidCsrfToken(token, req.session && req.session.csrfToken)) {
        if (req.originalUrl.startsWith('/api/')) {
            return res.status(403).json({message:'Sesi berubah. Ulangi verifikasi email.'});
        }
        return res.status(403).send('Akses Ditolak: Invalid CSRF Token');
    }
    next();
}

function requireAdmin(req, res, next) {
    if (req.session && req.session.adminLoggedIn === true) {
        return next();
    }
    return res.redirect('/masuk-admin');
}

function getLockoutState(req) {
    const lockedAt = req.session && req.session.loginLockedAt;
    if (!lockedAt) return { locked: false, minutesLeft: 0 };

    const elapsed = Date.now() - lockedAt;
    if (elapsed < LOCKOUT_DURATION_MS) {
        return { locked: true, minutesLeft: Math.ceil((LOCKOUT_DURATION_MS - elapsed) / 60000) };
    }

    delete req.session.loginLockedAt;
    delete req.session.loginAttempts;
    return { locked: false, minutesLeft: 0 };
}

function recordFailedLogin(req) {
    const attempts = (req.session.loginAttempts || 0) + 1;
    req.session.loginAttempts = attempts;
    if (attempts >= MAX_LOGIN_ATTEMPTS) {
        req.session.loginLockedAt = Date.now();
        return '⛔ Diblokir sementara (3x Gagal)!';
    }
    return 'Username/Password salah.';
}

function clearLoginAttempts(req) {
    delete req.session.loginAttempts;
    delete req.session.loginLockedAt;
}

module.exports = {
    ensureCsrfToken,
    requireCsrf,
    requireAdmin,
    getLockoutState,
    recordFailedLogin,
    clearLoginAttempts,
};
