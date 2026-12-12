import {useEffect,useState} from 'react';
import {appBuild} from './app-build';
import {androidDownload,readAndroidRelease,type AndroidRelease} from './android-release';
export default function NativeAppUpdate(){
 const [release,setRelease]=useState<AndroidRelease|null>(null);
 useEffect(()=>{
  if(!(window as any).KBSNativeRuntime?.bundled||(window as any).KBSNativeRuntime?.standalone)return;
  let active=true,running=false;const control=new AbortController();
  const check=async()=>{if(!active||running||!navigator.onLine||document.visibilityState==='hidden')return;running=true;try{const r=await readAndroidRelease(control.signal);if(active)setRelease(r.webBuild===appBuild?null:r)}catch{}finally{running=false}};
  void check();window.addEventListener('online',check);window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);
  return()=>{active=false;control.abort();window.removeEventListener('online',check);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check)};
 },[]);
 return release?<div className="appUpdate" role="status"><span>إصدار الهاتف {release.version} متاح. زامن تعديلاتك قبل تثبيته.</span><a href={androidDownload(release)} download>تنزيل التحديث</a></div>:null;
}
