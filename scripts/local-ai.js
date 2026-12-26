'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const dir = path.resolve(__dirname, '../storage/ai');
const model = path.join(dir,'qwen.gguf');
const url = 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf?download=true';
const hash = '6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e';

async function start() {
    fs.mkdirSync(dir,{recursive:true});
    const lock = fs.readFileSync(path.join(__dirname,'ai/package-lock.json'));
    const marker = path.join(dir,'node_modules/.runtime');
    if (!fs.existsSync(marker) || !fs.readFileSync(marker).equals(lock)) {
        for (const name of ['package.json','package-lock.json'])
            fs.copyFileSync(path.join(__dirname,'ai',name),path.join(dir,name));
        execFileSync(process.execPath,[process.env.npm_execpath,'ci','--ignore-scripts','--no-audit','--no-fund'],
            {cwd:dir,stdio:'inherit'});
        fs.writeFileSync(marker,lock);
    }
    const file = fs.existsSync(model) ? model : model+'.download';
    if (file !== model && (!fs.existsSync(file) || fs.statSync(file).size !== 1117320736)) {
        console.log('Mengunduh Qwen2.5 1.5B (1,1 GB). Jalankan ulang untuk melanjutkan unduhan.');
        execFileSync('curl.exe',['--proto','=https','-fL','--retry','3','-C','-',url,'-o',file],{stdio:'inherit'});
    }
    const digest = createHash('sha256');
    for await (const chunk of fs.createReadStream(file)) digest.update(chunk);
    if (digest.digest('hex') !== hash) throw Error('SHA-256 tidak cocok. Pindahkan berkas ini lalu ulangi: '+file);
    if (file !== model) fs.renameSync(file,model);
    process.env.LOCAL_CHAT='1';
    require('./local');
}
start().catch(err => {console.error(err.message);process.exitCode=1;});
