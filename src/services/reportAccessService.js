'use strict';

const crypto = require('crypto');
const db = require('../config/db');
const config = require('../config/env');
const challenges = require('../repositories/challengeRepo');
const reporters = require('../repositories/reporterRepo');
const incidents = require('../repositories/incidentRepo');
const audit = require('../repositories/auditRepo');
const mail = require('./mailService');
const PublicError = require('./publicError');
const { normalizeEmail } = require('./incidentService');

const digest = value => crypto.createHmac('sha256',config.sessionSecrets.reporter).update(value).digest('hex');
const invalid = () => new PublicError(401,'Kode tidak valid atau sudah kedaluwarsa.');

async function limit(key,max) {
    if (await challenges.count(digest(key)) > max) {
        throw new PublicError(429,'Terlalu banyak permintaan. Coba lagi dalam 15 menit.');
    }
}

exports.request = async (address,ip) => {
    const email = normalizeEmail(address);
    await limit('request-ip:'+ip,15);
    await limit('request-email:'+email,3);
    const ref = crypto.randomBytes(32).toString('hex');
    const code = crypto.randomInt(1000000).toString().padStart(6,'0');
    const registered = await db.withTransaction(async conn => {
        const owner = await reporters.find(conn,email);
        if (!owner) return false;
        await challenges.issue(conn,owner.id,ref,digest('otp:'+ref+':'+code));
        return true;
    });
    if (registered) setImmediate(() => mail.send(email,code).catch(() => {
        console.error('Pengiriman kode verifikasi gagal.');
    }));
    return {challenge_ref:ref,message:'Jika alamat ini memiliki laporan, kode akan dikirim ke email tersebut.'};
};

exports.verify = async (ref,code,ip) => {
    await limit('verify-ip:'+ip,30);
    if (typeof ref !== 'string' || !/^[a-f0-9]{64}$/.test(ref)) throw invalid();
    const id = await challenges.owner(ref);
    if (!id) throw invalid();
    await limit('verify-owner:'+id,10);
    const ok = await db.withTransaction(async conn => {
        const row = await challenges.lock(conn,ref,id);
        if (!row) return false;
        const valid = typeof code === 'string' && /^\d{6}$/.test(code);
        const supplied = digest('otp:'+ref+':'+(valid ? code : 'invalid'));
        if (!crypto.timingSafeEqual(Buffer.from(row.code_digest,'hex'),Buffer.from(supplied,'hex'))) {
            await challenges.fail(conn,row.id);
            return false;
        }
        if (!(await challenges.consume(conn,row.id))) return false;
        await reporters.verify(conn,id);
        await audit.record(conn,'OTP_VERIFIED');
        return true;
    });
    if (!ok) throw invalid();
    return id;
};

exports.list = async (id,query) => {
    const {cursor=null,limit='25'} = query;
    if (Object.hasOwn(query,'email') || (cursor !== null && (typeof cursor !== 'string' || !/^LMP-[0-9A-Z]{4,28}$/.test(cursor))) ||
        typeof limit !== 'string' || !/^(?:[1-9]\d?|100)$/.test(limit)) throw new PublicError(400,'Parameter riwayat tidak valid.');
    const items = await incidents.list(id,cursor,Number(limit));
    // Pertahankan bentuk respons awal untuk klien tanpa permintaan tahap teknis.
    if (query.include_stage !== '1') for (const item of items) delete item.handling_status;
    const more = items.length > Number(limit);
    if (more) items.pop();
    return {items,next_cursor:more ? items.at(-1).ticket_ref : null};
};

exports.detail = async (id,ticket) => {
    const row = await incidents.detail(id,ticket);
    if (!row) throw new PublicError(404,'Laporan tidak ditemukan.');
    return row;
};

exports.addNote = async (owner,ticket,text) => {
    if (typeof text !== 'string' || !text.trim() || text.length>3000) {
        throw new PublicError(400,'Tulis catatan sepanjang 1 hingga 3.000 karakter.');
    }
    await db.withTransaction(async conn=>{
        const [[row]] = await conn.execute(
            'SELECT id FROM incidents WHERE reporter_id=? AND ticket_ref=? FOR UPDATE',[owner,ticket]);
        if (!row) throw new PublicError(404,'Laporan tidak ditemukan.');
        await conn.execute("INSERT INTO incident_events (incident_id,event_type,public_message,created_at) VALUES (?,'FOLLOW_UP',?,UTC_TIMESTAMP())",[row.id,text.trim()]);
        await audit.record(conn,'FOLLOW_UP',row.id);
    });
};

exports.certificate = async (owner,id) => {
    if (!/^\d{1,20}$/.test(id)) throw new PublicError(404,'Surat tidak tersedia.');
    const [[row]] = await db.execute(`SELECT c.storage_key FROM certificates c
        JOIN incidents i ON i.id=c.incident_id AND c.approval_version=i.approval_version
        WHERE c.id=? AND i.reporter_id=? AND c.state='ISSUED'
        AND c.revoked_at IS NULL AND i.review_status='ACCEPTED'`,[id,owner]);
    return require('../utils/privateStorage').filePath(row?.storage_key);
};
