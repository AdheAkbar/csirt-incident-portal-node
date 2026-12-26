'use strict';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[char]);
const paths = {
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
    user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
    file:'M14 2H5v20h14V7l-5-5v6h5M9 12h6m-6 4h5',
    shield:'M12 2 3 6v6q1 7 9 10 8-3 9-10V6ZM8 12l3 3 5-6',
    spark:'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9m8-3v7m-3-3h6m-1 12v4m-2-2h4',
    menu:'M3 6h18M3 12h18M3 18h18', close:'m6 6 12 12M6 18 18 6', check:'M4 12l5 5L20 6',
    clock:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 6v6l4 2',
    phone:'M7 3H4Q2 3 3 8q3 11 15 13 3 0 3-2v-4l-5-2-3 3q-3-2-5-5l2-3z',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
    arrow:'M4 12h16m-6-6 6 6-6 6', right:'m9 6 6 6-6 6', upload:'M12 16V3M6 9l6-6 6 6M3 15v6h18v-6',
    folder:'M2 5h8l2 3h10v12H2z', chart:'M4 20V9m8 11V3m8 17v-6',
    inbox:'M3 13 6 4h12l3 9v7H3zm0 0h5l2 3h4l2-3h5', building:'M4 21V3h12v18M8 7h4m-4 4h4m-4 4h4m4-5h5v11H2',
    clip:'M8 6h8V2H8zM8 4H4v18h16V4h-4M8 11h8m-8 5h5',
    exit:'M11 3H4v18h7m-1-9h12m-6-6 6 6-6 6', copy:'M9 9h12v12H9zM5 15H3V3h12v2',
    mail:'M3 5h18v14H3zm0 1 9 7 9-7', edit:'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4',
    send:'M3 4l18 8-18 8 3-8zm3 8h14', info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.5'
};
const icon = key => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
const labels = {Critical:'Kritis', High:'Tinggi', Medium:'Sedang', Low:'Rendah'};
const sla = {Critical:'15 menit', High:'1 jam', Medium:'4 jam', Low:'24 jam'};
const stages = {NEW:'Baru', INVESTIGATING:'Investigasi', MITIGATING:'Mitigasi', RESOLVED:'Selesai'};
const stage = item => item.review_status==='REJECTED' ? 'Ditolak' :
    stages[item.handling_status] || (item.review_status==='ACCEPTED' ? 'Investigasi' : 'Baru');
const dateTime = value => new Date(value).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'})+' WIB';
const routes = {lapor:'Lapor Insiden', lacak:'Lacak Tiket', asisten:'Asisten AI', panduan:'Panduan', admin:'Panel Admin'};
const adminPage = !!$('#view-admin');
const href = name => name==='admin' ? '/masuk-admin' : (adminPage ? '/lapor' : '')+'#'+name;
const navLinks = Object.entries(routes).map(([key,title])=>
    `<a class="segmented-btn" data-view="${key}" href="${href(key)}">${title}</a>`).join('');
$('header').innerHTML = `<div class="top">
  <a class="brand" href="/lapor"><img src="/assets/siger.svg" width="32" height="36" alt="">CSIRT Lampung</a>
  <nav class="segmented-track" aria-label="Navigasi utama">${navLinks}</nav>
  <div class="actions">
    <button class="searchKey" id="openSearch" aria-label="Pencarian cepat">${icon('search')}<kbd>⌘ K</kbd></button>
    <a class="engine" href="${href('asisten')}" id="engine">Asisten</a>
    <button id="menu" aria-label="Buka menu" aria-controls="drawer" aria-expanded="false">${icon('menu')}</button>
  </div>
</div>`;
document.body.insertAdjacentHTML('beforeend',`
<dialog id="drawer"><div class="row"><strong>Menu</strong><button data-close aria-label="Tutup menu">${icon('close')}</button></div><nav>${navLinks.replaceAll('segmented-btn','mobile-link')}</nav></dialog>
<dialog id="search" aria-label="Pencarian cepat"><div class="row">${icon('search')}<input aria-label="Cari halaman atau tiket" placeholder="Cari halaman atau tiket…" autofocus><button data-close aria-label="Tutup pencarian">${icon('close')}</button></div><div id="matches"></div></dialog>
<div class="toast" role="status" aria-live="polite" hidden></div>`);
$$('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
let notice;
function toast(text, undo) {
    clearTimeout(notice);
    const box=$('.toast');
    box.hidden=false;
    box.textContent=text;
    if(undo) {
        const button=document.createElement('button');
        button.textContent='Urungkan';
        button.onclick=()=>{box.hidden=true;undo();};
        box.append(button);
    }
    notice=setTimeout(()=>box.hidden=true,undo?9000:4200);
}
async function copyText(value){
    try{await navigator.clipboard.writeText(value);toast('Teks disalin.');}
    catch {toast('Pilih teks lalu salin dengan Ctrl+C.');}
}
async function api(url, data, signal) {
    const opts={cache:'no-store',signal,redirect:'error'};
    if(data!==undefined){
        opts.method='POST';
        opts.body=data instanceof FormData ? data : JSON.stringify(data);
        if(!(data instanceof FormData)) opts.headers={'Content-Type':'application/json'};
    }
    let res;
    try{res=await fetch(url,opts);}
    catch(e){if(e.name==='AbortError')throw e;throw new Error('Koneksi terputus atau sesi berakhir. Muat ulang halaman.');}
    if(res.status===204)return {};
    const body=await res.json().catch(()=>({}));
    if(!res.ok) throw Object.assign(new Error(body.message||body.error||'Permintaan tidak dapat diproses.'),{status:res.status});
    return body;
}
function showDialog(dialog){
    if(dialog.open)return;
    const source=document.activeElement;
    dialog.showModal();
    dialog.addEventListener('close',()=>source?.focus(),{once:true});
}
document.addEventListener('click',e=>{
    const modal=e.target.closest('dialog');
    if(modal && (e.target.closest('[data-close],a') || e.target===modal)) modal.close();
});
$('#menu').onclick=()=>{showDialog($('#drawer'));$('#menu').setAttribute('aria-expanded','true');};
$('#drawer').onclose=()=>$('#menu').setAttribute('aria-expanded','false');
const searchInput=$('#search input');
function matches(){
    const q=searchInput.value.trim().toLowerCase();
    const entries=Object.entries(routes).map(([key,title])=>({title,url:href(key)}));
    for(const item of window.searchTickets||[]) entries.push({title:item.ticket_ref+'  '+item.incident_title,url:item.url});
    $('#matches').innerHTML=entries.filter(x=>x.title.toLowerCase().includes(q)).slice(0,15)
        .map(x=>`<a href="${esc(x.url)}">${esc(x.title)}${icon('right')}</a>`).join('')||'<p>Tidak ada hasil.</p>';
}
function search(){
    if($('dialog[open]'))return;
    searchInput.value='';matches();showDialog($('#search'));
}
$('#openSearch').onclick=search;
searchInput.oninput=matches;
document.addEventListener('keydown',e=>{
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search();}
    if(!$('#search').open)return;
    if(e.key==='Enter' && e.target===searchInput){e.preventDefault();$('#matches a')?.click();}
    if(['ArrowDown','ArrowUp'].includes(e.key)){
        e.preventDefault();
        const list=[searchInput,...$$('#matches a')];
        list[(list.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)+list.length)%list.length].focus();
    }
});
function navigate(){
    let key=location.hash.slice(1).split('/')[0];
    if(adminPage)key='admin';
    else if(!routes[key]||key==='admin')key='lapor';
    $$('.view-panel').forEach(el=>el.hidden=el.id!=='view-'+key);
    $$('[data-view]').forEach(link=>{
        if(link.dataset.view===key) link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
    });
    document.title=routes[key]+' — CSIRT Provinsi Lampung';
    if(location.hash==='#main')$('#main').focus();
    window.scrollTo(0,0);
    window.dispatchEvent(new CustomEvent('panel',{detail:key}));
}
if(!adminPage&&location.search)history.replaceState(null,'',location.pathname+(new URLSearchParams(location.search).has('email')?'#lacak':location.hash));
window.addEventListener('hashchange',navigate);
navigate();
const health=api('/api/ai/health?mode=indicator'+(adminPage?'&provider=router':'')).catch(()=>({ok:false})).then(data=>{
    $('#engine').classList.toggle('online',!!data.ok);
    $('#engine').textContent=data.ok?(data.local?'AI lokal':'9Router aktif'):'Panduan lokal';
    return data;
});
