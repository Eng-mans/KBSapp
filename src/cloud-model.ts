import {Material} from './materials-model';
function stable(value:unknown):unknown{if(Array.isArray(value))return value.map(stable);if(value&&typeof value==='object'){return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,stable(v)]));}return value;}
const fingerprint=(value:unknown)=>JSON.stringify(stable(value));
export function changedMaterials<T extends {id:string}>(before:T[],after:T[]){const old=new Map(before.map(r=>[r.id,fingerprint(r)]));const ids=new Set<string>();for(const r of after){if(!r.id||r.id.includes('/')||r.id==='_state'||ids.has(r.id))throw new Error('معرّف سجل غير صالح أو مكرر.');ids.add(r.id)}return after.filter(r=>old.get(r.id)!==fingerprint(r));}
export function checkRevision(actual:number,expected:number){if(actual!==expected)throw new Error('البيانات اتغيّرت من جهاز آخر. راجع التحديثات وأعد المحاولة.');}
