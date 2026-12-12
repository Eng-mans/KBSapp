import {useMemo,useState} from 'react';
export type PickerOption={id:string;label:string;code?:string};
export default function RecordPicker({options,value,onChange,disabled,label,placeholder,preferredCode}:{options:PickerOption[];value:string;onChange:(id:string)=>void;disabled:boolean;label:string;placeholder:string;preferredCode?:string}){
 const [search,setSearch]=useState('');
 const matched=useMemo(()=>options.filter(item=>item.label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).sort((a,b)=>Number(b.code===preferredCode)-Number(a.code===preferredCode)),[options,search,preferredCode]);
 const visible=matched.slice(0,30),current=options.find(o=>o.id===value);if(current&&!visible.some(o=>o.id===value))visible.unshift(current);
 return <div className="recordPicker">{!disabled&&<input aria-label={'البحث عن '+label} type="search" placeholder="ابحث بالكود أو الاسم أو الجريد…" value={search} onChange={e=>setSearch(e.target.value)}/>}<select aria-label={label} disabled={disabled} value={value} onChange={e=>onChange(e.target.value)}><option value="">{placeholder}</option>{value&&!current&&<option value={value}>السجل المرتبط غير متاح</option>}{visible.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select>{!disabled&&matched.length>30&&<small>أول 30 نتيجة من {matched.length} · استخدم البحث للوصول للباقي</small>}</div>;
}
