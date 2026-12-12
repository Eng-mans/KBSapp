export type QCPLimits={text:string;lower:string;center:string;upper:string};
export type QCPTest={property:string;activity:string;characteristic:string;size:string;specification:QCPLimits;control:QCPLimits;tolerance:string;unit:string;instrument:string;samples:string;frequency:string;recordMethod:string;responsible:string;conformity:string;nonConformity:string};
export type QCPSheet={name:string;codes:string[];metadata:{label:string;value:string}[];extras?:{cell:string;value:string}[];tests:QCPTest[]};
export type QCPPlan={version:1;codes:string[];sheets:QCPSheet[];preferredSheet:string};
export type QCPSource={id:string;name:string;url:string;size:number;mime:string;sha256:string;driveURL?:string};
export type QCPRecord={code:string;plan:QCPPlan;fingerprint:string;source:QCPSource;revision:number;updatedAt:string;updatedBy:string;history:{revision:number;updatedAt:string;source:QCPSource}[]};
export const qcpText=(v:unknown)=>String(v??'').normalize('NFKC').replace(/\r\n?/g,'\n').replace(/[ \t]+/g,' ').trim();
export const qcpCode=(v:unknown)=>qcpText(v).toUpperCase();
const stable=(v:any):any=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):typeof v==='string'?qcpText(v).replace(/\s+/g,' '):v;
const limitNumber=(s:string)=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(qcpText(s))?String(Number(s)):s;
const comparableTest=(t:QCPTest)=>({...t,...Object.fromEntries((['specification','control'] as const).map(k=>[k,{...t[k],lower:limitNumber(t[k].lower),center:limitNumber(t[k].center),upper:limitNumber(t[k].upper)}]))});
export function latestQCP(plan:QCPPlan):QCPPlan{const sheet=plan.sheets[plan.sheets.length-1];return{...plan,sheets:sheet?[sheet]:[],codes:sheet?[...sheet.codes].sort():[],preferredSheet:sheet?.name||''}}
export const qcpCanonical=(input:QCPPlan)=>{const plan=latestQCP(input);return JSON.stringify(stable({...plan,sheets:plan.sheets.map(s=>({...s,tests:s.tests.map(comparableTest)}))}));};
export function qcpForCode(plan:QCPPlan,code:string):QCPPlan{plan=latestQCP(plan);const sheets=plan.sheets.filter(s=>s.codes.includes(qcpCode(code)));return{...plan,sheets,codes:[...new Set(sheets.flatMap(s=>s.codes))].sort(),preferredSheet:sheets.some(s=>s.name===plan.preferredSheet)?plan.preferredSheet:sheets[0]?.name||''}}
export function validateQCP(value:unknown):asserts value is QCPPlan{
 const p=value as QCPPlan;
 if(!p||p.version!==1||!Array.isArray(p.codes)||!p.codes.length||p.codes.length>30||p.codes.some(c=>typeof c!=='string'||!/^\w[\w.-]{1,79}$/.test(c))||new Set(p.codes).size!==p.codes.length||!Array.isArray(p.sheets)||!p.sheets.length||p.sheets.length>20)throw Error('أكواد أو أوراق خطة الجودة غير صالحة.');
 if(!p.sheets.some(s=>s.name===p.preferredSheet))throw Error('ورقة العرض غير موجودة.');
 for(const s of p.sheets){if(typeof s.name!=='string'||!s.name||s.name.length>100||!Array.isArray(s.codes)||!s.codes.length||s.codes.some(c=>!p.codes.includes(c))||!Array.isArray(s.metadata)||s.metadata.length>40||!Array.isArray(s.tests)||!s.tests.length||s.tests.length>500)throw Error('ورقة خطة الجودة غير مكتملة.');for(const m of s.metadata)if(typeof m.label!=='string'||typeof m.value!=='string')throw Error('بيانات تعريف الخطة غير صالحة.');for(const t of s.tests){for(const k of ['property','activity','characteristic','size','tolerance','unit','instrument','samples','frequency','recordMethod','responsible','conformity','nonConformity'])if(typeof(t as any)[k]!=='string'||(t as any)[k].length>8000)throw Error('بيانات الاختبار غير صالحة.');if(typeof t.property!=='string'||!t.property)throw Error('اسم الاختبار مطلوب.');for(const k of ['specification','control'] as const)if(!t[k]||['text','lower','center','upper'].some(x=>typeof(t[k] as any)[x]!=='string'))throw Error('حدود الاختبار غير صالحة.');} }
 if(JSON.stringify(p).length>300000)throw Error('الخطة أكبر من الحد المسموح.');
}
export function qcpChanges(before:QCPPlan|null,after:QCPPlan){
 after=latestQCP(after);before=before?latestQCP(before):null;
 const count=after.sheets.reduce((n,s)=>n+s.tests.length,0);if(!before)return{added:count,changed:0,removed:0,metadata:true};
 const rows=(p:QCPPlan)=>new Map(p.sheets.flatMap(s=>s.tests.map(t=>[s.name+'\n'+qcpText(t.property),JSON.stringify(stable(comparableTest(t)))] as const))),a=rows(before),b=rows(after);
 return{added:[...b.keys()].filter(k=>!a.has(k)).length,changed:[...b].filter(([k,v])=>a.has(k)&&a.get(k)!==v).length,removed:[...a.keys()].filter(k=>!b.has(k)).length,metadata:JSON.stringify(stable(before.sheets.map(s=>({name:s.name,codes:s.codes,metadata:s.metadata,extras:s.extras||[]}))))!==JSON.stringify(stable(after.sheets.map(s=>({name:s.name,codes:s.codes,metadata:s.metadata,extras:s.extras||[]}))))};
}
