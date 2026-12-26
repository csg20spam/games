import {spawn} from 'child_process';import fs from 'fs';
const LOG='/tmp/drivewall.log';try{fs.unlinkSync(LOG);}catch(e){}
const say=m=>{try{fs.appendFileSync(LOG,m+'\n');}catch(e){}};
say('BEGIN');
setTimeout(()=>{say('HARD_TIMEOUT');process.exit(0);},85000);
const URL=process.argv[2],DP=20500+Math.floor(Math.random()*60);
spawn('/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--remote-debugging-port='+DP,'--user-data-dir=/tmp/dw4-'+Date.now(),'--window-size=390,844','about:blank'],{stdio:'ignore'});
let ok=false;for(let i=0;i<40;i++){try{await (await fetch('http://127.0.0.1:'+DP+'/json/version')).json();ok=true;break;}catch(e){await new Promise(r=>setTimeout(r,250));}}
say('ATTACH '+(ok?'ok':'fail'));
if(!ok){say('DONE');process.exit(0);}
const l=await (await fetch('http://127.0.0.1:'+DP+'/json/list')).json();const tg=l.find(t=>t.type==='page');
const ws=new WebSocket(tg.webSocketDebuggerUrl);let id=0;const pend=new Map();await new Promise(r=>ws.onopen=r);
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}};
const cmd=(m,pp={})=>{const i=++id;ws.send(JSON.stringify({id:i,method:m,params:pp}));return new Promise(r=>pend.set(i,r));};
const ev=async x=>{const r=await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});return r.result?.result?.value ?? ('ERR '+(r.result?.exceptionDetails?.exception?.description||'').slice(0,200));};
await cmd('Page.enable');await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await cmd('Page.navigate',{url:URL+'?cb='+Date.now()});
for(let k=0;k<150;k++){if(await ev('!!(window.__booted&&window.__world&&window.__step)')===true)break;await new Promise(r=>setTimeout(r,250));}
await new Promise(r=>setTimeout(r,1200));
const DJ=JSON.parse(fs.readFileSync('/tmp/doors-two.json','utf8'));
await ev("window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowUp',key:'ArrowUp',bubbles:true}));1");
for(const d of DJ){
  const r=await ev(`(function(){
    var W=window.__world,c=W.car,fx=${d.fx},fz=${d.fz},nx=${d.nx},nz=${d.nz};
    function place(off,h){c.x=fx+nx*off; c.z=fz+nz*off; c.speed=0; c.steer=0; c.heading=h; c.vx=0; c.vz=0;}
    function dd(){return (c.x-fx)*nx+(c.z-fz)*nz;}
    var out={name:'${d.name}',tries:[]};
    var angv=Math.atan2(-nx,-nz);
    var cands=[angv,angv+Math.PI/2,angv-Math.PI/2,angv+Math.PI];
    var startOff=null,hUse=null;
    for(var oi=0;oi<2 && hUse===null;oi++){
      var off=6-oi*2;
      place(off,angv); window.__step(30,1/60);
      var moved=Math.abs(dd()-off);
      if(moved>0.3){ out.tries.push('off='+off+' ejected '+moved.toFixed(2)); continue; }
      for(var ci=0;ci<cands.length;ci++){
        place(off,cands[ci]); window.__step(60,1/60);
        var d1=dd();
        if(d1<off-1.0){ hUse=cands[ci]; startOff=off; out.tries.push('off='+off+' h='+cands[ci].toFixed(2)+' drove to '+d1.toFixed(2)); break; }
      }
    }
    if(hUse===null){ out.ok=false; return JSON.stringify(out); }
    place(startOff,hUse);
    var best=99,hist=[],atMin=null;
    for(var k=0;k<40;k++){
      window.__step(10,1/60);
      var v=dd();
      if(v<best){best=v; atMin={x:+c.x.toFixed(2),z:+c.z.toFixed(2),sp:+c.speed.toFixed(2)};}
      if(k%8===0) hist.push(+v.toFixed(2));
    }
    out.ok=true; out.startOff=startOff; out.heading=+hUse.toFixed(2);
    out.min=+best.toFixed(2); out.atMin=atMin; out.hist=hist;
    out.final={d:+dd().toFixed(2),sp:+c.speed.toFixed(2)};
    out.solidAtCentre=W.solid(c.x,c.z,0.05);
    return JSON.stringify(out);
  })()`);
  say(r);
}
await ev("window.dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowUp',key:'ArrowUp',bubbles:true}));1");
say('CONSOLE '+await ev("JSON.stringify((window.__errors||window.__consoleErrors||[]).slice?0:0)"));
say('DONE');process.exit(0);
