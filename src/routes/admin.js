'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const config = require('../config/env');
const { encryptId, decryptId } = require('../utils/crypto');
const { deleteUploadedFile } = require('../middleware/upload');
const { loginLimiter } = require('../middleware/rateLimit');
const {
    ensureCsrfToken,
    requireCsrf,
    requireAdmin,
    getLockoutState,
    recordFailedLogin,
    clearLoginAttempts,
} = require('../middleware/auth');

const router = express.Router();

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function renderLogin(res, csrfToken, loginError = '') {
    return res.render('admin', {
        isLoggedIn: false,
        csrfToken,
        loginError,
        page: 'login',
    });
}

// Semua route admin menyiapkan CSRF token
router.use((_req,res,next)=>{res.set('Cache-Control','private, no-store'); next();});
router.use(require('../middleware/session').adminSession, ensureCsrfToken);

// Alias URL login ramah
router.get('/masuk-admin', (req, res) => {
    if (req.session.adminLoggedIn === true) {
        return res.redirect('/admin');
    }
    const lockout = getLockoutState(req);
    const loginError = lockout.locked
        ? `Akses terkunci. Tunggu ${lockout.minutesLeft} menit lagi.`
        : '';
    return renderLogin(res, res.locals.csrfToken, loginError);
});

// Proses login admin (CSRF + IP Rate Limit + Lockout 3x/5mnt + delay 1s + bcrypt + regenerate session)
router.post('/masuk-admin', loginLimiter, requireCsrf, async (req, res) => {
    const lockout = getLockoutState(req);
    if (lockout.locked) {
        return renderLogin(res, res.locals.csrfToken, `Akses terkunci. Tunggu ${lockout.minutesLeft} menit lagi.`);
    }

    await sleep(1000);

    const username = String((req.body && req.body.username) || '');
    const password = String((req.body && req.body.password) || '');

    const userMatch = username === config.admin.username;
    let passMatch = false;
    try {
        // bcryptjs mendukung hash $2a$, $2b$, dan $2y$ (kompatibel penuh dengan PHP password_hash)
        const normalizedHash = config.admin.passwordHash.replace(/^\$2y\$/, '$2a$');
        passMatch = await bcrypt.compare(password, normalizedHash);
    } catch {
        passMatch = false;
    }

    if (userMatch && passMatch) {
        clearLoginAttempts(req);
        return req.session.regenerate((err) => {
            if (err) {
                console.error('Gagal memperbarui sesi', err.code);
                return renderLogin(res, res.locals.csrfToken, 'Gagal membuat sesi login.');
            }
            req.session.adminLoggedIn = true;
            req.session.csrfToken = require('crypto').randomBytes(32).toString('hex');
            return req.session.save(error=>{
                if(error){req.session=null;return res.status(503).send('Gagal menyimpan sesi.');}
                res.redirect('/admin');
            });
        });
    }

    const msg = recordFailedLogin(req);
    return renderLogin(res, res.locals.csrfToken, msg);
});

// Logout admin (POST + CSRF)
router.post('/admin/logout', requireAdmin, requireCsrf, (req, res) => {
    req.session.destroy((err) => {
        if (err) return res.status(503).send('Gagal mengakhiri sesi.');
        res.clearCookie('csirt_admin_sid');
        res.redirect('/masuk-admin');
    });
});


const ai=require('./ai');
const admin=require('../services/adminService');
const PublicError=require('../services/publicError');
const {filePath}=require('../utils/privateStorage');
const route=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(err=>{
    if(err instanceof PublicError)return res.status(err.status).json({message:err.message});
    next(err);
});

router.get('/admin',requireAdmin,(req,res)=>{
    const page=['inbox','archive','agencies','settings'].includes(req.query.page)?req.query.page:'dashboard';
    res.render('admin',{isLoggedIn:true,page,csrfToken:res.locals.csrfToken,adminUsername:config.admin.username,
        editId:req.query.action==='edit'?decryptId(String(req.query.id||'')):null,models:ai.models});
});

router.get('/admin/data',requireAdmin,route(async(_req,res)=>{
    const [items]=await db.query(`SELECT id,ticket_ref,agency_name,incident_title,severity_level,reported_at,
        review_status,handling_status,archived_at,row_version FROM incidents ORDER BY reported_at DESC,id DESC`);
    for(const row of items)row.token=encryptId(row.id);
    res.json({items,model:await ai.activeModel()});
}));

router.get('/admin/incidents/:token',requireAdmin,route(async(req,res)=>{
    const id=decryptId(req.params.token);
    if(!id)throw new PublicError(404,'Tiket tidak ditemukan.');
    const [[item]]=await db.execute(`SELECT id,ticket_ref,reporter_name,reporter_email,incident_title,
        agency_name,severity_level,description,asset,category,admin_notes,admin_response,review_status,
        handling_status,row_version,DATE_FORMAT(incident_date,'%Y-%m-%d') AS incident_date,
        (SELECT id FROM attachments WHERE incident_id=incidents.id AND inspection_status='READY' AND removed_at IS NULL LIMIT 1) AS attachment
        FROM incidents WHERE id=?`,[id]);
    if(!item)throw new PublicError(404,'Tiket tidak ditemukan.');
    const [events]=await db.execute(`SELECT event_type,internal_note,public_message,DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%sZ') AS created_at
        FROM incident_events WHERE incident_id=? ORDER BY created_at DESC,id DESC`,[id]);
    res.json({...item,events});
}));
router.get('/admin/evidence/:id',requireAdmin,route(async(req,res)=>{
    if(!/^\d+$/.test(req.params.id))throw new PublicError(404,'Bukti tidak tersedia.');
    const [[row]]=await db.execute("SELECT storage_key FROM attachments WHERE id=? AND inspection_status='READY' AND removed_at IS NULL",[req.params.id]);
    res.download(await filePath(row?.storage_key),'bukti.pdf',{cacheControl:false});
}));
router.post('/admin/incidents/update',requireAdmin,requireCsrf,route(async(req,res)=>{
    if(!/^\d{1,20}$/.test(String(req.body.id))||!['string','number'].includes(typeof req.body.id))
        throw new PublicError(400,'Nomor laporan tidak valid.');
    const result=await admin.update(req.body);
    if(req.is('application/json'))return res.json(result);
    res.redirect('/admin?page=inbox');
}));
router.post('/admin/settings',requireAdmin,requireCsrf,route(async(req,res)=>{
    if(!ai.models.includes(req.body.model))throw new PublicError(400,'Model tidak valid.');
    await db.execute("INSERT INTO portal_settings (setting_name,setting_value) VALUES ('ai_model',?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)",[req.body.model]);
    res.json({model:req.body.model});
}));

router.post('/admin/incidents/delete', requireAdmin, requireCsrf, async (req, res) => {
    try {
        const idDel = /^\d+$/.test(String(req.body.id)) ? Number(req.body.id) : null;
        if (!Number.isSafeInteger(idDel) || !idDel) {
            return res.status(400).send('ID laporan tidak valid.');
        }

        // Berkas lama tetap utuh jika FK melindungi riwayat hasil migrasi.
        const paths = await db.withTransaction(async conn => {
            const [rows] = await conn.execute(
                'SELECT attachment_path, certificate_path FROM incidents WHERE id = ? FOR UPDATE', [idDel]);
            if (rows.length) await conn.execute('DELETE FROM incidents WHERE id = ?', [idDel]);
            return rows[0];
        });
        if (paths) {
            await deleteUploadedFile(paths.attachment_path);
            await deleteUploadedFile(paths.certificate_path);
        }

        return res.redirect('/admin?page=inbox&status=deleted');
    } catch (err) {
        if (err.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(409).send('Riwayat laporan dilindungi. Laporan tidak dihapus.');
        }
        console.error('Delete Incident Error:', err.code);
        return res.status(500).send('Gagal menghapus laporan.');
    }
});

module.exports = router;
