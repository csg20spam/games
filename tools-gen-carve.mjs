// Build-time carve generator, 27 Dec 03:03.
// Usage: node tools-gen-carve.mjs bandra-next12apNNN
// Reads the build's own payload and collect/doors-linking.js, carves the frontage at 1.2 m with
// carve-frontage.mjs, runs the door march under the agreed definition, and writes
// <build>/bandra-carve.json = { step, faces, strip:[x0,z0,x1,z1,...], doors, worst }.
// world-r1.mjs then does: boxes = carveFrontage(boxes, faces); boxes = appendStrip(boxes, strip).
// The strip is derived here by the march, never listed by hand.
import fs from 'fs';import zlib from 'zlib';import {carveFrontage} from './carve-frontage.mjs';
const dir=process.argv[2]; if(!dir){console.error('usage: node tools-gen-carve.mjs <build-dir>');process.exit(2);}
const files=fs.readdirSync(dir).filter(f=>/^bandra-world-2km\..*\.gz$/.test(f));
if(!files.length){console.error('no payload in '+dir);process.exit(2);}
const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(dir+'/'+files[0])).toString());
const buf=Buffer.from(d.bldbox,'base64');
const raw=new Float32Array(buf.length/2);
for(let i=0;i<buf.length/2;i++) raw[i]=buf.readInt16LE(i*2)*0.1;
const src=fs.readFileSync(dir+'/collect/doors-linking.js','utf8');
const re=/\{ id: '([^']+)', name: '((?:[^'\\]|\\.)*)'.*?stand: \[([-\d.]+), ([-\d.]+)\].*?face: \[([-\d.]+), ([-\d.]+), ([-\d.]+), ([-\d.]+)\]/g;
const faces=[];let m;
while((m=re.exec(src))) faces.push({id:m[1],name:m[2],stand:[+m[3],+m[4]],face:[+m[5],+m[6],+m[7],+m[8]]});
const solidAt=(bx,x,z)=>{for(let i=0;i<bx.length;i+=4){if(x>=bx[i]&&x<=bx[i+2]&&z>=bx[i+1]&&z<=bx[i+3])return true;}return false;};
const localBoxes=(bx,px,pz)=>{const o=[];for(let i=0;i<bx.length;i+=4){if(px>bx[i]-4&&px<bx[i+2]+4&&pz>bx[i+1]-4&&pz<bx[i+3]+4)o.push(bx[i],bx[i+1],bx[i+2],bx[i+3]);}return o;};
function march(bx,f){
  const [x0,z0,x1,z1]=f.face; const L=Math.hypot(x1-x0,z1-z0);
  if(!(L>0)) return {worst:0,open:0};
  const ux=(x1-x0)/L, uz=(z1-z0)/L; let nx=-uz, nz=ux;
  const mx=(x0+x1)/2, mz=(z0+z1)/2;
  if(nx*(f.stand[0]-mx)+nz*(f.stand[1]-mz)<0){nx=-nx;nz=-nz;}
  let worst=0, open=0, out=0;
  for(let i=0;i<41;i++){
    const t=i*L/40, px=x0+ux*t, pz=z0+uz*t;
    const lb=localBoxes(bx,px,pz);
    let res=null;
    for(let s=0;s>=-3.0;s-=0.01){ if(solidAt(lb,px+nx*s,pz+nz*s)){res=-s;break;} }
    if(res===null) res=3.0;
    if(res>worst) worst=res;
    if(!solidAt(lb,px-nx*0.15,pz-nz*0.15)) open++;
    for(let s=0;s<=3.0;s+=0.01){ if(solidAt(lb,px+nx*s,pz+nz*s)){ if(s>out) out=s; break; } }
  }
  return {worst:+worst.toFixed(2),open,out:+out.toFixed(2)};
}
const STEP=1.2, STRIP=0.3, THICK=0.35;
const carved=carveFrontage(raw,faces,{step:STEP});
const strip=[]; const report=[];
for(const f of faces){
  const r=march(carved,f); report.push({id:f.id,name:f.name,worst:r.worst,open:r.open,out:r.out});
  if(!(r.worst>0.15||r.open>0||r.out>0.02)) continue;
  const [x0,z0,x1,z1]=f.face; const L=Math.hypot(x1-x0,z1-z0);
  let ux=(x1-x0)/L, uz=(z1-z0)/L; let nx=-uz, nz=ux;
  const mx=(x0+x1)/2, mz=(z0+z1)/2;
  if(nx*(f.stand[0]-mx)+nz*(f.stand[1]-mz)<0){nx=-nx;nz=-nz;}
  const k=Math.max(1,Math.ceil(L/STRIP)); const w=L/k;
  for(let i=0;i<k;i++){
    const ta=i*w, tb=ta+w, pts=[];
    for(const t of [ta,tb]){const px=x0+ux*t, pz=z0+uz*t; for(const s of [0,THICK]) pts.push([px-nx*s,pz-nz*s]);}
    const xs=pts.map(p=>p[0]), zs=pts.map(p=>p[1]);
    strip.push(Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs));
  }
}
const withStrip=new Float32Array([...Array.from(carved),...strip]);
const after=faces.map(f=>{const r=march(withStrip,f);return {id:f.id,name:f.name,worst:r.worst,open:r.open,out:r.out};});
const fails=after.filter(r=>r.worst>0.30||r.open>0||r.out>0.05);
const out={step:STEP,stripStep:STRIP,faces:faces.map(f=>({face:f.face,stand:f.stand})),strip,doors:after};
fs.writeFileSync(dir+'/bandra-carve.json',JSON.stringify(out));
console.log('payload boxes',raw.length/4,'carved',carved.length/4,'strip boxes',strip.length/4,'total',withStrip.length/4);
console.log('strip on:',report.filter(r=>r.worst>0.15||r.open>0||r.out>0.02).map(r=>r.name+' in '+r.worst+' out '+r.out).join(', ')||'none');
console.log('march after strip, 41 points: fails',fails.length,'of',faces.length, fails.length?JSON.stringify(fails):'');
console.log('outward protrusion max:',Math.max(...after.map(r=>r.out)));
