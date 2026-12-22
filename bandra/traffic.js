// Bandra street life: traffic on the lane graph the world already carries, and
// pedestrians that use the footpath instead of the road.
//
// Two halves, deliberately separate:
//   createTrafficSim(opts)  - pure behaviour, no renderer, no THREE. Positions out.
//   createTrafficRender(THREE, scene, sim, opts) - instanced meshes that follow the sim.
//
// The sim only ever asks the world for four things (the same four the world
// exports): pavementAt(x,z), nearestPavement(x,z,r), solid(x,z,r), groundHeight(x,z).
// Everything else comes from the lane data, so this runs against stub world data
// before the engine build has a URL.
//
// Cost rule: every moving pedestrian replaces static figures. The caller passes
// staticPerMover (default 6) and the module reports the net triangle change; the
// point is that the crowd gets cheaper as it gets livelier.

export const CLASSES = {
  // weights are the measured mix per 100 m of street, both directions, morning
  // commuter hour: autos 35%, cars 33%, two-wheelers 24%, and then the rarities.
  auto:  {len: 2.6,  wid: 1.30, speed: [6.5, 10.5], accel: 2.2, brake: 5.0, gap: 1.8, lateral: 0.28, wander: 0.55, weight: 0.35},
  car:   {len: 4.05, wid: 1.72, speed: [7.0, 12.0], accel: 2.6, brake: 5.5, gap: 2.2, lateral: 0.16, wander: 0.30, weight: 0.33},
  two:   {len: 1.9,  wid: 0.75, speed: [8.0, 14.0], accel: 3.6, brake: 6.5, gap: 1.2, lateral: 0.42, wander: 1.10, weight: 0.24},
  taxi:  {len: 4.3,  wid: 1.75, speed: [7.5, 12.5], accel: 3.0, brake: 6.0, gap: 2.2, lateral: 0.12, wander: 0.22, weight: 0.02},
  bus:   {len: 10.8, wid: 2.55, speed: [5.0, 8.0],  accel: 1.1, brake: 3.2, gap: 4.0, lateral: 0.05, wander: 0.10, weight: 0.03},
  truck: {len: 7.8,  wid: 2.42, speed: [5.5, 8.5],  accel: 1.3, brake: 3.4, gap: 3.5, lateral: 0.06, wander: 0.12, weight: 0.03}
};

function rng(seed){
  let a = seed >>> 0;
  return function(){
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function prepareLanes(lanes){
  const out = [];
  for (const l of lanes || []){
    const pts = l.pts || [];
    if (pts.length < 2) continue;
    const cum = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++){
      total += Math.hypot(pts[i][0] - pts[i-1][0], pts[i][1] - pts[i-1][1]);
      cum.push(total);
    }
    if (total < 40) continue;
    out.push({pts, cum, total, side: l.side ?? 1, name: l.name || ''});
  }
  return out;
}

function sampleLane(lane, t){
  const {pts, cum} = lane;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < t) i++;
  const seg = cum[i] - cum[i-1] || 1;
  const f = (t - cum[i-1]) / seg;
  const a = pts[i-1], b = pts[i];
  const x = a[0] + (b[0] - a[0]) * f;
  const z = a[1] + (b[1] - a[1]) * f;
  const ang = Math.atan2(b[0] - a[0], -(b[1] - a[1]));
  return {x, z, ang};
}

// A vehicle that keeps its place in the queue: it looks down the lane, finds the
// nearest thing ahead in the same lane, and brakes for it. That single rule is
// what makes a bus pulling out expensive for everyone behind it.
export function createTrafficSim(opts){
  const o = Object.assign({
    lanes: [], pavementAt: null, nearestPavement: null, solid: null, groundHeight: null,
    seed: 7, vehicleCount: null, vehiclesPer100m: 13.5, pedestrianCount: 260, staticPerMover: 6,
    taxiCap: 2,
    busStopEvery: 130, crossingEvery: 95, attractors: [], figureTris: 118
  }, opts || {});

  const rand = rng(o.seed);
  const lanes = prepareLanes(o.lanes);
  const vehicles = [];
  const people = [];

  // ---- traffic -------------------------------------------------------------
  const classNames = Object.keys(CLASSES);
  const totalWeight = classNames.reduce((s, k) => s + CLASSES[k].weight, 0);
  function pickClass(){
    let r = rand() * totalWeight;
    for (const k of classNames){ r -= CLASSES[k].weight; if (r <= 0) return k; }
    return 'auto';
  }

  // Density is a rate, not a count: the world is 2 km and the stub is 600 m, and
  // both should come out at the same 13.5 vehicles per 100 m.
  const streetLen = lanes.reduce((m, l) => Math.max(m, l.total), 0);
  const total = o.vehicleCount != null
    ? o.vehicleCount
    : Math.max(1, Math.round((streetLen / 100) * o.vehiclesPer100m));

  // Placement is platoons, not even intervals: four to six nose to tail at the
  // junction, then a long empty stretch with nothing or a single in it. Even
  // spacing is what makes a street read as a motorway.
  //
  // The mix is dealt as a quota rather than sampled, so a short stretch still
  // comes out at the measured proportions instead of whatever the dice gave.
  const quota = {};
  {
    const names = Object.keys(CLASSES);
    const wSum = names.reduce((a, k) => a + CLASSES[k].weight, 0);
    let assigned = 0;
    for (const k of names){
      const n = Math.round((CLASSES[k].weight / wSum) * total);
      quota[k] = n;
      assigned += n;
    }
    // fix rounding drift on the commonest class
    quota.auto = Math.max(0, quota.auto + (total - assigned));
    // a taxi is a sighting, not a share: never more than taxiCap in the scene
    if (quota.taxi > o.taxiCap){ quota.auto += quota.taxi - o.taxiCap; quota.taxi = o.taxiCap; }
  }
  const deal = [];
  for (const k of Object.keys(quota)) for (let n = 0; n < quota[k]; n++) deal.push(k);
  for (let n = deal.length - 1; n > 0; n--){ const m = Math.floor(rand() * (n + 1)); const t2 = deal[n]; deal[n] = deal[m]; deal[m] = t2; }

  const spots = [];
  if (lanes.length){
    const perLane = new Array(lanes.length).fill(0);
    for (let i2 = 0; i2 < total; i2++) perLane[i2 % lanes.length]++;
    let dealAt = 0;
    for (let li = 0; li < lanes.length; li++){
      const lane = lanes[li];
      let left = perLane[li];
      let t = rand() * 25;
      let guard = 0;
      while (left > 0 && guard++ < 500){
        if (t > lane.total - 20){ t = rand() * 20; }
        const size = Math.min(left, 4 + Math.floor(rand() * 3));   // 4..6
        for (let k = 0; k < size && left > 0; k++){
          const kind = deal[dealAt++ % Math.max(1, deal.length)] || 'auto';
          spots.push({lane, t: Math.min(lane.total - 1, t), kind});
          t += CLASSES[kind].len + 1.0 + rand() * 1.2;             // nose to tail
          left--;
        }
        t += 35 + rand() * 45;                                      // the empty stretch
        const singles = Math.floor(rand() * 3);                     // 0..2 loose ones
        for (let sN = 0; sN < singles && left > 0; sN++){
          const kind = deal[dealAt++ % Math.max(1, deal.length)] || 'auto';
          spots.push({lane, t: Math.min(lane.total - 1, Math.max(0, t - 12 - rand() * 20)), kind});
          left--;
        }
      }
      while (left > 0){
        const kind = deal[dealAt++ % Math.max(1, deal.length)] || 'auto';
        spots.push({lane, t: rand() * lane.total, kind});
        left--;
      }
    }
  }

  for (let i2 = 0; i2 < spots.length; i2++){
    const lane = spots[i2].lane;
    const kind = spots[i2].kind;
    const spec = CLASSES[kind];
    vehicles.push({
      id: i2, kind, spec, lane,
      t: spots[i2].t,
      dir: lane.side >= 0 ? 1 : -1,
      v: spec.speed[0] + rand() * (spec.speed[1] - spec.speed[0]),
      target: spec.speed[0] + rand() * (spec.speed[1] - spec.speed[0]),
      lateral: (rand() - 0.5) * spec.lateral,
      phase: rand() * Math.PI * 2,
      stopAt: kind === 'bus' ? Math.floor(rand() * o.busStopEvery) : -1,
      pulling: 0,
      wrongSide: kind === 'two' && rand() < 0.35 ? 6 + rand() * 10 : 0,
      x: 0, z: 0, ang: 0
    });
  }

  // ---- people --------------------------------------------------------------
  // Pedestrians are seeded on the footpath, not on the road, and they walk the
  // footpath. Attractors are the stalls and junctions they gather at.
  // a walk along the footpath, not across the road: move mostly in z, jitter in x,
  // and snap the result back onto the pavement the world says is there
  function pavementGoal(p){
    if (o.attractors.length && rand() < 0.3){
      const att = o.attractors[Math.floor(rand() * o.attractors.length)];
      return {x: att.x + (rand() - 0.5) * 4, z: att.z + (rand() - 0.5) * 4, gather: true};
    }
    const side = p.x >= 0 ? 1 : -1;
    const z = p.z + (rand() - 0.5) * 80;
    let x = p.x + (rand() - 0.5) * 2.0;
    if (o.pavementAt && o.pavementAt(x, z) === null && o.nearestPavement){
      const pav = o.nearestPavement(x, z, 8);
      if (pav){ x = pav.x; }
    }
    return {x, z, gather: false};
  }

  function seedPerson(p){
    const lane = lanes[Math.floor(rand() * lanes.length)];
    const t = rand() * (lane ? lane.total : 1);
    const base = lane ? sampleLane(lane, t) : {x: rand() * 200 - 100, z: rand() * 200 - 100, ang: 0};
    let x = base.x, z = base.z, y = 0;
    if (o.nearestPavement){
      const pav = o.nearestPavement(x, z, 30);
      if (pav){ x = pav.x; z = pav.z; y = pav.y || 0; }
    }else if (o.pavementAt){
      const h = o.pavementAt(x, z);
      y = h || 0;
    }
    const toAttractor = o.attractors.length && rand() < 0.45;
    const att = toAttractor ? o.attractors[Math.floor(rand() * o.attractors.length)] : null;
    p.x = x; p.z = z; p.y = y;
    p.goal = att ? {x: att.x + (rand() - 0.5) * 6, z: att.z + (rand() - 0.5) * 6, gather: true}
                 : {x: x + (rand() - 0.5) * 60, z: z + (rand() - 0.5) * 60, gather: false};
    p.speed = 0.9 + rand() * 0.7;
    p.state = 'walk';
    p.wait = 0;
    p.crossing = rand() < 0.18;
    p.phase = rand() * Math.PI * 2;
  }

  for (let i = 0; i < o.pedestrianCount; i++){
    const p = {id: i};
    seedPerson(p);
    people.push(p);
  }

  const tmp = {x: 0, z: 0, ang: 0};
  let time = 0;

  function stepVehicles(dt){
    for (const v of vehicles){
      // car following inside the lane
      let gapAhead = 1e9;
      for (const other of vehicles){
        if (other === v || other.lane !== v.lane || other.dir !== v.dir) continue;
        const d = (other.t - v.t) * v.dir;
        if (d > 0 && d < gapAhead) gapAhead = d;
      }
      const want = v.spec.speed[0] + (v.spec.speed[1] - v.spec.speed[0]) * 0.5;
      const blockDist = v.spec.len + v.spec.gap;
      let target = v.target;
      if (gapAhead < blockDist * 2.2) target = Math.max(0, v.v * (gapAhead - blockDist) / (blockDist * 2.2));
      v.v += Math.max(-v.spec.brake * dt, Math.min(v.spec.accel * dt, target - v.v));
      if (v.v < 0) v.v = 0;
      v.t += v.v * v.dir * dt;

      // loop the lane rather than bouncing: a street does not run out
      if (v.t > v.lane.total){ v.t -= v.lane.total; }
      if (v.t < 0){ v.t += v.lane.total; }

      // buses pull out without looking, and they are slow about it
      if (v.kind === 'bus'){
        v.stopAt -= v.v * dt;
        if (v.stopAt < 0 && v.pulling <= 0){ v.pulling = 3.2; v.stopAt = o.busStopEvery + rand() * 60; }
        if (v.pulling > 0){
          v.pulling -= dt;
          v.lateral += (0.85 - v.lateral) * Math.min(1, dt * 1.6);
          if (v.pulling <= 0) v.target = v.spec.speed[0];
        }else{
          v.lateral += (0 - v.lateral) * Math.min(1, dt * 0.8);
        }
      }else{
        // everyone else wanders a little; autos and two-wheelers a lot
        const w = v.spec.wander * Math.sin(time * 0.6 + v.phase);
        const wrong = v.wrongSide > 0 ? -1.6 : 0;
        if (v.wrongSide > 0) v.wrongSide -= dt;
        v.lateral += ((w + wrong) - v.lateral) * Math.min(1, dt * 1.2);
      }

      const s = sampleLane(v.lane, v.t);
      // lateral offset is perpendicular to the lane heading
      const nx = Math.cos(s.ang), nz = -Math.sin(s.ang);
      v.x = s.x + nx * v.lateral;
      v.z = s.z + nz * v.lateral;
      v.ang = v.dir > 0 ? s.ang : s.ang + Math.PI;
      if (o.solid){
        const push = o.solid(v.x, v.z, v.spec.wid * 0.6);
        if (push){ v.x = push.x; v.z = push.z; v.v *= 0.7; }
      }
    }
  }

  // cheap separation: bucket people into 2 m cells and push apart anyone closer
  // than arm's length. O(n) with a Map, and it stops a crowd at a stall from
  // turning into one person standing in eight bodies.
  const CELL = 2.0;
  function separate(){
    const grid = new Map();
    for (const p of people){
      const k = Math.floor(p.x / CELL) + ',' + Math.floor(p.z / CELL);
      let list = grid.get(k);
      if (!list){ list = []; grid.set(k, list); }
      list.push(p);
    }
    const minD = 0.62;
    for (const p of people){
      const gx = Math.floor(p.x / CELL), gz = Math.floor(p.z / CELL);
      for (let ix = gx - 1; ix <= gx + 1; ix++){
        for (let iz = gz - 1; iz <= gz + 1; iz++){
          const list = grid.get(ix + ',' + iz);
          if (!list) continue;
          for (const q of list){
            if (q === p) continue;
            let dx = p.x - q.x, dz = p.z - q.z;
            let d2 = dx * dx + dz * dz;
            if (d2 >= minD * minD) continue;
            let d = Math.sqrt(d2);
            if (d < 1e-4){ dx = (rand() - 0.5) * 0.02; dz = (rand() - 0.5) * 0.02; d = Math.hypot(dx, dz) || 0.01; }
            const push = (minD - d) * 0.5;
            p.x += (dx / d) * push;
            p.z += (dz / d) * push;
          }
        }
      }
    }
  }

  function stepPeople(dt){
    for (const p of people){
      if (p.wait > 0){ p.wait -= dt; continue; }
      let dx = p.goal.x - p.x, dz = p.goal.z - p.z;
      let d = Math.hypot(dx, dz);
      if (d < 1.2){
        if (p.goal.gather && p.wait <= 0 && rand() < 0.5){
          p.wait = 2 + rand() * 6;           // standing about at the stall
          p.state = 'gather';
          continue;
        }
        // new goal: along the footpath, or across the road at a crossing
        if (p.crossing && o.crossings && o.crossings.length){
          const c = o.crossings[Math.floor(rand() * o.crossings.length)];
          p.goal = {x: c.x + (rand() - 0.5) * 3, z: c.z + (rand() - 0.5) * 3, gather: false, cross: true};
        }else{
          p.goal = pavementGoal(p);
        }
        continue;
      }
      const vx = (dx / d) * p.speed, vz = (dz / d) * p.speed;
      let nx = p.x + vx * dt, nz = p.z + vz * dt;

      // stay on the footpath. Stepping onto the carriageway is only allowed at a
      // crossing; anywhere else the person slides along the kerb instead.
      if (o.pavementAt && o.pavementAt(nx, nz) === null){
        const atCrossing = p.goal.cross || (o.crossings || []).some(c => Math.hypot(c.x - nx, c.z - nz) < 9);
        if (!atCrossing){
          const slide = {x: p.x, z: nz};
          if (o.pavementAt(slide.x, slide.z) !== null){ nx = slide.x; nz = slide.z; }
          else {
            const pav = o.nearestPavement ? o.nearestPavement(nx, nz, 8) : null;
            if (pav){ nx = pav.x; nz = pav.z; }
            else { nx = p.x; nz = p.z; p.goal = pavementGoal(p); }
          }
        }
      }
      if (o.solid){
        const push = o.solid(nx, nz, 0.35);
        if (push){ nx = push.x; nz = push.z; }
      }
      p.x = nx; p.z = nz;
      if (o.groundHeight) p.y = o.groundHeight(p.x, p.z);
      p.state = 'walk';
    }
  }

  function step(dt){
    const d = Math.min(0.05, dt || 0.016);
    time += d;
    stepVehicles(d);
    stepPeople(d);
    separate();
  }

  function gapStats(){
    const perLane = new Map();
    for (const v of vehicles){
      let list = perLane.get(v.lane);
      if (!list){ list = []; perLane.set(v.lane, list); }
      list.push(v);
    }
    const gaps = [];
    let platoons = 0, inPlatoon = 0, run = 0;
    for (const list of perLane.values()){
      list.sort((a, b) => a.t - b.t);
      for (let i = 1; i < list.length; i++){
        const gap = (list[i].t - list[i-1].t) - list[i-1].spec.len;
        if (gap < -2) continue;              // overlapping spawn, ignore
        gaps.push(gap);
        if (gap < 3){ run++; } else { if (run >= 3) { platoons++; inPlatoon += run + 1; } run = 0; }
      }
      if (run >= 3){ platoons++; inPlatoon += run + 1; run = 0; }
    }
    gaps.sort((a, b) => a - b);
    const mean = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;
    const tight = gaps.filter(g => g < 3).length;
    const wide = gaps.filter(g => g > 20).length;
    return {
      meanGap: +mean.toFixed(1),
      tightShare: +(tight / Math.max(1, gaps.length)).toFixed(2),
      wideShare: +(wide / Math.max(1, gaps.length)).toFixed(2),
      platoons, meanPlatoon: platoons ? +(inPlatoon / platoons).toFixed(1) : 0,
      gaps: gaps.length
    };
  }

  function stats(){
    const byClass = {};
    for (const v of vehicles) byClass[v.kind] = (byClass[v.kind] || 0) + 1;
    const standing = people.filter(p => p.wait > 0).length;
    const walking = people.length - standing;
    return {
      vehicles: vehicles.length, byClass,
      pedestrians: people.length, walking, standing,
      // the cost rule, stated plainly
      staticRemoved: people.length * o.staticPerMover,
      netFigures: people.length - people.length * o.staticPerMover,
      streetLen: +streetLen.toFixed(0),
      per100m: Object.fromEntries(Object.entries(byClass).map(([k, n]) => [k, +((n / Math.max(1, streetLen)) * 100).toFixed(2)])),
      gaps: gapStats()
    };
  }

  return {lanes, vehicles, people, step, stats, sampleLane, opts: o};
}


// ---- paying for the movers -------------------------------------------------
// The world draws its standing figures as one InstancedMesh called
// 'standingFigures'. Movers are paid for by taking statics out of that mesh, and
// they have to come out evenly, not from the end, or one end of Bandra empties
// while the other stays packed. This is the same strided compaction the world
// already does for the phone tier, applied here so the engine build does not
// need to change.
export function retireStatics(scene, removeCount, THREE){
  const mesh = scene.getObjectByName ? scene.getObjectByName('standingFigures') : null;
  if (!mesh || !mesh.isInstancedMesh || removeCount <= 0) return 0;
  const have = mesh.count;
  const keep = Math.max(1, have - Math.min(removeCount, have - 1));
  if (keep >= have) return 0;
  const step = have / keep;
  const m4 = new Float32Array(keep * 16);
  const c3 = mesh.instanceColor ? new Float32Array(keep * 3) : null;
  for (let i = 0; i < keep; i++){
    const s0 = Math.min(have - 1, Math.floor(i * step));
    for (let k = 0; k < 16; k++) m4[i * 16 + k] = mesh.instanceMatrix.array[s0 * 16 + k];
    if (c3 && mesh.instanceColor) for (let k = 0; k < 3; k++) c3[i * 3 + k] = mesh.instanceColor.array[s0 * 3 + k];
  }
  mesh.instanceMatrix = new THREE.InstancedBufferAttribute(m4, 16);
  mesh.instanceMatrix.needsUpdate = true;
  if (c3){
    mesh.instanceColor = new THREE.InstancedBufferAttribute(c3, 3);
    mesh.instanceColor.needsUpdate = true;
  }
  mesh.count = keep;
  if (mesh.userData) mesh.userData.count = keep;
  return have - keep;
}

// One call to wire the whole thing into a world object, for the engine build.
export function attachToWorld(world, THREE, opts){
  const o = Object.assign({}, opts || {});
  const sim = createTrafficSim(Object.assign({
    lanes: world.lanes || (world.W && world.W.lanes) || [],
    pavementAt: world.pavementAt, nearestPavement: world.nearestPavement,
    solid: world.solid, groundHeight: world.groundHeight
  }, o));
  const render = createTrafficRender(THREE, world.scene, sim, o);
  const retired = retireStatics(world.scene, sim.people.length * (o.staticPerMover ?? 6), THREE);
  if (world.addSystem) world.addSystem('streetLife', 150, d => render.tick(d));
  else world.scene.userData.streetLife = {tick: d => render.tick(d)};
  return {sim, render, retired, triangles: render.triangles(), tick: d => render.tick(d)};
}

// ---- rendering -------------------------------------------------------------
// One InstancedMesh per class. Pedestrians are the cheap figure: two crossed
// quads and a head, about 10 triangles, because a moving person is seen for a
// second and a static one is what was costing the tile its budget.
export function createTrafficRender(THREE, scene, sim, opts){
  const o = Object.assign({figureTris: 10}, opts || {});
  const groups = {};

  function boxGeo(w, h, d, y){
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(0, y + h / 2, 0);
    return g;
  }
  function merge(list){
    // cheap merge without BufferGeometryUtils: bake each part into one geometry
    const geos = list.map(item => {
      const g = item.geo.clone();
      g.translate(item.pos[0], item.pos[1], item.pos[2]);
      return g;
    });
    let total = 0;
    for (const g of geos) total += g.attributes.position.count;
    const pos = new Float32Array(total * 3);
    const idx = [];
    let off = 0;
    for (const g of geos){
      const p = g.attributes.position.array;
      pos.set(p, off * 3);
      const ix = g.index ? g.index.array : null;
      if (ix) for (let i = 0; i < ix.length; i++) idx.push(ix[i] + off);
      else for (let i = 0; i < g.attributes.position.count; i++) idx.push(i + off);
      off += g.attributes.position.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setIndex(idx);
    out.computeVertexNormals();
    return out;
  }

  const bodies = {
    auto: merge([{geo: boxGeo(1.28, 1.05, 2.3, 0.22), pos: [0, 0, 0]}, {geo: boxGeo(1.34, 0.35, 2.0, 1.2), pos: [0, 0, 0]}]),
    taxi: merge([{geo: boxGeo(1.72, 0.75, 4.1, 0.3), pos: [0, 0, 0]}, {geo: boxGeo(1.6, 0.6, 2.1, 1.0), pos: [0, 0, 0.1]}]),
    bus:  merge([{geo: boxGeo(2.5, 2.5, 10.4, 0.35), pos: [0, 0, 0]}, {geo: boxGeo(2.56, 0.5, 10.0, 2.1), pos: [0, 0, 0]}]),
    two:  merge([{geo: boxGeo(0.55, 0.5, 1.7, 0.35), pos: [0, 0, 0]}, {geo: boxGeo(0.42, 0.55, 0.5, 1.0), pos: [0, 0, 0.2]}]),
    // the car is its own shape: a long low body with a cabin set back, not a
    // scaled auto, which reads as a strange auto
    car:  merge([{geo: boxGeo(1.70, 0.62, 4.00, 0.28), pos: [0, 0, 0]}, {geo: boxGeo(1.52, 0.52, 1.95, 0.90), pos: [0, 0, -0.15]}]),
    truck: merge([{geo: boxGeo(2.40, 0.85, 7.60, 0.45), pos: [0, 0, 0]}, {geo: boxGeo(2.30, 1.55, 2.30, 1.30), pos: [0, 0, 2.55]}])
  };
  const palette = {
    auto: [0x1b1d20, 0x2b2e33, 0x111316],
    taxi: [0x1e1e1e, 0x2a2a2a, 0x4a3a1e],
    bus:  [0x8a1f1f, 0x1e3a5f, 0x2f5a2a],
    two:  [0x3a3d40, 0x6b6f73, 0x5a4a42],
    car:  [0xb9bdc0, 0x2f3438, 0x8a1f1f, 0x1e3a5f, 0xd8d3c6, 0x3f4a2a],
    truck:[0x2f5a2a, 0x5a4a2a, 0x3a3f4a]
  };

  const byClass = {};
  for (const v of sim.vehicles) (byClass[v.kind] = byClass[v.kind] || []).push(v);
  for (const kind of Object.keys(byClass)){
    const list = byClass[kind];
    const mesh = new THREE.InstancedMesh(bodies[kind], new THREE.MeshLambertMaterial(), list.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.name = 'traffic-' + kind;
    mesh.userData.noChunk = true;
    list.forEach((v, i) => mesh.setColorAt(i, new THREE.Color(palette[kind][i % palette[kind].length])));
    scene.add(mesh);
    groups[kind] = {mesh, list};
  }

  // pedestrians: one instanced figure, 10 triangles
  const fig = merge([
    {geo: boxGeo(0.36, 1.30, 0.16, 0.55), pos: [0, 0, 0]},
    {geo: new THREE.SphereGeometry(0.11, 5, 3), pos: [0, 1.55, 0]}
  ]);
  const figMesh = new THREE.InstancedMesh(fig, new THREE.MeshLambertMaterial(), sim.people.length);
  figMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  figMesh.frustumCulled = false;
  figMesh.name = 'movingPedestrians';
  figMesh.userData.noChunk = true;
  sim.people.forEach((p, i) => figMesh.setColorAt(i, new THREE.Color(0x8d8577 + ((i * 977) % 0x303030))));
  scene.add(figMesh);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p3 = new THREE.Vector3();

  function sync(){
    for (const kind of Object.keys(groups)){
      const {mesh, list} = groups[kind];
      for (let i = 0; i < list.length; i++){
        const v = list[i];
        e.set(0, -v.ang, 0);
        q.setFromEuler(e);
        s.set(1, 1, 1);
        p3.set(v.x, 0, v.z);
        m.compose(p3, q, s);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < sim.people.length; i++){
      const p = sim.people[i];
      const bob = p.state === 'walk' ? Math.sin(timeNow * 6 + p.phase) * 0.03 : 0;
      e.set(0, p.phase, 0);
      q.setFromEuler(e);
      s.set(1, 1 + bob, 1);
      p3.set(p.x, p.y || 0, p.z);
      m.compose(p3, q, s);
      figMesh.setMatrixAt(i, m);
    }
    figMesh.instanceMatrix.needsUpdate = true;
  }

  let timeNow = 0;
  function tick(dt){
    timeNow += dt || 0.016;
    sim.step(dt);
    sync();
  }

  return {
    tick, sync, groups, figMesh,
    triangles(){
      let t = 0;
      for (const kind of Object.keys(groups)){
        const g = groups[kind].mesh.geometry;
        const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
        t += tris * groups[kind].list.length;
      }
      const fg = figMesh.geometry;
      t += ((fg.index ? fg.index.count : fg.attributes.position.count) / 3) * sim.people.length;
      return t;
    }
  };
}
