import {demand,isId,quote,Fault,sessionURL,fetchDirect} from './core.mjs';
let cached=null;
export function drive(env,net=fetch){
 async function token(){
  if(cached?.refresh===env.DRIVE_REFRESH_TOKEN&&cached.exp>Date.now())return cached.token;
  demand(env.DRIVE_CLIENT_ID&&env.DRIVE_CLIENT_SECRET&&env.DRIVE_REFRESH_TOKEN,503,'owner-drive-not-connected');
  const r=await fetchDirect(net,'https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.DRIVE_CLIENT_ID,client_secret:env.DRIVE_CLIENT_SECRET,refresh_token:env.DRIVE_REFRESH_TOKEN,grant_type:'refresh_token'})});
  demand(r.ok,503,'owner-drive-reconnect-required');const t=await r.json();demand(t.access_token&&t.token_type?.toLowerCase()==='bearer',503,'owner-drive-reconnect-required');cached={refresh:env.DRIVE_REFRESH_TOKEN,token:t.access_token,exp:Date.now()+Math.max(0,Number(t.expires_in||300)-60)*1000};return t.access_token;
 }
 async function call(path,init={}){
  const url=path.startsWith('https://')?path:'https://www.googleapis.com/drive/v3/'+path;
  if(path.startsWith('https://'))demand(sessionURL(url)||url==='https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id',400,'invalid-drive-destination');
  const r=await net(url,{...init,redirect:'manual',headers:{Authorization:'Bearer '+await token(),'Cache-Control':'no-store',...init.headers}});
  if(r.status===401)cached=null;
  demand(![301,302,303,307].includes(r.status),502,'drive-redirect-blocked');return r;
 }
 async function json(path,init={}){const r=await call(path,init);if(r.status===404)throw new Fault(404,'file-not-found');demand(r.ok,r.status===403?403:502,r.status===403?'drive-file-unavailable':'drive-unavailable');return r.json();}
 const meta=id=>{demand(isId(id),400,'invalid-drive-id');return json('files/'+id+'?fields=id,name,mimeType,size,sha256Checksum,trashed,parents,appProperties');};
 async function rooted(f){
  demand(!f.trashed&&f.mimeType!=='application/vnd.google-apps.shortcut',403,'file-outside-workspace');
  let parents=f.parents||[],seen=new Set([f.id]);
  for(let depth=0;depth<16&&parents.length;depth++){
   if(parents.includes(env.KBS_DRIVE_ROOT_ID))return;
   demand(parents.length===1&&!seen.has(parents[0]),403,'file-outside-workspace');seen.add(parents[0]);const p=await meta(parents[0]);demand(!p.trashed&&p.mimeType==='application/vnd.google-apps.folder',403,'file-outside-workspace');parents=p.parents||[];
  }
  throw new Fault(403,'file-outside-workspace');
 }
 async function list(q){const params=new URLSearchParams({q,fields:'files(id,name,mimeType,size,sha256Checksum,trashed,parents,appProperties)',pageSize:'2'});return(await json('files?'+params)).files||[];}
 async function folder(parent,name){
  demand(isId(parent));const q="'"+quote(parent)+"' in parents and trashed = false and mimeType = 'application/vnd.google-apps.folder' and name = '"+quote(name)+"'";
  const files=await list(q);demand(files.length<2,409,'duplicate-folders');if(files.length)return files[0].id;
  return(await json('files?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,mimeType:'application/vnd.google-apps.folder',parents:[parent]})})).id;
 }
 return{call,json,meta,rooted,list,folder};
}
