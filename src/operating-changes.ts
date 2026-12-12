import type {Experiment} from './experiments-model';
import type {FormulaLine,Formulation} from './formulations-model';
const text=(value:unknown)=>String(value??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase().replace(/[٠-٩۰-۹]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.includes(c)?'٠١٢٣٤٥٦٧٨٩'.indexOf(c):'۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/٫/g,'.').replace(/٬/g,',');
function comparable(value:unknown){const v=text(value);const n=/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)?v.replace(/,/g,''):v;if(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(n)&&Number.isFinite(Number(n)))return Number(n);return v}
/** Missing After stays blank; an entered value without Before is a new value. */
export function operatingChanged(before:unknown,after:unknown){const a=comparable(after),b=comparable(before);return text(after)!==''&&(typeof a==='number'&&typeof b==='number'?Math.abs(a-b)>1e-9*Math.max(1,Math.abs(a),Math.abs(b)):a!==b)}
export function rawQuantities(formula:Formulation|null){return(formula?.lines||[]).map(l=>{if(l.quantity===null)return '';if(!Number.isFinite(l.quantity)||l.quantity<0)throw Error('راجع كمية الخامـة '+l.name);return l.quantity.toLocaleString('en-US',{maximumFractionDigits:4})})}
export type LineChange={added:boolean;name:boolean;grade:boolean;quantity:boolean};
/** A recipe ingredient is identified by raw-material code, never by grade/vendor binding. */
export function formulaChanges(formula:Formulation|null,baseline?:Formulation|null):LineChange[]{
 const sums=(lines:FormulaLine[])=>{const totals=new Map<string,number|null>();for(const l of lines){const code=text(l.code);if(!code)continue;const old=totals.get(code);totals.set(code,l.quantity===null||old===null?null:(old||0)+l.quantity)}return totals};
 const defaults=sums(baseline?.lines||[]),actual=sums(formula?.lines||[]);
 return(formula?.lines||[]).map(l=>{
  if(!baseline)return{added:false,name:false,grade:false,quantity:false};
  const code=text(l.code);
  if(code){const added=!defaults.has(code);return{added,name:added,grade:added,quantity:added||actual.get(code)!==null&&operatingChanged(defaults.get(code),actual.get(code))};}
  const original=baseline.lines.find(b=>!!l.id&&b.id===l.id);return{added:false,name:false,grade:false,quantity:!!original&&l.quantity!==null&&operatingChanged(original.quantity,l.quantity)};
 });
}

const unchanged=/^(?:[-–—\s]*)(?:no\s*changes?|unchanged|same|بدون\s*تغيير|لا\s*(?:يوجد|توجد)?\s*تغيير(?:ات)?|لم\s*يتغير|نفس\s*الظروف)(?:[.،!\s-]*)$/i;
export function changedNotes(after:unknown,before:unknown=''){
 const lines=String(after??'').trim().split(/\r?\n/),old=new Set(String(before??'').split(/\r?\n/).map(text));
 return lines.map(value=>({value,changed:!!text(value)&&!/^[-–—.\s]+$/.test(text(value))&&!unchanged.test(text(value))&&!old.has(text(value))}));
}
export function exportBaseline(e:Experiment,current?:Formulation|null){return e.formulaBaseline??(current?.id===e.formula?.id?current:null)}
