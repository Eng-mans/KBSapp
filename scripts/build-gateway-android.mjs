import {spawnSync} from 'node:child_process';
// Public service address only; all owner authorization stays in Worker secrets.
const endpoint=process.env.VITE_KBS_FILE_GATEWAY||'https://kbs-file-gateway.ji4mans13.workers.dev';
const url=new URL(endpoint);
if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw Error('Expected a public HTTPS gateway origin');
const env={...process.env,VITE_KBS_FILE_GATEWAY:url.origin};
for(const [command,args] of [['npm',['run','build']],[process.execPath,['scripts/package-android-assets.mjs']]]){
 const result=spawnSync(command,args,{env,stdio:'inherit'});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(result.status||1);
}
