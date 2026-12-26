'use strict';
process.env.LOCAL_CHAT='0';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { spawnSync } = require('node:child_process');
const { chromium } = require('playwright-core');
const preview = require('../scripts/preview');
const { ensureCsrfToken } = require('../src/middleware/auth');

async function listen(app, t) {
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    return 'http://127.0.0.1:' + server.address().port;
}

test('Port pratinjau yang sibuk menghasilkan pesan dan kode keluar 1', async t => {
    const url = await listen(preview, t);
    const result = spawnSync(process.execPath, [require.resolve('../scripts/preview')], {
        env: { ...process.env, PREVIEW_PORT: new URL(url).port },
        encoding: 'utf8', timeout: 10000, windowsHide: true,
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /sedang dipakai/);
    assert.doesNotMatch(result.stdout, /http:\/\//);
});

test('Penyimpanan sesi gagal sebelum halaman atau token dikirim', async t => {
    const app = require('express')();
    app.use((req, _res, next) => {
        req.session = { save: done => done(new Error('Simulasi database berhenti')) };
        next();
    }, ensureCsrfToken);
    const url = await listen(app, t);
    for (const path of ['/api/portal', '/masuk-admin']) {
        const res = await fetch(url + path);
        assert.equal(res.status, 503);
        assert.equal(res.headers.get('set-cookie'), null);
        assert.doesNotMatch(await res.text(), /csrf|database/i);
    }
});

test('Rute AI menolak HTTP di luar loopback sebelum mengirim kunci', async t => {
    const vars = {
        NINEROUTER_BASE_URL: 'http://router.example/v1',
        NINEROUTER_API_KEY: require('node:crypto').randomUUID(),
        NINEROUTER_MODEL: 'uji',
    };
    for (const [key, value] of Object.entries(vars)) {
        const previous = process.env[key];
        t.after(() => {
            if (previous === undefined) delete process.env[key];
            else process.env[key] = previous;
        });
        process.env[key] = value;
    }
    const app = require('express')();
    app.use('/api/ai', require('../src/routes/ai'));
    const url = await listen(app, t);
    const request = global.fetch;
    let attempts = 0;
    global.fetch = async () => { attempts++; throw new Error('Panggilan eksternal diblokir'); };
    t.after(() => { global.fetch = request; });
    for (const [method, path] of [['GET', 'health'], ['POST', 'chat']]) {
        const res = await request(url + '/api/ai/' + path, { method });
        assert.equal(res.status, 503);
        assert.equal((await res.text()).includes(vars.NINEROUTER_API_KEY), false);
    }
    assert.equal(attempts, 0);
});

test('Halaman utama dan pratinjau memuat aset lokal serta satu panel aktif', async t => {
    // Uji server utama menggunakan .env pengembangan dan database lokal yang sudah dimigrasi.
    const config = require('../src/config/env');
    assert.equal(config.isProduction, false);
    assert.ok(['localhost', '127.0.0.1', '::1'].includes(config.db.host));
    const db = require('../src/config/db');
    t.after(() => db.end());
    const main = await listen(require('../src/server'), t);
    const demo = await listen(preview, t);
    const previous = process.env.NINEROUTER_BASE_URL;
    process.env.NINEROUTER_BASE_URL='http://router.example/v1';
    t.after(()=>{
        if(previous===undefined)delete process.env.NINEROUTER_BASE_URL;
        else process.env.NINEROUTER_BASE_URL=previous;
    });
    const browser = await chromium.launch({
        executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
        headless: true,
    });
    t.after(() => browser.close());
    for (const url of [main, demo]) {
        for (const path of ['/', '/index.html', '/health/ready', '/api/portal']) {
            const res = await fetch(url + path);
            assert.equal(res.status, 200, path);
            await res.arrayBuffer();
        }
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        const errors = [];
        page.on('pageerror', e => errors.push(e.name));
        page.on('console', msg => { if (msg.type() === 'error') errors.push('Galat konsol'); });
        page.on('response', res => { if (res.status() >= 400) errors.push(new URL(res.url()).pathname); });
        await page.route('**/*', route => route.request().url().startsWith(url + '/')
            ? route.continue() : route.abort());
        await page.route('https://www.google.com/recaptcha/**', route => route.fulfill({
            contentType: 'application/javascript',
            body: 'window.grecaptcha={ready:fn=>fn(),render:()=>1,reset:()=>{}}',
        }));
        for (const [path, id] of [['/lapor', 'view-lapor'], ['/masuk-admin', 'view-admin']]) {
            const response = await page.goto(url + path);
            assert.equal(response.status(), 200);
            if (url === main) assert.doesNotMatch(response.headers()['content-security-policy'], /unsafe-inline/);
            const panel = page.locator('.view-panel:visible');
            assert.equal(await panel.count(), 1);
            assert.equal(await panel.getAttribute('id'), id);
            assert.equal(await page.evaluate(() => typeof window.Chart), 'function');
            await page.locator('.segmented-btn[data-view="panduan"]').click({ timeout: 3000 });
            await page.waitForSelector('#view-panduan:visible', { timeout: 3000 });
            assert.equal(await panel.getAttribute('id'), 'view-panduan');
        }
        if(url===main)await checkNavigation(page);
        await page.close();
        assert.deepEqual(errors, []);
    }
});

async function checkNavigation(page){
    page.setDefaultTimeout(6000);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.keyboard.press('Control+k');
    await page.waitForSelector('#search:visible');
    await page.fill('#search input','Asisten');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#view-asisten:visible');
    await page.fill('#chat textarea','Lacak tiket');
    await page.click('#chat button');
    await page.waitForSelector('#chats small:text("Panduan lokal")');
    let remoteMessages;
    await page.route('**/api/ai/health?mode=indicator',r=>r.fulfill({json:{ok:true,model:'AdheRouter'}}));
    await page.route('**/api/ai/chat',r=>{
        remoteMessages=r.request().postDataJSON().messages;
        return r.fulfill({json:{reply:'Balasan simulasi',model:'AdheRouter'}});
    });
    await page.fill('#chat textarea','Pertanyaan setelah pemulihan');
    await page.click('#chat button');
    await page.waitForSelector('#chats p:text("9Router sudah terhubung")');
    assert.equal(remoteMessages,undefined);
    await page.click('#chat button');
    await page.waitForSelector('#chats small:text("AdheRouter")');
    assert.deepEqual(remoteMessages,[{role:'user',content:'Pertanyaan setelah pemulihan'}]);
    await page.keyboard.press('Control+k');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#search',{state:'hidden'});
    for(const width of [375,768,1440]){
        await page.setViewportSize({width,height:900});
        for(const tab of ['lapor','lacak','asisten','panduan','admin']){
            if(width<940)await page.click('#menu');
            await page.click((width<940?'#drawer ':'.segmented-track ')+'[data-view='+tab+']');
            await page.waitForSelector('#view-'+tab+':visible');
            assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,tab+' '+width);
            if(width===1440){
                await page.evaluate(require('node:fs').readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'));
                const violations=await page.evaluate(async()=>{
                    const result=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});
                    return result.violations.map(v=>[v.id,v.nodes.map(node=>node.target)]);
                });
                assert.deepEqual(violations,[],tab);
            }
        }
    }
}
