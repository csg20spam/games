// bandra-crowd-gait.mjs - make the standing crowd walk.
//
// installCrowdGait({ THREE, mesh, shadowMesh, speed }) patches the engine's
// standingFigures InstancedMesh in place: it adds three per-vertex attributes and
// two per-instance attributes, injects a vertex-shader gait into the existing
// material, and returns { update(dt), stats, dispose }.
//
// WHY THE LEGS ARE MARKED, NOT CUT. The first version sheared every vertex under
// y 0.84 about the hip. The figure is five boxes: two trouser boxes 0.15 x 0.82 x
// 0.20, a torso 0.34 x 0.60 x 0.22 whose bottom ring sits at y 0.80, a shoulder box
// and a head sphere. A hard cut at 0.84 runs through the torso's bottom ring, so the
// hips tore: eighteen vertices moved and the box above them did not. This version
// finds the leg boxes as separate connected components of the merged geometry and
// gives them a weight that ramps from 1 at the foot to 0 at the hip, so the top of
// the trouser box stays welded to the torso and nothing tears at any amplitude.
//
// CADENCE IS DERIVED, NOT PICKED. A leg swing of AMP radians about a hip at HIP
// metres moves the foot 2*HIP*sin(AMP) per step, and a person walking at SPEED
// takes SPEED/(2*STEP) cycles a second. Both come out of the two constants below,
// so the steps match the speed the figure is drawn at instead of contradicting it.

const DEFAULTS = {
  hip: 0.82,          // m, the trouser boxes' top ring / the torso's bottom
  speed: 1.2,         // m/s the gait is tuned to
  amp: 0.46,          // rad of leg swing; foot travel = 2*0.82*sin(0.46) = 0.73 m
  bob: 0.015,         // m, body drop at contact
  strideFade: 0.30,   // m over which the leg weight ramps to zero below the hip
  shadow: true,       // scale a supplied shadow sheet with the same phase
};

function hash01(i){
  const h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// connected components of the merged figure geometry, welded by position
function components(geo){
  const pos = geo.attributes.position, n = pos.count;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (i) => { while (parent[i] !== i){ parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
  const weld = new Map();
  for (let i = 0; i < n; i++){
    const k = pos.getX(i).toFixed(4) + ',' + pos.getY(i).toFixed(4) + ',' + pos.getZ(i).toFixed(4);
    const j = weld.get(k);
    if (j === undefined) weld.set(k, i); else uni(j, i);
  }
  const idx = geo.index ? geo.index.array : null;
  if (idx) for (let i = 0; i < idx.length; i += 3){ uni(idx[i], idx[i+1]); uni(idx[i+1], idx[i+2]); }
  else for (let i = 0; i < n; i += 3){ uni(i, i+1); uni(i+1, i+2); }
  const stat = new Map();
  for (let i = 0; i < n; i++){
    const r = find(i), y = pos.getY(i), x = pos.getX(i);
    let s = stat.get(r);
    if (!s){ s = { minY: 1e9, maxY: -1e9, minX: 1e9, maxX: -1e9, count: 0 }; stat.set(r, s); }
    if (y < s.minY) s.minY = y;
    if (y > s.maxY) s.maxY = y;
    if (x < s.minX) s.minX = x;
    if (x > s.maxX) s.maxX = x;
    s.count++;
  }
  return { find, stat };
}

export function installCrowdGait(opts){
  const THREE = opts.THREE;
  const mesh = opts.mesh;
  if (!THREE || !mesh || !mesh.geometry) throw new Error('installCrowdGait: need THREE and the figure mesh');
  const cfg = Object.assign({}, DEFAULTS, opts);
  const geo = mesh.geometry;

  // ---- 1. the leg weight, from the geometry's own components
  const { find, stat } = components(geo);
  const pos = geo.attributes.position, n = pos.count;
  const legRoots = new Set();
  for (const [root, s] of stat){
    if (s.minY < 0.05 && s.maxY < cfg.hip + 0.06) legRoots.add(root);   // reaches the ground, ends at the hip
  }
  const aLeg = new Float32Array(n), aSide = new Float32Array(n);
  let legVerts = 0, rampedVerts = 0, torsoBottom = 0, torsoBottomLegged = 0;
  for (let i = 0; i < n; i++){
    const r = find(i), y = pos.getY(i);
    if (legRoots.has(r)){
      legVerts++;
      const w = Math.min(1, Math.max(0, (cfg.hip - y) / cfg.strideFade));
      aLeg[i] = w;
      if (w > 0.001 && w < 0.999) rampedVerts++;
      aSide[i] = pos.getX(i) >= 0 ? 1 : -1;
    } else {
      aLeg[i] = 0;
      aSide[i] = 0;
      if (Math.abs(y - 0.80) < 0.02){ torsoBottom++; if (aLeg[i] > 0) torsoBottomLegged++; }
    }
  }
  geo.setAttribute('aLeg',  new THREE.BufferAttribute(aLeg, 1));
  geo.setAttribute('aSide', new THREE.BufferAttribute(aSide, 1));

  // ---- 2. the phase, one per instance, spread so the crowd is not in lockstep
  const N = mesh.count;
  const aPhase = new Float32Array(N);
  for (let i = 0; i < N; i++) aPhase[i] = hash01(i) * Math.PI * 2;
  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(aPhase, 1));

  // ---- 3. cadence out of the geometry
  const STEP = 2 * cfg.hip * Math.sin(cfg.amp);          // m of foot travel per step
  const OMEGA = Math.PI * cfg.speed / STEP;              // rad/s, one cycle = two steps
  const stepsPerMin = (cfg.speed / STEP) * 60;
  const uniforms = { uGaitTime: { value: 0 } };

  const vertexInject = `
    #include <begin_vertex>
    float gaitAng = sin(uGaitTime + aPhase) * ${cfg.amp.toFixed(4)} * aSide * aLeg;
    if (aLeg > 0.0001) {
      float gy = position.y - ${cfg.hip.toFixed(3)};
      float gz = position.z;
      transformed.y = ${cfg.hip.toFixed(3)} + gy * cos(gaitAng) - gz * sin(gaitAng);
      transformed.z = gy * sin(gaitAng) + gz * cos(gaitAng);
    }
    transformed.y -= abs(sin(uGaitTime + aPhase)) * ${cfg.bob.toFixed(4)};
  `;

  function patch(material, extra){
    const prev = material.onBeforeCompile;
    material.onBeforeCompile = (shader) => {
      if (prev) prev(shader);
      shader.uniforms.uGaitTime = uniforms.uGaitTime;
      shader.vertexShader = 'attribute float aLeg;\nattribute float aSide;\nattribute float aPhase;\nuniform float uGaitTime;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', vertexInject + (extra || ''));
    };
    material.needsUpdate = true;
    return material;
  }
  patch(mesh.material);

  // ---- 4. the shadow sheet breathes with the same phase: widest at contact
  let shadowPatched = null;
  if (cfg.shadow && opts.shadowMesh && opts.shadowMesh.geometry && opts.shadowMesh.material){
    const sg = opts.shadowMesh.geometry;
    if (!sg.getAttribute('aPhase')) sg.setAttribute('aPhase', new THREE.InstancedBufferAttribute(aPhase, 1));
    shadowPatched = patch(opts.shadowMesh.material, `
      float contact = abs(sin(uGaitTime + aPhase));
      transformed.xz *= 0.88 + 0.12 * contact;
    `);
  }

  return {
    uniforms,
    stats: {
      vertices: n, legVerts, rampedVerts, torsoBottom, torsoBottomLegged,
      legComponents: legRoots.size, instances: N,
      step_m: +STEP.toFixed(3), omega_rad_s: +OMEGA.toFixed(3), steps_per_min: +stepsPerMin.toFixed(0),
      speed_m_s: cfg.speed, amp_rad: cfg.amp, shadowPatched: !!shadowPatched,
    },
    // one call a frame; wraps so the uniform cannot drift over a long session
    update(dt){
      let t = uniforms.uGaitTime.value + dt * OMEGA;
      t = t % (Math.PI * 2);
      if (t < 0) t += Math.PI * 2;
      uniforms.uGaitTime.value = t;
    },
    dispose(){
      uniforms.uGaitTime.value = 0;
      geo.deleteAttribute('aLeg'); geo.deleteAttribute('aSide'); geo.deleteAttribute('aPhase');
    },
  };
}
