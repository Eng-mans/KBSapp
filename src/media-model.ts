import {serviceOrigin,referenceOrigins} from './service-origin';
// Stable references contain no Google credentials. Existing attachment formats remain readable.
export const MEDIA_ORIGIN=serviceOrigin;
export const MEDIA_CLIENT='516856837289-3dmja97ks8mmlclel1un7251ovhe18qo.apps.googleusercontent.com';
export type MediaSection='materials'|'formulations'|'experiments'|'products'|'projects'|'machines'|'videos';
export type MediaContext={section:MediaSection;record?:string;category?:string;factory?:string;stage?:string};
export const mediaSections:MediaSection[]=['materials','formulations','experiments','products','projects','machines','videos'];
export function mediaReference(value:string){try{const u=new URL(value);if(!referenceOrigins.includes(u.origin))return null;const m=u.pathname.match(/^\/api\/media\/files\/([a-f0-9-]{36})$/);return m?m[1]:null}catch{return null}}
export function mediaURL(id:string){return MEDIA_ORIGIN+'/api/media/files/'+id}
export function folderLabel(value:string,fallback:string){return String(value||fallback).normalize('NFKC').replace(/[\x00-\x1f/\\]/g,'-').trim().slice(0,120)||fallback}
export function mediaFolders(c:MediaContext){const record=folderLabel(c.record||'','مرفقات عامة');switch(c.section){
 case'materials':return['البحوث والتطوير','الخامات',record,folderLabel(c.category||'','الصور والمستندات')];
 case'formulations':return['البحوث والتطوير','الخلطات',folderLabel(c.factory||'','غير مصنف'),record];
 case'experiments':return['البحوث والتطوير','التجارب',record,folderLabel(c.category||'','المرفقات')];
 case'projects':return['البحوث والتطوير','المشاريع',record,folderLabel(c.stage||'','المراحل')];
 case'products':return['الإنتاج','المنتجات',record,folderLabel(c.category||'','الصور والمواصفات')];
 case'machines':return['الإنتاج','الماكينات',record];
 case'videos':return['الإنتاج','الفيديوهات',folderLabel(c.category||'','أخرى')];}}
export const CHUNK_BYTES=1024*1024;
export const MAX_MEDIA_BYTES=100*1024*1024;
