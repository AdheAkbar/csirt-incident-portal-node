'use strict';

const session = require('express-session');

class MySqlSessionStore extends session.Store {
    constructor(pool, namespace) {
        super();
        if (!['admin','reporter'].includes(namespace)) throw new Error('Lingkup sesi tidak valid.');
        this.pool = pool;
        this.namespace = namespace;
        this.timer = setInterval(() => this.cleanup().catch(() => {
            console.warn('Pembersihan sesi tertunda.');
        }), 15 * 60 * 1000);
        this.timer.unref();
    }

    key(sid) {
        return this.namespace + ':' + sid;
    }

    get(sid, done) {
        this.pool.execute(
            'SELECT data FROM app_sessions WHERE session_id=? AND namespace=? AND expires_at>UTC_TIMESTAMP(3)',
            [this.key(sid), this.namespace]
        ).then(([rows]) => rows.length ? JSON.parse(rows[0].data) : null)
            .then(value => done(null, value), done);
    }

    set(sid, value, done = () => {}) {
        const expires = new Date(value.cookie.expires).toISOString().slice(0, 23).replace('T', ' ');
        this.pool.execute(
            `INSERT INTO app_sessions(session_id, namespace, expires_at, data) VALUES (?,?,?,?)
             ON DUPLICATE KEY UPDATE expires_at=VALUES(expires_at), data=VALUES(data)`,
            [this.key(sid), this.namespace, expires, JSON.stringify(value)]
        ).then(() => done(null), done);
    }

    destroy(sid, done = () => {}) {
        this.pool.execute('DELETE FROM app_sessions WHERE session_id=? AND namespace=?',
            [this.key(sid), this.namespace]).then(() => done(null), done);
    }

    cleanup() {
        return this.pool.execute(
            'DELETE FROM app_sessions WHERE expires_at<=UTC_TIMESTAMP(3) AND namespace=? LIMIT 1000',
            [this.namespace]);
    }
}

module.exports = MySqlSessionStore;
