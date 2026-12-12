import {useEffect,useRef} from 'react';

const stateKey='kbsLayers';
type Layer={id:string;back:()=>void;blocked:()=>boolean};
const layers:Layer[]=[];
const handled=new WeakSet<Event>();
let installed=false,pendingRelease=false;
function unwind(){if(!pendingRelease){pendingRelease=true;history.back()}}
function ids(state:any):string[]{return Array.isArray(state?.[stateKey])?state[stateKey].filter((id:unknown)=>typeof id==='string'):[]}
export function isLayerNavigation(event:Event){return handled.has(event)}
function listen(){
 if(installed)return;installed=true;
 window.addEventListener('popstate',event=>{
  pendingRelease=false;const target=ids(event.state),leaving=layers.filter(l=>!target.includes(l.id));
  if(!leaving.length&&!target.some(id=>!layers.some(l=>l.id===id)))return;
  handled.add(event);
  if(leaving.some(l=>l.blocked())){history.pushState({...event.state,[stateKey]:layers.map(l=>l.id)},'',location.href);return}
  // A button may have closed several nested panels together. Skip their spent entries.
  if(target.some(id=>!layers.some(l=>l.id===id))){unwind();return}
  for(const layer of [...leaving].reverse())layer.back();
 },true);
}
export function useBackLayer(active:boolean,onBack:()=>void,blocked=false){
 const callback=useRef(onBack),busy=useRef(blocked);callback.current=onBack;busy.current=blocked;
 useEffect(()=>{
  if(!active)return;listen();const layer:Layer={id:crypto.randomUUID(),back:()=>callback.current(),blocked:()=>busy.current};
  layers.push(layer);history.pushState({...history.state,[stateKey]:layers.map(l=>l.id)},'',location.href);
  return()=>{const index=layers.indexOf(layer);if(index>=0)layers.splice(index,1);if(ids(history.state).includes(layer.id))unwind()};
 },[active]);
}
