import {encryptedQuery} from './encrypted-cloud-cache';
import {collection,onSnapshot,QuerySnapshot,DocumentData} from 'firebase/firestore';
import {db} from './firebase';
type Consumer={next:(snapshot:QuerySnapshot<DocumentData>)=>void;error:(error:unknown)=>void};
type Store={consumers:Set<Consumer>;stop:()=>void;snapshot?:QuerySnapshot<DocumentData>;error?:unknown;timer?:ReturnType<typeof setTimeout>};
const stores=new Map<string,Store>();
export function cloudKey(session:string,owner:string,name:string){return [session,owner,name].join(':')}
export function cachedCloudSnapshot(key:string){return stores.get(key)?.snapshot}
export function clearCloudSubscriptions(){for(const store of stores.values()){store.stop();if(store.timer)clearTimeout(store.timer)}stores.clear()}
export function subscribeCloudCollection(key:string,owner:string,name:string,consumer:Consumer){
 let store=stores.get(key);
 if(!store){
  store={consumers:new Set(),stop:()=>{}};stores.set(key,store);const current=store;
  current.stop=encryptedQuery(key,collection(db,'users',owner,name),snapshot=>{
   if(snapshot.metadata.hasPendingWrites)return;
   if(snapshot.metadata.fromCache&&current.snapshot&&!current.snapshot.metadata.fromCache)return;
   current.snapshot=snapshot;current.error=undefined;for(const listener of current.consumers)listener.next(snapshot);
  },error=>{current.error=error;current.snapshot=undefined;for(const listener of current.consumers)listener.error(error);stores.delete(key)});
 }
 if(store.timer){clearTimeout(store.timer);store.timer=undefined}store.consumers.add(consumer);
 if(store.snapshot)consumer.next(store.snapshot);if(store.error)consumer.error(store.error);
 return()=>{store!.consumers.delete(consumer);if(!store!.consumers.size){store!.timer=setTimeout(()=>{store!.stop();if(stores.get(key)===store)stores.delete(key)},120000)}};
}
