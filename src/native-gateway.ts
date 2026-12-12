import {auth} from './firebase';
import {requireNativeLease} from './native-offline-lease';
// Build-time public endpoint only. Never put OAuth tokens, secrets or owner passwords here.
const endpoint=(import.meta as ImportMeta&{env:Record<string,string|undefined>}).env.VITE_KBS_FILE_GATEWAY||'';
export function gatewayOrigin(){
 let u:URL;try{u=new URL(endpoint);}catch{throw Error('خدمة ملفات مساحة العمل لم تُجهز بعد. تواصل مع مسؤول KBS.');}
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('عنوان خدمة الملفات غير صالح.');return u.origin;
}
const messages:Record<string,string>={
 'sign-in-required':'يلزم تسجيل الدخول مجددًا للتحقق من الحساب.',
 'invalid-session':'يلزم تسجيل الدخول مجددًا للتحقق من الحساب.',
 'forbidden':'لا تملك صلاحية الوصول إلى هذا الملف أو تعديله.',
 'file-forbidden':'لا تملك صلاحية الوصول إلى هذا الملف.',
 'file-reference-not-authorized':'مرجع الملف القديم يحتاج ربطًا من مسؤول KBS؛ لم تتغير الملفات.',
 'owner-drive-reconnect-required':'حساب ملفات مساحة العمل يحتاج إعادة تفويض بواسطة المالك.',
 'owner-drive-not-connected':'مسؤول KBS لم يُكمل ربط ملفات مساحة العمل بعد.',
 'gateway-not-configured':'خدمة ملفات مساحة العمل لم تُجهز بعد.',
 'file-index-unavailable':'تعذر قراءة فهرس الملفات. تواصل مع مسؤول KBS.',
 'upload-session-expired':'انتهت جلسة الرفع. الأصل المحلي محفوظ؛ أعد المحاولة.',
 'file-outside-workspace':'الملف خارج مجلد KBS المعتمد؛ راجع المسؤول.',
};
const b64=(bytes:Uint8Array)=>{let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out);};
export async function gatewayCall(path:string,payload:Record<string,unknown>,chunk?:Blob){
 const user=auth.currentUser;if(!user)throw Error('سجل الدخول.');await requireNativeLease(user.uid);
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),60000);
 try{
  const headers:Record<string,string>={Authorization:'Bearer '+await user.getIdToken(),'Content-Type':chunk?'application/octet-stream':'application/json'};
  if(chunk){headers['X-KBS-Session']=String(payload.session);headers['X-KBS-Offset']=String(payload.offset);}
  const r=await fetch(gatewayOrigin()+'/v1/'+path,{method:'POST',headers,body:chunk||JSON.stringify(payload),cache:'no-store',redirect:'error',credentials:'omit',signal:controller.signal});
  if(!r.ok){let code='gateway-unavailable';try{code=(await r.json()).error||code;}catch{}throw Object.assign(Error(messages[code]||'تعذر الاتصال بخدمة الملفات ('+r.status+'). التعديلات المعلقة محفوظة.'),{code,status:r.status});}
  let value:any;
  if(path==='files/read'){const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length>1048576)throw Error('جزء التنزيل أكبر من المتوقع.');value={status:r.status,data:b64(bytes),contentRange:r.headers.get('Content-Range')};}
  else value=await r.json();
  if(auth.currentUser?.uid!==user.uid)throw Error('تغير الحساب.');await requireNativeLease(user.uid);return value;
 }finally{clearTimeout(timeout);}
}
export function gatewayReference(d:{id:string;driveId:string}){if(/^photo-[a-f0-9]{64}$/.test(d.id))return {photoHash:d.id.slice(6)};if(/^[a-f0-9-]{36}$/.test(d.id))return {mediaId:d.id};return {driveId:d.driveId};}
