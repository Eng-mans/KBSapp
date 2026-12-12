import {APIError} from './firebase-rest';
import {read,write,seal,unseal,type DriveEnv} from './maintenance-vault';
import {sha,meta,verify,body} from './media-integrity';
import {driveToken} from './media-drive';
import {PHOTO_ORIGIN,photoReference} from '../src/photo-reference';
export type StoredPhoto={data?:string;mime:string;size:number;sha256:string;driveId:string};
export async function photoBytes(src:string){
 const match=src.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/);if(!match||src.length>1400000)throw new APIError(400,'photo-format','صيغة الصورة أو حجمها غير صالح.');
 let bytes:Uint8Array;try{bytes=Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0))}catch{throw new APIError(400,'photo-format','الصورة غير مكتملة.')}
 const mime=match[1],valid=mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:mime==='image/png'?bytes[0]===137&&String.fromCharCode(...bytes.slice(1,4))==='PNG':String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
 if(!valid||bytes.length<12||bytes.length>1024*1024)throw new APIError(400,'photo-format','محتوى الصورة غير صالح.');
 return {bytes,mime,data:match[2],hash:await sha(bytes.buffer as ArrayBuffer)};
}
export async function saveDelivery(env:DriveEnv,owner:string,photo:StoredPhoto){
 const descriptor=env.KBS_METADATA_ONLY?{mime:photo.mime,size:photo.size,sha256:photo.sha256,driveId:photo.driveId}:photo;
 if(env.KBS_METADATA_ONLY){const token=await driveToken(env,owner);await verify(await meta(photo.driveId,token),photo.sha256,photo.size,token);}
 await write(env,'photo-delivery/'+owner+'/'+photo.sha256,descriptor);
 const checked=await read<StoredPhoto>(env,'photo-delivery/'+owner+'/'+photo.sha256);
 if(!checked||checked.mime!==photo.mime||checked.size!==photo.size||checked.driveId!==photo.driveId||(checked.data?await sha(Uint8Array.from(atob(checked.data),c=>c.charCodeAt(0)).buffer as ArrayBuffer)!==photo.sha256:!env.KBS_METADATA_ONLY))throw new APIError(503,'photo-cache','لم يكتمل تجهيز عرض الصورة؛ الصورة الأصلية محفوظة.');
 // A photo-scoped encrypted capability replaces the former inline image bytes.
 // It grants access to this image only, supports the existing Android <img>, and
 // is disclosed only through the existing record/quality-card access controls.
 const key=await seal(env,{version:1,kind:'photo-delivery',owner,hash:photo.sha256},'photo-link-v1');
 return PHOTO_ORIGIN+'/api/media/photo/'+owner+'/'+photo.sha256+'?key='+encodeURIComponent(key);
}
export async function servePhoto(request:Request,env:DriveEnv){
 if(request.method!=='GET')throw new APIError(405,'method','طريقة الطلب غير متاحة.');
 const ref=photoReference(request.url);if(!ref)throw new APIError(404,'photo','الصورة غير متاحة.');
 let grant:any;try{grant=await unseal(env,ref.key,'photo-link-v1')}catch{throw new APIError(404,'photo','الصورة غير متاحة.')}
 if(grant.version!==1||grant.kind!=='photo-delivery'||grant.owner!==ref.owner||grant.hash!==ref.hash)throw new APIError(404,'photo','الصورة غير متاحة.');
 const image=await read<StoredPhoto>(env,'photo-delivery/'+ref.owner+'/'+ref.hash);
 if(!image||image.sha256!==ref.hash||!['image/jpeg','image/png','image/webp'].includes(image.mime))throw new APIError(404,'photo','الصورة غير متاحة.');
 let bytes:Uint8Array;
 if(image.data){bytes=Uint8Array.from(atob(image.data),c=>c.charCodeAt(0));}else{
  const token=await driveToken(env,ref.owner);const response=await fetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(image.driveId)+'?alt=media',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000),cache:'no-store'});
  if(!response.ok)throw new APIError(503,'photo-drive','تعذر قراءة أصل الصورة من Drive.');
  const blob=await body(new Request('https://internal.invalid',{method:'POST',body:response.body,duplex:'half'} as RequestInit),1024*1024);bytes=new Uint8Array(await blob.arrayBuffer());
 }if(bytes.length!==image.size||await sha(bytes.buffer as ArrayBuffer)!==ref.hash)throw new APIError(503,'photo-integrity','تعذر التحقق من الصورة.');
 return new Response(new Uint8Array(bytes).buffer,{headers:{'Content-Type':image.mime,'Content-Length':String(bytes.length),'Cache-Control':'private, max-age=86400','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, noarchive','Referrer-Policy':'no-referrer'}});
}
