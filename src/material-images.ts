import {Material,MaterialPhoto} from './materials-model';
export function materialPhotos(r:Material):MaterialPhoto[]{return (r.photos??[]).filter(p=>!p.src.includes('/material-images/'));}
export function withMaterialPhotos(r:Material):Material{return {...r,photos:materialPhotos(r)};}
export async function preparePhoto(file:File):Promise<MaterialPhoto>{
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('اختر صورة JPG أو PNG أو WebP.');
 if(file.size>15*1024*1024)throw new Error('الحد الأقصى للصورة الأصلية 15 MB.');
 const bitmap=await createImageBitmap(file);try{
  const canvas=document.createElement('canvas');const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');if(!ctx)throw new Error('تعذر تجهيز الصورة.');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  let src='';for(const quality of [.82,.68,.52,.38]){src=canvas.toDataURL('image/jpeg',quality);if(src.length<210000)break;}
  if(src.length>=210000)throw new Error('الصورة كبيرة بعد الضغط. اختر صورة أصغر.');
  return {id:'photo-'+crypto.randomUUID(),src,label:file.name.replace(/\.[^.]+$/,'')};
 }finally{bitmap.close()}
}
export function mergePhotos(existing:MaterialPhoto[],incoming:MaterialPhoto[]){
 const result=existing.map(p=>({...p}));
 for(const photo of incoming){const index=result.findIndex(p=>p.id===photo.id);if(index<0)result.push(photo);else{const old=result[index];result[index]={...old,reviewIds:[...new Set([...(old.reviewIds||[]),...(photo.reviewIds||[]),...(old.reviewId?[old.reviewId]:[]),...(photo.reviewId?[photo.reviewId]:[])])]};}}
 if(result.length>4)throw new Error('يمكن حفظ 4 صور لكل خامة. أزل الصور الزائدة من شاشة التعديل أولًا.');return result;
}
