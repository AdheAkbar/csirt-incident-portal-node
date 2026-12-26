'use strict';

const config = require('../config/env');
const nodemailer = require('nodemailer');

const { host,port,user,pass,from } = config.smtp;
const mock = config.mailMode === 'mock' && !config.isProduction;
if (!mock && (config.mailMode !== 'smtp' || !host || !from || !user || !pass || !Number.isInteger(port))) {
    throw new Error('Lengkapi konfigurasi SMTP. Mode simulasi dilarang di produksi.');
}
const transport = mock ? null : nodemailer.createTransport({
    host,port,secure:port===465,requireTLS:true,auth:{user,pass},logger:false,debug:false,
});

exports.send = async (email,code) => {
    if (mock) {
        const fs = require('node:fs/promises');
        const path = require('node:path');
        const dir = path.join(config.rootDir,'storage','mail');
        await fs.mkdir(dir,{recursive:true,mode:0o700});
        const file = path.join(dir,require('node:crypto').randomUUID()+'.txt');
        await fs.writeFile(file,'Simulasi lokal untuk '+email+'\nKode verifikasi: '+code+'\nBerlaku 10 menit.',{mode:0o600,flag:'wx'});
        setTimeout(()=>fs.unlink(file).catch(()=>{}),600000).unref();
        return;
    }
    await transport.sendMail({from,to:{address:email,name:''},subject:'Kode verifikasi CSIRT Lampung',
        text:'Kode verifikasi Anda ' + code + ' berlaku 10 menit. Jangan bagikan kode ini.'});
};
