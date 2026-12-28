// verify-manifest.mjs <build-folder> [base-url]
// THE MANIFEST IS A CLAIM ABOUT WHAT IS SERVED. This fetches every file build.json lists, with a
// cache-buster, and compares bytes and sha256. Non-zero exit on any mismatch, so a publish that did not
// happen cannot be reported as one.
import fs from 'fs';
import crypto from 'crypto';

const folder = process.argv[2];
if (!folder) { console.error('usage: node verify-manifest.mjs <build-folder> [base-url]'); process.exit(2); }
const doc = JSON.parse(fs.readFileSync(folder + '/build.json', 'utf8'));
const base = (process.argv[3] || ('https://csg20spam.github.io/games/' + folder.replace(/\/$/, '') + '/')).replace(/\/?$/, '/');
const entries = Object.entries(doc.manifest || {});
if (!entries.length) { console.error('   manifest: EMPTY - nothing to verify'); process.exit(1); }

const bad = [];
let ok = 0;
const cache = '?vm=' + Date.now();
await Promise.all(entries.map(async ([path, want]) => {
  try {
    const res = await fetch(base + path + cache, {cache: 'no-store'});
    if (!res.ok) { bad.push(path + ' HTTP ' + res.status); return; }
    const buf = Buffer.from(await res.arrayBuffer());
    const sha = crypto.createHash('sha256').update(buf).digest('hex');
    if (buf.length !== want.bytes || sha !== want.sha256) {
      bad.push(path + ' served ' + buf.length + 'B ' + sha.slice(0, 16) + ' vs manifest ' + want.bytes + 'B ' + String(want.sha256).slice(0, 16));
    } else ok++;
  } catch (e) { bad.push(path + ' fetch failed: ' + e.message); }
}));

const commit = String(doc.commit || '').slice(0, 7);
if (bad.length) {
  console.error('   manifest: FAIL - ' + bad.length + ' of ' + entries.length + ' files do not match build.json (' + commit + ')');
  for (const b of bad.slice(0, 12)) console.error('     ' + b);
  process.exit(1);
}
console.log('   manifest: OK - ' + ok + ' of ' + entries.length + ' files served match build.json for ' + commit + ' at ' + base);
