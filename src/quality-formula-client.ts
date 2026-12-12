import {nativeOfflineRequired} from './native-offline-lease';
import {nativeFormula} from './native-quality';
import {serviceOrigin} from './service-origin';
import {auth} from './firebase';
import type {FormulaPreview,GroupedFormula,QualityFormulaSummary,WeightBucket,WeightMapping} from './quality-formula-model';
export async function qualityFormulaRequest<T>(body:Record<string,unknown>,signal:AbortSignal):Promise<T>{if(nativeOfflineRequired())return nativeFormula(body) as Promise<T>;
 const user=auth.currentUser;if(!user)throw new Error('سجّل الدخول أولًا.');if(!navigator.onLine)throw new Error('عرض وزنات التشغيل يحتاج اتصالًا بالإنترنت.');const token=await user.getIdToken();
 const origin=serviceOrigin;
 const response=await fetch(origin+'/api/quality/formulations',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),cache:'no-store',signal});const data=await response.json().catch(()=>({error:'تعذر تحميل وزنات الخلطة.'}));if(!response.ok)throw new Error(data.error||'تعذر تحميل الوزنات.');if(auth.currentUser?.uid!==user.uid)throw new Error('تغيرت جلسة الدخول.');return data;
}
export const formulaCatalog=(signal:AbortSignal)=>qualityFormulaRequest<{items:QualityFormulaSummary[]}>({action:'catalog'},signal);
export const formulaWeights=(id:string,factor:number,signal:AbortSignal)=>qualityFormulaRequest<GroupedFormula>({action:'detail',id,factor},signal);
export const previewFormula=(id:string,signal:AbortSignal)=>qualityFormulaRequest<FormulaPreview>({action:'preview',id},signal);
export const saveFormulaView=(id:string,mapping:WeightMapping,enabled:boolean,expectedRevision:number,groups:WeightBucket[],signal:AbortSignal)=>qualityFormulaRequest<{saved:boolean}>({action:'save',id,mapping,enabled,expectedRevision,groups},signal);

export const prepareFormulaViews=(signal:AbortSignal)=>qualityFormulaRequest<{created:number;skipped:number;invalid:number}>({action:'prepare'},signal);

export const sharedFormulaGroups=(signal:AbortSignal)=>qualityFormulaRequest<{labels:string[]}>({action:'groups'},signal);
