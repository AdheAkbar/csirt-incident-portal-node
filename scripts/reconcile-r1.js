'use strict';

const db = require('../src/config/db');
const { statuses, importHash, checkStored, privateRoot } = require('./archive');

require('./cli')(async () => {
    const root = await privateRoot(false);
    let anomalies = 0;
    const issue = (id, type) => {
        anomalies++;
        console.error('Selisih', id, type);
    };
    const [[totals]] = await db.query('SELECT COUNT(*) AS lama, COUNT(review_status) AS baru FROM incidents');
    console.log('Total:', totals);
    if (totals.lama !== totals.baru) issue('-', 'TOTAL');
    for (const [old, current] of statuses) {
        const [[counts]] = await db.execute(`SELECT COUNT(CASE WHEN status=? THEN 1 END) AS lama,
            COUNT(CASE WHEN review_status=? THEN 1 END) AS baru FROM incidents`, [old,current]);
        console.log(current, counts);
        if (counts.lama !== counts.baru) issue('-', current);
    }
    const [rows] = await db.query(`SELECT i.*,r.email_normalized,
        EXISTS(SELECT 1 FROM attachments a WHERE a.incident_id=i.id) AS has_attachment,
        EXISTS(SELECT 1 FROM certificates c WHERE c.incident_id=i.id) AS has_cert,
        (SELECT COUNT(*) FROM incident_events e WHERE e.incident_id=i.id AND event_type='IMPORT') AS imports
        FROM incidents i LEFT JOIN reporters r ON r.id=i.reporter_id`);
    for (const row of rows) {
        if (!statuses.has(row.status) || statuses.get(row.status) !== row.review_status) issue(row.id, 'STATUS');
        if (!row.reporter_id || row.email_normalized !== row.reporter_email?.trim().toLowerCase()) issue(row.id,'REPORTER');
        for (const key of ['ticket_ref','submission_key','submission_payload_hash']) {
            if (!row[key]?.trim()) issue(row.id, key);
        }
        if (row.submission_key?.startsWith('import:') && Number(row.imports) !== 1) issue(row.id,'IMPORT');
        if (row.submission_key?.startsWith('import:') && row.reporter_email &&
            row.submission_payload_hash !== importHash(row)) issue(row.id,'LEGACY_CHANGED');
        if (row.attachment_path && !row.has_attachment) issue(row.id,'ATTACHMENT_MISSING');
        if (row.certificate_path && !row.has_cert) issue(row.id,'CERTIFICATE_MISSING');
    }
    const [files] = await db.query(`SELECT incident_id,storage_key,inspection_status AS state,size_bytes
        FROM attachments WHERE removed_at IS NULL AND inspection_status<>'REMOVED'
        UNION ALL SELECT c.incident_id,c.storage_key,
        CASE WHEN c.state='ISSUED' AND (i.review_status<>'ACCEPTED' OR c.approval_version<>i.approval_version
             OR c.revoked_at IS NOT NULL) THEN 'INVALID' ELSE c.state END, NULL
        FROM certificates c JOIN incidents i ON i.id=c.incident_id WHERE c.state<>'REVOKED'`);
    for (const file of files) {
        if (!['ISSUED','READY'].includes(file.state)) issue(file.incident_id,file.state);
        const info = await checkStored(root,file.storage_key).catch(() => null);
        if (!info?.valid || (file.size_bytes != null && (info.size > 5242880 || info.size !== Number(file.size_bytes)))) {
            issue(file.incident_id, 'PRIVATE_FILE');
        }
    }
    console.log('Jumlah selisih:', anomalies);
    if (anomalies) process.exitCode = 1;
});
