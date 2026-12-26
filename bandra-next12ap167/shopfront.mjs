// shopfront.mjs — one shop, drawn properly, on a wall that had nothing.
//
// The Bandra build has no signage at eye level: the shopfront band of the baked
// facade atlas samples the shutter half of its cell (baked v 1.00..1.50, times the
// world's sv 0.5, lands at texture v 0.50..0.75; the board in that atlas sits at
// v 0.83..0.98), so ground floors are shutters and planes and every visible board
// is a first-floor band. This module does not touch that atlas. It lays its own
// shopfront on one wall: its own canvas texture, its own UVs and winding, so the
// letters read the right way round, the name is the shop's real name, and there is
// a shop mouth under the board.
//
// Usage:
//   import { mountShopfront } from './shopfront.mjs';
//   const shop = mountShopfront({ THREE, scene, W });
//   shop.stats   // { drawCalls, triangles, faces, metres }
//   shop.dispose()
//
// No dependencies beyond three.

const NAME_DEV = 'गुरु कृपा पानी पुरी';
const NAME_LAT = 'GURU KRIPA PANI PURI';
const SUB_LAT  = 'PANI PURI · SEV PURI · BHEL · DAHI PURI';

// The wall, measured out of the baked data (walls[2], the shopfront band of the
// near face at the spawn). Two segments, slightly kinked, a 1 m recess between
// them. y 0.40 to 3.30 is the band; above it the upper floors carry on.
const DEFAULT_FACES = [
  // the corner face he walks past on the way in
  { a: [203.90, 129.20], b: [207.50, 129.60], y0: 0.40, y1: 3.30, group: 'corner' },
  { a: [208.50, 129.70], b: [212.10, 130.10], y0: 0.40, y1: 3.30, group: 'corner' },
  // the frontage along the pavement, the face he is standing at when the card fires
  { a: [202.60, 128.80], b: [203.20, 122.80], y0: 0.40, y1: 3.30, group: 'front' },
  { a: [203.30, 122.10], b: [203.90, 116.10], y0: 0.40, y1: 3.30, group: 'front' },
];

function mulberry32(a){
  return function(){
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---------- the paint: one canvas per segment, drawn in metres ----------
// 1024 x 832 px for a 3.6 x 2.9 m face = 284 px per metre across and 287 down,
// so a 0.30 m letter is 86 px and survives being read from one metre away.
const CW = 1024, CH = 832;
const PXM_MAX = 284;

function drawSegment(g, x0, seg, R, opts){
  const W = seg.w, H = seg.h;                 // metres
  /* THE PAINT FITS THE FACE, NOT THE OTHER WAY ROUND. 284 px/m is right for the 3.6 m faces
     this module was written for. The named front face here is 6.03 m, so at 284 px/m its
     fascia is 1,678 px wide inside a 1,024 px slot: the name ran off the end, and the rest of
     it was painted into the next slot and overpainted by it, which is why the board read
     GURU KRIPA PANI. The strings were never wrong - NAME_DEV and NAME_LAT both carry PURI.
     Scale the segment until the face fits its slot, and scale the type with it. */
  const PXM = Math.min(PXM_MAX, CW / Math.max(0.001, W));
  const K = PXM / PXM_MAX;                    // 1.00 on a 3.6 m face, 0.598 on the 6.03 m face
  const X = m => x0 + m * PXM;                // metres from the left edge
  const Y = m => CH - m * PXM;                // metres up from the pavement
  const named = seg.named;

  // ---- the wall the shopfront sits in ----
  g.fillStyle = '#6a4a3c';
  g.fillRect(x0, 0, CW, CH);
  for (let i = 0; i < 90; i++){               // stucco mottle, so it is not a flat plane
    g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,240,220'},${0.02 + R() * 0.05})`;
    g.fillRect(x0 + R() * CW, R() * CH, 20 + R() * 70, 8 + R() * 26);
  }
  // grime rising off the pavement
  let gr = g.createLinearGradient(0, Y(0.55), 0, Y(0.0));
  gr.addColorStop(0, 'rgba(20,16,12,0)');
  gr.addColorStop(1, 'rgba(20,16,12,0.42)');
  g.fillStyle = gr;
  g.fillRect(x0, Y(0.55), CW, Y(0) - Y(0.55));

  if (!named){
    // the second segment is the neighbour's unit: a shutter, a plain board, no name
    g.fillStyle = '#3a3d40';
    g.fillRect(X(0.22), Y(2.30), W * PXM - 0.44 * PXM, Y(0.55) - Y(2.30));
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let m = 0.3; m < 2.25; m += 0.09){
      g.fillRect(X(0.24), Y(m), W * PXM - 0.48 * PXM, 2);
    }
    g.fillStyle = '#7d3a2e';
    g.fillRect(X(0.10), Y(3.05), W * PXM - 0.20 * PXM, Y(2.42) - Y(3.05));
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(X(0.10), Y(2.42), W * PXM - 0.20 * PXM, 9);
    return;
  }

  // ---- fascia: 2.38 m to 3.18 m, a painted board with a frame ----
  const fTop = 3.18, fBot = 2.38;
  g.fillStyle = '#12351f';                    // deep bottle green, the pani puri green
  g.fillRect(X(0.06), Y(fTop), W * PXM - 0.12 * PXM, Y(fBot) - Y(fTop));
  g.strokeStyle = '#e8d9a8';
  g.lineWidth = 6;
  g.strokeRect(X(0.11), Y(fTop - 0.05), W * PXM - 0.22 * PXM, Y(fBot + 0.05) - Y(fTop - 0.05));
  // the board's own shadow on the wall, and a bright lip on top
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(X(0.06), Y(fBot), W * PXM - 0.12 * PXM, 10);
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.fillRect(X(0.06), Y(fTop), W * PXM - 0.12 * PXM, 5);

  // Devanagari first, the way a Bandra board is painted, Latin under it
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#f2e6c2';
  g.font = 'bold ' + Math.round(96 * K) + 'px "Noto Sans Devanagari","Nirmala UI","DejaVu Sans",sans-serif';
  g.fillText(NAME_DEV, X(W / 2), Y(fTop - 0.34));
  g.font = 'bold ' + Math.round(54 * K) + 'px "DejaVu Sans",sans-serif';
  g.fillStyle = '#ffe9a8';
  g.fillText(NAME_LAT, X(W / 2), Y(fTop - 0.62));

  // ---- shop mouth: 0.40 m to 2.30 m ----
  // dark interior behind everything, so the opening reads as a hole, not a panel
  g.fillStyle = '#14100d';
  g.fillRect(X(0.10), Y(2.30), W * PXM - 0.20 * PXM, Y(0.40) - Y(2.30));
  // warm light inside, strongest at the back wall
  let warm = g.createRadialGradient(X(W / 2), Y(1.5), 20, X(W / 2), Y(1.5), 2.4 * PXM);
  warm.addColorStop(0, 'rgba(255,196,110,0.42)');
  warm.addColorStop(1, 'rgba(255,196,110,0)');
  g.fillStyle = warm;
  g.fillRect(X(0.10), Y(2.30), W * PXM - 0.20 * PXM, Y(0.40) - Y(2.30));

  // the counter: steel top at 1.05 m, a tiled face below, a shadow under the lip
  g.fillStyle = '#5c5f5e';
  g.fillRect(X(0.30), Y(1.02), W * PXM - 0.60 * PXM, Y(0.40) - Y(1.02));
  for (let m = 0.44; m < 1.0; m += 0.14){     // tile joints
    g.fillStyle = 'rgba(0,0,0,0.30)';
    g.fillRect(X(0.30), Y(m), W * PXM - 0.60 * PXM, 2);
  }
  g.fillStyle = '#9aa0a0';
  g.fillRect(X(0.28), Y(1.10), W * PXM - 0.56 * PXM, Y(1.02) - Y(1.10));
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(X(0.28), Y(1.10), W * PXM - 0.56 * PXM, 4);
  g.fillStyle = 'rgba(0,0,0,0.5)';
  g.fillRect(X(0.28), Y(1.02), W * PXM - 0.56 * PXM, 8);

  // the pani puri stand on the counter: a steel tray, a row of puris, two bowls
  const trayY = 1.10;
  g.fillStyle = '#b9bdbc';
  g.fillRect(X(0.95), Y(trayY + 0.10), 0.86 * PXM, Y(trayY) - Y(trayY + 0.10));
  for (let i = 0; i < 9; i++){
    const px = 1.00 + i * 0.092;
    g.fillStyle = '#d8b678';
    g.beginPath(); g.arc(X(px), Y(trayY + 0.055), 9, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(120,84,40,0.55)';
    g.beginPath(); g.arc(X(px), Y(trayY + 0.048), 4, 0, 6.283); g.fill();
  }
  // two bowls of pani
  for (const [bx, col] of [[2.02, '#3f6b2c'], [2.28, '#5a3a12']]){
    g.fillStyle = '#c9cdcc';
    g.beginPath(); g.arc(X(bx), Y(trayY + 0.06), 22, 0, 6.283); g.fill();
    g.fillStyle = col;
    g.beginPath(); g.arc(X(bx), Y(trayY + 0.065), 16, 0, 6.283); g.fill();
  }
  // a stack of steel plates
  g.fillStyle = '#cfd3d2';
  for (let i = 0; i < 4; i++) g.fillRect(X(2.62), Y(trayY + 0.02 + i * 0.018), 0.30 * PXM, 5);

  // the doorway at the left: a dark opening with a beaded curtain
  g.fillStyle = '#0c0a08';
  g.fillRect(X(0.16), Y(2.24), 0.72 * PXM, Y(0.42) - Y(2.24));
  g.strokeStyle = 'rgba(210,200,170,0.30)';
  g.lineWidth = 2;
  for (let m = 0.20; m < 0.86; m += 0.045){
    g.beginPath(); g.moveTo(X(m), Y(2.20)); g.lineTo(X(m), Y(1.62)); g.stroke();
  }

  // the menu strip: hand-painted, white on the board's green, hanging under the fascia
  g.fillStyle = '#f0e7cf';
  g.fillRect(X(0.30), Y(2.34), W * PXM - 0.60 * PXM, Y(2.24) - Y(2.34));
  g.fillStyle = '#22331f';
  g.font = 'bold ' + Math.round(17 * K) + 'px "DejaVu Sans",sans-serif';
  g.fillText(SUB_LAT, X(W / 2), Y(2.29));

  // two stools on the pavement in front, painted on the lower band
  for (const sx of [1.35, 1.75]){
    g.fillStyle = '#2b2b2b';
    g.fillRect(X(sx), Y(0.30), 0.26 * PXM, 6);
    g.fillRect(X(sx + 0.02), Y(0.30), 4, Y(0.06) - Y(0.30));
    g.fillRect(X(sx + 0.20), Y(0.30), 4, Y(0.06) - Y(0.30));
  }
  // a small hand-painted "PANI PURI" plate leaning at the right
  g.fillStyle = '#e9dcb4';
  g.fillRect(X(W - 0.62), Y(0.72), 0.40 * PXM, 0.26 * PXM);
  g.fillStyle = '#7a1f1f';
  g.font = 'bold ' + Math.round(22 * K) + 'px "DejaVu Sans",sans-serif';
  g.fillText('पानी', X(W - 0.42), Y(0.62));
  g.fillText('पुरी', X(W - 0.42), Y(0.50));
}

function makeTexture(THREE, segs, seed){
  const cv = document.createElement('canvas');
  cv.width = CW * segs.length;
  cv.height = CH;
  const g = cv.getContext('2d');
  const R = mulberry32(seed);
  segs.forEach((seg, i) => drawSegment(g, i * CW, seg, R));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

export function mountShopfront({ THREE, scene, faces, seed = 7, name, viewer = [202.59, 134.78] } = {}){
  const list = (faces && faces.length ? faces : DEFAULT_FACES).map(f => {
    const dx = f.b[0] - f.a[0], dz = f.b[1] - f.a[1];
    const w = Math.hypot(dx, dz);
    const h = f.y1 - f.y0;
    return { ...f, w, h, tx: dx / w, tz: dz / w };
  });
  // each group of panels is one face of the shop: the widest panel on that face
  // carries the name, the rest are the neighbour's unit
  const best = new Map();
  list.forEach((s, i) => {
    const g = s.group || 'default';
    const cur = best.get(g);
    if (cur === undefined || s.w > list[cur].w) best.set(g, i);
  });
  list.forEach((s, i) => { s.named = best.get(s.group || 'default') === i; });

  const tex = makeTexture(THREE, list, seed);

  const pos = [], uv = [], idx = [], nor = [];
  let n = 0;
  list.forEach((s, i) => {
    // the face normal must point at the street the player walks in from, not at the
    // building's interior: the baked walls are DoubleSide and their normals face
    // either way, so decide from the viewer position instead of the winding
    let nx = -s.tz, nz = s.tx;
    if ((nx * (viewer[0] - s.a[0]) + nz * (viewer[1] - s.a[1])) < 0){ nx = -nx; nz = -nz; }
    const lift = 0.03;                         // stand 3 cm proud, so no z-fight
    const ax = s.a[0] + nx * lift, az = s.a[1] + nz * lift;
    const bx = s.b[0] + nx * lift, bz = s.b[1] + nz * lift;
    let u0 = i / list.length, u1 = (i + 1) / list.length;
    /* WHICH WAY THE STREET IS, NOT JUST WHICH WAY THE FACE IS. The normal above is flipped to
       face the viewer, but u was always pushed from a to b - so a face whose a-to-b axis runs
       against viewer-right draws its name backwards, and the three faces with no name on them
       hid it. Measured on 63: the named front face runs (202.570, 128.797) to (203.170, 122.797)
       with normal (-0.995, -0.0995) pointing at the street, so u ran against viewer-right at
       dot -1.00 - GURU KRIPA PANI PURI, its Latin line and its strapline all mirrored, on the
       one board the player sees first. viewer-right for a face with normal (nx, nz) is (nz, -nx);
       when the a-to-b tangent runs against it, swap the two u values. No geometry, no new mesh. */
    const tx = s.b[0] - s.a[0], tz = s.b[1] - s.a[1];
    if ((tx * nz - tz * nx) < 0) { const t = u0; u0 = u1; u1 = t; }
    // corners: bottom-left, bottom-right, top-right, top-left
    pos.push(ax, s.y0, az, bx, s.y0, bz, bx, s.y1, bz, ax, s.y1, az);
    uv.push(u0, 0, u1, 0, u1, 1, u0, 1);
    for (let k = 0; k < 4; k++) nor.push(nx, 0, nz);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    n += 4;
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();

  const mat = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'shopfront';
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  mesh.renderOrder = 0;
  const group = new THREE.Group();
  group.name = 'shopfront-group';
  group.add(mesh);
  if (scene) scene.add(group);

  const stats = {
    drawCalls: group.children.length,
    triangles: idx.length / 3,
    faces: list.length,
    metres: Math.round(list.reduce((a, s) => a + s.w * s.h, 0)),
    name: name || NAME_LAT,
    texelPerMetre: PXM_MAX,
  };
  return {
    group, mesh, stats,
    dispose(){
      if (group.parent) group.parent.remove(group);
      geo.dispose(); mat.dispose(); tex.dispose();
    },
  };
}
