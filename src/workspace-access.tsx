import {nativeOfflineRequired} from './native-offline-lease';
import {useNativeOfflineLease} from './useNativeOfflineLease';
import {clearCloudSubscriptions} from './cloud-subscriptions';
import {createContext,useContext,useEffect,useState,ReactNode} from 'react';
import {onIdTokenChanged,User} from 'firebase/auth';
import {doc,onSnapshot} from 'firebase/firestore';
import {auth,db} from './firebase';
import {ownerEmail,materialAccess} from './permissions';
import {WorkspaceMember,memberPermissions,memberAccess,workspaceSections} from './access-model';
export {workspaceSections,memberAccess} from './access-model';
export type {WorkspaceMember} from './access-model';
const denied=()=>({admin:false,owner:'',sections:[] as string[],canRead:false});
function useAccessState(){
 const [user,setUser]=useState<User|null>(null),[access,setAccess]=useState(denied),[loaded,setLoaded]=useState(false),[error,setError]=useState(''),[member,setMember]=useState<WorkspaceMember|null>(null),[accessRevision,setAccessRevision]=useState(0);
 useEffect(()=>{let unsubscribe=()=>{},epoch=0,lastSession='';const stop=onIdTokenChanged(auth,async u=>{const current=++epoch;if(lastSession!==(u?.uid||'')){lastSession=u?.uid||'';clearCloudSubscriptions();setAccessRevision(n=>n+1)}unsubscribe();unsubscribe=()=>{};setUser(u);setLoaded(false);setError('');setMember(null);setAccess(denied());if(!u){setLoaded(true);return;}try{let claims:Record<string,unknown>={};try{if(navigator.onLine)claims=(await u.getIdTokenResult()).claims}catch{if(navigator.onLine)throw new Error('تعذر التحقق من الحساب.')} if(epoch!==current)return;const legacy=materialAccess(u.email,u.uid,claims);if(u.email?.toLowerCase()===ownerEmail){setAccess({...legacy,sections:workspaceSections.map(s=>s.id),canRead:true});setLoaded(true);return;}if(!u.email){setLoaded(true);return;}unsubscribe=onSnapshot(doc(db,'workspaceAccess',u.email.toLowerCase()),{includeMetadataChanges:true},snap=>{if(epoch!==current||snap.metadata.hasPendingWrites)return;if(snap.exists()){const m=snap.data() as WorkspaceMember;clearCloudSubscriptions();setAccessRevision(n=>n+1);setMember(m);setAccess(memberAccess(m,u.emailVerified,u.uid));}else{setMember(null);setAccess({...legacy,sections:u.emailVerified?(legacy.admin?workspaceSections.map(s=>s.id):legacy.sections):[],canRead:u.emailVerified&&!!legacy.owner&&(legacy.admin||legacy.sections.length>0)});}if(nativeOfflineRequired()&&!snap.metadata.fromCache){const allowed=snap.exists()?memberAccess(snap.data() as WorkspaceMember,u.emailVerified,u.uid).canRead:false;if(!allowed)void window.KBSOfflineLease?.lock(u.uid);else window.dispatchEvent(new Event('kbs-lease-recheck'));}setLoaded(true);setError('');},()=>{if(epoch!==current)return;setAccess(denied());setLoaded(true);setError('تعذر التحقق من صلاحية الحساب. راجع الاتصال أو تواصل مع المسؤول.');});}catch{if(epoch===current){setLoaded(true);setError('تعذر التحقق من الحساب.')}}});return()=>{epoch++;unsubscribe();stop()}},[]);
 const native=useNativeOfflineLease(user);
 const receipt=native.lease;
 const effective=native.required?(receipt.allowed&&receipt.uid===user?.uid?(receipt.isOwner?{admin:true,owner:user!.uid,sections:workspaceSections.map(s=>s.id),canRead:true}:memberAccess(receipt.member||null,!!receipt.emailVerified,user?.uid)):denied()):access;
 const effectiveMember=native.required?(receipt.member||null):member;
 const receiptPermissions=JSON.stringify(receipt.member||null);
 useEffect(()=>{if(native.required){clearCloudSubscriptions();setAccessRevision(n=>n+1);}},[native.required,receipt.allowed,receipt.uid,receiptPermissions]);
 const permissions=effective.admin?memberPermissions({role:'admin'}):effectiveMember?memberPermissions(effectiveMember):memberPermissions({sections:effective.sections});
 const canView=(id:string)=>effective.canRead&&(effective.admin||permissions.view.includes(id));const canEdit=(id:string)=>effective.canRead&&(effective.admin||permissions.edit.includes(id));
 return {user,access:effective,loaded,error,member:effectiveMember,accessRevision,canView,canEdit,isOwner:native.required?!!receipt.allowed&&!!receipt.isOwner:user?.email?.toLowerCase()===ownerEmail,offlineLease:native};
}
const WorkspaceContext=createContext<ReturnType<typeof useAccessState>|null>(null);
export function WorkspaceProvider({children}:{children:ReactNode}){const value=useAccessState();return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>}
export function useWorkspaceAccess(){const value=useContext(WorkspaceContext);if(!value)throw new Error('WorkspaceProvider is required');return value}
