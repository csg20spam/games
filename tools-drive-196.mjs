// Drive instrument for the three doors, 27 Dec 03:35.
// Usage: node tools-drive-196.mjs <build-url> <door-name-fragment>
// Places the car 6 m out in the street, calibrates the heading offset in-page (drive 30 frames at
// heading 0, measure the travel direction, subtract), then drives with the throttle held and
// reports the signed distance to the fascia, the deepest point reached, whether it stopped, and
// the nearest drawn surface from the car centre.
// KNOWN STATE: the heading offset is real (about 48 degrees at Merwans), so any run that assumes
// heading == travel direction drives along the frontage instead of into it. The calibration below
// is written for that and has not yet produced a completed run: the harness timed out on it.
// One clean run on 196 without calibration: car closed from 5.99 m to 4.55 m of the Merwans fascia
// in 120 frames, still moving at 2.4 m/s, so it had not reached the wall inside the frame budget.
import {spawn} from 'child_process';import fs from 'fs';
const LOG='/tmp/drive196.log';try{fs.unlinkSync(LOG);}catch(e){}
const say=m=>{try{fs.appendFileSync(LOG,m+'\n');}catch(e){}};
say('BEGIN');
setTimeout(()=>{say('HARD_TIMEOUT');process.exit(0);},95000);
const URL=process.argv[2],WANT=process.argv[3]||'Merwans',DP=23100+Math.floor(Math.random()*80);
spawn('/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--remote-debugging-port='+DP,'--user-data-dir=/tmp/d6-'+Date.now(),'--window-size=390,844','about:blank'],{stdio:'ignore'});
let ok=false;for(let i=0;i<40;i++){try{await (await fetch('http://127.0.0.1:'+DP+'/json/version',{signal:AbortSignal.timeout(700)})).json();ok=true;break;}catch(e){await new Promise(r=>setTimeout(r,250));}}
say('ATTACH '+(ok?'ok':'fail'));if(!ok){say('DONE');process.exit(0);}
const l=await (await fetch('http://127.0.0.1:'+DP+'/json/list',{signal:AbortSignal.timeout(2000)})).json();const tg=l.find(t=>t.type==='page');
const ws=new WebSocket(tg.webSocketDebuggerUrl);let id=0;const pend=new Map();await new Promise(r=>ws.onopen=r);
const cerrs=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);
 if(m.method==='Log.entryAdded'&&m.params.entry.level!=='verbose')cerrs.push(m.params.entry.level+': '+(m.params.entry.text||'').slice(0,120));
 if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}};
const cmd=(m,pp={})=>{const i=++id;ws.send(JSON.stringify({id:i,method:m,params:pp}));return new Promise(r=>pend.set(i,r));};
const ev=async x=>{const r=await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});return r.result?.result?.value ?? ('ERR '+(r.result?.exceptionDetails?.exception?.description||'').slice(0,160));};
await cmd('Page.enable');await cmd('Runtime.enable');await cmd('Log.enable');
await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await cmd('Page.navigate',{url:URL+'?cb='+Date.now()});
for(let k=0;k<200;k++){if(await ev('!!(window.__booted&&window.__world&&window.__step)')===true)break;await new Promise(r=>setTimeout(r,100));}
await new Promise(r=>setTimeout(r,1200));
const d=JSON.parse(fs.readFileSync('/tmp/doors-three.json','utf8')).find(x=>x.name.indexOf(WANT)>=0);
const r=await ev(`(function(){
  var W=window.__world,T=window.__THREE,s=W.scene,c=W.car;
  var fx=${d.fx},fz=${d.fz},nx=${d.nx},nz=${d.nz};
  var tgt=Math.atan2(-nx,-nz);            /* direction we want the car to travel */
  function place(h){c.x=fx+nx*6; c.z=fz+nz*6; c.speed=0; c.steer=0; c.heading=h;}
  function step(n){window.__step(n,1/60);}
  /* calibrate: drive 30 frames at heading 0 and see which way the car actually goes */
  place(0); step(30);
  var dx=c.x-(fx+nx*6), dz=c.z-(fz+nz*6);
  var phi=Math.atan2(dx,dz);              /* actual travel direction at heading 0 */
  var hUse=tgt-phi;                        /* heading that makes travel point at the wall */
  /* verify the correction points at the wall */
  place(hUse); step(30);
  var d1=(c.x-fx)*nx+(c.z-fz)*nz;
  var verified=d1<5.6;
  place(hUse);
  var traj=[],stop=null;
  window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowUp',key:'ArrowUp',bubbles:true}));
  for(var k=0;k<20;k++){
    step(6);
    var dd=(c.x-fx)*nx+(c.z-fz)*nz;
    traj.push({f:(k+1)*6,d:+dd.toFixed(2),sp:+c.speed.toFixed(2)});
    if(Math.abs(c.speed)<0.15&&k>4){stop=(k+1)*6;break;}
  }
  window.dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowUp',key:'ArrowUp',bubbles:true}));
  var rc=new T.Raycaster(),near=null;
  for(var a=0;a<24;a++){
    var th=a*Math.PI/12;
    rc.set(new T.Vector3(c.x,1.0,c.z),new T.Vector3(Math.sin(th),0,Math.cos(th)));rc.far=12;
    var hs=rc.intersectObjects(s.children,true);
    for(var h=0;h<hs.length;h++){var nm=hs[h].object.name||hs[h].object.type;
      if(/ground|road|pave|player|ped|person|crowd/i.test(nm))continue;
      if(near===null||hs[h].distance<near.d)near={d:+hs[h].distance.toFixed(2),th:Math.round(th*180/Math.PI),surf:nm};
      break;}
  }
  return JSON.stringify({name:'${d.name}',phiDeg:Math.round(phi*180/Math.PI),hUse:+hUse.toFixed(2),
    verifiedHeading:verified, probeD:+d1.toFixed(2), stoppedAtFrame:stop,frames:traj.length*6,
    deepestD:Math.min.apply(null,traj.map(function(t){return t.d;})),
    finalD:+((c.x-fx)*nx+(c.z-fz)*nz).toFixed(2),
    final:{x:+c.x.toFixed(2),z:+c.z.toFixed(2),sp:+c.speed.toFixed(2)},
    nearestDrawn:near, traj:traj.filter(function(_,i){return i%4===0||i===traj.length-1;})});
})()`);
say(r);
say('CONSOLE '+JSON.stringify(cerrs.slice(0,6)));
say('DONE');process.exit(0);
