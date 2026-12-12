import type {Experiment} from './experiments-model';
import type {Material} from './materials-model';
export type OrderWord={text:string;x:number;y:number;width:number;height:number;dir:string};
export type OrderField='number'|'date'|'plant'|'orderMachine'|'size'|'family'|'orderMaterialName'|'orderSupplier'|'orderFormulaCode'|'notes'|'types';
export const orderFieldLabels:Record<OrderField,string>={number:'رقم التجربة',date:'تاريخ التجربة',plant:'المصنع',orderMachine:'الماكينة',size:'المقاس / وصف المنتج',family:'نوع الخامة',orderMaterialName:'اسم الخامة / الجريد',orderSupplier:'المورد',orderFormulaCode:'كود الخلطة',notes:'الغرض ومتطلبات التجربة',types:'نوع التجربة'};
export type OrderReading={values:Partial<Record<OrderField,string>>;warnings:string[]};
const clean=(s:string)=>s.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).trim();
export function joinOrderWords(words:OrderWord[]){if(!words.length)return '';const rtl=words.some(w=>w.dir==='rtl'&&/[ء-ي]/.test(w.text));const sorted=[...words].sort((a,b)=>rtl?b.x-a.x:a.x-b.x);let out='';let prev:OrderWord|undefined;for(const w of sorted){const gap=prev?(rtl?prev.x-(w.x+w.width):w.x-(prev.x+prev.width)):99;out+=(out&&gap>1.5?' ':'')+clean(w.text);prev=w}return clean(out).replace(/\s*-\s*/g,'-');}
export function readOrderLayout(words:OrderWord[],selectedTypes:string[]):OrderReading{
 const cell=(x0:number,x1:number,y:number,tolerance=4)=>joinOrderWords(words.filter(w=>w.x>=x0&&w.x<x1&&Math.abs(w.y-y)<tolerance&&w.text.trim()));
 const values:OrderReading['values']={};const warnings:string[]=[];
 const all=words.map(w=>clean(w.text)).join(' ');if(!all.includes('RD-02-F-01'))throw new Error('الملف ليس نموذج أمر التجارب RD-02-F-01 المتوقع. أرفقه وأدخل البيانات يدويًا.');
 const rawDate=cell(430,490,136.7),dm=rawDate.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);if(dm){const date=`${dm[3]}-${dm[2].padStart(2,'0')}-${dm[1].padStart(2,'0')}`;if(Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date)values.date=date;}
 const number=cell(300,357,136.7).match(/\d+\s*\/\s*\d{4}/)?.[0];if(number)values.number=number.replace(/\s/g,'');
 for(const [key,x0,x1,y] of [['plant',345,490,178.1],['orderMachine',265,310,178.1],['size',65,230,178.1],['family',345,465,191.9],['orderMaterialName',270,480,205.7],['orderSupplier',65,218,205.7]] as const){const v=cell(x0,x1,y);if(v)values[key]=v;}
 const code=cell(65,112,136.7).replace(/[()]/g,'').replace(/\s/g,'');if(/^F-\d+$/i.test(code))values.orderFormulaCode=code;
 const goal=cell(60,445,233.18);const requirements=words.filter(w=>w.y>265&&w.y<315&&!/شروط|متطلبات|وجدت|التجربة|•/.test(w.text));const requirementLines=[...new Set(requirements.map(w=>Math.round(w.y)))].sort((a,b)=>a-b).map(y=>joinOrderWords(requirements.filter(w=>Math.abs(w.y-y)<1)));
 if(goal||requirementLines.length)values.notes=[goal,...requirementLines].filter(Boolean).join('\n');
 if(selectedTypes.length)values.types=selectedTypes.join('، ');else warnings.push('نوع التجربة غير محدد بوضوح. اختاره يدويًا.');
 for(const k of ['number','date','plant','orderMachine','size','orderMaterialName','orderSupplier'] as OrderField[])if(!values[k])warnings.push('لم تُقرأ خانة '+orderFieldLabels[k]+'.');
 if(!values.number&&!values.date)throw new Error('مواقع البيانات مختلفة عن النموذج المتوقع. أدخل البيانات يدويًا.');return {values,warnings};
}
const matchKey=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,'');
export function matchOrderMaterial(name:string,supplier:string,materials:Material[]){if(!name||!supplier)return null;const matches=materials.filter(m=>matchKey(m.grade)===matchKey(name)&&matchKey(m.company)===matchKey(supplier));return matches.length===1?matches[0]:null;}
export function orderPatch(values:OrderReading['values'],selected:OrderField[],materials:Material[],current?:Experiment):Partial<Experiment>{const patch:Partial<Experiment>={};for(const key of selected){const value=values[key]?.trim();if(!value)continue;if(key==='types')patch.types=value.split('،').map(s=>s.trim());else Object.assign(patch,{[key]:value});}
 if(selected.includes('orderMaterialName')||selected.includes('orderSupplier')){const name=selected.includes('orderMaterialName')?values.orderMaterialName||'':current?.orderMaterialName||'';const supplier=selected.includes('orderSupplier')?values.orderSupplier||'':current?.orderSupplier||'';const m=matchOrderMaterial(name,supplier,materials);patch.targetMaterialId=m?.id||'';patch.targetLabel=m?[m.name,m.company,m.grade].join(' · '):[name,supplier].filter(Boolean).join(' · ');}
 return patch;}
