import {serviceOrigin,referenceOrigins} from './service-origin';
export const PHOTO_ORIGIN=serviceOrigin;
export const PHOTO_JOB='material-photos-to-drive-2026-11-04-v1';
export function photoReference(src:string){
 try{const url=new URL(src);if(!referenceOrigins.includes(url.origin))return null;
 const match=url.pathname.match(/^\/api\/media\/photo\/([A-Za-z0-9_-]{1,128})\/([a-f0-9]{64})$/),key=url.searchParams.get('key');
 return match&&key&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)&&key.length<1200?{owner:match[1],hash:match[2],key}:null;
 }catch{return null}
}
export function inlinePhoto(src:unknown){return typeof src==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(src)}
