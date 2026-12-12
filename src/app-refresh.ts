// Only refresh the shell; auth, IndexedDB queues, cached media and local drafts are untouched.
export async function refreshApplication(build:string){
 if(!navigator.onLine)throw Error('التحديث يحتاج اتصالًا بالإنترنت.');
 if('serviceWorker'in navigator){
  const registration=await navigator.serviceWorker.getRegistration();
  if(registration){await registration.update();const worker=registration.installing||registration.waiting;
   if(worker&&worker.state!=='activated')await new Promise<void>((resolve,reject)=>{
    const finish=(error?:Error)=>{clearTimeout(timer);worker.removeEventListener('statechange',changed);error?reject(error):resolve()};
    const changed=()=>{if(worker.state==='activated')finish();else if(worker.state==='redundant')finish(Error('تعذر تنزيل التحديث؛ حاول مرة أخرى.'))};
    const timer=setTimeout(()=>finish(Error('التحديث لم يكتمل بعد. انتظر قليلًا ثم أعد المحاولة.')),30000);worker.addEventListener('statechange',changed);changed();
   });
  }
 }
 const next=new URL(location.href);next.searchParams.set('kbs-update',build);location.replace(next.href);
}
