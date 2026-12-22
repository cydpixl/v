// Syntax-checks every source file and runs the unit tests.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
const files = ['src', 'worker'].flatMap(d => fs.readdirSync(d, {recursive: true}).map(f => d + '/' + f.replaceAll('\\', '/'))).filter(f => /\.m?js$/.test(f)).concat('scripts/pwa-shell.mjs', 'scripts/build-next.mjs');
let bad = 0;
const run = args => {const r = spawnSync(process.execPath, args, {encoding: 'utf8'}); if (r.status) {bad++; console.error(args.join(' ') + '\n' + r.stderr);} else if (!args.includes('--check')) process.stdout.write(r.stdout);};
for (const f of files) run(['--check', f]);
// Every icon name used in the interface has to exist.
const icons = fs.readFileSync('src/ui/icons.js', 'utf8'), used = new Set();
for (const f of files.filter(f => f.startsWith('src/'))) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\b(?:icon|iconButton)\('([A-Za-z]+)'|icon: '([A-Za-z]+)'/g)) used.add(m[1] || m[2]);
for (const name of used) if (!new RegExp('\\b' + name + '\\b').test(icons)) {bad++; console.error('Unknown icon: ' + name);}
for (const t of ['api-transport', 'outbox', 'message-markdown', 'call-quality', 'call-layout', 'arcade']) run([`scripts/test-${t}.mjs`]);
console.log(bad ? bad + ' problems' : 'All checks passed: ' + files.length + ' files');
process.exit(bad ? 1 : 0);
