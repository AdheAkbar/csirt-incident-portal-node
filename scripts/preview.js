'use strict';
const { execFile } = require('child_process');
const app = require('../src/server');

if (require.main === module) {
  const port = Number(process.env.PREVIEW_PORT || 3100);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('PREVIEW_PORT harus berupa nomor port antara 1 dan 65535.');
    process.exit(1);
  }
  const server = app.listen(port, '127.0.0.1', () => {
    for (const route of ['/lapor', '/masuk-admin']) {
      const url = 'http://127.0.0.1:' + port + route;
      console.log('Pratinjau terhubung ke database .env:', url);
      if (process.platform === 'win32' && process.argv.includes('--open')) {
        execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true }, err => {
          if (err) console.warn('Buka alamat pratinjau secara manual:', url);
        });
      }
    }
  });
  server.on('error', err => {
    console.error(err.code === 'EADDRINUSE'
      ? 'Port ' + port + ' sedang dipakai. Tutup pratinjau sebelumnya atau ubah PREVIEW_PORT.'
      : 'Pratinjau gagal dijalankan: ' + err.code);
    process.exitCode = 1;
  });
}

module.exports = app;
