'use strict';

const db = require('../src/config/db');
const { statuses, importHash, incidentDate, privateRoot, copyLegacy } = require('./archive');

let exceptions = 0;
function report(id, code) {
    exceptions++;
    console.warn('Pengecualian', id, code);
}

async function copy(row, field, root) {
    let result;
    try {
        result = await copyLegacy(row[field], root);
    } catch (err) {
        if (!['ENOENT','EACCES','ENOTDIR','EPERM','ELOOP'].includes(err.code)) throw err;
        result = { error: err.code };
    }
    if (!result.valid) report(row.id, field + ':' + (result.error || 'PDF_INVALID'));
    return result;
}

async function importRow(conn, id, root) {
    const [[row]] = await conn.execute('SELECT * FROM incidents WHERE id=? FOR UPDATE', [id]);
    if (!row || (row.submission_key && row.submission_key !== 'import:' + id)) return;
    const status = statuses.get(row.status);
    if (!status) return report(id, 'STATUS_INVALID');
    const email = String(row.reporter_email || '').trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return report(id, 'EMAIL_INVALID');
    const date = incidentDate(row.description);
    if (!date) report(id, 'DATE_UNKNOWN');
    const [events] = await conn.execute("SELECT id FROM incident_events WHERE incident_id=? AND event_type='IMPORT'", [id]);
    const hash = importHash(row);
    if (!events.length) {
        await conn.execute('INSERT INTO reporters(email_normalized) VALUES (?) ON DUPLICATE KEY UPDATE id=id', [email]);
        const [[owner]] = await conn.execute('SELECT id FROM reporters WHERE email_normalized=?', [email]);
        const ticket = 'LMP-' + BigInt(id).toString(36).toUpperCase().padStart(4,'0');
        await conn.execute(`UPDATE incidents SET ticket_ref=COALESCE(ticket_ref,?),
            submission_key=?,submission_payload_hash=?,reporter_id=?,incident_date=?,review_status=?,
            handling_status=?,approval_version=?,reported_at=reported_at WHERE id=?`,
            [ticket,'import:' + id,hash,owner.id,date,status,status === 'ACCEPTED' ? 'UNASSIGNED' : null,
                status === 'ACCEPTED' ? 1 : 0,id]);
        await conn.execute(`INSERT INTO incident_events
            (incident_id, admin_id, event_type, to_state, internal_note, public_message, created_at)
            VALUES (?,NULL,'IMPORT',?,?,?,UTC_TIMESTAMP())`, [id,status,row.admin_notes,row.admin_response]);
    } else if (row.review_status !== status || row.submission_payload_hash !== hash) {
        return report(id, 'LEGACY_CHANGED');
    }

    if (row.attachment_path) {
        const [existing] = await conn.execute('SELECT id FROM attachments WHERE incident_id=? LIMIT 1', [id]);
        if (!existing.length) {
            const file = await copy(row, 'attachment_path', root);
            if (file.size > 5242880) report(id, 'PDF_OVERSIZE');
            if (file.key) await conn.execute(`INSERT INTO attachments
                (incident_id,storage_key,size_bytes,inspection_status) VALUES (?,?,?,?)`,
                [id,file.key,file.size,file.ready ? 'READY' : 'BLOCKED']);
        }
    }
    if (row.certificate_path) {
        const [existing] = await conn.execute('SELECT id FROM certificates WHERE incident_id=? LIMIT 1', [id]);
        if (!existing.length) {
            const file = await copy(row, 'certificate_path', root);
            const accepted = status === 'ACCEPTED';
            if (!accepted) report(id, 'CERT_NOT_ACCEPTED');
            if (file.key) await conn.execute(`INSERT INTO certificates
                (incident_id,approval_version,state,storage_key,failure_code) VALUES (?,?,?,?,?)`,
                [id,accepted ? 1 : 0,!accepted ? 'REVOKED' : file.valid ? 'ISSUED' : 'FAILED',
                    file.key,file.valid ? null : 'PDF_INVALID']);
        }
    }
}

require('./cli')(async () => {
    const root = await privateRoot();
    let cursor = null;
    let count = 0;
    while (true) {
        const [batch] = await db.query('SELECT id FROM incidents ' +
            (cursor === null ? '' : 'WHERE id>? ') + 'ORDER BY id LIMIT 100', cursor === null ? [] : [cursor]);
        if (!batch.length) break;
        for (const { id } of batch) {
            await db.withTransaction(conn => importRow(conn, id, root));
            cursor = id;
            count++;
        }
    }
    console.log('Laporan diperiksa:', count, 'Pengecualian:', exceptions);
});
