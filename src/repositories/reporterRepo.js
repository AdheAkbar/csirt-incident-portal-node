'use strict';

exports.find = async (conn, email) => {
    const [[row]] = await conn.execute('SELECT id FROM reporters WHERE email_normalized=? FOR UPDATE', [email]);
    return row;
};

exports.upsert = async (conn, email) => {
    await conn.execute('INSERT INTO reporters(email_normalized) VALUES (?) ON DUPLICATE KEY UPDATE id=id', [email]);
    return exports.find(conn, email);
};

exports.verify = (conn, id) => conn.execute('UPDATE reporters SET last_verified_at=UTC_TIMESTAMP() WHERE id=?', [id]);
