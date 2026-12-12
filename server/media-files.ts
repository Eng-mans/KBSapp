import {CHUNK_BYTES,MAX_MEDIA_BYTES,mediaSections,type MediaContext} from '../src/media-model';
import {APIError} from './firebase-rest';
import {read,write,seal,unseal,googleJSON,type DriveEnv} from './maintenance-vault';
import {lock,body,meta,verify} from './media-integrity';
import {mediaAccess} from './media-access';
import {driveToken,folderFor} from './media-drive';
export type MediaFile={id:string;owner:string;actor:string;context:MediaContext;name:string;mime:string;size:number;sha256:string;driveId?:string;uploadURL?:string;completed?:boolean;created:string};
const mimeTypes=new Set(['image/jpeg','image/png','image/webp','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','video/mp4','video/webm','video/ogg']);
const validID=(s:string)=>/^[a-f0-9-]{36}$/.test(s);
async function input(request:Request){const b=await body(request,8192);try{return JSON.parse(await b.text())}catch{throw new APIError(400,'input','بيانات المرفق غير صالحة.')}}
async function fileFor(env:DriveEnv,id:string){if(!validID(id))throw new APIError(404,'file','المرفق غير موجود.');const f=await read<MediaFile>(env,'automatic/files/'+id);if(!f)throw new APIError(404,'file','المرفق لم يُرفع بعد.');return f}
async function allowed(request:Request,f:MediaFile,edit=false){const a=await mediaAccess(request,f.context.section,edit,f.context.category==='تقارير الجودة'?'report':f.mime.startsWith('image/')?'photo':undefined);if(a.owner!==f.owner)throw new APIError(403,'access','المرفق غير متاح لهذا الحساب.');return a}
async function persist(env:DriveEnv,f:MediaFile){await write(env,'automatic/files/'+f.id,f)}
export async function mediaFiles(request:Request,env:DriveEnv){
 const url=new URL(request.url),action=url.pathname.split('/').pop()!;
 if(request.method==='GET'){
  if(!validID(action))throw new APIError(404,'file','المرفق غير موجود.');let grant:any;try{grant=await unseal(env,url.searchParams.get('key')||'','automatic-view')}catch{throw new APIError(401,'access','انتهت صلاحية العرض؛ افتح المرفق مرة أخرى.')}
  if(grant.id!==action||grant.expires<Date.now())throw new APIError(401,'access','انتهت صلاحية العرض.');
  const f=await fileFor(env,action);if(f.owner!==grant.owner||!f.completed||!f.driveId)throw new APIError(404,'file','المرفق غير متاح.');
  // Re-check membership on every stream/range request without exposing Firebase credentials in the URL.
  const access=await allowed(new Request(request.url,{headers:{Authorization:'Bearer '+grant.token}}),f);const token=await driveToken(env,access.owner);
  const range=request.headers.get('range');if(range&&!/^bytes=\d*-\d*$/.test(range))throw new APIError(416,'range','نطاق غير صالح.');
  const response=await fetch('https://www.googleapis.com/drive/v3/files/'+f.driveId+'?alt=media',{headers:{Authorization:'Bearer '+token,...(range?{Range:range}:{})},signal:AbortSignal.timeout(60000)});
  if(![200,206,416].includes(response.status))throw new APIError(503,'drive-read','تعذر فتح الملف على Drive.');
  const h=new Headers({'Content-Type':f.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Disposition':`inline; filename*=UTF-8''${encodeURIComponent(f.name)}`});
  for(const k of ['Content-Length','Content-Range','Accept-Ranges'])if(response.headers.has(k))h.set(k,response.headers.get(k)!);return new Response(response.body,{status:response.status,headers:h});
 }
 if(request.method!=='POST')throw new APIError(405,'method','طريقة الطلب غير متاحة.');
 if(!/^Bearer [^\s]+$/.test(request.headers.get('authorization')||''))throw new APIError(401,'login','سجّل الدخول أولًا.');
 if(action==='start'){
  const value=await input(request),c=value.context as MediaContext;
  if(!validID(value.id||'')||!c||!mediaSections.includes(c.section)||Object.values(c).some(x=>typeof x!=='string'||x.length>200)||typeof value.name!=='string'||!value.name.trim()||value.name.length>200||/[\x00-\x1f]/.test(value.name)||!mimeTypes.has(value.mime)||!Number.isInteger(value.size)||value.size<1||value.size>MAX_MEDIA_BYTES||!/^[a-f0-9]{64}$/.test(value.sha256||''))throw new APIError(400,'input','نوع الملف أو حجمه أو بياناته غير صالحة.');
  const a=await mediaAccess(request,c.section,true);
  return lock(env,'automatic-folders-'+a.owner,async()=>{
   let f=await read<MediaFile>(env,'automatic/files/'+value.id);if(f){if(f.owner!==a.owner||f.sha256!==value.sha256||f.size!==value.size||f.mime!==value.mime||JSON.stringify(f.context)!==JSON.stringify(c))throw new APIError(409,'file-conflict','تغير الملف أثناء الرفع.');}
   else{f={id:value.id,owner:a.owner,actor:a.uid,context:c,name:value.name,mime:value.mime,size:value.size,sha256:value.sha256,created:new Date().toISOString()};await persist(env,f)}
   if(f.completed)return {completed:true};const token=await driveToken(env,a.owner);
   if(f.driveId){try{const existing=await meta(f.driveId,token);if(existing&&Number(existing.size)===f.size&&!existing.trashed){await verify(existing,f.sha256,f.size,token);f.completed=true;delete f.uploadURL;await persist(env,f);return{completed:true}}}catch(e){if(e instanceof APIError&&e.code==='copy-verify')throw e}}
   if(f.uploadURL){
    const status=await fetch(f.uploadURL,{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Range':'bytes */'+f.size,'Content-Length':'0'},signal:AbortSignal.timeout(30000)});
    if(status.status===308){const last=status.headers.get('range')?.match(/^bytes=0-(\d+)$/)?.[1];const offset=last?Number(last)+1:0;if(offset%CHUNK_BYTES&&offset!==f.size)throw new APIError(409,'upload-offset','تعذر استكمال جزء الملف.');return{completed:false,offset}}
    if(status.ok){await verify(await meta(f.driveId!,token),f.sha256,f.size,token);f.completed=true;delete f.uploadURL;await persist(env,f);return{completed:true}}
    if(![404,410].includes(status.status))throw new APIError(503,'drive-upload','تعذر استكمال رفع الملف.');delete f.uploadURL;await persist(env,f);
   }
   const parent=await folderFor(env,a.owner,token,c);
   if(!f.driveId){const ids=await googleJSON('https://www.googleapis.com/drive/v3/files/generateIds?count=1&space=drive',{headers:{Authorization:'Bearer '+token}});f.driveId=ids.ids?.[0];if(!/^[\w-]+$/.test(f.driveId||''))throw new APIError(503,'drive-upload','تعذر بدء الرفع.');await persist(env,f)}
   const r=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Upload-Content-Type':f.mime,'X-Upload-Content-Length':String(f.size)},body:JSON.stringify({id:f.driveId,name:f.name,mimeType:f.mime,parents:[parent],appProperties:{kbsMediaId:f.id}}),signal:AbortSignal.timeout(30000)});
   const location=r.headers.get('location');if(!r.ok||!location)throw new APIError(503,'drive-upload','تعذر بدء الرفع على Drive.');const u=new URL(location);if(u.origin!=='https://www.googleapis.com'||u.pathname!=='/upload/drive/v3/files')throw new APIError(503,'drive-upload','وجهة رفع غير صالحة.');f.uploadURL=location;await persist(env,f);return{completed:false};
  });
 }
 const id=url.searchParams.get('id')||'',f=await fileFor(env,id),a=await allowed(request,f,action==='chunk'||action==='finish');
 if(action==='view'){if(!f.completed)throw new APIError(409,'pending','الملف محفوظ على الجهاز وبانتظار الرفع.');const key=await seal(env,{id:f.id,owner:f.owner,token:a.token,expires:Date.now()+45*60*1000},'automatic-view');return{url:new URL('/api/media/files/'+f.id,request.url).href+'?key='+encodeURIComponent(key),driveURL:'https://drive.google.com/file/d/'+f.driveId+'/preview',mime:f.mime,name:f.name,size:f.size,sha256:f.sha256}}
 if(!['chunk','finish'].includes(action))throw new APIError(404,'route','المسار غير موجود.');
 return lock(env,'automatic-file-'+id,async()=>{
  const fresh=await fileFor(env,id);if(fresh.completed)return{completed:true};const token=await driveToken(env,a.owner);
  if(action==='finish'){const m=await meta(fresh.driveId!,token);if(m?.id!==fresh.driveId||m.mimeType!==fresh.mime)throw new APIError(409,'copy-verify','نوع نسخة Drive غير مطابق.');await verify(m,fresh.sha256,fresh.size,token);fresh.completed=true;delete fresh.uploadURL;await persist(env,fresh);return{completed:true}}
  if(!fresh.uploadURL)throw new APIError(409,'upload-expired','أعد بدء رفع الملف.');const offset=Number(url.searchParams.get('offset'));const chunk=await body(request,CHUNK_BYTES);
  if(!Number.isInteger(offset)||offset<0||offset%CHUNK_BYTES||offset+chunk.size>fresh.size||chunk.size!==Math.min(CHUNK_BYTES,fresh.size-offset))throw new APIError(400,'chunk','جزء الملف غير صالح.');
  const r=await fetch(fresh.uploadURL,{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':fresh.mime,'Content-Range':`bytes ${offset}-${offset+chunk.size-1}/${fresh.size}`},body:chunk,signal:AbortSignal.timeout(60000)});
  if([404,410].includes(r.status)){delete fresh.uploadURL;await persist(env,fresh);throw new APIError(409,'upload-expired','انتهت جلسة الرفع؛ سيبدأ الملف من جديد.')}
  if(r.status!==308&&!r.ok)throw new APIError(503,'drive-upload','تعذر رفع جزء الملف. أعد المحاولة.');
  return{completed:false};
 });
}
