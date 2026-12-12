import {nativeOfflineRequired} from './native-offline-lease';
import {nativeReadQCP,nativePreviewQCP,nativeSaveQCP} from './native-qcp';
import {auth} from './firebase';
import {legacyQCPInstallEnabled} from './legacy-jobs-policy';
import {mediaRequest,uploadMedia} from './media-client';
import {localGet,localPut} from './offline-store';
import {latestQCP,qcpCode,type QCPPlan,type QCPRecord} from './qcp-model';
export type QCPPreview={owner:string;fingerprint:string;expected:Record<string,string|null>;codes:{code:string;status:'new'|'updated'|'unchanged';changes:{added:number;changed:number;removed:number;metadata:boolean}}[]};
const cacheKey=(uid:string,owner:string,code:string)=>'qcp:'+uid+':'+owner+':'+qcpCode(code);
async function api(owner:string,body:unknown){if(!navigator.onLine)throw Error('رفع وتحديث الخطة يحتاج اتصالًا بالإنترنت.');const result=await mediaRequest('/api/media/files/qcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(result.owner!==owner)throw Error('تغيرت مساحة العمل. افتح الخامة من جديد.');return result;}
async function cache(owner:string,uid:string,records:QCPRecord[]){if(auth.currentUser?.uid!==uid)throw Error('تغير الحساب.');for(const r of records)if(r)await localPut(cacheKey(uid,owner,r.code),r)}
export async function readQCP(owner:string,code:string){if(nativeOfflineRequired())return nativeReadQCP(owner,code);const uid=auth.currentUser?.uid;if(!uid)throw Error('سجل الدخول لعرض الخطة.');if(!navigator.onLine){const record=await localGet<QCPRecord>(cacheKey(uid,owner,code));if(!record)throw Error('افتح هذه الخطة أثناء الاتصال مرة واحدة لعرضها دون إنترنت.');return{record:{...record,plan:latestQCP(record.plan)},offline:true,sample:undefined,exampleAvailable:false}}const result=await api(owner,{action:'read',code});if(result.record)await cache(owner,uid,[result.record]);return{...result,exampleAvailable:legacyQCPInstallEnabled&&!!result.exampleAvailable,offline:false} as {record:QCPRecord|null;sample?:QCPPlan;exampleAvailable?:boolean;offline:boolean}}
export async function initializeQCP(owner:string,code:string){if(!legacyQCPInstallEnabled)throw Error('تثبيت الملفات القديمة متوقف لحين اعتماد النسخة الاحتياطية وخطة النقل.');const uid=auth.currentUser?.uid;if(!uid)throw Error('سجل الدخول.');const r=await api(owner,{action:'example',code});await cache(owner,uid,r.records);return r.records.find((r:QCPRecord)=>r?.code===qcpCode(code)) as QCPRecord}
export async function previewQCP(owner:string,code:string,plan:QCPPlan){if(nativeOfflineRequired())return nativePreviewQCP(owner,code,plan);return api(owner,{action:'preview',code,plan}) as Promise<QCPPreview>}
export async function saveQCP(owner:string,code:string,plan:QCPPlan,file:File,preview:QCPPreview){
 if(nativeOfflineRequired())return nativeSaveQCP(owner,code,plan,file,preview);const uid=auth.currentUser?.uid;if(!uid)throw Error('سجل الدخول.');if(!navigator.onLine)throw Error('حفظ الخطة يحتاج اتصالًا.');if(preview.codes.every(c=>c.status==='unchanged'))return{changed:0,unchanged:plan.codes.length,record:await readQCP(owner,code).then(x=>x.record)};
 const source=await uploadMedia(file,owner,{section:'materials',record:plan.codes[0]+' - QCP',category:'Quality Control Plan'});
 const result=await api(owner,{action:'save',code,sourceId:source.id,fingerprint:preview.fingerprint,expected:preview.expected});await cache(owner,uid,result.records);return{...result,record:result.records.find((r:QCPRecord)=>r?.code===qcpCode(code)) as QCPRecord};
}
