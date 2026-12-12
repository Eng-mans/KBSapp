import {APIError} from './firebase-rest';
import {read,write,googleJSON,type DriveEnv} from './maintenance-vault';
import {mediaAccess} from './media-access';
import {driveToken} from './media-drive';
import {body,lock,meta,verify,sha} from './media-integrity';
import {mediaURL} from '../src/media-model';
import type {MediaFile} from './media-files';
type Copy=MediaFile&{experimentId:string;exportedAt:string;updatedAt:string;sourceId:string};
const valid=(s:unknown)=>typeof s==='string'&&/^[\w-]{1,150}$/.test(s);
const result=(f:Copy|null)=>f?{attachment:{id:f.id,url:mediaURL(f.id)+'?v='+f.sha256,name:f.name,mime:f.mime,size:f.size,sha256:f.sha256},updatedAt:f.updatedAt,exportedAt:f.exportedAt}:null;
export async function operatingCopy(request:Request,env:DriveEnv){
 if(request.method!=='POST')throw new APIError(405,'method','طريقة الطلب غير متاحة.');
 let b:any;try{b=JSON.parse(await(await body(request,8192)).text())}catch{throw new APIError(400,'input','بيانات التصدير غير صالحة.')}
 if(!valid(b.experimentId)||b.sourceId!==undefined&&!valid(b.sourceId))throw new APIError(400,'input','مرجع التجربة غير صالح.');
 const a=await mediaAccess(request,'experiments',!!b.sourceId),digest=await sha(new TextEncoder().encode(a.owner+':operating:'+b.experimentId).buffer),id=[digest.slice(0,8),digest.slice(8,12),digest.slice(12,16),digest.slice(16,20),digest.slice(20,32)].join('-'),key='automatic/files/'+id;
 if(!b.sourceId)return result(await read<Copy>(env,key));
 if(typeof b.number!=='string'||b.number.length>60||typeof b.year!=='string'||!/^\d{4}$/.test(b.year)||typeof b.exportedAt!=='string'||!Number.isFinite(Date.parse(b.exportedAt))||Date.parse(b.exportedAt)>Date.now()+600000)throw new APIError(400,'input','راجع رقم التجربة وتاريخ الجهاز.');
 return lock(env,'operating-'+id,async()=>{
  let old=await read<Copy>(env,key);
  if(old?.owner!==undefined&&old.owner!==a.owner)throw new APIError(403,'access','الملف غير متاح.');
  const token=await driveToken(env,a.owner);
  const cleanup=async(f:Copy)=>{if(f.sourceId!==f.id){const source=await read<MediaFile>(env,'automatic/files/'+f.sourceId);if(source?.owner===a.owner&&source.driveId&&source.driveId!==f.driveId)await googleJSON('https://www.googleapis.com/drive/v3/files/'+source.driveId,{method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({trashed:true})})}};
  if(old?.completed&&old.sourceId===b.sourceId){await cleanup(old);return result(old)}
  const source=await read<MediaFile>(env,'automatic/files/'+b.sourceId);
  if(!source||source.owner!==a.owner||!source.completed||!source.driveId||source.mime!=='application/pdf'||source.size>15*1024*1024||source.context.section!=='experiments'||source.context.category!=='ظروف التشغيل'||source.context.record!==(b.number+' - '+b.year))throw new APIError(409,'pending','نسخة الظروف لم تكتمل على Drive بعد.');
  if(old?.completed&&Date.parse(old.exportedAt)>=Date.parse(b.exportedAt)){await cleanup({...old,sourceId:b.sourceId});return{...result(old),superseded:true}}
  await verify(await meta(source.driveId,token),source.sha256,source.size,token);
  const name='ظروف تشغيل تجربة '+b.number.replace(/[\x00-\x1f/\\]/g,'-')+'-'+b.year+'.pdf';
  if(!old?.driveId){await googleJSON('https://www.googleapis.com/drive/v3/files/'+source.driveId,{method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({name})})}
  else{
   const response=await fetch('https://www.googleapis.com/drive/v3/files/'+source.driveId+'?alt=media',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(60000)});
   if(!response.ok)throw new APIError(503,'drive-read','تعذر تجهيز نسخة الظروف.');const content=await body(new Request('https://internal.invalid',{method:'POST',body:response.body,duplex:'half'} as RequestInit),15*1024*1024);
   if(content.size!==source.size||await sha(await content.arrayBuffer())!==source.sha256)throw new APIError(409,'copy-verify','نسخة الظروف غير مطابقة.');
   const boundary='kbs-'+crypto.randomUUID(),payload=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify({name})+'\r\n--'+boundary+'\r\nContent-Type: application/pdf\r\n\r\n',content,'\r\n--'+boundary+'--\r\n']);
   const updated=await fetch('https://www.googleapis.com/upload/drive/v3/files/'+old.driveId+'?uploadType=multipart',{method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'multipart/related; boundary='+boundary},body:payload,signal:AbortSignal.timeout(60000)});
   if(!updated.ok)throw new APIError(503,'drive-upload','تعذر تحديث نسخة الظروف؛ النسخة الجديدة محفوظة لإعادة المحاولة.');
  }
  const current:Copy={...source,id,driveId:old?.driveId||source.driveId,name,experimentId:b.experimentId,exportedAt:b.exportedAt,updatedAt:new Date().toISOString(),sourceId:b.sourceId};
  await verify(await meta(current.driveId!,token),current.sha256,current.size,token);await write(env,key,current);await cleanup(current);return result(current);
 });
}
