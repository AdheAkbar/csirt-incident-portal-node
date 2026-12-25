'use strict';

module.exports = function readiness(pool, timeout = 2000) {
    return async (_req, res) => {
        let timer;
        res.set('Cache-Control', 'no-store');
        try {
            // Batasi juga waktu tunggu ketika semua koneksi pool sedang dipakai.
            await Promise.race([
                pool.query({ sql: 'SELECT 1', timeout }),
                new Promise((_, reject) => { timer = setTimeout(reject, timeout); }),
            ]);
            return res.status(200).json({ status: 'ready' });
        } catch {
            return res.status(503).json({ status: 'unavailable' });
        } finally {
            clearTimeout(timer);
        }
    };
};
