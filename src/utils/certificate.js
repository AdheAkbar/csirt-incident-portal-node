'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const PDFDocument = require('pdfkit');
const { pipeline } = require('node:stream/promises');
const { privateRoot } = require('./privateStorage');
const config = require('../config/env');

async function generateCertificatePdf(incident,response){
    const key=crypto.randomUUID()+'.pdf';
    const file=path.join(await privateRoot(),key);
    const doc=new PDFDocument({size:'A4',margin:60,info:{Title:'Surat Keterangan Penanganan Insiden',Author:'CSIRT Provinsi Lampung'}});
    const writing=pipeline(doc,fs.createWriteStream(file,{flags:'wx',mode:0o600}));
    try{
        doc.font('Helvetica-Bold').fillColor('#135397').fontSize(18).text('CSIRT Provinsi Lampung');
        doc.font('Helvetica').fillColor('#333333').fontSize(10).text('Dinas Komunikasi, Informatika dan Statistik Provinsi Lampung');
        doc.moveDown(2).fontSize(17).font('Helvetica-Bold').text('Surat Keterangan Penanganan Insiden');
        doc.moveDown().font('Courier').fontSize(13).text(incident.ticket_ref);
        doc.font('Helvetica').fontSize(11).moveDown();
        for(const [label,value] of [
            ['Instansi pelapor',incident.agency_name],['Insiden',incident.incident_title],
            ['Tanggal laporan',new Date(incident.reported_at).toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta'})],
            ['Status penanganan','Selesai'],['Tanggapan CSIRT',response||'Penanganan telah selesai.']
        ]){
            doc.font('Helvetica-Bold').text(label).font('Helvetica').text(value,{lineGap:3}).moveDown();
        }
        doc.text('Bandar Lampung, '+new Date().toLocaleDateString('id-ID',{dateStyle:'long',timeZone:'Asia/Jakarta'}));
        doc.text('Bidang Persandian dan Keamanan Informasi');
        doc.moveDown().fontSize(10).text('csirt@lampungprov.go.id   (0721) 481107');
        if(!config.isProduction)doc.moveDown().text('Simulasi lokal. Dokumen ini tidak berlaku sebagai surat resmi.');
        doc.end();
        await writing;
        return {key,file};
    }catch(err){
        doc.destroy();await writing.catch(()=>{});
        if(err.code!=='EEXIST')await fs.promises.unlink(file).catch(()=>{});
        throw err;
    }
}
module.exports={generateCertificatePdf};
