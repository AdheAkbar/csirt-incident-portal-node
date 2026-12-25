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
        console.info('Kode verifikasi simulasi lokal:',code);
        return;
    }
    await transport.sendMail({from,to:{address:email,name:''},subject:'Kode verifikasi CSIRT Lampung',
        text:'Kode verifikasi Anda ' + code + ' berlaku 10 menit. Jangan bagikan kode ini.'});
};
