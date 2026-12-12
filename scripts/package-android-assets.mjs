// Local APK entry point: no website origin is required. Legacy server-dependent media is pending replacement.
if(process.env.KBS_NATIVE_API_ORIGIN)throw Error('Offline APK must not be coupled to a website origin.');
import fs from 'node:fs';import path from 'node:path';
const target='android/app/src/main/assets/www';fs.rmSync(target,{recursive:true,force:true});fs.mkdirSync(target,{recursive:true});
const web=fs.existsSync('dist/client/index.html')?'dist/client':'dist';
for(const name of fs.readdirSync(web)){if(['downloads','.well-known','offline-sw.js','client','server','.openai'].includes(name))continue;fs.cpSync(path.join(web,name),path.join(target,name),{recursive:true});}
fs.copyFileSync('android/native/native-runtime.js',target+'/native-runtime.js');
let html=fs.readFileSync(target+'/index.html','utf8').replace('<head>','<head><script src="/native-runtime.js"></script>').replace(/<link[^>]+https:\/\/fonts\.[^>]+>/g,'');
fs.copyFileSync('android/native/Cairo.ttf',target+'/Cairo.ttf');fs.copyFileSync('android/native/Cairo-OFL.txt',target+'/Cairo-OFL.txt');html=html.replace('</head>','<style>@font-face{font-family:Cairo;src:url(/Cairo.ttf) format("truetype");font-weight:200 1000;font-display:swap}</style></head>');fs.writeFileSync(target+'/index.html',html);console.log('Bundled local KBS assets.');
