import {nativeOfflineRequired} from './native-offline-lease';
import {localGet} from './offline-store';
import {embedManagedMedia} from './media-backup';
import {embedTransferredPhotos} from './transferred-photos';
import {laborDepartments} from './labor-model';
import {validPinConfig} from './pin-model';
import {Bytes,DocumentReference,GeoPoint,Timestamp,collection,doc,documentId,getDocFromServer,getDocsFromServer,limit,orderBy,query,startAfter,where} from 'firebase/firestore';
import {auth,db} from './firebase';
import {ownerEmail} from './permissions';
import {BackupDocument,BackupSnapshot,packageBackup} from './backup-model';
const collections=['materials','formulations','experiments','products','machines','projects','laborWorkers','laborTickets','sourceFiles','experimentFiles','sourceFileParts','projectFiles','productFiles','qualityReports','qualityFormulaViews','productionVideos','nativeMediaConfig','nativeMedia','nativeQCP','nativeOperating','nativeQualityMaterials','nativeQualityFormulas'];
const stateCollections=['materials','formulations','experiments','products','machines','projects','qualityReports','productionVideos'];
export function serialiseFirestore(value:unknown):unknown{
 if(value instanceof Timestamp)return {__firestoreType:'timestamp',seconds:value.seconds,nanoseconds:value.nanoseconds};
 if(value instanceof DocumentReference)return {__firestoreType:'reference',path:value.path};
 if(value instanceof GeoPoint)return {__firestoreType:'geopoint',latitude:value.latitude,longitude:value.longitude};
 if(value instanceof Bytes)return {__firestoreType:'bytes',base64:value.toBase64()};
 if(Array.isArray(value))return value.map(serialiseFirestore);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,serialiseFirestore(v)]));
 return value;
}
export async function exportWorkspace(ownerUid:string,onProgress:(message:string)=>void,cancelled:()=>boolean){
 const session=auth.currentUser?.uid;let pinAdmin=false;
 if(session&&session!==ownerUid&&auth.currentUser?.email){const snap=await getDocFromServer(doc(db,'workspaceAccess',auth.currentUser.email.toLowerCase()));const m=snap.data();pinAdmin=!!m&&m.active===true&&!m.deleted&&m.role==='admin'&&m.ownerUid===ownerUid&&(m.userUid===session||auth.currentUser.emailVerified);}
 const check=()=>{if(cancelled())throw new Error('تم إلغاء التصدير. لم يتم تنزيل نسخة ناقصة.');if(!navigator.onLine)throw new Error('التصدير الكامل يحتاج اتصالًا بالإنترنت.');if(!session||auth.currentUser?.uid!==session||!pinAdmin&&(ownerUid!==session||auth.currentUser.email?.toLowerCase()!==ownerEmail))throw new Error('النسخة الكاملة متاحة للأدمن فقط.');};
 check();const startedAt=new Date().toISOString();
 async function read(path:string,ownerFilter=false){
  const result:BackupDocument[]=[];let cursor:string|undefined;
  for(;;){check();const constraints=[...(ownerFilter?[where('ownerUid','==',ownerUid)]:[]),orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(200)];
   const snap=await getDocsFromServer(query(collection(db,path),...constraints));check();
   result.push(...snap.docs.map(d=>({path:d.ref.path,data:serialiseFirestore(d.data()) as Record<string,unknown>})));
   onProgress('قراءة البيانات والمرفقات… '+result.length.toLocaleString('ar-EG')+' سجل في '+(path.split('/').slice(-1)[0]||''));
   if(snap.size<200)break;cursor=snap.docs[snap.docs.length-1].id;
  }return result;
 }
 async function states(){const result=[];for(const name of stateCollections){check();const snap=await getDocFromServer(doc(db,'users',ownerUid,name,'_state'));result.push(snap.exists()?snap.data().revision:null)}return JSON.stringify(result)}
 const before=await states(),documents:BackupDocument[]=[];
 for(const name of collections)documents.push(...await read('users/'+ownerUid+'/'+name));
 documents.push(...await read('workspaceAccess',true));
 try{const pinConfig=await getDocFromServer(doc(db,'workspacePinConfig','kbs'));if(pinConfig.exists()&&validPinConfig(pinConfig.data())&&pinConfig.data().ownerUid===ownerUid)documents.push({path:pinConfig.ref.path,data:serialiseFirestore(pinConfig.data()) as Record<string,unknown>})}catch(e){if(pinAdmin||(e as {code?:string}).code!=='permission-denied')throw e;}
 const tickets=documents.filter(d=>d.path.split('/')[2]==='laborTickets');
 for(const ticket of tickets)documents.push(...await read(ticket.path+'/history'));
 onProgress('التحقق من اكتمال النسخة…');
 if(before!==await states())throw new Error('تغيرت البيانات أثناء التصدير. أعد التصدير بعد انتهاء التعديلات.');
 const fingerprint=(rows:BackupDocument[])=>JSON.stringify(rows.map(d=>[d.path,d.data.revision??d.data.updatedAt??d.data]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
 for(const name of ['laborWorkers','laborTickets','sourceFiles','qualityFormulaViews','workspaceAccess']){
  const saved=documents.filter(d=>name==='workspaceAccess'?d.path.startsWith('workspaceAccess/'):d.path.split('/')[2]===name&&d.path.split('/').length===4);
  const fresh=await read(name==='workspaceAccess'?name:'users/'+ownerUid+'/'+name,name==='workspaceAccess');
  if(fingerprint(saved)!==fingerprint(fresh))throw new Error('تغيرت بيانات العمالة أو الصلاحيات أو مستند المصدر أثناء التصدير. أعد المحاولة.');
 }
 check();const localDrafts:Record<string,unknown>={};try{const value=nativeOfflineRequired()?await localGet('kbs-records'):localStorage.getItem('kbs-records');if(value)localDrafts['kbs-records']=nativeOfflineRequired()?value:JSON.parse(value as string)}catch{throw new Error('تعذر قراءة السجلات المحلية. لم تُنشأ نسخة كاملة.');}
 const snapshot:BackupSnapshot={schema:'kbs-workspace-backup',version:1,projectId:db.app.options.projectId||'',ownerUid,startedAt,finishedAt:new Date().toISOString(),documents,localDrafts};
 let managed=0;await embedManagedMedia(snapshot,()=>{check();onProgress('تضمين ملفات Drive في النسخة… '+(++managed))});let photos=0;await embedTransferredPhotos(snapshot,()=>{check();onProgress('تضمين الصور المنقولة في النسخة… '+(++photos))});if(before!==await states())throw new Error('تغيرت البيانات أثناء تجهيز الصور. أعد التصدير.');onProgress('تجهيز الصور والملفات وضغط النسخة…');const result=await packageBackup(snapshot);if(pinAdmin){const member=await getDocFromServer(doc(db,'workspaceAccess',auth.currentUser!.email!.toLowerCase()));if(!member.exists()||!member.data().active||member.data().deleted||member.data().role!=='admin'||!(member.data().userUid===session||auth.currentUser!.emailVerified))throw new Error('تغيرت صلاحية الدخول أثناء التصدير.');}check();return result;
}
