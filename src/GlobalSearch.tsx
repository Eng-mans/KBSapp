import {useCallback,useEffect,useRef,useState} from 'react';
import {Search,X,ArrowUpLeft} from 'lucide-react';
import Modal from './Modal';
import {useCloudMaterials} from './useCloudMaterials';
import {useWorkspaceAccess} from './workspace-access';
import {searchKinds,searchRecords,type SearchKind,type SearchHit} from './search-model';
import {requestRecord} from './record-target';
import type {Page} from './navigation-model';
type Result={hits:SearchHit[];status:string};
function Source({kind,query,onResult}:{kind:SearchKind;query:string;onResult:(kind:SearchKind,result:Result)=>void}){
 const [rows,setRows]=useState<any[]>([]),ref=useRef<any[]>([]),cloud=useCloudMaterials(setRows,ref,kind);
 useEffect(()=>onResult(kind,{hits:searchRecords(kind,rows,query),status:cloud.status}),[rows,query,kind,cloud.status,onResult]);return null;
}
export default function GlobalSearch({onNavigate}:{onNavigate:(page:Page)=>void}){
 const ws=useWorkspaceAccess(),[open,setOpen]=useState(false),[query,setQuery]=useState(''),[results,setResults]=useState<Partial<Record<SearchKind,Result>>>({}),input=useRef<HTMLInputElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const allowed=(Object.keys(searchKinds) as SearchKind[]).filter(k=>ws.canView(searchKinds[k].permission));
 const update=useCallback((kind:SearchKind,result:Result)=>setResults(old=>({...old,[kind]:result})),[]);
 useEffect(()=>{setOpen(false);setResults({});setQuery('')},[ws.user?.uid,ws.accessRevision]);
 useEffect(()=>{if(!open)return;input.current?.focus();const escape=(e:KeyboardEvent)=>{
  if(e.key==='Escape'){setOpen(false);trigger.current?.focus()}
  const dialog=input.current?.closest('[role="dialog"]');
  if(e.key==='Enter'&&e.target===input.current){const first=dialog?.querySelector<HTMLButtonElement>('.globalSearchResult');if(first){e.preventDefault();first.click()}}
  if(e.key==='Tab'){const items=dialog?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled)');if(!items?.length)return;const first=items[0],last=items[items.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}
 };document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape)},[open]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setOpen(true)}};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)},[]);
 const active=query.trim().length>=2,hits=allowed.flatMap(k=>results[k]?.hits||[]).sort((a,b)=>a.score-b.score).slice(0,30),loading=active&&allowed.some(k=>!results[k]||!['synced','empty','error'].includes(results[k]!.status)),errors=allowed.filter(k=>results[k]?.status==='error');
 return <><button ref={trigger} className="globalSearch searchTrigger" type="button" onClick={()=>setOpen(true)} aria-label="البحث في KBS" aria-haspopup="dialog"><Search size={20}/><span>ابحث في KBS…</span></button>{open&&<Modal className="modalShade globalSearchShade" onClick={()=>setOpen(false)}><section className="recordModal globalSearchDialog" role="dialog" aria-modal="true" aria-labelledby="global-search-title" onClick={e=>e.stopPropagation()}><div className="modalHeading"><h2 id="global-search-title">البحث في KBS</h2><button aria-label="إغلاق البحث" onClick={()=>setOpen(false)}><X size={21}/></button></div><div className="searchDialogBody"><label className="searchInputWrap"><Search size={21}/><input ref={input} autoFocus type="search" aria-label="كلمة البحث" placeholder="اسم، كود، جريد أو رقم تجربة…" value={query} onChange={e=>{setQuery(e.target.value);setResults({})}}/></label>{active?allowed.map(kind=><Source key={kind} kind={kind} query={query} onResult={update}/>):<p className="searchMessage">اكتب حرفين أو رقمين على الأقل.</p>}<div className="searchResults" aria-live="polite">{active&&hits.map(hit=><button className="globalSearchResult" key={hit.kind+hit.id} onClick={()=>{if(!ws.canView(searchKinds[hit.kind].permission))return;requestRecord(hit);setOpen(false);onNavigate(searchKinds[hit.kind].page as Page)}}><span className="searchKind">{searchKinds[hit.kind].label}</span><span><b>{hit.title}</b><small>{[hit.code,hit.detail].filter(Boolean).join(' · ')}</small></span><ArrowUpLeft size={18}/></button>)}{loading&&<p className="searchMessage" role="status">جاري البحث…</p>}{active&&!loading&&!hits.length&&!errors.length&&<p className="searchMessage">لا توجد نتائج مطابقة ضمن صلاحياتك.</p>}{active&&errors.length>0&&<p className="cloudError">تعذر البحث في بعض الأقسام. راجع الاتصال والصلاحيات.</p>}</div></div></section></Modal>}</>;
}
