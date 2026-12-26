'use strict';

const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createRequire } = require('node:module');
const dir = path.resolve(__dirname, '../../storage/ai');
const model = 'Qwen2.5 1.5B';
let loading, busy = false;

function enabled() {
    return process.env.LOCAL_CHAT === '1' && process.env.NODE_ENV !== 'production';
}

async function load() {
    const resolve = createRequire(path.join(dir, 'package.json')).resolve;
    const { getLlama, LlamaChatSession } = await import(pathToFileURL(resolve('node-llama-cpp')).href);
    const llama = await getLlama({ gpu:false, build:'never' });
    const weights = await llama.loadModel({ modelPath:path.join(dir, 'qwen.gguf') });
    return { weights, LlamaChatSession };
}

function ready() {
    if (!enabled()) throw new Error('AI lokal tidak aktif.');
    return loading ??= load().catch(error => { loading = null; throw error; });
}

async function reply(instruction, messages) {
    if (busy) throw new Error('AI lokal sedang digunakan.');
    busy = true;
    let context;
    try {
        const { weights, LlamaChatSession } = await ready();
        context = await weights.createContext({ contextSize:4096, threads:4 });
        const systemPrompt = instruction + ' Gunakan maksimal 100 kata. Jangan mengarang kontak, tautan, status atau nomor tiket. Untuk melacak laporan, buka Lacak, masukkan email pelapor dan verifikasi kode OTP di portal. Jangan meminta OTP di chat.';
        const chat = new LlamaChatSession({ contextSequence:context.getSequence(), systemPrompt });
        const history = [{ type:'system', text:systemPrompt }];
        for (const msg of messages.slice(-5,-1)) {
            const text = msg.content.slice(0,500);
            if (msg.role === 'user') history.push({ type:'user', text });
            else if (history.at(-1).type === 'user') history.push({ type:'model', response:[text] });
        }
        if (history.at(-1).type === 'user') history.pop();
        chat.setChatHistory(history);
        return await chat.prompt(messages.at(-1).content, {
            maxTokens:300, temperature:0.2, signal:AbortSignal.timeout(90000)
        });
    } finally {
        busy = false;
        await context?.dispose();
    }
}

module.exports = { enabled, ready, model, reply };
