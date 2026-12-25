'use strict';

const db = require('../src/config/db');
const { admin } = require('../src/config/env');

require('./cli')(async () => {
    try {
        await db.execute("INSERT INTO admins(username,password_hash,role) VALUES (?,?,'coordinator')",
            [admin.username, admin.passwordHash]);
        console.log('Koordinator awal dibuat.');
    } catch (err) {
        if (err.code !== 'ER_DUP_ENTRY') throw err;
        console.log('Akun sudah ada, tidak diubah.');
    }
});
