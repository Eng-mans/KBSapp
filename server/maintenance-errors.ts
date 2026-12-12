import {APIError} from './firebase-rest';
export class MaintenanceError extends APIError{
 constructor(status:number,code:string,message:string,public stage:string,public upstreamStatus:number,public serviceCode:string,public retryAt?:number){super(status,code,message)}
}
export function nextQuotaReset(now:number){
 const parts=(date:number)=>Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date).filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]));
 const p=parts(now),next=Date.UTC(p.year,p.month-1,p.day+1),at=parts(next),offset=Date.UTC(at.year,at.month-1,at.day,at.hour,at.minute,at.second)-next;
 return next-offset+5*60*1000;
}
export async function firebaseFailure(response:Response,stage:string,now=Date.now()){
 const payload=await response.json().catch(()=>null) as any,error=Array.isArray(payload)?payload.find((row:any)=>row?.error)?.error:payload?.error,serviceCode=typeof error?.status==='string'?error.status:'UNKNOWN';
 const text=typeof error?.message==='string'?error.message:'';
 // Log protocol diagnostics only: never the token, request body or record contents.
 console.warn('kbs-maintenance-firebase-error',{stage,httpStatus:response.status,serviceCode,quota:/quota|daily|per day/i.test(text)});
 if(response.status===429||serviceCode==='RESOURCE_EXHAUSTED')return new MaintenanceError(429,'cleanup-quota','بلغ Firebase حد الاستخدام المتاح مؤقتًا. التنظيف متوقف والملفات محفوظة، وسيُستكمل تلقائيًا بعد المهلة.',stage,response.status,serviceCode,(/daily|per day/i.test(text)||/^quota exceeded[.!]?$/i.test(text.trim()))?nextQuotaReset(now):now+5*60*1000);
 if([409,412].includes(response.status)||['ABORTED','FAILED_PRECONDITION'].includes(serviceCode))return new MaintenanceError(409,'cleanup-conflict','تغيرت البيانات أثناء المراجعة. الملفات محفوظة، وستُعاد المحاولة تلقائيًا.',stage,response.status,serviceCode,now+5000);
 if(response.status===403)return new MaintenanceError(403,'cleanup-permission',stage==='commit'?'رفض Firebase تنفيذ التنظيف؛ لم تُحذف ملفات.':'رفض Firebase قراءة أحد الأقسام أثناء الفحص؛ لم تُحذف ملفات.',stage,response.status,serviceCode);
 return new MaintenanceError(503,'cleanup-firebase','تعذر إكمال مراجعة Firebase. الملفات محفوظة.',stage,response.status,serviceCode);
}
