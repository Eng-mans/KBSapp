export type SearchKind='materials'|'formulations'|'experiments'|'projects'|'products'|'machines'|'productionVideos'|'qualityReports';
export const searchKinds:Record<SearchKind,{permission:string;label:string;page:string}>={materials:{permission:'materials',label:'خامة',page:'الخامات'},formulations:{permission:'formulations',label:'خلطة',page:'الخلطات'},experiments:{permission:'experiments',label:'تجربة',page:'التجارب'},projects:{permission:'projects',label:'مشروع',page:'مشاريع'},products:{permission:'products',label:'منتج',page:'الإنتاج'},machines:{permission:'machines',label:'ماكينة',page:'الإنتاج'},productionVideos:{permission:'videos',label:'فيديو',page:'الإنتاج'},qualityReports:{permission:'quality.reports',label:'تقرير جودة',page:'الجودة'}};
export type SearchHit={id:string;kind:SearchKind;title:string;code:string;detail:string;score:number;context?:string};
export function normaliseSearch(value:unknown){return String(value??'').normalize('NFKC').replace(/[٠-٩]/g,n=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(n))).replace(/[۰-۹]/g,n=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(n))).replace(/[\u064B-\u065F\u0670ـ]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').toLowerCase().trim()}
export function searchRecords(kind:SearchKind,rows:Record<string,any>[],query:string):SearchHit[]{
 const q=normaliseSearch(query);if(q.length<2)return[];
 const tokens=q.split(/\s+/);
 return rows.flatMap(r=>{
  if(r.id==='_state')return[];
  const code=String(r.code||r.number||(kind==='qualityReports'?r.values?.[0]:'')||''),title=String(r.name||r.title||r.product||(kind==='qualityReports'?r.values?.[3]:'')||r.number||code||searchKinds[kind].label);
  const details=kind==='qualityReports'?(r.values||[]).slice(1,7):kind==='materials'?[r.grade,r.company,r.category]:kind==='formulations'?[r.factory||'Fitting',r.family,r.version]:kind==='experiments'?[r.date,r.product,r.family,r.result]:kind==='machines'?[r.number,r.type,r.plant]:kind==='projects'?[r.type,r.status]:kind==='productionVideos'?[r.category,r.equipment]:[r.category,r.date,r.result];
  const detail=details.filter(Boolean).join(' · '),text=normaliseSearch([code,title,detail].join(' '));
  if(!tokens.every(t=>text.includes(t)))return[];
  const exact=[code,title,kind==='materials'?r.grade:kind==='machines'?r.number:''].some(v=>normaliseSearch(v)===q);
  return[{id:r.id,kind,title,code,detail,context:kind==='machines'?r.type:undefined,score:exact?0:normaliseSearch(code).startsWith(q)?1:2}];
 }).sort((a,b)=>a.score-b.score||a.title.localeCompare(b.title,'ar',{numeric:true})).slice(0,6);
}
