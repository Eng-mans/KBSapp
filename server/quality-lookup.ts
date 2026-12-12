import {memberPermissions} from '../src/access-model';
import {searchGradeHints,lookupGrades,matchLookup,validateLookup,publicCard,type LookupInput,type LookupMaterial} from '../src/quality-lookup-model';
import {isMaterialExcluded,type Material} from '../src/materials-model';
import {APIError,base,decodeFields,document,encode,ownerEmail,requestJSON,serviceToken,verifyIdentity} from './firebase-rest';
export type LookupEnv={KBS_FIREBASE_SERVICE_ACCOUNT?:string};
export async function authorize(identity:{uid:string;email:string;verified:boolean},idToken:string){
 if(identity.email===ownerEmail&&identity.verified)return{owner:identity.uid,admin:true,edit:true};
 const snap=await document('workspaceAccess/'+identity.email,idToken);if(!snap)throw new APIError(403,'access','هذا الحساب غير مسموح له بالتحقق من الخامات.');const m=decodeFields(snap.fields||{});
 if(!m.active||m.deleted||typeof m.ownerUid!=='string'||(!identity.verified&&m.userUid!==identity.uid))throw new APIError(403,'access','هذا الحساب غير مسموح له بالتحقق من الخامات.');
 const admin=m.role==='admin';if(!admin&&!memberPermissions(m).view.includes('quality.materials'))throw new APIError(403,'access','اطلب من الأدمن تفعيل صلاحية التحقق من خامات الجودة.');return{owner:m.ownerUid as string,admin,edit:admin||memberPermissions(m).edit.includes('quality.materials')};
}
export function nextLimit(previous:any,now:number){
 const minute=Math.floor(now/60000),day=Math.floor(now/86400000);const minuteCount=previous?.minute===minute?Number(previous.minuteCount)||0:0,dayCount=previous?.day===day?Number(previous.dayCount)||0:0;
 if(minuteCount>=60||dayCount>=1000)throw new APIError(429,'rate','وصلت للحد المسموح للبحث. انتظر قليلًا أو تواصل مع الأدمن.');return{minute,day,minuteCount:minuteCount+1,dayCount:dayCount+1};
}
async function recordAttempt(owner:string,uid:string,input:LookupInput,token:string){
 const path=`users/${owner}/qualityLookupLimits/${uid}`,snapshot=await document(path,token),previous=snapshot?decodeFields(snapshot.fields||{}):null,now=Date.now(),id=crypto.randomUUID();
 const fields=encode({...nextLimit(previous,now),actor:uid,lastRequestId:id}).mapValue.fields;const audit=encode({actor:uid,grade:input.grade,mode:input.mode,category:input.category||'',factory:input.factory||'',company:input.company||''}).mapValue.fields;
 await requestJSON(base+':commit',token,{method:'POST',body:JSON.stringify({writes:[{update:{name:base.replace('https://firestore.googleapis.com/v1/','')+'/'+path,fields},currentDocument:snapshot?{updateTime:snapshot.updateTime}:{exists:false},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]},{update:{name:base.replace('https://firestore.googleapis.com/v1/','')+`/users/${owner}/qualityLookupAudit/${id}`,fields:audit},currentDocument:{exists:false},updateTransforms:[{fieldPath:'time',setToServerValue:'REQUEST_TIME'}]}]})});
}
const metadataFields=['id','grade','name','company','origin','category','application','qualityAliases','qualityFactories','qualityCategory'];
const cache=new Map<string,{revision:number;until:number;rows:LookupMaterial[]}>();
async function metadata(owner:string,token:string){
 const state=await document(`users/${owner}/materials/_state`,token);if(!state)throw new APIError(503,'source','مرجع الخامات غير جاهز. راجع مزامنة تاب الخامات.');const revision=Number(decodeFields(state.fields).revision)||0,old=cache.get(owner);
 if(old&&old.revision===revision&&old.until>Date.now())return old.rows;
 const rows=await requestJSON(`${base}/users/${encodeURIComponent(owner)}:runQuery`,token,{method:'POST',body:JSON.stringify({structuredQuery:{from:[{collectionId:'materials'}],select:{fields:metadataFields.map(fieldPath=>({fieldPath}))},limit:10001}})}) as any[];
 if(rows.filter(r=>r.document).length>10000)throw new APIError(503,'source','مرجع الخامات يتجاوز حجم البحث الحالي.');
 const result=rows.filter(r=>r.document&&!r.document.name.endsWith('/_state')).map(r=>({...decodeFields(r.document.fields||{}),id:decodeURIComponent(r.document.name.split('/').pop())})) as LookupMaterial[];
 cache.set(owner,{revision,rows:result,until:Date.now()+1800000});if(cache.size>10)cache.delete(cache.keys().next().value!);return result;
}
export async function lookupEndpoint(request:Request,env:LookupEnv){
 if(request.method!=='POST')throw new APIError(405,'method','طريقة الطلب غير متاحة.');
 if(!request.headers.get('content-type')?.startsWith('application/json'))throw new APIError(415,'input','بيانات البحث غير صحيحة.');
 const reader=request.body?.getReader();let raw='',bytes=0;const decoder=new TextDecoder();if(reader){while(true){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.byteLength;if(bytes>4096){await reader.cancel();throw new APIError(413,'input','طلب البحث كبير جدًا.')}raw+=decoder.decode(chunk.value,{stream:true})}raw+=decoder.decode()}if(raw.length>2500)throw new APIError(413,'input','طلب البحث كبير جدًا.');let input:LookupInput;try{input=validateLookup(JSON.parse(raw))}catch(e){throw new APIError(400,'input',e instanceof Error?e.message:'بيانات البحث غير صحيحة.')}
 const token=request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/)?.[1];if(!token||token.length>6000)throw new APIError(401,'login','سجّل الدخول أولًا.');
 const identity=await verifyIdentity(token),access=await authorize(identity,token);
 if(!access.admin&&!env.KBS_FIREBASE_SERVICE_ACCOUNT)throw new APIError(503,'setup','الخدمة الآمنة لمراقب الجودة تحتاج استكمال إعداد اتصال الخادم.');
 if(input.mode==='update'&&!access.edit)throw new APIError(403,'access','هذا الحساب للمشاهدة فقط.');
 await recordAttempt(access.owner,identity.uid,{...input,mode:input.mode==='update'?'select':input.mode},token);
 const sourceToken=env.KBS_FIREBASE_SERVICE_ACCOUNT?await serviceToken(env.KBS_FIREBASE_SERVICE_ACCOUNT):token;
 const rows=await metadata(access.owner,sourceToken);
 if(input.mode==='search')return{kind:'hints',...searchGradeHints(rows,input),checkedAt:new Date().toISOString()};
 if(input.mode==='select'||input.mode==='update'){
  const candidate=rows.find(r=>r.id===input.id&&lookupGrades(r).some(g=>g.includes(input.grade)));
  if(!candidate)throw new APIError(409,'changed','تغيرت نتائج البحث. أعد اختيار الخامة.');
  const fresh=await document(`users/${access.owner}/materials/${candidate.id}`,sourceToken);if(!fresh){cache.delete(access.owner);throw new APIError(409,'changed','تغيرت الخامة. أعد البحث.');}
  const material={...decodeFields(fresh.fields),id:candidate.id} as unknown as Material;
  if(!lookupGrades(material).some(g=>g.includes(input.grade))||input.company&&material.company.trim().toUpperCase()!==input.company.trim().toUpperCase()){cache.delete(access.owner);throw new APIError(409,'changed','تغير الجريد. أعد البحث.');}
  let version=fresh.updateTime;
  if(input.mode==='update'){
   if(!input.version||input.version!==fresh.updateTime)throw new APIError(409,'changed','تغيرت بيانات الخامة. أعد فتحها قبل التعديل.');
   const changes=input.changes!,fields={name:changes.name.trim(),company:changes.company.trim(),origin:changes.origin.trim(),excluded:changes.status==='excluded',approvalStatus:changes.status==='approved'?'معتمدة':'غير معتمدة'};
   const state=await document(`users/${access.owner}/materials/_state`,sourceToken);if(!state)throw new APIError(409,'state','مرجع الخامات غير جاهز.');
   const stateData=decodeFields(state.fields||{}),root=base.replace('https://firestore.googleapis.com/v1/','');
   await requestJSON(base+':commit',token,{method:'POST',body:JSON.stringify({writes:[{update:{name:root+`/users/${access.owner}/materials/${candidate.id}`,fields:encode(fields).mapValue.fields},updateMask:{fieldPaths:Object.keys(fields)},currentDocument:{updateTime:fresh.updateTime}},{update:{name:root+`/users/${access.owner}/materials/_state`,fields:encode({revision:Number(stateData.revision||0)+1}).mapValue.fields},updateMask:{fieldPaths:['revision']},currentDocument:{updateTime:state.updateTime},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]}]})});
   cache.delete(access.owner);Object.assign(material,fields);version=undefined;
  }
  return{kind:'exact',card:publicCard(material,isMaterialExcluded(material)),...(access.edit&&version?{editor:{id:candidate.id,version}}:{}),checkedAt:new Date().toISOString()};
 }
 const result=matchLookup(rows,input);
 if(!('row'in result)||!result.row)return{kind:result.kind,checkedAt:new Date().toISOString()};
 const fresh=await document(`users/${access.owner}/materials/${result.row.id}`,sourceToken);if(!fresh){cache.delete(access.owner);throw new APIError(409,'changed','تغيرت بيانات الخامة. أعد البحث.');}
 const material={...decodeFields(fresh.fields),id:result.row.id} as unknown as Material;
 const verified=matchLookup([material],input);if(verified.kind!==result.kind){cache.delete(access.owner);throw new APIError(409,'changed','تغيرت بيانات الخامة. أعد البحث.')}
 return{kind:result.kind,card:publicCard(material,isMaterialExcluded(material)),checkedAt:new Date().toISOString()};
}
