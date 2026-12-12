import {memberPermissions} from '../src/access-model';
import {mediaSections,type MediaSection} from '../src/media-model';
import {APIError,decodeFields,document,ownerEmail,verifyIdentity} from './firebase-rest';
export async function mediaAccess(request:Request,section?:MediaSection,edit=false,limited?:'photo'|'report'){
 const token=request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/)?.[1];if(!token||token.length>6000)throw new APIError(401,'login','سجّل الدخول أولًا.');
 const identity=await verifyIdentity(token);if(identity.email===ownerEmail&&identity.verified)return{owner:identity.uid,uid:identity.uid,token,isOwner:true};
 const snap=await document('workspaceAccess/'+identity.email,token),m=snap?decodeFields(snap.fields||{}):null;
 if(!m?.active||m.deleted||typeof m.ownerUid!=='string'||(!identity.verified&&m.userUid!==identity.uid))throw new APIError(403,'access','لا تملك صلاحية الوصول للمرفق.');
 const rights=memberPermissions(m);const selectedRead=!edit&&(limited==='photo'&&section==='materials'&&rights.view.includes('quality.materials')||limited==='report'&&section==='experiments'&&rights.view.includes('quality.reports'));if(!section||!mediaSections.includes(section)||!selectedRead&&!(edit?rights.edit:rights.view).includes(section))throw new APIError(403,'access','لا تملك صلاحية الوصول لهذا القسم.');
 return{owner:m.ownerUid as string,uid:identity.uid,token,isOwner:false};
}
