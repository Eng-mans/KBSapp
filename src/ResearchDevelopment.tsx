import SectionPortal from './SectionPortal';
import {Box,FlaskConical,Microscope,FolderKanban,ArrowRight} from 'lucide-react';
import {canVisit,rdSections,type Page} from './navigation-model';
import {useWorkspaceAccess} from './workspace-access';
const icons=[Box,FlaskConical,Microscope,FolderKanban];
const notes=['الخامات والجريدات والبيانات الفنية','خلطات المصانع والتركيبات','التجارب وظروف التشغيل والنتائج','التحسين والتطوير وحل المشكلات'];
export function ResearchNavigation({page,onNavigate}:{page:Page;onNavigate:(page:Page)=>void}){
 const ws=useWorkspaceAccess();
 return <nav className="researchSubnav" aria-label="أقسام البحوث والتطوير"><button onClick={()=>onNavigate('R&D')}><ArrowRight size={17}/><bdi>R&D</bdi></button>{rdSections.map((name,i)=>{const Icon=icons[i];return canVisit(name,ws.access.sections)&&<button key={name} aria-current={page===name?'page':undefined} className={page===name?'selected':''} onClick={()=>onNavigate(name)}><Icon size={17}/>{name}</button>})}</nav>;
}
export default function ResearchDevelopment({onNavigate}:{onNavigate:(page:Page)=>void}){
 const ws=useWorkspaceAccess();
 return <section className="researchWelcome"><div className="dashboardSectionHeading"><div><small>RESEARCH & DEVELOPMENT</small><h2>البحوث والتطوير</h2></div></div><div className="kbsPortalGrid">{rdSections.map((name,i)=>canVisit(name,ws.access.sections)&&<SectionPortal key={name} label={name} icon={icons[i]} description={notes[i]} onClick={()=>onNavigate(name)}/>)}</div></section>;
}
