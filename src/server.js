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
                    "'unsafe-inline'",
                    'https://cdn.tailwindcss.com',
                    'https://cdn.jsdelivr.net',
                    'https://www.google.com',
                    'https://www.gstatic.com',
                ],
                scriptSrcAttr: ["'unsafe-inline'"],
                styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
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
for (const font of ['plus-jakarta-sans','jetbrains-mono']) {
    app.get('/fonts/' + font + '.woff2', (_req,res) => {
        res.sendFile(require.resolve('@fontsource-variable/' + font + '/files/' + font + '-latin-wght-normal.woff2'));
    });
}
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

app.use('/api', reporterSession);

// File statis publik (tanpa directory listing)
app.use(
    express.static(config.publicDir, {
        index: false,
        dotfiles: 'deny',
        redirect: false,
    })
);

// Sajikan uploads/ dengan header keamanan (nosniff, tanpa eksekusi script)
app.use(
    '/uploads',
    (_req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'SAMEORIGIN');
        next();
    },
    express.static(config.uploadsDir, {
        index: false,
        dotfiles: 'deny',
        extensions: ['pdf', 'jpg', 'jpeg', 'png'],
    })
);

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
    if (_req.originalUrl.startsWith('/api/')) {
        const status = [400,413].includes(err.status) ? err.status : 500;
        return res.status(status).json({message:status === 500 ? 'Terjadi kesalahan internal server.' : 'Periksa data permintaan.'});
    }
    res.status(500).send('Terjadi kesalahan internal server.');
});

if (require.main === module) {
    app.listen(config.port, config.db.socketPath ? '127.0.0.1' : undefined, () => {
        console.log(`🚀 CSIRT Incident Portal (Node.js) berjalan di http://localhost:${config.port}`);
        console.log(`   - Formulir Publik : http://localhost:${config.port}/lapor`);
        console.log(`   - Panel Admin     : http://localhost:${config.port}/masuk-admin`);
    });
}

module.exports = app;
