import {auth,db} from './firebase';
import {doc,getDoc,runTransaction} from 'firebase/firestore';
import {localGet,localPut} from './offline-store';
import {nativePrincipal} from './native-media';
import {uploadMedia} from './media-client';
import {qcpCode,qcpCanonical,qcpForCode,qcpChanges,latestQCP,validateQCP,type QCPPlan,type QCPRecord} from './qcp-model';
import type {QCPPreview} from './qcp-client';
const fingerprint=async(p:QCPPlan)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(qcpCanonical(p)))),x=>x.toString(16).padStart(2,'0')).join('');
export async function nativeReadQCP(owner:string,code:string){const p=await nativePrincipal();if(p.owner!==owner)throw Error('مساحة العمل غير متطابقة.');const id=qcpCode(code),key='native-qcp:'+owner+':'+id;
 if(navigator.onLine){let snap;try{snap=await getDoc(doc(db,'users',owner,'nativeQCP',id));}catch(e){if((e as any)?.code!=='permission-denied')throw e;}
  if(!snap?.exists())snap=await getDoc(doc(db,'users',owner,'directQcp',id));
  if(snap.exists()){const record=snap.data() as QCPRecord;if(record.code!==id)throw Error('كود الخطة القديمة غير مطابق.');validateQCP(latestQCP(record.plan));if(auth.currentUser?.uid!==p.uid)throw Error('تغير الحساب.');await localPut(key,record);return {record,offline:false,sample:undefined,exampleAvailable:false};}return {record:null,offline:false,sample:undefined,exampleAvailable:false};}
 const record=await localGet<QCPRecord>(key);if(!record)throw Error('نزّل خطة الجودة لهذا الجهاز أثناء الاتصال أولًا.');return {record,offline:true,sample:undefined,exampleAvailable:false};
}
export async function nativePreviewQCP(owner:string,code:string,input:QCPPlan):Promise<QCPPreview>{const plan=latestQCP(input);validateQCP(plan);const expected:Record<string,string|null>={},codes:QCPPreview['codes']=[];
 for(const target of plan.codes){const {record}=await nativeReadQCP(owner,target);expected[target]=record?.fingerprint||null;const next=qcpForCode(plan,target),hash=await fingerprint(next);codes.push({code:target,status:!record?'new':record.fingerprint===hash?'unchanged':'updated',changes:qcpChanges(record?.plan||null,next)});}
 return {owner,fingerprint:await fingerprint(plan),expected,codes};
}
export async function nativeSaveQCP(owner:string,code:string,input:QCPPlan,file:File,preview:QCPPreview){const p=await nativePrincipal(),plan=latestQCP(input);validateQCP(plan);if(!navigator.onLine||await fingerprint(plan)!==preview.fingerprint||owner!==p.owner)throw Error('أعد معاينة الخطة أثناء الاتصال.');
 if(preview.codes.every(c=>c.status==='unchanged')){const {record}=await nativeReadQCP(owner,code);return {changed:0,unchanged:preview.codes.length,record,records:record?[record]:[]};}
 const source=await uploadMedia(file,owner,{section:'materials',record:plan.codes[0]+' - QCP',category:'Quality Control Plan'});
 const now=new Date().toISOString();const records=await runTransaction(db,async tx=>{const refs=plan.codes.map(c=>doc(db,'users',owner,'nativeQCP',c)),snaps=await Promise.all(refs.map(r=>tx.get(r))),legacy=await Promise.all(plan.codes.map(c=>tx.get(doc(db,'users',owner,'directQcp',c)))),result:QCPRecord[]=[];
  for(let i=0;i<plan.codes.length;i++){const target=plan.codes[i],old=snaps[i].exists()?snaps[i].data() as QCPRecord:legacy[i].exists()?legacy[i].data() as QCPRecord:null;if((old?.fingerprint||null)!==preview.expected[target])throw Error('تغيرت الخطة بعد المعاينة. أعد مراجعتها.');const next=qcpForCode(plan,target),hash=await fingerprint(next);if(old?.fingerprint===hash){result.push(old);continue;}const record:QCPRecord={code:target,plan:next,fingerprint:hash,source,revision:(old?.revision||0)+1,updatedAt:now,updatedBy:p.uid,history:old?[{revision:old.revision,updatedAt:old.updatedAt,source:old.source},...old.history].slice(0,10):[]};tx.set(refs[i],record);result.push(record);}return result;});
 for(const r of records)await localPut('native-qcp:'+owner+':'+r.code,r);return {changed:preview.codes.filter(c=>c.status!=='unchanged').length,unchanged:preview.codes.filter(c=>c.status==='unchanged').length,record:records.find(r=>r.code===qcpCode(code)),records};
}
