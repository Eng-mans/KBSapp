export const qualityCategories=[['resin','ريزن'],['filler','فلر'],['stabilizer','مثبت'],['pigment','ألوان وTiO₂'],['modifier','محسنات صدم وتشغيل'],['lubricant','زيوت ومزلقات'],['masterbatch','ماستر باتش'],['other','أخرى']] as const;
export const qualityFactories=['Fitting','PVC','PO'] as const;
export type LookupInput={grade:string;mode:'exact'|'assist'|'search'|'select'|'update';id?:string;version?:string;changes?:{name:string;company:string;origin:string;status:'approved'|'excluded'|'unapproved'};category?:string;factory?:string;company?:string};
export type LookupMaterial={id:string;grade:string;name:string;company:string;origin:string;category:string;application:string;excluded?:boolean;approvalStatus?:string;qualityAliases?:string[];qualityFactories?:string[];qualityCategory?:string;photos?:{src:string;label:string}[]};
export type LookupCard={grade:string;name:string;company:string;origin:string;status:'approved'|'excluded'|'unapproved';photos:{src:string;label:string}[]};
export type LookupHint={id:string;grade:string;name:string;company:string};
export type LookupResult={kind:'exact'|'suggestion'|'ambiguous'|'missing'|'hints';hints?:LookupHint[];hasMore?:boolean;editor?:{id:string;version:string};card?:LookupCard;checkedAt?:string};
export const normalizeGrade=(value:string)=>value.normalize('NFC').replace(/[٠-٩۰-۹]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.includes(c)?'٠١٢٣٤٥٦٧٨٩'.indexOf(c):'۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).trim().toUpperCase();
export function validateLookup(value:unknown):LookupInput{
 if(!value||typeof value!=='object')throw new Error('أدخل الجريد كاملًا.');const r=value as Record<string,unknown>;
 if(typeof r.grade!=='string'||typeof r.mode!=='string'||!['exact','assist','search','select','update'].includes(r.mode)||Object.keys(r).some(k=>!['grade','mode','category','factory','company','id','version','changes'].includes(k)))throw new Error('بيانات البحث غير صحيحة.');
 const grade=normalizeGrade(r.grade);if(grade.length<(r.mode==='search'||r.mode==='select'||r.mode==='update'?2:3)||grade.length>100||/[\u0000-\u001f<>*?]/.test(grade))throw new Error(r.mode==='search'||r.mode==='select'||r.mode==='update'?'اكتب حرفين أو رقمين على الأقل من الجريد.':'اكتب الجريد كاملًا، بحد أدنى 3 أحرف أو أرقام.');
 if((r.mode==='select'||r.mode==='update')&&(typeof r.id!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(r.id)))throw new Error('اختر الخامة من نتائج البحث.');
 if(!['select','update'].includes(r.mode)&&r.id!==undefined)throw new Error('بيانات الاختيار غير صحيحة.');
 if(r.mode==='update'){
  const c=r.changes as Record<string,unknown>;if(typeof r.version!=='string'||r.version.length>100||!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).length!==4||Object.keys(c).some(k=>!['name','company','origin','status'].includes(k))||typeof c.name!=='string'||!c.name.trim()||c.name.length>300||typeof c.company!=='string'||c.company.length>300||typeof c.origin!=='string'||c.origin.length>150||!['approved','excluded','unapproved'].includes(String(c.status)))throw new Error('راجع بيانات الخامة وحالة الاعتماد.');
 }else if(r.changes!==undefined||r.version!==undefined)throw new Error('بيانات الطلب غير صحيحة.');
 for(const k of ['company','category','factory'])if(r[k]!==undefined&&(typeof r[k]!=='string'||(r[k] as string).length>100))throw new Error('بيانات البحث غير صحيحة.');
 if(r.mode==='assist'&&(grade.length<5||!qualityCategories.some(c=>c[0]===r.category)||!qualityFactories.includes(r.factory as typeof qualityFactories[number])))throw new Error('للبحث المساعد: اكتب 5 أحرف أو أرقام على الأقل، وحدد نوع الخامة والمصنع.');
 return {grade,mode:r.mode as LookupInput['mode'],...(['select','update'].includes(r.mode)?{id:r.id as string}:{}),...(r.mode==='update'?{version:r.version as string,changes:r.changes as LookupInput['changes']}:{}),...(r.mode==='assist'?{category:r.category as string,factory:r.factory as string}:{}),...(typeof r.company==='string'&&r.company.trim()?{company:r.company.trim()}: {})};
}
export function oneEdit(a:string,b:string){
 if(a===b||Math.abs(a.length-b.length)>1||Math.min(a.length,b.length)/Math.max(a.length,b.length)<.8)return false;
 let i=0,j=0,edits=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++edits>1)return false;if(a.length<=b.length)j++;if(a.length>=b.length)i++}return edits+(i<a.length||j<b.length?1:0)===1;
}
export function lookupGrades(r:LookupMaterial){return [...new Set([r.grade,...(r.qualityAliases||[])].filter(v=>typeof v==='string'&&v.trim()).map(normalizeGrade))]}
export function categoryOf(r:LookupMaterial){
 if(qualityCategories.some(c=>c[0]===r.qualityCategory))return r.qualityCategory;
 const s=normalizeGrade(r.category);if(/RESIN|ريزن|راتنج/.test(s))return 'resin';if(/FILLER|فلر|حشو/.test(s))return 'filler';if(/STABILI|مثبت/.test(s))return 'stabilizer';if(/TIO2|TIO₂|PIGMENT|صبغ|ألوان|الوان/.test(s))return 'pigment';if(/MODIFI|PROCESSING|محسن/.test(s))return 'modifier';if(/LUBRIC|مزلق|زيوت/.test(s))return 'lubricant';if(/^(MB|MASTERBATCH)$|ماستر/.test(s))return 'masterbatch';return 'other';
}
export function factoriesOf(r:LookupMaterial){
 if(r.qualityFactories?.length)return r.qualityFactories.filter(f=>qualityFactories.includes(f as typeof qualityFactories[number]));
 const s=normalizeGrade(r.application);return qualityFactories.filter(f=>f==='Fitting'?/FITTING|مصنع الوصلات/.test(s):f==='PVC'?/مصنع\s+PVC|PVC\s+FACTORY/.test(s):/مصنع\s+PO\b|PO\s+FACTORY/.test(s));
}
export function matchLookup(rows:LookupMaterial[],input:LookupInput){
 const filtered=rows.filter(r=>r.id!=='_state'&&(!input.company||normalizeGrade(r.company)===normalizeGrade(input.company)));
 const exact=filtered.filter(r=>lookupGrades(r).includes(input.grade));if(exact.length)return {kind:exact.length===1?'exact':'ambiguous',row:exact.length===1?exact[0]:undefined} as const;
 if(input.mode==='exact')return {kind:'missing'} as const;
 const candidates=filtered.filter(r=>categoryOf(r)===input.category&&factoriesOf(r).includes(input.factory!)&&lookupGrades(r).some(g=>oneEdit(input.grade,g)));
 return candidates.length===1?{kind:'suggestion',row:candidates[0]} as const:{kind:candidates.length?'ambiguous':'missing'} as const;
}
export function publicCard(r:LookupMaterial,excluded:boolean):LookupCard{
 const photos=(r.photos||[]).filter(p=>typeof p.src==='string'&&(p.src.startsWith('data:image/jpeg;base64,')||p.src.startsWith('data:image/png;base64,')||p.src.startsWith('data:image/webp;base64,')||/^https:\/\//i.test(p.src))&&!p.src.includes('/material-images/')).slice(0,4).map(p=>({src:p.src,label:typeof p.label==='string'?p.label.slice(0,150):''}));
 return {grade:r.grade,name:r.name,company:r.company,origin:r.origin,status:excluded?'excluded':r.approvalStatus==='غير معتمدة'?'unapproved':'approved',photos};
}

export function searchGradeHints(rows:LookupMaterial[],input:LookupInput){
 const matching=rows.filter(r=>r.id!=='_state'&&lookupGrades(r).some(g=>g.includes(input.grade))&&(!input.company||normalizeGrade(r.company)===normalizeGrade(input.company)));
 const rank=(r:LookupMaterial)=>lookupGrades(r).includes(input.grade)?0:lookupGrades(r).some(g=>g.startsWith(input.grade))?1:2;
 matching.sort((a,b)=>rank(a)-rank(b)||a.grade.localeCompare(b.grade)||a.company.localeCompare(b.company)||a.id.localeCompare(b.id));
 return {hints:matching.slice(0,20).map(r=>({id:r.id,grade:r.grade,name:r.name,company:r.company})),hasMore:matching.length>20};
}
