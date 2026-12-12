import {createHash} from 'node:crypto';
// Server-only compatibility adapter. Values are already AES-GCM sealed by KBS.
// No Firebase client rule grants access to this collection.
export function createFirestoreVault({projectId='kbs1-3e726',getToken,fetchImpl=fetch}){
 if(projectId!=='kbs1-3e726'||typeof getToken!=='function')throw Error('Invalid vault configuration');
 const root=`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
 const name=key=>{
  if(typeof key!=='string'||!key.startsWith('private/kbs-drive/')||key.length>1024)throw Error('Invalid vault namespace');
  return root+'/kbsPrivateVault/'+createHash('sha256').update(key).digest('hex');
 };
 async function call(url,init={}){const token=await getToken();return fetchImpl(url,{...init,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000)});}
 async function get(key){const r=await call(name(key));if(r.status===404)return null;if(!r.ok)throw Error('Vault read unavailable');const d=await r.json();if(d.fields?.key?.stringValue!==key||typeof d.fields?.value?.stringValue!=='string'||!d.updateTime)throw Error('Invalid vault record');return{text:async()=>d.fields.value.stringValue,etag:d.updateTime};}
 async function put(key,value,options){
  if(typeof value!=='string'||Buffer.byteLength(value)>750*1024)throw Error('Vault metadata exceeds limit; keep file bytes on Drive');
  const url=name(key),condition=options?.onlyIf;
  if(condition&&(!(condition.etagMatches||condition.etagDoesNotMatch==='*')||condition.etagMatches&&condition.etagDoesNotMatch))throw Error('Invalid vault precondition');
  // R2 etags are represented by Firestore updateTime. Each write is atomic;
  // conflicting CAS writers receive null, as expected by the existing lock code.
  const currentDocument=condition?.etagMatches?{updateTime:condition.etagMatches}:condition?.etagDoesNotMatch==='*'?{exists:false}:undefined;
  const r=await call(root+':commit',{method:'POST',body:JSON.stringify({writes:[{update:{name:url.replace('https://firestore.googleapis.com/v1/',''),fields:{key:{stringValue:key},value:{stringValue:value}}},...(currentDocument?{currentDocument}:{})}]})});
  if([409,412].includes(r.status)&&condition)return null;
  if(!r.ok)throw Error('Vault write unavailable');const d=await r.json();return{etag:d.writeResults?.[0]?.updateTime};
 }
 // Routine delete is retained for protocol compatibility. Legacy cleanup routes
 // remain disabled separately, and this only affects the isolated vault namespace.
 async function remove(key){const r=await call(name(key),{method:'DELETE'});if(!r.ok&&r.status!==404)throw Error('Vault delete unavailable');}
 return{get,put,delete:remove};
}
