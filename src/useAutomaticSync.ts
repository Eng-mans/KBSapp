import {useEffect} from 'react';
import {collection,doc,query,where,type QuerySnapshot,type DocumentData} from 'firebase/firestore';
import {auth,db} from './firebase';
import {collectionPermission} from './access-model';
import {cloudKey,subscribeCloudCollection} from './cloud-subscriptions';
import {encryptedQuery,encryptedDocument,persistEncryptedDocument} from './encrypted-cloud-cache';
import {nativeOfflineRequired,requireNativeLease} from './native-offline-lease';
import {useWorkspaceAccess} from './workspace-access';
import {flushOffline,resumeAuthorizedJobs,offlineState} from './offline-sync';
import {flushMediaUploads,readManagedMedia,legacyDriveURL} from './media-client';
import {flushOperatingCopies} from './operating-drive';
import {readAttachment} from './experiment-files';
import {readTransferredPhoto} from './transferred-photos';
import {mediaReference} from './media-model';
import {photoReference} from './photo-reference';
import {localGet,localPut} from './offline-store';
import {laborAccess} from './labor-model';
import {startAutomaticSync} from './automatic-sync';
export function useAutomaticSync(report:(message:string)=>void){
 const ws=useWorkspaceAccess();
 useEffect(()=>{
  if(!ws.user||!ws.access.canRead)return;
  const uid=ws.user.uid,owner=ws.access.owner,stops:(()=>void)[]=[];let stopped=false,downloadsBusy=false,lastAccessResume=-Infinity;
  const files=new Map<string,{read:()=>Promise<unknown>;retryAt:number;done:boolean}>();
  const current=()=>!stopped&&auth.currentUser?.uid===uid;
  const add=(key:string,read:()=>Promise<unknown>)=>{if(!files.has(key))files.set(key,{read,retryAt:0,done:false});};
  const visit=(v:any)=>{if(!v||typeof v!=='object')return;
   if(typeof v.src==='string'&&mediaReference(v.src))add(v.src,()=>readManagedMedia(v.src));
   else if(typeof v.src==='string'&&photoReference(v.src))add(v.src,()=>readTransferredPhoto(v.src));
   if(typeof v.url==='string'&&(mediaReference(v.url)||legacyDriveURL(v.url))&&v.name)add(v.url+':'+(v.sha256||''),()=>readAttachment(v,owner));
   if(v.id&&v.parts&&v.mime&&!v.url)add((v.scope||'experiments')+':'+v.id+':'+(v.sha256||''),()=>readAttachment(v,owner));
   for(const child of Object.values(v))if(typeof child==='object')visit(child);
  };
  const snapshot=(s:QuerySnapshot<DocumentData>)=>{if(!current()||s.metadata.hasPendingWrites)return;for(const d of s.docs)visit(d.data());};
  const error=(e:unknown)=>{if(current())report(e instanceof Error?e.message:'تعذر تنزيل بعض البيانات؛ ستعاد المحاولة تلقائيًا.');};
  async function downloads(){if(!nativeOfflineRequired()||downloadsBusy||!current()||!navigator.onLine)return;downloadsBusy=true;try{let count=0;for(const item of files.values()){if(!current()||!navigator.onLine||++count>20)break;if(item.done||item.retryAt>Date.now()){count--;continue;}await requireNativeLease(uid);try{await item.read();if(current())item.done=true;}catch(e){item.retryAt=Date.now()+5*60*1000;error(e);}}}finally{downloadsBusy=false;}}
  if(nativeOfflineRequired()){
   let sourceIds=new Set<string>();
   for(const name of ['materials','formulations','experiments','products','machines','projects','sourceFiles','qualityReports','productionVideos'])if(ws.canView(collectionPermission(name)))stops.push(subscribeCloudCollection(cloudKey(uid,owner,name),owner,name,{next:s=>{snapshot(s);if(current()&&!s.metadata.hasPendingWrites&&['materials','formulations'].includes(name)){const marker=s.docs.find(d=>d.id==='_state');if(marker)void localPut('native-source-revision:'+owner+':'+name,Number(marker.data().revision)||0).catch(error);void localPut('native-quality:'+owner+':'+name+':all',s.docs.filter(d=>d.id!=='_state').map(d=>({...d.data(),id:d.id}))).catch(error);}if(name==='sourceFiles'&&current()&&!s.metadata.fromCache&&!s.metadata.hasPendingWrites){const nextIds=new Set(s.docs.map(d=>d.id));for(const id of sourceIds)if(!nextIds.has(id))void persistEncryptedDocument(uid+':'+owner+':sourceFiles:'+id,false,null).catch(error);for(const d of s.docs)void persistEncryptedDocument(uid+':'+owner+':sourceFiles:'+d.id,true,d.data()).catch(error);sourceIds=nextIds;}else if(name==='sourceFiles'&&s.metadata.fromCache)sourceIds=new Set(s.docs.map(d=>d.id));},error}));
   // Listen to revisions and changed documents, rather than re-reading entire catalogues on a timer.
   for(const [source,projection,permission] of [['materials','nativeQualityMaterials','quality.materials'],['formulations','nativeQualityFormulas','quality.formulas']])if(ws.canView(permission)){
    let revision:number|undefined,stopProjection=()=>{};
    const stopState=encryptedDocument(uid+':'+owner+':quality-state:'+source,doc(db,'users',owner,source,'_state'),state=>{
     if(!current()||state.metadata.hasPendingWrites||!state.exists())return;const next=Number(state.data()?.revision)||0;if(next===revision)return;revision=next;stopProjection();
     void localPut('native-source-revision:'+owner+':'+source,next).catch(error);
     const ref=collection(db,'users',owner,projection),q=projection==='nativeQualityFormulas'?query(ref,where('sourceRevision','==',next),where('enabled','==',true)):query(ref,where('sourceRevision','==',next));
     stopProjection=encryptedQuery(uid+':'+owner+':'+projection+':'+next,q,items=>{if(!current()||items.metadata.hasPendingWrites)return;snapshot(items);void localPut('native-quality:'+owner+':'+projection+':'+next,items.docs.map(d=>({...d.data(),id:d.id}))).catch(error);},error);
    },error);stops.push(()=>{stopState();stopProjection();});
   }
   if(ws.canView('materials')||ws.canView('quality.materials'))for(const source of ['nativeQCP',...(ws.canView('materials')?['directQcp']:[])])stops.push(encryptedQuery(uid+':'+owner+':'+source,collection(db,'users',owner,source),items=>{if(!current()||items.metadata.hasPendingWrites)return;snapshot(items);for(const d of items.docs)void (async()=>{const key='native-qcp:'+owner+':'+d.id;if(source==='directQcp'){const cached=await localGet<any>(key);if(cached&&cached.revision>=d.data().revision)return;}if(current())await localPut(key,d.data());})().catch(error);},error));
   if(ws.canView('experiments'))stops.push(encryptedQuery(uid+':'+owner+':nativeOperating',collection(db,'users',owner,'nativeOperating'),items=>{if(!current()||items.metadata.hasPendingWrites)return;snapshot(items);for(const d of items.docs){void localPut('native-operating:'+owner+':'+d.id,d.data()).catch(error);void localPut('operating-last:'+uid+':'+owner+':'+d.id,d.data()).catch(error);}},error));
   if(ws.canEdit('quality.formulas'))stops.push(encryptedQuery(uid+':'+owner+':qualityFormulaViews',collection(db,'users',owner,'qualityFormulaViews'),items=>{if(!current()||items.metadata.hasPendingWrites)return;void localPut('native-quality:'+owner+':qualityFormulaViews:all',items.docs.map(d=>({...d.data(),id:d.id}))).catch(error);},error));
   const labor=laborAccess(ws.isOwner,ws.member);if(labor.read&&labor.departments.length)for(const name of ['laborWorkers','laborTickets']){const ref=collection(db,'users',owner,name);stops.push(encryptedQuery(uid+':'+owner+':'+name+':'+labor.departments.join('|'),ws.access.admin?ref:query(ref,where(name==='laborWorkers'?'departments':'department',name==='laborWorkers'?'array-contains-any':'in',labor.departments)),snapshot,error));}
  }
  const run=async()=>{
   if(!current()||!navigator.onLine)return;await requireNativeLease(uid);
   if(!offlineState().loading&&Date.now()-lastAccessResume>=5*60*1000){await resumeAuthorizedJobs();lastAccessResume=Date.now();}
   // File retries must run even when there are no pending record edits.
   try{await flushMediaUploads();}catch(e){error(e);}
   if(!current())return;await flushOffline();if(!current())return;await flushOperatingCopies();
   void downloads().catch(error);
  };
  const accessVerified=()=>{lastAccessResume=-Infinity;};window.addEventListener('kbs-lease-verified',accessVerified);
  stops.push(startAutomaticSync({run,online:()=>current()&&navigator.onLine,events:window,visibility:document,visible:()=>document.visibilityState==='visible',error}));
  return()=>{stopped=true;window.removeEventListener('kbs-lease-verified',accessVerified);for(const stop of stops)stop();};
 },[ws.user?.uid,ws.access.owner,ws.access.canRead,ws.accessRevision]);
}
