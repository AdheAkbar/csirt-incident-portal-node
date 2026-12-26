'use strict';

const config = require('../config/env');

const VERIFY_URL = 'https://www.google.com/recaptcha/api/siteverify';

/**
 * Verifikasi token Google reCAPTCHA v2 di sisi server.
 */
async function verifyRecaptcha(responseToken, remoteIp) {
    if (!config.isProduction && !config.recaptcha.siteKey) return { ok:true };
    if (!responseToken || typeof responseToken !== 'string') {
        return { ok: false, message: 'Verifikasi reCAPTCHA wajib diisi.' };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
        const params = new URLSearchParams({
            secret: config.recaptcha.secretKey,
            response: responseToken,
        });
        if (remoteIp) params.set('remoteip', remoteIp);

        const res = await fetch(VERIFY_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params.toString(),
            signal: controller.signal,
        });

        if (!res.ok) {
            return { ok: false, status: 503, message: 'Gagal menghubungi Google API.' };
        }

        const data = await res.json();
        if (!data.success) {
            return { ok: false, status: 403, message: 'Verifikasi reCAPTCHA gagal.' };
        }

        return { ok: true };
    } catch {
        return { ok: false, status: 503, message: 'Gagal menghubungi Google API (Koneksi Error).' };
    } finally {
        clearTimeout(timeout);
    }
}

module.exports = { verifyRecaptcha };
