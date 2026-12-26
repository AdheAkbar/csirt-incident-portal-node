'use strict';

const path = require('path');
const dotenv = require('dotenv');
const { randomBytes } = require('crypto');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const local = process.env.CSIRT_LOCAL === '1';
if (local && process.env.NODE_ENV === 'production') throw new Error('Profil demo khusus pengembangan.');
const envFile = path.join(ROOT_DIR, local ? 'storage/demo/local.env' : '.env');
const loaded = dotenv.config({ path: envFile, override: local });
if (local && loaded.error) throw new Error('Jalankan npm run local untuk membuat profil demo.');
if (local && (!/^\\\\\.\\pipe\\csirt_[a-f0-9]{24}$/.test(loaded.parsed.CSIRT_PIPE) ||
    loaded.parsed.DB_NAME !== 'csirt_demo' || loaded.parsed.NODE_ENV !== 'development')) {
    throw new Error('Profil demo tidak sesuai. Koneksi dihentikan.');
}
const uploads = local ? 'storage/demo/uploads' : 'uploads';

const config = {
    privateStorageDir: path.resolve(ROOT_DIR, process.env.PRIVATE_STORAGE_DIR || 'storage/private'),
    mailMode: local ? 'mock' : process.env.MAIL_MODE || (process.env.NODE_ENV === 'production' ? 'smtp' : 'mock'),
    smtp: {
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
        from: process.env.SMTP_FROM,
    },
    rootDir: ROOT_DIR,
    publicDir: path.join(ROOT_DIR, 'public'),
    uploadsDir: path.join(ROOT_DIR, uploads),
    certificatesDir: path.join(ROOT_DIR, uploads, 'certificates'),
    fontsDir: path.join(ROOT_DIR, 'fonts'),
    viewsDir: path.join(ROOT_DIR, 'src', 'views'),

    port: parseInt(process.env.PORT || '3000', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
    isProduction: process.env.NODE_ENV === 'production',
    trustProxy: process.env.TRUST_PROXY === '1',

    db: {
        socketPath: local ? process.env.CSIRT_PIPE : undefined,
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '3306', 10),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASS || '',
        database: process.env.DB_NAME || 'csirt_db',
    },

    encryptionKey: process.env.ENCRYPTION_KEY || '',

    recaptcha: {
        siteKey: process.env.RECAPTCHA_SITE_KEY || '',
        secretKey: process.env.RECAPTCHA_SECRET_KEY || '',
    },

    admin: {
        username: process.env.ADMIN_USERNAME || '',
        passwordHash: process.env.ADMIN_PASSWORD_HASH || '',
    },
};

const requiredVars = [
    ['ENCRYPTION_KEY', config.encryptionKey],
    ['ADMIN_USERNAME', config.admin.username],
    ['ADMIN_PASSWORD_HASH', config.admin.passwordHash],
];
// Pengaturan lokal tidak dapat menonaktifkan verifikasi pada server produksi.
if (config.nodeEnv === 'development' && !local && process.env.RECAPTCHA_ENABLED === '0') {
    config.recaptcha.siteKey = '';
}
if (config.isProduction || config.recaptcha.siteKey) {
    requiredVars.push(['RECAPTCHA_SECRET_KEY',config.recaptcha.secretKey],['RECAPTCHA_SITE_KEY',config.recaptcha.siteKey]);
}

const missing = requiredVars.filter(([, value]) => !value).map(([name]) => name);
if (missing.length > 0) {
    throw new Error(`Environment variable wajib belum diatur di .env: ${missing.join(', ')}`);
}

// Rahasia sesi lama hanya digunakan untuk kompatibilitas pengembangan lokal.
config.sessionSecrets = {};
for (const scope of ['admin', 'reporter']) {
    const key = 'SESSION_SECRET_' + scope.toUpperCase();
    const secret = (process.env[key] || '').trim();
    if (config.isProduction && secret.length < 32) {
        throw new Error(key + ' wajib minimal 32 karakter di produksi.');
    }
    config.sessionSecrets[scope] = secret || (process.env.SESSION_SECRET
        ? scope + ':' + process.env.SESSION_SECRET : randomBytes(32).toString('hex'));
}
if (config.sessionSecrets.admin === config.sessionSecrets.reporter) {
    throw new Error('Rahasia kedua sesi wajib berbeda.');
}
for (const dir of [config.publicDir, config.uploadsDir]) {
    const rel = path.relative(dir, config.privateStorageDir);
    if (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep)) {
        throw new Error('Penyimpanan privat tidak boleh berada dalam direktori statis.');
    }
}

module.exports = config;
