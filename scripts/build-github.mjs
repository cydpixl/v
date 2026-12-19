// Keep GitHub Pages' old entry point canonical while retaining all other published files.
import fs from 'node:fs';
import path from 'node:path';
const root=fs.realpathSync('.');
const target=path.resolve(root,'docs');
if(target!==path.join(root,'docs'))throw Error('Unexpected publish target');
fs.mkdirSync(target,{recursive:true});
for(const name of ['index.html','sw.js'])fs.copyFileSync(path.join(root,'legacy-redirect',name),path.join(target,name));
fs.writeFileSync(path.join(target,'.nojekyll'),'');
console.log('Legacy /v/ now redirects to the canonical /vela-next/ release.');
