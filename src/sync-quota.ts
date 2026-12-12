import type {PendingJob} from './offline-model';
/** Only classify remote errors here. A device QuotaExceededError must still fail local saves. */
export function remoteQuota(error:unknown,legacyMessage=false){
 const code=typeof error==='object'&&error!==null?String((error as {code?:string}).code||''):'';
 const message=typeof error==='string'?error:String((error as {message?:string})?.message||'');
 return code==='resource-exhausted'||code==='firestore/resource-exhausted'||legacyMessage&&/^quota exceeded\.?$/i.test(message.trim());
}
export const quotaMessage='تم بلوغ حد استخدام قاعدة البيانات؛ التغييرات محفوظة على الجهاز وبانتظار المزامنة.';
export function quotaPending(job:PendingJob){return job.errorCode==='resource-exhausted'||remoteQuota(job.error,true)}
export function deferQuota(job:PendingJob,now=Date.now()):PendingJob{return{...job,error:undefined,errorCode:'resource-exhausted',retryAt:now+5*60*1000}}
