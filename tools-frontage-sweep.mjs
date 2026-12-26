
import {spawn} from 'child_process';import fs from 'fs';
const LOG='/tmp/wallscan.log';try{fs.unlinkSync(LOG);}catch(e){}
const say=m=>{try{fs.appendFileSync(LOG,m+'\n');}catch(e){}};
say('BEGIN');
setTimeout(()=>{say('HARD_TIMEOUT');process.exit(0);},70000);
const URL=process.argv[2],DOORS=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),DP=19500+Math.floor(Math.random()*60);
spawn('/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--remote-debugging-port='+DP,'--user-data-dir=/tmp/ws-'+Date.now(),'--window-size=900,700','about:blank'],{stdio:'ignore'});
let ok=false;for(let i=0;i<40;i++){try{await (await fetch('http://127.0.0.1:'+DP+'/json/version')).json();ok=true;break;}catch(e){await new Promise(r=>setTimeout(r,250));}}
say('ATTACH '+(ok?'ok':'fail'));
if(!ok){say('DONE');process.exit(0);}
const l=await (await fetch('http://127.0.0.1:'+DP+'/json/list')).json();const tg=l.find(t=>t.type==='page');
const ws=new WebSocket(tg.webSocketDebuggerUrl);let id=0;const pend=new Map();await new Promise(r=>ws.onopen=r);
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}};
const cmd=(m,pp={})=>{const i=++id;ws.send(JSON.stringify({id:i,method:m,params:pp}));return new Promise(r=>pend.set(i,r));};
const ev=async x=>{const r=await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});return r.result?.result?.value ?? ('ERR '+(r.result?.exceptionDetails?.exception?.description||'').slice(0,200));};
await cmd('Page.enable');await cmd('Runtime.enable');await cmd('Page.navigate',{url:URL+'?cb='+Date.now()});
for(let k=0;k<160;k++){if(await ev('!!(window.__booted&&window.__world&&window.__THREE)')===true)break;await new Promise(r=>setTimeout(r,250));}
await new Promise(r=>setTimeout(r,2000));
const expr = `(function(){
  var T=window.__THREE, W=window.__world, s=W.scene, D=${JSON.stringify(DOORS)};
  var rc=new T.Raycaster(), out=[];
  for(var i=0;i<D.length;i++){
    var d=D[i], holes=0, samples=0;
    for(var k=-4;k<=4;k++){
      var t=k*0.9;
      var px=d.fx+(-d.nz)*t, pz=d.fz+(d.nx)*t;
      rc.set(new T.Vector3(px+d.nx*6,1.0,pz+d.nz*6), new T.Vector3(-d.nx,0,-d.nz)); rc.far=10;
      var hits=rc.intersectObjects(s.children,true), first=null;
      for(var h=0;h<hits.length;h++){ var nm=hits[h].object.name||hits[h].object.type; if(/ground|road|pave/i.test(nm)) continue; first=6-hits[h].distance; break; }
      if(first===null) continue;
      samples++;
      var sx=px+d.nx*(first-0.8), sz=pz+d.nz*(first-0.8);
      if(!W.solid(sx,sz,0.05)) holes++;
    }
    out.push({id:d.id,name:d.name,samples:samples,holes:holes});
  }
  return JSON.stringify(out);
})()`;
const res=await ev(expr);
fs.writeFileSync('/tmp/wallscan.json', res);
say('WROTE');
say('DONE');process.exit(0);
