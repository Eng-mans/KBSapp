import {Material} from './materials-model';
export type FormulaLine={id:string;code:string;name:string;quantity:number|null;quantityText:string;materialId:string;candidateIds:string[];supplier:string;grade:string;scientificName:string;notes:string;minimum?:number;maximum?:number};
export type Formulation={id:string;code:string;name:string;family:string;unit:'kg'|'PHR';version:string;status:'مراجعة'|'مسودة'|'معتمدة'|'مؤرشفة';baselineApprovedV1?:boolean;factory?:'PVC'|'PO'|'Fitting';sourceDocumentId?:string;sourceSection?:number;sourceApproval?:string;source:'excel'|'pdf'|'manual'|'docx';sourceRef:string;sourcePage?:number;sourceRow?:number;date?:string;lines:FormulaLine[];notes:string;processing:string};
export function quantitiesReady(f:Formulation){return f.lines.length>0&&f.lines.every(l=>typeof l.quantity==='number'&&Number.isFinite(l.quantity)&&l.quantity>=0&&(l.minimum===undefined||l.quantity>=l.minimum)&&(l.maximum===undefined||l.quantity<=l.maximum))&&f.lines.reduce((n,l)=>n+(l.quantity||0),0)>0;}
export function batchQuantities(f:Formulation,weight:number){if(!quantitiesReady(f)||!Number.isFinite(weight)||weight<=0)return null;const total=f.lines.reduce((n,l)=>n+l.quantity!,0);return f.lines.map(l=>({id:l.id,percent:l.quantity!/total*100,kilograms:weight*l.quantity!/total}));}
export function validateFormula(f:Formulation,materials:Material[]){
 if(!f.code.trim()||!f.name.trim())return 'أدخل كود الخلطة واسمها.';
 if(!f.lines.length)return 'أضف خامة واحدة على الأقل.';
 for(const l of f.lines){if(l.quantity!==null&&(!Number.isFinite(l.quantity)||l.quantity<0))return 'الكميات يجب أن تكون أرقامًا موجبة أو صفر.';if(l.quantity!==null&&((l.minimum!==undefined&&l.quantity<l.minimum)||(l.maximum!==undefined&&l.quantity>l.maximum)))return 'الكمية خارج النطاق الوارد بالمصدر.';}

 return '';
}
export function blankLine():FormulaLine{return {id:'line-'+crypto.randomUUID(),code:'',name:'',quantity:null,quantityText:'',materialId:'',candidateIds:[],supplier:'',grade:'',scientificName:'',notes:''};}
export function blankFormula():Formulation{return {id:'formula-'+crypto.randomUUID(),code:'',name:'',family:'غير مصنف',unit:'kg',version:'V.1',status:'مسودة',source:'manual',sourceRef:'إدخال يدوي',lines:[blankLine()],notes:'',processing:''};}

// The recipe uses 100 kg of base resin; additives scale by the same multiplier.
export function multipliedQuantities(f:Formulation,factor:number){if(!quantitiesReady(f)||!Number.isFinite(factor)||factor<=0)return null;const total=f.lines.reduce((n,l)=>n+l.quantity!,0);const rows=f.lines.map(l=>({id:l.id,percent:l.quantity!/total*100,kilograms:l.quantity!*factor}));return rows.every(r=>Number.isFinite(r.kilograms))&&Number.isFinite(total*factor)?rows:null;}
