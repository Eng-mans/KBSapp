import {serviceOrigin,referenceOrigins} from './service-origin';
export type AndroidRelease={version:string;versionCode:number;filename:string;sha256:string;webBuild:string;packageId:string;independentInstall:boolean};
export const androidService=serviceOrigin;
export function androidRelease(value:unknown):AndroidRelease|null{
 const r=value as AndroidRelease|undefined;
 return r&&/^\d+\.\d+\.\d+$/.test(r.version)&&Number.isInteger(r.versionCode)&&r.versionCode>0&&/^KBS-Android-[A-Za-z0-9._-]+\.apk$/.test(r.filename)&&/^[a-f0-9]{64}$/.test(r.sha256)&&/^[a-f0-9]{20}$/.test(r.webBuild)&&r.packageId==='com.kbs.industrial.current'&&r.independentInstall===true?r:null;
}
export async function readAndroidRelease(signal:AbortSignal){
 const native=typeof location!=='undefined'&&location.hostname==='appassets.androidplatform.net';
 const r=await fetch((native?androidService:'')+'/api/releases/android',{signal,cache:'no-store'});if(!r.ok)throw Error('نسخة الهاتف غير متاحة الآن.');
 const release=androidRelease(await r.json());if(!release)throw Error('تعذر التحقق من بيانات نسخة الهاتف.');return release;
}
export function androidDownload(r:AndroidRelease){return androidService+'/downloads/'+r.filename}
