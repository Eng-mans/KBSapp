// Owner account is already provisioned in Firebase Authentication.
// The owner manages member roles in Firestore. Trusted legacy claims remain supported.
export const ownerEmail='ji4mans13@gmail.com';
export function materialAccess(email:string|null,uid:string,claims:Record<string,unknown>,section='materials'){
 const admin=email?.toLowerCase()===ownerEmail||claims.role==='admin';
 const sections=Array.isArray(claims.sections)?claims.sections.filter((v):v is string=>typeof v==='string'):[];
 const owner=email?.toLowerCase()===ownerEmail?uid:typeof claims.workspaceOwnerUid==='string'?claims.workspaceOwnerUid:typeof claims.materialsOwnerUid==='string'?claims.materialsOwnerUid:'';
 return {admin,owner,canRead:admin||(claims.role==='viewer'&&sections.includes(section)&&!!owner),sections};
}
