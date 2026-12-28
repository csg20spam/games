#!/usr/bin/env node
// verify-build-json.mjs <folder> - READ ONLY.
//
// Hashes every file on disk in the folder against that folder's own build.json and refuses to be
// quiet about a difference. Written after bandra-next12ap158 shipped a manifest recording
// bandra-next12ap157's index.html: 157's file and 158's are both 231,558 bytes and differ only in
// 65 "?v=" version queries, so every size check passed and one line of JSON was wrong for two hours.
//
//   exit 0  every file matches its digest, and every file on disk is in the manifest
//   exit 1  a digest, a size, a missing file, or an unlisted file
//   exit 2  cannot run: no folder, no build.json, unreadable JSON, no manifest
//
// It writes nothing and touches no network.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const folder = process.argv[2];
if (!folder) {
  console.error('usage: node verify-build-json.mjs <build-folder>');
  process.exit(2);
}
if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
  console.error(`FAIL: ${folder} is not a folder`);
  process.exit(2);
}
const bj = path.join(folder, 'build.json');
if (!fs.existsSync(bj)) {
  console.error(`FAIL: ${folder}/build.json not found`);
  process.exit(2);
}
let doc;
try {
  doc = JSON.parse(fs.readFileSync(bj, 'utf8'));
} catch (e) {
  console.error(`FAIL: ${folder}/build.json is not JSON: ${e.message}`);
  process.exit(2);
}
if (!doc || typeof doc.manifest !== 'object' || !doc.manifest) {
  console.error(`FAIL: ${folder}/build.json has no manifest`);
  process.exit(2);
}

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

/* buildId IS CHECKED HERE BECAUSE IT IS THE ONLY FIELD THAT NAMES THE BYTES. It is the first 12
   hex of index.html's own sha256, so a manifest cannot carry a wrong one and pass: a fixture
   whose build.json says "buildId":"NOT-THE-HASH-AT-ALL" used to exit 0, which meant the one
   identifier the page prints and the record carries was unverified by the verifier. */
let buildIdWant = null, buildIdBad = null;
const idxPath = path.join(folder, 'index.html');
if (!fs.existsSync(idxPath)) buildIdBad = 'no index.html to derive buildId from';
else {
  buildIdWant = sha(fs.readFileSync(idxPath)).slice(0, 12);
  if (!doc.buildId) buildIdBad = 'build.json has no buildId (expected ' + buildIdWant + ')';
  else if (doc.buildId !== buildIdWant) buildIdBad = 'build.json says buildId ' + doc.buildId + ' but index.html hashes to ' + buildIdWant;
}
const entries = Object.entries(doc.manifest);
const mismatch = [], missing = [], sized = [];
let ok = 0;

for (const [rel, meta] of entries) {
  const p = path.join(folder, rel);
  if (!fs.existsSync(p) || !fs.statSync(p).isFile()) { missing.push(rel); continue; }
  const bytes = fs.readFileSync(p);
  const actual = sha(bytes);
  if (actual !== meta.sha256) mismatch.push({ rel, expected: meta.sha256, actual, ebytes: meta.bytes, abytes: bytes.length });
  else if (bytes.length !== meta.bytes) sized.push({ rel, expected: meta.bytes, actual: bytes.length });
  else ok++;
}

/* every file on disk must be in the manifest too: an unlisted file is a stale manifest, and a
   manifest that is stale by one file is exactly the fault this exists for */
const onDisk = [];
(function walk(dir, rel) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) { walk(path.join(dir, e.name), r); continue; }
    if (r === 'build.json') continue;
    onDisk.push(r);
  }
})(folder, '');
const unlisted = onDisk.filter((r) => !(r in doc.manifest));

const name = path.basename(path.resolve(folder));
console.log(`== ${folder}`);
console.log(`   build.json says: ${doc.build}  (folder is ${name})${doc.build !== name ? '   WARNING: name does not match the folder' : ''}`);
console.log(`   ${ok} of ${entries.length} digests match, ${onDisk.length} files on disk`);

for (const m of mismatch) {
  console.log(`   MISMATCH ${m.rel}`);
  console.log(`            manifest ${m.expected} (${m.ebytes} B)`);
  console.log(`            on disk  ${m.actual} (${m.abytes} B)`);
}
for (const s of sized) console.log(`   SIZE     ${s.rel}: manifest ${s.expected} B, on disk ${s.actual} B`);
for (const m of missing) console.log(`   MISSING  ${m} is in the manifest, not on disk`);
for (const u of unlisted) console.log(`   UNLISTED ${u} is on disk, not in the manifest`);

const bad = mismatch.length + missing.length + sized.length + unlisted.length + (buildIdBad ? 1 : 0);
if (buildIdBad) console.log(`   BUILDID  ${buildIdBad}`);
if (bad) {
  console.log(`FAIL: ${bad} problem${bad === 1 ? '' : 's'} - ${mismatch.length} mismatch, ${sized.length} size, ${missing.length} missing, ${unlisted.length} unlisted`);
  process.exit(1);
}
console.log(`PASS: ${ok} of ${entries.length} digests match, every file on disk is listed`);
