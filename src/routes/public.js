'use strict';

const express = require('express');
const path = require('path');
const { randomBytes } = require('crypto');
const config = require('../config/env');
const { ensureCsrfToken, requireCsrf } = require('../middleware/auth');
const { submitLimiter, reportLookupLimiter } = require('../middleware/rateLimit');
const { upload } = require('../middleware/upload');
const incidents = require('../services/incidentService');
const access = require('../services/reportAccessService');
const PublicError = require('../services/publicError');

const router = express.Router();
const route = handler => (req,res,next) => Promise.resolve(handler(req,res)).catch(next);
router.get(['/','/lapor'], (_req,res) => res.sendFile(path.join(config.publicDir,'index.html')));

router.post('/api/incidents',submitLimiter,(req,res,next) => {
    if (req.get('sec-fetch-site') === 'cross-site') {
        return res.status(403).json({message:'Kirim laporan melalui halaman portal.'});
    }
    upload.single('incident_file')(req,res,err => {
        if (!err) return next();
        const large = err.code === 'LIMIT_FILE_SIZE';
        next(new PublicError(large ? 413 : 400,large ? 'Ukuran PDF maksimal 5 MB.' : 'Periksa isian dan lampirkan paling banyak satu PDF.'));
    });
},route(async (req,res) => {
    const result = await incidents.submit(req.body || {}, req.file, req.ip);
    res.status(result.status).json({ ticket_ref:result.ticket_ref, message:'Laporan diterima sistem' });
}));

router.get('/api/portal',ensureCsrfToken,(req,res) => {
    res.json({csrf_token:req.session.csrfToken,site_key:config.recaptcha.siteKey,mail_simulation:config.mailMode==='mock',
        local:!config.isProduction, authenticated:!!req.session.reporterId,
        remaining_ms:req.session.reporterId ? req.session.cookie.maxAge : 0});
});

router.post('/api/report-access/request',requireCsrf,route(async (req,res) => {
    res.status(202).json(await access.request(req.body.email,req.ip));
}));

router.post('/api/report-access/verify',requireCsrf,route(async (req,res) => {
    const owner = await access.verify(req.body.challenge_ref,req.body.code,req.ip);
    await new Promise((resolve,reject) => req.session.regenerate(err => err ? reject(err) : resolve()));
    req.session.reporterId = owner;
    req.session.csrfToken = randomBytes(32).toString('hex');
    await new Promise((resolve,reject) => req.session.save(err => err ? reject(err) : resolve()));
    res.json({csrf_token:req.session.csrfToken,remaining_ms:req.session.cookie.maxAge});
}));

router.post('/api/report-access/logout',requireCsrf,route(async (req,res) => {
    await new Promise((resolve,reject) => req.session.destroy(err => err ? reject(err) : resolve()));
    res.clearCookie('csirt_reporter_sid').status(204).end();
}));

router.use('/api/reports',(req,res,next) => {
    if (!req.session.reporterId) return res.status(401).json({message:'Verifikasi email terlebih dahulu.'});
    next();
}, reportLookupLimiter);

router.get('/api/reports',route(async (req,res) => {
    res.json(await access.list(req.session.reporterId,req.query));
}));
router.get('/api/reports/:ticket',route(async (req,res) => {
    res.json(await access.detail(req.session.reporterId,req.params.ticket));
}));
router.post('/api/reports/:ticket/notes',requireCsrf,route(async (req,res) => {
    await access.addNote(req.session.reporterId,req.params.ticket,req.body.note);
    res.status(201).json({message:'Catatan disimpan.'});
}));
router.get('/api/documents/certificate/:id',reportLookupLimiter,route(async (req,res) => {
    if (!req.session.reporterId) throw new PublicError(401,'Verifikasi email terlebih dahulu.');
    const file = await access.certificate(req.session.reporterId,req.params.id);
    res.download(file,'surat-penanganan.pdf',{cacheControl:false});
}));

router.use((err,req,res,next) => {
    if (!(err instanceof PublicError)) return next(err);
    if (err.status === 429) res.set('Retry-After','900');
    res.status(err.status).json({message:err.message});
});
module.exports = router;
