import type {Experiment} from './experiments-model';
export function experimentOverview(rows:Experiment[]){
 const groups=[
  {id:'passed',label:'ناجحة',color:'#219c80',value:0},
  {id:'rejected',label:'غير مقبولة',color:'#d56c7c',value:0},
  {id:'adjustment',label:'تحتاج تعديل',color:'#dca34b',value:0},
  {id:'awaiting',label:'انتظار المعمل',color:'#659bcf',value:0},
  {id:'ongoing',label:'قيد المتابعة',color:'#bdcbd9',value:0},
 ];
 const types=new Map<string,number>();
 for(const row of rows){
  const index=row.result==='ناجحة'?0:row.result==='غير مقبولة'?1:row.result==='تحتاج تعديل'?2:row.status==='انتظار المعمل'?3:4;
  groups[index].value++;
  const type=row.formula?.family?.trim()||row.family?.trim()||'غير مصنف';types.set(type,(types.get(type)||0)+1);
 }
 return{total:rows.length,groups:groups.map(g=>({...g,percent:rows.length?g.value/rows.length*100:0})),types:[...types].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ar')).map(([label,value])=>({label,value,percent:rows.length?value/rows.length*100:0}))};
}
