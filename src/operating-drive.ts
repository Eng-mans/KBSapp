import {auth} from './firebase';
import {localEntries,localPut,localGet,localDelete} from './offline-store';
import {uploadMedia,flushMediaUploads,mediaRequest,type ManagedAttachment} from './media-client';
import type {Experiment} from './experiments-model';
export type OperatingCopy={attachment:ManagedAttachment;updatedAt:string;exportedAt:string};
type Job={actor:string;owner:string;experimentId:string;number:string;year:string;exportedAt:string;sourceId:string;error?:string;retryAt?:number};
const event=()=>window.dispatchEvent(new Event('kbs-operating-change'));
const lastKey=(uid:string,owner:string,id:string)=>'operating-last:'+uid+':'+owner+':'+id;
let running:Promise<void>|undefined;
export async function operatingCopyState(owner:string,id:string){const uid=auth.currentUser?.uid;if(!uid)return{};const jobs=(await localEntries<Job>('operating-export:'+uid+':')).map(([,j])=>j).filter(j=>j.owner===owner&&j.experimentId===id).sort((a,b)=>b.exportedAt.localeCompare(a.exportedAt));return{saved:await localGet<OperatingCopy>(lastKey(uid,owner,id)),pending:jobs[0]}}
export async function refreshOperatingCopy(owner:string,id:string){const uid=auth.currentUser?.uid;if(!uid||!navigator.onLine)return;const saved=await mediaRequest('/api/media/files/operating',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({experimentId:id})}) as OperatingCopy|null;if(auth.currentUser?.uid!==uid)throw Error('تغير الحساب.');if(saved)await localPut(lastKey(uid,owner,id),saved);return saved}
export async function queueOperatingCopy(bytes:Uint8Array,e:Experiment,owner:string){
 const uid=auth.currentUser?.uid;if(!uid)throw Error('سجل الدخول أولًا.');const exportedAt=new Date().toISOString(),year=e.date.slice(0,4),file=new File([bytes as BlobPart],'KBS-operating-pending-'+exportedAt.replace(/\D/g,'')+'-'+crypto.randomUUID()+'.pdf',{type:'application/pdf'});
 const source=await uploadMedia(file,owner,{section:'experiments',record:e.number+' - '+year,category:'ظروف التشغيل'},{defer:true});
 if(auth.currentUser?.uid!==uid)throw Error('تغير الحساب.');const job:Job={actor:uid,owner,experimentId:e.id,number:e.number,year,exportedAt,sourceId:source.id};
 await localPut('operating-export:'+uid+':'+source.id,job);event();
 if(navigator.onLine)await flushOperatingCopies();return operatingCopyState(owner,e.id);
}
export async function flushOperatingCopies(){
 if(!navigator.onLine||!auth.currentUser)return;if(running){await running;return flushOperatingCopies()}
 const uid=auth.currentUser.uid;
 running=(async()=>{const run=async()=>{
 const jobs=(await localEntries<Job>('operating-export:'+uid+':')).sort(([,a],[,b])=>a.exportedAt.localeCompare(b.exportedAt));
 for(const [key,job]of jobs){if(!navigator.onLine||auth.currentUser?.uid!==uid)return;if(job.retryAt&&job.retryAt>Date.now())break;
 try{await flushMediaUploads();const saved=await mediaRequest('/api/media/files/operating',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(job)}) as OperatingCopy;
 if(auth.currentUser?.uid!==uid)return;await localPut(lastKey(uid,job.owner,job.experimentId),saved);await localDelete(key);event();
 }catch(e){job.error=e instanceof Error?e.message:'تعذر حفظ نسخة Drive.';job.retryAt=Date.now()+60000;await localPut(key,job);event();break}
 }};if(navigator.locks)await navigator.locks.request('kbs-operating-export',run);else await run()})();try{await running}finally{running=undefined}
}
