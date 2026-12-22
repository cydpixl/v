import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
// Freeze the app into the shell, and stamp the page and worker with one release
// name so a device can never run half of one version and half of another.
export function pwaShell(){let outDir;return {name:'vela-pwa-shell',configResolved(config){outDir=path.resolve(config.root,config.build.outDir);},writeBundle(_options,bundle){
 const files=Object.values(bundle).filter(file=>/\.(js|css)$/.test(file.fileName)||/inter-latin-wght-normal.*\.woff2$/.test(file.fileName)).map(file=>'./'+file.fileName).sort();
 const shell=['./','./manifest.webmanifest','./favicon.svg','./vela-mark.svg','./icons/icon-192.png','./icons/icon-512.png','./icons/apple-touch-icon.png','./icons/maskable-512.png',...files];
 const template=fs.readFileSync('public/sw.js','utf8').replace(/\r\n/g,'\n'),page=path.join(outDir,'index.html');
 const version='vela-'+createHash('sha256').update(template).update(files.join('|')).update(fs.readFileSync(page)).digest('hex').slice(0,12);
 fs.writeFileSync(path.join(outDir,'sw.js'),template.replace("const VERSION='dev';",`const VERSION='${version}';`).replace(/\/\* VELA_PRECACHE \*\/\['\.\/'\]/,JSON.stringify(shell)));
 fs.writeFileSync(page,fs.readFileSync(page,'utf8').replace('<meta charset="UTF-8">',`<meta charset="UTF-8">\n  <meta name="vela-shell-release" content="${version}">`));
 }};}
