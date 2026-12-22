import fs from 'node:fs';
import path from 'node:path';
const read=p=>fs.readFileSync(p,'utf8').trim().replace(/\r\n/g,'\n');
const pkg=s=>JSON.parse(read('node_modules/'+s+'/package.json'));
const heading=s=>s+'@'+pkg(s).version;
const licensed=(s,file='LICENSE')=>heading(s)+'\n\n'+read('node_modules/'+s+'/'+file);
export function notices(out='dist-next'){
 const text=[
 'Vela Next | Third-party notices\n\nThe following licenses cover their respective components, not the entire application.',
 read('public/emoji/ATTRIBUTION.txt')+'\nhttps://creativecommons.org/licenses/by/4.0/',
 licensed('chess.js'),licensed('lucide'),licensed('@fontsource-variable/inter'),
 licensed('@twemoji/api'),licensed('@twemoji/parser','LICENSE.md'),
 licensed('idb'),heading('tslib')+'\n\n'+read('node_modules/tslib/CopyrightNotice.txt')+'\n\n'+read('node_modules/tslib/LICENSE.txt'),
 ['firebase','@firebase/app','@firebase/auth','@firebase/component','@firebase/logger','@firebase/util'].map(heading).join('\n')+
 '\n\nFirebase JavaScript SDK. Copyright Google LLC.\nhttps://github.com/firebase/firebase-js-sdk\n\n'+read('node_modules/@grpc/grpc-js/LICENSE'),
 ].join('\n\n'+'='.repeat(74)+'\n\n')+'\n';
 const filename=path.resolve(out,'THIRD-PARTY-NOTICES.txt');
 fs.writeFileSync(filename,text,'utf8');console.log('Included notices at '+filename);
}
