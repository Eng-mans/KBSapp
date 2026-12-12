import {encryptedDocument} from './encrypted-cloud-cache';
import {useEffect,useRef,useState} from 'react';
import {doc,onSnapshot,setDoc,serverTimestamp} from 'firebase/firestore';
import {db} from './firebase';
import {useWorkspaceAccess} from './workspace-access';
import {uploadExperimentFile,openExperimentFile} from './experiment-files';
import {Attachment} from './experiments-model';
export default function ProtectedSource({page,documentId='formulations'}:{page?:number;documentId?:string}){
 const ws=useWorkspaceAccess(),[attachment,setAttachment]=useState<Attachment|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');const input=useRef<HTMLInputElement>(null);
 useEffect(()=>{setAttachment(null);if(!ws.access.owner)return;return encryptedDocument(ws.user!.uid+':'+ws.access.owner+':sourceFiles:'+documentId,doc(db,'users',ws.access.owner,'sourceFiles',documentId),snap=>setAttachment(snap.exists()?snap.data().attachment:null),()=>setError('تعذر قراءة مستند المصدر. راجع صلاحيات الحساب.'));},[ws.user?.uid,ws.access.owner,documentId]);
 async function upload(file?:File){if(!file||!ws.canEdit('formulations'))return;setBusy(true);setError('');try{if(!/\.(pdf|docx)$/i.test(file.name))throw new Error('اختر مستند PDF أو Word.');const a=await uploadExperimentFile(file,ws.access.owner,'formulations',{record:documentId});await setDoc(doc(db,'users',ws.access.owner,'sourceFiles',documentId),{attachment:a,updatedAt:serverTimestamp(),updatedBy:ws.user!.uid})}catch(e){setError(e instanceof Error?e.message:'تعذر رفع المستند.')}finally{setBusy(false)}}
 return <div className="protectedSource"><span>{page?'صفحة المصدر: '+page:'مستند المصدر'}</span>{attachment&&<button disabled={busy} onClick={async()=>{setBusy(true);try{await openExperimentFile(attachment,ws.access.owner)}catch(e){setError(e instanceof Error?e.message:'تعذر فتح المستند.')}finally{setBusy(false)}}}>فتح مستند المصدر</button>}{ws.canEdit('formulations')&&<><button disabled={busy} onClick={()=>input.current?.click()}>{attachment?'استبدال مستند المصدر':'إرفاق مستند المصدر'}</button><input ref={input} type="file" hidden accept=".pdf,.docx" onChange={e=>{upload(e.target.files?.[0]);e.target.value=''}}/></>}{error&&<p className="cloudError">{error}</p>}</div>;
}
