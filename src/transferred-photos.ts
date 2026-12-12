import {nativeOfflineRequired} from './native-offline-lease';
import {nativeReadHistoricalPhoto} from './native-media';
import {migratedPhotoURL} from './service-origin';
import {auth} from './firebase';
import {localGet,localPut,localDelete} from './offline-store';
import {photoReference} from './photo-reference';
export async function readTransferredPhoto(src:string){
 const ref=photoReference(src),uid=auth.currentUser?.uid;if(nativeOfflineRequired()&&ref)return nativeReadHistoricalPhoto(ref.owner,ref.hash);if(!ref||!uid)throw new Error('سجل الدخول لفتح الصورة.');
 const key='transferred-photo:'+uid+':'+ref.owner+':'+ref.hash;
 const digest=async(blob:Blob)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
 let blob=await localGet<Blob>(key);
 if(blob&&(blob.size>1024*1024||await digest(blob)!==ref.hash)){await localDelete(key);blob=undefined;}
 if(!blob){if(!navigator.onLine)throw new Error('الصورة لم تُنزّل لهذا الجهاز بعد.');const response=await fetch(migratedPhotoURL(src),{cache:'default',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)});if(!response.ok)throw new Error('تعذر فتح الصورة.');blob=await response.blob();if(blob.size>1024*1024)throw new Error('حجم الصورة غير صالح.');}
 if(await digest(blob)!==ref.hash||auth.currentUser?.uid!==uid)throw new Error('تعذر التحقق من الصورة أو تغير الحساب.');
 await localPut(key,blob);return blob;
}
export async function embedTransferredPhotos(value:unknown,onPhoto:()=>void){
 if(!value||typeof value!=='object')return;
 if(Array.isArray(value)){for(const child of value)await embedTransferredPhotos(child,onPhoto);return}
 const object=value as Record<string,any>;
 if(typeof object.src==='string'&&photoReference(object.src)){
  const blob=await readTransferredPhoto(object.src),bytes=new Uint8Array(await blob.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));object.src='data:'+blob.type+';base64,'+btoa(raw);onPhoto();
 }
 for(const child of Object.values(object))if(child&&typeof child==='object')await embedTransferredPhotos(child,onPhoto);
}
