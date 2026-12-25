'use strict';

exports.record = (conn, action, id = null) => conn.execute(
    `INSERT INTO audit_logs(incident_id,actor_type,action,outcome,created_at)
     VALUES (?,'reporter',?,'SUCCESS',UTC_TIMESTAMP())`, [id,action]);
