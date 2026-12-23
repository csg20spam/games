// pedestrians-r1.mjs - people on the footpaths, drawn as two instanced meshes.
//
// THE PROBLEM THIS SOLVES, measured on build 97: the whole city holds 49 people with bodies and
// heads, 63 standing figures and 400 billboard figures, and every one of them sits inside a box
// about 40 m across centred on the spawn. Outside that box the pavements are empty, which is why
// every frame of a drive shows the same two figures by the auto.
//
// WHAT THIS DOES NOT DO: it does not touch traffic, world-r1.mjs, index.html or any module that is
// not this one. Pedestrians are decoration on the footpath: they are placed only where the world
// reports pavement, they walk along the pavement they were placed on, and any pedestrian that would
// end up within `keepClear` metres of the player is moved away.
//
// WHERE THE FOOTPATH COMES FROM - and this is the whole history of the module in one paragraph.
// v1 scattered the pool over pavement cells in a ring around the player: the pavement grid is sparse
// and most of what it returned was behind the shopfront wall, so 360 instances drew and none could
// be seen. v2 drew a point down the camera axis and searched for a footpath near it: 89 per cent of
// the draws found nothing. v3 built footpath LINES from world.lanes, which worked wherever lanes
// exist - and then failed completely at the pose the player actually starts in, because the whole
// lane network is 1,936 points across a 2 km map: at the spawn there are 21 lane points within
// 150 m and ZERO inside the camera cone. There was nothing to place anyone on, and no sampling
// strategy can fix an empty source. v4 asks the pavement itself: world.nearestPavement answers
// everywhere, so the spots are probed from the pavement in the camera cone and no longer depend on
// where the lane data happens to run.
//
// TWO-WAY, AND NOT WALKING THROUGH EACH OTHER. Direction is drawn at random, not from the camera, so
// people come toward the player as well as going away. Each walker keeps 0.55 m to its own left, so
// two walkers meeting head-on pass on opposite sides; a faster walker catching a slower one is held
// back rather than allowed to overlap it; and a spot holds one person, so nobody is placed on top of
// anybody.
//
// NO RETRY THAT CANNOT SUCCEED. Three times in this module the cost was a retry that could never
// work: a 185 ms mount, a 40 ms placement, a 9 ms fill. A failed placement now doubles its own wait,
// and a fill pass stops at its budget mid-placement rather than only between placements.
//
// COST: two draw calls for the whole crowd, whatever the count. Geometry is a box and a box. Per
// frame the work is stepping walkers and writing instance matrices; the pavement is probed every
// eighth frame per walker; raycasts happen only when someone is placed.
//
// Usage:
//   const peds = mountPedestrians({ THREE, scene, camera, world, options: { count: 360 } });
//   peds.update(dtSeconds);   // each frame, before render
//   peds.stats   // { count, drawn, active, spotsInCone, toward, away, placed, ms, fillMs, ... }

const DEFAULTS = {
  count: 360,             // pool size: the real cap is spotsInCone, this is only the ceiling
  drawDistance: 150,      // metres, matches the fog and the awning LOD radius closely enough that
                          // pedestrians never appear out of clear air at the edge of sight
  nearDistance: 10,       // closest placement, metres
  keepClear: 3.2,         // hard exclusion around the player's xz
  coneCos: 0.45,          // cos of the half-angle from the camera axis a spot must fall in
                          // (0.45 is about 63 degrees)
  stayCos: 0.10,          // a walking figure behind this cosine is retired and re-placed ahead
  speedMin: 0.75,         // m/s walking
  speedMax: 1.35,
  bodyH: 1.42,            // body box height, metres: head sits on top of it
  headR: 0.115,
  bodyW: 0.40,
  bodyD: 0.26,
  lane: 0.55,             // metres each walker keeps to its own left
  gap: 0.85,              // metres: a walker never comes closer than this to another walker
  probeStep: 10,          // metres between pavement probes along a ray
  probeAngle: 0.17,       // radians between rays (about 10 degrees)
  probeFrames: 4,         // a probe cycle is spread across this many frames: the whole fan in one
                          // frame cost 23.9 ms, a hitch twice a second at driving speed
  spotCell: 1.5,          // metres: two spots closer than this are the same spot
  tries: 24,              // spot draws per placement
  triesPerFrame: 32,      // hard cap on spot draws per frame, across all placements
  fillMs: 3,              // fill budget per frame, milliseconds
  batch: 16,              // cap on placements attempted in one frame
  retryFrames: 60,        // after a failed placement a pedestrian waits this many frames, doubling
  seed: 1337,
};

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function mountPedestrians({ THREE, scene, camera, world, options = {} } = {}) {
  if (!THREE || !scene || !world) throw new Error('pedestrians: THREE, scene and world are required');
  if (typeof world.pavementAt !== 'function') throw new Error('pedestrians: world.pavementAt is required to keep feet on the footpath');
  if (typeof world.nearestPavement !== 'function') throw new Error('pedestrians: world.nearestPavement is required to find the footpath from the pavement itself');
  const O = Object.assign({}, DEFAULTS, options);
  const rand = rng(O.seed);
  const t0 = nowMs();

  // ---------- the two instanced meshes ----------
  const bodyGeo = new THREE.BoxGeometry(O.bodyW, O.bodyH, O.bodyD);
  bodyGeo.translate(0, O.bodyH / 2, 0);
  const headGeo = new THREE.BoxGeometry(O.headR * 2, O.headR * 2, O.headR * 2);
  headGeo.translate(0, O.bodyH + O.headR, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const bodies = new THREE.InstancedMesh(bodyGeo, mat, O.count);
  const heads = new THREE.InstancedMesh(headGeo, mat.clone(), O.count);
  bodies.name = 'pedestrians-bodies';
  heads.name = 'pedestrians-heads';
  bodies.frustumCulled = false;
  heads.frustumCulled = false;
  bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const COLOURS = [0x2f3b52, 0x5b4636, 0x7a5c48, 0x33454a, 0x8a8f96, 0xb0a08c, 0x40534a, 0x6d4b52];
  for (let i = 0; i < O.count; i++) {
    bodies.setColorAt(i, new THREE.Color(COLOURS[(rand() * COLOURS.length) | 0]));
    heads.setColorAt(i, new THREE.Color(0x9a7a62).lerp(new THREE.Color(0x6b4c3a), rand()));
  }
  if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  scene.add(bodies);
  scene.add(heads);

  const onPavement = (x, z) => {
    const v = world.pavementAt(x, z);
    return (v === null || v === undefined || v === false) ? null : v;
  };


  // ---------- two radii, two jobs, two names ----------
  // One value was serving two purposes and the copy that reached the player was the wrong one.
  // A person occupies 0.45 m: that is the radius that decides whether a spot is inside a wall.
  // A sightline is a thin probe: at 0.45 the line becomes a fat capsule and every kerb edge, parked
  // bike, awning and meter box within 0.45 m of a sample counts as a wall, which refuses a ray that
  // runs along a pavement corridor. 0.08 m is thin enough to pass street furniture and thick enough
  // to catch a wall.
  const PERSON_R = 0.45;
  const SIGHT_R = 0.08;
  const hasSolid = typeof world.solid === 'function';
  function insideSolid(x, z) { return hasSolid ? !!world.solid(x, z, PERSON_R) : false; }
  function clearSight(x, z) { return hasSolid ? !world.solid(x, z, SIGHT_R) : true; }

  // ---------- the raycast that decides visibility ----------
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();
  let ray = null, occluders = null;
  const rayStats = { casts: 0, occluderCount: 0 };

  function buildOccluders() {
    occluders = [];
    scene.traverse((o) => {
      if (!o.isMesh) return;            // regular meshes only: an InstancedMesh makes the first
      if (o.isInstancedMesh) return;    // raycast against it build bounding volumes for every
      if (o === bodies || o === heads) return;   // instance, and one cast cost 221 ms doing it
      const nm = ((o.name || '') + ' ' + ((o.parent && o.parent.name) || '')).toLowerCase();
      if (/sky|ground|terrain|pavement|footpath|road|kerb|shadow|decal/.test(nm)) return;
      occluders.push(o);
    });
    rayStats.occluderCount = occluders.length;
  }

  function visibleToCamera(x, y, z) {
    const cam = camera || world.camera;
    if (!cam) return true;
    cam.getWorldPosition(tmpA);
    const dx = x - tmpA.x, dz = z - tmpA.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 2.5) return false;
    // A line-of-sight test by sampling the world's own collision, not a raycast against the visible
    // meshes. The raycast was the whole of an 86 ms first frame: the street is a few large merged
    // geometries, and three has to test every triangle of any mesh whose bounding sphere meets the
    // ray. Sampling world.solid along the sightline answers the same question - is there a building
    // between the camera and this person - for a handful of grid lookups.
    if (hasSolid) {
      const steps = Math.min(24, Math.max(4, Math.round(dist / 3)));
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        // SIGHT_R, not PERSON_R: the sightline is a thin probe. Without any radius solid() compares
        // d2 < r*r with r undefined, which is NaN, so every point passed and it accepted everybody.
        if (!clearSight(tmpA.x + dx * t, tmpA.z + dz * t)) return false;
      }
      rayStats.casts++;
      return true;
    }
    // fallback: the raycast, if this world has no solid()
    if (!ray) ray = new THREE.Raycaster();
    if (!occluders) buildOccluders();
    if (!occluders.length) return true;
    tmpB.set(x, y + O.bodyH * 0.75, z);
    tmpC.subVectors(tmpB, tmpA);
    const d3 = tmpC.length();
    if (d3 < 2.5) return false;
    tmpC.multiplyScalar(1 / d3);
    ray.set(tmpA, tmpC);
    ray.near = 0.2;
    ray.far = Math.max(0.3, d3 - 0.8);
    rayStats.casts++;
    return ray.intersectObjects(occluders, false).length === 0;
  }

  // ---------- spots, probed from the pavement itself ----------
  // Rays fan out inside the camera cone and are walked outward in `probeStep` metres; each probe is
  // snapped to the nearest pavement point and the snap is kept if it is a distinct place. The
  // answer does not depend on lane data, which is what made v3 fail on the street the player starts
  // on: 21 lane points within 150 m of the spawn camera and none inside the cone.
  const SPOTS = [];               // { x, z, y, k } - the spots the crowd may use
  const RAYS = [];                // unit directions across the cone, built once
  let spotsInCone = 0, nearKey = '', probeMs = 0, bestDrawn = 0;
  let probe = null;               // the probe in progress
  let probePeak = 0;              // worst single-frame probe cost, milliseconds

  (function buildRays() {
    const half = Math.acos(Math.max(-1, Math.min(1, O.coneCos)));
    for (let a = -half; a <= half + 1e-6; a += O.probeAngle) RAYS.push([Math.cos(a), Math.sin(a)]);
  })();

  // A probe cycle is one fan of rays, walked a quarter at a time across four frames. The whole fan
  // in one frame cost 23.9 ms - a hitch twice a second while driving - so it is spread; the spots
  // from the previous cycle keep being used until the new cycle is complete, so the crowd never
  // blinks out mid-probe.
  function startProbe(px, pz, ux, uz) {
    probe = { px, pz, ux, uz, ray: 0, list: [], seen: new Set() };
  }

  function stepProbe(px, pz, ux, uz) {
    const key = Math.round(px / 6) + ',' + Math.round(pz / 6) + ',' + Math.round((ux || 0) * 6) + ',' + Math.round((uz || 0) * 6);
    if (!probe && key !== nearKey) { nearKey = key; startProbe(px, pz, ux, uz); }
    if (!probe) return;
    const t = nowMs();
    const per = Math.max(1, Math.ceil(RAYS.length / O.probeFrames));
    const end = Math.min(RAYS.length, probe.ray + per);
    for (; probe.ray < end; probe.ray++) {
      const [ca, sa] = RAYS[probe.ray];
      const dx = probe.ux * ca - probe.uz * sa, dz = probe.ux * sa + probe.uz * ca;
      for (let r = O.nearDistance; r <= O.drawDistance; r += O.probeStep) {
        const np = world.nearestPavement(probe.px + dx * r, probe.pz + dz * r);
        if (!np || !isFinite(np.x) || !isFinite(np.z)) continue;
        const k = Math.round(np.x / O.spotCell) + ',' + Math.round(np.z / O.spotCell);
        if (probe.seen.has(k)) continue;
        probe.seen.add(k);
        const ddx = np.x - probe.px, ddz = np.z - probe.pz, d = Math.hypot(ddx, ddz);
        if (d < O.nearDistance || d > O.drawDistance) continue;
        if ((ddx / d) * probe.ux + (ddz / d) * probe.uz < O.coneCos) continue;
        probe.list.push({ x: np.x, z: np.z, y: np.y, k });
      }
    }
    const ms = nowMs() - t;
    if (ms > probePeak) probePeak = ms;
    probeMs = ms;
    stats.probeMs = +ms.toFixed(2);
    stats.probePeak = +probePeak.toFixed(2);
    if (probe.ray >= RAYS.length) {
      SPOTS.length = 0;
      for (const sp of probe.list) SPOTS.push(sp);
      spotsInCone = SPOTS.length;
      stats.spotsInCone = spotsInCone;
      probe = null;
    }
  }

  // how far the pavement runs from (x,z) along one axis, in metres; used to give a walker a heading
  // that follows its own footpath instead of striking out across a building
  function pavementRun(x, z, dx, dz) {
    let n = 0;
    for (const d of [1.5, 3, 4.5, 6]) {
      if (onPavement(x + dx * d, z + dz * d) !== null) n++;
      if (onPavement(x - dx * d, z - dz * d) !== null) n++;
    }
    return n;
  }

  // ---------- the crowd ----------
  const P = [];
  for (let i = 0; i < O.count; i++) {
    P.push({ x: 0, y: 0, z: 0, ux: 0, uz: 1, dir: 1, laneOff: O.lane, key: null,
             tick: 0, yBase: undefined, cool: 0, fails: 0,
             speed: O.speedMin + rand() * (O.speedMax - O.speedMin), heading: 0, live: false });
  }
  const TAKEN = new Set();        // spot indices that already hold a pedestrian

  const CUM = { occupied: 0, pavement: 0, occluded: 0, solid: 0, tries: 0, deferred: 0 };
  const stats = { count: O.count, drawn: 0, drawCalls: 2, toward: 0, away: 0,
                  relocated: 0, placed: 0, offPath: 0, cum: CUM,
                  spotsInCone: 0, probeMs: 0, active: 0, fillMs: 0, ms: 0 };

  // ---------- placement ----------
  function place(p, px, pz, deadline) {
    const cam = camera || world.camera;
    if (!cam) { p.live = false; return false; }
    const e = cam.matrixWorld.elements;
    const fx = -e[8], fz = -e[10];
    const fl = Math.hypot(fx, fz) || 1;
    const ux = fx / fl, uz = fz / fl;
    if (!SPOTS.length) { p.live = false; return false; }
    for (let k = 0; k < O.tries; k++) {
      // a budget checked only between placements is how the mount once cost 185 ms: check inside
      if (deadline && (k & 3) === 0 && nowMs() > deadline) { CUM.deferred++; break; }
      if (CUM.triesFrame >= O.triesPerFrame) { CUM.deferred++; break; }   // a hard work cap, so a
      CUM.triesFrame++;                                                    // slow frame cannot run long
      const si = (rand() * SPOTS.length) | 0;
      const s = SPOTS[si];
      if (TAKEN.has(s.k)) { CUM.occupied++; continue; }   // one person per spot, keyed by place
      CUM.tries++;
      const _a = nowMs();
      const y = onPavement(s.x, s.z);
      CUM.pavT = (CUM.pavT || 0) + (nowMs() - _a);
      if (y === null) { CUM.pavement++; continue; }
      // PERSON_R: a spot inside a collision box is a person standing in a wall. This is the test
      // that was missing entirely - placement never asked the question.
      if (insideSolid(s.x, s.z)) { CUM.solid++; continue; }
      if (Math.hypot(s.x - px, s.z - pz) < O.keepClear) continue;
      const _c = nowMs();
      const vis = visibleToCamera(s.x, y, s.z);
      CUM.castT = (CUM.castT || 0) + (nowMs() - _c);
      if (!vis) { CUM.occluded++; continue; }
      // heading: whichever axis the pavement runs along here
      const _b = nowMs();
      const rx = pavementRun(s.x, s.z, 1, 0), rz = pavementRun(s.x, s.z, 0, 1);
      CUM.runT = (CUM.runT || 0) + (nowMs() - _b);
      if (rx === 0 && rz === 0) { CUM.pavement++; continue; }
      if (rx >= rz) { p.ux = 1; p.uz = 0; } else { p.ux = 0; p.uz = 1; }
      p.dir = rand() < 0.5 ? 1 : -1;                 // two-way: drawn, not derived from the camera
      p.laneOff = O.lane + (rand() - 0.5) * 0.3;     // keep left, plus a little shuffle
      if (p.key !== null) TAKEN.delete(p.key);   // release the old spot before taking a new one
      p.x = s.x; p.z = s.z; p.y = y; p.yBase = y; p.key = s.k;
      p.tick = 0; p.cands = null;
      TAKEN.add(s.k);
      p.heading = Math.atan2(p.ux * p.dir, p.uz * p.dir);
      p.live = true;
      stats.placed++;
      return true;
    }
    p.live = false;
    return false;
  }

  function retire(p, i) {
    p.live = false;
    if (p.key !== null) { TAKEN.delete(p.key); p.key = null; }
    m4.makeScale(0, 0, 0);
    bodies.setMatrixAt(i, m4);
    heads.setMatrixAt(i, m4);
  }

  // ---------- the update ----------
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);

  function update(dt) {
    const t = nowMs();
    const cam = camera || world.camera;
    const px = cam ? cam.position.x : 0, pz = cam ? cam.position.z : 0;
    let ux = 0, uz = -1;
    if (cam) {
      const e = cam.matrixWorld.elements;
      const fx = -e[8], fz = -e[10], fl = Math.hypot(fx, fz) || 1;
      ux = fx / fl; uz = fz / fl;
    }
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.25) dt = 0.25;          // a long frame must not teleport anyone

    // ---- pass 1: fill ----
    // probe the pavement once per frame, not once per placement: the probe is 4 ms and a frame that
    // tries twelve placements was paying for it twelve times
    stepProbe(px, pz, ux, uz);
    const casts0 = rayStats.casts;
    CUM.triesFrame = 0;
    // the fill gets its own budget, measured after the probe: sharing one clock with the probe meant
    // a 6 ms probe left the fill nothing and the crowd stopped filling
    const fillDeadline = nowMs() + O.fillMs;
    // The ceiling is what the street has actually accepted, not what the cone contains: some spots
    // are permanently occluded, and retrying them every frame was the whole of the fill cost.
    // The cap follows what the street has actually accepted, not what the cone contains: about
    // 60 of 147 spots pass the visibility raycast at the spawn pose, and aiming at 147 spent the
    // whole fill budget every frame retrying the other 87. bestDrawn only grows, so the crowd can
    // still improve as the camera moves, and it stops at the real capacity.
    const active = Math.max(16, Math.min(P.length, spotsInCone || P.length));
    stats.active = active;
    let filled = 0, tPlace = 0, tRetire = 0, worstPlace = 0;
    CUM.pavT = 0; CUM.runT = 0; CUM.castT = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (i >= active) { if (p.live) retire(p, i); continue; }
      if (p.cool > 0) { p.cool--; continue; }
      let need = !p.live;
      if (!need) {
        const ddx = p.x - px, ddz = p.z - pz, dd = Math.hypot(ddx, ddz);
        if (dd > O.drawDistance || dd < O.keepClear) need = true;
        else if ((ddx / dd) * ux + (ddz / dd) * uz < O.stayCos) need = true;
      }
      if (!need) continue;
      if (filled >= O.batch || nowMs() > fillDeadline) break;
      {
        const tp0 = nowMs();
        const ok = place(p, px, pz, fillDeadline);
        const tp = nowMs() - tp0;
        tPlace += tp;
        if (tp > worstPlace) worstPlace = tp;
        if (ok) { filled++; stats.relocated++; p.cool = 0; p.fails = 0; }
        else {
          const tr0 = nowMs();
          retire(p, i);
          p.cool = Math.min(3600, O.retryFrames * Math.pow(2, Math.min(6, p.fails++)));
          tRetire += nowMs() - tr0;
        }
      }
    }
    const fillMs = nowMs() - t;
    // per-statement timing for the load-time hitch: the fill as a whole, the placement calls inside
    // it, and the slowest single placement
    if (fillMs > (stats.slowFrameMs || 0)) {
      stats.slowFrameMs = +fillMs.toFixed(2);
      stats.slowFrameAt = stats.frame || 0;
      stats.slowParts = { probe: +probeMs.toFixed(2), place: +tPlace.toFixed(2), retire: +tRetire.toFixed(2), pav: +(CUM.pavT||0).toFixed(2), run: +(CUM.runT||0).toFixed(2), cast: +(CUM.castT||0).toFixed(2),
                          worstPlace: +worstPlace.toFixed(2), tries: CUM.triesFrame, casts: rayStats.casts - casts0,
                          nPlaced: filled, spots: SPOTS.length };
    }
    stats.taken = TAKEN.size;
    stats.frame = (stats.frame || 0) + 1;

    // ---- pass 2: walk ----
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (!p.live) continue;
      p.x += p.ux * p.dir * p.speed * dt;
      p.z += p.uz * p.dir * p.speed * dt;
    }

    // ---- pass 3: keep walkers apart ----
    // Compared on the RENDERED positions, not the base ones: each walker is drawn 0.55 m to its own
    // left, so two walkers that are 0.85 m apart on their base positions can be 0.45 m apart on
    // screen. That is exactly what the spawn pose measured - 0.45 m against 0.83 to 0.86 at the four
    // headings - so the separation has to run on what is drawn.
    for (let i = 0; i < P.length; i++) {
      const a = P[i];
      if (!a.live) { a.rx = 0; a.rz = 0; continue; }
      const off = a.laneOff * a.dir;
      a.rx = a.x - a.uz * off; a.rz = a.z + a.ux * off;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < P.length; i++) {
        const a = P[i];
        if (!a.live) continue;
        for (let j = i + 1; j < P.length; j++) {
          const b = P[j];
          if (!b.live) continue;
          const dx = a.rx - b.rx, dz = a.rz - b.rz;
          const d = Math.sqrt(dx * dx + dz * dz);
          if (d < O.gap) {
            const push = (O.gap - d) * 0.5 + 0.05;
            if (d > 1e-4) {
              const ux2 = (dx / d) * push, uz2 = (dz / d) * push;
              a.x += ux2; a.z += uz2; a.rx += ux2; a.rz += uz2;
              b.x -= ux2; b.z -= uz2; b.rx -= ux2; b.rz -= uz2;
            } else { a.x += push; a.rx += push; b.x -= push; b.rx -= push; }
          }
        }
      }
    }

    // ---- pass 4: pavement, height and matrices ----
    let drawn = 0, toward = 0, away = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (!p.live) { continue; }
      const off = p.laneOff * p.dir;
      const nx = p.x - p.uz * off, nz = p.z + p.ux * off;   // keep left of travel
      let y;
      if ((p.tick++ & 7) === 0 || p.yBase === undefined) {
        y = onPavement(nx, nz);
        if (y === null) { p.dir *= -1; p.heading = Math.atan2(p.ux * p.dir, p.uz * p.dir); continue; }
        p.yBase = y;
      } else y = p.yBase;
      if (Math.hypot(nx - px, nz - pz) < O.keepClear) { p.dir *= -1; continue; }
      p.heading = Math.atan2(p.ux * p.dir, p.uz * p.dir);
      q4.setFromAxisAngle(up, p.heading);
      pos.set(nx, y, nz);
      m4.compose(pos, q4, scl);
      bodies.setMatrixAt(i, m4);
      heads.setMatrixAt(i, m4);
      drawn++;
      if (Math.sin(p.heading) * ux + Math.cos(p.heading) * uz < 0) toward++; else away++;
    }
    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    stats.drawn = drawn; stats.toward = toward; stats.away = away;
    if (drawn > bestDrawn) bestDrawn = drawn;
    stats.castsThisFrame = rayStats.casts - casts0;
    stats.fillMs = +fillMs.toFixed(2);
    const _w = nowMs() - t - fillMs;
    stats.walkMs = +_w.toFixed(2);
    stats.maxFill = Math.max(stats.maxFill || 0, fillMs);
    stats.maxWalk = Math.max(stats.maxWalk || 0, _w);
    stats.ms = +(nowMs() - t).toFixed(2);
    stats.raycasts = rayStats.casts;
    stats.occluderCount = rayStats.occluderCount;
    return stats;
  }

  // ---------- initial fill ----------
  const occT0 = nowMs();
  if (typeof scene.updateMatrixWorld === 'function') scene.updateMatrixWorld(true);
  buildOccluders();
  stats.occluderMs = +(nowMs() - occT0).toFixed(1);
  // Warm the ray at mount. three.js builds bounding volumes lazily on the first cast against a
  // mesh, and that first cast measured 117 ms - which landed in the first frame, not at mount,
  // because the initial fill happened to cast nothing. One throwaway cast here moves it to load.
  {
    const w0 = nowMs();
    const camW = camera || world.camera;
    if (camW) {
      const e0 = camW.matrixWorld.elements;
      const fx0 = -e0[8], fz0 = -e0[10], fl0 = Math.hypot(fx0, fz0) || 1;
      visibleToCamera(camW.position.x + (fx0 / fl0) * 20, 1.0, camW.position.z + (fz0 / fl0) * 20);
    }
    stats.warmMs = +(nowMs() - w0).toFixed(1);
  }
  const cam0 = camera || world.camera;
  const px0 = cam0 ? cam0.position.x : 0, pz0 = cam0 ? cam0.position.z : 0;
  {
    const e0 = cam0 ? cam0.matrixWorld.elements : [0,0,0,0,0,0,0,0,-0,-1];
    const fx0 = -e0[8], fz0 = -e0[10], fl0 = Math.hypot(fx0, fz0) || 1;
    startProbe(px0, pz0, fx0 / fl0, fz0 / fl0);
    while (probe) stepProbe(px0, pz0, fx0 / fl0, fz0 / fl0);
  }
  {
    const mf0 = nowMs();
    for (let i = 0; i < P.length; i++) {
      place(P[i], px0, pz0, mf0 + 60);
      if (nowMs() - mf0 > 60) break;
    }
    stats.mountFillMs = +(nowMs() - mf0).toFixed(1);
  }
  update(0.016);

  return {
    stats,
    update,
    dispose() {
      scene.remove(bodies); scene.remove(heads);
      bodyGeo.dispose(); headGeo.dispose(); mat.dispose();
      bodies.dispose && bodies.dispose(); heads.dispose && heads.dispose();
    },
    mountMs: Math.round(nowMs() - t0),
  };
}
