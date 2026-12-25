'use strict';

const crypto = require('crypto');
const config = require('../config/env');

const ALGORITHM = 'aes-256-cbc';
const IV_LENGTH = 16;

function getKey() {
    return crypto.createHash('sha256').update(config.encryptionKey, 'utf8').digest();
}

/**
 * Enkripsi ID insiden menggunakan AES-256-CBC dengan IV acak (URL-safe base64url).
 */
function encryptId(id) {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
    const encrypted = Buffer.concat([cipher.update(String(id), 'utf8'), cipher.final()]);
    return Buffer.concat([iv, encrypted]).toString('base64url');
}

/**
 * Dekripsi token ID insiden. Mengembalikan integer ID atau null jika tidak valid/rusak.
 */
function decryptId(token) {
    if (typeof token !== 'string' || token.length === 0) return null;
    try {
        const raw = Buffer.from(token, 'base64url');
        if (raw.length <= IV_LENGTH) return null;
        const iv = raw.subarray(0, IV_LENGTH);
        const encrypted = raw.subarray(IV_LENGTH);
        const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv);
        const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
        if (!/^\d+$/.test(decrypted)) return null;
        const id = parseInt(decrypted, 10);
        return Number.isSafeInteger(id) && id > 0 ? id : null;
    } catch {
        return null;
    }
}

module.exports = { encryptId, decryptId };
