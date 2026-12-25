'use strict';

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const config = require('../src/config/env');

const statuses = new Map([['Pending','PENDING'],['Approved','ACCEPTED'],['Rejected','REJECTED']]);

function importHash(row) {
    return crypto.createHash('sha256').update(JSON.stringify(['import-v1', String(row.id),
        row.reporter_email.trim().toLowerCase(), row.reporter_name, row.agency_name,
        row.incident_title, row.description, row.severity_level, row.attachment_path,
        row.certificate_path, row.admin_notes, row.admin_response, row.status])).digest('hex');
}

function incidentDate(text) {
    const match = /^\[Waktu Kejadian: (\d{4}-\d\d-\d\d)\](?!\s*\[Waktu Kejadian:)/.exec(text || '');
    if (!match || match[1] < '1000-01-01') return null;
    const date = new Date(match[1] + 'T00:00:00Z');
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0,10) === match[1] ? match[1] : null;
}

const { inside, privateRoot } = require('../src/utils/privateStorage');

async function inspectPdf(file) {
    const handle = await fs.open(file, 'r');
    try {
        const { size } = await handle.stat();
        const header = Buffer.alloc(5);
        await handle.read(header, 0, 5, 0);
        const tail = Buffer.alloc(Math.min(size, 1024));
        await handle.read(tail, 0, tail.length, size - tail.length);
        const valid = header.equals(Buffer.from('%PDF-')) && /%%EOF\s*$/.test(tail.toString('latin1'));
        return { size, valid, ready: valid && size <= 5242880 };
    } finally {
        await handle.close();
    }
}

async function copyLegacy(value, root) {
    const normalized = value.replace(/\\/g, '/').replace(/^\//, '');
    if (!/^uploads\/(?:certificates\/)?[^/:\x00-\x1f]+$/i.test(normalized)) return { error: 'PATH_INVALID' };
    const base = await fs.realpath(config.uploadsDir);
    const source = await fs.realpath(path.resolve(base, normalized.slice(8)));
    if (!inside(base, source) || !(await fs.stat(source)).isFile()) return { error: 'PATH_INVALID' };
    const key = crypto.randomUUID() + '.pdf';
    const target = path.join(root, key);
    await fs.copyFile(source, target, fs.constants.COPYFILE_EXCL);
    return { key, ...await inspectPdf(target) };
}

async function checkStored(root, key) {
    if (!key || key.includes('\\') || key.includes(':')) return null;
    const file = path.resolve(root, key);
    if (!inside(root, file)) return null;
    const real = await fs.realpath(file);
    if (!inside(root, real) || !(await fs.stat(real)).isFile()) return null;
    return inspectPdf(real);
}

module.exports = { statuses, importHash, incidentDate, privateRoot, copyLegacy, checkStored };

