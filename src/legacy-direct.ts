import {MAX_MEDIA_BYTES,mediaSections,type MediaContext} from './media-model';
// Compatibility for the direct indexes observed in the live KBS Firestore project.
// These are references, never bundled industrial data or a reason to bypass Firebase permissions.
export function legacyMediaRecord(value:any,id:string,owner:string){
 if(!value||value.id!==id||!/^[-\w]{10,150}$/.test(value.driveId||'')||!/^[a-f0-9]{64}$/.test(value.sha256||'')||!Number.isSafeInteger(value.size)||value.size<=0||value.size>MAX_MEDIA_BYTES||typeof value.name!=='string'||!value.name||typeof value.mime!=='string'||!mediaSections.includes(value.context?.section)||value.owner&&value.owner!==owner)throw Error('فهرس الملف القديم غير صالح؛ الأصل محفوظ.');
 return {id,owner,actor:owner,driveId:value.driveId,name:value.name,mime:value.mime,size:value.size,sha256:value.sha256,context:value.context as MediaContext,completed:true};
}
export function legacyPhotoRecord(value:any,hash:string,owner:string){
 if(value?.sha256!==hash)throw Error('بصمة الصورة القديمة غير مطابقة.');return legacyMediaRecord({...value,id:'photo-'+hash,name:'KBS-photo-'+hash+'.jpg',context:{section:'materials'}},'photo-'+hash,owner);
}
