import {mediaReference} from './media-model';
import {readManagedMedia,legacyDriveURL,resolveLegacyMedia} from './media-client';
export async function embedManagedMedia(value:unknown,onFile:()=>void){
 let total=0;const bytes=new Map<string,string>();
 const encode=async(src:string)=>{const id=mediaReference(src)!;const cached=bytes.get(id);if(cached)return cached;const blob=await readManagedMedia(src);total+=blob.size;if(total>160*1024*1024)throw Error('المرفقات أكبر من حد النسخة الواحدة على الجهاز. نزّل مجلد KBS Media من Drive لنسخة الميديا الكاملة.');const data=new Uint8Array(await blob.arrayBuffer());let raw='';for(let i=0;i<data.length;i+=8192)raw+=String.fromCharCode(...data.subarray(i,i+8192));const encoded=btoa(raw);bytes.set(id,encoded);onFile();return encoded};
 const visit=async(v:any):Promise<void>=>{if(!v||typeof v!=='object')return;if(Array.isArray(v)){for(const child of v)await visit(child);return}
  if(typeof v.src==='string'&&mediaReference(v.src)){const blob=await readManagedMedia(v.src),data=await encode(v.src);v.src='data:'+blob.type+';base64,'+data;return}
  if(typeof v.url==='string'&&v.name&&v.mime){if(mediaReference(v.url))v.data=await encode(v.url);else if(legacyDriveURL(v.url)){try{v.data=await encode(await resolveLegacyMedia(v.url,v.name))}catch(e){if((e as any)?.code!=='legacy')throw e}}}
  for(const child of Object.values(v))if(typeof child==='object')await visit(child);
 };await visit(value);
}
