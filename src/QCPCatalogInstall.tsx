import {useEffect} from 'react';
import {legacyQCPInstallEnabled} from './legacy-jobs-policy';
import {useWorkspaceAccess} from './workspace-access';
import {mediaRequest} from './media-client';
export default function QCPCatalogInstall({notify}:{notify:(message:string)=>void}){
 const ws=useWorkspaceAccess();
 useEffect(()=>{
  if(!legacyQCPInstallEnabled||!ws.loaded||!ws.isOwner)return;
  let active=true,running=false,complete=false,lastError='',retryAt=0;
  const request=async(action:string)=>{const r=await mediaRequest('/api/media/files/qcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})});if(r.owner!==ws.access.owner)throw Error('تغيرت مساحة العمل.');return r};
  async function run(){
   if(!active||running||complete||!navigator.onLine||Date.now()<retryAt)return;running=true;
   try{let state=await request('catalog-status');if(!active)return;if(state.complete){complete=true;return}
    notify('جاري تجهيز خطط مراقبة الجودة: '+state.completed+' / '+state.total);
    while(active&&navigator.onLine&&!state.complete){state=await request('catalog-step');if(!active)return;if(state.codes.length)window.dispatchEvent(new CustomEvent('kbs-qcp-updated',{detail:{codes:state.codes}}));if(state.codes.length&&state.completed%10===0&&!state.complete)notify('تجهيز خطط مراقبة الجودة: '+state.completed+' / '+state.total)}
    if(state.complete&&active){complete=true;notify('اكتمل تجهيز خطط الجودة لـ '+state.codeCount+' كود'+(state.warnings.length?'؛ خطط معدلة سابقًا محفوظة دون استبدال.':'.'))}
   }catch(e){if(!active)return;const code=(e as {code?:string}).code;retryAt=Date.now()+(code==='copy-busy'?10000:300000);if(['access','login'].includes(code||''))complete=true;const message=e instanceof Error?e.message:'تعذر تجهيز بعض خطط الجودة.';if(message!==lastError&&code!=='copy-busy'){lastError=message;notify(message+' التجهيز يستكمل تلقائيًا؛ ما اكتمل محفوظ.')}}finally{running=false}
  }
  const online=()=>{retryAt=0;void run()};void run();window.addEventListener('online',online);const timer=setInterval(()=>void run(),15000);
  return()=>{active=false;window.removeEventListener('online',online);clearInterval(timer)};
 },[ws.loaded,ws.isOwner,ws.user?.uid,ws.access.owner]);
 return null;
}
