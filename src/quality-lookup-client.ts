import {nativeOfflineRequired} from './native-offline-lease';
import {nativeLookup} from './native-quality';
import {serviceOrigin} from './service-origin';
import {auth} from './firebase';
import type {LookupInput,LookupResult} from './quality-lookup-model';
const native=()=>location.hostname==='appassets.androidplatform.net';
export async function checkQualityMaterial(input:LookupInput,signal:AbortSignal):Promise<LookupResult>{if(nativeOfflineRequired())return nativeLookup(input);
 const user=auth.currentUser;if(!user)throw new Error('سجّل الدخول أولًا.');if(!navigator.onLine)throw new Error('التحقق من الاعتماد يحتاج اتصالًا بالإنترنت.');
 const token=await user.getIdToken();const response=await fetch(serviceOrigin+'/api/quality/material-lookup',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(input),cache:'no-store',signal});
 const value=await response.json().catch(()=>({error:'تعذر الاتصال بخدمة التحقق.'}));if(!response.ok)throw new Error(value.error||'تعذر التحقق الآن.');if(auth.currentUser?.uid!==user.uid)throw new Error('تغيرت جلسة الدخول. أعد البحث.');return value;
}
