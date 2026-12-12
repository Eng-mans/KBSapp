const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'..');const load=n=>JSON.parse(fs.readFileSync(path.join(root,'src',n+'.json'),'utf8'));
const {batchQuantities,quantitiesReady,validateFormula}=require('./helpers/load-ts.cjs')('src/formulations-model.ts');
const {materialAccess}=require('./helpers/load-ts.cjs')('src/permissions.ts');
const {planImport}=require('./helpers/load-ts.cjs')('src/materials-model.ts');
const {checkRevision}=require('./helpers/load-ts.cjs')('src/cloud-model.ts');
const excel=load('excel-formulations'),pdf=load('pdf-formulations'),materials=load('materials-data'),photos=load('material-photos'),pending=load('pending-photos');
const all=[...pdf,...excel];assert.equal(pdf.length,39);assert.equal(excel.length,12);assert.equal(new Set(all.map(f=>f.id)).size,51);assert.equal(new Set(pdf.map(f=>f.sourcePage)).size,25);
const white=pdf.find(f=>f.id==='pdf-01-1');const batch=batchQuantities(white,500);assert(batch);assert(Math.abs(batch.reduce((n,l)=>n+l.kilograms,0)-500)<1e-9);assert(Math.abs(batch.reduce((n,l)=>n+l.percent,0)-100)<1e-9);assert(Math.abs(white.lines.reduce((n,l)=>n+l.quantity,0)-119.617)<1e-9);
assert.equal(white.lines.find(l=>l.code==='RLU100001').quantity,1);assert.equal(excel[0].lines.find(l=>l.code==='RLU100001').quantity,1.25);
assert.equal(batchQuantities(white,0),null);assert.equal(batchQuantities(white,NaN),null);
const ambiguous=excel[0];assert.equal(quantitiesReady(ambiguous),false);assert.equal(batchQuantities(ambiguous,100),null);
const dated=excel.find(f=>f.id==='excel-06').lines.find(l=>l.name==='Parraffin Oil');assert.equal(dated.quantity,null);assert(dated.quantityText.includes('1900'));
const rangeFormula=pdf.find(f=>f.id==='pdf-13-1');assert.equal(batchQuantities(rangeFormula,100),null);const chosen=structuredClone(rangeFormula);chosen.lines.at(-1).quantity=5;assert(batchQuantities(chosen,100));chosen.lines.at(-1).quantity=11;assert.equal(batchQuantities(chosen,100),null);
assert(validateFormula({...white,code:''},materials));assert(validateFormula({...white,lines:[{...white.lines[0],quantity:-1}]},materials));assert.equal(validateFormula({...white,status:'مراجعة'},materials),'');
for(const f of all)for(const l of f.lines){if(l.materialId)assert(materials.some(m=>m.id===l.materialId));assert(l.quantity===null||Number.isFinite(l.quantity));assert(l.candidateIds.every(id=>materials.some(m=>m.id===id)));}
for(const [id,images] of Object.entries(photos)){assert(materials.some(m=>m.id===id));assert(images.length<=4);assert.equal(new Set(images.map(p=>p.id)).size,images.length);for(const image of images)assert(fs.existsSync(path.join(root,'public',image.src)));}
for(const p of pending)assert(fs.existsSync(path.join(root,'public',p.photo.src)));
const old={...materials[0],photos:[{id:'user-upload',src:'data:image/jpeg;base64,abcd',label:'صورة مخصصة'}]};const replacement={...old,name:old.name+' updated'};delete replacement.photos;const result=planImport([old],[replacement]);assert.deepEqual(result.result[0].photos,old.photos);
assert.equal(materialAccess('viewer@example.com','viewer',{role:'viewer',workspaceOwnerUid:'owner',sections:['materials']},'formulations').canRead,false);assert.equal(materialAccess('viewer@example.com','viewer',{role:'viewer',workspaceOwnerUid:'owner',sections:['formulations']},'formulations').canRead,true);assert.equal(materialAccess('viewer@example.com','viewer',{}).admin,false);assert.throws(()=>checkRevision(2,1));
console.log('51 recipes, 25 PDF pages, source differences, batch totals, ambiguous quantities, references, images, photo preservation and section access: passed.');
