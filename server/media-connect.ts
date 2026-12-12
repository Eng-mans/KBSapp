import {MEDIA_CLIENT,MEDIA_ORIGIN} from '../src/media-model';
import {APIError,ownerEmail} from './firebase-rest';
import {owner,read,write,seal,unseal,googleJSON,type DriveEnv,type Config} from './maintenance-vault';
import {MEDIA_ROOT,type MediaConnection} from './media-drive';
const redirect=MEDIA_ORIGIN+'/api/drive/callback';
export async function mediaConnect(request:Request,env:DriveEnv){
 const {identity}=await owner(request);const path=new URL(request.url).pathname;
 if(path.endsWith('/status')){const c=await read<MediaConnection>(env,'automatic/connection');return {connected:c?.owner===identity.uid,email:c?.email||''}}
 const text=await request.text();if(text.length>4000)throw new APIError(413,'input','بيانات الإعداد كبيرة.');let body:any;try{body=JSON.parse(text)}catch{throw new APIError(400,'input','إعداد غير صالح.')}
 const saved=await read<Config>(env,'automatic/config'),secret=typeof body.clientSecret==='string'?body.clientSecret.trim():saved?.clientSecret;
 if(!secret||secret.length<12||secret.length>512)throw new APIError(400,'secret','أدخل Client secret الخاص بعميل KBS Drive.');
 await write(env,'automatic/config',{clientSecret:secret});const nonce=crypto.randomUUID();const state=await seal(env,{owner:identity.uid,nonce,expires:Date.now()+600000},'automatic-oauth');await write(env,'automatic/pending/'+nonce,{owner:identity.uid});
 const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');url.search=new URLSearchParams({client_id:MEDIA_CLIENT,redirect_uri:redirect,response_type:'code',scope:'https://www.googleapis.com/auth/drive.file',access_type:'offline',prompt:'consent select_account',login_hint:ownerEmail,state}).toString();return {url:url.href};
}
export async function mediaCallback(request:Request,env:DriveEnv){
 const url=new URL(request.url);let message='لم يكتمل ربط الرفع التلقائي.';let ok=false;
 try{const state=await unseal<{owner:string;nonce:string;expires:number}>(env,url.searchParams.get('state')||'','automatic-oauth');if(state.expires<Date.now()||!state.owner||!state.nonce)throw Error();const pending=await read<{owner:string}>(env,'automatic/pending/'+state.nonce);if(pending?.owner!==state.owner)throw Error();
 const code=url.searchParams.get('code');if(!code||code.length>4096)throw Error();const config=await read<Config>(env,'automatic/config');if(!config)throw Error();
 const result=await googleJSON('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:MEDIA_CLIENT,client_secret:config.clientSecret,redirect_uri:redirect,grant_type:'authorization_code',code})});
 if(typeof result.refresh_token!=='string'||!String(result.scope||'').split(' ').includes('https://www.googleapis.com/auth/drive.file'))throw Error();
 const about=await googleJSON('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)',{headers:{Authorization:'Bearer '+result.access_token}});if(about.user?.emailAddress?.toLowerCase()!==ownerEmail)throw Error();
 await googleJSON('https://www.googleapis.com/drive/v3/files/'+MEDIA_ROOT+'?fields=id',{headers:{Authorization:'Bearer '+result.access_token}});
 await write(env,'automatic/connection',{owner:state.owner,refreshToken:result.refresh_token,email:ownerEmail,connectedAt:new Date().toISOString(),folderId:MEDIA_ROOT});
 await write(env,'automatic/pending/'+state.nonce,{used:true});ok=true;message='تم تفعيل الرفع التلقائي على Drive.';
 }catch{console.warn('kbs-media-connect-incomplete')}
 const nonce=crypto.randomUUID();const value=JSON.stringify({type:'kbs-media-connected',ok,message}).replace(/</g,'\\u003c');return new Response(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>KBS</title><p>${message}</p><script nonce="${nonce}">history.replaceState(null,'',location.pathname);if(window.opener){window.opener.postMessage(${value},${JSON.stringify(MEDIA_ORIGIN)});window.close()}</script></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; frame-ancestors 'none'`}});
}
