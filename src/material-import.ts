import {materialLabels as labels} from './MaterialRecord';
import * as XLSX from 'xlsx';
import {Material,Field,fields} from './materials-model';
const blank=():Material=>({id:'material-'+crypto.randomUUID(),category:'Others',links:{},...Object.fromEntries(fields.map(f=>[f,'']))} as Material);
const safeURL=(v:string)=>{try{const u=new URL(v);return u.protocol==='https:'||u.protocol==='http:'?u.href:null}catch{return null}};
export function readExcel(bytes:ArrayBuffer):Material[]{
 const wb=XLSX.read(bytes,{type:'array',cellDates:false,cellNF:true});const sheet=wb.Sheets[wb.SheetNames.find(n=>n==='Raw Materials')||wb.SheetNames[0]];
 const range=XLSX.utils.decode_range(sheet['!ref']||'A1');let header=-1;const map:Partial<Record<Field,number>>={};
 const aliases:Record<string,Field>={'material code':'code','material':'name','company':'company','grades':'grade','origin':'origin','application':'application','notes':'notes','تاريخ الألغاء / الأضافة':'change','tds 1':'tds1','tds 2':'tds2','sds 1':'sds1','sds 2':'sds2'};
 for(let r=range.s.r;r<=Math.min(range.e.r,20);r++){
  for(let c=range.s.c;c<=range.e.c;c++){const v=String(sheet[XLSX.utils.encode_cell({r,c})]?.v||'').trim().toLowerCase();if(aliases[v])map[aliases[v]]=c}
  if(map.code!==undefined&&map.name!==undefined){header=r;break}
 }
 if(header<0)throw new Error('لم أجد أعمدة Material Code وMaterial. استخدم ملف الخامات بنفس رؤوس الأعمدة الأصلية.');
 if(map.company===undefined||map.grade===undefined)throw new Error('يلزم وجود Company وGrades للمطابقة الصحيحة.');
 const missing=fields.filter(f=>map[f]===undefined);if(missing.length)throw new Error('أعمدة مفقودة: '+missing.map(f=>labels[f]).join('، ')+'. استخدم نفس بنية الملف الأصلي لحماية البيانات.');
 let category='';const rows:Material[]=[];
 for(let r=header+1;r<=range.e.r;r++){
  const item=blank();item.sourceRow=r+1;const occupied=fields.filter(f=>map[f]!==undefined&&sheet[XLSX.utils.encode_cell({r,c:map[f]!})]?.v!==undefined);
  if(!occupied.length)continue;
  for(const f of fields){if(map[f]===undefined)continue;const cell=sheet[XLSX.utils.encode_cell({r,c:map[f]!})];if(!cell)continue;item[f]=cell.t==='e'?(cell.w||'#VALUE!'):cell.v instanceof Date?cell.v.toISOString():String(cell.v??'').trim();if(typeof cell.v==='number'&&XLSX.SSF.is_date(cell.z||'')){const d=XLSX.SSF.parse_date_code(cell.v);if(d)item[f]=`${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`;}if(cell.l?.Target&&safeURL(cell.l.Target))item.links[f]=cell.l.Target}
  if(item.code&&!fields.slice(1).some(f=>item[f])){category=item.code;continue}
  if(item.code.trim().toLowerCase()==='material code')continue;
  item.category=category||'Others';rows.push(item);
 }
 if(!rows.length)throw new Error('الملف لا يحتوي سجلات خامات.');return rows;
}
