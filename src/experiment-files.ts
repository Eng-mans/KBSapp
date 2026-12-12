import {uploadMedia,readManagedMedia,legacyDriveURL,resolveLegacyMedia} from './media-client';
import {mediaReference,type MediaContext} from './media-model';
import {localGet,localPut} from './offline-store';
import {collection,getDocs,query,where} from 'firebase/firestore';
import {db,auth} from './firebase';
import {Attachment} from './experiments-model';
export async function uploadExperimentFile(file:File,owner:string,scope:'experiments'|'formulations'|'projects'|'products'='experiments',context:Partial<MediaContext>={}):Promise<Attachment>{
 if(scope==='formulations'&&!navigator.onLine)throw Error('رفع مستند المصدر يحتاج اتصالًا.');if(file.size>15*1024*1024)throw Error('حد المرفق 15 MB.');const section=scope;const a=await uploadMedia(file,owner,{...context,section});return{...a,scope};
}
export async function openExperimentFile(a:Attachment,owner:string){
 window.dispatchEvent(new CustomEvent('kbs-open-file',{detail:{attachment:a,owner}}));
}

export async function readAttachment(a:Attachment,owner:string){
 if(a.url&&mediaReference(a.url))return readManagedMedia(a.url);
 if(a.url&&legacyDriveURL(a.url))return readManagedMedia(await resolveLegacyMedia(a.url,a.name));
 if(a.url)throw new Error('هذا ملف خارجي؛ استخدم المعاينة المتاحة داخل النظام.');
 if(!auth.currentUser)throw new Error('سجل الدخول أولًا.');const key='attachment:'+auth.currentUser.uid+':'+owner+':'+a.id;const cached=await localGet<Blob>(key);if(cached)return cached;if(!navigator.onLine)throw new Error('الملف لم يُنزّل بعد. افتحه أثناء الاتصال أولًا.');
 const snap=await getDocs(query(collection(db,'users',owner,a.scope==='products'?'productFiles':a.scope==='projects'?'projectFiles':a.scope==='formulations'?'sourceFileParts':'experimentFiles'),where('fileId','==',a.id)));const chunks=snap.docs.map(d=>d.data()).sort((a,b)=>a.index-b.index);if(chunks.length!==a.parts)throw new Error('الملف غير مكتمل.');const raw=atob(chunks.map(c=>c.data).join(''));const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));const blob=new Blob([bytes],{type:a.mime});await localPut(key,blob);return blob;
}
