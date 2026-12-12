// One coordinator per signed-in application. Events only request work; one runner owns the cycle.
export function startAutomaticSync(options:{run:()=>Promise<void>;online:()=>boolean;events:EventTarget;visibility:EventTarget;visible:()=>boolean;interval?:(fn:()=>void,ms:number)=>any;clearInterval?:(id:any)=>void;error?:(e:unknown)=>void}){
 let stopped=false,running=false,rerun=false;
 const execute=async()=>{if(stopped||!options.online())return;if(running){rerun=true;return;}running=true;try{await options.run();}catch(e){options.error?.(e);}finally{running=false;if(rerun&&!stopped){rerun=false;void execute();}}};
 const request=()=>{void execute()},foreground=()=>{if(options.visible())request()};
 const events=['online','focus','kbs-network-restored','kbs-lease-verified','kbs-sync-request'];
 for(const event of events)options.events.addEventListener(event,request);options.visibility.addEventListener('visibilitychange',foreground);
 const timer=(options.interval||setInterval)(request,15000);request();
 return()=>{stopped=true;for(const event of events)options.events.removeEventListener(event,request);options.visibility.removeEventListener('visibilitychange',foreground);(options.clearInterval||clearInterval)(timer);};
}
