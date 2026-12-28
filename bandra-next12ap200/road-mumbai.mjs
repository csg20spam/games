// road-mumbai.mjs — Mumbai road surface dressing for the Bandra build.
//
// One self-contained module, three.js only, no assets. It reads the baked road
// polygons out of the world data (W.roads), works out where each carriageway's
// kerbs and centreline are, and lays a thin layer of paint, tar and wear on top
// of them. The road mesh itself is never touched and never regenerated.
//
// Why geometry and not a texture: the road is seen at 3 m up and 3 m back, so the
// surface is at a grazing angle and a tiled texture collapses to its average
// colour at mip level. Markings, patches and wear are things a driver reads, so
// they are built as flat quads with real world-space size and sit exactly where
// the lane structure is.
//
// Usage (engine side):
//   import { mountRoadDetail } from './road-mumbai.mjs';
//   const road = mountRoadDetail({ THREE, scene: world.scene, W, center: [x, z] });
//   // road.stats -> { drawCalls, triangles, ribbons, km }
//   // road.dispose()
//
// Two draw calls: one for wear (patches, seams, wheel tracks, gutter), one for
// paint (lane lines, centre line, edge lines, crossings). Both are transparent
// vertex-coloured Lambert, so they take the same light and fog as the road.

const RIBBON_MIN_W = 2.6;     // narrower than this is an alley or a bad loop
const RIBBON_MAX_W = 42;
const LANE_W = 3.3;           // metres, Mumbai urban lane
const STATION_TOL = 0.15;     // max centreline deviation when simplifying, m
const Y_PAINT = 0.015;
const Y_WEAR = 0.011;

// ---------- small helpers ----------

function mulberry32(a){
  return function(){
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function decodePositions(b64){
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const i16 = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
  const out = new Float32Array(i16.length);
  for (let i = 0; i < i16.length; i++) out[i] = i16[i] * 0.1;
  return out;
}

// sRGB -> linear, as bytes, for vertex colours (three works in linear space)
function lin(v){
  v /= 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}
const C_WHITE  = [lin(228), lin(223), lin(206)];
const C_YELLOW = [lin(176), lin(142), lin(58)];
const C_TAR    = [lin(24), lin(24), lin(26)];
const C_SOOT   = [lin(18), lin(18), lin(20)];
const C_PALE   = [lin(150), lin(148), lin(140)];
const C_CONC   = [lin(120), lin(118), lin(112)];

function mix(a, b, t){ return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

// ---------- the painter: flat quads, one geometry per layer ----------

class Layer {
  constructor(){ this.pos = []; this.col = []; this.idx = []; this.n = 0; }
  // corners given clockwise in plan; normal is forced up, material is double sided
  quad(ax, az, bx, bz, cx, cz, dx, dz, y, c, a0, a1, a2, a3){
    const p = this.pos, q = this.col, i = this.idx;
    const cols = [c[0] * 255, c[1] * 255, c[2] * 255];
    const alphas = [a0, a1, a2, a3];
    const pts = [[ax, az], [bx, bz], [cx, cz], [dx, dz]];
    /* THE PAINT WAS BLENDED AT 36 PER CENT. Every quad carries a per-corner alpha so a dash can
       fade at its ends, and the authored values ran 0.14 to 0.76 with a mean of 0.365. With
       transparent:true and depthWrite:false that paints the lane dashes, the centre line and the
       stop lines at roughly a third of their colour over a brown road - which is why the street
       reads as a bare runway with no markings at all, while the geometry is right where it
       belongs. alphaMap keeps the variation and puts the floor under it. */
    for (let k = 0; k < 4; k++){
      p.push(pts[k][0], y, pts[k][1]);
      const a = this.alphaMap ? this.alphaMap(alphas[k]) : alphas[k];
      q.push(cols[0], cols[1], cols[2], a * 255);
    }
    const b = this.n;
    i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    this.n += 4;
  }
  build(THREE, material, name){
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    const col = new THREE.BufferAttribute(new Uint8Array(this.col), 4, true);
    g.setAttribute('color', col);
    const nor = new Float32Array(this.n * 3);
    for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material);
    m.name = name;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    m.frustumCulled = true;
    return m;
  }
}

/* A CHUNKED LAYER: THE SAME QUADS, BUCKETED BY WHERE THEY ARE.
 *
 * The wear layer was one mesh for the whole map - 122,572 quads, 245,144 triangles - so every frame
 * submitted all of it whatever the camera was looking at. The quads are unchanged: this class only
 * decides which bucket each one lands in, and each bucket becomes its own mesh with its own bounding
 * sphere, so the frustum can drop the part of the map that is behind the player.
 *
 * A QUAD IS NEVER SPLIT ACROSS A BOUNDARY. The bucket is chosen by the quad's centre, so every quad
 * stays whole in exactly one chunk and the chunk edges are the edges the geometry always had - there
 * is nothing to sew and no gap to fill. What the split CAN change is the order the transparent meshes
 * are drawn in, which is why the seam check is a frame check and not a geometry check.
 */
class ChunkedLayer {
  constructor(cell){
    this.cell = cell || 100;
    this.buckets = new Map();
    this.n = 0;
    this.alphaMap = null;
    this.built = 0;
  }
  bucket(key){
    let b = this.buckets.get(key);
    if (!b){ b = new Layer(); b.alphaMap = this.alphaMap; this.buckets.set(key, b); }
    return b;
  }
  /* SOME QUADS ARE WRITTEN BY HAND rather than through quad() - the kerb face is a vertical strip
     built straight into pos/col/idx because it is the one piece of the wear with a height. Those
     callers need the bucket itself, chosen from the point they are standing on. */
  bucketFor(x, z){
    return this.bucket(Math.floor(x / this.cell) + ',' + Math.floor(z / this.cell));
  }
  quad(ax, az, bx, bz, cx, cz, dx, dz, y, c, a0, a1, a2, a3){
    const mx = (ax + bx + cx + dx) * 0.25;
    const mz = (az + bz + cz + dz) * 0.25;
    const key = Math.floor(mx / this.cell) + ',' + Math.floor(mz / this.cell);
    this.bucket(key).quad(ax, az, bx, bz, cx, cz, dx, dz, y, c, a0, a1, a2, a3);
    this.n += 4;
  }
  buildAll(THREE, material, name){
    const out = [];
    for (const [key, b] of this.buckets){
      const m = b.build(THREE, material, name + '-' + key);
      if (m) out.push(m);
    }
    this.built = out.length;
    return out;
  }
}

// ---------- ribbons out of the baked road polygons ----------

function buildRibbons(pos, opts){
  const triCount = pos.length / 9;
  const vkey = new Map();
  const idx = new Uint32Array(triCount * 3);
  const vx = [], vz = [], vy = [];
  let nv = 0;
  for (let t = 0; t < triCount; t++){
    for (let k = 0; k < 3; k++){
      const o = t * 9 + k * 3;
      const x = pos[o], y = pos[o + 1], z = pos[o + 2];
      const key = (Math.round(x * 10) + 400000) * 1000000 + (Math.round(z * 10) + 400000);
      let id = vkey.get(key);
      if (id === undefined){
        id = nv++;
        vkey.set(key, id);
        vx.push(x); vz.push(z); vy.push(y);
      }
      idx[t * 3 + k] = id;
    }
  }

  // boundary edges: used exactly once
  const edgeCount = new Map();
  const ekey = (a, b) => a < b ? a * 65536 + b : b * 65536 + a;
  for (let t = 0; t < triCount; t++){
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    for (const [p, q] of [[a, b], [b, c], [c, a]]){
      const k = ekey(p, q);
      edgeCount.set(k, (edgeCount.get(k) || 0) + 1);
    }
  }
  const adj = new Map();
  for (const [k, n] of edgeCount){
    if (n !== 1) continue;
    const a = Math.floor(k / 65536), b = k % 65536;
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push(b);
    adj.get(b).push(a);
  }

  // trace boundary loops
  const seen = new Uint8Array(nv);
  const loops = [];
  for (const start of adj.keys()){
    if (seen[start]) continue;
    const loop = [start];
    seen[start] = 1;
    let prev = -1, cur = start;
    for (let guard = 0; guard < 4000; guard++){
      const nb = adj.get(cur) || [];
      let next = -1;
      for (const n of nb) if (n !== prev && !seen[n]) { next = n; break; }
      if (next < 0) break;
      loop.push(next); seen[next] = 1; prev = cur; cur = next;
      if (next === start) break;
    }
    if (loop.length > 5) loops.push(loop);
  }

  const ribbons = [];
  for (const loop of loops){
    const n = loop.length;
    // the two ends of a ribbon are its farthest-apart boundary vertices
    let bi = 0, bj = 0, best = -1;
    const step = n > 60 ? 2 : 1;
    for (let i = 0; i < n; i += step){
      const ax = vx[loop[i]], az = vz[loop[i]];
      for (let j = i + 1; j < n; j += step){
        const dx = vx[loop[j]] - ax, dz = vz[loop[j]] - az;
        const d = dx * dx + dz * dz;
        if (d > best){ best = d; bi = i; bj = j; }
      }
    }
    if (best < 4) continue;

    const sideA = [], sideB = [];
    for (let k = bi; ; k = (k + 1) % n){ sideA.push(loop[k]); if (k === bj) break; }
    for (let k = bj; ; k = (k + 1) % n){ sideB.push(loop[k]); if (k === bi) break; }
    if (sideA.length < 3 || sideB.length < 3) continue;

    const lenA = polyLength(vx, vz, sideA), lenB = polyLength(vx, vz, sideB);
    if (lenA < 3 || lenB < 3) continue;

    // walk both sides at a fixed spacing and pair them up
    const SA = resample(vx, vz, sideA, 2.0);
    const SB = resample(vx, vz, sideB, 2.0);
    const m = Math.min(SA.length, SB.length);
    if (m < 3) continue;
    const rev = SB.slice().reverse();
    let wa = 0, wb = 0;
    for (let i = 0; i < m; i++){
      wa += Math.abs(dist(SA[i], SB[i]) - dist(SA[0], SB[0]));
      wb += Math.abs(dist(SA[i], rev[i]) - dist(SA[0], rev[0]));
    }
    const B = wb < wa ? rev : SB;
    const widths = new Float32Array(m);
    const cen = new Float32Array(m * 2);
    let sum = 0, y = 0;
    for (let i = 0; i < m; i++){
      const w = dist(SA[i], B[i]);
      widths[i] = w; sum += w;
      cen[i * 2] = (SA[i][0] + B[i][0]) / 2;
      cen[i * 2 + 1] = (SA[i][1] + B[i][1]) / 2;
      y += vy[sideA[Math.min(sideA.length - 1, Math.round(i / (m - 1) * (sideA.length - 1)))]];
    }
    const wMed = median(widths);
    if (wMed < RIBBON_MIN_W || wMed > RIBBON_MAX_W) continue;
    // a junction blob has wildly varying width; those are left plain
    let dev = 0;
    for (let i = 0; i < m; i++) dev += Math.abs(widths[i] - wMed);
    if (dev / m > wMed * 0.45) continue;

    ribbons.push({ cen, w: widths, y: y / m, len: Math.max(lenA, lenB) });
  }
  return ribbons;
}

function dist(a, b){ return Math.hypot(a[0] - b[0], a[1] - b[1]); }
function median(arr){
  const a = Array.from(arr).sort((x, y) => x - y);
  return a[a.length >> 1];
}
function polyLength(vx, vz, ids){
  let L = 0;
  for (let i = 1; i < ids.length; i++) L += Math.hypot(vx[ids[i]] - vx[ids[i - 1]], vz[ids[i]] - vz[ids[i - 1]]);
  return L;
}
function resample(vx, vz, ids, step){
  const cum = [0];
  for (let i = 1; i < ids.length; i++) cum.push(cum[i - 1] + Math.hypot(vx[ids[i]] - vx[ids[i - 1]], vz[ids[i]] - vz[ids[i - 1]]));
  const L = cum[cum.length - 1];
  const n = Math.max(2, Math.round(L / step) + 1);
  const out = [];
  let k = 0;
  for (let i = 0; i < n; i++){
    const t = L * i / (n - 1);
    while (k < cum.length - 2 && cum[k + 1] < t) k++;
    const f = (t - cum[k]) / Math.max(1e-6, cum[k + 1] - cum[k]);
    out.push([
      vx[ids[k]] + (vx[ids[k + 1]] - vx[ids[k]]) * f,
      vz[ids[k]] + (vz[ids[k + 1]] - vz[ids[k]]) * f,
    ]);
  }
  return out;
}

// Douglas–Peucker on a centreline, keeping indices so widths can follow
function simplify(pts, tol){
  const n = pts.length / 2;
  const keep = new Uint8Array(n);
  keep[0] = 1; keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length){
    const [a, b] = stack.pop();
    const ax = pts[a * 2], az = pts[a * 2 + 1], bx = pts[b * 2], bz = pts[b * 2 + 1];
    const dx = bx - ax, dz = bz - az;
    const L2 = dx * dx + dz * dz || 1e-9;
    let worst = -1, wi = -1;
    for (let i = a + 1; i < b; i++){
      const px = pts[i * 2], pz = pts[i * 2 + 1];
      let t = ((px - ax) * dx + (pz - az) * dz) / L2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
      if (d > worst){ worst = d; wi = i; }
    }
    if (worst > tol && wi > a && wi < b){
      keep[wi] = 1;
      stack.push([a, wi], [wi, b]);
    }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(i);
  return out;
}

// ---------- main ----------

export function mountRoadDetail({ THREE, scene, world, W, options = {} }){
  const opts = Object.assign({
    center: null,
    radius: 700,
    seed: 20261222,
    wheelTracks: true,
    crossings: true,
    speedBreakers: true,
    hideBakedMarks: true,
    maxQuads: 260000,
  }, options || {});

  if (!W || !W.roads || !W.roads.p) throw new Error('road-mumbai: W.roads missing');

  let center = opts.center
    || (world && world.car ? [world.car.x, world.car.z] : null)
    || (W.spawn ? [W.spawn.x, W.spawn.z] : [0, 0]);
  if (!Number.isFinite(center[0]) || !Number.isFinite(center[1])){
    center = W.spawn ? [W.spawn.x, W.spawn.z] : [0, 0];
  }
  const R = mulberry32(opts.seed);

  const pos = decodePositions(W.roads.p);
  const ribbons = buildRibbons(pos, opts);

  const paint = new Layer();
  /* 0.58 to 0.83: visible, still old. A floor at 0.87 made every marking read as repainted last
     week, which is a different city from the one this street is - the authored 0.14 to 0.58 was
     saying "paint nobody maintains". Keep the variation, lift the floor just enough to see it. */
  paint.alphaMap = (a) => 0.58 + 0.25 * a;
  /* THE CARRIAGEWAY READS FLAT BECAUSE THE WEAR IS INVISIBLE, NOT BECAUSE IT IS MISSING. The wear
     layer is 490,288 vertices of tar patches, seams and stains - exactly the surface detail that
     makes a narrow lane read as a road - and it was drawn at alpha 0.027 to 0.498 with a mean of
     0.191. At a fifth of full strength over a brown road it is not a surface, it is noise nobody
     can see. Lift its floor and the road stops being a runway without a single new marking. */
  const wear = new ChunkedLayer(opts.wearChunkM || 400);
  wear.alphaMap = (a) => 0.42 + 0.58 * a;

  // The world bakes a sparse set of markings (W.marks) as an unlit mesh sitting at
  // exactly the road's height, so it z-fights the asphalt and its bright yellow
  // dashes clash with a proper centre line. Stand it down while this module is
  // mounted; dispose() puts it back.
  const hidden = [];
  if (opts.hideBakedMarks && scene && W.marks){
    /* THE MARKS ARE ONE MESH PER CHUNK, so they are named worldMarks@<cx>,<cz> - 31 of them on
       this build. Looking up the bare name found nothing, the sweep hid nothing, and the warn said
       so on every load while the baked paint z-fought the road. A prefix is the right test. */
    const namedCount = (() => { let n = 0; scene.traverse(o => { if (o.name && o.name.indexOf('worldMarks') === 0) n++; }); return n; })();
    if (!namedCount) console.warn('[road] no worldMarks mesh in the scene - nothing to stand down');

    scene.traverse((o) => {
      /* ONE NAMED OBJECT, NOT A SHAPE HUNT. This used to hide every mesh in the scene that was an
         untextured, vertex-coloured MeshBasicMaterial - a signature that also matched the sky dome,
         so mounting the sky hid it and live went from a cream gradient to a black void with nothing
         behind the buildings. The marks mesh is named worldMarks by the world builder; find that and
         nothing else. If it is missing, say so rather than sweeping for a lookalike. */
      if (o.name && o.name.indexOf('worldMarks') === 0 && o.visible){
        o.visible = false;
        hidden.push(o);
      }
    });
    /* AFTER THE SWEEP, NOT BEFORE IT. This guard sat above the traverse when it was first written,
       so it read hidden.length while the array was still empty and could never fire - a check that
       cannot fail, in the code added to stop a silent sweep being silent. */
    /* QUIET ON THE EXPECTED CASE, LOUD ON THE UNEXPECTED ONE. This build has 31 worldMarks chunks;
       logging that on every load is noise, and a warn that fires every time is a warn nobody reads.
       So the count goes to info, and the warn is kept for the two cases that mean something: the
       family is missing entirely, or the count is nothing like what this build has - which is what
       a sweep that has started eating the wrong objects looks like. */
    /* THE FAMILY IS 31 CHUNKS; ONLY SOME ARE STILL VISIBLE. Chunk LOD hides most of them before this
       pass runs - 6 visible, 25 already hidden on this build - so the count to check is the FAMILY,
       not the number stood down here. Comparing hidden.length to 31 warned on every load, which is
       the noise this refinement exists to remove. */
    const EXPECTED_CHUNKS = 31;
    if (!namedCount) console.warn('[road] no worldMarks chunks in the scene - the baked paint will z-fight');
    else if (namedCount < EXPECTED_CHUNKS * 0.6 || namedCount > EXPECTED_CHUNKS * 2)
      console.warn('[road] ' + namedCount + ' worldMarks chunks in the scene, expected about ' + EXPECTED_CHUNKS);
    else console.info('[road] ' + namedCount + ' worldMarks chunks, ' + hidden.length + ' stood down');
  }

  // keep only ribbons that come within the detail radius
  const kept = [];
  for (const rb of ribbons){
    let near = false;
    for (let i = 0; i < rb.cen.length; i += 2){
      const dx = rb.cen[i] - center[0], dz = rb.cen[i + 1] - center[1];
      if (dx * dx + dz * dz < opts.radius * opts.radius){ near = true; break; }
    }
    if (near) kept.push(rb);
  }

  // junction ends, for zebra crossings: index of every kept ribbon's centreline
  const ends = [];
  for (const rb of kept){
    ends.push([rb.cen[0], rb.cen[1]]);
    ends.push([rb.cen[rb.cen.length - 2], rb.cen[rb.cen.length - 1]]);
  }

  let km = 0;

  for (const rb of kept){
    const m = rb.cen.length / 2;
    if (m < 3) continue;

    // simplify the centreline, carrying width and normal along
    const keep = simplify(rb.cen, STATION_TOL);
    const S = [];
    for (const i of keep){
      const j = Math.min(m - 1, i);
      S.push({ x: rb.cen[j * 2], z: rb.cen[j * 2 + 1], w: rb.w[j] });
    }
    if (S.length < 2) continue;

    // per-station normals from the local direction
    for (let i = 0; i < S.length; i++){
      const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)];
      let dx = b.x - a.x, dz = b.z - a.z;
      const L = Math.hypot(dx, dz) || 1;
      dx /= L; dz /= L;
      S[i].nx = -dz; S[i].nz = dx;
      S[i].tx = dx; S[i].tz = dz;
    }

    // arc length along the simplified line
    let acc = 0;
    for (let i = 0; i < S.length; i++){
      if (i) acc += Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z);
      S[i].s = acc;
    }
    const L = acc;
    km += L / 1000;

    const wMed = median(S.map(p => p.w));
    const y = rb.y + Y_PAINT;
    const yw = rb.y + Y_WEAR;

    // ---- continuous strips ----
    const strip = (offset, width, layer, colour, alpha, yoff, wearFn, gateFn) => {
      for (let i = 0; i < S.length - 1; i++){
        const a = S[i], b = S[i + 1];
        if (gateFn && !gateFn(a, b)) continue;
        const ao = typeof offset === 'function' ? offset(a, b) : offset;
        const aw = typeof width === 'function' ? width(a, b) : width;
        if (aw <= 0.01) continue;
        const oa = ao - aw / 2, ob = ao + aw / 2;
        const al = wearFn ? wearFn(a.s) : alpha;
        if (al <= 0.01) continue;
        layer.quad(
          a.x + a.nx * oa, a.z + a.nz * oa,
          b.x + b.nx * oa, b.z + b.nz * oa,
          b.x + b.nx * ob, b.z + b.nz * ob,
          a.x + a.nx * ob, a.z + a.nz * ob,
          yoff, colour, al, al, al, al
        );
      }
    };

    // everything below is placed relative to the ribbon's median width, which is
    // only meaningful where the road still has that width. At a junction the ribbon
    // collapses to a point, and a median-width gutter there hangs out over the mouth
    // of the crossing road as a dark wedge. Skip those segments.
    const wGate = 0.6 * wMed;
    const full = (a, b) => a.w >= wGate && b.w >= wGate;

    // gutters: the stained channel where the carriageway meets the kerb
    const gutterIn = wMed / 2 - 0.40;
    strip(-gutterIn, 0.95, wear, C_SOOT, 0.22, yw, null, full);
    strip(gutterIn, 0.95, wear, C_SOOT, 0.22, yw, null, full);
    // a paler concrete lip right against the kerb, so the gutter has an edge
    strip(-(wMed / 2 - 0.10), 0.16, wear, C_CONC, 0.22, yw + 0.0005, null, full);
    strip(wMed / 2 - 0.10, 0.16, wear, C_CONC, 0.22, yw + 0.0005, null, full);

    // kerb staining: a short vertical face just inside the road edge
    for (const side of [-1, 1]){
      const off = side * (wMed / 2 - 0.02);
      for (let i = 0; i < S.length - 1; i++){
        const a = S[i], b = S[i + 1];
        if (!full(a, b)) continue;
        const ax = a.x + a.nx * off, az = a.z + a.nz * off;
        const bx = b.x + b.nx * off, bz = b.z + b.nz * off;
        /* the kerb face is the one piece of wear built by hand, so it takes its bucket from the
           point it stands on - the same rule quad() uses for everything else */
        const a2 = wear.bucketFor(ax, az);
        // four corners: bottom two at road level, top two 0.13 m up
        const al = 0.30;
        a2.pos.push(ax, rb.y + 0.001, az, bx, rb.y + 0.001, bz, bx, rb.y + 0.13, bz, ax, rb.y + 0.13, az);
        for (let k = 0; k < 4; k++) a2.col.push(C_SOOT[0] * 255, C_SOOT[1] * 255, C_SOOT[2] * 255, (k < 2 ? al : al * 0.45) * 255);
        const base = a2.n;
        a2.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        a2.n += 4;
        wear.n += 4;
      }
    }

    // lane geometry
    const lanes = Math.max(1, Math.round(wMed / LANE_W));
    const laneW = wMed / lanes;
    const boundaries = [];
    for (let k = 1; k < lanes; k++) boundaries.push(-wMed / 2 + k * laneW);
    // the boundary nearest the centre is the centre line
    let centreIdx = -1, bestC = 1e9;
    boundaries.forEach((o, i) => { if (Math.abs(o) < bestC){ bestC = Math.abs(o); centreIdx = i; } });

    // centre line: double yellow on a wide road, single yellow on a narrow one.
    // Indian city paint is old: it thins, and whole stretches have worn through.
    if (wMed >= 4.6){
      const dbl = wMed >= 7.6;
      const offs = dbl ? [-0.085, 0.085] : [0];
      for (const o of offs){
        strip(o, 0.12, paint, C_YELLOW, 0.34, y, (s) => {
          const n = wearAt(s * 0.09, o * 11 + 3);
          const gap = wearAt(s * 0.017 + 40, o * 5 + 1);
          if (gap < -0.58) return 0;                 // worn through to the tar
          return 0.14 + 0.34 * (0.5 + 0.5 * n);
        });
      }
    }

    // dashed white lane dividers
    for (let bi = 0; bi < boundaries.length; bi++){
      if (bi === centreIdx && wMed >= 4.6) continue;
      const o = boundaries[bi];
      const period = 9, dash = 3;
      const s0 = R() * period;
      for (let s = s0; s < L - dash; s += period){
        if (R() < 0.10) continue;                 // a dash that never got repainted
        const a = sampleAt(S, s), b = sampleAt(S, Math.min(L, s + dash));
        if (!a || !b) continue;
        const w = 0.14, j = (R() - 0.5) * 0.06;
        const al = 0.42 + R() * 0.34;
        paint.quad(
          a.x + a.nx * (o + j - w / 2), a.z + a.nz * (o + j - w / 2),
          b.x + b.nx * (o + j - w / 2), b.z + b.nz * (o + j - w / 2),
          b.x + b.nx * (o + j + w / 2), b.z + b.nz * (o + j + w / 2),
          a.x + a.nx * (o + j + w / 2), a.z + a.nz * (o + j + w / 2),
          y, C_WHITE, al * 0.6, al, al, al * 0.6
        );
      }
    }

    // edge lines: white, set in from the kerb, and worn hard
    for (const side of [-1, 1]){
      const o = side * (wMed / 2 - 0.42);
      strip(o, 0.12, paint, C_WHITE, 0.44, y, (s) => {
        const n = wearAt(s * 0.13 + side * 7, side * 2.1);
        const gap = wearAt(s * 0.03 + 11, side * 3.7);
        if (gap < -0.55) return 0;
        return 0.18 + 0.40 * (0.5 + 0.5 * n);
      });
    }

    // wheel tracks: two dark polished bands in every lane
    if (opts.wheelTracks){
      for (let k = 0; k < lanes; k++){
        const laneC = -wMed / 2 + (k + 0.5) * laneW;
        for (const sgn of [-1, 1]){
          const o = laneC + sgn * Math.min(0.85, laneW * 0.26);
          strip(o, 0.42, wear, C_SOOT, 0.14, yw + 0.001, (s) => 0.06 + 0.11 * (0.5 + 0.5 * wearAt(s * 0.05 + sgn * 3, k)));
        }
      }
    }

    // the crown of the road is polished pale by tyres and sun
    if (wMed > 7){
      strip(0, wMed * 0.16, wear, C_PALE, 0.05, yw + 0.0005);
    }

    // ---- patches: the patchwork is the thing that reads as a used road ----
    const patches = Math.max(1, Math.round(L / 7));
    for (let i = 0; i < patches; i++){
      const s = R() * L;
      const a = sampleAt(S, s);
      if (!a) continue;
      const pl = 0.7 + R() * R() * 5.0;
      const pw = Math.min(wMed * 0.7, 0.45 + R() * R() * 3.4);
      const o = (R() - 0.5) * Math.max(0, wMed - pw - 0.7);
      const b = sampleAt(S, Math.min(L, s + pl));
      if (!b) continue;
      // jittered corners: a tar patch is a rough rectangle, never a stencil
      const j = () => (R() - 0.5) * 0.42;
      const tint = mix(C_TAR, C_PALE, R() * 0.22);
      const alpha = 0.06 + R() * 0.14;
      patchQuad(wear, a, b, o, pw, yw + 0.0006, C_TAR, alpha * 1.2, j);
      patchQuad(wear, a, b, o + (R() - 0.5) * 0.2, pw * (0.5 + R() * 0.35), yw + 0.0014, tint, alpha * 0.8, j);
      // and sometimes a second, older patch laid over the top
      if (R() < 0.45){
        const s2 = s + pl * (0.2 + R() * 0.6);
        const a2 = sampleAt(S, s2), b2 = sampleAt(S, Math.min(L, s2 + 0.8 + R() * 2.6));
        if (a2 && b2) patchQuad(wear, a2, b2, o + (R() - 0.5) * pw * 0.6, pw * (0.35 + R() * 0.45), yw + 0.0018, mix(C_TAR, C_SOOT, R()), 0.08 + R() * 0.12, j);
      }
    }

    // ---- crack sealing: tar snakes that wander along the surface ----
    const cracks = Math.round(L / 26);
    for (let i = 0; i < cracks; i++){
      const s = R() * L;
      const len = 6 + R() * 22;
      const base = (R() - 0.5) * (wMed - 1.2);
      const amp = 0.15 + R() * 0.55;
      const freq = 0.25 + R() * 0.5;
      const cw = 0.07 + R() * 0.08;
      const step = 1.6;
      let prev = sampleAt(S, s);
      for (let t = step; t <= len; t += step){
        const p = sampleAt(S, Math.min(L, s + t));
        if (!p || !prev) break;
        const o1 = base + Math.sin((s + t) * freq) * amp;
        const o2 = base + Math.sin((s + t - step) * freq) * amp;
        wear.quad(
          prev.x + prev.nx * (o2 - cw / 2), prev.z + prev.nz * (o2 - cw / 2),
          p.x + p.nx * (o1 - cw / 2), p.z + p.nz * (o1 - cw / 2),
          p.x + p.nx * (o1 + cw / 2), p.z + p.nz * (o1 + cw / 2),
          prev.x + prev.nx * (o2 + cw / 2), prev.z + prev.nz * (o2 + cw / 2),
          yw + 0.0022, C_TAR, 0.3, 0.3, 0.3, 0.3
        );
        prev = p;
      }
    }

    // ---- trench refills: a full-width band with two tar seams ----
    const trenches = Math.round(L / 70);
    for (let i = 0; i < trenches; i++){
      const s = 6 + R() * Math.max(1, L - 12);
      const a = sampleAt(S, s), b = sampleAt(S, Math.min(L, s + 0.45 + R() * 1.1));
      if (!a || !b) continue;
      quadOffset(wear, a, b, 0, wMed - 0.5, yw + 0.0012, C_TAR, 0.16);
      quadOffset(wear, a, b, 0, wMed - 0.5, yw + 0.0013, C_PALE, 0.035);
      // seams at both edges of the band
      for (const e of [-1, 1]){
        const aa = sampleAt(S, Math.max(0, s - 0.12)), bb = sampleAt(S, Math.min(L, s + 0.12));
        if (!aa || !bb) continue;
        quadOffset(wear, aa, bb, e * (wMed / 2 - 0.3), 0.16, yw + 0.0018, C_TAR, 0.5);
        const ac = sampleAt(S, Math.max(0, s + 0.45 + R() * 1.1 - 0.12));
        if (ac) quadOffset(wear, ac, bb, e * (wMed / 2 - 0.3), 0.16, yw + 0.0018, C_TAR, 0.5);
      }
    }

    // ---- a long seam where a utility trench ran down the road ----
    if (L > 25 && R() < 0.75){
      const o = (R() - 0.5) * (wMed - 1.6);
      strip(o, 0.13, wear, C_TAR, 0.3, yw + 0.002);
    }

    // ---- speed breaker ----
    if (opts.speedBreakers && wMed > 5.6 && L > 70 && R() < 0.55){
      const s = 20 + R() * (L - 40);
      const a = sampleAt(S, s), b = sampleAt(S, Math.min(L, s + 2.2));
      if (a && b){
        const bars = Math.max(5, Math.round(wMed / 1.5));
        const bw = (wMed - 0.4) / bars;
        for (let k = 0; k < bars; k++){
          if (k % 2) continue;
          const o = -wMed / 2 + 0.2 + (k + 0.5) * bw;
          paint.quad(
            a.x + a.nx * (o - bw / 2), a.z + a.nz * (o - bw / 2),
            b.x + b.nx * (o - bw / 2), b.z + b.nz * (o - bw / 2),
            b.x + b.nx * (o + bw / 2), b.z + b.nz * (o + bw / 2),
            a.x + a.nx * (o + bw / 2), a.z + a.nz * (o + bw / 2),
            y, C_WHITE, 0.22, 0.3, 0.3, 0.22
          );
        }
        // the shadowed lip of the hump
        quadOffset(wear, a, b, 0, wMed - 0.4, yw + 0.002, C_TAR, 0.10);
      }
    }

    // ---- zebra crossing at junction ends ----
    if (opts.crossings && wMed > 5 && L > 18){
      for (const which of [0, 1]){
        const s = which ? L - 5.5 : 5.5;
        const p = sampleAt(S, s);
        if (!p) continue;
        let junction = false;
        for (const e of ends){
          const d = Math.hypot(e[0] - p.x, e[1] - p.z);
          if (d > 2.5 && d < 22){ junction = true; break; }
        }
        if (!junction) continue;
        const a = sampleAt(S, Math.max(0, s - 1.9)), b = sampleAt(S, Math.min(L, s + 1.9));
        if (!a || !b) continue;
        const bars = Math.max(4, Math.round(wMed / 1.15));
        const bw = wMed / bars;
        for (let k = 0; k < bars; k++){
          if (k % 2) continue;
          const o = -wMed / 2 + (k + 0.5) * bw;
          paint.quad(
            a.x + a.nx * (o - bw * 0.34), a.z + a.nz * (o - bw * 0.34),
            b.x + b.nx * (o - bw * 0.34), b.z + b.nz * (o - bw * 0.34),
            b.x + b.nx * (o + bw * 0.34), b.z + b.nz * (o + bw * 0.34),
            a.x + a.nx * (o + bw * 0.34), a.z + a.nz * (o + bw * 0.34),
            y, C_WHITE, 0.20, 0.26, 0.26, 0.20
          );
        }
        break;
      }
    }
  }

  // ---------- materials and meshes ----------
  const mkMat = () => {
    const m = new THREE.MeshLambertMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    // a transparent double-sided material is drawn twice by default (back faces,
    // then front); these are flat decals, so one pass is all they need
    m.forceSinglePass = true;
    return m;
  };
  const wearMat = mkMat(); wearMat.renderOrder = 1;
  const paintMat = mkMat(); paintMat.renderOrder = 2;

  const group = new THREE.Group();
  group.name = 'road-mumbai';
  const wearMeshes = wear.buildAll(THREE, wearMat, 'road-wear');
  const paintMesh = paint.build(THREE, paintMat, 'road-paint');
  for (const m of wearMeshes) group.add(m);
  if (paintMesh) group.add(paintMesh);
  if (scene) scene.add(group);

  const triangles = (wear.n + paint.n) / 2;
  const stats = {
    ribbons: kept.length,
    found: ribbons.length,
    center: [Math.round(center[0]), Math.round(center[1])],
    radius: opts.radius,
    km: Math.round(km * 10) / 10,
    quads: wear.n / 4 + paint.n / 4,
    triangles,
    drawCalls: group.children.length,
  };

  return {
    group,
    stats,
    dispose(){
      for (const o of hidden) o.visible = true;
      if (group.parent) group.parent.remove(group);
      group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      wearMat.dispose(); paintMat.dispose();
    },
  };
}

// a tar patch: four corners pulled about independently so the outline is rough
function patchQuad(layer, a, b, o, w, y, colour, alpha, j){
  const l0 = o - w / 2, r0 = o + w / 2;
  const p = [
    [a.x + a.nx * (l0 + j()), a.z + a.nz * (l0 + j())],
    [b.x + b.nx * (l0 + j()), b.z + b.nz * (l0 + j())],
    [b.x + b.nx * (r0 + j()), b.z + b.nz * (r0 + j())],
    [a.x + a.nx * (r0 + j()), a.z + a.nz * (r0 + j())],
  ];
  const a0 = alpha * (0.8 + j()), a1 = alpha * (0.8 + j()), a2 = alpha * (0.8 + j()), a3 = alpha * (0.8 + j());
  layer.quad(p[0][0], p[0][1], p[1][0], p[1][1], p[2][0], p[2][1], p[3][0], p[3][1], y, colour,
    Math.max(0, a0), Math.max(0, a1), Math.max(0, a2), Math.max(0, a3));
}

// smooth-ish pseudo noise in -1..1, for paint that has been rained on for years
function wearAt(x, k){
  return Math.sin(x + k) * 0.5 + Math.sin(x * 2.7 + k * 1.7) * 0.3 + Math.sin(x * 7.3 + k * 3.1) * 0.2;
}

// a quad spanning [a,b] at lateral offset o with width w
function quadOffset(layer, a, b, o, w, y, colour, alpha){
  const oa = o - w / 2, ob = o + w / 2;
  layer.quad(
    a.x + a.nx * oa, a.z + a.nz * oa,
    b.x + b.nx * oa, b.z + b.nz * oa,
    b.x + b.nx * ob, b.z + b.nz * ob,
    a.x + a.nx * ob, a.z + a.nz * ob,
    y, colour, alpha, alpha, alpha, alpha
  );
}

// point + normal at arc length s along the station list
function sampleAt(S, s){
  if (s <= 0) return S[0];
  const last = S[S.length - 1];
  if (s >= last.s) return last;
  let lo = 0, hi = S.length - 1;
  while (hi - lo > 1){
    const mid = (lo + hi) >> 1;
    if (S[mid].s <= s) lo = mid; else hi = mid;
  }
  const a = S[lo], b = S[hi];
  const f = (s - a.s) / Math.max(1e-6, b.s - a.s);
  return {
    x: a.x + (b.x - a.x) * f,
    z: a.z + (b.z - a.z) * f,
    nx: a.nx + (b.nx - a.nx) * f,
    nz: a.nz + (b.nz - a.nz) * f,
    w: a.w + (b.w - a.w) * f,
    s,
  };
}
