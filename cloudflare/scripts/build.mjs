import {build} from 'vite';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
await build({configFile:false,root,build:{outDir:'dist',emptyOutDir:true,target:'es2022',minify:false,lib:{entry:root+'/src/worker.mjs',formats:['es'],fileName:()=> 'worker.js'}}});
