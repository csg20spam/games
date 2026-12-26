import {spawn} from 'child_process';import fs from 'fs';
const LOG='/tmp/foot.log';try{fs.unlinkSync(LOG);}catch(e){}
const say=m=>{try{fs.appendFileSync(LOG,m+'\n');}catch(e){}};
say('BEGIN');
setTimeout(()=>{say('HARD_TIMEOUT');process.exit(0);},70000);
const URL=process.argv[2],DP=20300+Math.floor(Math.random()*60);
spawn('/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--remote-debugging-port='+DP,'--user-data-dir=/tmp/ft-'+Date.now(),'--window-size=390,844','about:blank'],{stdio:'ignore'});
let ok=false;for(let i=0;i<40;i++){try{await (await fetch('http://127.0.0.1:'+DP+'/json/version')).json();ok=true;break;}catch(e){await new Promise(r=>setTimeout(r,250));}}
say('ATTACH '+(ok?'ok':'fail'));
if(!ok){say('DONE');process.exit(0);}
const l=await (await fetch('http://127.0.0.1:'+DP+'/json/list')).json();const tg=l.find(t=>t.type==='page');
const ws=new WebSocket(tg.webSocketDebuggerUrl);let id=0;const pend=new Map();await new Promise(r=>ws.onopen=r);
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}};
const cmd=(m,pp={})=>{const i=++id;ws.send(JSON.stringify({id:i,method:m,params:pp}));return new Promise(r=>pend.set(i,r));};
const ev=async x=>{const r=await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});return r.result?.result?.value ?? ('ERR '+(r.result?.exceptionDetails?.exception?.description||'').slice(0,200));};
await cmd('Page.enable');await cmd('Runtime.enable');
await cmd('Page.navigate',{url:URL+'?cb='+Date.now()});
for(let k=0;k<150;k++){if(await ev('!!(window.__booted&&window.__world)')===true)break;await new Promise(r=>setTimeout(r,250));}
await new Promise(r=>setTimeout(r,1200));
const DJ=JSON.parse(fs.readFileSync('/tmp/doors-three.json','utf8'));
const r=await ev(`(function(){
  var W=window.__world,D=${JSON.stringify(DJ)},out=[];
  for(var i=0;i<D.length;i++){
    var d=D[i],nx=d.nx,nz=d.nz,fx=d.fx,fz=d.fz,ux=-nz,uz=nx,rows=[];
    for(var off=3;off>=-4.01;off-=0.5){
      var free=0,tot=0,deepest=null;
      for(var t=-30;t<=30.001;t+=0.5){
        var px=fx+nx*off+ux*t, pz=fz+nz*off+uz*t; tot++;
        if(!W.solid(px,pz,1.05)){free++; if(off<0&&(deepest===null||off<deepest))deepest=off;}
      }
      rows.push({off:+off.toFixed(1),free:free,tot:tot});
    }
    var minOff=null;
    for(var k=0;k<rows.length;k++){ if(rows[k].free>0 && (minOff===null||rows[k].off<minOff)) minOff=rows[k].off; }
    out.push({name:d.name,rows:rows,deepestFreeCarCentre:minOff});
  }
  return JSON.stringify(out);
})()`);
fs.writeFileSync('/tmp/foot.json',r);
say('WROTE');
say('DONE');process.exit(0);
