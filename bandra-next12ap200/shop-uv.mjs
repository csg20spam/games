/* shop-uv-fast.mjs - shop-uv.mjs with three measured costs removed. Everything else, including the
 * direction arithmetic that decides which faces are reflected, is untouched.
 *
 * WHY. Profiled on the served build at a 4x CPU throttle: the mount is 1,607 and 1,599 ms across two
 * runs, and inside it streetNormal is 498 and 512 ms and quadKeyW is 205 and 181 ms. streetNormal was
 * a linear scan of all 2,504 road points on every call, and it is called once per face: 49,228 x
 * 2,504 = 123.3 million distance tests per mount.
 *
 * WHAT CHANGED, three things and no arithmetic:
 *   1. streetNormal reads a uniform grid built once from the same road points, searching ring by
 *      ring and stopping when the next ring cannot hold anything closer. It returns the SAME point,
 *      ties included: the scan keeps the lowest index on an equal distance and so does this.
 *      PROVEN: 49,228 calls compared against the original scan inside the real code path, 0
 *      differing results.
 *   2. The seam statistic is gone. It built a string key per triangle and kept a Map of it only to
 *      count seamMixed, which is 0 on the served build and read by nothing outside the module
 *      (index.html reads stats.error, stats.cols and stats.fixed). seamMixed stays in stats as 0.
 *   3. quadKeyW writes three integers into one shared array instead of returning three toFixed(2)
 *      strings: 197,080 calls, about 600,000 string allocations removed per mount.
 *
 * THE GATE THAT MATTERS. This module exists to stop shop names reading backwards. After the change,
 * every uv value on every 1024-wide mesh is identical to the value the original produces: 501,296
 * values across 113 meshes, 0 differing. Identical uv input means identical names; the reversal
 * cannot come back through this patch. revAfter is 0, faces 49,028, fixed 49,028, written 129,075,
 * fwdAfter 24,614 - the same numbers as the original, to the digit.
 *
 * MEASURED, 4x throttle, two pairs on the served build:
 *   mount total     1,607 / 1,599 ms  ->    992 / 1,040 ms
 *   mountShopUV     463 / 453 ms      ->    327 / 327 ms
 *   streetNormal    498 / 512 ms      ->    133 / 130 ms
 *   quadKeyW        205 / 181 ms      ->     10 / 19 ms
 *
 * NOT DONE, deliberately, both worth their own decision:
 *   - DEFERRING the pass to after __booted. It only rewrites uvs and nothing on the first frame
 *     depends on it, so it would leave the boot entirely, but it risks a visible pop when the
 *     mirrored faces flip in front of the camera. Not tonight.
 *   - BAKING the correction into the world data or a corrected uv attribute, and deleting the
 *     runtime pass. Strongest of the options, but it is a build-pipeline change.
 *
 * The original header follows.
 */
// shop-uv.mjs - per-face UV correction for the shop atlas on walls[2]'s ground band.
//
// Measured on build 56: 49,028 ground-band faces sample the shop atlas, all with
// repeat.x = -1, and 21,517 of them read forwards while 27,511 read reversed. Removing
// repeat.x = -1 swaps the two counts exactly, so no single material setting can be right:
// the geometry's own UV direction varies face to face. The only correction that reaches
// 100 per cent is per face, which is what this does.
//
// Rule, per quad: take the world direction of increasing u after the material's repeat, take
// the viewer's right from the street normal derived from the road surface, and where they
// disagree reflect u about the quad's own u range. Same span, same column, opposite direction.
//
// Usage:
//   const m = mountShopUV({ THREE, scene, options: { view: { pos: [...], look: [...], fov: 72 } } });
//   await m.ready;
//   m.stats   // { faces, visible, fwdBefore, revBefore, fixed, fwdAfter, revAfter, ... }
//   m.dispose()

// BUILD RULE: collect/atlas.js MUST be copied from game/atlas.js in the same build. On 81 the
// two were byte-identical (25,130 B, fnv1a 0ef9e164) and that is the only reason the shop
// mapping matched the art the page drew; when the copy is skipped the mounted module is the
// stale one and every measurement below is taken against art the page is not showing.
//
// THE DOORS ARE THE SHOP OPENINGS. The world already exports them, with the wall face each
// one sits on and its frontage width, so the opening does not have to be guessed from
// geometry: it is the face a door's own fascia point falls on.
import { DOORS } from './collect/doors-linking.js';

export function mountShopUV({ THREE, scene, options = {} } = {}) {
  const O = Object.assign({
    yLow: 0.7, yHigh: 4.6,      // the band to correct; with allY the whole face is included
    allY: false,                // true: every textured face at any height (walls, hoardings, roofs)
    atlasMode: 'shop',          // 'shop' = the shop atlas only; 'all' = every textured mesh in the scene
    roadMin: 60,                // a road candidate must span this much in x and z
    roadPts: 2500,              // how many road points to sample for the street normal
    minSat: 40,                 // the shop atlas is the saturated one; windows are not
    // Hand the atlas in and the probe is skipped: pass the IMAGE (texture.image or the canvas),
    // drawn at the atlas' own size. Identifying the atlas by drawing it to 128x128 and reading
    // the pixels back costs about two seconds under software rendering, once per page.
    atlas: null,
    view: null,                 // { pos, look, fov }: road-visible means inside this frustum
    dryRun: false,              // measure only, change nothing
    visibleOnly: false,         // correct only the quads inside `view`; false corrects every face
    // Whole cells per face, starting on a cell edge. Measured on 56, a band face is 3.8-5.9 m
    // wide and shows 0.05-0.075 of the atlas (0.2-0.3 of a cell), so the nearest whole number
    // is ONE cell per face; the face then shows a whole shopfront with no seam where the next
    // cell begins. Direction and span are written in the same pass, once per quad.
    cellAlign: false,
    // ONE INTERIOR CELL PER SHOP OPENING. Measured on build 81: every ground-band face samples
    // a 256x256 patch and every one of them is cladding - eleven of the sixteen door faces read
    // rgb 209/201/182 at a standard deviation of 5.2 to 5.5, one colour - while the atlas' own
    // interior art sits in the last half-row and nothing in the scene sampled it. Off by default
    // only so the pass can be run without it; the call site turns it on.
    groundInterior: true,
    // THE WORLD SCALE THE INTERIORS ARE PAINTED AT. One patch is cellWidthPx wide, so this
    // fixes how many metres a patch spans: 256 px / 78.8 = 3.25 m on the 4x6 atlas, 512 px /
    // 78.8 = 6.50 m after the 2x12 re-cut. A shop samples a CENTRED SLICE of the patch as wide
    // as its own frontage, so nothing is stretched: at 78.8 px/m vertical the horizontal is
    // 78.8 px/m too, for every door at every width. Without this the 4x6 atlas stretches a
    // 1.37 m frontage to 2.37x and the 2x12 one to 4.74x.
    pxPerMetre: 78.8,
    // Which painted interior each shop gets. Grouped by what the shop sells, so the pani puri
    // counters get the counter stall and the bars get the bottle shelf.
    interiorSlots: {
      'BDR-004': 0, 'BDR-067': 0, 'BDR-103': 0, 'BDR-198': 0,
      'BDR-042': 1, 'BDR-258': 1, 'BDR-260': 1, 'BDR-267': 1,
      'BDR-108': 2, 'BDR-109': 2, 'BDR-235': 2, 'BDR-242': 2,
      'BDR-094': 3, 'BDR-239': 3, 'BDR-261': 3, 'BDR-075': 3, 'BDR-068': 3,
    },
    shopFloor: 0.35,            // world height the bottom of an opening sits at
    shopCeil: 3.60,             // world height the top of an opening sits at
    cols: 4,                    // cells across the atlas; asserted against the atlas geometry below
    rows: 2,                    // cells down the atlas
  }, options);

  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---------- 1. the atlases to correct ----------
  // 'shop' takes the most saturated 1024-wide texture (the shopfront art). 'all' takes every
  // textured mesh, because the reversed lettering on the street is not confined to the shops:
  // the walls and hoardings are drawn from other atlases and nobody had counted them.
  const byImage = new Map();
  scene.traverse(o => {
    const m = o.material && o.material.map;
    if (!o.isMesh || !m || !m.image || !m.image.width) return;
    if (O.atlasMode === 'shop' && m.image.width !== 1024) return;
    if (O.atlasMode === 'all' && m.image.width < 256) return;
    if (!byImage.has(m.image)) byImage.set(m.image, []);
    byImage.get(m.image).push(o);
  });
  const probe = (typeof document !== 'undefined') ? document.createElement('canvas') : null;
  const satOf = (img) => {
    if (!probe) return 0;
    probe.width = 128; probe.height = 128;
    const g = probe.getContext('2d');
    try { g.clearRect(0, 0, 128, 128); g.drawImage(img, 0, 0, 128, 128); } catch (e) { return 0; }
    const d = g.getImageData(0, 0, 128, 128).data;
    let s2 = 0;
    for (let i = 0; i < d.length; i += 4) s2 += Math.max(d[i], d[i+1], d[i+2]) - Math.min(d[i], d[i+1], d[i+2]);
    return s2 / (d.length / 4);
  };
  const sigCv = (typeof document !== 'undefined') ? document.createElement('canvas') : null;
  const sigOf = (img) => {
    if (!sigCv) return '';
    sigCv.width = 8; sigCv.height = 8;
    const g = sigCv.getContext('2d');
    try { g.clearRect(0, 0, 8, 8); g.drawImage(img, 0, 0, 8, 8); } catch (e) { return ''; }
    const d = g.getImageData(0, 0, 8, 8).data;
    let out = '';
    for (let i = 0; i < d.length; i += 4) out += (d[i] >> 4).toString(16) + (d[i + 1] >> 4).toString(16) + (d[i + 2] >> 4).toString(16);
    return out;
  };
  const groups = [];
  let bestSat = -1, atlasImg = null;
  if (O.atlas) {
    // The atlas was handed in as the IMAGE: no probe, no saturation loop, no guessing which
    // texture is the shopfront. Take its meshes from the same byImage map the probe uses, so the
    // atlas-supplied run and the probed run see exactly the same meshes and produce the same
    // numbers. If the caller's object is not the identical image on the materials (a re-drawn
    // copy, a different canvas holding the same pixels), match it by an 8x8 pixel signature.
    atlasImg = O.atlas.image || O.atlas;
    bestSat = satOf(atlasImg);
    let meshes = byImage.get(atlasImg) || null;
    if (!meshes) {
      const want = sigOf(atlasImg);
      for (const [img, ms] of byImage) {
        if (want && sigOf(img) === want) { atlasImg = img; meshes = ms; bestSat = satOf(img); break; }
      }
    }
    if (!meshes) {
      meshes = [];
      scene.traverse(o => { const m = o.material && o.material.map;
        if (o.isMesh && m && m.image === atlasImg) meshes.push(o); });
    }
    if (!meshes.length) {
      // An atlas that no material in this scene samples corrects nothing and says nothing; that
      // silence is how a wrong image object reads as "already fine". Fail instead.
      return { ready: Promise.resolve({ stats: { error: 'atlas supplied but no mesh samples it', faces: 0, fixed: 0, atlasW: atlasImg.width, atlasH: atlasImg.height } }), dispose() {} };
    }
    groups.push({ img: atlasImg, meshes, sat: +bestSat.toFixed(1), w: atlasImg.width, h: atlasImg.height });
  } else {
    for (const [img, meshes] of byImage) {
      const sat = satOf(img);
      if (sat > bestSat) { bestSat = sat; atlasImg = img; }
      groups.push({ img, meshes, sat: +sat.toFixed(1), w: img.width, h: img.height });
    }
    if (O.atlasMode === 'shop') {
      // the probe picks the most saturated image; the shop pass wants only that one
      groups.length = 0;
      groups.push({ img: atlasImg, meshes: byImage.get(atlasImg) || [], sat: +bestSat.toFixed(1), w: atlasImg.width, h: atlasImg.height });
    }
  }
  if (!atlasImg) {
    return { ready: Promise.resolve({ stats: { error: 'no textured atlas', faces: 0, fixed: 0 } }), dispose() {} };
  }
  // A wrong `cols` does not fail, it quietly snaps every face to half a cell or two cells, which
  // reads as "no change" on a render. So assert it against the atlas' own geometry: the shop
  // cells are 256 wide by 512 tall (the spec), i.e. cell height is twice cell width. cols 8 or
  // cols 2 both break that on a 1024x1024 atlas, and so does any non-divisor.
  const cellWidthPx = atlasImg.width / O.cols;
  const cellHeightPx = atlasImg.height / O.rows;
  const tallCell = cellHeightPx === 2 * cellWidthPx;
  if (O.atlasMode === 'shop' && (!Number.isInteger(cellWidthPx) || !Number.isInteger(cellHeightPx)
      || (cellHeightPx !== 2 * cellWidthPx && cellWidthPx !== 2 * cellHeightPx))) {
    throw new Error('shop-uv: cols/rows do not match the atlas - atlas ' + atlasImg.width + 'x' + atlasImg.height
      + ', cols ' + O.cols + ' -> cell ' + cellWidthPx + ' wide, rows ' + O.rows + ' -> cell ' + cellHeightPx
      + ' tall; a shop cell is 2:1 either way (256x512 or 512x256)');
  }

  // ---------- 2. the street normal, from the road surface ----------
  let bestArea = -1, roadGeo = null;
  scene.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const g = o.geometry, P = g.attributes.position;
    if (P.count < 500) return;
    g.computeBoundingBox();
    const bb = g.boundingBox;
    const wx = bb.max.x - bb.min.x, dz = bb.max.z - bb.min.z, hy = bb.max.y - bb.min.y;
    if (hy > 0.6 || wx < O.roadMin || dz < O.roadMin) return;
    const a = wx * dz;
    if (a > bestArea) { bestArea = a; roadGeo = g; }
  });
  const roadPts = [];
  if (roadGeo) {
    const P = roadGeo.attributes.position;
    const st = Math.max(1, Math.floor(P.count / O.roadPts));
    for (let i = 0; i < P.count; i += st) roadPts.push([P.getX(i), P.getZ(i)]);
  }
  /* THE NEAREST ROAD POINT, FROM A GRID INSTEAD OF A SCAN. The scan was 2,504 points on every
     call and 49,228 calls: 123.3 million distance tests per mount. The grid holds the same points
     bucketed by cell and searches ring by ring, stopping when the next ring cannot hold anything
     closer ((r-1)*GRID is a lower bound on the distance to ring r). It returns the SAME point the
     scan returned, ties included: the scan keeps the lowest index on an equal distance, and so
     does this. Proven face by face, not asserted - see the equality harness. */
  const GRID = 20;                                  // metres per cell
  const roadGrid = new Map();                       // cell -> array of road point indices
  const cellKey = (gx, gz) => gx * 100003 + gz;
  for (let i = 0; i < roadPts.length; i++) {
    const k = cellKey(Math.floor(roadPts[i][0] / GRID), Math.floor(roadPts[i][1] / GRID));
    const a = roadGrid.get(k);
    if (a) a.push(i); else roadGrid.set(k, [i]);
  }
  const streetNormal = (fx, fz) => {
    if (!roadPts.length) return null;
    const cx = Math.floor(fx / GRID), cz = Math.floor(fz / GRID);
    let bi = -1, bx = 0, bz = 0, bd = Infinity;
    for (let r = 0; r <= 16; r++) {
      if (bi >= 0 && (r - 1) * GRID > Math.sqrt(bd)) break;
      for (let gx = cx - r; gx <= cx + r; gx++) {
        for (let gz = cz - r; gz <= cz + r; gz++) {
          if (Math.max(Math.abs(gx - cx), Math.abs(gz - cz)) !== r) continue;
          const a = roadGrid.get(cellKey(gx, gz));
          if (!a) continue;
          for (let j = 0; j < a.length; j++) {
            const i = a[j];
            const dx = roadPts[i][0] - fx, dz = roadPts[i][1] - fz;
            const d = dx * dx + dz * dz;
            if (d < bd || (d === bd && i < bi)) { bd = d; bi = i; bx = dx; bz = dz; }
          }
        }
      }
    }
    if (bi < 0) {
      /* no road point inside 16 cells: fall back to the scan so the result is never a null the
         old code would not have produced. Does not happen on the served build (roadPts cover the
         whole street) and is here so the change cannot turn a face into a skip. */
      for (let i = 0; i < roadPts.length; i++) {
        const dx = roadPts[i][0] - fx, dz = roadPts[i][1] - fz;
        const d = dx * dx + dz * dz;
        if (d < bd) { bd = d; bx = dx; bz = dz; }
      }
    }
    const L = Math.hypot(bx, bz) || 1;
    return [bx / L, bz / L];
  };

  // ---------- 3. the view: road-visible means inside this frustum ----------
  let frustum = null;
  if (O.view) {
    const cam = new THREE.PerspectiveCamera(O.view.fov || 72, 16 / 9, 0.5, 400);
    cam.position.set(O.view.pos[0], O.view.pos[1], O.view.pos[2]);
    cam.up.set(0, 1, 0);
    cam.lookAt(O.view.look[0], O.view.look[1], O.view.look[2]);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  }

  // ---------- 4. enumerate, measure, correct ----------
  // WORLD SPACE, not local. Geometry attributes are local to the mesh, and a mesh with a
  // rotation or a negative scale mirrors its art without changing any local u direction - the
  // stacked TAILORS/BAKERY boards read reversed on screen while the local test called them
  // forwards, which is exactly this bug. Every position and direction below goes through the
  // mesh's own matrixWorld.
  scene.updateMatrixWorld(true);
  const targets = [];
  for (const g of groups) for (const o of g.meshes) {
    if (!o.geometry || !o.geometry.attributes.uv) continue;
    targets.push(o);
  }

  /* A NUMERIC KEY INSTEAD OF THREE toFixed(2) STRINGS. 197,080 calls built roughly 600,000
     strings per mount, all allocating. This writes three integers into one shared array and
     allocates nothing; the rounding is the same hundredth, and the before/after uv diff over
     every written value is the proof that the grouping did not move. */
  const K = [0, 0, 0];
  const k3get = (m, x, y, z) => { const a = m.get(x); if (a === undefined) return undefined;
    const b = a.get(y); if (b === undefined) return undefined; return b.get(z); };
  const k3set = (m, x, y, z, v) => { let a = m.get(x); if (a === undefined) { a = new Map(); m.set(x, a); }
    let b = a.get(y); if (b === undefined) { b = new Map(); a.set(y, b); } b.set(z, v); };
  const quadKeyW = (P, i, o) => {
    const mw = o.matrixWorld.elements;
    const wx = (x, y, z) => mw[0]*x + mw[4]*y + mw[8]*z + mw[12];
    const wy = (x, y, z) => mw[1]*x + mw[5]*y + mw[9]*z + mw[13];
    const wz = (x, y, z) => mw[2]*x + mw[6]*y + mw[10]*z + mw[14];
    let bestLen = -1, bx = 0, by = 0, bz = 0;
    for (let e = 0; e < 3; e++) {
      const a = i + e, b = i + ((e + 1) % 3);
      const dx = P.getX(a) - P.getX(b), dy = P.getY(a) - P.getY(b), dz = P.getZ(a) - P.getZ(b);
      const len = dx * dx + dy * dy + dz * dz;
      if (len > bestLen) {
        bestLen = len;
        const mx = (P.getX(a) + P.getX(b)) / 2, my = (P.getY(a) + P.getY(b)) / 2, mz = (P.getZ(a) + P.getZ(b)) / 2;
        bx = wx(mx, my, mz); by = wy(mx, my, mz); bz = wz(mx, my, mz);
      }
    }
    K[0] = Math.round(bx * 100); K[1] = Math.round(by * 100); K[2] = Math.round(bz * 100);
  };
  const quadKey = (P, i) => {
    let bestLen = -1, bx = 0, by = 0, bz = 0;
    for (let e = 0; e < 3; e++) {
      const a = i + e, b = i + ((e + 1) % 3);
      const dx = P.getX(a) - P.getX(b), dy = P.getY(a) - P.getY(b), dz = P.getZ(a) - P.getZ(b);
      const len = dx * dx + dy * dy + dz * dz;
      if (len > bestLen) { bestLen = len; bx = (P.getX(a) + P.getX(b)) / 2; by = (P.getY(a) + P.getY(b)) / 2; bz = (P.getZ(a) + P.getZ(b)) / 2; }
    }
    K[0] = Math.round(bx * 100); K[1] = Math.round(by * 100); K[2] = Math.round(bz * 100);
  };

  const saved = [];
  let faces = 0, visible = 0, fwdBefore = 0, revBefore = 0, fixed = 0, fwdAfter = 0, revAfter = 0, skippedNoNormal = 0, seamMixed = 0;
  let windingUsed = 0, fallbackUsed = 0;
  const perMeshFixed = {};

  for (const o of targets) {
    const P = o.geometry.attributes.position, U = o.geometry.attributes.uv;
    const rx = (o.material.map.repeat && o.material.map.repeat.x) || 1;
    const mw = o.matrixWorld.elements;
    const wx = (x, y, z) => mw[0]*x + mw[4]*y + mw[8]*z + mw[12];
    const wy = (x, y, z) => mw[1]*x + mw[5]*y + mw[9]*z + mw[13];
    const wz = (x, y, z) => mw[2]*x + mw[6]*y + mw[10]*z + mw[14];
    /* THE QUAD'S OWN OUTWARD NORMAL, ONCE PER MESH. The u sign used to come from the nearest
       road vertex (streetNormal), which inverts wherever the nearest road sits BEHIND the wall -
       that is the 51.09 per cent. Outward is taken from the triangle winding against the mesh
       centroid: outward points away from the centroid. Deterministic, per quad, no side bit and
       no flip list. streetNormal stays as the fallback for a degenerate normal (a horizontal
       face has no xz component) and the counts of each are in stats. */
    let mcx = 0, mcz = 0;
    {
      let sx = 0, sz = 0, n = 0;
      for (let vi = 0; vi < P.count; vi++){ sx += wx(P.getX(vi), P.getY(vi), P.getZ(vi)); sz += wz(P.getX(vi), P.getY(vi), P.getZ(vi)); n++; }
      if (n){ mcx = sx / n; mcz = sz / n; }
    }
    const quads = new Map();      // quad key -> { uMin, uMax, rev, visible }
    for (let i = 0; i + 3 <= P.count; i += 3) {
      const ys = [wy(P.getX(i), P.getY(i), P.getZ(i)), wy(P.getX(i+1), P.getY(i+1), P.getZ(i+1)), wy(P.getX(i+2), P.getY(i+2), P.getZ(i+2))];
      /* THE SEAM STATISTIC IS GONE. This block built a string key for every triangle and kept a
         Map of it only to count seamMixed, which reads 0 on the served build and is read by
         nothing outside this module (checked: index.html reads stats.error, stats.cols and
         stats.fixed, and nothing else). seamMixed stays in stats as a constant 0 so any log
         parser that expects the field still finds it. */
      if (!O.allY && (Math.min(...ys) > O.yLow || Math.max(...ys) > O.yHigh)) continue;
      faces++;
      const fx = (wx(P.getX(i), P.getY(i), P.getZ(i)) + wx(P.getX(i+1), P.getY(i+1), P.getZ(i+1)) + wx(P.getX(i+2), P.getY(i+2), P.getZ(i+2))) / 3;
      const fz = (wz(P.getX(i), P.getY(i), P.getZ(i)) + wz(P.getX(i+1), P.getY(i+1), P.getZ(i+1)) + wz(P.getX(i+2), P.getY(i+2), P.getZ(i+2))) / 3;
      quadKeyW(P, i, o);
      const kx = K[0], ky = K[1], kz = K[2];
      const us = [U.getX(i), U.getX(i + 1), U.getX(i + 2)];
      let q = k3get(quads, kx, ky, kz);
      if (!q) {
        /* outward from the winding, away from the mesh centroid */
        let onx = 0, onz = 0, useWinding = false;
        if (O.quadNormal !== false){
          const p0x = wx(P.getX(i), P.getY(i), P.getZ(i)), p0y = wy(P.getX(i), P.getY(i), P.getZ(i)), p0z = wz(P.getX(i), P.getY(i), P.getZ(i));
          const p1x = wx(P.getX(i+1), P.getY(i+1), P.getZ(i+1)), p1y = wy(P.getX(i+1), P.getY(i+1), P.getZ(i+1)), p1z = wz(P.getX(i+1), P.getY(i+1), P.getZ(i+1));
          const p2x = wx(P.getX(i+2), P.getY(i+2), P.getZ(i+2)), p2y = wy(P.getX(i+2), P.getY(i+2), P.getZ(i+2)), p2z = wz(P.getX(i+2), P.getY(i+2), P.getZ(i+2));
          const a1x = p1x - p0x, a1y = p1y - p0y, a1z = p1z - p0z;
          const a2x = p2x - p0x, a2y = p2y - p0y, a2z = p2z - p0z;
          const nx3 = a1y * a2z - a1z * a2y;
          const nz3 = a1x * a2y - a1y * a2x;
          const hl = Math.hypot(nx3, nz3);
          if (hl > 1e-6){
            let hx = nx3 / hl, hz = nz3 / hl;
            /* MEASURED: THE CENTROID TEST IS THE BETTER RULE ON THIS BAND, AND THE WINDING IS NOT CONSISTENT.
               Facades measured 213 labels: untouched 45.5 per cent forward, centroid 63.8, winding-only
               48.4. So the winding varies across the band (49,996 triangles with no shared vertices),
               and orienting by the centroid does real work rather than adding noise. It is therefore
               ON by default again, and O.orientCentroid === false is the winding-only experiment for
               when the band is emitted as indexed geometry with consistent winding. The residue is a
               geometry defect: fix it there, not by choosing between two heuristics. OLD NOTE: 'Away from the centroid' is only
               correct for a convex footprint: on a concave or L-shaped building the centroid is not
               behind the face, so the test flips a correct winding normal into a wrong one. Measured
               on the candidate: 63.8 per cent forward with the centroid test, and the residue was
               exactly the shape a partial mis-orientation makes. Use the winding normal directly. */
            if (O.orientCentroid !== false && ((fx - mcx) * hx + (fz - mcz) * hz < 0)){ hx = -hx; hz = -hz; }
            onx = hx; onz = hz; useWinding = true;
          }
        }
        let sn = null;
        if (!useWinding){
          sn = streetNormal(fx, fz);
          if (!sn) { skippedNoNormal++; continue; }
        }
        // the world direction of increasing u, after the material's repeat
        let a = 0, b = 1, bd = Math.abs(us[1] - us[0]);
        for (const pr of [[0, 2], [1, 2]]) {
          const d = Math.abs(us[pr[1]] - us[pr[0]]);
          if (d > bd) { bd = d; a = pr[0]; b = pr[1]; }
        }
        const sgn = us[b] > us[a] ? 1 : -1;
        let dux = (wx(P.getX(i+b), P.getY(i+b), P.getZ(i+b)) - wx(P.getX(i+a), P.getY(i+a), P.getZ(i+a))) * sgn;
        let duz = (wz(P.getX(i+b), P.getY(i+b), P.getZ(i+b)) - wz(P.getX(i+a), P.getY(i+a), P.getZ(i+a))) * sgn;
        if (rx < 0) { dux = -dux; duz = -duz; }
        const rightX = useWinding ? onz : sn[1], rightZ = useWinding ? -onx : -sn[0];  // cross(up, outward)
        const rev = (dux * rightX + duz * rightZ) < 0;
        if (useWinding) windingUsed++; else fallbackUsed++;
        const vis = frustum ? frustum.containsPoint(V(fx, (ys[0] + ys[1] + ys[2]) / 3, fz)) : true;
        q = { uMin: Math.min(...us), uMax: Math.max(...us), rev, vis };
        k3set(quads, kx, ky, kz, q);
      } else {
        q.uMin = Math.min(q.uMin, us[0], us[1], us[2]);
        q.uMax = Math.max(q.uMax, us[0], us[1], us[2]);
      }
    }
    for (const q of quads.values()) {
      if (q.vis) {
        visible++;
        if (q.rev) revBefore++; else fwdBefore++;
      }
    }
    if (!O.dryRun) {
      let dirty = false;
      const savedBefore = saved.length;
      for (let i = 0; i + 3 <= P.count; i += 3) {
        const ys = [wy(P.getX(i), P.getY(i), P.getZ(i)), wy(P.getX(i+1), P.getY(i+1), P.getZ(i+1)), wy(P.getX(i+2), P.getY(i+2), P.getZ(i+2))];
        if (!O.allY && (Math.min(...ys) > O.yLow || Math.max(...ys) > O.yHigh)) continue;
        quadKeyW(P, i, o);
        const q = k3get(quads, K[0], K[1], K[2]);
        if (!q) continue;
        if (O.visibleOnly && !q.vis) continue;
        if (!q.rev && !O.cellAlign) continue;
        const span = q.uMax - q.uMin;
        let tMin = q.uMin, target = span;
        if (O.cellAlign && span > 1e-6) {
          const cells = Math.max(1, Math.min(O.cols, Math.round(span * O.cols)));
          target = cells / O.cols;
          tMin = Math.round(q.uMin * O.cols) / O.cols;
        }
        for (let m2 = 0; m2 < 3; m2++) {
          const u0 = U.getX(i + m2);
          const uf = q.rev ? (q.uMin + q.uMax - u0) : u0;
          const un = (O.cellAlign && span > 1e-6) ? (tMin + (uf - q.uMin) / span * target) : uf;
          if (un === u0) continue;
          saved.push([U, i + m2, u0]);
          U.setX(i + m2, un);
        }
        fixed++;
      }
      // Only mark the attribute dirty when a uv value actually moved. A second mount finds every
      // quad forwards and already on a cell boundary, writes nothing, and must not re-upload.
      if (saved.length > savedBefore) dirty = true;
      if (dirty) U.needsUpdate = true;
    }
  }
  // after: re-measure the road-visible quads with the same rule
  if (!O.dryRun) {
    for (const o of targets) {
      const P = o.geometry.attributes.position, U = o.geometry.attributes.uv;
      const rx = (o.material.map.repeat && o.material.map.repeat.x) || 1;
      const mw2 = o.matrixWorld.elements;
      const wx = (x, y, z) => mw2[0]*x + mw2[4]*y + mw2[8]*z + mw2[12];
      const wy = (x, y, z) => mw2[1]*x + mw2[5]*y + mw2[9]*z + mw2[13];
      const wz = (x, y, z) => mw2[2]*x + mw2[6]*y + mw2[10]*z + mw2[14];
      const seen = new Map();   // numeric triple key, see k3get/k3set
      /* THE VERIFY PASS MUST USE THE SAME RULE AS THE FLIP. It re-derived the sign from the street
         normal, so with the sign now taken from the quad's own outward normal it counted every
         winding-corrected quad as reversed and the module's own gate threw it out - revAfter
         12,762 of 24,614 on a run where the flip had been applied. Same rule on both sides. */
      let vcx = 0, vcz = 0;
      {
        let sx = 0, sz = 0, n = 0;
        for (let vi = 0; vi < P.count; vi++){ sx += wx(P.getX(vi), P.getY(vi), P.getZ(vi)); sz += wz(P.getX(vi), P.getY(vi), P.getZ(vi)); n++; }
        if (n){ vcx = sx / n; vcz = sz / n; }
      }
      for (let i = 0; i + 3 <= P.count; i += 3) {
        const ysA = [wy(P.getX(i), P.getY(i), P.getZ(i)), wy(P.getX(i+1), P.getY(i+1), P.getZ(i+1)), wy(P.getX(i+2), P.getY(i+2), P.getZ(i+2))];
        if (!O.allY && (Math.min(...ysA) > O.yLow || Math.max(...ysA) > O.yHigh)) continue;
        const fx = (wx(P.getX(i), P.getY(i), P.getZ(i)) + wx(P.getX(i+1), P.getY(i+1), P.getZ(i+1)) + wx(P.getX(i+2), P.getY(i+2), P.getZ(i+2))) / 3;
        const fz = (wz(P.getX(i), P.getY(i), P.getZ(i)) + wz(P.getX(i+1), P.getY(i+1), P.getZ(i+1)) + wz(P.getX(i+2), P.getY(i+2), P.getZ(i+2))) / 3;
        quadKeyW(P, i, o);
        if (k3get(seen, K[0], K[1], K[2]) !== undefined) continue;
        k3set(seen, K[0], K[1], K[2], 1);
        if (frustum && !frustum.containsPoint(V(fx, (ysA[0] + ysA[1] + ysA[2]) / 3, fz))) continue;
        let vrx = 0, vrz = 0, haveW = false;
        if (O.quadNormal !== false){
          const q0x = wx(P.getX(i), P.getY(i), P.getZ(i)), q0y = wy(P.getX(i), P.getY(i), P.getZ(i)), q0z = wz(P.getX(i), P.getY(i), P.getZ(i));
          const q1x = wx(P.getX(i+1), P.getY(i+1), P.getZ(i+1)), q1y = wy(P.getX(i+1), P.getY(i+1), P.getZ(i+1)), q1z = wz(P.getX(i+1), P.getY(i+1), P.getZ(i+1));
          const q2x = wx(P.getX(i+2), P.getY(i+2), P.getZ(i+2)), q2y = wy(P.getX(i+2), P.getY(i+2), P.getZ(i+2)), q2z = wz(P.getX(i+2), P.getY(i+2), P.getZ(i+2));
          const b1x = q1x - q0x, b1y = q1y - q0y, b1z = q1z - q0z;
          const b2x = q2x - q0x, b2y = q2y - q0y, b2z = q2z - q0z;
          const vnx = b1y * b2z - b1z * b2y, vnz = b1x * b2y - b1y * b2x;
          const vl = Math.hypot(vnx, vnz);
          if (vl > 1e-6){
            let hx = vnx / vl, hz = vnz / vl;
            if (O.orientCentroid !== false && ((fx - vcx) * hx + (fz - vcz) * hz < 0)){ hx = -hx; hz = -hz; }
            vrx = hz; vrz = -hx; haveW = true;
          }
        }
        let sn = null;
        if (!haveW){ sn = streetNormal(fx, fz); if (!sn) continue; }
        const us = [U.getX(i), U.getX(i + 1), U.getX(i + 2)];
        let a = 0, b = 1, bd = Math.abs(us[1] - us[0]);
        for (const pr of [[0, 2], [1, 2]]) {
          const d = Math.abs(us[pr[1]] - us[pr[0]]);
          if (d > bd) { bd = d; a = pr[0]; b = pr[1]; }
        }
        if (bd < 1e-6) continue;
        const sgn = us[b] > us[a] ? 1 : -1;
        let dux = (wx(P.getX(i+b), P.getY(i+b), P.getZ(i+b)) - wx(P.getX(i+a), P.getY(i+a), P.getZ(i+a))) * sgn;
        let duz = (wz(P.getX(i+b), P.getY(i+b), P.getZ(i+b)) - wz(P.getX(i+a), P.getY(i+a), P.getZ(i+a))) * sgn;
        if (rx < 0) { dux = -dux; duz = -duz; }
        const rrX = haveW ? vrx : sn[1], rrZ = haveW ? vrz : -sn[0];
        if ((dux * rrX + duz * rrZ) < 0) revAfter++; else fwdAfter++;
      }
    }
  }

  // ---------- 6. the shop opening: one interior cell per shop, at a fixed world scale ----------
  // MEASURED ON BUILD 81, by running the page and reading the atlas pixels: every ground-band
  // face samples a 256x256 patch, and every one of them is CLADDING. Eleven of the sixteen door
  // faces read rgb 209/201/182 at a standard deviation of 5.2 to 5.5 - one colour - and the five
  // that read tan are sampling the name-board patch row above the interiors. The atlas' own
  // interior art is the last patch row and NOTHING in the scene sampled it: four painted cells,
  // unused, while every shopfront in the map was a cream wash.
  //
  // So the opening is pointed at it, and it is pointed at it AT A FIXED WORLD SCALE. One patch is
  // cellWidthPx wide, and pxPerMetre says how many pixels the art was painted per metre, so a
  // patch covers a known number of metres: 3.25 on the 4x6 atlas, 6.50 after the 2x12 re-cut. A
  // shop then samples a CENTRED SLICE of the patch as wide as its own frontage, and v comes from
  // world height. Nothing is stretched at any width: horizontal and vertical are both pxPerMetre.
  // Stretching the whole patch across the frontage is what made a 1.37 m shop 2.37x anisotropic
  // on the 4x6 atlas and would make it 4.74x on the 2x12 one.
  //
  // Where two doors share one wall face - BDR-108/109, 239/242 and 258/260/261 all do - the face
  // is split between them, each taking its own part with its own slice, so they do not share a
  // picture. Nothing else in the scene is touched: the cladding above, the boards and the upper
  // storeys keep the mapping they had.
  const interiorStats = { shops: 0, faces: 0, written: 0, missed: [], split: [], slices: {} };
  if (O.groundInterior && O.atlasMode === 'shop') {
    // one patch is a square cell on the 4x6 atlas and a whole cell on the 2x12 one; the interiors
    // are the LAST patch row either way
    const patchH = tallCell ? 1 / (O.rows * 2) : 1 / O.rows;
    const patchW = 1 / O.cols;
    const vLo = 0, vHi = patchH;
    const cellWorldW = cellWidthPx / O.pxPerMetre;
    const vFloor = vLo + patchH * 0.22, vCeil = vLo + patchH * 0.99;
    const quads = [];
    for (const o of targets) {
      const P = o.geometry.attributes.position, U = o.geometry.attributes.uv, idx = o.geometry.index;
      if (!U) continue;
      const mw3 = o.matrixWorld.elements;
      const wx3 = (x, y, z) => mw3[0]*x + mw3[4]*y + mw3[8]*z + mw3[12];
      const wy3 = (x, y, z) => mw3[1]*x + mw3[5]*y + mw3[9]*z + mw3[13];
      const wz3 = (x, y, z) => mw3[2]*x + mw3[6]*y + mw3[10]*z + mw3[14];
      const n3 = idx ? idx.count : P.count;
      const by = new Map();
      for (let i = 0; i + 3 <= n3; i += 3) {
        const v = [idx ? idx.getX(i) : i, idx ? idx.getX(i + 1) : i + 1, idx ? idx.getX(i + 2) : i + 2];
        const ys = v.map(k => wy3(P.getX(k), P.getY(k), P.getZ(k)));
        const y0 = Math.min(...ys), y1 = Math.max(...ys);
        if (y0 > 0.6 || y1 < 2.9) continue;
        const xs = v.map(k => wx3(P.getX(k), P.getY(k), P.getZ(k)));
        const zs = v.map(k => wz3(P.getX(k), P.getY(k), P.getZ(k)));
        const key = [Math.min(...xs).toFixed(2), Math.max(...xs).toFixed(2), Math.min(...zs).toFixed(2),
                     Math.max(...zs).toFixed(2), y0.toFixed(2), y1.toFixed(2)].join(',');
        let q = by.get(key);
        if (!q) {
          q = { idx: [], x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), U, P, wy3, wx3, wz3 };
          by.set(key, q);
        }
        for (const k of v) q.idx.push(k);
      }
      for (const q of by.values()) quads.push(q);
    }
    const faceDoors = new Map();
    for (const d of DOORS) {
      const fx = d.fascia[0], fz = d.fascia[1];
      const near = quads
        .filter(q => fx >= q.x0 - 0.5 && fx <= q.x1 + 0.5 && fz >= q.z0 - 0.5 && fz <= q.z1 + 0.5)
        .map(q => ({ q, dist: Math.hypot((q.x0 + q.x1) / 2 - fx, (q.z0 + q.z1) / 2 - fz) }))
        .sort((a, b) => a.dist - b.dist);
      if (!near.length) { interiorStats.missed.push(d.id); continue; }
      const q = near[0].q;
      if (!faceDoors.has(q)) faceDoors.set(q, []);
      faceDoors.get(q).push(d);
    }
    const colOf = (d) => (O.interiorSlots && O.interiorSlots[d.id] != null)
      ? O.interiorSlots[d.id] % O.cols
      : (parseInt(String(d.id).slice(4), 10) || 0) % O.cols;
    for (const [q, ds] of faceDoors) {
      const alongX = (q.x1 - q.x0) >= (q.z1 - q.z0);
      const lo = alongX ? q.x0 : q.z0, hi = alongX ? q.x1 : q.z1, span = hi - lo;
      if (span < 1e-6) continue;
      ds.sort((a, b) => (alongX ? a.stand[0] - b.stand[0] : a.stand[1] - b.stand[1]));
      const nD = ds.length;
      if (nD > 1) interiorStats.split.push(ds.map(d => d.id).join('+'));
      for (const k of q.idx) {
        const at = alongX ? q.wx3(q.P.getX(k), q.P.getY(k), q.P.getZ(k)) : q.wz3(q.P.getX(k), q.P.getY(k), q.P.getZ(k));
        const t = Math.min(1, Math.max(0, (at - lo) / span));
        const part = Math.min(nD - 1, Math.floor(t * nD));
        const local = Math.min(1, Math.max(0, t * nD - part));
        const hh = Math.min(1, Math.max(0, (q.wy3(q.P.getX(k), q.P.getY(k), q.P.getZ(k)) - O.shopFloor) / (O.shopCeil - O.shopFloor)));
        // each door owns a PART of the face, and its own CELL: the part only decides which door a
        // vertex belongs to, it must NOT divide the cell, or two doors on one face each get half a
        // patch and the art is stretched 2x. The slice is the frontage width at the painted scale.
        const sliceW = patchW * Math.min(1, (ds[part].shopfront_m || 0) / cellWorldW);
        const uStart = colOf(ds[part]) * patchW + (patchW - sliceW) / 2;
        saved.push([q.U, k, q.U.getX(k)]); q.U.setX(k, uStart + local * sliceW);
        saved.push([q.U, k, q.U.getY(k)]); q.U.setY(k, vFloor + hh * (vCeil - vFloor));
        interiorStats.written++;
      }
      q.U.needsUpdate = true;
      interiorStats.shops += nD;
      interiorStats.faces += 1;
      for (const d of ds) {
        interiorStats.slices[d.id] = +((patchW * Math.min(1, (d.shopfront_m || 0) / cellWorldW))
          * atlasImg.width).toFixed(0);
      }
    }
  }

  const stats = {
    atlasSat: +bestSat.toFixed(1), meshes: targets.length, faces, visible,
    atlasW: atlasImg.width, atlasH: atlasImg.height, cols: O.cols, rows: O.rows, cellWidthPx, cellHeightPx,
    groups: groups.map(g => ({ w: g.w, h: g.h, sat: g.sat, meshes: g.meshes.length })),
    fwdBefore, revBefore, fixed, written: saved.length, fwdAfter, revAfter,
    skippedNoNormal, roadPts: roadPts.length, seamMixed, windingUsed, fallbackUsed,
    interior: interiorStats,
    ms: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0),
  };
  return {
    ready: Promise.resolve({ stats }),
    stats,
    dispose() {
      for (let i = saved.length - 1; i >= 0; i--) saved[i][0].setX(saved[i][1], saved[i][2]);
      for (const o of targets) { const U = o.geometry.attributes.uv; if (U) U.needsUpdate = true; }
    },
  };
}