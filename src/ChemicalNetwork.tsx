import {useEffect,useRef,useState} from 'react';
import {createMoleculeScene} from './molecule-scene';
/** A local WebGL scene. No network, third-party renderer, or continuous work while hidden. */
export default function ChemicalNetwork({location}:{location:'sidebar'|'hero'}){
 const canvas=useRef<HTMLCanvasElement>(null),[fallback,setFallback]=useState(false);
 useEffect(()=>{
  const el=canvas.current;if(!el)return;
  // The narrow-screen sidebar is off-canvas; do not allocate a second renderer there.
  if(location==='sidebar'&&matchMedia('(max-width:900px)').matches)return;
  try{return createMoleculeScene(el,()=>setFallback(true));}catch{setFallback(true);}
 },[location]);
 return <div className={'chemical-network chemical-'+location+(fallback?' sceneFallback':'')} aria-hidden="true"><canvas ref={canvas}/>{fallback&&<span className="moleculeFallback"><i/><i/><i/></span>}</div>;
}
