'use strict';
const fs = require('fs/promises');
const path = require('path');
const config = require('../config/env');

function inside(root, file) {
    const rel = path.relative(root, file);
    return rel && !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep);
}

async function privateRoot(create = true) {
    if (create) await fs.mkdir(config.privateStorageDir, { recursive: true, mode: 0o700 });
    const root = await fs.realpath(config.privateStorageDir);
    for (const dir of [config.publicDir, config.uploadsDir]) {
        const real = await fs.realpath(dir).catch(err => {
            if (err.code === 'ENOENT') return dir;
            throw err;
        });
        if (root === real || inside(real, root)) throw new Error('Lokasi privat tidak aman.');
    }
    return root;
}

module.exports = { inside, privateRoot };
