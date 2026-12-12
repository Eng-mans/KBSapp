declare global {interface Window {KBSStore?:{request:(payload:Record<string,unknown>)=>Promise<any>}}}
let actor='';
export const setNativeStoreActor=(uid:string)=>{actor=uid};
const chunkSize=196608;
const request=(payload:Record<string,unknown>)=>{if(!window.KBSStore)throw Error('التخزين المشفر غير متاح.');return window.KBSStore.request(payload);};
const base64=(bytes:Uint8Array)=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
export async function nativePut(key:string,value:unknown,namespace='work'){
 const binary=value instanceof Blob,blob=binary?value:new Blob([JSON.stringify(value)]);
 const meta={kind:binary?'blob':'json',mime:binary?value.type:'application/json',name:typeof File!=='undefined'&&value instanceof File?value.name:'',size:blob.size};
 const uid=actor;const started=await request({op:'store-begin',namespace,actor:uid,key,meta});
 try{for(let offset=0;offset<blob.size;offset+=chunkSize)await request({op:'store-chunk',namespace,actor:uid,handle:started.handle,offset,data:base64(new Uint8Array(await blob.slice(offset,offset+chunkSize).arrayBuffer()))});await request({op:'store-finish',namespace,actor:uid,handle:started.handle});}
 catch(e){await request({op:'store-abort',namespace,actor:uid,handle:started.handle}).catch(()=>{});throw e;}
}
export async function nativeGet<T>(key:string,namespace='work'):Promise<T|undefined>{
 const uid=actor;const opened=await request({op:'store-open',namespace,actor:uid,key});if(opened.missing)return undefined;
 try{const chunks:Uint8Array[]=[];for(let offset=0;offset<opened.size;offset+=chunkSize){const part=await request({op:'store-read',namespace,actor:uid,handle:opened.handle,offset});const raw=atob(part.data);chunks.push(Uint8Array.from(raw,c=>c.charCodeAt(0)));}
  const blob=new Blob(chunks as BlobPart[],{type:opened.meta.mime});return (opened.meta.kind==='json'?JSON.parse(await blob.text()):opened.meta.name?new File([blob],opened.meta.name,{type:blob.type}):blob) as T;
 }finally{await request({op:'store-close',namespace,actor:uid,handle:opened.handle});}
}
export const nativeRemove=(key:string,namespace='work')=>request({op:'store-remove',namespace,actor,key}).then(()=>{});
export const nativeKeys=(prefix:string)=>request({op:'store-keys',namespace:'work',actor,prefix}).then(v=>v.keys as string[]);
