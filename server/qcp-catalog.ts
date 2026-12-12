import raw from './qcp-catalog.json';
import type {QCPPlan} from '../src/qcp-model';
export type QCPSeed={name:string;data:string;plan:QCPPlan;targets:string[];sha256?:string};
export const qcpCatalog=raw as unknown as {revision:string;sourceFiles:number;entries:QCPSeed[];review:{code:string;files:{name:string;sheet:string;metadata:{label:string;value:string}[];tests:number}[]}[]};
export const catalogSeed=(code:string)=>qcpCatalog.entries.find(e=>e.targets.includes(code));
