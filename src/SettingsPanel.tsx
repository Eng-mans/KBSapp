import {useEffect,useRef,type ReactNode} from 'react';
import {ChevronDown,type LucideIcon} from 'lucide-react';

/** Keep forms mounted when closed, including pending exports and entered values. */
export default function SettingsPanel({title,icon:Icon,children,className='',attention=false}:{title:string;icon:LucideIcon;children:ReactNode;className?:string;attention?:boolean}){
 const ref=useRef<HTMLDetailsElement>(null);
 useEffect(()=>{if(attention&&ref.current)ref.current.open=true},[attention]);
 return <details ref={ref} className={'settingsCard settingsPanel '+className}>
  <summary><span className="settingsPanelIcon"><Icon size={21} aria-hidden="true"/></span><span>{title}</span><ChevronDown className="settingsPanelChevron" size={19} aria-hidden="true"/></summary>
  <div className="settingsPanelBody">{children}</div>
 </details>;
}
