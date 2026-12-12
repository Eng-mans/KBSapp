// Isolated emulator only. Never connects to production.
import fs from 'node:fs';import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getFirestore,connectFirestoreEmulator,doc,setDoc,getDoc,updateDoc,deleteDoc,serverTimestamp,collection,query,where,getDocs,writeBatch} from 'firebase/firestore';
const endpoint='http://127.0.0.1:8089',project='demo-kbs';
const res=await fetch(`${endpoint}/emulator/v1/projects/${project}:securityRules`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({rules:{files:[{name:'firestore.rules',content:fs.readFileSync('firestore.rules','utf8')}]}})});assert.equal(res.status,200,await res.text());
const apps=[];function client(uid,email,extra={}){const a=initializeApp({projectId:project,apiKey:'demo',appId:'demo'},uid);apps.push(a);const d=getFirestore(a);connectFirestoreEmulator(d,'127.0.0.1',8089,{mockUserToken:{sub:uid,email,email_verified:true,...extra}});return d;}
const owner=client('owner','ji4mans13@gmail.com'),admin=client('admin','admin@test.com'),viewer=client('viewer','viewer@test.com'),outsider=client('outsider','other@test.com'),legacy=client('legacy','legacy@test.com',{role:'admin',workspaceOwnerUid:'owner'});
const row=(email,role='viewer',ownerUid='owner')=>({email,ownerUid,name:'Test',jobTitle:'QA',userUid:email.split('@')[0],role,sections:['materials'],active:true,revision:1,updatedAt:serverTimestamp()});
let n=0;async function allow(label,fn){await fn();console.log('PASS',label);n++}async function deny(label,fn){await assert.rejects(fn,e=>e.code==='permission-denied');console.log('PASS denied',label);n++}
await allow('owner creates admin',()=>setDoc(doc(owner,'workspaceAccess','admin@test.com'),row('admin@test.com','admin')));
await allow('admin creates viewer',()=>setDoc(doc(admin,'workspaceAccess','viewer@test.com'),row('viewer@test.com')));
await allow('admin lists own workspace',()=>getDocs(query(collection(admin,'workspaceAccess'),where('ownerUid','==','owner'))));
await deny('viewer elevates self',()=>updateDoc(doc(viewer,'workspaceAccess','viewer@test.com'),{role:'admin',revision:2,updatedAt:serverTimestamp()}));
await deny('outsider creates admin',()=>setDoc(doc(outsider,'workspaceAccess','other@test.com'),row('other@test.com','admin')));
await deny('cross workspace creation',()=>setDoc(doc(admin,'workspaceAccess','cross@test.com'),row('cross@test.com','admin','different')));
await deny('owner overwritten',()=>setDoc(doc(admin,'workspaceAccess','ji4mans13@gmail.com'),row('ji4mans13@gmail.com','viewer')));
await allow('admin writes material',()=>setDoc(doc(admin,'users/owner/materials/qa'),{id:'qa'}));
await allow('viewer reads material',()=>getDoc(doc(viewer,'users/owner/materials/qa')));
await deny('viewer writes material',()=>setDoc(doc(viewer,'users/owner/materials/qa'),{id:'qa'}));
await allow('admin full workforce',()=>setDoc(doc(admin,'users/owner/laborWorkers/worker-1'),{id:'worker-1',code:'1',name:'Worker',departments:['الديوزنا'],job:'',joined:'',active:true,notes:'',revision:1,updatedBy:'admin',updatedAt:serverTimestamp()}));
await allow('admin lists workforce',()=>getDocs(collection(admin,'users/owner/laborWorkers')));
await allow('delete access',()=>updateDoc(doc(admin,'workspaceAccess','viewer@test.com'),{deleted:true,active:false,revision:2,updatedAt:serverTimestamp()}));
await deny('revoked session reads',()=>getDoc(doc(viewer,'users/owner/materials/qa')));
await deny('physical deletion forbidden',()=>deleteDoc(doc(admin,'workspaceAccess','viewer@test.com')));
await allow('legacy revocation record',()=>setDoc(doc(admin,'workspaceAccess','legacy@test.com'),{...row('legacy@test.com'),active:false,deleted:true}));
await deny('legacy claims cannot bypass revocation',()=>getDoc(doc(legacy,'users/owner/materials/qa')));
await allow('restore viewer',()=>updateDoc(doc(admin,'workspaceAccess','viewer@test.com'),{deleted:false,active:true,revision:3,updatedAt:serverTimestamp()}));
await allow('restored reads',()=>getDoc(doc(viewer,'users/owner/materials/qa')));
const accounts=[1,2].map(i=>({email:'pin-'+String(i).repeat(32)+'@kbs-login.invalid',salt:String(i).repeat(32),name:'PIN'}));
await allow('admin provisions PIN pair atomically',async()=>{const b=writeBatch(admin);accounts.forEach((a,i)=>b.set(doc(admin,'workspaceAccess',a.email),{...row(a.email,i?'viewer':'admin'),loginMode:'pin'}));b.set(doc(admin,'workspacePinConfig/kbs'),{version:1,ownerUid:'owner',revision:1,accounts,updatedBy:'admin',updatedAt:serverTimestamp()});await b.commit()});
await deny('viewer changes PIN configuration',()=>updateDoc(doc(viewer,'workspacePinConfig/kbs'),{revision:2,updatedBy:'viewer',updatedAt:serverTimestamp()}));
await deny('admin mutates workspace ownership',()=>updateDoc(doc(admin,'workspaceAccess','viewer@test.com'),{ownerUid:'different',revision:4,updatedAt:serverTimestamp()}));
// UID binding is immutable: provision an isolated PIN identity with its original UID.
const pinSession=client(accounts[0].email.split('@')[0],accounts[0].email,{email_verified:false});
await allow('PIN admin lists users',()=>getDocs(query(collection(pinSession,'workspaceAccess'),where('ownerUid','==','owner'))));
const rotated=[3,4].map(i=>({email:'pin-'+String(i).repeat(32)+'@kbs-login.invalid',salt:String(i).repeat(32),name:'PIN'}));
await allow('PIN admin rotates and revokes itself atomically',async()=>{const b=writeBatch(pinSession);rotated.forEach((a,i)=>b.set(doc(pinSession,'workspaceAccess',a.email),{...row(a.email,i?'viewer':'admin'),loginMode:'pin'}));accounts.forEach(a=>b.update(doc(pinSession,'workspaceAccess',a.email),{active:false,revision:2,updatedAt:serverTimestamp()}));b.set(doc(pinSession,'workspacePinConfig/kbs'),{version:1,ownerUid:'owner',revision:2,accounts:rotated,updatedBy:accounts[0].email.split('@')[0],updatedAt:serverTimestamp()});await b.commit()});
await deny('old PIN session blocked',()=>getDoc(doc(pinSession,'users/owner/materials/qa')));
await allow('admin adds product attachment',()=>setDoc(doc(admin,'users/owner/productFiles/photo-0'),{fileId:'photo',index:0,data:'aGVsbG8='}));
await deny('unscoped viewer cannot read product files',()=>getDoc(doc(viewer,'users/owner/productFiles/photo-0')));
await allow('grant production view',()=>updateDoc(doc(admin,'workspaceAccess','viewer@test.com'),{sections:['production'],revision:4,updatedAt:serverTimestamp()}));
await allow('production viewer reads product file',()=>getDoc(doc(viewer,'users/owner/productFiles/photo-0')));
await deny('production viewer cannot upload',()=>setDoc(doc(viewer,'users/owner/productFiles/photo-1'),{data:'bad'}));
await Promise.all(apps.map(a=>deleteApp(a)));console.log(`${n} emulator checks passed`);process.exit(0);
