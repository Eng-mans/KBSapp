import assert from 'node:assert/strict';
import {createFirestoreVault} from '../scripts/firestore-vault.mjs';
const docs=new Map();let count=0,calls=0,fail=false;
const fetchImpl=async(url,init)=>{
 calls++;assert(url.startsWith('https://firestore.googleapis.com/v1/projects/kbs1-3e726/databases/(default)/documents'));assert.equal(init.headers.Authorization,'Bearer server-token');
 if(fail)return new Response('',{status:403});
 if(init.method==='POST'){
  const {writes:[write]}=JSON.parse(init.body),key='https://firestore.googleapis.com/v1/'+write.update.name,old=docs.get(key),condition=write.currentDocument;
  if(condition&&(condition.exists===false&&old||condition.updateTime&&condition.updateTime!==old?.updateTime))return new Response('',{status:409});
  const updateTime='revision-'+(++count);docs.set(key,{fields:write.update.fields,updateTime});return Response.json({writeResults:[{updateTime}]});
 }
 if(init.method==='DELETE'){docs.delete(url);return new Response(null,{status:204});}
 return docs.has(url)?Response.json(docs.get(url)):new Response('',{status:404});
};
const vault=createFirestoreVault({getToken:async()=>'server-token',fetchImpl}),key='private/kbs-drive/automatic/files/example';
assert.equal(await vault.get(key),null);
assert(await vault.put(key,'sealed-payload',{onlyIf:{etagDoesNotMatch:'*'}}));
assert.equal(await vault.put(key,'clobber',{onlyIf:{etagDoesNotMatch:'*'}}),null);
const snapshot=await vault.get(key);assert.equal(await snapshot.text(),'sealed-payload');
const competing=await Promise.all([vault.put(key,'winner-a',{onlyIf:{etagMatches:snapshot.etag}}),vault.put(key,'winner-b',{onlyIf:{etagMatches:snapshot.etag}})]);
assert.equal(competing.filter(Boolean).length,1);
const before=calls;await assert.rejects(()=>vault.put('users/owner/materials','bad'));await assert.rejects(()=>vault.put(key,'x'.repeat(751*1024)));assert.equal(calls,before);
fail=true;await assert.rejects(()=>vault.get(key));fail=false;await vault.delete(key);assert.equal(await vault.get(key),null);
console.log('PASS Firestore vault namespace, roundtrip, create-only, concurrent CAS single winner, storage limit and permission failure; mocked service only.');
