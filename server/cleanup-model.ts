export type StoredRecord={path:string;data:Record<string,any>;name?:string;updateTime?:string};
export const FILE_COLLECTIONS=['experimentFiles','sourceFileParts','productFiles','projectFiles'];
export const RECORD_COLLECTIONS=['materials','formulations','experiments','products','machines','projects','laborWorkers','laborTickets','sourceFiles','qualityReports','qualityFormulaViews','productionVideos'];
export function canonical(value:any):string{const clean=(v:any):any=>Array.isArray(v)?v.map(clean):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>[k,clean(v[k])])):v;return JSON.stringify(clean(value))}
export function cleanupCandidates(baseline:StoredRecord[],current:StoredRecord[],records:StoredRecord[]){
 const ids=new Set(baseline.map(r=>r.data.fileId).filter(id=>typeof id==='string')),used=new Set<string>();let inlinePhotos=0,inlineBytes=0;
 function walk(value:any){if(typeof value==='string'){if(ids.has(value))used.add(value);if(value.startsWith('data:image/')){inlinePhotos++;inlineBytes+=new TextEncoder().encode(value).length}return}if(Array.isArray(value))value.forEach(walk);else if(value&&typeof value==='object')Object.values(value).forEach(walk)}
 records.forEach(record=>walk(record.data));
 const groups=new Map<string,StoredRecord[]>();for(const r of baseline){const group=r.path.split('/')[2]+':'+r.data.fileId;groups.set(group,[...(groups.get(group)||[]),r])}
 const eligible:StoredRecord[]=[],protectedIds=new Set<string>(),changedIds=new Set<string>();
 for(const old of groups.values()){
  const first=old[0],fileId=first.data.fileId,col=first.path.split('/')[2];
  if(!fileId||typeof fileId!=='string'||old.some(r=>!FILE_COLLECTIONS.includes(col)||r.path.split('/').length!==4||typeof r.data.data!=='string'||!Number.isInteger(r.data.index))){changedIds.add(String(fileId));continue}
  const live=current.filter(r=>r.path.split('/')[2]===col&&r.data.fileId===fileId);if(!live.length)continue;
  if(used.has(fileId)){protectedIds.add(fileId);continue}
  if(live.length!==old.length||live.some(r=>!old.some(b=>b.path===r.path&&canonical(b.data)===canonical(r.data)))){changedIds.add(fileId);continue}
  eligible.push(...live);
 }
 const bytes=eligible.reduce((sum,r)=>sum+new TextEncoder().encode(canonical(r.data)).length,0);
 return {eligible,files:new Set(eligible.map(r=>r.data.fileId)).size,bytes,protectedFiles:protectedIds.size,changedFiles:changedIds.size,inlinePhotos,inlineBytes};
}
