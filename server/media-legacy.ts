import manifest from './reports-import-manifest.json';
import {APIError} from './firebase-rest';
import {read,write,type DriveEnv} from './maintenance-vault';
import {body,sha,meta,verify} from './media-integrity';
import {mediaAccess} from './media-access';
import {driveToken} from './media-drive';
import {mediaURL,type MediaContext} from '../src/media-model';
import type {MediaFile} from './media-files';
// Only files in the already verified import journal may enter this compatibility path.
export async function legacyMedia(request:Request,env:DriveEnv){
 if(request.method!=='POST')throw new APIError(405,'method','طريقة الطلب غير متاحة.');let value:any;try{value=JSON.parse(await(await body(request,4096)).text())}catch{throw new APIError(400,'input','مرجع المرفق غير صالح.')}
 let url:URL;try{url=new URL(value.url)}catch{throw new APIError(400,'input','الرابط غير صالح.')}
 const driveId=url.protocol==='https:'&&url.hostname==='drive.google.com'?(url.pathname.match(/^\/file\/d\/([\w-]+)/)?.[1]||url.searchParams.get('id')):null;if(!driveId)throw new APIError(404,'legacy','الملف غير مدعوم بهذا المسار.');
 const candidates=manifest.files.filter(f=>f.name===value.name);if(!candidates.length)throw new APIError(404,'legacy','هذا الملف ليس ضمن المرفقات المنقولة.');
 let chosen:typeof candidates[number]|undefined,access:Awaited<ReturnType<typeof mediaAccess>>|undefined;
 for(const entry of candidates){const a=await mediaAccess(request,'experiments',false,entry.kind==='quality'?'report':undefined);const saved=await read<{id:string;sha256Checksum:string}>(env,'reports-import-files/'+a.owner+'/'+entry.key);if(saved?.id===driveId&&saved.sha256Checksum===entry.sha256){chosen=entry;access=a;break}}
 if(!chosen||!access)throw new APIError(403,'access','المرفق غير متاح لهذا الحساب.');
 const hash=await sha(new TextEncoder().encode(access.owner+':legacy:'+driveId).buffer),id=[hash.slice(0,8),hash.slice(8,12),hash.slice(12,16),hash.slice(16,20),hash.slice(20,32)].join('-');
 const existing=await read<MediaFile>(env,'automatic/files/'+id);if(!existing){const token=await driveToken(env,access.owner);await verify(await meta(driveId,token),chosen.sha256,chosen.size,token);
 const context:MediaContext={section:'experiments',record:chosen.number,category:chosen.kind==='quality'?'تقارير الجودة':chosen.kind==='order'?'أوامر التجارب':'ظروف التشغيل'};
 await write(env,'automatic/files/'+id,{id,owner:access.owner,actor:access.uid,context,name:chosen.name,mime:chosen.mime,size:chosen.size,sha256:chosen.sha256,driveId,completed:true,created:new Date().toISOString()} satisfies MediaFile)}
 return{url:mediaURL(id)};
}
