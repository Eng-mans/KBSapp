import {workspaceSections} from './access-model';
export const rdSections=['الخامات','الخلطات','التجارب','مشاريع'] as const;
export type Page='الرئيسية'|'R&D'|typeof rdSections[number]|'الإنتاج'|'الجودة'|'الإعدادات';
export const primarySections=['R&D','الإنتاج','الجودة'] as const;
export function isResearchPage(page:string){return page==='R&D'||rdSections.some(s=>s===page)}
export function canVisit(page:string,allowed:readonly string[]):boolean{
 if(page==='الإعدادات')return true;
 if(page==='R&D')return rdSections.some(name=>canVisit(name,allowed));
 const section=workspaceSections.find(s=>s.name===page);
 return !!section&&allowed.includes(section.id);
}
export function activePrimary(page:string){return isResearchPage(page)?'R&D':page}
export function firstPage(allowed:readonly string[]):Page{
 return canVisit('الرئيسية',allowed)?'الرئيسية':primarySections.find(p=>canVisit(p,allowed))||'الإعدادات';
}
