import {FlaskConical,Factory,ShieldCheck,Settings} from 'lucide-react';
import {activePrimary,canVisit} from './navigation-model';
const navigation=[{name:'R&D',Icon:FlaskConical},{name:'الإنتاج',Icon:Factory},{name:'الجودة',Icon:ShieldCheck},{name:'الإعدادات',Icon:Settings}];
export default function MobileNavigation({page,allowed,onNavigate}:{page:string;allowed:string[];onNavigate:(name:string)=>void}){
 return <nav className="mobileBottomNav" aria-label="أقسام KBS">{navigation.filter(x=>canVisit(x.name,allowed)).map(({name,Icon})=><button key={name} onClick={()=>onNavigate(name)} aria-current={activePrimary(page)===name?'page':undefined} className={activePrimary(page)===name?'selected':''}><Icon size={22}/><span dir={name==='R&D'?'ltr':undefined}>{name}</span></button>)}</nav>;
}
