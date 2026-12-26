'use strict';

const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { PDFDocument } = require('pdf-lib');
const db = require('../config/db');
const { privateRoot } = require('../utils/privateStorage');
const captcha = require('../utils/recaptcha');
const incidents = require('../repositories/incidentRepo');
const reporters = require('../repositories/reporterRepo');
const audit = require('../repositories/auditRepo');
const PublicError = require('./publicError');

const fields = ['reporter_name','reporter_email','agency_name','incident_title','incident_date','description','severity_level'];
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function normalizeEmail(raw) {
    const email = typeof raw === 'string' ? raw.trim().normalize('NFC').toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@<>,;:"]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)) {
        throw new PublicError(400,'Alamat email tidak valid.');
    }
    return email;
}

function validate(body) {
    if (body.honeypot_field || typeof body.submission_key !== 'string' ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(body.submission_key)) throw new PublicError(400,'Permintaan tidak valid.');
    const data = { submission_key: body.submission_key };
    for (const key of fields) {
        if (typeof body[key] !== 'string' || !body[key].trim()) throw new PublicError(400,'Lengkapi semua kolom wajib.');
        data[key] = body[key].normalize('NFC').replace(/\r\n?/g,'\n').trim();
    }
    data.reporter_email = normalizeEmail(data.reporter_email);
    for (const [key,max] of [['asset',255],['category',80]]) {
        const value = body[key] ?? '';
        if (typeof value !== 'string' || value.length > max) throw new PublicError(400,'Periksa aset dan jenis insiden.');
        data[key] = value.trim() || null;
    }
    if (data.reporter_name.length > 150 || data.agency_name.length > 200 || data.incident_title.length > 255 ||
        Buffer.byteLength(data.description) > 65535) throw new PublicError(400,'Isi laporan melebihi batas panjang.');
    if (!['Critical','High','Medium','Low'].includes(data.severity_level)) throw new PublicError(400,'Keparahan tidak valid.');
    const day = data.incident_date;
    const utc = Date.parse(day + 'T00:00:00Z');
    const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date());
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || day < '1000-01-01' || day > today ||
        !Number.isFinite(utc) || new Date(utc).toISOString().slice(0,10) !== day) {
        throw new PublicError(400,'Pilih tanggal kejadian yang valid hingga hari ini (WIB).');
    }
    return data;
}

async function inspect(file) {
    if (file.size > 5242880) throw new PublicError(413,'Ukuran PDF maksimal 5 MB.');
    const invalid = new PublicError(400,'Berkas harus berupa PDF yang valid dan dapat dibaca.');
    if (path.extname(file.originalname).toLowerCase() !== '.pdf' || file.mimetype !== 'application/pdf' ||
        !file.buffer.subarray(0,5).equals(Buffer.from('%PDF-')) ||
        !/%%EOF\s*$/.test(file.buffer.subarray(-1024).toString('latin1'))) throw invalid;
    try {
        const pdf = await PDFDocument.load(file.buffer,{ updateMetadata:false, throwOnInvalidObject:true });
        if (!pdf.getPageCount()) throw invalid;
    } catch { throw invalid; }
}

function replay(row, hash) {
    if (row.submission_payload_hash !== hash) {
        throw new PublicError(409,'Isi kiriman berubah. Periksa kiriman sebelumnya sebelum membuat laporan baru.');
    }
    return { status:200, ticket_ref:row.ticket_ref };
}

async function submit(body, file, ip) {
    const data = validate(body);
    if (file && file.size > 5242880) throw new PublicError(413,'Ukuran PDF maksimal 5 MB.');
    const check = await captcha.verifyRecaptcha(body['g-recaptcha-response'],ip);
    if (!check.ok) throw new PublicError(check.status || 400,check.message);
    const extra = data.category || data.asset ? [data.category,data.asset] : [];
    const hash = sha(JSON.stringify([...fields.map(key => data[key]), ...extra, file ? sha(file.buffer) : null]));
    const previous = await incidents.previous(data.submission_key);
    if (previous) return replay(previous,hash);
    if (file) await inspect(file);

    for (let attempt=0; attempt<5; attempt++) {
        const ticket = 'LMP-' + crypto.randomInt(36 ** 4).toString(36).toUpperCase().padStart(4,'0');
        const evidence = file && { key:crypto.randomUUID()+'.pdf', size:file.size };
        let written;
        try {
            await db.withTransaction(async conn => {
                const owner = await reporters.upsert(conn,data.reporter_email);
                const id = await incidents.insert(conn,data,owner.id,ticket,hash,evidence);
                await audit.record(conn,'SUBMITTED',id);
                // Tulis setelah seluruh INSERT berhasil, sebelum komit.
                if (file) {
                    const target = path.join(await privateRoot(),evidence.key);
                    const handle = await fs.open(target,'wx',0o600);
                    written = target;
                    try { await handle.writeFile(file.buffer); } finally { await handle.close(); }
                }
            });
            return { status:201, ticket_ref:ticket };
        } catch (err) {
            if (written) await fs.unlink(written);
            if (err.code !== 'ER_DUP_ENTRY') throw err;
            const winner = await incidents.previous(data.submission_key);
            if (winner) return replay(winner,hash);
        }
    }
    throw new PublicError(503,'Nomor tiket belum tersedia. Silakan coba lagi.');
}

module.exports = { submit, normalizeEmail };
