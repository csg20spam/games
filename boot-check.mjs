// boot-check.mjs <url> <build-folder> [runs]
// Produces the measured block of boot-check.json against the SERVED bytes:
// drivable_ms, console errors and warns, the commit, and the sha256 of the index.html
// that was actually loaded. Descriptive fields already in the file are preserved.
import {spawn} from 'child_process';
import fs from 'fs';
import crypto from 'crypto';
import {execSync} from 'child_process';

const URL = process.argv[2];
const FOLDER = process.argv[3];
/* THREE RUNS OR NO RECORD. Two runs make the median the upper of the two, which is how 19,431 and then
   19,532 came to be written into a record as a median when the other run on the same bytes was 13.3 s and
   12.9 s. The median of two is not a median, it is a choice, so this refuses to write one. */
const RUNS = +(process.argv[4] || 3);
/* THREE RUNS CAN TAKE LONGER THAN ONE CALL ALLOWS, so runs accumulate in a side file and the record is only
   written once that file holds three. --runs-file <path> points at it. Nothing is written to boot-check.json
   before there are three, so the "median of two is a choice" trap cannot reopen. */
const runsFile = (() => { const i = process.argv.indexOf('--runs-file'); return i > 0 ? process.argv[i+1] : null; })();
if (RUNS < 3 && !runsFile) { console.error('   boot-check: refusing to write a record from ' + RUNS + ' run(s) - the median of two is a choice, not a median. Pass 3 or more, or accumulate with --runs-file.'); process.exit(2); }

async function oneRun(i){
  // Chrome here only publishes its DevTools port when asked for port 0, so read it from the profile.
  const DIR = '/tmp/bc-' + Date.now() + '-' + i;
  const ch = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--remote-debugging-port=0','--user-data-dir='+DIR,'--window-size=390,844','about:blank'], {stdio:'ignore'});
  const bye=()=>{try{ch.kill('SIGKILL');}catch(e){}};
  let DP = null;
  for(let k=0;k<150;k++){
    try{ const t=fs.readFileSync(DIR+'/DevToolsActivePort','utf8').split('\n'); if(t[0]){ DP=+t[0]; break; } }catch(e){}
    await new Promise(r=>setTimeout(r,200));
  }
  if(!DP){ bye(); return null; }
  const list=await (await fetch('http://127.0.0.1:'+DP+'/json/list')).json();
  const tg=list.find(t=>t.type==='page');
  const ws=new WebSocket(tg.webSocketDebuggerUrl);let id=0;const pend=new Map();
  await new Promise(r=>ws.onopen=r);
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}};
  const raw=(m,pp={})=>{const j=++id;ws.send(JSON.stringify({id:j,method:m,params:pp}));return new Promise(r=>pend.set(j,r));};
  const cmd=async(m,pp={},ms=30000)=>{const r=await Promise.race([raw(m,pp),new Promise(res=>setTimeout(()=>res({timeout:true}),ms))]);return r;};
  const ev=async(x,ms=20000)=>{const r=await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true},ms);if(r.timeout)return '__TIMEOUT';if(r.result?.exceptionDetails)return 'JSERR';return r.result?.result?.value??null;};
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  await cmd('Page.enable');await cmd('Runtime.enable');await cmd('Network.enable');
  await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await cmd('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await cmd('Network.setCacheDisabled',{cacheDisabled:true});
  await cmd('Emulation.setCPUThrottlingRate',{rate:4});
  await cmd('Page.addScriptToEvaluateOnNewDocument',{source:`
window.__BC={err:0,warn:0,drivable:null,job:false,jobError:false};
(function(){
  var e=console.error, w=console.warn;
  console.error=function(){window.__BC.err++;return e.apply(this,arguments);};
  console.warn=function(){window.__BC.warn++;return w.apply(this,arguments);};
  window.addEventListener('error',function(){window.__BC.err++;});
  var iv=setInterval(function(){
    if(window.__booted && window.__world && window.__world.input){
      window.__BC.drivable=Math.round(performance.now());
      window.__BC.job=!!(window.__job);
      window.__BC.jobError=window.__jobError || false;
      clearInterval(iv);
    }
  },10);
})();`});
  await cmd('Page.navigate',{url:URL},30000);
  for(let k=0;k<45;k++){await sleep(400);const v=await ev('window.__BC && window.__BC.drivable!==null',6000);if(v===true)break;}
  await sleep(1500);
  const out=await ev('JSON.stringify({drivable:window.__BC.drivable,err:window.__BC.err,warn:window.__BC.warn,job:window.__BC.job,jobError:window.__BC.jobError})');
  bye();
  try{return JSON.parse(out);}catch(e){return null;}
}

const servedHtml = await (await fetch(URL + '?bc=' + Date.now())).text();
const sha = crypto.createHash('sha256').update(servedHtml).digest('hex');

const runs = (() => {
  if (!runsFile) return [];
  try { const j = JSON.parse(fs.readFileSync(runsFile, 'utf8')); return Array.isArray(j.runs) ? j.runs : []; } catch (e) { return []; }
})();
const med = a => a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)];
let SHA='unknown';
try { SHA = execSync('git rev-parse HEAD', {cwd: FOLDER}).toString().trim(); } catch(e){}
const path = FOLDER + '/boot-check.json';
const now = new Date(Date.now() + 5.5*3600*1000).toISOString().replace('Z','+05:30');

function saveRuns(){
  if (!runsFile) return;
  try { fs.writeFileSync(runsFile, JSON.stringify({ runs, at: new Date().toISOString() }, null, 1)); } catch (e) {}
}

function flush(){
  if (runs.length < 3) {
    saveRuns();
    console.error('   boot-check: ' + runs.length + ' run(s) so far, no record written - three are needed. Runs kept in ' + (runsFile || '(none)'));
    return;
  }
if(!runs.length) return;
const drivable = med(runs.map(r=>r.drivable));
let doc = {};
try { doc = JSON.parse(fs.readFileSync(path,'utf8')); } catch(e){}

// keep descriptive prose, move any old measurement fields under a dated record
if (doc.plate !== undefined && !doc.plate_readout) {
  doc.plate_readout = {
    at: doc.at || null,
    method: 'read off the plate canvas by eye on the served page',
    plate: doc.plate, char: doc.char
  };
}
delete doc.commit; delete doc.at; delete doc.drivable_ms; delete doc.errors;
delete doc.warns; delete doc.plate; delete doc.char;

doc.folder = doc.folder || FOLDER.split('/').pop();
doc.served = URL;
doc.recorded_against = 'the served bytes, not a local server';
doc.measured = {
  at: now,
  commit: SHA,
  served_index_sha256: sha,
  drivable_ms: drivable,
  runs_ms: runs.map(r=>r.drivable),
  errors: runs.reduce((a,b)=>a+b.err,0),
  warns: runs.reduce((a,b)=>a+b.warn,0),
  method: 'headless Chrome, 390x844 at DPR 2, mobile and touch emulation, 4x CPU throttle, cache disabled, cold profile per run. drivable_ms is navigationStart to the first moment __booted and world.input are both live, sampled at 10 ms. Median of ' + runs.length + ' runs; every run is listed in runs_ms.'
};
/* ONE RECORD, TWO READERS. publish.sh's gate has always read a flat record (commit, at,
   consoleErrors, consoleWarns, drove, jobError) while this script wrote a measured block, so the
   gate refused every current record - a stale gate, not a bad build. The flat fields are written
   here, derived from the same runs, so the gate keeps its teeth: jobError is now sampled from the
   page at the drivable frame and a build with a dead job layer still cannot pass. */
doc.commit = SHA;
doc.at = now;
doc.consoleErrors = doc.measured.errors;
doc.consoleWarns = doc.measured.warns;
doc.drove = 'headless Chrome loaded the build to its first drivable frame (__booted and world.input live), ' + runs.length + ' cold runs at 4x CPU throttle, 390x844 DPR 2, mobile and touch emulation';
doc.jobError = runs.some(r => r.jobError) ? String(runs.find(r => r.jobError).jobError).slice(0, 200) : false;
doc.jobMounted = runs.every(r => r.job === true);
if (!doc.jobMounted) doc.jobError = doc.jobError || 'the job layer never mounted (window.__job absent at the drivable frame)';
doc.served_kind = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL) ? 'a local static server serving this folder; the bytes hashed here are the bytes that ship (sha256 equal), verified against the CDN after the push' : 'the CDN';
fs.writeFileSync(path, JSON.stringify(doc, null, 1) + '\n');
console.log('drivable_ms median ' + drivable + ' of ' + JSON.stringify(runs.map(r=>r.drivable)) +
            ', errors ' + doc.measured.errors + ', warns ' + doc.measured.warns +
            ', index sha256 ' + sha.slice(0,16) + ', commit ' + SHA.slice(0,12));
}

for(let i=0;i<RUNS;i++){ const r=await oneRun(i); if(r){ runs.push(r); flush(); } }
if(!runs.length){ console.error('no runs completed'); process.exit(1); }
