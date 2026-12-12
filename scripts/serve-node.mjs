import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,relative} from 'node:path';
import {Readable} from 'node:stream';
import {createFirestoreVault} from './firestore-vault.mjs';
const production=process.argv.includes('--production');
const port=Number(process.env.PORT||3000);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
const configuredOrigin=(process.env.PUBLIC_APP_ORIGIN||process.env.APP_URL||'').trim();
if(configuredOrigin){const u=new URL(configuredOrigin);if(u.origin!==configuredOrigin||!['http:','https:'].includes(u.protocol)||u.protocol==='http:'&&!['localhost','127.0.0.1'].includes(u.hostname))throw Error('Invalid PUBLIC_APP_ORIGIN');}
if(production&&!configuredOrigin)throw Error('Configure PUBLIC_APP_ORIGIN with the exact published HTTPS origin');
// Fixed server identity, never derived from caller-controlled Host/forwarded headers.
globalThis.__KBS_PUBLIC_ORIGIN__=configuredOrigin||`http://localhost:${port}`;
const trustedOrigin=globalThis.__KBS_PUBLIC_ORIGIN__;
const hosts=(process.env.DEV_ALLOWED_HOSTS||'').split(',').map(s=>s.trim()).filter(Boolean);
if(hosts.some(h=>h.startsWith('.')||h==='*'||h.includes('/')||h.includes(':')))throw Error('DEV_ALLOWED_HOSTS must contain exact hostnames');
if(configuredOrigin)hosts.push(new URL(configuredOrigin).hostname);
const vite=production?null:await(await import('vite')).createServer({server:{middlewareMode:true,allowedHosts:[...new Set(hosts)],hmr:process.env.DISABLE_HMR!=='true'},appType:'spa'});
const assets=resolve('dist/client');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.pdf':'application/pdf','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf'};
async function staticResponse(request){
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
 let pathname;try{pathname=decodeURIComponent(new URL(request.url).pathname)}catch{return new Response('Bad path',{status:400})}
 let file=resolve(assets,'.'+pathname);const rel=relative(assets,file);
 if(rel.startsWith('..')||rel.startsWith('/')||pathname.includes('\0')||pathname.split('/').some(p=>p.startsWith('.')))return new Response('Forbidden',{status:403});
 try{if(!(await stat(file)).isFile())throw Error()}catch{if(extname(pathname))return new Response('Not found',{status:404});file=resolve(assets,'index.html')}
 try{return new Response(request.method==='HEAD'?null:await readFile(file),{headers:{'Content-Type':mime[extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'}})}catch{return new Response('Build unavailable',{status:503})}
}
const worker=production?(await import('../dist/server/index.js')).default:null;
const tokenModule=production?await import('../dist/server/runtime-token.js'):await vite.ssrLoadModule('/server/firebase-rest.ts');
const vaultSecret=process.env.KBS_VAULT_SERVICE_ACCOUNT;
const storage=vaultSecret?createFirestoreVault({getToken:()=>tokenModule.serviceToken(vaultSecret)}):undefined;
const env={KBS_FIREBASE_SERVICE_ACCOUNT:process.env.KBS_FIREBASE_SERVICE_ACCOUNT,DRIVE_VAULT:storage,KBS_DRIVE_VAULT_KEY:process.env.KBS_DRIVE_VAULT_KEY,KBS_METADATA_ONLY:true,KBS_ENABLE_LEGACY_MAINTENANCE:'false',KBS_ENABLE_LEGACY_QCP_INSTALL:'false',ASSETS:{fetch:staticResponse}};
const server=createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url||'/',trustedOrigin).pathname;
  // Development Vite only serves public client content. Sensitive source paths
  // are never delegated to the development static server.
  if(!production&&!pathname.startsWith('/api/')&&pathname!=='/privacy'){
   const allowedDevModule=/^\/node_modules\/(?:\.vite\/deps\/[A-Za-z0-9._-]+\.(?:js|mjs)(?:\.map)?|vite\/dist\/client\/env\.mjs|(?:\.pnpm\/pdfjs-dist@[^/]+\/node_modules\/)?pdfjs-dist\/build\/pdf\.worker\.mjs)$/.test(pathname);
   if((!allowedDevModule&&/^\/(server|scripts|tests|source-archive|docs|verification|node_modules|\.)(\/|$)/.test(pathname))||pathname.startsWith('/@fs/')||pathname.includes('..')){res.writeHead(403);res.end();return;}
   vite.middlewares(req,res);return;
  }
  const url=new URL(req.url||'/',trustedOrigin);if(url.origin!==trustedOrigin){res.writeHead(400);res.end();return;}
  const headers=new Headers();for(const[k,v]of Object.entries(req.headers))if(v!==undefined)headers.set(k,Array.isArray(v)?v.join(','):v);
  // Existing upload protocol uses 1 MiB chunks; JSON/QCP requests may reach 400 KB.
  const max=url.pathname==='/api/media/files/chunk'?1024*1024:512*1024;
  if(Number(headers.get('content-length')||0)>max){res.writeHead(413);res.end();return;}
  const chunks=[];let size=0;
  if(!['GET','HEAD'].includes(req.method||'GET'))for await(const chunk of req){size+=chunk.length;if(size>max){res.writeHead(413);res.end();return;}chunks.push(chunk);}
  const body=chunks.length?Buffer.concat(chunks):undefined;
  const request=new Request(url,{method:req.method||'GET',headers,...(body?{body}:{})});
  const handler=worker||(await vite.ssrLoadModule('/server/index.ts')).default;
  const response=await handler.fetch(request,env);
  res.writeHead(response.status,Object.fromEntries(response.headers));
  if(req.method==='HEAD'||!response.body)res.end();else Readable.fromWeb(response.body).on('error',()=>res.destroy()).pipe(res);
 }catch{if(!res.headersSent){res.writeHead(503,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify({error:'تعذر إكمال الطلب. راجع إعداد خدمة KBS.'}));}else res.destroy();}
});
server.requestTimeout=120000;
server.listen(port,'0.0.0.0',()=>console.log('KBS '+(production?'production':'development')+' listening on '+port));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await vite?.close();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),2000).unref()});
