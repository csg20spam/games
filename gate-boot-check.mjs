#!/usr/bin/env node
// gate-boot-check.mjs <boot-check.json> <build-folder> - READ ONLY.
//
// THE ONE SCHEMA. This gate exists because there were two: boot-check.mjs writes a measured block
// and a flat top level, while publish.sh read only the flat fields - so the gate refused records
// written exactly as the recorder writes them, and passed records whose served_index_sha256 was
// all zeros. A gate that cannot read the recorder's own output is not a gate. This file is the
// single reader, publish.sh calls it, and it enforces what it claims to:
//
//   exit 0  three or more runs, measured against THIS folder's index.html, zero console errors,
//           the job layer mounted, no jobError
//   exit 1  any of those is missing or false, and the reason is printed
//   exit 2  cannot run: no file, unreadable JSON, no folder
//
// Nothing here trusts the flat fields on their own: every number is taken from measured{} when it
// is there, and the flat fields are only accepted because boot-check.mjs derives them from the
// same runs.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const file = process.argv[2], folder = process.argv[3];
if (!file || !folder) { console.error('usage: node gate-boot-check.mjs <boot-check.json> <build-folder>'); process.exit(2); }
if (!fs.existsSync(folder)) { console.error('FAIL: ' + folder + ' is not a folder'); process.exit(2); }
let b;
try { b = JSON.parse(fs.readFileSync(file, 'utf8')); }
catch (e) { console.error('FAIL: boot-check.json is not readable JSON: ' + e.message); process.exit(2); }

const want = path.basename(path.resolve(folder));
const m = b.measured || {};
const runs = Array.isArray(m.runs_ms) ? m.runs_ms : [];
const errs = (m.errors !== undefined) ? m.errors : b.consoleErrors;
const warns = (m.warns !== undefined) ? m.warns : b.consoleWarns;
const bad = [];

if (b.folder !== want) bad.push('folder is ' + JSON.stringify(b.folder) + ', expected ' + JSON.stringify(want));
if (!m || typeof m !== 'object' || Array.isArray(m) || Object.keys(m).length === 0) bad.push('no measured block - the record must be the recorder\'s own output');
if (runs.length < 3) bad.push('measured.runs_ms has ' + runs.length + ' run(s); three are needed (the median of two is a choice, not a median)');
if (!m.at && !b.at) bad.push('no timestamp');
if (!m.commit && !b.commit) bad.push('no commit');
if (!m.method) bad.push('measured.method is missing - the record must say how the numbers were taken');
if (typeof errs !== 'number') bad.push('no console error count');
if (typeof warns !== 'number') bad.push('no console warn count');
if (typeof b.drove !== 'string' || b.drove.trim().length < 8) bad.push('no line saying what was driven');

/* THE RECORD MUST BE ABOUT THIS FOLDER'S index.html. All zeros, a stale sha, or a missing one are
   all the same fault: numbers attached to bytes nobody is publishing. */
const idxPath = path.join(folder, 'index.html');
if (!fs.existsSync(idxPath)) bad.push('no index.html in ' + folder);
else {
  const local = crypto.createHash('sha256').update(fs.readFileSync(idxPath)).digest('hex');
  if (typeof m.served_index_sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(m.served_index_sha256))
    bad.push('measured.served_index_sha256 is missing or not a sha256: ' + JSON.stringify(m.served_index_sha256));
  else if (m.served_index_sha256 !== local)
    bad.push('the record measured index ' + m.served_index_sha256.slice(0, 16) + ' but this folder is ' + local.slice(0, 16) + ' - re-measure the bytes you are publishing');
}

/* THE ONE SIGNAL THAT SAYS A BUILD HAS NO FARES IN IT. */
if (!('jobError' in b)) bad.push('no jobError field (true, false or the message)');
else if (b.jobError) bad.push('the job layer failed on load: ' + String(b.jobError).slice(0, 140));
if (b.jobMounted === false) bad.push('the job layer never mounted (jobMounted is false)');
if (typeof errs === 'number' && errs > 0) bad.push('the driven run logged ' + errs + ' console error(s)');

if (bad.length) { bad.forEach(x => console.error('FAIL: boot-check.json: ' + x)); process.exit(1); }
console.log('   driven: ' + b.drove.slice(0, 90));
console.log('   ' + runs.length + ' runs ' + JSON.stringify(runs) + ' ms, median ' + m.drivable_ms + ', errors ' + errs + ', warns ' + warns + ', jobError ' + b.jobError);
console.log('   measured against index ' + m.served_index_sha256.slice(0, 16) + ', which is this folder\'s index.html');
