export const workspaceSections=[{id:'home',name:'الرئيسية'},{id:'materials',name:'الخامات'},{id:'formulations',name:'الخلطات'},{id:'experiments',name:'التجارب'},{id:'production',name:'الإنتاج'},{id:'quality',name:'الجودة'},{id:'projects',name:'مشاريع'}];
export type WorkspaceMember={permissionsVersion?:1;viewPermissions?:string[];editPermissions?:string[];qualityMaterialLookup?:boolean;qualityFormulaView?:boolean;deleted?:boolean;loginMode?:'account'|'pin';workforceRole?:'none'|'viewer'|'recorder'|'reviewer';workforceDepartments?:string[];email:string;ownerUid:string;userUid?:string;name:string;jobTitle:string;role:'viewer'|'admin';sections:string[];active:boolean;revision:number};
export function memberAccess(m:WorkspaceMember|null,emailVerified:boolean,uid=''){
 const permitted=!!m?.active&&!m.deleted&&m.loginMode!=='pin'&&!!m.ownerUid&&(emailVerified||!!m.userUid&&m.userUid===uid);
 const admin=permitted&&m?.role==='admin';
 const sections=permitted?(m?.permissionsVersion===1?permissionSections(memberPermissions(m).view):admin?workspaceSections.map(s=>s.id):m!.sections.filter(s=>workspaceSections.some(x=>x.id===s))):[];
 return {admin,owner:permitted?m!.ownerUid:'',sections,canRead:sections.length>0};
}

export const permissionGroups=[
 {name:'الرئيسية',items:[{id:'home',name:'الرئيسية'}]},
 {name:'R&D — البحوث والتطوير',items:[{id:'materials',name:'الخامات'},{id:'formulations',name:'الخلطات'},{id:'experiments',name:'التجارب'},{id:'projects',name:'المشاريع'}]},
 {name:'الإنتاج',items:[{id:'products',name:'المنتجات'},{id:'machines',name:'الماكينات'},{id:'labor',name:'العمالة'},{id:'videos',name:'الفيديوهات التعليمية'}]},
 {name:'الجودة',items:[{id:'quality.reports',name:'التقارير'},{id:'quality.formulas',name:'الخلطات — الوزنات والتقسيم'},{id:'quality.materials',name:'الخامات — التحقق وبيانات النتيجة'}]}
];
export const permissionIds=permissionGroups.flatMap(g=>g.items.map(i=>i.id));
export function memberPermissions(m:Partial<WorkspaceMember>|null){
 if(!m)return{view:[] as string[],edit:[] as string[]};
 if(m.role==='admin')return{view:[...permissionIds],edit:permissionIds.filter(id=>id!=='home')};
 if(m.permissionsVersion===1){const edit=permissionIds.filter(id=>m.editPermissions?.includes(id)),view=permissionIds.filter(id=>m.viewPermissions?.includes(id)||edit.includes(id));return{view,edit}}
 const view=(m.sections||[]).filter(id=>['home','materials','formulations','experiments','projects'].includes(id));
 if(m.sections?.includes('production'))view.push('products','machines');
 if(m.sections?.includes('quality')){view.push('quality.reports');if(m.qualityMaterialLookup)view.push('quality.materials');if(m.qualityFormulaView)view.push('quality.formulas')}
 if(m.workforceRole&&m.workforceRole!=='none')view.push('labor');
 return{view:[...new Set(view)],edit:['recorder','reviewer'].includes(m.workforceRole||'')?['labor']:[]};
}
export function permissionSections(view:string[]){return workspaceSections.filter(s=>s.id==='production'?view.some(id=>['products','machines','labor','videos'].includes(id)):s.id==='quality'?view.some(id=>id.startsWith('quality.')):view.includes(s.id)).map(s=>s.id)}
export function collectionPermission(name:string){return ({productionVideos:'videos',sourceFiles:'formulations',sourceFileParts:'formulations',productFiles:'products',projectFiles:'projects',experimentFiles:'experiments',laborWorkers:'labor',laborTickets:'labor',qualityReports:'quality.reports'} as Record<string,string>)[name]||name}
