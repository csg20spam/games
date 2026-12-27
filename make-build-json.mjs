// make-build-json.mjs <build-folder>
// ONE REQUEST TO KNOW WHAT IS LIVE. Loading 3 MB of street to find out which build is serving is
// how a stalled payload and a broken build came to look identical. Every file in the folder, with
// its size and sha256, written to build.json at the root of the build.
import fs from 'fs';
import { execSync } from 'child_process'; import path from 'path'; import crypto from 'crypto';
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
/* THE BUILD STATES ITS OWN COMMIT. A served folder that cannot name the commit it came from leaves
   every lane reading the sha out of a message instead of out of the artefact. The sha is the commit
   that already carries this folder; build.json itself is written afterwards and lands in the next
   commit, so the two never contradict each other. */
let SHA = 'unknown';
try { SHA = execSync('git rev-parse HEAD', { cwd: folder }).toString().trim(); } catch (e) {}
/* THE BOOT RECORD NAMES THE SAME COMMIT. boot-check.json is written by hand when the boot is recorded,
   before the folder is committed, so its commit field was a placeholder that named THIS script as the
   thing that fills it in - and until now this script never touched the file, so the claim was false and
   the record could not name its own build. Stamped here from the same git read build.json uses, and
   before the walk, so the manifest hashes the stamped bytes instead of the placeholder. */
const bootPath = path.join(folder, 'boot-check.json');
let bootStamped = false;
if (fs.existsSync(bootPath)) {
  try {
    const boot = JSON.parse(fs.readFileSync(bootPath, 'utf8'));
    boot.commit = SHA;
    fs.writeFileSync(bootPath, JSON.stringify(boot, null, 1) + '\n');
    bootStamped = true;
  } catch (e) { console.error('   boot-check.json NOT stamped: ' + e.message); }
}
walk(folder, '');
const doc = { build: path.basename(folder), commit: SHA, files: Object.keys(out).length, manifest: out };
fs.writeFileSync(path.join(folder, 'build.json'), JSON.stringify(doc, null, 1) + '\n');
console.log('   build.json: ' + doc.files + ' files, ' + fs.statSync(path.join(folder, 'build.json')).size + ' bytes');
if (bootStamped) console.log('   boot-check.json: commit ' + SHA);
