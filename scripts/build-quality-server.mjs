import {build} from 'vite';
import {mkdir,readdir,rename} from 'node:fs/promises';
await mkdir('dist/client',{recursive:true});
for(const name of await readdir('dist'))if(!['client','server'].includes(name))await rename('dist/'+name,'dist/client/'+name);
await build({configFile:false,publicDir:false,ssr:{noExternal:['xlsx']},build:{ssr:'server/index.ts',outDir:'dist/server',emptyOutDir:true,rollupOptions:{output:{entryFileNames:'index.js'}},minify:true}});
await build({configFile:false,publicDir:false,build:{ssr:'server/firebase-rest.ts',outDir:'dist/server',emptyOutDir:false,rollupOptions:{output:{entryFileNames:'runtime-token.js'}},minify:true}});
