import {memberPermissions} from '../src/access-model';
import type {Formulation} from '../src/formulations-model';
import {sharedGroupLabels,formulaFactory,formulaFamily,proposedView,defaultWeightGroups,checkedFactor,groupedWeights,mappingError,scopedFormula,structureValue,type WeightMapping} from '../src/quality-formula-model';
import {APIError,base,decodeFields,document,encode,ownerEmail,requestJSON,serviceToken,verifyIdentity} from './firebase-rest';
import type {LookupEnv} from './quality-lookup';
export async function formulaAccess(token:string){
 const identity=await verifyIdentity(token);if(identity.email===ownerEmail&&identity.verified)return{owner:identity.uid,admin:true,requiresService:false,uid:identity.uid};
 const member=await document('workspaceAccess/'+identity.email,token);const m=member?decodeFields(member.fields||{}):null;
 if(!m?.active||m.deleted||typeof m.ownerUid!=='string'||(!identity.verified&&m.userUid!==identity.uid))throw new APIError(403,'access','هذا الحساب غير مسموح له بعرض وزنات الخلطات.');
 const rights=memberPermissions(m);const admin=m.role==='admin'||rights.edit.includes('quality.formulas');if(!admin&&!rights.view.includes('quality.formulas'))throw new APIError(403,'access','اطلب من الأدمن تفعيل صلاحية وزنات خلطات الجودة.');return{owner:m.ownerUid as string,admin,requiresService:m.role!=='admin',uid:identity.uid};
}
async function fingerprint(f:Formulation){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(structureValue(f))))].map(b=>b.toString(16).padStart(2,'0')).join('')}
async function configFor(owner:string,id:string,token:string,admin=false){try{const snap=await document(`users/${owner}/qualityFormulaViews/${id}`,token);return{snap,setupNeeded:false}}catch(e){if(admin&&e instanceof APIError&&e.code==='firebase-permission')return{snap:null,setupNeeded:true};throw e}}
export async function formulaEndpoint(request:Request,env:LookupEnv){
 if(request.method!=='POST')throw new APIError(405,'method','طريقة الطلب غير متاحة.');if(!request.headers.get('content-type')?.startsWith('application/json'))throw new APIError(415,'input','بيانات الطلب غير صحيحة.');
 const reader=request.body?.getReader(),decoder=new TextDecoder();let text='',size=0;if(reader)while(true){const c=await reader.read();if(c.done)break;size+=c.value.byteLength;if(size>40000){await reader.cancel();throw new APIError(413,'input','طلب كبير جدًا.')}text+=decoder.decode(c.value,{stream:true})}text+=decoder.decode();let body:any;try{body=JSON.parse(text)}catch{throw new APIError(400,'input','بيانات الطلب غير صحيحة.')}
 if(!body||!['catalog','detail','preview','save','prepare','groups'].includes(body.action)||Object.keys(body).some(k=>!['action','id','factor','mapping','groups','expectedRevision','enabled'].includes(k)))throw new APIError(400,'input','بيانات الطلب غير صحيحة.');
 const token=request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/)?.[1];if(!token||token.length>6000)throw new APIError(401,'login','سجّل الدخول أولًا.');const access=await formulaAccess(token);
 if(['preview','save','prepare','groups'].includes(body.action)&&!access.admin)throw new APIError(403,'access','تجهيز التقسيم يحتاج صلاحية تعديل خلطات الجودة.');
 if(access.requiresService&&!env.KBS_FIREBASE_SERVICE_ACCOUNT)throw new APIError(503,'setup','إتاحة الوزنات للمشاهد تحتاج استكمال اتصال الخادم الآمن بـFirebase.');
 const sourceToken=env.KBS_FIREBASE_SERVICE_ACCOUNT?await serviceToken(env.KBS_FIREBASE_SERVICE_ACCOUNT):token;
 if(body.action==='groups'){
  const result=await requestJSON(`${base}/users/${encodeURIComponent(access.owner)}:runQuery`,sourceToken,{method:'POST',body:JSON.stringify({structuredQuery:{from:[{collectionId:'qualityFormulaViews'}],select:{fields:['groups'].map(fieldPath=>({fieldPath}))},limit:10001}})}) as any[];
  if(!Array.isArray(result)||result.length>10000)throw new APIError(503,'source','تعذر تحميل المجموعات المشتركة.');
  return{labels:sharedGroupLabels(result.filter(r=>r.document).map(r=>decodeFields(r.document.fields||{})))};
 }
 if(body.action==='prepare'){
  const query=async(collectionId:string)=>await requestJSON(`${base}/users/${encodeURIComponent(access.owner)}:runQuery`,sourceToken,{method:'POST',body:JSON.stringify({structuredQuery:{from:[{collectionId}],limit:10001}})}) as any[];
  const all=await query('formulations'),views=await query('qualityFormulaViews');if(all.length>10000||views.length>10000)throw new APIError(503,'source','عدد السجلات يتجاوز حد التجهيز الحالي.');
  const existing=new Set(views.filter(r=>r.document).map(r=>decodeURIComponent(r.document.name.split('/').pop())));let created=0,skipped=0,invalid=0;const writes:any[]=[];
  for(const row of all){if(!row.document||row.document.name.endsWith('/_state'))continue;const id=decodeURIComponent(row.document.name.split('/').pop()),f={...decodeFields(row.document.fields||{}),id} as Formulation;
   if(!scopedFormula(f))continue;if(!/^[A-Za-z0-9_-]{1,150}$/.test(id)){invalid++;continue}if(existing.has(id)){skipped++;continue}const proposal=proposedView(f);if(mappingError(f,proposal.mapping,proposal.groups,false)){invalid++;continue}
   writes.push({update:{name:`projects/kbs1-3e726/databases/(default)/documents/users/${access.owner}/qualityFormulaViews/${id}`,fields:encode({schemaVersion:2,formulaId:id,...proposal,sourceStructureHash:await fingerprint(f),enabled:false,revision:1,updatedBy:access.uid}).mapValue.fields},currentDocument:{exists:false},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]});
  }
  for(let i=0;i<writes.length;i+=50){await requestJSON(base+':commit',token,{method:'POST',body:JSON.stringify({writes:writes.slice(i,i+50)})});created+=writes.slice(i,i+50).length}
  return{created,skipped,invalid};
 }
 if(body.action==='catalog'){
  const rows=await requestJSON(`${base}/users/${encodeURIComponent(access.owner)}:runQuery`,sourceToken,{method:'POST',body:JSON.stringify({structuredQuery:{from:[{collectionId:'formulations'}],select:{fields:['code','name','version','status','source','factory','family','sourceRow'].map(fieldPath=>({fieldPath}))},limit:10001}})}) as any[];
  if(!Array.isArray(rows)||rows.length>10000)throw new APIError(503,'source','تعذر تحميل فهرس الخلطات.');
  const formulas=rows.filter(r=>r.document&&!r.document.name.endsWith('/_state')).map(r=>({...decodeFields(r.document.fields||{}),id:decodeURIComponent(r.document.name.split('/').pop())} as Formulation)).filter(f=>scopedFormula(f)&&(access.admin||f.status==='معتمدة')).sort((a,b)=>(a.sourceRow||9999)-(b.sourceRow||9999)||a.id.localeCompare(b.id));
  let configs:any[]=[];try{const result=await requestJSON(`${base}/users/${encodeURIComponent(access.owner)}:runQuery`,sourceToken,{method:'POST',body:JSON.stringify({structuredQuery:{from:[{collectionId:'qualityFormulaViews'}],select:{fields:['formulaId','enabled'].map(fieldPath=>({fieldPath}))},limit:10001}})});configs=Array.isArray(result)?result.filter(r=>r.document).map(r=>decodeFields(r.document.fields||{})):[]}catch(e){if(!(access.admin&&e instanceof APIError&&e.code==='firebase-permission'))throw e}
  const enabled=new Set(configs.filter(c=>c.enabled===true).map(c=>c.formulaId));
  return{items:formulas.map(f=>({factory:formulaFactory(f),family:formulaFamily(f),prepared:configs.some(c=>c.formulaId===f.id),id:f.id,code:f.code,name:f.name,version:f.version,status:f.status,ready:enabled.has(f.id)&&f.status==='معتمدة'}))};
 }
 if(typeof body.id!=='string'||!/^[A-Za-z0-9_-]{1,150}$/.test(body.id))throw new APIError(400,'input','كود الخلطة غير صالح.');
 const source=await document(`users/${access.owner}/formulations/${body.id}`,sourceToken);if(!source)throw new APIError(404,'source','الخلطة غير متاحة.');const f={...decodeFields(source.fields||{}),id:body.id} as Formulation;
 if(!scopedFormula(f))throw new APIError(403,'scope','الخلطة غير متاحة ضمن المصانع الحالية.');
 const config=await configFor(access.owner,f.id,sourceToken,access.admin),saved=config.snap?decodeFields(config.snap.fields||{}):null,hash=await fingerprint(f);
 if(body.action==='preview')return{source:f,mapping:saved?.sourceStructureHash===hash?saved.mapping:proposedView(f).mapping,groups:saved?.sourceStructureHash===hash?(saved.groups||defaultWeightGroups()):proposedView(f).groups,configRevision:saved?.revision||0,enabled:!!saved?.enabled&&saved.sourceStructureHash===hash,setupNeeded:config.setupNeeded};
 if(body.action==='save'){
  if(config.setupNeeded)throw new APIError(503,'rules','انشر قواعد Firebase الجديدة من الإعدادات لتفعيل حفظ التقسيم.');
  if(typeof body.enabled!=='boolean'||!Number.isInteger(body.expectedRevision)||body.expectedRevision!==(saved?.revision||0))throw new APIError(409,'revision','تغير إعداد العرض. افتح الخلطة مرة أخرى.');
  const error=mappingError(f,body.mapping as WeightMapping,body.groups===undefined?defaultWeightGroups():body.groups,body.enabled);if(error)throw new APIError(400,'mapping',error);if(body.enabled&&f.status!=='معتمدة')throw new APIError(409,'approval','اعتمد الخلطة من R&D أولًا قبل إتاحتها للمشاهد.');
  const current=await document(`users/${access.owner}/formulations/${f.id}`,sourceToken);if(current?.updateTime!==source.updateTime)throw new APIError(409,'source-changed','تغيرت الخلطة أثناء التجهيز. أعد فتحها وراجع التقسيم.');
  const name=`projects/kbs1-3e726/databases/(default)/documents/users/${access.owner}/qualityFormulaViews/${f.id}`;
  await requestJSON(base+':commit',token,{method:'POST',body:JSON.stringify({writes:[{update:{name,fields:encode({schemaVersion:2,formulaId:f.id,mapping:body.mapping,groups:body.groups===undefined?defaultWeightGroups():body.groups,sourceStructureHash:hash,enabled:body.enabled,revision:body.expectedRevision+1,updatedBy:access.uid}).mapValue.fields},currentDocument:config.snap?{updateTime:config.snap.updateTime}:{exists:false},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]}]})});return{saved:true};
 }
 if(f.status!=='معتمدة'||!saved?.enabled||saved.sourceStructureHash!==hash)throw new APIError(409,'not-ready','عرض الوزنات يحتاج مراجعة الأدمن قبل الاستخدام.');
 let factor:number;try{factor=checkedFactor(body.factor)}catch(e){throw new APIError(400,'factor',(e as Error).message)}
 let weights;try{weights=groupedWeights(f,saved.mapping,factor,saved.groups||defaultWeightGroups())}catch(e){throw new APIError(409,'mapping',(e as Error).message)}
 return{id:f.id,code:f.code,name:f.name,version:f.version,...weights,checkedAt:new Date().toISOString()};
}
