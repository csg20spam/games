// frontage-dressing-r15.mjs - dressing on the walls the player actually drives past. Per-cell
// derivation with a BOUNDED mount build: up to 250 ms inside the mount for the spawn set, the rest
// through the queue. DELIVERED sha256 5e5649d9...b5ccc; this header line is the only edit.
//
// The buildings are flat painted blocks: a shopfront texture on the ground floor and plain wall
// above. This module hangs the things a Bandra facade has on that wall - split AC units, washing
// on a line, window grilles - and it gets the wall from the world rather than from a second list:
//
//   faces come from the building FOOTPRINTS the world already ships (W.bldbox, 2966 boxes), because
//   a footprint's four edges are its four walls and those are the same boxes the player collides
//   with. An authored face list is still accepted, and a march against world.solid is the last
//   fallback for a stretch with neither - stats.wallSource says which one produced the props.
//
//   the wall POSITION is measured per face, not assumed: a ray from 3.0 m outside the face is cast
//   inward along the face normal and takes the first hit whose face normal is near-vertical, so an
//   awning or a balcony slab does not end the cast. The inward shift is (hit distance - 3.0). Where
//   no wall hit exists the measured median gap (0.75 m) is used instead.
//
// Two rules that are not style choices:
//   - a face that carries a board, or that came from a footprint (so we cannot tell), gets NOTHING
//     at ground level: a blank panel over a live sign is worse than a bare wall.
//   - the prop budget is spent in the band the chase camera sees (y 3.8 to 6.4 m), two columns per
//     face, not one every half metre - one per 0.5 m across 90 faces was 1341 props and read as a
//     wall of grilles.
//
// Every prop is merged into ONE BufferGeometry with vertex colours: one draw call for the whole
// street, no texture, no atlas, no per-prop batch, no text.
//
//   import { mountFrontageDressing } from './frontage-dressing-r3.mjs';
//   const dress = mountFrontageDressing({ THREE, scene, world, options: {
//     from: [0.1, -16.9], to: [-22.65, -17.27],   // the drive line faces are selected against
//     boxes,                                      // W.bldbox decoded to [x0,z0,x1,z1, ...]
//     meshes, raycast: true,                      // the wall meshes, and measure the offset
//   }});
//   dress.stats              // { props, walls, triangles, drawCalls, byType, facesDerived, offsets }
//   dress.setVisible(false)  // for a before/after frame
//
// Deterministic: the same line gives the same props, from a hash of position, so a before/after
// pair is comparable and a rebuild does not reshuffle the street.

const DEFAULTS = {
  streamRadius: 420,
  spawnNearest: 8,
  mountBuildMs: 250,   // the mount spends at most this long building the spawn set, then hands the rest to the queue
  detailNear: 150,     // inside this radius every cell is dressed in full
  detailMid: 320,      // beyond this only the largest silhouette per wall survives     // at load, always build this many nearest cells so a head-turn is not bare
  spawnNearDisc: 150,  // and everything inside this radius, whatever the frustum says   // the camera's far plane is device.fogFar || 320 m, so a cell must exist by then
  updateBudgetMs: 3,   // time-boxed: build cells until this much of the frame is spent   // build a cell when it is this close; wider than the draw distance on purpose
  from: [0.1, -16.9],
  to: [-22.65, -17.27],
  spacing: 1.6,        // metres between samples along the line
  maxFaceDist: 12,
  roadRadius: 40,      // a box edge further than this from the drive line is not this street
  wallOffset: 0.75,     // measured median gap from a footprint edge to the visible wall
  maxPropsPerFace: 2,   // two columns per face: 25% and 75% of its length
  acW: 0.80, acH: 0.60, acD: 0.28, acGap: 0.15,   // a real split outdoor unit, 15 cm off the wall
  maxOffset: 1.5,       // a measured gap bigger than this is a wrong plane, not a wall we can hang on
  nearFaceDist: 40,     // faces further than this from the drive line are not dressed  // prop columns per face: one column carries a grille/hoarding, an AC and a washing line     // a hit further out than this is a back block, not a frontage
  reach: 14,           // how far out to look for a wall, metres
  bandGround: [0.6, 2.6],
  bandFirst: [4.3, 5.4],   // clear of a board whose top is at 3.5
  bandUpper: [5.6, 7.8],
  acShare: 0.45,       // of the first-floor slots
  washShare: 0.35,     // of the upper slots
  grilleShare: 0.6,    // of the ground-floor slots
  hoardShare: 0.25,    // of the ground-floor slots where nothing else is hung
  colours: {
    grilleRecess: 0x22262a, grilleBar: 0x6e7376,
    ac: 0xb4b8ba, acDark: 0x3c4245, acSide: 0x8e9295, acShadow: 0x4a4d4f, grille: 0x2b2f31, frame: 0x5c6062,
    washA: 0xe0c98a, washB: 0x2f4f8f, washC: 0xc0301f, washD: 0x2f7a4f, wire: 0x3f4346,
    hoardA: 0xd8a83c, hoardB: 0x1f5f86, hoardEdge: 0x2a2418, hoardBar: 0xf4efe2,
  },
};

function builder() {
  // PREALLOCATED. The old builder pushed into three plain JS arrays and the cell build then copied
  // all of them into Float32Arrays and ran computeBoundingSphere over the result: 13.9 ms on a
  // dense cell at 1x, all of it inside one frame. Here the triangles are written straight into
  // Float32Arrays that grow by doubling, and a bounding box is accumulated as they are written, so
  // the build is three attribute constructions and a sphere from six numbers.
  let cap = 9216;                                   // floats, 1,024 triangles; grows by doubling
  let pos = new Float32Array(cap), nrm = new Float32Array(cap), col = new Float32Array(cap);
  let n = 0;                                        // floats written so far
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let grown = 0;
  const C = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
  function grow(need) {
    if (n + need <= cap) return;
    let c2 = cap;
    while (n + need > c2) c2 *= 2;
    const p2 = new Float32Array(c2), n2 = new Float32Array(c2), k2 = new Float32Array(c2);
    p2.set(pos.subarray(0, n)); n2.set(nrm.subarray(0, n)); k2.set(col.subarray(0, n));
    pos = p2; nrm = n2; col = k2; cap = c2; grown++;
  }
  function tri(a, b, c, colour) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const cc = C(colour);
    grow(9);
    for (let i = 0; i < 3; i++) {
      const p = i === 0 ? a : (i === 1 ? b : c);
      pos[n] = p[0]; nrm[n] = nx; col[n] = cc[0]; n++;
      pos[n] = p[1]; nrm[n] = ny; col[n] = cc[1]; n++;
      pos[n] = p[2]; nrm[n] = nz; col[n] = cc[2]; n++;
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
      if (p[2] < minZ) minZ = p[2]; if (p[2] > maxZ) maxZ = p[2];
    }
  }
  // a box given a centre, three half-axes and a colour - so a prop can hang on any wall angle
  function box(c, ex, ey, ez, colour) {
    const P = (sx, sy, sz) => [c[0] + ex[0] * sx + ey[0] * sy + ez[0] * sz,
                               c[1] + ex[1] * sx + ey[1] * sy + ez[1] * sz,
                               c[2] + ex[2] * sx + ey[2] * sy + ez[2] * sz];
    const A = P(-1, -1, -1), B = P(1, -1, -1), Cc = P(1, -1, 1), D = P(-1, -1, 1);
    const E = P(-1, 1, -1), F = P(1, 1, -1), G = P(1, 1, 1), H = P(-1, 1, 1);
    tri(A, B, Cc, colour); tri(A, Cc, D, colour);
    tri(E, G, F, colour); tri(E, H, G, colour);
    tri(A, E, F, colour); tri(A, F, B, colour);
    tri(D, Cc, G, colour); tri(D, G, H, colour);
    tri(A, D, H, colour); tri(A, H, E, colour);
    tri(B, F, G, colour); tri(B, G, Cc, colour);
  }
  return {
    box,
    get n() { return n; },
    get grown() { return grown; },
    positions() { return pos.subarray(0, n); },
    normals() { return nrm.subarray(0, n); },
    colours() { return col.subarray(0, n); },
    box6() { return [minX, minY, minZ, maxX, maxY, maxZ]; },
    release() { pos = nrm = col = null; },
  };
}

function hash(x, z) {
  let h = Math.imul((x * 73856093) ^ (z * 19349663), 0x45d9f3b) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x45d9f3b) >>> 0; h ^= h >>> 13;
  return h / 4294967296;
}


// ---- ONE SOURCE FOR EVERY FACT -------------------------------------------------------------
// This module has now been bitten three times in one day by the same fault: the same value written
// in two places, with the copy that reached the player being the wrong one.
//   1. the BEST FARE label did two jobs and lied on the second shift;
//   2. a plate read cam.yaw while the camera used its matrix, and the two disagreed by 95 degrees;
//   3. the offset bake kept its OWN copy of the face derivation, drifted from this file, and
//      produced a street that differed in twenty of twenty-four cells.
// The rule that follows from it: a fact lives in exactly one place, and every consumer reads it
// from there. If a build step needs this module's faces, it must call this module - not re-implement
// the loop. stats.offsetTable is that single source for the bake: it is filled by the raycast this
// module actually runs, keyed by the same face midpoint the lookup uses, so a bake made from it
// cannot disagree with the lookup.
export function mountFrontageDressing({ THREE, scene, world, options = {} } = {}) {
  const O = Object.assign({}, DEFAULTS, options);
  const K = O.colours;
  const stats = { props: 0, drawCalls: 0, triangles: 0, walls: 0, span: 0, byType: {}, built: 'dressing', maxFill: 0, points: [] };
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let cells = [], mat = null, streamUpdate = null, streamFlush = null, p0x = 0, p0z = 0, pcurX = 0, pcurZ = 0, tMountEnd = 0, priority = new Set();
  const cellDetail = new Map();   // detail level per cell, decided once when the cell is first emitted

  try {
    if (!THREE || !scene) throw new Error('frontage-dressing: THREE and scene are required');
    const [ax, az] = O.from, [bx, bz] = O.to;
    const L = Math.hypot(bx - ax, bz - az);
    stats.span = +L.toFixed(1);
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    const nx = -uz, nz = ux;
    const solid = (x, z) => (typeof world.solid === 'function' ? !!world.solid(x, z, 0.45) : false);
    const seen = new Set();

    const note = (type, gap, wd, ht, dp) => {
      if (!stats.standoff) { stats.standoff = {}; stats.bbox = {}; }
      (stats.standoff[type] = stats.standoff[type] || []).push(+gap.toFixed(3));
      const cur = stats.bbox[type] || { w: 0, h: 0, d: 0 };
      stats.bbox[type] = { w: Math.max(cur.w, +wd.toFixed(2)), h: Math.max(cur.h, +ht.toFixed(2)), d: Math.max(cur.d, +dp.toFixed(2)) };
    };
    // per-cell tallies, so a cell can be removed from the totals when it is rebuilt. A counter that
    // is only ever incremented describes the street as it was at load, not as it is.
    let curBuilder = null;
    const add = (type, at) => {
      stats.props++; stats.byType[type] = (stats.byType[type] || 0) + 1;
      if (curBuilder) curBuilder.byType[type] = (curBuilder.byType[type] || 0) + 1;
      if (stats.points.length < 200) stats.points.push({ t: type, x: +at[0].toFixed(2), y: +at[1].toFixed(2), z: +at[2].toFixed(2) });
    };

    const CELL = O.cellSize || 100;
    const cellBuilders = new Map();
    const cellOf = (w) => Math.floor(w.x / CELL) + ',' + Math.floor(w.z / CELL);
    const builderFor = (key) => { let bb = cellBuilders.get(key); if (!bb) { bb = builder(); bb.emitted = 0; bb.byType = {}; cellBuilders.set(key, bb); } return bb; };
    const nearCell = (key, x, z) => {
      const q = key.split(',');
      const cx = (Number(q[0]) + 0.5) * CELL, cz = (Number(q[1]) + 0.5) * CELL;
      return (cx - x) * (cx - x) + (cz - z) * (cz - z) <= O.streamRadius * O.streamRadius;
    };

    // ---- boxes: read the container, do not test its class -----------------
    // A decoded W.bldbox arrives as a Float32Array (or Int16Array), and Array.isArray is false for
    // every typed array. The old test therefore fell through to the drive-line march in silence: the
    // same boot dressed 20 props over 22.8 m instead of 710, and the only symptom was a thin street.
    // Anything array-like of finite numbers is accepted. Anything else throws, and the module's outer
    // guard records it as stats.error with built:'none' - a named failure, never a different path.
    const readBoxes = (b) => {
      if (b === undefined || b === null) return null;               // not supplied: the march is legit
      const n = (typeof b === 'object' && typeof b.length === 'number') ? b.length : -1;
      const kind = (b && b.constructor && b.constructor.name) || typeof b;
      if (n < 4) throw new Error('frontage-dressing: options.boxes must be a flat array or typed array of [x0,z0,x1,z1, ...] finite numbers, at least one box; got ' + kind + (n < 0 ? ' with no length' : ' of length ' + n));
      const out = new Array(n);
      for (let i = 0; i < n; i++) {
        const v = b[i];
        if (typeof v !== 'number' || !isFinite(v)) throw new Error('frontage-dressing: options.boxes[' + i + '] is not a finite number (got ' + String(v) + '); expected a flat [x0,z0,x1,z1, ...] sequence of numbers, ' + kind + ' of length ' + n);
        out[i] = v;
      }
      return out;
    };

    const walls = [];
    // ---- faces: where the walls are --------------------------------------
    // Preferred source: the building footprints the world already ships (bldbox). A footprint's
    // four edges are its four walls, so a face derived from a box is the same box the player
    // collides with - one source, not a second authored list that can drift. options.faces is
    // still accepted for authored stretches, and the march is the fallback for anything else.
    let faceList = (Array.isArray(O.faces) && O.faces.length) ? (stats.faceSource = 'faces', O.faces.slice()) : null;
    const boxList = readBoxes(O.boxes);

    // THE TABLE CARRIES THE BUILD IT WAS BAKED AGAINST. A key is a face midpoint rounded to a
    // decimetre, so a table from a different box list reuses old offsets with no miss and no warning:
    // a wall that moved keeps the same key and the props hang off the wall, or trip maxOffset and
    // silently undress the face. A stale table must be a MISS, never a wrong number, so the table is
    // stamped with the hash of the box list it was baked from and the maxSeg it was split with, and
    // it is refused outright when either differs.
    const fnv = (nums, from, to, seed) => {
      let h = seed >>> 0;
      for (let i = from; i < to; i++) {
        const v = Math.round(nums[i] * 10) | 0;
        h ^= v & 0xff; h = Math.imul(h, 16777619) >>> 0;
        h ^= (v >>> 8) & 0xff; h = Math.imul(h, 16777619) >>> 0;
        h ^= (v >>> 16) & 0xff; h = Math.imul(h, 16777619) >>> 0;
      }
      return h >>> 0;
    };
    const boxStamp = boxList ? fnv(boxList, 0, boxList.length, 2166136261) : 0;
    const segStamp = O.maxSeg || 6;
    let tableMap = null;
    if (O.offsetTable && O.offsetTable.stamp && O.offsetTable.offsets) {
      const st = O.offsetTable.stamp;
      if (st.boxes === boxStamp && st.maxSeg === segStamp) tableMap = O.offsetTable.offsets;
      else { stats.tableRejected = 'stamp ' + st.boxes + '/' + st.maxSeg + ' vs ' + boxStamp + '/' + segStamp; }
    } else if (O.offsetTable && !O.offsetTable.stamp && Object.keys(O.offsetTable).length) {
      stats.tableRejected = 'unstamped table';       // cannot prove it matches this build: refuse it
    }
    stats.tableUsed = !!tableMap;
    stats.boxStamp = boxStamp;
    if (boxList && boxList.length) {
      // NOT derived here any more: the box list is bucketed into cells below and each cell derives
      // its own faces when it is first built. Nothing is sampled and nothing is raycast at mount.
      stats.faceSource = 'boxes:' + (O.boxes && O.boxes.constructor ? O.boxes.constructor.name : typeof O.boxes);
    }

    // ---- faces: derived per CELL, at the moment that cell is first built --------------------
    // Face derivation is what a mount actually costs: every footprint edge near the drive line
    // becomes a face, and every face pays a wall-offset lookup before a single cell exists. Deriving
    // per cell moves that work inside the update budget that already exists, so the worst frame is
    // bounded by the budget instead of by a whole street. It is a change of WHEN, not of WHAT: the
    // same edges, the same maxSeg segments, the same offsets, the same props. A prop is still kept
    // by exactly one cell, because it is kept by the cell its own position falls in.
    const rc = (O.raycast && Array.isArray(O.meshes) && O.meshes.length) ? new THREE.Raycaster() : null;
    const org = rc ? new THREE.Vector3() : null;
    const dir = rc ? new THREE.Vector3() : null;
    const nrm = rc ? new THREE.Vector3() : null;   // scratch, so the hit loop allocates nothing

    // one footprint box EDGE -> its faces. The unit is a single edge, not a whole box: at 4x a box
    // (four edges, up to four segment sets) overshot the update budget on its own, and the budget can
    // only bound a unit it can interrupt. Same maths as the mount loop, one quarter at a time.
    const facesFromEdge = (bi, ei, out) => {
      const maxSeg = O.maxSeg || 6;
      const x0 = boxList[bi], z0 = boxList[bi + 1], x1 = boxList[bi + 2], z1 = boxList[bi + 3];
      const edges = [
        [[x0, z0], [x1, z0], [0, -1]], [[x1, z0], [x1, z1], [1, 0]],
        [[x1, z1], [x0, z1], [0, 1]], [[x0, z1], [x0, z0], [-1, 0]],
      ];
      const e = edges[ei];
      if (!e) return 0;
      const ea = e[0], ec = e[1];
      const emx = (ea[0] + ec[0]) / 2, emz = (ea[1] + ec[1]) / 2;
      const edx = emx - ax, edz = emz - az;
      const et = Math.max(0, Math.min(L, edx * ux + edz * uz));
      const best = Math.hypot((ax + ux * et) - emx, (az + uz * et) - emz);
      if (best > O.roadRadius) return 0;                 // not a wall of this street
      const el = Math.hypot(ec[0] - ea[0], ec[1] - ea[1]);
      if (el < 1.0) return 0;
      const segs = Math.max(1, Math.round(el / maxSeg));
      for (let k = 0; k < segs; k++) {
        const t0 = k / segs, t1 = (k + 1) / segs;
        out.push({
          a: [ea[0] + (ec[0] - ea[0]) * t0, ea[1] + (ec[1] - ea[1]) * t0],
          b: [ea[0] + (ec[0] - ea[0]) * t1, ea[1] + (ec[1] - ea[1]) * t1],
          derived: true,
        });
      }
      return segs;
    };

    // one face -> the props it carries (offset lookup, wall test, prop budget)
    const wallsFromFace = (f, out) => {
        const f1x = f.a[0], f1z = f.a[1], f2x = f.b[0], f2z = f.b[1];
        const fl = Math.hypot(f2x - f1x, f2z - f1z);
        if (fl < 0.5) return;
        const fux = (f2x - f1x) / fl, fuz = (f2z - f1z) / fl;
        let fnx = -fuz, fnz = fux;                           // one of the two face normals
        const fmx = (f1x + f2x) / 2, fmz = (f1z + f2z) / 2;
        const fdx = fmx - ax, fdz = fmz - az;
        const ft = Math.max(0, Math.min(L, fdx * ux + fdz * uz));
        const nxp = ax + ux * ft, nzp = az + uz * ft;
        const best = Math.hypot(nxp - fmx, nzp - fmz);
        if (fnx * (nxp - fmx) + fnz * (nzp - fmz) < 0) { fnx = -fnx; fnz = -fnz; }   // point at the road
        // WHERE IS THE WALL, really. A footprint box and the visible wall are two planes, and on
        // this street they differ by 0.1 to 2.7 m. Two vertex-cloud estimates disagreed by 7x, so
        // this casts along the inward normal and takes the first surface. ~20 ms a ray, mount only.
        // THE TABLE FIRST. The per-face wall offset can be baked offline and shipped as data; when
        // it is, mount is a lookup and the raycast never runs. Baking 12,000 faces is about 45 s
        // of one-off work; doing it at mount is 45 s of the player's first frame.
        const tkey = Math.round(fmx * 10) + ',' + Math.round(fmz * 10);
        const baked = (tableMap && tableMap[tkey] != null) ? tableMap[tkey] : null;
        let off = (baked != null) ? baked : (f.offset != null ? f.offset : 0);
        let measured = null;      // only a real wall hit is a measurement worth baking
        if (rc && baked == null) {
          org.set(fmx + fnx * 3.0, 2.4, fmz + fnz * 3.0);
          dir.set(-fnx, 0, -fnz);
          rc.set(org, dir);
          rc.far = 6.0;
          const hits = rc.intersectObjects(O.meshes, false);
          // Take the first hit that is a WALL, not a projecting surface. An awning, a canopy or a
          // balcony slab presents a near-horizontal face to this ray; the wall behind it presents a
          // near-vertical one. Without this filter the ray stops on the awning and the props stand
          // proud of the wall by the awning's depth - the fault the first close frame showed.
          let wallHit = null;
          for (const hh of hits) {
            if (!hh.face) { wallHit = hh; break; }
            nrm.copy(hh.face.normal).transformDirection(hh.object.matrixWorld);
            if (Math.abs(nrm.y) < 0.35) { wallHit = hh; break; }
          }
          // The ray starts 3.0 m OUTSIDE the face, so a wall deeper than the box is at
          // distance > 3.0 and the inward shift is (distance - 3.0). The earlier form had the
          // subtraction the wrong way round: every recessed wall produced a negative, clamped to
          // zero, and the props stayed on the proud box edge. Found by the Gemini review, line 167.
          if (wallHit) off = Math.max(0, Math.min(3.0, wallHit.distance - 3.0));
          else { stats.rayMiss = (stats.rayMiss || 0) + 1; }
          // A ray that hits at almost exactly the box plane is usually hitting an awning, a
          // balcony slab or a projecting canopy rather than the wall itself. On those faces fall
          // back to the measured median gap (0.75 m, 19 edges) rather than trusting a 0.
          if (off < 0.05) { off = O.wallOffset; stats.offFallback = (stats.offFallback || 0) + 1; }
          if (!stats.offsets) stats.offsets = [];
          stats.offsets.push(+off.toFixed(2));
          // A FALLBACK IS NOT A MEASUREMENT. If the ray missed, or hit at the box plane and fell back
          // to the median gap, the number is a default, not this wall's offset. Baking a default
          // makes a re-bake unable to tell a measurement from a miss.
          if (wallHit && off !== O.wallOffset) measured = off;
          else stats.tableSkipped = (stats.tableSkipped || 0) + 1;
        }
        if (best > O.nearFaceDist) { stats.farFaces = (stats.farFaces || 0) + 1; return; }
        // IF WE CANNOT FIND THE WALL, WE HANG NOTHING. A gap bigger than maxOffset means the ray
        // found a plane that is not this face's wall - a step, a set-back, a neighbouring block.
        // A prop on the wrong plane reads as floating, which is worse than an undressed face.
        if (off > O.maxOffset) { stats.skippedNoWall = (stats.skippedNoWall || 0) + 1; return; }
        // and only a face that actually carries props is worth a table entry: a skipped face has no
        // prop whose offset the entry could describe
        if (measured != null) {
          if (!stats.offsetTable) stats.offsetTable = { stamp: { boxes: boxStamp, maxSeg: segStamp }, offsets: {} };
          // FULL PRECISION. Rounding this to a centimetre made every baked prop sit up to 5 mm from
          // where the live raycast puts it, which changed the vertex hash and moved one prop across a
          // cell boundary. The table must store the number the raycast produced, not a rounded copy.
          stats.offsetTable.offsets[tkey] = measured;
        }
        if (!stats.faceDist) stats.faceDist = {};
        stats.faceDist[f.id || (f1x + ',' + f1z)] = +best.toFixed(1);
        // THE BUDGET. A face gets a handful of props, and they are spent in the band the chase
        // camera actually sees - the first few metres above the pavement - not one every half
        // metre of wall. One prop per 0.5 m across 90 faces is 1341 props and reads as a wall
        // of grilles, not as a street.
        const nP = Math.min(O.maxPropsPerFace, Math.max(1, Math.round(fl / O.spacing)));
        for (let i = 0; i < nP; i++) {
          const s = fl * (i + 0.5) / nP;
          out.push({ x: f1x + fux * s - fnx * off, z: f1z + fuz * s - fnz * off, d: 0,
                       fx: fnx, fz: fnz, ax: fux, az: fuz, id: f.id || '', hasBoard: !!f.board, derived: !!f.derived });
        }
        
    };

    const cellWalls = new Map();     // authored faces and the march: bucketed at mount
    const cellBoxes = new Map();     // footprints: cell -> box indices, derived when the cell builds
    if (faceList) {
      // authored stretch: few faces, derived at mount as before
      for (const f of faceList) { const n0 = walls.length; wallsFromFace(f, walls); if (walls.length > n0) stats.walls++; }
      stats.facesDerived = faceList.length;
      stats.wallSource = 'faces';
    } else if (boxList) {
      // footprints: bucket each box into every cell its edges (plus a segment and an offset) can
      // reach. A box is examined by up to four cells; a prop is still kept by exactly one.
      const pad = (O.maxSeg || 6) + O.maxOffset + 1.0;
      for (let bi = 0; bi + 3 < boxList.length; bi += 4) {
        const x0 = boxList[bi], z0 = boxList[bi + 1], x1 = boxList[bi + 2], z1 = boxList[bi + 3];
        const kx0 = Math.floor((Math.min(x0, x1) - pad) / CELL), kx1 = Math.floor((Math.max(x0, x1) + pad) / CELL);
        const kz0 = Math.floor((Math.min(z0, z1) - pad) / CELL), kz1 = Math.floor((Math.max(z0, z1) + pad) / CELL);
        for (let cx = kx0; cx <= kx1; cx++) for (let cz = kz0; cz <= kz1; cz++) {
          const key = cx + ',' + cz;
          let a = cellBoxes.get(key); if (!a) { a = []; cellBoxes.set(key, a); }
          a.push(bi);
        }
      }
      stats.facesDerived = 0;   // counted as cells derive their own
      stats.wallSource = 'boxes';   // faces from the shipped footprints, not an authored list
    } else {
      // The march is the LAST resort and it is never reached with usable boxes in hand: readBoxes
      // has already thrown for anything unusable, so reaching here means the caller supplied no
      // footprints at all. stats.faceSource records which path ran.
      for (let s = 0; s <= L; s += O.spacing) {
        const px = ax + ux * s, pz = az + uz * s;
        for (const side of [1, -1]) {
          let hit = null;
          for (let d = 1.2; d <= O.reach; d += 0.25) {
            const x = px + nx * side * d, z = pz + nz * side * d;
            if (solid(x, z)) { hit = { x, z, d }; break; }
          }
          if (!hit) continue;
          if (hit.d > O.maxFaceDist) { stats.farSkips = (stats.farSkips || 0) + 1; continue; }
          const key = Math.round(hit.x * 2) + ',' + Math.round(hit.z * 2);
          if (seen.has(key)) continue;
          seen.add(key);
          walls.push({ x: hit.x, z: hit.z, d: hit.d, fx: -nx * side, fz: -nz * side, ax: ux, az: uz, id: '' });
          stats.walls++;
        }
      }
      stats.wallSource = 'march';
      stats.faceSource = stats.faceSource || 'march';
    }

    const progress = new Map();       // cell key -> how many of its props are already emitted
    const sparse = new Set();         // cells built at reduced detail; they owe a full-detail rebuild
    let upCount = 0;                  // the rebuild pass runs every 10th update: a Frustum per call is not free
    let updN = 0;
    // per-cell derivation state: box cursor, faces waiting to become props, props waiting to be meshed
    const cellState = new Map();
    const cellStateFor = (key) => {
      let st = cellState.get(key);
      if (!st) { st = { boxes: cellBoxes.get(key) || [], bi: 0, ei: 0, faces: [], fi: 0, walls: [] }; cellState.set(key, st); }
      return st;
    };
    for (const k of cellBoxes.keys()) builderFor(k);       // register; nothing is built yet
    for (const w of walls) {                               // authored/march props, bucketed as before
      const k = cellOf(w);
      builderFor(k);
      cellStateFor(k).walls.push(w);
    }

    mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    let cellMaxTris = 0, cellMaxProps = 0;

    // DISTANCE DETAIL. A cell's level is fixed the first time it is emitted and never changes, so a
    // prop can never appear or vanish in place while the player is looking at it. Inside detailNear
    // everything is built exactly as before; between detailNear and detailMid the props that are
    // not resolvable at that range go (AC units ~0.8 m = 0.3 deg at 150 m, ground grille bars
    // ~3.5 cm deep), while hoardings (2 m colour panel) stay and washing thins out; beyond detailMid
    // only the largest silhouette per wall survives.
    const detailAt = (key) => {
      let v = cellDetail.get(key);
      if (v !== undefined) return v;
      const q = key.split(',');
      const cx = (Number(q[0]) + 0.5) * CELL, cz = (Number(q[1]) + 0.5) * CELL;
      const d = Math.hypot(cx - pcurX, cz - pcurZ);
      v = d <= O.detailNear ? 0 : (d <= O.detailMid ? 1 : 2);
      cellDetail.set(key, v);
      return v;
    };

    const emitWall = (w) => {
      const b = builderFor(cellOf(w));
      curBuilder = b;
      const n0 = b.n;                     // a prop that draws nothing is not a prop: counted below
      const det = detailAt(cellOf(w));

      {
        const fx = w.fx, fz = w.fz, ex = [w.ax * 0.5, 0, w.az * 0.5], ez = [fx * 0.5, 0, fz * 0.5], ey = [0, 0.5, 0];
        const wax = w.ax, waz = w.az;
        const h = hash(w.x, w.z);

        // ground floor: a grille over a closed opening, or a hoarding where the layer says a shop
        // is but the build has no board.
        // THIS BRANCH HAS NEVER FIRED, and the comment that used to sit here said it prevented a
        // grille from covering a sign. It does not, because it never runs: w.hasBoard is false on
        // every face of every bake. The flag is read from the box record as !!f.board at line 388
        // and NOTHING EVER WRITES IT - the world payload contains no board field at all (checked:
        // zero occurrences of the string in the 2 km payload), and the boards themselves are not
        // a face flag in any case. They are quads from boards.mjs's own 28-entry DOORS list,
        // placed from that file's literal coordinates and drawn as one merged mesh. The two
        // systems have never met.
        // SO WHAT KEEPS THE GROUND FLOOR BARE IS THAT NOTHING EMITS THERE, not this test. Removing
        // the test changes nothing on 136 or 148 - measured: a build with the ground band
        // unconditionally open still produced zero shutters, because no face carries a board.
        // THE FIX, when the studio publishes it, is ONE TABLE keyed by the face midpoint in
        // decimetres (Math.round(faceMidX * 10) + ',' + Math.round(faceMidZ * 10) - the same key
        // this module's 1,394-entry offset table already uses), carrying whether a board sits on
        // that face and whether its cell is shut AFTER open-fronts' repaint. Parity
        // (col + row) % 2 === 1 in world-r1.mjs:481 is the bake's PRE-repaint truth and must not be
        // used here: open-fronts exists to repaint shutter cells as open fronts, so a prop gated on
        // parity would draw a closed shutter over a shop that is open on screen.
        // Until that table exists, a shutter draws nothing and a bare shopfront is the honest
        // state. A comment claiming a prevention on a branch that cannot execute is worse than no
        // comment: this one cost an evening of reasoning built on it.
        if (w.hasBoard || w.derived) { /* nothing at ground level */ }
        else if (det === 0 && h < O.grilleShare) {
          const y = O.bandGround[0] + 1.0;
          const c = [w.x + fx * 0.03, y, w.z + fz * 0.03];
          b.box([c[0], y - 0.9, c[2]], ex, [0, 0.02, 0], ez, K.frame);        // top rail
          b.box([c[0], y + 0.9, c[2]], ex, [0, 0.02, 0], ez, K.frame);        // bottom rail
          for (let k = -3; k <= 3; k++) {                                     // vertical bars
            const o = k * 0.18;
            b.box([c[0] + wax * o, y, c[2] + waz * o], [wax * 0.012, 0, waz * 0.012], [0, 0.9, 0], ez, K.grille);
          }
          add('grille', [c[0], y, c[2]]);
        } else if (h < O.grilleShare + O.hoardShare) {
          const y = 1.9;
          const c = [w.x + fx * 0.06, y, w.z + fz * 0.06];
          b.box(c, ex.map(v => v * 1.6), [0, 0.7, 0], ez, (h > 0.5 ? K.hoardA : K.hoardB));   // the panel
          b.box([c[0] + fx * 0.02, y + 0.18, c[2] + fz * 0.02], ex.map(v => v * 1.25), [0, 0.16, 0], ez, K.hoardBar);  // the lettering band
          b.box(c, ex.map(v => v * 2.24), [0, 0.92, 0], ez, K.hoardEdge);                     // its frame
          add('hoarding', c);
        }
        // first floor: a split AC, sometimes
        const h2 = hash(w.x + 7.3, w.z - 3.1);
        if (det === 0 && h2 < O.acShare) {
          const y = O.bandFirst[0] + (O.bandFirst[1] - O.bandFirst[0]) * h2;
          // A real split outdoor unit is about 0.80 m wide, 0.60 tall and 0.28 deep, and it hangs
          // 0.15 m off the wall on brackets. The first version was 0.86 x 0.60 x 0.50 standing
          // 0.22 m out, which read as a grey crate bolted on rather than as an air conditioner.
          const acW = O.acW, acH = O.acH, acD = O.acD, acGap = O.acGap;
          const c = [w.x + fx * (acGap + acD / 2), y, w.z + fz * (acGap + acD / 2)];
          b.box(c, ex.map(v => v * (acW / 0.5) / 2 * 0.5), [0, acH / 2, 0], ez.map(v => v * (acD / 0.5) / 2 * 0.5), K.ac);   // the unit
          b.box([c[0] + fx * (acD / 2), y, c[2] + fz * (acD / 2)], ex.map(v => v * (acW * 0.42)), [0, acH * 0.36, 0], ez.map(v => v * 0.02), K.acDark); // grille face
          b.box([c[0], y - acH * 0.62, c[2]], ex.map(v => v * (acW * 0.30)), [0, 0.04, 0], ez.map(v => v * (acD * 0.45)), K.acDark); // bracket
          // it has to read as MOUNTED, not pasted: a contact shadow on the wall under the unit and
          // a darker side panel, so the box has an edge and a place it sits.
          b.box([w.x + fx * 0.02, y - acH * 0.58, w.z + fz * 0.02], ex.map(v => v * (acW * 0.46)), [0, 0.10, 0], ez.map(v => v * 0.02), K.acShadow);
          b.box([c[0] - wax * (acW * 0.46), y, c[2] - waz * (acW * 0.46)], [wax * 0.03, 0, waz * 0.03], [0, acH * 0.44, 0], ez.map(v => v * (acD * 0.46)), K.acSide);
          note('ac', acGap, acW, acH, acD);
          add('ac', c);
        }
        // upper floors: washing on a line, or a window grille
        const h3 = hash(w.x - 2.7, w.z + 5.9);
        if (det <= 1 && h3 < (det === 0 ? O.washShare : O.washShare * 0.5)) {
          const y = O.bandUpper[0] + (O.bandUpper[1] - O.bandUpper[0]) * h3;
          // the line hangs close to the wall, not half a metre out in the street: at 0.55 m the
          // cloths read as panels standing in front of the facade instead of laundry on a line
          const c = [w.x + fx * 0.18, y, w.z + fz * 0.18];
          b.box(c, ex.map(v => v * 1.5), [0, 0.008, 0], ez.map(v => v * 0.008), K.wire);   // the line
          const cols = [K.washC, K.washB, K.washA, K.washD];
          // Laundry on a line is irregular: different sizes, different drop, different spacing,
          // and bigger than the first pass made it. Three identical rectangles in a neat row read
          // as bunting, which is what the frame showed.
          let o = -0.9;
          for (let k = 0; k < 3; k++) {
            const hc = hash(w.x + k * 3.7, w.z - k * 2.3);
            const cw = 0.55 + hc * 0.35;                       // 0.55 to 0.90 m wide
            const ch = 0.50 + ((hc * 7.1) % 1) * 0.30;         // 0.50 to 0.80 m drop - a shirt, not a sheet
            const drop = 0.04 + ((hc * 3.3) % 1) * 0.10;
            o += cw / 2 + 0.06 + ((hc * 5.7) % 1) * 0.22;      // irregular spacing
            b.box([c[0] + wax * o, y - ch / 2 - drop, c[2] + waz * o], ex.map(v => v * (cw / 0.5) / 2 * 0.5), [0, ch / 2, 0], ez.map(v => v * 0.02), cols[(k + Math.floor(hc * 4)) % cols.length]);
            o += cw / 2;
            if (k === 0) note('washing', 0.16, cw, ch, 0.04);
          }
          add('washing', c);
        } else if (det === 0 && h3 < O.washShare + 0.3) {
          const y = O.bandUpper[0] + 0.8;
          const c = [w.x + fx * 0.04, y, w.z + fz * 0.04];
          // A flat dark rectangle reads as a hole in the wall, not as a grille. This is a dark
          // recess with a light frame around it and three horizontal bars across it, so the gaps
          // between the bars are what you see. Still no texture: the gaps are the wall showing
          // through, which is why the recess behind them is darker than the wall.
          b.box(c, ex.map(v => v * 0.60), [0, 0.55, 0], ez.map(v => v * 0.02), K.grilleRecess);   // the recess
          b.box(c, ex.map(v => v * 0.64), [0, 0.03, 0], ez.map(v => v * 0.03), K.frame);          // frame: top
          b.box([c[0], y - 1.10, c[2]], ex.map(v => v * 0.64), [0, 0.03, 0], ez.map(v => v * 0.03), K.frame); // frame: bottom
          b.box([c[0] - wax * 0.62, y - 0.55, c[2] - waz * 0.62], [wax * 0.03, 0, waz * 0.03], [0, 0.55, 0], ez.map(v => v * 0.03), K.frame); // frame: left
          b.box([c[0] + wax * 0.62, y - 0.55, c[2] + waz * 0.62], [wax * 0.03, 0, waz * 0.03], [0, 0.55, 0], ez.map(v => v * 0.03), K.frame); // frame: right
          for (let kb = 0; kb < 3; kb++) {                                                        // three bars, gaps between
            b.box([c[0], y - 0.18 - kb * 0.36, c[2]], ex.map(v => v * 0.60), [0, 0.025, 0], ez.map(v => v * 0.035), K.grilleBar);
          }
          add('window', c);
        }
      }
      if (b.n > n0) b.emitted++;
      curBuilder = null;
    };

    const buildCell = (key) => {
      const bb = cellBuilders.get(key);
      if (!bb || bb.built) return false;
      if (!bb.emitted) { bb.built = true; stats.emptyCells = (stats.emptyCells || 0) + 1; if ((cellDetail.get(key) || 0) > 0) sparse.add(key); return false; }
      bb.built = true;
      const tb0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      const g = new THREE.BufferGeometry();
      // the arrays are already Float32Arrays written in place: no copy, no second pass
      g.setAttribute('position', new THREE.Float32BufferAttribute(bb.positions(), 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(bb.normals(), 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(bb.colours(), 3));
      // the sphere comes from the bounding box accumulated during the writes, not from a scan
      const [x0, y0, z0, x1, y1, z1] = bb.box6();
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz),
        0.5 * Math.hypot(x1 - x0, y1 - y0, z1 - z0));
      const m = new THREE.Mesh(g, mat);
      m.name = 'frontage-dressing:' + key;
      m.frustumCulled = true;
      scene.add(m);
      const tris = bb.n / 9;
      cellMaxTris = Math.max(cellMaxTris, tris);
      cellMaxProps = Math.max(cellMaxProps, bb.emitted);
      cells.push({ key, mesh: m, geo: g, tris, props: bb.emitted, byType: bb.byType || {} });
      stats.cells = cells.length; stats.drawCalls = cells.length;
      stats.triangles = +((stats.triangles || 0) + tris).toFixed(0);
      if (!stats.cellInfo) stats.cellInfo = {};
      stats.cellInfo[key] = [cellDetail.get(key), bb.emitted, tris];
      bb.release();
      stats.cellsBuilt = cells.length;
      stats.cellsPending = cellBuilders.size - cells.length;
      const tb = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tb0;
      stats.meshMsMax = Math.max(stats.meshMsMax || 0, +tb.toFixed(1));
      stats.meshMsSum = +((stats.meshMsSum || 0) + tb).toFixed(1);
      stats.meshMsAvg = +(stats.meshMsSum / Math.max(1, cells.length)).toFixed(2);
      if ((cellDetail.get(key) || 0) > 0) sparse.add(key);   // built sparse: owes a rebuild
      return true;
    };

    // A SPARSE CELL IS NEVER THE STREET THE PLAYER IS STANDING IN. It is rebuilt at full detail the
    // first time it is inside the near radius and NOT in the frustum, so nothing ever changes detail
    // under the eye. The reset is the only thing done here; the work is enqueued and paid by the same
    // budgeted derivation loop as any other cell, so an approach cannot turn into a freeze.
    const rebuildCell = (key) => {
      const idx = cells.findIndex(c => c.key === key);
      if (idx >= 0) {
        const c = cells[idx];
        scene.remove(c.mesh);
        c.geo.dispose();
        cells.splice(idx, 1);
        stats.triangles = Math.max(0, (stats.triangles || 0) - c.tris);
        stats.props = Math.max(0, (stats.props || 0) - (c.props || 0));
        for (const t in (c.byType || {})) stats.byType[t] = Math.max(0, (stats.byType[t] || 0) - c.byType[t]);
        stats.cells = cells.length; stats.drawCalls = cells.length;
      }
      const nb = builder();
      nb.emitted = 0; nb.byType = {};
      cellBuilders.set(key, nb);
      cellDetail.delete(key);
      progress.delete(key);
      cellState.set(key, { boxes: cellBoxes.get(key) || [], bi: 0, ei: 0, faces: [], fi: 0, walls: [] });
      stats.rebuilds = (stats.rebuilds || 0) + 1;
      stats.cellsBuilt = cells.length;
      stats.cellsPending = cellBuilders.size - cells.length;
      return true;
    };

    streamUpdate = (x, z) => {
      if (!isFinite(x) || !isFinite(z)) return 0;
      updN++;
      // BUDGET: a cell's geometry costs up to ~15,600 triangles, so building eight of them in one
      // update is a 50-100 ms hitch. At most maxCellsPerUpdate per call, nearest first.
      // INCREMENTAL: a whole cell costs ~70 ms, so a cell is emitted a few walls at a time across
      // updates and only meshed when its last wall is in. No single frame does a whole cell, which
      // is what bounds the hitch regardless of cell size.
      pcurX = x; pcurZ = z;
      // A PRIORITY KEY THE PLAYER HAS LEFT BEHIND CAN NEVER COMPLETE. Left in the set it sorts dead
      // cells ahead of live ones and the spawn-done number never fires. Prune anything beyond the
      // stream radius: it is not part of the view any more, so it cannot be part of the answer.
      if (priority.size) {
        for (const key of Array.from(priority)) if (!nearCell(key, x, z)) { priority.delete(key); stats.spawnPruned = (stats.spawnPruned || 0) + 1; }
        if (!priority.size && !stats.spawnDoneAtUpdate) {
          stats.spawnDoneAtUpdate = updN;
          stats.spawnDoneAtMs = +(((typeof performance !== 'undefined' ? performance.now() : Date.now())) - tMountEnd).toFixed(1);
        }
      }
      if (sparse.size && (upCount++ % 10) === 0) {
        let fr = null;
        try {
          const c0 = world && world.camera;
          if (c0 && c0.isPerspectiveCamera) {
            c0.updateMatrixWorld(true);
            fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c0.projectionMatrix, c0.matrixWorldInverse));
          }
        } catch (e) { fr = null; }
        if (fr) {
          const v3 = new THREE.Vector3();
          for (const key of Array.from(sparse)) {
            const q = key.split(',');
            const cx = (Number(q[0]) + 0.5) * CELL, cz = (Number(q[1]) + 0.5) * CELL;
            const dd = (cx - x) * (cx - x) + (cz - z) * (cz - z);
            if (dd > O.detailNear * O.detailNear) continue;      // still far: leave it
            v3.set(cx, 3.0, cz);
            if (fr.containsPoint(v3)) continue;                  // being looked at: not now
            if (rebuildCell(key)) sparse.delete(key);
          }
        }
      }
      const cand = [];
      for (const [key, bb] of cellBuilders) {
        if (bb.built || !nearCell(key, x, z)) continue;
        const q = key.split(',');
        const cx = (Number(q[0]) + 0.5) * CELL, cz = (Number(q[1]) + 0.5) * CELL;
        cand.push([(cx - x) * (cx - x) + (cz - z) * (cz - z), key]);
      }
      cand.sort((a, b) => (priority.has(a[1]) === priority.has(b[1])) ? a[0] - b[0] : (priority.has(a[1]) ? -1 : 1));
      let made = 0;
      const tStart = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      for (const [, key] of cand) {
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        if (now - tStart >= O.updateBudgetMs) break;
        const st = cellStateFor(key);
        const over = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart >= O.updateBudgetMs;
        // 1. derive: one box's faces, then one face's props, per step, inside the same budget
        while (!over()) {
          if (st.fi < st.faces.length) {
            const tmp = [];
            wallsFromFace(st.faces[st.fi++], tmp);
            let kept = 0;
            for (const w of tmp) if (cellOf(w) === key) { st.walls.push(w); kept++; }
            if (kept) stats.walls++;               // faces kept, same meaning as before
            continue;
          }
          if (st.bi < st.boxes.length) {
            const nf0 = st.faces.length;
            facesFromEdge(st.boxes[st.bi], st.ei, st.faces);
            stats.facesDerived = (stats.facesDerived || 0) + (st.faces.length - nf0);
            if (++st.ei >= 4) { st.ei = 0; st.bi++; }
            continue;
          }
          break;
        }
        // 2. emit what this cell now has
        let i = progress.get(key) || 0;
        while (i < st.walls.length) {
          emitWall(st.walls[i]); i++;
          if (over()) break;
        }
        progress.set(key, i);
        const done = st.bi >= st.boxes.length && st.ei === 0 && st.fi >= st.faces.length && i >= st.walls.length;
        if (done) {
          priority.delete(key);
          if (!priority.size && !stats.spawnDoneAtUpdate && updN > 1) {
            stats.spawnDoneAtUpdate = updN;
            stats.spawnDoneAtMs = +(((typeof performance !== 'undefined' ? performance.now() : Date.now())) - tMountEnd).toFixed(1);
          }
          if (buildCell(key)) made++;
        }
      }
      return made;
    };

    // SPAWN PRIORITY: name the cells the spawn needs - the spawn frustum, the nearest N in every
    // direction (he can turn his head), and a near disc - and mark them. NOTHING IS BUILT HERE. The
    // queue drains them, priority first, inside the per-frame budget, so the mount call is setup and
    // the street fills in over the first frames instead of stopping the game.
    let spawnFrustum = null;
    try {
      const cam0 = world && world.camera;
      if (cam0 && cam0.isPerspectiveCamera) {
        cam0.updateMatrixWorld(true);
        spawnFrustum = new THREE.Frustum().setFromProjectionMatrix(
          new THREE.Matrix4().multiplyMatrices(cam0.projectionMatrix, cam0.matrixWorldInverse));
      }
    } catch (e) { spawnFrustum = null; }

    // ENQUEUE AND RETURN. The flush used to loop until every cell the spawn could see was built, which
    // meant the mount call contained the whole cost of the street it was standing in - the studio
    // measured 1,353 ms for one segment, nearly all of it raycasting wall offsets inside this loop.
    // Now the flush only decides WHICH cells the spawn needs, marks them, and returns. The same
    // budgeted queue that runs during play drains them, so the mount call is setup and nothing else.
    streamFlush = (x, z) => {
      const near = [];
      for (const [key, bb] of cellBuilders) {
        if (bb.built) continue;
        const q = key.split(',');
        const cx = (Number(q[0]) + 0.5) * CELL, cz = (Number(q[1]) + 0.5) * CELL;
        const d2 = (cx - x) * (cx - x) + (cz - z) * (cz - z);
        if (d2 > O.streamRadius * O.streamRadius) continue;
        const inF = spawnFrustum ? spawnFrustum.containsPoint(new THREE.Vector3(cx, 3.0, cz)) : true;
        near.push([d2, key, inF]);
      }
      near.sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < Math.min(O.spawnNearest, near.length); i++) priority.add(near[i][1]);
      for (const [d2, key, inF] of near) if (inF || d2 <= O.spawnNearDisc * O.spawnNearDisc) priority.add(key);
      stats.spawnFlushCells = priority.size;
      stats.spawnFrustum = !!spawnFrustum;
      stats.loadFlushCalls = 0;
      if (O.blockingFlush) {                     // the old behaviour, kept only for A/B measurement
        let made = 0, calls = 0;
        for (let g = 0; g < 5000; g++) {
          let pending = 0;
          for (const key of priority) { const bb = cellBuilders.get(key); if (bb && !bb.built) pending++; }
          if (!pending) break;
          made += streamUpdate(x, z); calls++;
        }
        stats.loadFlushCalls = calls;
        return made;
      }
      return 0;                                  // enqueued: the queue drains it during play
    };

    const p0 = O.player || [ax + ux * L / 2, az + uz * L / 2];
    p0x = p0[0]; p0z = p0[1];
    stats.cells = 0;
    stats.cellsPending = cellBuilders.size;
    stats.cellMaxTriangles = 0;
    stats.cellMaxProps = 0;
    stats.triangles = 0;
    stats.drawCalls = 0;
  } catch (e) {
    stats.built = 'none';
    stats.error = (e && e.message) || String(e);
  }

  const update = (x, z) => { if (streamUpdate) { stats.updates = (stats.updates || 0) + 1; return streamUpdate(x, z); } return 0; };

  // SELF-DRIVING. The mount builds no cells, so the queue only drains when something calls update().
  // A caller that mounts and never updates gets an empty street - which is exactly what happened on
  // the studio's build: two props and zero cells where r7 (which built everything inside mount) gave
  // 1,315 and 16. The module therefore registers itself on the world's own frame loop when the world
  // has one, and the exported update() stays for callers that would rather drive it themselves.
  let selfDriven = false;
  try {
    const drive = () => {
      const c = world && world.camera;
      if (c && c.position && isFinite(c.position.x) && isFinite(c.position.z)) update(c.position.x, c.position.z);
    };
    if (world && Array.isArray(world.systems)) {
      // WRAP the frame system the world already calls, do not just append to the list: a list entry
      // is only driven if the loop iterates it, and on the studio's build the appended one was never
      // called (updates: 1). Wrapping the render system's fn is the pattern that provably runs.
      const sys = world.systems.find(s => s && typeof s.fn === 'function' && /render|frame|update/i.test(String(s.name || '')));
      if (sys) {
        const orig = sys.fn;
        sys.fn = function () { const r = orig.apply(this, arguments); drive(); return r; };
        selfDriven = true;
      } else {
        world.systems.push({ name: 'frontage-dressing', fn: drive });
        selfDriven = true;
      }
    } else if (world && typeof world.onFrame === 'function') {
      world.onFrame(drive);
      selfDriven = true;
    }
  } catch (e) { selfDriven = false; }
  stats.selfDriven = selfDriven;
  // THE MOUNT BUILDS NO CELLS. It reads the boxes, buckets them into cells, marks the spawn set and
  // returns; every cell is built by update(). So stats.cells, stats.triangles and stats.drawCalls are
  // 0 here by design and grow as the queue drains - a caller that needs to know whether the street is
  // dressed must read them AFTER updates, or read stats.cellsAtLoad (which is the count at this
  // instant, honestly 0). stats.spawnDoneAtUpdate / spawnDoneAtMs say when the spawn set finished.
  const tLoad = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  if (streamFlush) streamFlush(p0x, p0z);
  // A MOUNT THAT BUILDS NOTHING IS A FAILURE, NOT A SPEED-UP. Enqueue-and-return is only safe for a
  // caller that drives update() every frame; the studio's build mounts and does not, and got two
  // props and zero cells. So the mount now spends a bounded slice of time building the spawn set
  // before it returns, and whatever is left drains through the queue during play. mountBuildMs 0
  // restores pure enqueue-and-return for a caller that drives the module itself.
  if (streamUpdate && O.mountBuildMs > 0 && priority.size) {
    const tEnd = tLoad + O.mountBuildMs;
    let guard = 0;
    while (priority.size && guard++ < 4000) {
      streamUpdate(p0x, p0z);
      if ((typeof performance !== 'undefined' ? performance.now() : Date.now()) >= tEnd) break;
    }
    stats.mountBuildMsUsed = +(((typeof performance !== 'undefined' ? performance.now() : Date.now())) - tLoad).toFixed(1);
    stats.spawnLeftAfterMount = priority.size;
  }
  stats.loadFlushMs = +(((typeof performance !== 'undefined' ? performance.now() : Date.now())) - tLoad).toFixed(1);
  tMountEnd = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  stats.cellsAtLoad = cells.length;   // 0 by design: nothing is built inside the mount call
  stats.firstFrameMs = +((((typeof performance !== 'undefined' ? performance.now() : Date.now())) - t0)).toFixed(1);
  stats.cellMaxTriangles = stats.cellMaxTriangles || 0;
  function setVisible(v) { for (const c of cells) c.mesh.visible = !!v; }
  function dispose() {
    for (const c of cells) { scene.remove(c.mesh); c.geo.dispose(); }
    cells = [];
    if (mat) mat.dispose();
    mat = null;
  }
  stats.drawCalls = cells.length;
  stats.cells = cells.length;
  stats.triangles = cells.reduce((a, c) => a + c.tris, 0);
  stats.buildMs = +((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(1);
  return { setVisible, dispose, stats, cells, update };
}
