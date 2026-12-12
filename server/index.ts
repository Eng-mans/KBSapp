import {serviceOrigin} from '../src/service-origin';
import {androidRelease} from '../src/android-release';
import {operatingCopy} from './operating-copy';
import {privacyPage} from './privacy';
import {legacyMedia} from './media-legacy';
import {mediaConnect,mediaCallback} from './media-connect';
import {mediaFiles} from './media-files';
import {photoConsentPage} from './photo-consent-page';
import {servePhoto} from './photo-store';
import {photoMigrationEndpoint} from './photo-migration';
import {formulaEndpoint} from './quality-formulas';
import {APIError} from './firebase-rest';
import {lookupEndpoint,type LookupEnv} from './quality-lookup';
import type {DriveEnv} from './maintenance-vault';
import {finalizationEndpoint} from './finalization';
const allowedOrigins=new Set([serviceOrigin,'https://appassets.androidplatform.net']);
export default {async fetch(request:Request,env:LookupEnv&DriveEnv&{ASSETS:{fetch:(request:Request)=>Promise<Response>}}){
 const url=new URL(request.url);if(url.pathname==='/privacy'&&request.method==='GET')return privacyPage();if(!url.pathname.startsWith('/api/')){
  const response=await env.ASSETS.fetch(request);if(!['/','/index.html','/app-version.json','/offline-sw.js'].includes(url.pathname))return response;
  const h=new Headers(response.headers);h.set('Cache-Control','no-store, max-age=0');h.set('Pragma','no-cache');if(url.pathname==='/offline-sw.js')h.set('Service-Worker-Allowed','/');return new Response(response.body,{status:response.status,headers:h});
 }
 const origin=request.headers.get('origin');const headers:Record<string,string>={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Vary':'Origin'};
 if(origin&&(allowedOrigins.has(origin)||origin===url.origin)){headers['Access-Control-Allow-Origin']=origin;headers['Access-Control-Allow-Headers']='Authorization, Content-Type, Range';headers['Access-Control-Allow-Methods']='GET, POST, OPTIONS';}
 const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers});
 if(origin&&!allowedOrigins.has(origin)&&origin!==url.origin)return json({error:'مصدر الطلب غير مسموح.'},403);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(url.pathname==='/api/releases/android'&&request.method==='GET'){
  try{const response=await env.ASSETS.fetch(new Request(url.origin+'/downloads/android-release.json'));const release=response.ok?androidRelease(await response.json()):null;return release?json(release):json({error:'نسخة الهاتف غير متاحة الآن.'},404)}catch{return json({error:'نسخة الهاتف غير متاحة الآن.'},503)}
 }
 if(url.pathname==='/api/drive/callback'&&request.method==='GET')return url.searchParams.has('state')?mediaCallback(request,env):photoConsentPage();
 if(url.pathname.startsWith('/api/media/files/')||url.pathname.startsWith('/api/media/connection/')){
  try{if(request.method==='POST'&&!allowedOrigins.has(origin||''))throw new APIError(403,'origin','مصدر الطلب غير مسموح.');const result=url.pathname==='/api/media/files/qcp'?await (await import('./quality-control-plans')).qualityControlPlans(request,env):url.pathname==='/api/media/files/operating'?await operatingCopy(request,env):url.pathname==='/api/media/files/legacy'?await legacyMedia(request,env):url.pathname.startsWith('/api/media/files/')?await mediaFiles(request,env):await mediaConnect(request,env);if(!(result instanceof Response))return json(result);const h=new Headers(result.headers);for(const k of ['Access-Control-Allow-Origin','Access-Control-Allow-Headers','Access-Control-Allow-Methods','Vary'])if(headers[k])h.set(k,headers[k]);return new Response(result.body,{status:result.status,headers:h})}catch(e){console.warn('kbs-media-operation-failed',{code:e instanceof APIError?e.code:'unexpected'});return e instanceof APIError?json({error:e.message,code:e.code},e.status):json({error:'تعذر إكمال عملية الملف. الملف الأصلي محفوظ.',code:'media-unavailable'},503)}
 }
 if(url.pathname.startsWith('/api/media/photo/')||url.pathname.startsWith('/api/media/photo-migration/')){
  try{const response=await (url.pathname.startsWith('/api/media/photo/')?servePhoto(request,env):photoMigrationEndpoint(request,env));const h=new Headers(response.headers);for(const [key,value] of Object.entries(headers))if(key!=='Content-Type'&&key!=='Cache-Control')h.set(key,value);return new Response(response.body,{status:response.status,headers:h})}catch(e){console.warn('kbs-photo-transfer-failed',{code:e instanceof APIError?e.code:'unexpected'});return e instanceof APIError?json({error:e.message,code:e.code,...((e as any).retryAt?{retryAt:(e as any).retryAt}:{})},e.status):json({error:'تعذر إكمال نقل الصور. الصور الأصلية محفوظة.',code:'photo-unavailable'},503)}
 }
 if(url.pathname==='/api/maintenance/finalize-attachments'){
  try{if(env.KBS_ENABLE_LEGACY_MAINTENANCE!=='true')throw new APIError(409,'legacy-job-disabled','الصيانة القديمة متوقفة لحين اعتماد النسخة الاحتياطية وخطة النقل.');return await finalizationEndpoint(request,env)}catch(e){console.warn('kbs-finalization-failed',{code:e instanceof APIError?e.code:'unexpected',stage:(e as any)?.stage,httpStatus:(e as any)?.upstreamStatus,serviceCode:(e as any)?.serviceCode});return e instanceof APIError?json({error:e.message,code:e.code,...((e as any).retryAt?{retryAt:(e as any).retryAt}:{})},e.status):json({error:'لم تكتمل مراجعة المرفقات. الملفات محفوظة.',code:'maintenance-unavailable'},503)}
 }
 if(!['/api/quality/material-lookup','/api/quality/formulations'].includes(url.pathname))return json({error:'المسار غير موجود.'},404);
 try{return json(await (url.pathname==='/api/quality/formulations'?formulaEndpoint(request,env):lookupEndpoint(request,env)))}catch(e){return e instanceof APIError?json({error:e.message,code:e.code},e.status):json({error:'تعذر التحقق الآن. حاول مرة أخرى.',code:'unavailable'},503)}
}};
