import {readdirSync,mkdirSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const results=[];
for(const name of readdirSync('tests').filter(n=>n.endsWith('.cjs')&&n!=='no-live-network.cjs').sort()){
 const run=spawnSync(process.execPath,['--require','./tests/no-live-network.cjs','tests/'+name],{encoding:'utf8',timeout:45000});
 const passed=run.status===0;
 results.push({test:name,passed,status:run.status,error:run.error?.message,output:(run.stdout||'')+(run.stderr||'')});
 console.log((passed?'PASS ':'FAIL ')+name);
}
mkdirSync('verification',{recursive:true});
writeFileSync('verification/local-tests.json',JSON.stringify({createdAt:new Date().toISOString(),scope:'Local mock/static tests; no production access, emulator or device coverage',passed:results.filter(r=>r.passed).length,total:results.length,results},null,2));
console.log(`${results.filter(r=>r.passed).length}/${results.length} passed`);
process.exitCode=results.some(r=>!r.passed)?1:0;
