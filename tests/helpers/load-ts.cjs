const fs=require('fs'),path=require('path'),vm=require('vm'),ts=require('typescript');
module.exports=function load(file,cache=new Map()){
 file=path.resolve(file);if(cache.has(file))return cache.get(file);
 const exports={};cache.set(file,exports);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 vm.runInNewContext(code,{exports,TextEncoder,TextDecoder,crypto:require('crypto').webcrypto,require:n=>n.startsWith('.')?(n.endsWith('.json')?{default:JSON.parse(fs.readFileSync(path.resolve(path.dirname(file),n),'utf8'))}:load(path.resolve(path.dirname(file),n+'.ts'),cache)):require(n)});
 return exports;
};
