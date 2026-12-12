import {mediaReference} from './media-model';
import {readManagedMedia} from './media-client';
import {useEffect,useState} from 'react';
import {useWorkspaceAccess} from './workspace-access';
import {photoReference} from './photo-reference';
import {readTransferredPhoto} from './transferred-photos';
export default function StoredPhoto({src,alt,open=false}:{src:string;alt:string;open?:boolean}){
 const ws=useWorkspaceAccess(),managed=!!photoReference(src)||!!mediaReference(src),[resolved,setResolved]=useState(managed?'':src),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{let active=true,objectURL='';setError('');if(!managed){setResolved(src);return}setResolved('');if(!ws.user||!ws.access.canRead)return;
 (mediaReference(src)?readManagedMedia(src):readTransferredPhoto(src)).then(blob=>{if(active){objectURL=URL.createObjectURL(blob);setResolved(objectURL)}}).catch(()=>{if(active)setError('تعذر تحميل الصورة')});
 return()=>{active=false;if(objectURL)URL.revokeObjectURL(objectURL)};
 },[src,ws.user?.uid,ws.accessRevision,retry]);
 if(error)return <button type="button" className="muted" onClick={()=>setRetry(n=>n+1)}>{error} · إعادة المحاولة</button>;
 if(!resolved)return <span className="muted" role="status">جاري تحميل الصورة…</span>;
 const image=<img src={resolved} alt={alt} loading="lazy" referrerPolicy="no-referrer"/>;
 return open?<button type="button" className="projectPhotoButton" aria-label={'عرض '+alt} onClick={()=>window.dispatchEvent(new CustomEvent('kbs-open-file',{detail:{attachment:{id:src,name:alt,url:resolved,mime:'image/jpeg'},owner:ws.access.owner}}))}>{image}</button>:image;
}
