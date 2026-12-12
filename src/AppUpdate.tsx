import {refreshApplication} from './app-refresh';
import {useEffect,useState} from 'react';
import {RefreshCw,WifiOff} from 'lucide-react';
import {appBuild} from './app-build';
export default function AppUpdate(){
 const [online,setOnline]=useState(navigator.onLine),[available,setAvailable]=useState(''),[refreshing,setRefreshing]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let stopped=false;const updateNetwork=()=>setOnline(navigator.onLine);
  const check=async()=>{if((window as any).KBSNativeRuntime?.bundled||!navigator.onLine||document.visibilityState==='hidden')return;try{const result=await fetch('/app-version.json',{cache:'no-store'});if(!result.ok)return;const data=await result.json();if(!stopped&&typeof data.build==='string'&&data.build!==appBuild)setAvailable(data.build)}catch{/* Keep the current usable screen when the version endpoint is unreachable. */}};
  const resume=()=>{updateNetwork();void check()};window.addEventListener('online',resume);window.addEventListener('offline',updateNetwork);window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);const timer=window.setInterval(check,300000);void check();
  return()=>{stopped=true;clearInterval(timer);window.removeEventListener('online',resume);window.removeEventListener('offline',updateNetwork);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check)};
 },[]);
 return <>{available&&<div className="appUpdate" role="status"><RefreshCw size={17}/><span>نسخة جديدة من KBS جاهزة. احفظ تعديلاتك قبل التحديث.</span><button disabled={refreshing||!online} onClick={async()=>{setRefreshing(true);setError('');try{await refreshApplication(available)}catch(e){setError((e as Error).message);setRefreshing(false)}}}>{refreshing?'جاري تنزيل التحديث…':'تحديث الآن'}</button>{error&&<span role="alert">{error}</span>}</div>}</>;
}
