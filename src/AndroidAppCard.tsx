import {useEffect,useState} from 'react';
import {Smartphone,Download} from 'lucide-react';
import SettingsPanel from './SettingsPanel';
import {appBuild} from './app-build';
import {androidDownload,readAndroidRelease,type AndroidRelease} from './android-release';
export default function AndroidAppCard(){
 const [release,setRelease]=useState<AndroidRelease|null>(null),[error,setError]=useState('');
 useEffect(()=>{const c=new AbortController();void readAndroidRelease(c.signal).then(r=>{if(!c.signal.aborted)setRelease(r)}).catch(()=>{if(!c.signal.aborted)setError('تعذر تحميل نسخة الهاتف. أعد فتح القسم أثناء الاتصال.')});return()=>c.abort()},[]);
 return <SettingsPanel title="تنزيل نسخة هاتف" icon={Smartphone} className="androidAppCard">
 {release?<><p>تطبيق «KBS الحالي» لأندرويد — إصدار {release.version}.</p><p>{release.webBuild===appBuild?'هذه النسخة تحتوي على نفس واجهة الموقع الحالية.':'نسخة الهاتف المتاحة أقدم من واجهة الموقع الحالية.'}</p>
 <p>تتثبت بجانب KBS القديم، وتدخل بنفس الحساب لعرض البيانات المتزامنة. احتفظ بالقديم حتى تزامن تعديلاته المعلقة؛ بياناته المحلية لا تُنقل تلقائيًا.</p>
 <a className="backupDownload primary" href={androidDownload(release)} download><Download size={18}/> تنزيل</a>
 <small>Android 6 أو أحدث وAndroid System WebView محدث. واجهة التطبيق محفوظة داخله، وخدمات الجودة والملفات تستخدم اتصال الموقع الحالي.</small></>:<p role="status">{error||'جاري التحقق من نسخة الهاتف…'}</p>}
 </SettingsPanel>;
}
