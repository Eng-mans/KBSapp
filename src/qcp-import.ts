import * as XLSX from 'xlsx';
import {qcpText,qcpCode,validateQCP,type QCPPlan,type QCPSheet,type QCPTest,type QCPLimits} from './qcp-model';
const label=(s:string)=>qcpText(s).replace(/[\s:：]/g,'').replace(/[أإآ]/g,'ا').toLowerCase();
export function parseQCP(input:ArrayBuffer|Uint8Array):QCPPlan{
 if(!input.byteLength||input.byteLength>2*1024*1024)throw Error('اختر ملف Excel غير فارغ بحجم لا يزيد عن 2 MB.');
 const wb=XLSX.read(input,{type:'array',cellText:true,cellDates:false,sheetRows:520}),sheets:QCPSheet[]=[];
 for(const name of wb.SheetNames.slice(-1)){const sheet=wb.Sheets[name];if(!sheet['!ref'])throw Error('آخر ورقة في الملف فارغة؛ لم تتغير الخطة الحالية.');const range=XLSX.utils.decode_range(sheet['!ref']);if(range.e.c>100)throw Error('عدد أعمدة الملف غير متوقع.');
 const raw=(r:number,c:number)=>{const v=sheet[XLSX.utils.encode_cell({r,c})];if(v?.t==='e'||v?.f&&v.v===undefined)throw Error('راجع حسابات الخلية '+XLSX.utils.encode_cell({r,c})+' في '+name+' ثم احفظ الملف.');return qcpText(v?.w??v?.v??'')};
 const merged=(r:number,c:number)=>(sheet['!merges']||[]).find(m=>r>=m.s.r&&r<=m.e.r&&c>=m.s.c&&c<=m.e.c);
 const cell=(r:number,c:number)=>{const m=merged(r,c);return m?raw(m.s.r,m.s.c):raw(r,c)};
 let header=-1;for(let r=0;r<=Math.min(range.e.r,40);r++)if(Array.from({length:range.e.c+1},(_,c)=>label(raw(r,c))).some(x=>x==='النشاط'||x==='activity')){header=r;break}if(header<0)throw Error('آخر ورقة في الملف ليست خطة QCP قابلة للقراءة؛ لم تتغير الخطة الحالية.');
 const top=(needle:string)=>{for(let c=0;c<=range.e.c;c++)if(label(raw(header,c)).includes(needle))return c;return -1};
 const second=(needle:string)=>{for(let c=0;c<=range.e.c;c++)if(label(raw(header+1,c)).includes(needle))return c;return -1};
 const cols={property:top('خصائصالتحكم'),activity:top('النشاط'),characteristic:top('مواصفاتوسائلالتحكم'),size:second('size'),specification:top('حدودالمواصفات'),control:top('حدودالتحكم'),tolerance:top('السماحية'),unit:top('وحدةالقياس'),instrument:top('اجهزة'),samples:top('العينات'),frequency:top('frequency'),recordMethod:top('طريقةالتسجيل'),responsible:top('المسئول'),conformity:second('عندالمطابقة'),nonConformity:second('عندعدمالمطابقة')};
 // "Size" in the sampling column is not the product-size column: match its exact header.
 for(let c=0;c<=range.e.c;c++)if(label(raw(header+1,c))==='size')cols.size=c;
 if(Object.entries(cols).some(([key,c])=>c<0&&key!=='specification')||cols.specification<0&&cols.control<0)throw Error('تعذر تحديد جميع أعمدة الخطة في ورقة «'+name+'». لم يتم حفظ بيانات.');
 const metadata:{label:string;value:string}[]=[];for(let r=0;r<header;r++){const filled=Array.from({length:range.e.c+1},(_,c)=>({c,text:raw(r,c)})).filter(x=>x.text);for(let i=0;i<filled.length;i++){const current=filled[i];if(/[:：]$/.test(current.text)||/^(?:اسم|إسم|كود|رقم|تاريخ|إعداد|اعداد|اعتماد|إعتماد|مراجعة)/.test(current.text)){const next=filled[i+1];const nextIsLabel=next&&(/[:：]$/.test(next.text)||/^(?:اسم|إسم|كود|رقم|تاريخ|إعداد|اعتماد|مراجعة)/.test(next.text));metadata.push({label:current.text.replace(/[:：]\s*$/,''),value:next&&!nextIsLabel?next.text:''});if(next&&!nextIsLabel)i++}}}
 const codeField=metadata.filter(m=>label(m.label).includes('كودالمنتج')).map(m=>m.value).join(' '),codes=[...new Set((codeField.match(/[A-Za-z]{2,8}\d{4,12}/g)||[]).map(qcpCode))].sort();if(!codes.length)throw Error('لم يُحدد كود الخامة داخل ورقة «'+name+'».');
 const limits=(r:number,c:number):QCPLimits=>{if(c<0)return{text:'',lower:'',center:'',upper:''};const m=merged(r,c);return m&&m.s.c===c&&m.e.c>=c+2?{text:cell(r,c),lower:'',center:'',upper:''}:{text:'',lower:cell(r,c),center:cell(r,c+1),upper:cell(r,c+2)}};
 const tests:QCPTest[]=[];for(let r=header+2;r<=range.e.r;r++){const property=raw(r,cols.property);if(!property)continue;if(/^[-_–—]+$/.test(property)){const values=[cols.specification,cols.control].filter(c=>c>=0).flatMap(c=>[raw(r,c),raw(r,c+1),raw(r,c+2)]);if(values.some(v=>v&&!/^[-_–—]+$/.test(v)))throw Error('يوجد بند بحدود مسجلة دون اسم واضح في «'+name+'».');continue}const t:any={property,specification:limits(r,cols.specification),control:limits(r,cols.control)};for(const [key,c]of Object.entries(cols))if(!['property','specification','control'].includes(key))t[key]=cell(r,c);tests.push(t)}
 if(!tests.length)throw Error('لا توجد اختبارات قابلة للقراءة في «'+name+'».');const keys=tests.map(t=>label(t.property));if(new Set(keys).size!==keys.length)throw Error('يوجد اسم اختبار مكرر في «'+name+'»؛ راجع الملف قبل الاستيراد.');const extras:{cell:string;value:string}[]=[];for(let r=header+2;r<=range.e.r;r++)if(!raw(r,cols.property))for(let c=0;c<=range.e.c;c++){const value=raw(r,c);if(value)extras.push({cell:XLSX.utils.encode_cell({r,c}),value})}sheets.push({name,codes,metadata,tests,...(extras.length?{extras}:{})});
 }
 if(!sheets.length)throw Error('لم توجد ورقة Quality Control Plan بالتنسيق المتوقع.');
 const plan:QCPPlan={version:1,codes:[...new Set(sheets.flatMap(s=>s.codes))].sort(),sheets,preferredSheet:sheets[sheets.length-1].name};validateQCP(plan);return plan;
}
