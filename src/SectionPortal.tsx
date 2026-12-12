import type {ReactNode} from 'react';
import type {LucideIcon} from 'lucide-react';
export default function SectionPortal({label,icon:Icon,onClick,count,unit,description,disabled=false}:{label:string;icon:LucideIcon;onClick:()=>void;count?:ReactNode;unit?:string;description?:ReactNode;disabled?:boolean}){
 const hasCount=count!==undefined&&count!==null&&count!=='';
 return <button type="button" className="kbsSectionPortal" onClick={onClick} disabled={disabled} title={typeof description==='string'?description:undefined}><span className="kbsSectionOrb"><Icon aria-hidden="true"/><b className="kbsSectionLabel" dir="auto">{label}</b>{hasCount&&<span className="kbsSectionCount"><strong>{count}</strong>{unit&&<small>{unit}</small>}</span>}</span></button>;
}
