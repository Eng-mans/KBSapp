import type {Material} from './materials-model';
import type {Formulation} from './formulations-model';
import type {Experiment} from './experiments-model';
export function groupCounts<T>(rows:T[],label:(row:T)=>string){const groups=new Map<string,number>();for(const row of rows){const key=label(row)?.trim()||'غير مصنف';groups.set(key,(groups.get(key)||0)+1)}return [...groups].map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value||a.label.localeCompare(b.label));}
type ActivityRecord={cloudUpdatedAt?:string;date?:string};
export type DashboardEvent={key:string;page:'الخامات'|'الخلطات'|'التجارب';kind:string;title:string;detail:string;date:string};
function recordedDate(row:ActivityRecord){for(const value of [row.cloudUpdatedAt,row.date]){if(value&&/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)&&Number.isFinite(Date.parse(value)))return value}return null;}
export function recentDashboardEvents(materials:Material[],formulas:Formulation[],experiments:Experiment[]){const events:DashboardEvent[]=[];
 const add=(row:ActivityRecord,event:Omit<DashboardEvent,'date'>)=>{const date=recordedDate(row);if(date)events.push({...event,date})};
 materials.forEach(m=>add(m as Material&ActivityRecord,{key:'material:'+m.id,page:'الخامات',kind:'خامة',title:m.name||m.code,detail:[m.code,m.company,m.grade].filter(Boolean).join(' · ')}));
 formulas.forEach(f=>add(f,{key:'formula:'+f.id,page:'الخلطات',kind:'خلطة',title:f.name,detail:[f.code,f.family,f.status].filter(Boolean).join(' · ')}));
 experiments.forEach(e=>add(e,{key:'experiment:'+e.id,page:'التجارب',kind:'تجربة',title:'تجربة '+e.number,detail:[e.formula?.name||e.family,e.result||e.status].filter(Boolean).join(' · ')}));
 return events.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)||a.key.localeCompare(b.key)).slice(0,3);
}
