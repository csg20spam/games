// make-build-json.mjs <build-folder>
// ONE REQUEST TO KNOW WHAT IS LIVE. Loading 3 MB of street to find out which build is serving is
// how a stalled payload and a broken build came to look identical. Every file in the folder, with
// its size and sha256, written to build.json at the root of the build.
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const folder = process.argv[2];
if (!folder) { console.error('usage: node make-build-json.mjs <build-folder>'); process.exit(2); }
const out = {};
function walk(dir, rel) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, e.name), r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) { walk(p, r); continue; }
    if (r === 'build.json') continue;
    const b = fs.readFileSync(p);
    out[r] = { bytes: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') };
  }
}
walk(folder, '');
const doc = { build: path.basename(folder), files: Object.keys(out).length, manifest: out };
fs.writeFileSync(path.join(folder, 'build.json'), JSON.stringify(doc, null, 1) + '\n');
console.log('   build.json: ' + doc.files + ' files, ' + fs.statSync(path.join(folder, 'build.json')).size + ' bytes');
