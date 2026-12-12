export type Change={path:string;before:Record<string,any>|null;after:Record<string,any>|null;timestamps?:string[]};
export type PendingJob={id:string;actor:string;owner:string;collection:string;created:number;changes:Change[];error?:string;errorCode?:string;retryAt?:number;state?:boolean};
export function equivalent(a:unknown,b:unknown):boolean {
 function clean(v:any):any {if(v?.toJSON)v=v.toJSON();if(Array.isArray(v))return v.map(clean);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).filter(k=>!['updatedAt','cloudUpdatedAt','time'].includes(k)&&v[k]!==undefined).sort().map(k=>[k,clean(v[k])]));return v;}
 return JSON.stringify(clean(a))===JSON.stringify(clean(b));
}
export function overlay<T extends {id:string}>(rows:T[],jobs:PendingJob[],owner:string,name:string){const m=new Map(rows.map(r=>[r.id,r]));for(const j of jobs.filter(j=>j.owner===owner&&j.collection===name))for(const c of j.changes){const parts=c.path.split('/');if(parts.length!==4)continue;const id=parts[3];if(c.after)m.set(id,c.after as T);else m.delete(id)}return [...m.values()]}
