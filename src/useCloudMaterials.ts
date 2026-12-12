import {prepareRecordMedia} from './media-client';
import {collectionPermission} from './access-model';
import {queueJob,pendingFor,overlay,flushOffline,offlineState} from './offline-sync';
import {cloudKey,cachedCloudSnapshot,subscribeCloudCollection} from './cloud-subscriptions';
import {useWorkspaceAccess} from './workspace-access';
import {useEffect,useRef,useState} from 'react';
import {signInWithEmailAndPassword,signOut,User} from 'firebase/auth';
import {collection,doc,onSnapshot,runTransaction,serverTimestamp,getDocsFromServer,QuerySnapshot,DocumentData} from 'firebase/firestore';
import {auth,db} from './firebase';
import {Material} from './materials-model';
import {changedMaterials,checkRevision} from './cloud-model';
export function cloudError(e:unknown){if((e as {name?:string})?.name==='QuotaExceededError')return 'مساحة التخزين المحلية على الجهاز لا تكفي لحفظ التعديل. التعديل ما زال مفتوحًا؛ وفّر مساحة ثم أعد الحفظ.';const code=(e as {code?:string}).code;const messages:Record<string,string>={'auth/operation-not-allowed':'فعّل Email/Password من Authentication في Firebase.','auth/configuration-not-found':'Authentication لم يُفعّل بعد في Firebase.','auth/email-already-in-use':'البريد مسجل بالفعل. اختر حسابًا موجودًا أو استخدم بريدًا آخر.','auth/weak-password':'كلمة المرور ضعيفة؛ استخدم 8 أحرف على الأقل.','auth/unauthorized-domain':'نطاق الموقع غير مضاف في Authentication ← Settings ← Authorized domains.','auth/popup-blocked':'المتصفح منع نافذة Google. اسمح بالنوافذ المنبثقة ثم أعد المحاولة.','auth/popup-closed-by-user':'أُغلقت نافذة الدخول قبل إتمامه.','auth/invalid-credential':'راجع البريد وكلمة المرور.','auth/user-not-found':'راجع البريد وكلمة المرور.','auth/wrong-password':'راجع البريد وكلمة المرور.','auth/too-many-requests':'محاولات كثيرة. انتظر قليلًا ثم جرّب.','auth/network-request-failed':'تعذر الاتصال. راجع الإنترنت.','permission-denied':'الوصول مرفوض. راجع قواعد Firestore المنشورة.','resource-exhausted':'تم بلوغ حد استخدام Firebase. راجع Usage في Firebase قبل إعادة المحاولة.','unavailable':'تعذر الاتصال بقاعدة البيانات. راجع إنشاء Firestore والإنترنت.'};return code&&messages[code]?messages[code]:e instanceof Error?e.message:'تعذر إتمام العملية.';}
export function useCloudMaterials<T extends {id:string;sourceRow?:number}=Material>(onRows:(rows:T[])=>void,localRows:React.MutableRefObject<T[]>,collectionName:'materials'|'formulations'|'experiments'|'products'|'machines'|'projects'|'qualityReports'|'productionVideos'='materials'){
 const [listenerEpoch,setListenerEpoch]=useState(0);
 const [user,setUser]=useState<User|null>(null),[status,setStatus]=useState('local'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const workspace=useWorkspaceAccess();const access={...workspace.access,admin:workspace.canEdit(collectionPermission(collectionName)),canRead:workspace.canView(collectionPermission(collectionName))};
 const revision=useRef(0),remote=useRef<T[]>([]),identity=useRef('');const importLock=useRef(false);const onRowsRef=useRef(onRows);onRowsRef.current=onRows;
 useEffect(()=>{const u=workspace.user;identity.current=u?.uid||'';setUser(u);remote.current=[];revision.current=0;setError('');const cached=u&&workspace.loaded&&access.canRead?cachedCloudSnapshot(cloudKey(u.uid,workspace.access.owner,collectionName)):undefined;if(cached)applySnapshot(cached,u!.uid);else{onRowsRef.current([]);setStatus(u?'connecting':'local');}if(!u||!workspace.loaded)return;if(!access.canRead){setStatus('error');setError(workspace.error||(!u.emailVerified?'فعّل بريدك الإلكتروني أولًا.':'هذا الحساب لا يملك صلاحية عرض هذا القسم.'));}},[workspace.user?.uid,workspace.loaded,workspace.access.owner,workspace.access.admin,workspace.access.sections.join('|'),workspace.error,workspace.accessRevision]);
 useEffect(()=>{
  if(!user||!access.canRead)return;const uid=user.uid;
  return subscribeCloudCollection(cloudKey(uid,access.owner,collectionName),access.owner,collectionName,{next:snap=>applySnapshot(snap,uid),error:e=>{if(identity.current===uid){setError(cloudError(e));setStatus('error')}}});
 },[user?.uid,access.owner,access.canRead,collectionName,listenerEpoch,workspace.accessRevision]);
 useEffect(()=>{const refresh=()=>{if(!user)return;const snap=cachedCloudSnapshot(cloudKey(user.uid,access.owner,collectionName));if(snap)applySnapshot(snap,user.uid)};window.addEventListener('kbs-offline-change',refresh);return()=>window.removeEventListener('kbs-offline-change',refresh)},[user?.uid,access.owner,collectionName]);
 function applySnapshot(snap:QuerySnapshot<DocumentData>,uid:string){
  if(identity.current!==uid||snap.metadata.hasPendingWrites)return false;
  if(snap.metadata.fromCache&&!snap.docs.some(d=>d.id==='_state')&&!pendingFor(access.owner,collectionName).length){setStatus('connecting');return false;}
  const marker=snap.docs.find(d=>d.id==='_state');
  if(!marker&&pendingFor(access.owner,collectionName).length){remote.current=overlay([] as T[],pendingFor(access.owner,collectionName),access.owner,collectionName);onRowsRef.current(remote.current);setStatus('synced');return true;}
  if(!marker){setStatus(snap.empty?'empty':'error');if(!snap.empty)setError('توجد بيانات سحابية بدون سجل مزامنة.');return false;}
  const version=Number(marker.data().revision)||0;
  
  const rows=snap.docs.filter(d=>d.id!=='_state').map(d=>({...d.data(),id:d.id}) as T).sort((a,b)=>(a.sourceRow||9999)-(b.sourceRow||9999)||a.id.localeCompare(b.id));
  const visible=overlay(rows,pendingFor(access.owner,collectionName),access.owner,collectionName);remote.current=visible;revision.current=version;onRowsRef.current(visible);setStatus('synced');setError('');return true;
 }
 async function sync(){
  if(!user||busy||!access.canRead)return false;await flushOffline();
  if(!navigator.onLine){setError('لا يوجد اتصال بالإنترنت. حاول مرة أخرى عند الاتصال.');return false;}
  const uid=user.uid;setBusy(true);setError('');
  try{const snap=await getDocsFromServer(collection(db,'users',access.owner,collectionName));const result=applySnapshot(snap,uid);if(identity.current===uid)setListenerEpoch(n=>n+1);return result}
  catch(e){if(identity.current===uid){setError(cloudError(e));setStatus('error')}return false}
  finally{setBusy(false)}
 }
 async function removeMany(ids:string[],expectedVersion:number){
  if(!user||busy||!access.admin||status!=='synced')return false;
  const unique=[...new Set(ids)];if(!unique.length||unique.length>100||unique.some(id=>!remote.current.some(r=>r.id===id)))return false;
  setBusy(true);try{checkRevision(revision.current,expectedVersion);const changes=unique.map(id=>({path:['users',access.owner,collectionName,id].join('/'),before:JSON.parse(JSON.stringify(remote.current.find(r=>r.id===id))),after:null}));await queueJob({owner:access.owner,collection:collectionName,state:true,changes});remote.current=remote.current.filter(r=>!unique.includes(r.id));onRowsRef.current(remote.current);setError('');return true}catch(e){setError(cloudError(e));return false}finally{setBusy(false)}
 }
 async function remove(id:string,expectedVersion:number){return removeMany([id],expectedVersion)}
 async function login(email:string,password:string){setBusy(true);setError('');try{await signInWithEmailAndPassword(auth,email.trim(),password)}catch(e){setError(cloudError(e))}finally{setBusy(false)}}
 async function logout(){if(busy)return;try{await signOut(auth)}catch(e){setError(cloudError(e))}}
 async function write(next:T[],migrate=false,expectedVersion=revision.current){
  if(!user||busy||importLock.current||!access.admin){setError('لا تملك صلاحية التعديل في هذا القسم.');return false;}
  if(migrate?status!=='empty':status!=='synced'){setError('انتظر اكتمال تحميل البيانات قبل الحفظ.');return false}
  setBusy(true);setError('');try{checkRevision(revision.current,expectedVersion);next=await Promise.all(next.map(r=>prepareRecordMedia(r,access.owner,collectionName)));const changed=changedMaterials(migrate?[]:remote.current,next);if(changed.length>100)throw new Error('للاستيراد الكبير استخدم الاستيراد أثناء الاتصال.');if(changed.some(r=>new TextEncoder().encode(JSON.stringify(r)).length>950000))throw new Error('حجم السجل كبير جدًا.');
  const changes=changed.map(row=>({path:['users',access.owner,collectionName,row.id].join('/'),before:JSON.parse(JSON.stringify(remote.current.find(r=>r.id===row.id)||null)),after:JSON.parse(JSON.stringify({...row,cloudUpdatedAt:new Date().toISOString()}))}));
  if(changes.length||migrate)await queueJob({owner:access.owner,collection:collectionName,state:true,changes});
  remote.current=next;onRowsRef.current(next);setStatus('synced');return true;
  }catch(e){setError(cloudError(e));return false}finally{setBusy(false)}
 }
 async function importRecords(incoming:T[],merge:(existing:T[],incoming:T[])=>T[],progress:(done:number,total:number)=>void,cancelled:()=>boolean){
  if(!user||!access.admin||busy||importLock.current)throw new Error('انتظر انتهاء الحفظ الحالي؛ تحقق من صلاحية التعديل في هذا القسم.');
  const session=user.uid,owner=access.owner;importLock.current=true;setBusy(true);setError('');
  try{
   if(!navigator.onLine)throw new Error('الاستيراد يحتاج اتصالًا بالإنترنت.');if(offlineState().jobs.length)throw new Error('انتظر مزامنة التغييرات المعلقة قبل الاستيراد.');
   const fresh=await getDocsFromServer(collection(db,'users',owner,collectionName));
   if(!applySnapshot(fresh,session)&&!fresh.empty)throw new Error('تعذر تحميل أحدث البيانات قبل الاستيراد.');
   let expected=revision.current,confirmed=remote.current;
   incoming=await Promise.all(incoming.map(r=>prepareRecordMedia(r,owner,collectionName)));const merged=merge(confirmed,incoming);
   const savedAt=new Date().toISOString();const changes=changedMaterials(confirmed,merged).map(row=>({...row,cloudUpdatedAt:savedAt}));
   if(changes.some(r=>new TextEncoder().encode(JSON.stringify(r)).length>950000))throw new Error('أحد السجلات أكبر من الحد المسموح.');
   let done=incoming.length-changes.length;progress(done,incoming.length);
   for(let offset=0;offset<changes.length;offset+=400){
    if(cancelled()||identity.current!==session||auth.currentUser?.uid!==session)throw new Error('توقف الاستيراد لتغير الجلسة. السجلات المكتملة محفوظة.');
    const patch=changes.slice(offset,offset+400);
    await runTransaction(db,async tx=>{
     const state=doc(db,'users',owner,collectionName,'_state'),old=await tx.get(state);
     if(!old.exists()&&expected!==0)throw new Error('القسم غير جاهز للحفظ.');
     checkRevision(old.exists()?Number(old.data().revision)||0:0,expected);
     for(const row of patch)tx.set(doc(db,'users',owner,collectionName,row.id),JSON.parse(JSON.stringify(row)));
     tx.set(state,{revision:expected+1,updatedAt:serverTimestamp(),schemaVersion:1},{merge:true});
    });
    expected++;const patchMap=new Map(patch.map(r=>[r.id,r]));confirmed=[...confirmed.filter(r=>!patchMap.has(r.id)),...patch];
    if(identity.current===session&&revision.current<=expected){remote.current=confirmed;revision.current=expected;onRowsRef.current(confirmed);setStatus('synced');}
    done+=patch.length;progress(done,incoming.length);
   }
   return incoming.length;
  }catch(e){const message=cloudError(e);setError(message);throw new Error(message);}
  finally{importLock.current=false;setBusy(false);}
 }
 return {user,status,error,busy,owner:access.owner,canEdit:access.admin,canRead:access.canRead,remove,removeMany,login,logout,write,sync,importRecords,getRows:()=>remote.current,getVersion:()=>revision.current};
}
