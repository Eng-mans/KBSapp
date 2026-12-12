import {APIError} from './firebase-rest';
import {vault,googleJSON,type DriveEnv} from './maintenance-vault';
const ROOT='https://www.googleapis.com/drive/v3/files';
const FIELDS='id,name,size,mimeType,sha256Checksum,trashed,version';
const MAX=16*1024*1024;
export async function sha(buffer:ArrayBuffer){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),x=>x.toString(16).padStart(2,'0')).join('')}
export async function body(request:Request,max:number){const reader=request.body?.getReader(),parts:Uint8Array[]=[];let size=0;if(Number(request.headers.get('content-length')||0)>max)throw new APIError(413,'size','الملف أكبر من حد النسخ الحالي.');if(reader)for(;;){const x=await reader.read();if(x.done)break;size+=x.value.byteLength;if(size>max){await reader.cancel();throw new APIError(413,'size','الملف أكبر من حد النسخ الحالي.')}parts.push(x.value)}return new Blob(parts as BlobPart[])}
export async function lock<T>(env:DriveEnv,name:string,fn:()=>Promise<T>){
 const key='private/kbs-drive/locks/'+name,store=vault(env),old=await store.get(key),now=Date.now();
 if(old&&JSON.parse(await old.text()).until>now)throw new APIError(409,'copy-busy','يجري نسخ نفس الملف من نافذة أخرى. أعد الاستكمال بعد قليل.');
 const marker=crypto.randomUUID(),claimed=await store.put(key,JSON.stringify({marker,until:now+180000}),{onlyIf:old?{etagMatches:old.etag}:{etagDoesNotMatch:'*'}});
 if(!claimed)throw new APIError(409,'copy-busy','يوجد طلب نسخ آخر. أعد الاستكمال بعد قليل.');
 try{return await fn()}finally{const current=await store.get(key);if(current&&JSON.parse(await current.text()).marker===marker)await store.put(key,JSON.stringify({until:0}),{onlyIf:{etagMatches:current.etag}})}
}
export async function meta(id:string,token:string){return googleJSON(ROOT+'/'+encodeURIComponent(id)+'?fields='+FIELDS,{headers:{Authorization:'Bearer '+token}})}
export async function verify(file:any,hash:string,size:number,token:string){
 if(file.trashed||Number(file.size)!==size)throw new APIError(409,'copy-verify','نسخة Drive غير مكتملة أو تغير حجمها.');
 if(file.sha256Checksum){if(file.sha256Checksum!==hash)throw new APIError(409,'copy-verify','بصمة نسخة Drive لا تطابق المصدر.');return;}
 if(size>MAX)throw new APIError(409,'copy-verify','الملف الكبير لا يحتوي على بصمة تحقق. يحتاج مراجعة منفصلة.');
 const response=await fetch(ROOT+'/'+encodeURIComponent(file.id)+'?alt=media',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(60000),cache:'no-store'});
 if(!response.ok)throw new APIError(503,'copy-verify','تعذر تنزيل النسخة للتحقق منها.');const blob=await body(new Request('https://internal.invalid',{method:'POST',body:response.body,duplex:'half'} as RequestInit),MAX);
 if(blob.size!==size||await sha(await blob.arrayBuffer())!==hash)throw new APIError(409,'copy-verify','نسخة Drive لم تجتز التحقق.');
}
