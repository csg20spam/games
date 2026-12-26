import {spawn} from 'child_process';import fs from 'fs';
const LOG='/tmp/drivewall.log';try{fs.unlinkSync(LOG);}catch(e){}
const say=m=>{try{fs.appendFileSync(LOG,m+'\n');}catch(e){}};
say('BEGIN');
setTimeout(()=>{say('HARD_TIMEOUT');process.exit(0);},90000);
const URL=process.argv[2],DP=20100+Math.floor(Math.random()*60);
spawn('/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--remote-debugging-port='+DP,'--user-data-dir=/tmp/dw3-'+Date.now(),'--window-size=390,844','about:blank'],{stdio:'ignore'});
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
const DJ=JSON.parse(fs.readFileSync('/tmp/doors-three.json','utf8'));
const UP="window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowUp',key:'ArrowUp',bubbles:true}));1";
const DN="window.dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowUp',key:'ArrowUp',bubbles:true}));1";
await ev(UP);
const out=[];
for(const d of DJ){
  const r=await ev(`(function(){
    var W=window.__world,c=W.car,fx=${d.fx},fz=${d.fz},nx=${d.nx},nz=${d.nz};
    function at(h){c.x=fx+nx*6; c.z=fz+nz*6; c.speed=0; c.steer=0; c.heading=h;}
    function dd(){return (c.x-fx)*nx+(c.z-fz)*nz;}
    var angv=Math.atan2(-nx,-nz);
    var cands=[angv,angv+Math.PI/2,angv-Math.PI/2,angv+Math.PI];
    var hUse=null,log=[];
    for(var i=0;i<cands.length;i++){
      at(cands[i]); window.__step(40,1/60);
      var d1=dd(); log.push('h='+cands[i].toFixed(2)+' d='+d1.toFixed(2));
      if(d1<5.4){hUse=cands[i];break;}
    }
    if(hUse===null) return JSON.stringify({name:'${d.name}',ok:false,log:log});
    at(hUse);
    var best=99,crossed=null,minSp=99;
    for(var k=0;k<30;k++){
      window.__step(10,1/60);
      var v=dd();
      if(v<best)best=v;
      if(v<0&&crossed===null)crossed={step:k*10,d:+v.toFixed(2),x:+c.x.toFixed(2),z:+c.z.toFixed(2)};
    }
    return JSON.stringify({name:'${d.name}',ok:true,h:+hUse.toFixed(2),log:log,min:+best.toFixed(2),crossed:crossed,
      final:{d:+dd().toFixed(2),x:+c.x.toFixed(2),z:+c.z.toFixed(2),sp:+c.speed.toFixed(2),solidCar:W.solid(c.x,c.z,1.05)}});
  })()`);
  say(r); out.push(r);
}
await ev(DN);
say('DONE');process.exit(0);
