'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

test('Chat lokal menghasilkan jawaban dan mengingat konteks tanpa 9Router', async t => {
    const browser = await chromium.launch({
        executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    page.setDefaultTimeout(100000);
    await page.goto('http://127.0.0.1:'+(Number(process.env.LOCAL_PORT)||3000)+'/lapor#asisten');
    await page.waitForSelector('#aiMode:text("Qwen2.5")',{timeout:20000});
    for (const question of [
        'Situs uji Melati tidak dapat dibuka sejak pukul 08.15. Buat satu kalimat kronologi.',
        'Apa nama situs yang saya sebut tadi? Jawab nama saja.'
    ]) {
        const pending = page.waitForResponse(r => r.url().endsWith('/api/ai/chat'));
        await page.fill('#chat textarea',question);
        await page.click('#chat button');
        const response = await pending;
        assert.equal(response.status(),200);
        const data = await response.json();
        assert.equal(data.local,true);
        assert.match(data.reply,/melati/i);
        await page.locator('#chats small').last().waitFor();
        assert.ok((await page.locator('#chats').innerText()).includes(data.reply.trim()));
        t.diagnostic(data.reply.slice(0,250));
    }
});
