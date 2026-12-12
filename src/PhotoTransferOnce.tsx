import {requestPhotoConsent} from './photo-consent';
import {useEffect,useState} from 'react';
import {auth} from './firebase';
import {useWorkspaceAccess} from './workspace-access';
import {offlineState} from './offline-sync';
import {PHOTO_JOB,PHOTO_ORIGIN} from './photo-reference';
type Target={materialId:string;photoId:string;hash:string};type State={total:number;transferred:number;remaining:number;completed:boolean;targets?:Target[]};
export default function PhotoTransferOnce({notify}:{notify:(message:string)=>void}){
 const ws=useWorkspaceAccess(),[state,setState]=useState<State|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function api(action:string,data:Record<string,unknown>={}){
  const user=auth.currentUser;if(!user||user.uid!==ws.access.owner||!navigator.onLine)throw Error('افتح النقل من حساب المالك أثناء الاتصال.');
  const response=await fetch(PHOTO_ORIGIN+'/api/media/photo-migration/'+action,{method:'POST',headers:{Authorization:'Bearer '+await user.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({job:PHOTO_JOB,...data}),cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(120000)}),result=await response.json();if(auth.currentUser?.uid!==user.uid)throw Error('تغير الحساب.');if(!response.ok)throw Object.assign(Error(result.error||'تعذر نقل الصورة؛ الأصل محفوظ.'),{code:result.code});return result;
 }
 useEffect(()=>{let active=true;setState(null);setReady(false);setError('');if(!ws.loaded||!ws.isOwner||(window as any).KBSNativeRuntime?.bundled||!navigator.onLine)return;
 const cacheKey='kbs-photo-transfer-completed:'+PHOTO_JOB+':'+ws.user?.uid;try{if(localStorage.getItem(cacheKey)==='done')return}catch{}
 void api('status').then(async result=>{if(!active)return;if(result.completed){try{localStorage.setItem(cacheKey,'done')}catch{}return}setState(result);setReady(true)}).catch(e=>{if(active){const message=e instanceof Error?e.message:'تعذر مراجعة الصور.';setError(message);notify(message)}});
 return()=>{active=false};
 },[ws.loaded,ws.isOwner,ws.user?.uid,notify]);
 async function transfer(driveToken:string){
  setBusy(true);setError('');try{
   const offline=offlineState();if(offline.loading||offline.busy||offline.jobs.some(j=>j.owner===ws.access.owner))throw Error('انتظر اكتمال حفظ التعديلات المعلقة أولًا.');
   const current:State=await api('status');setState(current);
   for(const target of current.targets||[]){let result:State|undefined;for(let attempt=0;attempt<3;attempt++){try{result=await api('move',{...target,driveToken});break}catch(e){if(!['cleanup-conflict','copy-busy'].includes((e as any)?.code)||attempt===2)throw e;await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)))}}if(result)setState(result)}
   const done:State=await api('status');if(!done.completed)throw Error('بعض الصور لم تكتمل. المنقول محفوظ ويمكن الاستكمال.');
   try{localStorage.setItem('kbs-photo-transfer-completed:'+PHOTO_JOB+':'+ws.user?.uid,'done')}catch{}setState(null);notify('اكتمل نقل '+done.transferred+' صورة إلى Drive وإزالة بياناتها من Firebase.');
  }catch(e){setError(e instanceof Error?e.message:'تعذر إكمال النقل؛ الصور الأصلية محفوظة.')}finally{setBusy(false)}
 }
 async function start(){setError('');setBusy(true);try{const token=await requestPhotoConsent();await transfer(token)}catch(e){setBusy(false);setError(e instanceof Error?e.message:'تعذر فتح موافقة Google. الصور الأصلية محفوظة.')}}
 if(!ws.isOwner||!state||state.completed)return null;
 return <section className="appUpdate photoTransferOnce" aria-label="نقل الصور لمرة واحدة"><span>{busy?'نقل الصور: '+state.transferred+' / '+state.total:'نقل '+state.remaining+' صورة متبقية إلى Drive'}</span><button disabled={!ready||busy} onClick={start}>{busy?'جاري النقل…':'متابعة النقل'}</button>{error&&<p className="cloudError" role="alert">{error}</p>}</section>;
}
