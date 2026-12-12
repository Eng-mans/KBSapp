import {useEffect,useRef,useState} from 'react';
import type {SearchKind} from './search-model';
type Target={kind:SearchKind;id:string;context?:string};
let pending:Target|null=null;
export function recordTarget(){return pending}
export function requestRecord(target:Target){pending=target;window.dispatchEvent(new Event('kbs-record-target'))}
export function clearRecordTarget(){pending=null}
export function useRecordTarget<T extends {id:string}>(kind:SearchKind,rows:T[],open:(row:T)=>void,ready=true){
 const [tick,setTick]=useState(0),callback=useRef(open);callback.current=open;
 useEffect(()=>{const change=()=>setTick(v=>v+1);window.addEventListener('kbs-record-target',change);return()=>window.removeEventListener('kbs-record-target',change)},[]);
 useEffect(()=>{if(!ready||pending?.kind!==kind)return;const row=rows.find(r=>r.id===pending?.id);if(row){pending=null;callback.current(row)}},[rows,kind,ready,tick]);
}
