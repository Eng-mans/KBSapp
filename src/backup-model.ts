import {strToU8,zip,unzipSync} from 'fflate';
export type BackupDocument={path:string;data:Record<string,unknown>};
export type BackupSnapshot={schema:'kbs-workspace-backup';version:1;projectId:string;ownerUid:string;startedAt:string;finishedAt:string;documents:BackupDocument[];localDrafts:Record<string,unknown>};
export function safeFilename(name:string){return name.replace(/[\\/\u0000-\u001f<>:"|?*]/g,'_').replace(/^\.+/,'_').slice(0,160)||'attachment';}
export function decodeBase64(encoded:string){const raw=atob(encoded);return Uint8Array.from(raw,c=>c.charCodeAt(0));}
export function reconstructFile(parts:BackupDocument[],id:string,expected:number,size:number){
 if(!Number.isInteger(expected)||expected<1||!Number.isInteger(size)||size<1)throw new Error('بيانات المرفق غير صالحة: '+id);
 const chunks=parts.filter(x=>x.data.fileId===id).sort((a,b)=>Number(a.data.index)-Number(b.data.index));
 if(chunks.length!==expected||chunks.some((x,i)=>x.data.index!==i||typeof x.data.data!=='string'))throw new Error('المرفق غير مكتمل: '+id);
 const bytes=decodeBase64(chunks.map(x=>x.data.data).join(''));
 if(bytes.length!==size)throw new Error('حجم المرفق غير مطابق: '+id);
 return bytes;
}
export function findAttachments(value:unknown,visit:(value:Record<string,unknown>)=>void){
 if(!value||typeof value!=='object')return;
 if(Array.isArray(value)){value.forEach(x=>findAttachments(x,visit));return}
 const obj=value as Record<string,unknown>;visit(obj);Object.values(obj).forEach(x=>findAttachments(x,visit));
}
export async function sha256(bytes:Uint8Array){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes as Uint8Array<ArrayBuffer>))).map(x=>x.toString(16).padStart(2,'0')).join('')}
export async function packageBackup(snapshot:BackupSnapshot){
 const files:Record<string,Uint8Array>={'workspace.json':strToU8(JSON.stringify(snapshot))};
 const external=new Set<string>(),seen=new Set<string>();let attachmentCount=0,totalBytes=files['workspace.json'].length;
 if(totalBytes>160*1024*1024)throw new Error('حجم النسخة أكبر من قدرة هذا الجهاز. نفّذ التصدير من الكمبيوتر.');
 const add=(path:string,bytes:Uint8Array)=>{totalBytes+=bytes.length;if(totalBytes>160*1024*1024)throw new Error('حجم النسخة أكبر من قدرة هذا الجهاز. نفّذ التصدير من الكمبيوتر.');files[path]=bytes;attachmentCount++};
 const experimentParts=snapshot.documents.filter(d=>d.path.split('/')[2]==='experimentFiles');
 const productParts=snapshot.documents.filter(d=>d.path.split('/')[2]==='productFiles');
 const projectParts=snapshot.documents.filter(d=>d.path.split('/')[2]==='projectFiles');
 const sourceParts=snapshot.documents.filter(d=>d.path.split('/')[2]==='sourceFileParts');
 for(const document of snapshot.documents){let index=0;
  findAttachments(document.data,a=>{
   if(typeof a.url==='string'&&/^https?:\/\//.test(a.url))external.add(a.url);
   if(typeof a.id==='string'&&typeof a.name==='string'&&typeof a.parts==='number'&&typeof a.size==='number'){
    const scope=a.scope==='products'?'products':a.scope==='projects'?'projects':a.scope==='formulations'?'formulations':'experiments',key=scope+'/'+a.id;if(seen.has(key))return;seen.add(key);
    add('attachments/'+scope+'/'+safeFilename(a.id)+'/'+safeFilename(a.name),reconstructFile(scope==='products'?productParts:scope==='projects'?projectParts:scope==='formulations'?sourceParts:experimentParts,a.id,a.parts,a.size));
   }else if(typeof a.name==='string'&&typeof a.mime==='string'&&typeof a.data==='string'){
    add('attachments/'+document.path+'/'+(++index)+'-'+safeFilename(a.name),decodeBase64(a.data));
   }else if(typeof a.src==='string'){
    const match=a.src.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/s);
    if(match)add('attachments/'+document.path+'/'+(++index)+'-'+safeFilename(String(a.label||a.id||'photo'))+'.'+match[1].split('/')[1],decodeBase64(match[2]));
    else if(/^https?:\/\//.test(a.src))external.add(a.src);
   }
  });
 }
 const checksums:Record<string,string>={};for(const [name,bytes] of Object.entries(files))checksums[name]=await sha256(bytes);
 const counts:Record<string,number>={};for(const d of snapshot.documents){const parts=d.path.split('/'),name=parts.length===6&&parts[2]==='laborTickets'?'laborTicketHistory':parts.length===2?parts[0]:parts[2];if(parts.length===4&&parts[3]==='_state')continue;counts[name]=(counts[name]||0)+1;}
 const manifest={schema:snapshot.schema,version:snapshot.version,projectId:snapshot.projectId,ownerUid:snapshot.ownerUid,startedAt:snapshot.startedAt,finishedAt:snapshot.finishedAt,documentCount:snapshot.documents.length,counts,attachmentCount,externalLinks:[...external],checksums};
 files['manifest.json']=strToU8(JSON.stringify(manifest,null,2));
 files['README.txt']=strToU8('KBS — نسخة احتياطية كاملة للبيانات المحفوظة\n\nworkspace.json: السجلات والصلاحيات والمرفقات الأصلية وأجزاء الملفات وسجل التيكتات.\nattachments/: نسخ مستقلة من الملفات والصور المحفوظة داخل النظام.\nmanifest.json: الأعداد وبصمات SHA-256 للتحقق.\n\nروابط المواقع الخارجية محفوظة كرابط فقط؛ محتواها ليس جزءًا من النسخة.\nحسابات Firebase Authentication وكلمات المرور ليست ضمن هذا التصدير.\nالنسخة غير مشفرة؛ احتفظ بها في مكان خاص خارج الجهاز قبل فرمتته.\nبعد فرمتة الجهاز، ثبّت KBS وسجّل بنفس حسابك لاستعادة الوصول للداتا السحابية.\nلا تُستورد هذه النسخة تلقائيًا فوق البيانات الحية.\n');
 const bytes=await new Promise<Uint8Array>((resolve,reject)=>zip(files,{level:6},(e,data)=>e?reject(e):resolve(data)));
 return {bytes,manifest};
}
export async function verifyBackup(bytes:Uint8Array){
 let expandedSize=0,fileCount=0;
 const files=unzipSync(bytes,{filter:file=>{expandedSize+=file.originalSize;fileCount++;if(expandedSize>320*1024*1024||file.originalSize>160*1024*1024||fileCount>20000)throw new Error('النسخة كبيرة جدًا للتحقق على هذا الجهاز.');if(file.name.startsWith('/')||file.name.split('/').some(p=>p==='..'))throw new Error('مسار غير صالح داخل النسخة.');return true;}}),decoder=new TextDecoder();if(!files['manifest.json']||!files['workspace.json'])throw new Error('هذه ليست نسخة KBS.');
 const manifest=JSON.parse(decoder.decode(files['manifest.json']));
 if(manifest.schema!=='kbs-workspace-backup'||manifest.version!==1||!manifest.checksums||typeof manifest.checksums!=='object')throw new Error('إصدار النسخة غير مدعوم.');
 if(!manifest.checksums['workspace.json']||Object.keys(files).some(name=>!['README.txt','manifest.json'].includes(name)&&!manifest.checksums[name]))throw new Error('قائمة التحقق غير مكتملة.');
 for(const [name,checksum] of Object.entries(manifest.checksums)){if(!files[name]||await sha256(files[name])!==checksum)throw new Error('النسخة غير مكتملة أو تغير محتواها: '+name);}
 const snapshot=JSON.parse(decoder.decode(files['workspace.json']));
 if(snapshot.schema!==manifest.schema||snapshot.version!==1||snapshot.ownerUid!==manifest.ownerUid||snapshot.projectId!==manifest.projectId||!Array.isArray(snapshot.documents)||snapshot.documents.length!==manifest.documentCount)throw new Error('بيانات النسخة لا تتطابق مع الملخص.');
 return manifest as {documentCount:number;attachmentCount:number;finishedAt:string;ownerUid:string;counts:Record<string,number>;externalLinks:string[]};
}
