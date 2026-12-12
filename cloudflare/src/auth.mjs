import {decode} from './crypto.mjs';
import {demand,fields,permissions,Fault,fetchDirect} from './core.mjs';
let certs=null,expires=0,lastRefresh=0;
async function claims(token,env,net,stage){
 stage("jwt-claims");
 let h,c,s,parts;try{parts=token.split('.');demand(parts.length===3);h=JSON.parse(new TextDecoder().decode(decode(parts[0])));c=JSON.parse(new TextDecoder().decode(decode(parts[1])));s=decode(parts[2]);}catch{throw new Fault(401,'invalid-session');}
 const now=Math.floor(Date.now()/1000);
 demand(h.alg==='RS256'&&typeof h.kid==='string'&&c.aud===env.FIREBASE_PROJECT_ID&&c.iss==='https://securetoken.google.com/'+env.FIREBASE_PROJECT_ID&&typeof c.sub==='string'&&c.sub.length>0&&c.sub.length<=128&&Number.isInteger(c.exp)&&c.exp>now&&Number.isInteger(c.iat)&&c.iat<=now&&Number.isInteger(c.auth_time)&&c.auth_time<=now&&typeof c.email==='string',401,'invalid-session');
 if(!certs||expires<Date.now()||(!certs.some(k=>k.kid===h.kid)&&Date.now()-lastRefresh>60000)){
  stage('jwt-certificates');
  const r=await fetchDirect(net,'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');demand(r.ok,503,'identity-unavailable');certs=(await r.json()).keys;lastRefresh=Date.now();expires=Date.now()+Math.min(3600,Number(/max-age=(\d+)/.exec(r.headers.get('cache-control')||'')?.[1]||300))*1000;
 }
 const jwk=certs.find(k=>k.kid===h.kid);demand(jwk,401,'invalid-session');
 stage('jwt-key-import');
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 stage('jwt-signature');
 demand(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,s,new TextEncoder().encode(parts[0]+'.'+parts[1])),401,'invalid-session');return c;
}
export function firestore(env,token,net){
 const base='https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(env.FIREBASE_PROJECT_ID)+'/databases/(default)/documents';
 async function call(path,init={}){return fetchDirect(net,base+path,{...init,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...init.headers}});}
 return {
  async get(path){const r=await call('/'+path.split('/').map(encodeURIComponent).join('/'));if(r.status===404)return null;demand(r.ok,r.status===403?403:503,r.status===403?'file-forbidden':'database-unavailable');return fields((await r.json()).fields||{});},
  async byField(owner,collection,field,value,view){
   if(!view.length)return[];
   const filters=[{fieldFilter:{field:{fieldPath:field},op:'EQUAL',value:{stringValue:value}}}];
   if(collection!=='directPhotos')filters.push({fieldFilter:{field:{fieldPath:'context.section'},op:'IN',value:{arrayValue:{values:view.map(s=>({stringValue:s}))}}}});
   const structuredQuery={from:[{collectionId:collection}],where:filters.length===1?filters[0]:{compositeFilter:{op:'AND',filters}},limit:2};
   const r=await call('/users/'+encodeURIComponent(owner)+':runQuery',{method:'POST',body:JSON.stringify({structuredQuery})});
   // Firestore still enforces the user's live security rules. Never retry as an Admin.
   if(r.status===403)return[];
   demand(r.ok,503,'file-index-unavailable');return(await r.json()).filter(x=>x.document).map(x=>fields(x.document.fields||{}));
  },
  async byDriveId(owner,collection,id,view){return this.byField(owner,collection,'driveId',id,view);},
  async byId(owner,collection,id,view){return this.byField(owner,collection,'id',id,view);}
 };
}
export async function authenticate(request,env,net=fetch,stage=()=>{}){
 const token=request.headers.get('Authorization')?.match(/^Bearer ([\w.-]+)$/)?.[1];demand(token&&token.length<16000,401,'sign-in-required');
 const c=await claims(token,env,net,stage);
 stage("firebase-account");
 const r=await fetchDirect(net,'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(env.FIREBASE_API_KEY),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token})});
 if(r.status>=500||r.status===429)throw new Fault(503,'identity-unavailable');
 demand(r.ok,401,'sign-in-required');const u=(await r.json()).users?.[0];
 demand(u&&u.localId===c.sub&&!u.disabled&&u.email?.toLowerCase()===c.email.toLowerCase()&&Number(u.validSince||0)<=c.auth_time,401,'sign-in-required');
 const store=firestore(env,token,net),email=c.email.toLowerCase(),owner=c.sub===env.KBS_OWNER_UID&&email===env.KBS_OWNER_EMAIL.toLowerCase();
 if(owner)return{uid:c.sub,owner:env.KBS_OWNER_UID,isOwner:true,view:['materials','formulations','experiments','products','projects','machines','videos'],edit:['materials','formulations','experiments','products','projects','machines','videos'],store};
 stage('firebase-membership');
 const m=await store.get('workspaceAccess/'+email);
 if(m){demand(m.active===true&&!m.deleted&&m.loginMode!=='pin'&&m.ownerUid===env.KBS_OWNER_UID&&(u.emailVerified===true||m.userUid===c.sub));const p=permissions(m);return{uid:c.sub,owner:m.ownerUid,isOwner:false,...p,store};}
 const legacyOwner=c.workspaceOwnerUid||c.materialsOwnerUid;demand(u.emailVerified===true&&legacyOwner===env.KBS_OWNER_UID&&['admin','viewer'].includes(c.role));
 const p=permissions({role:c.role,sections:c.sections||[]});return{uid:c.sub,owner:env.KBS_OWNER_UID,isOwner:false,...p,store};
}
