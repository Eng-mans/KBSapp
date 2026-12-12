import {doc,getDoc,runTransaction} from 'firebase/firestore';
import {db} from './firebase';
import {nativePrincipal} from './native-media';
import {localGet,localPut} from './offline-store';
import {mediaURL} from './media-model';
export async function nativeOperating(body:Record<string,any>){const p=await nativePrincipal(),ref=doc(db,'users',p.owner,'nativeOperating',body.experimentId),key='native-operating:'+p.owner+':'+body.experimentId;
 if(!body.sourceId){if(!navigator.onLine)return await localGet(key)||null;const snap=await getDoc(ref);if(!snap.exists())return null;await localPut(key,snap.data());return snap.data();}
 if(!navigator.onLine)throw Error('انتظر الاتصال لحفظ نسخة Drive.');const saved=await runTransaction(db,async tx=>{const source=await tx.get(doc(db,'users',p.owner,'nativeMedia',body.sourceId)),previous=await tx.get(ref);if(!source.exists()||!source.data().completed||source.data().context?.section!=='experiments'||source.data().mime!=='application/pdf')throw Error('انتظر رفع نسخة التشغيل أولًا.');if(previous.exists()&&previous.data().exportedAt>=body.exportedAt)return previous.data();const d=source.data(),record={attachment:{id:d.id,name:d.name,url:mediaURL(d.id),size:d.size,mime:d.mime,sha256:d.sha256},exportedAt:body.exportedAt,updatedAt:new Date().toISOString(),experimentId:body.experimentId,updatedBy:p.uid};tx.set(ref,record);return record;});await localPut(key,saved);return saved;
}
