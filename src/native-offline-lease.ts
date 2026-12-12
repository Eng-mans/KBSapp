import type {WorkspaceMember} from './access-model';
export type NativeLease={allowed:boolean;uid?:string;reason?:string;signInRequired?:boolean;remainingMs:number;member?:WorkspaceMember|null;isOwner?:boolean;emailVerified?:boolean};
declare global {interface Window {KBSOfflineLease?:{
 status:(uid:string)=>Promise<NativeLease>;verify:(uid:string,token:string)=>Promise<NativeLease>;
 lock:(uid:string)=>Promise<void>;logout:()=>Promise<void>;
}}}
export const nativeOfflineRequired=()=>typeof location!=='undefined'&&location.origin==='https://appassets.androidplatform.net';
export async function requireNativeLease(uid:string){
 if(!nativeOfflineRequired())return;
 try{const receipt=await window.KBSOfflineLease?.status(uid);if(receipt?.allowed===true&&receipt.uid===uid)return;}catch{}
 throw Object.assign(new Error('انتهى تصريح الأوفلاين أو يلزم التحقق بالإنترنت. التعديلات المعلقة محفوظة.'),{code:'offline-lease-required'});
}
