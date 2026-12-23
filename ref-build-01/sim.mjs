import {DISTRICTS,WEAPONS,CARS,drivingSpec,angle,clamp,dist,heading,fresh} from './rules.mjs';
const idleInput={x:0,y:0,gas:0,brake:0};
const approach=(x,to,delta)=>x<to?Math.min(x+delta,to):Math.max(x-delta,to);
const face=(x,to,rate,dt)=>x+angle(to-x)*Math.min(1,rate*dt);
const V={brawlRange:3,punchRange:2.3,punchDamage:34,punchInterval:.3,brawlDamage:12,brawlWindup:.4,brawlReach:2.1,walk:3.4};
const dummy=()=>({time:0,banner:null,notice:null,sound:null});
export class CityGame {
 constructor({progress=fresh(),save=()=>{},ground=()=>0,wall=()=>false,random=Math.random}={}){
  this.progress={...fresh(),...progress}; this.save=save; this.ground=ground; this.wall=wall; this.rand=random; this.t=0; this.events=dummy(); this.ammoBank={};
  this.campaignStartingCredits=this.progress.credits;   // the opening balance, for the results screen
  this.load(0);
 }
 get j(){return this.d.jobs[this.jobIndex]}
 get pos(){return this.car||this.p}
 get foot(){return !this.car&&!this.transition}
 get weapon(){return WEAPONS[this.progress.equipped]||WEAPONS.pistol}
 get rank(){const sum=Object.values(this.progress.completed).reduce((a,b)=>a+b,0),m=this.progress.credits;return sum>=6||m>=2500?'City Legend':sum>=3||m>=1200?'Wheelman Pro':sum>=1||m>=350?'Street Runner':'Rookie Driver'}
 // Campaign-scoped state, set once per game object: attempts, elapsed time, the opening balance.
 starts=0;campaignTime=0;campaignStartingCredits=0;
 load(i,j=0){this.districtIndex=clamp(i,0,DISTRICTS.length-1);this.d=DISTRICTS[this.districtIndex];this.campaignOver=false;this.completedHere=new Set();this.advanceIn=0;this.resetWorld();this.start(j);}
 resetWorld(){
  this.p={...this.d.spawn,y:0,vy:0,vx:0,vz:0,hp:100,down:0,hurt:Infinity};this.car=null;this.transition=0;this.doorMove=null;this.cooldown=0;this.reload=0;this.ammo=this.weapon.max;this.impact=0;this.hitStop=0;this.slowMo=0;this.bustedLock=0;this.beacons=[];this.wonUntil=-Infinity;this.caughtUntil=-Infinity;this.hurtAt=-Infinity;this.gainSerial=0;this.stuntSeq=0;this.deliveryTarget=null;this.deliveredCars=new Map();this.shopMessage='';this.lastShot=Infinity;this.lastReported=-Infinity;this.cars=this.d.parked.map((c,id)=>({...c,id,speed:0,role:'parked',y:0}));
  this.cars.push(...this.d.parked.slice(0,6).map((c,k)=>({...c,color:k%2?'#24a9b5':'#f33c8e',x:c.x+Math.cos(c.yaw)*2.7,z:c.z-Math.sin(c.yaw)*2.7,spec:k%2?'bicycle':'motorbike',name:k%2?'City Bicycle':'Street Bike',id:100+k,speed:0,role:'parked',y:0})));
  this.enemies=[];this.bullets=[];this.peds=[];this.traffic=[];this.stunt=null;
  for(let k=0;k<this.d.traffic;k++){let vert=k%2===0,roads=vert?this.d.avenues:this.d.streets,road=roads[Math.floor(k/2)%roads.length], dir=k%4<2?1:-1,offset=(((k*41+28)%93)/93*2-1)*(this.d.half-4),lane=road+dir*this.d.road*.23;this.traffic.push({x:vert?lane:offset,z:vert?offset:lane,y:0,yaw:vert?(dir<0?0:Math.PI):(dir<0?Math.PI/2:-Math.PI/2),speed:7+k%6,dir,vert,role:'traffic',spec:['compact','sedan','sports','van','muscle'][k%5],color:['#f7c542','#37bfc1','#ec618f','#d9d7c4','#e88342','#9b84bd'][k%6],name:'City traffic',id:200+k});}
  for(let k=0;k<this.d.crowd;k++){let vert=k%2===0,roads=vert?this.d.avenues:this.d.streets,lane=roads[Math.floor(k/2)%roads.length]+(k%4<2?1:-1)*(this.d.road*.5+1.4),off=(((k*33+12)%97)/97*2-1)*(this.d.half-4),dir=k%4<2?1:-1;this.peds.push({x:vert?lane:off-.2,z:vert?off:lane,y:0,vert,dir,yaw:vert?(dir<0?0:Math.PI):(dir<0?Math.PI/2:-Math.PI/2),speed:1.1+k%5*.19,color:['#efb560','#a2cbc1','#e1d0ba','#e992a2','#77a3bb'][k%5],kind:'ped',anim:k*.71})}
 }
 start(i,{holdSprint=false}={}){
  if(!Number.isInteger(i)||i<0||i>=this.d.jobs.length)throw new RangeError(`job index ${i} out of range: ${this.d.id} has ${this.d.jobs.length} jobs (0..${this.d.jobs.length-1})`);
  this.starts++;this.jobIndex=i;this.stage=0;this.checkpoint=0;this.boardProgress=0;this.tokensTaken=(this.j.tokens||[]).map(()=>false);this.tokensCollected=0;this.outcome='active';this.timer=this.j.limit;this.carry=false;this.drove=false;this.heatRaised=false;// One clock scalar per job, armed only for sprint/clearout (and bus/collect in the source).
  // Source: byte 1,382,108 startJob `this.timeRemaining=a.timeLimit` and byte 1,382,139
  // `this.timerActive=a.kind==="sprint"||a.kind==="bus"||a.kind==="collect"||a.kind==="clearout"`.
  // Courier and getaway are absent there on purpose: they arm later, at their own event.
  this.sprintHeld=holdSprint&&this.j.kind==='sprint'&&!this.car;this.timerActive=['sprint','bus','collect','clearout'].includes(this.j.kind)&&!this.sprintHeld;this.clearHeat();
  this.cars=this.cars.filter(c=>c.role!=='target'||c===this.car);this.target=null;if(this.j.target){this.target={...this.j.target,id:999,role:'target',speed:0,y:0};for(const c of this.cars)if(dist(c,this.target)<5)c.x+=7;this.cars.push(this.target);}
  if(this.j.guards){const p=this.j.pickup,a=Math.atan2(this.d.spawn.x-p.x,this.d.spawn.z-p.z);this.enemies=this.enemies.filter(e=>e.group!=='parcel');for(let k=0;k<this.j.guards;k++){const f=a+(k-(this.j.guards-1)/2)*.95;this.addEnemy(p.x+Math.sin(f)*p.r*.5,p.z+Math.cos(f)*p.r*.5,'parcel',k);}}
  if(this.j.kind==='clearout')this.spawnCorner(true);else if(!this.enemies.some(e=>e.group==='crew'))this.spawnCorner(false);
  this.banner(this.j.title,{'courier':'Collect the parcel, take a ride, then deliver on foot.','getaway':'Steal the marked car, lose the police, then reach the lockup.','sprint':'Drive through the marked gates in order.','clearout':'Find the crew and knock them out on foot.'}[this.j.kind],3.2);
 }
 spawnCorner(reset){
  this.enemies=this.enemies.filter(e=>e.group==='parcel');let candidates=[];const zones=[{...this.d.spawn,r:30},...this.d.parked.map(p=>({...p,r:9})),...this.d.bays.map(p=>({...p,r:15.5})),...this.d.jobs.flatMap(j=>[j.pickup,j.drop,j.target,...j.gates||[]].filter(Boolean).map(p=>({...p,r:(p.r||0)+17})))];const off=this.d.road/2+2.1;
  for(const x of this.d.avenues)for(const z of this.d.streets)for(const sx of [-1,1])for(const sz of [-1,1]){const a={x:x+sx*off,z:z+sz*off,sx,sz};if(zones.every(p=>dist(p,a)>p.r)&&!this.wall(a.x,a.z,.55))candidates.push(a);}
  candidates.sort((a,b)=>dist(a,this.d.spawn)-dist(b,this.d.spawn));const one=candidates[0]||{x:this.d.avenues[0]+off,z:this.d.streets[0]+off,sx:1,sz:1};const two=candidates.find(b=>dist(b,one)>=44)||one;this.corner=two;for(let g=0;g<2;g++){const a=g===0?one:two;for(let k=0;k<3;k++)this.addEnemy(a.x+(k%2===0?k*.85*a.sx:0),a.z+(k%2===1?k*1.7*a.sz:0),g===0?'ambient':'crew',k);}
 }
 addEnemy(x,z,group,k){this.enemies.push({x,z,home:{x,z},y:0,yaw:heading({x,z},this.d.spawn),hp:100,group,brawler:group==='parcel',anim:k*.37,state:'guard',down:0,wind:0,cool:0,cash:0,hit:0,k});}
 retry(){if(this.campaignOver){this.load(0);return}const i=this.jobIndex;this.advanceIn=0;this.completedHere.delete(this.j.id);this.resetWorld();this.start(i);}
 advance(){const j=this.d.jobs.findIndex(j=>!this.completedHere.has(j.id));if(j>=0){const k=this.d.jobs[j].kind;const inPlace=!!this.car||k==='courier'||k==='getaway'||this.cars.some(c=>dist(c,this.pos)<60);if(!inPlace)this.resetWorld();this.start(j,{holdSprint:inPlace});}else{const next=DISTRICTS.findIndex((d,i)=>i>this.districtIndex&&d.campaign!==false);if(next>=0){this.load(next);return}this.campaignOver=true;this.banner('CITY COMPLETE','All city challenges complete.',0);}}
 banner(title,body,sec){this.events.banner={title,body,until:this.t+sec};}
 credit(amount){if(amount){this.progress.credits+=amount;this.save(this.progress);}}
 fail(title,body){this.outcome='failed';this.timerActive=false;this.carry=false;this.drove=false;this.failure=title;this.banner(title,body,6);this.events.sound='fail';}
 complete(){const bonus=Math.max(0,Math.round(this.timer*this.j.rate));const base=this.j.reward;this.payout={base,bonus,total:base+bonus};this.progress.completed[this.j.id]=(this.progress.completed[this.j.id]||0)+1;this.gainSerial++;this.progress.best[this.j.id]=Math.max(this.progress.best[this.j.id]||0,Math.round(this.timer*10)/10);this.credit(base+bonus);this.outcome='completed';this.timerActive=false;this.carry=false;this.completedHere.add(this.j.id);this.advanceIn=2.5;this.wonUntil=this.t+2.6;this.banner(`JOB COMPLETE! +${base+bonus} CR`,`Base ${base} + Speed Bonus ${bonus} CR · Continuing shortly · [R] Replay`,5.5);this.events.sound='complete';}
 nearestCar(range=Infinity){let best=null;for(const c of this.cars.concat(this.traffic)){if(c===this.car||Math.abs(c.speed||0)>11)continue;let d=dist(this.p,c);if(d<range){range=d;best=c;}}return best;}
 takeRideNear(p){return this.cars.filter(c=>c!==this.car&&(c.role==='parked'||c.role==='player')&&c.spec!=='motorbike'&&c.spec!=='bicycle').sort((a,b)=>dist(a,p)-dist(b,p))[0]||this.nearestCar();}
 heat(stars){this.stars=clamp(Math.max(this.stars,stars),0,3);this.lost=0;this.pin=0;this.coolTotal=this.d.police.cool[this.stars]*1.25;this.coolLeft=this.coolTotal;this.seenTime=0;this.lastSeen={x:this.pos.x,z:this.pos.z};if(this.units.length<this.stars){const p=this.pos;for(let i=this.units.length;i<this.stars;i++){const edge=this.d.avenues.reduce((a,b)=>Math.abs(b-p.x)<Math.abs(a-p.x)?b:a);this.units.push({x:edge+(i*3),z:clamp(p.z+40+i*8,-this.d.half+3,this.d.half-3),y:0,yaw:0,spec:'police',color:'#344e84',role:'police',speed:0});}}}
 clearHeat(){this.stars=0;this.lost=0;this.pin=0;this.units=[];this.coolTotal=this.coolLeft=0;this.seenTime=0;this.lastSeen=null;this.wasSeen=false;}
 respray(){const p=this.pos,b=this.d.bays.find(b=>Math.abs(p.x-b.x)<b.r&&Math.abs(p.z-b.z)<(b.l??7.5));if(!b||!this.car||!this.stars||Math.abs(this.car.speed)>=30)return false;this.car.color='#32c5d7';this.clearHeat();this.banner('RESPRAYED','Wanted heat cleared.',2);return true;}
 lineClear(x,z,y,w){const dx=y-x,dz=w-z,len=Math.hypot(dx,dz);for(let k=2;k<len-1;k+=2)if(this.wall(x+dx*k/len,z+dz*k/len,0))return false;return true;}
 police(dt){if(!this.stars)return;this.pursuitMinGap=this.pursuitMinGap??Infinity;if(this.respray())return;const p=this.pos;let seen=false,close=false;for(const u of this.units){const range=dist(u,p),yaw=heading(u,p),visible=range<this.d.police.range&&(range<this.d.police.near||Math.cos(yaw-u.yaw)>(this.d.id==='harbor'?.38:.42))&&this.lineClear(u.x,u.z,p.x,p.z);if(visible)seen=true;if(range<this.d.police.radius)close=true;
   let goal;
   if(visible){
    // The reference aims at the player's position plus 0.35 s of their velocity (0.5 s at three stars),
    // with a per-unit lateral offset once the pursuit is allowed to ram, so a turn is what breaks the line.
    const lead=this.stars>=3?.5:.35,vx=this.car?this.car.vx||0:this.p.vx||0,vz=this.car?this.car.vz||0:this.p.vz||0;
    const side=this.stars>=3?(u.id%3-1):0;
    goal={x:p.x+vx*lead+Math.cos(u.yaw||0)*side*2.7-Math.sin(u.yaw||0)*side*2.2,z:p.z+vz*lead-Math.sin(u.yaw||0)*side*2.7-Math.cos(u.yaw||0)*side*2.2};
   }else{const a=(u.id||0)*2.1+this.seenTime*.3;goal={x:(this.lastSeen?.x||p.x)+Math.cos(a)*16,z:(this.lastSeen?.z||p.z)+Math.sin(a)*16};}
   if(!visible&&this.lastSeen&&dist(u,goal)<8)goal={x:goal.x+Math.sin(this.t*.41)*15,z:goal.z+Math.cos(this.t*.41)*15};if(!this.lineClear(u.x,u.z,goal.x,goal.z)){const paths=[];for(const x of this.d.avenues)for(const z of this.d.streets){const node={x,z};const dd=dist(u,node);if(dd>1.7&&dd<130&&this.lineClear(u.x,u.z,x,z))paths.push({node,cost:dist(goal,node)+dd*.87});}paths.sort((a,b)=>a.cost-b.cost);if(paths.length)goal=paths[0].node;}
   u.yaw=face(u.yaw,heading(u,goal),2.1,dt);u.speed=approach(u.speed,visible&&range<4.85?.3:visible&&range<13?6:21,7*dt);const x=u.x-Math.sin(u.yaw)*u.speed*dt,z=u.z-Math.cos(u.yaw)*u.speed*dt;if(!this.wall(x,z,.8)){u.x=x;u.z=z;}else u.yaw+=2*dt;}
   {const near=this.units.reduce((m,u)=>Math.min(m,dist(u,this.pos)),Infinity);this.pursuitMinGap=Math.min(this.pursuitMinGap,near);this.pursuitGap=near;}
   const pSpeed=this.car?Math.abs(this.car.speed):Math.hypot(this.p.vx,this.p.vz),arrestSpeed=this.car?(this.d.id==='harbor'?2.8:2.6):4.6;
   this.pin=close&&pSpeed<=arrestSpeed?this.pin+dt:Math.max(0,this.pin-.75*dt);this.lost=seen?0:this.lost+dt;
   if(seen){if(!this.wasSeen&&this.t>1)this.banner('DISPATCH: VISUAL ON THE SUSPECT','Break line of sight or reach a respray bay.',2.4);this.wasSeen=true;this.lastSeen={x:p.x,z:p.z};this.seenTime+=dt;this.coolLeft=Math.min(this.coolTotal,this.coolLeft+dt*1.6);if(this.stars<3&&this.seenTime>=(this.stars===1?14:22))this.heat(this.stars+1);}
   else if(this.wasSeen){this.wasSeen=false;this.banner('DISPATCH: LOST VISUAL','Searching your last known position.',2.4);}
   else this.coolLeft=Math.max(0,this.coolLeft-dt*(pSpeed<1?1.5:1));
   if(this.pin>=this.d.police.arrest){// byte 1,511,340: a bust sets bustedLock=2 and increments bustedSerial before anything else
   this.bustedLock=2;this.caughtUntil=this.t+2;const fine=Math.min(this.progress.credits,this.stars*100);this.credit(-fine);this.clearHeat();this.resetWorld();if(this.stage!==2&&this.outcome==='active')this.fail('BUSTED BY POLICE',fine?`Fined ${fine} CR. Press [R] to Retry.`:'Pinned by patrol units! Press [R] to Retry.');else this.banner('BUSTED BY POLICE',fine?`Fined ${fine} CR. Wanted heat cleared.`:'Wanted heat cleared. Press [R] to Retry.',4);return;}
   if(this.coolLeft<=0){const crept=(this.car?Math.abs(this.car.speed):Math.hypot(this.p.vx,this.p.vz))<1;this.clearHeat();this.banner('WANTED HEAT CLEARED',crept?'You kept still and the heat bled off.':'You outran the pursuit.',2.4);}
 }
 unstick(b,r){if(!this.wall(b.x,b.z,r))return false;for(let ring=1;ring<=8;ring++){const d=ring*.3;for(let k=0;k<16;k++){const a=k*Math.PI/8,x=b.x+Math.cos(a)*d,z=b.z+Math.sin(a)*d;if(!this.wall(x,z,r)){b.x=x;b.z=z;b.vx=0;b.vz=0;if('speed' in b)b.speed=0;if('forward' in b)b.forward=0;if('side' in b)b.side=0;return true;}}}return false;}
 moveBody(p,x,z,r){x=clamp(x,-this.d.half+1,this.d.half-1);z=clamp(z,-this.d.half+1,this.d.half-1);if(!this.wall(x,p.z,r))p.x=x;if(!this.wall(p.x,z,r))p.z=z;}
 doorPoint(c,side,pad){const w=CARS[c.spec].w*.5+pad;return{x:c.x+Math.cos(c.yaw)*side*w-Math.sin(c.yaw)*.2,z:c.z-Math.sin(c.yaw)*side*w-Math.cos(c.yaw)*.2};}
 doorCandidate(range=4.6){if(this.car||this.transition)return null;let best=null;for(const c of this.cars.concat(this.traffic,this.units)){if(Math.abs(c.speed||0)>11)continue;const left=this.doorPoint(c,-1,.72),right=this.doorPoint(c,1,.72),a=dist(left,this.p),b=dist(right,this.p),side=a<=b?-1:1,d=Math.min(a,b,dist(c,this.p)-.6);if(d>range||best&&d>=best.dist)continue;const verb=['target','traffic','police'].includes(c.role)?'Steal':['bicycle','motorbike'].includes(c.spec)?'Ride':'Drive';best={car:c,side,dist:d,verb};}return best;}
 startDoor(kind,c,side,target){const p=this.p,duration=kind==='enter'?.34:.26;this.doorMove={kind,c,side,target,duration,x:p.x,z:p.z};this.transition=duration;p.vx=p.vz=0;p.yaw=c.yaw;this.events.sound='door';}
 stepDoor(dt){const m=this.doorMove,p=this.p,c=m.c;this.transition=Math.max(0,this.transition-dt);const a=1-this.transition/m.duration;const b=m.kind==='enter'?Math.min(1,a/.56):a;{const x=m.x+(m.target.x-m.x)*b,z=m.z+(m.target.z-m.z)*b;if(m.kind==='enter'&&a>.56){const w=(a-.56)/.44;p.x=x+(c.x-x)*w;p.z=z+(c.z-z)*w;}else{p.x=x;p.z=z;}}p.y=m.kind==='enter'?c.y||0:this.ground(p.x,p.z);p.yaw=c.yaw;c.doorAngle=Math.sin(a*Math.PI)*m.side*1.12;if(this.transition>0)return;c.doorAngle=0;this.doorMove=null;if(m.kind==='enter'){this.car=c;if(c.role!=='target')c.role='player';}else{if(c.role==='player')c.role='parked';p.vx=(c.vx||0)*.35;p.vz=(c.vz||0)*.35;}}
 handleCar(i,dt){if(this.doorMove){this.stepDoor(dt);if(this.doorMove)return;}else if(this.transition>0)this.transition=Math.max(0,this.transition-dt);
  if(i.interact&&!this.transition&&this.p.down<=0){if(this.car){const c=this.car,side=[-1,1].find(side=>{const q=this.doorPoint(c,side,.92);return !this.wall(q.x,q.z,.38);});if(side!==undefined){const target=this.doorPoint(c,side,.92);this.car=null;c.rollaway=Math.abs(c.speed)>.6;this.startDoor('exit',c,side,target);this.stepDoor(dt);return;}}else{const q=this.doorCandidate();if(q){const c=q.car;c.rollaway=false;c.forward=(c.forward??c.speed??0)*.25;c.side=(c.side||0)*.25;c.speed*=.25;if(c.role==='traffic'){this.traffic=this.traffic.filter(v=>v!==c);this.cars.push(c);this.heat(1);}else if(c.role==='police'){this.units=this.units.filter(v=>v!==c);this.cars.push(c);this.heat(2);}this.startDoor('enter',c,q.side,this.doorPoint(c,q.side,.55));this.stepDoor(dt);return;}}}
  if(!this.car)return;const c=this.car,s=drivingSpec(c.spec,this.d.id);if(!s)return;
  const steering=i.x||0,gas=Math.max(i.gas||0,i.y>.25?i.y:0),pedal=Math.max(i.brake||0,i.y<-.25?-i.y:0);
  const onGround=c.air!==true,isBike=c.spec==='motorbike'||c.spec==='bicycle',wheelie=isBike&&onGround&&i.handbrake&&gas>.5&&(c.speed||0)>3.5;
  let front=c.forward??c.speed??0,side=c.side??0,rotation=c.yawRate||0;
  const ratio=clamp(Math.abs(front)/s.max,0,1),turnLimit=s.turn*(1-(1-s.steerFast)*ratio),power=s.power/s.mass,braking=!!i.handbrake&&!wheelie;
  let steer=steering*turnLimit*(wheelie?.4:1);
  if(front>4&&Math.abs(side)>2)steer=clamp(steer+clamp(Math.atan2(side,front)*s.counter*.36,-.22,.22),-s.turn,s.turn);
  c.steer=approach(c.steer||0,steer,s.steerSpeed*dt);
  if(onGround){
   let drive=0;if(gas>.02)drive+=gas*(front<-1.2?s.brake/s.mass:power*Math.max(.12,1-.62*clamp(front/s.max,0,1.15)));
   if(pedal>.02)drive-=pedal*(front>1.2?s.brake/s.mass:power*.62*Math.max(.10,1-.70*clamp(-front/s.rev,0,1.1)));
   if(braking)front=approach(front,0,s.hand/s.mass*dt*(1-gas*.6));
   const sf=front/s.max;drive-=power*(.39*sf+.30*sf*Math.abs(sf));if(gas<=.02&&pedal<=.02){if(!braking)drive-=clamp(front*.14,-1.6,1.6);if(Math.abs(front)<1.8)front*=Math.exp(-6*dt);}
   front=clamp(front+drive*dt,-s.rev,s.max*1.09);
   const wasDrifting=(c.drift||0)>0,handTurn=braking&&Math.abs(front)>4.5&&Math.abs(steering)>.08;
   c.drift=handTurn?.4:wasDrifting&&Math.abs(side)>2.2&&gas>.3&&front>5?Math.max(c.drift-dt,.22):Math.max(0,(c.drift||0)-dt);
   const drifting=c.drift>0,target=-(front/Math.max(1.8,s.wheelbase))*Math.tan(c.steer)*clamp(Math.abs(front)/2.2,0,1);
   const gripLimit=s.front*14.7/Math.max(6,Math.abs(front)),kick=handTurn?-steering*s.kick*clamp(Math.abs(front)/16,.3,1):0;
   let turn=(!drifting&&!isBike?clamp(target,-gripLimit,gripLimit):target)+kick;if(drifting){const max=clamp(42/Math.max(8,Math.abs(front)+Math.abs(side)*.5),1.25,2.8);turn=clamp(turn,-max,max);}
   if(drifting&&Math.abs(side)>1.6)c.driftTime=(c.driftTime||0)+dt;else if(!drifting){if(wasDrifting&&c.driftTime>.7&&gas>.3&&front>5){front=Math.min(s.max*1.09,front+Math.min(2.4,c.driftTime*1.1));this.events.sound='boost';}c.driftTime=0;}
   const slipAngle=rotation*(braking?.92:drifting?.84:.72)*dt,frontNext=front*Math.cos(slipAngle)-side*Math.sin(slipAngle);side=side*Math.cos(slipAngle)+front*Math.sin(slipAngle);front=frontNext;
   const rear=braking?s.rear:drifting?s.grip*.4+s.rear*.6:s.grip;const recover=(s.front+rear)*4.9*(braking?.52:drifting?.82:1)*dt;
   if(drifting&&gas>.3&&front>3)front+=Math.min(recover,Math.abs(side))*Math.min(.2*s.assist,.6*Math.abs(side)/front)*gas;
   side=approach(side,0,recover);rotation+=(turn-rotation)*(1-Math.exp(-s.stable*9.5*dt));
  }else rotation*=Math.exp(-1.5*dt);
  c.yawRate=rotation;c.yaw=angle(c.yaw+rotation*dt);c.forward=front;c.side=side;
  const ox=c.x,oz=c.z,rad=s.w*.43,mx=-Math.sin(c.yaw)*front+Math.cos(c.yaw)*side,mz=-Math.cos(c.yaw)*front-Math.sin(c.yaw)*side,mag=Math.hypot(mx,mz);
  this.moveBody(c,c.x+mx*dt,c.z+mz*dt,rad);const moved=Math.hypot(ox-c.x,oz-c.z);
  if(moved<mag*dt*.35&&mag>1.7){this.impact=.2;c.hitAt=this.t;c.impactSpeed=mag;front*=-.18;side*=.4;c.drift=c.driftTime=0;this.events.sound='impact';}
  for(const other of this.cars.concat(this.traffic)){if(other===c||Math.abs((c.y||0)-(other.y||0))>1.65)continue;const min=(s.w+(CARS[other.spec]?.w||1))*.40;if(dist(c,other)<min&&Math.hypot(ox-other.x,oz-other.z)>=dist(c,other)){c.x=ox;c.z=oz;if(mag>5&&other.role==='police')this.heat(2);else if(mag>9.5&&other.role==='traffic')this.heat(1);c.hitAt=this.t;c.impactSpeed=mag;front*=-.16;side*=.4;this.impact=.17;break;}}
  const fdx=-Math.sin(c.yaw)*s.wheelbase*.5,fdz=-Math.cos(c.yaw)*s.wheelbase*.5,a=this.ground(c.x+fdx,c.z+fdz),b=this.ground(c.x-fdx,c.z-fdz),height=(a+b)*.5;
  if(onGround&&this.ground(ox,oz)>height+.45&&front>8){c.vy=Math.max(c.vy||0,front*.26);c.air=true;}
  c.y=(c.y||0)+(c.vy||0)*dt;c.vy=(c.vy||0)-18.5*dt;if(c.y<=height+.03&&c.vy<=.5){c.air=false;c.y=height;c.vy=0;}if(c.y>height+.12)c.air=true;
  c.pitch=(c.pitch||0)+(Math.atan2(b-a,s.wheelbase)+(wheelie?-.45:0)-(c.pitch||0))*Math.min(1,dt*11);c.roll=clamp(rotation*front*.008,-.16,.16);
  c.wheelie=wheelie;c.airTime=c.air?(c.airTime||0)+dt:0;c.vx=mx;c.vz=mz;c.forward=front;c.side=side;c.speed=Math.sign(front)*Math.hypot(front,side);if(this.unstick(c,Math.max(.9,CARS[c.spec].w*.45)))this.events.sound='impact';this.p.x=c.x;this.p.z=c.z;this.p.y=c.y;this.p.yaw=c.yaw;if(i.horn)this.events.sound='horn';}

 walk(i,dt){if(this.car||this.transition)return;const p=this.p,x=i.x||0,y=i.y||0,a=i.cameraYaw||0,m=Math.min(1,Math.hypot(x,y)),speed=m<.04?0:i.sprint&&m>.25?(this.d.id==='harbor'?9:8.6):m>.55?6.4:4.3*clamp(m/.55,.35,1);let dx=0,dz=0;if(m>.04&&p.down<=0){const l=Math.hypot(x,y);dx=(x*Math.cos(a)-y*Math.sin(a))/l;dz=(-y*Math.cos(a)-x*Math.sin(a))/l;p.yaw=face(p.yaw,Math.atan2(-dx,-dz),speed>7?6.2:9,dt);}
  const floor=this.ground(p.x,p.z),air=p.y>floor+.02||p.vy>0;p.vx=approach(p.vx,dx*speed,(air?5.5:speed?24:18)*dt);p.vz=approach(p.vz,dz*speed,(air?5.5:speed?24:18)*dt);this.moveBody(p,p.x+dt*p.vx,p.z+dt*p.vz,.38);if(i.jump&&!air&&p.down<=0){p.vy=this.d.id==='harbor'?6.9:6.6;this.events.sound='jump';}p.vy-=dt*(p.vy>0?20:28);p.y+=p.vy*dt;const g=this.ground(p.x,p.z);if(p.y<g){p.y=g;p.vy=0;}p.anim=(p.anim||0)+dt*Math.hypot(p.vx,p.vz)*2.8;}
 get standing(){return this.enemies.filter(e=>e.group===(this.j.kind==='courier'?'parcel':'crew')&&e.hp>0).length}
 guardTarget(max,cone,cam=this.p.yaw){const p=this.p;let best=null,error=Infinity;for(const e of this.enemies){if(e.hp<=0)continue;const d=dist(e,p),yaw=heading(p,e),diff=Math.min(Math.abs(angle(yaw-cam)),Math.abs(angle(yaw-p.yaw))+.1);if(d>max||d<.2||diff>clamp(cone+6/d,cone,1.1)||diff>=error||!this.lineClear(p.x,p.z,e.x,e.z))continue;best=e;error=diff;}return best;}
 punchTarget(){const lock=this.guardTarget(this.weapon.range,.3);let best=null,weighted=3;for(const e of this.enemies){if(!e.brawler||e.hp<=0)continue;const a=dist(e,this.p)-(e===lock?1:0);if(a<weighted){weighted=a;best=e;}}return best;}
 knockout(e,melee){e.hp=0;e.state='down';e.down=0;if(melee){e.cash=40;e.cashX=e.x+Math.cos(e.yaw)*.75;e.cashZ=e.z-Math.sin(e.yaw)*.75;}else this.credit(40);if((e.group==='parcel'||e.group==='crew')&&this.standing===0){this.slowMo=.5;this.banner('ALL DOWN','',1.8);}}
 damagePlayer(n){if(this.p.down>0||this.car)return;this.hitStop=.06;this.hurtAt=this.t;this.p.hp=Math.max(0,this.p.hp-n);this.p.hurt=0;this.impact=.18;if(this.p.hp<=0){this.p.down=2.4;this.p.vx=this.p.vz=0;}}
 combat(i,dt){const p=this.p,w=this.weapon;p.hurt+=dt;this.lastShot+=dt;this.cooldown=Math.max(0,this.cooldown-dt);if(p.down>0){p.down=Math.max(0,p.down-dt);if(!p.down){const active=this.outcome==='active';this.resetWorld();if(active)this.fail('KNOCKED OUT','The job is lost. Press [R] to Retry.');else this.banner('KNOCKED OUT','Patched up and back at the start.',3);}return;}
  if(p.hp<100&&p.hurt>5)p.hp=Math.min(100,p.hp+dt*14);if(this.reload>0){this.reload=Math.max(0,this.reload-dt);if(!this.reload){this.ammo=w.max;this.events.sound='reload';}}else if(w.max&&this.ammo<w.max&&this.lastShot>2.5)this.reload=w.reload;
  const near=w.max&&!this.car?this.punchTarget():null;
  if(this.foot&&((i.firePressed??i.fire)||(w.auto&&!near&&(i.fireHeld??i.fire)))&&!this.cooldown&&(!this.reload||near)){
   let target=near||this.guardTarget(w.range,w.max?.3:1,i.cameraYaw??p.yaw);const yaw=target?heading(p,target):i.cameraYaw??p.yaw;this.lastShot=0;p.yaw=yaw;
   const melee=!w.max||!!near||target&&dist(p,target)<=2.3;
   if(melee){const punch=w.max>0;this.cooldown=punch?.3:w.interval;const reach=punch?2.55:w.range;if(target&&dist(p,target)<=reach){const strength=punch?34:w.damage;const knock=target.hp<=strength?1.5:.3;this.moveBody(target,target.x-Math.sin(yaw)*knock,target.z-Math.cos(yaw)*knock,.42);target.hp-=strength;target.hit=.28;target.wind=0;target.cool=Math.max(.35,target.cool);for(const foe of this.enemies)if(foe.group===target.group&&foe.hp>0)foe.state='fight';if(target.hp<=0)this.knockout(target,true);this.hitStop=.07;}this.events.sound='punch';}
   else if(this.ammo){this.ammo--;this.cooldown=w.interval;const spread=(this.rand()-.5)*2*w.spread,aim=yaw+spread;let end=target?dist(p,target):w.range;for(let t=1;t<end;t+=1)if(this.wall(p.x-Math.sin(aim)*t,p.z-Math.cos(aim)*t,0)){end=t;target=null;break;}
    if(target){target.hp-=w.damage;target.hit=.28;target.wind=0;target.cool=Math.max(.35,target.cool);if(target.hp<=0){this.knockout(target,false);if(this.t-this.lastReported>2.5)this.heat(2),this.lastReported=this.t;}}
    this.bullets.push({x:p.x,z:p.z,y:p.y+1.32,tx:p.x-Math.sin(aim)*end,tz:p.z-Math.cos(aim)*end,until:this.t+.07});if(!this.ammo)this.reload=w.reload;this.events.sound='fire';for(const e of this.enemies)if(e.hp>0&&dist(e,p)<45)e.state='fight';const witness=this.peds.some(c=>dist(c,p)<30)||this.units.some(c=>dist(c,p)<70);if(witness&&this.t-this.lastReported>8){this.heat(1);this.lastReported=this.t;}}
   else if(!this.reload&&w.max){this.reload=w.reload;this.cooldown=.3;this.events.sound='punch';}
  }
  this.bullets=this.bullets.filter(t=>t.until>this.t);for(const e of this.enemies){const range=dist(e,p);e.hit=Math.max(0,e.hit-dt);if(e.hp<=0){e.down+=dt;if(this.foot&&e.cash>0&&e.down>.45&&Math.hypot(p.x-e.cashX,p.z-e.cashZ)<1.3){this.credit(e.cash);e.cash=0;this.events.sound='cash';}if(e.down>45&&range>60){Object.assign(e,e.home,{hp:100,down:0,state:'guard',cash:0,wind:0,cool:0});}continue;}
   if((this.car&&Math.abs(this.car.speed)>=5&&dist(this.car,e)<1.7)){this.knockout(e,false);continue;}if(e.hit>0)continue;
   const leash=e.brawler?24:12;if(dist(e,e.home)>leash&&(range>3||e.brawler)){e.state='guard';e.wind=0;const h=heading(e,e.home);this.moveBody(e,e.x-Math.sin(h)*V.walk*.7*dt,e.z-Math.cos(h)*V.walk*.7*dt,.42);continue;}
   const seen=this.foot&&range<60&&this.lineClear(e.x,e.z,p.x,p.z);if(seen&&range<(e.brawler?12:30))e.state='fight';e.cool=Math.max(0,e.cool-dt);if(e.state!=='fight'||this.car)continue;e.yaw=face(e.yaw,heading(e,p),9,dt);
   if(e.wind>0){e.wind=Math.max(0,e.wind-dt);if(!e.wind&&p.down<=0){if(e.brawler){if(range<V.brawlReach)this.damagePlayer(V.brawlDamage);}else{const speed=Math.hypot(p.vx,p.vz),hit=seen&&this.rand()<=clamp(.78-.012*range-.045*speed,.12,.8);this.bullets.push({x:e.x,z:e.z,y:1.3,tx:p.x+(hit?0:1.15),tz:p.z,until:this.t+.08,hostile:true});if(hit)this.damagePlayer(14);this.events.sound='fire';}e.cool=.9+this.rand()*(e.brawler?.6:.9);}}
   else if(e.brawler){if(range>1.6&&range<34){const v=V.walk*1.25*dt;e.anim+=v*2.6;const flank=range>2.2?(e.k-1)*1.25:0;this.moveBody(e,e.x+(-Math.sin(e.yaw)+Math.cos(e.yaw)*flank*.22)*v,e.z+(-Math.cos(e.yaw)-Math.sin(e.yaw)*flank*.22)*v,.4);}else if(!e.cool)e.wind=.4;}
   else if(!e.cool&&seen&&range<38)e.wind=.6;else if(!seen&&range>4&&range<50){const v=V.walk*dt;e.anim+=v*2.6;this.moveBody(e,e.x-Math.sin(e.yaw)*v,e.z-Math.cos(e.yaw)*v,.4);}
  }
 }
 takePickups(dt){if(!this.pickups)return;let total=0;const p=this.pos,reach=this.car?2.6:1.25;for(const c of this.pickups){if(c.left>0){c.left=Math.max(0,c.left-dt);continue;}if(Math.abs(c.y-.9-(p.y||0))>1.6||dist(c,p)>reach)continue;c.left=45;total+=c.value;}if(total){this.credit(total);this.events.sound='cash';this.events.float={label:`+$${total}`,through:this.t+1.45};}}
 bankStunt(s,label,points){const value=Math.round(points)*s.mult;this.credit(value);this.events.float={label:`${label.toUpperCase()} +$${value}`,through:this.t+1.7};s.mult=Math.min(5,s.mult+1);s.combo=6;this.events.sound='cash';}
 stepStunts(dt){const c=this.car;if(!c){this.stunt=null;return;}if(this.stunt?.id!==c.id)this.stunt={id:c.id,combo:0,mult:1,drift:0,grace:0,wheelie:0,peak:0,flat:0,lastHit:c.hitAt};const s=this.stunt;
  if(s.combo>0&&(s.combo-=dt)<=0)s.mult=1;const hit=c.hitAt!==s.lastHit&&c.impactSpeed>5;s.lastHit=c.hitAt;const speed=Math.abs(c.speed||0),slip=Math.abs(c.side||0);if(hit&&s.drift){s.drift=0;s.grace=0;}else if(!c.air&&c.drift>0&&slip>2.4&&speed>7){s.drift+=clamp(slip/9,.25,1.4)*speed*dt*4.2;s.grace=.55;}else if(s.drift&&(s.grace-=dt)<=0){if(s.drift>=30)this.bankStunt(s,'Drift',s.drift);s.drift=0;}
  if(c.wheelie&&!hit)s.wheelie+=speed*dt*1.5;else if(s.wheelie){if(!hit&&s.wheelie>=20)this.bankStunt(s,'Wheelie',s.wheelie);s.wheelie=0;}
  if(c.air)s.peak=Math.max(s.peak,c.airTime);else if(s.peak){if(!hit&&s.peak>.45)this.bankStunt(s,'Air',s.peak*140);s.peak=0;}
  if(speed>13&&!hit){for(const v of this.traffic){v.nearMiss=Math.max(0,(v.nearMiss||0)-dt);if(v.nearMiss||Math.abs(v.x-c.x)>5||Math.abs(v.z-c.z)>5)continue;const vx=c.vx+Math.sin(v.yaw)*v.speed,vz=c.vz+Math.cos(v.yaw)*v.speed;if(dist(c,v)<(CARS[v.spec].w+CARS[c.spec].w)*.5+2.6&&Math.hypot(vx,vz)>11&&(v.x-c.x)*vx+(v.z-c.z)*vz<0){v.nearMiss=4;this.bankStunt(s,'Near miss',40);}}}
  if(speed>(drivingSpec(c.spec,this.d.id).max*.8*.95)&&!c.air&&!hit){if((s.flat+=dt)>=3){s.flat=0;this.bankStunt(s,'Flat out',30);}}else s.flat=Math.max(0,s.flat-dt*2);
 }
 job(dt){if(this.outcome!=='active'||this.campaignOver)return;const j=this.j,p=this.pos;if(this.sprintHeld&&this.car)this.sprintHeld=false,this.timerActive=true;
  if(this.timerActive){this.timer=Math.max(0,this.timer-dt);if(this.timer<=0){this.fail('TIME EXPIRED',`Out of time on ${j.title}. Press [R] to Retry.`);return;}}
  if(j.kind==='courier'){
   if(this.stage===0&&this.foot&&dist(p,j.pickup)<=j.pickup.r&&this.standing===0){// Courier clock arms HERE, on the on-foot pickup with guardsStanding===0.
   // Source: byte 1,384,599 `this.timerActive=!0,this.timeRemaining=f.timeLimit` inside the stage 0 branch.
   this.stage=1;this.carry=true;this.drove=false;this.timerActive=true;this.timer=j.limit;this.banner('PARCEL COLLECTED',`Take a ride [E] to ${j.drop.label}, and step onto the pad on foot!`,3.5);this.events.sound='cash';}
   else if(this.stage===1){if(this.car&&(Math.abs(this.car.speed)>2.5||dist(p,j.pickup)>12))this.drove=true;if(this.foot&&this.drove&&dist(p,j.drop)<=j.drop.r){if(j.heat){this.stage=2;this.carry=false;this.timerActive=false;this.heat(j.heat);this.banner('POLICE ALERTED','Lose them: break line of sight or use a respray bay.',1.8);}else this.complete();}}
   else if(this.stage===2&&!this.stars)this.complete();
  }else if(j.kind==='getaway'){
   // Getaway clock arms on SEIZURE (being seated in the marked car), not at job start.
   // Source: byte 1,386,237 `this.stage=1,this.timerActive=!0,this.timeRemaining=f.timeLimit`.
   if(this.stage===0&&this.car&&this.car===this.target){this.stage=1;this.timerActive=true;this.timer=j.limit;this.heat(j.heat);this.banner('HOT CAR STOLEN \u2014 2★ PURSUIT!','Break police line-of-sight or drive into a Cyan Respray Bay, then park in Safe Lockup!',4.2);}
   // Completion is all five, together: still in the marked car, ZERO stars, inside the lockup radius,
   // and planar speed under 9.5 m/s. A player who cannot shake the heat is not stuck - the clock is
   // running from seizure, so they lose on TIME EXPIRED. That is the source's behaviour, not a choice.
   // Source: byte 1,386,237 `this.stage===1&&b&&i.vehicleId===b.id&&(n?.stars??0)===0&&
   // Math.hypot(b.x-f.lockup.x,b.z-f.lockup.z)<=f.lockup.radius&&b.planarSpeed<9.5`.
   else if(this.stage===1&&this.car===this.target&&this.car&&!this.stars&&dist(p,j.drop)<=j.drop.r&&Math.abs(p.speed)<9.5)this.complete();
  }else if(j.kind==='sprint'&&this.car){const gate=j.gates[this.checkpoint];if(gate&&dist(p,gate)<=gate.r){if(!this.heatRaised){this.heatRaised=true;this.heat(j.heat);}this.checkpoint++;if(this.checkpoint===j.gates.length)this.complete();else this.banner(`CHECKPOINT ${this.checkpoint} / ${j.gates.length}`,`Next: ${j.gates[this.checkpoint].label}`,1.8);}}
  else if(j.kind==='clearout'&&this.standing===0)this.complete();
  else if(j.kind==='bus'&&j.stops&&j.stops.length){
   // byte 1,330,254 + the stage branch: hold inside the bay under 1.2 m/s to board, decay 1.5x off-stop.
   const b=j.stops[this.checkpoint];
   if(b&&this.car&&dist(p,b)<=b.r&&Math.abs(p.speed)<1.2){this.boardProgress=Math.min(1,this.boardProgress+dt/(j.boardSeconds??2.2));
    if(this.boardProgress>=1){this.boardProgress=0;this.checkpoint++;if(this.checkpoint>=j.stops.length)this.complete();
     else this.banner(`STOP ${this.checkpoint} / ${j.stops.length} SERVED`,`Next: ${j.stops[this.checkpoint].label}`,1.8);}}
   else this.boardProgress=Math.max(0,this.boardProgress-dt*1.5);
  }else if(j.kind==='collect'&&j.tokens&&j.tokens.length){
   // byte 1,331,575: token radius 3.2 m in a vehicle, 1.7 m on foot.
   const rad=this.car?3.2:1.7;
   for(let k=0;k<j.tokens.length;k++){if(this.tokensTaken[k])continue;const tk=j.tokens[k];
    if(dist(p,tk)<=rad){this.tokensTaken[k]=true;this.tokensCollected++;
     if(this.tokensCollected>=j.tokens.length){this.complete();break;}
     this.banner(`TOKEN ${this.tokensCollected} / ${j.tokens.length}`,``,1.2);}}
  }
 }
 objective(){const j=this.j,p=this.pos;let target=null,line='';const rides=()=>this.takeRideNear(p)||this.cars[0];const label=(prefix,name)=>{const words=name.replace(/[^a-z0-9 ]/gi,'').split(/\s+/).filter(Boolean);while(words.length>1&&`${prefix} ${words.join(' ')}`.length>22)words.shift();return `${prefix} ${words.join(' ')}`.trim().slice(0,22).trim()};const rideLabel=c=>c?label('Take the',c.name):'Take a ride';const heat=()=>this.d.bays.reduce((a,b)=>dist(p,b)<dist(p,a)?b:a,this.d.bays[0]);let type='pickup';
  if(this.outcome==='failed')line='Job failed';else if(this.outcome==='completed')line='Job done';
  else if(j.kind==='courier'){if(this.stage===0){type='pickup';target=j.pickup;line=this.standing?'Clear the parcel guards':label('Pick up at',target.label);}else if(this.stage===2){type='respray';target=heat();line='Lose the cops';}
   else if(this.carry&&!this.drove&&this.car){type='drop';target=j.drop;line=label('Carry the order to',target.label);}else if(!this.drove&&!this.car){type='car';target=rides();line=rideLabel(target);}else{target=j.drop;type='drop';line=label('Deliver to',target.label);}}
  else if(j.kind==='getaway'){if(this.stage===0||this.car!==this.target){type='car';target=this.target;line=rideLabel(target);}else if(this.stars){type='respray';target=heat();line='Lose the cops';}else{type='drop';target=j.drop;line=label('Park at',target.label);}}
  else if(j.kind==='sprint'){type='gate';target=j.gates[this.checkpoint];line=target?label('Reach',target.label):'Finish';}
  else if(j.kind==='bus'){type='stop';target=j.stops[this.checkpoint];line=target?label('Stop at',target.label):'Line done';}
  else if(j.kind==='collect'){const tk=j.tokens.find((t,k)=>!this.tokensTaken[k]);type='token';target=tk||null;line=tk?'Collect token':'Sweep done';}
  else{type='fight';target=this.corner;line='Clear the corner';}
  // BEACONS. Source: byte 1,384,6xx describeObjective starts with
  // `if((o?.stars??0)>0)for(let c of e.resprayBays)this.addBeacon(c.x,c.z,Math.min(c.hx,c.hz),ce("cyan"),c.name,"respray")`
  // and then adds the objective itself. So every respray bay is on the map while you are wanted.
  const beacons=[];
  if(this.stars>0)for(const b of this.d.bays)beacons.push({x:b.x,z:b.z,r:Math.min(b.r||5.5,b.l||5.5),label:b.label,kind:'respray'});
  if(target)beacons.push({x:target.x,z:target.z,r:target.r||2.7,label:target.label||line,kind:type});
  this.beacons=beacons;
  return {line,type,target,meters:target?dist(p,target):0,start:this.outcome==='active'&&this.stage===0&&!this.timerActive};
 }
 setWeapon(id){if(!(id in WEAPONS)||id!=='pistol'&&!this.progress.purchases.includes(id))return false;this.ammoBank[this.progress.equipped]=this.ammo;this.progress.equipped=id;this.cooldown=this.reload=0;this.ammo=this.ammoBank[id]??this.weapon.max;this.save(this.progress);return true;}
 buy(id){const item=WEAPONS[id]||CARS[id];if(!item)return false;const owns=this.progress.purchases.includes(id)||id==='pistol';if(!owns&&this.progress.credits<(item.price||0))return false;
  if(CARS[id]){
   // A car is ORDERED and then DELIVERED to a spot near you; it does not appear under your feet.
   // Source: byte 1,499,486 builds the car at the delivery point, byte 1,499,660 sets deliveryTarget and
   // reports "<name> delivered, <n> m away" and closes the shop.
   const p=this.pos;let x=p.x+9,z=p.z-7;
   for(let k=0;k<24&&this.wall(x,z,1.25);k++){x=p.x+Math.cos(k*1.5)*(9+k*.37);z=p.z+Math.sin(k*1.5)*(9+k*.37);}
   if(this.wall(x,z,1.25))return false;
   this.deliveryTarget={x,z,spec:id,name:item.shop,color:id==='sports'?'#eb414b':id==='muscle'?'#dc692a':'#2dc1bd',label:`${item.shop} delivery`};
   this.deliveredCars.set(id,{spec:id,name:item.shop,x,z,delivered:false});
   if(!owns){this.progress.purchases.push(id);this.credit(-item.price);}
   this.shopMessage=`${item.shop} · ${Math.round(Math.hypot(x-p.x,z-p.z))} m away. Get on foot to receive it.`;
   return true;
  }
  if(!owns){this.progress.purchases.push(id);this.credit(-item.price);}
  if(WEAPONS[id])this.setWeapon(id);
  this.shopMessage=`${item.name} equipped.`;
  return true;}
 deliver(dt){
  // Receiving needs: on foot, no door transition, not down, and no bust lock.
  // Source: byte 1,498,188 `if(this.activeVehicle||this.interaction?.transition.active||this.combat?.playerDown||this.bustedLock>0)return{message:"..."}`.
  const t=this.deliveryTarget;if(!t)return;
  if(this.car||this.transition>0||this.p.down>0||this.bustedLock>0)return;
  if(dist(this.pos,t)>2.6)return;
  this.cars.push({id:1500+this.cars.length,x:t.x,z:t.z,y:this.ground(t.x,t.z),yaw:this.p.yaw,spec:t.spec,name:t.name,color:t.color,role:'parked',speed:0});
  const rec=this.deliveredCars.get(t.spec);if(rec)rec.delivered=true;
  this.shopMessage=`${t.name} delivered.`;this.deliveryTarget=null;
 }
 tick(dt,i=idleInput){this.t+=dt;this.events.sound=null;this.impact=Math.max(0,this.impact-dt);if(i.retry){this.retry();return;}
  // The shipped hand-over: after a job completes, 2.5 s later the next incomplete job starts by itself.
  // Source: byte 1,500,757 `this.advanceIn>0&&(this.advanceIn=Math.max(0,this.advanceIn-e),this.advanceIn===0&&this.advanceCampaign())`.
  if(this.campaignOver)return;   // byte 1,508,089: campaignTime stops once the campaign is complete
  this.campaignTime+=dt;
  if(this.advanceIn>0){this.advanceIn=Math.max(0,this.advanceIn-dt);if(this.advanceIn===0)this.advance();}
  // IMPACT FREEZE AND SLOW MOTION, one mechanism, applied to everything that consumes dt.
  // Source: byte 1,504,260 `l.playerHit&&(this.hitStop=.06, ...)` and `l.hit&&(l.swung&&(this.hitStop=.07), ...)`;
  // byte 1,504,695 `l.knockout&&!i.opponents.some(u=>u.state==="fight"&&Math.hypot(u.x-this.player.x,u.z-this.player.z)<45)&&(this.slowMo=.5, ...)`.
  // The timers themselves run on real time; the simulation runs on the scaled time.
  if(this.hitStop>0){this.hitStop=Math.max(0,this.hitStop-dt);return;}   // the world does not step at all
  if(this.slowMo>0){this.slowMo=Math.max(0,this.slowMo-dt);dt*=.5;}
  this.handleCar(i,dt);this.walk(i,dt);for(const c of this.cars){if(!c.rollaway||c===this.car||c===this.doorMove?.c)continue;c.speed=approach(c.speed,0,dt*4.6);this.moveBody(c,c.x-Math.sin(c.yaw)*c.speed*dt,c.z-Math.cos(c.yaw)*c.speed*dt,.85);c.y=this.ground(c.x,c.z);c.rollaway=Math.abs(c.speed)>.15;}for(const c of this.traffic){const d=c.dir*c.speed*dt;if(c.vert)c.z+=d;else c.x+=d;if(c.vert&&Math.abs(c.z)>this.d.half)c.z=-Math.sign(c.z)*(this.d.half-1);if(!c.vert&&Math.abs(c.x)>this.d.half)c.x=-Math.sign(c.x)*(this.d.half-1);}for(const a of this.peds){a.anim+=dt*a.speed*2.5;if(a.vert)a.z+=a.dir*a.speed*dt;else a.x+=a.dir*a.speed*dt;if(a.vert&&Math.abs(a.z)>this.d.half)a.z*=-.98;if(!a.vert&&Math.abs(a.x)>this.d.half)a.x*=-.98;}this.bustedLock=Math.max(0,this.bustedLock-dt);this.deliver(dt);this.police(dt);this.job(dt);this.takePickups(dt);this.combat(i,dt);this.stepStunts(dt);}
}
