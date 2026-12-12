import type {Stage,Experiment} from './experiments-model';
import type {Product} from './products-model';
export type Machine={id:string;code:string;name:string;number?:string;type:Stage;brand:string;plant:string;active:boolean};
export function machineOptions(rows:Machine[],stage:Stage){return rows.filter(m=>m.active&&m.type===stage).map(m=>({id:m.id,code:m.code,label:[m.number?'رقم '+m.number:'',m.code,m.name,m.plant].filter(Boolean).join(' · ')}));}
export function standardGrams(p:Pick<Product,'standardWeight'|'weightUnit'>|undefined){if(!p||p.standardWeight===null||!Number.isFinite(p.standardWeight)||p.standardWeight<=0||p.weightUnit==='unknown')return '';return String(Number((p.standardWeight*(p.weightUnit==='kg'?1000:1)).toFixed(6)));}
export function withProductWeight(e:Experiment,products:Product[]){const p=e.productSnapshot||products.find(p=>p.id===e.productId);if(!p)return e;return {...e,operating:{...e.operating,'injection-pieceWeight':{...e.operating['injection-pieceWeight'],before:standardGrams(p)}}};}
