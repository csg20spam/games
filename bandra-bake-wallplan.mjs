/* bakeplan.mjs - per-WALL decision for the shop-band UV bake.
   Loads a build, takes facade2's triangles, clusters them into planar walls, decides each
   wall's player side by casting both normals against ROAD (solid false, pavementAt null),
   and reports what a per-wall texture swap would do.
   Usage: node bakeplan.mjs <url> */
import {spawn} from 'child_process';
const URL=process.argv[2], DP=10097;
const p=spawn('/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--remote-debugging-port='+DP,'--user-data-dir=/tmp/cpBp'+DP,'--window-size=1280,800','about:blank'],{stdio:'ignore'});
for(let i=0;i<60;i++){try{await (await fetch('http://127.0.0.1:'+DP+'/json/version')).json();break;}catch(e){await new Promise(r=>setTimeout(r,300));}}
const l=await (await fetch('http://127.0.0.1:'+DP+'/json/list')).json();const tg=l.find(t=>t.type==='page');
const ws=new WebSocket(tg.webSocketDebuggerUrl);let id=0;const pend=new Map();
await new Promise(r=>ws.onopen=r);
ws.onmessage=e=>{const m=JSON.parse(e.data); if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}};
const cmd=(m,pp={})=>{const i=++id;ws.send(JSON.stringify({id:i,method:m,params:pp}));return new Promise(r=>pend.set(i,r));};
const ev=async x=>{const r=await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});return r.result?.result?.value ?? ('ERR '+(r.result?.exceptionDetails?.exception?.description||'').slice(0,200));};
await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Page.navigate',{url:URL});
for(let k=0;k<90;k++){if(await ev('window.__booted')===true)break;await new Promise(r=>setTimeout(r,400));}
await new Promise(r=>setTimeout(r,1500));

const out = await ev(`(function(){
 var T=window.__THREE, w=window.__world, sc=w.scene;
 var tris=[];
 sc.traverse(function(o){ if(!o.isMesh||!o.material) return; if(!/^facade2/.test(o.name||'')) return;
  o.updateWorldMatrix(true,false);
  var g=o.geometry, ps=g.attributes.position, uv=g.attributes.uv; if(!ps||!uv) return;
  var idx=g.index?g.index.array:null, cnt=idx?idx.length:ps.count;
  var A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3(),e1=new T.Vector3(),e2=new T.Vector3(),n=new T.Vector3();
  for(var i=0;i<cnt;i+=3){
   var a=idx?idx[i]:i,b=idx?idx[i+1]:i+1,c=idx?idx[i+2]:i+2;
   A.fromBufferAttribute(ps,a).applyMatrix4(o.matrixWorld); B.fromBufferAttribute(ps,b).applyMatrix4(o.matrixWorld); C.fromBufferAttribute(ps,c).applyMatrix4(o.matrixWorld);
   e1.copy(B).sub(A); e2.copy(C).sub(A); n.copy(e1).cross(e2);
   var area = n.length()/2; if(area < 1e-6) continue;
   n.normalize();
   if(Math.abs(n.y) > 0.35) continue;
   /* canonical normal: (nx,nz) lexicographically positive, so a plane has one name */
   var flip = (n.x < -1e-6) || (Math.abs(n.x) <= 1e-6 && n.z < 0);
   var nx = flip ? -n.x : n.x, nz = flip ? -n.z : n.z;
   var cx=(A.x+B.x+C.x)/3, cy=(A.y+B.y+C.y)/3, cz=(A.z+B.z+C.z)/3;
   var dd = nx*cx + nz*cz;
   /* u direction: the edge with the largest projection on the wall's along axis */
   var alongx = nz, alongz = -nx;
   var best=0, dux=0, duz=0;
   var E=[[a,b],[b,c],[c,a]];
   for(var q=0;q<3;q++){
     var i0=E[q][0], i1=E[q][1];
     var p0=new T.Vector3().fromBufferAttribute(ps,i0).applyMatrix4(o.matrixWorld);
     var p1=new T.Vector3().fromBufferAttribute(ps,i1).applyMatrix4(o.matrixWorld);
     var dx=p1.x-p0.x, dz=p1.z-p0.z;
     var proj=Math.abs(dx*alongx+dz*alongz);
     if(proj>best){ best=proj; var duv=uv.getX(i1)-uv.getX(i0); var sgn=duv>=0?1:-1; dux=sgn*dx; duz=sgn*dz; }
   }
   tris.push({nx:+nx.toFixed(4), nz:+nz.toFixed(4), d:Math.round(dd*2)/2, along:Math.round((cx*alongx+cz*alongz)*2)/2,
              cx:cx, cz:cz, area:area, dux:dux, duz:duz});
  }
 });
 var T0=performance.now();
 /* cluster: same plane, then split along the wall where the gap between neighbouring faces exceeds 2 m */
 var planes={};
 for(var i2=0;i2<tris.length;i2++){ var t=tris[i2]; var k=t.nx+','+t.nz+','+t.d; (planes[k]||(planes[k]=[])).push(t); }
 var walls=[];
 for(var k2 in planes){
  var L=planes[k2]; L.sort(function(a,b){return a.along-b.along;});
  var cur=[L[0]], start=L[0].along, end=L[0].along;
  for(var j=1;j<L.length;j++){
   var t2=L[j];
   if(t2.along - end > 2.0){ walls.push(cur); cur=[t2]; } else cur.push(t2);
   end = Math.max(end, t2.along);
  }
  walls.push(cur);
 }
 var UP=new T.Vector3(0,1,0);
 function roadHit(cx,cz,nx,nz,sign){
  for(var t=0.5;t<=15.01;t+=0.5){
   var x=cx+nx*sign*t, z=cz+nz*sign*t;
   if(w.solid(x,z,0.3)) continue;
   var pav=w.pavementAt(x,z);
   if(pav===null) return t;
  }
  return null;
 }
 var res={walls:0,faces:0,oneSide:0,bothSides:0,noSide:0,needNorm:0,keepMirror:0,needNormArea:0,totalArea:0,
          dissentFaces:0, mixedWalls:0, ambFaces:0, samples:[], faceSigns:{pos:0,neg:0}};
 for(var wi=0;wi<walls.length;wi++){
  var W2=walls[wi]; if(!W2.length) continue;
  res.walls++;
  var area=0, cxs=0, czs=0, nx=W2[0].nx, nz=W2[0].nz;
  for(var f=0;f<W2.length;f++){ var t3=W2[f]; area+=t3.area; cxs+=t3.cx*t3.area; czs+=t3.cz*t3.area; }
  cxs/=area; czs/=area;
  res.faces+=W2.length; res.totalArea+=area;
  var hp=roadHit(cxs,czs,nx,nz,1), hm=roadHit(cxs,czs,nx,nz,-1);
  var side=0;
  if(hp!==null && hm===null) { side=1; res.oneSide++; }
  else if(hp===null && hm!==null) { side=-1; res.oneSide++; }
  else if(hp!==null && hm!==null) { side = hp<=hm?1:-1; res.bothSides++; }
  else { res.noSide++; res.ambFaces+=W2.length; }
  if(side===0) continue;
  /* viewer's right, standing on the road side: right = up x N_road */
  var rx = side*nz, rz = -side*nx;
  var posA=0, negA=0, posN=0, negN=0;
  for(var f2=0;f2<W2.length;f2++){
   var t4=W2[f2]; var s=(t4.dux*rx + t4.duz*rz);
   if(s>0){ posA+=t4.area; posN++; } else if(s<0){ negA+=t4.area; negN++; }
  }
  res.faceSigns.pos+=posN; res.faceSigns.neg+=negN;
  var needNorm = posA > negA;      /* u rises to the viewer's right -> the unmirrored atlas reads correctly */
  if(needNorm) { res.needNorm++; res.needNormArea+=area; } else res.keepMirror++;
  var dissent = needNorm ? negN : posN;
  res.dissentFaces += dissent;
  if(dissent > 0) res.mixedWalls++;
  if(res.samples.length<12) res.samples.push({x:+cxs.toFixed(1), z:+czs.toFixed(1), n:[nx,nz], side:side, hp:hp, hm:hm, faces:W2.length, needNorm:needNorm, dissent:dissent});
 }
 res.ms=+(performance.now()-T0).toFixed(0);
 res.pctNeedNorm = +(100*res.needNorm/Math.max(1,res.walls)).toFixed(1);
 res.pctNeedNormArea = +(100*res.needNormArea/Math.max(1,res.totalArea)).toFixed(1);
 res.pctDissentFaces = +(100*res.dissentFaces/Math.max(1,res.faces)).toFixed(2);
 return JSON.stringify(res);
})()`);
console.log('BAKEPLAN', out);
process.exit(0);
