import {Experiment} from './experiments-model';
export function experimentSummary(rows:Experiment[]){
 const outcomes=[{label:'ناجحة',color:'#25a889',value:rows.filter(e=>e.result==='ناجحة').length},{label:'غير مقبولة',color:'#df7581',value:rows.filter(e=>e.result==='غير مقبولة').length},{label:'تحتاج تعديل',color:'#e5af50',value:rows.filter(e=>e.result==='تحتاج تعديل').length},{label:'بدون نتيجة نهائية',color:'#9bb2c1',value:rows.filter(e=>!['ناجحة','غير مقبولة','تحتاج تعديل'].includes(e.result)).length}];
 const validDate=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 const dated=rows.filter(e=>validDate(e.date)),latest=dated.map(e=>e.date).sort().slice(-1)[0];const now=latest?new Date(latest+'T12:00:00Z'):new Date();const year=now.getUTCFullYear(),month=now.getUTCMonth();
 const months=Array.from({length:6},(_,i)=>{const d=new Date(Date.UTC(year,month-5+i,1)),key=d.toISOString().slice(0,7);return {key,label:d.toLocaleDateString('ar-EG',{month:'short',year:'numeric',timeZone:'UTC'}),value:dated.filter(e=>e.date.startsWith(key)).length};});
 const typeCounts=new Map<string,number>();for(const e of rows){const f=e.formula?.family?.trim()||e.family.trim()||'غير مصنف';typeCounts.set(f,(typeCounts.get(f)||0)+1)}
 return {total:rows.length,outcomes,months,undated:rows.length-dated.length,awaiting:rows.filter(e=>e.status==='انتظار المعمل').length,types:[...typeCounts].sort((a,b)=>b[1]-a[1]),qualityAttachments:rows.filter(e=>!!e.attachments.quality).length};
}
