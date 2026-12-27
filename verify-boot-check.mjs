// verify-boot-check.mjs <build-folder>
// A RECORD THAT NAMES BYTES IT DID NOT MEASURE IS WORSE THAN NO RECORD. boot-check.json carries
// measured.served_index_sha256, the hash of the index.html that was actually loaded when the numbers
// were taken. It went stale twice tonight - once because make-build-json stamped a hand-written file,
// and once because the prose was updated and the measurement was not - so the check lives here now
// instead of in a habit.
//
// Run it after make-build-json.mjs and before publishing. It fails if:
//   - the served index.html does not hash to measured.served_index_sha256, or
//   - the local index.html does not hash to the same value (the record must describe the tree being
//     published, not a tree that has since changed), or
//   - the measured block has no timestamp or method.
import fs from 'fs';
import crypto from 'crypto';

const folder = process.argv[2];
if (!folder) { console.error('usage: node verify-boot-check.mjs <build-folder>'); process.exit(2); }
const path = folder + '/boot-check.json';
if (!fs.existsSync(path)) { console.error('   boot-check.json: MISSING - no record to verify'); process.exit(1); }
const doc = JSON.parse(fs.readFileSync(path, 'utf8'));
const m = doc.measured || {};
const fail = (msg) => { console.error('   boot-check.json: FAIL - ' + msg); process.exitCode = 1; };

if (!m.at) fail('measured.at is missing');
if (!m.method) fail('measured.method is missing');
if (!m.served_index_sha256) fail('measured.served_index_sha256 is missing');

const local = crypto.createHash('sha256').update(fs.readFileSync(folder + '/index.html')).digest('hex');
if (m.served_index_sha256 && local !== m.served_index_sha256) {
  fail('the local index.html is ' + local.slice(0, 16) + ' but the record measured ' + m.served_index_sha256.slice(0, 16) +
       ' - re-run boot-check.mjs against the served build, or the record is describing bytes this folder no longer has');
}

const served = doc.served;
if (served) {
  try {
    const html = await (await fetch(served + 'index.html?vb=' + Date.now())).text();
    const got = crypto.createHash('sha256').update(html).digest('hex');
    if (m.served_index_sha256 && got !== m.served_index_sha256) {
      fail('the CDN is serving ' + got.slice(0, 16) + ' but the record measured ' + m.served_index_sha256.slice(0, 16) +
           ' - the numbers in this record are about bytes that are not on the site');
    } else if (got === m.served_index_sha256) {
      console.log('   boot-check.json: served index.html matches the measured sha ' + got.slice(0, 16));
    }
  } catch (e) {
    fail('could not fetch ' + served + ' (' + e.message + ')');
  }
}
if (!process.exitCode) console.log('   boot-check.json: OK - ' + (m.runs_ms || []).length + ' runs, median ' + m.drivable_ms + ' ms, measured against the served bytes');
