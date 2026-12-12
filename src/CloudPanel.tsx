import {useEffect,useRef} from 'react';
import {useCloudMaterials} from './useCloudMaterials';
export default function CloudPanel({cloud,onMigrate}:{cloud:Pick<ReturnType<typeof useCloudMaterials>,'user'|'status'|'error'|'busy'|'canEdit'|'login'|'logout'|'sync'>;count:number;onMigrate:()=>void}){
 const initializing=useRef(false);
 useEffect(()=>{if(navigator.onLine&&cloud.status==='empty'&&cloud.canEdit&&!cloud.busy&&!initializing.current){initializing.current=true;onMigrate()}if(cloud.status==='synced')initializing.current=false},[cloud.status,cloud.canEdit,cloud.busy]);
 if(cloud.error&&cloud.status==='error')return <p className="cloudError" role="alert">تعذر تحميل البيانات. راجع الاتصال أو تواصل مع المسؤول.</p>;
 if(cloud.status==='connecting')return <p className="dataLoading" role="status">{navigator.onLine?'جاري تحميل البيانات…':'هذا القسم لم يُنزّل بعد. افتحه مرة أثناء الاتصال.'}</p>;
 return null;
}
