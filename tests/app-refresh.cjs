const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('node:assert/strict');
function load(file,globals={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports,require:()=>({}),URL,Request,Response,Headers,Set,console,...globals});return exports}
let replaced='',updated=0,state='installing',listeners=new Set();const worker={get state(){return state},addEventListener:(_,f)=>listeners.add(f),removeEventListener:(_,f)=>listeners.delete(f)};
const nav={onLine:true,serviceWorker:{getRegistration:async()=>({installing:worker,waiting:null,update:async()=>{updated++;setTimeout(()=>{state='activated';for(const f of listeners)f()},1)}})}};
const m=load('src/app-refresh.ts',{navigator:nav,location:{href:'https://kbs-test.example/?keep=1#section',replace:url=>{assert.equal(state,'activated');replaced=url}},setTimeout,clearTimeout});
(async()=>{
 await m.refreshApplication('new-build');assert.equal(updated,1);assert.equal(new URL(replaced).searchParams.get('kbs-update'),'new-build');assert.equal(new URL(replaced).searchParams.get('keep'),'1');assert.equal(new URL(replaced).hash,'#section');assert.equal(listeners.size,0);
 nav.onLine=false;replaced='';await assert.rejects(()=>m.refreshApplication('new'),/اتصال/);assert.equal(replaced,'');nav.onLine=true;
 state='installing';nav.serviceWorker.getRegistration=async()=>({installing:worker,update:async()=>{setTimeout(()=>{state='redundant';for(const f of listeners)f()},1)}});await assert.rejects(()=>m.refreshApplication('new'),/تعذر/);assert.equal(replaced,'');
 const workerModule=load('server/index.ts').default,env={ASSETS:{fetch:async()=>new Response('asset',{headers:{'Cache-Control':'public,max-age=86400'}})}};
 for(const path of ['/','/index.html','/app-version.json','/offline-sw.js']){const r=await workerModule.fetch(new Request('https://example.test'+path),env);assert.equal(r.headers.get('Cache-Control'),'no-store, max-age=0');assert.equal(r.headers.has('Clear-Site-Data'),false);assert.equal(await r.text(),'asset')}
 const r=await workerModule.fetch(new Request('https://example.test/assets/hashed.js'),env);assert.equal(r.headers.get('Cache-Control'),'public,max-age=86400');
 const refreshSource=fs.readFileSync('src/app-refresh.ts','utf8');assert(!/indexedDB|localStorage\.clear|caches\.delete|unregister\(/.test(refreshSource),'refresh must preserve pending user data and offline media');
 const sw=fs.readFileSync('scripts/build-offline.mjs','utf8');assert(sw.includes("cache:'no-store',signal:AbortSignal.timeout(12000)"));assert(sw.includes("const c=await caches.open(CACHE);return await c.match('/')"));assert(sw.includes("u.pathname.startsWith('/api/')"));
 console.log('PASS shell refresh: waits for activated worker, preserves current URL/state and offline data, fails without reload when disconnected/install fails, network-only HTML/version/worker and immutable assets retained.');
})().catch(e=>{console.error(e);process.exitCode=1});
