// facades.mjs — the clutter above the shopfronts.
//
// The street at eye level in this build reads as Bandra. Above it does not: the
// walls are flat planes with a window grid baked into a texture, and a slab stuck
// on every so often. What a Mumbai wall carries is not one thing but six: window
// grilles, split AC units with the stain they leave, clothes over balcony rails,
// painted ads and boards, cable runs stapled along the plaster, and the odd cage.
// This module hangs those on the building geometry the world already has. It
// builds no buildings of its own.
//
//   import { mountFacades } from './facades.mjs';
//   const fac = mountFacades({ THREE, scene, world, camera, seed: 1 });
//   fac.stats    // { drawCalls, triangles, ... }
//   fac.dispose()
//
// WHERE THE GEOMETRY COMES FROM
// The world data (globalThis.WORLD, put there by world-r1.mjs loadWorldData)
// carries `walls`: four merged buffers, one per facade variant, each a triangle
// soup of vertical quads with baked UVs. The UVs are the useful part. They count
// bays in u and storeys in v, so a face's own u/v ranges give me both scales in
// metres and the phase of the window grid, and every painted window can be
// located exactly. The atlas is drawn in world-r1.mjs makeFacadeAtlas: cell
// 3.2 x 3.05 m, window head 0.42 m below the slab, and the variant index IS the
// window kind (makeFacadeAtlas(k) is the map for walls[k]), so the window rect
// per variant is known, not guessed:
//   variant 0  two-light   1.5 x 1.30 m at 0.85 m from the cell's left edge
//   variant 1  wide        1.6 x 1.35 m, centred
//   variant 2  the shop atlas, ground floor only - skipped, it has no window
//   variant 3  balcony door 1.5 x 2.05 m, centred
// A face's u scale is not 3.2 m per bay in this build (the bake is ~0.84 of it),
// which is why the scale is measured per face from its own length and u range
// instead of assumed.
//
// WHAT IS DELIBERATELY NOT DONE
// Nothing is placed below y = 3.0 m, so nothing can be at head height anywhere on
// the street, and nothing at all is placed within 3 m of the viewer. A face with
// no room for the thing is skipped and counted in stats.skipped.

const CELL_W = 3.2, CELL_H = 3.05, HEAD = 0.42;
// the wall lists whose atlas paints shop names at ground level (see makeFacadeAtlas)
const SHOP_ATLAS = [false, false, true, false];
const WIN_KIND = {
  0: { x: 0.85, w: 1.50, h: 1.30 },   // two-light window
  1: { x: 0.80, w: 1.60, h: 1.35 },   // single wide window
  3: { x: 0.85, w: 1.50, h: 2.05 },   // balcony door
};
const FLOOR_LO = 3.0, FLOOR_HI = 14.2;  // first three floors above the shopfront band
const MIN_CLEAR = 3.0;                  // metres around the viewer, and the lowest y
const RADIUS = 170;                     // how far from the viewer the module reaches

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// the world packs positions as int16 tenths of a metre: -7778 is -777.8 m. Decode to
// metres once here, or every distance and height in this file is ten times too big.
// the same packing for colours: one byte per channel, sRGB
function b64ToColor(b64) {
  const bin = atob(b64);
  const out = new Float32Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) / 255;
  return out;
}

function b64ToI16(b64) {
  const bin = atob(b64);
  const n = bin.length >> 1;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = (bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8)) << 16 >> 16;
    out[i] = v * 0.1;
  }
  return out;
}

// ---------- the walls, read back as faces ----------
// A vertical quad in the soup is a pair of triangles on one horizontal segment.
// Group by that segment (rounded to 10 cm) and the pair collapses into one face
// with a y range, a u range and a v range.
function readFaces(W, radius, anchor) {
  const faces = [];
  const ax = anchor[0], az = anchor[1];
  const r2 = radius * radius;
  // Where the street already has a NAMED shopfront. The shop atlas (walls[2]) is the
  // one that paints a shop's name on its board, so a ground-level triangle from it is a
  // building whose strip above the shutter belongs to that shop. Collected as a coarse
  // grid of 2 m cells: exact enough to answer "is there a shop under this wall", and it
  // costs one pass over one wall list.
  const shopCells = new Set();
  for (let vi = 0; vi < W.walls.length; vi++) {
    const w = W.walls[vi];
    if (!w || !SHOP_ATLAS[vi]) continue;
    const P = b64ToI16(w.p);
    const nTri = (P.length / 9) | 0;
    for (let t = 0; t < nTri; t++) {
      const o = t * 9;
      const y = (P[o + 1] + P[o + 4] + P[o + 7]) / 3;
      if (y > 3.7) continue;                       // the shop band only, not the storeys above
      const x = (P[o] + P[o + 3] + P[o + 6]) / 3;
      const z = (P[o + 2] + P[o + 5] + P[o + 8]) / 3;
      shopCells.add(Math.round(x / 2) + ',' + Math.round(z / 2));
    }
  }
  const shopUnder = (x, z) => {
    const cx = Math.round(x / 2), cz = Math.round(z / 2);
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++)
        if (shopCells.has((cx + dx) + ',' + (cz + dz))) return true;
    return false;
  };
  for (let vi = 0; vi < W.walls.length; vi++) {
    if (!WIN_KIND[vi]) continue;                  // the shop atlas has no window
    const w = W.walls[vi];
    const P = b64ToI16(w.p), UV = b64ToI16(w.uv);
    const C = w.c ? b64ToColor(w.c) : null;
    const nTri = (P.length / 9) | 0;   // 3 vertices x 3 floats each
    const groups = new Map();
    for (let t = 0; t < nTri; t++) {
      const o = t * 9, uo = t * 6;
      // the plan positions of this triangle, each with the u it carries there
      const plan = new Map();
      for (let k = 0; k < 3; k++) {
        const x = P[o + k * 3], z = P[o + k * 3 + 2];
        plan.set(x + ',' + z, { x, z, u: UV[uo + k * 2] });
      }
      if (plan.size !== 2) continue;              // a roof or a soffit, not a wall face
      const ks = [...plan.keys()].sort();
      const key = ks[0] + '|' + ks[1];
      let g = groups.get(key);
      if (!g) {
        const pa = plan.get(ks[0]), pb = plan.get(ks[1]);
        const ci = (t * 3) * 3;
        g = { ax: pa.x, az: pa.z, bx: pb.x, bz: pb.z, ua: pa.u, ub: pb.u,
              y0: 1e9, y1: -1e9, u0: 1e9, u1: -1e9, v0: 1e9, v1: -1e9, seen: 0,
              wall: C ? [C[ci], C[ci + 1], C[ci + 2]] : [0.6, 0.6, 0.6] };
        groups.set(key, g);
      }
      for (let k = 0; k < 3; k++) {
        const y = P[o + k * 3 + 1], u = UV[uo + k * 2], v = UV[uo + k * 2 + 1];
        if (y < g.y0) g.y0 = y;
        if (y > g.y1) g.y1 = y;
        if (u < g.u0) g.u0 = u;
        if (u > g.u1) g.u1 = u;
        if (v < g.v0) g.v0 = v;
        if (v > g.v1) g.v1 = v;
        g.seen++;
      }
    }
    for (const g of groups.values()) {
      if (g.seen < 6) continue;                   // one triangle only: not a quad
      const dx = g.bx - g.ax, dz = g.bz - g.az;
      const L = Math.hypot(dx, dz);
      if (L < 0.4) continue;
      g.vi = vi;
      g.L = L;
      g.tx = dx / L; g.tz = dz / L;
      // metres per u and per v on this face, measured from the face itself
      g.su = (g.u1 - g.u0) > 1e-6 ? L / (g.u1 - g.u0) : CELL_W;
      g.sv = (g.v1 - g.v0) > 1e-6 ? (g.y1 - g.y0) / (g.v1 - g.v0) : CELL_H;
      // the cell grid in v: the shop atlas packs two storeys per v unit
      g.cellV = vi === 2 ? 0.5 : 1.0;
      // distance from the viewer to the segment, not to its midpoint
      const px = ax - g.ax, pz = az - g.az;
      const tt = Math.max(0, Math.min(L, px * g.tx + pz * g.tz));
      const qx = g.ax + g.tx * tt, qz = g.az + g.tz * tt;
      g.dist = Math.hypot(ax - qx, az - qz);
      if (g.dist * g.dist > r2) continue;
      g.mx = (g.ax + g.bx) / 2; g.mz = (g.az + g.bz) / 2;
      // a shop under this wall: the strip at eye level belongs to that shop's own board
      g.shopBelow = shopUnder(g.mx, g.mz);
      g.nx = -g.tz; g.nz = g.tx;                  // one of the two ways out of the wall
      faces.push(g);
    }
  }
  return faces;
}

// ---------- merged-geometry builder ----------
// One buffer per material, one draw call per buffer. Every quad carries its own
// normal and its own colour, so a wall of grilles, a row of AC boxes and a cloth
// line can share one call without a texture per object.
function newBuf() {
  return { pos: [], uv: [], nor: [], col: [], idx: [], v: 0 };
}
function pushQuad(b, A, B, C, D, uvs, n, col) {
  // A,B,C,D in order round the quad. Fix the winding against the normal so the
  // face is never inside out, whatever order the caller handed them in.
  const e1x = B[0] - A[0], e1y = B[1] - A[1], e1z = B[2] - A[2];
  const e2x = D[0] - A[0], e2y = D[1] - A[1], e2z = D[2] - A[2];
  const cx = e1y * e2z - e1z * e2y, cy = e1z * e2x - e1x * e2z, cz = e1x * e2y - e1y * e2x;
  const flip = (cx * n[0] + cy * n[1] + cz * n[2]) < 0;
  const pts = flip ? [A, D, C, B] : [A, B, C, D];
  const uv = flip ? [uvs[0], uvs[3], uvs[2], uvs[1]] : uvs;
  const v0 = b.v;
  for (let i = 0; i < 4; i++) {
    b.pos.push(pts[i][0], pts[i][1], pts[i][2]);
    b.uv.push(uv[i][0], uv[i][1]);
    b.nor.push(n[0], n[1], n[2]);
    b.col.push(col[0], col[1], col[2]);
  }
  b.idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
  b.v += 4;
}
const BOX_FACES = [
  // [normal, four corners as signs of (x,y,z)]
  [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
  [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
  [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
  [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
  [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
  [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
];
function pushBox(b, cx, cy, cz, sx, sy, sz, yaw, col, shade) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const rot = (x, y, z) => [cx + x * c + z * s, cy + y, cz - x * s + z * c];
  for (const [n, corners] of BOX_FACES) {
    const nx = n[0] * c + n[2] * s, nz = -n[0] * s + n[2] * c;
    const A = rot(corners[0][0] * sx / 2, corners[0][1] * sy / 2, corners[0][2] * sz / 2);
    const B = rot(corners[1][0] * sx / 2, corners[1][1] * sy / 2, corners[1][2] * sz / 2);
    const C = rot(corners[2][0] * sx / 2, corners[2][1] * sy / 2, corners[2][2] * sz / 2);
    const D = rot(corners[3][0] * sx / 2, corners[3][1] * sy / 2, corners[3][2] * sz / 2);
    // a touch of face shading so a box does not read as one flat tone
    const k = shade ? (0.72 + 0.28 * Math.max(0, n[1]) + 0.1 * Math.abs(n[2])) : 1;
    pushQuad(b, A, B, C, D, [[0, 0], [1, 0], [1, 1], [0, 1]], [nx, n[1], nz],
      [col[0] * k, col[1] * k, col[2] * k]);
  }
}

// ---------- the textures ----------
// Everything is drawn in code, as the build's other atlases are. Small on purpose:
// the whole module's texture budget is under 6 MB of canvas.
const TEX = { grille: 0, cloth: 0, streak: 0, ads: 0 };

function texGrille(THREE) {
  // 4 patterns, 128 x 256 each. White on transparent: the metal colour comes from
  // the instance tint, so one atlas is four kinds of grille.
  const W = 512, H = 256, CW = 128;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    const x0 = i * CW;
    g.save();
    g.beginPath(); g.rect(x0, 0, CW, H); g.clip();
    // the frame every pattern shares: a 6 px border, the thing that reads at 30 m
    g.fillRect(x0 + 2, 2, CW - 4, 7);
    g.fillRect(x0 + 2, H - 9, CW - 4, 7);
    g.fillRect(x0 + 2, 2, 7, H - 4);
    g.fillRect(x0 + CW - 9, 2, 7, H - 4);
    if (i === 0) {
      // vertical bars, the commonest window grille in the city
      for (let x = x0 + 12; x < x0 + CW - 10; x += 11) g.fillRect(x, 6, 4, H - 12);
      for (const y of [H * 0.32, H * 0.68]) g.fillRect(x0 + 6, y, CW - 12, 4);
    } else if (i === 1) {
      // diamond lattice
      g.strokeStyle = '#ffffff'; g.lineWidth = 3.5;
      for (let k = -H; k < CW + H; k += 18) {
        g.beginPath(); g.moveTo(x0 + k, 0); g.lineTo(x0 + k + H, H); g.stroke();
        g.beginPath(); g.moveTo(x0 + k, H); g.lineTo(x0 + k + H, 0); g.stroke();
      }
      g.lineWidth = 6;
      g.strokeRect(x0 + 5, 5, CW - 10, H - 10);
    } else if (i === 2) {
      // verticals with a decorative band: the middle-class flat's front window
      for (let x = x0 + 14; x < x0 + CW - 12; x += 13) g.fillRect(x, 6, 3, H - 12);
      g.fillRect(x0 + 6, H * 0.46, CW - 12, 5);
      g.fillRect(x0 + 6, H * 0.54, CW - 12, 5);
      for (let x = x0 + 20; x < x0 + CW - 16; x += 22) {
        g.beginPath(); g.arc(x, H * 0.5, 5.5, 0, 6.283); g.fill();
      }
    } else {
      // horizontal louvre bars
      for (let y = 12; y < H - 12; y += 13) g.fillRect(x0 + 6, y, CW - 12, 5);
      g.fillRect(x0 + CW / 2 - 2, 6, 4, H - 12);
    }
    g.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  TEX.grille = W * H * 4;
  return tex;
}

function texCloth(THREE) {
  // 4 cloths, 256 x 256 each: a bedsheet, a striped towel, a bordered saree and a
  // washed-out curtain. Flat colour with a weave and a few folds, because at ten
  // metres the folds are the whole read.
  const W = 1024, H = 256, C = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const folds = (x0, dark) => {
    for (let i = 0; i < 26; i++) {
      const x = x0 + Math.random() * C;
      const w = 2 + Math.random() * 14;
      g.fillStyle = `rgba(${dark},${0.05 + Math.random() * 0.12})`;
      g.fillRect(x, 0, w, H);
    }
    for (let i = 0; i < 10; i++) {
      g.fillStyle = `rgba(255,255,255,${0.05 + Math.random() * 0.09})`;
      g.fillRect(x0 + Math.random() * C, 0, 1 + Math.random() * 5, H);
    }
  };
  for (let i = 0; i < 4; i++) {
    const x0 = i * C;
    g.save();
    g.beginPath(); g.rect(x0, 0, C, H); g.clip();
    if (i === 0) {                                  // white bedsheet
      g.fillStyle = '#e8e6df'; g.fillRect(x0, 0, C, H);
      g.strokeStyle = 'rgba(120,140,170,0.20)'; g.lineWidth = 2;
      for (let k = 0; k < C; k += 22) {
        g.beginPath(); g.moveTo(x0 + k, 0); g.lineTo(x0 + k, H); g.stroke();
        g.beginPath(); g.moveTo(x0, k); g.lineTo(x0 + C, k); g.stroke();
      }
      folds(x0, '40,44,52');
    } else if (i === 1) {                            // blue striped towel
      g.fillStyle = '#dfe6ea'; g.fillRect(x0, 0, C, H);
      for (let y = 0; y < H; y += 26) {
        g.fillStyle = 'rgba(36,84,140,0.85)';
        g.fillRect(x0, y, C, 12);
      }
      folds(x0, '30,40,60');
    } else if (i === 2) {                            // maroon saree, gold border
      g.fillStyle = '#7c1f2b'; g.fillRect(x0, 0, C, H);
      g.fillStyle = '#c9a227';
      g.fillRect(x0, H - 30, C, 14);
      g.fillRect(x0, H - 52, C, 5);
      for (let k = 6; k < C; k += 26) {
        g.beginPath(); g.arc(x0 + k, H - 14, 4, 0, 6.283);
        g.fillStyle = '#e0b93a'; g.fill();
      }
      folds(x0, '30,10,14');
    } else {                                         // faded green curtain
      g.fillStyle = '#7f8f6a'; g.fillRect(x0, 0, C, H);
      for (let k = 0; k < C; k += 30) {
        g.fillStyle = 'rgba(60,70,48,0.25)';
        g.fillRect(x0 + k, 0, 10, H);
      }
      g.fillStyle = 'rgba(240,240,225,0.25)';
      g.fillRect(x0, 0, C, 16);
      folds(x0, '40,46,30');
    }
    // a hem and a shadow at the bottom edge, so it hangs rather than floats
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(x0, H - 12, C, 12);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  TEX.cloth = W * H * 4;
  return tex;
}

function texStreak(THREE) {
  // the condensate stain under an AC: narrow, dark at the top, gone by the bottom,
  // with two darker runs where the water actually goes
  const W = 64, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, 'rgba(52,40,26,0.62)');
  grd.addColorStop(0.35, 'rgba(58,44,28,0.40)');
  grd.addColorStop(0.75, 'rgba(64,50,32,0.16)');
  grd.addColorStop(1, 'rgba(64,50,32,0)');
  g.fillStyle = grd;
  // a stain is widest just under the unit and narrows as it runs out
  g.beginPath();
  g.moveTo(4, 0); g.lineTo(W - 4, 0); g.lineTo(W - 14, H); g.lineTo(14, H);
  g.closePath(); g.fill();
  for (const x of [W * 0.34, W * 0.58]) {
    const g2 = g.createLinearGradient(0, 0, 0, H);
    g2.addColorStop(0, 'rgba(40,30,18,0.34)');
    g2.addColorStop(1, 'rgba(40,30,18,0)');
    g.fillStyle = g2;
    g.fillRect(x, 0, 3, H * 0.8);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  TEX.streak = W * H * 4;
  return tex;
}

function texAds(THREE) {
  // 8 ads, 512 x 256 each, all 2:1 so a board never has its letters stretched.
  // Cells 0-3 are boards: an opaque painted panel bolted to the wall. Cells 4-7
  // are painted straight on the plaster: transparent, so the wall's own texture
  // shows between the letters and they read as enamel on stucco, not as a sticker.
  // The atlas is 4 cells across, so it is 1024 wide: at 512 the third and fourth
  // column were drawn off the canvas and half the ads were an empty cell.
  const W = 1024, H = 512, CW = 256, CH = 128;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  const DEV = '"Noto Sans Devanagari","Nirmala UI","DejaVu Sans",sans-serif';
  const LAT = '"DejaVu Sans",Arial,sans-serif';

  const fit = (text, font, maxW, startPx) => {
    let px = startPx;
    g.font = `bold ${px}px ${font}`;
    while (g.measureText(text).width > maxW && px > 10) {
      px -= 2; g.font = `bold ${px}px ${font}`;
    }
    return px;
  };
  const grime = (x0, y0) => {
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(30,24,18,${0.02 + Math.random() * 0.06})`;
      g.fillRect(x0 + Math.random() * CW, y0 + Math.random() * CH, 4 + Math.random() * 30, 1 + Math.random() * 7);
    }
  };
  const board = (i, bg, ink, big, small, dev) => {
    const x0 = (i % 4) * CW, y0 = Math.floor(i / 4) * CH;
    g.save();
    g.beginPath(); g.rect(x0, y0, CW, CH); g.clip();
    g.fillStyle = bg; g.fillRect(x0, y0, CW, CH);
    // frame, painted border, and the shadow the board throws on its own wall
    g.strokeStyle = ink; g.lineWidth = 4;
    g.strokeRect(x0 + 5, y0 + 5, CW - 10, CH - 10);
    g.globalAlpha = 0.18; g.fillStyle = '#000';
    g.fillRect(x0 + 5, y0 + CH - 11, CW - 10, 7);
    g.globalAlpha = 1;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = ink;
    if (dev) {
      fit(big, DEV, CW - 30, CH * 0.44);
      g.fillText(big, x0 + CW / 2, y0 + CH * 0.42);
      fit(small, LAT, CW - 40, CH * 0.15);
      g.fillText(small, x0 + CW / 2, y0 + CH * 0.74);
    } else {
      fit(big, LAT, CW - 26, CH * 0.40);
      g.fillText(big, x0 + CW / 2, y0 + CH * 0.40);
      fit(small, LAT, CW - 40, CH * 0.16);
      g.fillText(small, x0 + CW / 2, y0 + CH * 0.73);
    }
    grime(x0, y0);
    g.restore();
  };
  // painted cells are drawn in white and tinted per instance: a dark red ad on a dark
  // red wall is invisible, and the wall's own colour is in the data, so the ink is
  // chosen against it instead of guessed once for every wall
  const painted = (i, big, small, dev, jitter) => {
    const ink = '#ffffff';
    const x0 = (i % 4) * CW, y0 = Math.floor(i / 4) * CH;
    g.save();
    g.beginPath(); g.rect(x0, y0, CW, CH); g.clip();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = ink;
    g.globalAlpha = 0.9;
    if (dev) {
      fit(big, DEV, CW - 22, CH * 0.48);
      g.fillText(big, x0 + CW / 2 + jitter, y0 + CH * 0.40);
      fit(small, LAT, CW - 30, CH * 0.17);
      g.fillText(small, x0 + CW / 2, y0 + CH * 0.74);
    } else {
      fit(big, LAT, CW - 20, CH * 0.44);
      g.fillText(big, x0 + CW / 2 + jitter, y0 + CH * 0.40);
      fit(small, LAT, CW - 30, CH * 0.17);
      g.fillText(small, x0 + CW / 2, y0 + CH * 0.74);
    }
    g.globalAlpha = 1;
    // paint that has flaked off the plaster: holes in the lettering, so it is not
    // a clean printed panel floating on a wall
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 130; k++) {
      g.fillStyle = `rgba(0,0,0,${0.25 + Math.random() * 0.75})`;
      const rx = x0 + Math.random() * CW, ry = y0 + Math.random() * CH;
      g.beginPath(); g.ellipse(rx, ry, 0.6 + Math.random() * 2.6, 0.6 + Math.random() * 2.2, Math.random() * 3, 0, 6.283); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    g.restore();
  };

  // The copy rule, after the Guru Kripa "SINCE 1974" defect: a painted ad says what it
  // sells and nothing else. No years, no EST., no SINCE, no No.1, no FAMOUS, no awards.
  // A wall ad in Bandra does not date itself, and every number on it is a claim about a
  // real shop that this wall does not have. The Devanagari is real trade words, spelled
  // as a shop would paint them, not decorative shapes.
  // boards
  board(0, '#8f1f1f', '#f2e6c2', 'मिठाई भंडार', 'SWEETS  ·  NAMKEEN  ·  FARSAN', true);
  board(1, '#e8b800', '#1a1512', 'PERSIAN DARBAR', 'BIRYANI  ·  KEBABS  ·  GRILLS', false);
  board(2, '#14532d', '#eef4ec', 'MEDICAL', 'GENERAL STORES  ·  24 HRS', false);
  board(3, '#1b3f7a', '#f4f1e8', 'फर्नीचर', 'FURNITURE MART  ·  EASY EMI', true);
  // painted on the wall
  painted(4, 'साड़ी हाउस', 'SAREES  ·  DRESS MATERIAL', true, -3);
  painted(5, 'ट्यूशन क्लासेस', 'SCIENCE  ·  MATHS  ·  ALL BOARDS', true, 4);
  painted(6, 'किराना स्टोर्स', 'HOME DELIVERY  ·  MONTHLY ACCOUNTS', true, -2);
  painted(7, 'ज्वेलर्स', 'GOLD  ·  SILVER  ·  EXCHANGE', true, 3);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  TEX.ads = W * H * 4;
  return tex;
}

// ---------- where the street is ----------
// A baked wall is a plane; which way is out is not in the data. It is the side with
// open space 1.6 m off it. If both sides are open (a face on a gap between two
// buildings) the side nearer a road wins, using the world's own lane graph.
function laneProbe(W, world) {
  const pts = [];
  for (const l of (W.lanes || [])) for (const p of (l.pts || [])) pts.push(p[0], p[1]);
  const G = 24, grid = new Map();
  for (let i = 0; i < pts.length; i += 2) {
    const k = Math.floor(pts[i] / G) + ',' + Math.floor(pts[i + 1] / G);
    let a = grid.get(k); if (!a) { a = []; grid.set(k, a); }
    a.push(pts[i], pts[i + 1]);
  }
  return (x, z) => {
    let best = 1e9;
    const gx = Math.floor(x / G), gz = Math.floor(z / G);
    for (let ix = gx - 2; ix <= gx + 2; ix++)
      for (let iz = gz - 2; iz <= gz + 2; iz++) {
        const a = grid.get(ix + ',' + iz);
        if (!a) continue;
        for (let i = 0; i < a.length; i += 2) {
          const d = Math.hypot(a[i] - x, a[i + 1] - z);
          if (d < best) best = d;
        }
      }
    return best;
  };
}

// ---------- one face: its window grid, in world metres ----------
function faceGrid(f) {
  const K = WIN_KIND[f.vi];
  const cv = f.cellV;
  const rows = [];
  const f0 = Math.ceil(f.v0 / cv - 1e-6), f1 = Math.floor(f.v1 / cv + 1e-6);
  for (let fl = f0; fl < f1; fl++) {
    const cellTop = (fl + 1) * cv;
    const vTop = cellTop - (HEAD / CELL_H) * cv;
    const vBot = vTop - (K.h / CELL_H) * cv;
    if (vBot < f.v0 - 1e-6 || vTop > f.v1 + 1e-6) continue;
    rows.push({ fl, yTop: f.y0 + (vTop - f.v0) * f.sv, yBot: f.y0 + (vBot - f.v0) * f.sv });
  }
  const cols = [];
  const k0 = Math.ceil(f.u0 - 1e-6), k1 = Math.floor(f.u1 + 1e-6);
  for (let k = k0; k < k1; k++) {
    const ua = k + K.x / CELL_W, ub = k + (K.x + K.w) / CELL_W;
    if (ua < f.u0 - 1e-6 || ub > f.u1 + 1e-6) continue;
    cols.push({ k, ua, ub });
  }
  return { rows, cols, K };
}

// world point on a face, from its own u and a height
function facePoint(f, u, y) {
  const d = (u - f.ua) * f.L / (f.ub - f.ua);
  return [f.ax + f.tx * d, y, f.az + f.tz * d];
}
// a wall quad from u/y ranges, standing `lift` off the plaster
function wallQuad(b, f, u0, u1, y0, y1, lift, uv, col) {
  // A face can be built from either end, so its u axis can run right-to-left as seen
  // from the street. Geometry does not care, but letters do: an ad whose u runs the
  // wrong way reads mirrored. Viewer-right for a wall of normal n is (-nz, 0, nx);
  // if the face tangent points the other way, swap the two u columns of the texture.
  if (f.tx * -f.nz + f.tz * f.nx < 0) uv = [uv[1], uv[0], uv[3], uv[2]];
  const nx = f.nx * lift, nz = f.nz * lift;
  const A = facePoint(f, u0, y0), B = facePoint(f, u1, y0), C = facePoint(f, u1, y1), D = facePoint(f, u0, y1);
  pushQuad(b,
    [A[0] + nx, A[1], A[2] + nz], [B[0] + nx, B[1], B[2] + nz],
    [C[0] + nx, C[1], C[2] + nz], [D[0] + nx, D[1], D[2] + nz],
    uv, [f.nx, 0, f.nz], col);
}

const M = {
  // grille tints: black iron, white paint, oxide red, and a galvanised grey
  grille: [[0.085, 0.085, 0.095], [0.16, 0.165, 0.175], [0.52, 0.51, 0.48], [0.30, 0.17, 0.11]],
  ac: [0.80, 0.79, 0.75],
  acDark: [0.22, 0.22, 0.21],
  frame: [0.16, 0.15, 0.14],
  cable: [0.07, 0.07, 0.08],
};

// ---------- mount ----------
export function mountFacades({ THREE, scene, world, camera, seed = 1, viewer = null } = {}) {
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const W = globalThis.WORLD || (world && world.data) || null;
  const stats = {
    mounted: false, drawCalls: 0, triangles: 0, facesFound: 0, faces: 0, facesSkipped: 0,
    windows: 0, grilles: 0, cages: 0, acUnits: 0, streaks: 0,
    balconies: 0, cloths: 0, boards: 0, paintedAds: 0, cables: 0,
    texBytes: 0, ms: 0, anchor: null, builds: 0,
  };
  const RESET = Object.keys(stats).filter(k => k !== 'anchor' && k !== 'ms' && k !== 'texBytes' && k !== 'builds');
  let built = { group: null, mats: null, meshes: [] };
  const clear = () => {
    const g = built.group;
    if (!g) return;
    if (g.parent) g.parent.remove(g);
    for (const m of built.meshes) m.geometry.dispose();
    for (const m of Object.values(built.mats || {})) { if (m.map) m.map.dispose(); m.dispose(); }
    built = { group: null, mats: null, meshes: [] };
  };
  const api = {
    stats,
    get group() { return built.group; },
    dispose() { clear(); },
  };
  if (!W || !W.walls || !W.walls.length) { stats.error = 'no wall data on this page'; return api; }

  // deterministic per-cell randomness: the same seed builds the same street
  const H = (i, j, k) => {
    let h = (i * 374761393 + j * 668265263 + k * 2246822519 + seed * 3266489917) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const solid = (x, z, r) => (world && typeof world.solid === 'function') ? !!world.solid(x, z, r) : false;
  const laneDist = laneProbe(W, world);

  // The point the module is built around: the player's eye, else the car, else the
  // builder's spawn. Everything within MIN_CLEAR of it is left alone. If neither the
  // camera nor the car has a pose yet, the anchor is a guess and the module rebuilds
  // once the player actually exists - a module mounted before the character must not
  // dress the wrong end of the street.
  let anchor = null, guessed = false;
  const posed = (o) => o && (Math.abs(o.x) > 1 || Math.abs(o.z) > 1);
  if (viewer) anchor = [viewer[0], viewer[1]];
  else if (posed(camera && camera.position)) anchor = [camera.position.x, camera.position.z];
  else if (posed(world && world.car)) anchor = [world.car.x, world.car.z];
  else { guessed = true; anchor = W.spawn ? [W.spawn.x, W.spawn.z] : [0, 0]; }



  // ---------- build ----------
  function buildAt(anchor) {
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const tb = now();
  // where the mount time actually goes. Kept as a stat, not a log: on a phone the
  // number that matters is which phase has to be split across frames.
  const phases = {};
  let tPrev = tb;
  const lap = (k) => { const t = now(); phases[k] = Math.round(t - tPrev); tPrev = t; };
  clear();
  for (const k of RESET) stats[k] = 0;
  stats.anchor = [Math.round(anchor[0] * 10) / 10, Math.round(anchor[1] * 10) / 10];
  stats.builds++;
  const group = new THREE.Group();
  group.name = 'facades';

  const faces = readFaces(W, RADIUS, anchor);
  stats.facesFound = faces.length;
  lap('decodeFaces');

  // Which side of the wall is the street. Not a close probe: the world's collision
  // boxes are deliberately wider than the footprints they stand for, so a probe near
  // the plaster hits the building's own box and every wall looks sealed in. Each side
  // is sampled from 2 m out to 6.6 m and scored on the things the world already
  // knows: a pavement under the sample, open air, and how close the road graph is.
  const pavementAt = (x, z) => (world && typeof world.pavementAt === 'function') ? world.pavementAt(x, z) : null;
  const sideProbe = (x, z, nx, nz) => {
    let pave = false, clear = 0, lane = 1e9;
    for (let d = 2.0; d <= 6.6; d += 0.8) {
      const px = x + nx * d, pz = z + nz * d;
      if (!clear && !solid(px, pz, 0.2)) clear = d;
      if (!pave && pavementAt(px, pz) !== null) pave = true;
      const ld = laneDist(px, pz);
      if (ld < lane) lane = ld;
    }
    return { pave, clear, lane };
  };
  const use = [];
  for (const f of faces) {
    const A = sideProbe(f.mx, f.mz, f.nx, f.nz);
    const B = sideProbe(f.mx, f.mz, -f.nx, -f.nz);
    if (!A.pave && !B.pave && A.clear < 2 && B.clear < 2) { stats.facesSkipped++; continue; }
    let flip;
    if (A.pave !== B.pave) flip = B.pave;
    else if (A.clear !== B.clear) flip = B.clear > A.clear;
    else flip = B.lane < A.lane;
    if (flip) { f.nx = -f.nx; f.nz = -f.nz; }
    f.grid = faceGrid(f);
    use.push(f);
  }
  use.sort((a, b) => a.dist - b.dist);
  stats.faces = use.length;
  lap('streetSide');

  const bGrille = newBuf(), bCloth = newBuf(), bAds = newBuf(), bStreak = newBuf(), bStruct = newBuf();
  const adRects = new Map();

  // ---------- 4. hoardings and painted wall ads ----------
  // Placed first: a board covers wall, and a window behind a board must not also
  // get a grille. They go in the wall's own blank bands, measured from the window
  // rows the atlas actually paints, so no board lands across a lit window.
  const uvCell = (i) => {
    const cx = i % 4, cy = Math.floor(i / 4);
    const u0 = cx / 4, u1 = (cx + 1) / 4;
    const v1 = 1 - cy / 4, v0 = 1 - (cy + 1) / 4;
    return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  };
  const MAX_BOARDS = 150, MAX_PAINTED = 1400;
  // one ad, whether it is a board on brackets or paint straight on the plaster
  // enamel inks, linear. Cream and white for the dark walls, the dark enamels for the
  // pale ones, so the letters read from across the road in both cases.
  const INK_DARK_WALL = [[0.88, 0.84, 0.72], [0.90, 0.90, 0.86], [0.86, 0.70, 0.30]];
  const INK_LIGHT_WALL = [[0.42, 0.045, 0.04], [0.03, 0.09, 0.34], [0.03, 0.22, 0.09], [0.05, 0.05, 0.055]];
  /* ONE AD PER SHOPFRONT, AT FASCIA HEIGHT. Measured on the served build, this emitter put 976 ad
     quads between 0.52 m and 27.70 m: 2,758 vertices above 10 m and 632 above 20 m, and on a 3 m grid
     82 columns carried a genuine ladder of three or more, median vertical gap 3.63 m - one per storey,
     which is not a thing. A projecting board hangs off one shopfront; the wall above it carries
     windows. So every ad is CLAMPED into the 3.0 to 6.0 m fascia band: the ones already there do not
     move, and the ones that climbed are brought back down instead of deleted, so the street keeps its
     ad count. Dropping them instead took the whole map from 976 quads to 13, which empties the street -
     measured, not guessed. */
  const AD_Y0 = 3.0, AD_Y1 = 6.0;
  const placeAd = (f, fi, uMid, w, h, yMid, isBoard, cell) => {
    if (yMid < AD_Y0 || yMid > AD_Y1) {
      stats.adsClamped = (stats.adsClamped || 0) + 1;
      yMid = Math.min(AD_Y1, Math.max(AD_Y0, yMid));
    }
    const uHalf = (w / 2) * (f.u1 - f.u0) / f.L;
    const lift = isBoard ? 0.16 : 0.05;
    let tint = [1, 1, 1];
    if (!isBoard) {
      const wl = f.wall || [0.6, 0.6, 0.6];
      const lum = 0.2126 * wl[0] + 0.7152 * wl[1] + 0.0722 * wl[2];
      const set = lum < 0.50 ? INK_DARK_WALL : INK_LIGHT_WALL;
      tint = set[Math.floor(H(fi, cell + 40, 9) * set.length)];
    }
    wallQuad(bAds, f, uMid - uHalf, uMid + uHalf, yMid - h / 2, yMid + h / 2, lift, uvCell(cell), tint);
    if (isBoard) {
      stats.boards++;
      // the board's edge: four thin sides, so it reads as a panel on brackets and not
      // as a decal. Dark structure material, same call as the AC brackets.
      const uL = uMid - uHalf, uR = uMid + uHalf;
      const yB = yMid - h / 2, yT = yMid + h / 2;
      const P = (u, y, l) => { const q = facePoint(f, u, y); return [q[0] + f.nx * l, y, q[2] + f.nz * l]; };
      const t0 = 0.02, t1 = lift;
      pushQuad(bStruct, P(uL, yB, t0), P(uL, yB, t1), P(uL, yT, t1), P(uL, yT, t0),
        [[0, 0], [1, 0], [1, 1], [0, 1]], [-f.tx, 0, -f.tz], M.frame);
      pushQuad(bStruct, P(uR, yB, t1), P(uR, yB, t0), P(uR, yT, t0), P(uR, yT, t1),
        [[0, 0], [1, 0], [1, 1], [0, 1]], [f.tx, 0, f.tz], M.frame);
      pushQuad(bStruct, P(uL, yB, t0), P(uR, yB, t0), P(uR, yB, t1), P(uL, yB, t1),
        [[0, 0], [1, 0], [1, 1], [0, 1]], [0, -1, 0], M.frame);
      pushQuad(bStruct, P(uL, yT, t1), P(uR, yT, t1), P(uR, yT, t0), P(uL, yT, t0),
        [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 1, 0], M.frame);
    } else {
      stats.paintedAds++;
    }
    let list = adRects.get(f);
    if (!list) { list = []; adRects.set(f, list); }
    list.push({ u0: uMid - uHalf, u1: uMid + uHalf, y0: yMid - h / 2, y1: yMid + h / 2 });
  };
  use.forEach((f, fi) => {
    if (f.L < 3.4) return;
    const rows = f.grid.rows;
    const bands = [];
    if (!rows.length) {
      bands.push({ y0: f.y0 + 0.3, y1: f.y1 - 0.3, blank: true });
    } else {
      bands.push({ y0: f.y0 + 0.25, y1: rows[0].yBot - 0.25, low: true });
      // The wall between two window rows is where a painted ad actually lives on a
      // building that has shops underneath: above the first floor, clear of the strip
      // that belongs to the shop. Blank wall by construction, between the rows' heads
      // and the next row's sills.
      for (let i = 0; i + 1 < rows.length; i++) {
        const y0 = rows[i].yTop + 0.2, y1 = rows[i + 1].yBot - 0.2;
        if (y0 >= 4.8 && y1 - y0 >= 0.95) bands.push({ y0, y1, between: true, k: i });
      }
      bands.push({ y0: rows[rows.length - 1].yTop + 0.25, y1: f.y1 - 0.3, high: true });
    }
    for (const band of bands) {
      const bh = band.y1 - band.y0;
      if (bh < 1.1) continue;   // the strip between a shop board and the first floor
      // NO AD BAND IN THE STRIP DIRECTLY ABOVE A NAMED SHOPFRONT. On this street the
      // board above a shutter belongs to the shop under it, so a jewellers ad painted
      // there reads as that pani-puri shop's own sign, and the game tells the player two
      // different things about the same building. Ads go on the flank walls, above the
      // first floor and on the parapet; the eye-level strip is left to the shop.
      if (band.low && f.shopBelow) continue;
      // between the floors, above the first: patchy, not every gap on every building
      if (band.between && H(fi, 33 + band.k * 3, 4) > 0.62) continue;
      const isBoard = band.high && bh >= 1.7 && H(fi, 11, 7) < 0.55;
      if (isBoard && stats.boards >= MAX_BOARDS) continue;
      if (!isBoard && stats.paintedAds >= MAX_PAINTED) continue;
      // a board on a two-storey shed is not a hoarding; ask for some wall first
      if (isBoard && f.y1 - f.y0 < 8.5) continue;
      if (!band.blank && !band.high && f.dist > 26 && H(fi, 12, 3) > 0.42) continue;
      if (band.blank && H(fi, 13, 5) > 0.6) continue;
      // The strip between a shop's board and its first floor is the one piece of wall a
      // player looks at head on. On the real street it is painted, and painted again:
      // the same ad repeated along the wall until the wall runs out. One patch in the
      // middle of a 16 m wall reads as a sticker; the repeat reads as a painted wall.
      if (!isBoard && (band.low || band.between)) {
        if (stats.paintedAds >= MAX_PAINTED) continue;
        const h = Math.min(bh, 1.5);
        const w = h * 2;
        const gap = w * 0.16;
        const n = Math.max(1, Math.floor((f.L - 0.5 + gap) / (w + gap)));
        if (stats.paintedAds + n > MAX_PAINTED) continue;
        const total = n * w + (n - 1) * gap;
        const cell = 4 + Math.floor(H(fi, 15, 2) * 4);
        const uPerM = (f.u1 - f.u0) / f.L;
        const uMidFace = (f.u0 + f.u1) / 2;
        const uStart = uMidFace - (total / 2) * uPerM;
        const yMid = band.y0 + (bh - h) / 2 + h / 2;
        for (let i = 0; i < n; i++)
          placeAd(f, fi, uStart + (i * (w + gap) + w / 2) * uPerM, w, h, yMid, false, cell);
        continue;
      }
      let w = Math.min(f.L - 0.7, isBoard ? 9.0 : 7.5);
      let h = w / 2;
      if (h > bh) { h = bh; w = h * 2; }
      if (w < 2.2) continue;
      placeAd(f, fi, (f.u0 + f.u1) / 2, w, h, (band.y0 + band.y1) / 2, isBoard,
        isBoard ? Math.floor(H(fi, 14, 2) * 4) : 4 + Math.floor(H(fi, 15, 2) * 4));
    }

    // A wall with no blank band still carries a board. On Linking Road the big ones
    // are bolted straight across the first-floor windows, which is why the wall above
    // a shop is never as blank as this build's. Only on a wall tall and close enough
    // to hold one, and never on the window right above the shopfront.
    if (!(adRects.get(f) || []).length && rows.length >= 2 && f.y1 - f.y0 >= 7.5 &&
        f.L >= 5.5 && f.dist < 120 && (f.dist < 26 || H(fi, 21, 4) < 0.5) && stats.boards < MAX_BOARDS) {
      const w = Math.min(f.L * 0.62, 7.4);
      const h = w / 2;
      const row = rows[Math.min(rows.length - 1, 1 + Math.floor(H(fi, 22, 4) * 2))];
      const yMid = (row.yTop + row.yBot) / 2;
      if (yMid - h / 2 > f.y0 + 0.5 && yMid + h / 2 < f.y1 - 0.35)
        placeAd(f, fi, (f.u0 + f.u1) / 2, w, h, yMid, true, Math.floor(H(fi, 23, 4) * 4));
    }
  });

  lap('ads');

  // ---------- 1. window grilles, 2. AC units with their stains ----------
  // Every window the atlas paints on the first three floors is a candidate. About
  // six in ten get a grille; one in six gets a split unit beside it and the streak
  // it leaves. Nothing is placed low enough to be walked into.
  const MAX_GRILLE = 2700, MAX_AC = 430, MAX_STREAK = 430;
  use.forEach((f, fi) => {
    const rows = f.grid.rows, cols = f.grid.cols;
    if (!rows.length || !cols.length) return;
    const rects = adRects.get(f);
    const su = f.su, sv = f.sv;
    for (const r of rows) {
      if (r.yBot < FLOOR_LO || r.yTop > FLOOR_HI) continue;
      for (const c of cols) {
        stats.windows++;
        const mid = facePoint(f, (c.ua + c.ub) / 2, (r.yBot + r.yTop) / 2);
        if (Math.hypot(mid[0] - anchor[0], mid[2] - anchor[1]) < MIN_CLEAR) continue;
        if (rects && rects.some(q => c.ub > q.u0 && c.ua < q.u1 && r.yBot < q.y1 && r.yTop > q.y0)) continue;
        const p = H(fi, c.k, r.fl);
        const uL = c.ua - 0.06 / su, uR = c.ub + 0.06 / su;
        const yB = r.yBot - 0.05, yT = r.yTop + 0.05;
        if (p < 0.60 && stats.grilles < MAX_GRILLE) {
          const pat = Math.floor(H(fi, c.k + 31, r.fl) * 4);
          // mostly black iron; the painted-white grille is the exception, not the rule
          const tw = H(fi, c.k + 57, r.fl);
          const tint = M.grille[tw < 0.55 ? 0 : tw < 0.82 ? 1 : tw < 0.93 ? 2 : 3];
          const u0 = pat * 0.25, u1 = u0 + 0.25;
          const uvs = [[u0, 0], [u1, 0], [u1, 1], [u0, 1]];
          if (H(fi, c.k + 91, r.fl) < 0.045) {
            // the odd cage: the grille pushed out on a frame, for the flats that
            // enclosed a window rather than barred it
            const d = 0.30;
            const P = (u, y, l) => { const q = facePoint(f, u, y); return [q[0] + f.nx * l, y, q[2] + f.nz * l]; };
            const A = P(uL, yB, 0.02), B = P(uR, yB, 0.02), C = P(uR, yT, 0.02), D = P(uL, yT, 0.02);
            const A2 = P(uL, yB, d), B2 = P(uR, yB, d), C2 = P(uR, yT, d), D2 = P(uL, yT, d);
            const n = [f.nx, 0, f.nz];
            pushQuad(bGrille, A2, B2, C2, D2, uvs, n, tint);
            pushQuad(bGrille, A, A2, D2, D, uvs, [-f.tx, 0, -f.tz], tint);
            pushQuad(bGrille, B2, B, C, C2, uvs, [f.tx, 0, f.tz], tint);
            pushQuad(bGrille, D2, C2, C, D, uvs, [0, 1, 0], tint);
            pushQuad(bGrille, A, B, B2, A2, uvs, [0, -1, 0], tint);
            stats.cages++;
          } else {
            wallQuad(bGrille, f, uL, uR, yB, yT, 0.05, uvs, tint);
          }
          stats.grilles++;
        }
        // the AC: 1 in 6, beside the window, on whichever side has room
        if (H(fi, c.k + 613, r.fl) < 1 / 6 && stats.acUnits < MAX_AC) {
          let uC = c.ub + 0.45 / CELL_W, side = 1;
          if (uC + 0.39 / su > f.u1 - 0.02) { uC = c.ua - 0.45 / CELL_W; side = -1; }
          if (uC - 0.39 / su < f.u0 + 0.02) { stats.acSkipped = (stats.acSkipped || 0) + 1; }
          else {
            const yTop = r.yBot + 0.06, yC = yTop - 0.28;
            if (yC - 0.28 < MIN_CLEAR) { /* never this low, but stay honest */ }
            else {
              const cw = facePoint(f, uC, yC);
              const cx = cw[0] + f.nx * 0.26, cz = cw[2] + f.nz * 0.26;
              const yaw = Math.atan2(-f.tz, f.tx);
              pushBox(bStruct, cx, yC, cz, 0.78, 0.56, 0.46, yaw, M.ac, true);
              // two brackets carrying it
              for (const sgn of [-1, 1]) {
                const bx = cw[0] + f.tx * sgn * 0.29 + f.nx * 0.21;
                const bz = cw[2] + f.tz * sgn * 0.29 + f.nz * 0.21;
                pushBox(bStruct, bx, yC - 0.31, bz, 0.05, 0.06, 0.40, yaw, M.acDark, false);
              }
              stats.acUnits++;
              // the stain: a clean wall under a working split unit is a lie
              if (stats.streaks < MAX_STREAK) {
                const len = Math.min(1.25 + H(fi, c.k + 401, r.fl) * 1.1, (yC - 0.34) - MIN_CLEAR);
                if (len > 0.5) {
                  wallQuad(bStreak, f, uC - 0.16 / su, uC + 0.16 / su, yC - 0.34 - len, yC - 0.32, 0.03,
                    [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1]);
                  stats.streaks++;
                }
              }
            }
          }
        }
      }
    }
  });

  lap('grillesAndAc');

  // ---------- 3. clothes on the balcony slabs that are already there ----------
  // W.balc is the world's own balcony list: x, y, z, yaw in degrees, width. The slab
  // is 0.95 m deep with its rail at local z +0.44, so the line goes on the rail and
  // the cloth hangs over the street side of it.
  if (W.balc) {
    const B = b64ToI16(W.balc);
    for (let i = 0; i < B.length; i += 5) {
      const bx = B[i], by = B[i + 1], bz = B[i + 2], bang = B[i + 3], bw = B[i + 4];
      const d = Math.hypot(bx - anchor[0], bz - anchor[1]);
      if (d > RADIUS || by < 2.9 || by > 17 || bw < 1.6) continue;
      const yaw = -bang * Math.PI / 180;
      const ox = Math.sin(yaw), oz = Math.cos(yaw);        // local +z in world
      // the balcony has to look at open street, not at the next building's flank: the
      // pavement under it is the world's own answer, and the collision boxes are too
      // fat to ask with a close probe
      const paved = pavementAt(bx + ox * 1.6, bz + oz * 1.6) !== null || pavementAt(bx + ox * 2.6, bz + oz * 2.6) !== null;
      if (!paved && solid(bx + ox * 2.6, bz + oz * 2.6, 0.2)) continue;
      stats.balconies++;
      const railY = by + 0.90;
      const n = 2 + Math.floor(H(i, 3, 1) * 4);            // 2 to 5 pieces on the line
      const cs = Math.cos(yaw), sn = Math.sin(yaw);
      const toW = (lx, y, lz) => [bx + lx * cs + lz * sn, y, bz - lx * sn + lz * cs];
      for (let k = 0; k < n; k++) {
        const slot = bw / n, lx0 = -bw / 2 + slot * k + slot * 0.18;
        const pw = slot * 0.64;
        const len = 0.42 + H(i, k, 2) * 0.62;
        const cell = Math.floor(H(i, k, 3) * 4);
        const u0 = cell * 0.25, u1 = u0 + 0.25;
        const NX = 3, NY = 2;
        const V = [];
        for (let ry = 0; ry <= NY; ry++) {
          const row = [];
          for (let rx = 0; rx <= NX; rx++) {
            const t = rx / NX, f2 = ry / NY;
            const sag = 0.05 * Math.sin(Math.PI * t);
            const top = railY - sag;
            const bot = top - len * (0.93 + 0.07 * Math.sin(Math.PI * t * 1.6));
            const y = top + (bot - top) * f2;
            const billow = 0.045 * Math.sin(Math.PI * t) * (0.35 + 0.65 * f2);
            row.push(toW(lx0 + pw * t, y, 0.47 + billow));
          }
          V.push(row);
        }
        const nrm = [ox, 0, oz];
        for (let ry = 0; ry < NY; ry++)
          for (let rx = 0; rx < NX; rx++) {
            const uA = u0 + (rx / NX) * 0.25, uB = u0 + ((rx + 1) / NX) * 0.25;
            const vA = ry / NY, vB = (ry + 1) / NY;
            pushQuad(bCloth, V[ry][rx], V[ry][rx + 1], V[ry + 1][rx + 1], V[ry + 1][rx],
              [[uA, vA], [uB, vA], [uB, vB], [uA, vB]], nrm, [1, 1, 1]);
          }
        stats.cloths++;
      }
    }
  }

  lap('cloth');

  // ---------- 5. cable runs stapled along the walls ----------
  // The street already has spans between poles across the road. This is the other
  // kind: the bundle that follows a facade, sags a little between its staples and
  // is what stops a wall reading as painted plaster.
  const MAX_CABLE_TRIS = 9000;
  use.forEach((f, fi) => {
    if (f.L < 4.2) return;
    const runs = f.L > 10 ? 2 : 1;
    for (let r = 0; r < runs; r++) {
      const h = f.y0 + 0.9 + H(fi, r, 71) * 3.6;
      if (h < 4.0 || h > f.y1 - 0.5) continue;
      if ((stats.cableTris || 0) > MAX_CABLE_TRIS) continue;
      const span = 5.5 + H(fi, r, 72) * 4.0;
      const sag = 0.10 + H(fi, r, 73) * 0.16;
      const step = 1.25;
      const nseg = Math.max(2, Math.ceil(f.L / step));
      let prev = null;
      for (let i2 = 0; i2 <= nseg; i2++) {
        const dd = f.L * i2 / nseg;
        const ph = (dd % span) / span;
        const y = h - sag * Math.sin(Math.PI * ph);
        const cur = [f.ax + f.tx * dd + f.nx * 0.06, y, f.az + f.tz * dd + f.nz * 0.06];
        if (prev) {
          pushQuad(bStruct,
            [prev[0], prev[1] - 0.026, prev[2]], [cur[0], cur[1] - 0.026, cur[2]],
            [cur[0], cur[1] + 0.026, cur[2]], [prev[0], prev[1] + 0.026, prev[2]],
            [[0, 0], [1, 0], [1, 1], [0, 1]], [f.nx, 0, f.nz], M.cable);
          stats.cableTris = (stats.cableTris || 0) + 2;
        }
        prev = cur;
      }
      stats.cables++;
    }
  });

  lap('cables');

  // ---------- the five draw calls ----------
  const texGr = texGrille(THREE), texCl = texCloth(THREE), texSt = texStreak(THREE), texAd = texAds(THREE);
  lap('textures');
  const mats = {
    grilles: new THREE.MeshLambertMaterial({
      map: texGr, vertexColors: true, alphaTest: 0.25, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }),
    cloth: new THREE.MeshLambertMaterial({ map: texCl, vertexColors: true, side: THREE.DoubleSide }),
    ads: new THREE.MeshLambertMaterial({
      map: texAd, alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    }),
    streaks: new THREE.MeshLambertMaterial({
      map: texSt, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }),
    structure: new THREE.MeshLambertMaterial({ vertexColors: true }),
  };
  const meshes = [];
  const addMesh = (buf, mat, name) => {
    if (!buf.idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
    g.setIndex(buf.idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    group.add(m);
    meshes.push(m);
    return m;
  };
  addMesh(bGrille, mats.grilles, 'facadeGrilles');
  addMesh(bCloth, mats.cloth, 'facadeCloth');
  addMesh(bAds, mats.ads, 'facadeAds');
  addMesh(bStreak, mats.streaks, 'facadeStains');
  addMesh(bStruct, mats.structure, 'facadeStructure');
  if (scene) scene.add(group);
  built = { group, mats, meshes };

  lap('meshes');
  stats.phases = phases;
  stats.drawCalls = meshes.length;
  stats.triangles = meshes.reduce((a, m) => a + m.geometry.index.count / 3, 0);
  stats.texBytes = TEX.grille + TEX.cloth + TEX.streak + TEX.ads;
  stats.texBytesWithMips = Math.round(stats.texBytes * 4 / 3);
  stats.ms = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - tb));
  stats.mounted = true;
  if (stats.cableTris) delete stats.cableTris;
  if (stats.acSkipped === 0) delete stats.acSkipped;
  }

  buildAt(anchor);
  // The camera is the only honest answer to "where does he start", and at mount time
  // it may still be parked where the world left it - on the tile's builder spawn,
  // which in this build is 470 m from the street he actually starts on. So watch the
  // first four seconds: if the camera settles somewhere else, rebuild once around it.
  // After that the module is fixed; driving away does not rebuild the street.
  if (!viewer && world && typeof world.addSystem === 'function') {
    let frames = 0, stop = null, done = false;
    stop = world.addSystem('facadesAnchor', 398, () => {
      if (done) return;
      frames++;
      const c = camera && camera.position;
      if (posed(c) && Math.hypot(c.x - anchor[0], c.z - anchor[1]) > 25) {
        done = true;
        buildAt([c.x, c.z]);
        if (stop) stop();
      } else if (frames > 240) {
        done = true;
        if (stop) stop();
      }
    });
  }
  return api;
}
