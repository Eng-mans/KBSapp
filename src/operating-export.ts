import template from './operating-template.json';
import {Experiment} from './experiments-model';
import {Material} from './materials-model';
import {batchQuantities} from './formulations-model';
const enc=new TextEncoder();
const decode=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const xmlEscape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const fill=(s:string,values:Record<string,string>)=>s.replace(/\{\{([^}]+)\}\}/g,(_,k)=>xmlEscape(values[k]??''));
function crc32(bytes:Uint8Array){let crc=0xffffffff;for(const b of bytes){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}return (crc^0xffffffff)>>>0;}
// Stored ZIP keeps every original OOXML part unchanged except the populated document XML.
export function zipParts(files:Record<string,Uint8Array>){const chunks:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0;for(const [name,data] of Object.entries(files)){const n=enc.encode(name),crc=crc32(data),local=new Uint8Array(30+n.length),v=new DataView(local.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);local.set(n,30);chunks.push(local,data);const c=new Uint8Array(46+n.length),cv=new DataView(c.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);c.set(n,46);central.push(c);offset+=local.length+data.length;}const size=central.reduce((n,c)=>n+c.length,0),end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,size,true);v.setUint32(16,offset,true);const all=[...chunks,...central,end],out=new Uint8Array(offset+size+22);let pos=0;for(const a of all){out.set(a,pos);pos+=a.length}return out;}
export function operatingDocument(e:Experiment,materials:Material[],weight:number){
 if(!e.stages.mixing&&!e.stages.pelletizing)throw new Error('اختر الخلط أو التحبيب أولًا.');
 const batch=e.formula?batchQuantities(e.formula,weight):null;
 if(e.formula&&!batch)throw new Error('أكمل كميات الخلطة وأدخل وزن دفعة موجبًا قبل التصدير.');
 const format=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:4});
 const rows=(e.formula?.lines||[]).map((l,i)=>{const m=e.materialSnapshots?.find(m=>m.id===l.materialId)||materials.find(m=>m.id===l.materialId);return fill(template.rowTemplate,{QTY:batch?format(batch[i].kilograms):'',GRADE:m?.grade||l.grade||'',NAME:m?.name||l.name});});
 if(!rows.length)rows.push(fill(template.rowTemplate,{QTY:'',GRADE:'',NAME:''}));
 const values:Record<string,string>={PRODUCT:[e.product,e.size].filter(Boolean).join(' · '),DATE:e.date,PLANT:e.plant,NUMBER:e.number,MIX_MACHINE:e.stages.mixing?(e.operating['mixing-machine']?.during||''):'',PEL_MACHINE:e.stages.pelletizing?(e.operating['pelletizing-machine']?.during||''):'',NOTES:[e.stages.mixing?e.operating['mixing-notes']?.text:'',e.stages.pelletizing?e.operating['pelletizing-notes']?.text:'',e.formula?'Batch: '+format(weight)+' kg':''].filter(Boolean).join(' | ')};
 for(const [token,key] of [['COOL','coolTemp'],['LOAD','load'],['TIME','time'],['MIX_TEMP','mixTemp']])values[token]=e.stages.mixing?e.operating['mixing-'+key]?.during||'':'';
 for(const phase of ['before','during'])for(const k of [...Array.from({length:7},(_,i)=>'zone'+(i+1)),'adapter','die','tm','pressure','speed','feeding','load','rate','cutting'])values['PEL_'+k+'_'+phase]=e.stages.pelletizing?e.operating['pelletizing-'+k]?.[phase]||'':'';
 const files:Record<string,Uint8Array>={};for(const [n,s] of Object.entries(template.files))files[n]=decode(s);
 let xml=new TextDecoder().decode(files['word/document.xml']);xml=xml.replace(template.rowMarker,rows.join(''));files['word/document.xml']=enc.encode(fill(xml,values));return zipParts(files);
}
export function exportOperating(e:Experiment,materials:Material[],weight:number){const bytes=operatingDocument(e,materials,weight);const u=URL.createObjectURL(new Blob([bytes as BlobPart],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}));const a=document.createElement('a');a.href=u;a.download='KBS-Mixing-Pelletizing-'+e.number.replace(/[^a-zA-Z0-9_-]/g,'-')+'.docx';a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);}
