import type {ManagedAttachment} from './media-client';
export const videoCategories=['المعدات','الخلط','التحبيب','الحقن','طرق التشغيل','السلامة','أخرى'];
export type ProductionVideo={file?:ManagedAttachment;id:string;title:string;category:string;equipment:string;description:string;url:string;createdAt:string;updatedAt:string};
export function videoSource(value:string):{kind:'video'|'embed'|'external';url:string}{
 const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)throw Error('استخدم رابط HTTPS صالحًا.');
 const host=u.hostname.toLowerCase();
 if(['youtube.com','www.youtube.com','m.youtube.com','youtu.be','www.youtube-nocookie.com'].includes(host)){
  const id=host==='youtu.be'?u.pathname.slice(1).split('/')[0]:u.searchParams.get('v')||u.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1];
  if(!id||!/^[-\w]{11}$/.test(id))throw Error('رابط YouTube غير صحيح.');return {kind:'embed',url:'https://www.youtube-nocookie.com/embed/'+id};
 }
 if(host==='drive.google.com'){
  const id=u.pathname.match(/^\/file\/d\/([-\w]+)/)?.[1]||u.searchParams.get('id');
  if(id&&/^[-\w]+$/.test(id))return{kind:'embed',url:'https://drive.google.com/file/d/'+id+'/preview'};
 }
 return{kind:/\.(mp4|webm|ogg)$/i.test(u.pathname)?'video':'external',url:u.href};
}
export function validateVideo(v:ProductionVideo){
 if(!v.title.trim()||v.title.length>180)return'اكتب عنوانًا للفيديو، بحد أقصى 180 حرفًا.';
 if(!videoCategories.includes(v.category))return'اختر تصنيف الفيديو.';
 if(v.description.length>3000||v.equipment.length>150||v.url.length>2000)return'بيانات الفيديو أطول من الحد المسموح.';
 try{videoSource(v.url)}catch(e){return(e as Error).message}return'';
}
