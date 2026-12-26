'use strict';

const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { requireCsrf } = require('../middleware/auth');
const { adminSession,reporterSession } = require('../middleware/session');
const db = require('../config/db');
const local = require('../services/localChat');
const { detail } = require('../repositories/incidentRepo');

const models=['AdheRouter','Bandel-Gacor','zd/gpt-6-luna','cx/gpt-5.6-terra','cx/gpt-5.6-sol-review','oc-prod/glm-5.2','oc-prod/deepseek-v4.1-flash'];
async function activeModel(){
    const [[row]]=await db.query("SELECT setting_value FROM portal_settings WHERE setting_name='ai_model'");
    const selected=row?.setting_value||process.env.NINEROUTER_MODEL;
    return models.includes(selected)?selected:models[0];
}
function settings(){
    const base=(process.env.NINEROUTER_BASE_URL||'').replace(/\/+$/,'');
    const key=process.env.NINEROUTER_API_KEY;
    if(!base||!key)return {error:'9Router belum dikonfigurasi.'};
    try{
        const url=new URL(base);
        if(url.username||url.password||url.search||url.hash)throw new Error();
        if(url.protocol==='https:'|| (url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))return {base,key};
    }catch{/* Hanya alamat server yang valid. */}
    return {error:'9Router memerlukan HTTPS atau sambungan lokal.'};
}
async function upstream(config,path,body){
    const response=await fetch(config.base+path,{
        method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(body?25000:6000),
        headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/json'},
        body:body?JSON.stringify(body):undefined
    });
    if(!response.ok)throw new Error();
    return response.json();
}
const limit = max=>rateLimit({windowMs:60000,max,standardHeaders:true,legacyHeaders:false,
    message:{message:'Batas permintaan tercapai. Tunggu satu menit.'}});
router.get('/health',limit(90),async(req,res)=>{
    if(local.enabled() && req.query.provider!=='router'){
        try{
            await local.ready();
            return res.json({ok:true,local:true,model:local.model});
        }catch{
            return res.status(req.query.mode==='indicator'?200:503).json({ok:false,error:'Model lokal gagal dimuat.'});
        }
    }
    const config=settings();
    if(config.error)return res.status(req.query.mode==='indicator'?200:503).json({ok:false,error:config.error});
    try{
        const [info,model]=await Promise.all([upstream(config,'/models'),activeModel()]);
        if(!Array.isArray(info.data))throw new Error();
        res.json({ok:true,model});
    }catch{res.status(req.query.mode==='indicator'?200:503).json({ok:false,error:'9Router tidak dapat dihubungi.'});}
});
function sanitize(text){
    return text.replace(/[\w.+-]+@[\w.-]+/g,'[email]').replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g,'[IP]')
        .replace(/\b(?:sk-[\w-]+|bearer\s+\S+|(?:password|token|kata sandi)\s*[:=]\s*\S+)/gi,'[rahasia]');
}
router.post('/chat',limit(15),(req,res,next)=>{
    const useLocal=local.enabled() && req.body?.purpose!=='draft';
    if(req.body?.local===true && !useLocal)return res.status(503).json({error:'Model lokal tidak aktif.'});
    const config=useLocal?{local:true}:settings();
    if(config.error)return res.status(503).json({ok:false,error:config.error});
    res.locals.ai=config;
    const middleware=req.body?.purpose==='draft'?adminSession:reporterSession;
    middleware(req,res,next);
},requireCsrf,async(req,res)=>{
    const {messages,model,ticket,purpose}=req.body;
    const draft=purpose==='draft';
    if(draft&&!req.session.adminLoggedIn)return res.status(403).json({message:'Masuk sebagai petugas.'});
    if(!Array.isArray(messages)||!messages.length||messages.length>9||messages.at(-1)?.role!=='user'||
       messages.some(m=>!['assistant','user'].includes(m?.role)||typeof m.content!=='string'||!m.content.trim()||m.content.length>3000)||
       (model!==undefined&&(!draft||!models.includes(model)))){
        return res.status(400).json({message:'Format percakapan tidak valid.'});
    }
    let instruction='Anda asisten CSIRT Lampung. Jawab ringkas dalam bahasa Indonesia. Bantu pelaporan atau penanganan defensif. Jangan minta rahasia atau mengaku telah mengubah tiket.';
    if(draft)instruction+=' Susun draf tanggapan petugas. Jangan menjanjikan waktu penyelesaian.';
    try{
        if(ticket!==undefined){
            if(draft||!req.session.reporterId||typeof ticket!=='string'||!/^LMP-[A-Z0-9]{4,28}$/.test(ticket))
                return res.status(403).json({message:'Verifikasi tiket dahulu.'});
            const item=await detail(req.session.reporterId,ticket);
            if(!item)return res.status(404).json({message:'Tiket tidak ditemukan.'});
            instruction+=' Konteks tiket terverifikasi: '+JSON.stringify([item.severity_level,item.review_status,item.handling_status]);
        }
        const clean=messages.map(m=>({role:m.role,content:sanitize(m.content)}));
        if(res.locals.ai.local){
            const text=await local.reply(instruction,clean).catch(()=>null);
            if(!text?.trim())return res.status(503).json({message:'Model lokal belum dapat menjawab. Coba lagi.'});
            return res.json({reply:text.trim().slice(0,3000),model:local.model,local:true});
        }
        const target=model||await activeModel();
        const result=await upstream(res.locals.ai,'/chat/completions',{
            model:target,temperature:0.3,max_tokens:800,
            messages:[{role:'system',content:instruction},...clean]
        });
        const reply=result.choices?.[0]?.message?.content;
        if(typeof reply!=='string'||!reply.trim())throw new Error();
        res.json({reply:reply.trim().slice(0,3000),model:target});
    }catch{res.status(502).json({message:'9Router belum merespons. Gunakan bantuan lokal.'});}
});

module.exports=router;
module.exports.models=models;
module.exports.activeModel=activeModel;
