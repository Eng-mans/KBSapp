import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fetchDirect} from '../src/core.mjs';
import {firestore} from '../src/auth.mjs';
test('Workers-compatible requests refuse every redirect without forwarding credentials',async()=>{
 for(const status of [301,302,303,307,308]){const calls=[];const net=async(url,init)=>{assert.equal(init.redirect,'manual');calls.push([url,init]);return new Response(null,{status,headers:{Location:'https://untrusted.example'}});};
 await assert.rejects(()=>fetchDirect(net,'https://identitytoolkit.googleapis.com/test',{headers:{Authorization:'Bearer private-test'}}),e=>e.code==='upstream-redirect-blocked');assert.equal(calls.length,1);assert(!calls[0][0].includes('untrusted'));}
});
test('Firestore queries use manual redirects and preserve the caller identity',async()=>{
 const calls=[],store=firestore({FIREBASE_PROJECT_ID:'test'},'private-test',async(url,init)=>{assert.equal(init.redirect,'manual');calls.push([url,init]);return Response.json([]);});
 await store.byId('owner','nativeMedia','file',['materials']);assert.equal(calls.length,1);assert.equal(calls[0][1].headers.Authorization,'Bearer private-test');
});
