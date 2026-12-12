import type {Formulation,FormulaLine} from './formulations-model';
export const weightGroups=[{id:'resin',label:'الريزن'},{id:'carbonate',label:'كربونات الكالسيوم'},{id:'oil',label:'الزيت'},{id:'additives',label:'باقي الإضافات'}] as const;
export type WeightGroup=string;
export type WeightBucket={id:string;label:string};
export const defaultWeightGroups=():WeightBucket[]=>weightGroups.map(g=>({...g}));
export function groupsError(groups:WeightBucket[]){
 if(!Array.isArray(groups)||!groups.length||groups.length>200)return 'أضف من مجموعة واحدة إلى 200 مجموعة.';
 if(groups.some(g=>!g||Object.keys(g).some(k=>!['id','label'].includes(k))||typeof g.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(g.id)||['__proto__','constructor','prototype'].includes(g.id)||typeof g.label!=='string'||!g.label.trim()||g.label!==g.label.trim()||g.label.length>80||/[\u0000-\u001f\u007f]/.test(g.label)))return 'راجع أسماء ومعرفات مجموعات الوزنات.';
 if(new Set(groups.map(g=>g.id)).size!==groups.length||new Set(groups.map(g=>g.label.normalize('NFC').toLocaleLowerCase())).size!==groups.length)return 'اسم المجموعة أو معرفها مكرر.';
 return '';
}
export type WeightMapping=Record<string,WeightGroup>;
export type QualityFormulaSummary={id:string;code:string;name:string;version:string;ready:boolean;status:string;factory:string;family:string;prepared:boolean};
export type GroupedWeights={weights:{group:WeightGroup;label:string;kilograms:number}[];total:number;factor:number;unit:'kg'|'PHR'};
export type GroupedFormula=GroupedWeights&{id:string;code:string;name:string;version:string;checkedAt:string};
export type FormulaPreview={source:Formulation;mapping:WeightMapping;groups:WeightBucket[];configRevision:number;enabled:boolean;setupNeeded:boolean};
export function formulaFactory(f:Pick<Formulation,'factory'>){return ['Fitting','PVC','PO'].includes(f.factory||'')?f.factory!:'Fitting'}
export function formulaFamily(f:Pick<Formulation,'family'>){return f.family?.trim()||'غير مصنف'}
export function scopedFormula(f:Pick<Formulation,'family'|'factory'|'source'|'status'>){return (!f.factory||['Fitting','PVC','PO'].includes(f.factory))&&f.status!=='مؤرشفة'}
export function proposedView(f:Formulation){
 if(formulaFactory(f)==='Fitting'&&formulaFamily(f).toUpperCase()==='PVC')return {mapping:proposeMapping(f),groups:defaultWeightGroups()};
 const count=Math.min(3,f.lines.length),groups=Array.from({length:count},(_,i)=>({id:'bag_'+(i+1),label:'كيس رقم '+(i+1)}));
 return {groups,mapping:Object.fromEntries(f.lines.map((line,i)=>[line.id,groups[i%Math.max(count,1)]?.id||'bag_1'])) as WeightMapping};
}
export function proposeMapping(f:Formulation):WeightMapping{
 return Object.fromEntries(f.lines.map(line=>{const code=line.code.trim().toUpperCase(),name=line.name.trim();let group:WeightGroup='additives';
  if(/^RPV\d+$/.test(code)||/\b(PVC\s+RESIN|RESIN\s+PVC)\b/i.test(name))group='resin';
  else if(code==='RFI100002'||/CaCO[₃3]|CALCIUM\s+CARBONATE|كربونات\s+الكالسيوم/i.test(name))group='carbonate';
  else if(['RST100002','RLU100001'].includes(code)||/TIN\s+STABILI[ZS]ER|SO[YA]+\s*OIL|زيت\s*(التين|تين|الصويا|صويا)/i.test(name))group='oil';
  return[line.id,group];}));
}
export function checkedFactor(value:unknown){if(typeof value!=='number'||!Number.isFinite(value)||value<=0||value>1000||Number(value.toFixed(6))!==value)throw new Error('أدخل معاملًا موجبًا حتى 1000 وبحد أقصى 6 خانات عشرية.');return value}
export function mappingError(f:Formulation,mapping:WeightMapping,groups:WeightBucket[]=defaultWeightGroups(),quantities=true){
 const groupError=groupsError(groups);if(groupError)return groupError;
 if(!scopedFormula(f))return 'الخلطة غير متاحة ضمن المصانع الحالية.';
 if(!Array.isArray(f.lines)||!f.lines.length||f.lines.length>200)return 'راجع مكونات الخلطة في R&D.';
 const ids=f.lines.map(l=>l.id);if(new Set(ids).size!==ids.length||ids.some(id=>!id||id==='__proto__'||id==='constructor'||id==='prototype'))return 'معرفات مكونات الخلطة غير صالحة.';
 if(!mapping||typeof mapping!=='object'||Array.isArray(mapping)||Object.keys(mapping).length!==ids.length||Object.keys(mapping).some(id=>!ids.includes(id))||ids.some(id=>!Object.prototype.hasOwnProperty.call(mapping,id)||!groups.some(g=>g.id===mapping[id])))return 'وزّع كل مكون على وزنة واحدة فقط، بدون مكونات ناقصة أو زائدة.';
 if(!quantities)return '';
 if(f.lines.some(l=>typeof l.quantity!=='number'||!Number.isFinite(l.quantity)||l.quantity<0||l.quantity>1e9||l.minimum!==undefined&&l.quantity<l.minimum||l.maximum!==undefined&&l.quantity>l.maximum))return 'كميات الخلطة غير مكتملة أو خارج النطاق. راجع R&D أولًا.';
 if(f.lines.reduce((sum,line)=>sum+(line.quantity||0),0)<=0)return 'إجمالي كمية المصدر يجب أن يكون أكبر من صفر.';
 if(f.unit!=='kg'&&f.unit!=='PHR')return 'وحدة الخلطة غير مدعومة.';
 return '';
}
export function groupedWeights(f:Formulation,mapping:WeightMapping,factor:number,groups:WeightBucket[]=defaultWeightGroups()):GroupedWeights{
 checkedFactor(factor);const error=mappingError(f,mapping,groups);if(error)throw new Error(error);
 const weights=groups.map(g=>({group:g.id,label:g.label,kilograms:f.lines.filter(l=>mapping[l.id]===g.id).reduce((sum,l)=>sum+l.quantity!,0)*factor}));
 const total=weights.reduce((sum,g)=>sum+g.kilograms,0);if(!Number.isFinite(total)||total>1e9)throw new Error('الوزن الناتج أكبر من الحد المسموح.');const sourceMapping=proposeMapping(f),resin=f.lines.filter(l=>sourceMapping[l.id]==='resin').reduce((sum,l)=>sum+l.quantity!,0);const unit=f.unit==='kg'||f.unit==='PHR'&&Math.abs(resin-100)<1e-8?'kg':'PHR';return{weights,total,factor,unit};
}
export function structureValue(f:Formulation){return JSON.stringify({factory:f.factory||'Fitting',family:f.family,unit:f.unit,lines:f.lines.map((l:FormulaLine)=>({id:l.id,code:l.code,name:l.name,materialId:l.materialId}))})}

export function sharedGroupLabels(configs:{groups?:WeightBucket[]}[]){
 const labels=new Map<string,string>();for(const config of configs)for(const group of config.groups||defaultWeightGroups()){if(typeof group?.label!=='string')continue;const label=group.label.trim();if(label&&label.length<=80)labels.set(label.normalize('NFC').toLocaleLowerCase(),label)}
 return [...labels.values()].sort((a,b)=>a.localeCompare(b,'ar'));
}
export function attachSharedGroup(groups:WeightBucket[],label:string,newId:string){
 const name=label.trim();const existing=groups.find(g=>g.label.trim().normalize('NFC').toLocaleLowerCase()===name.normalize('NFC').toLocaleLowerCase());
 if(existing)return{groups,id:existing.id};const next=[...groups,{id:newId,label:name}],error=groupsError(next);if(error)throw new Error(error);return{groups:next,id:newId};
}
