'use strict';

const form=$('#incident'), fields=form.elements;
const draftKey='csirt.laporan.v1';
const required=['reporter_name','reporter_email','agency_name','incident_title','incident_date','severity_level','description'];
const draftNames=[...required,'asset','category'];
const summary=$('#summary');
const fileInput=fields.incident_file;
const hints={Low:'Dampak terbatas pada satu pengguna atau perangkat.',Medium:'Sebagian fungsi layanan terganggu.',High:'Layanan utama terganggu dan memengaruhi banyak pengguna.',Critical:'Layanan lumpuh atau ada indikasi kebocoran data.'};
let submissionKey=crypto.randomUUID();
let portal;
let captchaId;
fields.incident_date.max=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date());
function savedLabel(text){$('#saved').lastChild.textContent=text;}
function progress(){
    const ok=key=>fields[key].value.trim() && fields[key].validity?.valid!==false;
    const count=required.filter(ok).length;
    $('#count').textContent=count+' dari '+required.length;
    $('progress').value=count;
    const level=fields.severity_level.value;
    $('#impactText').textContent=hints[level];
    $('#sla').textContent=sla[level];
    const sections=[required.slice(0,3),required.slice(3,5),required.slice(5)];
    let current=true;
    $$('.steps button').forEach((btn,i)=>{
        const done=i===3?!!fileInput.files.length&&!fileProblem():sections[i].every(ok);
        btn.classList.toggle('done',done);
        btn.classList.toggle('current',!done&&current);
        btn.querySelector('span').innerHTML=done?icon('check'):String(i+1);
        if(!done)current=false;
    });
}
function saveDraft(){
    try{
        const data=Object.fromEntries(draftNames.map(key=>[key,fields[key].value]));
        localStorage.setItem(draftKey,JSON.stringify({data,submissionKey,expires:Date.now()+86400000}));
        savedLabel('Draf tersimpan di perangkat ini');
    }catch{savedLabel('Draf tidak tersimpan');}
}
function resetDraft(){
    try{localStorage.removeItem(draftKey);}catch{}
    submissionKey=crypto.randomUUID();
    form.reset();resetFile();summary.hidden=true;summary.textContent='';
    $$('[aria-invalid=true]').forEach(clearError);
    savedLabel('Laporan bersifat rahasia');
    if(captchaId!==undefined)window.grecaptcha?.reset(captchaId);
}
try{
    const draft=JSON.parse(localStorage.getItem(draftKey));
    if(draft?.expires>Date.now()){
        for(const key of draftNames){
            if(typeof draft.data[key]==='string')fields[key].value=draft.data[key];
        }
        submissionKey=draft.submissionKey||submissionKey;
        savedLabel('Draf dipulihkan dari perangkat ini');
    }else localStorage.removeItem(draftKey);
}catch{}
function clearError(el){
    if(el.getAttribute('aria-invalid')!=='true')return;
    document.getElementById(el.getAttribute('aria-describedby'))?.remove();
    el.removeAttribute('aria-describedby');el.removeAttribute('aria-invalid');
}
function errorField(el,message){
    clearError(el);
    const hint=document.createElement('span');
    hint.id='error-'+el.name;
    hint.className='invalid';hint.textContent=message;
    if(el===fileInput)el.closest('label').after(hint);
    else el.closest('label').append(hint);
    el.setAttribute('aria-invalid','true');
    el.setAttribute('aria-describedby',hint.id);
}
function fileProblem(){
    const f=fileInput.files[0];
    if(!f)return '';
    if(f.size>5242880)return 'Ukuran PDF maksimal 5 MB.';
    return f.type==='application/pdf'&&/\.pdf$/i.test(f.name)?'':'Pilih berkas PDF.';
}
function refreshFile(){
    clearError(fileInput);
    const f=fileInput.files[0];
    $('#fileName').textContent=f?f.name:'Pilih atau letakkan PDF di sini';
    $('#removeFile').hidden=!f;
    if(fileProblem())errorField(fileInput,fileProblem());
    progress();
}
function resetFile(){fileInput.value='';refreshFile();}
$('#removeFile').onclick=resetFile;
fileInput.onchange=refreshFile;
for(const event of ['dragover','dragleave','drop'])$('.drop').addEventListener(event,e=>{
    e.preventDefault();
    $('.drop').classList.toggle('over',event==='dragover');
    if(event==='drop'){
        if(e.dataTransfer.files.length!==1){resetFile();errorField(fileInput,'Lampirkan satu PDF saja.');return;}
        fileInput.files=e.dataTransfer.files;refreshFile();
    }
});
$$('.steps button').forEach(btn=>btn.onclick=()=>{
    const group=document.getElementById(btn.dataset.jump);
    group.scrollIntoView();group.querySelector('input').focus({preventScroll:true});
});
form.addEventListener('input',e=>{
    clearError(e.target);progress();
    if(draftNames.includes(e.target.name))saveDraft();
});
$('#clearDraft').onclick=()=>{resetDraft();toast('Draf dihapus dari perangkat ini.');};
$('#again').onclick=()=>{$('#submission').hidden=false;$('#success').hidden=true;fields.reporter_name.focus();};
$('#copyTicket').onclick=()=>copyText($('#reference').textContent);
function captcha(){
    if(!portal.site_key){
        $('#captcha').className='hint';
        $('#captcha').textContent='Mode pengembangan lokal. Verifikasi reCAPTCHA tidak aktif. Gunakan data uji.';
        return;
    }
    const script=document.createElement('script');
    script.src='https://www.google.com/recaptcha/api.js?render=explicit&hl=id';
    script.onload=()=>window.grecaptcha.ready(()=>{
        captchaId=window.grecaptcha.render('captcha',{sitekey:portal.site_key,size:innerWidth<420?'compact':'normal'});
    });
    script.onerror=()=>$('#captcha').textContent='reCAPTCHA gagal dimuat. Periksa koneksi lalu muat ulang halaman.';
    document.head.append(script);
}
form.onsubmit=async e=>{
    e.preventDefault();
    const button=$('#incident [type=submit]');
    if(button.disabled)return;
    const errors=[];
    for(const el of [...form.querySelectorAll('input,textarea,select')]){
        clearError(el);
        let msg=el===fileInput?fileProblem():'';
        if(el.required&&!el.value.trim())msg='Kolom ini wajib diisi.';
        if(!el.validity.valid&&!msg)msg=el.type==='email'?'Masukkan alamat email yang valid.':'Periksa nilai yang dimasukkan.';
        if(msg){errorField(el,msg);errors.push(el);}
    }
    summary.hidden=true;summary.textContent='';
    if(errors.length){
        summary.hidden=false;
        summary.textContent='Periksa '+errors.length+' isian yang ditandai.';
        errors[0].focus();return;
    }
    if(!portal){summary.hidden=false;summary.textContent='Sesi belum tersedia. Muat ulang halaman.';return;}
    const body=new FormData(form);
    body.set('submission_key',submissionKey);
    if(!fileInput.files.length)body.delete('incident_file');
    if(portal.site_key&&!body.get('g-recaptcha-response')){
        summary.hidden=false;summary.textContent='Selesaikan verifikasi reCAPTCHA terlebih dahulu.';$('#captcha').scrollIntoView();return;
    }
    button.disabled=true;
    try{
        const result=await api('/api/incidents',body);
        $('#reference').textContent=result.ticket_ref;
        $('#trackLink').href='#lacak/'+result.ticket_ref;
        resetDraft();$('#submission').hidden=true;$('#success').hidden=false;$('#success').focus();
        window.scrollTo(0,0);
    }catch(err){
        summary.hidden=false;summary.textContent=err.message;summary.scrollIntoView();
        if(err.status===409){submissionKey=crypto.randomUUID();saveDraft();}
        if(captchaId!==undefined)window.grecaptcha?.reset(captchaId);
    }finally{button.disabled=false;}
};
progress();
const portalReady=api('/api/portal').then(data=>{portal=data;captcha();return data;}).catch(err=>{
    summary.textContent=err.message;summary.hidden=false;$('#accessError').textContent=err.message;
});

// Pelacakan hanya memakai tiket dari sesi pelapor yang telah diverifikasi.
let tickets=[], selected=null, cursor=null, challenge, expiry, sessionVersion=0, selectionVersion=0;
const accessError=$('#accessError');
function forget(){
    sessionVersion++;selectionVersion++;
    clearTimeout(expiry);
    if(portal)portal.authenticated=false;
    tickets=[];selected=null;cursor=null;window.searchTickets=[];
    $('#private').replaceChildren();$('#tickets').replaceChildren();$('#cert article').replaceChildren();
    $('#cert').close();$('#pdf').removeAttribute('href');
    $('#welcome').hidden=false;$('#request').hidden=false;$('#request').reset();
    $('#logout').hidden=$('#filters').hidden=$('#verify').hidden=true;
    $('#verify').reset();$('#query').value='';$('#statusFilter').value='';
    $('#chats').replaceChildren();$('#linked').innerHTML='<a href="#lacak">Verifikasi email pelapor</a>';
    window.dispatchEvent(new Event('session-cleared'));
}
function reportError(err){
    if(portal?.authenticated&&err.status===401){forget();location.reload();return;}
    accessError.textContent=err.message;
}
async function accessSubmit(e,fn){
    e.preventDefault();
    const button=e.currentTarget.querySelector('button');
    button.disabled=true;accessError.textContent='';
    try{if(!portal)throw new Error('Muat ulang halaman untuk membuat sesi.');await fn();}
    catch(err){reportError(err);}finally{button.disabled=false;}
}
$('#request').onsubmit=e=>accessSubmit(e,async()=>{
    const res=await api('/api/report-access/request',{email:$('#request input').value,csrf_token:portal.csrf_token});
    challenge=res.challenge_ref;
    $('#sent').textContent=portal.mail_simulation?'Mode lokal. Periksa kotak surat simulasi di folder storage/mail jika alamat terdaftar.':res.message;
    $('#request').hidden=true;$('#verify').hidden=false;$('#verify input').focus();
});
$('#retry').onclick=()=>{
    $('#verify').hidden=true;$('#verify').reset();$('#request').hidden=false;$('#request input').focus();accessError.textContent='';
};
$('#verify').onsubmit=e=>accessSubmit(e,async()=>{
    const res=await api('/api/report-access/verify',{challenge_ref:challenge,code:$('#verify input').value,csrf_token:portal.csrf_token});
    $('#verify').reset();Object.assign(portal,res,{authenticated:true});
    await openHistory();
});
$('#logout').onclick=async()=>{
    try{
        await api('/api/report-access/logout',{csrf_token:portal.csrf_token});
        forget();history.replaceState(null,'','#lacak');portal=await api('/api/portal');
        $('#request input').focus();
    }catch(err){reportError(err);}
};
function renderList(){
    const q=$('#query').value.trim().toLowerCase(),filter=$('#statusFilter').value;
    const list=tickets.filter(t=>(!filter||stage(t)===filter)&&(t.ticket_ref+' '+t.incident_title).toLowerCase().includes(q));
    $('#tickets').innerHTML=list.map(t=>`<button class="ticket ${selected?.ticket_ref===t.ticket_ref?'active':''}" data-ticket="${esc(t.ticket_ref)}">
    <span class="mono">${esc(t.ticket_ref)}</span><strong>${esc(t.incident_title)}</strong><small>${stage(t)} / ${labels[t.severity_level]}</small></button>`).join('')||'<p>Tidak ada tiket yang cocok.</p>';
    $('#more').hidden=!cursor;
    window.searchTickets=tickets.map(t=>({...t,url:'#lacak/'+encodeURIComponent(t.ticket_ref)}));
    $('#linked').innerHTML=tickets.slice(0,8).map(t=>`<button data-ticket="${esc(t.ticket_ref)}">${esc(t.ticket_ref)}<br>${esc(t.incident_title)}</button>`).join('')||'<p>Belum ada tiket.</p>';
}
async function loadList(append=false){
    const version=sessionVersion;
    const res=await api('/api/reports?include_stage=1&limit=100'+(append&&cursor?'&cursor='+encodeURIComponent(cursor):''));
    if(version!==sessionVersion)return;
    tickets=append?tickets.concat(res.items):res.items;
    cursor=res.next_cursor;renderList();
}
async function openHistory(){
    clearTimeout(expiry);
    portal.expiryTime??=Date.now()+portal.remaining_ms;
    expiry=setTimeout(()=>{forget();location.reload();},Math.max(portal.expiryTime-Date.now(),1000));
    $('#request').hidden=$('#verify').hidden=true;
    $('#logout').hidden=$('#filters').hidden=false;
    await loadList();
    const ticket=location.hash.split('/')[1];
    if(location.hash.startsWith('#lacak')&&(ticket||tickets[0]))await showTicket(ticket||tickets[0].ticket_ref);
}
$('#more').onclick=()=>loadList(true).catch(reportError);
$('#query').oninput=$('#statusFilter').onchange=renderList;
document.addEventListener('click',e=>{
    const ticket=e.target.closest('[data-ticket]')?.dataset.ticket;
    if(!ticket)return;
    if(location.hash==='#lacak/'+ticket)showTicket(ticket).catch(reportError);
    else location.hash='lacak/'+ticket;
});
async function showTicket(ref,background=false){
    accessError.textContent='';
    const version=++selectionVersion;
    const t=await api('/api/reports/'+encodeURIComponent(ref));
    if(version!==selectionVersion||!portal.authenticated)return;
    if(background&&($('#follow textarea')?.value||$('#private :focus')||$('#cert').open||
        JSON.stringify(selected)===JSON.stringify(t)))return;
    const entry=tickets.find(item=>item.ticket_ref===ref);
    if(entry)Object.assign(entry,{review_status:t.review_status,handling_status:t.handling_status});
    selected=t;renderList();
    const status=stage(t), steps=Object.values(stages);
    $('#welcome').hidden=true;
    $('#private').innerHTML=`<div class="row"><b class="mono">${esc(ref)}</b><span class="tag">${status}</span></div>
    <h2>${esc(t.incident_title)}</h2>
    ${status==='Ditolak'?'<p>Laporan ditolak. Lihat tanggapan petugas di bawah.</p>':`<ol class="stepper">${steps.map((s,i)=>`<li class="${i<=steps.indexOf(status)?'past':''}" ${s===status?'aria-current="step"':''}>${s}</li>`).join('')}</ol>`}
    <dl><dt>Instansi</dt><dd>${esc(t.agency_name)}</dd><dt>Aset</dt><dd class="mono">${esc(t.asset||'Belum diisi')}</dd>
    <dt>Keparahan</dt><dd>${labels[t.severity_level]}</dd><dt>Target respons</dt><dd>${sla[t.severity_level]}</dd>
    <dt>Kejadian</dt><dd>${esc(t.incident_date||'Tidak tercatat')}</dd><dt>Dilaporkan</dt><dd>${dateTime(t.reported_at)}</dd></dl>
    <h3>Kronologi</h3><p class="text">${esc(t.description)}</p>
    ${t.admin_response?`<h3>Tanggapan CSIRT</h3><p class="text">${esc(t.admin_response)}</p>`:''}
    ${t.download_url?'<button id="showCert">Lihat surat keterangan</button>':''}
    <h3>Riwayat penanganan</h3><div class="timeline">${t.events.map(ev=>`<article><b>${esc(ev.label)}</b><time>${dateTime(ev.created_at)}</time><p>${esc(ev.public_message)}</p></article>`).join('')}</div>
    <form id="follow"><label>Catatan tambahan<textarea required maxlength="3000" rows="3" placeholder="Tambahkan informasi untuk petugas"></textarea></label><button class="primary">Kirim catatan</button></form>`;
    $('#follow').onsubmit=e=>accessSubmit(e,async()=>{
        await api('/api/reports/'+encodeURIComponent(ref)+'/notes',{note:$('#follow textarea').value,csrf_token:portal.csrf_token});
        if(version===selectionVersion)await showTicket(ref);
        toast('Catatan ditambahkan ke riwayat.');
    });
    if(t.download_url)$('#showCert').onclick=()=>{
        $('#cert article').innerHTML=`<h2>CSIRT Provinsi Lampung</h2><p>Surat Keterangan Penanganan Insiden</p>
        <strong class="mono">${esc(ref)}</strong><h3>${esc(t.incident_title)}</h3>
        <p>Instansi pelapor — ${esc(t.agency_name)}</p><p>Dilaporkan pada ${dateTime(t.reported_at)}</p>
        <p>Status penanganan — ${status}</p><p>${esc(t.admin_response)}</p>
        ${portal.local?'<small>Simulasi lokal. Dokumen ini tidak berlaku sebagai surat resmi.</small>':''}`;
        $('#pdf').href=t.download_url;showDialog($('#cert'));
    };
}
$('#print').onclick=()=>window.print();
portalReady.then(data=>{if(data?.authenticated)openHistory().catch(reportError);});
window.addEventListener('panel',e=>{
    if(e.detail!=='lacak'||!portal?.authenticated)return;
    const ref=location.hash.split('/')[1];
    if(ref)showTicket(ref).catch(reportError);
    else openHistory().catch(reportError);
});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
setInterval(()=>{
    if(document.hidden||!portal?.authenticated||!selected||$('#view-lacak').hidden||
        $('#cert').open||$('#follow textarea')?.value||$('#private :focus'))return;
    showTicket(selected.ticket_ref,true).catch(reportError);
},30000);

// Percakapan tidak disimpan ke perangkat.
const historyAI=[];
const composer=$('#chat textarea');
const chats=$('#chats');
let contextTicket, canConnect=false, localModel=false;
function showEngine(data){
    canConnect=!!data.ok;
    $('#engine').classList.toggle('online',canConnect);
    localModel=!!data.local;
    $('#engine').textContent=canConnect?(localModel?'AI lokal':'9Router aktif'):'Panduan lokal';
    $('#aiMode').textContent=localModel?data.model+' berjalan di komputer ini. Pesan diproses tanpa 9Router.':
        data.ok?'9Router aktif — '+data.model+'. Pesan dikirim ke server AI.':(data.error||'AI tidak tersedia.')+' Jawaban mengikuti panduan tetap.';
}
health.then(showEngine);
window.addEventListener('session-cleared',()=>{
    contextTicket=null;historyAI.length=0;composer.value='';
});
$$('#examples button').forEach(button=>button.onclick=()=>{composer.value=button.textContent;composer.focus();});
$('#linked').addEventListener('click',e=>{
    const ref=e.target.closest('button')?.dataset.ticket;
    if(!ref)return;
    e.stopPropagation();
    if($('#chat button').disabled){toast('Tunggu jawaban sebelum berpindah tiket.');return;}
    contextTicket=ref;
    historyAI.length=0;
    chats.replaceChildren();
    const info=document.createElement('p');
    info.textContent='Konteks aktif — '+ref+'. Hanya tingkat keparahan dan status yang disertakan.';
    chats.append(info);composer.focus();
});
function classify(text){
    if(/ransom|terenkripsi/i.test(text))return 'Ransomware';
    if(/phish|email|tautan|surel/i.test(text))return 'Phishing';
    if(/malware|virus/i.test(text))return 'Malware';
    if(/bocor|kebocoran/i.test(text))return 'Kebocoran data';
    if(/situs|gangguan|lambat|akses/i.test(text))return 'Gangguan layanan';
    return 'Lainnya';
}
function localReply(text){
    if(/tiket|lacak/i.test(text)){
        const t=tickets.find(item=>item.ticket_ref===contextTicket);
        return t?'Tiket '+t.ticket_ref+' berada pada tahap '+stage(t)+'. Buka detail untuk membaca tanggapan.':'Buka Lacak Tiket, masukkan email pelapor, lalu verifikasi dengan kode enam digit.';
    }
    const tips={
        Phishing:'Jangan buka tautan atau lampiran. Simpan bukti email dan beri tahu pengelola akun.',
        Ransomware:'Segera hubungi tim TI. Pisahkan perangkat terdampak dari jaringan sesuai prosedur instansi dan pertahankan bukti.',
        Malware:'Hubungi tim TI dan hentikan penggunaan perangkat yang terdampak.',
        'Kebocoran data':'Segera hubungi petugas keamanan. Jangan sertakan salinan data yang bocor dalam laporan.',
        'Gangguan layanan':'Catat alamat layanan, waktu gangguan, dan pesan kesalahan yang muncul.'
    };
    return (tips[classify(text)]||'Catat waktu kejadian, layanan terdampak, dan gejalanya.')+' Anda dapat memindahkan kronologi ke formulir, lalu memeriksanya sebelum dikirim.';
}
function pushMessage(role,text){
    const el=document.createElement('div');
    el.className=role==='user'?'mine':'bot';
    el.innerHTML=`<b>${role==='user'?'Anda':'Asisten CSIRT'}</b><p>${esc(text)}</p>`;
    chats.append(el);chats.scrollTop=chats.scrollHeight;return el;
}
function applyDraft(text){
    $('#submission').hidden=false;
    $('#success').hidden=true;
    const category=classify(text);
    if(!fields.incident_title.value)fields.incident_title.value=category==='Lainnya'?text.split('\n')[0].slice(0,120):'Indikasi '+category.toLowerCase();
    if(!fields.category.value)fields.category.value=category;
    const description=fields.description;
    if(!description.value.includes(text)){
        const merged=[description.value,text].filter(Boolean).join('\n');
        if(merged.length>description.maxLength){toast('Draf terlalu panjang. Salin bagian yang diperlukan.');return;}
        description.value=merged;
    }
    saveDraft();progress();location.hash='lapor';
    toast('Draf ditambahkan. Periksa detail dan tingkat keparahan.');
}
composer.onkeydown=e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('#chat').requestSubmit();}
};
$('#chat').onsubmit=async e=>{
    e.preventDefault();
    const text=composer.value.trim(), send=$('#chat button');
    if(!text||send.disabled)return;
    const version=sessionVersion;
    pushMessage('user',text);composer.value='';send.disabled=true;
    const waiting=pushMessage('assistant','Sedang menyusun jawaban…');
    historyAI.push({role:'user',content:text});
    let answer;
    try{
        await Promise.all([health,portalReady]);
        if(version!==sessionVersion)return;
        if(!canConnect){
            const status=await api('/api/ai/health?mode=indicator');
            if(version!==sessionVersion)return;
            showEngine(status);
            if(status.ok&&!status.local){
                // Jangan teruskan percakapan yang dimulai saat pengguna berada dalam mode lokal.
                historyAI.length=0;
                if(!composer.value)composer.value=text;
                pushMessage('assistant','9Router sudah terhubung. Kirim ulang pesan jika Anda ingin meneruskannya ke server AI.');
                return;
            }
        }
        if(canConnect&&portal)answer=await api('/api/ai/chat',{
            messages:historyAI.slice(-9),local:localModel,ticket:contextTicket,csrf_token:portal.csrf_token
        });
    }catch(error){
        showEngine({ok:false,error:error.message||'AI tidak merespons.'});
    }finally{waiting.remove();send.disabled=false;}
    if(version!==sessionVersion)return;
    const reply=answer?.reply||localReply(text);
    const el=pushMessage('assistant',reply);
    historyAI.push({role:'assistant',content:reply});
    if(historyAI.length>10)historyAI.splice(0,2);
    const draft=historyAI.filter(m=>m.role==='user').map(m=>m.content).join('\n');
    el.insertAdjacentHTML('beforeend',`<small>${esc(answer?.model||'Panduan lokal')}</small><div class="actions"><button>Salin jawaban</button><button>Terapkan ke formulir laporan</button><a href="#lacak${contextTicket?'/'+encodeURIComponent(contextTicket):''}">Buka detail tiket</a></div>`);
    el.querySelector('button').onclick=()=>copyText(reply);
    el.querySelector('button:nth-child(2)').onclick=()=>applyDraft(draft);
    chats.scrollTop=chats.scrollHeight;composer.focus();
};
