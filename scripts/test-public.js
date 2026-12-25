'use strict';

// Setiap pengujian memakai salinan kode dan database sintetis baru.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const storage = path.resolve(__dirname,'../storage');
fs.mkdirSync(storage,{recursive:true});
const dir = fs.mkdtempSync(path.join(storage,'r3-test-'));
for (const name of ['scripts','src','public','tests','migrations']) {
    fs.cpSync(path.resolve(__dirname,'..',name),path.join(dir,name),{recursive:true});
}
const run = spawnSync(process.execPath,['scripts/local.js','--check'],{
    cwd:dir, stdio:'inherit', windowsHide:true,
    env:{...process.env,CSIRT_FIXTURE:'1',CSIRT_SCREEN_DIR:storage},
});
process.exitCode = run.status ?? 1;
if (!process.exitCode && path.dirname(dir) === storage && /^r3-test-[\w-]+$/.test(path.basename(dir))) {
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:8,retryDelay:300});
}
