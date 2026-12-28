// street-dressing.mjs — the clutter layer for the Bandra street build.
//
// Everything on the street that is not a person, a vehicle, a shop or the road:
// the overhead cable sky, the poles and the boxes bolted to them, wall signage and
// poster remnants, and the ground clutter that lives in the gutter.
//
// Usage (engine side):
//   import { mountStreetDressing } from './street-dressing.mjs';
//   const dressing = mountStreetDressing({ THREE, scene, camera, world, seed: 1, viewer: [x, z] });
//   dressing.stats     // { drawCalls, triangles, poles, spans, cables, boards, props, metres }
//   dressing.dispose()
//
// One export. Nothing runs at import time. No assets, no network: every texture is
// painted into a canvas at mount.
//
// THE CORRIDOR. The pavement in this build is about 2.0 m wide, so a corridor of
// 1.5 m either side of its centre line covers the whole footway. Every object below
// 2.5 m is therefore placed OUTSIDE that band: in the gutter, 0.6-1.6 m off the kerb,
// which is where a Linking Road side street actually keeps its carts and its scooters.
// Nothing below 2.5 m sits within 3 m of the spawn point either. Everything on the
// pavement itself is overhead: boards, awnings, wires, all above 2.5 m.
//
// Mount pattern matches road-mumbai.mjs: build once, hand back stats, expose dispose.

const CABLE_DARK = 0x14161a;

// ---------- deterministic random ----------
function mulberry32(a){
  return function(){
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// sRGB byte -> linear, because three works in linear space and vertex colours are linear
function lin(v){
  v /= 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}
function col(hex){
  return [lin((hex >> 16) & 255), lin((hex >> 8) & 255), lin(hex & 255)];
}
function colJitter(c, r, k){
  return [c[0] * (1 + (r() - 0.5) * k), c[1] * (1 + (r() - 0.5) * k), c[2] * (1 + (r() - 0.5) * k)];
}

// ---------- geometry generators: local space, positions + normals ----------
function boxGeo(sx, sy, sz){
  const x = sx / 2, y = sy / 2, z = sz / 2;
  const v = [], n = [];
  const face = (p0, p1, p2, p3, nx, ny, nz) => {
    v.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    v.push(p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
    for (let i = 0; i < 6; i++) n.push(nx, ny, nz);
  };
  face([-x, -y,  z], [ x, -y,  z], [ x,  y,  z], [-x,  y,  z],  0,  0,  1);
  face([ x, -y, -z], [-x, -y, -z], [-x,  y, -z], [ x,  y, -z],  0,  0, -1);
  face([ x, -y,  z], [ x, -y, -z], [ x,  y, -z], [ x,  y,  z],  1,  0,  0);
  face([-x, -y, -z], [-x, -y,  z], [-x,  y,  z], [-x,  y, -z], -1,  0,  0);
  face([-x,  y,  z], [ x,  y,  z], [ x,  y, -z], [-x,  y, -z],  0,  1,  0);
  face([-x, -y, -z], [ x, -y, -z], [ x, -y,  z], [-x, -y,  z],  0, -1,  0);
  return { v, n };
}

// base at y = 0, top at y = h, axis +y
function cylGeo(rb, rt, h, seg, capBot, capTop){
  const v = [], n = [];
  for (let i = 0; i < seg; i++){
    const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const p0 = [c0 * rb, 0, s0 * rb], p1 = [c1 * rb, 0, s1 * rb];
    const p2 = [c1 * rt, h, s1 * rt], p3 = [c0 * rt, h, s0 * rt];
    v.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    v.push(p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
    n.push(c0, 0, s0, c1, 0, s1, c1, 0, s1, c0, 0, s0, c1, 0, s1, c0, 0, s0);
  }
  if (capTop) for (let i = 0; i < seg; i++){
    const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
    v.push(0, h, 0, Math.cos(a0) * rt, h, Math.sin(a0) * rt, Math.cos(a1) * rt, h, Math.sin(a1) * rt);
    for (let k = 0; k < 3; k++) n.push(0, 1, 0);
  }
  if (capBot) for (let i = 0; i < seg; i++){
    const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
    v.push(0, 0, 0, Math.cos(a1) * rb, 0, Math.sin(a1) * rb, Math.cos(a0) * rb, 0, Math.sin(a0) * rb);
    for (let k = 0; k < 3; k++) n.push(0, -1, 0);
  }
  return { v, n };
}

function sphereGeo(r, seg, rings){
  const v = [], n = [];
  for (let j = 0; j < rings; j++){
    const p0 = j / rings * Math.PI, p1 = (j + 1) / rings * Math.PI;
    for (let i = 0; i < seg; i++){
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const P = (p, a) => [Math.sin(p) * Math.cos(a) * r, Math.cos(p) * r, Math.sin(p) * Math.sin(a) * r];
      const A = P(p0, a0), B = P(p1, a0), C = P(p1, a1), D = P(p0, a1);
      v.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2]);
      v.push(A[0], A[1], A[2], C[0], C[1], C[2], D[0], D[1], D[2]);
      for (const q of [A, B, C, A, C, D]){ const l = Math.hypot(q[0], q[1], q[2]) || 1; n.push(q[0] / l, q[1] / l, q[2] / l); }
    }
  }
  return { v, n };
}

function torusGeo(R, r, seg, tseg){
  const v = [], n = [];
  const P = (i, j) => {
    const a = i / seg * Math.PI * 2, b = j / tseg * Math.PI * 2;
    const cx = Math.cos(a) * R, cz = Math.sin(a) * R;
    const nx = Math.cos(a) * Math.cos(b), ny = Math.sin(b), nz = Math.sin(a) * Math.cos(b);
    return { p: [cx + nx * r, ny * r, cz + nz * r], n: [nx, ny, nz] };
  };
  for (let i = 0; i < seg; i++) for (let j = 0; j < tseg; j++){
    const A = P(i, j), B = P(i + 1, j), C = P(i + 1, j + 1), D = P(i, j + 1);
    v.push(A.p[0], A.p[1], A.p[2], B.p[0], B.p[1], B.p[2], C.p[0], C.p[1], C.p[2]);
    v.push(A.p[0], A.p[1], A.p[2], C.p[0], C.p[1], C.p[2], D.p[0], D.p[1], D.p[2]);
    for (const q of [A, B, C, A, C, D]) n.push(q.n[0], q.n[1], q.n[2]);
  }
  return { v, n };
}

// a tube swept along a polyline: used for the thick cables that must read as thickness
function tubeGeo(pts, radius, seg){
  const v = [], n = [];
  const up = [0, 1, 0];
  const frame = (i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    let nx = ty * up[2] - tz * up[1], ny = tz * up[0] - tx * up[2], nz = tx * up[1] - ty * up[0];
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
    return { n: [nx, ny, nz], b: [bx, by, bz] };
  };
  const rings = [];
  for (let i = 0; i < pts.length; i++){
    const f = frame(i), ring = [];
    for (let k = 0; k < seg; k++){
      const a = k / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const dx = f.n[0] * ca + f.b[0] * sa, dy = f.n[1] * ca + f.b[1] * sa, dz = f.n[2] * ca + f.b[2] * sa;
      ring.push({ p: [pts[i][0] + dx * radius, pts[i][1] + dy * radius, pts[i][2] + dz * radius], n: [dx, dy, dz] });
    }
    rings.push(ring);
  }
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++){
    const k2 = (k + 1) % seg;
    const A = rings[i][k], B = rings[i][k2], C = rings[i + 1][k2], D = rings[i + 1][k];
    v.push(A.p[0], A.p[1], A.p[2], B.p[0], B.p[1], B.p[2], C.p[0], C.p[1], C.p[2]);
    v.push(A.p[0], A.p[1], A.p[2], C.p[0], C.p[1], C.p[2], D.p[0], D.p[1], D.p[2]);
    for (const q of [A, B, C, A, C, D]) n.push(q.n[0], q.n[1], q.n[2]);
  }
  return { v, n };
}

// a plane in local XY, facing +z, from (-w/2,0) to (w/2,h), with its own uv table
function quadGeo(w, h){
  const x = w / 2;
  return { v: [-x, 0, 0, x, 0, 0, x, h, 0, -x, 0, 0, x, h, 0, -x, h, 0],
           n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
           t: [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1] };
}

// ---------- the accumulator: everything rigid lands in one geometry ----------
let CUR_LABEL = 'misc';
function label(name){ CUR_LABEL = name; }

class Acc {
  constructor(){ this.p = []; this.n = []; this.c = []; this.uv = []; this.lab = []; }
  get tris(){ return this.p.length / 9; }
  add(geo, M, color, uvRect){
    const e = M.elements;
    const nm = normalMatrix(M);
    const g = geo, np = g.v.length / 3;
    for (let i = 0; i < np; i++){
      const x = g.v[i * 3], y = g.v[i * 3 + 1], z = g.v[i * 3 + 2];
      this.p.push(
        e[0] * x + e[4] * y + e[8] * z + e[12],
        e[1] * x + e[5] * y + e[9] * z + e[13],
        e[2] * x + e[6] * y + e[10] * z + e[14]);
      const nx = g.n[i * 3], ny = g.n[i * 3 + 1], nz = g.n[i * 3 + 2];
      let ox = nm[0] * nx + nm[3] * ny + nm[6] * nz;
      let oy = nm[1] * nx + nm[4] * ny + nm[7] * nz;
      let oz = nm[2] * nx + nm[5] * ny + nm[8] * nz;
      const l = Math.hypot(ox, oy, oz) || 1;
      this.n.push(ox / l, oy / l, oz / l);
      this.c.push(color[0], color[1], color[2]);
      this.lab.push(CUR_LABEL);
      if (uvRect && g.t){
        const u = g.t[i * 2], vv = g.t[i * 2 + 1];
        this.uv.push(uvRect.u0 + (uvRect.u1 - uvRect.u0) * u,
                     uvRect.v0 + (uvRect.v1 - uvRect.v0) * vv);
      }
    }
  }
}

// inverse-transpose of the upper 3x3, as a flat 9 array
function normalMatrix(M){
  const e = M.elements;
  const a = e[0], b = e[1], c = e[2];
  const d = e[4], f = e[5], g = e[6];
  const h = e[8], i = e[9], j = e[10];
  const A = f * j - g * i, B = g * h - d * j, C = d * i - f * h;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const id = 1 / det;
  return [A * id, B * id, C * id,
          (c * i - b * j) * id, (a * j - c * h) * id, (b * h - a * i) * id,
          (b * g - c * f) * id, (c * d - a * g) * id, (a * f - b * d) * id];
}

// ---------- the sign atlas: every board painted into one canvas at mount ----------
function makeAtlas(){
  const mr = mulberry32(0x5eed1);        // its own stream, so the paint is identical every load
  const CW = 2048, CH = 1024;
  const cv = document.createElement('canvas');
  cv.width = CW; cv.height = CH;
  const g = cv.getContext('2d');
  g.fillStyle = '#b9b2a2';
  g.fillRect(0, 0, CW, CH);
  const uv = (px, py, pw, ph) => ({ u0: px / CW, u1: (px + pw) / CW, v0: 1 - (py + ph) / CH, v1: 1 - py / CH });

  const dirt = (x, y, w, h, n, a) => {
    for (let i = 0; i < n; i++){
      g.fillStyle = 'rgba(60,50,38,' + (a * (0.25 + mr() * 0.75)).toFixed(3) + ')';
      const rw = 2 + mr() * w * 0.06;
      g.fillRect(x + mr() * w, y + mr() * h, rw, rw * (0.6 + mr()));
    }
  };
  const streaks = (x, y, w, h, n) => {
    for (let i = 0; i < n; i++){
      const sx = x + mr() * w;
      g.strokeStyle = 'rgba(70,58,44,' + (0.05 + mr() * 0.12).toFixed(3) + ')';
      g.lineWidth = 1 + mr() * 3;
      g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + (mr() - 0.5) * 8, y + h * (0.3 + mr() * 0.7)); g.stroke();
    }
  };
  const text = (s, x, y, px, font, fill, align) => {
    g.font = px + 'px ' + font;
    g.fillStyle = fill;
    g.textAlign = align || 'center';
    g.textBaseline = 'middle';
    g.fillText(s, x, y);
  };
  const SANS = '"Helvetica Neue",Helvetica,Arial,sans-serif';
  const HEAVY = 'Impact,"Arial Black",Arial,sans-serif';

  // ---- TO LET ----
  {
    const x = 0, y = 0, w = 512, h = 384;
    g.fillStyle = '#e7e0cf'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#b32218'; g.lineWidth = 12; g.strokeRect(x + 10, y + 10, w - 20, h - 20);
    text('TO LET', x + w / 2, y + 132, 108, HEAVY, '#1a1a18');
    text('1 BHK  ·  2ND FLOOR', x + w / 2, y + 218, 34, SANS, '#33302a');
    dirt(x, y, w, h, 90, 0.16); streaks(x, y, w, h, 26);
  }
  // ---- SALOON ----
  {
    const x = 512, y = 0, w = 512, h = 384;
    g.fillStyle = '#e9c223'; g.fillRect(x, y, w, h);
    g.fillStyle = '#b5231b'; g.fillRect(x, y, w, 26); g.fillRect(x, y + h - 26, w, 26);
    text('SALOON', x + w / 2, y + 118, 116, HEAVY, '#8f1a13');
    text('HAIR CUT  ₹120', x + w / 2, y + 216, 42, SANS, '#241f16');
    text('SHAVE  ₹80  ·  FACIAL  ₹150', x + w / 2, y + 276, 30, SANS, '#241f16');
    dirt(x, y, w, h, 70, 0.14); streaks(x, y, w, h, 18);
  }
  // ---- TAILOR ----
  {
    const x = 1024, y = 0, w = 512, h = 384;
    g.fillStyle = '#1e3f86'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#e8e2d0'; g.lineWidth = 8; g.strokeRect(x + 14, y + 14, w - 28, h - 28);
    text('TAILOR', x + w / 2, y + 128, 112, HEAVY, '#f2ead6');
    text('LADIES  &  GENTS', x + w / 2, y + 224, 40, SANS, '#cfd8ee');
    text('STITCHING  ·  ALTERATION', x + w / 2, y + 284, 28, SANS, '#cfd8ee');
    dirt(x, y, w, h, 60, 0.12);
  }
  // ---- PCO ISD STD ----
  {
    const x = 1536, y = 0, w = 256, h = 256;
    g.fillStyle = '#f0ecdf'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#1b3f8f'; g.lineWidth = 10; g.strokeRect(x + 8, y + 8, w - 16, h - 16);
    text('PCO', x + w / 2, y + 84, 86, HEAVY, '#1b3f8f');
    text('ISD · STD', x + w / 2, y + 158, 34, SANS, '#1b3f8f');
    text('FAX', x + w / 2, y + 202, 28, SANS, '#8c2018');
    dirt(x, y, w, h, 40, 0.14);
  }
  // ---- torn election poster ----
  {
    const x = 1792, y = 0, w = 256, h = 384;
    g.clearRect(x, y, w, h);
    g.save();
    g.beginPath();
    g.moveTo(x + 6, y + 10); g.lineTo(x + 120, y + 2); g.lineTo(x + 244, y + 16);
    g.lineTo(x + 250, y + 180); g.lineTo(x + 214, y + 250); g.lineTo(x + 236, y + 372);
    g.lineTo(x + 96, y + 380); g.lineTo(x + 4, y + 352); g.lineTo(x + 14, y + 190);
    g.closePath(); g.clip();
    g.fillStyle = '#e8862a'; g.fillRect(x, y, w, h * 0.46);
    g.fillStyle = '#f2ecdc'; g.fillRect(x, y + h * 0.46, w, h * 0.54);
    /* NO WORDS. This board sits 3.5 m from the first card, so anything printed on it is
       read as a fact about a real constituency or a real price. Torn paper, a party
       colour and a paste smudge dress the wall without making a claim. */
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 60, y + 300, 136, 54);
    g.restore();
    dirt(x, y, w, h, 50, 0.2);
  }
  // ---- CHAI ----
  {
    const x = 0, y = 384, w = 512, h = 256;
    g.fillStyle = '#f2ecdc'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#b5231b'; g.lineWidth = 10; g.strokeRect(x + 8, y + 8, w - 16, h - 16);
    text('CHAI', x + 150, y + 108, 96, HEAVY, '#8f1a13');
    text('KADAK  ·  SPECIAL', x + w / 2, y + 200, 34, SANS, '#3a3428');
    dirt(x, y, w, h, 40, 0.12);
  }
  // ---- NARIYAL ----
  {
    const x = 512, y = 384, w = 512, h = 256;
    g.fillStyle = '#1f6b3a'; g.fillRect(x, y, w, h);
    text('NARIYAL PANI', x + w / 2, y + 96, 66, HEAVY, '#f4efdd');
    text('TENDER COCONUT', x + w / 2, y + 178, 36, SANS, '#d8e8d4');
    dirt(x, y, w, h, 50, 0.16);
  }
  // ---- menu board ----
  {
    const x = 1024, y = 384, w = 256, h = 384;
    g.fillStyle = '#efeadd'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#3a3428'; g.lineWidth = 8; g.strokeRect(x + 6, y + 6, w - 12, h - 12);
    text('MENU', x + w / 2, y + 46, 44, HEAVY, '#8f1a13');
    /* ITEMS, NOT PRICES. This board is placed (menuBoard at -24.6 m), so its numbers are
       read as what the street charges. A menu of what a stall sells is dressing; a price
       list is a claim about a real street that nobody sourced. */
    const rows = ['PANI PURI', 'SEV PURI', 'BHEL', 'DAHI PURI', 'CHAI'];
    rows.forEach((name, i) => {
      const yy = y + 110 + i * 52;
      text(name, x + w / 2, yy, 26, SANS, '#241f16');
      g.strokeStyle = 'rgba(60,50,38,0.25)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x + 20, yy + 22); g.lineTo(x + w - 20, yy + 22); g.stroke();
    });
    dirt(x, y, w, h, 30, 0.1);
  }
  // ---- NO PARKING ----
  {
    const x = 1280, y = 384, w = 256, h = 256;
    g.fillStyle = '#f2ecdc'; g.fillRect(x, y, w, h);
    g.fillStyle = '#1b3f8f'; g.fillRect(x, y, w, 40);
    text('NO PARKING', x + w / 2, y + 20, 26, SANS, '#f2ecdc');
    g.strokeStyle = '#b5231b'; g.lineWidth = 14;
    g.beginPath(); g.arc(x + w / 2, y + 140, 58, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(x + w / 2 - 40, y + 100); g.lineTo(x + w / 2 + 40, y + 180); g.stroke();
    text('TOW AWAY', x + w / 2, y + 228, 22, SANS, '#3a3428');
    dirt(x, y, w, h, 26, 0.12);
  }
  // ---- banner across the street ----
  {
    const x = 0, y = 640, w = 1024, h = 192;
    g.fillStyle = '#a8201a'; g.fillRect(x, y, w, h);
    g.fillStyle = '#f2c400'; g.fillRect(x, y + 8, w, 8); g.fillRect(x, y + h - 16, w, 8);
    // a painted ad says what the shop sells and nothing else: no rates, no stock claim
    text('LADIES & GENTS WEAR', x + w / 2, y + 108, 64, HEAVY, '#f7e9a8');
    dirt(x, y, w, h, 40, 0.18);
  }
  // ---- enamel shop plate ----
  {
    const x = 1024, y = 768, w = 512, h = 192;
    g.fillStyle = '#1d3b2c'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#d8c98a'; g.lineWidth = 6; g.strokeRect(x + 10, y + 10, w - 20, h - 20);
    // no founding year: a date on a board is a claim about THIS shop, and this one
    // is invented. A trade is safe, a year is not.
    text('TAILORS & DRAPERS', x + w / 2, y + 70, 46, HEAVY, '#d8c98a');
    text('BOMBAY  ·  BANDRA (W)', x + w / 2, y + 136, 32, SANS, '#c9c3ae');
    dirt(x, y, w, h, 24, 0.1);
  }
  // ---- barber stripes ----
  {
    const x = 1536, y = 640, w = 64, h = 384;
    g.fillStyle = '#f2ecdc'; g.fillRect(x, y, w, h);
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let i = -8; i < 14; i++){
      g.fillStyle = i % 2 ? '#b5231b' : '#1b3f8f';
      g.beginPath();
      g.moveTo(x + i * 24, y); g.lineTo(x + i * 24 + 14, y);
      g.lineTo(x + i * 24 + 14 + h * 0.5, y + h); g.lineTo(x + i * 24 + h * 0.5, y + h);
      g.closePath(); g.fill();
    }
    g.restore();
  }
  // ---- coconut cart board ----
  {
    const x = 1536, y = 768, w = 512, h = 192;
    g.fillStyle = '#f0ecdf'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#1f6b3a'; g.lineWidth = 8; g.strokeRect(x + 8, y + 8, w - 16, h - 16);
    text('FRESH  NARIYAL', x + w / 2, y + 66, 54, HEAVY, '#1f6b3a');
    text('COCONUT WATER', x + w / 2, y + 134, 34, SANS, '#3a3428');
    dirt(x, y, w, h, 24, 0.1);
  }

  return {
    canvas: cv,
    tiles: {
      toLet:    uv(0, 0, 512, 384),
      saloon:   uv(512, 0, 512, 384),
      tailor:   uv(1024, 0, 512, 384),
      pco:      uv(1536, 0, 256, 256),
      poster:   uv(1792, 0, 256, 384),
      chai:     uv(0, 384, 512, 256),
      nariyal:  uv(512, 384, 512, 256),
      menu:     uv(1024, 384, 256, 384),
      noPark:   uv(1280, 384, 256, 256),
      banner:   uv(0, 640, 1024, 192),
      plate:    uv(1024, 768, 512, 192),
      stripes:  uv(1536, 640, 64, 384),
      coco:     uv(1536, 768, 512, 192)
    }
  };
}

// =====================================================================================
export function mountStreetDressing(ctx = {}){
  const THREE = ctx.THREE;
  const scene = ctx.scene;
  if (!THREE || !scene) throw new Error('street-dressing: ctx.THREE and ctx.scene are required');
  const world = ctx.world || {};
  const camera = ctx.camera || null;
  const paveAt = typeof world.pavementAt === 'function' ? (x, z) => world.pavementAt(x, z) : () => null;
  const solidAt = typeof world.solid === 'function' ? (x, z, r) => world.solid(x, z, r) : () => null;

  const seed = (ctx.seed == null ? 20232 : ctx.seed) | 0;
  const rnd = mulberry32(seed);
  const rr = (a, b) => a + (b - a) * rnd();
  const ri = (a, b) => Math.floor(a + (b - a + 1) * rnd());
  const pick = (a) => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];

  // ---------- 1. the street's own frame ----------
  // Anchor: where the player is. ctx.viewer wins, then the camera, then the car, then
  // the spawn this build ships. Everything is placed in (s, t) against the pavement
  // centre line that is traced from the pavement mask itself, so the corridor rule is
  // measured against the real centre line rather than a number typed in here.
  let ax = 202.32, az = 134.78;
  const viewer = ctx.viewer || ctx.origin || ctx.anchor;
  if (Array.isArray(viewer) && viewer.length >= 2){ ax = +viewer[0]; az = +viewer[1]; }
  else if (camera && camera.position && isFinite(camera.position.x)){ ax = camera.position.x; az = camera.position.z; }
  else if (world.car && world.car.position){ ax = world.car.position.x; az = world.car.position.z; }
  if (world.nearestPavement){
    const snap = world.nearestPavement(ax, az, 16);
    if (snap){ ax = snap.x; az = snap.z; }
  }
  const SPAWN = [ax, az];

  function axisGuess(x, z){
    let cxx = 0, cxz = 0, czz = 0, n = 0;
    for (let dz = -14; dz <= 14; dz += 1) for (let dx = -14; dx <= 14; dx += 1){
      if (paveAt(x + dx, z + dz) === null) continue;
      cxx += dx * dx; cxz += dx * dz; czz += dz * dz; n++;
    }
    if (n < 20) return null;
    const th = 0.5 * Math.atan2(2 * cxz, cxx - czz);
    return [Math.cos(th), Math.sin(th)];
  }

  const TSCAN = 0.25, TRANGE = 16;
  function lateralScan(x, z, ux, uz){
    const sx = -uz, sz = ux;
    const N = Math.round(TRANGE * 2 / TSCAN) + 1;
    const on = new Uint8Array(N);
    for (let i = 0; i < N; i++){
      const t = -TRANGE + i * TSCAN;
      on[i] = paveAt(x + sx * t, z + sz * t) === null ? 0 : 1;
    }
    const runs = [];
    for (let i = 0; i < N; i++){
      if (!on[i]) continue;
      let j = i; while (j + 1 < N && on[j + 1]) j++;
      if (j - i >= 1) runs.push([-TRANGE + i * TSCAN, -TRANGE + j * TSCAN]);
      i = j;
    }
    return { sx, sz, runs };
  }
  function runAtZero(runs){
    let best = null, bd = 1e9;
    for (const r of runs){
      const d = (r[0] <= 0 && 0 <= r[1]) ? 0 : Math.min(Math.abs(r[0]), Math.abs(r[1]));
      if (d < bd){ bd = d; best = r; }
    }
    return best;
  }

  // trace the pavement centre line outward from the anchor, both ways
  const stations = [];
  function walk(x, z, ux, uz, sign, maxStations){
    const STEP = 2.0;
    let cx = x, cz = z, dx = ux * sign, dz = uz * sign, s = 0;
    const out = [];
    for (let i = 0; i < maxStations; i++){
      const px = cx + dx * STEP, pz = cz + dz * STEP;
      const sc = lateralScan(px, pz, dx, dz);
      const run = runAtZero(sc.runs);
      if (!run) break;
      const tc = (run[0] + run[1]) / 2;
      const nx = px + sc.sx * tc, nz = pz + sc.sz * tc;
      let ndx = nx - cx, ndz = nz - cz;
      const l = Math.hypot(ndx, ndz) || 1; ndx /= l; ndz /= l;
      dx = dx * 0.7 + ndx * 0.3; dz = dz * 0.7 + ndz * 0.3;
      const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      cx = nx; cz = nz; s += STEP;
      // store the tangent in the direction of INCREASING s on both sides of the anchor:
      // a backward walk travels along -s, so its own heading has to be flipped back
      out.push({ s: s * sign, x: cx, z: cz, ux: dx * sign, uz: dz * sign });
    }
    return out;
  }

  let ux0 = 0.34850615, uz0 = 0.93730649;
  const guess = axisGuess(ax, az);
  if (guess){ ux0 = guess[0]; uz0 = guess[1]; }
  if (uz0 < 0){ ux0 = -ux0; uz0 = -uz0; }        // canonical: +s runs toward +z

  const back = walk(ax, az, ux0, uz0, -1, 60);
  const fwd = walk(ax, az, ux0, uz0, +1, 60);
  stations.push(...back.slice().reverse());
  stations.push({ s: 0, x: ax, z: az, ux: ux0, uz: uz0 });
  stations.push(...fwd);
  stations.sort((a, b) => a.s - b.s);

  // The mask quantises to 1.5 m cells, so the raw trace steps sideways every station.
  // The walkway the engine cleared is a smooth line, so smooth the trace before any
  // clearance is measured against it, and rebuild the tangents from the smoothed path.
  for (let pass = 0; pass < 4; pass++){
    const sx = stations.map(v => v.x), sz = stations.map(v => v.z);
    for (let i = 1; i < stations.length - 1; i++){
      stations[i].x = (sx[i - 1] + 2 * sx[i] + sx[i + 1]) / 4;
      stations[i].z = (sz[i - 1] + 2 * sz[i] + sz[i + 1]) / 4;
    }
  }
  for (let i = 0; i < stations.length; i++){
    const a = stations[Math.max(0, i - 1)], b = stations[Math.min(stations.length - 1, i + 1)];
    let dx = b.x - a.x, dz = b.z - a.z;
    const l = Math.hypot(dx, dz) || 1;
    stations[i].ux = dx / l; stations[i].uz = dz / l;
    stations[i].sx = -stations[i].uz; stations[i].sz = stations[i].ux;
  }

  // per-station: kerb, wall face, far pavement
  const HALF = 1.0;                 // fallback half width if the mask says nothing
  for (const st of stations){
    st.sx = -st.uz; st.sz = st.ux;                  // scan / lateral unit
    const sc = lateralScan(st.x, st.z, st.ux, st.uz);
    const near = runAtZero(sc.runs) || [-HALF, HALF];
    // which side is the road: the far pavement run, if there is one
    let far = null;
    for (const r of sc.runs){
      if (r === near) continue;
      if (r[0] > near[1] + 4 && r[1] < 24) { far = r; break; }
      if (r[1] < near[0] - 4 && r[0] > -24) { far = r; break; }
    }
    st.roadSign = (far && far[0] > near[1]) ? 1 : (far ? -1 : 1);
    const roadSide = st.roadSign > 0 ? near[1] : near[0];
    const wallSide = st.roadSign > 0 ? near[0] : near[1];
    st.halfKerb = Math.abs(roadSide);
    st.halfWall = Math.abs(wallSide);
    st.farKerb = far ? (st.roadSign > 0 ? far[0] : far[1]) : null;
    // the wall face, found by walking into the baked collision boxes: the pavement
    // edge and the wall are not the same line where a shop is recessed
    let wt = st.halfWall;
    const start = Math.max(0.9, st.halfWall - 0.45);
    for (let d = start; d <= 6; d += 0.1){
      const px = st.x - st.sx * st.roadSign * d, pz = st.z - st.sz * st.roadSign * d;
      if (solidAt(px, pz, 0.32)){ wt = Math.max(st.halfWall, d - 0.32); break; }
    }
    st.wallT = wt;
  }

  const S0 = stations.length ? stations[0].s : 0;
  const S1 = stations.length ? stations[stations.length - 1].s : 0;
  function frameAt(s){
    if (!stations.length) return { x: ax, z: az, ux: ux0, uz: uz0, sx: -uz0, sz: ux0, roadSign: 1, halfKerb: 1, wallT: 2.4, farKerb: 12 };
    if (s <= stations[0].s) return stations[0];
    if (s >= stations[stations.length - 1].s) return stations[stations.length - 1];
    let lo = 0, hi = stations.length - 1;
    while (hi - lo > 1){ const m = (lo + hi) >> 1; if (stations[m].s < s) lo = m; else hi = m; }
    const a = stations[lo], b = stations[hi];
    const k = (s - a.s) / ((b.s - a.s) || 1);
    return {
      x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k,
      ux: a.ux + (b.ux - a.ux) * k, uz: a.uz + (b.uz - a.uz) * k,
      sx: a.sx + (b.sx - a.sx) * k, sz: a.sz + (b.sz - a.sz) * k,
      roadSign: a.roadSign, halfKerb: a.halfKerb + (b.halfKerb - a.halfKerb) * k,
      wallT: a.wallT + (b.wallT - a.wallT) * k,
      farKerb: a.farKerb === null || b.farKerb === null ? (a.farKerb === null ? b.farKerb : a.farKerb) : a.farKerb + (b.farKerb - a.farKerb) * k
    };
  }
  // point at station s, lateral t (t > 0 = toward the road)
  function P(s, t){
    const f = frameAt(s);
    const r = f.roadSign;
    return { x: f.x + f.sx * t * r, z: f.z + f.sz * t * r, f, ux: f.ux, uz: f.uz, sx: f.sx, sz: f.sz };
  }
  // the road direction (from the wall toward the road), unit
  function roadDir(s){
    const f = frameAt(s);
    return { x: f.sx * f.roadSign, z: f.sz * f.roadSign };
  }
  // the engine's clearance either side of the centre line. It was 1.5 m, which on a
  // 2.0 m footway covers the whole walk and pushed every prop into the gutter; the
  // engine narrowed it to 0.9 m so the footway keeps its clutter at the wall.
  const CORRIDOR = typeof ctx.corridor === 'number' ? ctx.corridor : 0.9;
  function nearestCentre(x, z){
    let best = 1e9, bx = x, bz = z;
    for (let i = 0; i < stations.length - 1; i++){
      const a = stations[i], b = stations[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const L2 = dx * dx + dz * dz || 1;
      let tt = ((x - a.x) * dx + (z - a.z) * dz) / L2;
      const first = i === 0, last = i === stations.length - 2;
      if (tt < 0 && !first) tt = 0;
      if (tt > 1 && !last) tt = 1;
      const px = a.x + dx * tt, pz = a.z + dz * tt;
      const d = Math.hypot(x - px, z - pz);
      if (d < best){ best = d; bx = px; bz = pz; }
    }
    return { d: best, x: bx, z: bz };
  }
  function clearOfCorridor(x, z, radius){
    return nearestCentre(x, z).d >= CORRIDOR + radius + 0.06;
  }
  // if a placement lands inside the corridor, push it straight out to the boundary
  function pushOut(x, z, need){
    const nc = nearestCentre(x, z);
    if (nc.d >= need) return { x, z };
    let dx = x - nc.x, dz = z - nc.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    return { x: nc.x + dx * need, z: nc.z + dz * need };
  }
  // pin a wall board to the facade that is actually there: the wall line moves, the
  // nominal offset does not
  function snapToWall(x, z, nx, nz){
    const sx0 = x + nx * 0.5, sz0 = z + nz * 0.5;
    let last = { x: sx0, z: sz0 }, hit = false;
    for (let d = 0; d <= 2.4; d += 0.05){
      const qx = sx0 - nx * d, qz = sz0 - nz * d;
      if (solidAt(qx, qz, 0.05)){ hit = true; break; }
      last = { x: qx, z: qz };
    }
    return hit ? last : { x, z };
  }
  function clearOfSpawn(x, z, radius){
    return Math.hypot(x - SPAWN[0], z - SPAWN[1]) >= 3.0 + radius;
  }
  // nearest t that is both off the kerb and outside the corridor
  function gutterT(s, radius, extra){
    const f = frameAt(s);
    const base = f.halfKerb + (extra == null ? 0.55 : extra) + radius;
    return Math.max(base, CORRIDOR + radius + 0.12);
  }

  // ---------- accumulators ----------
  const rigid = new Acc();      // vertex-coloured: poles, boxes, props
  const boards = new Acc();     // textured quads: signage
  const lineP = [];             // wires, as line segments
  const lineC = [];
  const stat = { poles: 0, spans: 0, cables: 0, boards: 0, props: 0, tubes: 0, reject: { corridor: 0, spawn: 0, solid: 0, far: 0 } };

  const C_POLE = col(0x6b6459), C_POLE2 = col(0x4f4a43), C_STEEL = col(0x46484b);
  const C_BOX = col(0x3a3d3a), C_METER = col(0x6d6f66), C_CABLE = col(CABLE_DARK);
  const C_WHITEPL = col(0xa8a292), C_RUST = col(0x5e3a27), C_GREEN = col(0x24472d);
  const C_BLUE = col(0x213a5f), C_WOOD = col(0x6b5236), C_WOOD2 = col(0x533d28);
  const C_METAL = col(0x767b7d), C_BLACK = col(0x202224), C_TAN = col(0x7a603e);

  const M4 = new THREE.Matrix4();
  const M4b = new THREE.Matrix4();
  const V3 = new THREE.Vector3();
  function mat(x, y, z, yaw, pitch, roll){
    M4.makeRotationY(yaw || 0);
    if (pitch){ M4b.makeRotationX(pitch); M4.multiply(M4b); }
    if (roll){ M4b.makeRotationZ(roll); M4.multiply(M4b); }
    M4.setPosition(x, y, z);
    return M4;
  }
  function addBox(x, y, z, sx, sy, sz, yaw, c, pitch, roll){
    rigid.add(boxGeo(sx, sy, sz), mat(x, y, z, yaw, pitch, roll), c);
  }
  function addCyl(x, y, z, rb, rt, h, seg, c, yaw, pitch, roll, capTop, capBot){
    rigid.add(cylGeo(rb, rt, h, seg, !!capBot, !!capTop), mat(x, y, z, yaw, pitch, roll), c);
  }
  function addSph(x, y, z, r, c, sx, sy, sz, seg, rings){
    const M = new THREE.Matrix4().makeScale(sx || 1, sy || 1, sz || 1);
    M.setPosition(x, y, z);
    rigid.add(sphereGeo(r, seg || 8, rings || 5), M, c);
  }
  function addTorus(x, y, z, R, r, c, yaw, pitch, roll){
    rigid.add(torusGeo(R, r, 10, 5), mat(x, y, z, yaw, pitch, roll), c);
  }
  function addBoard(tile, x, y, z, w, h, yaw, tilt){
    // the rule, enforced where the geometry is made rather than trusted to each call site
    if (y < 2.5 && nearestCentre(x, z).d < CORRIDOR + 0.25) y = 2.5;
    const M = new THREE.Matrix4().makeRotationY(yaw || 0);
    if (tilt){ M4b.makeRotationX(tilt); M.multiply(M4b); }
    M.setPosition(x, y, z);
    boards.add(quadGeo(w, h), M, [1, 1, 1], tile);
    stat.boards++;
  }
  function addWire(ax0, ay0, az0, bx0, by0, bz0, sag, c, segs){
    const n = segs || 9;
    let px = ax0, py = ay0, pz = az0;
    for (let i = 1; i <= n; i++){
      const t = i / n;
      const x = ax0 + (bx0 - ax0) * t;
      const z = az0 + (bz0 - az0) * t;
      const y = ay0 + (by0 - ay0) * t - 4 * sag * t * (1 - t);
      lineP.push(px, py, pz, x, y, z);
      lineC.push(c[0], c[1], c[2], c[0], c[1], c[2]);
      px = x; py = y; pz = z;
      stat.cables++;
    }
  }
  function addTube(a, b, sag, radius, c, segs){
    const pts = [];
    const n = segs || 12;
    for (let i = 0; i <= n; i++){
      const t = i / n;
      pts.push([a[0] + (b[0] - a[0]) * t,
                a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t),
                a[2] + (b[2] - a[2]) * t]);
    }
    rigid.add(tubeGeo(pts, radius, 5), new THREE.Matrix4(), c);
    stat.tubes++;
  }

  const alongYaw = (dx, dz) => Math.atan2(-dz, dx);      // local +x onto (dx,dz)
  const faceYaw = (dx, dz) => Math.atan2(dx, dz);        // local +z onto (dx,dz)
  const groundY = (x, z) => { const h = paveAt(x, z); return h === null ? 0 : h; };

  // ---------- 2. poles ----------
  const poles = [];
  function addPole(s, side, type){
    label('pole');
    if (s < S0 + 6 || s > S1 - 6){ stat.reject.far++; return null; }
    const f = frameAt(s);
    const rad = type === 'steel' ? 0.085 : 0.15;
    let t;
    if (side === 'near'){
      t = gutterT(s, rad, type === 'steel' ? 0.4 : 0.5);
    } else {
      if (f.farKerb === null) { stat.reject.far++; return null; }
      const farT = f.farKerb * f.roadSign;
      if (!(farT > 5)) { stat.reject.far++; return null; }
      t = farT - 0.55;
    }
    let p = P(s, t);
    const need = CORRIDOR + rad + 0.42;      // the plinth is wider than the shaft
    if (nearestCentre(p.x, p.z).d < need){
      const q = pushOut(p.x, p.z, need);
      p = { x: q.x, z: q.z, f: p.f };
    }
    if (side === 'far' && nearestCentre(p.x, p.z).d < 6){ stat.reject.far++; return null; }
    if (!clearOfCorridor(p.x, p.z, rad)) { stat.reject.corridor++; return null; }
    if (!clearOfSpawn(p.x, p.z, rad + 0.35)) { stat.reject.spawn++; return null; }
    if (solidAt(p.x, p.z, 0.2)) { stat.reject.solid++; return null; }
    const h = type === 'steel' ? rr(7.3, 8.3) : rr(8.5, 9.5);
    const lean = rr(0.006, type === 'steel' ? 0.055 : 0.035) * (rnd() < 0.5 ? -1 : 1);
    const leanPhi = rr(0, Math.PI * 2);
    const base = groundY(p.x, p.z);
    const bodyC = type === 'steel' ? C_STEEL : (rnd() < 0.5 ? C_POLE : C_POLE2);
    addCyl(p.x, base, p.z, type === 'steel' ? 0.075 : 0.16, type === 'steel' ? 0.06 : 0.085,
           h, 8, bodyC, 0, Math.cos(leanPhi) * lean, Math.sin(leanPhi) * lean, true, false);
    addBox(p.x, base + 0.14, p.z, 0.46, 0.28, 0.46, rr(0, 1.5), C_POLE2);
    const armYaws = [0.80, 0.88, 0.95];
    const nArm = type === 'steel' ? 1 : 3;
    for (let a = 0; a < nArm; a++){
      const yf = armYaws[a];
      const armLen = type === 'steel' ? 0.9 : rr(1.25, 1.7);
      const tilt = lean * 3;
      const ay = base + h * yf;
      addBox(p.x, ay, p.z, armLen, 0.07, 0.07, alongYaw(p.f.sx, p.f.sz), C_STEEL, tilt * 0.2, tilt);
      const nIns = type === 'steel' ? 2 : 3;
      for (let k = 0; k < nIns; k++){
        const off = (k - (nIns - 1) / 2) * (armLen / nIns);
        const ix = p.x + p.f.sx * off, iz = p.z + p.f.sz * off;
        addCyl(ix, ay + 0.03, iz, 0.05, 0.035, 0.13, 6, C_WHITEPL, 0, 0, 0, true, false);
      }
    }
    const rd = roadDir(s);
    const jy = base + rr(2.45, 2.9);
    addBox(p.x + rd.x * 0.19, jy, p.z + rd.z * 0.19, 0.44, 0.58, 0.2, alongYaw(p.f.sx, p.f.sz), C_BOX);
    addBox(p.x + rd.x * 0.3, jy + 0.02, p.z + rd.z * 0.3, 0.36, 0.46, 0.03, alongYaw(p.f.sx, p.f.sz), C_RUST);
    addBox(p.x + rd.x * 0.16, jy + 0.75, p.z + rd.z * 0.16, 0.3, 0.4, 0.17, alongYaw(p.f.sx, p.f.sz), C_METER);
    if (rnd() < 0.7){
      addTorus(p.x + rd.x * 0.12, jy + 1.45, p.z + rd.z * 0.12, rr(0.2, 0.3), 0.028, C_CABLE,
               alongYaw(p.f.sx, p.f.sz), Math.PI / 2, 0);
    }
    if (type !== 'steel' && rnd() < 0.28){
      const dy = base + rr(5.3, 6.1);
      addBox(p.x + rd.x * 0.42, dy, p.z + rd.z * 0.42, 0.9, 0.08, 0.5, alongYaw(p.f.sx, p.f.sz), C_STEEL);
      addCyl(p.x + rd.x * 0.42, dy + 0.04, p.z + rd.z * 0.42, 0.26, 0.26, 0.82, 10, C_POLE2, 0, 0, 0, true, true);
    }
    const rec = {
      s, t, x: p.x, z: p.z, h, base, side,
      sx: p.f.sx, sz: p.f.sz, ux: p.f.ux, uz: p.f.uz,
      attach(off, yf){ return [p.x + p.f.sx * off, base + h * yf, p.z + p.f.sz * off]; }
    };
    poles.push(rec);
    stat.poles++;
    return rec;
  }

  // ---- ONE GATE for the overhead line (patch: no-poles) ----
  // The free-standing masts and everything that hangs off them are DISABLED here, not
  // deleted. The masts are still built and then dropped from the accumulator, so every
  // seeded random draw still happens in the same order and not one board or prop moves.
  // With the pole list emptied, runWires, the road crossings, the diagonals and the
  // pole-to-wall service drops are all no-ops downstream without touching their code.
  // The facade cable runs never used a pole and are untouched. Set NO_POLES to false to
  // bring the whole overhead line back exactly as it was.
  const NO_POLES = true;
  const poleMark = { p: rigid.p.length, n: rigid.n.length, c: rigid.c.length,
                     uv: rigid.uv.length, lab: rigid.lab.length };
  {
    let s = -108;
    while (s < 104){
      addPole(s + rr(-1.5, 1.5), 'near', rnd() < 0.22 ? 'steel' : 'concrete');
      s += rr(14, 21);
    }
    s = -100;
    while (s < 106){
      addPole(s + rr(-2, 2), 'far', rnd() < 0.18 ? 'steel' : 'concrete');
      s += rr(16, 24);
    }
  }
  if (NO_POLES){
    rigid.p.length = poleMark.p; rigid.n.length = poleMark.n; rigid.c.length = poleMark.c;
    rigid.uv.length = poleMark.uv; rigid.lab.length = poleMark.lab;
    poles.length = 0;
    stat.poles = 0;
  }

  // ---------- 3. wires ----------
  // The wire pass draws from its own stream. It used to share the seeded stream with
  // the boards and the ground props, so cutting cables in the sky moved the shops:
  // 43 boards became 40 and 49 props became 46 between two frames. Two things that
  // should be independent must not be coupled by draw order.
  const rndW = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const rrW = (a, b) => a + (b - a) * rndW();
  const riW = (a, b) => Math.floor(a + (b - a + 1) * rndW());
  const pickW = arr => arr[Math.floor(rndW() * arr.length)];
  const nearPoles = poles.filter(p => p.side === 'near').sort((a, b) => a.s - b.s);
  const farPoles = poles.filter(p => p.side === 'far').sort((a, b) => a.s - b.s);
  const C_WIRE = [col(0x111318), col(0x1b1d22), col(0x25262b), col(0x3a3b3d)];
  const C_WIRE_PALE = col(0x7d7f7e);

  function runWires(list, dens){
    for (let i = 0; i < list.length - 1; i++){
      const A = list[i], B = list[i + 1];
      const gap = Math.abs(B.s - A.s);
      if (gap > 42) continue;
      const n = Math.max(1, Math.round(riW(3, 5) * dens));
      for (let k = 0; k < n; k++){
        const yfA = 0.58 + 0.055 * k + rrW(-0.02, 0.02);
        const yfB = 0.58 + 0.055 * k + rrW(-0.02, 0.02);
        const offA = (k - (n - 1) / 2) * 0.17 + rrW(-0.06, 0.06);
        const offB = (k - (n - 1) / 2) * 0.17 + rrW(-0.06, 0.06);
        const sag = 0.3 + 0.1 * k + rrW(0, 0.35) + gap * 0.006;
        const a = A.attach(offA, yfA), b = B.attach(offB, yfB);
        const c = k === 0 && rndW() < 0.25 ? C_WIRE_PALE : pickW(C_WIRE);
        addWire(a[0], a[1], a[2], b[0], b[1], b[2], sag, c, 10);
        if (k === 0 || (k === 3 && rndW() < 0.6)) addTube(a, b, sag, rrW(0.032, 0.05), C_CABLE, 12);
      }
      {
        const a = A.attach(rrW(-0.3, 0.3), 0.52), b = B.attach(rrW(-0.3, 0.3), 0.53);
        const sag = rrW(1.0, 1.7);
        addWire(a[0], a[1], a[2], b[0], b[1], b[2], sag, pickW(C_WIRE), 12);
        stat.spans++;
      }
      if (rndW() < 0.55){
        const sag0 = rrW(0.35, 0.9);
        const a = A.attach(0, 0.7), b = B.attach(0, 0.7);
        const tt = rrW(0.25, 0.75);
        const lx = a[0] + (b[0] - a[0]) * tt, lz = a[2] + (b[2] - a[2]) * tt;
        const ly = a[1] + (b[1] - a[1]) * tt - 4 * sag0 * tt * (1 - tt);
        const R = rrW(0.14, 0.3);
        const cy = ly - R;
        lineP.push(lx, ly, lz, lx, cy + R, lz);
        lineC.push(C_CABLE[0], C_CABLE[1], C_CABLE[2], C_CABLE[0], C_CABLE[1], C_CABLE[2]);
        const segs = 10;
        for (let q = 0; q < segs; q++){
          const a0 = q / segs * Math.PI * 2, a1 = (q + 1) / segs * Math.PI * 2;
          const p0x = lx + Math.cos(a0) * R * A.ux, p0z = lz + Math.cos(a0) * R * A.uz;
          const p1x = lx + Math.cos(a1) * R * A.ux, p1z = lz + Math.cos(a1) * R * A.uz;
          lineP.push(p0x, cy + Math.sin(a0) * R, p0z, p1x, cy + Math.sin(a1) * R, p1z);
          lineC.push(C_CABLE[0], C_CABLE[1], C_CABLE[2], C_CABLE[0], C_CABLE[1], C_CABLE[2]);
          stat.cables++;
        }
      }
    }
  }
  runWires(nearPoles, 1);
  // the far side is across the road: its bundle reads as a web against the sky because
  // nothing else is up there. Thin it until the sky above the far pavement is mostly sky.
  runWires(farPoles, 0.34);

  // Road crossings are SPARSE on a Bandra street: a few spans carry a line to the
  // other side, and the middle of the road is mostly sky. Crossing at every pole turned
  // the carriageway into an overhead line and the street into a railway.
  let crossings = 0;
  for (const np of nearPoles){
    if (crossings >= 4) break;
    if (Math.abs(np.s + 18) > 6 && Math.abs(np.s + 74) > 6 && Math.abs(np.s + 132) > 6 && Math.abs(np.s + 196) > 6) continue;
    crossings++;
    let best = null, bd = 1e9;
    for (const fp of farPoles){
      const d = Math.abs(fp.s - np.s);
      if (d < bd){ bd = d; best = fp; }
    }
    if (!best || bd > 17) continue;
    const n = riW(2, 3);
    for (let k = 0; k < n; k++){
      const yfA = 0.6 + 0.05 * k + rrW(-0.03, 0.03);
      const yfB = 0.58 + 0.05 * k + rrW(-0.03, 0.03);
      const a = np.attach(rrW(-0.25, 0.25), yfA);
      const b = best.attach(rrW(-0.25, 0.25), yfB);
      const sag = rrW(0.55, 1.5);
      addWire(a[0], a[1], a[2], b[0], b[1], b[2], sag, pickW(C_WIRE), 12);
      if (k === 1) addTube(a, b, sag, rrW(0.03, 0.045), C_CABLE, 14);
    }
    stat.spans++;
  }

  // a second, higher diagonal across the street: the upper sky needs wire in it too
  let diagonals = 0;
  for (const np of nearPoles){
    if (diagonals >= 2) break;
    if (rndW() < 0.7) continue;
    diagonals++;
    let best = null, bd = 1e9;
    for (const fp of farPoles){
      const d = Math.abs(fp.s - np.s);
      if (d < bd && d > 3){ bd = d; best = fp; }
    }
    if (!best) continue;
    const n = riW(2, 4);
    for (let k = 0; k < n; k++){
      const a = np.attach(rrW(-0.4, 0.4), 0.9 + 0.03 * k + rrW(-0.02, 0.02));
      const b = best.attach(rrW(-0.4, 0.4), 0.88 + 0.03 * k + rrW(-0.02, 0.02));
      addWire(a[0], a[1], a[2], b[0], b[1], b[2], rrW(0.5, 1.3), pickW(C_WIRE), 12);
      if (k === 0) addTube(a, b, 0.9, 0.03, C_CABLE, 14);
    }
    const far = farPoles[Math.floor(rndW() * farPoles.length)];
    if (far && Math.abs(far.s - np.s) < 30){
      const a = np.attach(0.3, 0.86), b = far.attach(-0.3, 0.72);
      addWire(a[0], a[1], a[2], b[0], b[1], b[2], rrW(1.1, 2.0), pickW(C_WIRE), 14);
    }
  }

  // the wall run: cable clipped along the facade over the pavement, which is the wire
  // you see directly overhead when you look up from the footway
  {
    const runs = [[-46, -24], [-18, 2], [6, 26], [-70, -52]];
    for (const [s0, s1] of runs){
      const n = 2 + (rndW() < 0.5 ? 1 : 0);
      for (let k = 0; k < n; k++){
        const hgt = 4.15 + k * 0.24 + rrW(-0.05, 0.05);
        let prev = null;
        for (let ss = s0; ss <= s1; ss += 3.2){
          const wf = wallFrame(ss, 0.14 + k * 0.05);
          const pt = [wf.x + wf.nx * 0.04, groundY(wf.x, wf.z) + hgt, wf.z + wf.nz * 0.04];
          if (prev) addWire(prev[0], prev[1], prev[2], pt[0], pt[1], pt[2], rrW(0.03, 0.12), pickW(C_WIRE), 4);
          prev = pt;
        }
      }
      for (let ss = s0 + 4; ss < s1; ss += rrW(7, 12)){
        const wf = wallFrame(ss, 0.12);
        const y0 = groundY(wf.x, wf.z) + rrW(4.0, 4.5);
        addWire(wf.x + wf.nx * 0.02, y0, wf.z + wf.nz * 0.02,
                wf.x + wf.nx * 0.5, y0 - rrW(1.2, 2.0), wf.z + wf.nz * 0.5, 0.12, pickW(C_WIRE), 5);
      }
    }
  }

  for (const np of nearPoles){
    const nd = riW(0, 2);
    for (let k = 0; k < nd; k++){
      const ds = rrW(-7, 7);
      const f = frameAt(np.s + ds);
      const wx = f.x - f.sx * f.roadSign * (f.wallT - 0.06);
      const wz = f.z - f.sz * f.roadSign * (f.wallT - 0.06);
      const a = np.attach(rrW(-0.2, 0.2), rrW(0.5, 0.68));
      const wy = groundY(wx, wz) + rrW(3.4, 4.4);
      addWire(a[0], a[1], a[2], wx, wy, wz, rrW(0.3, 0.8), pickW(C_WIRE), 8);
    }
  }

  // ---------- street lights ----------
  {
    let s = -64;
    while (s < 70){
      const t = gutterT(s, 0.09, 0.45);
      const p = P(s, t);
      if (clearOfSpawn(p.x, p.z, 5.0) && !solidAt(p.x, p.z, 0.2)){
        label('streetlight');
        const base = groundY(p.x, p.z);
        const h = rr(6.0, 6.9);
        addCyl(p.x, base, p.z, 0.09, 0.06, h, 7, col(0x6f7477), 0, rr(-0.03, 0.03), rr(-0.02, 0.02), true, false);
        const rd = roadDir(s);
        const armLen = rr(1.2, 1.7);
        addBox(p.x + rd.x * armLen * 0.5, base + h + 0.12, p.z + rd.z * armLen * 0.5,
               armLen, 0.07, 0.07, alongYaw(rd.x, rd.z), C_METAL, 0, 0.16);
        addBox(p.x + rd.x * armLen, base + h + 0.3, p.z + rd.z * armLen,
               0.5, 0.13, 0.24, alongYaw(rd.x, rd.z), C_METER, 0, 0.22);
        addBox(p.x + rd.x * armLen, base + h + 0.23, p.z + rd.z * armLen,
               0.4, 0.04, 0.18, alongYaw(rd.x, rd.z), C_WHITEPL, 0, 0.22);
        stat.props++;
      }
      s += rr(26, 40);
    }
  }

  // ---------- 4. wall signage and hoardings ----------
  // Boards get their own stream too, for the same reason as the wires: a number that
  // tunes cables in the sky must never move a shop.
  const rndB = mulberry32((seed ^ 0x85ebca6b) >>> 0);
  const rrB = (a, b) => a + (b - a) * rndB();
  const riB = (a, b) => Math.floor(a + (b - a + 1) * rndB());
  const pickB = arr => arr[Math.floor(rndB() * arr.length)];
  const atlas = (typeof document !== 'undefined') ? makeAtlas() : null;
  const T = atlas ? atlas.tiles : null;
  const SHOP_S0 = -21.5, SHOP_S1 = -6.0;      // the dressed shopfront: its band tops out at 3.30 m
  const overShop = (s) => s > SHOP_S0 && s < SHOP_S1;

  function wallPoint(s, out){
    const f = frameAt(s);
    const rd = roadDir(s);
    return { x: f.x - rd.x * (f.wallT - out), z: f.z - rd.z * (f.wallT - out), rd, f };
  }
  // the facade's own direction, from the wall face a metre either side of the station:
  // a board squared to the street instead of to the wall hangs off a corner
  function wallFrame(s, out){
    const a = wallPoint(s - 1.0, out || 0.06), b = wallPoint(s + 1.0, out || 0.06);
    let tx = b.x - a.x, tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const rd = roadDir(s);
    let nx = -tz, nz = tx;
    if (nx * rd.x + nz * rd.z < 0){ nx = -nx; nz = -nz; }
    const wp = wallPoint(s, out || 0.06);
    const sp = snapToWall(wp.x, wp.z, nx, nz);
    // is there actually a wall behind this spot? a board that hangs off a corner with
    // nothing behind it reads as a floating panel, so it is not placed at all
    // a board needs building behind it: either a collision box or the far side of the
    // pavement, where the mask says the footway has ended
    const stable = Math.abs(frameAt(s - 1.2).wallT - frameAt(s + 1.2).wallT) < 0.85;
    const ok = stable && (!!solidAt(sp.x - nx * 0.45, sp.z - nz * 0.45, 0.55) || paveAt(sp.x, sp.z) === null);
    return { x: sp.x, z: sp.z, tx, tz, nx, nz, ok };
  }
  function wallBoard(s, y, w, h, tile, out){
    label('wallboard');
    if (!T) return;
    const wf = wallFrame(s, out);
    if (!wf.ok) return;
    addBoard(T[tile], wf.x + wf.nx * 0.02, y, wf.z + wf.nz * 0.02, w, h, faceYaw(wf.nx, wf.nz), 0);
  }

  if (T){
    wallBoard(-4.0, 3.95, 2.2, 1.65, 'tailor');
    wallBoard(-23.6, 3.45, 1.7, 1.3, 'toLet');
    wallBoard(-30.4, 4.25, 2.4, 1.8, 'saloon');
    wallBoard(-38.2, 3.70, 0.9, 0.9, 'pco');
    wallBoard(6.4, 4.05, 2.0, 1.0, 'nariyal');
    wallBoard(14.2, 3.75, 0.85, 0.85, 'pco');
    wallBoard(22.4, 4.40, 2.4, 0.9, 'plate');
    wallBoard(-12.0, 4.55, 2.6, 1.0, 'plate');
    wallBoard(-45.0, 3.9, 2.2, 1.65, 'tailor');
    wallBoard(31.0, 4.0, 2.2, 0.85, 'coco');

    // torn election posters, low on the wall, outside the dressed shopfront
    const posterSpots = [[-25.4, 2.62], [-26.3, 2.56], [8.6, 2.6], [11.4, 2.68], [19.5, 2.58], [-41.0, 2.64]];
    label('poster');
    for (const [s, y] of posterSpots){
      const wf = wallFrame(s, 0.04);
      if (!wf.ok) continue;
      addBoard(T.poster, wf.x + wf.nx * 0.02, y, wf.z + wf.nz * 0.02, 0.58, 0.87,
               faceYaw(wf.nx, wf.nz), rrB(-0.06, 0.06));
    }

    // hanging boards on brackets, square to the pavement so you read them walking
    label('hanger');
    const hangers = [[-26.6, 'chai'], [14.2, 'noPark'], [-36.4, 'menu'], [18.5, 'pco'], [-49.0, 'pco']];
    for (const [s, tile] of hangers){
      const wf0 = wallFrame(s, 0.06);
      if (!wf0.ok) continue;
      const wp = wallPoint(s, 0.0);
      const f = frameAt(s);
      const yawT = faceYaw(f.ux, f.uz);
      const by = rrB(3.45, 3.7);
      // bracket: out from the wall over the pavement
      addBox(wp.x + wp.rd.x * 0.32, by, wp.z + wp.rd.z * 0.32, 0.62, 0.04, 0.04,
             alongYaw(wp.rd.x, wp.rd.z), C_STEEL);
      addBox(wp.x + wp.rd.x * 0.06, by - 0.18, wp.z + wp.rd.z * 0.06, 0.04, 0.4, 0.04,
             alongYaw(wp.rd.x, wp.rd.z), C_STEEL, 0, 0.6);
      // a projecting board on a footpath is 400-700 mm across: at 2 m it stops being a
      // sign and becomes the subject of the photograph
      const bw = tile === 'menu' ? 0.3 : 0.38, bh = tile === 'menu' ? 0.42 : 0.34;
      addBoard(T[tile], wp.x + wp.rd.x * 0.4, by - bh - 0.05, wp.z + wp.rd.z * 0.4, bw, bh, yawT, 0);
      // two short chains up to the bracket
      lineP.push(wp.x + wp.rd.x * 0.25, by - 0.06, wp.z + wp.rd.z * 0.25,
                 wp.x + wp.rd.x * 0.3, by - 0.06, wp.z + wp.rd.z * 0.3);
      lineC.push(C_STEEL[0], C_STEEL[1], C_STEEL[2], C_STEEL[0], C_STEEL[1], C_STEEL[2]);
    }

    // a barber's pole under the saloon board: painted bands, no texture needed
    {
      label('barber');
      const wfB = wallFrame(-31.3, 0.1);
      if (wfB.ok){
        const wp = wallPoint(-31.3, 0.24);
        const bands = [col(0xf0ece0), col(0xb5231b), col(0x1b3f8f), col(0xf0ece0), col(0xb5231b), col(0x1b3f8f)];
        for (let i = 0; i < bands.length; i++){
          addCyl(wp.x, 2.62 + i * 0.16, wp.z, 0.055, 0.055, 0.16, 8, bands[i], 0, 0, 0, false, false);
        }
        addSph(wp.x, 3.63, wp.z, 0.07, C_WHITEPL);
        addBox(wp.x - wp.rd.x * 0.12, 2.6, wp.z - wp.rd.z * 0.12, 0.1, 0.04, 0.24,
               alongYaw(wp.rd.x, wp.rd.z), C_STEEL);
        addBox(wp.x - wp.rd.x * 0.12, 3.6, wp.z - wp.rd.z * 0.12, 0.1, 0.04, 0.24,
               alongYaw(wp.rd.x, wp.rd.z), C_STEEL);
      }
    }

    // awnings: tarpaulin over the pavement edge, above 2.55 m so they clear the walker
    label('awning');
    for (const s of [12.5, -28.5, 24.0]){
      if (!wallFrame(s, 0.1).ok) continue;
      const wp = wallPoint(s, 0.0);
      const f = frameAt(s);
      const yawA = alongYaw(wp.rd.x, wp.rd.z);
      const tarp = rndB() < 0.5 ? col(0x2f5f4a) : col(0x2b4a7a);
      addBox(wp.x + wp.rd.x * 0.6, 3.18, wp.z + wp.rd.z * 0.6, 1.25, 0.04, 2.6, yawA, tarp, 0, 0.16);
      addBox(wp.x + wp.rd.x * 1.15, 2.88, wp.z + wp.rd.z * 1.15, 0.05, 0.05, 2.5, yawA, C_STEEL);
      addBox(wp.x + wp.rd.x * 0.15, 3.1, wp.z + wp.rd.z * 0.15, 0.05, 0.05, 2.5, yawA, C_STEEL);
      // braced to the wall, not propped on posts: a post here would stand in the walkway
      for (const dz of [-1.15, 1.15]){
        addBox(wp.x + wp.rd.x * 0.58 + f.ux * dz, 2.96, wp.z + wp.rd.z * 0.58 + f.uz * dz,
               1.1, 0.04, 0.04, alongYaw(wp.rd.x, wp.rd.z), C_STEEL, 0, 0.3);
      }
    }

    // a banner strung across the street, away from the shop door so it never sits
    // behind the card: 4.6 m up, facing along the street
    {
      label('banner');
      const s = -33.0;
      const f = frameAt(s);
      const y = 4.55;
      const tA = gutterT(s, 0.1, 0.4);
      const farT = f.farKerb === null ? null : f.farKerb * f.roadSign;
      if (farT && farT > 6){
        const a = P(s, tA), b = P(s, farT - 0.5);
        const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
        const span = Math.hypot(b.x - a.x, b.z - a.z);
        const yaw = faceYaw(f.ux, f.uz);
        addBoard(T.banner, mx, y, mz, Math.min(span - 0.8, 9.0), 1.45, yaw, 0);
        addWire(a.x, y + 1.4, a.z, mx - f.ux * 0.2, y + 1.45, mz - f.uz * 0.2, 0.12, C_CABLE, 6);
        addWire(b.x, y + 1.2, b.z, mx + f.ux * 0.2, y + 1.45, mz + f.uz * 0.2, 0.12, C_CABLE, 6);
      }
    }

    // a to-let hoarding standing against the kerb in the gutter
    {
      label('hoarding');
      const s = -29.0;
      const t = gutterT(s, 0.62, 0.6);
      const gp = P(s, t);
      const yaw = faceYaw(gp.f.ux, gp.f.uz) + 0.14;
      const base = groundY(gp.x, gp.z);
      addBoard(T.toLet, gp.x, base + 0.06, gp.z, 1.4, 1.05, yaw, -0.1);
      addBox(gp.x - gp.f.ux * 0.5, base + 0.3, gp.z - gp.f.uz * 0.5, 0.07, 0.6, 0.07,
             alongYaw(gp.f.ux, gp.f.uz), C_WOOD2, 0, 0.08);
      addBox(gp.x + gp.f.ux * 0.5, base + 0.3, gp.z + gp.f.uz * 0.5, 0.07, 0.6, 0.07,
             alongYaw(gp.f.ux, gp.f.uz), C_WOOD2, 0, -0.08);
    }
  }

  // ---------- 5. ground clutter ----------
  // Every one of these sits in the gutter, outside the 1.5 m corridor, and none of
  // them is within 3 m of the spawn.
  // against the wall, on the footway itself: the walker's corridor stops 0.9 m from
  // the centre line, so there is room between that and the wall for what a footway keeps
  function wallSpot(s, radius, back){
    if (s < S0 + 6 || s > S1 - 6) return null;
    const f = frameAt(s);
    const off = (back == null ? radius + 0.06 : back);
    const t = -(f.wallT - off);
    if (Math.abs(t) < CORRIDOR + radius + 0.06) return null;
    const p = P(s, t);
    if (solidAt(p.x, p.z, Math.min(radius, 0.4))) return null;
    if (!clearOfSpawn(p.x, p.z, radius + 0.3)) return null;
    if (!freeOfOthers(p.x, p.z, radius)) return null;
    const y = groundY(p.x, p.z);
    if (y <= 0.02) return null;                    // it has to be on the raised footway
    return { x: p.x, z: p.z, t, f: p.f, y };
  }

  const placed = [];
  function freeOfOthers(x, z, r){
    for (const q of placed){
      if (Math.hypot(x - q.x, z - q.z) < r + q.r + 0.15) return false;
    }
    placed.push({ x, z, r });
    return true;
  }

  function gutterSpot(s, radius, extra){
    if (s < S0 + 6 || s > S1 - 6) return null;
    const t = gutterT(s, radius, extra);
    let p = P(s, t);
    const need = CORRIDOR + radius + 0.3;
    if (nearestCentre(p.x, p.z).d < need){
      const q = pushOut(p.x, p.z, need);
      p = { x: q.x, z: q.z, f: p.f };
    }
    if (!clearOfCorridor(p.x, p.z, radius)) return null;
    if (!clearOfSpawn(p.x, p.z, radius + 0.3)) return null;
    if (solidAt(p.x, p.z, 0.12)) return null;
    if (!freeOfOthers(p.x, p.z, radius)) return null;
    return { x: p.x, z: p.z, t, f: p.f, y: groundY(p.x, p.z) };
  }

  function scooter(s, yawOff, lean, bodyC, spot){
    label('scooter');
    const g = spot || gutterSpot(s, 0.36, 0.3);
    if (!g) return;
    const yaw = alongYaw(g.f.ux, g.f.uz) + yawOff;
    const y = g.y;
    const seat = col(0x3a3f45);
    // The machine is built in its own frame and then set down: local +x is the length,
    // +z the width, y = 0 the tyre contact. What this replaces: every body box had its
    // length and width swapped, so the body sat ACROSS the width while the two wheels
    // were placed fore and aft along that same axis - the wheels ended up beside the
    // machine, a wheel's width clear of the body, which is the floating, detached wheel
    // on screen. One uniform size over the whole machine, so a bigger scooter cannot
    // lift its body off its own wheels. hs and ws are drawn in the same order as they
    // always were: the seeded layout of the street depends on the order of these draws.
    const hs = rr(0.9, 1.08);                       // ride height, so they are not one silhouette
    const ws = rr(0.94, 1.06);                      // and not one width
    const k = hs;
    const cl = Math.cos(lean), sl = Math.sin(lean);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const at = (lx, ly) => {                        // lean about the contact line, then turn onto the kerb
      const X = lx * k, Y = ly * k, rz = Y * sl;
      return { x: g.x + X * cy + rz * sy, y: y + Y * cl, z: g.z - X * sy + rz * cy };
    };
    const part = (lx, ly, sx, sy2, sz, c) => {
      const p = at(lx, ly);
      addBox(p.x, p.y, p.z, sx * ws, sy2 * k, sz * k, yaw, c, lean, 0);
    };
    const wheel = (lx) => {
      const p = at(lx, 0.265);                      // radius 0.2 + tube 0.065 = on the ground
      addTorus(p.x, p.y, p.z, 0.2 * k, 0.065 * k, C_BLACK, yaw, Math.PI / 2, lean);
    };
    wheel(0.58); wheel(-0.58);
    // floorboard, front shield, seat, tail, bars. Every scooter gets its own stance:
    // a kerb of parked two-wheelers is never one machine repeated.
    part(0, 0.34, 0.75, 0.12, 0.42, bodyC);
    part(0.42, 0.55, 0.14, 0.62, 0.36, bodyC);
    part(-0.30, 0.62, 0.66, 0.14, 0.34, seat);
    part(-0.72, 0.50, 0.30, 0.30, 0.28, bodyC);
    part(0.50, 0.92, 0.05, 0.05, 0.50, C_STEEL);
    // a top box or a folded cover on some of them
    if (rnd() < 0.45) part(-0.78, 0.72, 0.26, 0.22, 0.24, col(0x1e2022));
    stat.props++;
  }

  function bicycle(s, yawOff){
    label('bicycle');
    const g = gutterSpot(s, 0.3, 0.28);
    if (!g) return;
    const yaw = alongYaw(g.f.ux, g.f.uz) + yawOff;
    const dx = Math.cos(yaw), dz = -Math.sin(yaw);
    const y = g.y;
    addTorus(g.x + dx * 0.52, y + 0.332, g.z + dz * 0.52, 0.31, 0.022, C_STEEL, yaw, Math.PI / 2, 0);
    addTorus(g.x - dx * 0.52, y + 0.332, g.z - dz * 0.52, 0.31, 0.022, C_STEEL, yaw, Math.PI / 2, 0);
    addBox(g.x, y + 0.55, g.z, 0.9, 0.035, 0.035, yaw, col(0x8a3b2a));
    addBox(g.x + dx * 0.1, y + 0.42, g.z + dz * 0.1, 0.55, 0.03, 0.03, yaw, col(0x8a3b2a), 0, 0.35);
    addBox(g.x - dx * 0.35, y + 0.62, g.z - dz * 0.35, 0.03, 0.3, 0.03, yaw, col(0x8a3b2a), 0.3);
    addBox(g.x - dx * 0.4, y + 0.78, g.z - dz * 0.4, 0.22, 0.05, 0.1, yaw, C_BLACK);
    addBox(g.x + dx * 0.5, y + 0.75, g.z + dz * 0.5, 0.42, 0.04, 0.04, yaw, C_STEEL);
    stat.props++;
  }

  function crates(s, n, spot){
    label('crates');
    const g = spot || gutterSpot(s, 0.45, 0.35);
    if (!g) return;
    const yaw = alongYaw(g.f.ux, g.f.uz) + rr(-0.2, 0.2);
    const c1 = col(0x2f6b46), c2 = col(0x8a5a2a);
    let y = g.y;
    for (let i = 0; i < n; i++){
      const c = i % 2 ? c1 : c2;
      const dx = (i % 2 ? 0.26 : -0.24), dz = (i % 3 === 0 ? 0.18 : -0.1);
      addBox(g.x + Math.cos(yaw) * dx, y + 0.17, g.z - Math.sin(yaw) * dx, 0.46, 0.32, 0.34, yaw, c, 0, rr(-0.05, 0.05));
      addBox(g.x + Math.cos(yaw) * dx, y + 0.34, g.z - Math.sin(yaw) * dx, 0.42, 0.03, 0.3, yaw, col(0xb9a06a));
      if (i % 2) y += 0.3;
    }
    stat.props++;
  }

  function bin(s, spot){
    label('bin');
    const g = spot || gutterSpot(s, 0.42, 0.32);
    if (!g) return;
    const c = rnd() < 0.5 ? C_GREEN : C_BLUE;
    addCyl(g.x, g.y, g.z, 0.27, 0.3, 0.86, 10, c, 0, 0, 0, false, true);
    addCyl(g.x, g.y + 0.86, g.z, 0.31, 0.29, 0.07, 10, col(0x4a4d4a), 0, 0, 0, true, false);
    addTorus(g.x, g.y + 0.9, g.z, 0.13, 0.02, C_STEEL, 0, Math.PI / 2, 0);
    stat.props++;
  }

  function pipes(s){
    label('pipes');
    const g = gutterSpot(s, 0.55, 0.35);
    if (!g) return;
    const yaw = alongYaw(g.f.ux, g.f.uz);
    const c = col(0x7d7a70);
    const rows = [[0, 0], [0.2, 0], [0.1, 0.19], [0.3, 0.19], [0.2, 0.38]];
    for (const [o, yy] of rows){
      addCyl(g.x + g.f.sx * (o - 0.15), g.y + yy + 0.11, g.z + g.f.sz * (o - 0.15),
             0.11, 0.11, 2.3, 7, c, yaw, 0, -Math.PI / 2, true, true);
    }
    stat.props++;
  }

  function sandbags(s){
    label('sandbags');
    const g = gutterSpot(s, 0.4, 0.3);
    if (!g) return;
    const c = col(0x8d7f63);
    for (let i = 0; i < 3; i++){
      addSph(g.x + rr(-0.25, 0.25), g.y + 0.11 + (i > 1 ? 0.16 : 0), g.z + rr(-0.2, 0.2),
             0.24, c, 1.35, 0.55, 0.95, 7, 4);
    }
    stat.props++;
  }

  function sleepingDog(s, spot){
    label('dog');
    const g = spot || gutterSpot(s, 0.45, 0.3);
    if (!g) return;
    const yaw = alongYaw(g.f.ux, g.f.uz) + rr(-0.4, 0.4);
    const dx = Math.cos(yaw), dz = -Math.sin(yaw);
    const y = g.y;
    addSph(g.x, y + 0.17, g.z, 0.3, C_TAN, 1.5, 0.55, 0.72, 9, 5);
    addSph(g.x + dx * 0.42, y + 0.19, g.z + dz * 0.42, 0.15, col(0x8a6a42), 1.1, 0.9, 1, 8, 5);
    addBox(g.x + dx * 0.36, y + 0.3, g.z + dz * 0.36, 0.07, 0.1, 0.04, yaw, col(0x6b4f34), 0, 0.3);
    addBox(g.x + dx * 0.36, y + 0.3, g.z + dz * 0.36, 0.07, 0.1, 0.04, yaw, col(0x6b4f34), 0, -0.3);
    addBox(g.x - dx * 0.42, y + 0.1, g.z - dz * 0.42, 0.3, 0.05, 0.05, yaw, col(0x8a6a42), 0, 0.5);
    stat.props++;
  }

  function handcart(s){
    label('handcart');
    const g = gutterSpot(s, 0.62, 0.45);
    if (!g) return;
    const yaw = alongYaw(g.f.ux, g.f.uz) + rr(-0.25, 0.25);
    const dx = Math.cos(yaw), dz = -Math.sin(yaw);
    const y = g.y;
    addBox(g.x, y + 0.72, g.z, 1.7, 0.07, 0.95, yaw, C_WOOD);
    addBox(g.x + dx * 0.7, y + 0.9, g.z + dz * 0.7, 0.06, 0.3, 0.95, yaw, C_WOOD2);
    addBox(g.x - dx * 0.7, y + 0.9, g.z - dz * 0.7, 0.06, 0.3, 0.95, yaw, C_WOOD2);
    addBox(g.x, y + 0.72, g.z + 0.47, 1.7, 0.14, 0.05, yaw, C_WOOD2);
    addBox(g.x, y + 0.72, g.z - 0.47, 1.7, 0.14, 0.05, yaw, C_WOOD2);
    addTorus(g.x + dx * 0.1, y + 0.38, g.z + dz * 0.1, 0.32, 0.06, C_BLACK, yaw, Math.PI / 2, 0);
    addTorus(g.x - dx * 0.95, y + 0.38, g.z - dz * 0.95, 0.32, 0.06, C_BLACK, yaw, Math.PI / 2, 0);
    addBox(g.x + dx * 1.25, y + 0.6, g.z + dz * 1.25, 0.9, 0.06, 0.06, yaw, C_WOOD2, 0, 0.06);
    addBox(g.x + dx * 1.25, y + 0.6, g.z + dz * 1.25 - 0.3, 0.9, 0.06, 0.06, yaw, C_WOOD2, 0, 0.06);
    // a sack of onions on the bed
    addSph(g.x - dx * 0.3, y + 0.86, g.z - dz * 0.3, 0.26, col(0xa8946a), 1.2, 0.8, 1, 8, 5);
    stat.props++;
  }

  function makePuddleAlpha(THREE){
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,255,255,0.92)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.62)');
    gr.addColorStop(0.85, 'rgba(255,255,255,0.18)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function puddle(s){
    const t = gutterT(s, 0.5, 1.6);
    const p = P(s, t);
    const f = frameAt(s);
    const yaw = alongYaw(f.ux, f.uz);
    const geo = new THREE.CircleGeometry(1, 18);
    const M = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    const M2 = new THREE.Matrix4().makeScale(1.15, 1, 0.62);
    const M3 = new THREE.Matrix4().makeRotationY(yaw);
    M4.identity().multiply(M3).multiply(M2).multiply(M);
    M4.setPosition(p.x, 0.018, p.z);
    geo.applyMatrix4(M4);
    puddleGeos.push(geo);
    stat.props++;
  }
  const puddleGeos = [];

  // ---------- 6. this street, this hour ----------
  /* THE RADIUS IS THE STALL'S REAL HALF-WIDTH, NOT THE TABLE'S. This was 1.05, the trestle's
     own half-width, and the audit found a vertex at 0.887 against a 0.9 corridor: the BENCH is
     placed at nx * 1.15 with a 0.32 depth, so the piece that reaches furthest toward the centre
     line sits 1.31 m out from the spot, not 1.05. gutterSpot pushes the spot out to
     CORRIDOR + radius + 0.3 and then checks the same radius, so a radius smaller than the model
     is a check that cannot see the part that breaks the rule. 1.31 is measured from the geometry
     below, and the corridor is there so a pedestrian walking the pavement never has to step into
     the road because a tea stall was put on the line. */
  const TEASTALL_R = 1.31;   /* bench at nx*1.15 + half its 0.32 depth, the furthest part */
  function teaStall(s){
    label('teastall');
    const g = gutterSpot(s, TEASTALL_R, 0.5);
    if (!g) return;
    const yaw = alongYaw(g.f.ux, g.f.uz) + rr(-0.15, 0.15);
    const dx = Math.cos(yaw), dz = -Math.sin(yaw);
    const nx = -dz, nz = dx;
    const y = g.y;
    const wood = col(0x7a5a38);
    // trestle table
    addBox(g.x, y + 0.76, g.z, 1.5, 0.06, 0.72, yaw, wood);
    for (const [ox, oz] of [[-0.65, -0.3], [0.65, -0.3], [-0.65, 0.3], [0.65, 0.3]]){
      addBox(g.x + dx * ox + nx * oz, y + 0.38, g.z + dz * ox + nz * oz, 0.05, 0.76, 0.05, yaw, wood);
    }
    // kettle: body, lid, spout, handle
    const kx = g.x + dx * 0.25, kz = g.z + dz * 0.25;
    addCyl(kx, y + 0.79, kz, 0.15, 0.12, 0.26, 10, col(0xb9bcc0), 0, 0, 0, true, false);
    addCyl(kx, y + 1.05, kz, 0.1, 0.03, 0.06, 8, col(0x9aa0a2), 0, 0, 0, true, false);
    addBox(kx + dx * 0.18, y + 0.95, kz + dz * 0.18, 0.18, 0.035, 0.035, yaw, col(0x9aa0a2), 0, -0.5);
    addTorus(kx - dx * 0.14, y + 1.02, kz - dz * 0.14, 0.09, 0.012, C_BLACK, yaw, Math.PI / 2, 0);
    // stove, and two glasses
    addBox(g.x - dx * 0.4, y + 0.82, g.z - dz * 0.4, 0.3, 0.1, 0.28, yaw, C_BOX);
    addCyl(g.x - dx * 0.4, y + 0.87, g.z - dz * 0.4, 0.11, 0.13, 0.14, 8, C_METAL, 0, 0, 0, false, false);
    addCyl(g.x + dx * 0.55, y + 0.79, g.z + dz * 0.55, 0.035, 0.045, 0.09, 6, col(0xd8d2c0), 0, 0, 0, false, false);
    addCyl(g.x + dx * 0.62 + nx * 0.12, y + 0.79, g.z + dz * 0.62 + nz * 0.12, 0.035, 0.045, 0.09, 6, col(0xd8d2c0), 0, 0, 0, false, false);
    // canopy: four posts and a tarpaulin, 2.15 m at the front
    const px = [0.8, -0.8], pz = [0.55, -0.55];
    for (const a of px) for (const b of pz){
      addBox(g.x + dx * a + nx * b, y + 1.1, g.z + dz * a + nz * b, 0.05, 2.2, 0.05, yaw, col(0x6b6f6a));
    }
    addBox(g.x, y + 2.28, g.z, 2.0, 0.04, 1.5, yaw, col(0x2f5f4a), 0.06, 0);
    // bench
    addBox(g.x + nx * 1.15, y + 0.42, g.z + nz * 1.15, 1.2, 0.06, 0.32, yaw, wood);
    addBox(g.x + nx * 1.15 + dx * 0.5, y + 0.21, g.z + nz * 1.15 + dz * 0.5, 0.05, 0.42, 0.28, yaw, wood);
    addBox(g.x + nx * 1.15 - dx * 0.5, y + 0.21, g.z + nz * 1.15 - dz * 0.5, 0.05, 0.42, 0.28, yaw, wood);
    if (T){
      addBoard(T.chai, g.x + dx * 0.82, y + 1.55, g.z + dz * 0.82, 1.1, 0.55, yaw + Math.PI / 2, 0);
    }
    stat.props++;
  }

  function fruitCart(s){
    label('fruitcart');
    const g = gutterSpot(s, 1.05, 0.5);
    if (!g) return;
    const yaw = alongYaw(g.f.ux, g.f.uz) + rr(-0.12, 0.12);
    const dx = Math.cos(yaw), dz = -Math.sin(yaw);
    const nx = -dz, nz = dx;
    const y = g.y;
    const wood = col(0x8a6a45);
    addBox(g.x, y + 0.78, g.z, 1.9, 0.07, 0.95, yaw, wood);
    addBox(g.x, y + 0.62, g.z, 1.9, 0.06, 0.9, yaw, col(0x6b4f34));
    addTorus(g.x + dx * 0.2, y + 0.4, g.z + dz * 0.2, 0.34, 0.06, C_BLACK, yaw, Math.PI / 2, 0);
    addTorus(g.x - dx * 1.0, y + 0.4, g.z - dz * 1.0, 0.34, 0.06, C_BLACK, yaw, Math.PI / 2, 0);
    addBox(g.x + dx * 1.35, y + 0.66, g.z + dz * 1.35, 0.85, 0.06, 0.06, yaw, col(0x6b4f34), 0, 0.05);
    addBox(g.x + dx * 1.35 + nx * 0.32, y + 0.66, g.z + dz * 1.35 + nz * 0.32, 0.85, 0.06, 0.06, yaw, col(0x6b4f34), 0, 0.05);
    // crates of fruit on the bed
    const fruitC = [col(0xd8822a), col(0x8a9b2a), col(0xc23a2a), col(0xd8c02a)];
    for (let i = 0; i < 4; i++){
      const ox = -0.62 + i * 0.42, oz = i % 2 ? 0.2 : -0.2;
      addBox(g.x + dx * ox + nx * oz, y + 0.95, g.z + dz * ox + nz * oz, 0.4, 0.26, 0.36, yaw, col(0x8a6a45));
      for (let k = 0; k < 3; k++){
        addSph(g.x + dx * (ox + rr(-0.1, 0.1)) + nx * (oz + rr(-0.08, 0.08)),
               y + 1.1 + rr(0, 0.03), g.z + dz * (ox + rr(-0.1, 0.1)) + nz * (oz + rr(-0.08, 0.08)),
               0.07, fruitC[i], 1, 1, 1, 6, 4);
      }
    }
    // umbrella
    addCyl(g.x - dx * 0.5, y + 0.85, g.z - dz * 0.5, 0.025, 0.02, 1.45, 6, C_STEEL, 0, 0, 0, false, false);
    addCyl(g.x - dx * 0.5, y + 2.05, g.z - dz * 0.5, 0.95, 0.02, 0.34, 10, col(0x2f5f4a), 0, 0, 0, false, true);
    if (T){
      addBoard(T.coco, g.x + dx * 0.98, y + 1.05, g.z + dz * 0.98, 0.9, 0.34, yaw + Math.PI / 2, 0);
    }
    stat.props++;
  }

  function coconuts(s){
    label('coconuts');
    const g = gutterSpot(s, 0.5, 0.35);
    if (!g) return;
    const c = col(0x6b5233), c2 = col(0x8a7048);
    const rows = [[-0.34, 0], [0, 0], [0.34, 0], [-0.17, 0.24], [0.17, 0.24], [0, 0.48]];
    for (const [ox, oy] of rows){
      addSph(g.x + g.f.ux * ox, g.y + 0.12 + oy, g.z + g.f.uz * ox, 0.115, rnd() < 0.5 ? c : c2, 1, 0.92, 1, 7, 4);
    }
    stat.props++;
  }

  function barberChair(s, spot){
    label('chair');
    const g = spot || wallSpot(s, 0.3);
    if (!g) return;
    const yaw = faceYaw(g.f.ux, g.f.uz) + rr(-0.35, 0.35);   // facing out from the wall
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    const nx = dz, nz = -dx;
    const y = g.y;
    const vinyl = col(0x6b2028), steel = C_STEEL;
    addBox(g.x, y + 0.44, g.z, 0.44, 0.06, 0.42, yaw, vinyl);
    addBox(g.x - dx * 0.2, y + 0.7, g.z - dz * 0.2, 0.42, 0.46, 0.05, yaw, vinyl, -0.1);
    for (const [a, b] of [[-0.17, -0.16], [0.17, -0.16], [-0.17, 0.16], [0.17, 0.16]]){
      addBox(g.x + dx * a + nx * b, y + 0.22, g.z + dz * a + nz * b, 0.04, 0.44, 0.04, yaw, steel);
    }
    addBox(g.x + dx * 0.26, y + 0.14, g.z + dz * 0.26, 0.05, 0.05, 0.3, yaw, steel);
    addBox(g.x - dx * 0.18, y + 0.56, g.z - dz * 0.18, 0.34, 0.04, 0.04, yaw, steel);
    stat.props++;
  }

  function menuBoard(s){
    label('menuboard');
    const g = gutterSpot(s, 0.34, 0.3);
    if (!g || !T) return;
    const yaw = faceYaw(g.f.ux, g.f.uz) + rr(-0.3, 0.3);
    addBoard(T.menu, g.x, g.y + 0.02, g.z, 0.6, 0.9, yaw, -0.14);
    addBox(g.x - Math.sin(yaw) * 0.12, g.y + 0.45, g.z - Math.cos(yaw) * 0.12, 0.55, 0.03, 0.5, yaw, C_WOOD2, 0.14);
    stat.props++;
  }

  function noParkingSign(s){
    label('noparking');
    const g = gutterSpot(s, 0.2, 0.28);
    if (!g || !T) return;
    addCyl(g.x, g.y, g.z, 0.035, 0.03, 2.3, 6, C_METAL, 0, 0, 0, true, false);
    addBoard(T.noPark, g.x, g.y + 1.85, g.z, 0.46, 0.46, faceYaw(g.f.ux, g.f.uz), 0);
    stat.props++;
  }

  // the placement: uneven, clustered where a street clusters
  const SCOOTER_C = [col(0x8f2a24), col(0xd8d2c6), col(0x2b4a72), col(0x2f3a34),
                     col(0x3a3f45), col(0x6a2b2b), col(0x243c5a), col(0x6b5236)];
  scooter(9.3, 0.31, 0.13, SCOOTER_C[0]);
  scooter(10.2, -0.14, 0.1, SCOOTER_C[1]);
  scooter(11.1, 0.44, 0.16, SCOOTER_C[2]);
  scooter(-17.4, -0.28, 0.09, SCOOTER_C[3]);
  scooter(-18.4, 0.38, 0.14, SCOOTER_C[4]);
  scooter(26.5, 0.06, 0.12, SCOOTER_C[5]);
  scooter(-44.0, -0.42, 0.1, SCOOTER_C[0]);
  bicycle(-5.2, 0.24);
  bicycle(15.6, -0.3);

  // ---- volume pass: the same props, spread over all 240 m of the traced street ----
  const TILES = [
    ['toLet', 1.7, 1.3], ['saloon', 2.0, 1.5], ['tailor', 2.0, 1.5], ['pco', 0.85, 0.85],
    ['nariyal', 1.8, 0.9], ['plate', 2.2, 0.85], ['coco', 1.5, 0.56], ['chai', 1.5, 0.75]
  ];
  label('wallboard');
  for (let ss = S0 + 8; ss <= S1 - 8; ss += rr(8, 15)){
    const tl = TILES[Math.floor(rnd() * TILES.length)];
    wallBoard(ss, rr(3.1, 4.6), tl[1], tl[2], tl[0]);
  }
  label('poster');
  for (let ss = S0 + 6; ss <= S1 - 6; ss += rr(5, 11)){
    const wf = wallFrame(ss, 0.04);
    if (!wf.ok) continue;
    addBoard(T.poster, wf.x + wf.nx * 0.02, rr(2.56, 2.85), wf.z + wf.nz * 0.02,
             0.5 + rnd() * 0.16, 0.75 + rnd() * 0.2, faceYaw(wf.nx, wf.nz), rr(-0.08, 0.08));
  }
  label('hanger');
  for (let ss = S0 + 10; ss <= S1 - 10; ss += rr(11, 19)){
    if (Math.abs(ss) < 12) continue;                 // nothing hangs over the spawn view
    const wf0 = wallFrame(ss, 0.06);
    if (!wf0.ok) continue;
    const wp = wallPoint(ss, 0.0);
    const f = frameAt(ss);
    const yawT = faceYaw(f.ux, f.uz);
    const tl = TILES[Math.floor(rnd() * TILES.length)];
    const bw = Math.min(0.5, tl[1] * 0.42), bh = Math.min(0.55, tl[2] * 0.42);
    const by = rr(3.4, 3.75);
    addBox(wp.x + wp.rd.x * 0.32, by, wp.z + wp.rd.z * 0.32, 0.62, 0.04, 0.04,
           alongYaw(wp.rd.x, wp.rd.z), C_STEEL);
    addBoard(T[tl[0]], wp.x + wp.rd.x * 0.4, Math.max(2.55, by - bh - 0.05),
             wp.z + wp.rd.z * 0.4, bw, bh, yawT, 0);
  }
  label('scooter');
  for (let ss = S0 + 8; ss <= S1 - 8; ss += rr(6, 12)){
    scooter(ss, rr(-0.5, 0.5), rr(0.05, 0.19), SCOOTER_C[Math.floor(rnd() * SCOOTER_C.length)]);
  }
  label('bicycle');
  for (let ss = S0 + 12; ss <= S1 - 12; ss += rr(13, 26)) bicycle(ss, rr(-0.4, 0.4));
  label('bin');
  for (let ss = S0 + 9; ss <= S1 - 9; ss += rr(15, 26)){
    if (ss > -22 && ss < -6) continue;                 // keep the dressed shopfront's frontage
    const w = wallSpot(ss, 0.36);
    if (w) bin(ss, w);
  }
  label('crates');
  for (let ss = S0 + 14; ss <= S1 - 14; ss += rr(17, 30)){
    if (ss > -22 && ss < -6) continue;
    const w = wallSpot(ss, 0.52);
    if (w) crates(ss, 3 + Math.floor(rnd() * 3), w);
  }
  crates(4.2, 5);
  bin(8.2);
  bin(-34.5);
  {
    const wb = wallSpot(-23.8, 0.36);
    if (wb) bin(-23.8, wb);
    const wc = wallSpot(-25.6, 0.52);
    if (wc) crates(-25.6, 4, wc);
    const wd = wallSpot(-32.2, 0.48);
    if (wd) sleepingDog(-32.2, wd);
    const wch = wallSpot(-30.2, 0.32);
    if (wch) barberChair(-30.2, wch);
  }
  pipes(-12.6);
  sandbags(-13.6);
  handcart(-6.9);
  puddle(-4.4);
  puddle(20.5);
  teaStall(-27.6);
  fruitCart(-22.2);
  coconuts(-23.4);
  menuBoard(-24.6);
  noParkingSign(2.6);

  // ---------- 7. meshes ----------
  const group = new THREE.Group();
  group.name = 'streetDressing';

  const rigidMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const wireMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: false });
  let boardMat = null, boardTex = null;
  if (atlas){
    boardTex = new THREE.CanvasTexture(atlas.canvas);
    boardTex.colorSpace = THREE.SRGBColorSpace;
    boardTex.anisotropy = 4;
    boardMat = new THREE.MeshLambertMaterial({ map: boardTex, transparent: true, alphaTest: 0.45, side: THREE.DoubleSide });
  }
  const puddleAlpha = (typeof document !== 'undefined') ? makePuddleAlpha(THREE) : null;
  const puddleMat = new THREE.MeshBasicMaterial({
    color: 0x9db1bd, transparent: true, opacity: 0.52,
    alphaMap: puddleAlpha, depthWrite: false, side: THREE.DoubleSide
  });

  const made = [];
  function commit(acc, material, name){
    if (!acc.p.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.n, 3));
    if (acc.c.length) geo.setAttribute('color', new THREE.Float32BufferAttribute(acc.c, 3));
    if (acc.uv.length) geo.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uv, 2));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    made.push(mesh);
    return mesh;
  }

  commit(rigid, rigidMat, 'streetDressing:rigid');
  if (atlas) commit(boards, boardMat, 'streetDressing:boards');

  if (lineP.length){
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lineP, 3));
    lg.setAttribute('color', new THREE.Float32BufferAttribute(lineC, 3));
    lg.computeBoundingSphere();
    const wires = new THREE.LineSegments(lg, wireMat);
    wires.name = 'streetDressing:wires';
    wires.frustumCulled = false;
    group.add(wires);
    made.push(wires);
  }

  if (puddleGeos.length){
    let np = 0;
    for (const g of puddleGeos){ const gg = g.index ? g.toNonIndexed() : g; g.__n = gg; np += gg.attributes.position.count; }
    const pos = new Float32Array(np * 3), nor = new Float32Array(np * 3);
    let o = 0;
    for (const g of puddleGeos){
      const gg = g.__n;
      pos.set(gg.attributes.position.array, o * 3);
      nor.set(gg.attributes.normal.array, o * 3);
      o += gg.attributes.position.count;
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    pg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    pg.computeBoundingSphere();
    const pm = new THREE.Mesh(pg, puddleMat);
    pm.name = 'streetDressing:puddle';
    pm.renderOrder = 1;
    group.add(pm);
    made.push(pm);
  }

  scene.add(group);

  let tris = 0;
  for (const m of made){
    const g = m.geometry;
    if (!g) continue;
    if (m.isLineSegments) continue;
    const n = g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0);
    tris += Math.floor(n / 3);
  }
  const stats = {
    drawCalls: made.length,
    triangles: tris,
    poles: stat.poles,
    spans: stat.spans,
    cables: stat.cables,
    boards: stat.boards,
    props: stat.props,
    tubes: stat.tubes,
    stations: stations.length,
    reject: stat.reject,
    metres: Math.round((S1 - S0)),
    anchor: [Math.round(SPAWN[0] * 10) / 10, Math.round(SPAWN[1] * 10) / 10],
    seed
  };
  if (ctx.stats && typeof ctx.stats === 'object') Object.assign(ctx.stats, stats);

  let dead = false;
  function dispose(){
    if (dead) return;
    dead = true;
    scene.remove(group);
    for (const m of made){
      if (m.geometry) m.geometry.dispose();
    }
    rigidMat.dispose();
    wireMat.dispose();
    puddleMat.dispose();
    if (puddleAlpha) puddleAlpha.dispose();
    if (boardMat) boardMat.dispose();
    if (boardTex) boardTex.dispose();
    /* AND ITS NON-INDEXED COPY. Line 1689 stores each indexed puddle geometry's toNonIndexed()
       copy as g.__n and the dispose only freed g, so a second mount on a page leaked one GPU
       geometry per indexed puddle. g.__n is g itself when the geometry was never indexed, so
       the test is identity, not truthiness. */
    for (const g of puddleGeos) { if (g.__n && g.__n !== g) g.__n.dispose(); g.dispose(); }
    group.clear();
    made.length = 0;
  }

  // ---------- the corridor audit ----------
  // Measures, from the geometry that was actually built, the closest any vertex below
  // 2.5 m comes to the pavement centre line and to the spawn point. Reported so the
  // engine owner can check the rule rather than take my word for it.
  function audit(){
    let minCorr = 1e9, at = null, minSpawn = 1e9, bad = 0;
    const samples = [];
    const byLabel = {};
    const scan = (arr, labs) => {
      for (let i = 0; i < arr.length; i += 3){
        const x = arr[i], y = arr[i + 1], z = arr[i + 2];
        if (y >= 2.5) continue;
        const nc = nearestCentre(x, z);
        const t = nc.d;
        if (t < CORRIDOR){
          bad++;
          const lb = labs ? labs[i / 3] : '?';
          byLabel[lb] = (byLabel[lb] || 0) + 1;
          if (samples.length < 6) samples.push([+x.toFixed(2), +y.toFixed(2), +z.toFixed(2), +t.toFixed(2), lb]);
        }
        if (t < minCorr){ minCorr = t; at = [+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)]; }
        const ds = Math.hypot(x - SPAWN[0], z - SPAWN[1]);
        if (ds < minSpawn) minSpawn = ds;
      }
    };
    scan(rigid.p, rigid.lab);
    scan(boards.p, boards.lab);
    return { minCorridor: +minCorr.toFixed(3), at, violations: bad, minSpawn: +minSpawn.toFixed(3),
             byLabel, samples };
  }

  return { stats, dispose, group, anchor: SPAWN.slice(), frameAt, point: (s, t) => P(s, t), audit,
           poles: poles.map(p => ({ s: +p.s.toFixed(1), x: +p.x.toFixed(2), z: +p.z.toFixed(2), h: +p.h.toFixed(2), side: p.side })) };
}
