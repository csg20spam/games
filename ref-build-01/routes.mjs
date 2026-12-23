import {dist,point} from './rules.mjs';
// Functional pickup patterns: lane strings, block-side strings, rare plaza finds and ramp rewards.
// The collision and scenery layout is independent, so coordinates may differ from the reference.
export function scorePickups(d,world){
 let seed=2166136261;for(const c of `${d.id}:pickups`)seed=Math.imul(seed^c.charCodeAt(0),16777619);
 const rng=()=>{seed=(seed+1831565813)>>>0;let v=Math.imul(seed^seed>>>15,seed|1);v=v+Math.imul(v^v>>>7,v|61)^v;return ((v^v>>>14)>>>0)/4294967296;};
 const out=[],edge=d.half-10,road=d.road;
 const add=(x,z,kind,y=.9,fixed=false)=>{if(out.length>=360||Math.abs(x)>edge||Math.abs(z)>edge||Math.hypot(x-d.spawn.x,z-d.spawn.z)<7||world.wall(x,z,.9))return;out.push({x,z,kind,y:(fixed?0:world.ground(x,z))+y,left:0,value:[10,50,150][kind]});};
 const lanes=(axis,opposite,vertical)=>{for(const line of axis)for(let i=1;i<opposite.length;i++){const start=opposite[i-1],end=opposite[i],free=end-start-road*1.6;if(free<16||rng()>=.5)continue;const across=line+(rng()<.5?1:-1)*road*.25,first=(start+end)*.5-6.8+(rng()-.5)*Math.max(0,free-13.6);for(let k=0;k<5;k++){const p=first+3.4*k;vertical?add(across,p,0):add(p,across,0);}}};
 lanes(d.avenues,[-d.half+16,...d.streets,d.half-16],true);lanes(d.streets,[-d.half+16,...d.avenues,d.half-16],false);
 for(const p of world.pads){if(p.type==='lockup')continue;if(rng()<.4){const side=Math.floor(rng()*4),half=(side<2?p.w:p.l)*.5,off=(rng()-.5)*Math.max(0,2*half-2.6*5-8);for(let k=0;k<4;k++){const at=off+(k-1.5)*2.6;if(side<2)add(p.x+at,p.z+(side?1:-1)*(p.l/2-1.5),0);else add(p.x+(side===2?-1:1)*(p.w/2-1.5),p.z+at,0);}}
  if(p.type==='sidewalk'&&rng()<.3)add(p.x,p.z,1);if((p.type==='park'||p.type==='plaza')&&rng()<.3)add(p.x+(rng()-.5)*p.w*.3,p.z+(rng()-.5)*p.l*.3,2);
 }
 for(const r of d.ramps)for(let k=0;k<3;k++){const off=r.l/2+2.5+k*3.2;add(r.x-Math.sin(r.yaw)*off,r.z-Math.cos(r.yaw)*off,k===1?2:0,r.h+(k===1?1.5:1)-k*.15,true);}
 return out;
}
export function roadPath(from,to,d,clear){
 if(!to||dist(from,to)<2||clear(from.x,from.z,to.x,to.z))return to?[from,to]:[];
 const x=d.avenues,z=d.streets,nodes=x.flatMap(xx=>z.map(zz=>point(xx,zz)));
 const links=nodes.map((a,i)=>nodes.map((b,j)=>i!==j&&(a.x===b.x||a.z===b.z)?j:-1).filter(j=>j>=0));
 const fromAccess=nodes.map(a=>clear(from.x,from.z,a.x,a.z));const toAccess=nodes.map(a=>clear(to.x,to.z,a.x,a.z));
 const best=nodes.map((a,k)=>fromAccess[k]?dist(a,from):Infinity),parent=nodes.map(()=>-1),marked=new Set();let route=-1,min=Infinity;
 for(let i=0;i<nodes.length;i++){let k=-1;for(let j=0;j<nodes.length;j++)if(!marked.has(j)&&Number.isFinite(best[j])&&(k<0||best[j]<best[k]))k=j;if(k<0||best[k]>=min)break;marked.add(k);if(toAccess[k]&&best[k]+dist(nodes[k],to)<min){min=best[k]+dist(nodes[k],to);route=k;}for(const j of links[k]){const d2=best[k]+dist(nodes[k],nodes[j]);if(d2<best[j]){best[j]=d2;parent[j]=k;}}}
 if(route<0)return [from,to];const result=[to];for(let k=route;k>=0;k=parent[k])result.push(nodes[k]);result.push(from);return result.reverse();
}
