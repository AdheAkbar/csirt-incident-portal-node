'use strict';

const csrf_token=$('[name=csrf_token]').value;
const caseForm=$('#caseForm');
const dialog=$('#dossier');
const tabs=$$('.studio-link');
const counts=(items,fn)=>items.filter(fn).length;
let records=[],page,active,charts=[],visible=[],chosen;
const update=(row,data)=>api('/admin/incidents/update',{id:row.id,version:row.row_version,csrf_token,...data});
function message(err){$('#studioError').textContent=err.message;}
async function load(){
    const data=await api('/admin/data');
    records=data.items;
    chosen=data.model;$('#modelForm select').value=chosen;
    window.searchTickets=records.map(t=>({...t,url:'#'+(t.archived_at?'archive':'inbox')+'/'+t.id}));
    $('#studioError').textContent='';
}
function draw(id,labels,values,colors){
    const el=document.getElementById(id);
    el.setAttribute('aria-label',labels.map((v,i)=>v+' '+values[i]).join(', '));
    charts.push(new Chart(el,{type:'bar',data:{labels,datasets:[{data:values,backgroundColor:colors,borderRadius:6,maxBarThickness:32}]},
        options:{maintainAspectRatio:false,animation:false,responsive:true,
            plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,ticks:{precision:0}},x:{grid:{display:false}}}}}));
}
function overview(items){
    const metrics=[
        ['Laporan aktif',counts(items,t=>!['Selesai','Ditolak'].includes(stage(t)))],
        ['Baru',counts(items,t=>stage(t)==='Baru')],
        ['Prioritas kritis',counts(items,t=>t.severity_level==='Critical'&&!['Selesai','Ditolak'].includes(stage(t)))],
        ['Selesai',counts(records,t=>stage(t)==='Selesai')]
    ];
    $('.metrics').innerHTML=metrics.map(([key,n])=>`<div>${key}<b>${n}</b></div>`).join('');
    draw('severityChart',Object.values(labels),Object.keys(labels).map(k=>counts(records,t=>t.severity_level===k)),['#d70015','#b25000','#0071e3','#1a7f37']);
    const names=[...Object.values(stages),'Ditolak'];
    draw('stageChart',names,names.map(s=>counts(records,t=>stage(t)===s)),'#0071e3');
}
function agencies(){
    const map=new Map();
    for(const row of records){
        const name=row.agency_name;
        if(!map.has(name))map.set(name,[name,0,0,0]);
        const stats=map.get(name);stats[1]++;
        if(stage(row)==='Selesai')stats[2]++;
        if(row.archived_at)stats[3]++;
    }
    return [...map.values()].sort((a,b)=>b[1]-a[1]);
}
function table(){
    const archived=page==='archive';
    const term=$('#find').value.trim().toLowerCase();
    visible=records.filter(t=>Boolean(t.archived_at)===archived&&(page==='dashboard'||(
        (!$('#severity').value||t.severity_level===$('#severity').value)&&
        (!$('#stage').value||stage(t)===$('#stage').value)&&
        [t.incident_title,t.agency_name,t.ticket_ref].join(' ').toLowerCase().includes(term))));
    const summary=page==='agencies';
    const titles=summary?['Instansi','Laporan','Selesai','Diarsipkan']:['Nomor dan judul','Instansi','Keparahan','Status'];
    $('thead').innerHTML='<tr>'+titles.map(h=>`<th scope="col">${h}</th>`).join('')+'</tr>';
    const list=page==='dashboard'?visible.slice(0,6):visible;
    const rows=summary?agencies().map(row=>`<tr>${row.map((value,index)=>`<td data-label="${titles[index]}">${esc(value)}</td>`).join('')}</tr>`):
        list.map(t=>`<tr><td><button class="link" data-id="${t.id}"><span class="mono">${esc(t.ticket_ref||'Laporan lama')}</span>${esc(t.incident_title)}</button>
        <time>${dateTime(t.reported_at)}</time></td><td>${esc(t.agency_name)}</td>
        <td class="${esc(t.severity_level)}"><i></i>${labels[t.severity_level]}</td><td><span class="tag">${stage(t)}</span></td></tr>`);
    $('tbody').innerHTML=rows.join('')||'<tr><td colspan="4">Belum ada laporan yang sesuai.</td></tr>';
    $('#csv').disabled=!rows.length;
}
function render(){
    const [hash,id]=location.hash.slice(1).split('/');
    const tab=tabs.find(t=>t.dataset.page===hash)||tabs.find(t=>t.dataset.page===$('.workspace').dataset.page)||tabs[0];
    page=tab.dataset.page;
    tabs.forEach(t=>t===tab?t.setAttribute('aria-current','page'):t.removeAttribute('aria-current'));
    $('#heading').textContent=tab.textContent;
    $('#overview').hidden=page!=='dashboard';
    $('#listing').hidden=!['archive','inbox'].includes(page);
    $('#integration').hidden=page!=='settings';
    $('.tablewrap').hidden=$('#csv').hidden=page==='settings';
    charts.forEach(c=>c.destroy());charts=[];
    if(page==='dashboard')overview(records.filter(t=>!t.archived_at));
    if(page!=='settings')table();
    else health.then(s=>$('#connection').textContent=s.ok?'9Router tersedia.':s.error||'Koneksi tidak tersedia.');
    if(id){
        history.replaceState(null,'','#'+page);
        openCase(id).catch(message);
    }
}
async function openCase(id){
    const item=records.find(t=>String(t.id)===String(id));
    if(!item)throw new Error('Tiket tidak tersedia.');
    const t=await api('/admin/incidents/'+item.token);
    active={...item,...t};
    $('#caseTitle').textContent=t.ticket_ref||'Laporan lama';
    $('#caseInfo').innerHTML=`<h2>${esc(t.incident_title)}</h2><dl>
        <dt>Pelapor</dt><dd>${esc(t.reporter_name)}<br>${esc(t.reporter_email)}</dd>
        <dt>Instansi</dt><dd>${esc(t.agency_name)}</dd><dt>Aset</dt><dd>${esc(t.asset||'Belum diisi')}</dd>
        <dt>Jenis</dt><dd>${esc(t.category||'Lainnya')}</dd><dt>Keparahan</dt><dd>${labels[t.severity_level]}</dd>
        <dt>Kejadian</dt><dd>${esc(t.incident_date||'Belum tercatat')}</dd></dl><p class="text">${esc(t.description)}</p>
        ${t.attachment?`<a href="/admin/evidence/${t.attachment}">Unduh bukti PDF</a>`:''}`;
    caseForm.elements.handling_status.value=t.review_status==='REJECTED'?'REJECTED':Object.hasOwn(stages,t.handling_status)?t.handling_status:t.review_status==='ACCEPTED'?'INVESTIGATING':'NEW';
    caseForm.elements.admin_notes.value=t.admin_notes||'';
    $('#response').value=t.admin_response||'';
    $('#caseError').textContent='';
    $('#draftInfo').textContent='Draf memakai jenis, tingkat keparahan, dan tahap penanganan. Periksa sebelum menyimpan.';
    $('#archive').textContent=item.archived_at?'Kembalikan':'Arsipkan';
    $('#events').innerHTML=t.events.map(ev=>`<article><time>${dateTime(ev.created_at)}</time>
        <p>${esc(ev.public_message||'Pembaruan internal')}</p>${ev.internal_note?`<small>Catatan internal — ${esc(ev.internal_note)}</small>`:''}</article>`).join('');
    showDialog(dialog);dialog.scrollTop=0;
}
async function refresh(){await load();render();}
$('tbody').onclick=e=>{const id=e.target.closest('[data-id]')?.dataset.id;if(id)openCase(id).catch(message);};
$('#find').oninput=$('#severity').onchange=$('#stage').onchange=table;
caseForm.onsubmit=async e=>{
    e.preventDefault();
    const button=caseForm.querySelector('[type=submit]');button.disabled=true;
    try{
        await update(active,Object.fromEntries(new FormData(caseForm)));
        dialog.close();toast('Perubahan disimpan.');await refresh();
    }catch(err){if(dialog.open)$('#caseError').textContent=err.message;else message(err);}
    finally{button.disabled=false;}
};
$('#archive').onclick=async()=>{
    const row=active,archive=!row.archived_at;
    try{
        const {version}=await update(row,{archive});
        dialog.close();
        toast(archive?'Tiket diarsipkan.':'Tiket dikembalikan.',async()=>{
            try{await update({...row,row_version:version},{archive:!archive});await refresh();}
            catch(err){message(err);}
        });
        await refresh();
    }catch(err){if(dialog.open)$('#caseError').textContent=err.message;else message(err);}
};
$('#draft').onclick=async()=>{
    const row=active,button=$('#draft');
    button.disabled=true;
    const label=caseForm.elements.handling_status.selectedOptions[0].textContent;
    $('#draftInfo').textContent='Menyiapkan draf…';
    const before=$('#response').value;
    let reply='Terima kasih atas laporan Anda. Tahap penanganan saat ini adalah '+label.toLowerCase()+'. Silakan periksa riwayat tiket untuk pembaruan atau kirim informasi tambahan melalui catatan pelapor.';
    let via='Draf lokal karena 9Router tidak tersedia.';
    try{
        const result=await api('/api/ai/chat',{csrf_token,purpose:'draft',model:chosen,
            messages:[{role:'user',content:`Tulis tanggapan singkat. Jenis insiden ${row.category||'umum'}, tingkat ${labels[row.severity_level]}, tahap ${label}.`}]});
        reply=result.reply;via='Draf 9Router menggunakan '+result.model+'.';
    }catch{/* Pertahankan draf lokal. */}
    finally{button.disabled=false;}
    if(row!==active||!dialog.open)return;
    const input=$('#response');
    const combined=[input.value,reply].filter(Boolean).join('\n\n');
    if(combined.length>3000||input.value!==before){$('#draftInfo').textContent='Tanggapan berubah atau terlalu panjang. Isi sebelumnya dipertahankan.';return;}
    input.value=combined;
    $('#draftInfo').textContent=via+' Periksa teks sebelum menyimpannya.';
};
$('#modelForm').onsubmit=async e=>{
    e.preventDefault();
    try{
        const data=await api('/admin/settings',{model:$('#modelForm select').value,csrf_token});
        chosen=data.model;toast('Model aktif disimpan.');
    }catch(err){message(err);}
};
$('#probe').onclick=async()=>{
    $('#connection').textContent='Menguji koneksi…';
    try{
        const data=await api('/api/ai/health?provider=router');
        $('#connection').textContent='9Router terhubung. Model aktif '+data.model+'.';
    }catch(err){$('#connection').textContent=err.message;}
};
$('#csv').onclick=()=>{
    const rows=page==='agencies'?[['Instansi','Laporan','Selesai','Diarsipkan'],...agencies()]:
        [['Nomor tiket','Judul','Instansi','Keparahan','Status','Waktu laporan'],...visible.map(t=>[
            t.ticket_ref,t.incident_title,t.agency_name,labels[t.severity_level],stage(t),dateTime(t.reported_at)
        ])];
    function cell(value){
        const text=String(value??'').replace(/"/g,'""');
        return '"'+(/^[\s]*[=+@-]/.test(text)?"'":'')+text+'"';
    }
    const blob=new Blob(['\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const link=document.createElement('a');link.download='csirt-'+page+'.csv';
    link.href=URL.createObjectURL(blob);link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
};
window.addEventListener('hashchange',()=>{if(!dialog.open)refresh().catch(message);});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
window.addEventListener('focus',()=>{if(!dialog.open&&page&&page!=='settings')refresh().catch(message);});
setInterval(()=>{
    if(!document.hidden&&!dialog.open&&page==='dashboard'&&!$('tbody :focus'))refresh().catch(message);
},60000);
refresh().then(()=>{const id=$('.workspace').dataset.edit;if(id)return openCase(id);}).catch(message);
