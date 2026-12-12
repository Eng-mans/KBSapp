import {useEffect,useState,type MouseEvent,type KeyboardEvent} from 'react';
// Row actions and document links keep their own click behavior.
function interactive(target:EventTarget|null){return target instanceof Element&&!!target.closest('button,a,input,select,textarea,summary,[role="button"]')}
export function useRecordRows(scope:string){
 const [selected,setSelected]=useState<string|null>(null);
 useEffect(()=>setSelected(null),[scope]);
 return(id:string,open:()=>void,extraClass='')=>({
  tabIndex:0,'aria-selected':selected===id,
  className:'selectableRecordRow'+(selected===id?' recordRowSelected':'')+(extraClass?' '+extraClass:''),
  onClick:(event:MouseEvent)=>{if(interactive(event.target))return;if(selected===id)open();else setSelected(id)},
  onKeyDown:(event:KeyboardEvent)=>{if(event.target!==event.currentTarget)return;if(event.key==='Enter'||event.key===' '){event.preventDefault();if(selected===id)open();else setSelected(id)}},
 });
}
