import {gatewayCall,gatewayReference} from './native-gateway';
import {legacyMediaRecord,legacyPhotoRecord} from './legacy-direct';
import {memberPermissions} from './access-model';
import {nativeOperating} from './native-operating';
import {auth,db} from './firebase';
import {doc,getDoc,setDoc} from 'firebase/firestore';
import {localGet,localPut} from './offline-store';
import {requireNativeLease} from './native-offline-lease';
import {type MediaContext,MAX_MEDIA_BYTES} from './media-model';
type Descriptor={id:string;owner:string;actor:string;driveId:string;name:string;mime:string;size:number;sha256:string;context:MediaContext;completed:boolean};
type Upload=Descriptor&{session?:string;offset:number;uploaded?:boolean};
function requireUploadOwner(job:Upload,p:{uid:string;owner:string}){if(job.owner!==p.owner||job.actor!==p.uid)throw Error('هذا الرفع المعلق يخص حسابًا آخر؛ سجّل الدخول بحساب صاحبه لإكماله.');}
export async function nativePrincipal(){const user=auth.currentUser;if(!user)throw Error('سجل الدخول.');await requireNativeLease(user.uid);const receipt=await window.KBSOfflineLease!.status(user.uid);return {uid:user.uid,owner:receipt.isOwner?user.uid:receipt.member!.ownerUid,receipt};}
// The encrypted local cache is still subject to the latest verified membership.
// A valid offline lease does not by itself grant access to every cached section.
async function requireFileAccess(d:Descriptor,uid:string){
 const p=await nativePrincipal();
 if(p.uid!==uid||d.owner!==p.owner)throw Error('تغير الحساب أو مساحة العمل.');
 if(!p.receipt.isOwner&&!memberPermissions(p.receipt.member||null).view.includes(d.context?.section))throw Error('لا تملك صلاحية الوصول إلى ملف هذا القسم.');
}
export async function connectNativeDrive(){await nativePrincipal();return gatewayCall('status',{});}
export async function nativeDriveConfig(){const p=await nativePrincipal(),key='native-drive-config:'+p.owner;try{const snap=await getDoc(doc(db,'users',p.owner,'nativeMediaConfig','main'));if(snap.exists()){await localPut(key,snap.data());return snap.data() as {rootId:string};}}catch(e){const saved=await localGet<{rootId:string}>(key);if(saved)return saved;if(p.owner==='1VLzk83IJSg7Lo8tdDzyAZtuSp92')return {rootId:'1PyViAuBbu4Pee_rHlB4jyIVsDj5oA2Lt'};throw e;}const saved=await localGet<{rootId:string}>(key);return saved||(p.owner==='1VLzk83IJSg7Lo8tdDzyAZtuSp92'?{rootId:'1PyViAuBbu4Pee_rHlB4jyIVsDj5oA2Lt'}:undefined);}
async function descriptor(id:string):Promise<Descriptor>{
 const p=await nativePrincipal(),key='native-media:'+p.owner+':'+id;const pending=await localGet<Descriptor>(key);if(pending&&!pending.completed)return pending;
 if(navigator.onLine){let firstError:unknown;try{const snap=await getDoc(doc(db,'users',p.owner,'nativeMedia',id));if(snap.exists()){const d=snap.data() as Descriptor;if(auth.currentUser?.uid!==p.uid)throw Error('تغير الحساب.');await localPut(key,d);return d;}}catch(e){firstError=e;}
  try{const old=await getDoc(doc(db,'users',p.owner,'directMedia',id));if(old.exists()){const d=legacyMediaRecord(old.data(),id,p.owner);if(auth.currentUser?.uid!==p.uid)throw Error('تغير الحساب.');await localPut(key,d);return d;}}catch(e){if(firstError)throw firstError;throw e;}
 }
 const cached=await localGet<Descriptor>(key);if(cached)return cached;
 if(!navigator.onLine)throw Error('الملف غير محفوظ لهذا الجهاز.');
 throw Error('مرجع الملف القديم يحتاج مراجعة من مسؤول KBS؛ الأصل محفوظ.');
}
export async function nativeMediaRequest(path:string,init:RequestInit={}){
 const p=await nativePrincipal(),url=new URL(path,'https://appassets.androidplatform.net'),action=url.pathname.split('/').pop();
 if(action==='operating')return nativeOperating(JSON.parse(String(init.body)));
 if(action==='start'){
  const a=JSON.parse(String(init.body)),key='native-upload:'+a.id;if(!p.receipt.isOwner&&!memberPermissions(p.receipt.member||null).edit.includes(a.context.section==='videos'?'videos':a.context.section))throw Error('لا تملك صلاحية رفع ملفات هذا القسم.');let job=await localGet<Upload>(key);
  if(job)requireUploadOwner(job,p);
  if(job?.session?.startsWith('https://'))throw Error('يوجد رفع معلق من النسخة السابقة؛ أكمله بالنسخة السابقة قبل التحويل. الأصل المحلي محفوظ.');
  if(job){if(job.uploaded)return {completed:false,offset:a.size};if(job.session){try{const status=await gatewayCall('uploads/status',{session:job.session});if(status.status===200||status.status===201){job.driveId=status.json.id;job.uploaded=true;job.offset=job.size;}else{const match=String(status.range||'').match(/^bytes=0-(\d+)$/);job.offset=match?Number(match[1])+1:0;}await localPut(key,job);return {completed:false,offset:job.offset};}catch(e){if(![404,410].includes((e as any).status))throw e;}}}
  try{const old=await descriptor(a.id);if(old.sha256!==a.sha256||old.size!==a.size)throw Error('تعارض في مرجع الملف.');if(old.completed)return {completed:true,offset:a.size};}catch(e){if((e as Error).message==='تعارض في مرجع الملف.')throw e;}
  const session=await gatewayCall('uploads/start',a);
  const fresh:Upload={...a,owner:p.owner,actor:p.uid,driveId:session.driveId||'',session:session.session,offset:session.offset||0,uploaded:!!session.uploaded,completed:false};await localPut(key,fresh);return {completed:false,offset:fresh.offset};
 }
 const id=url.searchParams.get('id');if(!id||!/^[a-f0-9-]{36}$/.test(id))throw Error('معرف الملف غير صالح.');
 if(action==='chunk'){
  const key='native-upload:'+id,job=await localGet<Upload>(key),body=init.body as Blob;if(!job?.session||!(body instanceof Blob)||Number(url.searchParams.get('offset'))!==job.offset)throw Error('جلسة الرفع غير متطابقة.');
  requireUploadOwner(job,p);
  const r=await gatewayCall('uploads/chunk',{session:job.session,offset:job.offset},body);
  if(r.status===308){const expected='bytes=0-'+(job.offset+body.size-1);if(r.range!==expected)throw Error('Drive لم يؤكد استلام الجزء كاملًا.');}
  else {if(!r.json?.id)throw Error('استجابة رفع غير صالحة.');job.driveId=r.json.id;job.uploaded=true;}
  job.offset+=body.size;await localPut(key,job);return {offset:job.offset};
 }
 if(action==='finish'){
  const job=await localGet<Upload>('native-upload:'+id);if(!job?.uploaded||!job.driveId||job.offset!==job.size)throw Error('انتظر اكتمال رفع الملف.');
  requireUploadOwner(job,p);
  const meta=(await gatewayCall('uploads/finish',{session:job.session,driveId:job.driveId})).json;if(meta.trashed||Number(meta.size)!==job.size||meta.sha256Checksum!==job.sha256)throw Error('بصمة الملف على Drive غير مطابقة؛ الأصل المحلي محفوظ.');
  const d:Descriptor={id:job.id,owner:p.owner,actor:p.uid,driveId:job.driveId,name:job.name,mime:job.mime,size:job.size,sha256:job.sha256,context:job.context,completed:true};
  await setDoc(doc(db,'users',p.owner,'nativeMedia',id),d);await localPut('native-media:'+p.owner+':'+id,d);return {completed:true};
 }
 if(action==='view'){const d=await descriptor(id);await requireFileAccess(d,p.uid);return {...d,url:'https://drive.google.com/file/d/'+d.driveId+'/view',driveURL:'https://drive.google.com/file/d/'+d.driveId+'/view'};}
 if(action==='legacy')throw Error('استخدم فتح الملف الأصلي مباشرة.');
 throw Error('خدمة الملفات غير مدعومة في هذا الطلب.');
}
export async function nativeReadMedia(src:string):Promise<Blob>{
 const p=await nativePrincipal(),url=new URL(src),legacy=['drive.google.com','docs.google.com'].includes(url.hostname)?(url.pathname.match(/\/d\/([\w-]+)/)?.[1]||url.searchParams.get('id')):null;
 let d:Descriptor;
 if(legacy){const key='native-legacy-drive-v2:'+p.owner+':'+legacy;const cached=await localGet<Descriptor>(key);
  if(!navigator.onLine){if(!cached)throw Error('افتح الملف أثناء الاتصال أولًا ليُحفظ لهذا الجهاز.');d=cached;}
  else {const f=(await gatewayCall('files/meta',{ref:{driveId:legacy}})).json;if(f.trashed||!f.sha256Checksum)throw Error('تعذر التحقق من الملف.');if(!p.receipt.isOwner&&!f.context?.section)throw Error('فهرس الملف يحتاج تحديث خدمة الملفات بواسطة المسؤول.');d={id:legacy,driveId:legacy,owner:p.owner,actor:p.uid,name:f.name,mime:f.mimeType,size:Number(f.size),sha256:f.sha256Checksum,context:f.context||{section:'materials'},completed:true};if(auth.currentUser?.uid!==p.uid)throw Error('تغير الحساب.');await localPut(key,d);}
  const expected=url.searchParams.get('kbs_sha256');if(expected&&expected!==d.sha256)throw Error('بصمة الملف القديم غير مطابقة؛ الأصل لم يتغير.');
 }
 else {const id=url.pathname.match(/\/api\/media\/files\/([a-f0-9-]{36})$/)?.[1];if(!id)throw Error('مرجع الملف غير صالح.');d=await descriptor(id);}
 return downloadDescriptor(d,p.uid);
}
async function downloadDescriptor(d:Descriptor,uid:string){
 await requireFileAccess(d,uid);
 if(d.size<=0||d.size>MAX_MEDIA_BYTES)throw Error('حجم الملف غير مدعوم.');const key='media-blob:'+uid+':'+d.id;
 const digest=async(b:Blob)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
 const existing=await localGet<Blob>(key);if(existing&&existing.size===d.size&&await digest(existing)===d.sha256){await requireFileAccess(d,uid);return existing;}
 if(!navigator.onLine)throw Error('الملف لم ينزل لهذا الجهاز بعد.');const parts:Uint8Array[]=[];
 for(let offset=0;offset<d.size;offset+=1048576){const end=Math.min(offset+1048576,d.size)-1,r=await gatewayCall('files/read',{ref:gatewayReference(d),range:`bytes=${offset}-${end}`});if(r.status!==206&&!(offset===0&&d.size<=1048576&&r.status===200))throw Error('Drive لم يؤكد جزء التنزيل.');const bytes=Uint8Array.from(atob(r.data),c=>c.charCodeAt(0));if(bytes.length!==end-offset+1)throw Error('جزء تنزيل غير مكتمل.');parts.push(bytes);}
 const blob=new Blob(parts as BlobPart[],{type:d.mime});if(await digest(blob)!==d.sha256||auth.currentUser?.uid!==uid)throw Error('الملف غير مطابق أو تغير الحساب.');await requireFileAccess(d,uid);await localPut(key,blob);return blob;
}
export async function nativeReadHistoricalPhoto(owner:string,hash:string){
 const p=await nativePrincipal();
 if(owner!==p.owner)throw Error('مساحة العمل غير مطابقة.');
 await requireFileAccess({owner,context:{section:'materials'}} as Descriptor,p.uid);
 const key='transferred-photo:'+p.uid+':'+owner+':'+hash,saved=await localGet<Blob>(key);if(saved){await requireFileAccess({owner,context:{section:'materials'}} as Descriptor,p.uid);return saved;}
 const historical=await getDoc(doc(db,'users',owner,'directPhotos',hash));if(historical.exists()){const d=legacyPhotoRecord(historical.data(),hash,owner);const blob=await downloadDescriptor(d,p.uid);await localPut(key,blob);return blob;}

 throw Error('فهرس الصورة القديمة غير متاح لهذا الحساب؛ راجع مسؤول KBS.');
}
