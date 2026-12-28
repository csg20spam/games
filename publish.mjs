// publish.mjs <build-folder> "<commit message>"
// THE ORDER IS THE FIX. A manifest check at the end of a publish tells you afterwards that the record is
// broken - it happened three times in one night, and each time the served bytes and the record disagreed
// while every number taken off the build was uncitable. So this refuses to deploy unless the record already
// describes the tree going out, and it refuses to write a record from a boot measurement that is stale or
// from fewer than three runs.
import {execFileSync, execSync} from 'child_process';
import fs from 'fs';
import crypto from 'crypto';

const folder = process.argv[2];
const message = process.argv[3];
if (!folder || !message) { console.error('usage: node publish.mjs <build-folder> "<commit message>"'); process.exit(2); }
const run = (cmd, args) => execFileSync(cmd, args, {stdio: 'inherit'});
const fail = (why) => { console.error('   publish: REFUSED - ' + why); process.exit(1); };

/* 1. the boot record must describe THIS tree and carry at least three runs */
const localIndex = crypto.createHash('sha256').update(fs.readFileSync(folder + '/index.html')).digest('hex');
let bc = {};
try { bc = JSON.parse(fs.readFileSync(folder + '/boot-check.json', 'utf8')); } catch (e) { fail('no boot-check.json'); }
const m = bc.measured || {};
if ((m.runs_ms || []).length < 3) fail('boot-check.json has ' + (m.runs_ms || []).length + ' run(s); three are needed - run boot-check.mjs with --runs-file until it writes one');
if (m.served_index_sha256 !== localIndex) fail('boot-check.json measured ' + String(m.served_index_sha256).slice(0, 16) + ' but this tree is ' + localIndex.slice(0, 16) + ' - re-measure the served bytes for the tree you are deploying');

/* 2. the record is generated, never hand-written */
run('node', ['make-build-json.mjs', folder]);

/* 3. and it must already describe the tree about to go out */
run('node', ['verify-manifest.mjs', folder, '--local']);

/* 4. deploy */
execSync('git add ' + folder + '/build.json ' + folder + '/boot-check.json', {stdio: 'inherit'});
execSync('git commit -m ' + JSON.stringify(message), {stdio: 'inherit'});
execSync('git push -q origin HEAD', {stdio: 'inherit'});
const head = execSync('git rev-parse --short HEAD').toString().trim();
console.log('   publish: pushed ' + head + ', waiting for Pages');

/* 5. wait for the served record to be this one, then verify it */
const localBuild = fs.readFileSync(folder + '/build.json');
const want = crypto.createHash('sha256').update(localBuild).digest('hex');
const url = 'https://csg20spam.github.io/games/' + folder.replace(/\/$/, '') + '/build.json';
let served = false;
for (let i = 0; i < 40; i++) {
  await new Promise(r => setTimeout(r, 6000));
  try {
    const res = await fetch(url + '?p=' + Date.now(), {cache: 'no-store'});
    const buf = Buffer.from(await res.arrayBuffer());
    if (crypto.createHash('sha256').update(buf).digest('hex') === want) { served = true; break; }
  } catch (e) {}
}
if (!served) fail('Pages never served build.json for ' + head + ' - the record on the site is not the one that was pushed');
run('node', ['verify-manifest.mjs', folder]);
