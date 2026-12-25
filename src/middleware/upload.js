'use strict';

const fs = require('fs');
const path = require('path');

const multer = require('multer');
const config = require('../config/env');

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB


const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_FILE_SIZE + 1,
        fields: 14,
        fieldSize: 65536,
        files: 1,
    },
    fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (ext !== '.pdf' || file.mimetype !== 'application/pdf') {
            return cb(new Error('Format file tidak valid! Hanya file PDF asli yang diizinkan.'));
        }
        cb(null, true);
    },
});

/**
 * Hapus file di dalam uploads/ secara aman (mencegah path traversal).
 */
async function deleteUploadedFile(relativePath) {
    if (!relativePath || typeof relativePath !== 'string') return;
    const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalized.startsWith('uploads/')) return;

    const resolvedUploads = path.resolve(config.uploadsDir) + path.sep;
    const target = path.resolve(config.rootDir, normalized);
    if (!target.startsWith(resolvedUploads)) return;

    try {
        await fs.promises.unlink(target);
    } catch (err) {
        if (err && err.code !== 'ENOENT') {
            console.error('Gagal menghapus file:', err.message);
        }
    }
}

module.exports = { upload, deleteUploadedFile };

