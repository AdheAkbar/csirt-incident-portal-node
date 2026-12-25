'use strict';

const db = require('../config/db');

exports.count = async key => db.withTransaction(async conn => {
    await conn.execute(`INSERT INTO otp_limits(bucket_key,attempts,window_end)
        VALUES (?,1,UTC_TIMESTAMP()+INTERVAL 15 MINUTE)
        ON DUPLICATE KEY UPDATE attempts=IF(window_end<=UTC_TIMESTAMP(),1,attempts+1),
        window_end=IF(window_end<=UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 15 MINUTE,window_end)`, [key]);
    const [[row]] = await conn.execute('SELECT attempts FROM otp_limits WHERE bucket_key=?', [key]);
    await conn.execute('DELETE FROM otp_limits WHERE window_end<=UTC_TIMESTAMP() LIMIT 20');
    return row.attempts;
});

exports.issue = async (conn, id, ref, digest) => {
    await conn.execute('UPDATE email_challenges SET consumed_at=UTC_TIMESTAMP() WHERE reporter_id=? AND consumed_at IS NULL',[id]);
    await conn.execute(`INSERT INTO email_challenges(reporter_id,challenge_ref,code_digest,created_at,expires_at)
        VALUES (?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 10 MINUTE)`, [id, ref, digest]);
};

exports.owner = async ref => {
    const [[row]] = await db.execute(`SELECT reporter_id FROM email_challenges WHERE challenge_ref=?`, [ref]);
    return row?.reporter_id;
};

exports.lock = async (conn, ref, id) => {
    // Verifikasi dan penerbitan ulang memakai urutan kunci yang sama.
    await conn.execute('SELECT id FROM reporters WHERE id=? FOR UPDATE', [id]);
    const [[row]] = await conn.execute(`SELECT id,code_digest FROM email_challenges WHERE challenge_ref=?
        AND reporter_id=? AND consumed_at IS NULL AND attempts<5 AND expires_at>UTC_TIMESTAMP() FOR UPDATE`, [ref,id]);
    return row;
};

exports.fail = (conn,id) => conn.execute('UPDATE email_challenges SET attempts=attempts+1 WHERE id=?', [id]);

exports.consume = async (conn,id) => {
    const [r] = await conn.execute(`UPDATE email_challenges SET consumed_at=UTC_TIMESTAMP()
        WHERE id=? AND consumed_at IS NULL AND expires_at>UTC_TIMESTAMP() AND attempts<5`, [id]);
    return r.affectedRows === 1;
};
