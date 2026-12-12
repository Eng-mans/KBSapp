import {latestQCP,qcpCanonical,qcpCode,qcpChanges,qcpForCode,validateQCP,type QCPPlan,type QCPRecord,type QCPSource} from '../src/qcp-model';
import {parseQCP} from '../src/qcp-import';
import example from './qcp-example.json';
import {qcpCatalog,catalogSeed,type QCPSeed} from './qcp-catalog';
import {APIError} from './firebase-rest';
import {read,write,type DriveEnv} from './maintenance-vault';
import {mediaAccess} from './media-access';
import {mediaFiles,type MediaFile} from './media-files';
import {driveToken} from './media-drive';
import {body,lock,sha,meta,verify} from './media-integrity';
import {mediaURL} from '../src/media-model';
const encode=(s:string)=>new TextEncoder().encode(s).buffer;
const fingerprint=(p:QCPPlan)=>sha(encode(qcpCanonical(p)));
const key=async(owner:string,code:string)=>'qcp/code/'+await sha(encode(owner+':'+code));
async function records(env:DriveEnv,owner:string,plan:QCPPlan,targets=plan.codes){return Promise.all(targets.map(async code=>{const record=await read<QCPRecord>(env,await key(owner,code));return{code,key:await key(owner,code),record,currentHash:record?await fingerprint(record.plan):null}}))}
function sourceFor(f:MediaFile):QCPSource{return{id:f.id,name:f.name,url:mediaURL(f.id),mime:f.mime,size:f.size,sha256:f.sha256,driveURL:'https://drive.google.com/file/d/'+f.driveId+'/view'}}
async function putPlan(env:DriveEnv,owner:string,actor:string,plan:QCPPlan,source:QCPSource,expected:Record<string,string|null>,initial=false,targets=plan.codes){
 const all=await Promise.all((await records(env,owner,plan,targets)).map(async row=>({...row,plan:qcpForCode(plan,row.code),hash:await fingerprint(qcpForCode(plan,row.code))})));
 for(const {code,record,currentHash,hash}of all)if(!initial&&currentHash!==hash&&(record?.fingerprint||null)!==expected[code])throw new APIError(409,'qcp-conflict','تغيرت الخطة منذ المعاينة. أعد اختيار الملف لمراجعة آخر نسخة.');
 let changed=0;const now=new Date().toISOString();for(const row of all){if(row.currentHash===row.hash||initial&&row.record)continue;const old=row.record;
 const record:QCPRecord={code:row.code,plan:row.plan,fingerprint:row.hash,source,revision:(old?.revision||0)+1,updatedAt:now,updatedBy:actor,history:old?[{revision:old.revision,updatedAt:old.updatedAt,source:old.source},...old.history].slice(0,10):[]};
 await write(env,row.key,record);row.record=record;changed++;
 }return{owner,changed,unchanged:all.length-changed,records:all.map(r=>r.record?{...r.record,plan:latestQCP(r.record.plan)}:null)};
}
async function uploadedSource(env:DriveEnv,owner:string,id:string){
 if(!/^[a-f0-9-]{36}$/.test(id||''))throw new APIError(400,'input','مرجع الملف غير صالح.');const f=await read<MediaFile>(env,'automatic/files/'+id);
 if(!f||f.owner!==owner||!f.completed||!f.driveId||f.mime!=='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'||f.size>2*1024*1024||f.context.section!=='materials'||f.context.category!=='Quality Control Plan')throw new APIError(409,'qcp-source','انتظر اكتمال رفع ملف الخطة الأصلي. لم تتغير الخطة السابقة.');return f;
}
function seedFor(code:string):QCPSeed|undefined{return catalogSeed(code)||(example.plan.codes.includes(code)?{...example,plan:example.plan as QCPPlan,targets:example.plan.codes}:undefined)}
type CatalogPhase='start'|'chunk'|'finish'|'commit';
async function installSeed(request:Request,env:DriveEnv,a:{owner:string;uid:string},seed:QCPSeed,phase?:CatalogPhase){
 const plan=seed.plan;validateQCP(plan);if(!seed.targets.length||seed.targets.some(c=>!plan.codes.includes(c)))throw new APIError(400,'qcp-input','أكواد ربط الخطة غير صالحة.');
 const all=await records(env,a.owner,plan,seed.targets);
 const warnings=all.filter(r=>r.record&&r.currentHash!==null).filter(r=>qcpCanonical(r.record!.plan)!==qcpCanonical(qcpForCode(plan,r.code))).map(r=>r.code);
 if(all.every(r=>r.record))return{owner:a.owner,changed:0,unchanged:all.length,records:all.map(r=>({...r.record!,plan:latestQCP(r.record!.plan)})),warnings};
 const bytes=Uint8Array.from(atob(seed.data),c=>c.charCodeAt(0)),hash=await sha(bytes.buffer);
 if(seed.sha256&&seed.sha256!==hash||qcpCanonical(parseQCP(bytes))!==qcpCanonical(plan))throw new APIError(409,'qcp-source','الملف المرفق لا يطابق بيانات الخطة. لم تتغير الخطط الحالية.');
 const digest=await sha(encode(a.owner+':qcp-example:'+hash)),id=[digest.slice(0,8),digest.slice(8,12),digest.slice(12,16),digest.slice(16,20),digest.slice(20,32)].join('-');
 const info={id,name:seed.name,mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',size:bytes.length,sha256:hash,context:{section:'materials',record:plan.codes[0]+' - QCP',category:'Quality Control Plan'}};
 const internal=(step:string,data:unknown,query='')=>new Request(new URL('/api/media/files/'+step+query,request.url),{method:'POST',headers:{Authorization:request.headers.get('authorization')!,'Content-Type':data instanceof Uint8Array?'application/octet-stream':'application/json'},body:data instanceof Uint8Array?new Blob([data as BlobPart]):JSON.stringify(data)});
 if(phase==='start'){const start=await mediaFiles(internal('start',info),env) as any;return{nextPhase:(start.completed?'commit':'chunk') as CatalogPhase}}
 if(phase==='chunk'){await mediaFiles(internal('chunk',bytes,'?id='+id+'&offset=0'),env);return{nextPhase:'finish' as CatalogPhase}}
 if(phase==='finish'){await mediaFiles(internal('finish',{},'?id='+id),env);return{nextPhase:'commit' as CatalogPhase}}
 if(!phase){const start=await mediaFiles(internal('start',info),env) as any;if(!start.completed){await mediaFiles(internal('chunk',bytes,'?id='+id+'&offset=0'),env);await mediaFiles(internal('finish',{},'?id='+id),env)}}
 const source=await uploadedSource(env,a.owner,id),token=await driveToken(env,a.owner);await verify(await meta(source.driveId!,token),source.sha256,source.size,token);
 return{...await putPlan(env,a.owner,a.uid,plan,sourceFor(source),{},true,seed.targets),warnings};
}
type CatalogState={cursor:number;phase?:CatalogPhase;warnings:string[]};
async function catalogImport(request:Request,env:DriveEnv,a:{owner:string;uid:string;isOwner:boolean},step:boolean){
 if(!a.isOwner)throw new APIError(403,'access','تجهيز الخطط المرفقة متاح للمالك فقط.');
 const connection=await read<{owner:string}>(env,'automatic/connection');if(connection?.owner!==a.owner)throw new APIError(409,'media-connect','حساب Drive الخاص بالمالك غير مرتبط.');
 const journal='qcp/catalog/'+await sha(encode(a.owner+':'+qcpCatalog.revision));
 const execute=async()=>{let state=await read<CatalogState>(env,journal)||{cursor:0,warnings:[]};let codes:string[]=[];
 if(step&&state.cursor<qcpCatalog.entries.length){const entry=qcpCatalog.entries[state.cursor];try{const result=await installSeed(request,env,a,entry,state.phase||'start');if('nextPhase' in result){state={...state,phase:result.nextPhase}}else{codes=entry.targets;state={cursor:state.cursor+1,warnings:[...new Set([...state.warnings,...result.warnings])]}}await write(env,journal,state)}catch(e){if(e instanceof APIError&&['upload-expired','upload-offset'].includes(e.code))await write(env,journal,{...state,phase:'start'});throw e}}
 return{owner:a.owner,revision:qcpCatalog.revision,completed:state.cursor,total:qcpCatalog.entries.length,codeCount:qcpCatalog.entries.reduce((n,e)=>n+e.targets.length,0),complete:state.cursor===qcpCatalog.entries.length,codes,warnings:state.warnings,review:step?undefined:qcpCatalog.review};
 };return step?lock(env,'qcp-import-'+a.owner,execute):execute();
}
export async function qualityControlPlans(request:Request,env:DriveEnv){
 if(request.method!=='POST')throw new APIError(405,'method','طريقة الطلب غير متاحة.');
 let b:any;try{b=JSON.parse(await(await body(request,400000)).text())}catch{throw new APIError(400,'input','بيانات الخطة غير صالحة.')}
 const action=b.action,edit=['preview','save','example','catalog-status','catalog-step'].includes(action);if(!['read','preview','save','example','catalog-status','catalog-step'].includes(action))throw new APIError(404,'route','المسار غير موجود.');
 const a=await mediaAccess(request,'materials',edit);if(['example','catalog-step'].includes(action)&&env.KBS_ENABLE_LEGACY_QCP_INSTALL!=='true')throw new APIError(409,'legacy-job-disabled','تثبيت الملفات القديمة متوقف لحين اعتماد النسخة الاحتياطية وخطة النقل.');if(action==='catalog-status'||action==='catalog-step')return catalogImport(request,env,a,action==='catalog-step');const code=qcpCode(b.code);if(!/^\w[\w.-]{1,79}$/.test(code))throw new APIError(400,'input','كود الخامة غير صالح.');
 const check=(plan:QCPPlan)=>{try{validateQCP(plan)}catch(e){throw new APIError(400,'qcp-input',e instanceof Error?e.message:'الخطة غير صالحة.')}if(!plan.codes.includes(code))throw new APIError(400,'qcp-code','الكود الحالي غير موجود داخل ملف الخطة.');};
 if(action==='read'){const record=await read<QCPRecord>(env,await key(a.owner,code));if(record)return{owner:a.owner,record:latestQCP(record.plan).codes.includes(code)?{...record,plan:latestQCP(record.plan)}:null};const connection=await read<{owner:string}>(env,'automatic/connection');return{owner:a.owner,record:null,...(seedFor(code)&&connection?.owner===a.owner?{sample:qcpForCode(seedFor(code)!.plan,code),exampleAvailable:a.isOwner&&env.KBS_ENABLE_LEGACY_QCP_INSTALL==='true'}:{} )}}
 if(action==='preview'){check(b.plan);b.plan=latestQCP(b.plan);check(b.plan);const hash=await fingerprint(b.plan),all=await Promise.all((await records(env,a.owner,b.plan)).map(async row=>({...row,plan:qcpForCode(b.plan,row.code),hash:await fingerprint(qcpForCode(b.plan,row.code))})));return{owner:a.owner,fingerprint:hash,expected:Object.fromEntries(all.map(r=>[r.code,r.record?.fingerprint||null])),codes:all.map(r=>({code:r.code,status:r.currentHash===r.hash?'unchanged':r.record?'updated':'new',changes:qcpChanges(r.record?.plan||null,r.plan)}))}}
 return lock(env,'qcp-import-'+a.owner,async()=>{
 if(action==='example'){
  const seed=seedFor(code);if(!a.isOwner||!seed)throw new APIError(403,'access','استيراد الملف المرفق متاح للمالك فقط.');
  const connection=await read<{owner:string}>(env,'automatic/connection');if(connection?.owner!==a.owner)throw new APIError(409,'media-connect','حساب Drive الخاص بالمالك غير مرتبط.');
  return installSeed(request,env,a,seed);
 }

 const source=await uploadedSource(env,a.owner,b.sourceId),token=await driveToken(env,a.owner);await verify(await meta(source.driveId!,token),source.sha256,source.size,token);
 const r=await fetch('https://www.googleapis.com/drive/v3/files/'+source.driveId+'?alt=media',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});if(!r.ok)throw new APIError(503,'qcp-source','تعذر قراءة الأصل من Drive؛ النسخة السابقة محفوظة.');const content=await body(new Request('https://internal.invalid',{method:'POST',body:r.body,duplex:'half'} as RequestInit),2*1024*1024),buffer=await content.arrayBuffer();
 if(content.size!==source.size||await sha(buffer)!==source.sha256)throw new APIError(409,'copy-verify','نسخة الأصل غير مطابقة.');let plan:QCPPlan;try{plan=parseQCP(buffer)}catch(e){throw new APIError(400,'qcp-input',e instanceof Error?e.message:'تعذر قراءة الخطة.')}check(plan);
 if(await fingerprint(plan)!==b.fingerprint||!b.expected||typeof b.expected!=='object')throw new APIError(409,'qcp-conflict','تغير محتوى الملف منذ المعاينة. أعد اختياره.');
 return putPlan(env,a.owner,a.uid,plan,sourceFor(source),b.expected);
 });
}
