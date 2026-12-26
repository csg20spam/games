import {spawn} from 'child_process';import fs from 'fs';
const LOG='/tmp/wallline.log';try{fs.unlinkSync(LOG);}catch(e){}
const say=m=>{try{fs.appendFileSync(LOG,m+'\n');}catch(e){}};
say('BEGIN');
setTimeout(()=>{say('HARD_TIMEOUT');process.exit(0);},110000);
const URL=process.argv[2],DP=20700+Math.floor(Math.random()*60);
spawn('/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--remote-debugging-port='+DP,'--user-data-dir=/tmp/wl-'+Date.now(),'--window-size=390,844','about:blank'],{stdio:'ignore'});
let ok=false;for(let i=0;i<40;i++){try{await (await fetch('http://127.0.0.1:'+DP+'/json/version')).json();ok=true;break;}catch(e){await new Promise(r=>setTimeout(r,250));}}
say('ATTACH '+(ok?'ok':'fail'));
if(!ok){say('DONE');process.exit(0);}
const l=await (await fetch('http://127.0.0.1:'+DP+'/json/list')).json();const tg=l.find(t=>t.type==='page');
const ws=new WebSocket(tg.webSocketDebuggerUrl);let id=0;const pend=new Map();await new Promise(r=>ws.onopen=r);
const cerrs=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);
  if(m.method==='Log.entryAdded'&&m.params.entry.level!=='verbose') cerrs.push(m.params.entry.level+': '+(m.params.entry.text||'').slice(0,160));
  if(m.method==='Runtime.consoleAPICalled'&&(m.params.type==='error'||m.params.type==='warning')) cerrs.push(m.params.type+': '+(m.params.args||[]).map(a=>String(a.value||'')).join(' ').slice(0,160));
  if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}};
const cmd=(m,pp={})=>{const i=++id;ws.send(JSON.stringify({id:i,method:m,params:pp}));return new Promise(r=>pend.set(i,r));};
const ev=async x=>{const r=await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});return r.result?.result?.value ?? ('ERR '+(r.result?.exceptionDetails?.exception?.description||'').slice(0,200));};
await cmd('Page.enable');await cmd('Runtime.enable');await cmd('Log.enable');
await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await cmd('Page.navigate',{url:URL+'?cb='+Date.now()});
for(let k=0;k<150;k++){if(await ev('!!(window.__booted&&window.__world&&window.__step)')===true)break;await new Promise(r=>setTimeout(r,250));}
await new Promise(r=>setTimeout(r,1500));
const DJ=JSON.parse(fs.readFileSync('/tmp/doors-three.json','utf8'));
// STEP 1
const step1=await ev(`(function(){
  var W=window.__world,T=window.__THREE,s=W.scene,D=${JSON.stringify(DJ)},out=[];
  for(var i=0;i<D.length;i++){
    var d=D[i],fx=d.fx,fz=d.fz,nx=d.nx,nz=d.nz,ux=-nz,uz=nx;
    var rc=new T.Raycaster(), line=[];
    for(var t=-3.0;t<=3.001;t+=0.25){
      var px=fx+ux*t, pz=fz+uz*t;
      rc.set(new T.Vector3(px+nx*6,1.0,pz+nz*6), new T.Vector3(-nx,0,-nz)); rc.far=10;
      var hits=rc.intersectObjects(s.children,true), ds=null, nm=null;
      for(var h=0;h<hits.length;h++){ var n2=hits[h].object.name||hits[h].object.type; if(/ground|road|pave/i.test(n2)) continue; ds=6-hits[h].distance; nm=n2; break; }
      if(ds===null){ line.push({t:+t.toFixed(2),surf:null}); continue; }
      var faceOut=null,faceIn=null;
      for(var dd=2.0;dd>=-4.001;dd-=0.05){
        if(W.solid(px+nx*dd,pz+nz*dd,0.05)){ if(faceOut===null)faceOut=dd; faceIn=dd; }
      }
      line.push({t:+t.toFixed(2),surf:nm,wall:+ds.toFixed(2),
        faceOut:faceOut===null?null:+faceOut.toFixed(2),
        faceIn:faceIn===null?null:+faceIn.toFixed(2),
        pen:(faceOut===null||ds===null)?null:+(ds-faceOut).toFixed(2)});
    }
    var pens=line.filter(function(r){return r.pen!==null;}).map(function(r){return r.pen;});
    out.push({name:d.name,samples:line.length,withSlab:pens.length,
      penMax:pens.length?Math.max.apply(null,pens):null,
      penMin:pens.length?Math.min.apply(null,pens):null,
      line:line});
  }
  return JSON.stringify(out);
})()`);
fs.writeFileSync('/tmp/wallline-step1.json',step1);
say('STEP1 WROTE');
// STEP 2
const step2=await ev(`(function(){
  var W=window.__world,T=window.__THREE,s=W.scene,c=W.car,D=${JSON.stringify(DJ)},out=[];
  function place(off,h){c.x=0;c.z=0;c.speed=0;c.steer=0;c.heading=h;}
  for(var i=0;i<D.length;i++){
    var d=D[i],fx=d.fx,fz=d.fz,nx=d.nx,nz=d.nz,res={name:d.name,tries:[]};
    var angv=Math.atan2(-nx,-nz);
    // find a start point the car sits at
    var startOff=null;
    for(var oi=0;oi<6;oi++){
      var off=8-oi;
      c.x=fx+nx*off; c.z=fz+nz*off; c.speed=0; c.steer=0; c.heading=angv;
      window.__step(60,1/60);
      var drift=Math.hypot(c.x-(fx+nx*off),c.z-(fz+nz*off));
      res.tries.push('off='+off+' drift='+drift.toFixed(2));
      if(drift<0.2){ startOff=off; break; }
    }
    if(startOff===null){ res.ok=false; res.why='no stable start point'; out.push(res); continue; }
    // choose heading whose motion points at the wall
    var best=null;
    var cands=[angv,angv+Math.PI/2,angv-Math.PI/2,angv+Math.PI];
    for(var ci=0;ci<cands.length;ci++){
      c.x=fx+nx*startOff; c.z=fz+nz*startOff; c.speed=0; c.steer=0; c.heading=cands[ci];
      var x0=c.x,z0=c.z; window.__step(45,1/60);
      var mx=c.x-x0,mz=c.z-z0,mag=Math.hypot(mx,mz);
      var dot=mag>0.05?(-nx*mx-nz*mz)/mag:-9;
      if(best===null||dot>best.dot) best={h:cands[ci],dot:dot,mag:mag};
    }
    res.heading=+best.h.toFixed(2); res.headingDot=+best.dot.toFixed(2);
    // drive
    c.x=fx+nx*startOff; c.z=fz+nz*startOff; c.speed=0; c.steer=0; c.heading=best.h;
    var traj=[],stopped=-1;
    for(var k=0;k<70;k++){
      window.__step(10,1/60);
      var dd=(c.x-fx)*nx+(c.z-fz)*nz;
      traj.push({f:(k+1)*10,d:+dd.toFixed(2),sp:+c.speed.toFixed(2)});
      if(Math.abs(c.speed)<0.15 && k>2){ stopped=(k+1)*10; break; }
    }
    res.stoppedAtFrame=stopped; res.framesDriven=traj.length*10;
    res.traj=traj.filter(function(_,ix){return ix%5===0;}).concat([traj[traj.length-1]]);
    // nearest drawn surface from the car centre, 16 rays at 1 m
    var rc=new T.Raycaster(),near=null;
    for(var a=0;a<16;a++){
      var th=a*Math.PI/8, dx=Math.sin(th), dz=Math.cos(th);
      rc.set(new T.Vector3(c.x,1.0,c.z), new T.Vector3(dx,0,dz)); rc.far=12;
      var hs=rc.intersectObjects(s.children,true);
      for(var h2=0;h2<hs.length;h2++){ var n3=hs[h2].object.name||hs[h2].object.type; if(/ground|road|pave/i.test(n3)) continue;
        if(near===null||hs[h2].distance<near.dist) near={dist:hs[h2].distance,dir:th,surf:n3};
        break; }
    }
    res.nearestSurface=near?{dist:+near.dist.toFixed(2),dirDeg:Math.round(near.dir*180/Math.PI),surf:near.surf}:null;
    // is the car centre in front of or behind the wall line?
    var frontDist=null,backDist=null;
    rc.set(new T.Vector3(c.x,1.0,c.z), new T.Vector3(-nx,0,-nz)); rc.far=12;
    var hf=rc.intersectObjects(s.children,true);
    for(var q=0;q<hf.length;q++){ var n4=hf[q].object.name||hf[q].object.type; if(/ground|road|pave/i.test(n4)) continue; frontDist=hf[q].distance; break; }
    rc.set(new T.Vector3(c.x,1.0,c.z), new T.Vector3(nx,0,nz)); rc.far=12;
    var hb=rc.intersectObjects(s.children,true);
    for(var q2=0;q2<hb.length;q2++){ var n5=hb[q2].object.name||hb[q2].object.type; if(/ground|road|pave/i.test(n5)) continue; backDist=hb[q2].distance; break; }
    res.frontAlongNormal=frontDist===null?null:+frontDist.toFixed(2);
    res.backAlongNormal=backDist===null?null:+backDist.toFixed(2);
    res.final={x:+c.x.toFixed(2),z:+c.z.toFixed(2),sp:+c.speed.toFixed(2)};
    res.ok=true; out.push(res);
  }
  return JSON.stringify(out);
})()`);
fs.writeFileSync('/tmp/wallline-step2.json',step2);
say('STEP2 WROTE');
say('CONSOLE '+JSON.stringify(cerrs.slice(0,10)));
say('DONE');process.exit(0);
