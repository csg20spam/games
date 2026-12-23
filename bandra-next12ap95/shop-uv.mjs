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
  if (O.atlasMode === 'shop' && (!Number.isInteger(cellWidthPx) || !Number.isInteger(cellHeightPx) || cellHeightPx !== 2 * cellWidthPx)) {
    throw new Error('shop-uv: cols/rows do not match the atlas - atlas ' + atlasImg.width + 'x' + atlasImg.height
      + ', cols ' + O.cols + ' -> cell ' + cellWidthPx + ' wide, rows ' + O.rows + ' -> cell ' + cellHeightPx
      + ' tall; the shop cells are 256x512, so cell height must be twice cell width');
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
  const streetNormal = (fx, fz) => {
    if (!roadPts.length) return null;
    let bx = 0, bz = 0, bd = Infinity;
    for (let i = 0; i < roadPts.length; i++) {
      const dx = roadPts[i][0] - fx, dz = roadPts[i][1] - fz;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bx = dx; bz = dz; }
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
    return bx.toFixed(2) + ',' + by.toFixed(2) + ',' + bz.toFixed(2);
  };
  const quadKey = (P, i) => {
    let bestLen = -1, bx = 0, by = 0, bz = 0;
    for (let e = 0; e < 3; e++) {
      const a = i + e, b = i + ((e + 1) % 3);
      const dx = P.getX(a) - P.getX(b), dy = P.getY(a) - P.getY(b), dz = P.getZ(a) - P.getZ(b);
      const len = dx * dx + dy * dy + dz * dz;
      if (len > bestLen) { bestLen = len; bx = (P.getX(a) + P.getX(b)) / 2; by = (P.getY(a) + P.getY(b)) / 2; bz = (P.getZ(a) + P.getZ(b)) / 2; }
    }
    return bx.toFixed(2) + ',' + by.toFixed(2) + ',' + bz.toFixed(2);
  };

  const saved = [];
  let faces = 0, visible = 0, fwdBefore = 0, revBefore = 0, fixed = 0, fwdAfter = 0, revAfter = 0, skippedNoNormal = 0, seamMixed = 0;
  const bandSeen = new Map();     // quad key -> band membership of its triangles
  const perMeshFixed = {};

  for (const o of targets) {
    const P = o.geometry.attributes.position, U = o.geometry.attributes.uv;
    const rx = (o.material.map.repeat && o.material.map.repeat.x) || 1;
    const mw = o.matrixWorld.elements;
    const wx = (x, y, z) => mw[0]*x + mw[4]*y + mw[8]*z + mw[12];
    const wy = (x, y, z) => mw[1]*x + mw[5]*y + mw[9]*z + mw[13];
    const wz = (x, y, z) => mw[2]*x + mw[6]*y + mw[10]*z + mw[14];
    const quads = new Map();      // quad key -> { uMin, uMax, rev, visible }
    for (let i = 0; i + 3 <= P.count; i += 3) {
      const ys = [wy(P.getX(i), P.getY(i), P.getZ(i)), wy(P.getX(i+1), P.getY(i+1), P.getZ(i+1)), wy(P.getX(i+2), P.getY(i+2), P.getZ(i+2))];
      if (!O.allY) {
        const inBand = !(Math.min(...ys) > O.yLow || Math.max(...ys) > O.yHigh);
        const kk = o.uuid + ':' + quadKeyW(P, i, o);
        const prev = bandSeen.get(kk);
        if (prev === undefined) bandSeen.set(kk, inBand);
        else if (prev !== inBand) { seamMixed++; bandSeen.set(kk, inBand); }
      }
      if (!O.allY && (Math.min(...ys) > O.yLow || Math.max(...ys) > O.yHigh)) continue;
      faces++;
      const fx = (wx(P.getX(i), P.getY(i), P.getZ(i)) + wx(P.getX(i+1), P.getY(i+1), P.getZ(i+1)) + wx(P.getX(i+2), P.getY(i+2), P.getZ(i+2))) / 3;
      const fz = (wz(P.getX(i), P.getY(i), P.getZ(i)) + wz(P.getX(i+1), P.getY(i+1), P.getZ(i+1)) + wz(P.getX(i+2), P.getY(i+2), P.getZ(i+2))) / 3;
      const k = quadKeyW(P, i, o);
      const us = [U.getX(i), U.getX(i + 1), U.getX(i + 2)];
    const fN = (() => {
      const a = [wx(P.getX(i), P.getY(i), P.getZ(i)), wy(P.getX(i), P.getY(i), P.getZ(i)), wz(P.getX(i), P.getY(i), P.getZ(i))];
      const b = [wx(P.getX(i+1), P.getY(i+1), P.getZ(i+1)), wy(P.getX(i+1), P.getY(i+1), P.getZ(i+1)), wz(P.getX(i+1), P.getY(i+1), P.getZ(i+1))];
      const c = [wx(P.getX(i+2), P.getY(i+2), P.getZ(i+2)), wy(P.getX(i+2), P.getY(i+2), P.getZ(i+2)), wz(P.getX(i+2), P.getY(i+2), P.getZ(i+2))];
      const e1 = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], e2 = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
      let nx = e1[1]*e2[2]-e1[2]*e2[1], ny = e1[2]*e2[0]-e1[0]*e2[2], nz = e1[0]*e2[1]-e1[1]*e2[0];
      const L = Math.hypot(nx, ny, nz) || 1; return [nx/L, ny/L, nz/L];
    })();
      let q = quads.get(k);
      if (!q) {
        const sn = streetNormal(fx, fz);
        if (!sn) { skippedNoNormal++; continue; }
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
        const rightX = fN[2], rightZ = -fN[0];     // cross(up, face normal)
        const rev = (dux * rightX + duz * rightZ) < 0;
        const vis = frustum ? frustum.containsPoint(V(fx, (ys[0] + ys[1] + ys[2]) / 3, fz)) : true;
        q = { uMin: Math.min(...us), uMax: Math.max(...us), rev, vis };
        quads.set(k, q);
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
        const q = quads.get(quadKeyW(P, i, o));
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
      const seen = new Set();
      for (let i = 0; i + 3 <= P.count; i += 3) {
        const ysA = [wy(P.getX(i), P.getY(i), P.getZ(i)), wy(P.getX(i+1), P.getY(i+1), P.getZ(i+1)), wy(P.getX(i+2), P.getY(i+2), P.getZ(i+2))];
        if (!O.allY && (Math.min(...ysA) > O.yLow || Math.max(...ysA) > O.yHigh)) continue;
        const fx = (wx(P.getX(i), P.getY(i), P.getZ(i)) + wx(P.getX(i+1), P.getY(i+1), P.getZ(i+1)) + wx(P.getX(i+2), P.getY(i+2), P.getZ(i+2))) / 3;
        const fz = (wz(P.getX(i), P.getY(i), P.getZ(i)) + wz(P.getX(i+1), P.getY(i+1), P.getZ(i+1)) + wz(P.getX(i+2), P.getY(i+2), P.getZ(i+2))) / 3;
        const k = quadKeyW(P, i, o);
        if (seen.has(k)) continue;
        seen.add(k);
        if (frustum && !frustum.containsPoint(V(fx, (ysA[0] + ysA[1] + ysA[2]) / 3, fz))) continue;
        const sn = streetNormal(fx, fz);
        if (!sn) continue;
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
        const _a = [wx(P.getX(i), P.getY(i), P.getZ(i)), wy(P.getX(i), P.getY(i), P.getZ(i)), wz(P.getX(i), P.getY(i), P.getZ(i))];
        const _b = [wx(P.getX(i+1), P.getY(i+1), P.getZ(i+1)), wy(P.getX(i+1), P.getY(i+1), P.getZ(i+1)), wz(P.getX(i+1), P.getY(i+1), P.getZ(i+1))];
        const _c = [wx(P.getX(i+2), P.getY(i+2), P.getZ(i+2)), wy(P.getX(i+2), P.getY(i+2), P.getZ(i+2)), wz(P.getX(i+2), P.getY(i+2), P.getZ(i+2))];
        const _e1 = [_b[0]-_a[0], _b[1]-_a[1], _b[2]-_a[2]], _e2 = [_c[0]-_a[0], _c[1]-_a[1], _c[2]-_a[2]];
        let _nx = _e1[1]*_e2[2]-_e1[2]*_e2[1], _nz = _e1[0]*_e2[1]-_e1[1]*_e2[0];
        const _ny = _e1[2]*_e2[0]-_e1[0]*_e2[2];
        const _L = Math.hypot(_nx, _ny, _nz) || 1; _nx/=_L; _nz/=_L;
        if ((dux * _nz + duz * (-_nx)) < 0) revAfter++; else fwdAfter++;
      }
    }
  }

  const stats = {
    atlasSat: +bestSat.toFixed(1), meshes: targets.length, faces, visible,
    atlasW: atlasImg.width, atlasH: atlasImg.height, cols: O.cols, rows: O.rows, cellWidthPx, cellHeightPx,
    groups: groups.map(g => ({ w: g.w, h: g.h, sat: g.sat, meshes: g.meshes.length })),
    fwdBefore, revBefore, fixed, written: saved.length, fwdAfter, revAfter,
    skippedNoNormal, roadPts: roadPts.length, seamMixed,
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
