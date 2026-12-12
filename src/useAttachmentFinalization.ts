import {serviceOrigin} from './service-origin';
import {useEffect} from 'react';
import {legacyMaintenanceEnabled} from './legacy-jobs-policy';
import {auth} from './firebase';
import {offlineState} from './offline-sync';
const job='retire-drive-tools-2026-11-04-v1';

// One-time owner-authorized maintenance. No settings panel, upload UI or recurring sync.
export function useAttachmentFinalization(uid:string|undefined,ready:boolean,notify:(message:string)=>void){
 useEffect(()=>{
  if(!legacyMaintenanceEnabled||!uid||!ready)return;
  const cacheKey='kbs-completed:'+job+':'+uid;
  try{if(localStorage.getItem(cacheKey)==='done')return}catch{}
  let attempted=false,disposed=false,retries=0,timer:ReturnType<typeof setTimeout>|null=null;const retryKey=cacheKey+':retry';const control=new AbortController();
  async function run(){
   if(disposed||attempted||timer||!navigator.onLine||auth.currentUser?.uid!==uid)return;
   const offline=offlineState();if(offline.loading||offline.busy||offline.jobs.some(j=>j.owner===uid))return;
   let savedRetry=0;try{savedRetry=Number(localStorage.getItem(retryKey))||0}catch{}
   if(savedRetry>Date.now()){schedule(savedRetry);return}
   attempted=true;
   try{
    let result:any=null;
    for(let step=0;step<12;step++){
     const token=await auth.currentUser!.getIdToken();if(disposed||auth.currentUser?.uid!==uid)return;
     const response=await fetch(serviceOrigin+'/api/maintenance/finalize-attachments',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({job}),signal:AbortSignal.any([control.signal,AbortSignal.timeout(180000)]),cache:'no-store',credentials:'same-origin'});
     result=await response.json();if(!response.ok)throw Object.assign(Error(result.error||'تعذر إكمال مراجعة الملفات. الملفات محفوظة.'),{code:result.code,retryAt:result.retryAt});
     if(result.completed===true)break;
     if(result.continue!==true)throw Error('incomplete');
    }
    if(result?.completed!==true)throw Error('incomplete');
    if(disposed||auth.currentUser?.uid!==uid)return;
    try{localStorage.setItem(cacheKey,'done');localStorage.removeItem(retryKey)}catch{}
    if(!result.reused)notify('اكتملت مراجعة المرفقات'+(result.deletedParts?' وحذف '+result.deletedParts+' أجزاء قديمة غير مستخدمة':'')+'.');
   }catch(error){
    if(disposed)return;const failure=error as Error&{code?:string;retryAt?:number};
    console.warn('kbs-finalization-client',{code:failure.code||'unavailable'});
    if(['cleanup-conflict','cleanup-quota','copy-busy'].includes(failure.code||'')&&retries<2){
     const retryAt=Math.max(Date.now()+1000,Number(failure.retryAt)||Date.now()+5000);
     try{localStorage.setItem(retryKey,String(retryAt))}catch{}
     if(failure.code==='cleanup-quota')notify(failure.message);
     attempted=false;retries++;schedule(retryAt);return;
    }
    notify(failure.message||'لم يكتمل تنظيف الملفات القديمة. الملفات محفوظة.');
   }
  }
  function schedule(at:number){if(disposed||timer)return;timer=setTimeout(()=>{timer=null;try{localStorage.removeItem(retryKey)}catch{}void run()},Math.min(Math.max(0,at-Date.now()),24*60*60*1000));}
  void run();window.addEventListener('online',run);window.addEventListener('kbs-offline-change',run);
  return()=>{disposed=true;if(timer)clearTimeout(timer);control.abort();window.removeEventListener('online',run);window.removeEventListener('kbs-offline-change',run)};
 },[uid,ready,notify]);
}
