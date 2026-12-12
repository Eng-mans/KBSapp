import exclusions from './excluded-materials.json';
export const fields=['code','name','company','grade','origin','application','notes','change','tds1','tds2','sds1','sds2'] as const;
export type Field=typeof fields[number];
export type MaterialPhoto={drive?:{id:string;url:string;sha256:string;size:number;mime:string;verifiedAt:string};id:string;src:string;label:string;source?:string;reviewId?:string;reviewIds?:string[]};
export type Material={qualityAliases?:string[];qualityFactories?:string[];qualityCategory?:string;excluded?:boolean;exclusionReason?:string;approvalStatus?:'معتمدة'|'مراجعة'|'غير معتمدة';photos?:MaterialPhoto[];id:string;category:string;sourceRow?:number;links:Record<string,string>} & Record<Field,string>;
const normalized=(v:string)=>v.trim().replace(/\s+/g,' ').toLocaleLowerCase();
const exclusionKey=(r:{code:string;company:string;grade:string})=>[r.code,r.company,r.grade].map(normalized).join('\u001f');
const excludedSource=new Map(exclusions.map(r=>[exclusionKey(r),r]));
export const isMaterialExcluded=(r:Material)=>r.excluded??excludedSource.has(exclusionKey(r));
export const materialExclusionReason=(r:Material)=>r.exclusionReason??excludedSource.get(exclusionKey(r))?.reason??'';
export const withMaterialExclusion=(r:Material):Material=>r.excluded===undefined&&excludedSource.has(exclusionKey(r))?{...r,excluded:true,exclusionReason:materialExclusionReason(r),approvalStatus:'غير معتمدة'}:r;
export const keyOf=(r:Material)=>[r.code,r.company,r.grade].map(v=>v.trim().toLocaleLowerCase()).join('\u001f');
export const sourceValue=(r:Material)=>JSON.stringify([r.category,...fields.map(f=>r[f]),Object.entries(r.links).sort(([a],[b])=>a.localeCompare(b))]);
export function planImport(existing:Material[],incoming:Material[]){
 const counts=new Map<string,number>();incoming.forEach(r=>counts.set(keyOf(r),(counts.get(keyOf(r))||0)+1));
 const old=new Map<string,Material[]>();existing.forEach(r=>old.set(keyOf(r),[...(old.get(keyOf(r))||[]),r]));
 const additions:Material[]=[],updates:{before:Material;after:Material}[]=[],conflicts:Material[]=[];let unchanged=0;
 for(let r of incoming){
  if(!r.code||!r.name){conflicts.push(r);continue}
  const matches=old.get(keyOf(r))||[];
  if((counts.get(keyOf(r))||0)>1||matches.length>1){conflicts.push(r);continue}
  if(matches.length===1){r={...r,excluded:matches[0].excluded,exclusionReason:matches[0].exclusionReason,approvalStatus:matches[0].approvalStatus,qualityAliases:matches[0].qualityAliases,qualityFactories:matches[0].qualityFactories,qualityCategory:matches[0].qualityCategory,photos:matches[0].photos,links:{...matches[0].links,...r.links}};if(/^#(VALUE!|REF!|N\/A|DIV\/0!|NAME\?|NUM!|NULL!)/.test(r.origin)&&matches[0].origin&&!matches[0].origin.startsWith('#'))r.origin=matches[0].origin;for(const f of ['tds1','tds2','sds1','sds2'] as Field[])if(!r[f])r[f]=matches[0][f];}
  if(!matches.length)additions.push(r);
  else if(sourceValue(matches[0])===sourceValue(r))unchanged++;
  else updates.push({before:matches[0],after:{...r,id:matches[0].id}});
 }
 const updateMap=new Map(updates.map(u=>[u.before.id,u.after]));
 const result=[...existing.map(r=>updateMap.get(r.id)||r),...additions];
 return{additions,updates,conflicts,unchanged,result};
}
