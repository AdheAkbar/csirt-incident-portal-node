'use strict';

const fs = require('fs');
const path = require('path');
const db = require('../src/config/db');
const run = require('./cli');

function check(ok, publicMessage) {
    if (!ok) throw Object.assign(new Error(), { publicMessage });
}

async function inspect(conn) {
    const [[meta]] = await conn.query(`
        SELECT VERSION() AS version, @@session.time_zone AS timezone, @@system_time_zone AS system_zone,
               @@character_set_database AS charset_db, @@collation_database AS collation_db,
               t.ENGINE AS engine, t.TABLE_COLLATION AS collation_table, c.COLUMN_TYPE AS pk
        FROM information_schema.TABLES t JOIN information_schema.COLUMNS c
          ON c.TABLE_SCHEMA=t.TABLE_SCHEMA AND c.TABLE_NAME=t.TABLE_NAME
        WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME='incidents'
          AND c.COLUMN_NAME='id' AND c.COLUMN_KEY='PRI'`);
    check(meta, 'Tabel incidents dengan PK id belum tersedia. Untuk data sintetis gunakan npm run local.');
    console.log('Metadata database:', meta);
    check(meta.engine === 'InnoDB', 'Tabel incidents harus memakai InnoDB.');
    check(/^(tinyint|smallint|mediumint|int|bigint)(\(\d+\))?( unsigned)?( zerofill)?$/i.test(meta.pk),
        'Tipe PK tidak didukung. Migrasi dihentikan.');
    const [columns] = await conn.query("SHOW COLUMNS FROM incidents");
    const names = new Set(columns.map(c => c.Field));
    check(columns.filter(c => c.Key === 'PRI').length === 1, 'PK gabungan tidak didukung.');
    for (const name of ['reported_at','reporter_email','description','status','admin_notes','admin_response',
        'attachment_path','certificate_path']) check(names.has(name), 'Kolom lama tidak ada: ' + name);
    return { names, pk: meta.pk };
}

async function migrate() {
    const conn = await db.getConnection();
    const lock = 'csirt-r1-migrate';
    try {
        const [[{ acquired }]] = await conn.query('SELECT GET_LOCK(?, 10) AS acquired', [lock]);
        check(Number(acquired) === 1, 'Migrasi lain masih berjalan.');
        const { names, pk } = await inspect(conn);
        await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
            version VARCHAR(128) PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        const version = '001_r1_core_schema';
        const [done] = await conn.execute('SELECT version FROM schema_migrations WHERE version=?', [version]);
        if (!done.length) {
            const [indexes] = await conn.query('SHOW INDEX FROM incidents');
            const [constraints] = await conn.query(`SELECT CONSTRAINT_NAME AS name FROM information_schema.TABLE_CONSTRAINTS
                WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='incidents'`);
            // DDL MySQL melakukan komit implisit. Lanjutkan dari langkah terakhir bila pernah terputus.
            const sql = fs.readFileSync(path.join(__dirname, '../migrations', version + '.sql'), 'utf8')
                .replace(/^--.*$/gm, '').replaceAll('{{INCIDENT_ID}}', pk);
            for (const statement of sql.split(';').map(s => s.trim()).filter(Boolean)) {
                const column = statement.match(/^ALTER TABLE incidents ADD COLUMN (\w+)/i);
                const index = statement.match(/^CREATE (?:UNIQUE )?INDEX (\w+)/i);
                const fk = statement.match(/^ALTER TABLE incidents ADD CONSTRAINT (\w+)/i);
                if (column && names.has(column[1])) continue;
                if (index && indexes.some(i => i.Key_name === index[1])) continue;
                if (fk && constraints.some(c => c.name === fk[1])) continue;
                await conn.query(statement);
            }
        }
        const [foreign] = await conn.query(`SELECT c.TABLE_NAME AS tbl, c.COLUMN_TYPE AS col, r.DELETE_RULE AS rule_name
            FROM information_schema.COLUMNS c JOIN information_schema.KEY_COLUMN_USAGE k
            ON c.TABLE_SCHEMA=k.TABLE_SCHEMA AND c.TABLE_NAME=k.TABLE_NAME AND c.COLUMN_NAME=k.COLUMN_NAME
            JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.TABLE_SCHEMA
            AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
            WHERE c.TABLE_SCHEMA=DATABASE() AND c.COLUMN_NAME='incident_id'
              AND k.REFERENCED_TABLE_NAME='incidents' AND k.REFERENCED_COLUMN_NAME='id'`);
        for (const table of ['attachments','certificates','incident_events','audit_logs','jobs']) {
            check(foreign.some(f => f.tbl === table && f.col === pk && f.rule_name === 'RESTRICT'),
                'Periksa FK incidents pada ' + table);
        }
        if (!done.length) await conn.execute('INSERT INTO schema_migrations(version) VALUES (?)', [version]);
        console.log(version, done.length ? 'sudah diterapkan.' : 'berhasil diterapkan.');
        const access = '002_public_access';
        const [existing] = await conn.execute('SELECT version FROM schema_migrations WHERE version=?', [access]);
        if (!existing.length) {
            await conn.query(fs.readFileSync(path.join(__dirname, '../migrations', access + '.sql'), 'utf8'));
            await conn.execute('INSERT INTO schema_migrations(version) VALUES (?)', [access]);
            console.log(access, 'berhasil diterapkan.');
        }
        const ops = '003_operasional';
        const [applied] = await conn.execute('SELECT version FROM schema_migrations WHERE version=?', [ops]);
        if (!applied.length) {
            const sql = fs.readFileSync(path.join(__dirname, '../migrations', ops + '.sql'), 'utf8');
            for (const statement of sql.split(';').map(s => s.trim()).filter(Boolean)) {
                const column = statement.match(/^ALTER TABLE incidents ADD COLUMN (\w+)/i);
                if (!column || !names.has(column[1])) await conn.query(statement);
            }
            await conn.execute('INSERT INTO schema_migrations(version) VALUES (?)', [ops]);
            console.log(ops, 'berhasil diterapkan.');
        }
    } finally {
        try { await conn.query('SELECT RELEASE_LOCK(?)', [lock]); } finally { conn.release(); }
    }
}
run(migrate);
