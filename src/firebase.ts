import {initializeApp} from 'firebase/app';
import {getAuth,initializeAuth,type Persistence} from 'firebase/auth';
import {NativeAuthPersistence} from './native-auth-persistence';
import {nativeOfflineRequired} from './native-offline-lease';
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,CACHE_SIZE_UNLIMITED,memoryLocalCache} from 'firebase/firestore';
export const app=initializeApp({apiKey:'AIzaSyDIPQQh_C5gE55kwy8Hono04WaEb6WlXZw',authDomain:'kbs1-3e726.firebaseapp.com',projectId:'kbs1-3e726',storageBucket:'kbs1-3e726.firebasestorage.app',messagingSenderId:'516856837289',appId:'1:516856837289:web:84f683133aa13c0450e5b8'});
export const auth=nativeOfflineRequired()?initializeAuth(app,{persistence:NativeAuthPersistence as unknown as Persistence}):getAuth(app);export const db=initializeFirestore(app,{localCache:nativeOfflineRequired()?memoryLocalCache():persistentLocalCache({cacheSizeBytes:CACHE_SIZE_UNLIMITED,tabManager:persistentMultipleTabManager()})});
