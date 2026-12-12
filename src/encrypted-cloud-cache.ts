import {onSnapshot,type Query,type QuerySnapshot,type DocumentData,Timestamp} from 'firebase/firestore';
import {localGet,localPut} from './offline-store';
import {nativeOfflineRequired} from './native-offline-lease';
type Row={id:string;data:DocumentData};
function encode(value:any):any{
 if(value instanceof Timestamp)return {__kbsTimestamp:true,seconds:value.seconds,nanoseconds:value.nanoseconds};
 if(Array.isArray(value))return value.map(encode);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,encode(v)]));return value;
}
function decode(value:any):any{if(value?.__kbsTimestamp===true)return new Timestamp(value.seconds,value.nanoseconds);if(Array.isArray(value))return value.map(decode);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,decode(v)]));return value;}
export function encryptedQuery(cacheKey:string,query:Query<DocumentData>,next:(s:QuerySnapshot<DocumentData>)=>void,error:(e:unknown)=>void){
 if(!nativeOfflineRequired())return onSnapshot(query,{includeMetadataChanges:true},next,error);
 let stopped=false,serverSeen=false,cacheLoaded=false;
 void localGet<Row[]>('cloud:'+cacheKey).then(rows=>{cacheLoaded=true;if(stopped||serverSeen||!rows)return;const docs=rows.map(r=>({id:r.id,data:()=>decode(r.data)}));next({docs,empty:docs.length===0,size:docs.length,metadata:{fromCache:true,hasPendingWrites:false}} as unknown as QuerySnapshot<DocumentData>);}).catch(e=>{cacheLoaded=true;if(!stopped)error(e)});
 const stop=onSnapshot(query,{includeMetadataChanges:true},snapshot=>{
  if(stopped||snapshot.metadata.hasPendingWrites)return;
  if(snapshot.metadata.fromCache){if(cacheLoaded&&snapshot.docs.length)next(snapshot);return;}
  serverSeen=true;void localPut('cloud:'+cacheKey,snapshot.docs.map(d=>({id:d.id,data:encode(d.data())}))).catch(e=>{if(!stopped)error(e)});next(snapshot);
 },e=>{if(!stopped)error(e)});
 return()=>{stopped=true;stop();};
}

// Document cache remains inside the authenticated native user's encrypted scope.
export function encryptedDocument(cacheKey:string,ref:import('firebase/firestore').DocumentReference<DocumentData>,next:(s:import('firebase/firestore').DocumentSnapshot<DocumentData>)=>void,error:(e:unknown)=>void){
 if(!nativeOfflineRequired())return onSnapshot(ref,{includeMetadataChanges:true},next,error);
 let stopped=false,serverSeen=false;
 void localGet<{exists:boolean;data:any}>('cloud-doc:'+cacheKey).then(row=>{if(stopped||serverSeen||!row)return;next({exists:()=>row.exists,data:()=>decode(row.data),metadata:{fromCache:true,hasPendingWrites:false}} as any);}).catch(e=>{if(!stopped)error(e)});
 const stop=onSnapshot(ref,{includeMetadataChanges:true},snapshot=>{if(stopped||snapshot.metadata.hasPendingWrites||snapshot.metadata.fromCache)return;serverSeen=true;void localPut('cloud-doc:'+cacheKey,{exists:snapshot.exists(),data:encode(snapshot.data()??null)}).catch(e=>{if(!stopped)error(e)});next(snapshot);},e=>{if(!stopped)error(e)});
 return()=>{stopped=true;stop();};
}
export async function persistEncryptedQuery(cacheKey:string,snapshot:QuerySnapshot<DocumentData>){if(nativeOfflineRequired()&&!snapshot.metadata.hasPendingWrites&&!snapshot.metadata.fromCache)await localPut('cloud:'+cacheKey,snapshot.docs.map(d=>({id:d.id,data:encode(d.data())})));}

export async function persistEncryptedDocument(cacheKey:string,exists:boolean,data:DocumentData|null){if(nativeOfflineRequired())await localPut('cloud-doc:'+cacheKey,{exists,data:encode(data)});}
