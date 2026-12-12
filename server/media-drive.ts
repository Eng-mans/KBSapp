import {APIError} from './firebase-rest';
import {accessToken,googleJSON,read,write,type DriveEnv,type Connection,type Config} from './maintenance-vault';
import {mediaFolders,type MediaContext} from '../src/media-model';
export const MEDIA_ROOT='1PyViAuBbu4Pee_rHlB4jyIVsDj5oA2Lt';
export type MediaConnection=Connection&{owner:string};
let cached:{key:string;until:number;token:Promise<string>}|undefined;
export async function driveToken(env:DriveEnv,owner:string){const c=await read<MediaConnection>(env,'automatic/connection'),config=await read<Config>(env,'automatic/config');if(!c||!config||c.owner!==owner)throw new APIError(409,'media-connect','يلزم تفعيل الرفع التلقائي بحساب مالك النظام مرة واحدة.');const key=c.owner+c.connectedAt+config.clientSecret;if(cached?.key===key&&cached.until>Date.now())return cached.token;const token=accessToken(config,c);cached={key,until:Date.now()+120000,token};try{return await token}catch(e){cached=undefined;throw e}}
export async function folderFor(env:DriveEnv,owner:string,token:string,c:MediaContext){
 let parent=MEDIA_ROOT;const root=await googleJSON('https://www.googleapis.com/drive/v3/files/'+parent+'?fields=id,trashed,mimeType,shared',{headers:{Authorization:'Bearer '+token}});if(root.shared||root.trashed||root.mimeType!=='application/vnd.google-apps.folder')throw new APIError(409,'media-root','مجلد KBS Media غير متاح.');
 for(const label of mediaFolders(c)){const q="'"+parent+"' in parents and trashed=false and mimeType='application/vnd.google-apps.folder' and name='"+label.replace(/\\/g,'\\\\').replace(/'/g,"\\'")+"'";
 const result=await googleJSON('https://www.googleapis.com/drive/v3/files?'+new URLSearchParams({q,fields:'files(id,name,shared)',pageSize:'100'}),{headers:{Authorization:'Bearer '+token}});
 if(result.files?.length>1)throw new APIError(409,'media-folder','يوجد مجلد مكرر بنفس الاسم على Drive؛ راجع تقسيم المجلدات.');
 if(result.files?.[0]?.shared)throw new APIError(409,'media-folder','مجلد المرفقات يحتاج أن يكون خاصًا.');if(result.files?.length)parent=result.files[0].id;else{const f=await googleJSON('https://www.googleapis.com/drive/v3/files?fields=id',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({name:label,mimeType:'application/vnd.google-apps.folder',parents:[parent]})});parent=f.id}
 }return parent;
}
