'use strict';

// Server demo Windows terpisah, tanpa port TCP MySQL dan tanpa membaca .env pengguna.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');
const { setTimeout: delay } = require('timers/promises');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const PDFDocument = require('pdfkit');
const { finished } = require('stream/promises');

const base = path.resolve(__dirname, '../storage/demo');
const data = path.join(base, 'mysql');
const env = path.join(base, 'local.env');
const bin = process.env.MYSQL_BIN_DIR || 'C:/xampp/mysql/bin';
const random = () => crypto.randomBytes(32).toString('hex');
const options = { windowsHide: true, stdio: 'ignore' };
let server;
let conn;

async function examplePdf(file, text) {
    if (fs.existsSync(file)) return;
    const pdf = new PDFDocument();
    const stream = fs.createWriteStream(file, { flags: 'wx' });
    pdf.pipe(stream);
    pdf.text('SIMULASI - BUKAN DOKUMEN RESMI').moveDown().text(text);
    pdf.end();
    await finished(stream);
}

async function start() {
    if (process.env.NODE_ENV === 'production') throw new Error('Profil demo hanya untuk pengembangan.');
    fs.mkdirSync(path.join(base, 'uploads/certificates'), { recursive: true });
    if (!fs.existsSync(env)) {
        if (fs.existsSync(data)) throw new Error('Profil demo hilang. Data lama dipertahankan.');
        const password = random();
        fs.writeFileSync(env, [
            'DB_NAME=csirt_demo', 'DB_USER=root', 'DB_PASS=' + random(), 'DB_HOST=127.0.0.1',
            'CSIRT_PIPE=\\\\.\\pipe\\csirt_' + random().slice(0,24),
            'PRIVATE_STORAGE_DIR=storage/demo/private', 'NODE_ENV=development', 'TRUST_PROXY=0',
            'PORT=' + (process.env.LOCAL_PORT || '3100'),
            'SESSION_SECRET_ADMIN=' + random(), 'SESSION_SECRET_REPORTER=' + random(),
            'ENCRYPTION_KEY=' + random(), 'RECAPTCHA_SECRET_KEY=' + random(),
            'ADMIN_USERNAME=demo', 'ADMIN_PASSWORD_HASH=' + bcrypt.hashSync(password, 10)
        ].join('\n'), { flag: 'wx', mode: 0o600 });
        fs.writeFileSync(path.join(base, 'akses-lokal.txt'), 'Akun demo lokal: demo\nKata sandi: ' + password,
            { flag: 'wx', mode: 0o600 });
    }
    process.env.CSIRT_LOCAL = '1';
    const config = require('../src/config/env');
    if (!config.db.socketPath || config.db.database !== 'csirt_demo') throw new Error('Profil demo tidak valid.');
    const marker = path.join(base, 'initialized');
    if (!fs.existsSync(data)) {
        if (fs.existsSync(marker)) throw new Error('Data demo tidak ditemukan. Periksa folder storage/demo.');
        execFileSync(path.join(bin, 'mysql_install_db.exe'), ['--datadir=' + data, '--skip-networking'], options);
    }
    const init = path.join(base, 'init-' + random().slice(0,12) + '.sql');
    if (!/^[a-f0-9]{64}$/.test(config.db.password)) throw new Error('Profil tidak valid.');
    fs.writeFileSync(init, "SET PASSWORD FOR 'root'@'localhost'=PASSWORD('" + config.db.password + "');\n" +
        'CREATE DATABASE IF NOT EXISTS csirt_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\n',
        { mode: 0o600 });
    server = spawn(path.join(bin, 'mysqld.exe'), ['--no-defaults', '--datadir=' + data,
        '--skip-networking', '--enable-named-pipe', '--socket=' + path.basename(config.db.socketPath),
        '--init-file=' + init, '--innodb-buffer-pool-size=32M', '--skip-log-bin',
        '--log-error=' + path.join(base, 'mariadb.log')], options);
    server.on('error', () => { process.exitCode = 1; });
    for (let i = 0; i < 100; i++) {
        await delay(150);
        if (server.exitCode !== null || process.exitCode) break;
        try {
            conn = await mysql.createConnection({ ...config.db, connectTimeout: 1000 });
            break;
        } catch { /* Tunggu hingga MariaDB siap. */ }
    }
    fs.unlinkSync(init);
    if (!conn) throw new Error('MariaDB demo tidak siap. Periksa storage/demo/mariadb.log.');
    if (!fs.existsSync(marker)) {
        for (const sql of fs.readFileSync(path.join(__dirname,'demo.sql'),'utf8').split(';')) {
            if (sql.trim()) await conn.query(sql);
        }
        await examplePdf(path.join(base,'uploads/bukti-demo.pdf'), 'Bukti uji portal latihan');
        await examplePdf(path.join(base,'uploads/certificates/contoh.pdf'), 'Contoh arsip apresiasi Pelapor Demo B');
    }
    const steps = fs.existsSync(marker) ? ['migrate'] : ['migrate','seed-admin','backfill-r1','reconcile-r1'];
    for (const name of steps) {
        execFileSync(process.execPath, [path.join(__dirname, name + '.js')], { windowsHide: true, stdio: 'inherit' });
    }
    if (!fs.existsSync(marker)) fs.writeFileSync(marker, 'R1', {flag:'wx'});
    if (process.argv.includes('--check')) {
        const tests = process.env.CSIRT_FIXTURE === '1' ? ['tests/r1.test.js','tests/public.test.js'] : ['tests/r1.test.js'];
        execFileSync(process.execPath, ['--test','--test-concurrency=1',...tests], { windowsHide:true, stdio:'inherit' });
        return stop(0);
    }
    console.log('Akses admin tersimpan di storage/demo/akses-lokal.txt. Hanya untuk demo lokal.');
    // Pilihan eksplisit untuk menguji reCAPTCHA tanpa menyalin kredensial database proyek.
    if (process.argv.includes('--captcha')) {
        const { RECAPTCHA_SITE_KEY, RECAPTCHA_SECRET_KEY } = require('dotenv').parse(
            fs.readFileSync(path.join(__dirname, '../.env')));
        if (!RECAPTCHA_SITE_KEY || !RECAPTCHA_SECRET_KEY) throw new Error('Lengkapi konfigurasi reCAPTCHA.');
        config.recaptcha.siteKey = RECAPTCHA_SITE_KEY;
        config.recaptcha.secretKey = RECAPTCHA_SECRET_KEY;
    }
    const app = require('../src/server');
    const http = app.listen(config.port, '127.0.0.1', () => {
        console.log('Portal demo http://127.0.0.1:' + config.port + '/lapor');
    });
    http.on('error', err => {
        console.error('Server HTTP demo gagal dijalankan:', err.code);
        stop(1);
    });
    process.once('SIGINT', () => stop(0));
    process.once('SIGTERM', () => stop(0));
}

async function stop(code) {
    if (conn) {
        try { await conn.query('SHUTDOWN'); } catch { /* Koneksi terputus saat berhenti. */ }
    } else if (server && server.exitCode === null) server.kill();
    process.exit(code);
}

start().catch(err => {
    console.error('Demo gagal:', err.code || (err.sql ? 'SQL' : err.message));
    stop(1);
});
