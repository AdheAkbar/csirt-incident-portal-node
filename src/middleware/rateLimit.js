'use strict';

const rateLimit = require('express-rate-limit');

const submitLimiter = rateLimit({
    windowMs: 5 * 60 * 1000, // 5 menit
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Terlalu banyak pengiriman laporan. Silakan coba lagi beberapa menit lagi.',
    },
});

const reportLookupLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: 'Terlalu banyak permintaan pencarian. Silakan coba lagi nanti.',
    },
});

const loginLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
        res.status(429).send('Terlalu banyak percobaan login dari IP Anda. Silakan tunggu 5 menit.');
    },
});

module.exports = { submitLimiter, reportLookupLimiter, loginLimiter };
