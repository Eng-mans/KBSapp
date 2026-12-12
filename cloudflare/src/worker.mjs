import {authenticate} from './auth.mjs';
import {drive} from './drive.mjs';
import {seal,unseal} from './crypto.mjs';
import {Fault,demand,sections,isId,isMediaId,isHash,descriptorValid,rangeHeader,validUpload,folders,sessionURL,quote} from './core.mjs';
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const result=(body,status=200,extra={})=>new Response(JSON.stringify(body),{status,headers:{...headers,...extra}});
function config(env){
 demand(env.FIREBASE_PROJECT_ID&&env.FIREBASE_API_KEY&&env.KBS_OWNER_EMAIL&&isId(env.KBS_OWNER_UID)&&isId(env.KBS_DRIVE_ROOT_ID)&&/^[A-Za-z0-9_-]{43}$/.test(env.SESSION_KEY||''),503,'gateway-not-configured');
 demand(env.DRIVE_CLIENT_ID&&env.DRIVE_CLIENT_SECRET&&env.DRIVE_REFRESH_TOKEN,503,'owner-drive-not-connected');
}
function nativeMatch(f,d,p){const a=f.appProperties||{};demand(a.kbsOwner===p.owner&&a.kbsMediaId===d.id&&a.kbsSection===d.context.section&&a.kbsSHA256===d.sha256,403,'file-index-mismatch');}
async function resolve(ref,p,d){
 demand(ref&&Object.keys(ref).length===1,400,'invalid-reference');let record,kind;
 if(isMediaId(ref.mediaId)){
  record=p.isOwner?await p.store.get('users/'+p.owner+'/nativeMedia/'+ref.mediaId):(await p.store.byId(p.owner,'nativeMedia',ref.mediaId,p.view))[0];kind='native';
  if(!record){record=p.isOwner?await p.store.get('users/'+p.owner+'/directMedia/'+ref.mediaId):(await p.store.byId(p.owner,'directMedia',ref.mediaId,p.view))[0];kind='legacy';}
  demand(record&&record.id===ref.mediaId,404,'file-reference-not-found');
 }else if(isHash(ref.photoHash)){
  record=await p.store.get('users/'+p.owner+'/directPhotos/'+ref.photoHash);kind='legacy';
  demand(record&&record.sha256===ref.photoHash,404,'photo-reference-not-found');record={...record,id:'photo-'+ref.photoHash,context:{section:'materials'}};
 }else if(isId(ref.driveId)){
  // Search only permitted sections with the caller's Firebase token, never an Admin token.
  for(const collection of ['nativeMedia','directMedia']){const found=await p.store.byDriveId(p.owner,collection,ref.driveId,p.view);if(found.length){record=found[0];kind=collection==='nativeMedia'?'native':'legacy';break;}}
  if(!record&&p.view.includes('materials')){const found=await p.store.byDriveId(p.owner,'directPhotos',ref.driveId,p.view);if(found.length){record={...found[0],id:'photo-'+found[0].sha256,context:{section:'materials'}};kind='legacy';}}
  // Unindexed historical links are available to the owner only. Members fail closed.
  if(!record&&p.isOwner){const f=await d.meta(ref.driveId);await d.rooted(f);demand(isHash(f.sha256Checksum)&&Number(f.size)>0,400,'unsupported-file');return{f,record:null};}
  demand(record,403,'file-reference-not-authorized');
 }else throw new Fault(400,'invalid-reference');
 demand(descriptorValid(record,p.owner)&&p.view.includes(record.context.section));
 const f=await d.meta(record.driveId);await d.rooted(f);
 demand(f.sha256Checksum===record.sha256&&Number(f.size)===record.size,409,'file-integrity-mismatch');
 if(kind==='native')nativeMatch(f,record,p);
 return {f,record};
}
function uploadMeta(f,a,p){nativeMatch(f,a,p);demand(f.name===a.name&&f.mimeType===a.mime&&Number(f.size)===a.size&&f.sha256Checksum===a.sha256&&!f.trashed,409,'upload-integrity-mismatch');}
function googleValue(r){return {status:r.status,location:r.headers.get('Location'),range:r.headers.get('Range'),etag:r.headers.get('ETag'),contentRange:r.headers.get('Content-Range')};}
async function body(request,max=1500000){demand(Number(request.headers.get('content-length')||0)<=max,413,'request-too-large');const reader=request.body?.getReader();demand(reader,400,'invalid-request');let size=0,parts=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new Fault(413,'request-too-large');}parts.push(value);}try{return JSON.parse(new TextDecoder().decode(await new Blob(parts).arrayBuffer()));}catch{throw new Fault(400,'invalid-json');}}
export function createGateway(deps={}){
 const net=deps.fetch||fetch,authorize=deps.authenticate||authenticate,makeDrive=deps.drive||drive;
 return {async fetch(request,env){
  let cors={},stage='request';try{
   const url=new URL(request.url),origin=request.headers.get('Origin'),allowed=origin==='https://appassets.androidplatform.net';
   if(origin)demand(allowed,403,'origin-forbidden');
   if(allowed)cors={'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type, X-KBS-Session, X-KBS-Offset'};
   if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,...cors,'Access-Control-Max-Age':'600'}});
   if(url.pathname==='/health'&&request.method==='GET')return result({service:'kbs-file-gateway',version:4},200,cors);
   demand(request.method==='POST'&&['/v1/status','/v1/files/meta','/v1/files/read','/v1/uploads/start','/v1/uploads/status','/v1/uploads/chunk','/v1/uploads/finish'].includes(url.pathname),404,'not-found');
   stage='configuration';config(env);stage='authentication';const p=await authorize(request,env,net,s=>{stage=s;}),d=makeDrive(env,net);stage='request-body';const a=url.pathname==='/v1/uploads/chunk'?{session:request.headers.get('X-KBS-Session'),offset:Number(request.headers.get('X-KBS-Offset'))}:await body(request);
   if(url.pathname==='/v1/status'){
    // A valid Firebase login alone does not prove the central Drive connection works.
    // Probe using the owner's server-side authorization for both staff and owner.
    stage='drive-root';const root=await d.meta(env.KBS_DRIVE_ROOT_ID);demand(!root.trashed&&root.mimeType==='application/vnd.google-apps.folder',503,'workspace-root-unavailable');
    return result({connected:true,mode:'central',rootId:env.KBS_DRIVE_ROOT_ID},200,cors);
   }
   if(url.pathname.startsWith('/v1/files/')){
    const {f,record}=await resolve(a.ref,p,d);
    if(url.pathname.endsWith('/meta'))return result({status:200,json:{id:f.id,name:f.name,mimeType:f.mimeType,size:f.size,sha256Checksum:f.sha256Checksum,trashed:false,context:record?.context||null}},200,cors);
    rangeHeader(a.range,Number(f.size));const r=await d.call('files/'+f.id+'?alt=media',{headers:{Range:a.range}});
    demand(r.status===206||(r.status===200&&Number(f.size)<=1048576),502,'download-range-failed');
    const {start,end}=rangeHeader(a.range,Number(f.size));
    demand(Number(r.headers.get('Content-Length'))===end-start+1,502,'incomplete-download');
    if(r.status===206)demand(r.headers.get('Content-Range')===`bytes ${start}-${end}/${f.size}`,502,'download-range-failed');
    // Stream raw bytes: no base64 loop, no public cache, and no extra copy in the Worker.
    return new Response(r.body,{status:r.status,headers:{...headers,...cors,'Content-Type':'application/octet-stream','Content-Length':String(end-start+1),'Content-Range':`bytes ${start}-${end}/${f.size}`,'Access-Control-Expose-Headers':'Content-Range'}});
   }
   if(url.pathname==='/v1/uploads/start'){
    const job=validUpload(a);demand(p.edit.includes(job.context.section));
    // Recognize an interrupted upload by its owner, section, actor and immutable digest.
    const prior=await d.list("trashed = false and appProperties has { key='kbsMediaId' and value='"+quote(job.id)+"' }");
    demand(prior.length<2,409,'duplicate-file-id');
    let uploadURL='',driveId='';
    if(prior.length){const f=prior[0];await d.rooted(f);uploadMeta(f,job,p);demand(f.appProperties?.kbsActor===p.uid||p.isOwner);driveId=f.id;}
    else{
     let parent=env.KBS_DRIVE_ROOT_ID;const root=await d.meta(parent);demand(!root.trashed&&root.mimeType==='application/vnd.google-apps.folder',503,'workspace-root-unavailable');
     for(const name of folders(job.context))parent=await d.folder(parent,name);
     const r=await d.call('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id',{method:'POST',headers:{'Content-Type':'application/json','X-Upload-Content-Type':job.mime,'X-Upload-Content-Length':String(job.size)},body:JSON.stringify({name:job.name,mimeType:job.mime,parents:[parent],appProperties:{kbsMediaId:job.id,kbsSHA256:job.sha256,kbsOwner:p.owner,kbsSection:job.context.section,kbsActor:p.uid}})});
     demand(r.ok,502,'upload-start-failed');uploadURL=r.headers.get('Location');demand(sessionURL(uploadURL),502,'invalid-drive-session');
    }
    const session=await seal({...job,uid:p.uid,owner:p.owner,uploadURL,driveId,exp:Date.now()+7*86400000},env.SESSION_KEY);
    return result({status:200,session,uploaded:!!driveId,driveId,offset:driveId?job.size:0},200,cors);
   }
   const job=await unseal(a.session,env.SESSION_KEY);validUpload(job);demand(job.uid===p.uid&&job.owner===p.owner&&p.edit.includes(job.context.section));
   if(url.pathname==='/v1/uploads/finish'){
    const f=await d.meta(job.driveId||a.driveId);await d.rooted(f);uploadMeta(f,job,p);demand(f.appProperties?.kbsActor===p.uid||p.isOwner);
    return result({status:200,json:{id:f.id,size:f.size,sha256Checksum:f.sha256Checksum,trashed:false}},200,cors);
   }
   if(job.driveId){demand(url.pathname==='/v1/uploads/status',409,'upload-already-complete');return result({status:200,json:{id:job.driveId}},200,cors);}
   demand(sessionURL(job.uploadURL),403,'invalid-upload-session');
   let bytes,range;
   if(url.pathname==='/v1/uploads/chunk'){
    demand(request.headers.has('X-KBS-Offset'),400,'invalid-offset');
    const reader=request.body?.getReader();demand(reader,400,'invalid-chunk');let total=0,parts=[];
    while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>1048576){await reader.cancel();throw new Fault(413,'chunk-too-large');}parts.push(value);}
    bytes=new Uint8Array(await new Blob(parts).arrayBuffer());demand(bytes.length>0&&Number.isSafeInteger(a.offset)&&a.offset>=0&&a.offset+bytes.length<=job.size,400,'invalid-offset');
    demand((a.offset%262144===0)&&(a.offset+bytes.length===job.size||bytes.length%262144===0),400,'invalid-chunk-alignment');range=`bytes ${a.offset}-${a.offset+bytes.length-1}/${job.size}`;
   }else{range='bytes */'+job.size;}
   const r=await d.call(job.uploadURL,{method:'PUT',headers:{'Content-Type':job.mime,'Content-Range':range},body:bytes||new Uint8Array(0)});
   if(r.status===404)throw new Fault(404,'upload-session-not-found');demand([200,201,308].includes(r.status),502,'upload-failed');
   const value=googleValue(r);if(r.status!==308)value.json=await r.json();
   // Never expose the raw Drive resumable URL or owner authorization to the APK.
   delete value.location;return result(value,200,cors);
  }catch(e){
   const status=e instanceof Fault?e.status:503,code=e instanceof Fault?e.code:'gateway-unavailable';
   if(status>=500){const kind=['TypeError','DataError','OperationError','InvalidAccessError','NotSupportedError','SyntaxError'].includes(e?.name)?e.name:'Error';console.error(JSON.stringify({event:'KBS_GATEWAY_ERROR',stage,code,status,kind}));}
   return result({error:code},status,cors);
  }
 }};
}
export default createGateway();
