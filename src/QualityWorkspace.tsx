import {recordTarget} from './record-target';
import {useWorkspaceAccess} from './workspace-access';
import QualityFormulations from './QualityFormulations';
import QualityMaterials from './QualityMaterials';
import SectionPortal from './SectionPortal';
import {useState,type ReactNode} from 'react';
import {FileText,FlaskConical,Box,ArrowRight} from 'lucide-react';
const sections=[{id:'reports',label:'تقارير',note:'تقارير الجودة والنتائج',Icon:FileText},{id:'formulas',label:'خلطات',note:'جودة الخلطات',Icon:FlaskConical},{id:'materials',label:'خامات',note:'جودة الخامات',Icon:Box}] as const;
type View='home'|typeof sections[number]['id'];
export default function QualityWorkspace({children,onTabChange}:{children:ReactNode;onTabChange:()=>void}){
 const ws=useWorkspaceAccess();const allowed=sections.filter(s=>ws.canView('quality.'+({reports:'reports',formulas:'formulas',materials:'materials'}[s.id])));
 const [view,setView]=useState<View>(()=>recordTarget()?.kind==='qualityReports'?'reports':'home');
 function go(next:View){if((next==='home'||allowed.some(s=>s.id===next))&&next!==view){onTabChange();setView(next);window.scrollTo({top:0,behavior:'instant'})}}
 const selected=allowed.find(s=>s.id===view);const current=selected?view:'home';
 return <div className="qualityWorkspace">{current==='home'?<section className="researchWelcome"><div className="dashboardSectionHeading"><div><small>QUALITY</small><h2>الجودة</h2></div></div><div className="kbsPortalGrid">{allowed.map(({id,label,note,Icon})=><SectionPortal key={id} label={label} icon={Icon} description={note} onClick={()=>go(id)}/>)}</div></section>:<><nav className="researchSubnav" aria-label="أقسام الجودة"><button onClick={()=>go('home')}><ArrowRight size={17}/>الجودة</button>{allowed.map(({id,label,Icon})=><button key={id} className={view===id?'selected':''} aria-current={view===id?'page':undefined} onClick={()=>go(id)}><Icon size={17}/>{label}</button>)}</nav><section aria-label={selected?.label}>{view==='reports'?children:view==='materials'?<QualityMaterials/>:view==='formulas'?<QualityFormulations/>:selected&&<div className="qualityPlaceholder"><span><selected.Icon size={35}/></span><h2>{selected.label}</h2><p>سيتم تجهيز هذا القسم في الخطوة القادمة.</p></div>}</section></>}</div>;
}
