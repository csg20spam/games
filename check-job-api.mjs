// check-job-api.mjs <build-folder>
// THE GATE FOR A DEAD GAME LAYER. index.html reaches into the object createJob() returns, and
// twice tonight it called a method that object does not have: window.__job.patienceFor on 12aa
// (undefined global) and job.patienceFor on 12ac (no such method). Both threw inside a try/catch
// that printed one warn line, so the city loaded and the game did not. This instantiates the real
// job module in node and fails the publish if index.html calls anything it does not return.
import fs from 'fs';
const folder = process.argv[2];
if (!folder) { console.error('usage: node check-job-api.mjs <build-folder>'); process.exit(2); }
const html = fs.readFileSync(folder + '/index.html', 'utf8');
const used = new Set();
for (const m of html.matchAll(/\bjob\.([A-Za-z_$][\w$]*)\s*\(/g)) used.add(m[1]);
if (!used.size) { console.error('FAIL: no job.<method>() calls found in ' + folder + '/index.html - the job layer is gone'); process.exit(1); }
const mod = await import(new URL('./' + folder + '/game/job.js', import.meta.url).href);
if (typeof mod.createJob !== 'function') { console.error('FAIL: game/job.js does not export createJob'); process.exit(1); }
const j = mod.createJob({ shop: { x: 0, z: 0, name: 'gate', dish: 'gate', id: 'BDR-068' }, customer: { x: 1, z: 1 } });
const missing = [...used].filter(k => typeof j[k] !== 'function');
if (missing.length) {
  console.error('FAIL: index.html calls ' + missing.map(k => 'job.' + k + '()').join(', ') +
    ' but createJob() returns: ' + Object.keys(j).join(', '));
  process.exit(1);
}
console.log('   job methods called: ' + [...used].sort().join(', ') + ' - all present on createJob()');
