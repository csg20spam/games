/* people.mjs - the Bandra street crowd: faces, turning heads, varied gaits.
   ---------------------------------------------------------------------------
   One module, no imports, no external assets. Exports one function:

     export function mountPeople(ctx)
       ctx.scene    THREE.Scene to add to
       ctx.camera   THREE.Camera (read only)
       ctx.THREE    the three.js namespace
       ctx.world    { pavementAt(x,z), solid(x,z,r), car:{x,z,heading} }
       ctx.seed     number; the same seed gives the same crowd
       ctx.stats    object to write { drawCalls, triangles } into
       ctx.player   optional {x,z}
       ctx.count    optional figure count (default 40)

   Everything is drawn procedurally: one canvas atlas of 64 painted faces,
   instanced body and head meshes, a shadow sheet. Three draw calls for the
   whole crowd. The handle exposes update(dt), dispose() and debug().
   --------------------------------------------------------------------------- */

const TAU = Math.PI * 2;

/* material tags carried per vertex */
const CLOTH = 0, SKIN = 1, HAIR = 2, SHOE = 3, ACCENT = 4, TROUSER = 5, KIT = 6, FACE = 7,
      HAIR2 = 8;

/* limb segments carried per vertex, so the vertex shader can swing them */
const SEG_NONE = 0,
      SEG_THIGH_L = 1, SEG_SHIN_L = 2, SEG_THIGH_R = 3, SEG_SHIN_R = 4,
      SEG_UPARM_L = 5, SEG_FORE_L = 6, SEG_UPARM_R = 7, SEG_FORE_R = 8;

/* clothing / kit bits: a vertex belongs to bit N and only shows when the
   figure's mask has that bit. Bit 0 means always. */
const BM = (n) => 1 << (n - 1);   /* a garment's bit in a figure's mask */
const B_KURTA = 1, B_SAREE = 2, B_DUPATTA = 3, B_BAG = 4, B_PACK = 5,
      B_PHONE = 6, B_STICK = 7, B_CAP = 8, B_HIJAB = 9, B_LONGHAIR = 10, B_CRATE = 11,
      B_LOAD = 12, B_SEAT = 13;

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const norm = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

/* --------------------------------------------------------------- geometry --
   Triangle soup with a normal, a material tag, a limb segment and a bit per
   vertex. Flat normals: the world is low-poly and so is this.               */
function Geo() {
  const pos = [], nrm = [], part = [], seg = [], bit = [], uvs = [];
  let anyUV = false;
  function push(v, n, p, s, b, uv) {
    pos.push(v[0], v[1], v[2]);
    nrm.push(n[0], n[1], n[2]);
    part.push(p); seg.push(s); bit.push(b);
    if (uv) { uvs.push(uv[0], uv[1]); anyUV = true; } else uvs.push(0, 0);
  }
  function tri(a, b, c, p, s, bt, ua, ub, uc) {
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const l = Math.hypot(nx, ny, nz) || 1;
    const n = [nx / l, ny / l, nz / l];
    push(a, n, p, s, bt, ua); push(b, n, p, s, bt, ub); push(c, n, p, s, bt, uc);
  }
  function quad(a, b, c, d, p, s, bt, ua, ub, uc, ud) {
    tri(a, b, c, p, s, bt, ua, ub, uc);
    tri(a, c, d, p, s, bt, ua, uc, ud);
  }
  /* a prism from a stack of elliptical rings; angle 0 is +Z (front).
     arc: [from, to] in radians limits which sides are emitted. */
  function prism(rings, sides, p, s, bt, arc) {
    const a0 = arc ? arc[0] : 0, a1 = arc ? arc[1] : TAU;
    for (let i = 0; i < rings.length - 1; i++) {
      const A = rings[i], B = rings[i + 1];
      for (let k = 0; k < sides; k++) {
        const t0 = a0 + (a1 - a0) * (k / sides), t1 = a0 + (a1 - a0) * ((k + 1) / sides);
        const mid = (t0 + t1) / 2;
        if (arc && (mid < a0 - 1e-4 || mid > a1 + 1e-4)) continue;
        const pt = (R, t) => [(R.cx || 0) + Math.sin(t) * R.rx, R.y, (R.cz || 0) + Math.cos(t) * R.rz];
        quad(pt(A, t0), pt(A, t1), pt(B, t1), pt(B, t0), p, s, bt);
      }
    }
  }
  function box(c, h, p, s, bt) {
    const [cx, cy, cz] = c, [hx, hy, hz] = h;
    const v = (i, j, k) => [cx + i * hx, cy + j * hy, cz + k * hz];
    quad(v(-1,-1,1), v(1,-1,1), v(1,1,1), v(-1,1,1), p, s, bt);
    quad(v(1,-1,-1), v(-1,-1,-1), v(-1,1,-1), v(1,1,-1), p, s, bt);
    quad(v(-1,-1,-1), v(-1,-1,1), v(-1,1,1), v(-1,1,-1), p, s, bt);
    quad(v(1,-1,1), v(1,-1,-1), v(1,1,-1), v(1,1,1), p, s, bt);
    quad(v(-1,1,1), v(1,1,1), v(1,1,-1), v(-1,1,-1), p, s, bt);
    quad(v(-1,-1,-1), v(1,-1,-1), v(1,-1,1), v(-1,-1,1), p, s, bt);
  }
  function capRing(R, sides, p, s, bt) {
    const c = [R.cx || 0, R.y, R.cz || 0];
    for (let k = 0; k < sides; k++) {
      const t0 = k / sides * TAU, t1 = (k + 1) / sides * TAU;
      const a = [c[0] + Math.sin(t0) * R.rx, R.y, c[2] + Math.cos(t0) * R.rz];
      const b = [c[0] + Math.sin(t1) * R.rx, R.y, c[2] + Math.cos(t1) * R.rz];
      tri(c, a, b, p, s, bt);
    }
  }
  function build() {
    return {
      position: new Float32Array(pos), normal: new Float32Array(nrm),
      aPart: new Float32Array(part), aSeg: new Float32Array(seg),
      aBit: new Float32Array(bit), uv: new Float32Array(uvs),
      tris: pos.length / 9
    };
  }
  return { tri, quad, prism, box, capRing, build, hasUV: () => anyUV };
}

/* ------------------------------------------------------------------- body --
   Built in metres for a 1.70 m figure, origin between the feet, +Z forward.
   The instance matrix scales it to each figure's height.                    */
function bodyGeometry() {
  const G = Geo();
  const sides = 8;

  /* torso: hips to shoulders, tapering at the waist */
  G.prism([
    { y: 0.84, rx: 0.132, rz: 0.094 },
    { y: 0.95, rx: 0.152, rz: 0.101 },
    { y: 1.04, rx: 0.143, rz: 0.094 },
    { y: 1.16, rx: 0.156, rz: 0.104 },
    { y: 1.30, rx: 0.170, rz: 0.108 },
    { y: 1.348, rx: 0.176, rz: 0.104 },
    { y: 1.396, rx: 0.150, rz: 0.090 },
    { y: 1.428, rx: 0.122, rz: 0.078 },
    { y: 1.452, rx: 0.094, rz: 0.064 }
  ], sides, CLOTH, SEG_NONE, 0);
  G.capRing({ y: 0.84, rx: 0.132, rz: 0.094 }, sides, CLOTH, SEG_NONE, 0);
  G.capRing({ y: 1.452, rx: 0.094, rz: 0.064 }, sides, CLOTH, SEG_NONE, 0);

  /* neck: short, and inside the head's own neck stub so the joint never gaps */
  G.prism([
    { y: 1.36, rx: 0.052, rz: 0.052 },
    { y: 1.50, rx: 0.047, rz: 0.047 }
  ], 6, SKIN, SEG_NONE, 0);

  /* legs */
  for (const s of [-1, 1]) {
    const cx = s * 0.095;
    const thigh = s < 0 ? SEG_THIGH_L : SEG_THIGH_R;
    const shin = s < 0 ? SEG_SHIN_L : SEG_SHIN_R;
    G.prism([
      { y: 0.99, rx: 0.083, rz: 0.091, cx },
      { y: 0.75, rx: 0.072, rz: 0.080, cx },
      { y: 0.50, rx: 0.060, rz: 0.066, cx }
    ], 6, TROUSER, thigh, 0);
    G.prism([
      { y: 0.50, rx: 0.060, rz: 0.066, cx },
      { y: 0.28, rx: 0.049, rz: 0.053, cx },
      { y: 0.10, rx: 0.039, rz: 0.045, cx }
    ], 6, TROUSER, shin, 0);
    G.box([cx, 0.045, 0.045], [0.052, 0.043, 0.115], SHOE, shin, 0);
  }

  /* arms: sleeve on the upper arm, bare forearm, hand */
  for (const s of [-1, 1]) {
    const cx = s * 0.142;
    const up = s < 0 ? SEG_UPARM_L : SEG_UPARM_R;
    const fore = s < 0 ? SEG_FORE_L : SEG_FORE_R;
    G.prism([
      { y: 1.400, rx: 0.015, rz: 0.019, cx: s * 0.116 },
      { y: 1.352, rx: 0.050, rz: 0.054, cx },
      { y: 1.24, rx: 0.044, rz: 0.048, cx },
      { y: 1.08, rx: 0.039, rz: 0.043, cx }
    ], 6, CLOTH, up, 0);
    G.prism([
      { y: 1.08, rx: 0.038, rz: 0.042, cx },
      { y: 0.95, rx: 0.033, rz: 0.036, cx },
      { y: 0.83, rx: 0.029, rz: 0.032, cx }
    ], 6, SKIN, fore, 0);
    G.box([cx, 0.79, 0.008], [0.031, 0.047, 0.024], SKIN, fore, 0);
  }

  /* kurta: a flared hem from the waist to the knee */
  G.prism([
    { y: 1.02, rx: 0.148, rz: 0.099 },
    { y: 0.86, rx: 0.160, rz: 0.108 },
    { y: 0.64, rx: 0.172, rz: 0.118 }
  ], sides, CLOTH, SEG_NONE, B_KURTA);

  /* saree: a long skirt with a border, and the pallu over the shoulder */
  G.prism([
    { y: 1.00, rx: 0.156, rz: 0.102 },
    { y: 0.62, rx: 0.198, rz: 0.150 },
    { y: 0.24, rx: 0.244, rz: 0.192 }
  ], sides, ACCENT, SEG_NONE, B_SAREE);
  G.prism([
    { y: 0.24, rx: 0.244, rz: 0.192 },
    { y: 0.13, rx: 0.252, rz: 0.198 }
  ], sides, CLOTH, SEG_NONE, B_SAREE);
  G.capRing({ y: 0.13, rx: 0.252, rz: 0.198 }, sides, CLOTH, SEG_NONE, B_SAREE);
  /* pallu: it leaves the left shoulder, crosses the chest on the diagonal and
     wraps round the right hip, so from behind it is a fall of cloth and not a
     panel hung on the back */
  G.quad([-0.100, 1.40, 0.055], [-0.012, 1.41, 0.095], [0.055, 1.20, 0.125], [-0.055, 1.18, 0.108], ACCENT, SEG_NONE, B_SAREE);
  G.quad([-0.055, 1.18, 0.108], [0.055, 1.20, 0.125], [0.150, 1.02, 0.090], [0.045, 0.99, 0.108], ACCENT, SEG_NONE, B_SAREE);
  G.quad([-0.100, 1.40, 0.055], [-0.055, 1.18, 0.108], [0.045, 0.99, 0.108], [0.010, 0.96, 0.050], ACCENT, SEG_NONE, B_SAREE);
  G.quad([-0.100, 1.40, 0.055], [-0.104, 1.39, -0.060], [-0.060, 1.14, -0.120], [-0.055, 1.18, 0.108], ACCENT, SEG_NONE, B_SAREE);

  /* dupatta: a panel over the left shoulder down the front */
  /* dupatta: it hangs off the left shoulder at an angle, across to the right
     hip, with a fold so it is cloth and not a bib */
  G.quad([-0.108, 1.40, 0.040], [-0.038, 1.41, 0.088], [0.020, 1.12, 0.112], [-0.070, 1.10, 0.080], ACCENT, SEG_NONE, B_DUPATTA);
  G.quad([-0.070, 1.10, 0.080], [0.020, 1.12, 0.112], [0.088, 0.92, 0.086], [-0.010, 0.90, 0.062], ACCENT, SEG_NONE, B_DUPATTA);
  G.quad([-0.108, 1.40, 0.040], [-0.106, 1.39, -0.055], [-0.048, 1.10, -0.105], [-0.070, 1.10, 0.080], ACCENT, SEG_NONE, B_DUPATTA);
  G.quad([-0.070, 1.10, 0.080], [-0.048, 1.10, -0.105], [-0.004, 0.90, -0.075], [-0.010, 0.90, 0.062], ACCENT, SEG_NONE, B_DUPATTA);

  /* shoulder bag and its strap */
  G.box([0.215, 0.92, 0.035], [0.072, 0.105, 0.048], KIT, SEG_NONE, B_BAG);
  G.quad([-0.12, 1.41, 0.02], [-0.09, 1.41, -0.02], [0.19, 1.02, -0.02], [0.20, 1.02, 0.02], KIT, SEG_NONE, B_BAG);

  /* backpack */
  G.box([0, 1.20, -0.165], [0.125, 0.165, 0.062], KIT, SEG_NONE, B_PACK);
  G.box([0, 1.10, -0.10], [0.135, 0.022, 0.030], KIT, SEG_NONE, B_PACK);

  /* phone, in the right hand: it rides the forearm so the hand keeps it */
  G.box([0.145, 0.805, 0.062], [0.030, 0.056, 0.007], KIT, SEG_FORE_R, B_PHONE);

  /* THE CRATE IS GONE, 22 Dec 21:02. It was a 0.60 x 0.32 x 0.28 box hung at
     body-local x 0.38 to 0.98 - nearly a metre from the carrier's own hand, held
     by nothing, on the strength of a second carrier who is placed 1.35 m away and
     can be moved by a re-anchor or the player's bubble. Broken formation, floating
     box. Two people walking together is worth keeping; a crate that is only
     carried when the pair holds station is not. */

  /* walking stick */
  /* 22 mm square, not 11. This helper takes HALF extents - the crate below is
     0.225 half for a 0.45 m footprint - so a 0.011 half is a 22 mm stick, which
     is what a wooden walking stick actually is. Projected at 6 m in a 915-wide
     frame it is 1.3 px wide and 56 px tall: the LENGTH is the cue and the width is
     a hairline, so it reads as a thin dark line at 6 m, less at 12 and not at all
     at 22. Do not "thicken it to read at 20 m" without knowing that: at 22 m the
     whole figure is 50 px tall. */
  G.box([0.315, 0.52, 0.10], [0.011, 0.50, 0.011], KIT, SEG_NONE, B_STICK);

  /* a crate to sit on, for the seated vendor. It is BODY geometry, so it rides the
     body matrix and stays under him wherever he is placed and whenever the cast is
     re-anchored; a seat placed as a street prop would have to be found in the scene
     and would not follow him. The box spans body space y 0.28 to 0.95, which is
     0.67 m tall after the seated body is dropped 0.23 m, so its top lands exactly at
     the hip and its base on the pavement - the same 0.67 m as the handcart bed the
     seat height came from. Without it the vendor sat on nothing, which read worse
     than standing behind his cart. */
  G.box([0, 0.615, 0], [0.225, 0.335, 0.225], KIT, SEG_NONE, B_SEAT);

  return G.build();
}

/* ------------------------------------------------------------------- head --
   Local origin at the neck joint, so the head can be turned by its own matrix
   without touching the body. 0.215 m of skull above the jaw, 0.184 m wide.
   The face is a curved patch on the front, uv-mapped to one cell of the face
   atlas; everything else is flat skin sampled from the instance colour.      */
function headGeometry() {
  const G = Geo();
  const sides = 10;

  G.prism([
    { y: -0.060, rx: 0.046, rz: 0.052 },
    { y: 0.004, rx: 0.054, rz: 0.072 },
    { y: 0.035, rx: 0.066, rz: 0.088 },
    { y: 0.075, rx: 0.074, rz: 0.097 },
    { y: 0.118, rx: 0.078, rz: 0.100 },
    { y: 0.165, rx: 0.075, rz: 0.097 },
    { y: 0.200, rx: 0.062, rz: 0.082 },
    { y: 0.216, rx: 0.028, rz: 0.038 }
  ], sides, SKIN, SEG_NONE, 0);
  G.capRing({ y: 0.216, rx: 0.028, rz: 0.038 }, sides, SKIN, SEG_NONE, 0);

  /* ears */
  for (const s of [-1, 1]) G.box([s * 0.078, 0.108, 0.0], [0.011, 0.028, 0.020], SKIN, SEG_NONE, 0);

  /* the face patch: 4 x 5 quads, bulged at the cheeks and tucked at the edges */
  const COLS = 4, ROWS = 5;
  const P = (u, v) => {
    const sx = (u - 0.5) * 2, sy = v;
    const wide = 1 - 0.11 * Math.pow(Math.abs(sy - 0.45) * 1.8, 2);
    const x = sx * 0.075 * wide;
    const y = 0.012 + sy * 0.170;
    const z = 0.104 - 0.044 * sx * sx - 0.012 * Math.pow(Math.max(0, sy - 0.74) * 3.8, 2);
    return [x, y, z];
  };
  const UV = (u, v) => [0.05 + u * 0.90, 0.035 + (1 - v) * 0.93];
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      const u0 = i / COLS, u1 = (i + 1) / COLS, v0 = j / ROWS, v1 = (j + 1) / ROWS;
      G.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), FACE, SEG_NONE, 0,
             UV(u0, v0), UV(u1, v0), UV(u1, v1), UV(u0, v1));
    }
  }
  /* nose: a wedge, so the face has a profile and not only paint */
  const nbr = 0.0060, nmid = 0.0095, ntip = 0.0115, nbase = 0.0145;
  const ybr = 0.110, ymid = 0.094, ytip = 0.086, ybase = 0.079;
  const zbr = 0.103, zmid = 0.110, ztip = 0.115, zbase = 0.104;
  G.quad([-nbr, ybr, zbr], [nbr, ybr, zbr], [nmid, ymid, zmid], [-nmid, ymid, zmid], SKIN, SEG_NONE, 0);
  G.quad([-nmid, ymid, zmid], [nmid, ymid, zmid], [ntip, ytip, ztip], [-ntip, ytip, ztip], SKIN, SEG_NONE, 0);
  G.quad([-ntip, ytip, ztip], [ntip, ytip, ztip], [nbase, ybase, zbase], [-nbase, ybase, zbase], SKIN, SEG_NONE, 0);
  G.tri([-nbr, ybr, zbr - 0.004], [-nmid, ymid, zmid - 0.004], [-ntip, ytip, ztip - 0.004], SKIN, SEG_NONE, 0);
  G.tri([-ntip, ytip, ztip - 0.004], [-nbase, ybase, zbase - 0.006], [-nbr, ybr, zbr - 0.004], SKIN, SEG_NONE, 0);
  G.tri([nbr, ybr, zbr - 0.004], [ntip, ytip, ztip - 0.004], [nmid, ymid, zmid - 0.004], SKIN, SEG_NONE, 0);
  G.tri([nbase, ybase, zbase - 0.006], [ntip, ytip, ztip - 0.004], [nbr, ybr, zbr - 0.004], SKIN, SEG_NONE, 0);

  /* hair: back and sides first, then the crown over the forehead */
  /* hair: a lumpy mass rather than a dome. A nape that reaches the collar at
     the back, a jagged fringe over the forehead, and one swept lock laid over
     the crown so the silhouette breaks and the hair reads as hair. */
  const RAD = Math.PI / 180;
  const lump = (t, i) => 1 + 0.055 * Math.abs(Math.sin(t * 5 + i * 0.7)) + 0.028 * Math.abs(Math.sin(t * 9 + i * 1.9));
  const band = (rings, sides, a0, a1, phase, flat0) => {
    for (let i = 0; i < rings.length - 1; i++) {
      const A = rings[i], B = rings[i + 1];
      for (let k = 0; k < sides; k++) {
        const t0 = a0 + (a1 - a0) * (k / sides), t1 = a0 + (a1 - a0) * ((k + 1) / sides);
        const aA = A.amp === undefined ? 1 : A.amp, aB = B.amp === undefined ? 1 : B.amp;
        const j0 = 1 + (lump(t0, i + phase) - 1) * aA;
        const j1 = 1 + (lump(t1, i + phase) - 1) * aB;
        G.quad(
          [Math.sin(t0) * A.rx * j0, A.y, Math.cos(t0) * A.rz * j0],
          [Math.sin(t1) * A.rx * j1, A.y, Math.cos(t1) * A.rz * j1],
          [Math.sin(t1) * B.rx * j1, B.y, Math.cos(t1) * B.rz * j1],
          [Math.sin(t0) * B.rx * j0, B.y, Math.cos(t0) * B.rz * j0],
          HAIR, SEG_NONE, 0);
      }
    }
  };
  /* back and nape, down to the collar, and up over the ears */
  /* the hem is a cut edge, not the place where the hair mass happens to cross
     the skull: one smooth curve, lowest at the nape and rising to the sides,
     with a sub-4 mm ripple so it is not a perfect arc. A second, darker shell
     sits 7 mm lower and just proud of it, so hair meets skin as a soft edge. */
  const skullRx = (y) => y <= 0.035 ? lerp(0.054, 0.066, (y - 0.004) / 0.031)
                     : y <= 0.075 ? lerp(0.066, 0.074, (y - 0.035) / 0.040)
                     : lerp(0.074, 0.078, Math.min(1, (y - 0.075) / 0.043));
  const skullRz = (y) => y <= 0.035 ? lerp(0.072, 0.088, (y - 0.004) / 0.031)
                     : y <= 0.075 ? lerp(0.088, 0.097, (y - 0.035) / 0.040)
                     : lerp(0.097, 0.100, Math.min(1, (y - 0.075) / 0.043));
  const hemY = (t) => 0.027 - 0.017 * (1 + Math.cos(t - Math.PI)) * 0.5
                    + 0.0015 * Math.sin(t * 9 + 0.7) + 0.0008 * Math.sin(t * 5 + 2.1);
  const hem = (sides, a0, a1, off, yOff, topFn, part) => {
    for (let k = 0; k < sides; k++) {
      const t0 = a0 + (a1 - a0) * (k / sides), t1 = a0 + (a1 - a0) * ((k + 1) / sides);
      const y0 = hemY(t0) + yOff, y1 = hemY(t1) + yOff;
      const u0 = topFn(t0), u1 = topFn(t1);
      G.quad([Math.sin(t0) * (skullRx(y0) + off), y0, Math.cos(t0) * (skullRz(y0) + off)],
             [Math.sin(t1) * (skullRx(y1) + off), y1, Math.cos(t1) * (skullRz(y1) + off)],
             [Math.sin(t1) * (skullRx(u1) + off), u1, Math.cos(t1) * (skullRz(u1) + off)],
             [Math.sin(t0) * (skullRx(u0) + off), u0, Math.cos(t0) * (skullRz(u0) + off)],
             part, SEG_NONE, 0);
    }
  };
  /* a thin darker lip just under the hair edge, so the hair does not end on a
     hard line against the skin */
  hem(7, 74 * RAD, 286 * RAD, 0.0102, -0.0085, (t) => hemY(t) + 0.0035, HAIR2);
  hem(9, 74 * RAD, 286 * RAD, 0.0080, 0, () => 0.090, HAIR);
  band([
    { y: 0.090, rx: 0.086, rz: 0.108 },
    { y: 0.158, rx: 0.089, rz: 0.109 },
    { y: 0.198, rx: 0.085, rz: 0.102 }
  ], 9, 74 * RAD, 286 * RAD, 0);
  /* crown */
  band([
    { y: 0.198, rx: 0.084, rz: 0.100 },
    { y: 0.216, rx: 0.070, rz: 0.086 },
    { y: 0.230, rx: 0.032, rz: 0.042 }
  ], 12, 0, TAU, 2);
  G.capRing({ y: 0.230, rx: 0.032, rz: 0.042 }, 12, HAIR, SEG_NONE, 0);
  /* fringe: a broken hairline, each clump a different length */
  for (let k = 0; k < 7; k++) {
    const t0 = (-60 + 120 * k / 7) * RAD, t1 = (-60 + 120 * (k + 1) / 7) * RAD;
    const y0 = 0.166 + 0.016 * Math.sin(k * 2.3 + 0.6);
    const y1 = 0.166 + 0.016 * Math.sin((k + 1) * 2.3 + 0.6);
    G.quad(
      [Math.sin(t0) * 0.084, 0.200, Math.cos(t0) * 0.101],
      [Math.sin(t1) * 0.084, 0.200, Math.cos(t1) * 0.101],
      [Math.sin(t1) * 0.090, y1, Math.cos(t1) * 0.107],
      [Math.sin(t0) * 0.090, y0, Math.cos(t0) * 0.107],
      HAIR, SEG_NONE, 0);
  }
  /* one lock swept over the crown, raised, so it casts a step */
  const lk = (t, y, rr) => [Math.sin(t) * 0.084 * rr, y, Math.cos(t) * 0.100 * rr];
  G.quad(lk(-78 * RAD, 0.186, 1.03), lk(-22 * RAD, 0.196, 1.05), lk(-14 * RAD, 0.214, 1.05), lk(-72 * RAD, 0.204, 1.03), HAIR, SEG_NONE, 0);
  G.quad(lk(-22 * RAD, 0.196, 1.05), lk(16 * RAD, 0.198, 1.04), lk(22 * RAD, 0.214, 1.04), lk(-14 * RAD, 0.214, 1.05), HAIR, SEG_NONE, 0);

  /* long hair: a fall behind the shoulders and two locks at the jaw */
  G.quad([-0.078, 0.195, -0.086], [0.078, 0.195, -0.086], [0.068, -0.115, -0.092], [-0.068, -0.115, -0.092], HAIR, SEG_NONE, B_LONGHAIR);
  G.quad([-0.078, 0.195, -0.086], [-0.068, -0.115, -0.092], [-0.064, -0.115, 0.006], [-0.084, 0.150, 0.014], HAIR, SEG_NONE, B_LONGHAIR);
  G.quad([0.078, 0.195, -0.086], [0.084, 0.150, 0.014], [0.064, -0.115, 0.006], [0.068, -0.115, -0.092], HAIR, SEG_NONE, B_LONGHAIR);

  /* cap: crown and brim */
  G.prism([
    { y: 0.168, rx: 0.086, rz: 0.109 },
    { y: 0.205, rx: 0.082, rz: 0.104 },
    { y: 0.220, rx: 0.050, rz: 0.060 }
  ], sides, ACCENT, SEG_NONE, B_CAP);
  G.capRing({ y: 0.220, rx: 0.050, rz: 0.060 }, sides, ACCENT, SEG_NONE, B_CAP);
  G.quad([-0.078, 0.170, 0.100], [0.078, 0.170, 0.100], [0.062, 0.163, 0.178], [-0.062, 0.163, 0.178], ACCENT, SEG_NONE, B_CAP);

  /* dupatta or hijab over the head: a hood with the face left open */
  const HOOD = [50 * Math.PI / 180, 310 * Math.PI / 180];
  /* the hood has to sit PROUD of the hair cap, not inside it. It was 0.089 rx
     against a hair cap of 0.089 rx and topped out at 0.226 against a crown at
     0.230, so the hair rendered straight through it and the hijab figure read as
     a woman with long hair - which is exactly what the first frames showed, and
     what a white-hair control proved: the visible mass turned white with the
     hair and never took the accent colour. */
  G.prism([
    { y: -0.140, rx: 0.118, rz: 0.134 },
    { y: 0.010, rx: 0.106, rz: 0.128 },
    { y: 0.100, rx: 0.100, rz: 0.122 },
    { y: 0.170, rx: 0.098, rz: 0.118 },
    { y: 0.210, rx: 0.086, rz: 0.104 },
    { y: 0.238, rx: 0.046, rz: 0.058 }
  ], sides, ACCENT, SEG_NONE, B_HIJAB, HOOD);
  G.capRing({ y: 0.238, rx: 0.046, rz: 0.058 }, sides, ACCENT, SEG_NONE, B_HIJAB);

  /* a load carried on the crown. This is head geometry, not body geometry, and
     that is the whole point: the head has its own instance matrix, so a bundle
     built here follows the head when the walk cycle bobs the body and when the
     head turns to look at something. Built on the body it would slide off the
     moment the figure walked. A pad, a bundle and a smaller bundle on top, so it
     reads as goods rather than as a hat. */
  G.capRing({ y: 0.232, rx: 0.120, rz: 0.135 }, sides, KIT, SEG_NONE, B_LOAD);
  G.box([0, 0.320, -0.010], [0.135, 0.085, 0.115], KIT, SEG_NONE, B_LOAD);
  G.box([0.010, 0.428, -0.005], [0.098, 0.048, 0.082], KIT, SEG_NONE, B_LOAD);

  return G.build();
}

/* ------------------------------------------------------------------ faces --
   Sixty-four painted faces in one canvas atlas. Each cell is a front view:
   skin, brows, eyes with an iris and a lid, a nose shadow, lips, and enough
   asymmetry (one brow lower, one eye a shade smaller, a mouth pulled to one
   side) that no two read as the same person.                                */
const SKINS = [
  [0.97, 0.84, 0.72], [0.94, 0.78, 0.63], [0.89, 0.71, 0.55],
  [0.83, 0.63, 0.46], [0.75, 0.55, 0.39], [0.67, 0.47, 0.32],
  [0.58, 0.40, 0.27], [0.49, 0.33, 0.22]
];
const HAIRS = [
  [0.09, 0.07, 0.06], [0.13, 0.09, 0.07], [0.19, 0.13, 0.09],
  [0.29, 0.20, 0.14], [0.46, 0.44, 0.42], [0.78, 0.77, 0.74]
];

function css(c, a) {
  return 'rgba(' + Math.round(clamp(c[0], 0, 1) * 255) + ',' +
         Math.round(clamp(c[1], 0, 1) * 255) + ',' +
         Math.round(clamp(c[2], 0, 1) * 255) + ',' + a + ')';
}
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const jitter = (c, rng, amt) => [
  clamp(c[0] + (rng() - 0.5) * amt, 0.05, 1),
  clamp(c[1] + (rng() - 0.5) * amt, 0.05, 1),
  clamp(c[2] + (rng() - 0.5) * amt, 0.05, 1)
];

function faceParams(rng) {
  const sk = SKINS[Math.floor(rng() * SKINS.length)];
  const skin = jitter(sk, rng, 0.05);
  let hair = HAIRS[Math.floor(rng() * 4)];
  const age = rng();
  if (age > 0.78 && rng() < 0.6) hair = rng() < 0.5 ? HAIRS[4] : HAIRS[5];
  hair = jitter(hair, rng, 0.03);
  const female = rng() < 0.48;
  return {
    skin, hair, female, age,
    eyeW: 0.150 + rng() * 0.055,
    eyeH: 0.052 + rng() * 0.016,
    eyeSep: 0.175 + rng() * 0.035,
    tilt: (rng() - 0.5) * 0.10,
    iris: [0.22 + rng() * 0.20, 0.13 + rng() * 0.10, 0.06 + rng() * 0.06],
    browT: 0.018 + rng() * 0.016,
    browArch: 0.30 + rng() * 0.45,
    browY: 0.315 + rng() * 0.03,
    noseW: 0.55 + rng() * 0.45,
    noseLen: 0.10 + rng() * 0.05,
    mouthW: 0.125 + rng() * 0.055,
    mouthFull: 0.30 + rng() * 0.5,
    mouthTilt: (rng() - 0.5) * 0.22,
    lip: jitter([0.62, 0.34, 0.31], rng, 0.12),
    beard: (!female && rng() < 0.34) ? (rng() < 0.45 ? 2 : 1) : 0,
    stache: (!female && rng() < 0.42),
    glasses: rng() < 0.09,
    bindi: female && rng() < 0.55,
    asym: (rng() - 0.5) * 0.02,
    long: female && rng() < 0.62,
    smile: (rng() - 0.35) * 0.05
  };
}

function drawFace(g, S, p, rng) {
  const cx = S * 0.5;
  const skin = p.skin, dk = shade(skin, 0.62);
  const eyeY = S * 0.415, browY = S * p.browY, noseY = S * 0.575, mouthY = S * 0.775;

  /* base skin, lighter at the brow and warmer at the jaw */
  const bg = g.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0, css(shade(skin, 1.06), 1));
  bg.addColorStop(0.45, css(skin, 1));
  bg.addColorStop(0.86, css(shade(skin, 0.94), 1));
  bg.addColorStop(1, css(shade(skin, 0.80), 1));
  g.fillStyle = bg;
  g.fillRect(0, 0, S, S);

  /* the sides of the face fall away into shadow, which is what makes the flat
     patch read as a rounded head under the skull's own curvature */
  let sg = g.createLinearGradient(0, 0, S * 0.22, 0);
  sg.addColorStop(0, css(shade(skin, 0.72), 0.85));
  sg.addColorStop(1, css(shade(skin, 0.72), 0));
  g.fillStyle = sg; g.fillRect(0, 0, S * 0.24, S);
  sg = g.createLinearGradient(S, 0, S * 0.78, 0);
  sg.addColorStop(0, css(shade(skin, 0.70), 0.88));
  sg.addColorStop(1, css(shade(skin, 0.70), 0));
  g.fillStyle = sg; g.fillRect(S * 0.76, 0, S * 0.24, S);

  /* brow highlight, cheek warmth, jaw shadow */
  const fh = g.createRadialGradient(cx, S * 0.26, S * 0.01, cx, S * 0.26, S * 0.30);
  fh.addColorStop(0, css(shade(skin, 1.14), 0.35));
  fh.addColorStop(1, css(shade(skin, 1.14), 0));
  g.fillStyle = fh; g.fillRect(0, 0, S, S);
  for (const s of [-1, 1]) {
    const ch = g.createRadialGradient(cx + s * S * 0.19, S * 0.60, S * 0.01, cx + s * S * 0.19, S * 0.60, S * 0.16);
    ch.addColorStop(0, css([skin[0] * 1.02 + 0.06, skin[1] * 0.92, skin[2] * 0.88], 0.30));
    ch.addColorStop(1, css([skin[0], skin[1] * 0.92, skin[2] * 0.88], 0));
    g.fillStyle = ch; g.fillRect(0, 0, S, S);
  }
  const jw = g.createLinearGradient(0, S * 0.80, 0, S);
  jw.addColorStop(0, css(dk, 0));
  jw.addColorStop(1, css(dk, 0.55));
  g.fillStyle = jw; g.fillRect(0, S * 0.78, S, S * 0.22);

  /* eye sockets */
  for (const s of [-1, 1]) {
    const ex = cx + s * S * p.eyeSep;
    const ey = eyeY + (s > 0 ? S * p.asym : -S * p.asym);
    const so = g.createRadialGradient(ex, ey, S * 0.01, ex, ey, S * 0.115);
    so.addColorStop(0, css(shade(skin, 0.74), 0.42));
    so.addColorStop(1, css(shade(skin, 0.74), 0));
    g.fillStyle = so; g.beginPath(); g.arc(ex, ey, S * 0.115, 0, TAU); g.fill();
  }

  /* eyes */
  for (const s of [-1, 1]) {
    const ex = cx + s * S * p.eyeSep;
    const ey = eyeY + (s > 0 ? S * p.asym : -S * p.asym);
    const w = S * p.eyeW * (s > 0 ? 1.0 : 0.94);
    const h = S * p.eyeH * (s > 0 ? 1.0 : 0.92);
    g.save();
    g.translate(ex, ey);
    g.rotate(p.tilt * s);
    /* sclera */
    g.beginPath();
    g.moveTo(-w / 2, 0);
    g.quadraticCurveTo(-w * 0.1, -h * 1.05, w / 2, -h * 0.10);
    g.quadraticCurveTo(w * 0.1, h * 0.95, -w / 2, 0);
    g.closePath();
    g.fillStyle = 'rgba(238,232,226,0.97)';
    g.fill();
    g.save();
    g.clip();
    /* iris and pupil */
    const ix = s * w * 0.03, iy = -h * 0.06, ir = h * 0.78;
    g.beginPath(); g.arc(ix, iy, ir, 0, TAU);
    g.fillStyle = css(p.iris, 1); g.fill();
    g.beginPath(); g.arc(ix, iy, ir * 0.46, 0, TAU);
    g.fillStyle = 'rgba(10,8,8,0.94)'; g.fill();
    g.beginPath(); g.arc(ix - ir * 0.3, iy - ir * 0.34, ir * 0.24, 0, TAU);
    g.fillStyle = 'rgba(255,255,255,0.72)'; g.fill();
    /* shadow under the upper lid */
    const lid = g.createLinearGradient(0, -h * 1.1, 0, h * 0.2);
    lid.addColorStop(0, 'rgba(30,18,14,0.45)');
    lid.addColorStop(1, 'rgba(30,18,14,0)');
    g.fillStyle = lid; g.fillRect(-w, -h * 1.2, w * 2, h * 1.4);
    g.restore();
    /* the lid line, heavier at the outer corner */
    g.beginPath();
    g.moveTo(-w / 2, 0);
    g.quadraticCurveTo(-w * 0.1, -h * 1.05, w / 2, -h * 0.10);
    g.strokeStyle = 'rgba(24,14,10,0.85)';
    g.lineWidth = Math.max(1.2, S * 0.011);
    g.stroke();
    if (p.female) {
      g.beginPath();
      g.moveTo(w * 0.42, -h * 0.22);
      g.lineTo(w * 0.56, -h * 0.42);
      g.strokeStyle = 'rgba(20,12,9,0.7)';
      g.lineWidth = Math.max(1, S * 0.008);
      g.stroke();
    }
    g.restore();
  }

  /* brows */
  for (const s of [-1, 1]) {
    const bx = cx + s * S * p.eyeSep;
    const by = browY + (s > 0 ? S * p.asym * 1.6 : -S * p.asym * 1.2);
    const w = S * 0.185, th = S * p.browT * (s > 0 ? 1 : 0.9);
    g.beginPath();
    g.moveTo(bx - s * w * 0.5, by + th * 0.4);
    g.quadraticCurveTo(bx - s * w * 0.05, by - th * p.browArch, bx + s * w * 0.52, by + th * 0.9);
    g.quadraticCurveTo(bx - s * w * 0.05, by - th * (p.browArch - 1.1), bx - s * w * 0.5, by + th * 1.5);
    g.closePath();
    g.fillStyle = css(p.hair, 0.92);
    g.fill();
  }

  /* nose: a soft shadow down one side, a shadow under the tip, nostrils */
  const nw = S * 0.050 * p.noseW;
  let ns = g.createRadialGradient(cx + nw * 0.85, noseY - S * 0.075, nw * 0.15, cx + nw * 0.85, noseY - S * 0.075, S * 0.115);
  ns.addColorStop(0, css(shade(skin, 0.64), 0.34));
  ns.addColorStop(1, css(shade(skin, 0.64), 0));
  g.fillStyle = ns; g.fillRect(0, 0, S, S);
  ns = g.createRadialGradient(cx - nw * 0.9, noseY - S * 0.055, nw * 0.1, cx - nw * 0.9, noseY - S * 0.055, S * 0.085);
  ns.addColorStop(0, css(shade(skin, 0.70), 0.22));
  ns.addColorStop(1, css(shade(skin, 0.70), 0));
  g.fillStyle = ns; g.fillRect(0, 0, S, S);
  const ut = g.createRadialGradient(cx, noseY + S * 0.004, nw * 0.15, cx, noseY + S * 0.004, nw * 3.0);
  ut.addColorStop(0, css(shade(skin, 0.52), 0.50));
  ut.addColorStop(1, css(shade(skin, 0.52), 0));
  g.fillStyle = ut; g.fillRect(0, 0, S, S);
  const bh = g.createLinearGradient(cx - nw * 0.5, 0, cx + nw * 0.6, 0);
  bh.addColorStop(0, css(shade(skin, 1.10), 0));
  bh.addColorStop(0.5, css(shade(skin, 1.12), 0.30));
  bh.addColorStop(1, css(shade(skin, 1.10), 0));
  g.fillStyle = bh;
  g.fillRect(cx - nw * 0.55, browY + S * 0.05, nw * 1.1, S * (p.noseLen + 0.02));
  for (const sgn of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx + sgn * nw * 1.15, noseY - S * 0.002, nw * 0.36, nw * 0.22, sgn * 0.25, 0, TAU);
    g.fillStyle = css(shade(skin, 0.36), 0.78);
    g.fill();
  }

  /* mouth: a shaped upper lip, a fuller lower one, a line between */
  const mw = S * p.mouthW, mt = S * p.mouthTilt, my = mouthY;
  const lip = p.lip;
  g.beginPath();
  g.moveTo(cx - mw, my + mt * 0.5);
  g.bezierCurveTo(cx - mw * 0.55, my - S * 0.021, cx - mw * 0.22, my - S * 0.014, cx, my - S * 0.007);
  g.bezierCurveTo(cx + mw * 0.22, my - S * 0.014, cx + mw * 0.55, my - S * 0.021, cx + mw, my - mt * 0.5);
  g.quadraticCurveTo(cx + mw * 0.45, my + S * 0.007, cx, my + S * 0.004);
  g.quadraticCurveTo(cx - mw * 0.45, my + S * 0.007, cx - mw, my + mt * 0.5);
  g.closePath();
  g.fillStyle = css(shade(lip, 0.70), 0.96);
  g.fill();
  g.beginPath();
  g.moveTo(cx - mw * 0.95, my + mt * 0.45);
  g.quadraticCurveTo(cx, my + S * (0.014 + p.mouthFull * 0.028), cx + mw * 0.95, my - mt * 0.45);
  g.quadraticCurveTo(cx, my + S * 0.002, cx - mw * 0.95, my + mt * 0.45);
  g.closePath();
  g.fillStyle = css(lip, 0.98);
  g.fill();
  g.beginPath();
  g.moveTo(cx - mw * 0.9, my + mt * 0.45);
  g.quadraticCurveTo(cx, my + S * 0.003, cx + mw * 0.9, my - mt * 0.45);
  g.strokeStyle = css(shade(lip, 0.34), 0.80);
  g.lineWidth = Math.max(1, S * 0.007);
  g.stroke();
  g.beginPath();
  g.ellipse(cx, my + S * 0.020, mw * 0.34, S * 0.007, 0, 0, TAU);
  g.fillStyle = css(shade(lip, 1.35), 0.30);
  g.fill();

  /* philtrum and the folds that make an older face read as older */
  g.fillStyle = css(shade(skin, 0.76), 0.20);
  g.fillRect(cx - S * 0.004, noseY + S * 0.015, S * 0.008, S * 0.03);
  const fold = 0.04 + p.age * 0.26;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(cx + s * nw * 1.9, noseY);
    g.quadraticCurveTo(cx + s * mw * 0.9, my - S * 0.02, cx + s * mw * 0.85, my + S * 0.03);
    g.strokeStyle = css(shade(skin, 0.68), fold);
    g.lineWidth = Math.max(1, S * 0.009);
    g.stroke();
  }
  if (p.age > 0.55) {
    g.strokeStyle = css(shade(skin, 0.70), (p.age - 0.55) * 0.55);
    g.lineWidth = Math.max(1, S * 0.006);
    for (let i = 0; i < 2; i++) {
      g.beginPath();
      g.moveTo(cx - S * 0.11, browY - S * (0.03 + i * 0.022));
      g.quadraticCurveTo(cx, browY - S * (0.042 + i * 0.022), cx + S * 0.11, browY - S * (0.03 + i * 0.022));
      g.stroke();
    }
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx + s * S * (p.eyeSep + 0.075), eyeY - S * 0.01);
      g.lineTo(cx + s * S * (p.eyeSep + 0.115), eyeY - S * 0.03);
      g.stroke();
    }
  }

  /* facial hair */
  if (p.beard) {
    const bw = p.beard === 2 ? 0.34 : 0.30;
    const bg2 = g.createLinearGradient(0, S * 0.55, 0, S);
    bg2.addColorStop(0, css(p.hair, 0));
    bg2.addColorStop(0.35, css(p.hair, p.beard === 2 ? 0.42 : 0.20));
    bg2.addColorStop(1, css(p.hair, p.beard === 2 ? 0.62 : 0.30));
    g.fillStyle = bg2;
    g.beginPath();
    g.moveTo(cx - S * bw, S * 0.55);
    g.quadraticCurveTo(cx - S * bw * 0.95, S * 0.99, cx, S * 0.99);
    g.quadraticCurveTo(cx + S * bw * 0.95, S * 0.99, cx + S * bw, S * 0.55);
    g.closePath();
    g.fill();
  }
  if (p.stache) {
    g.beginPath();
    g.moveTo(cx - mw * 1.05, my - S * 0.035);
    g.quadraticCurveTo(cx, my - S * 0.062, cx + mw * 1.05, my - S * 0.035);
    g.quadraticCurveTo(cx, my - S * 0.020, cx - mw * 1.05, my - S * 0.035);
    g.closePath();
    g.fillStyle = css(p.hair, 0.90);
    g.fill();
  }
  if (p.bindi) {
    g.beginPath();
    g.arc(cx, browY + S * 0.055, S * 0.012, 0, TAU);
    g.fillStyle = 'rgba(150,20,26,0.92)';
    g.fill();
  }
  if (p.glasses) {
    g.strokeStyle = 'rgba(26,24,24,0.86)';
    g.lineWidth = Math.max(1.4, S * 0.010);
    for (const s of [-1, 1]) {
      const ex = cx + s * S * p.eyeSep;
      g.beginPath();
      g.roundRect ? g.roundRect(ex - S * 0.085, eyeY - S * 0.062, S * 0.17, S * 0.10, S * 0.03)
                  : g.rect(ex - S * 0.085, eyeY - S * 0.062, S * 0.17, S * 0.10);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(cx - S * 0.03, eyeY - S * 0.02);
    g.lineTo(cx + S * 0.03, eyeY - S * 0.02);
    g.stroke();
  }
}

function buildFaceAtlas(THREE, rng) {
  const CELLS = 8, CELL = 192, SIZE = CELLS * CELL;
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE;
  const g = cv.getContext('2d');
  const faces = [];
  for (let i = 0; i < CELLS * CELLS; i++) {
    const p = faceParams(rng);
    const col = i % CELLS, row = Math.floor(i / CELLS);
    g.save();
    g.translate(col * CELL, row * CELL);
    g.beginPath(); g.rect(0, 0, CELL, CELL); g.clip();
    drawFace(g, CELL, p, rng);
    g.restore();
    faces.push({ skin: p.skin, hair: p.hair, long: p.long, female: p.female, age: p.age, u: col / CELLS, v: row / CELLS });
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return { tex, faces, cell: 1 / CELLS, canvas: cv };
}

/* ---------------------------------------------------------------- shaders --
   One vertex shader does the walk: hips, knees, shoulders and elbows are
   rotated about fixed pivots from a per-instance phase, so forty figures with
   forty gaits share one geometry and one draw call.                          */
const BODY_VERT = `
attribute vec3 aTag;
attribute vec4 aAnim;
attribute vec4 aLeg;
attribute vec4 aMisc;
attribute vec2 aArm;
attribute vec3 aCloth;
attribute vec3 aAccent;
attribute vec3 aTrouser;
attribute vec3 aSkin;
varying vec3 vCol;
varying vec3 vNrm;
varying vec3 vWpos;
varying float vY;
vec3 rotX(vec3 q, float a){ float c = cos(a), s = sin(a); return vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c); }
void main(){
  float aPart = aTag.x, aSeg = aTag.y, aBit = aTag.z;
  float aPhase = aAnim.x, aStride = aAnim.y, aArmSwing = aAnim.z, aLean = aAnim.w;
  float aBob = aMisc.x, aGirth = aMisc.y, aBits = aMisc.z;
  vec2 aArmPose = aArm;
  vec3 p = position;
  p.x *= aGirth; p.z *= aGirth;

  /* a whole-body lean about the hip: the stoop of an old walker, the dip of
     someone reading their phone */
  if (abs(aLean) > 0.001) { vec3 hip = vec3(0.0, 0.95, 0.0); p = hip + rotX(p - hip, aLean); }

  /* legs: thigh about the hip, shin about a knee that only bends backwards */
  if (aSeg > 0.5 && aSeg < 4.5) {
    float side = (aSeg < 2.5) ? -1.0 : 1.0;
    /* the leg angles are solved on the CPU from a foot path: during stance the
       foot is held still in world space, during swing it arcs forward with the
       knee lifting it. A sine of the phase cannot do that - it is stationary
       relative to the body only when the foot is in the air. */
    float a = (side < 0.0) ? aLeg.x : aLeg.z;
    float k = (side < 0.0) ? aLeg.y : aLeg.w;
    vec3 hip = vec3(side * 0.095, 0.95, 0.0);
    p = hip + rotX(p - hip, -a);
    if (aSeg > 1.5) {
      vec3 knee = hip + rotX(vec3(0.0, -0.45, 0.0), -a);
      p = knee + rotX(p - knee, k);
    }
  }

  /* arms: opposite the leg on the same side, with an elbow that can be held
     bent for a phone or for something carried in both hands */
  if (aSeg > 4.5) {
    float side = (aSeg < 6.5) ? -1.0 : 1.0;
    float pose = (side < 0.0) ? aArmPose.x : aArmPose.y;
    float ph = aPhase + (side < 0.0 ? 0.5 : 0.0);
    float a = sin(6.2831853 * ph) * aArmSwing;
    float bend = 0.16;
    float splay = 0.0;
    /* pose 5: both hands up beside the head, steadying a load on the crown.
       Solved against the shoulder pivot at (0.145, 1.35, 0) and the hand
       centre at rest y 0.79: a 1.65 puts the elbow at 1.371, 0.269 forward;
       bend 2.15 folds the forearm back up so the hand lands at 1.596, 0.085
       forward - head centre is 1.49, so the palm is at the temple, under the
       load's rim. Fixed, not swinging: a steadying hand does not swing.
       The table's indices run 0-4 and the chain tests pose > n.5, so pose 5 is
       the pose > 4.5 branch - writing it as > 5.5 put pose 5 into the old splay
       branch and the arms hung at the sides, which is what the first frame showed.
       The splay pose moves up to 6, which nothing in this file assigns. */
    /* pose 7: one arm out to the side, hand at a partner's waist - the linked
       arm of two women walking arm in arm. splay 1.05 rad puts the hand 0.55
       out from the shoulder at 1.10 high, which is where the near hip of a
       partner standing 1.2 m away sits. The other arm keeps its swing. */
    if (pose > 6.5) { a = 0.10; bend = 0.10; splay = side * 1.05; }
    else if (pose > 4.5) { a = 1.65; bend = 2.15; splay = 0.0; }
    else if (pose > 5.5) { a = 0.18; bend = 0.28; splay = side * 0.56; }
    else if (pose > 3.5) { a = 1.45; bend = 0.35; }
    else if (pose > 2.5) { a = 0.14; bend = 0.30; }
    else if (pose > 1.5) { a = 0.10; bend = 0.85; }
    else if (pose > 0.5) { a = 0.30; bend = 1.85; }
    vec3 sh = vec3(side * 0.145, 1.35, 0.0);
    p = sh + rotX(p - sh, -a);
    if (abs(splay) > 0.001) {
      vec3 q = p - sh;
      float cz = cos(splay), sz = sin(splay);
      p = sh + vec3(q.x * cz - q.y * sz, q.x * sz + q.y * cz, q.z);
    }
    if (aSeg > 5.5) {
      vec3 el = sh + rotX(vec3(0.0, -0.28, 0.0), -a);
      p = el + rotX(p - el, -bend);
    }
  }

  p.y += aBob * sin(12.566371 * aPhase);

  /* a garment the figure is not wearing collapses to nothing */
  if (aBit > 0.5) {
    float m = mod(floor(aBits / exp2(aBit - 1.0)), 2.0);
    if (m < 0.5) p = vec3(0.0);
  }

  vec3 col;
  if (aPart < 0.5) col = aCloth;
  else if (aPart < 1.5) col = aSkin;
  else if (aPart < 2.5) col = vec3(0.12, 0.09, 0.07);
  else if (aPart < 3.5) col = vec3(0.10, 0.095, 0.10);
  else if (aPart < 4.5) col = aAccent;
  else if (aPart < 5.5) col = aTrouser;
  else col = mix(vec3(0.15, 0.13, 0.11), vec3(0.46, 0.34, 0.22), aMisc.w);
  vCol = col;

  vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vWpos = wp.xyz;
  vY = position.y;
  vNrm = normalize(mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const BODY_FRAG = `
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uFogOn;
uniform float uFogDensity;
uniform float uFogMode;   /* 0 none, 1 linear (Fog/LinearFog), 2 exp2 (FogExp2) */
varying vec3 vCol;
varying vec3 vNrm;
varying vec3 vWpos;
varying float vY;
void main(){
  vec3 base = vCol;
  vec3 n = normalize(vNrm);
  if (!gl_FrontFacing) n = -n;
  vec3 L = normalize(vec3(0.42, 0.80, 0.35));
  float d = max(dot(n, L), 0.0);
  float sky = 0.5 + 0.5 * n.y;
  vec3 c = base * (0.44 + 0.54 * d + 0.20 * sky);
  /* a vertical fall-off down the body. One fixed key on a prism gives every
     face of the torso the same value, so the chest reads as a slab and the
     shoulder line has no break in it. This costs one multiply and gives the
     form a top and a bottom. */
  c *= mix(0.88, 1.02, clamp(vY / 1.45, 0.0, 1.0));
  /* and a step at the shoulder line itself: the cap and the top of the chest
     catch the key, the chest below it does not. Without this the torso is one
     value from waist to shoulder and reads as a slab at any distance. */
  c *= (0.95 + 0.09 * smoothstep(1.30, 1.44, vY));
  float f = 0.0;
  if (uFogOn > 0.5) {
    float fd = length(vWpos - cameraPosition);
    if (uFogMode > 1.5) { float e = uFogDensity * fd; f = 1.0 - exp(-e * e); }
    else if (uFogMode > 0.5) { f = clamp((fd - uFogNear) / max(uFogFar - uFogNear, 1.0), 0.0, 1.0); }
  }
  gl_FragColor = vec4(mix(c, uFogColor, f), 1.0);
}`;

const HEAD_VERT = `
attribute vec3 aTag;
attribute vec2 aMisc;
attribute vec2 aCell;
attribute vec3 aSkin;
attribute vec3 aHair;
attribute vec3 aAccent;
uniform float uCell;
varying vec3 vSkin;
varying vec3 vHair;
varying vec3 vAccent;
varying vec3 vNrm;
varying vec3 vWpos;
varying vec2 vUv;
varying float vPart;
void main(){
  float aPart = aTag.x, aBit = aTag.z, aBits = aMisc.x;
  vec3 p = position;
  if (aBit > 0.5) {
    float m = mod(floor(aBits / exp2(aBit - 1.0)), 2.0);
    if (m < 0.5) p = vec3(0.0);
  }
  vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vWpos = wp.xyz;
  vNrm = normalize(mat3(instanceMatrix) * normal);
  vUv = aCell + uv * uCell;
  vPart = aPart;
  vSkin = aSkin; vHair = aHair; vAccent = aAccent;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const HEAD_FRAG = `
uniform sampler2D uFace;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uFogOn;
uniform float uFogDensity;
uniform float uFogMode;   /* 0 none, 1 linear (Fog/LinearFog), 2 exp2 (FogExp2) */
varying vec3 vSkin;
varying vec3 vHair;
varying vec3 vAccent;
varying vec3 vNrm;
varying vec3 vWpos;
varying vec2 vUv;
varying float vPart;
void main(){
  vec3 base;
  if (vPart > 7.5) base = vHair * 0.62;
  else if (vPart > 6.5) base = texture2D(uFace, vUv).rgb;
  else if (vPart < 1.5) base = vSkin;
  else if (vPart < 2.5) base = vHair;
  else base = vAccent;
  vec3 n = normalize(vNrm);
  if (!gl_FrontFacing) n = -n;
  vec3 L = normalize(vec3(0.42, 0.80, 0.35));
  float d = max(dot(n, L), 0.0);
  float sky = 0.5 + 0.5 * n.y;
  vec3 c = base * (0.44 + 0.54 * d + 0.20 * sky);
  float f = 0.0;
  if (uFogOn > 0.5) {
    float fd = length(vWpos - cameraPosition);
    if (uFogMode > 1.5) { float e = uFogDensity * fd; f = 1.0 - exp(-e * e); }
    else if (uFogMode > 0.5) { f = clamp((fd - uFogNear) / max(uFogFar - uFogNear, 1.0), 0.0, 1.0); }
  }
  gl_FragColor = vec4(mix(c, uFogColor, f), 1.0);
}`;


/* --------------------------------------------------------------- mid LOD --
   The same figure at a third of the cost: the silhouette survives, the detail
   does not. Six-sided torso, four-sided limbs, no garment sub-bits, a plain
   hair cap instead of the lumpy mass, no ears, no nose, a 2 x 3 face patch.  */
function midBodyGeometry() {
  const G = Geo();
  const sides = 8;
  /* every ring that touches the silhouette, at the near figure's heights and
     radii and the same side counts: the outline is identical by construction.
     What is saved is what sits inside it - the carried bits and the face. */
  G.prism([
    { y: 0.84, rx: 0.132, rz: 0.094 },
    { y: 0.95, rx: 0.152, rz: 0.101 },
    { y: 1.04, rx: 0.143, rz: 0.094 },
    { y: 1.16, rx: 0.156, rz: 0.104 },
    { y: 1.30, rx: 0.170, rz: 0.108 },
    { y: 1.348, rx: 0.176, rz: 0.104 },
    { y: 1.396, rx: 0.150, rz: 0.090 },
    { y: 1.428, rx: 0.122, rz: 0.078 }
  ], sides, CLOTH, SEG_NONE, 0);
  G.capRing({ y: 0.84, rx: 0.132, rz: 0.094 }, sides, CLOTH, SEG_NONE, 0);
  G.capRing({ y: 1.428, rx: 0.122, rz: 0.078 }, sides, CLOTH, SEG_NONE, 0);
  G.prism([{ y: 1.36, rx: 0.052, rz: 0.052 }, { y: 1.50, rx: 0.047, rz: 0.047 }], 6, SKIN, SEG_NONE, 0);
  for (const s of [-1, 1]) {
    const cx = s * 0.095;
    const thigh = s < 0 ? SEG_THIGH_L : SEG_THIGH_R, shin = s < 0 ? SEG_SHIN_L : SEG_SHIN_R;
    G.prism([
      { y: 0.99, rx: 0.083, rz: 0.091, cx },
      { y: 0.75, rx: 0.072, rz: 0.080, cx },
      { y: 0.50, rx: 0.060, rz: 0.066, cx }
    ], 6, TROUSER, thigh, 0);
    G.prism([
      { y: 0.50, rx: 0.060, rz: 0.066, cx },
      { y: 0.28, rx: 0.049, rz: 0.053, cx },
      { y: 0.10, rx: 0.039, rz: 0.045, cx }
    ], 6, TROUSER, shin, 0);
    G.box([cx, 0.045, 0.045], [0.052, 0.043, 0.115], SHOE, shin, 0);
  }
  for (const s of [-1, 1]) {
    const cx = s * 0.142;
    const up = s < 0 ? SEG_UPARM_L : SEG_UPARM_R, fore = s < 0 ? SEG_FORE_L : SEG_FORE_R;
    G.prism([
      { y: 1.400, rx: 0.015, rz: 0.019, cx: s * 0.116 },
      { y: 1.352, rx: 0.050, rz: 0.054, cx },
      { y: 1.24, rx: 0.044, rz: 0.048, cx },
      { y: 1.08, rx: 0.039, rz: 0.043, cx }
    ], 6, CLOTH, up, 0);
    G.prism([
      { y: 1.08, rx: 0.038, rz: 0.042, cx },
      { y: 0.95, rx: 0.033, rz: 0.036, cx },
      { y: 0.83, rx: 0.029, rz: 0.032, cx }
    ], 6, SKIN, fore, 0);
    G.box([cx, 0.79, 0.008], [0.031, 0.047, 0.024], SKIN, fore, 0);
  }
  G.prism([
    { y: 1.02, rx: 0.148, rz: 0.099 },
    { y: 0.86, rx: 0.160, rz: 0.108 },
    { y: 0.64, rx: 0.172, rz: 0.118 }
  ], sides, CLOTH, SEG_NONE, BM(B_KURTA));
  G.prism([
    { y: 1.00, rx: 0.156, rz: 0.102 },
    { y: 0.62, rx: 0.198, rz: 0.150 },
    { y: 0.24, rx: 0.244, rz: 0.192 }
  ], sides, ACCENT, SEG_NONE, BM(B_SAREE));
  G.prism([
    { y: 0.24, rx: 0.244, rz: 0.192 },
    { y: 0.13, rx: 0.252, rz: 0.198 }
  ], sides, CLOTH, SEG_NONE, BM(B_SAREE));
  G.capRing({ y: 0.13, rx: 0.252, rz: 0.198 }, sides, CLOTH, SEG_NONE, BM(B_SAREE));
  G.quad([-0.100, 1.40, 0.055], [-0.012, 1.41, 0.095], [0.055, 1.20, 0.125], [-0.055, 1.18, 0.108], ACCENT, SEG_NONE, BM(B_SAREE));
  return G.build();
}

function midHeadGeometry() {
  const G = Geo();
  const sides = 8;
  const RAD = Math.PI / 180;
  const a0 = 74 * RAD, a1 = 286 * RAD;
  /* the same skull rings and the same hair mass as the near head, at six sides
     instead of eight: the outline has to match, or the swap shows */
  G.prism([
    { y: -0.060, rx: 0.046, rz: 0.052 },
    { y: 0.004, rx: 0.054, rz: 0.072 },
    { y: 0.035, rx: 0.066, rz: 0.088 },
    { y: 0.075, rx: 0.074, rz: 0.097 },
    { y: 0.118, rx: 0.078, rz: 0.100 },
    { y: 0.165, rx: 0.075, rz: 0.097 },
    { y: 0.200, rx: 0.062, rz: 0.082 },
    { y: 0.216, rx: 0.028, rz: 0.038 }
  ], sides, SKIN, SEG_NONE, 0);
  G.capRing({ y: 0.216, rx: 0.028, rz: 0.038 }, sides, SKIN, SEG_NONE, 0);
  const sRx = (y) => y <= 0.035 ? lerp(0.054, 0.066, (y - 0.004) / 0.031)
                  : y <= 0.075 ? lerp(0.066, 0.074, (y - 0.035) / 0.040)
                  : lerp(0.074, 0.078, Math.min(1, (y - 0.075) / 0.043));
  const sRz = (y) => y <= 0.035 ? lerp(0.072, 0.088, (y - 0.004) / 0.031)
                  : y <= 0.075 ? lerp(0.088, 0.097, (y - 0.035) / 0.040)
                  : lerp(0.097, 0.100, Math.min(1, (y - 0.075) / 0.043));
  const hemY = (t) => 0.027 - 0.017 * (1 + Math.cos(t - Math.PI)) * 0.5
                    + 0.0015 * Math.sin(t * 9 + 0.7) + 0.0008 * Math.sin(t * 5 + 2.1);
  for (let k = 0; k < 9; k++) {
    const t0 = a0 + (a1 - a0) * (k / 9), t1 = a0 + (a1 - a0) * ((k + 1) / 9);
    const y0 = hemY(t0), y1 = hemY(t1);
    G.quad([Math.sin(t0) * (sRx(y0) + 0.008), y0, Math.cos(t0) * (sRz(y0) + 0.008)],
           [Math.sin(t1) * (sRx(y1) + 0.008), y1, Math.cos(t1) * (sRz(y1) + 0.008)],
           [Math.sin(t1) * 0.086, 0.090, Math.cos(t1) * 0.108],
           [Math.sin(t0) * 0.086, 0.090, Math.cos(t0) * 0.108], HAIR, SEG_NONE, 0);
  }
  /* the darker lip under the hem is silhouette too, so it stays */
  for (let k = 0; k < 7; k++) {
    const t0 = a0 + (a1 - a0) * (k / 7), t1 = a0 + (a1 - a0) * ((k + 1) / 7);
    const y0 = hemY(t0) - 0.0085, y1 = hemY(t1) - 0.0085;
    const u0 = hemY(t0) + 0.0035, u1 = hemY(t1) + 0.0035;
    G.quad([Math.sin(t0) * (sRx(y0) + 0.0102), y0, Math.cos(t0) * (sRz(y0) + 0.0102)],
           [Math.sin(t1) * (sRx(y1) + 0.0102), y1, Math.cos(t1) * (sRz(y1) + 0.0102)],
           [Math.sin(t1) * (sRx(u1) + 0.0102), u1, Math.cos(t1) * (sRz(u1) + 0.0102)],
           [Math.sin(t0) * (sRx(u0) + 0.0102), u0, Math.cos(t0) * (sRz(u0) + 0.0102)], HAIR2, SEG_NONE, 0);
  }
  /* the hair keeps its lumps and its ears: both are outline, and outline is
     the one thing the cheap figure is not allowed to lose */
  const lumpM = (t, i) => 1 + 0.055 * Math.abs(Math.sin(t * 5 + i * 0.7)) + 0.028 * Math.abs(Math.sin(t * 9 + i * 1.9));
  const HS = 9;                       /* the same nine sides as the full head */
  const bRings = [
    { y: 0.090, rx: 0.086, rz: 0.108 },
    { y: 0.158, rx: 0.089, rz: 0.109 },
    { y: 0.198, rx: 0.085, rz: 0.102 }
  ];
  const hband = (rings, n, from, to, ph) => {
    for (let i = 0; i < rings.length - 1; i++) {
      const A = rings[i], B = rings[i + 1];
      for (let k = 0; k < n; k++) {
        const t0 = from + (to - from) * (k / n), t1 = from + (to - from) * ((k + 1) / n);
        const j0 = lumpM(t0, i + ph), j1 = lumpM(t1, i + ph);
        G.quad([Math.sin(t0) * A.rx * j0, A.y, Math.cos(t0) * A.rz * j0],
               [Math.sin(t1) * A.rx * j1, A.y, Math.cos(t1) * A.rz * j1],
               [Math.sin(t1) * B.rx * j1, B.y, Math.cos(t1) * B.rz * j1],
               [Math.sin(t0) * B.rx * j0, B.y, Math.cos(t0) * B.rz * j0], HAIR, SEG_NONE, 0);
      }
    }
  };
  hband(bRings, HS, a0, a1, 0);
  /* the crown closes the same way it does on the full head */
  hband([{ y: 0.198, rx: 0.084, rz: 0.100 }, { y: 0.216, rx: 0.070, rz: 0.086 }, { y: 0.230, rx: 0.032, rz: 0.042 }], HS, 0, TAU, 2);
  G.capRing({ y: 0.230, rx: 0.032, rz: 0.042 }, HS, HAIR, SEG_NONE, 0);
  for (const e of [-1, 1]) G.box([e * 0.078, 0.108, 0.0], [0.011, 0.028, 0.020], SKIN, SEG_NONE, 0);
  const P = (u, v) => {
    const sx = (u - 0.5) * 2;
    return [sx * 0.072, 0.014 + v * 0.166, 0.100 - 0.040 * sx * sx];
  };
  const UV = (u, v) => [0.06 + u * 0.88, 0.05 + (1 - v) * 0.90];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) {
    const u0 = i / 2, u1 = (i + 1) / 2, v0 = j / 3, v1 = (j + 1) / 3;
    G.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), FACE, SEG_NONE, 0,
           UV(u0, v0), UV(u1, v0), UV(u1, v1), UV(u0, v1));
  }
  return G.build();
}

/* ----------------------------------------------------------------- far LOD --
   Past 45 m a person is a silhouette and a colour. The billboard is drawn from
   the same proportions as the near figure, in three walk phases, on a canvas:
   no photograph, nothing to download. Its base sits on the pavement at the
   figure's own feet, so the ground blob it stands on still lines up.          */
function buildFarAtlas(THREE) {
  const CELL = 64, ROWS = 3, W = CELL, H = CELL * ROWS;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const m = document.createElement('canvas'); m.width = W; m.height = H;
  const mg = m.getContext('2d');
  mg.fillStyle = '#000'; mg.fillRect(0, 0, W, H);
  const SKIN = '#c08a63', HAIR = '#241a14', TROUSER = '#3a4256';
  for (let r = 0; r < ROWS; r++) {
    const y0 = r * CELL, ph = r / ROWS;
    const sw = Math.sin(ph * Math.PI * 2) * 0.30;      // stride, in cell widths
    const cx = CELL * 0.5;
    const legW = CELL * 0.15;
    /* legs */
    g.fillStyle = TROUSER;
    for (const s of [-1, 1]) {
      const off = s * sw * CELL * 0.30;
      g.beginPath();
      g.moveTo(cx + s * legW * 0.45 - legW * 0.35, CELL * 0.98);
      g.lineTo(cx + s * legW * 0.45 + legW * 0.35, CELL * 0.98);
      g.lineTo(cx + s * legW * 0.45 + legW * 0.30 + off * 0.5, CELL * 0.50);
      g.lineTo(cx + s * legW * 0.45 - legW * 0.30 + off * 0.5, CELL * 0.50);
      g.closePath(); g.fill();
    }
    /* torso, a trapezoid with a shoulder line */
    g.fillStyle = '#d8d8d8';
    g.beginPath();
    g.moveTo(cx - CELL * 0.20, CELL * 0.50);
    g.lineTo(cx + CELL * 0.20, CELL * 0.50);
    g.lineTo(cx + CELL * 0.22, CELL * 0.24);
    g.lineTo(cx - CELL * 0.22, CELL * 0.24);
    g.closePath(); g.fill();
    /* arms */
    g.fillStyle = SKIN;
    for (const s of [-1, 1]) {
      const off = -s * sw * CELL * 0.22;
      g.fillRect(cx + s * CELL * 0.21 - CELL * 0.035 + off * 0.3, CELL * 0.26, CELL * 0.07, CELL * 0.24);
    }
    /* neck and head */
    g.fillStyle = SKIN;
    g.fillRect(cx - CELL * 0.035, CELL * 0.20, CELL * 0.07, CELL * 0.05);
    g.beginPath(); g.ellipse(cx, CELL * 0.135, CELL * 0.085, CELL * 0.095, 0, 0, TAU); g.fill();
    /* hair: the back of the skull */
    g.fillStyle = HAIR;
    g.beginPath(); g.ellipse(cx, CELL * 0.120, CELL * 0.090, CELL * 0.088, 0, Math.PI, TAU); g.fill();
    g.fillRect(cx - CELL * 0.090, CELL * 0.120, CELL * 0.180, CELL * 0.030);
    /* the cloth mask: everything the figure's own colour should tint */
    mg.fillStyle = '#fff';
    mg.beginPath();
    mg.moveTo(cx - CELL * 0.20, CELL * 0.50);
    mg.lineTo(cx + CELL * 0.20, CELL * 0.50);
    mg.lineTo(cx + CELL * 0.22, CELL * 0.24);
    mg.lineTo(cx - CELL * 0.22, CELL * 0.24);
    mg.closePath(); mg.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
  const mask = new THREE.CanvasTexture(m);
  mask.minFilter = THREE.LinearFilter; mask.magFilter = THREE.LinearFilter;
  return { tex, mask, rows: ROWS };
}

const FAR_VERT = `
attribute float aPose;
attribute vec3 aCloth;
attribute vec3 aTrouser;
varying vec2 vUv;
varying vec3 vCloth;
varying vec3 vTrouser;
varying vec3 vNrm;
varying vec3 vWpos;
uniform float uRows;
void main(){
  vUv = vec2(uv.x, (uv.y + aPose) / uRows);
  vCloth = aCloth; vTrouser = aTrouser;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWpos = wp.xyz;
  vNrm = normalize(mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FAR_FRAG = `
uniform sampler2D uFar;
uniform sampler2D uFarMask;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uFogOn;
uniform float uFogDensity;
uniform float uFogMode;   /* 0 none, 1 linear (Fog/LinearFog), 2 exp2 (FogExp2) */
varying vec2 vUv;
varying vec3 vCloth;
varying vec3 vTrouser;
varying vec3 vNrm;
varying vec3 vWpos;
void main(){
  vec4 t = texture2D(uFar, vUv);
  if (t.a < 0.35) discard;
  float m = texture2D(uFarMask, vUv).r;
  vec3 base = mix(t.rgb, vCloth, m);
  base = mix(base, vTrouser, step(0.93, 1.0 - vUv.y) * 0.0);
  vec3 n = normalize(vNrm);
  float sky = 0.5 + 0.5 * n.y;
  vec3 c = base * (0.62 + 0.26 * sky);
  float f = 0.0;
  if (uFogOn > 0.5) {
    float fd = length(vWpos - cameraPosition);
    if (uFogMode > 1.5) { float e = uFogDensity * fd; f = 1.0 - exp(-e * e); }
    else if (uFogMode > 0.5) { f = clamp((fd - uFogNear) / max(uFogFar - uFogNear, 1.0), 0.0, 1.0); }
  }
  gl_FragColor = vec4(mix(c, uFogColor, f), 1.0);
}`;

/* ------------------------------------------------------------------ mount -- */
const TOPS = [
  [0.90, 0.88, 0.83], [0.80, 0.66, 0.26], [0.62, 0.18, 0.20], [0.18, 0.38, 0.44],
  [0.34, 0.46, 0.30], [0.46, 0.30, 0.54], [0.16, 0.20, 0.28], [0.74, 0.44, 0.20],
  [0.88, 0.52, 0.56], [0.26, 0.26, 0.28], [0.70, 0.72, 0.66]
];
const SECS = [
  [0.86, 0.30, 0.32], [0.95, 0.80, 0.36], [0.20, 0.52, 0.62], [0.55, 0.76, 0.46],
  [0.92, 0.92, 0.90], [0.40, 0.25, 0.46], [0.82, 0.46, 0.16], [0.30, 0.62, 0.60]
];
const LEGS = [
  [0.24, 0.30, 0.44], [0.14, 0.14, 0.16], [0.42, 0.40, 0.36], [0.30, 0.26, 0.22],
  [0.55, 0.55, 0.53], [0.80, 0.78, 0.74], [0.20, 0.24, 0.34]
];
const KITS = [
  [0.20, 0.18, 0.16], [0.36, 0.28, 0.20], [0.14, 0.16, 0.22], [0.52, 0.30, 0.24]
];

/* ---- the frozen crowd ----
   The engine's own standing figures and billboards never move, and they are most
   of the people on screen. One matrix write per instance per frame gives them a
   sway: a slow yaw and roll about their own base orientation, and a bob. It
   post-multiplies the base quaternion, so calling it after any facing step is
   enough, and it touches nothing but the named instanced meshes. */
export function installSway(scene, THREE) {
  const SETS = [
    { name: 'figureBillboards', yawAmp: 0.16, yawW: 1.382, rollAmp: 0.064, rollW: 0.902, bobAmp: 0.020, bobW: 1.100 },
    { name: 'standingFigures',  yawAmp: 0.12, yawW: 1.131, rollAmp: 0.048, rollW: 0.738, bobAmp: 0.015, bobW: 0.900 },
    { name: 'treeCanopies',     yawAmp: 0.04, yawW: 0.754, rollAmp: 0.016, rollW: 0.492, bobAmp: 0.010, bobW: 0.600 },
  ];
  /* the billboards are filled after this module mounts, so the base matrices are
     taken on the first frame the mesh actually has instances */
  const found = [];
  for (const s of SETS) {
    let mesh = null;
    scene.traverse((o) => { if (o.name === s.name && o.isInstancedMesh) mesh = o; });
    if (mesh) found.push(Object.assign({}, s, { mesh, base: null }));
  }
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
  const _e = new THREE.Euler(), _sq = new THREE.Quaternion(), _m = new THREE.Matrix4();
  const m4 = new THREE.Matrix4();
  return function updateSway(t) {
    for (const set of found) {
      /* an invisible set is not drawn, and marking its buffer dirty only costs the
         upload: standingFigures carries a 382 KB instance buffer for 108 instances */
      if (!set.mesh.visible) continue;
      if (!set.base) {
        if (!set.mesh.count) continue;
        set.base = [];
        for (let i = 0; i < set.mesh.count; i++) { set.mesh.getMatrixAt(i, m4); set.base.push(m4.clone()); }
      }
      for (let i = 0; i < set.base.length; i++) {
        const ph = i * 0.83;
        set.base[i].decompose(_p, _q, _s);
        _e.set(0, set.yawAmp * Math.sin(set.yawW * t + ph), set.rollAmp * Math.sin(set.rollW * t + ph));
        _sq.setFromEuler(_e).multiply(_q);
        _p.y += set.bobAmp * Math.sin(set.bobW * t + ph);
        set.mesh.setMatrixAt(i, _m.compose(_p, _sq, _s));
      }
      set.mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

export function mountPeople(ctx) {
  const THREE = ctx.THREE;
  const scene = ctx.scene;
  const world = ctx.world || {};
  const seed = (ctx.seed == null ? 7 : ctx.seed) >>> 0;
  const rng = mulberry32(seed);
  let CROWD = Math.max(1, Math.min(420, (ctx.count == null ? 150 : ctx.count) | 0));
  const CAP = 201;                            // headroom: the last slot is the player

  const pavementAt = (x, z) => (world.pavementAt ? world.pavementAt(x, z) : 0);

  /* ---- what a person can stand on ----
     world.pavementAt() answers with a HEIGHT, not a flag: null means "no footway
     here", 0.1 means the footway is a decimetre up. It is a raster of the drawn
     footway, so a cell can carry its centre a little past the kerb and report
     pavement over the asphalt, and it says nothing at all about where the
     driving lanes are. Both holes showed up in the drive test: figures standing
     in the strip the player drives through, the nearest 4.7 m in front of the
     bumper and half a metre off the centre line.

     So a point is standable only when all three hold:
       - the mask has a height there,
       - the mask also has a height 0.7 m away in four directions, which puts the
         whole figure on the footway instead of straddling the kerb,
       - no lane centreline is within LANE_KEEP, so nobody stands where a car
         drives. LANE_KEEP is 2.8 m because the drive test's corridor is 2.5 m
         either side of the car's own centre line, and a car's centre line is the
         centre line of its lane: 2.8 m leaves 0.3 m of margin on that reading.

     The lanes come from world.lanes, 146 centrelines, indexed once into an 8 m
     grid so a query is a hash lookup and a handful of segment distances. */
  const LANE_KEEP = 3.0;
  const LANE_CELL = 8;
  const laneGrid = new Map();
  (function indexLanes() {
    const lanes = (world.lanes && world.lanes.length) ? world.lanes : null;
    if (!lanes) return;
    for (let li = 0; li < lanes.length; li++) {
      const P = lanes[li] && lanes[li].pts;
      if (!P || P.length < 2) continue;
      for (let i = 0; i < P.length - 1; i++) {
        const ax = P[i][0], az = P[i][1], bx = P[i + 1][0], bz = P[i + 1][1];
        const x0 = Math.floor((Math.min(ax, bx) - LANE_KEEP) / LANE_CELL);
        const x1 = Math.floor((Math.max(ax, bx) + LANE_KEEP) / LANE_CELL);
        const z0 = Math.floor((Math.min(az, bz) - LANE_KEEP) / LANE_CELL);
        const z1 = Math.floor((Math.max(az, bz) + LANE_KEEP) / LANE_CELL);
        for (let gx = x0; gx <= x1; gx++) {
          for (let gz = z0; gz <= z1; gz++) {
            const k = gx + ',' + gz;
            let a = laneGrid.get(k);
            if (!a) { a = []; laneGrid.set(k, a); }
            a.push(ax, az, bx, bz);
          }
        }
      }
    }
  })();
  function laneNear(x, z, r) {
    if (!laneGrid.size) return false;
    const a = laneGrid.get(Math.floor(x / LANE_CELL) + ',' + Math.floor(z / LANE_CELL));
    if (!a) return false;
    const r2 = r * r;
    for (let i = 0; i < a.length; i += 4) {
      const ax = a[i], az = a[i + 1], bx = a[i + 2], bz = a[i + 3];
      const vx = bx - ax, vz = bz - az;
      const L2 = vx * vx + vz * vz;
      let t = L2 > 0 ? ((x - ax) * vx + (z - az) * vz) / L2 : 0;
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      const dx = ax + vx * t - x, dz = az + vz * t - z;
      if (dx * dx + dz * dz < r2) return true;
    }
    return false;
  }
  function standable(x, z) {
    const y = pavementAt(x, z);
    if (y === null || y === undefined) return null;
    if (laneNear(x, z, LANE_KEEP)) return null;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI * 0.5;
      const ny = pavementAt(x + Math.cos(a) * 0.7, z + Math.sin(a) * 0.7);
      if (ny === null || ny === undefined) return null;
    }
    return y;
  }

  /* ---- what a person can walk onto ----
     standable() is the test for a PLACEMENT: a body that will stand there needs
     the whole footway under it, so the mask has to agree 0.7 m out in every
     direction and the point has to be clear of the lanes. Movement needs a
     looser test, and using the placement test for it stopped people walking:
     a Bandra footway is 1.4-1.8 m wide, so a 0.7 m ring leaves a strip a
     hand-span wide and a 2.8 m lane keep can cover the whole footway, which
     left 15 of 54 walkers standing still over five simulated seconds. A walker
     needs the surface under the next foot and nothing more: the mask, a 0.5 m
     ring so the foot is not on the kerb, and the same lane keep. The first
     version of this used a 0.35 m ring and a 1.6 m lane keep and it walked
     people off the drawn tiles and to within 2.8 m of lane centres within five
     seconds - 4 figures over no tile at all and 7 near a lane - so the lane keep
     stays at the placement value and only the ring is loosened. */
  function walkable(x, z) {
    const y = pavementAt(x, z);
    if (y === null || y === undefined) return null;
    if (laneNear(x, z, LANE_KEEP)) return null;

    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI * 0.5;
      const ny = pavementAt(x + Math.cos(a) * 0.5, z + Math.sin(a) * 0.5);
      if (ny === null || ny === undefined) return null;
    }
    return y;
  }

  /* A NOTE ON THE TWO RINGS, because it is a real inconsistency and not an
     accident. Placement uses a 0.7 m ring: a body that will stand somewhere for
     a while needs the whole footway under it. Movement uses 0.5 m: a 0.7 m ring
     leaves a strip a hand-span wide on a 1.4 m Bandra footway, and walkers given
     that test froze - 15 of 54 over five simulated seconds. The cost of the
     looser ring is that a walker can step onto one of the places where the
     pavement mask reports footway over the asphalt: measured, 1 figure in 120
     after five seconds of walking, against 0 at placement. That is acceptable
     because it is rare and because the next re-anchor, every 12 m of travel,
     re-tests every kept figure against standable() and clears it. It is not
     correct, and a raycast against the drawn ground tiles inside the module
     would be the fix if the cost of one raycast per walker per second ever
     becomes affordable. */

  /* ---- the camera's own personal space ----
     The chase camera sits 7.4 m behind and 2.35 m above the player. A figure
     4.5 m from it is a foreground pedestrian about a third of the frame tall;
     one closer than that is a wall of cloth across the lens, and one inside the
     near plane is a clipped half-body. 4.5 m also cannot be outrun: the player
     walking at 1.4 m/s needs 3.2 s to close it, the auto at 13 km/h 1.25 s, both
     far longer than any frame. Placement keeps the cast out of it and draw()
     keeps it out of the frame, because the camera comes to the crowd. */
  const CAM_KEEP = 4.5;
  const solidAt = (x, z, r) => (world.solid ? world.solid(x, z, r) : null);
  const choose = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];

  /* Fog comes in two shapes and the scene may swap one for the other after we
     mount, so this is re-read, not sampled once. A linear ramp applied to a
     FogExp2 fog leaves near/far undefined, the mix factor goes to 1, and every
     figure is painted flat fog colour - silent, and it looks like a lighting
     bug rather than ours. */
  const shared = {
    uFogColor: { value: new THREE.Color(0xc9d4d8) },
    uFogNear: { value: 0 },
    uFogFar: { value: 1 },
    uFogOn: { value: 0 },
    uFogDensity: { value: 0 },
    uFogMode: { value: 0 }
  };
  function syncFog() {
    const fog = scene.fog;
    if (!fog) { shared.uFogOn.value = 0; shared.uFogMode.value = 0; return; }
    if (fog.color && fog.color.isColor) shared.uFogColor.value.set(fog.color.getHex());
    if (fog.isFogExp2) {
      const d = Number.isFinite(fog.density) ? fog.density : 0;
      if (d > 0) { shared.uFogDensity.value = d; shared.uFogMode.value = 2; shared.uFogOn.value = 1; }
      else { shared.uFogMode.value = 0; shared.uFogOn.value = 0; }
      return;
    }
    const near = Number.isFinite(fog.near) ? fog.near : null;
    const far = Number.isFinite(fog.far) ? fog.far : null;
    if (near !== null && far !== null && far > near) {
      shared.uFogNear.value = near; shared.uFogFar.value = far;
      shared.uFogMode.value = 1; shared.uFogOn.value = 1;
    } else { shared.uFogMode.value = 0; shared.uFogOn.value = 0; }
  }
  syncFog();

  const atlas = buildFaceAtlas(THREE, rng);

  /* ---- geometry, one copy, instanced forty times ---- */
  function toGeometry(g) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(g.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3));
    const n = g.aPart.length;
    const tag = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { tag[i * 3] = g.aPart[i]; tag[i * 3 + 1] = g.aSeg[i]; tag[i * 3 + 2] = g.aBit[i]; }
    geo.setAttribute('aTag', new THREE.BufferAttribute(tag, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
    return geo;
  }
  const bodyG = bodyGeometry();
  const headG = headGeometry();
  const bodyGeo = toGeometry(bodyG);
  const headGeo = toGeometry(headG);
  const midBodyG = midBodyGeometry();
  const midHeadG = midHeadGeometry();
  const midBodyGeo = toGeometry(midBodyG);
  const midHeadGeo = toGeometry(midHeadG);

  function inst(name, size, mesh3) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    (mesh3 || bodyGeo).setAttribute(name, a);
    return a;
  }
  /* body attributes */
  const bA = {
    aAnim: inst('aAnim', 4), aMisc: inst('aMisc', 4), aArm: inst('aArm', 2),
    aCloth: inst('aCloth', 3), aAccent: inst('aAccent', 3), aTrouser: inst('aTrouser', 3),
    aSkin: inst('aSkin', 3), aLeg: inst('aLeg', 4)
  };
  /* head attributes */
  const hA = {
    aMisc: inst('aMisc', 2, headGeo), aCell: inst('aCell', 2, headGeo),
    aSkin: inst('aSkin', 3, headGeo), aHair: inst('aHair', 3, headGeo), aAccent: inst('aAccent', 3, headGeo)
  };
  /* the middle tier carries the same attributes on its own geometry */
  const mbA = {
    aAnim: inst('aAnim', 4, midBodyGeo), aMisc: inst('aMisc', 4, midBodyGeo), aArm: inst('aArm', 2, midBodyGeo),
    aCloth: inst('aCloth', 3, midBodyGeo), aAccent: inst('aAccent', 3, midBodyGeo),
    aTrouser: inst('aTrouser', 3, midBodyGeo), aSkin: inst('aSkin', 3, midBodyGeo), aLeg: inst('aLeg', 4, midBodyGeo)
  };
  const mhA = {
    aMisc: inst('aMisc', 2, midHeadGeo), aCell: inst('aCell', 2, midHeadGeo),
    aSkin: inst('aSkin', 3, midHeadGeo), aHair: inst('aHair', 3, midHeadGeo), aAccent: inst('aAccent', 3, midHeadGeo)
  };

  const bodyMat = new THREE.ShaderMaterial({
    vertexShader: BODY_VERT, fragmentShader: BODY_FRAG, uniforms: shared, side: THREE.DoubleSide
  });
  const headMat = new THREE.ShaderMaterial({
    vertexShader: HEAD_VERT, fragmentShader: HEAD_FRAG, side: THREE.DoubleSide,
    uniforms: Object.assign({ uFace: { value: atlas.tex }, uCell: { value: atlas.cell } }, shared)
  });

  const bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, CAP);
  bodyMesh.frustumCulled = false;
  bodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bodyMesh.name = 'people-bodies';
  scene.add(bodyMesh);

  const headMesh = new THREE.InstancedMesh(headGeo, headMat, CAP);
  headMesh.frustumCulled = false;
  headMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  headMesh.name = 'people-heads';

  const midBodyMesh = new THREE.InstancedMesh(midBodyGeo, bodyMat, CAP);
  midBodyMesh.frustumCulled = false; midBodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  midBodyMesh.name = 'people-bodies-mid'; midBodyMesh.count = 0;
  const midHeadMesh = new THREE.InstancedMesh(midHeadGeo, headMat, CAP);
  midHeadMesh.frustumCulled = false; midHeadMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  midHeadMesh.name = 'people-heads-mid'; midHeadMesh.count = 0;
  const farAtlas = buildFarAtlas(THREE);
  const farMat = new THREE.ShaderMaterial({
    vertexShader: FAR_VERT, fragmentShader: FAR_FRAG, side: THREE.DoubleSide,
    uniforms: Object.assign({ uFar: { value: farAtlas.tex }, uFarMask: { value: farAtlas.mask },
                              uRows: { value: farAtlas.rows } }, shared)
  });
  const farGeo = new THREE.BufferGeometry();
  farGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    -0.5, 0, 0,  0.5, 0, 0,  0.5, 1, 0,  -0.5, 1, 0
  ]), 3));
  farGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  farGeo.setIndex([0, 1, 2, 0, 2, 3]);
  farGeo.computeVertexNormals();
  const farPose = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1);
  farPose.setUsage(THREE.DynamicDrawUsage);
  farGeo.setAttribute('aPose', farPose);
  const farCloth = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  farCloth.setUsage(THREE.DynamicDrawUsage); farGeo.setAttribute('aCloth', farCloth);
  const farTrouser = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  farTrouser.setUsage(THREE.DynamicDrawUsage); farGeo.setAttribute('aTrouser', farTrouser);
  const farMesh = new THREE.InstancedMesh(farGeo, farMat, CAP);
  farMesh.frustumCulled = false; farMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  farMesh.name = 'people-far'; farMesh.count = 0;
  scene.add(headMesh);
  scene.add(midBodyMesh); scene.add(midHeadMesh); scene.add(farMesh);

  /* contact shadows, one sheet */
  const shCv = document.createElement('canvas');
  shCv.width = shCv.height = 64;
  {
    const g = shCv.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 1, 32, 32, 31);
    grd.addColorStop(0, 'rgba(0,0,0,0.34)');
    grd.addColorStop(0.45, 'rgba(0,0,0,0.17)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  }
  const shTex = new THREE.CanvasTexture(shCv);
  const shGeo = new THREE.PlaneGeometry(1, 1);
  /* the map is black, so material.color multiplies it to black: the tint on the
     material does nothing. Strength lives only in the gradient's alpha, and it is
     kept soft (0.34 core, 0.17 at 45%) so the ellipse never reads as a hole. */
  const shMat = new THREE.MeshBasicMaterial({ map: shTex, color: 0x6f6156, transparent: true, opacity: 0.62, depthWrite: false });
  const shadowMesh = new THREE.InstancedMesh(shGeo, shMat, CAP);
  shadowMesh.frustumCulled = false;
  shadowMesh.renderOrder = 1;
  shadowMesh.name = 'people-shadows';
  shadowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(shadowMesh);
  const updateSway = installSway(scene, THREE);

  /* ---- the cast ---- */
  const faceOrder = [];
  for (let i = 0; i < 64; i++) faceOrder.push(i);
  for (let i = 63; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = faceOrder[i]; faceOrder[i] = faceOrder[j]; faceOrder[j] = t; }
  let faceCursor = 0;
  const nextFace = () => atlas.faces[faceOrder[faceCursor++ % 64]];

  const figures = [];

  function pickOutfit(female) {
    const r = rng();
    let kind, bits;
    if (female && r < 0.30) { kind = 'saree'; bits = BM(B_SAREE); }
    else if (r < 0.52) { kind = 'kurta'; bits = BM(B_KURTA); }
    else if (r < 0.68) { kind = 'salwar'; bits = BM(B_KURTA) | BM(B_DUPATTA); }
    else if (r < 0.86) { kind = 'tee'; bits = 0; }
    else { kind = 'shirt'; bits = 0; }
    const top = choose(TOPS), sec = choose(SECS), leg = choose(LEGS);
    if (kind === 'saree') return { kind, bits, top, sec, legs: sec };
    if (kind === 'salwar') return { kind, bits, top, sec, legs: [0.84, 0.82, 0.78] };
    if (kind === 'kurta') return { kind, bits, top, sec, legs: choose(LEGS) };
    return { kind, bits, top, sec, legs: leg };
  }

  let figureId = 0;
  function makeFigure(x, z, y, mode, o) {
    o = o || {};
    const face = o.face || nextFace();
    const female = face.female;
    const outfit = o.outfit || pickOutfit(female);
    /* a child now and then, and a wider adult spread: one height repeated forty
       times is the thing that reads as a clone army */
    const height = o.height || (rng() < 0.09 ? 1.16 + rng() * 0.18 : (female ? 1.46 + rng() * 0.20 : 1.56 + rng() * 0.25));
    const heading = o.heading == null ? rng() * TAU : o.heading;
    const f = {
      id: ++figureId,
      mode, x, z, y, height, girth: 0.88 + rng() * 0.26,
      heading, headingT: heading, baseYaw: heading,
      headYaw: (rng() - 0.5) * 0.6, headYawT: 0, headPitch: 0, headPitchT: 0,
      headRoll: (rng() - 0.5) * 0.12, bodyRoll: 0,
      lookT: rng() * 2.5,
      lookRng: mulberry32((seed ^ (figures.length * 2654435761)) >>> 0),
      phase: rng(), speed: o.speed || 0, stride: o.stride || 0.42,
      armSwing: o.armSwing == null ? 0.38 : o.armSwing,
      armPose: o.armPose || [0, 0], lean: o.lean || 0, bob: 0,
      cloth: outfit.top, accent: outfit.sec, trouser: outfit.legs,
      kitTone: o.kitTone == null ? rng() : o.kitTone,
      skin: face.skin, hair: face.hair, bits: (outfit.bits | (o.bits || 0)),
      cell: [face.u, face.v], face, pair: null, role: o.role || '', src: o.src || '',
      t: 0, talkT: rng() * 6
    };
    if (face.long && !(f.bits & BM(B_HIJAB)) && !(f.bits & BM(B_CAP))) f.bits |= BM(B_LONGHAIR);
    if (o.hijab) f.bits = (f.bits & ~BM(B_LONGHAIR)) | BM(B_HIJAB);
    figures.push(f);
    return f;
  }

  /* ---- where the pavement is ---- */
  let anchorX = 0, anchorZ = 0, anchorSet = false;

  /* ---- street props: scooters, bins, handcarts, crates ----
     world.solid() only knows building walls, so the crowd was placed and walked
     straight through the parked scooters. Every instanced prop at ground level is
     somewhere a person should not stand, so harvest their footprints once and use
     them as an obstacle grid. */
  let propGrid = null, propCount = 0;
  const PROP_CELL = 2.0;
  function buildPropGrid() {
    propGrid = new Map(); propCount = 0;
    const skip = /^(people-|standingFigures|figureBillboards|treeCanopies)/;
    const add = (x, z, rx, rz) => {
      const k = Math.floor(x / PROP_CELL) + ',' + Math.floor(z / PROP_CELL);
      let a = propGrid.get(k); if (!a) { a = []; propGrid.set(k, a); }
      a.push({ x, z, rx, rz }); propCount++;
    };
    const m4 = new THREE.Matrix4(), pp = new THREE.Vector3(), qq = new THREE.Quaternion(), ss = new THREE.Vector3();
    scene.traverse((o) => {
      if (!o.isInstancedMesh || !o.geometry || !o.count) return;
      const n = o.name || '';
      if (skip.test(n)) return;
      if (o.count > 3000) return;
      const g = o.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox;
      if (!bb) return;
      const hx = (bb.max.x - bb.min.x) / 2, hz = (bb.max.z - bb.min.z) / 2, hy = (bb.max.y - bb.min.y) / 2;
      if (!(hx > 0.06) || !(hz > 0.06)) return;
      if (hy > 3.2) return;                       /* rooftops, wires, banners */
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4);
        m4.decompose(pp, qq, ss);
        if (!(pp.y < 2.6)) continue;              /* up a pole or on a roof */
        const rx = hx * Math.abs(ss.x), rz = hz * Math.abs(ss.z);
        const r = Math.max(rx, rz);
        if (!(r > 0.12) || r > 3.0) continue;
        add(pp.x, pp.z, rx, rz);
      }
    });
  }
  function propBlocked(x, z, r) {
    if (!propGrid) return false;
    const gx = Math.floor(x / PROP_CELL), gz = Math.floor(z / PROP_CELL);
    for (let ix = gx - 1; ix <= gx + 1; ix++) {
      for (let iz = gz - 1; iz <= gz + 1; iz++) {
        const a = propGrid.get(ix + ',' + iz);
        if (!a) continue;
        for (let i = 0; i < a.length; i++) {
          const p = a[i];
          if (Math.abs(x - p.x) > p.rx + r || Math.abs(z - p.z) > p.rz + r) continue;
          return true;
        }
      }
    }
    return false;
  }

  /* the stalls. The handcarts are the only stall geometry the street carries, and
     their beds sit at 0.67 m - measured by raycasting down onto the cart from under
     its canopy, which is the only way to see the bed at all: a ray from above stops
     on the canopy at 1.47 m. Harvested once, like the props. */
  let cartSpotsCache = null;
  function harvestCarts() {
    const out = [];
    const m4 = new THREE.Matrix4(), pp = new THREE.Vector3(), qq = new THREE.Quaternion(),
          ss = new THREE.Vector3(), ee = new THREE.Euler();
    scene.traverse((o) => {
      if (!o.isInstancedMesh || !o.geometry || !o.count) return;
      if (!/handcart/i.test(o.name || '')) return;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4); m4.decompose(pp, qq, ss);
        ee.setFromQuaternion(qq, 'YXZ');
        out.push({ x: pp.x, z: pp.z, yaw: ee.y });
      }
    });
    return out;
  }
  function cartSpots(cx, cz, r) {
    if (!cartSpotsCache) cartSpotsCache = harvestCarts();
    const out = [];
    for (let i = 0; i < cartSpotsCache.length; i++) {
      const c = cartSpotsCache[i];
      if (Math.hypot(c.x - cx, c.z - cz) <= r) out.push(c);
    }
    return out;
  }

  function scanPavement(cx, cz, radius) {
    if (!propGrid) buildPropGrid();
    const pts = [];
    const CELL = 1.1;   /* pavements are 1-2 m wide; 2.2 m missed most of them */
    const n = Math.ceil(radius / CELL);
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j <= n; j++) {
        const x = cx + i * CELL + (rng() - 0.5) * CELL * 0.85;
        const z = cz + j * CELL + (rng() - 0.5) * CELL * 0.85;
        const d = Math.hypot(x - cx, z - cz);
        if (d < 4.0 || d > radius) continue;
        const y = standable(x, z);
        if (y === null || y === undefined) continue;
        if (solidAt(x, z, 0.5)) continue;
        if (propBlocked(x, z, 0.42)) continue;     /* not inside a parked scooter */
        pts.push({ x, z, y, d });
      }
    }
    pts.sort((a, b) => a.d - b.d);
    return pts;
  }

  /* ---- where the street has something to stand at ----
     A crowd belongs to the street, not to the player. A cluster is only created
     where there is geometry to gather round: a stall or cart (props), a shop
     doorway (a wall within reach), or a corner. Clusters are kept 7 m apart so
     the pavement has gaps between the knots, which is what a Bandra pavement is. */
  function scanClusters(cx, cz, radius) {
    const out = [];
    const step = 2.6;
    const n = Math.ceil(radius / step);
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j <= n; j++) {
        const x = cx + i * step, z = cz + j * step;
        const d = Math.hypot(x - cx, z - cz);
        if (d < 3 || d > radius) continue;
        const y = standable(x, z);
        if (y === null || y === undefined) continue;
        if (solidAt(x, z, 0.5) || propBlocked(x, z, 0.4)) continue;
        let props = 0;
        for (let a = 0; a < TAU; a += TAU / 8) {
          if (propBlocked(x + Math.sin(a) * 1.9, z + Math.cos(a) * 1.9, 0.25)) props++;
        }
        const fr = frontage(x, z);
        if (!props && !fr) continue;
        out.push({ x, z, y, d, kind: props >= 2 ? 'stall' : (fr ? 'door' : 'corner'), face: fr ? fr.a : 0, props });
      }
    }
    out.sort((a, b) => a.d - b.d);
    const keep = [];
    for (const c of out) {
      let ok = true;
      for (const k of keep) if (Math.hypot(k.x - c.x, k.z - c.z) < 5.5) { ok = false; break; }
      if (ok) keep.push(c);
    }
    return keep;
  }

  function frontage(x, z) {
    let best = null;
    for (let a = 0; a < TAU; a += TAU / 12) {
      for (const r of [1.2, 2.2, 3.4]) {
        if (solidAt(x + Math.sin(a) * r, z + Math.cos(a) * r, 0.35)) {
          if (!best || r < best.r) best = { a, r };
          break;
        }
      }
    }
    return best;
  }

  function streetDir(x, z) {
    let best = 0, bestLen = -1;
    for (let k = 0; k < 8; k++) {
      const a = k * TAU / 8;
      let len = 0;
      for (let d = 1.5; d <= 9; d += 1.5) {
        const y = pavementAt(x + Math.sin(a) * d, z + Math.cos(a) * d);
        if (y === null || y === undefined) break;
        len = d;
      }
      if (len > bestLen) { bestLen = len; best = a; }
    }
    return best;
  }

  /* ---- how busy is this street, from the street's own data ----
     world.lanes is the road network the game already carries: 146 lane
     polylines, each with a name, a length and a side. Nothing here is a
     hand-picked constant about Bandra. A road's prominence is the product of the
     lane count the table gives it and the length it covers, square-rooted and
     normalised against the median road in the network, then clamped to
     0.5 .. 2.0 so one arterial cannot empty the rest of the map.
       linking road   16 lanes / 4,925 m  -> clamped 2.00
       33rd road       2 lanes /   948 m  -> clamped 0.50
     That is the whole difference between a busy street and a quiet one: four
     times the people per cluster, decided by the lane table. */
  const ROADS = (() => {
    const t = {};
    const lanes = (world.lanes || []);
    for (const l of lanes) {
      const n = l.name || '';
      if (!n) continue;
      const e = t[n] || (t[n] = { lanes: 0, len: 0 });
      e.lanes++; e.len += l.len || 0;
    }
    return t;
  })();
  const PROM = (() => {
    const names = Object.keys(ROADS);
    if (!names.length) return null;
    const score = {}, vals = [];
    for (const n of names) {
      const s = ROADS[n].lanes * Math.max(1, ROADS[n].len);
      score[n] = s; vals.push(s);
    }
    vals.sort((a, b) => a - b);
    const med = vals[vals.length >> 1] || 1;
    for (const n of names) {
      score[n] = Math.max(0.5, Math.min(2.0, Math.sqrt(score[n] / med)));
    }
    return score;
  })();
  const _roadCache = new Map();
  function roadAt(x, z) {
    const key = (x / 8 | 0) + ',' + (z / 8 | 0);
    const hit = _roadCache.get(key);
    if (hit !== undefined) return hit;
    const lanes = world.lanes || [];
    let best = '', bd = Infinity;
    for (const l of lanes) {
      const pts = l.pts || [];
      for (let i = 0; i < pts.length; i++) {
        const dx = pts[i][0] - x, dz = pts[i][1] - z, d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = l.name || ''; }
      }
    }
    _roadCache.set(key, best);
    return best;
  }
  function streetWeight(x, z) {
    if (!PROM) return 1;
    return PROM[roadAt(x, z)] || 1;
  }

  /* ---- the cast: specific people in specific places, then the rest ---- */
  let lastPts = 0, lastPlaced = 0, lastClusters = 0, walkPts = [];
  /* the strip the player drives through, in the car's own frame: 3.0 m either
     side of its heading line, 35 m ahead, 4 m behind so the camera's line is
     clear too. Lateral distance to a straight heading does not change as the car
     advances and the cast is re-anchored every 12 m, so one test at placement
     holds for the whole approach. It is also applied to the figures carried over
     by a re-anchor: a kept figure is one that has not moved, but the car has. */
  function inCorridor(x, z) {
    const cr = world.car;
    if (!cr || !Number.isFinite(cr.x)) return false;
    const ch = cr.heading || 0;
    const cfx = Math.sin(ch), cfz = Math.cos(ch), crx = Math.cos(ch), crz = -Math.sin(ch);
    const dx = x - cr.x, dz = z - cr.z;
    const ahead = dx * cfx + dz * cfz, lat = dx * crx + dz * crz;
    return ahead > -4 && ahead < 35 && Math.abs(lat) < 2.8;
  }

  let PLACE_STATS = null;
  function place(ax, az, keep) {
    /* how many people this street carries, from the street's own data. The
       module is given a count; the street decides how much of it shows up. A
       clamped prominence of 1.0 or more gets the whole cast, a quiet side street
       gets about half of it, so Linking Road is busy and 33rd Road is not, with
       no hand-picked constant per street. Measured: linking 2.00 -> 120 figures,
       33rd road 0.64 -> 64. */
    const TARGET = Math.max(20, Math.round(CROWD * Math.max(0.45, Math.min(1, streetWeight(ax, az) / 1.20))));
    /* rejection census, so a thin near band can be attributed to a condition
       instead of guessed at. Reset every placement. */
    PLACE_STATS = {
      anchor: [+ax.toFixed(1), +az.toFixed(1)], target: TARGET,
      vendor: { carts: 0, camSkip: 0, noStandableSide: 0, corridorSide: 0, camSide: 0, placed: 0 },
      load: { attempts: 0, noPoint: 0, placed: 0 },
      nearBand: {},
      cluster: { tried: 0, standableFail: 0, solidOrPropFail: 0, fitsFail: 0, placed: 0 },
      queue: { tried: 0, standableFail: 0, solidOrPropFail: 0, fitsFail: 0, placed: 0 },
      take: { tried: 0, outOfRange: 0, fitsFail: 0, taken: 0 },
      fits: { player: 0, camera: 0, corridor: 0, avoid: 0, sep: 0 },
      anchors: [],
      /* the counter knot's own census: what it looked at and what refused it */
      knot: { fronts: 0, frontList: [], cands: 0, standable: 0, solid: 0, camera: 0, fits: 0, placed: 0, log: [] }
    };
    anchorX = ax; anchorZ = az; anchorSet = true;
    /* a wider scan spreads the same figures thinner: the cast is meant to fill the
       street you can see, not a 70 m disc */
    const radius = CROWD > 80 ? 62 : (CROWD > 44 ? 50 : 42);
    /* re-anchor: whoever is still in range keeps his coordinates, his face and
       his clothes. Tearing the whole cast down every 24 m of walking made the
       street jump in one frame, which the player sees four to eight times a run. */
    const KEEP_R = radius - 2;   /* everyone still inside the scan radius keeps his place */
    const kept = [];
    if (keep) {
      for (let i = 0; i < figures.length; i++) {
        const f = figures[i];
        if (Math.hypot(f.x - ax, f.z - az) > KEEP_R) continue;
        const ky = standable(f.x, f.z);
        if (ky === null || ky === undefined) continue;
        if (inCorridor(f.x, f.z)) continue;
        if (solidAt(f.x, f.z, 0.3)) continue;
        kept.push(f);
      }
    }
    figures.length = 0;
    faceCursor = 0;
    /* a bigger crowd needs a longer stretch of pavement or the separation rule
       saturates and the extra figures never place */
    const pts = scanPavement(ax, az, radius);
    lastPts = pts.length;
    walkPts = pts;
    if (!pts.length) return;
    const used = [];
    for (let i = 0; i < kept.length; i++) used.push({ x: kept[i].x, z: kept[i].z });
    let playerNow = ctx.player || null;
    /* other crowds on the same pavement. The engine ships its own 40 figures;
       two bodies on one spot is the only clash a player reads as a bug, so the
       caller may hand us their positions, and we also pick up the engine crowd
       from the world if it is reachable. */
    const avoid = [];
    const addAvoid = (x, z, r) => { if (Number.isFinite(x) && Number.isFinite(z)) avoid.push({ x, z, r: r || 0.9 }); };
    if (Array.isArray(ctx.avoid)) for (const a of ctx.avoid) addAvoid(a.x, a.z, a.r);
    try {
      const c = (ctx.world && ctx.world.crowd) || (typeof window !== 'undefined' && window.__crowd) || null;
      const d = c && c.debug ? c.debug() : null;
      if (d && Array.isArray(d.figures)) for (const f of d.figures) addAvoid(f.x, f.z, 0.9);
    } catch (e) { /* no engine crowd visible: nothing to avoid */ }
    const fits = (p, sep, noCorridor) => {
      /* never stand in the player or between him and the camera: the camera
         sits 1.4 m behind his head, so a figure 1.7 m behind him is 3 m from the
         lens and covers the whole character. 2.6 m clears both. */
      const pp = playerNow;
      if (pp && Number.isFinite(pp.x) && Math.hypot(pp.x - p.x, pp.z - p.z) < 2.6) { PLACE_STATS.fits.player++; return false; }
      /* and never inside the camera's radius: the chase camera is 7.4 m behind the
         player, so a figure that clears the player by 2.6 m can still be 4.8 m
         from the lens and, on a re-anchor, land inside it */
      const cm = ctx.camera && ctx.camera.position;
      if (cm && Math.hypot(cm.x - p.x, cm.z - p.z) < CAM_KEEP) { PLACE_STATS.fits.camera++; return false; }
      /* and never in the strip the player drives through. A lane centreline is not
         the car's own line - measured on 12ap17 the auto sits 1.3 m off the
         nearest one - so a lane keep of 2.8 m still left people 1.5 m from the
         car's centre line, 4.9 m in front of the bumper. This is the drive test's
         own corridor enforced at placement: 3.0 m either side of the car's
         heading line, 35 m ahead, and 4 m behind so the camera's line is clear
         too. Lateral distance to a straight heading does not change as the car
         advances, and the cast is re-anchored every 12 m, so one test at
         placement holds for the whole approach. */
      if (!noCorridor && inCorridor(p.x, p.z)) { PLACE_STATS.fits.corridor++; return false; }
      for (let i = 0; i < avoid.length; i++) if (Math.hypot(avoid[i].x - p.x, avoid[i].z - p.z) < avoid[i].r) { PLACE_STATS.fits.avoid++; return false; }
      for (let i = 0; i < used.length; i++) if (Math.hypot(used[i].x - p.x, used[i].z - p.z) < sep) { PLACE_STATS.fits.sep++; return false; }
      return true;
    };
    let cursor = 0;
    function take(minD, maxD, sep) {
      for (let i = 0; i < pts.length; i++) {
        const p = pts[(cursor + i) % pts.length];
        PLACE_STATS.take.tried++;
        if (p.d < minD || p.d > maxD) { PLACE_STATS.take.outOfRange++; continue; }
        if (!fits(p, sep)) { PLACE_STATS.take.fitsFail++; continue; }
        cursor = (cursor + i + 1) % pts.length;
        used.push(p);
        PLACE_STATS.take.taken++;
        return p;
      }
      return null;
    }

    /* 1. a knot of people standing and talking, on a shop frontage 7 to 13 m out */
    /* two knots, nearest first. A knot at 12 m is scenery; a knot at 5 m is what
       makes the pavement read as a bazaar, and the near field is where the eye
       is. Measured before this change on 12ap17: one knot of three and every
       other figure a loner, with the knot anchored 6.5-13 m out. */
    const knotAt = (lo, hi) => {
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (p.d < lo || p.d > hi) continue;
        if (!fits(p, 2.2)) continue;
        if (!frontage(p.x, p.z)) continue;
        return p;
      }
      return null;
    };
    const knots = [knotAt(3.0, 8.0), knotAt(6.5, 13.0)];
    for (const gp of knots) {
      if (!gp) continue;
      used.push(gp);
      const n = 3 + (rng() < 0.5 ? 1 : 0);
      const base = rng() * TAU;
      const group = [];
      for (let i = 0; i < n; i++) {
        const a = base + i * TAU / n + (rng() - 0.5) * 0.35;
        const rr = 0.52 + rng() * 0.34;
        const x = gp.x + Math.sin(a) * rr, z = gp.z + Math.cos(a) * rr;
        /* a knot is a ring around a point: the anchor can be on the footway and a
           member of the ring half a metre off it, which is how one of them ended
           up 2.25 m from a lane centre while the anchor cleared the rule */
        const y = standable(x, z);
        if (y === null || y === undefined) continue;
        const f = makeFigure(x, z, y, 'idle', {
          heading: a + Math.PI + (rng() - 0.5) * 0.45, role: 'group',
          armPose: rng() < 0.5 ? [2, 2] : [0, 0]
        });
        group.push(f);
      }
      for (const f of group) f.group = group;
    }

    /* 2. the phone idler: standing still, head down, one arm bent */
    let p = take(4.6, 11, 1.4);
    if (p) {
      const f = makeFigure(p.x, p.z, p.y, 'phone', {
        heading: rng() * TAU, armPose: [0, 1], lean: 0.05, role: 'phone'
      });
      f.headPitch = f.headPitchT = 0.5;
    }

    /* 3. the old walker: slow, stooped, a stick */
    p = take(5, 16, 1.3);
    if (p) {
      const sd = streetDir(p.x, p.z);
      makeFigure(p.x, p.z, p.y, 'walk', {
        heading: sd + (rng() < 0.5 ? 0 : Math.PI) + (rng() - 0.5) * 0.3,
        speed: 0.55 + rng() * 0.12, stride: 0.27, armSwing: 0.14, lean: 0.11,
        bits: BM(B_STICK), role: 'elder',
        face: atlas.faces[faceOrder[40]], height: 1.56
      });
    }

    /* 4. someone carrying a bag in both hands */
    p = take(4.6, 12, 1.2);
    if (p) {
      const sd = streetDir(p.x, p.z);
      makeFigure(p.x, p.z, p.y, 'walk', {
        heading: sd + (rng() < 0.5 ? 0 : Math.PI), speed: 1.05 + rng() * 0.2,
        stride: 0.38, armSwing: 0.05, armPose: [2, 2], bits: BM(B_BAG), role: 'bag'
      });
    }

    /* 5. two people walking together, heads turned to each other */
    p = take(7, 20, 1.4);
    if (p) {
      const sd = streetDir(p.x, p.z);
      const dir = sd + (rng() < 0.5 ? 0 : Math.PI);
      const ox = Math.cos(dir) * 0.6, oz = -Math.sin(dir) * 0.6;
      const sp = 1.1 + rng() * 0.25;
      /* both halves of a pair stand on the footway or the pair is not made. The
         old form gave a partner the anchor's height whenever the mask said null,
         which is a person standing on nothing at the kerb, half in the road. */
      const ay = standable(p.x - ox, p.z - oz);
      const a = (ay === null) ? null : makeFigure(p.x - ox, p.z - oz, ay, 'walk', {
        heading: dir, speed: sp, stride: 0.40, armSwing: 0.34, role: 'pair'
      });
      const bx = p.x + ox, bz = p.z + oz;
      const by = standable(bx, bz);
      if (a && by !== null && by !== undefined) {
        const b = makeFigure(bx, bz, by, 'walk', {
          heading: dir, speed: sp, stride: 0.40, armSwing: 0.30, role: 'pair'
        });
        a.pair = b; b.pair = a; a.pairSide = 1; b.pairSide = -1;
      }
    }

    /* 6. a window shopper, nose to the glass */
    p = take(4.6, 14, 1.2);
    if (p) {
      const fr = frontage(p.x, p.z);
      makeFigure(p.x, p.z, p.y, 'idle', { heading: fr ? fr.a : rng() * TAU, role: 'window' });
    }

    /* 6b. someone at the kerb with an arm up for an auto, someone with his
       hands in his pockets */
    p = take(5, 14, 1.2);
    if (p) {
      const sd = streetDir(p.x, p.z);
      const f = makeFigure(p.x, p.z, p.y, 'idle', {
        heading: sd + (rng() - 0.5) * 0.5, armPose: [0, 3], lean: -0.02, role: 'hail'
      });
      f.headYawT = 0.5; f.headPitchT = -0.1;
    }
    p = take(5, 18, 1.1);
    if (p) {
      const fr = frontage(p.x, p.z);
      makeFigure(p.x, p.z, p.y, 'idle', {
        heading: (fr ? fr.a : rng() * TAU) + (rng() - 0.5) * 0.4, armPose: [4, 4], role: 'pockets'
      });
    }

    /* 6c. two men carrying a crate between them: same speed, same stride, same
       phase, so their steps land together and their inner hands are on the box */
    p = take(6, 18, 1.4);
    if (p) {
      const sd = streetDir(p.x, p.z);
      const dir = sd + (rng() < 0.5 ? 0 : Math.PI);
      const sp = 0.85 + rng() * 0.15, st = 0.33;
      const rx = Math.cos(dir), rz = -Math.sin(dir);
      const bx = p.x + rx * 1.35, bz = p.z + rz * 1.35;
      const by = standable(bx, bz);
      if (by !== null && by !== undefined && !solidAt(bx, bz, 0.4)) {
        const a = makeFigure(p.x, p.z, p.y, 'walk', {
          heading: dir, speed: sp, stride: st, armSwing: 0.22, armPose: [0, 0],
          role: 'pair'
        });
        const b = makeFigure(bx, bz, by, 'walk', {
          heading: dir, speed: sp, stride: st, armSwing: 0.22, armPose: [0, 0], role: 'pair'
        });
        b.phase = a.phase;
        a.crateMate = b; b.crateMate = a;
      }
    }

    /* 6d. a kid running ahead of his mother */
    p = take(5, 16, 1.3);
    if (p) {
      const sd = streetDir(p.x, p.z);
      const dir = sd + (rng() < 0.5 ? 0 : Math.PI);
      const mx = p.x - Math.sin(dir) * 2.4, mz = p.z - Math.cos(dir) * 2.4;
      const my = standable(mx, mz);
      if (my !== null && my !== undefined) {
        makeFigure(mx, mz, my, 'walk', {
          heading: dir, speed: 1.0 + rng() * 0.15, stride: 0.36, armSwing: 0.26, role: 'mother'
        });
        makeFigure(p.x, p.z, p.y, 'walk', {
          heading: dir, speed: 1.5 + rng() * 0.2, stride: 0.20, armSwing: 0.60,
          lean: 0.07, height: 1.12, role: 'kid'
        });
      }
    }

    /* 7. a saree walker, 8. a school kid with a backpack */
    p = take(5, 18, 1.3);
    if (p) {
      const sd = streetDir(p.x, p.z);
      const f = makeFigure(p.x, p.z, p.y, 'walk', {
        heading: sd + (rng() < 0.5 ? 0 : Math.PI), speed: 0.9 + rng() * 0.2,
        stride: 0.34, armSwing: 0.22, role: 'saree',
        face: atlas.faces[faceOrder[41]], height: 1.58
      });
      f.bits = (f.bits | BM(B_SAREE)) & ~BM(B_KURTA);
      f.cloth = choose(TOPS); f.accent = choose(SECS); f.trouser = f.accent;
    }
    p = take(5, 20, 1.2);
    if (p) {
      const sd = streetDir(p.x, p.z);
      makeFigure(p.x, p.z, p.y, 'walk', {
        heading: sd + (rng() < 0.5 ? 0 : Math.PI), speed: 1.25 + rng() * 0.25,
        stride: 0.36, armSwing: 0.5, bits: BM(B_PACK), role: 'school',
        face: atlas.faces[faceOrder[42]], height: 1.40
      });
    }

    /* 9. clusters, placed against geometry: a stall, a doorway, a corner */
    const outer = CROWD > 80 ? 60 : 40;
    const anchors = scanClusters(ax, az, outer);
    lastClusters = anchors.length;
    for (let ci = 0; ci < anchors.length && figures.length < TARGET; ci++) {
      const a = anchors[ci];
      /* the knots near the player carry more people: that is the pavement he is
         standing on, and it is what makes the street read from where he is.
         The street's own prominence scales it: Linking Road gets up to four
         times the people per knot that 33rd Road gets. */
      const sw = streetWeight(a.x, a.z);
      const n = Math.max(1, Math.round((a.d < 18 ? 3 + rng() * 4 : 2 + rng() * 3) * sw));
      const figsBefore = figures.length;
      PLACE_STATS.anchors.push({ x: +a.x.toFixed(1), z: +a.z.toFixed(1), kind: a.kind, d: +a.d.toFixed(1), want: n, got: 0 });
      const anchorRec = PLACE_STATS.anchors[PLACE_STATS.anchors.length - 1];
      /* a QUEUE at a stall, not a ring around it: people waiting for something
         stand in a line along the stall's face, shoulder to shoulder, each one
         facing the counter. That is what makes a knot read as a place rather than
         as a scatter of figures that happen to be near the same crate. */
      if (a.kind === 'stall' && rng() < 0.55) {
        const qn = Math.max(2, Math.round((2 + rng() * 3) * sw));
        const along = a.face + Math.PI * 0.5;
        for (let k = 0; k < qn && figures.length < TARGET; k++) {
          const off = 0.55 + k * 0.62;
          const px = a.x + Math.sin(along) * off + Math.sin(a.face) * 0.80;
          const pz = a.z + Math.cos(along) * off + Math.cos(a.face) * 0.80;
          PLACE_STATS.queue.tried++;
          const py = standable(px, pz);
          if (py === null || py === undefined) { PLACE_STATS.queue.standableFail++; continue; }
          if (solidAt(px, pz, 0.3) || propBlocked(px, pz, 0.3)) { PLACE_STATS.queue.solidOrPropFail++; continue; }
          if (!fits({ x: px, z: pz }, 0.50)) { PLACE_STATS.queue.fitsFail++; continue; }
          PLACE_STATS.queue.placed++;
          used.push({ x: px, z: pz });
          makeFigure(px, pz, py, 'idle', { heading: Math.atan2(a.x - px, a.z - pz), src: 'queue' });
        }
      }
      for (let k = 0; k < n && figures.length < TARGET; k++) {
        const ang = a.kind === 'door' ? a.face + (rng() - 0.5) * 1.3 : rng() * TAU;
        const rr = 0.42 + rng() * (a.kind === 'stall' ? 1.6 : 1.1);
        const px = a.x + Math.sin(ang) * rr, pz = a.z + Math.cos(ang) * rr;
        PLACE_STATS.cluster.tried++;
        const py = standable(px, pz);
        if (py === null || py === undefined) { PLACE_STATS.cluster.standableFail++; continue; }
        if (solidAt(px, pz, 0.3) || propBlocked(px, pz, 0.3)) { PLACE_STATS.cluster.solidOrPropFail++; continue; }
        if (!fits({ x: px, z: pz }, 0.52)) { PLACE_STATS.cluster.fitsFail++; continue; }
        PLACE_STATS.cluster.placed++;
        used.push({ x: px, z: pz });
        let face = a.kind === 'door' ? a.face + (rng() - 0.5) * 0.7 : a.face + Math.PI + (rng() - 0.5) * 1.2;
        /* the nearest figure in a cluster is the one the player looks at first, so
           it stands side-on to the street instead of with its back to him */
        if (a.d < 16 && k === 0) {
          /* the nearest figure in a near cluster turns three-quarters toward the
             player: he should see a face, not a back, in the first second */
          const pp = playerNow;
          if (pp && Number.isFinite(pp.x)) face = Math.atan2(pp.x - px, pp.z - pz) + (rng() - 0.5) * 0.7;
          else face = streetDir(px, pz);
        }
        else if (a.d < 16 && rng() < 0.35) face = streetDir(px, pz) + (rng() < 0.5 ? 0.7 : -0.7);
        if (a.kind === 'corner' && rng() < 0.45) {
          const sd = streetDir(px, pz);
          makeFigure(px, pz, py, 'walk', {
            heading: sd + (rng() < 0.5 ? 0 : Math.PI),
            speed: 0.95 + rng() * 0.5, stride: 0.32 + rng() * 0.14,
            armSwing: 0.24 + rng() * 0.22, src: 'cluster-walk'
          });
        } else {
          makeFigure(px, pz, py, 'idle', { heading: face, src: 'cluster' });
        }
      }
      anchorRec.got = figures.length - figsBefore;
    }
    /* 9b. seated vendors, on the handcart beds. They are placed on the cart, not
       on the pavement, so they skip the pavement test - and they are the one mode
       that must never enter the walk branch, or the motion instrument reads them
       as frozen walkers and reports a bug that is a chair.
       CONDITIONAL, NOT GUARANTEED: the vendor is placed against cart geometry, so
       a cast whose carts all sit against walls, or inside the drive corridor, or
       inside the camera keep-out, places NONE. Measured 3 of 3 in every one of six
       loads, and that is a count, not a promise. */
    {
      const carts = cartSpots(anchorX, anchorZ, 20);
      PLACE_STATS.vendor.carts = carts.length;
      let placed = 0;
      for (let ci = 0; ci < carts.length && placed < 4 && figures.length < TARGET; ci++) {
        const c = carts[ci];
        const cm = ctx.camera && ctx.camera.position;
        if (cm && Math.hypot(cm.x - c.x, cm.z - c.z) < CAM_KEEP + 1) { PLACE_STATS.vendor.camSkip++; continue; }
        /* Sitting on the bed puts the whole figure behind the cart's own side rails
           and canopy: measured, the pose is right and nothing of it reads from the
           street. So the vendor sits on the cart's rear gate instead, a handcart's
           width off the bed, on whichever side of the cart is footway and clear of
           the corridor - which is the side the customer stands on. */
        /* the cart's own length axis: a handcart is long and low, and a vendor at
           the tail sits in profile to the street, so the folded legs show past the
           end of the cart instead of behind its side panels. Tried at the side
           first and the pose was invisible from the street. */
        const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
        const sides = [[sy, cy], [-sy, -cy], [cy, -sy], [-cy, sy]];
        let spot = null;
        for (const s of sides) {
          const x = c.x + s[0] * 1.55, z = c.z + s[1] * 1.55;
          if (standable(x, z) === null) { PLACE_STATS.vendor.noStandableSide++; continue; }
          if (inCorridor(x, z)) { PLACE_STATS.vendor.corridorSide++; continue; }
          if (cm && Math.hypot(cm.x - x, cm.z - z) < CAM_KEEP + 1) { PLACE_STATS.vendor.camSide++; continue; }
          spot = { x, z };
          break;
        }
        if (!spot) continue;
        /* side on to the cart, facing the street, so the knees read in silhouette */
        const f = makeFigure(spot.x, spot.z, 0, 'seated', {
          heading: Math.atan2(c.x - spot.x, c.z - spot.z) + Math.PI * 0.5,
          armPose: [1, 1], role: 'vendor', height: 1.55 + rng() * 0.16,
          bits: BM(B_SEAT)
        });
        f.seatHip = 0.72;
        placed++;
        PLACE_STATS.vendor.placed++;
      }
    }

    /* 9c. head loads: walkers carrying a bundle on the crown, arms up to steady it.
       The load is a head bit, so it rides the head matrix. */
    for (let i = 0; i < 3 && figures.length < TARGET; i++) {
      PLACE_STATS.load.attempts++;
      const q = take(6, 20, 1.7);
      if (!q) { PLACE_STATS.load.noPoint++; break; }
      PLACE_STATS.load.placed++;
      const sd = streetDir(q.x, q.z);
      const lf = makeFigure(q.x, q.z, q.y, 'walk', {
        heading: sd + (rng() < 0.5 ? 0 : Math.PI), speed: 0.88 + rng() * 0.22,
        stride: 0.34, armSwing: 0.10, armPose: [5, 5], bits: BM(B_LOAD), role: 'load'
      });
      /* the head shader has no KIT part: an unknown part is painted with the accent,
         so the bundle came out the same colour as the wearer's shirt and read as a
         green hat. The accent is what the bundle uses, so give it a cloth tone. */
      lf.accent = [0.62, 0.44, 0.26];
    }

    /* 10. the gaps: walkers on the pavement, in ones and twos */
    let guard = 0;
    while (figures.length < TARGET - 6 && guard++ < CROWD * 6) {
      /* four distance bands in rotation: filling the nearest points first is what
         made a knot at the player's feet and an empty street beyond it */
      /* A NEAR-BAND QUOTA WAS TRIED HERE AND TAKEN OUT. Forcing the fill into
         4.4-11 m while fewer than 30 figures stood within 12 m of the anchor
         gained 4 figures in the 6-12 m band (5 to 9) and cost 18 walkers (54 to
         36), because the near band is not short of SCHEDULE, it is short of
         CAPACITY: the drive corridor removes 3 m either side of the car's line
         for 35 m ahead, and on a street this narrow that is most of the footway
         within 12 m of the car. The 4.4-11 m annulus holds about 11 figures at
         the separation rule and it was already full. Raising the near field means
         narrowing the corridor or letting figures stand between the kerb and the
         corridor edge, not re-ordering the fill. */
      const BANDS = [[4.4, 11], [10, 19], [17, 28], [25, outer]];
      const bd = BANDS[figures.length % BANDS.length];
      /* two kinds of placement, because a pavement has two kinds of person on
         it: somebody standing in a knot of friends, and somebody walking alone.
         One uniform separation produces one uniform spacing, which is the
         wallpaper look. Knot members go 0.8 m apart, loners 1.55 m. */
      const sep = rng() < 0.42 ? (CROWD > 80 ? 0.80 : 0.85) : (CROWD > 80 ? 1.55 : 1.25);
      const q = take(bd[0], bd[1], sep) || take(4.4, outer, sep);
      if (!q) break;
      const r = rng();
      if (r < 0.50) {
        const sd = streetDir(q.x, q.z);
        const dir = (rng() < 0.5 ? sd : sd + Math.PI) + (rng() - 0.5) * 0.35;
        const fast = rng() < 0.25;
        makeFigure(q.x, q.z, q.y, 'walk', {
          heading: dir,
          speed: fast ? 1.5 + rng() * 0.35 : 0.95 + rng() * 0.45,
          stride: fast ? 0.46 + rng() * 0.1 : 0.32 + rng() * 0.14,
          armSwing: fast ? 0.55 + rng() * 0.25 : 0.24 + rng() * 0.22
        });
      } else if (r < 0.86) {
        const fr = frontage(q.x, q.z);
        const face = fr ? fr.a : rng() * TAU;
        makeFigure(q.x, q.z, q.y, 'idle', { heading: face + (rng() - 0.5) * 0.6 });
      } else {
        const sd = streetDir(q.x, q.z);
        makeFigure(q.x, q.z, q.y, 'idle', {
          heading: sd + (rng() < 0.5 ? 0 : Math.PI) + (rng() - 0.5) * 0.9
        });
      }
    }
    /* 10b. no holes. A knot is a crowd; a ten-metre stretch of empty pavement is
       a hole, and a hole is what the eye finds first. After the cast is placed,
       any run of more than GAP_MAX metres along the street with nobody in it
       gets somebody in the middle of it. Measured before this pass: median gap
       0.30 m but a tail out to 10.4 m. */
    {
      const GAP_MAX = 4.0;
      const ax0 = streetDir(anchorX, anchorZ);
      const axv = Math.sin(ax0), azv = Math.cos(ax0);
      let guard2 = 0;
      for (let pass = 0; pass < 3 && figures.length < TARGET && guard2++ < 3; pass++) {
        const along = figures.map((f) => f.x * axv + f.z * azv).sort((a, b) => a - b);
        let filled = 0;
        for (let i = 1; i < along.length && figures.length < TARGET; i++) {
          if (along[i] - along[i - 1] <= GAP_MAX) continue;
          const mid = (along[i] + along[i - 1]) / 2;
          let bestP = null, bestD = 2.4;
          for (const p of pts) {
            if (p.d < 3 || p.d > outer) continue;
            const ps = p.x * axv + p.z * azv;
            const dd = Math.abs(ps - mid);
            if (dd < bestD && fits(p, 1.0)) { bestD = dd; bestP = p; }
          }
          if (!bestP) continue;
          makeFigure(bestP.x, bestP.z, bestP.y, 'walk', {
            heading: streetDir(bestP.x, bestP.z) + (rng() < 0.5 ? 0 : Math.PI),
            speed: 0.95 + rng() * 0.4, stride: 0.34 + rng() * 0.1, armSwing: 0.24 + rng() * 0.2
          });
          used.push(bestP); filled++;
        }
        if (!filled) break;
      }
    }

    /* 10c. the last slots. The drive corridor and the kerb ring take points out
       of the near bands, so the cast can come up a few short - six on 12ap17 -
       and the gap pass cannot bridge a hole whose middle is the corridor itself.
       Fill the remaining slots from the points that are left, at a tighter
       separation, rather than leaving the street short of the cast it was given. */
    {
      let g3 = 0;
      while (figures.length < TARGET && g3++ < CROWD * 4) {
        const q = take(4.4, outer, 0.62);
        if (!q) break;
        const sd = streetDir(q.x, q.z);
        makeFigure(q.x, q.z, q.y, 'idle', {
          heading: sd + (rng() < 0.5 ? 0 : Math.PI) + (rng() - 0.5) * 0.9
        });
      }
    }

    /* pairs: two people standing in each other's face, which is most of what a
       pavement at six o'clock is. Placement leaves them 1-3 m apart, so this
       only sets pose and heading. */
    const pairRng = mulberry32((seed ^ 0x5bd1e995) >>> 0);
    for (let i = 0; i < figures.length; i++) {
      const a = figures[i];
      if (a.pair || a.mode !== 'idle' || pairRng() > 0.55) continue;
      let best = null, bestD = 2.8;
      for (let j = 0; j < figures.length; j++) {
        if (j === i) continue;
        const b = figures[j];
        if (b.pair || b.mode !== 'idle') continue;
        const dd = Math.hypot(b.x - a.x, b.z - a.z);
        if (dd < bestD) { bestD = dd; best = b; }
      }
      if (!best || bestD < 0.55) continue;
      a.heading = Math.atan2(best.x - a.x, best.z - a.z);
      best.heading = Math.atan2(a.x - best.x, a.z - best.z);
      a.headingT = a.baseYaw = a.heading;
      best.headingT = best.baseYaw = best.heading;
      a.pair = best; best.pair = a; a.pairSide = 1; best.pairSide = -1;
    }
    /* whoever he meets first should be facing him: the three nearest standing
       figures turn three-quarters toward the player. Placement alone cannot do
       this because the hand-authored characters are placed before the clusters. */
    {
      const pp = playerNow;
      if (pp && Number.isFinite(pp.x)) {
        const near = [];
        for (const f of figures) if (f.mode !== 'walk') {
          const dd = Math.hypot(f.x - pp.x, f.z - pp.z);
          if (dd < 14) near.push({ f, dd });
        }
        near.sort((a, b) => a.dd - b.dd);
        for (let i = 0; i < Math.min(3, near.length); i++) {
          const f = near[i].f;
          f.heading = f.headingT = f.baseYaw = Math.atan2(pp.x - f.x, pp.z - f.z) + (rng() - 0.5) * 0.6;
        }
      }
    }
    /* ---- four more roles, dressed over the cast that is already placed ----
       READ THIS BEFORE ADDING A ROLE: a role that depends on a HEAD bit or a
       CARRIED bit only exists inside LOD_NEAR (22 m). midHeadMesh carries no bit
       tags at all - 807 vertices, every aTag.z 0 - and midBodyMesh carries only
       bits 0, 1 and 2, which are kurta, saree and dupatta. So a hijab, a cap,
       long hair, a backpack, a bag or a phone stop rendering at 22 m while a
       kurta or a saree survive to 45. A hijab dressed on a woman 38 m up the
       street rendered as a woman with long hair, and it was not the hijab that
       was wrong: at that distance the hijab is not there. Dress close, or dress
       in body bits.
       MEASURED LADDER on the live cast, by a LOD ladder run: near 42 / mid 74
       figures up to 21 m, 41 / 75 at 22 m, mid holding to 45 and dropping at 46,
       so the switch is exactly where the constants say and there is nothing
       between 21 and 23 m. Per bit: a backpack is a distinct box at 21 m and gone
       at 23 (flat back); a bag is a dark box at the hip at 21 and a smooth
       silhouette at 23; long hair is a separate mass at 6, 12 and 18 m, a dark
       blob at 21 and indistinguishable from a cap at 23 - it is already marginal
       at 18, so 22 m flatters it. A figure is about 50 px tall at 22 m, roughly
       the pavement in front of the car. THE RULE: a head bit or a carried bit is
       a CLOSE-UP CUE with a hard 22 m life; a garment bit survives to 45. Anything
       that has to read across a street has to be in the garment.
       Placement, the drive corridor, the camera radius and separation are all
       settled, so nothing here moves a figure or adds one. It changes clothes,
       bits, pose and - for the linked pair only - speed and heading. Each role
       takes a figure the cast already made, chosen by the face and mode it
       already has, so a hijab lands on a female face rather than a beard. */
    {
      const roleRng = mulberry32((seed ^ 0x51ed270b) >>> 0);
      const taken = new Set();
      /* a role has to land on a figure the player can see CLOSE, because the
         hijab, the cap and the long hair exist only in the near head mesh
         (LOD_NEAR 22 m). A hijab dressed on a figure 38 m up the street is a
         woman with long hair, which is exactly what the first frames showed and
         what the head geometry dump proved: 330 hijab vertices in headMesh, none
         at all in midHeadMesh. */
      const nearAnchor = (f) => Math.hypot(f.x - anchorX, f.z - anchorZ) <= 20;
      const claim = (pred) => {
        for (const near of [true, false]) {
          for (const f of figures) {
            if (taken.has(f) || f.role || f.pair) continue;
            if (near && !nearAnchor(f)) continue;
            if (!pred(f)) continue;
            taken.add(f); return f;
          }
        }
        return null;
      };
      const pink = [0.78, 0.30, 0.42], teal = [0.24, 0.44, 0.46], cream = [0.90, 0.87, 0.78],
            navy = [0.16, 0.20, 0.34], white = [0.93, 0.93, 0.91], pale = [0.86, 0.84, 0.76];
      /* 1. a woman in a hijab. The hood is already in the head mesh under bit 9,
         so the role is a bit swap and a cloth colour and nothing new to build. */
      /* there was no adult woman within the near band in this cast, so the role
         takes a near figure of the right height and gives her a female face from
         the same atlas: a hijab on a bearded face is worse than a re-dress. */
      const hj = claim(f => f.height > 1.42 && f.height < 1.70);
      if (hj) {
        const nf = atlas.faces.filter(x => x.female)[0];
        if (nf) { hj.face = nf; hj.cell = [nf.u, nf.v]; hj.hair = nf.hair; hj.skin = nf.skin; }
        hj.bits = (hj.bits & ~BM(B_LONGHAIR)) | BM(B_HIJAB);
        hj.cloth = pink; hj.accent = cream; hj.role = 'hijab';
      }
      /* 2. kurta-pyjama: the kurta bit is built, the pyjama is a pale trouser */
      const kp = claim(f => f.face && !f.face.female && f.height > 1.50);
      if (kp) {
        kp.bits = BM(B_KURTA); kp.trouser = pale; kp.cloth = white; kp.accent = teal;
        kp.role = 'kurta';
      }
      /* 3. a second school uniform. The first is the hand-placed figure on
         faceOrder[42]; this one takes a child already in the cast so the street
         has two uniforms rather than one. */
      const sc = claim(f => f.height < 1.42);
      if (sc) {
        /* a SECOND colourway, not a second copy: pale blue shirt, navy trousers
           and a maroon strap, against the first uniform's white and dark. */
        sc.bits = BM(B_PACK); sc.cloth = [0.72, 0.80, 0.90]; sc.trouser = navy;
        sc.accent = [0.55, 0.20, 0.22];
        sc.role = 'school2';
      }
      /* 4. two women arm in arm. The cast already builds walking pairs 1.2 m
         apart with one heading, so this is dress plus the inner arm: body +x is
         the aArmPose.y slot, so the partner stands on that side of each.
         CONDITIONAL, NOT GUARANTEED: if neither a walking pair nor a linked
         standing pair 0.85-1.7 m apart exists, this role is ABSENT from the cast.
         Measured 6 of 6 loads present; the fallback below is why it is not rarer. */
      let lead = null, mate = null;
      for (const near of [true, false]) {
        for (const f of figures) {
          if (f.role === 'pair' && f.pair && f.mode === 'walk') {
            if (near && !nearAnchor(f)) continue;
            lead = f; mate = f.pair; break;
          }
        }
        if (lead) break;
      }
      if (!lead) {
        /* no walking pair survived placement in this cast, so take a linked pair
           of standing figures that are already the right distance apart and set
           them walking together. Both halves keep their own x/z. */
        let bestD = 9;
        for (const f of figures) {
          if (f.mode !== 'idle' || !f.pair || f.pair.mode !== 'idle') continue;
          if (taken.has(f) || taken.has(f.pair)) continue;
          if (!nearAnchor(f)) continue;
          const dd = Math.hypot(f.pair.x - f.x, f.pair.z - f.z);
          if (dd < 0.85 || dd > 1.7) continue;
          if (dd < bestD) { bestD = dd; lead = f; mate = f.pair; }
        }
        if (lead) {
          const dir = streetDir(lead.x, lead.z);
          for (const f of [lead, mate]) {
            f.mode = 'walk'; f.speed = 1.0; f.stride = 0.38;
            f.heading = f.headingT = f.baseYaw = dir;
            f.wpX = undefined; f.wpT = 0;
          }
          taken.add(lead); taken.add(mate);
        }
      }
      if (lead) {
        /* which arm is the inner one is geometry, not a guess: body +x is the
           aArmPose.y slot, so the partner's offset decides the slot. */
        const partnerOnY = (f, m) => {
          const dx = m.x - f.x, dz = m.z - f.z;
          return (dx * Math.cos(f.heading) - dz * Math.sin(f.heading)) > 0;
        };
        lead.cloth = pink; mate.cloth = teal;
        for (const f of [lead, mate]) {
          f.accent = cream; f.bits = BM(B_KURTA); f.trouser = cream;
          f.role = 'arminarm'; f.armSwing = 0.10;
        }
        lead.armPose = partnerOnY(lead, mate) ? [0, 7] : [7, 0];
        mate.armPose = partnerOnY(mate, lead) ? [0, 7] : [7, 0];
        lead.isLead = true; mate.isLead = false;
        for (const f of [lead, mate]) {
          const o = f === lead ? mate : lead;
          const px = Math.cos(f.heading), pz = -Math.sin(f.heading);
          f.wpSide = ((f.x - o.x) * px + (f.z - o.z) * pz) >= 0 ? 1 : -1;
        }
        const sp = 0.98 + roleRng() * 0.18;
        lead.speed = mate.speed = sp;
        lead.stride = mate.stride = 0.38;
      }
    }

    /* near-band composition: who is within 20 m of the anchor and which pass put
       them there. This is the number that says whether a thin near band is a
       missing asset or a threshold. */
    {
      const nb = {};
      for (const f of figures) {
        if (Math.hypot(f.x - ax, f.z - az) > 20) continue;
        const k = f.src || f.role || f.mode;
        nb[k] = (nb[k] || 0) + 1;
      }
      PLACE_STATS.nearBand = nb;
    }
    /* merge: the kept cast, then the shortfall taken from the far end of the new
       cast, so the street ahead fills while the figures beside the player stay
       exactly where they were */
    if (kept.length) {
      const fresh = figures.slice();
      for (let i = 0; i < kept.length; i++) {
        const f = kept[i];
        if (f.pair && kept.indexOf(f.pair) < 0) f.pair = null;
        if (f.group && kept.indexOf(f.group) < 0) f.group = null;
      }
      fresh.sort((a, b) => Math.hypot(b.x - ax, b.z - az) - Math.hypot(a.x - ax, a.z - az));
      const room = Math.max(0, CROWD - kept.length);
      figures.length = 0;
      for (let i = 0; i < kept.length; i++) figures.push(kept[i]);
      for (let i = 0; i < fresh.length && i < room; i++) figures.push(fresh[i]);
    }
    if (figures.length > CROWD) figures.length = CROWD;

    /* THE KNOT RUNS AFTER THE TRIM, NOT INSIDE THE ANCHOR PASS. It used to be placed
       with the anchors and then the cap below sorted fresh FARTHEST-FIRST and kept the
       first `room` - so the three figures whose whole purpose is to be nearest the player
       were last in that sort and the first cut. Measured from a drive past Sixteen 33:
       the knot placed three at every anchor and the cast afterwards held 6, 6, 6, 3. A
       census that stops at the write is not a census of the screen. */
    /* 9d. THE COUNTER KNOT. Every fare ends at a shop door, and the crowd's
       cluster ring scatters around a frontage in every direction - including the
       half that is behind the chase camera, which sits 7.4 m back from the car.
       Measured at Chocolateria San Churro and Sixteen 33: 12 to 14 people within
       10 m of the counter and only 5 to 9 of them on screen at the default
       approach, because the rest are behind the camera plane.
       This places a small knot on the APPROACH side of the nearest frontage
       instead: the side that faces the player, so the knot is between the counter
       and the car and inside the forward cone. A rule, not a per-shop coordinate -
       the nearest door or stall to the anchor decides, which is what makes it work
       at any of the sixteen stands without naming one.
       fits() still refuses the drive corridor and the camera keep-out, so this
       cannot put anyone in the road or on the lens; that is deliberate, and it is
       why the corridor number stays where it is. */
    {
      /* WALK THE FRONTAGES, DO NOT COMMIT TO ONE. Taking the nearest door or stall
         and giving up when its player-facing side is the carriageway made this fire
         only when the nearest frontage happened to be on the player's own side:
         measured from a drive past Sixteen 33, it fired at two of six anchors and
         placed nothing at the two nearest the shop, because the nearest door there
         is across the road and all fifteen candidates landed on the carriageway.
         So the frontages are tried in distance order and the first one that yields a
         standable spot takes the knot. Still a rule, still no per-shop coordinate. */
      const fronts = [];
      for (const a of anchors) {
        if (a.kind !== 'door' && a.kind !== 'stall') continue;
        const d = Math.hypot(a.x - ax, a.z - az);
        if (d < 14) fronts.push({ a, d });
      }
      fronts.sort((p, q) => p.d - q.d);
      const KS = PLACE_STATS.knot;
      KS.fronts = fronts.length;
      KS.frontList = fronts.map(fr => ({ x: +fr.a.x.toFixed(1), z: +fr.a.z.toFixed(1), d: +fr.d.toFixed(1), kind: fr.a.kind }));
      let placed = 0;
      for (const fr of fronts) {
        if (placed >= 3) break;
        const front = fr.a;
        const toPlayer = Math.atan2(ax - front.x, az - front.z);
        for (const off of [0, 0.45, -0.45, 0.9, -0.9]) {
          for (const rr of [1.5, 2.1, 2.7]) {
            if (placed >= 3) break;
            const ang = toPlayer + off;
            const px = front.x + Math.sin(ang) * rr, pz = front.z + Math.cos(ang) * rr;
            KS.cands++;
            const rec = { f: KS.frontList.length ? fronts.indexOf(fr) : -1, off, rr, x: +px.toFixed(1), z: +pz.toFixed(1), why: 'placed' };
            if (KS.log.length < 40) KS.log.push(rec);
            const py = standable(px, pz);
            if (py === null || py === undefined) { KS.standable++; rec.why = 'standable'; continue; }
            if (solidAt(px, pz, 0.3) || propBlocked(px, pz, 0.3)) { KS.solid++; rec.why = 'solid'; continue; }
            /* the counter knot is the one placement allowed inside the drive
               strip, and it is bounded: at most three figures, only on pavement,
               only on the approach side of the nearest frontage. The strip exists
               so the car does not drive into people and so the camera's line is
               clear; a person standing on the footway beside a STOPPED car is
               neither. Everything else about fits() still applies. */
            /* one metre of margin outside the camera's keep-out, because the
               camera moves after placement and fits() only sees where it is now */
            const cm2 = ctx.camera && ctx.camera.position;
            if (cm2 && Math.hypot(cm2.x - px, cm2.z - pz) < CAM_KEEP + 1.0) { KS.camera++; rec.why = 'camera'; continue; }
            if (!fits({ x: px, z: pz }, 0.50, true)) { KS.fits++; rec.why = 'fits'; continue; }
            used.push({ x: px, z: pz });
            makeFigure(px, pz, py, 'idle', {
              heading: Math.atan2(front.x - px, front.z - pz), src: 'counter'
            });
            placed++; KS.placed++;
          }
        }
      }
    }

    for (const f of figures) { f.baseYaw = f.heading; f.headingT = f.heading; }
  }

  /* ---- looking around: a head that never repeats its neighbour's loop ---- */
  function chooseLook(f) {
    const R = f.lookRng;
    if (f.role === 'phone') {
      f.headYawT = (R() - 0.5) * 0.2; f.headPitchT = 0.48 + R() * 0.12; f.lookT = 2.5 + R() * 3.5;
      return;
    }
    if (f.pair) {
      if (R() < 0.78) { f.headYawT = f.pairSide * (0.85 + R() * 0.35); f.headPitchT = (R() - 0.5) * 0.12; }
      else { f.headYawT = (R() - 0.5) * 0.35; f.headPitchT = 0; }
      f.lookT = 1.6 + R() * 3.2;
      return;
    }
    if (f.mode === 'walk') {
      if (R() < 0.72) { f.headYawT = (R() - 0.5) * 0.26; f.headPitchT = (R() - 0.5) * 0.10; f.lookT = 1.4 + R() * 3.0; }
      else { f.headYawT = (R() < 0.5 ? -1 : 1) * (0.45 + R() * 0.6); f.headPitchT = (R() - 0.5) * 0.18; f.lookT = 1.1 + R() * 1.7; }
      return;
    }
    const r = R();
    if (r < 0.26) { f.headYawT = (R() - 0.5) * 0.3; f.headPitchT = 0; }
    else if (r < 0.52) { f.headYawT = (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.9); f.headPitchT = (R() - 0.5) * 0.2; }
    else if (r < 0.70) { f.headYawT = (R() - 0.5) * 0.9; f.headPitchT = 0.38 + R() * 0.2; }
    else if (r < 0.86) { f.headYawT = (R() - 0.5) * 1.1; f.headPitchT = -0.20 - R() * 0.14; }
    else { f.headYawT = 0; f.headPitchT = 0.05; }
    f.lookT = 2.0 + R() * 4.5;
  }

  /* a walker goes somewhere: a waypoint 7-22 m down the pavement, re-picked on
     arrival, on timeout, or if it has ended up inside a prop */
  function pickWaypoint(f) {
    /* a linked pair walks to one waypoint, offset sideways. Two independent
       waypoints is what pulls arm in arm apart inside five seconds: they both
       walk at the same speed, so any difference in target turns into a gap that
       never closes. The offset keeps the 1.2 m they were placed with. */
    if (f.pair && f.pair.wpX !== undefined && f.pair.wpT > 1) {
      /* the follower aims at a point 0.62 m to its own side of the leader's
         waypoint, measured perpendicular to the leader's heading, so the two
         converge on parallel tracks and any gap closes. Offsetting along the
         current gap instead preserves whatever gap they happen to have. */
      const h = f.pair.heading;
      const px = Math.cos(h), pz = -Math.sin(h);
      /* the side is fixed once, at dress time. Recomputing it from the live gap
         makes it flip when the two pass through each other, and a flipping side
         walks them across each other instead of beside each other. */
      const sgn = f.wpSide || 1;
      f.wpX = f.pair.wpX + px * 0.62 * sgn;
      f.wpZ = f.pair.wpZ + pz * 0.62 * sgn;
      f.wpT = f.pair.wpT;
      return;
    }
    const r = f.lookRng || Math.random;
    let best = null;
    for (let k = 0; k < 14; k++) {
      const p = walkPts[(r() * walkPts.length) | 0];
      if (!p) continue;
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      if (d < 6 || d > 22) continue;
      if (propBlocked(p.x, p.z, 0.55)) continue;
      if (inCorridor(p.x, p.z)) continue;   /* head out of the drive strip, not deeper in */
      /* the waypoint has to be walkable in a straight line, or the walker turns
         into a wall, flips round, and the whole street mills in place */
      let clear = true;
      for (let t = 0.25; t < 1.0; t += 0.25) {
        const sx = f.x + (p.x - f.x) * t, sz = f.z + (p.z - f.z) * t;
        const sy = walkable(sx, sz);
        if (sy === null || sy === undefined || solidAt(sx, sz, 0.34) || propBlocked(sx, sz, 0.3)) { clear = false; break; }
      }
      if (!clear) continue;
      best = p; break;
    }
    if (!best) {
      /* nothing resolved inside the 6-22 m window. Widen it, and if the walker is
         standing inside the drive corridor let the waypoint be inside it too: a
         walker that cannot leave the strip it was placed in stands there for the
         whole run, which is 18 of 54 walkers and a third of the pavement frozen.
         A pedestrian walking out of the road is the right reading; a pedestrian
         who never moves is not. */
      const inside = inCorridor(f.x, f.z);
      for (let k = 0; k < 24 && !best; k++) {
        const p = walkPts[(r() * walkPts.length) | 0];
        if (!p) continue;
        const d = Math.hypot(p.x - f.x, p.z - f.z);
        if (d < 2 || d > 32) continue;
        if (propBlocked(p.x, p.z, 0.55)) continue;
        if (!inside && inCorridor(p.x, p.z)) continue;
        let clear = true;
        for (let t = inside ? 0.5 : 0.25; t < 1.0; t += 0.25) {
          const sx = f.x + (p.x - f.x) * t, sz = f.z + (p.z - f.z) * t;
          const sy = walkable(sx, sz);
          if (sy === null || sy === undefined || solidAt(sx, sz, 0.34) || propBlocked(sx, sz, 0.3)) { clear = false; break; }
        }
        if (clear) best = p;
      }
    }
    if (!best) return;
    f.wpX = best.x; f.wpZ = best.z;
    f.wpT = 14 + r() * 22;
    /* a linked partner re-inherits on the next frame rather than at the end of
       its own waypoint timer, or the pair walks to two different places for up
       to half a minute before the gap starts closing again */
    if (f.pair) { f.pair.wpX = undefined; f.pair.wpT = 0; }
  }

  /* ---- the foot path ----
     A foot that is planted must not move in world space, so the leg angles are
     solved from a path rather than swung by a sine. During stance the foot runs
     from +A to -A in body space exactly as fast as the body moves forward, so in
     the world it is still; during swing it returns on an arc with the knee
     lifting it. The cycle length follows from that: the body covers 2A during a
     stance that lasts DUTY of the cycle, so a cycle is 2A/DUTY metres. */
  const DUTY = 0.62;
  const L_THIGH = 0.45, L_SHIN = 0.45, HIP_Y = 0.95, ANKLE_Y = 0.05;
  const LEG_MAX = 0.8995;
  function halfStep(f) { return 0.78 * Math.sin(Math.max(0.12, Math.min(0.60, f.stride))); }
  function cycleLenOf(f) {
    const c = 2 * halfStep(f) / DUTY;
    return c > 0.4 ? c : 0.4;
  }
  function legIK(dz, dy) {
    const r = Math.min(Math.hypot(dz, dy), LEG_MAX);
    const cosK = (r * r - L_THIGH * L_THIGH - L_SHIN * L_SHIN) / (2 * L_THIGH * L_SHIN);
    const k = Math.acos(Math.max(-1, Math.min(1, cosK)));
    const phi = Math.acos(Math.max(-1, Math.min(1, r / (L_THIGH + L_SHIN))));
    return [Math.atan2(dz, -dy) + phi, k];
  }
  function solveLegs(f) {
    if (!f.legs) f.legs = [0, 0.06, 0, 0.06];
    if (f.mode === 'walk') {
      const A = halfStep(f);
      /* the pelvis drops as the planted foot travels out from under it, which is
         what lets a 0.90 m leg reach a foot 0.26 m ahead of the hip */
      let drop = 0;
      const zs = [0, 0], lifts = [0, 0], stance = [false, false];
      for (let s = 0; s < 2; s++) {
        let u = (f.phase + (s ? 0.5 : 0)) % 1;
        if (u < 0) u += 1;
        if (u < DUTY) { zs[s] = A - 2 * A * (u / DUTY); lifts[s] = 0; stance[s] = true; }
        else {
          const w = (u - DUTY) / (1 - DUTY);
          const e = w * w * (3 - 2 * w);
          zs[s] = -A + 2 * A * e;
          lifts[s] = 0.11 * Math.sin(Math.PI * w);
        }
        if (stance[s]) {
          const need = 0.90 - Math.sqrt(Math.max(0, 0.81 - zs[s] * zs[s]));
          if (need > drop) drop = need;
        }
      }
      f.bobY = -drop;
      const hipY = HIP_Y - drop;
      for (let s = 0; s < 2; s++) {
        const sol = legIK(zs[s], ANKLE_Y + lifts[s] - hipY);
        f.legs[s * 2] = sol[0]; f.legs[s * 2 + 1] = sol[1];
      }
    } else if (f.mode === 'seated') {
      /* sitting. The hip drops to the seat, the thigh lies horizontal and the shin
         hangs down, so the feet dangle clear of the ground - which is what a vendor
         on a handcart bed looks like. The seat height is not a number I chose: the
         cart bed measures 0.67 m, raycast down onto the cart from under its canopy
         on eleven carts near the spawn. legIK to a foot 0.45 m forward and 0.45 m
         below the hip comes back as a 90 degree thigh and a 90 degree knee, which
         is the pose; anything shorter and the knees fold under the cart. */
      const hip = f.seatHip == null ? 0.72 : f.seatHip;
      f.bobY = hip - HIP_Y;
      const sol = legIK(0.45, -0.45);
      for (let s = 0; s < 2; s++) { f.legs[s * 2] = sol[0]; f.legs[s * 2 + 1] = sol[1]; }
    } else {
      f.bobY = 0;
      /* standing: a four degree sway, no stride */
      for (let s = 0; s < 2; s++) {
        const ph = f.phase + (s ? 0.5 : 0);
        f.legs[s * 2] = Math.sin(6.2831853 * ph) * 0.07;
        f.legs[s * 2 + 1] = Math.max(0, Math.sin(6.2831853 * (ph + 0.08))) * 0.12;
      }
    }
  }

  function stepFigure(f, dt) {
    f.t += dt;
    f.lookT -= dt;
    if (f.lookT <= 0) chooseLook(f);
    const kk = Math.min(1, dt * 4.2);
    f.headYaw += (f.headYawT - f.headYaw) * kk;
    f.headPitch += (f.headPitchT - f.headPitch) * Math.min(1, dt * 3.0);
    /* a head is never dead level, and someone standing shifts their weight */
    const rollT = (f.mode === 'walk' ? 0.05 : 0.13) * Math.sin(f.t * 0.31 + f.phase * 6.28);
    f.headRoll += (rollT - f.headRoll) * Math.min(1, dt * 1.2);
    const bodyT = f.mode === 'walk' ? 0 : 0.045 * Math.sin(f.t * 0.23 + f.phase * 4.0);
    f.bodyRoll += (bodyT - f.bodyRoll) * Math.min(1, dt * 0.8);

    if (f.mode === 'walk') {
      /* other people: slide past the one coming the other way, slow down
         behind the one going the same way, and give the player room */
      const fx = Math.sin(f.heading), fz = Math.cos(f.heading);
      const rx = Math.cos(f.heading), rz = -Math.sin(f.heading);
      let slow = 1, slide = 0;
      for (let i = 0; i < figures.length; i++) {
        const o = figures[i];
        if (o === f) continue;
        const dx = o.x - f.x, dz = o.z - f.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 2.56) continue;
        const ahead = dx * fx + dz * fz;
        if (ahead < 0.0) continue;
        const d = Math.sqrt(d2);
        const lateral = dx * rx + dz * rz;
        slide += (lateral > 0 ? -1 : 1) * (1.6 - d) * 0.55;
        if (d < 0.9) slow = Math.min(slow, 0.5);
        else if (d < 1.4) slow = Math.min(slow, 0.8);
      }
      if (playerOn) {
        const dx = playerX - f.x, dz = playerZ - f.z;
        const d = Math.hypot(dx, dz);
        if (d < 2.5 && (dx * fx + dz * fz) > 0) {
          slow = Math.min(slow, d < 1.5 ? 0.25 : 0.6);
          slide += ((dx * rx + dz * rz) > 0 ? -1 : 1) * (2.5 - d) * 0.5;
        }
      }
      /* props: step around a scooter rather than through it */
      for (let a = 0.7; a <= 2.0; a += 0.65) {
        if (propBlocked(f.x + fx * a, f.z + fz * a, 0.32)) {
          const leftClear = !propBlocked(f.x - rx * 0.9, f.z - rz * 0.9, 0.32);
          slide += (leftClear ? 1 : -1) * (2.1 - a) * 0.9;
          break;
        }
      }
      /* a waypoint down the pavement: people are going somewhere, not milling */
      f.wpT = (f.wpT || 0) - dt;
      if (f.wpX === undefined) pickWaypoint(f);
      if (f.wpX !== undefined) {
        const wdx = f.wpX - f.x, wdz = f.wpZ - f.z, wd = Math.hypot(wdx, wdz);
        if (wd < 1.4 || f.wpT <= 0 || wd > 26) pickWaypoint(f);
        else f.headingT = Math.atan2(wdx, wdz) + Math.sin(f.t * 0.6 + f.phase * 5) * 0.04;
      }
      slide = clamp(slide, -0.5, 0.5);
      const sp = f.speed * slow;
      const nx = f.x + (fx * sp + rx * slide) * dt;
      const nz = f.z + (fz * sp + rz * slide) * dt;
      const y = walkable(nx, nz);
      /* nobody walks INTO the drive corridor, but anybody already in it walks out.
         Testing the corridor as a wall on both sides trapped walkers who started
         inside it: the first probe of any waypoint line is 0.25 of the way there,
         still inside, so the waypoint never resolved and 18 of 54 walkers froze
         for the whole five seconds. */
      const blocked = y === null || y === undefined || solidAt(nx, nz, 0.42) || propBlocked(nx, nz, 0.20) ||
                      (inCorridor(nx, nz) && !inCorridor(f.x, f.z));
      const strayed = Math.hypot(nx - anchorX, nz - anchorZ) > 38;
      if (blocked || strayed) {
        /* re-route rather than flipping the heading 180 degrees: the flip fought
           the waypoint steering every frame and the walker went nowhere */
        f.headingT = f.heading + Math.PI * 0.5 * (f.lookRng() < 0.5 ? 1 : -1);
        f.stall = (f.stall || 0) + dt;
        if (f.stall > 0.35) { pickWaypoint(f); f.stall = 0; f.wpT = Math.min(f.wpT || 9, 9); }
      } else {
        const ox = f.x, oz = f.z;
        f.x = nx; f.z = nz; f.y = y;
        f.stall = 0;
        /* the cycle is driven by the ground covered, not by the clock: one cycle
           is cycleLen metres, so a foot that is planted in the foot path stays
           planted whatever the speed does */
        const moved = Math.hypot(f.x - ox, f.z - oz);
        f.phase += moved / cycleLenOf(f);
      }
    } else {
      f.phase += dt * 0.24;
      f.idleT = (f.idleT || 0) - dt;
      if (f.idleT <= 0) {
        f.idleT = 5 + f.lookRng() * 9;
        f.headingT = f.baseYaw + (f.lookRng() - 0.5) * (f.role === 'window' ? 0.25 : 0.85);
      }
      /* a person waiting drifts a few centimetres, never stands at attention */
      f.x += Math.sin(f.t * 0.7 + f.phase * 9) * 0.0006;
      f.z += Math.cos(f.t * 0.6 + f.phase * 7) * 0.0006;
    }
    const d = norm(f.headingT - f.heading);
    const rate = (f.mode === 'walk' ? 3.0 : 0.9) * dt;
    f.heading += clamp(d, -rate, rate);
    /* a linked pair holds station as a unit. Two walkers with the same speed and
       the same waypoint keep whatever gap they started with, so the follower is
       pulled onto the leader's flank instead of walking its own waypoint: a
       leash, not a second target. The pull is capped at 5 per second and refused
       if it would put her in a wall, a prop or the drive corridor. */
    if (f.isLead === false && f.pair && f.pair.isLead) {
      const L = f.pair;
      const px = Math.cos(L.heading), pz = -Math.sin(L.heading);
      const sgn = f.wpSide || 1;
      const tx = L.x + px * 0.62 * sgn, tz = L.z + pz * 0.62 * sgn;
      const k = Math.min(1, 5.0 * dt);
      const nx = f.x + (tx - f.x) * k, nz = f.z + (tz - f.z) * k;
      const ny = pavementAt(nx, nz);
      if (ny !== null && ny !== undefined && !solidAt(nx, nz, 0.3) && !propBlocked(nx, nz, 0.3)
          && !(inCorridor(nx, nz) && !inCorridor(L.x, L.z))) {
        f.x = nx; f.z = nz; f.y = ny;
      }
      f.heading = f.headingT = f.baseYaw = L.heading;
    }
  }

  /* ---- the player: same body, same face, driven by the engine's transform ---- */
  const pf = atlas.faces[faceOrder[43] % 64];
  const playerFig = {
    mode: 'idle', x: 0, z: 0, y: 0, height: 1.78, girth: 1.02,
    heading: 0, headingT: 0, baseYaw: 0, headYaw: 0, headYawT: 0, headPitch: 0, headPitchT: 0,
    headRoll: 0, bodyRoll: 0,
    lookT: 0, lookRng: mulberry32((seed ^ 0x9e3779b9) >>> 0),
    phase: 0, speed: 0, stride: 0.44, armSwing: 0.34, armPose: [0, 0], lean: 0, bob: 0,
    cloth: [0.26, 0.40, 0.52], accent: [0.74, 0.32, 0.24], trouser: [0.20, 0.22, 0.30],
    kitTone: 0.3, skin: pf.skin, hair: pf.hair, bits: 0,
    cell: [pf.u, pf.v], face: pf, pair: null, role: 'player', t: 0, group: null
  };
  let playerSrc = null;
  let playerShown = false;
  let playerX = 0, playerZ = 0, playerOn = false;

  const playerGroup = ctx.player && ctx.player.group ? ctx.player.group : null;
  const playerShadow = ctx.player && ctx.player.shadow ? ctx.player.shadow : null;
  let groupWasVisible = true, shadowWasVisible = true;
  if (playerGroup) { groupWasVisible = playerGroup.visible; playerGroup.visible = false; }
  if (playerShadow) { shadowWasVisible = playerShadow.visible; playerShadow.visible = false; }

  /* DECISION, 22 Dec 22:50, reaffirmed by the build owner after two agents spent
     an hour hunting these two meshes as "dead": standingFigures (25 instances) and
     figureBillboards (400) stay invisible for the life of this module. They are not
     broken - released at the last moment before the draw they put 65 billboards in
     frame - but releasing them does not add a crowd, it STACKS A SECOND CROWD on
     the same pavement, because their positions and ours overlap, and the stale one
     still carries its own fog material. Cost of holding them down: an invisible
     InstancedMesh is skipped by the renderer, so there is no draw call, no matrix
     upload and no bounding-sphere test; the only cost is the memory already
     allocated for their geometry and instance buffers, which zeroing the counts
     would not return. Do not "fix" them by making them visible. */
  const extras = [];
  let extrasSearched = 0;
  function grabExtras() {
    for (const n of ['standingFigures', 'figureBillboards']) {
      const o = scene.getObjectByName(n);
      if (o && extras.indexOf(o) < 0) extras.push(o);
    }
  }
  function hideEngineExtras() {
    if (extras.length < 2 && extrasSearched++ % 60 === 0) grabExtras();
    for (let i = 0; i < extras.length; i++) if (extras[i].visible) extras[i].visible = false;
  }
  function hideEnginePlayer() {
    if (playerGroup && playerGroup.visible) playerGroup.visible = false;
    if (playerShadow && playerShadow.visible) playerShadow.visible = false;
    hideEngineExtras();
  }
  /* the last word before the frame is drawn */
  if (playerGroup || playerShadow) {
    const prev = scene.onBeforeRender;
    scene.onBeforeRender = function () { hideEnginePlayer(); if (prev) prev.apply(this, arguments); };
  }

  function stepPlayer(dt) {
    const p = playerSrc || ctx.player || null;
    if (!p || !Number.isFinite(p.x)) { playerShown = false; playerOn = false; return; }
    if (world.auto && world.auto.isOccupied && world.auto.isOccupied()) { playerShown = false; playerOn = false; return; }
    playerShown = true;
    playerOn = true;
    playerX = p.x; playerZ = p.z;
    const sp = Math.abs(p.speed || 0);
    /* how far he actually moved since the last frame: the player's cycle has to be
       driven by ground covered, exactly like the cast's, or the one figure on
       screen all the time is the one on the old clock-driven sine */
    const moved = Math.hypot(p.x - playerFig.x, p.z - playerFig.z);
    playerFig.x = p.x;
    playerFig.z = p.z;
    const g = pavementAt(p.x, p.z);
    playerFig.y = (p.y == null ? (g === null || g === undefined ? 0 : g) : p.y);
    playerFig.heading = (p.heading || 0) + Math.PI;
    playerFig.speed = sp;
    playerFig.t += dt;
    if (sp > 0.12) {
      const run = sp > 3.4;
      playerFig.mode = 'walk';
      playerFig.stride = run ? 0.60 : 0.40;
      playerFig.armSwing = run ? 0.85 : 0.34;
      playerFig.lean = run ? 0.17 : 0.045;
      playerFig.phase += (moved > 1e-4 ? moved : sp * dt) / cycleLenOf(playerFig);
      playerFig.headYawT = 0; playerFig.headPitchT = run ? 0.06 : 0.02;
      playerFig.lookT = 1.5;
    } else {
      playerFig.mode = 'idle';
      playerFig.armSwing = 0.03;
      playerFig.lean = 0;
      playerFig.phase += dt * 0.22;
      playerFig.lookT -= dt;
      if (playerFig.lookT <= 0) chooseLook(playerFig);
    }
    playerFig.headYaw += (playerFig.headYawT - playerFig.headYaw) * Math.min(1, dt * 4);
    playerFig.headPitch += (playerFig.headPitchT - playerFig.headPitch) * Math.min(1, dt * 3);
  }

  /* ---- per-instance data ---- */
  function writeBody(k, f, A) {
    A = A || bA;
    if (!f.legs) solveLegs(f);
    A.aLeg.array[k * 4] = f.legs[0];
    A.aLeg.array[k * 4 + 1] = f.legs[1];
    A.aLeg.array[k * 4 + 2] = f.legs[2];
    A.aLeg.array[k * 4 + 3] = f.legs[3];
    A.aAnim.array[k * 4] = f.phase;
    /* a standing person does not swing their legs 24 degrees: the walk stride
       belongs to walking, everything else gets a 4 degree shift */
    A.aAnim.array[k * 4 + 1] = f.mode === 'walk' ? f.stride : 0.07;
    A.aAnim.array[k * 4 + 2] = f.armSwing;
    A.aAnim.array[k * 4 + 3] = f.lean;
    A.aMisc.array[k * 4] = f.mode === 'walk' ? 0.013 : 0.005;
    A.aMisc.array[k * 4 + 1] = f.girth;
    A.aMisc.array[k * 4 + 2] = f.bits;
    A.aMisc.array[k * 4 + 3] = f.kitTone;
    A.aArm.array[k * 2] = f.armPose[0];
    A.aArm.array[k * 2 + 1] = f.armPose[1];
    A.aCloth.array[k * 3] = f.cloth[0]; A.aCloth.array[k * 3 + 1] = f.cloth[1]; A.aCloth.array[k * 3 + 2] = f.cloth[2];
    A.aAccent.array[k * 3] = f.accent[0]; A.aAccent.array[k * 3 + 1] = f.accent[1]; A.aAccent.array[k * 3 + 2] = f.accent[2];
    A.aTrouser.array[k * 3] = f.trouser[0]; A.aTrouser.array[k * 3 + 1] = f.trouser[1]; A.aTrouser.array[k * 3 + 2] = f.trouser[2];
    A.aSkin.array[k * 3] = f.skin[0]; A.aSkin.array[k * 3 + 1] = f.skin[1]; A.aSkin.array[k * 3 + 2] = f.skin[2];
  }
  function writeHead(k, f, A) {
    A = A || hA;
    A.aMisc.array[k * 2] = f.bits;
    A.aMisc.array[k * 2 + 1] = 0;
    A.aCell.array[k * 2] = f.cell[0];
    A.aCell.array[k * 2 + 1] = f.cell[1];
    A.aSkin.array[k * 3] = f.skin[0]; A.aSkin.array[k * 3 + 1] = f.skin[1]; A.aSkin.array[k * 3 + 2] = f.skin[2];
    A.aHair.array[k * 3] = f.hair[0]; A.aHair.array[k * 3 + 1] = f.hair[1]; A.aHair.array[k * 3 + 2] = f.hair[2];
    A.aAccent.array[k * 3] = f.accent[0]; A.aAccent.array[k * 3 + 1] = f.accent[1]; A.aAccent.array[k * 3 + 2] = f.accent[2];
  }
  function flushStatic() {
    for (const key in bA) bA[key].needsUpdate = true;
    for (const key in hA) hA[key].needsUpdate = true;
    for (const key in mbA) mbA[key].needsUpdate = true;
    for (const key in mhA) mhA[key].needsUpdate = true;
  }

  const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(),
        _s = new THREE.Vector3(), _e = new THREE.Euler(), _Y = new THREE.Vector3(0, 1, 0);

  /* the neck joint rides the body's own lean */
  /* KNOWN MISMATCH, not fixed: headMatrix does not add bobY, bodyMatrix does.
     aBob is 0.013 for walkers and 0.005 otherwise, so on a walker the head and
     anything riding it (the head load is a head bit) stay rigid while the body
     and the arms bob: 1.3 cm peak, 2.6 cm peak to peak of relative motion between
     a hand and the load. Adding bobY here moves every head in the crowd; zeroing
     the bob on the load figure alone makes one figure walk unlike the street.
     Neither has been chosen. Whoever touches this next owns that decision. */
  function headMatrix(f) {
    const s = f.height / 1.70;
    const lz = 0.54 * Math.sin(f.lean), ly = 0.95 + 0.54 * Math.cos(f.lean);
    const hs = s;
    _v.set(f.x + Math.sin(f.heading) * lz * s, f.y + ly * s, f.z + Math.cos(f.heading) * lz * s);
    _e.set(f.headPitch + f.lean, f.heading + f.headYaw, f.headRoll, 'YXZ');
    _q.setFromEuler(_e);
    _s.set(hs, hs, hs);
    return _m.compose(_v, _q, _s);
  }
  function bodyMatrix(f) {
    const s = f.height / 1.70;
    _v.set(f.x, f.y + (f.bobY || 0), f.z);
    _e.set(0, f.heading, f.bodyRoll || 0, 'YXZ');
    _q.setFromEuler(_e);
    _s.set(s, s, s);
    return _m.compose(_v, _q, _s);
  }
  function shadowMatrix(f, k) {
    const s = f.height / 1.70;
    /* the last 8 m before the cutoff shrink the ellipse instead of switching it
       off: at 44 km/h a hard switch put a 15 px dark blob on the pavement two
       seconds ahead of the driver, in one frame. Shrinking reads as distance. */
    const ap = anchorPoint();
    const dap = Math.hypot(f.x - ap.x, f.z - ap.z);
    const fade = clamp((SHADOW_RANGE - dap) / 8, 0, 1);
    const fs2 = s * (0.30 + 0.70 * fade);
    _v.set(f.x, f.y + 0.015, f.z);
    _e.set(-Math.PI / 2, 0, 0, 'XYZ');
    _q.setFromEuler(_e);
    _s.set(0.84 * fs2, 1.02 * fs2, 1);
    shadowMesh.setMatrixAt(k, _m.compose(_v, _q, _s));
  }
  function farMatrix(f, k, px, pz) {
    const s = f.height / 1.70;
    const yaw = Math.atan2(px - f.x, pz - f.z);
    _v.set(f.x, f.y, f.z);
    _e.set(0, yaw, 0, 'YXZ');
    _q.setFromEuler(_e);
    _s.set(0.66 * s, f.height, 1);
    farMesh.setMatrixAt(k, _m.compose(_v, _q, _s));
    farPose.array[k] = (f.phase % 1) * 3 | 0;
    farCloth.array[k * 3] = f.cloth[0]; farCloth.array[k * 3 + 1] = f.cloth[1]; farCloth.array[k * 3 + 2] = f.cloth[2];
    farTrouser.array[k * 3] = f.trouser[0]; farTrouser.array[k * 3 + 1] = f.trouser[1]; farTrouser.array[k * 3 + 2] = f.trouser[2];
  }

  /* three tiers, chosen by distance from the player: the full figure inside
     22 m, the cheap figure to 45 m, a billboard past that. The swap distance
     is set so the two tiers differ by under two pixels on screen.            */
  const LOD_NEAR = 22, LOD_MID = 45;
  const SHADOW_RANGE = 26;      /* metres: past this the figure is smaller than its own shadow */
  const BUBBLE = 2.6;          /* the player's personal space */
  const tierCount = { near: 0, mid: 0, far: 0 };

  /* ---- the auto ----
     The crowd did not know the vehicle existed. This is not a physics sim. A
     person standing in the strip the auto is about to drive through steps
     sideways out of it at no more than a walking pace per frame; a person close
     by when it is stopped turns to look at it. Both respect walls, props and the
     pavement, and a figure already clear is not touched. A figure that steps
     aside walks while it does so - an idle figure sliding sideways with its legs
     still is the bug that was fixed once already tonight. */
  let carPX = null, carPZ = null, carSpeed = 0, carOverride = null;
  function autoPose() {
    if (carOverride) return { x: carOverride.x, z: carOverride.z, h: carOverride.h || 0, speed: carOverride.speed || 0 };
    const c = world.car;
    if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.z)) return null;
    return { x: c.x, z: c.z, h: c.heading || 0, speed: carSpeed };
  }
  function autoPass(dt) {
    /* put anyone who stepped aside back the way they were */
    for (const f of figures) {
      if (!(f.autoT > 0)) continue;
      f.autoT -= dt;
      if (f.autoT <= 0 && f.autoFrom === 'idle') {
        f.mode = 'idle'; f.speed = 0; f.stride = 0.42; f.autoFrom = null;
      }
    }
    const c = autoPose();
    if (!c) return;
    const fx = Math.sin(c.h), fz = Math.cos(c.h), rx = Math.cos(c.h), rz = -Math.sin(c.h);
    const moving = c.speed > 0.55;
    let stepped = 0, looked = 0, inRange = 0, refused = 0;
    for (const f of figures) {
      const dx = f.x - c.x, dz = f.z - c.z;
      const ahead = dx * fx + dz * fz, lat = dx * rx + dz * rz;
      if (ahead < -1.5 || ahead > 10) continue;
      const al = Math.abs(lat);
      if (moving && al < 2.35) {
        inRange++;
        const sgn = lat >= 0 ? 1 : -1;
        const want = Math.min(1.7 * dt, 2.65 - al);
        if (want > 0.0004) {
          /* straight away from the centre line first, then a fan either side of
             it: a footway is 2-3 m wide and a person already near the shopfront
             cannot step any further back, so refusing outright left them standing
             in the auto's path. Same fan the player-bubble code uses, for the same
             reason. */
          let done = false;
          for (const off of [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5, 2.1, -2.1]) {
            const ca = Math.cos(off), sa = Math.sin(off);
            const dx2 = (rx * sgn) * ca - (rz * sgn) * sa;
            const dz2 = (rx * sgn) * sa + (rz * sgn) * ca;
            const nx = f.x + dx2 * want, nz = f.z + dz2 * want;
            const ny = pavementAt(nx, nz);
            if (ny === null || ny === undefined) continue;
            if (solidAt(nx, nz, 0.28) || propBlocked(nx, nz, 0.28)) continue;
            if (f.mode === 'idle') { f.autoFrom = 'idle'; f.mode = 'walk'; f.speed = 1.05; f.stride = 0.32; }
            f.x = nx; f.z = nz; f.y = ny;
            f.headingT = Math.atan2(dx2, dz2);
            f.autoT = 0.9;
            stepped++; done = true; break;
          }
          if (!done) refused++;
        }
      } else if (!moving && ahead > -0.6 && ahead < 5.2 && al < 3.4 && f.mode !== 'walk') {
        f.headingT = Math.atan2(c.x - f.x, c.z - f.z);
        looked++;
      }
    }
    f_autoStats.stepped = stepped; f_autoStats.looked = looked;
    f_autoStats.inRange = inRange; f_autoStats.refused = refused;
  }
  const f_autoStats = { stepped: 0, looked: 0 };

  function draw() {
    const p = anchorPoint();
    const cam = ctx.camera && ctx.camera.position;
    let kn = 0, km = 0, kf = 0, ks = 0;
    const put = (f, cull) => {
      /* nothing is drawn inside the camera's radius. Placement keeps the cast out
         of it at the moment it is placed; this keeps it out of the frame when the
         camera drives up to it, which is the case that matters. */
      if (cull !== false && cam && Math.hypot(f.x - cam.x, f.z - cam.z) < CAM_KEEP) return;
      const d = Math.hypot(f.x - p.x, f.z - p.z);
      if (d <= LOD_NEAR) {
        writeBody(kn, f, bA); writeHead(kn, f, hA);
        bodyMesh.setMatrixAt(kn, bodyMatrix(f));
        headMesh.setMatrixAt(kn, headMatrix(f));
        kn++;
      } else if (d <= LOD_MID) {
        writeBody(km, f, mbA); writeHead(km, f, mhA);
        midBodyMesh.setMatrixAt(km, bodyMatrix(f));
        midHeadMesh.setMatrixAt(km, headMatrix(f));
        km++;
      } else {
        farMatrix(f, kf, p.x, p.z);
        kf++;
      }
      /* a shadow only where its own figure is big enough to be read. Past this
         the body is 20 px tall and the ellipse is 24 px of solid colour, so the
         shadow out-reads the person it belongs to and the pavement looks
         littered with smudges that have nobody above them. */
      if (d <= SHADOW_RANGE) shadowMatrix(f, ks++);
    };
    for (const f of figures) solveLegs(f);
    if (playerShown) solveLegs(playerFig);
    for (const f of figures) put(f);
    if (playerShown) put(playerFig, false);   /* the player is never culled */
    bodyMesh.count = kn; headMesh.count = kn;
    midBodyMesh.count = km; midHeadMesh.count = km;
    farMesh.count = kf;
    shadowMesh.count = ks;
    bodyMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    midBodyMesh.instanceMatrix.needsUpdate = true;
    midHeadMesh.instanceMatrix.needsUpdate = true;
    farMesh.instanceMatrix.needsUpdate = true;
    shadowMesh.instanceMatrix.needsUpdate = true;
    farPose.needsUpdate = true; farCloth.needsUpdate = true; farTrouser.needsUpdate = true;
    flushStatic();
    tierCount.near = kn; tierCount.mid = km; tierCount.far = kf;
  }

  function anchorPoint() {
    const p = playerSrc || ctx.player;
    if (p && Number.isFinite(p.x)) return { x: p.x, z: p.z };
    const c = ctx.camera;
    if (c && c.position) return { x: c.position.x, z: c.position.z };
    if (world.car && Number.isFinite(world.car.x)) return { x: world.car.x, z: world.car.z };
    return { x: 0, z: 0 };
  }

  const triBody = bodyG.tris, triHead = headG.tris, triShadow = 2;
  const triMid = midBodyG.tris + midHeadG.tris, triFar = 2;
  function stats() {
    const n = CROWD + (playerShown ? 1 : 0);
    const tn = tierCount.near, tm = tierCount.mid, tf = tierCount.far;
    let calls = 0;
    if (tn) calls += 2;
    if (tm) calls += 2;
    if (tf) calls += 1;
    if (tn + tm + tf) calls += 1;
    const out = {
      drawCalls: calls,
      triangles: (triBody + triHead) * tn + triMid * tm + (triFar + triShadow) * tf + triShadow * (tn + tm),
      figures: CROWD,
      bodyTris: triBody, headTris: triHead, midTris: triMid,
      near: tn, mid: tm, far: tf
    };
    if (ctx.stats) { ctx.stats.drawCalls = out.drawCalls; ctx.stats.triangles = out.triangles; }
    return out;
  }

  /* ---- mount ---- */
  const a0 = anchorPoint();
  place(a0.x, a0.z);
  for (let i = 0; i < figures.length; i++) { writeBody(i, figures[i]); writeHead(i, figures[i]); }
  writeBody(CROWD, playerFig); writeHead(CROWD, playerFig);
  flushStatic();
  stats();
  draw();

  let clock = 0;
  const handle = {
    count: CROWD,
    /* test hooks, not game surface: freeze the sim and drive the auto from a
       fixed pose so two runs can be compared at the same simulated moment */
    setCarOverride(o) { carOverride = o; carPX = null; carSpeed = 0; },
    autoStats() { return { ...f_autoStats, carSpeed: +carSpeed.toFixed(2) }; },
    __roads() { return { PROM, ROADS }; },
    __streetWeight(x, z) { return streetWeight(x, z); },
    __roadAt(x, z) { return roadAt(x, z); },
    __placeStats() { return PLACE_STATS; },
    __cartSpots(r) { return cartSpots(anchorX, anchorZ, r || 20); },
    __spotTest(x, z) {
      const y = standable(x, z);
      return { standable: y !== null && y !== undefined, y: y == null ? null : +y.toFixed(2),
               corridor: inCorridor(x, z), roadLevel: (y !== null && y !== undefined && y < 0.05) };
    },
    update(dt) {
      const step = Math.min(0.05, dt || 0.016);
      /* the engine re-shows its own player every frame, and its own update may
         run after ours: hide it again at render time, when nothing can undo it */
      hideEnginePlayer();
      syncFog();
      clock += step;
      const a = anchorPoint();
      if (!anchorSet || Math.hypot(a.x - anchorX, a.z - anchorZ) > 12) {
        place(a.x, a.z, true);
        for (let i = 0; i < figures.length; i++) { writeBody(i, figures[i]); writeHead(i, figures[i]); }
        flushStatic();
      }
      for (let i = 0; i < figures.length; i++) stepFigure(figures[i], step);
      /* the auto's own speed, from its own motion: the module is not told it */
      {
        const cr = world.car;
        if (cr && Number.isFinite(cr.x)) {
          if (carPX !== null) {
            const d = Math.hypot(cr.x - carPX, cr.z - carPZ);
            const inst = d / Math.max(step, 1e-3);
            carSpeed = carSpeed * 0.6 + inst * 0.4;
          }
          carPX = cr.x; carPZ = cr.z;
        }
        autoPass(step);
      }
      /* the player's personal space. This used to teleport a figure to exactly
         2.75 m in one frame while leaving it in 'idle', so someone on the phone
         glided sideways with their legs still, and someone who started inside
         the bubble left in a single 1/60 s step. Now a figure inside the bubble
         steps into a walk facing away from the player, and the displacement is
         capped at a walking pace per frame, so nothing leaves in one frame.
         Order matters: this runs after the re-anchor and after stepFigure, and
         because the push is speed-limited it can never undo a kept position in
         one step. */
      const pp = playerSrc || ctx.player;
      if (pp && Number.isFinite(pp.x)) {
        for (let i = 0; i < figures.length; i++) {
          const f = figures[i], dx = f.x - pp.x, dz = f.z - pp.z, d = Math.hypot(dx, dz);
          if (d < BUBBLE) {
            if (!f.yield) {
              f.yield = true;
              f.yieldMode = f.mode; f.yieldSpeed = f.speed;
              f.yieldStride = f.stride; f.yieldArm = f.armSwing;
              f.mode = 'walk'; f.speed = 1.0; f.stride = 0.30; f.armSwing = 0.24;
            }
            const ux = d > 1e-3 ? dx / d : 1, uz = d > 1e-3 ? dz / d : 0;
            const want = Math.max(0, BUBBLE + 0.3 - d);
            const move = Math.min(want, 1.8 * step);
            /* straight back if there is room, otherwise slide round whatever is
               behind him: a figure with a wall at his back used to stop dead and
               the player walked through him */
            let stepped = false;
            for (const a of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.0, -2.0, 2.4, -2.4, Math.PI]) {
              const ca = Math.cos(a), sa = Math.sin(a);
              const sx = ux * ca - uz * sa, sz = ux * sa + uz * ca;
              const nx = f.x + sx * move, nz = f.z + sz * move;
              const ny = pavementAt(nx, nz);
              if (ny === null || ny === undefined) continue;
              if (solidAt(nx, nz, 0.3) || propBlocked(nx, nz, 0.3)) continue;
              f.x = nx; f.z = nz; f.y = ny;
              f.headingT = Math.atan2(sx, sz);
              /* the step aside has to advance the walk cycle too, or the feet
                 skate while the body is being eased out of the bubble */
              const el = 0.85 * (f.height / 1.70);
              f.phase += move / (2 * 2 * el * Math.sin(Math.max(0.10, f.stride)));
              stepped = true; break;
            }
            if (!stepped) f.headingT = Math.atan2(ux, uz);
            /* cornered against a wall with the player inside 2.2 m: a shove is
               better than standing inside him, but it is capped so it still takes
               a few frames rather than leaving in one */
            if (d < 1.9) {
              const k = Math.min((BUBBLE + 0.15) / Math.max(d, 1e-3), 1 + 0.25 / Math.max(d, 1e-3));
              f.x = pp.x + dx * k; f.z = pp.z + dz * k;
              const fy = pavementAt(f.x, f.z);
              if (fy !== null && fy !== undefined) f.y = fy;
            }
          } else if (f.yield) {
            if (d > BUBBLE + 0.45) {
              f.yield = false;
              f.mode = f.yieldMode || 'idle';
              f.speed = f.yieldSpeed || 0;
              f.stride = f.yieldStride || 0.42;
              f.armSwing = f.yieldArm == null ? 0.38 : f.yieldArm;
              f.baseYaw = f.heading;
            }
          }
        }
      }
      stepPlayer(step);
      updateSway(clock);
      draw();
      stats();
    },
    /* debug hook: the meshes this module adds, so a test can isolate one */
    __meshes: { bodyMesh, headMesh, midBodyMesh, midHeadMesh, farMesh, shadowMesh },
    setPlayer(p) {
      playerSrc = p;
      /* the player walks; if he walks into a figure, move that figure aside
         rather than letting two bodies share one silhouette */
      if (!p || !Number.isFinite(p.x)) return;
      for (let i = 0; i < figures.length; i++) {
        const f = figures[i];
        const dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz);
        if (d < BUBBLE) {
          /* a teleport of the player cannot be eased inside a single call, so this
             only starts the yield and nudges a little; update() carries it on */
          if (!f.yield) {
            f.yield = true;
            f.yieldMode = f.mode; f.yieldSpeed = f.speed;
            f.yieldStride = f.stride; f.yieldArm = f.armSwing;
            f.mode = 'walk'; f.speed = 1.0; f.stride = 0.30; f.armSwing = 0.24;
          }
          const ux = d > 1e-3 ? dx / d : 1, uz = d > 1e-3 ? dz / d : 0;
          f.headingT = Math.atan2(ux, uz);
          const move = Math.min(Math.max(0, BUBBLE + 0.3 - d), 0.12);
          if (move > 0) { f.x = Math.max(-40, Math.min(40, f.x + ux * move)); f.z += uz * move; }
          writeBody(i, f); writeHead(i, f);
        }
      }
      flushStatic(); draw();
    },
    /* test hook: park figure i at a world position (used to photograph the LOD
       boundary from a fixed camera) */
    probe(i, x, y, z, heading) {
      const f = figures[i];
      if (!f) return false;
      f.x = x; f.y = y; f.z = z; f.heading = heading; f.headingT = heading; f.mode = 'walk';
      draw(); return true;
    },
    atlasURL() { return atlas.canvas.toDataURL('image/png'); },
    setCount(n) { CROWD = Math.max(1, Math.min(CAP, n | 0)); place(anchorX, anchorZ); for (let i = 0; i < figures.length; i++) { writeBody(i, figures[i]); writeHead(i, figures[i]); } flushStatic(); draw(); stats(); },
    debug() {
      lastPlaced = figures.length;
      return {
        pts: lastPts, placed: lastPlaced, clusters: lastClusters, anchor: [+anchorX.toFixed(1), +anchorZ.toFixed(1)],
        count: figures.length,
        playerShown,
        figures: figures.map((f) => ({
          id: f.id, cell: f.cell, bits: f.bits, girth: +f.girth.toFixed(2),
          x: +f.x.toFixed(2), z: +f.z.toFixed(2), y: +f.y.toFixed(2), mode: f.mode, role: f.role, src: f.src || '',
          heading: +f.heading.toFixed(2), headYaw: +f.headYaw.toFixed(2), height: +f.height.toFixed(2),
          legs: f.legs ? f.legs.map((v) => +v.toFixed(3)) : null,
          phase: +f.phase.toFixed(4), stride: +f.stride.toFixed(3), speed: +f.speed.toFixed(2)
        })),
        player: playerShown ? { x: playerFig.x, z: playerFig.z, heading: playerFig.heading, mode: playerFig.mode,
          phase: +playerFig.phase.toFixed(4), stride: +playerFig.stride.toFixed(3), height: +playerFig.height.toFixed(2),
          legs: playerFig.legs ? playerFig.legs.map((v) => +v.toFixed(3)) : null } : null,
        props: propCount,
        inProps: figures.filter((f) => propBlocked(f.x, f.z, 0.25)).length,
        spread: (() => {
          const p = anchorPoint();
          const ds = figures.map((f) => Math.hypot(f.x - p.x, f.z - p.z)).sort((a, b) => a - b);
          if (!ds.length) return null;
          return { near10: ds.filter((d) => d <= 10).length, med: +ds[ds.length >> 1].toFixed(1), max: +ds[ds.length - 1].toFixed(1) };
        })(),
        propBlocked(x, z, r) { return propBlocked(x, z, r === undefined ? 0.4 : r); },
        stats: stats()
      };
    },
    dispose() {
      scene.remove(bodyMesh); scene.remove(headMesh); scene.remove(shadowMesh);
      scene.remove(midBodyMesh); scene.remove(midHeadMesh); scene.remove(farMesh);
      midBodyGeo.dispose(); midHeadGeo.dispose(); farGeo.dispose(); farMat.dispose();
      farAtlas.tex.dispose(); farAtlas.mask.dispose();
      bodyGeo.dispose(); headGeo.dispose(); shGeo.dispose();
      bodyMat.dispose(); headMat.dispose(); shMat.dispose();
      atlas.tex.dispose(); shTex.dispose();
      if (playerGroup) playerGroup.visible = groupWasVisible;
      if (playerShadow) playerShadow.visible = shadowWasVisible;
      figures.length = 0;
    }
  };
  return handle;
}
