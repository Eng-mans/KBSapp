import {useEffect,useState} from 'react';
import {operatingCopyState,refreshOperatingCopy} from './operating-drive';
import {openExperimentFile} from './experiment-files';
export default function OperatingDriveCopy({owner,id}:{owner:string;id:string}){
 const [state,setState]=useState<Awaited<ReturnType<typeof operatingCopyState>>>({}),[error,setError]=useState('');
 useEffect(()=>{let active=true;const local=async()=>{const value=await operatingCopyState(owner,id);if(active)setState(value)};const update=()=>{void local().catch(()=>{})};update();void refreshOperatingCopy(owner,id).then(update).catch(()=>{});window.addEventListener('kbs-operating-change',update);return()=>{active=false;window.removeEventListener('kbs-operating-change',update)}},[owner,id]);
 if(!state.pending&&!state.saved)return null;
 return <div className="muted" role="status">{state.pending&&<p>نسخة الظروف محفوظة على الجهاز وبانتظار الرفع إلى Drive.{state.pending.error&&<small className="cloudError"> {state.pending.error}</small>}</p>}{state.saved&&<><button onClick={()=>void openExperimentFile(state.saved!.attachment,owner).catch(e=>setError(e.message))}>عرض آخر نسخة محفوظة</button><small> آخر تحديث: {new Date(state.saved.updatedAt).toLocaleString('ar-EG')}</small></>}{error&&<p className="cloudError">{error}</p>}</div>
}
