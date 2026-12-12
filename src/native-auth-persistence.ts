import {nativeGet,nativePut,nativeRemove} from './native-secure-store';
// Firebase Auth persistence contract verified against the installed Firebase SDK using the local Auth emulator.
// Single native WebView; no localStorage/IndexedDB fallback and no cross-tab sessions.
export class NativeAuthPersistence {
 readonly type='LOCAL' as const;
 readonly _shouldAllowMigration=false;
 async _isAvailable(){return !!window.KBSStore;}
 async _set(key:string,value:unknown){await nativePut(key,value,'auth');}
 async _get<T>(key:string):Promise<T|null>{return await nativeGet<T>(key,'auth')??null;}
 async _remove(key:string){await nativeRemove(key,'auth');}
 _addListener(_key:string,_listener:unknown){}
 _removeListener(_key:string,_listener:unknown){}
}
