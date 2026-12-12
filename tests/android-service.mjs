import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const record={version:'2.5.1',versionCode:10,filename:'KBS-Android-Current-v2.5.1.apk',sha256:'a'.repeat(64),webBuild:'b'.repeat(20),packageId:'com.kbs.industrial.current',independentInstall:true};
let calls=0,current=record;const env={ASSETS:{fetch:async r=>{calls++;assert(new URL(r.url).pathname==='/downloads/android-release.json');return Response.json(current)}}};
const req=origin=>new Request('https://kbs-industrial-workspace.ji4mans13.chatgpt.site/api/releases/android',{headers:{Origin:origin}});
let r=await worker.fetch(req('https://appassets.androidplatform.net'),env);assert.equal(r.status,200);assert.equal(r.headers.get('Access-Control-Allow-Origin'),'https://appassets.androidplatform.net');assert.deepEqual(await r.json(),record);
r=await worker.fetch(req('https://untrusted.example'),env);assert.equal(r.status,403);assert.equal(calls,1);
current={...record,filename:'../../private.apk'};r=await worker.fetch(req('https://appassets.androidplatform.net'),env);assert.equal(r.status,404);
console.log('PASS Android release API: public validated metadata, native CORS, rejected foreign origins and no arbitrary asset lookup.');
