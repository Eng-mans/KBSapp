export const project='kbs1-3e726';
export const ownerEmail='ji4mans13@gmail.com';
export const apiKey='AIzaSyDIPQQh_C5gE55kwy8Hono04WaEb6WlXZw';
export const base=`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
export class APIError extends Error{constructor(public status:number,public code:string,message:string){super(message)}}
export function decode(v:any):any{if(!v)return null;if('stringValue'in v)return v.stringValue;if('integerValue'in v)return Number(v.integerValue);if('doubleValue'in v)return v.doubleValue;if('booleanValue'in v)return v.booleanValue;if('timestampValue'in v)return v.timestampValue;if('arrayValue'in v)return(v.arrayValue.values||[]).map(decode);if('mapValue'in v)return decodeFields(v.mapValue.fields||{});return null}
export function decodeFields(fields:Record<string,any>){return Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,decode(v)]))}
export function encode(v:any):any{if(typeof v==='string')return{stringValue:v};if(typeof v==='number')return{integerValue:String(v)};if(typeof v==='boolean')return{booleanValue:v};if(Array.isArray(v))return{arrayValue:{values:v.map(encode)}};if(v&&typeof v==='object')return{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}};return{nullValue:null}}
export async function requestJSON(url:string,token:string,options:RequestInit={}){
 const r=await fetch(url,{...options,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(15000),cache:'no-store'});
 if(!r.ok){if(r.status===404)return null;if(r.status===403)throw new APIError(403,'firebase-permission','تعذر الوصول إلى Firebase. راجع قواعد البحث الآمن وصلاحية حساب الخادم.');if(r.status===409||r.status===412)throw new APIError(429,'rate-conflict','يوجد طلب آخر جارٍ. انتظر قليلًا ثم أعد المحاولة.');if(r.status===429)throw new APIError(429,'quota','تم بلوغ حد الاستخدام. حاول لاحقًا.');throw new APIError(503,'firebase-unavailable','تعذر التحقق الآن. حاول مرة أخرى عند استقرار الاتصال.')}return r.json();
}
export async function document(path:string,token:string){return requestJSON(`${base}/${path.split('/').map(encodeURIComponent).join('/')}`,token)}
const b64=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const json64=(v:unknown)=>b64(new TextEncoder().encode(JSON.stringify(v)));
export async function verifyIdentity(idToken:string){
 // Google's Identity Toolkit validates the Firebase token and returns current account state.
 const r=await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken}),signal:AbortSignal.timeout(10000),cache:'no-store'});
 if(!r.ok)throw new APIError(401,'login','انتهت جلسة الدخول. سجّل الدخول مجددًا.');const body=await r.json() as any;const user=body.users?.[0];
 if(!user?.localId||!user.email||user.disabled)throw new APIError(401,'login','حساب الدخول غير متاح.');let claims:any;try{claims=JSON.parse(atob(idToken.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')))}catch{throw new APIError(401,'login','جلسة الدخول غير صالحة.');}
 const now=Date.now()/1000;
 if(typeof claims.exp!=='number'||typeof claims.iat!=='number'||typeof claims.auth_time!=='number'||claims.aud!==project||claims.iss!==`https://securetoken.google.com/${project}`||claims.sub!==user.localId||claims.exp<=now||claims.iat>now+30||!claims.auth_time||claims.auth_time>now+30||claims.auth_time<Number(user.validSince||0))throw new APIError(401,'login','جلسة الدخول غير صالحة. سجّل الدخول مجددًا.');
 return {uid:user.localId as string,email:(user.email as string).toLowerCase(),verified:!!user.emailVerified};
}
let oauth:{key:string;token:string;until:number}|undefined;
export async function serviceToken(secret:string){
 let account:any;try{account=JSON.parse(secret)}catch{throw new APIError(503,'setup','إعداد اتصال الخادم بـFirebase غير مكتمل.')}
 if(account.project_id!==project||typeof account.client_email!=='string'||typeof account.private_key!=='string')throw new APIError(503,'setup','إعداد اتصال الخادم لا يطابق مشروع KBS.');
 const key=account.client_email+account.private_key_id;
 if(oauth&&oauth.key===key&&oauth.until>Date.now())return oauth.token;
 const now=Math.floor(Date.now()/1000),header=json64({alg:'RS256',typ:'JWT'}),claims=json64({iss:account.client_email,scope:'https://www.googleapis.com/auth/datastore',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
 const raw=Uint8Array.from(atob(account.private_key.replace(/-----[^-]+-----/g,'').replace(/\s/g,'')),c=>c.charCodeAt(0));
 const signing=await crypto.subtle.importKey('pkcs8',raw,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);const unsigned=`${header}.${claims}`,signature=b64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',signing,new TextEncoder().encode(unsigned))));
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:`${unsigned}.${signature}`}),signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw new APIError(503,'setup','تعذر اتصال حساب الخادم بـFirebase. راجع إعداد الخدمة.');const body=await r.json() as any;oauth={key,token:body.access_token,until:Date.now()+(Number(body.expires_in)-120)*1000};return oauth.token;
}
