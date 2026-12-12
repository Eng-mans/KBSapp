import {jsPDF} from 'jspdf';
import {PDFDocument,rgb,pushGraphicsState,popGraphicsState,rectangle,clip,endPath} from 'pdf-lib';
import assets from './operating-pdf-assets.json';
import original from './operating-original.json';
import type {Experiment,Stage} from './experiments-model';
import type {Material} from './materials-model';
import type {Formulation} from './formulations-model';
import {operatingChanged,rawQuantities,formulaChanges,changedNotes,exportBaseline} from './operating-changes';
import {injectionPieces,injectionRect,injectionNotes,mixingNotes,type Rect,type Piece} from './operating-layout';
export type OperatingExportMode='mixing'|'injection'|'all';
/** Keep the approved artwork, moving continuation rows into page one without losing fields. */
export async function operatingPDF(e:Experiment,materials:Material[],_mode:OperatingExportMode='all',currentBaseline?:Formulation|null){
 const quantities=rawQuantities(e.formula),changes=formulaChanges(e.formula,exportBaseline(e,currentBaseline));
 const result=await PDFDocument.create(),overlay=new jsPDF({unit:'pt',format:'letter',compress:true});
 result.setCreator('KBS Industrial');result.setProducer('KBS Operating PDF - layout 2');
 overlay.addFileToVFS('KBSArabic.ttf',assets.font);overlay.addFont('KBSArabic.ttf','KBSArabic','normal');overlay.setFont('KBSArabic');overlay.setCharSpace(0);
 const count=2+Math.max(0,Math.ceil(((e.formula?.lines.length||0)-15)/15));
 for(let i=0;i<count;i++){result.addPage([612,792]);if(i)overlay.addPage();}
 const images=await Promise.all(original.pages.map(data=>result.embedPng(data)));
 function artwork(page:number,piece:Piece){
  const target=result.getPage(page),[cx,cy,cx2,cy2]=piece.crop,[x,y,x2,y2]=piece.target,sx=(x2-x)/(cx2-cx),sy=(y2-y)/(cy2-cy);
  target.pushOperators(pushGraphicsState(),rectangle(x,792-y2,x2-x,y2-y),clip(),endPath());
  target.drawImage(images[piece.source],{x:x-cx*sx,y:792-y2-(792-cy2)*sy,width:612*sx,height:792*sy});target.pushOperators(popGraphicsState());
 }
 for(const p of injectionPieces)artwork(0,p);
 artwork(1,{source:2,crop:[0,0,612,792],target:[0,0,612,792]});
 for(let i=2;i<count;i++){artwork(i,{source:2,crop:[0,0,612,377.27],target:[0,0,612,377.27]});}
 function erase(page:number,r:Rect,color=rgb(1,1,1)){result.getPage(page).drawRectangle({x:r[0],y:792-r[3],width:r[2]-r[0],height:r[3]-r[1],color})}
 for(const [source,x,y,x2,y2]of original.clears){if(source===0||source===1){try{erase(0,injectionRect(source,[x,y,x2,y2]))}catch{/* Former page-only footer fragments are no longer present. */}}else if(source===2)erase(1,[x,y,x2,y2]);}
 for(let i=0;i<count;i++)erase(i,[245,755,375,787]);
 artwork(1,{source:3,crop:[0,154,612,177],target:[0,742,612,765]});
 // Never retain the printed sample "no change" or the old dotted note line behind entered notes.
 erase(0,injectionNotes);erase(1,mixingNotes);
 function write(page:number,rect:number[]|null|undefined,value:unknown,highlight=false){
  const v=String(value??'').trim();if(!v||!rect)return;overlay.setPage(page+1);const [x,y,x2,y2]=rect,w=x2-x-5,h=y2-y-3;let size=9,lines:string[]=[];
  for(;size>=5.5;size-=.5){overlay.setFontSize(size);lines=overlay.splitTextToSize(v,w);if(lines.length*size*1.1<=h)break;}
  if(size<5.5)throw new Error('النص أطول من خانته في النموذج المعتمد: '+v.slice(0,45)+'… اختصره قبل التصدير.');
  if(highlight){overlay.setFillColor(255,244,164);overlay.rect(x+1,y+1,x2-x-2,y2-y-2,'F');}
  overlay.setTextColor(0,0,0);overlay.text(lines,(x+x2)/2,(y+y2)/2-(lines.length-1)*size*.55+size*.32,{align:'center',lineHeightFactor:1.1});
 }
 function notes(page:number,rect:Rect,entries:{value:string;changed:boolean}[]){
  const nonempty=entries.filter(n=>n.value.trim());if(!nonempty.length)return;overlay.setPage(page+1);let size=9,rows:{value:string;changed:boolean}[]=[];
  for(;size>=5.5;size-=.5){overlay.setFontSize(size);rows=nonempty.flatMap(n=>(overlay.splitTextToSize(n.value,rect[2]-rect[0]-6) as string[]).map(value=>({value,changed:n.changed})));if(rows.length*size*1.15<=rect[3]-rect[1]-3)break;}
  if(size<5.5)throw Error('الملاحظات أطول من المساحة المتاحة في النموذج. اختصرها قبل التصدير حتى لا تُحذف منها بيانات.');
  const top=(rect[1]+rect[3])/2-rows.length*size*1.15/2;
  rows.forEach((row,i)=>{const y=top+i*size*1.15;if(row.changed){const width=Math.min(rect[2]-rect[0]-2,overlay.getTextWidth(row.value)+8);overlay.setFillColor(255,244,164);overlay.rect((rect[0]+rect[2]-width)/2,y,width,size*1.15,'F')}overlay.setTextColor(0,0,0);overlay.text(row.value,(rect[0]+rect[2])/2,y+size*.83,{align:'center'})});
 }
 const sourceCell=(page:number,source:number,table:number,row:number,col:number,value:unknown,highlight=false)=>{const r=original.tables[source]?.[table]?.[row]?.[col];write(page,r?(source<2?injectionRect(source,r as Rect):r):null,value,highlight)};
 const injection=(source:number,table:number,row:number,col:number,value:unknown,highlight=false)=>sourceCell(0,source,table,row,col,value,highlight);
 const cell=(table:number,row:number,col:number,value:unknown,highlight=false)=>sourceCell(1,2,table,row,col,value,highlight);
 const op=(s:Stage,k:string,col='during')=>e.stages[s]?e.operating[s+'-'+k]?.[col]||'':'';
 const changed=(s:Stage,k:string)=>operatingChanged(op(s,k,'before'),op(s,k));
 const m=e.materialSnapshots?.find(x=>x.id===e.targetMaterialId)||materials.find(x=>x.id===e.targetMaterialId);
 [e.date,m?.name||e.orderMaterialName||e.targetLabel,m?.grade||'',m?.company||e.orderSupplier].forEach((v,i)=>injection(0,1,i,1,v));
 injection(0,1,4,1,e.size);injection(0,1,4,3,op('injection','machine'),changed('injection','machine'));
 write(0,[220,132,334,150],e.plant);write(0,[412,132,476,150],e.number);
 const keys=['cycle','cooling','holdPressure','holdTime','torquePeak','torqueMean','plasticTime','plasticSpeed','backPressure','stroke','injectionTime'];
 for(const [i,key] of keys.entries())for(const [col,phase] of [[0,'during'],[5,'before']] as const)injection(0,2,i+2,col,op('injection',key,phase),phase==='during'&&changed('injection',key));
 for(const [row,k] of [[13,'S'],[14,'V']] as const)for(let i=0;i<5;i++)for(const [col,phase]of [[0,'during'],[5,'before']] as const){const key='injection'+k+(i+1);injection(0,2,row,col+i,op('injection',key,phase),phase==='during'&&changed('injection',key));}
 for(const [row,key]of [[15,'injectionPressure'],[16,'clamp'],...[1,2,3,4,5,6,7].map(i=>[16+i,'barrel'+i]),[24,'nozzle'],[25,'mold1'],[26,'mold2'],[27,'mold3']] as [number,string][])for(const [col,phase]of [[0,'during'],[5,'before']] as const)injection(0,2,row,col,op('injection',key,phase),phase==='during'&&changed('injection',key));
 for(const [row,key]of [[0,'mold4'],[1,'pieceWeight']] as const)for(const [col,phase]of [[0,'during'],[1,'before']] as const)injection(1,1,row,col,op('injection',key,phase),phase==='during'&&changed('injection',key));
 notes(0,injectionNotes,changedNotes(op('injection','notes','text'),op('injection','notes','before')));
 for(let i=0;i<(e.formula?.lines.length||0);i++){
  const l=e.formula!.lines[i],m=e.materialSnapshots?.find(m=>m.id===l.materialId)||materials.find(m=>m.id===l.materialId),page=i<15?1:2+Math.floor((i-15)/15),diff=changes[i];
  [m?.name||l.name,m?.grade||l.grade||'',quantities[i]].forEach((v,c)=>sourceCell(page,2,1,i%15+1,c*2,v,diff.added||[diff.name,diff.grade,diff.quantity][c]));
 }
 // The saved recipe quantities, not calculator output; preserve the real recipe unit.
 for(let page=1;page<count;page++){const r=original.tables[2][1][0][4] as Rect;erase(page,[r[0]+1,r[1]+1,r[2]-1,r[3]-1],rgb(1,.95,.8));sourceCell(page,2,1,0,4,'Quantity ('+(e.formula?.unit||'kg')+')');}
 for(const [c,key]of [[0,'mixTemp'],[1,'time'],[3,'load'],[5,'coolTemp']] as const)cell(1,18,c,op('mixing',key),changed('mixing',key));
 write(1,[414,378,508,394],op('mixing','machine'),changed('mixing','machine'));
 for(const [row,phase] of [[2,'before'],[3,'during']] as const)for(let i=0;i<8;i++){const key=i===7?'adapter':'zone'+(i+1);cell(2,row,i+2,op('pelletizing',key,phase),phase==='during'&&changed('pelletizing',key));}
 for(const [row,phase]of [[4,'before'],[5,'during']] as const)cell(2,row,2,op('pelletizing','die',phase),phase==='during'&&changed('pelletizing','die'));
 for(const [row,phase]of [[2,'before'],[3,'during']] as const)for(const [i,key]of ['tm','pressure','speed','feeding','load','','cutting'].entries())if(key)cell(3,row,i+1,op('pelletizing',key,phase),phase==='during'&&changed('pelletizing',key));
 write(1,[156,460,203,488],op('pelletizing','machine'),changed('pelletizing','machine'));
 notes(1,mixingNotes,(['mixing','pelletizing'] as Stage[]).flatMap(s=>changedNotes(op(s,'notes','text'),op(s,'notes','before'))));
 const layer=await PDFDocument.load(overlay.output('arraybuffer'));
 for(let i=0;i<count;i++){const page=result.getPage(i),[ink]=await result.embedPages([layer.getPage(i)]);page.drawPage(ink);page.drawText('Page '+(i+1)+' of '+count,{x:275,y:18,size:10});}
 return result.save();
}
export async function exportOperatingPDF(e:Experiment,materials:Material[],mode:OperatingExportMode='all',baseline?:Formulation|null){const bytes=await operatingPDF(e,materials,mode,baseline);const url=URL.createObjectURL(new Blob([bytes as BlobPart],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download='KBS-Operating-'+e.number.replace(/[^a-zA-Z0-9_-]/g,'-')+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);return bytes;}
