import {spawn} from 'child_process';import fs from 'fs';
const LOG='/tmp/drive4.log';try{fs.unlinkSync(LOG);}catch(e){}
const say=m=>{try{fs.appendFileSync(LOG,m+'\n');}catch(e){}};
say('BEGIN');
setTimeout(()=>{say('HARD_TIMEOUT');process.exit(0);},95000);
const URL=process.argv[2],WANT=(process.argv[3]||'').split(',').filter(Boolean),DP=21100+Math.floor(Math.random()*60);
spawn('/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--remote-debugging-port='+DP,'--user-data-dir=/tmp/d4-'+Date.now(),'--window-size=390,844','about:blank'],{stdio:'ignore'});
let ok=false;for(let i=0;i<40;i++){try{await (await fetch('http://127.0.0.1:'+DP+'/json/version',{signal:AbortSignal.timeout(700)})).json();ok=true;break;}catch(e){await new Promise(r=>setTimeout(r,250));}}
say('ATTACH '+(ok?'ok':'fail'));
if(!ok){say('DONE');process.exit(0);}
const l=await (await fetch('http://127.0.0.1:'+DP+'/json/list',{signal:AbortSignal.timeout(2000)})).json();const tg=l.find(t=>t.type==='page');
const ws=new WebSocket(tg.webSocketDebuggerUrl);let id=0;const pend=new Map();await new Promise(r=>ws.onopen=r);
const cerrs=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);
  if(m.method==='Log.entryAdded'&&m.params.entry.level!=='verbose') cerrs.push(m.params.entry.level+': '+(m.params.entry.text||'').slice(0,140));
  if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}};
const cmd=(m,pp={})=>{const i=++id;ws.send(JSON.stringify({id:i,method:m,params:pp}));return new Promise(r=>pend.set(i,r));};
const ev=async x=>{const r=await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});return r.result?.result?.value ?? ('ERR '+(r.result?.exceptionDetails?.exception?.description||'').slice(0,200));};
await cmd('Page.enable');await cmd('Runtime.enable');await cmd('Log.enable');
await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await cmd('Page.navigate',{url:URL+'?cb='+Date.now()});
for(let k=0;k<150;k++){if(await ev('!!(window.__booted&&window.__world&&window.__step)')===true)break;await new Promise(r=>setTimeout(r,250));}
await new Promise(r=>setTimeout(r,1200));
const DJ=JSON.parse(fs.readFileSync('/tmp/doors-three.json','utf8')).filter(d=>!WANT.length||WANT.indexOf(d.name)>=0);
for(const d of DJ){
  const r=await ev(`(function(){
    var W=window.__world,T=window.__THREE,s=W.scene,c=W.car,fx=${d.fx},fz=${d.fz},nx=${d.nx},nz=${d.nz};
    var res={name:'${d.name}',tries:[]};
    var angv=Math.atan2(-nx,-nz), startOff=null;
    for(var oi=0;oi<4;oi++){
      var off=[12,10,8,6][oi];
      c.x=fx+nx*off; c.z=fz+nz*off; c.speed=0; c.steer=0; c.heading=angv;
      window.__step(40,1/60);
      var drift=Math.hypot(c.x-(fx+nx*off),c.z-(fz+nz*off));
      res.tries.push('off='+off+' drift='+drift.toFixed(2));
      if(drift<0.2){startOff=off;break;}
    }
    if(startOff===null){res.ok=false;res.why='no stable start';return JSON.stringify(res);}
    var best=null,cands=[angv,angv+Math.PI/2,angv-Math.PI/2,angv+Math.PI];
    for(var ci=0;ci<cands.length;ci++){
      c.x=fx+nx*startOff; c.z=fz+nz*startOff; c.speed=0; c.steer=0; c.heading=cands[ci];
      var x0=c.x,z0=c.z; window.__step(30,1/60);
      var mx=c.x-x0,mz=c.z-z0,mag=Math.hypot(mx,mz);
      var dot=mag>0.05?(-nx*mx-nz*mz)/mag:-9;
      if(best===null||dot>best.dot)best={h:cands[ci],dot:dot};
    }
    res.heading=+best.h.toFixed(2); res.headingDot=+best.dot.toFixed(2);
    c.x=fx+nx*startOff; c.z=fz+nz*startOff; c.speed=0; c.steer=0; c.heading=best.h;
    var traj=[],stopped=null;
    for(var k=0;k<40;k++){
      window.__step(10,1/60);
      var dd=(c.x-fx)*nx+(c.z-fz)*nz;
      traj.push({f:(k+1)*10,d:+dd.toFixed(2),sp:+c.speed.toFixed(2)});
      if(Math.abs(c.speed)<0.15&&k>3){stopped=(k+1)*10;break;}
    }
    res.stoppedAtFrame=stopped; res.frames=traj.length*10;
    res.traj=traj.filter(function(_,ix){return ix%4===0||ix===traj.length-1;});
    var rc=new T.Raycaster(),near=null;
    for(var a=0;a<16;a++){
      var th=a*Math.PI/8;
      rc.set(new T.Vector3(c.x,1.0,c.z), new T.Vector3(Math.sin(th),0,Math.cos(th))); rc.far=12;
      var hs=rc.intersectObjects(s.children,true);
      for(var h2=0;h2<hs.length;h2++){var n3=hs[h2].object.name||hs[h2].object.type; if(/ground|road|pave/i.test(n3))continue;
        if(near===null||hs[h2].distance<near.d) near={d:hs[h2].distance,th:th,surf:n3}; break;}
    }
    res.nearest=near?{d:+near.d.toFixed(2),dirDeg:Math.round(near.th*180/Math.PI),surf:near.surf}:null;
    res.final={x:+c.x.toFixed(2),z:+c.z.toFixed(2),sp:+c.speed.toFixed(2),dToFascia:+((c.x-fx)*nx+(c.z-fz)*nz).toFixed(2)};
    res.solidAtCentre=W.solid(c.x,c.z,0.05);
    res.ok=true; return JSON.stringify(res);
  })()`);
  say(r);
}
say('CONSOLE '+JSON.stringify(cerrs.slice(0,8)));
say('DONE');process.exit(0);
