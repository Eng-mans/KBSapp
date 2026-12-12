import {remoteQuota,quotaPending,quotaMessage} from './sync-quota';
import {doc,getDocFromServer} from 'firebase/firestore';
import {auth,db} from './firebase';
import {flushOffline,pendingFor,subscribeOffline,offlineState} from './offline-sync';
import {equivalent} from './offline-model';
import type {Experiment} from './experiments-model';
export type SaveReceipt={location:'server'|'device';revision?:number;reason?:'quota'};
/** A durable local queue is not a server acknowledgment. Verify the saved record after commit. */
export async function confirmExperimentSave(owner:string,expected:Experiment):Promise<SaveReceipt>{
 const uid=auth.currentUser?.uid;if(!uid)throw Error('سجل الدخول أولًا.');if(!navigator.onLine)return{location:'device'};
 let quota=false;
 const path=`users/${owner}/experiments/${expected.id}`;
 const committed=await new Promise<boolean>((resolve,reject)=>{
  let stop=()=>{},finished=false;
  const done=(error?:Error,value=true)=>{if(finished)return;finished=true;clearTimeout(timer);stop();error?reject(error):resolve(value)};
  const check=()=>{if(auth.currentUser?.uid!==uid){done(Error('تغير الحساب أثناء الحفظ.'));return}if(!navigator.onLine){done(undefined,false);return}const jobs=pendingFor(owner,'experiments').filter(j=>j.changes.some(c=>c.path===path));if(jobs.length&&[...jobs,...(offlineState().jobs||[])].some(quotaPending)){quota=true;done(undefined,false);return}if(jobs.some(j=>j.error)){done(Error(jobs.find(j=>j.error)!.error));return}if(!offlineState().loading&&!jobs.length)done()};
  const timer=setTimeout(()=>done(undefined,false),12000);stop=subscribeOffline(check);check();void flushOffline().then(check).catch(e=>done(e instanceof Error?e:Error('تعذرت المزامنة.')));
 });
 if(!committed)return{location:'device',...(quota?{reason:'quota' as const}:{})};
 try{
  const record=await getDocFromServer(doc(db,path));if(auth.currentUser?.uid!==uid)throw Error('تغير الحساب أثناء الحفظ.');
  const saved=record.exists()?record.data():null;
  if(!saved||!equivalent({operating:saved.operating,stages:saved.stages,formula:saved.formula},{operating:expected.operating,stages:expected.stages,formula:expected.formula}))throw Error('لم تتأكد مطابقة بيانات التشغيل المحفوظة. التعديلات ما زالت مفتوحة؛ أعد الحفظ.');
  const state=await getDocFromServer(doc(db,'users',owner,'experiments','_state'));if(auth.currentUser?.uid!==uid)throw Error('تغير الحساب أثناء الحفظ.');return{location:'server',revision:state.exists()?Number(state.data().revision)||0:undefined};
 }catch(e){if(remoteQuota(e))return{location:'device',reason:'quota'};if(!navigator.onLine||['unavailable','deadline-exceeded'].includes((e as any)?.code))return{location:'device'};throw e}
}

export function experimentSaveNotice(receipt:SaveReceipt){return receipt.location==='server'?'تم حفظ التجربة وبيانات التشغيل على السيرفر.':receipt.reason==='quota'?quotaMessage:'تم حفظ التجربة على الجهاز؛ بانتظار تأكيد المزامنة.'}
