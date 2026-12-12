import {canonical,type StoredRecord} from './cleanup-model';
function experimentNumber(value:string){const latin=value.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c<='٩'?1632:1776)));const match=latin.trim().match(/^(\d+(?:-\d{1,3})?)(?:\s*\/\s*\d{4})?$/);return match?match[1].split('-').map(n=>String(Number(n))).join('-'):''}
export const FINALIZATION_JOB='retire-drive-tools-2026-11-04-v1';
export type VerifiedReport={id:string;name:string;kind:string;number:string;year:string;primary:boolean};
export type RecoveryArchive={id:string;collection:string;sha256:string};
export function finalizeReferences(records:StoredRecord[],baseline:StoredRecord[],reports:VerifiedReport[],archives:RecoveryArchive[]){
 const patches=new Map<string,Record<string,unknown>>(),references:StoredRecord[]=[];let updatedLinks=0,archivedHistories=0;
 for(const record of records){
  if(record.path.split('/')[2]!=='experiments'){references.push(record);continue}
  const source=record.data,data={...source},attachments={...(source.attachments||{})},additional=(source.driveAdditionalAttachments||[]).map((a:any)=>({...a}));
  const matching=reports.filter(r=>experimentNumber(String(source.number||''))===r.number&&(!r.year||!source.date||source.date.slice(0,4)===r.year));
  const known=new Map(matching.map(r=>[r.id,r]));
  function correct(a:any){const found=a&&known.get(a.id);if(!found)return a;const url='https://drive.google.com/file/d/'+encodeURIComponent(found.id)+'/view';if(a.url===url)return a;updatedLinks++;return {...a,url}}
  for(const kind of Object.keys(attachments))attachments[kind]=correct(attachments[kind]);
  for(let i=0;i<additional.length;i++)additional[i]=correct(additional[i]);
  const history=(source.driveAttachmentHistory||[]).map((event:any)=>{
   const previous=event?.previous,id=previous?.id;
   if(!id||!known.has(event.next?.id)||attachments[event.kind]?.id!==event.next.id)return event;
   const parts=baseline.filter(p=>p.data.fileId===id),archive=parts.length?archives.find(a=>a.collection===parts[0].path.split('/')[2]):undefined;
   if(!archive)return event;
   const recovery={job:FINALIZATION_JOB,archiveId:archive.id,archiveUrl:'https://drive.google.com/file/d/'+encodeURIComponent(archive.id)+'/view',format:'kbs-firestore-copy-page',archiveSHA256:archive.sha256,collection:archive.collection,fileId:id,parts:parts.map(p=>p.path).sort()};
   if(canonical(previous.recovery)===canonical(recovery))return event;
   archivedHistories++;return {...event,previous:{...previous,recovery}};
  });
  const patch:Record<string,unknown>={};
  if(canonical(attachments)!==canonical(source.attachments||{}))patch.attachments=attachments;
  if(canonical(additional)!==canonical(source.driveAdditionalAttachments||[]))patch.driveAdditionalAttachments=additional;
  if(canonical(history)!==canonical(source.driveAttachmentHistory||[]))patch.driveAttachmentHistory=history;
  if(Object.keys(patch).length)patches.set(record.path,patch);
  Object.assign(data,patch);
  // Only historical copies whose recovery archive was verified in THIS run can
  // stop pinning obsolete binary chunks. Active references and unrelated history stay protected.
  const referenceHistory=history.map((event:any)=>{
   const recovery=event?.previous?.recovery;
   const archive=recovery&&archives.find(a=>a.id===recovery.archiveId&&a.sha256===recovery.archiveSHA256);
   if(archive&&recovery.job===FINALIZATION_JOB&&known.has(event.next?.id)&&attachments[event.kind]?.id===event.next.id&&baseline.some(p=>p.data.fileId===recovery.fileId&&p.path.split('/')[2]===archive.collection))return {...event,previous:null};
   return event;
  });
  references.push({...record,data:{...data,driveAttachmentHistory:referenceHistory}});
 }
 return {patches,references,updatedLinks,archivedHistories};
}
