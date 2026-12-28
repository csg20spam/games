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

/* A MANIFEST CHECK INSIDE A PUBLISH WINDOW IS A GUARANTEED FALSE POSITIVE: the served document changes
   before the served build.json does, so for two or three minutes the record legitimately describes bytes
   that are no longer there. Poll until two consecutive reads agree, then judge. */
async function snapshot(){
  const out = {};
  await Promise.all(entries.map(async ([path, want]) => {
    try {
      const res = await fetch(base + path + '?vm=' + Date.now() + Math.random(), {cache: 'no-store'});
      if (!res.ok) { out[path] = {err: 'HTTP ' + res.status}; return; }
      const buf = Buffer.from(await res.arrayBuffer());
      out[path] = {bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), want};
    } catch (e) { out[path] = {err: e.message}; }
  }));
  return out;
}
const fingerprint = (snap) => Object.keys(snap).sort().map(k => k + ':' + (snap[k].sha256 || snap[k].err)).join('|');

let snap = await snapshot();
for (let i = 0; i < 8; i++) {
  await new Promise(r => setTimeout(r, 2000));
  const again = await snapshot();
  if (fingerprint(again) === fingerprint(snap)) { snap = again; break; }
  snap = again;
  if (i === 7) { console.error('   manifest: UNSTABLE - the served files changed on eight consecutive reads; a publish is in flight'); process.exit(2); }
}

const bad = [];
let ok = 0;
for (const [path, got] of Object.entries(snap)) {
  const want = got.want || {};
  if (got.err) { bad.push(path + ' ' + got.err); continue; }
  if (got.bytes !== want.bytes || got.sha256 !== want.sha256) {
    bad.push(path + ' served ' + got.bytes + 'B ' + String(got.sha256).slice(0, 16) + ' vs manifest ' + want.bytes + 'B ' + String(want.sha256).slice(0, 16));
  } else ok++;
}

const commit = String(doc.commit || '').slice(0, 7);
if (bad.length) {
  console.error('   manifest: FAIL - ' + bad.length + ' of ' + entries.length + ' files do not match build.json (' + commit + ')');
  for (const b of bad.slice(0, 12)) console.error('     ' + b);
  process.exit(1);
}
console.log('   manifest: OK - ' + ok + ' of ' + entries.length + ' files served match build.json for ' + commit + ' at ' + base);
