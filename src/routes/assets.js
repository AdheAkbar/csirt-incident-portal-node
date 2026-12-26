'use strict';

const path = require('path');
const router = require('express').Router();

// Hanya berkas yang digunakan halaman, tanpa membuka seluruh node_modules.
const chart = path.join(path.dirname(require.resolve('chart.js')), 'chart.umd.js');
router.get('/js/chart.umd.js', (_req, res) => res.sendFile(chart));
for (const font of ['plus-jakarta-sans', 'jetbrains-mono']) {
    router.get('/fonts/' + font + '.woff2', (_req, res) => {
        res.sendFile(require.resolve('@fontsource-variable/' + font + '/files/' + font + '-latin-wght-normal.woff2'));
    });
}

module.exports = router;
