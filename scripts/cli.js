'use strict';

const db = require('../src/config/db');

module.exports = function run(task) {
    task().catch(err => {
        // Jangan tampilkan SQL, lokasi berkas, atau data pribadi.
        console.error('Proses gagal:', err.publicMessage || err.code || 'GALAT_INTERNAL');
        process.exitCode = 1;
    }).finally(() => db.end());
};
