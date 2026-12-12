// No Google/Admin credentials are accepted from clients. All private responses are no-store.
export const sections=['materials','formulations','experiments','products','projects','machines','videos'];
export class Fault extends Error { constructor(status,code){super(code);this.status=status;this.code=code;} }
export const demand=(ok,status=403,code='forbidden')=>{if(!ok)throw new Fault(status,code);};
export function permissions(m){
 if(m?.role==='admin')return {view:sections,edit:sections};
 if(m?.permissionsVersion===1)return {view:sections.filter(s=>m.viewPermissions?.includes(s)||m.editPermissions?.includes(s)),edit:sections.filter(s=>m.editPermissions?.includes(s))};
 return {view:sections.filter(s=>m?.sections?.includes(s)||(['products','machines'].includes(s)&&m?.sections?.includes('production'))),edit:[]};
}
export const isId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{10,150}$/.test(x);
export const isMediaId=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
export const isHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function validUpload(a){
 demand(a&&isMediaId(a.id)&&isHash(a.sha256)&&Number.isSafeInteger(a.size)&&a.size>0&&a.size<=104857600,400,'invalid-upload');
 demand(typeof a.name==='string'&&a.name.length>0&&a.name.length<=300&&typeof a.mime==='string'&&a.mime.length>0&&a.mime.length<150,400,'invalid-upload');
 demand(a.context&&sections.includes(a.context.section)&&Object.keys(a.context).every(k=>['section','record','category','factory','stage'].includes(k))&&Object.values(a.context).every(v=>typeof v==='string'&&v.length<=300),400,'invalid-context');
 return {id:a.id,name:a.name,mime:a.mime,size:a.size,sha256:a.sha256,context:a.context};
}
const label=(v,f)=>String(v||f).normalize('NFKC').replace(/[\x00-\x1f/\\]/g,'-').trim().slice(0,120)||f;
export function folders(c){const r=label(c.record,'مرفقات عامة');switch(c.section){
 case'materials':return['البحوث والتطوير','الخامات',r,label(c.category,'الصور والمستندات')];
 case'formulations':return['البحوث والتطوير','الخلطات',label(c.factory,'غير مصنف'),r];
 case'experiments':return['البحوث والتطوير','التجارب',r,label(c.category,'المرفقات')];
 case'projects':return['البحوث والتطوير','المشاريع',r,label(c.stage,'المراحل')];
 case'products':return['الإنتاج','المنتجات',r,label(c.category,'الصور والمواصفات')];
 case'machines':return['الإنتاج','الماكينات',r];
 case'videos':return['الإنتاج','الفيديوهات',label(c.category,'أخرى')];}}
export const quote=s=>s.replace(/\\/g,'\\\\').replace(/'/g,"\\'");
export function unpack(v){if('stringValue'in v)return v.stringValue;if('integerValue'in v)return Number(v.integerValue);if('doubleValue'in v)return v.doubleValue;if('booleanValue'in v)return v.booleanValue;if('nullValue'in v)return null;if(v.arrayValue)return(v.arrayValue.values||[]).map(unpack);if(v.mapValue)return fields(v.mapValue.fields||{});return v.timestampValue;}
export const fields=f=>Object.fromEntries(Object.entries(f).map(([k,v])=>[k,unpack(v)]));
export function rangeHeader(value,size){const m=/^bytes=(\d+)-(\d+)$/.exec(value||'');demand(m,400,'range-required');const start=Number(m[1]),end=Number(m[2]);demand(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&end>=start&&end<size&&end-start<1048576,416,'invalid-range');return {start,end};}
export function sessionURL(s){try{const u=new URL(s);return u.origin==='https://www.googleapis.com'&&!u.username&&!u.password&&u.pathname==='/upload/drive/v3/files'&&u.searchParams.get('uploadType')==='resumable'&&!!u.searchParams.get('upload_id');}catch{return false;}}
export function descriptorValid(d,owner){return d&&(!d.owner||d.owner===owner)&&isId(d.driveId)&&isHash(d.sha256)&&Number.isSafeInteger(d.size)&&d.size>0&&d.size<=104857600&&sections.includes(d.context?.section);}

// Workers supports manual/follow, but not the Fetch-standard error mode.
// Keep credentials on the original endpoint: never follow an upstream redirect.
export async function fetchDirect(net,url,init={}){
 const response=await net(url,{...init,redirect:'manual'});
 demand(response.status<300||response.status>=400,502,'upstream-redirect-blocked');
 return response;
}
