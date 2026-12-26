'use strict';

const db = require('../config/db');

exports.previous = async key => {
    const [[row]] = await db.execute('SELECT ticket_ref,submission_payload_hash FROM incidents WHERE submission_key=?',[key]);
    return row;
};

exports.insert = async (conn, data, owner, ticket, hash, evidence) => {
    const [r] = await conn.execute(`INSERT INTO incidents
        (reporter_name,reporter_email,agency_name,incident_title,incident_date,description,severity_level,
        submission_key,submission_payload_hash,ticket_ref,reporter_id,category,asset,status,review_status,approval_version,row_version,reported_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'Pending','PENDING',0,1,NOW())`,
        [data.reporter_name,data.reporter_email,data.agency_name,data.incident_title,data.incident_date,
            data.description,data.severity_level,data.submission_key,hash,ticket,owner,data.category,data.asset]);
    if (evidence) await conn.execute(`INSERT INTO attachments
        (incident_id,storage_key,size_bytes,inspection_status) VALUES (?,?,?,'READY')`, [r.insertId,evidence.key,evidence.size]);
    await conn.execute(`INSERT INTO incident_events (incident_id,event_type,to_state,created_at)
        VALUES (?,'SUBMITTED','PENDING',UTC_TIMESTAMP())`, [r.insertId]);
    return r.insertId;
};

exports.list = async (owner, cursor, limit) => {
    const [rows] = await db.execute(`SELECT ticket_ref,incident_title,reported_at,severity_level,review_status,handling_status
        FROM incidents WHERE reporter_id=? AND ticket_ref IS NOT NULL
        AND (? IS NULL OR (reported_at,id)<(SELECT reported_at,id FROM incidents WHERE ticket_ref=? AND reporter_id=?))
        ORDER BY reported_at DESC,id DESC LIMIT ?`, [owner,cursor,cursor,owner,limit+1]);
    return rows;
};

exports.detail = async (owner, ticket) => {
    const [[row]] = await db.execute(`SELECT i.ticket_ref,i.incident_title,i.reported_at,i.severity_level,i.review_status,
        i.handling_status,i.description,i.agency_name,i.asset,i.category,i.admin_response,DATE_FORMAT(i.incident_date,'%Y-%m-%d') AS incident_date,
        c.state AS certificate_status,
        CASE WHEN i.review_status='ACCEPTED' AND c.state='ISSUED' AND c.revoked_at IS NULL
        AND c.storage_key IS NOT NULL THEN CONCAT('/api/documents/certificate/',c.id) END AS download_url
        FROM incidents i LEFT JOIN certificates c ON c.incident_id=i.id AND c.approval_version=i.approval_version
        WHERE i.ticket_ref=? AND i.reporter_id=?`, [ticket,owner]);
    if (!row) return null;
    const [events] = await db.execute(`SELECT e.public_message,
        CASE e.event_type WHEN 'SUBMITTED' THEN 'Laporan masuk' WHEN 'RESOLVED' THEN 'Penanganan selesai'
        WHEN 'IMPORT' THEN 'Riwayat laporan' WHEN 'FOLLOW_UP' THEN 'Catatan pelapor' ELSE 'Tanggapan petugas' END AS label,
        DATE_FORMAT(e.created_at,'%Y-%m-%dT%H:%i:%sZ') AS created_at
        FROM incident_events e JOIN incidents i ON e.incident_id=i.id
        WHERE i.ticket_ref=? AND i.reporter_id=? AND (e.event_type='SUBMITTED' OR NULLIF(TRIM(e.public_message),'') IS NOT NULL)
        ORDER BY e.created_at,e.id`, [ticket,owner]);
    if (!row.download_url) delete row.download_url;
    return { ...row, events };
};
