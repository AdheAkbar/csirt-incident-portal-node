'use strict';

const express = require('express');
const helmet = require('helmet');
const { reporterSession } = require('./middleware/session');
const readiness = require('./routes/ready');
const config = require('./config/env');
const db = require('./config/db');
const publicRoutes = require('./routes/public');
const adminRoutes = require('./routes/admin');

const app = express();

if (config.trustProxy) {
    app.set('trust proxy', 1);
}

// Sembunyikan fingerprint Express
app.disable('x-powered-by');

// Template engine untuk panel admin (auto-escape <%= %> anti-XSS)
app.set('view engine', 'ejs');
app.set('views', config.viewsDir);

// Security Headers (setara & lebih kuat dari .htaccess sebelumnya)
app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: [
                    "'self'",
                    'https://www.google.com',
                    'https://www.gstatic.com',
                ],
                scriptSrcAttr: ["'none'"],
                styleSrc: ["'self'"],
                fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
                imgSrc: ["'self'", 'data:', 'blob:', 'https://www.gstatic.com'],
                frameSrc: [
                    "'self'",
                    'https://www.google.com',
                    'https://recaptcha.google.com',
                ],
                connectSrc: ["'self'", 'https://www.google.com'],
                objectSrc: ["'none'"],
                baseUri: ["'self'"],
                frameAncestors: ["'self'"],
                upgradeInsecureRequests: config.isProduction ? [] : null,
            },
        },
        frameguard: { action: 'sameorigin' },
        referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
);

app.get('/health/ready', readiness(db));

// Halaman publik tidak membutuhkan skrip atau pengendali peristiwa inline.
app.get(['/', '/lapor', '/index.html'], helmet.contentSecurityPolicy({
    directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://www.google.com', 'https://www.gstatic.com'],
        scriptSrcAttr: ["'none'"],
        styleSrc: ["'self'"],
        connectSrc: ["'self'", 'https://www.google.com'],
        frameSrc: ['https://www.google.com','https://recaptcha.google.com'],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: config.isProduction ? [] : null,
    },
}));
app.use(require('./routes/assets'));
app.use('/api', (_req,res,next) => {
    res.set({
        'Cache-Control':'no-store, no-cache, must-revalidate, private',
        Pragma:'no-cache',
        Expires:'0',
    });
    next();
});

// Parser body
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(express.json({ limit: '1mb' }));

app.use('/api/ai', require('./routes/ai'));
app.use('/api', reporterSession);

// File statis publik (tanpa directory listing)
app.use(
    express.static(config.publicDir, {
        index: false,
        dotfiles: 'deny',
        redirect: false,
    })
);

// Bukti dan surat hanya tersedia melalui rute yang memeriksa sesi.

// Routes
app.use('/', publicRoutes);
app.use((req, res, next) => {
    if (/^\/(admin|masuk-admin)(\/|$)/i.test(req.path)) return adminRoutes(req, res, next);
    next();
});

// 404 Handler
app.use((_req, res) => {
    res.status(404).send('Halaman tidak ditemukan.');
});

// Error Handler global (tidak membocorkan stack trace ke pengguna)
app.use((err, _req, res, _next) => {
    console.error('Kesalahan server:', err.code || 'INTERNAL');
    if (res.headersSent) return _next(err);
    if (_req.originalUrl.startsWith('/api/')) {
        const status = [400,413].includes(err.status) ? err.status : 500;
        return res.status(status).json({message:status === 500 ? 'Terjadi kesalahan internal server.' : 'Periksa data permintaan.'});
    }
    res.status(500).send('Terjadi kesalahan internal server.');
});

if (require.main === module) {
    const server = app.listen(config.port, config.isProduction ? undefined : '127.0.0.1', () => {
        console.log(`🚀 CSIRT Incident Portal (Node.js) berjalan di http://localhost:${config.port}`);
        console.log(`   - Formulir Publik : http://localhost:${config.port}/lapor`);
        console.log(`   - Panel Admin     : http://localhost:${config.port}/masuk-admin`);
    });
    server.on('error', err => {
        console.error(err.code === 'EADDRINUSE'
            ? 'Port ' + config.port + ' sedang dipakai. Periksa proses sebelumnya atau ubah PORT di .env.'
            : 'Server gagal dijalankan: ' + err.code);
        process.exitCode = 1;
    });
}

module.exports = app;
