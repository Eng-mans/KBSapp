import {publishNativeMaterials} from './native-quality';
import {useState} from 'react';
import {FolderCheck} from 'lucide-react';
import SettingsPanel from './SettingsPanel';
import {nativeOfflineRequired} from './native-offline-lease';
import {connectNativeDrive} from './native-media';
import {useWorkspaceAccess} from './workspace-access';
export default function NativeDriveSettings(){
 const ws=useWorkspaceAccess(),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 if(!nativeOfflineRequired())return null;
 async function run(fn:()=>Promise<string>){setBusy(true);setMessage('');try{setMessage(await fn());}catch(e){setMessage(e instanceof Error?e.message:'تعذر إكمال الطلب.');}finally{setBusy(false);}}
 return <SettingsPanel title="الملفات والأوفلاين" icon={FolderCheck} attention={!!message}>
  <p>الملفات حسب صلاحياتك. أوفلاين حتى 48 ساعة من آخر تحقق.</p>
  {ws.isOwner&&<div className="settingsActions"><button disabled={busy} onClick={()=>void run(async()=>{await connectNativeDrive();return 'خدمة الملفات متصلة.';})}>{busy?'جاري الفحص…':'فحص اتصال الملفات'}</button></div>}
  {ws.isOwner&&<details className="inlineHelp"><summary>أدوات المالك</summary><button disabled={busy} onClick={()=>void run(async()=>{const r=await publishNativeMaterials();return 'تم تحديث مرجع الجودة: '+r.published+' خامة.';})}>تحديث مرجع خامات الجودة</button></details>}
  {message&&<p role="status" aria-live="polite">{message}</p>}
 </SettingsPanel>;
}
