import {readdir,readFile,writeFile} from 'node:fs/promises';
const {build}=JSON.parse(await readFile('public/app-version.json','utf8'));
const files=(await readdir('dist/assets')).filter(n=>/\.(mjs|js|css|woff2?|png|svg)$/.test(n)).map(n=>'/assets/'+n);
const shell=['/',...files];
await writeFile('dist/offline-sw.js',`const CACHE='kbs-shell-${build}';const FILES=${JSON.stringify(shell)};
self.addEventListener('install',event=>event.waitUntil((async()=>{const c=await caches.open(CACHE);for(const url of FILES){const response=await fetch(url,{cache:'reload'});if(!response.ok)throw new Error('Offline preparation failed');await c.put(url,response)}await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{const old=(await caches.keys()).filter(k=>k.startsWith('kbs-shell-')&&k!==CACHE);for(const k of old.slice(0,-2))await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',event=>{const u=new URL(event.request.url);if(event.request.method!=='GET'||u.origin!==self.location.origin)return;if(u.pathname.startsWith('/api/')||u.pathname==='/app-version.json'||u.pathname.startsWith('/downloads/'))return;if(event.request.mode==='navigate'){event.respondWith((async()=>{try{return await fetch(event.request,{cache:'no-store',signal:AbortSignal.timeout(12000)})}catch{const c=await caches.open(CACHE);return await c.match('/')||Response.error()}})());return}if(u.pathname.startsWith('/assets/'))event.respondWith((async()=>{const cached=await caches.match(event.request);if(cached)return cached;const response=await fetch(event.request);if(response.ok){const c=await caches.open(CACHE);await c.put(event.request,response.clone())}return response})())});`);
console.log('Offline shell:',files.length,'assets');
