import SectionPortal from './SectionPortal';
import {canVisit,type Page} from './navigation-model';
import type {Product} from './products-model';
import {useWorkspaceAccess,workspaceSections} from './workspace-access';
import {useRef,useState,useMemo} from 'react';
import {FolderKanban,Box,FlaskConical,Microscope,Factory,ShieldCheck,Users,ArrowUpLeft} from 'lucide-react';
import {useCloudMaterials} from './useCloudMaterials';
import type {Material} from './materials-model';
import type {Formulation} from './formulations-model';
import type {Experiment} from './experiments-model';
import {useLabor} from './useLabor';
import {departmentTabs,departmentLabel,sameDepartment} from './labor-model';
import {experimentSummary} from './experiment-summary';
import CloudPanel from './CloudPanel';
import {recentDashboardEvents,groupCounts} from './dashboard-model';
import DashboardCharts from './DashboardCharts';
export default function Dashboard({onNavigate}:{onNavigate:(page:Page)=>void}){
 const ws=useWorkspaceAccess(),labor=useLabor();
 const [materials,setMaterials]=useState<Material[]>([]),[formulas,setFormulas]=useState<Formulation[]>([]),[experiments,setExperiments]=useState<Experiment[]>([]),[products,setProducts]=useState<Product[]>([]);
 const ml=useRef<Material[]>([]),fl=useRef<Formulation[]>([]),el=useRef<Experiment[]>([]),pl=useRef<Product[]>([]);
 const mc=useCloudMaterials(setMaterials,ml),fc=useCloudMaterials(setFormulas,fl,'formulations'),ec=useCloudMaterials(setExperiments,el,'experiments'),pc=useCloudMaterials(setProducts,pl,'products');
 const mats=useMemo(()=>materials.filter(m=>m.code.trim().toLowerCase()!=='material code'),[materials]);const forms=useMemo(()=>formulas.filter(f=>f.source!=='excel'),[formulas]),summary=useMemo(()=>experimentSummary(experiments),[experiments]);
 const ready=(c:{canRead:boolean;status:string})=>c.canRead&&['synced','empty'].includes(c.status);
 const mv=(n:number)=>ready(mc)?n:'—',fv=(n:number)=>ready(fc)?n:'—',ev=(n:number)=>ready(ec)?n:'—',pv=(n:number)=>ready(pc)?n:'—';
 const workers=new Set(labor.workers.map(w=>w.code||w.id)).size;
 const cards=[{page:'R&D' as const,icon:FlaskConical,n:'',note:'البحوث والتطوير'},{page:'الإنتاج' as const,icon:Factory,n:pv(products.length),note:'المنتجات والماكينات والعمالة'},{page:'الجودة' as const,icon:ShieldCheck,n:ev(summary.qualityAttachments),note:'التقارير والمطابقة'}];
 const recent=useMemo(()=>recentDashboardEvents(ready(mc)?mats:[],ready(fc)?forms:[],ready(ec)?experiments:[]),[mats,forms,experiments,mc.status,fc.status,ec.status,mc.canRead,fc.canRead,ec.canRead]);
 const families=useMemo(()=>groupCounts(forms,f=>f.family==='Rubber'?'كاوتش':f.family),[forms]);
 const materialGroups=useMemo(()=>groupCounts(mats,m=>m.category),[mats]);
 const workerGroups=departmentTabs(labor.access.departments).map(d=>({label:departmentLabel(d),value:labor.workers.filter(w=>w.departments.some(x=>sameDepartment(x,d))).length}));
 return <div className="dashboardWorkspace"><section className="homeSectionPortals"><div className="dashboardSectionHeading"><div><small>KBS WORKSPACE</small><h2>الأقسام الرئيسية</h2></div><span>كل شغلك في مكان واحد</span></div><div className="kbsPortalGrid">{cards.filter(c=>canVisit(c.page,ws.access.sections)).map(({page,icon:Icon,n,note})=><SectionPortal key={page} label={page} icon={Icon} count={n} description={note} onClick={()=>onNavigate(page)}/>)}</div></section>
 {ec.canRead&&<CloudPanel cloud={ec} count={0} onMigrate={()=>onNavigate('التجارب')}/>}
 <div className="stats dashboardTotals">{[{label:'إجمالي الخامات',value:mv(mats.length),Icon:Box,note:'الخامات والجريدات المسجلة'},{label:'إجمالي التجارب',value:ev(summary.total),Icon:Microscope,note:'جميع التجارب المحفوظة'},{label:ws.isOwner?'إجمالي العمال':'العمال ضمن صلاحيتك',value:labor.access.read&&labor.loaded?workers:'—',Icon:Users,note:'ملف واحد لكل كود عامل'},{label:'إجمالي الخلطات',value:fv(forms.length),Icon:FlaskConical,note:'جميع الخلطات المحفوظة'}].map(({label,value,Icon,note})=><div className="stat" key={label}><div className="statIcon"><Icon size={23}/></div><span>{label}</span><strong>{value}</strong></div>)}</div>
 <DashboardCharts materials={ready(mc)?materialGroups:null} formulas={ready(fc)?families:null} experiments={ready(ec)?summary:null} workers={labor.access.read&&labor.loaded?workerGroups:null} showMaterials={mc.canRead} showFormulas={fc.canRead} showExperiments={ec.canRead} showWorkers={labor.access.read}/>
 {[mc,fc,ec,pc].some(c=>c.canRead&&c.error)||labor.error?<p className="cloudError" role="alert">تعذر تحميل بعض الملخصات. القيم غير المتاحة تظهر بشرطة.</p>:null}
 <section className="overviewCard recentOverview"><div className="overviewHeading"><h3>آخر الأحداث</h3><span className="activityLimit">آخر 3 أحداث</span></div>{recent.map(e=><button className="dashboardEvent" key={e.key} onClick={()=>onNavigate(e.page)}><span className="eventType">{e.kind}</span><div><b>{e.title}</b><small>{e.detail}</small></div><time dateTime={e.date}>{new Date(e.date).toLocaleDateString('ar-EG',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Cairo'})}</time><ArrowUpLeft size={17}/></button>)}{!recent.length&&<p>لا توجد أحداث مؤرخة لعرضها.</p>}</section>
 </div>;
}
