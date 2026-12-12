import {useEffect,useRef,useState} from 'react';
import {collection,doc,getDocsFromServer,runTransaction,serverTimestamp} from 'firebase/firestore';
import {db} from './firebase';
import {useWorkspaceAccess} from './workspace-access';
import {offlineState,subscribeOffline} from './offline-sync';
// One server-side marker prevents re-approval of later archived/draft formulas.
export default function ApproveBaseline(){
 const {user,access,loaded}=useWorkspaceAccess();const running=useRef(false),completed=useRef(new Set<string>());const [error,setError]=useState('');
 useEffect(()=>{let cancelled=false;async function run(){if(completed.current.has(access.owner)||cancelled||running.current||!loaded||!user||!access.admin||!navigator.onLine||offlineState().jobs.length)return;running.current=true;
 try{const state=doc(db,'users',access.owner,'formulations','_state');const {getDocFromServer}=await import('firebase/firestore');if((await getDocFromServer(state)).data()?.baselineApprovedV1){completed.current.add(access.owner);return;}
 const snap=await getDocsFromServer(collection(db,'users',access.owner,'formulations'));const refs=snap.docs.filter(d=>d.id!=='_state').map(d=>d.ref);if(refs.length>400)throw Error('اعتماد الخلطات الأساسية يحتاج مراجعة حجم المكتبة.');
 await runTransaction(db,async tx=>{const marker=await tx.get(state);if(marker.data()?.baselineApprovedV1)return;const docs=await Promise.all(refs.map(ref=>tx.get(ref)));for(const d of docs){if(!d.exists()||d.data().source==='excel'||d.data().status==='مؤرشفة')continue;tx.update(d.ref,{status:'معتمدة',baselineApprovedV1:true,cloudUpdatedAt:new Date().toISOString()})}tx.set(state,{...marker.data(),revision:(Number(marker.data()?.revision)||0)+1,baselineApprovedV1:true,updatedAt:serverTimestamp(),schemaVersion:1});});completed.current.add(access.owner);setError('');
 }catch(e){if(!cancelled)setError(e instanceof Error?e.message:'تعذر اعتماد الخلطات الأساسية.')}finally{running.current=false}}
 void run();const off=subscribeOffline(()=>void run());window.addEventListener('online',run);return()=>{cancelled=true;off();window.removeEventListener('online',run)}},[user?.uid,access.owner,access.admin,loaded]);
 return error?<p className="cloudError">لم يكتمل اعتماد الخلطات الأساسية: {error}</p>:null;
}
