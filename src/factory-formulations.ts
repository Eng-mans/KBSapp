import {Formulation} from './formulations-model';
export const factories=['Fitting','PVC','PO'] as const;
export type Factory=typeof factories[number];
export function formulaFactory(f:Pick<Formulation,'factory'>):Factory{return factories.includes(f.factory as Factory)?f.factory as Factory:'Fitting'}
export type FactoryDocument={id:string;name:string;mime:string;size:number;sha256:string;data:string};
export type FactoryPacket={format:'KBS_FACTORY_FORMULATIONS';version:1;formulations:Formulation[];documents:FactoryDocument[]};
export function parseFactoryPacket(text:string):FactoryPacket{
 const p=JSON.parse(text) as FactoryPacket;
 if(p?.format!=='KBS_FACTORY_FORMULATIONS'||p.version!==1||!Array.isArray(p.formulations)||!p.formulations.length||p.formulations.length>400||!Array.isArray(p.documents)||p.documents.length!==2)throw Error('اختر ملف خلطات المصانع المجهّز لـKBS.');
 const ids=new Set<string>();
 for(const f of p.formulations){if(!f||!/^factory-(pvc|po)-[a-z0-9_-]+$/.test(f.id)||ids.has(f.id)||!['PVC','PO'].includes(f.factory||'')||f.source!=='docx'||f.status!=='مراجعة'||typeof f.code!=='string'||!f.code||typeof f.name!=='string'||!f.name||typeof f.family!=='string'||!['kg','PHR'].includes(f.unit)||!Array.isArray(f.lines)||!f.lines.length||f.lines.length>100||f.sourceDocumentId!=='factory-'+f.factory!.toLowerCase()||typeof f.notes!=='string'||typeof f.processing!=='string')throw Error('بيانات الخلطات غير صالحة.');ids.add(f.id);const lineIds=new Set();for(const l of f.lines){if(!l||typeof l.id!=='string'||lineIds.has(l.id)||typeof l.code!=='string'||typeof l.name!=='string'||typeof l.quantityText!=='string'||l.materialId!==''||l.quantity!==null&&(!Number.isFinite(l.quantity)||l.quantity<0)||l.minimum!==undefined&&!Number.isFinite(l.minimum)||l.maximum!==undefined&&!Number.isFinite(l.maximum))throw Error('راجع بيانات مكونات الخلطة.');lineIds.add(l.id)}}
 if(new Set(p.documents.map(d=>d.id)).size!==2)throw Error('مستند المصدر مكرر.');
 for(const d of p.documents)if(!['factory-pvc','factory-po'].includes(d.id)||typeof d.name!=='string'||!d.name.endsWith('.docx')||typeof d.data!=='string'||d.data.length>4e6||!Number.isInteger(d.size)||d.size<=0||!/^([a-f0-9]{64})$/.test(d.sha256))throw Error('مستند المصدر غير صالح.');
 return p;
}
export function mergeFactoryFormulas(existing:Formulation[],incoming:Formulation[]){const ids=new Set(existing.map(f=>f.id));return [...existing,...incoming.filter(f=>!ids.has(f.id))]}
