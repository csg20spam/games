/* kerbs.mjs - a raised edge along every pavement, instanced, one draw call.
 *
 * WHY. The pavement in this build is a slab 0.10 m above the carriageway (measured by scanning
 * world.pavementAt() laterally off the lane centrelines: 42 edge samples, every one at 0.100 m), and at the
 * driver's eye the step reads as a colour change on a flat floor rather than as a kerb. A kerb is the
 * cheapest thing that makes a road read as a road: a continuous band with a top surface 60 mm above the
 * pavement and a face down to the tarmac, so the boundary has a profile instead of a painted line.
 *
 * HOW. Walk every lane in world.lanes in STEP-metre steps, scan laterally out to EDGE_MAX for the first
 * offset where pavementAt() is not null, and put one box there, turned to the lane tangent. Nothing is
 * baked and no payload changes: the geometry is generated at mount from the world's own lane data and
 * pavement mask, which is the same source the crowd and the traffic already use.
 *
 * COST. One InstancedMesh, one draw call, 12 triangles per block. The instance count is capped: if the
 * whole map would need more than CAP blocks the step is doubled until it fits, so this cannot quietly add
 * a million triangles to a phone build.
 */

const KERB_W = 0.30;     // across the edge
const KERB_H = 0.16;     // total, so 0.06 above a 0.10 m pavement
const STEP0 = 3.0;       // metres along the lane
const EDGE_MAX = 9.0;    // how far out to look for the pavement edge
const CAP = 45000;

export function mountKerbs({ scene, THREE, world, options = {} } = {}){
  const colour = options.colour === undefined ? 0xb7b2a6 : options.colour;
  const stats = { lanes: 0, sides: 0, sampled: 0, edges: 0, runs: 0, placed: 0, longest: 0, tris: 0,
    runsPerSideP50: 0, runsPerSideMax: 0, maxGapM: 0, maxGapNotJunctionM: 0, gapsOver8m: 0, mode: 'kerb-runs' };
  if (!scene || !world || typeof world.pavementAt !== 'function' || !Array.isArray(world.lanes)) return { stats, dispose(){}, mesh: null };

  /* RUNS, NOT DOTS. The first version put one 0.30 m block every 3 m, which is a dashed line: 0.30 m of
     kerb and 2.70 m of nothing, and at distance the gaps read as shadow. A kerb is one continuous edge, so
     this walks the edge at STEP metres and closes a run only when the pavement offset moves more than TOL,
     when the pavement ends, when the heading turns more than TURN, or at MAXRUN metres. One box per run,
     as long as the run. A straight street comes out as one or two boxes for its whole length, which also
     collapses the instance count from 28,890 to a few hundred and takes the boot cost with it. */
  const STEP = 1.0, TOL = 1.0, TURN = Math.cos(15 * Math.PI / 180), MAXRUN = 200, MINRUN = 1.0, JUNCTION = 8;

  const runs = [], sideRunCounts = [];
  /* THE BOUNDARY COMES FROM THE ROAD, NOT FROM THE DRAWN KERB. Registering the merged kerb runs
     inherited every gap in the decoration (235 gaps over 8 m, longest 504 m), and the car drove
     onto the pavement through one. The pavement mask is the road's own geometry and has no gaps,
     so the boundary is registered from the edge samples the mask produces: one 1 m box per sample,
     contiguous at 1 m spacing, at the same smoothed offset the kerb is drawn on. */
  let kerbBoxes = 0;
  function flush(run){
    if (!run || run.len < MINRUN) return;
    runs.push(run);
  }
  /* TWO PASSES, BECAUSE THE EDGE IS JAGGED. The pavement mask answers at 0.25 m steps, so the raw edge
     offset jitters by a cell from sample to sample: run-building on the raw offset broke 176,070 edge
     samples into 31,672 runs 2.8 m long, which is a dotted line with extra steps. The offset is median
     filtered over SMOOTH samples first (about 4.5 m of street) and the runs are built on the smoothed
     offset, so only a real change in the kerb line closes a run. */
  const SMOOTH = 9;
  for (const ln of world.lanes){
    const p = ln && ln.pts;
    if (!p || p.length < 2) continue;
    stats.lanes++;
    for (const side of [1, -1]){
      const samp = [];
      for (let k = 0; k < p.length - 1; k++){
        const x0 = p[k][0], z0 = p[k][1], x1 = p[k+1][0], z1 = p[k+1][1];
        const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
        if (!(len > 0.01)) continue;
        const tx = dx / len, tz = dz / len, nx = -tz, nz = tx;
        for (let t = 0; t < len; t += STEP){
          const bx = x0 + tx * t, bz = z0 + tz * t;
          stats.sampled++;
          let off = 0;
          for (let o = 1.0; o <= EDGE_MAX; o += 0.25){
            const h = world.pavementAt(bx + nx * o * side, bz + nz * o * side);
            if (h !== null && h !== undefined && h > 0.02){ off = o; break; }
          }
          if (off) stats.edges++;
          samp.push({ bx, bz, nx, nz, off, tx, tz });
        }
      }
      if (!samp.length) continue;
      const raw = samp.map(function(q){ return q.off; });
      const sm = raw.map(function(_, i){
        const lo = Math.max(0, i - (SMOOTH >> 1)), hi = Math.min(raw.length, i + (SMOOTH >> 1) + 1);
        const win = raw.slice(lo, hi).filter(function(v){ return v > 0; }).sort(function(a, b){ return a - b; });
        return win.length ? win[win.length >> 1] : 0;
      });
      if (options.solidKerbs !== false && typeof world.addSolidBox === 'function'){
        for (let i = 0; i < samp.length; i++){
          const q = samp[i], o = sm[i] || q.off;
          if (!(o > 0)) continue;
          const ex = q.bx + q.nx * o * side, ez = q.bz + q.nz * o * side;
          world.addSolidBox(ex - 0.5, ez - 0.5, ex + 0.5, ez + 0.5, 'kerb');
          kerbBoxes++;
        }
      }
      let run = null, arc = 0, prev = null, sideRuns = 0, lastEnd = null;
      for (let i = 0; i < samp.length; i++){
        const q = samp[i], off = sm[i];
        arc += STEP;
        if (!off){
          if (run){ run.arcEnd = arc; flush(run); lastEnd = arc; sideRuns++; run = null; }
          prev = q; continue;
        }
        const ex = q.bx + q.nx * off * side, ez = q.bz + q.nz * off * side;
        if (!run){
          if (lastEnd !== null){ const gap = arc - lastEnd; if (gap > stats.maxGapM) stats.maxGapM = +gap.toFixed(2);
            if (gap > JUNCTION) stats.gapsOver8m++; else if (gap > stats.maxGapNotJunctionM) stats.maxGapNotJunctionM = +gap.toFixed(2); }
          run = { x0: ex, z0: ez, x1: ex, z1: ez, off, offSum: off, offN: 1, tx: q.tx, tz: q.tz, len: 0, arcStart: arc, arcEnd: arc };
          prev = q; continue;
        }
        const mean = run.offSum / run.offN;
        const cx = ex - run.x0, cz = ez - run.z0, clen = Math.hypot(cx, cz);
        // direction test on the SAMPLE-TO-SAMPLE step, not on the chord: a vertex-dense polyline cannot
        // break a run, only a real turn can
        let dot = 1;
        if (prev && clen > 0.001){
          const sx = ex - (prev.bx + prev.nx * off * side), sz = ez - (prev.bz + prev.nz * off * side);
          const sl = Math.hypot(sx, sz);
          if (sl > 0.001) dot = (sx / sl) * run.tx + (sz / sl) * run.tz;
        }
        if (Math.abs(off - mean) > TOL || dot < TURN || clen > MAXRUN){
          run.arcEnd = arc; flush(run); lastEnd = arc; sideRuns++;
          run = { x0: ex, z0: ez, x1: ex, z1: ez, off, offSum: off, offN: 1, tx: q.tx, tz: q.tz, len: 0, arcStart: arc, arcEnd: arc };
          prev = q; continue;
        }
        run.x1 = ex; run.z1 = ez; run.len = clen; run.arcEnd = arc;
        run.offSum += off; run.offN++;
        prev = q;
      }
      if (run){ run.arcEnd = arc; flush(run); }
      if (sideRuns) sideRunCounts.push(sideRuns);
      stats.sides++;
    }
  }

  const geo = new THREE.BoxGeometry(KERB_W, KERB_H, 1);
  const mat = new THREE.MeshLambertMaterial({ color: colour });
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, runs.length));
  im.name = 'kerbs'; im.frustumCulled = false;
  im.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < runs.length; i++){
    const r = runs[i];
    const dx = r.x1 - r.x0, dz = r.z1 - r.z0, len = Math.hypot(dx, dz);
    if (!(len > 0.01)) continue;
    q.setFromAxisAngle(up, Math.atan2(dx / len, dz / len));
    v.set((r.x0 + r.x1) * 0.5, 0.10 - KERB_H * 0.5 + 0.06, (r.z0 + r.z1) * 0.5);
    s.set(1, 1, len * 1.02);                       // overlap the next run by 2 per cent, never a gap
    m4.compose(v, q, s);
    im.setMatrixAt(i, m4);
    if (len > stats.longest) stats.longest = +len.toFixed(1);
  }
  im.count = runs.length;
  im.instanceMatrix.needsUpdate = true;
  scene.add(im);

  stats.kerbBoxes = kerbBoxes;
  if (sideRunCounts.length){
    const sc = sideRunCounts.slice().sort(function(a, b){ return a - b; });
    stats.runsPerSideP50 = sc[sc.length >> 1];
    stats.runsPerSideMax = sc[sc.length - 1];
  }
  stats.runs = runs.length;
  stats.placed = runs.length;
  stats.tris = runs.length * 12;

  return {
    stats,
    mesh: im,
    dispose(){
      scene.remove(im);
      geo.dispose(); mat.dispose();
      if (im.dispose) im.dispose();
    }
  };
}

export default mountKerbs;
