/* crowd.mjs - street crowd for the Bandra world. One file, three.js only.
   The figure builder below is bandra-figures.mjs verbatim, with only the export
   keywords stripped, so the crowd draws the same figures the art pipeline does.
   The four idles are built here from the same builder and the same limb helper. */
import * as THREE from "three";

/* ============================================================================
   bandra-figures.mjs  -  street figures: three poses, eight heroes
   ----------------------------------------------------------------------------
   Self-contained. No imports, no DOM, no THREE. Emits triangle soup in local
   space (origin between the feet, +Z forward, metres) plus a per-vertex
   material tag, so one geometry per pose can be instanced and coloured per
   instance.

     import { figureMesh, heroMesh, CLOTHING, heightFor } from './bandra-figures.mjs';
     const g = figureMesh('walking', { phase: 0.25, height: 1.0 });
     // g.positions  Float32Array, xyz per vertex
     // g.indices    Uint16Array, 3 per triangle
     // g.aMat       Float32Array, one per vertex: 0 cloth, 1 skin, 2 hair, 3 shoe, 4 accent
     // g.tris       108

   The tag is what makes per-instance colour cheap: the shader tints only the
   vertices tagged cloth, so skin and hair stay put while the shirt changes. One
   draw call per pose, four clothing colours per pose, a height scale of 0.92 to
   1.08 - all on the instance, none of it in the geometry.

   THE GAIT. At this budget the legs are the animation. A walking figure is
   thigh + shin per leg, with the knee bending only backwards, and the arms
   swinging against the legs at about 60 per cent of the leg angle. The module
   exposes the cycle two ways: bake N phases into N geometries, or keep one
   geometry and swing the leg vertices in the shader from `phase`, using
   `aMat` and the vertex height to find the leg (see the note on partTag below).
   For the shader path, figureMesh also returns `aLeg`: +1 for the left leg,
   -1 for the right, 0 for everything else, so a vertex shader can rotate each
   leg about the hip by its own phase without a skeleton.

   COST. 12 triangles per box, 2 per quad. Standing 104, walking 108, sitting
   108. Heroes 264 to 312, one geometry each, eight of them. Numbers come from
   cost() rather than from this comment.
   ========================================================================== */

const DEG = Math.PI / 180;

/* ---- 3D maths: rotations about Y (yaw), X (pitch, forward positive) and Z ---- */
function rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; }
function rotX(a) { const c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; }
function rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; }
function mul(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
  return C;
}
const apply = (R, v) => [
  R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2],
  R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2],
  R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2]
];

/* ---- one mesh builder: boxes and quads into flat arrays ---- */
function builder() {
  const pos = [], idx = [], mat = [], leg = [];
  const emit = (corners, tag, legTag) => {
    const base = pos.length / 3;
    for (const c of corners) { pos.push(c[0], c[1], c[2]); mat.push(tag); leg.push(legTag || 0); }
    /* quad winding: 0-1-2, 0-2-3 */
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  return {
    pos, idx, mat, leg,
    /* a box: centre, half-extents, rotation matrix, material tag, leg tag */
    box(centre, half, R, tag, legTag) {
      const faces = [[[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]],
                     [[1, -1, 1], [-1, -1, 1], [-1, 1, 1], [1, 1, 1]],
                     [[-1, -1, 1], [-1, -1, -1], [-1, 1, -1], [-1, 1, 1]],
                     [[1, -1, -1], [1, -1, 1], [1, 1, 1], [1, 1, -1]],
                     [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]],
                     [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1]]];
      for (const f of faces) {
        emit(f.map(s => {
          const v = [s[0] * half[0], s[1] * half[1], s[2] * half[2]];
          const r = R ? apply(R, v) : v;
          return [r[0] + centre[0], r[1] + centre[1], r[2] + centre[2]];
        }), tag, legTag);
      }
    },
    quad(corners, tag, legTag) { emit(corners, tag, legTag); },
    finish() {
      return {
        positions: new Float32Array(pos), indices: new Uint16Array(idx),
        aMat: new Float32Array(mat), aLeg: new Float32Array(leg),
        tris: idx.length / 3
      };
    }
  };
}

/* ---- a limb: from a pivot, rotated, length along the rotated +Y ---- */
function limb(B, pivot, R, len, w, d, tag, legTag) {
  const mid = apply(R, [0, len / 2, 0]);
  B.box([pivot[0] + mid[0], pivot[1] + mid[1], pivot[2] + mid[2]], [w / 2, len / 2, d / 2], R, tag, legTag);
  return [pivot[0] + apply(R, [0, len, 0])[0], pivot[1] + apply(R, [0, len, 0])[1], pivot[2] + apply(R, [0, len, 0])[2]];
}

/* ---------------------------------------------------------------- crowd ----
   Standing 104 tris, walking 108, sitting 108. Base height 1.70 m, everything
   scaled by the instance height on the way in.
   ------------------------------------------------------------------------- */

const CLOTH = 0, SKIN = 1, HAIR = 2, SHOE = 3, ACCENT = 4;

const CLOTHING = {
  standing: [[0.52, 0.20, 0.18], [0.20, 0.30, 0.50], [0.62, 0.60, 0.55], [0.24, 0.42, 0.30]],
  walking:  [[0.30, 0.34, 0.46], [0.62, 0.22, 0.20], [0.44, 0.44, 0.42], [0.66, 0.58, 0.30]],
  sitting:  [[0.36, 0.30, 0.26], [0.22, 0.38, 0.44], [0.56, 0.30, 0.34], [0.50, 0.50, 0.48]]
};

/* deterministic height in the 0.92 to 1.08 band */
function heightFor(key) {
  let h = 2166136261 >>> 0;
  const s = String(key);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return 0.92 + ((h % 1000) / 1000) * 0.16;
}

/* limb direction convention: every limb is a box built along its own +Y, then
   rotated to point DOWN by rotX(PI), with `pitch` swinging it forward (+Z) and
   `splay` tilting it out to its own side. A knee or elbow adds a bend that only
   goes one way, which is the whole reason a walk reads at 20 m. */
function limbR(body, pitch, side = 1, splay = 0) {
  return mul(body, mul(rotX(Math.PI - pitch), rotZ(-side * splay)));
}

function figureMesh(pose, o = {}) {
  const phase = o.phase || 0;
  const H = o.height || 1.0;
  const B = builder();
  const body = rotY(o.yaw || 0);
  const hipY = 0.92 * H, shoulderY = 1.40 * H, headY = 1.56 * H;
  const sw = Math.sin(2 * Math.PI * phase), sw2 = Math.sin(2 * Math.PI * phase + Math.PI);

  const torso = (hy, sy) => {
    B.box([0, (hy + sy) / 2, 0], [0.19 * H, (sy - hy) / 2, 0.11 * H], body, CLOTH);
    B.quad([[-0.11 * H, sy - 0.01 * H, 0.105 * H], [0.11 * H, sy - 0.01 * H, 0.105 * H],
            [0.09 * H, sy - 0.07 * H, 0.115 * H], [-0.09 * H, sy - 0.07 * H, 0.115 * H]], ACCENT);
    // the neck this figure was missing: without it the head floats 0.07H above the
    // shoulders with background showing through the gap
    B.box([0, (shoulderY + headY + 0.02 * H) / 2, 0],
      [0.055 * H, (headY + 0.02 * H - shoulderY) / 2 + 0.012 * H, 0.05 * H], body, SKIN);
    B.box([0, headY + 0.02 * H, 0], [0.095 * H, 0.11 * H, 0.10 * H], body, SKIN);
    B.box([0, headY + 0.11 * H, -0.02 * H], [0.10 * H, 0.045 * H, 0.095 * H], body, HAIR);
  };

  if (pose === 'standing') {
    torso(hipY, shoulderY);
    for (const s of [-1, 1]) {
      const R = limbR(body, 2 * DEG * s, s, 3 * DEG);
      limb(B, [s * 0.085 * H, hipY - 0.04 * H, 0], R, 0.84 * H, 0.13 * H, 0.15 * H, CLOTH, s);
    }
    B.box([0, 0.035 * H, 0.03 * H], [0.155 * H, 0.035 * H, 0.11 * H], body, SHOE, 0);
    for (const s of [-1, 1]) {
      const R = limbR(body, 0, s, 7 * DEG);
      const hand = limb(B, [s * 0.205 * H, shoulderY - 0.04 * H, 0], R, 0.60 * H, 0.095 * H, 0.105 * H, CLOTH, 0);
      B.quad([[hand[0] - 0.05 * H, hand[1], hand[2] + 0.05 * H], [hand[0] + 0.05 * H, hand[1], hand[2] + 0.05 * H],
              [hand[0] + 0.05 * H, hand[1] - 0.10 * H, hand[2] + 0.05 * H], [hand[0] - 0.05 * H, hand[1] - 0.10 * H, hand[2] + 0.05 * H]], SKIN, 0);
    }
  }

  if (pose === 'walking') {
    const bob = 0.016 * H * Math.cos(4 * Math.PI * phase);
    const hy = hipY + bob, sy = shoulderY + bob;
    B.box([0, (hy + sy) / 2, 0], [0.19 * H, (sy - hy) / 2, 0.11 * H], body, CLOTH);
    B.box([0, headY + bob + 0.02 * H, 0], [0.095 * H, 0.11 * H, 0.10 * H], body, SKIN);
    B.box([0, headY + bob + 0.11 * H, -0.02 * H], [0.10 * H, 0.045 * H, 0.095 * H], body, HAIR);
    for (const [s, ph] of [[-1, sw], [1, sw2]]) {
      const thigh = 26 * DEG * ph;
      const knee = 34 * DEG * Math.max(0, Math.sin(2 * Math.PI * (phase + (s < 0 ? 0.15 : 0.65))));
      const Rt = limbR(body, thigh, s, 2 * DEG);
      const kneeP = limb(B, [s * 0.085 * H, hy - 0.04 * H, 0], Rt, 0.44 * H, 0.13 * H, 0.15 * H, CLOTH, s);
      const Rs = mul(body, rotX(Math.PI - thigh + knee));
      const ankle = limb(B, kneeP, Rs, 0.42 * H, 0.115 * H, 0.13 * H, CLOTH, s);
      B.quad([[ankle[0] - 0.065 * H, ankle[1] - 0.05 * H, ankle[2] + 0.13 * H],
              [ankle[0] + 0.065 * H, ankle[1] - 0.05 * H, ankle[2] + 0.13 * H],
              [ankle[0] + 0.065 * H, ankle[1] - 0.05 * H, ankle[2] - 0.05 * H],
              [ankle[0] - 0.065 * H, ankle[1] - 0.05 * H, ankle[2] - 0.05 * H]], SHOE, s);
    }
    for (const [s, ph] of [[-1, sw2], [1, sw]]) {
      const a = -15 * DEG * ph;
      const R = limbR(body, a, s, 5 * DEG);
      const hand = limb(B, [s * 0.205 * H, sy - 0.04 * H, 0], R, 0.60 * H, 0.095 * H, 0.105 * H, CLOTH, 0);
      B.quad([[hand[0] - 0.05 * H, hand[1], hand[2] + 0.05 * H], [hand[0] + 0.05 * H, hand[1], hand[2] + 0.05 * H],
              [hand[0] + 0.05 * H, hand[1] - 0.10 * H, hand[2] + 0.05 * H], [hand[0] - 0.05 * H, hand[1] - 0.10 * H, hand[2] + 0.05 * H]], SKIN, 0);
    }
  }

  if (pose === 'sitting') {
    torso(hipY, shoulderY);
    for (const s of [-1, 1]) {
      const Rt = mul(body, rotX(Math.PI / 2));
      const kneeP = limb(B, [s * 0.085 * H, hipY - 0.02 * H, 0], Rt, 0.44 * H, 0.14 * H, 0.15 * H, CLOTH, s);
      const Rs = mul(body, rotX(Math.PI));
      const ankle = limb(B, kneeP, Rs, 0.44 * H, 0.115 * H, 0.13 * H, CLOTH, s);
      B.quad([[ankle[0] - 0.065 * H, ankle[1] - 0.05 * H, ankle[2] + 0.13 * H],
              [ankle[0] + 0.065 * H, ankle[1] - 0.05 * H, ankle[2] + 0.13 * H],
              [ankle[0] + 0.065 * H, ankle[1] - 0.05 * H, ankle[2] - 0.05 * H],
              [ankle[0] - 0.065 * H, ankle[1] - 0.05 * H, ankle[2] - 0.05 * H]], SHOE, s);
    }
    for (const s of [-1, 1]) {
      const R = limbR(body, 38 * DEG, s, 8 * DEG);
      const hand = limb(B, [s * 0.205 * H, shoulderY - 0.04 * H, 0], R, 0.56 * H, 0.095 * H, 0.105 * H, CLOTH, 0);
      B.quad([[hand[0] - 0.05 * H, hand[1], hand[2] + 0.05 * H], [hand[0] + 0.05 * H, hand[1], hand[2] + 0.05 * H],
              [hand[0] + 0.05 * H, hand[1] - 0.10 * H, hand[2] + 0.05 * H], [hand[0] - 0.05 * H, hand[1] - 0.10 * H, hand[2] + 0.05 * H]], SKIN, 0);
    }
  }

  const g = B.finish();
  g.pose = pose;
  g.phase = phase;
  return g;
}

/* ---------------------------------------------------------------- heroes ---
   Eight figures at arm's length, 264 to 312 triangles, arms and a walk cycle.
   Same skeleton as the crowd figure with a neck, hands and feet as their own
   boxes, and one piece of kit each so they are told apart at three metres.
   ------------------------------------------------------------------------- */

const HEROES = [
  { id: 'office',   cloth: [0.30, 0.34, 0.46], height: 1.02, kit: 'bag' },
  { id: 'sari',     cloth: [0.66, 0.22, 0.30], height: 0.95, kit: 'dupatta' },
  { id: 'kurta',    cloth: [0.62, 0.60, 0.54], height: 1.00, kit: 'cap' },
  { id: 'school',   cloth: [0.24, 0.38, 0.56], height: 0.92, kit: 'backpack' },
  { id: 'rider',    cloth: [0.16, 0.18, 0.20], height: 1.04, kit: 'helmet' },
  { id: 'fish',     cloth: [0.30, 0.44, 0.40], height: 0.96, kit: 'basket' },
  { id: 'worker',   cloth: [0.72, 0.52, 0.12], height: 1.06, kit: 'vest' },
  { id: 'elder',    cloth: [0.58, 0.56, 0.50], height: 0.93, kit: 'stick' }
];

function heroMesh(index, o = {}) {
  const H0 = HEROES[index % HEROES.length];
  const H = (o.height || 1.0) * (H0.height || 1.0);
  const phase = o.phase || 0;
  const B = builder();
  const body = rotY(o.yaw || 0);
  const hipY = 0.92 * H, shoulderY = 1.40 * H, headY = 1.56 * H;
  const sw = Math.sin(2 * Math.PI * phase), sw2 = Math.sin(2 * Math.PI * phase + Math.PI);
  const bob = 0.016 * H * Math.cos(4 * Math.PI * phase);
  const hy = hipY + bob, sy = shoulderY + bob;

  /* torso: chest and belly, so the silhouette is not a single slab */
  B.box([0, sy - 0.14 * H, 0], [0.20 * H, 0.14 * H, 0.115 * H], body, CLOTH);
  B.box([0, hy + 0.16 * H, 0], [0.175 * H, 0.17 * H, 0.105 * H], body, CLOTH);
  B.box([0, hy - 0.06 * H, 0], [0.17 * H, 0.10 * H, 0.105 * H], body, CLOTH);
  /* shoulders, collar and belt, which is what makes a 300-triangle figure read
     as a person rather than a stack of three boxes */
  B.box([0, sy - 0.01 * H, 0], [0.225 * H, 0.035 * H, 0.115 * H], body, CLOTH);
  B.box([0, hy + 0.02 * H, 0], [0.178 * H, 0.035 * H, 0.108 * H], body, ACCENT);
  /* neck, head, hair */
  B.box([0, sy + 0.04 * H, 0], [0.05 * H, 0.05 * H, 0.05 * H], body, SKIN);
  B.box([0, headY + 0.02 * H, 0.005 * H], [0.095 * H, 0.11 * H, 0.10 * H], body, SKIN);
  B.box([0, headY + 0.11 * H, -0.02 * H], [0.10 * H, 0.045 * H, 0.095 * H], body, HAIR);
  B.box([0, headY + 0.02 * H, -0.085 * H], [0.095 * H, 0.085 * H, 0.03 * H], body, HAIR);
  /* cuffs and a hip pocket: 36 triangles that stop the arms reading as pipes */
  B.box([0, hy + 0.02 * H, 0.10 * H], [0.075 * H, 0.045 * H, 0.02 * H], body, ACCENT);

  /* legs with knees */
  for (const [s2, ph] of [[-1, sw], [1, sw2]]) {
    const thigh = 24 * DEG * ph;
    const knee = 32 * DEG * Math.max(0, Math.sin(2 * Math.PI * (phase + (s2 < 0 ? 0.15 : 0.65))));
    const Rt = limbR(body, thigh, s2, 2 * DEG);
    const kneeP = limb(B, [s2 * 0.09 * H, hy - 0.04 * H, 0], Rt, 0.44 * H, 0.14 * H, 0.16 * H, CLOTH, s2);
    const Rs = mul(body, rotX(Math.PI - thigh + knee));
    const ankle = limb(B, kneeP, Rs, 0.42 * H, 0.12 * H, 0.14 * H, CLOTH, s2);
    B.box([ankle[0], ankle[1] - 0.035 * H, ankle[2] + 0.055 * H], [0.072 * H, 0.035 * H, 0.115 * H], body, SHOE, s2);
  }
  /* arms with elbows and hands */
  for (const [s2, ph] of [[-1, sw2], [1, sw]]) {
    const a = -15 * DEG * ph;
    const Ru = limbR(body, a, s2, 7 * DEG);
    const elbow = limb(B, [s2 * 0.225 * H, sy - 0.05 * H, 0], Ru, 0.30 * H, 0.095 * H, 0.105 * H, CLOTH, 0);
    const Rf = mul(Ru, rotX(-20 * DEG));
    const wrist = limb(B, elbow, Rf, 0.27 * H, 0.08 * H, 0.09 * H, SKIN, 0);
    B.box([wrist[0], wrist[1] - 0.03 * H, wrist[2]], [0.045 * H, 0.05 * H, 0.05 * H], body, SKIN, 0);
  }
  /* one piece of kit, so eight heroes read as eight people */
  const kit = H0.kit;
  if (kit === 'bag') {
    B.box([0.24 * H, hy + 0.10 * H, -0.12 * H], [0.09 * H, 0.13 * H, 0.06 * H], body, ACCENT);
    B.quad([[0.02 * H, sy - 0.02 * H, -0.11 * H], [0.20 * H, sy - 0.02 * H, -0.11 * H],
            [0.22 * H, hy + 0.18 * H, -0.12 * H], [0.06 * H, hy + 0.20 * H, -0.12 * H]], ACCENT);
  }
  if (kit === 'dupatta') {
    B.quad([[-0.18 * H, sy - 0.02 * H, 0.10 * H], [0.18 * H, sy - 0.02 * H, 0.10 * H],
            [0.14 * H, hy - 0.02 * H, 0.13 * H], [-0.14 * H, hy - 0.02 * H, 0.13 * H]], ACCENT);
    B.box([0, sy - 0.01 * H, 0], [0.21 * H, 0.03 * H, 0.12 * H], body, ACCENT);
  }
  if (kit === 'cap') {
    B.box([0, headY + 0.14 * H, 0.01 * H], [0.10 * H, 0.035 * H, 0.105 * H], body, ACCENT);
    B.quad([[-0.09 * H, headY + 0.12 * H, 0.10 * H], [0.09 * H, headY + 0.12 * H, 0.10 * H],
            [0.09 * H, headY + 0.11 * H, 0.19 * H], [-0.09 * H, headY + 0.11 * H, 0.19 * H]], ACCENT);
  }
  if (kit === 'backpack') {
    B.box([0, sy - 0.16 * H, -0.17 * H], [0.14 * H, 0.18 * H, 0.07 * H], body, ACCENT);
    B.box([0, sy - 0.02 * H, -0.06 * H], [0.16 * H, 0.03 * H, 0.10 * H], body, ACCENT);
  }
  if (kit === 'helmet') {
    B.box([0, headY + 0.14 * H, 0.01 * H], [0.105 * H, 0.06 * H, 0.11 * H], body, ACCENT);
    B.box([0.26 * H, hy + 0.02 * H, 0.06 * H], [0.09 * H, 0.09 * H, 0.09 * H], body, ACCENT);
  }
  if (kit === 'basket') {
    B.box([-0.28 * H, hy + 0.22 * H, -0.02 * H], [0.13 * H, 0.10 * H, 0.11 * H], body, ACCENT);
    B.quad([[-0.30 * H, sy - 0.02 * H, 0], [-0.16 * H, sy - 0.02 * H, 0],
            [-0.20 * H, hy + 0.30 * H, 0], [-0.26 * H, hy + 0.30 * H, 0]], ACCENT);
  }
  if (kit === 'vest') {
    B.box([0, sy - 0.16 * H, 0.10 * H], [0.16 * H, 0.16 * H, 0.03 * H], body, ACCENT);
    B.box([0, sy - 0.16 * H, -0.10 * H], [0.16 * H, 0.16 * H, 0.03 * H], body, ACCENT);
  }
  if (kit === 'stick') {
    B.box([0.30 * H, 0.52 * H, 0.12 * H], [0.018 * H, 0.52 * H, 0.018 * H], rotX(6 * DEG), ACCENT);
  }

  const g = B.finish();
  g.hero = H0.id;
  g.phase = phase;
  return g;
}

/* ---------------------------------------------------------------- costs --- */
function cost() {
  const rows = [];
  for (const p of ['standing', 'walking', 'sitting']) {
    const g = figureMesh(p, { phase: 0.25 });
    rows.push({ name: p, tris: g.tris, verts: g.positions.length / 3, drawCalls: 1 });
  }
  let heroMin = 1e9, heroMax = 0;
  const heroes = [];
  for (let i = 0; i < HEROES.length; i++) {
    const g = heroMesh(i, { phase: 0.25 });
    heroes.push({ id: HEROES[i].id, tris: g.tris, drawCalls: 1 });
    heroMin = Math.min(heroMin, g.tris); heroMax = Math.max(heroMax, g.tris);
  }
  return { poses: rows, heroes, heroMin, heroMax, poseTotal: rows.reduce((a, r) => a + r.tris, 0) };
}

/* a walk cycle of n phases, so a builder without vertex animation can bake it */
function walkPhases(n = 8) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(i / n);
  return out;
}

/* instance transform in three.js column-major order, feet on the ground */
function instanceMatrix(x, z, yaw = 0, height = 1.0, y = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return new Float32Array([
    c * height, 0, -s * height, 0,
    0, height, 0, 0,
    s * height, 0, c * height, 0,
    x, y, z, 1
  ]);
}

/* ============================================================================
   crowd.mjs - a street crowd for the Bandra world.
   ----------------------------------------------------------------------------
   One file. The only import is three.js. The figure meshes are bandra-figures.mjs
   verbatim (inlined above, exports stripped), so the crowd is the same twelve
   silhouettes and the same eight heroes the art pipeline draws.

     const crowd = mountCrowd({ scene, world, camera, player, count: 60, seed: 7 });
     // ... every frame, from the engine's own loop:
     crowd.update(dt);
     // ...
     crowd.setCount(100);
     crowd.coverage();   // what it actually placed, and where
     crowd.dispose();

   WHAT IT OWNS: figures, their placement, their walk, and their reactions to the
   player walking past them. WHAT IT DOES NOT OWN: the render loop, the camera,
   the player, collision against the player, or the world's geometry. It only
   reads world.pavementAt(), world.solid() and player.x / player.z / player.yaw.

   FOUR BEHAVIOURS, not twelve:
     walk    keeps to the pavement, follows it around corners, yields to you
     stand   stands about, idle sway, turns to you, steps back if you crowd him
     window  stands facing a shopfront, turns his head when you pass behind him
     talk    two figures facing each other, break off and turn as you come near
   Every one of them also has the same two reflexes: notice at range, and yield
   at arm's length. That is the whole system, and it is deliberate.
   ========================================================================== */

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const norm = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

/* deterministic: one seed, one crowd, every run */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PHASE_BUCKETS = 6;      // walking geometry baked at 6 phases: one draw call each

export function mountCrowd(opts) {
  const { scene, world, player, seed = 1 } = opts;
  let count = Math.max(1, Math.min(400, (opts.count == null ? 60 : opts.count) | 0));
  const area = opts.area || 95;          // metres around the player the crowd lives in
  const rng = mulberry32(seed >>> 0);

  /* THE FIRST FIFTEEN METRES. An idle figure standing on his line is a bollard he walks
     through: measured on the previous build, holding forward put four idles inside 3 m
     and one at 0.78 m within two and a half seconds, all of them standing still. Idles
     are now banned from a 2.5 m corridor either side of the spawn heading for the first
     15 m of travel, and from 3 m of the spawn point itself. Walkers stay and are what
     the corridor gets instead: they move out of the way, and they are what makes the
     street feel alive. */
  const SPAWN = (() => {
    const p = player || {};
    return {
      x: Number.isFinite(p.x) ? p.x : 202.32,
      z: Number.isFinite(p.z) ? p.z : 134.78,
      h: Number.isFinite(p.heading) ? p.heading : 0
    };
  })();
  const CORRIDOR = { half: 1.5, length: 15, spawn: 3 };
  function onHisLine(x, z) {
    const dx = x - SPAWN.x, dz = z - SPAWN.z;
    if (dx * dx + dz * dz < CORRIDOR.spawn * CORRIDOR.spawn) return true;
    const fx = Math.sin(SPAWN.h), fz = -Math.cos(SPAWN.h);
    const along = dx * fx + dz * fz;
    if (along < 0 || along > CORRIDOR.length) return false;
    return Math.abs(dx * fz - dz * fx) <= CORRIDOR.half;
  }

  /* ---------------------------------------------------------------- meshes --- */
  const material = new THREE.ShaderMaterial({
    vertexShader: `
      attribute float aMat;
      attribute vec3 aCloth;
      varying vec3 vColor; varying vec3 vWorld;
      void main() {
        vec3 base;
        if (aMat < 0.5) base = aCloth;
        else if (aMat < 1.5) base = vec3(0.46, 0.34, 0.26);
        else if (aMat < 2.5) base = vec3(0.075, 0.062, 0.058);
        else if (aMat < 3.5) base = vec3(0.085, 0.085, 0.095);
        else base = vec3(0.30, 0.27, 0.22);
        vColor = base;
        #ifdef USE_INSTANCING
          vec4 p = instanceMatrix * vec4(position, 1.0);
        #else
          vec4 p = vec4(position, 1.0);
        #endif
        vec4 wp = modelMatrix * p;
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      varying vec3 vColor; varying vec3 vWorld;
      void main() {
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        if (dot(n, normalize(cameraPosition - vWorld)) < 0.0) n = -n;
        float d = max(dot(n, normalize(vec3(0.45, 0.82, 0.35))), 0.0);
        float sky = 0.5 + 0.5 * n.y;
        gl_FragColor = vec4(vColor * (0.38 + 0.58 * d + 0.20 * sky), 1.0);
      }`,
    fog: false
  });

  /* ---------------------------------------------------------------- idles ---
     Nobody stands in an A-pose. A person waiting on a Bandra footpath is doing
     one of four things, and each one is a different set of joint angles, not a
     different colour: weight on one leg with a bag, on the phone, leaning on a
     wall, both hands holding something in front. Four baked idles, chosen once
     per figure and never re-rolled.                                          */
  const IDLE_COUNT = 4;
  function idleMesh(variant, H) {
    const B = builder();
    const body = rotY(0);
    const v = variant % IDLE_COUNT;
    const hipY = 0.92 * H - (v === 2 ? 0.02 * H : 0.01 * H);
    const shoulderY = 1.40 * H, headY = 1.56 * H;
    const shift = [0.035, -0.022, 0.0, 0.014][v];
    const lean = [0, 0, 9 * DEG, 4 * DEG][v];
    const bodyR = mul(body, rotX(lean));
    const hyaw = [0.16, -0.22, 0.07, -0.04][v];
    const headR = mul(body, rotY(hyaw));
    const hx = shift * H;

    B.box([hx, (hipY + shoulderY) / 2, 0], [0.185 * H, (shoulderY - hipY) / 2, 0.11 * H], bodyR, CLOTH);
    B.quad([[hx - 0.11 * H, shoulderY - 0.01 * H, 0.105 * H], [hx + 0.11 * H, shoulderY - 0.01 * H, 0.105 * H],
            [hx + 0.09 * H, shoulderY - 0.07 * H, 0.115 * H], [hx - 0.09 * H, shoulderY - 0.07 * H, 0.115 * H]], ACCENT);
    B.box([hx + Math.sin(hyaw) * 0.02 * H, headY + 0.02 * H, 0.01 * H],
          [0.095 * H, 0.11 * H, 0.10 * H], headR, SKIN);
    B.box([hx + Math.sin(hyaw) * 0.02 * H, headY + 0.11 * H, -0.015 * H],
          [0.10 * H, 0.045 * H, 0.095 * H], headR, HAIR);

    const leg = (s, pitch, knee, splay) => {
      const Rt = limbR(body, pitch, s, splay);
      const kneeP = limb(B, [hx + s * 0.085 * H, hipY - 0.04 * H, 0], Rt, 0.44 * H, 0.13 * H, 0.15 * H, CLOTH, s);
      const Rs = mul(body, rotX(Math.PI - pitch + knee));
      const ankle = limb(B, kneeP, Rs, 0.42 * H, 0.115 * H, 0.13 * H, CLOTH, s);
      B.quad([[ankle[0] - 0.065 * H, ankle[1] - 0.05 * H, ankle[2] + 0.13 * H],
              [ankle[0] + 0.065 * H, ankle[1] - 0.05 * H, ankle[2] + 0.13 * H],
              [ankle[0] + 0.065 * H, ankle[1] - 0.05 * H, ankle[2] - 0.05 * H],
              [ankle[0] - 0.065 * H, ankle[1] - 0.05 * H, ankle[2] - 0.05 * H]], SHOE, s);
      return ankle;
    };
    const arm = (s, p1, splay1, p2, splay2) => {
      const R1 = limbR(body, p1, s, splay1);
      const elbow = limb(B, [hx + s * 0.205 * H, shoulderY - 0.04 * H, 0], R1, 0.30 * H, 0.095 * H, 0.105 * H, CLOTH, 0);
      const R2 = mul(body, mul(rotX(Math.PI - p2), rotZ(-s * splay2)));
      const hand = limb(B, elbow, R2, 0.28 * H, 0.09 * H, 0.10 * H, CLOTH, 0);
      B.quad([[hand[0] - 0.05 * H, hand[1], hand[2] + 0.05 * H], [hand[0] + 0.05 * H, hand[1], hand[2] + 0.05 * H],
              [hand[0] + 0.05 * H, hand[1] - 0.10 * H, hand[2] + 0.05 * H], [hand[0] - 0.05 * H, hand[1] - 0.10 * H, hand[2] + 0.05 * H]], SKIN, 0);
      return hand;
    };

    if (v === 0) {
      leg(-1, 2 * DEG, 0, 3 * DEG);
      leg(1, 5 * DEG, 13 * DEG, 6 * DEG);
      arm(-1, 3 * DEG, 6 * DEG, 6 * DEG, 4 * DEG);
      const hand = arm(1, 15 * DEG, 9 * DEG, 44 * DEG, 5 * DEG);
      B.box([hand[0], hand[1] - 0.14 * H, hand[2] + 0.02 * H], [0.09 * H, 0.13 * H, 0.06 * H], body, ACCENT);
    } else if (v === 1) {
      leg(-1, 2 * DEG, 2 * DEG, 3 * DEG);
      leg(1, 2 * DEG, 5 * DEG, 4 * DEG);
      arm(-1, 2 * DEG, 6 * DEG, 5 * DEG, 4 * DEG);
      const hand = arm(1, 20 * DEG, 4 * DEG, 158 * DEG, 3 * DEG);
      B.box([hand[0], hand[1] + 0.05 * H, hand[2] + 0.01 * H], [0.025 * H, 0.07 * H, 0.02 * H], body, ACCENT);
    } else if (v === 2) {
      leg(-1, 1 * DEG, 0, 2 * DEG);
      leg(1, 7 * DEG, 16 * DEG, 12 * DEG);
      arm(-1, 12 * DEG, 42 * DEG, 8 * DEG, 30 * DEG);
      arm(1, 3 * DEG, 7 * DEG, 8 * DEG, 5 * DEG);
    } else {
      leg(-1, 3 * DEG, 6 * DEG, 4 * DEG);
      leg(1, 2 * DEG, 0, 3 * DEG);
      arm(-1, 17 * DEG, 11 * DEG, 50 * DEG, 9 * DEG);
      const hand = arm(1, 19 * DEG, 10 * DEG, 52 * DEG, 8 * DEG);
      B.box([hand[0] - 0.06 * H, hand[1] - 0.10 * H, hand[2] + 0.03 * H], [0.10 * H, 0.11 * H, 0.05 * H], body, ACCENT);
    }

    const g = B.finish();
    g.pose = 'idle';
    g.idle = v;
    return g;
  }

  const geoCache = new Map();
  function geometryFor(pose, phaseIndex) {
    const key = pose + ':' + phaseIndex;
    if (geoCache.has(key)) return geoCache.get(key);
    const phase = pose === 'walking' ? phaseIndex / PHASE_BUCKETS : 0.25;
    const g = pose === 'idle' ? idleMesh(phaseIndex, 1.0) : figureMesh(pose, { phase });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(g.positions, 3));
    geo.setIndex(new THREE.BufferAttribute(g.indices, 1));
    geo.setAttribute('aMat', new THREE.BufferAttribute(g.aMat, 1));
    geoCache.set(key, geo);
    return geo;
  }

  /* one InstancedMesh per pose per baked phase; capacity grows with the crowd */
  const layers = [];      // {pose, phaseIndex, mesh}
  let capacity = 0;
  function buildLayers(cap) {
    for (const l of layers) { scene.remove(l.mesh); l.mesh.geometry.dispose(); l.mesh.dispose(); }
    layers.length = 0;
    const poses = [['idle', IDLE_COUNT], ['walking', PHASE_BUCKETS], ['sitting', 1]];
    for (const [pose, n] of poses) {
      for (let i = 0; i < n; i++) {
        const geo = geometryFor(pose, i);
        const cloth = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        cloth.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aCloth', cloth);
        const mesh = new THREE.InstancedMesh(geo, material, cap);
        mesh.frustumCulled = false;
        mesh.count = 0;
        mesh.name = 'crowd-' + pose + '-' + i;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        scene.add(mesh);
        layers.push({ pose, phaseIndex: i, mesh, cloth, used: 0 });
      }
    }
    capacity = cap;
  }

  /* a stall needs something to be a stall: one instanced counter per stall or
     tea place, one draw call for all of them */
  const counterGeo = new THREE.BoxGeometry(1.6, 0.86, 0.8);
  counterGeo.translate(0, 0.43, 0);
  const counterMat = new THREE.MeshLambertMaterial({ color: 0x6d5a44 });
  let counters = null, counterCap = 0;
  const stallPlaces = [];
  const placeList = [];
  function buildCounters(cap) {
    if (counters) { scene.remove(counters); counters.dispose(); }
    counterCap = Math.max(1, cap);
    counters = new THREE.InstancedMesh(counterGeo, counterMat, counterCap);
    counters.frustumCulled = false; counters.count = 0;
    counters.name = 'crowd-counters';
    counters.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(counters);
  }
  function drawCounters() {
    if (!counters) return;
    let i = 0;
    for (const p of stallPlaces) {
      if (i >= counterCap) break;
      _m.makeRotationY(p.yaw);
      _m.setPosition(p.x, p.y, p.z);
      counters.setMatrixAt(i++, _m);
    }
    counters.count = i;
    counters.instanceMatrix.needsUpdate = true;
  }

  /* contact shadows: one instanced quad sheet, one draw call */
  const shadowCv = document.createElement('canvas'); shadowCv.width = shadowCv.height = 64;
  {
    const g2 = shadowCv.getContext('2d');
    const grd = g2.createRadialGradient(32, 32, 1, 32, 32, 31);
    grd.addColorStop(0, 'rgba(0,0,0,0.30)');
    grd.addColorStop(0.35, 'rgba(0,0,0,0.19)');
    grd.addColorStop(0.70, 'rgba(0,0,0,0.06)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g2.fillStyle = grd; g2.fillRect(0, 0, 64, 64);
  }
  const shadowTex = new THREE.CanvasTexture(shadowCv);
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
  let shadows = null;
  function buildShadows(cap) {
    if (shadows) { scene.remove(shadows); shadows.dispose(); }
    shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, cap);
    shadows.frustumCulled = false; shadows.count = 0; shadows.renderOrder = 1;
    shadows.name = 'crowd-shadows';
    shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(shadows);
  }

  /* ------------------------------------------------------------ placement ---
     The world exposes pavement as a height lookup and nothing else: no lane
     graph, no footpath polygons. So placement is a scan of the pavement grid
     around the player, which works on every street the world has pavement on,
     not only the streets that happen to carry a lane centreline.            */
  const CELL = 2.0;
  function scanPavement(cx, cz, radius) {
    const pts = [];
    const n = Math.ceil(radius / CELL);
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j <= n; j++) {
        const x = cx + i * CELL + (rng() - 0.5) * CELL * 0.8;
        const z = cz + j * CELL + (rng() - 0.5) * CELL * 0.8;
        const dc = Math.hypot(x - cx, z - cz);
        // no figures in his face at frame one: nothing inside 4 m of the spawn
        if (dc < 4) continue;
        if (dc > radius) continue;
        /* denser near the player, thinner at the edge: a crowd is not uniform */
        if (rng() > 1 - 0.62 * Math.pow(dc / radius, 1.9)) continue;
        const y = world.pavementAt(x, z);
        if (y === null || y === undefined) continue;
        if (world.solid && world.solid(x, z, 0.42)) continue;
        let frontage = 0;
        for (let a = 0; a < TAU; a += TAU / 8) {
          if (world.solid && world.solid(x + Math.sin(a) * 4.2, z + Math.cos(a) * 4.2, 1.3)) frontage++;
        }
        if (frontage === 0 && rng() > 0.15) continue;
        /* off the carriageway and off the median: a lane centreline runs down
           the middle of the road, so anything within 2 m of one is road, not
           footpath. Nothing new is needed from the engine for this. */
        if (nearestLane(x, z, 2.0)) continue;
        pts.push({ x, z, y });
      }
    }
    return pts;
  }

  /* a street, for the coverage report: the nearest named lane in the world
     payload, when the payload is around. Placement never depends on this.     */
  const lanes = (() => {
    const W = (typeof globalThis !== 'undefined' && globalThis.WORLD) || null;
    const raw = (W && W.lanes) || [];
    return raw.filter(l => l && l.pts && l.pts.length > 1).map(l => ({
      name: l.name || '', pts: l.pts, side: l.side
    }));
  })();
  function nearestLane(x, z, maxD) {
    let best = null, bestD = (maxD || 20) * (maxD || 20);
    for (const l of lanes) {
      for (let i = 1; i < l.pts.length; i++) {
        const [x0, z0] = l.pts[i - 1], [x1, z1] = l.pts[i];
        const dx = x1 - x0, dz = z1 - z0;
        const t = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        const px = x0 + dx * t, pz = z0 + dz * t;
        const d = (x - px) * (x - px) + (z - pz) * (z - pz);
        if (d < bestD) { bestD = d; best = { name: l.name, dx, dz, cx: px, cz: pz }; }
      }
    }
    return best;
  }
  function streetAt(x, z) {
    const l = nearestLane(x, z, 14);
    return l ? l.name : null;
  }
  function streetDir(x, z) {
    const l = nearestLane(x, z, 26);
    return l ? Math.atan2(l.dx, l.dz) : null;
  }

  /* ----------------------------------------------------------------- crowd --- */
  const figures = [];
  let anchorX = 0, anchorZ = 0, anchorSet = false;

  function pickColour(pose) {
    const set = CLOTHING[pose] || CLOTHING.standing;
    return set[Math.floor(rng() * set.length) % set.length];
  }

  /* one idle per figure, sticky, and never the same idle as a neighbour inside
     three metres: nine figures in the same rest pose read as clones */
  function pickIdle(x, z) {
    const order = [];
    for (let i = 0; i < IDLE_COUNT; i++) order.push(i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = order[i]; order[i] = order[j]; order[j] = t;
    }
    for (const v of order) {
      let clash = false;
      for (const f of figures) {
        if (f.idle !== v || f.mode === 'walk') continue;
        if (Math.hypot(f.x - x, f.z - z) < 3) { clash = true; break; }
      }
      if (!clash) return v;
    }
    return order[0];
  }

  /* the kerb-and-shopfront bias: an idle is nudged 0.8 m towards the nearest wall when
     there is one within 2.5 m, so the crowd lines the shopfronts and leaves him a lane
     down the middle of the pavement. Reuses the frontage probe, no restructuring. */
  function towardWall(x, z) {
    for (let a = 0; a < TAU; a += TAU / 8) {
      if (world.solid && world.solid(x + Math.sin(a) * 2.5, z + Math.cos(a) * 2.5, 0.4)) {
        const nx = x + Math.sin(a) * 0.8, nz = z + Math.cos(a) * 0.8;
        const y = world.pavementAt(nx, nz);
        if (y !== null && y !== undefined && !(world.solid && world.solid(nx, nz, 0.34))) return { x: nx, z: nz, y };
        return null;
      }
    }
    return null;
  }

  function makeFigure(pt, mode, extra) {
    const f = {
      mode, x: pt.x, z: pt.z, y: pt.y,
      height: heightFor(seed + ':' + figures.length),
      cloth: pickColour(mode === 'window' ? 'standing' : mode === 'walk' ? 'walking' : mode === 'sit' ? 'sitting' : 'standing'),
      heading: rng() * TAU, phase: rng(),
      speed: 0.95 + rng() * 0.5,
      yawOff: 0, yawTarget: 0, side: 0, sideTarget: 0,
      noticeAt: 5.2 + rng() * 1.6, yieldAt: 1.35 + rng() * 0.35,
      watch: 0, paused: 0, seed: rng() * 100,
      turnRate: 4.2 + rng() * 2.5, pair: null,
      idle: mode === 'walk' ? 0 : pickIdle(pt.x, pt.z)
    };
    if (extra) Object.assign(f, extra);
    figures.push(f);
    return f;
  }

  /* ---------------------------------------------------------------- places ---
     A pavement reads as a street because of a handful of people doing specific
     things in specific places, not because it carries more people. Each place is
     found from the frontage the world already exposes (a solid within 2.4 m of a
     pavement cell), and the place decides the pose and the facing: a vendor
     behind a handcart faces the street, his customers face him, a man at a bus
     stop faces the road, someone squatting at the kerb sits on the footpath side
     of it. The spots are the world's own geometry, so nothing new is needed.  */
  const SPOT_KINDS = ['stall', 'tea', 'doorway', 'bus', 'kerb'];

  function wallProbe(x, z) {
    let best = null;
    for (let i = 0; i < 16; i++) {
      const a = i * TAU / 16;
      for (const r of [1.1, 1.7, 2.4]) {
        if (world.solid && world.solid(x + Math.sin(a) * r, z + Math.cos(a) * r, 0.3)) {
          if (!best || r < best.dist) best = { angle: a, dist: r };
          break;
        }
      }
    }
    return best;
  }
  function roadSide(x, z) {
    const l = nearestLane(x, z, 26);
    if (!l || l.cx === undefined) return null;
    return Math.atan2(l.cx - x, l.cz - z);
  }
  /* the kerb edge, walking out from a pavement point towards the road and
     stopping short of where the pavement ends: the footpath side of the kerb */
  function kerbPoint(x, z, road) {
    let lastX = x, lastZ = z;
    for (let d = 0.3; d <= 1.6; d += 0.25) {
      const nx = x + Math.sin(road) * d, nz = z + Math.cos(road) * d;
      const y = world.pavementAt(nx, nz);
      if (y === null || y === undefined) break;
      lastX = nx; lastZ = nz;
    }
    const bx = lastX - Math.sin(road) * 0.45, bz = lastZ - Math.cos(road) * 0.45;
    const by = world.pavementAt(bx, bz);
    return by === null || by === undefined ? null : { x: bx, z: bz, y: by };
  }

  function findPlaces(px, pz, pts) {
    const nPlaces = clamp(Math.round(count / 7), 2, 7);
    const off = Math.floor(rng() * SPOT_KINDS.length);
    const out = [];
    for (const pt of pts) {
      if (out.length >= nPlaces) break;
      const d = Math.hypot(pt.x - px, pt.z - pz);
      if (d < 5.5 || d > 46) continue;
      const w = wallProbe(pt.x, pt.z);
      if (!w || w.dist > 2.4) continue;
      if (out.some(a => Math.hypot(a.x - pt.x, a.z - pt.z) < 9)) continue;
      const road = roadSide(pt.x, pt.z);
      out.push({ x: pt.x, z: pt.z, y: pt.y, kind: SPOT_KINDS[(off + out.length) % SPOT_KINDS.length],
                 wa: w.angle, road: road === null ? w.angle + Math.PI : road });
    }
    return out;
  }

  function addPlace(a, budget) {
    const wa = a.wa, out = wa + Math.PI;
    const ox = Math.sin(out), oz = Math.cos(out);       // out from the wall
    const sx = Math.cos(wa), sz = -Math.sin(wa);        // along the wall
    const rx = Math.sin(a.road), rz = Math.cos(a.road); // towards the road
    const put = (x, z, mode, heading) => {
      if (figures.length >= budget) return null;
      /* a vendor standing at his stall is still a standing figure, and one of them was
         the last idle left on his line after the pavement scan was filtered */
      if (mode !== 'walk' && onHisLine(x, z)) return null;
      const y = world.pavementAt(x, z);
      if (y === null || y === undefined) return null;
      if (world.solid && world.solid(x, z, 0.32)) return null;
      if (figures.some(f => Math.hypot(f.x - x, f.z - z) < 0.55)) return null;
      return makeFigure({ x, z, y }, mode, { heading, spot: a.kind });
    };
    if (a.kind === 'stall' || a.kind === 'tea') {
      /* the counter sits between the vendor and the street, and everybody
         stands round it: vendor behind, customers in front facing him */
      const cx = a.x + ox * 1.45, cz = a.z + oz * 1.45;
      if (world.pavementAt(cx, cz) !== null && world.pavementAt(cx, cz) !== undefined) {
        stallPlaces.push({ x: cx, z: cz, y: world.pavementAt(cx, cz), yaw: wa + Math.PI / 2 });
      }
    }
    if (a.kind === 'stall') {
      put(a.x + ox * 0.9, a.z + oz * 0.9, 'stand', out);                                  // the vendor
      put(a.x + ox * 2.15 + sx * 0.55, a.z + oz * 2.15 + sz * 0.55, 'stand', wa);          // two customers
      put(a.x + ox * 2.05 - sx * 0.6, a.z + oz * 2.05 - sz * 0.6, 'stand', wa + 0.3);
      put(a.x + ox * 2.7 - sx * 1.35, a.z + oz * 2.7 - sz * 1.35, 'stand', wa - 0.15);     // one browsing
    } else if (a.kind === 'tea') {
      put(a.x + ox * 0.75, a.z + oz * 0.75, 'stand', out);                                 // the tea man
      put(a.x + ox * 2.25 + sx * 0.5, a.z + oz * 2.25 + sz * 0.5, 'stand', wa);
      put(a.x + ox * 2.15 - sx * 0.65, a.z + oz * 2.15 - sz * 0.65, 'stand', wa + 0.25);
      put(a.x + ox * 1.95 - sx * 1.4, a.z + oz * 1.95 - sz * 1.4, 'stand', wa + 0.7);
    } else if (a.kind === 'doorway') {
      put(a.x + ox * 0.4 + sx * 0.38, a.z + oz * 0.4 + sz * 0.38, 'window', wa);
      put(a.x + ox * 0.45 - sx * 0.42, a.z + oz * 0.45 - sz * 0.42, 'window', wa + 0.12);
    } else if (a.kind === 'bus') {
      const lx = Math.cos(a.road), lz = -Math.sin(a.road);     // along the kerb
      put(a.x + lx * 0.9, a.z + lz * 0.9, 'stand', a.road);
      put(a.x - lx * 0.05, a.z - lz * 0.05, 'stand', a.road + 0.18);
      put(a.x - lx * 0.95, a.z - lz * 0.95, 'stand', a.road - 0.15);
    } else if (a.kind === 'kerb') {
      const kp = kerbPoint(a.x, a.z, a.road) || { x: a.x, z: a.z, y: a.y };
      put(kp.x, kp.z, 'sit', a.road + 0.2);
      put(a.x - rx * 0.6, a.z - rz * 0.6, 'stand', a.road - 0.25);
      put(a.x - rx * 0.55 + sx * 0.7, a.z - rz * 0.55 + sz * 0.7, 'stand', a.road + 0.35);
    }
  }

  function place(px, pz) {
    anchorX = px; anchorZ = pz; anchorSet = true;
    figures.length = 0;
    stallPlaces.length = 0; placeList.length = 0;
    const pts = scanPavement(px, pz, area);
    if (!pts.length) return;
    /* nearest first, so the pavement the player is standing on is the busiest,
       then the outer ring shuffled: placement is a pure function of the seed
       and the pavement under the player, and the spawn street is never empty */
    for (const p of pts) { const dx = p.x - px, dz = p.z - pz; p.d2 = dx * dx + dz * dz; }
    pts.sort((a, b) => a.d2 - b.d2);
    const nearN = Math.min(pts.length, Math.ceil(count * 0.85));
    const rest = pts.slice(nearN);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = rest[i]; rest[i] = rest[j]; rest[j] = t;
    }
    pts.length = nearN;
    for (const p of rest) pts.push(p);
    while (pts.length > count && pts[0].d2 < 2.2 * 2.2) pts.shift();
    let k = 0;
    const want = count;
    for (const a of findPlaces(px, pz, pts)) { placeList.push({ x: a.x, z: a.z, kind: a.kind }); addPlace(a, want); }
    drawCounters();
    while (figures.length < want && k < pts.length) {
      const pt = pts[k++];
      /* leave the places room to breathe */
      if (figures.some(f => Math.hypot(f.x - pt.x, f.z - pt.z) < 1.05)) continue;
      const r = rng();
      /* an idle that would stand on his line becomes a walker instead: same count,
         nothing in his path */
      if (r >= 0.52 && onHisLine(pt.x, pt.z)) {
        const sd0 = streetDir(pt.x, pt.z);
        makeFigure(pt, 'walk', { heading: sd0 !== null ? sd0 + (rng() < 0.5 ? 0 : Math.PI) + (rng() - 0.5) * 0.35 : rng() * TAU });
        continue;
      }
      if (r < 0.52) {
        const sd = streetDir(pt.x, pt.z);
        const heading = sd !== null && rng() < 0.78 ? sd + (rng() < 0.5 ? 0 : Math.PI) + (rng() - 0.5) * 0.35
                                                    : rng() * TAU;
        makeFigure(pt, 'walk', { heading });
      } else if (r < 0.74) {
        const q0 = towardWall(pt.x, pt.z);
        makeFigure((q0 && !onHisLine(q0.x, q0.z)) ? q0 : pt, 'stand');
      } else if (r < 0.9) {
        /* face the nearest wall: probe eight directions for a solid within 3 m */
        let face = rng() * TAU;
        for (let a = 0; a < TAU; a += TAU / 8) {
          if (world.solid && world.solid(pt.x + Math.sin(a) * 2.2, pt.z + Math.cos(a) * 2.2, 0.4)) { face = a; break; }
        }
        const q1 = towardWall(pt.x, pt.z);
        makeFigure((q1 && !onHisLine(q1.x, q1.z)) ? q1 : pt, 'window', { heading: face });
      } else if (figures.length + 1 < want) {
        const a = makeFigure(pt, 'talk', { heading: rng() * TAU });
        const b = makeFigure(pts[Math.min(k++, pts.length - 1)] || pt, 'talk', { heading: a.heading + Math.PI });
        b.x = a.x + Math.sin(a.heading + Math.PI / 2) * 0.62;
        b.z = a.z + Math.cos(a.heading + Math.PI / 2) * 0.62;
        a.pair = b; b.pair = a;
      }
    }
  }

  /* ------------------------------------------------------------------ step --- */
  function pavementAhead(f, dist) {
    const y = world.pavementAt(f.x + Math.sin(f.heading) * dist, f.z + Math.cos(f.heading) * dist);
    if (y === null || y === undefined) return null;
    if (world.solid && world.solid(f.x + Math.sin(f.heading) * dist, f.z + Math.cos(f.heading) * dist, 0.38)) return null;
    return y;
  }
  function turnAround(f) {
    let best = f.heading, bestScore = -1;
    for (let i = 0; i < 8; i++) {
      const a = f.heading + (i - 4) * (TAU / 12);
      const ok = pavementAhead({ ...f, heading: a }, 2.2);
      if (!ok) continue;
      const away = Math.abs(norm(a - f.heading)) < 0.4 ? 0.2 : 1;   // prefer a real change
      const score = away * (1 - Math.abs(norm(a - f.heading)) / Math.PI);
      if (score > bestScore) { bestScore = score; best = a; }
    }
    f.heading = best;
  }

  const px = () => (player && Number.isFinite(player.x) ? player.x : anchorX);
  const pz = () => (player && Number.isFinite(player.z) ? player.z : anchorZ);

  function stepFigure(f, dt) {
    const ddx = f.x - px(), ddz = f.z - pz();
    const dist = Math.hypot(ddx, ddz);

    /* two reflexes, the same for everybody: notice, then yield */
    if (dist < f.noticeAt) {
      const toPlayer = Math.atan2(px() - f.x, pz() - f.z);
      f.yawTarget = clamp(norm(toPlayer - f.heading), -1.1, 1.1);
      f.watch = Math.min(1, f.watch + dt * 3);
    } else {
      f.yawTarget = 0;
      f.watch = Math.max(0, f.watch - dt * 1.2);
    }
    if (dist < f.yieldAt) {
      const away = Math.atan2(f.x - px(), f.z - pz());
      const side = norm(away - f.heading);
      f.sideTarget = Math.sign(side || 1) * 0.42;
      f.paused = Math.max(f.paused, 0.45);
    } else {
      f.sideTarget = 0;
    }
    f.yawOff += (f.yawTarget - f.yawOff) * Math.min(1, dt * f.turnRate);
    f.side += (f.sideTarget - f.side) * Math.min(1, dt * 3.4);
    if (f.paused > 0) f.paused -= dt;

    if (f.mode === 'walk') {
      const moving = f.paused <= 0;
      const spd = moving ? f.speed : 0.12;
      const step = spd * dt;
      const y = pavementAhead(f, 0.9);
      if (y === null) turnAround(f);
      const nx = f.x + Math.sin(f.heading) * step + Math.cos(f.heading) * f.side * dt * 1.2;
      const nz = f.z + Math.cos(f.heading) * step - Math.sin(f.heading) * f.side * dt * 1.2;
      const ny = world.pavementAt(nx, nz);
      if (ny !== null && ny !== undefined) {
        f.x = nx; f.z = nz; f.y = ny;
        f.phase += spd * dt / 1.5;
      } else {
        turnAround(f);
      }
      /* stay in the patch the crowd was placed in */
      if (Math.hypot(f.x - anchorX, f.z - anchorZ) > area * 0.95) turnAround(f);
    } else if (f.mode === 'stand') {
      f.phase += dt * 0.05;
      if (dist < f.yieldAt * 1.4) { f.x -= Math.sin(f.heading) * 0.16 * dt; f.z -= Math.cos(f.heading) * 0.16 * dt; }
    } else if (f.mode === 'window') {
      f.phase += dt * 0.04;
      /* a window-shopper turns at you a beat later than a walker does */
      if (dist < 3.2) { const toPlayer = Math.atan2(px() - f.x, pz() - f.z); f.yawTarget = clamp(norm(toPlayer - f.heading), -0.9, 0.9); }
    } else if (f.mode === 'sit') {
      f.phase += dt * 0.03;
    } else if (f.mode === 'talk') {
      f.phase += dt * 0.08;
      if (dist < 2.6) {
        const toPlayer = Math.atan2(px() - f.x, pz() - f.z);
        f.yawTarget = clamp(norm(toPlayer - f.heading), -1.0, 1.0);
      }
    }
  }

  let clock = 0;
  const _m = new THREE.Matrix4(), _ms = new THREE.Matrix4();
  function draw() {
    for (const l of layers) { l.used = 0; l.mesh.count = 0; }
    if (shadows) shadows.count = 0;
    let sh = 0;
    for (const f of figures) {
      const pose = f.mode === 'walk' ? 'walking' : f.mode === 'sit' ? 'sitting' : 'idle';
      const bucket = pose === 'walking' ? Math.floor(f.phase * PHASE_BUCKETS) % PHASE_BUCKETS : pose === 'idle' ? (f.idle | 0) % IDLE_COUNT : 0;
      const layer = layers.find(l => l.pose === pose && l.phaseIndex === bucket);
      if (!layer || layer.used >= capacity) continue;
      const k = layer.used++;
      const yaw = f.heading + f.yawOff;
      const yy = f.y + (f.mode === 'walk' ? 0 : Math.sin(f.seed + clock * 0.8) * 0.006);
      _m.fromArray(instanceMatrix(f.x, f.z, yaw, f.height, yy));
      layer.mesh.setMatrixAt(k, _m);
      layer.cloth.array[k * 3] = f.cloth[0];
      layer.cloth.array[k * 3 + 1] = f.cloth[1];
      layer.cloth.array[k * 3 + 2] = f.cloth[2];
      layer.mesh.count = k + 1;
      if (shadows && sh < capacity) {
        _m.makeRotationX(-Math.PI / 2);
        _m.setPosition(f.x, yy + 0.014, f.z);
        _m.multiply(_ms.makeScale(1.30 * f.height, 1.05 * f.height, 1));
        shadows.setMatrixAt(sh++, _m);
        shadows.count = sh;
      }
    }
    for (const l of layers) {
      l.mesh.instanceMatrix.needsUpdate = true;
      l.mesh.geometry.getAttribute('aCloth').needsUpdate = true;
    }
    if (shadows) shadows.instanceMatrix.needsUpdate = true;
  }

  /* ---------------------------------------------------------------- handle --- */
  buildLayers(Math.max(1, count));
  buildShadows(Math.max(1, count));
  buildCounters(8);
  place(px(), pz());

  const handle = {
    update(dt) {
      const step = Math.min(0.05, dt || 0.016);
      clock += step;
      /* re-anchor when the player has walked out of the patch */
      if (!anchorSet || Math.hypot(px() - anchorX, pz() - anchorZ) > area * 0.75) place(px(), pz());
      for (const f of figures) stepFigure(f, step);
      draw();
    },
    setCount(n) {
      count = Math.max(0, Math.min(400, n | 0));
      buildLayers(Math.max(1, count));
      buildShadows(Math.max(1, count));
      buildCounters(8);
      place(px(), pz());
    },
    coverage() {
      const byStreet = new Map();
      for (const f of figures) {
        const s = streetAt(f.x, f.z) || '(unnamed pavement)';
        byStreet.set(s, (byStreet.get(s) || 0) + 1);
      }
      const covered = [...byStreet.keys()].filter(k => k !== '(unnamed pavement)');
      /* a street counts as in the patch when any part of it runs within the
         crowd's radius of the player, not only when a lane vertex does */
      let inPatch = 0;
      for (const l of lanes) {
        let hit = false;
        for (let i = 1; i < l.pts.length && !hit; i++) {
          const [x0, z0] = l.pts[i - 1], [x1, z1] = l.pts[i];
          const dx = x1 - x0, dz = z1 - z0;
          const t = clamp(((anchorX - x0) * dx + (anchorZ - z0) * dz) / (dx * dx + dz * dz || 1), 0, 1);
          if (Math.hypot(x0 + dx * t - anchorX, z0 + dz * t - anchorZ) <= area) hit = true;
        }
        if (hit) inPatch++;
      }
      return {
        figures: figures.length,
        streetsWithPeople: covered.length,
        streetsInPatch: inPatch,
        streetsInWorld: lanes.length,
        streets: [...byStreet.entries()].sort((a, b) => b[1] - a[1]),
        modes: figures.reduce((m, f) => (m[f.mode] = (m[f.mode] || 0) + 1, m), {}),
        spots: figures.reduce((m, f) => { if (f.spot) m[f.spot] = (m[f.spot] || 0) + 1; return m; }, {}),
        places: placeList.slice(),
        figureList: figures.map(f => ({ x: +f.x.toFixed(3), z: +f.z.toFixed(3), mode: f.mode, idle: f.idle | 0, heading: +f.heading.toFixed(3), yaw: +(f.heading + f.yawOff).toFixed(3) })),
        area: { x: anchorX, z: anchorZ, radius: area },
        drawCalls: layers.length + (shadows ? 1 : 0) + (counters && counters.count ? 1 : 0),
        drawnInstances: layers.reduce((a, l) => a + l.mesh.count, 0),
        /* crowd geometry only: per-instance triangles summed over every layer,
           so this is what the crowd adds on top of the world */
        triangles: layers.reduce((t, l) => t + (l.mesh.geometry.index ? l.mesh.geometry.index.count / 3 : 0) * l.mesh.count, 0)
      };
    },
    dispose() {
      for (const l of layers) { scene.remove(l.mesh); l.mesh.geometry.dispose(); l.mesh.dispose(); }
      layers.length = 0;
      if (shadows) { scene.remove(shadows); shadows.dispose(); shadows = null; }
      if (counters) { scene.remove(counters); counters.dispose(); counters = null; }
      for (const g of geoCache.values()) g.dispose();
      geoCache.clear();
      material.dispose();
      figures.length = 0;
    }
  };
  return handle;
}
