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
/* THE BOOT RECORD IS NOT STAMPED HERE. It used to be: this script wrote its own HEAD into
   boot-check.json's commit field. But boot-check.json is a hand-written measurement with its own
   `at` and its own numbers, and stamping only the commit made a record from a previous morning read
   as though it covered the bytes being published - the file said commit 339c252b45 while its
   timestamp and drivable_ms were a day old. A record that reads as evidence and is not is worse
   than no record. boot-check.json is now written by boot-check.mjs, which measures the served bytes
   and carries its own timestamp, the commit and the sha256 of the index.html it loaded. */
walk(folder, '');
/* A BUILD ID THAT CANNOT DRIFT FROM THE BYTES. The commit field is the commit that carried the
   folder WHEN THIS MANIFEST WAS GENERATED, which is the parent of the commit that publishes it -
   that is why live once read commit cbe4e8d6 while the folder was 165290cd. buildId is derived
   from index.html's own sha256, so it always names the bytes it sits beside, and the page prints
   it from this file rather than from the world's stamp. */
const buildId = (out['index.html'] ? out['index.html'].sha256 : '').slice(0, 12) || 'no-index';
/* builtFrom, NOT commit. This file is generated before the commit that carries it exists, so the
   only commit it can name is the PARENT - a reviewer read "commit 2ba25f386d69" off a live build
   whose tip was d618066 and was right on both counts. buildId names the bytes; builtFrom names the
   commit the build was produced FROM, which is a provenance fact and not an identity. Nothing may
   read builtFrom as the commit that carries the folder. */
const doc = { build: path.basename(folder), buildId, builtFrom: SHA, files: Object.keys(out).length, manifest: out };
fs.writeFileSync(path.join(folder, 'build.json'), JSON.stringify(doc, null, 1) + '\n');
console.log('   build.json: ' + doc.files + ' files, ' + fs.statSync(path.join(folder, 'build.json')).size + ' bytes');
