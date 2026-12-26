'use strict';

const db=require('../config/db');
const {generateCertificatePdf}=require('../utils/certificate');
const fs=require('node:fs/promises');
const PublicError=require('./publicError');
const states={
    NEW:['Pending','PENDING','Baru'],
    INVESTIGATING:['Approved','ACCEPTED','Investigasi'],
    MITIGATING:['Approved','ACCEPTED','Mitigasi'],
    RESOLVED:['Approved','ACCEPTED','Selesai'],
    REJECTED:['Rejected','REJECTED','Ditolak']
};
function note(value){
    if(typeof value!=='string'||value.length>3000)throw new PublicError(400,'Batas catatan 3.000 karakter.');
    return value.trim();
}
async function log(conn,id,event){
    await conn.execute("INSERT INTO audit_logs(incident_id,actor_type,action,outcome,created_at) VALUES (?,'admin',?,'SUCCESS',UTC_TIMESTAMP())",[id,event]);
}
exports.update=async body=>{
    let generated;
    try{
        return await db.withTransaction(async conn=>{
            const [[row]]=await conn.execute('SELECT * FROM incidents WHERE id=? FOR UPDATE',[body.id]);
            if(!row)throw new PublicError(404,'Laporan tidak ditemukan.');
            if(body.version!==undefined&&Number(body.version)!==row.row_version)
                throw new PublicError(409,'Tiket berubah. Buka ulang sebelum menyimpan.');
            const version=row.row_version+1;
            if(typeof body.archive==='boolean'){
                await conn.execute('UPDATE incidents SET archived_at=IF(?,UTC_TIMESTAMP(),NULL),row_version=? WHERE id=?',[body.archive,version,row.id]);
                await log(conn,row.id,body.archive?'ARCHIVED':'RESTORED');
                return {version};
            }
            const state=body.handling_status??({Pending:'NEW',Approved:'RESOLVED',Rejected:'REJECTED'})[body.status];
            if(typeof state!=='string'||!Object.hasOwn(states,state))throw new PublicError(400,'Status tidak valid.');
            const [legacy,review,label]=states[state];
            const notes=note(body.admin_notes??row.admin_notes??'');
            const response=note(body.admin_response??row.admin_response??'');
            let approval=row.approval_version;
            const changed=row.handling_status!==state;
            const publish=changed||response!==(row.admin_response||'');
            if(publish){
                await conn.execute("UPDATE certificates SET state='REVOKED',revoked_at=UTC_TIMESTAMP() WHERE incident_id=? AND state='ISSUED'",[row.id]);
                if(state==='RESOLVED'){
                    if(!row.ticket_ref||!row.reporter_id)throw new PublicError(409,'Migrasikan laporan lama sebelum menerbitkan surat.');
                    generated=await generateCertificatePdf(row,response);
                    approval++;
                    await conn.execute("INSERT INTO certificates (incident_id,approval_version,state,storage_key,issued_at) VALUES (?,?,'ISSUED',?,UTC_TIMESTAMP())",[row.id,approval,generated.key]);
                }
            }
            await conn.execute(`UPDATE incidents SET status=?,review_status=?,handling_status=?,admin_notes=?,
                admin_response=?,reviewed_at=UTC_TIMESTAMP(),approval_version=?,row_version=? WHERE id=?`,
                [legacy,review,state,notes,response,approval,version,row.id]);
            const message=publish?['Status penanganan — '+label,response].filter(Boolean).join('\n'):null;
            await conn.execute(`INSERT INTO incident_events
                (incident_id,event_type,from_state,to_state,internal_note,public_message,created_at)
                VALUES (?,?,?,?,?,?,UTC_TIMESTAMP())`,[row.id,publish&&state==='RESOLVED'?'RESOLVED':'REVIEW',row.handling_status,state,notes,message]);
            await log(conn,row.id,'REVIEW');
            return {version};
        });
    }catch(err){
        if(generated)await fs.unlink(generated.file).catch(()=>{});
        throw err;
    }
};
