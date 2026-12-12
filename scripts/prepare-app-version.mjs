import {createHash} from 'node:crypto';
import {readdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const hash=createHash('sha256');
async function visit(directory){for(const entry of (await readdir(directory,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const file=path.join(directory,entry.name);if(file==='src/app-build.ts'||file==='public/app-version.json'||file==='public/downloads')continue;if(entry.isDirectory())await visit(file);else{hash.update(file);hash.update(await readFile(file));}}}
await visit('src');await visit('public');await visit('server');await visit('scripts');for(const file of ['index.html','package.json','pnpm-lock.yaml'])hash.update(await readFile(file));
const build=hash.digest('hex').slice(0,20);
await writeFile('src/app-build.ts','export const appBuild='+JSON.stringify(build)+';\n');await writeFile('public/app-version.json',JSON.stringify({build})+'\n');
