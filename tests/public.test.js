'use strict';
process.env.LOCAL_CHAT='0';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { once } = require('events');
const { randomUUID } = require('crypto');
assert.equal(process.env.CSIRT_FIXTURE,'1','Gunakan npm run test:public.');
assert.match(path.basename(process.cwd()),/^r3-test-/);
const config = require('../src/config/env');
assert.ok(config.db.socketPath && !config.isProduction);
const db = require('../src/config/db');
const mailbox = new Map();
require('../src/services/mailService').send = async (email,code) => mailbox.set(email,code);
require('../src/utils/recaptcha').verifyRecaptcha = async token => ({ok:token==='simulasi',message:'Verifikasi diperlukan.'});
config.recaptcha.siteKey = 'simulasi';
const { submitLimiter } = require('../src/middleware/rateLimit');
const app = require('../src/server');
const proof = fs.readFileSync(path.join(config.uploadsDir,'bukti-demo.pdf'));
const files = () => fs.readdirSync(config.privateStorageDir).sort();
const a='uji-a@example.test', b='uji-b@example.test';
let url,server,ticketA,ticketB;
before(async () => {
    server = app.listen(0,'127.0.0.1');
    await once(server,'listening');
    url = 'http://127.0.0.1:'+server.address().port;
});
after(async () => { server.close(); await db.end(); });

function browser() {
    let cookie='',csrf;
    return async (route,body,expected=200) => {
        const options = {headers:{cookie}};
        if (body) {
            options.method='POST';
            options.headers['Content-Type']='application/json';
            options.body=JSON.stringify({csrf_token:csrf,...body});
        }
        const res=await fetch(url+'/api/'+route,options);
        if (res.headers.has('set-cookie')) cookie=res.headers.get('set-cookie').split(';')[0];
        assert.equal(res.status,expected,route+' HTTP '+res.status);
        assert.equal(res.headers.get('cache-control'),'no-store, no-cache, must-revalidate, private');
        if (expected===204) return;
        const data=await res.json();
        if (data.csrf_token) csrf=data.csrf_token;
        return data;
    };
}

const fields={reporter_name:'Pelapor Uji',reporter_email:a,agency_name:'Instansi Uji',incident_title:'Kasus <b>Uji</b>',
    incident_date:'2025-01-02',description:'Kronologi',severity_level:'Medium','g-recaptcha-response':'simulasi'};
async function submit(expected,values={},file=proof,type='application/pdf') {
    const body=new FormData();
    for(const [key,value] of Object.entries({...fields,submission_key:randomUUID(),...values})) body.set(key,value);
    if (file) body.set('incident_file',new Blob([file],{type}),'bukti.pdf');
    const response=await fetch(url+'/api/incidents',{method:'POST',body});
    assert.equal(response.status,expected);
    return response.json();
}
function resetLimit() { submitLimiter.resetKey('127.0.0.1'); }

test('P01 · tiket unik, pengiriman ulang, konflik dan dua pemilik',async ()=>{
    const key=randomUUID(), params={submission_key:key};
    const original=files();
    const first=await submit(201,params);
    assert.match(first.ticket_ref,/^LMP-[0-9A-Z]{4}$/);
    assert.deepEqual(Object.keys(first).sort(),['message','ticket_ref']);
    assert.deepEqual(await submit(200,{...params,reporter_email:' UJI-A@example.test '}),first);
    await submit(409,{...params,description:'berubah'});
    await submit(409,params,null);
    ticketA=first.ticket_ref;
    ticketB=(await submit(201,{reporter_email:b},null)).ticket_ref;
    assert.equal(files().length,original.length+1);
    const [rows]=await db.execute("SELECT i.description,i.incident_date,i.review_status,a.inspection_status FROM incidents i JOIN attachments a ON a.incident_id=i.id WHERE submission_key=?",[key]);
    assert.equal(rows.length,1);
    assert.equal(rows[0].description,fields.description);
    assert.equal(rows[0].inspection_status,'READY');
    assert.equal(rows[0].review_status,'PENDING');
    await submit(429);
});

test('P01 · tanggal, PDF, honeypot dan kegagalan transaksi tidak meninggalkan berkas',async ()=>{
    resetLimit();
    const original=files();
    const tomorrow = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(Date.now()+86400000);
    await submit(400,{incident_date:tomorrow});
    await submit(400,{incident_date:'2025-02-29'});
    await submit(400,{},Buffer.from('bukan pdf'),'text/plain');
    await submit(400,{},Buffer.from('%PDF-1.5 rusak'));
    await submit(413,{},Buffer.alloc(5242881));
    resetLimit();
    await submit(400,{honeypot_field:'terisi'});
    await submit(400,{'g-recaptcha-response':''});
    const transaction = db.withTransaction;
    db.withTransaction = task => transaction(async conn => { await task(conn); throw new Error('Simulasi gagal komit'); });
    try { await submit(500); } finally { db.withTransaction=transaction; }
    assert.deepEqual(files(),original);
    await submit(201,{},null);
});

test('P02 · permintaan seragam, tanpa akun baru, CSRF dan batas email',async ()=>{
    const client=browser();
    await client('report-access/request',{email:a},403);
    await client('portal');
    const unknown='asing@example.test';
    const req=email=>client('report-access/request',{email},202);
    const x=await req(unknown), y=await req(a);
    assert.equal(x.message,y.message);
    assert.equal(x.challenge_ref.length,y.challenge_ref.length);
    assert.notEqual(x.challenge_ref,y.challenge_ref);
    const [rows]=await db.execute('SELECT id FROM reporters WHERE email_normalized=?',[unknown]);
    assert.equal(rows.length,0);
    await client('report-access/verify',{challenge_ref:x.challenge_ref,code:'111111'},401);
    await req(unknown);
    await req(unknown);
    await client('report-access/request',{email:' ASING@example.test '},429);
});

test('P02 · batas lima percobaan, kedaluwarsa, konsumsi tunggal',async ()=>{
    const client=browser();
    await client('portal');
    const request=async()=> (await client('report-access/request',{email:b},202)).challenge_ref;
    let challenge_ref=await request();
    const wrong=mailbox.get(b)==='111111'?'222222':'111111';
    for(let n=0;n<5;n++) await client('report-access/verify',{challenge_ref,code:wrong},401);
    await client('report-access/verify',{challenge_ref,code:mailbox.get(b)},401);
    challenge_ref=await request();
    await db.execute('UPDATE email_challenges SET expires_at=UTC_TIMESTAMP() WHERE challenge_ref=?',[challenge_ref]);
    await client('report-access/verify',{challenge_ref,code:mailbox.get(b)},401);
    challenge_ref=await request();
    const code=mailbox.get(b);
    await client('report-access/verify',{challenge_ref,code});
    await client('report-access/verify',{challenge_ref,code},401);
    assert.equal((await client('reports')).items[0].ticket_ref,ticketB);
});

test('P03 · kepemilikan, paginasi stabil, penyaringan detail dan logout',async ()=>{
    const client=browser();
    await client('reports',null,401);
    await client('portal');
    const {challenge_ref}=await client('report-access/request',{email:a},202);
    await client('report-access/verify',{challenge_ref,code:mailbox.get(a)});
    const first=await client('reports?limit=1');
    const next=await client('reports?limit=1&cursor='+first.next_cursor);
    assert.notEqual(first.items[0].ticket_ref,next.items[0].ticket_ref);
    assert.equal(next.next_cursor,null);
    assert.deepEqual(Object.keys(first.items[0]).sort(),['incident_title','reported_at','review_status','severity_level','ticket_ref']);
    await client('reports?email='+b,null,400);
    await client('reports/'+ticketB,null,404);
    const detail=await client('reports/'+ticketA);
    assert.equal(detail.ticket_ref,ticketA);
    assert.doesNotMatch(JSON.stringify(detail),/internal_note|admin_id|storage_key|reporter_id|download_url/);
    await db.execute("UPDATE incidents SET review_status='ACCEPTED',approval_version=1 WHERE ticket_ref=?",[ticketA]);
    await db.execute("INSERT INTO certificates(incident_id,approval_version,state,storage_key) SELECT id,1,'ISSUED',? FROM incidents WHERE ticket_ref=?",[randomUUID(),ticketA]);
    const active=await client('reports/'+ticketA);
    assert.match(active.download_url,/^\/api\/documents\/certificate\/\d+$/);
    await db.execute("UPDATE incidents SET approval_version=2 WHERE ticket_ref=?",[ticketA]);
    assert.equal((await client('reports/'+ticketA)).download_url,undefined);
    await client('report-access/logout',{},204);
    await client('reports',null,401);
});

test('Tampilan seluler, tablet, desktop, OTP dan keluar',async t=>{
    resetLimit();
    const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
    if (!fs.existsSync(chrome)) return t.skip('Chrome tidak tersedia.');
    const browser=await require('playwright-core').chromium.launch({executablePath:chrome,headless:true});
    try {
        const page=await browser.newPage();
        const errors=[];
        page.on('pageerror',error=>{errors.push(error.name);console.log(error.name,error.stack.split('\n')[1]);});
        await page.route('https://www.google.com/recaptcha/**',route=>route.fulfill({contentType:'application/javascript',
            body:"window.grecaptcha={ready:fn=>fn(),render:()=>{const i=document.createElement('input');i.type='hidden';i.name='g-recaptcha-response';i.value='simulasi';document.querySelector('#captcha').append(i);return 1},reset:()=>{}}"}));
        await page.goto(url+'/lapor');
        await page.waitForSelector('[name="g-recaptcha-response"]',{state:'attached',timeout:5000});
        for(const width of [360,768,1440]){
            await page.setViewportSize({width,height:960});
            await page.evaluate(()=>document.fonts.ready);
            assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
            await page.screenshot({path:path.join(process.env.CSIRT_SCREEN_DIR,'portal-'+width+'.png'),fullPage:true});
        }
        for(const [name,value] of Object.entries(fields)){
            if(name==='severity_level') await page.check('[name='+name+'][value="'+value+'"]');
            else if(name!=='g-recaptcha-response') await page.fill('[name='+name+']',value);
        }
        await page.click('#incident [type=submit]');
        await page.waitForSelector('#success,#summary:not([hidden])',{timeout:5000});
        assert.equal(await page.textContent('#summary'),'');
        await page.goto(url+'/lapor?email=contoh%40example.test');
        await page.waitForSelector('#request input');
        assert.equal(await page.inputValue('#request input'),'');
        assert.ok(!page.url().includes('?'));
        await page.setViewportSize({width:360,height:900});
        await page.fill('#request input',a);
        await page.click('#request button');
        await page.waitForSelector('#verify input',{timeout:5000});
        await page.fill('#verify input',mailbox.get(a));
        await page.click('#verify .primary');
        await page.waitForSelector('.ticket',{timeout:5000});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        assert.equal(await page.locator('td b').count(),0);
        await page.locator('.ticket').first().click();
        await page.waitForSelector('.timeline');
        await page.click('#logout');
        await page.waitForSelector('#request input');
        assert.equal(await page.textContent('#private'),'');
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
});

const makeReporter=browser;
test('Alur terpadu dari laporan sampai surat, arsip dan proksi AI',async t=>{
    resetLimit();
    const express=require('express');
    const stub=express();
    const key=randomUUID();
    const seen=[];
    stub.use(express.json(),(req,res,next)=>{
        if(req.headers.authorization!=='Bearer '+key)return res.sendStatus(401);
        next();
    });
    stub.get('/v1/models',(_req,res)=>res.json({data:[{id:'AdheRouter'}]}));
    stub.post('/v1/chat/completions',(req,res)=>{
        seen.push(req.body);
        res.json({choices:[{message:{content:'Tanggapan uji dalam bahasa Indonesia.'}}]});
    });
    const local=stub.listen(0,'127.0.0.1');await once(local,'listening');
    t.after(()=>local.close());
    process.env.NINEROUTER_BASE_URL='http://127.0.0.1:'+local.address().port+'/v1';
    process.env.NINEROUTER_API_KEY=key;
    process.env.NINEROUTER_MODEL='AdheRouter';
    const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
    const browser=await require('playwright-core').chromium.launch({executablePath:chrome,headless:true});
    t.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width:1440,height:920}});
    const staff=await browser.newPage({viewport:{width:1440,height:920}});
    const errors=[];
    for(const tab of [page,staff]){
        tab.setDefaultTimeout(6500);
        tab.on('pageerror',error=>errors.push(error.name+' '+error.message.slice(0,80)));
        await tab.route('https://www.google.com/recaptcha/**',route=>route.fulfill({contentType:'application/javascript',
            body:"window.grecaptcha={ready:fn=>fn(),render:()=>{const i=document.createElement('input');i.type='hidden';i.name='g-recaptcha-response';i.value='simulasi';document.querySelector('#captcha').append(i);return 1},reset:()=>{}}"}));
    }
    const email='alur@example.test';
    const title='Gangguan integrasi uji';
    await page.goto(url+'/lapor');
    await page.waitForSelector('[name="g-recaptcha-response"]',{state:'attached'});
    for(const [name,value] of Object.entries({...fields,reporter_email:email,incident_title:title,asset:'portal.example.test'})){
        if(name==='severity_level')await page.check('[name=severity_level][value=High]');
        else if(name!=='g-recaptcha-response')await page.fill('[name='+name+']',value);
    }
    await page.selectOption('[name=category]','Gangguan layanan');
    await page.setInputFiles('[name=incident_file]',{name:'bukti.pdf',mimeType:'application/pdf',buffer:proof});
    await page.click('#incident [type=submit]');
    await page.waitForSelector('#success');
    const ref=await page.textContent('#reference');
    assert.match(ref,/^LMP-[0-9A-Z]{4}$/);
    await page.click('#trackLink');
    await page.fill('#request input',email);await page.click('#request button');
    await page.waitForSelector('#verify input');
    await page.fill('#verify input',mailbox.get(email));await page.click('#verify button.primary');
    await page.waitForSelector('.timeline');
    assert.ok((await page.textContent('#private')).includes('portal.example.test'));
    await page.fill('#follow textarea','Catatan baru dari pelapor');await page.click('#follow button');
    await page.waitForSelector('.timeline :text("Catatan baru dari pelapor")');
    await page.click('.segmented-track [data-view=asisten]');
    await page.click('#linked button');
    for(const text of ['Lihat status tiket','Apa langkah berikutnya?']){
        await page.fill('#chat textarea',text);
        await page.click('#chat button');await page.waitForSelector('#chat button:enabled');
    }
    assert.equal(seen.length,2);
    assert.equal(seen[1].messages.length,4);
    assert.equal(seen[1].model,'AdheRouter');
    assert.equal(JSON.stringify(seen).includes(email),false);
    await page.click('.bot:last-child button:nth-child(2)');
    await page.waitForSelector('#incident');
    assert.match(await page.inputValue('[name=description]'),/langkah berikutnya/);
    await staff.goto(url+'/masuk-admin');
    await staff.fill('[name=username]',config.admin.username);
    const password=fs.readFileSync('storage/demo/akses-lokal.txt','utf8').split('Kata sandi: ')[1];
    await staff.fill('[name=password]',password);
    await staff.click('form .primary');
    await staff.waitForSelector('.metrics b');
    assert.equal(await staff.locator('.metrics b').count(),4);
    assert.equal(await staff.locator('canvas:visible').count(),2);
    await staff.screenshot({path:path.join(process.env.CSIRT_SCREEN_DIR,'studio.png')});
    await staff.setViewportSize({width:375,height:900});
    assert.equal(await staff.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await staff.setViewportSize({width:1440,height:920});
    await staff.click('[data-page=inbox]');
    await staff.fill('#find',ref);
    await staff.click('tbody button');
    await staff.waitForSelector('#events :text("Catatan baru dari pelapor")');
    const evidence=await staff.getAttribute('#caseInfo a','href');
    assert.equal((await staff.request.get(url+evidence)).status(),200);
    assert.notEqual((await page.request.get(url+evidence,{maxRedirects:0})).status(),200);
    await staff.selectOption('[name=handling_status]','RESOLVED');
    await staff.fill('[name=admin_notes]','Catatan internal untuk pengujian');
    await staff.click('#draft');await staff.waitForSelector('#draft:enabled');
    assert.match(await staff.inputValue('#response'),/Tanggapan uji/);
    await staff.click('#caseForm [type=submit]');
    await staff.waitForSelector('#dossier',{state:'hidden'});
    await staff.waitForSelector('tbody .tag:text("Selesai")');
    const download=staff.waitForEvent('download');await staff.click('#csv');
    const csv=fs.readFileSync(await (await download).path(),'utf8');
    assert.ok(csv.includes(ref)&&csv.includes('Selesai'));
    await staff.click('tbody button');await staff.click('#archive');
    await staff.click('.toast button');
    await staff.waitForSelector('tbody button');
    await page.goto(url+'/lapor#lacak/'+ref);
    await page.waitForSelector('#showCert');
    assert.equal((await page.textContent('#private')).includes('Catatan internal untuk pengujian'),false);
    assert.ok((await page.textContent('#private')).includes('Tanggapan uji'));
    await page.click('#showCert');
    const href=await page.getAttribute('#pdf','href');
    const doc=await page.request.get(url+href);
    assert.equal(doc.status(),200);
    assert.equal((await doc.body()).subarray(0,5).toString(),'%PDF-');
    assert.equal((await staff.request.get(url+href)).status(),401);
    const other=makeReporter();
    const otherEmail='lain@example.test';
    await submit(201,{reporter_email:otherEmail},null);
    await other('portal');
    const {challenge_ref}=await other('report-access/request',{email:otherEmail},202);
    await other('report-access/verify',{challenge_ref,code:mailbox.get(otherEmail)});
    await other(href.slice(5),null,404);
    await other('reports/'+ref+'/notes',{note:'Tidak boleh tersimpan'},404);
    const printed=await page.pdf({format:'A4'});
    assert.ok(printed.length>1000);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#cert',{state:'hidden'});
    assert.equal(await page.evaluate(()=>document.activeElement.id),'showCert');
    await staff.click('[data-page=settings]');
    await staff.selectOption('#modelForm select','Bandel-Gacor');await staff.click('#modelForm .primary');
    await staff.waitForSelector('.toast:text("Model aktif disimpan")');
    assert.equal((await (await page.request.get(url+'/api/ai/health')).json()).model,'Bandel-Gacor');
    await page.click('.segmented-track [data-view=asisten]');
    await page.fill('#chat textarea','Bagaimana menyiapkan kronologi?');
    await page.click('#chat button');
    await page.waitForSelector('#chats small:text("Bandel-Gacor")');
    assert.equal(seen.at(-1).model,'Bandel-Gacor');
    await page.click('.segmented-track [data-view=lacak]');
    await staff.click('[data-page=inbox]');
    await staff.fill('#find',ref);
    await staff.click('tbody button');
    await staff.selectOption('[name=handling_status]','MITIGATING');
    await staff.click('#caseForm [type=submit]');
    await staff.waitForSelector('#dossier',{state:'hidden'});
    assert.equal((await page.request.get(url+href)).status(),404);
    await staff.click('form[action="/admin/logout"] button');
    await staff.waitForSelector('[name=password]');
    await page.click('#logout');
    await page.waitForSelector('#request input');
    assert.equal((await page.request.get(url+href)).status(),401);
    assert.deepEqual(errors,[]);
});
