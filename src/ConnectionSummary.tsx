import {CheckCircle2,Clock3,CloudUpload,WifiOff} from 'lucide-react';
export default function ConnectionSummary({online,busy,pending,error,lastSync}:{online:boolean;busy:boolean;pending:number;error:boolean;lastSync?:number|string|null}){
 const Icon=!online?WifiOff:pending||busy?CloudUpload:CheckCircle2;
 const label=!online?'العمل أوفلاين':busy?'جاري حفظ التغييرات':error?'تحتاج المزامنة مراجعة':pending?'التغييرات محفوظة على الجهاز':'كل التغييرات محفوظة';
 return <div className={'connectionSummary '+(!online?'offline':error?'attention':'')}>
  <span className="connectionSummaryIcon"><Icon size={22} aria-hidden="true"/></span><div><strong>{label}</strong><small>{pending?pending+' بانتظار الرفع':'المزامنة تلقائية'}</small></div>
  {lastSync&&<div className="connectionLastSync"><Clock3 size={13} aria-hidden="true"/><span>آخر حفظ {new Date(lastSync).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'})}</span></div>}
 </div>;
}
