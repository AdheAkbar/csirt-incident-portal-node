'use strict';

const mysql = require('mysql2/promise');
const config = require('./env');

const pool = mysql.createPool({
    socketPath: config.db.socketPath,
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    charset: 'utf8mb4',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    dateStrings: false,
    supportBigNumbers: true,
    bigNumberStrings: true,
});

pool.withTransaction = async function withTransaction(callback) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const result = await callback(connection);
        await connection.commit();
        return result;
    } catch (err) {
        try {
            await connection.rollback();
        } catch {
            connection.destroy();
        }
        throw err;
    } finally {
        connection.release();
    }
};

module.exports = pool;
