'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { once } = require('events');
const { promisify } = require('util');
const express = require('express');
const ready = require('../src/routes/ready');
const { randomUUID } = require('crypto');

async function listen(app, t) {
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    return 'http://127.0.0.1:' + server.address().port;
}

test('Kesiapan tanpa sesi, termasuk gagal dan batas waktu', async t => {
    for (const [query, code] of [
        [async () => [[1]], 200],
        [async () => { throw new Error('SQL'); }, 503],
        [() => new Promise(() => {}), 503],
    ]) {
        const app = express();
        app.get('/health/ready', ready({ query }, 30));
        const res = await fetch(await listen(app,t) + '/health/ready');
        assert.equal(res.status, code);
        assert.equal(res.headers.get('set-cookie'), null);
        assert.deepEqual(await res.json(), { status: code === 200 ? 'ready' : 'unavailable' });
    }
});

if (process.env.CSIRT_LOCAL === '1') {
    const db = require('../src/config/db');
    const config = require('../src/config/env');
    const Store = require('../src/config/sessionStore');
    const archive = require('../scripts/archive');
    const app = require('../src/server');
    after(() => db.end());

    test('Berkas impor yang hilang, rusak, terlalu besar atau di luar uploads', async t => {
        const path = require('path');
        const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'r1-fixture-'));
        const previous = config.uploadsDir;
        config.uploadsDir = dir;
        t.after(() => {
            config.uploadsDir = previous;
            for (const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,name));
            fs.rmdirSync(dir);
        });
        const invalid = await archive.copyLegacy('uploads/../berkas.pdf',dir);
        assert.equal(invalid.error,'PATH_INVALID');
        await assert.rejects(archive.copyLegacy('uploads/hilang.pdf',dir), {code:'ENOENT'});
        fs.writeFileSync(path.join(dir,'rusak.pdf'),'bukan PDF');
        assert.equal((await archive.copyLegacy('uploads/rusak.pdf',dir)).valid,false);
        fs.writeFileSync(path.join(dir,'besar.pdf'),Buffer.concat([
            Buffer.from('%PDF-1.4\n'),Buffer.alloc(5242880),Buffer.from('%%EOF')
        ]));
        assert.equal((await archive.copyLegacy('uploads/besar.pdf',dir)).ready,false);
    });

    test('Tanggal tidak ambigu, data migrasi lengkap dan tanpa penggandaan', async () => {
        assert.equal(archive.incidentDate('[Waktu Kejadian: 2024-02-29]'), '2024-02-29');
        assert.equal(archive.incidentDate('[Waktu Kejadian: 2025-02-29]'), null);
        assert.equal(archive.incidentDate('[Waktu Kejadian: 2024-02-29] [Waktu Kejadian: 2024-02-28]'), null);
        const [rows] = await db.query(`SELECT i.id,i.status,i.review_status,i.description,i.incident_date,
            r.last_verified_at,e.admin_id,e.public_message,e.internal_note,i.admin_notes,i.admin_response
            FROM incidents i JOIN reporters r ON r.id=i.reporter_id JOIN incident_events e ON e.incident_id=i.id
            WHERE e.event_type='IMPORT'`);
        assert.ok(rows.length >= 3);
        assert.equal(new Set(rows.map(r=>r.id)).size, rows.length);
        for (const row of rows) {
            assert.equal(row.review_status,archive.statuses.get(row.status));
            assert.equal(row.admin_id,null);
            assert.equal(row.internal_note,row.admin_notes);
            assert.equal(row.public_message,row.admin_response);
            assert.equal(row.last_verified_at,null);
        }
    });

    test('Rollback transaksi dan isolasi dua sesi dengan ID identik', async () => {
        const sid = randomUUID();
        await assert.rejects(db.withTransaction(async conn => {
            await conn.execute("INSERT INTO audit_logs(actor_type,action,outcome,request_ref) VALUES ('system','TEST','ok',?)",[sid]);
            throw new Error('uji rollback');
        }), /uji rollback/);
        const [result] = await db.execute('SELECT id FROM audit_logs WHERE request_ref=?',[sid]);
        assert.equal(result.length,0);
        const [a,b] = ['admin','reporter'].map(scope => new Store(db,scope));
        const call = (store,method,...args) => promisify(store[method].bind(store))(sid,...args);
        const cookie = { expires: new Date(Date.now() + 60000) };
        try {
            await call(a,'set',{cookie,role:'a'});
            await call(b,'set',{cookie,role:'b'});
            assert.equal((await call(a,'get')).role,'a');
            await call(a,'destroy');
            assert.equal(await call(a,'get'),null);
            assert.equal((await call(b,'get')).role,'b');
            await call(b,'set',{cookie:{expires:new Date(0)}});
            assert.equal(await call(b,'get'),null);
            await b.cleanup();
        } finally {
            await call(a,'destroy');
            await call(b,'destroy');
        }
    });

    test('Cookie pelapor terpisah dari cookie petugas',async t => {
        const server = express();
        const { reporterSession, adminSession } = require('../src/middleware/session');
        server.get('/a',adminSession,(req,res)=>{req.session.demo='a';res.end();});
        server.get('/b',reporterSession,(req,res)=>{req.session.demo='b';res.end();});
        server.get('/keluar',adminSession,(req,res)=>req.session.destroy(()=>res.end()));
        server.get('/baca',reporterSession,(req,res)=>res.send(req.session.demo || ''));
        const url = await listen(server,t);
        const cookie = async path => (await fetch(url+path)).headers.get('set-cookie').split(';')[0];
        const a = await cookie('/a');
        const b = await cookie('/b');
        assert.ok(a.startsWith('csirt_admin_sid=') && b.startsWith('csirt_reporter_sid='));
        const headers = {cookie:a+'; '+b};
        await fetch(url+'/keluar',{headers});
        assert.equal(await (await fetch(url+'/baca',{headers})).text(),'b');
    });

    test('Rute lama, login, panel, sesi MySQL dan logout', async t => {
        const url = await listen(app,t);
        const get = (path,cookie='') => fetch(url+path,{redirect:'manual',headers:{cookie}});
        const post = (path,cookie,body) => fetch(url+path,{method:'POST',headers:{cookie},
            body:new URLSearchParams(body),redirect:'manual'});
        assert.equal((await get('/health/ready')).status,200);
        assert.equal((await get('/lapor')).status,200);
        assert.equal((await get('/admin')).status,302);
        assert.equal((await post('/api/incidents','',{})).status,400);
        assert.equal((await get('/api/reports?email=demo-b%40example.test')).status,401);
        const login = await get('/masuk-admin');
        const cookie = res => res.headers.get('set-cookie').split(';')[0];
        const csrf = async res => (await res.text()).match(/name="csrf_token" value="([^"]+)"/)[1];
        const password = fs.readFileSync('storage/demo/akses-lokal.txt','utf8').split('Kata sandi: ')[1];
        const auth = await post('/masuk-admin',cookie(login),{
            username:config.admin.username,password,csrf_token:await csrf(login)});
        assert.equal(auth.status,302);
        assert.ok(cookie(auth)!==cookie(login));
        const panel = await get('/admin',cookie(auth));
        assert.equal(panel.status,200);
        const [[row]] = await db.query("SELECT COUNT(*) AS n FROM app_sessions WHERE namespace='admin'");
        assert.ok(Number(row.n)>0);
        assert.equal((await post('/admin/logout',cookie(auth),{csrf_token:await csrf(panel)})).status,302);
        assert.equal((await get('/admin',cookie(auth))).status,302);
    });
}
