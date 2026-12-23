// Authored independently from measurements of the PlayDrop v2.0.0 behavior.
export const point=(x,z,r,label)=>({x,z,r,label});
const car=(x,z,yaw,spec,name,color)=>({x,z,yaw,spec,name,color});
const bay=(x,z,label)=>point(x,z,5.5,label);
// THE CLOCK IS COMPUTED FROM THE MAP, NEVER AUTHORED. If the food map changes, the clock follows it;
// that coupling is the reason the original feels fair and it is the first thing a lost in a reskin.
const courier=(key,title,reward,rate,base,pickup,drop,guards=0)=>({id:key+'-courier',kind:'courier',title,reward,rate,base,limit:Math.ceil(8+(guards?6:0)+(Math.abs(pickup.x-drop.x)+Math.abs(pickup.z-drop.z))/12),pickup,drop,guards,heat:guards?1:0});
const getaway=(key,title,reward,rate,limit,target,drop)=>({id:key+'-getaway',kind:'getaway',title,reward,rate,limit,target,drop,heat:2});
const sprint=(key,title,reward,rate,limit,gates)=>({id:key+'-sprint',kind:'sprint',title,reward,rate,limit,gates,heat:1});
const clear=id=>({id:id+'-clearout',kind:'clearout',title:'Clear the Corner',reward:600,rate:0,limit:240});
// THE THREE GENERATED KINDS. Not in the district tables and not in the shipped campaign (ou={metro,harbor}),
// but they exist in the source and a clone without them has a hole. Byte offsets are the source's.
export const BOARD_SECONDS=2.2;   // wC, byte 1,328,138
export const busJob=(districtId,stops,routeLength,{walking=false,index=0}={})=>({
  id:`${districtId}-bus${index?`-${index+1}`:''}`,kind:'bus',title:index?`City Line ${index+1}`:'City Line',eyebrow:'BUS LINE',
  summary:`Drive the line: stop in each of the ${stops.length} bays and wait while passengers board.`,
  reward:380+stops.length*40,rate:6,
  // byte 1,330,254: Math.ceil(d/9 + h.length*(wC+8) + (walking?28:18))
  limit:Math.ceil(routeLength/9+stops.length*(BOARD_SECONDS+8)+(walking?28:18)),
  stops,boardSeconds:BOARD_SECONDS});
export const collectJob=(districtId,tokens,tourLength,{driving=true,index=0}={})=>({
  id:`${districtId}-collect${index?`-${index+1}`:''}`,kind:'collect',title:index?`Street Sweep ${index+1}`:'Street Sweep',eyebrow:'COLLECT',
  summary:`Collect all ${tokens.length} marked tokens around the district before time runs out.`,
  reward:260+tokens.length*30,rate:5,
  // byte 1,331,575: Math.ceil(d/(driving?7:4.3) + h.length*2 + 28)
  limit:Math.ceil(tourLength/(driving?7:4.3)+tokens.length*2+28),
  tokens});
export {clear as clearoutJob};
const colors=['#e8333c','#26a9b2','#ff973f','#799abd','#46ccd3','#f1ba49'];
const c=(x,z,yaw,spec,name,i=0)=>car(x,z,yaw,spec,name,colors[i%colors.length]);
// PHASE 2 PLACEHOLDERS: the food-stall mission layer renames only titles, labels and coordinates.
// Stall A / Stall B / Customer 1 / Drop 1..5 are deliberately obvious placeholders - no cuisine, no brand.
// metro-getaway and harbor-getaway are UNCHANGED and pending his decision (rival van, or cut).
export const DISTRICTS=[
 {id:'metro',title:'Metro District',half:156,spawn:{x:-13.2,z:24,yaw:0},avenues:[-108,-36,36,108],streets:[-108,-36,36,108],road:14,walk:3.2,traffic:30,crowd:20,parks:[[1,1,'plaza'],[2,1,'park'],[0,0,'park'],[1,2,'lockup']],
 parked:[c(-4,10,0,'sports','Starter Apex GT'),c(14,22,0,'compact','Plaza Zip Hatch',1),c(24,14,Math.PI,'muscle','East Brawler V8',2),c(5.3,22,0,'sedan','Midtown Sedan',3),c(25,-58,Math.PI,'sports','North Coupe',4),c(-94,25,Math.PI/2,'van','West Courier Van',5)],
 bays:[bay(64,0,'East Cyan Respray'),bay(-64,-64,'West Cyan Respray')],ramps:[{x:3.5,z:-22,w:6.8,l:13,yaw:0,h:2.2},{x:64,z:36,w:6.8,l:13,yaw:Math.PI/2,h:2.1}],police:{cool:[0,12,18,24],range:48,near:15,radius:6,arrest:2.6},
 jobs:[courier('metro','Order 1 · Downtown Drop',350,6,75,point(-13.2,-6,3.4,'Stall A · Pickup'),point(24,-84,3.8,'Customer 1 · Drop'),3),sprint('metro','Round 1 · Avenue Drops',450,8,60,[point(-36,0,7.5,'Drop 1'),point(-36,-68,7.5,'Drop 2'),point(36,-68,7.5,'Drop 3'),point(36,18,7.5,'Drop 4'),point(-12,36,8,'Drop 5')]),getaway('metro','Midtown Hot Car Getaway',650,10,93,c(24,-16,Math.PI,'sports','Marked Gold Apex GT',5),point(0,68,6.2,'South Safe Lockup'))]},
 {id:'grand',title:'Grand Metropolis',campaign:false,half:290,spawn:{x:-8,z:24,yaw:0},avenues:[-220,-132,-44,44,132,220],streets:[-220,-132,-44,44,132,220],road:14,walk:3.2,traffic:30,crowd:38,parks:[[3,3,'plaza'],[4,3,'park'],[2,1,'park'],[5,5,'park'],[1,4,'park'],[5,1,'park'],[3,1,'park'],[2,4,'park'],[6,3,'park'],[1,2,'plaza'],[5,4,'plaza'],[3,5,'lockup'],[0,5,'containers'],[1,5,'containers'],[0,6,'containers'],[1,6,'containers'],[2,6,'containers']],
 parked:[c(-4,10,0,'sports','Starter Apex GT'),c(14,22,0,'compact','Plaza Zip Hatch',1),c(24,14,Math.PI,'muscle','East Brawler V8',2),c(-25,-20,0,'sedan','Midtown Sedan',3),c(88,22,Math.PI/2,'van','Parkside Van',5),c(-88,-150,0,'sports','Uptown Coupe',4),c(176,150,Math.PI,'muscle','Eastside Brawler',2),c(-176,110,0,'compact','Dockside Hatch',1),c(0,150,Math.PI/2,'sedan','Lockup Sedan',3),c(138,-60,0,'sedan','Boulevard Sedan',3),c(-126,60,Math.PI,'van','West Courier Van',5),c(60,-138,Math.PI/2,'sports','North Coupe',4)],
 bays:[bay(88,0,'East Park Respray'),bay(-88,-176,'Uptown Respray'),bay(176,176,'Eastside Respray'),bay(-176,88,'Dockside Respray')],ramps:[{x:3.5,z:-22,w:6.8,l:13,yaw:0,h:2.2},{x:88,z:44,w:6.8,l:13,yaw:Math.PI/2,h:2.1},{x:-176,z:200,w:6.8,l:13,yaw:0,h:2.2}],police:{cool:[0,12,18,24],range:48,near:15,radius:6,arrest:2.6},
 jobs:[courier('grand','Cross-Town Courier',500,6,100,point(-8,15,3.4,'Grand Central Parcel Pad'),point(176,-176,4,'Skyline Park Drop Zone')),sprint('grand','Grand Ring Sprint',650,8,120,[point(-44,-20,7.5,'West Plaza Gate'),point(-44,-132,8,'North-West Turn'),point(132,-132,8,'Drop 3'),point(132,44,8,'East Boulevard'),point(132,132,8,'South-East Corner'),point(-44,132,8,'South Run'),point(-44,40,8,'Drop 5')]),getaway('grand','Skyline Hot Car Getaway',900,10,160,c(150,-182,Math.PI,'sports','Marked Skyline Coupe',5),point(0,176,6.5,'South Port Lockup'))]},
 {id:'harbor',title:'Harbor Dockyards',half:172,spawn:{x:6,z:36,yaw:0},avenues:[-114,-28,52,124],streets:[-104,-20,56],road:18,walk:3,traffic:13,crowd:18,parks:[[1,1,'plaza'],[2,1,'containers'],[0,0,'containers'],[2,0,'containers'],[3,1,'containers'],[1,2,'lockup'],[0,2,'park']],
 parked:[c(12,20,0,'muscle','Dockyard Brawler V8',2),c(24,32,0,'sports','Harbor Apex GT',4),c(34,18,Math.PI,'van','Pier Cargo Van',5),c(-16,12,0,'muscle','Slipway Muscle'),c(40,-56,Math.PI,'compact','Crane Zip Hatch',1),c(-84,44,Math.PI/2,'sedan','West Pier Sedan',3)],
 bays:[{...bay(88,18,'Dockside Cyan Respray'),r:6,l:8},{...bay(-72,-62,'Container Cyan Respray'),r:6,l:8}],ramps:[{x:20,z:-4,w:7.6,l:14,yaw:0,h:2.5},{x:-28,z:82,w:7.6,l:14,yaw:0,h:2.4},{x:52,z:-20,w:7.6,l:14,yaw:Math.PI/2,h:2.3}],police:{cool:[0,11,16,22],range:52,near:16,radius:6.2,arrest:2.5},
 jobs:[courier('harbor','Order 2 · Pier Drop',400,7,80,point(6,26,3.5,'Stall B · Pickup'),point(-72,-82,4,'Customer 2 · Drop')),sprint('harbor','Round 2 · Dockyard Drops',500,9,70,[point(-28,-20,8.5,'Drop 1'),point(-28,-84,8.5,'Drop 2'),point(52,-84,8.5,'Drop 3'),point(52,20,8.5,'Drop 4'),point(12,56,8.5,'Drop 5')]),getaway('harbor','Container Yard Heist',700,11,91,c(88,-56,Math.PI,'muscle','Custom Harbor Brawler V8',2),point(12,88,6.5,'Pier 4 Safe Lockup'))]}
];
export const WEAPONS={pistol:{name:'Pistola',damage:34,range:60,interval:.26,max:8,reload:1.05,spread:.006,price:0},smg:{name:'Subfusil',auto:true,damage:15,range:45,interval:.085,max:24,reload:1.5,spread:.035,price:120},bat:{name:'Bate',damage:55,range:2.6,interval:.48,max:0,reload:0,spread:0,price:80}};
export const CARS={sedan:{w:1.92,l:4.36,h:1.36,wheel:.35,mass:1350,power:11800,brake:17500,max:29,rev:10,turn:.56},compact:{w:1.76,l:3.64,h:1.32,wheel:.32,mass:1020,power:10200,brake:15500,max:27,rev:10,turn:.62,price:180,shop:'Zip Costa'},sports:{w:1.96,l:4.32,h:1.16,wheel:.34,mass:1240,power:15400,brake:21000,max:36,rev:12,turn:.54,price:720,shop:'Apex GT'},muscle:{w:2,l:4.56,h:1.28,wheel:.36,mass:1520,power:16200,brake:18500,max:33,rev:11,turn:.55,price:420,shop:'Brawler V8'},van:{w:2.12,l:4.96,h:1.92,wheel:.38,mass:1950,power:13800,brake:19500,max:24,rev:8.5,turn:.5},police:{w:1.96,l:4.48,h:1.36,wheel:.35,mass:1460,power:15200,brake:20500,max:33.5,rev:11,turn:.55},motorbike:{w:.68,l:2.04,h:1.12,wheel:.33,mass:260,power:3900,brake:4300,max:39,rev:3,turn:.46},bicycle:{w:.6,l:1.8,h:1.04,wheel:.34,mass:95,power:640,brake:1150,max:12.5,rev:2,turn:.5}};
export const HANDLING={sedan:[1.38,.42,4.8,2.55,2.40,9200,.72,1.15,.85,.58,1.35],compact:[1.16,.48,5.5,2.7,2.5,8400,.74,1.3,.8,.6,1.45],sports:[1.38,.44,5.4,2.85,2.55,10200,.66,1.45,1.05,.68,1.25],muscle:[1.44,.40,4.9,2.5,2.08,11200,.56,1.75,1.35,.76,1.05],van:[1.56,.36,4,2.35,2.28,9800,.78,.9,.65,.5,1.55],police:[1.42,.44,5.1,2.75,2.5,10400,.68,1.35,.95,.62,1.35],motorbike:[.72,.34,6.2,2.9,2.55,1900,.85,1.25,.9,.5,1.7],bicycle:[.56,.60,6.5,2.6,2.4,620,.9,1.05,.7,.4,1.8]};
const HARBOR={sedan:{grip:2.15,rear:.58,kick:1.45,assist:1.15},compact:{grip:2.25,rear:.6,kick:1.5,assist:1.1},sports:{max:38,power:16400,grip:2.25,rear:.54,kick:1.7,assist:1.3},muscle:{max:35.5,power:17600,grip:1.88,rear:.48,kick:2.05,assist:1.55},van:{max:26,power:14800,rear:.64},police:{max:35,power:16000}};
export function drivingSpec(id,d){const base=CARS[id];if(!base)return null;const [wheelbase,steerFast,steerSpeed,front,grip,hand,rear,kick,assist,counter,stable]=HANDLING[id];return {...base,wheelbase:wheelbase*2,steerFast,steerSpeed,front,grip,hand,rear,kick,assist,counter,stable,...d==='harbor'?HARBOR[id]:{}};}
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const angle=(x)=>Math.atan2(Math.sin(x),Math.cos(x));
export const heading=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);
export const fresh=()=>({credits:0,completed:{},best:{},purchases:[],equipped:'pistol'});
