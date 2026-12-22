import {build} from 'vite';
import fs from 'node:fs';
import path from 'node:path';
if(process.env.VELA_QA || process.env.VELA_PREVIEW_UID) throw Error('Cannot publish a QA build.');
const outDir = 'dist-next';
const base = '/vela-next/';
// Never copy archives or test projects from the upstream deploy tree.
await build({mode:'github',base,publicDir:false,build:{outDir,emptyOutDir:true,sourcemap:false}});
for(const asset of ['icons','sounds','emoji','emoji-data.json','favicon.svg','favicon-32.png','favicon.ico','vela-mark.svg','manifest.webmanifest']){
  fs.cpSync(path.join('public',asset),path.join(outDir,asset),{recursive:true});
}
fs.writeFileSync(path.join(outDir,'.nojekyll'),'');
const index=fs.readFileSync(path.join(outDir,'index.html'),'utf8');
if(!index.includes(base+'assets/')) throw Error('Incorrect project base');
const worker=fs.readFileSync(path.join(outDir,'sw.js'),'utf8');
if(!worker.includes("PREFIX='vela-next-shell-'")||worker.includes('VELA_PRECACHE')) throw Error('Missing scoped cache or shell.');
console.log('Vela Pages release prepared at '+path.resolve(outDir));
import {notices} from './next-notices.mjs';
notices(outDir);
