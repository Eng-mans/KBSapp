import type {Experiment,Stage} from './experiments-model';
import type {Formulation} from './formulations-model';
export type ExperimentPatch=Partial<Experiment>|((current:Experiment)=>Partial<Experiment>);
/** Compose edits against current state; operating fields and phases are independent. */
export function patchExperiment(current:Experiment,change:ExperimentPatch,formulas:Formulation[]=[]):Experiment{
 const patch=typeof change==='function'?change(current):change;
 const reference=patch.formula&&patch.formulaBaseline===undefined&&!current.formulaBaseline?formulas.find(f=>f.id===current.formula?.id):undefined;
 const next={...current,...(reference?{formulaBaseline:JSON.parse(JSON.stringify(reference))}:{}),...patch};
 if(patch.stages)next.stages={...current.stages,...patch.stages};
 if(patch.operating){next.operating={...current.operating};for(const [key,value]of Object.entries(patch.operating))next.operating[key]={...current.operating[key],...value};}
 if(patch.formula!==undefined)next.weighedLineIds=(patch.weighedLineIds||current.weighedLineIds||[]).filter(id=>patch.formula?.lines.some(l=>l.id===id));
 return next;
}
export function operatingValue(stage:Stage,key:string,column:string,value:string):Partial<Experiment>{return{operating:{[stage+'-'+key]:{[column]:value}}}}
