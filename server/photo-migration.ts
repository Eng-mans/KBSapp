import {APIError,base,decodeFields,document,encode,ownerEmail} from './firebase-rest';
import {owner,requireOrigin,read,write,json,googleJSON,type DriveEnv} from './maintenance-vault';
import {body,lock,verify,sha} from './media-integrity';
import {firebaseFailure} from './maintenance-errors';
import {photoBytes,saveDelivery,type StoredPhoto} from './photo-store';
import {PHOTO_JOB,photoReference,inlinePhoto} from '../src/photo-reference';
const ROOT='https://www.googleapis.com/drive/v3/files',MEDIA_ROOT='1PyViAuBbu4Pee_rHlB4jyIVsDj5oA2Lt',FIELDS='id,name,size,mimeType,sha256Checksum,trashed,shared,parents';
type Target={materialId:string;photoId:string;hash:string;inlineBytes:number};
type Job={job:string;owner:string;targets:Target[];done:Record<string,{driveId:string;url:string;size:number;mime:string;hash:string}>;completed?:boolean};
const slot=(target:Target)=>target.materialId+':'+target.photoId;
async function firestore(url:string,token:string,data:unknown){const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(45000),cache:'no-store'});if(!r.ok)throw await firebaseFailure(r,'photo-migration');return r.json() as Promise<any>}
async function materials(uid:string,token:string):Promise<{id:string;photos?:any[]}[]>{const rows=await firestore(base+'/users/'+uid+':runQuery',token,{structuredQuery:{from:[{collectionId:'materials'}],select:{fields:[{fieldPath:'photos'}]},limit:10001}});if(!Array.isArray(rows)||rows.some(r=>r.error)||rows.filter(r=>r.document).length>10000)throw new APIError(503,'photo-source','تعذر إكمال مراجعة الصور.');return rows.filter(r=>r.document&&!r.document.name.endsWith('/_state')).map(r=>({id:r.document.name.split('/').pop(),...decodeFields(r.document.fields||{})}));}
async function photoMeta(id:string,token:string){return googleJSON(ROOT+'/'+encodeURIComponent(id)+'?fields='+FIELDS,{headers:{Authorization:'Bearer '+token}})}
async function folder(env:DriveEnv,uid:string,token:string){
 return lock(env,'photo-folder-'+uid,async()=>{
  const root=await photoMeta(MEDIA_ROOT,token);if(root.trashed||root.shared||root.mimeType!=='application/vnd.google-apps.folder')throw new APIError(409,'photo-folder','مجلد KBS Media غير متاح أو مشارك؛ لم تُحذف صور.');
  const saved=await read<{id:string}>(env,'photo-folder/'+uid);if(saved){const meta=await photoMeta(saved.id,token);if(meta.trashed||meta.shared||!meta.parents?.includes(MEDIA_ROOT))throw new APIError(409,'photo-folder','مجلد الصور تغير؛ الصور الأصلية محفوظة.');return saved.id}
  const found=await googleJSON(ROOT+'?'+new URLSearchParams({q:`trashed=false and '${MEDIA_ROOT}' in parents and appProperties has { key='kbsPhotoJob' and value='${PHOTO_JOB}' }`,fields:'files(id)',pageSize:'2'}),{headers:{Authorization:'Bearer '+token}});
  if(found.files?.length>1)throw new APIError(409,'photo-folder','يوجد مجلد صور مكرر؛ لم تُحذف صور.');
  const id=found.files?.[0]?.id||(await googleJSON(ROOT+'?fields=id',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({name:'صور الخامات',mimeType:'application/vnd.google-apps.folder',parents:[MEDIA_ROOT],appProperties:{kbsPhotoJob:PHOTO_JOB}})})).id;
  await write(env,'photo-folder/'+uid,{id});return id;
 });
}
async function ensureFile(env:DriveEnv,uid:string,token:string,image:Awaited<ReturnType<typeof photoBytes>>){
 return lock(env,'photo-file-'+uid+'-'+image.hash,async()=>{
  const parent=await folder(env,uid,token),key='photo-file/'+uid+'/'+image.hash,saved=await read<{id:string}>(env,key);let file:any;
  if(saved)file=await photoMeta(saved.id,token);
  else{
   const found=await googleJSON(ROOT+'?'+new URLSearchParams({q:`trashed=false and '${parent}' in parents and appProperties has { key='kbsPhotoHash' and value='${image.hash}' }`,fields:'files(id)',pageSize:'2'}),{headers:{Authorization:'Bearer '+token}});if(found.files?.length>1)throw new APIError(409,'photo-duplicate','توجد نسخة صورة مكررة؛ الأصل محفوظ.');
   if(found.files?.[0])file=await photoMeta(found.files[0].id,token);
   else{
    const session=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Upload-Content-Type':image.mime,'X-Upload-Content-Length':String(image.bytes.length)},body:JSON.stringify({name:'KBS-'+image.hash.slice(0,16)+'.'+({ 'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[image.mime]||'jpg'),parents:[parent],appProperties:{kbsPhotoJob:PHOTO_JOB,kbsPhotoHash:image.hash,kbsPhotoOwner:uid}}),signal:AbortSignal.timeout(30000)});
    if(!session.ok)throw new APIError(503,'photo-upload','تعذر بدء نقل الصورة.');let target:URL;try{target=new URL(session.headers.get('location')||'')}catch{throw new APIError(503,'photo-upload','تعذر بدء نقل الصورة.')}
    if(target.origin!=='https://www.googleapis.com'||!target.pathname.startsWith('/upload/drive/v3/files'))throw new APIError(503,'photo-upload','عنوان الرفع غير صالح.');
    const uploaded=await googleJSON(target.href,{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':image.mime},body:new Blob([image.bytes as Uint8Array<ArrayBuffer>],{type:image.mime})});file=await photoMeta(uploaded.id,token);
   }
  }
  if(file.trashed||file.shared||!file.parents?.includes(parent)||file.mimeType!==image.mime)throw new APIError(409,'photo-verify','نسخة الصورة غير متاحة بصورة خاصة؛ الأصل محفوظ.');
  await verify(file,image.hash,image.bytes.length,token);
  // Byte-level download validation is mandatory, including when metadata reports a checksum.
  const downloaded=await fetch(ROOT+'/'+encodeURIComponent(file.id)+'?alt=media',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000),cache:'no-store'});if(!downloaded.ok)throw new APIError(503,'photo-verify','تعذر التحقق من تنزيل الصورة.');
  const blob=await body(new Request('https://internal.invalid',{method:'POST',body:downloaded.body,duplex:'half'} as RequestInit),1024*1024);
  if(blob.size!==image.bytes.length||await sha(await blob.arrayBuffer())!==image.hash)throw new APIError(409,'photo-verify','نسخة الصورة لا تطابق الأصل؛ الأصل محفوظ.');
  await write(env,key,{id:file.id});
  return file;
 });
}
const identities=new Map<string,number>();
async function driveOwner(token:string){
 if(typeof token!=='string'||token.length<20||token.length>4096)throw new APIError(401,'photo-consent','وافق على اتصال Google لمرة واحدة.');
 const key=await sha(new TextEncoder().encode(token).buffer);if((identities.get(key)||0)>Date.now())return;
 const result=await googleJSON('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)',{headers:{Authorization:'Bearer '+token}});
 if(result.user?.emailAddress?.toLowerCase()!==ownerEmail)throw new APIError(403,'photo-account','اختار حساب '+ownerEmail+' لحفظ الصور.');
 if(identities.size>5)identities.clear();identities.set(key,Date.now()+300000);
}
function summary(job:Job){return {job:PHOTO_JOB,total:job.targets.length,transferred:Object.keys(job.done).length,remaining:job.targets.length-Object.keys(job.done).length,completed:!!job.completed,folderUrl:job.completed?'https://drive.google.com/drive/folders/'+MEDIA_ROOT:''}}
export async function photoMigrationEndpoint(request:Request,env:DriveEnv){
 if(request.method!=='POST')throw new APIError(405,'method','طريقة الطلب غير متاحة.');requireOrigin(request);const principal=await owner(request),uid=principal.identity.uid,key='photo-migration/'+uid+'/'+PHOTO_JOB;
 const input=JSON.parse(await(await body(request,8192)).text());if(input.job!==PHOTO_JOB)throw new APIError(400,'photo-job','طلب نقل الصور غير صالح.');
 const action=new URL(request.url).pathname.split('/').pop();if(!['status','move'].includes(action||''))throw new APIError(404,'route','المسار غير موجود.');
 return lock(env,'photo-job-'+uid,async()=>{
  let job=await read<Job>(env,key);
  if(!job){
   const rows=await materials(uid,principal.token),targets:Target[]=[];
   for(const record of rows)for(const photo of record.photos||[]){if(!inlinePhoto(photo.src))continue;if(typeof photo.id!=='string'||!photo.id||photo.id.length>200)throw new APIError(409,'photo-id','معرّف إحدى الصور غير صالح؛ لم تُحذف صور.');const image=await photoBytes(photo.src);targets.push({materialId:record.id,photoId:photo.id,hash:image.hash,inlineBytes:new TextEncoder().encode(photo.src).length})}
   if(new Set(targets.map(slot)).size!==targets.length)throw new APIError(409,'photo-id','توجد معرّفات صور مكررة؛ لم تُحذف صور.');
   job={job:PHOTO_JOB,owner:uid,targets,done:{},completed:targets.length===0};await write(env,key,job);
  }
  if(job.owner!==uid||job.job!==PHOTO_JOB)throw new APIError(403,'photo-job','عملية نقل الصور تخص حسابًا آخر.');
  if(action==='status'||job.completed)return json({...summary(job),...(job.completed?{}:{targets:job.targets.filter(t=>!job!.done[slot(t)])})});
  const target=job.targets.find(t=>t.materialId===input.materialId&&t.photoId===input.photoId&&t.hash===input.hash);if(!target)throw new APIError(400,'photo-target','الصورة ليست ضمن عملية النقل المعتمدة.');
  if(job.done[slot(target)])return json({...summary(job),reused:true});
  await driveOwner(input.driveToken);
  const path=`users/${uid}/materials/${target.materialId}`,snapshot=await document(path,principal.token);if(!snapshot)throw new APIError(409,'photo-changed','الخامة تغيرت؛ الصور الأصلية محفوظة.');
  const record=decodeFields(snapshot.fields||{}),photo=record.photos?.find((p:any)=>p.id===target.photoId);if(!photo)throw new APIError(409,'photo-changed','الصورة تغيرت؛ لم يُستبدل أي تعديل جديد.');
  let image:Awaited<ReturnType<typeof photoBytes>>;
  if(inlinePhoto(photo.src))image=await photoBytes(photo.src);
  else{
   const ref=photoReference(photo.src),cached=ref&&ref.owner===uid&&ref.hash===target.hash?await read<StoredPhoto>(env,'photo-delivery/'+uid+'/'+target.hash):null;
   if(!cached)throw new APIError(409,'photo-changed','الصورة تغيرت؛ لم يُستبدل أي تعديل جديد.');image=await photoBytes('data:'+cached.mime+';base64,'+cached.data);
  }
  if(image.hash!==target.hash)throw new APIError(409,'photo-changed','الصورة تغيرت منذ بدء النقل؛ لم يُحذف الأصل الجديد.');
  const file=await ensureFile(env,uid,input.driveToken,image),src=await saveDelivery(env,uid,{data:image.data,mime:image.mime,size:image.bytes.length,sha256:image.hash,driveId:file.id});
  // Refresh only the record being changed; preserve unrelated fields and all other photos.
  const current=await document(path,principal.token),state=await document(`users/${uid}/materials/_state`,principal.token);if(!current||!state)throw new APIError(409,'photo-state','تعذر تأكيد إصدار الخامة؛ الأصل محفوظ.');
  const data=decodeFields(current.fields||{}),photos=[...(data.photos||[])],index=photos.findIndex((p:any)=>p.id===target.photoId);if(index<0)throw new APIError(409,'photo-changed','الصورة تغيرت أثناء النقل.');
  const fresh=photos[index];if(inlinePhoto(fresh.src)){if((await photoBytes(fresh.src)).hash!==target.hash)throw new APIError(409,'photo-changed','الصورة تغيرت أثناء النقل؛ الأصل الجديد محفوظ.');}
  else{const ref=photoReference(fresh.src);if(!ref||ref.owner!==uid||ref.hash!==target.hash)throw new APIError(409,'photo-changed','تغير ربط الصورة أثناء النقل.');}
  const descriptor={id:file.id,url:'https://drive.google.com/file/d/'+encodeURIComponent(file.id)+'/view',sha256:image.hash,size:image.bytes.length,mime:image.mime,verifiedAt:new Date().toISOString()};
  photos[index]={...fresh,src,drive:descriptor};
  const resource=base.replace('https://firestore.googleapis.com/v1/','');
  await firestore(base+':commit',principal.token,{writes:[{update:{name:resource+'/'+path,fields:{photos:encode(photos)}},updateMask:{fieldPaths:['photos']},currentDocument:{updateTime:current.updateTime}},{update:{name:resource+`/users/${uid}/materials/_state`,fields:{revision:{integerValue:String(Number(decodeFields(state.fields||{}).revision||0)+1)}}},updateMask:{fieldPaths:['revision']},currentDocument:{updateTime:state.updateTime},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]}]});
  job.done[slot(target)]={driveId:file.id,url:src,size:image.bytes.length,mime:image.mime,hash:image.hash};
  if(Object.keys(job.done).length===job.targets.length){
   const freshRows=await materials(uid,principal.token);for(const item of job.targets){const found=freshRows.find((r:any)=>r.id===item.materialId)?.photos?.find((p:any)=>p.id===item.photoId),ref=found&&photoReference(found.src);if(!ref||ref.owner!==uid||ref.hash!==item.hash)throw new APIError(409,'photo-final-check','لم تكتمل المراجعة النهائية؛ النسخ المنقولة محفوظة.');}
   job.completed=true;console.info('kbs-photo-migration-complete',{completed:true,total:job.targets.length,transferred:Object.keys(job.done).length,inlineBytesRemoved:job.targets.reduce((sum,t)=>sum+t.inlineBytes,0),remainingInlinePhotos:freshRows.reduce((sum:any,r:any)=>sum+(r.photos||[]).filter((p:any)=>inlinePhoto(p.src)).length,0)});
  }
  await write(env,key,job);return json(summary(job));
 });
}
