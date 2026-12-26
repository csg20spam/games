import {spawn} from 'child_process';import fs from 'fs';
const LOG='/tmp/thr.log';try{fs.unlinkSync(LOG);}catch(e){}
const say=m=>{try{fs.appendFileSync(LOG,m+'\n');}catch(e){}};
say('BEGIN');
setTimeout(()=>{say('HARD_TIMEOUT');process.exit(0);},80000);
const URL=process.argv[2],DP=22900+Math.floor(Math.random()*80);
spawn('/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--remote-debugging-port='+DP,'--user-data-dir=/tmp/th-'+Date.now(),'--window-size=390,844','about:blank'],{stdio:'ignore'});
let ok=false;for(let i=0;i<40;i++){try{await (await fetch('http://127.0.0.1:'+DP+'/json/version',{signal:AbortSignal.timeout(700)})).json();ok=true;break;}catch(e){await new Promise(r=>setTimeout(r,250));}}
say('ATTACH '+(ok?'ok':'fail'));if(!ok){say('DONE');process.exit(0);}
const l=await (await fetch('http://127.0.0.1:'+DP+'/json/list',{signal:AbortSignal.timeout(2000)})).json();const tg=l.find(t=>t.type==='page');
const ws=new WebSocket(tg.webSocketDebuggerUrl);let id=0;const pend=new Map();await new Promise(r=>ws.onopen=r);
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}};
const cmd=(m,pp={})=>{const i=++id;ws.send(JSON.stringify({id:i,method:m,params:pp}));return new Promise(r=>pend.set(i,r));};
const ev=async x=>{const r=await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});return r.result?.result?.value ?? ('ERR '+(r.result?.exceptionDetails?.exception?.description||'').slice(0,160));};
await cmd('Page.enable');await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await cmd('Page.navigate',{url:URL+'?cb='+Date.now()});
for(let k=0;k<200;k++){if(await ev('!!(window.__booted&&window.__world&&window.__step)')===true)break;await new Promise(r=>setTimeout(r,100));}
say('BOOTED');
await new Promise(r=>setTimeout(r,1500));
say('state '+await ev(`(function(){var o={};
 o.modal=(window.__askConfirm&&window.__askConfirm.isOpen)?window.__askConfirm.isOpen():null;
 o.drive=window.__world.input?window.__world.input.drive:'n/a';
 o.speed=+window.__world.car.speed.toFixed(2);
 o.x=+window.__world.car.x.toFixed(1);o.z=+window.__world.car.z.toFixed(1);
 return JSON.stringify(o);})()`));
const doors=JSON.parse(fs.readFileSync('/tmp/doors-three.json','utf8'));
for(const d of doors){
  const r=await ev(`(function(){var W=window.__world,c=W.car,fx=${d.fx},fz=${d.fz},nx=${d.nx},nz=${d.nz};
    c.x=fx+nx*6; c.z=fz+nz*6; c.speed=0; c.steer=0; c.heading=Math.atan2(-nx,-nz);
    var x0=c.x,z0=c.z;
    var blocked=W.solid(c.x,c.z,1.05);
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowUp',key:'ArrowUp',bubbles:true}));
    window.__step(90,1/60);
    window.dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowUp',key:'ArrowUp',bubbles:true}));
    var moved=Math.hypot(c.x-x0,c.z-z0);
    return JSON.stringify({name:'${d.name}',blockedAtStart:blocked,moved:+moved.toFixed(2),speed:+c.speed.toFixed(2)});})()`);
  say(r);
}
say('DONE');process.exit(0);
