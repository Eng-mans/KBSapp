import {setNativeStoreActor} from './native-secure-store';
import {useEffect,useRef,useState} from 'react';
import {signOut,type User} from 'firebase/auth';
import {auth} from './firebase';
import {nativeOfflineRequired,type NativeLease} from './native-offline-lease';
const denied:NativeLease={allowed:false,remainingMs:0,reason:'first-verification'};
const invalidIdentity=new Set(['auth/user-disabled','auth/user-not-found','auth/user-token-expired','auth/invalid-user-token','auth/id-token-revoked']);
export function useNativeOfflineLease(user:User|null){
 const [state,setState]=useState(denied),[signInReason,setSignInReason]=useState(''),lastUid=useRef('');
 useEffect(()=>{
  if(!nativeOfflineRequired())return;
  let alive=true,inFlight=false,lastAttempt=-Infinity,lastTick=performance.now(),ending=false;
  const uid=user?.uid||'',bridge=window.KBSOfflineLease;setNativeStoreActor(uid);setState(denied);
  if(!uid){void bridge?.logout().catch(()=>{});lastUid.current='';return;}
  lastUid.current=uid;
  async function endSession(reason:string){
   if(!alive||ending||auth.currentUser?.uid!==uid)return;ending=true;
   setSignInReason(reason);setState({...denied,reason,signInRequired:true});
   // Revoke first. Native will refuse to renew until encrypted Firebase credentials have been removed.
   try{await bridge?.lock(uid);}catch{}
   if(!alive||auth.currentUser?.uid!==uid)return;
   try{await signOut(auth);await bridge?.logout();}catch{ending=false;}
  }
  async function update(refresh=false){
   if(!bridge||!user||inFlight||ending)return;inFlight=true;
   try{
    let value=await bridge.status(uid);if(!alive)return;
    if(value.signInRequired){await endSession(value.reason||'revoked');return;}
    setState(value);
    if(refresh&&navigator.onLine){
     lastAttempt=performance.now();
     try{const token=await user.getIdToken(true);if(!alive||auth.currentUser?.uid!==uid)return;value=await bridge.verify(uid,token);}
     catch(e){if(invalidIdentity.has((e as {code?:string}).code||'')){await endSession('account-unavailable');return;}}
     if(!alive||auth.currentUser?.uid!==uid)return;
     if(value.signInRequired||value.reason==='revoked'||value.reason==='permissions-changed'){await endSession(value.reason||'revoked');return;}
     if(value.allowed){setSignInReason('');window.dispatchEvent(new Event('kbs-lease-verified'));void import('./native-quality').then(m=>m.flushNativeQualityAudit()).catch(()=>{});}
    }
    if(alive)setState(value);
   }catch{if(alive)setState({...denied,reason:'unavailable'});}finally{inFlight=false;}
  }
  const recheck=()=>{void update(true)},tick=()=>{const now=performance.now(),resumed=now-lastTick>30000;lastTick=now;void update(navigator.onLine&&(resumed||now-lastAttempt>=5*60*1000))};
  const logout=()=>{void endSession('signed-out')};
  const focus=()=>{if(document.visibilityState==='visible')recheck()};
  const timer=setInterval(tick,10000);
  window.addEventListener('online',recheck);window.addEventListener('focus',recheck);window.addEventListener('kbs-network-restored',recheck);document.addEventListener('visibilitychange',focus);
  window.addEventListener('kbs-lease-recheck',recheck);window.addEventListener('kbs-lease-signout',logout);void update(true);
  return()=>{alive=false;clearInterval(timer);window.removeEventListener('online',recheck);window.removeEventListener('focus',recheck);window.removeEventListener('kbs-network-restored',recheck);document.removeEventListener('visibilitychange',focus);window.removeEventListener('kbs-lease-recheck',recheck);window.removeEventListener('kbs-lease-signout',logout);};
 },[user?.uid]);
 return {required:nativeOfflineRequired(),lease:state.uid===user?.uid?state:denied,signInReason};
}
