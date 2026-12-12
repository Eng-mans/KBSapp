import {firebaseFailure,MaintenanceError} from './maintenance-errors';
import {APIError,base,decodeFields,encode} from './firebase-rest';
import {owner,requireOrigin,read,write,vault,json,accessToken,type DriveEnv,type Config,type Connection} from './maintenance-vault';
import {body,sha,meta,verify,lock} from './media-integrity';
import {FINALIZATION_JOB,finalizeReferences,type VerifiedReport} from './finalization-model';
import manifest from './reports-import-manifest.json';
import baselineInfo from './cleanup-baseline.json';
import {cleanupCandidates,RECORD_COLLECTIONS,FILE_COLLECTIONS,type StoredRecord} from './cleanup-model';
const resource=base.replace('https://firestore.googleapis.com/v1/','');
async function firebase(token:string,url:string,data:unknown,stage='scan'){
 const response=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(45000),cache:'no-store'});
 if(!response.ok)throw await firebaseFailure(response,stage);return response.json() as Promise<any>;
}
async function originals(env:DriveEnv){
 const config=await read<Config>(env,'config'),connection=await read<Connection>(env,'connection');if(!config||!connection)throw new APIError(409,'backup-access','تعذر الوصول إلى نسخة الاسترجاع؛ لم تُحذف ملفات.');
 const token=await accessToken(config,connection),records:StoredRecord[]=[];
 for(const archive of baselineInfo.archives){
  await verify(await meta(archive.id,token),archive.sha256,archive.size,token);
  const response=await fetch('https://www.googleapis.com/drive/v3/files/'+archive.id+'?alt=media',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(60000),cache:'no-store'});
  if(!response.ok)throw new APIError(409,'backup','تعذر تنزيل نسخة الاسترجاع؛ لم يُسمح بالحذف.');
  const blob=await body(new Request('https://internal.invalid',{method:'POST',body:response.body,duplex:'half'} as RequestInit),4*1024*1024);
  if(blob.size!==archive.size||await sha(await blob.arrayBuffer())!==archive.sha256)throw new APIError(409,'backup','نسخة الاسترجاع لم تجتز فحص السلامة؛ لم يُسمح بالحذف.');
  const page=JSON.parse(await blob.text());if(page.schema!=='kbs-firestore-copy-page'||page.version!==1||page.ownerUid!==baselineInfo.ownerUid||page.collection!==`users/${baselineInfo.ownerUid}/${archive.collection}`||!Array.isArray(page.documents))throw new APIError(409,'backup','صيغة نسخة الاسترجاع لا تطابق الأرشيف.');
  for(const record of page.documents){if(typeof record.path!=='string'||!record.path.startsWith(page.collection+'/')||record.path.split('/').length!==4||record.path.endsWith('/_state')||!record.data)throw new APIError(409,'backup','مسار غير صالح في الأرشيف.');records.push(record)}
 }
 return records;
}
// Use the same optimistic commit protocol as the Firebase Web SDK, without
// requiring an explicit server transaction for a Firebase user session.
async function scan(token:string,uid:string){
 const all:StoredRecord[]=[],current:StoredRecord[]=[];
 for(const collection of [...RECORD_COLLECTIONS,...FILE_COLLECTIONS]){
  const result=await firebase(token,base+'/users/'+uid+':runQuery',{structuredQuery:{from:[{collectionId:collection}]}},collection);
  if(!Array.isArray(result))throw new APIError(503,'cleanup-scan','لم يكتمل فحص أحد الأقسام.');
  for(const row of result){if(!row||row.error||(!row.document&&!row.readTime))throw new APIError(503,'cleanup-scan','لم يكتمل فحص أحد الأقسام؛ لم تُحذف ملفات.');if(!row.document)continue;const doc=row.document,prefix=resource+'/users/'+uid+'/'+collection+'/';if(typeof doc.name!=='string'||!doc.name.startsWith(prefix)||doc.name.slice(prefix.length).includes('/'))throw new APIError(503,'cleanup-scan','نتيجة فحص غير متوقعة.');
   const record={name:doc.name,path:doc.name.slice(resource.length+1),data:decodeFields(doc.fields||{}),updateTime:doc.updateTime};if(FILE_COLLECTIONS.includes(collection))current.push(record);else all.push(record);
  }
 }
 // The app changes these collection markers atomically with record writes,
 // including inserts. Verify a missing marker too, so first-time inserts conflict.
 const markers=['materials','formulations','experiments','products','machines','projects','qualityReports','productionVideos'];
 const missingMarkers=markers.filter(c=>!all.some(r=>r.path===`users/${uid}/${c}/_state`)).map(c=>resource+`/users/${uid}/${c}/_state`);
 return {all,current,missingMarkers};
}
async function verifiedReports(env:DriveEnv,uid:string,offset:number){
 const config=await read<Config>(env,'config'),connection=await read<Connection>(env,'connection');
 if(!config||!connection)throw new APIError(409,'backup-access','تعذر فحص الملفات المحفوظة؛ لم تُحذف ملفات.');
 const token=await accessToken(config,connection),reports:VerifiedReport[]=[];
 // Bound concurrent requests. No uploads, copies, permissions changes or sharing.
 for(let start=offset;start<Math.min(offset+20,manifest.files.length);start+=4){
  const batch=await Promise.all(manifest.files.slice(start,Math.min(start+4,offset+20)).map(async entry=>{
   const saved=await read<{id:string;sha256Checksum:string}>(env,'reports-import-files/'+uid+'/'+entry.key);
   if(!saved||saved.sha256Checksum!==entry.sha256)throw new APIError(409,'report-missing','لم تكتمل نسخة أحد المرفقات؛ لم تُحذف ملفات.');
   const file=await meta(saved.id,token);await verify(file,entry.sha256,entry.size,token);
   if(file.name!==entry.name||file.mimeType!==entry.mime)throw new APIError(409,'report-changed','تغير أحد المرفقات المحفوظة؛ لم تُحذف ملفات.');
   return {id:saved.id,name:entry.name,kind:entry.kind,number:entry.number,year:entry.year,primary:entry.primary};
  }));reports.push(...batch);
 }
 return reports;
}
async function retireCredentials(env:DriveEnv){
 const store=vault(env);for(const name of ['pending','connection','config'])await store.delete('private/kbs-drive/'+name);
}
export async function finalizationEndpoint(request:Request,env:DriveEnv){
 if(request.method!=='POST')throw new APIError(405,'method','طريقة الطلب غير متاحة.');requireOrigin(request);
 const principal=await owner(request),uid=principal.identity.uid;
 if(uid!==baselineInfo.ownerUid)throw new APIError(403,'maintenance-owner','الأرشيف يخص مساحة مالك النظام الأصلية.');
 const input=JSON.parse(await(await body(request,1024)).text());
 if(input.job!==FINALIZATION_JOB)throw new APIError(400,'job','طلب الصيانة غير صالح.');
 const pauseKey='finalization-pause/'+uid+'/'+FINALIZATION_JOB;
 return lock(env,'finalization-'+uid,async()=>{
  const journal='finalization/'+uid+'/'+FINALIZATION_JOB,previous=await read<any>(env,journal);
  if(previous?.completed){await retireCredentials(env);return json({...previous,reused:true})}
  const pause=await read<{retryAt:number;status:number;code:string;message:string;stage:string;upstreamStatus:number;serviceCode:string}>(env,pauseKey);
  if(pause&&pause.retryAt>Date.now())throw new MaintenanceError(pause.status,pause.code,pause.message,pause.stage,pause.upstreamStatus,pause.serviceCode,pause.retryAt);
  const progressKey='finalization-progress/'+uid+'/'+FINALIZATION_JOB;
  let progress=await read<{startedAt:number;reports:VerifiedReport[]}>(env,progressKey);
  if(!progress||Date.now()-progress.startedAt>10*60*1000||!Array.isArray(progress.reports))progress={startedAt:Date.now(),reports:[]};
  if(progress.reports.length<manifest.files.length){
   const page=await verifiedReports(env,uid,progress.reports.length);progress.reports.push(...page);await write(env,progressKey,progress);
   // Keep each Worker invocation below provider subrequest limits. The client
   // continues automatically; closing the page resumes from this private checkpoint.
   return json({completed:false,continue:true,checked:progress.reports.length,total:manifest.files.length});
  }
  const reports=progress.reports,baseline=await originals(env);
  const {all,current,missingMarkers}=await scan(principal.token,uid);
  const prepared=finalizeReferences(all,baseline,reports,baselineInfo.archives);
  const found=cleanupCandidates(baseline,current,prepared.references),deletions=new Set(found.eligible.map(r=>r.path));
  const patches=prepared.patches,records=[...all,...current];
  if(records.some(r=>!r.name||!r.updateTime))throw new APIError(409,'changed','تعذر تأكيد إصدار السجلات؛ لم تُحذف ملفات.');
  const state=all.find(r=>r.path===`users/${uid}/experiments/_state`);
  if(patches.size&&!state)throw new APIError(409,'state','سجل مزامنة التجارب غير متاح؛ لم تُحذف ملفات.');
  if(patches.size||deletions.size){
   // Same optimistic protocol as Firebase Web SDK: verify every read version and
   // app collection marker in the SAME atomic commit as link patches and deletes.
   const writes=records.map(record=>{
    const precondition={updateTime:record.updateTime};
    if(deletions.has(record.path))return {delete:record.name,currentDocument:precondition};
    const patch=patches.get(record.path);
    if(patch)return {update:{name:record.name,fields:Object.fromEntries(Object.entries(patch).map(([k,v])=>[k,encode(v)]))},updateMask:{fieldPaths:Object.keys(patch)},currentDocument:precondition};
    if(patches.size&&record===state)return {update:{name:record.name,fields:{revision:{integerValue:String(Number(state!.data.revision||0)+1)}}},updateMask:{fieldPaths:['revision']},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}],currentDocument:precondition};
    return {verify:record.name,currentDocument:precondition};
   });
   writes.push(...missingMarkers.map(name=>({verify:name,currentDocument:{exists:false}})) as any[]);
   const commit={writes};if(new TextEncoder().encode(JSON.stringify(commit)).length>9*1024*1024)throw new APIError(409,'size','حجم الصيانة أكبر من الحد الآمن؛ لم تُحذف ملفات.');
   await firebase(principal.token,base+':commit',commit,'commit');
  }
  const result={completed:true,job:FINALIZATION_JOB,completedAt:new Date().toISOString(),verifiedReports:reports.length,updatedLinks:prepared.updatedLinks,archivedHistories:prepared.archivedHistories,deletedParts:deletions.size,deletedFiles:found.files,bytes:found.bytes,protectedFiles:found.protectedFiles,changedFiles:found.changedFiles,inlinePhotos:found.inlinePhotos,inlineBytes:found.inlineBytes,records:all.length};
  await write(env,journal,result);await retireCredentials(env);await vault(env).delete('private/kbs-drive/'+progressKey);await vault(env).delete('private/kbs-drive/'+pauseKey);
  console.info('kbs-finalization-complete',result);
  return json(result);
 }).catch(async error=>{
  if(error instanceof MaintenanceError&&error.retryAt)await write(env,pauseKey,{retryAt:error.retryAt,status:error.status,code:error.code,message:error.message,stage:error.stage,upstreamStatus:error.upstreamStatus,serviceCode:error.serviceCode});
  throw error;
 });
}
