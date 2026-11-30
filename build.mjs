import {mkdir,readFile,writeFile} from 'node:fs/promises';
const types={
  'index.html':'text/html; charset=utf-8',
  'style.css':'text/css; charset=utf-8',
  'app.js':'text/javascript; charset=utf-8',
  'scene.js':'text/javascript; charset=utf-8',
};
const assets = {};
for(const [file,type] of Object.entries(types)){
  assets['/'+file]={type,body:await readFile(new URL('dist/'+file,import.meta.url),'utf8')};
}
const worker=await readFile(new URL('worker/index.js',import.meta.url),'utf8');
const output=new URL('dist/server/',import.meta.url);
await mkdir(output,{recursive:true});
await writeFile(new URL('index.js',output),'const assets = '+JSON.stringify(assets)+';\n'+worker);
