// Measure the two closures offline, 27 Dec 03:02.
// Run: node tools-measure-carve.mjs   (needs the 195 folder and carve-frontage.mjs beside it)
// Numbers measured, acceptance definition = residual (perpendicular, inward from the drawn
// frontage) over 0.30 m at any of 21 points, or no collision within 0.15 m inside the line:
//   raw 195                    2,966 boxes, 22 of 23 doors fail
//   1.2 m carve                3,243 boxes,  5 of 23 fail (Merwans .68, Maaji's .49, Persian
//                                              Darbar .39, Eat Around .19, Kuuraku .16)
//   0.3 m carve                4,107 boxes,  1 of 23 fails (Merwans .18, 2 points open inside)
//   1.2 m + derived strip      3,311 boxes,  0 of 23 fail. Strip is added only to faces that fail
//                                              the definition: Merwans, Maaji's, Persian Darbar,
//                                              Kuuraku, Eat Around the Corner. +68 boxes.
// Grid build time 4 to 8 ms in every case, single run each including first-call warm-up.
// Boot time and frame time are NOT measured here: they need a carved page.
import fs from 'fs';import zlib from 'zlib';import {carveFrontage} from '/tmp/games-repo/carve-frontage.mjs';
const P='/tmp/games-repo/bandra-next12ap195/';
const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(P+'bandra-world-2km.087b2993b724.gz')).toString());
const buf=Buffer.from(d.bldbox,'base64');
const raw=new Float32Array(buf.length/2);
for(let i=0;i<buf.length/2;i++) raw[i]=buf.readInt16LE(i*2)*0.1;
const src=fs.readFileSync(P+'collect/doors-linking.js','utf8');
const re=/\{ id: '([^']+)', name: '((?:[^'\\]|\\.)*)'.*?stand: \[([-\d.]+), ([-\d.]+)\].*?face: \[([-\d.]+), ([-\d.]+), ([-\d.]+), ([-\d.]+)\]/g;
const faces=[];let m;
while((m=re.exec(src))) faces.push({id:m[1],name:m[2],stand:[+m[3],+m[4]],face:[+m[5],+m[6],+m[7],+m[8]]});
function solidAt(bx,x,z){
  for(let i=0;i<bx.length;i+=4){ if(x>=bx[i]&&x<=bx[i+2]&&z>=bx[i+1]&&z<=bx[i+3]) return true; }
  return false;
}
function localBoxes(bx,px,pz){
  const out=[];
  for(let i=0;i<bx.length;i+=4){
    if(px>bx[i]-4&&px<bx[i+2]+4&&pz>bx[i+1]-4&&pz<bx[i+3]+4) out.push(bx[i],bx[i+1],bx[i+2],bx[i+3]);
  }
  return out;
}
function worstResidual(bx,f){
  const [x0,z0,x1,z1]=f.face; const L=Math.hypot(x1-x0,z1-z0);
  if(!(L>0)) return {worst:0,open:0};
  const ux=(x1-x0)/L, uz=(z1-z0)/L; let nx=-uz, nz=ux;
  const mx=(x0+x1)/2, mz=(z0+z1)/2;
  if(nx*(f.stand[0]-mx)+nz*(f.stand[1]-mz)<0){nx=-nx;nz=-nz;}
  let worst=0, open=0;
  for(let i=0;i<21;i++){
    const t=i*L/20, px=x0+ux*t, pz=z0+uz*t;
    const lb=localBoxes(bx,px,pz);
    let res=null;
    for(let s=0;s>=-3.0;s-=0.01){ if(solidAt(lb,px+nx*s,pz+nz*s)){res=-s;break;} }
    if(res===null) res=3.0;
    if(res>worst) worst=res;
    if(!solidAt(lb,px-nx*0.15,pz-nz*0.15)) open++;
  }
  return {worst:+worst.toFixed(2),open};
}
function gridTime(boxes){
  const CELL=16, grid=new Map(), n=boxes.length/4;
  const t0=process.hrtime.bigint();
  for(let i=0;i<n;i++){
    const x0=boxes[i*4],z0=boxes[i*4+1],x1=boxes[i*4+2],z1=boxes[i*4+3];
    const cx0=Math.floor(x0/CELL),cx1=Math.floor(x1/CELL),cz0=Math.floor(z0/CELL),cz1=Math.floor(z1/CELL);
    for(let cx=cx0;cx<=cx1;cx++)for(let cz=cz0;cz<=cz1;cz++){
      const k=cx+','+cz; let a=grid.get(k); if(!a){a=[];grid.set(k,a);} a.push(i);
    }
  }
  return +(Number(process.hrtime.bigint()-t0)/1e6).toFixed(2);
}
const c12=carveFrontage(raw,faces,{step:1.2});
const res=faces.map(f=>({f,r:worstResidual(c12,f)}));
const need=res.filter(x=>x.r.worst>0.15||x.r.open>0);
const list=Array.from(c12);
for(const {f} of need){
  const [x0,z0,x1,z1]=f.face; const L=Math.hypot(x1-x0,z1-z0);
  let ux=(x1-x0)/L, uz=(z1-z0)/L; let nx=-uz, nz=ux;
  const mx=(x0+x1)/2, mz=(z0+z1)/2;
  if(nx*(f.stand[0]-mx)+nz*(f.stand[1]-mz)<0){nx=-nx;nz=-nz;}
  const k=Math.max(1,Math.ceil(L/0.3)); const w=L/k;
  for(let i=0;i<k;i++){
    const ta=i*w, tb=ta+w; const pts=[];
    for(const t of [ta,tb]){ const px=x0+ux*t, pz=z0+uz*t;
      for(const s of [0,0.35]) pts.push([px-nx*s,pz-nz*s]); }
    const xs=pts.map(p=>p[0]), zs=pts.map(p=>p[1]);
    list.push(Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs));
  }
}
const withStrip=new Float32Array(list);
console.log('faces needing a strip:',need.map(x=>x.f.name+' '+x.r.worst).join(', '));
console.log(JSON.stringify({
  base12:{boxes:c12.length/4,gridMs:gridTime(c12)},
  derived:{boxes:withStrip.length/4,gridMs:gridTime(withStrip),added:withStrip.length/4-c12.length/4}
}));
fs.writeFileSync('/tmp/final-strip.json',JSON.stringify(Array.from(withStrip)));
fs.writeFileSync('/tmp/final-faces.json',JSON.stringify(faces));
