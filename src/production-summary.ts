import type {Experiment,Stage} from './experiments-model';
import type {Product} from './products-model';
export type TrialGroup={key:string;label:string;trials:Experiment[];total:number;success:number;finished:number;rate:number|null};
export const normalText=(value:string)=>value.trim().replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/\s+/g,' ').toLowerCase();
export function machineCode(value:string){return normalText(value).replace(/^(?:ماكينة|ماكينه|مكنة|مكنه|خلاط|machine|mixer)\s*(?:رقم\s*)?/,'').trim().replace(/^0+(?=\d+$)/,'');}
export function sizeCode(value:string){return normalText(value).replace(/\s*(?:×|x|\*)\s*/g,' × ').replace(/\s*(?:مم|mm)\s*$/,' مم');}
export function groupTrials(rows:Experiment[],key:(e:Experiment)=>string,label:(e:Experiment)=>string=key){const groups=new Map<string,TrialGroup>();for(const e of rows){const k=key(e);if(!k)continue;let g=groups.get(k);if(!g){g={key:k,label:label(e),trials:[],total:0,success:0,finished:0,rate:null};groups.set(k,g);}g.trials.push(e);g.total++;if(e.result==='ناجحة')g.success++;if(['ناجحة','غير مقبولة','تحتاج تعديل'].includes(e.result))g.finished++;g.rate=g.finished?g.success/g.finished*100:null;}return [...groups.values()];}
export function actualMachine(e:Experiment,stage:Stage){return e.stages?.[stage]?e.operating?.[stage+'-machine']?.during?.trim()||'':'';}
export function machineGroups(rows:Experiment[],stage:Stage){return groupTrials(rows,e=>{const code=machineCode(actualMachine(e,stage));return code?normalText(e.plant||'غير محدد')+'|'+code:''},e=>actualMachine(e,stage)+' · '+(e.plant||'مصنع غير محدد'));}
export function sizeGroups(rows:Experiment[]){return groupTrials(rows,e=>e.size.trim()?normalText(e.formula?.family||e.family||'غير مصنف')+'|'+sizeCode(e.size):'',e=>(e.formula?.family||e.family||'غير مصنف')+' · '+sizeCode(e.size));}
export function productTrials(p:Product,rows:Experiment[]){return rows.filter(e=>e.productId===p.id||!e.productId&&(e.product===p.code||e.product===p.name));}
export function ranked(rows:TrialGroup[],metric:'total'|'success'|'rate',minimum=5){return rows.filter(g=>metric==='rate'?g.finished>=minimum:metric==='success'?g.success>0:true).sort((a,b)=>(b[metric]??0)-(a[metric]??0)||b.finished-a.finished||a.label.localeCompare(b.label));}
