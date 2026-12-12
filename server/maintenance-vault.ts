import {serviceOrigin} from '../src/service-origin';
import {APIError,ownerEmail,verifyIdentity} from './firebase-rest';
// Retained solely for the one-time, owner-authorized finalization. No connection UI or OAuth routes.
const DRIVE_ORIGINS=new Set([serviceOrigin]);
const DRIVE_CLIENT='516856837289-3dmja97ks8mmlclel1un7251ovhe18qo.apps.googleusercontent.com';
const PREFIX='private/kbs-drive/';
type Vault={get:(key:string)=>Promise<{text:()=>Promise<string>;etag?:string}|null>;put:(key:string,value:string,options?:{onlyIf:{etagMatches?:string;etagDoesNotMatch?:string}})=>Promise<unknown>;delete:(key:string)=>Promise<unknown>};
export type DriveEnv={DRIVE_VAULT?:Vault;KBS_DRIVE_VAULT_KEY?:string;KBS_ENABLE_LEGACY_MAINTENANCE?:string;KBS_ENABLE_LEGACY_QCP_INSTALL?:string;KBS_METADATA_ONLY?:boolean};
export type Config={clientSecret:string};
export type Connection={refreshToken:string;email:string;connectedAt:string;folderId?:string};
const encoder=new TextEncoder();
const b64=(bytes:Uint8Array)=>btoa(Array.from(bytes,x=>String.fromCharCode(x)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const un64=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
export function vault(env:DriveEnv){if(!env.DRIVE_VAULT||!env.KBS_DRIVE_VAULT_KEY)throw new APIError(503,'drive-setup','إعداد تخزين اتصال Drive على الخادم غير مكتمل.');return env.DRIVE_VAULT}
async function key(env:DriveEnv){vault(env);const bytes=un64(env.KBS_DRIVE_VAULT_KEY!);if(bytes.length!==32)throw new Error('Invalid vault key');return crypto.subtle.importKey('raw',bytes,{name:'AES-GCM'},false,['encrypt','decrypt'])}
export async function seal(env:DriveEnv,value:unknown,context:string){const iv=crypto.getRandomValues(new Uint8Array(12)),data=encoder.encode(JSON.stringify(value));const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(context)},await key(env),data);return b64(iv)+'.'+b64(new Uint8Array(encrypted))}
export async function unseal<T>(env:DriveEnv,value:string,context:string):Promise<T>{const [iv,data]=value.split('.');const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(iv),additionalData:encoder.encode(context)},await key(env),un64(data));return JSON.parse(new TextDecoder().decode(plain))}
export async function read<T>(env:DriveEnv,name:string):Promise<T|null>{const object=await vault(env).get(PREFIX+name);return object?unseal<T>(env,await object.text(),name):null}
export async function write(env:DriveEnv,name:string,value:unknown){return vault(env).put(PREFIX+name,await seal(env,value,name))}
const privateHeaders={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
export function json(value:unknown,status=200){return new Response(JSON.stringify(value),{status,headers:{...privateHeaders,'Content-Type':'application/json; charset=utf-8'}})}
export async function owner(request:Request){const token=request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/)?.[1];if(!token||token.length>6000)throw new APIError(401,'login','سجّل الدخول بحساب مالك النظام أولًا.');const identity=await verifyIdentity(token);if(identity.email!==ownerEmail||!identity.verified)throw new APIError(403,'owner','تنفيذ الصيانة متاح لمالك النظام فقط.');return{token,identity}}
export function requireOrigin(request:Request){if(!DRIVE_ORIGINS.has(request.headers.get('origin')||''))throw new APIError(403,'origin','الصيانة متاحة من الموقع الأساسي فقط.');}
export async function googleJSON(url:string,options:RequestInit){const response=await fetch(url,{...options,signal:AbortSignal.timeout(30000),cache:'no-store'});if(!response.ok){if(response.status===401||response.status===400)throw new APIError(409,'reconnect','تعذر تأكيد تفويض Google. أعد ربط الحساب.');if(response.status===403)throw new APIError(403,'google-access','Google رفض الطلب. راجع صلاحية drive.file ومساحة الحساب.');if(response.status===429)throw new APIError(429,'google-quota','طلبات Drive كثيرة حاليًا. حاول لاحقًا.');throw new APIError(503,'google','تعذر تنفيذ الطلب على Drive. حاول لاحقًا.')}return response.json() as Promise<any>}
async function exchange(params:Record<string,string>){return googleJSON('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({...params,client_id:DRIVE_CLIENT})})}
export async function accessToken(config:Config,connection:Connection){const response=await exchange({grant_type:'refresh_token',refresh_token:connection.refreshToken,client_secret:config.clientSecret});if(typeof response.access_token!=='string')throw new APIError(409,'reconnect','أعد ربط حساب Drive.');return response.access_token as string}
