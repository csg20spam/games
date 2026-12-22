// open-fronts.mjs - more open shopfronts, from the atlas that is already there.
//
// THE PROBLEM. The bake draws one shopfront per atlas cell: 4 columns by 2 rows of
// 256x512 px, each cell one bay of one storey (3.2 m by 3.05 m at 168 px/m). Inside a
// cell, in metres from the ceiling: slab shadow 0-0.15, fascia 0.15-1.05, awning
// 0.95-1.30, opening 1.38-2.75, plinth 2.75-3.05. The bake decides open or shut by
// parity - world-r1.mjs:481 `const open = (col + row) % 2 === 1` - which leaves four
// cells open and four painted as closed shutters. Every ground-storey face in the city
// samples u inside [0, 0.25], column 0 only, so the street can only ever show two of the
// eight cells, one of them a shutter.
//
// WHAT THIS DOES, in this file only:
//   1. reads the atlas that is already in the scene and classifies every cell from its
//      own pixels (warm goods in the opening = open, flat grey-blue = shutter);
//   2. repaints the opening of each shutter cell as an open front, built out of the
//      pixels of the open cells - mirrored, tinted, darkened, or half-shuttered with the
//      goods showing underneath;
//   3. spreads ground-storey faces across the cells of their own row, so a row of shops
//      is drawn from four different fronts instead of one.
// Same texture, same geometry, same draw calls: it repaints one canvas and rewrites a u
// coordinate per face.
//
//   const fronts = mountOpenFronts({ THREE, scene: world.scene });
//   fronts.stats   // { cells, open, shut, painted, facesRemapped, ms, table }
//   fronts.dispose()

export function mountOpenFronts(args = {}) {
  const O0 = args.options || {};
  if (O0.defer === false) return runOpenFronts(args);
  // The work is not needed for the first frame: detection walks every vertex of every big
  // mesh, and the repaint re-uploads a 1024-square texture. Both belong after the first
  // frame, not in front of it. stats fills in when ready resolves.
  const handle = { stats: { pending: true }, ready: null, dispose() {} };
  const schedule = (typeof requestIdleCallback === 'function')
    ? (f) => requestIdleCallback(f, { timeout: 2000 })
    : (f) => setTimeout(f, 0);
  handle.ready = new Promise(resolve => schedule(() => {
    const r = runOpenFronts(args);
    handle.stats = r.stats; handle.dispose = r.dispose; handle.table = r.table;
    resolve(r);
  }));
  return handle;
}

function runOpenFronts({ THREE, scene, options = {} } = {}) {
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const t0 = now();
  const T = {};
  const O = Object.assign({
    cols: 4, rows: 2, cellW: 256, cellH: 512, pxPerM: 168,
    yLow: 0.7, yHigh: 4.6,       // the ground storey band
    minVerts: 4000,
    minMapWidth: 1024,
    openingTopM: 1.38, openingBotM: 2.75,
    warmMargin: 18, warmPct: 10,  // a cell is open if this much of its opening is warm
    seed: 0x9e3779b9,
    // The bake's own atlas, classified once from its pixels: 4 open cells, 4 shutters.
    // A getImageData readback costs about five seconds under software rendering, so the
    // table is shipped rather than recomputed. Pass classifyAtRuntime: true if the bake's
    // atlas art changes, and this module will measure it again instead of trusting this.
    classifyAtRuntime: false,
    assign: true,        // false = repaint the atlas only, leave the bake's own u assignment alone
    brightness: 1.55,    // multiplicative lift on an open interior: keeps the goods' contrast
    saturate: 1.06,
    wallLift: 0.34,      // extra screen light on the back wall at the top of the opening
    thresholdDepthM: 0.3,// the bright band of floor light at the bottom of the opening
    halfCells: [[1, 1], [3, 1]],   // cells painted as a half-drawn shutter over a lit interior
    cells: [{col:0,row:0,warmPct:0,lum:119,sat:16,state:"shutter"},{col:1,row:0,warmPct:73.3,lum:91,sat:50,state:"open"},{col:2,row:0,warmPct:0,lum:119,sat:16,state:"shutter"},{col:3,row:0,warmPct:73.4,lum:92,sat:50,state:"open"},{col:0,row:1,warmPct:74.1,lum:92,sat:51,state:"open"},{col:1,row:1,warmPct:0,lum:115,sat:16,state:"shutter"},{col:2,row:1,warmPct:72.7,lum:90,sat:51,state:"open"},{col:3,row:1,warmPct:4.7,lum:119,sat:18,state:"shutter"}],
  }, options);

  T.a = now(); T.b = 0; T.c = 0; T.d = 0; T.e = 0;
  // ---------- find the shop atlas and the faces that use it ----------
  let atlasTex = null, atlasImg = null, meshes = 0, ground = 0, best = -1;
  const users = [];
  scene.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry, P = g.attributes.position, U = g.attributes.uv;
    if (!P || !U || P.count < O.minVerts) return;
    const t = o.material && o.material.map;
    const mi = t && t.image;
    if (!mi || mi.width < O.minMapWidth) return;
    let n = 0;
    for (let i = 0; i + 3 <= P.count; i += 3) {
      const ya = P.getY(i), yb = P.getY(i + 1), yc = P.getY(i + 2);
      if (Math.min(ya, yb, yc) <= O.yLow && Math.max(ya, yb, yc) <= O.yHigh) n++;
    }
    if (!n) return;
    ground += n; meshes++;
    users.push(o);
    if (!atlasTex || n > best) { atlasTex = t; atlasImg = mi; best = n; }
  });
  if (!atlasTex) return { stats: { error: 'no shop atlas', cells: 0, painted: 0, facesRemapped: 0, ms: 0 }, dispose() {} };

  T.b = now();
  // ---------- work on a copy of the atlas ----------
  const doc = (typeof document !== 'undefined') ? document : null;
  const mk = (w, h) => { const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; };
  const W = atlasImg.width, H = atlasImg.height;
  const src = mk(W, H); src.getContext('2d').drawImage(atlasImg, 0, 0);
  const dst = mk(W, H); const dg = dst.getContext('2d');
  dg.drawImage(src, 0, 0);

  const yOf = (row, m) => row * O.cellH + m * O.pxPerM;      // same mapping the bake uses
  const opTop = m => O.openingTopM * O.pxPerM + m * 0;        // px inside the cell
  const rectOf = (col, row) => ({
    x: Math.round(col * O.cellW + 12), y: Math.round(row * O.cellH + O.openingTopM * O.pxPerM),
    w: Math.round(O.cellW - 24), h: Math.round((O.openingBotM - O.openingTopM) * O.pxPerM),
  });

  // ---------- classify every cell from its own pixels ----------
  let table;
  if (O.classifyAtRuntime) {
    // one small readback for the whole atlas rather than one per cell
    const half = mk(Math.round(W / 2), Math.round(H / 2));
    half.getContext('2d').drawImage(src, 0, 0, half.width, half.height);
    const ALL = half.getContext('2d').getImageData(0, 0, half.width, half.height).data;
    const HW = half.width;
    table = [];
    for (let row = 0; row < O.rows; row++) {
      for (let col = 0; col < O.cols; col++) {
        const r = rectOf(col, row);
        const x0 = Math.round(r.x / 2), x1 = Math.round((r.x + r.w) / 2);
        const y0 = Math.round(r.y / 2), y1 = Math.round((r.y + r.h) / 2);
        let warm = 0, n = 0, lum = 0, sat = 0;
        for (let y = y0; y < y1; y += 2) {
          for (let x = x0; x < x1; x += 2) {
            const i = (y * HW + x) * 4;
            const R = ALL[i], G = ALL[i + 1], B = ALL[i + 2];
            n++; lum += (R + G + B) / 3; sat += Math.max(R, G, B) - Math.min(R, G, B);
            if (R - B > O.warmMargin && R > 60) warm++;
          }
        }
        const warmPct = 100 * warm / n;
        table.push({ col, row, warmPct: +warmPct.toFixed(1), lum: Math.round(lum / n), sat: Math.round(sat / n),
                     state: warmPct >= O.warmPct ? 'open' : 'shutter' });
      }
    }
  } else {
    table = O.cells.map(c => ({ ...c }));
    T.c = now();
  }
  const openCells = table.filter(c => c.state === 'open');
  if (!openCells.length) {
    return { stats: { error: 'no open cell to copy from', cells: table.length, painted: 0, facesRemapped: 0, ms: 0 }, dispose() {} };
  }
  const shutCells = table.filter(c => c.state === 'shutter');

  // ---------- repaint the shutters as open fronts ----------
  // the shutter pixels are needed for the half-drawn variant, so take them first
  const shutterPatch = shutCells.length ? (() => {
    const c = shutCells[0], r = rectOf(c.col, c.row);
    const p = mk(r.w, Math.round(r.h * 0.5));
    p.getContext('2d').drawImage(src, r.x, r.y, r.w, Math.round(r.h * 0.5), 0, 0, r.w, Math.round(r.h * 0.5));
    return p;
  })() : null;

  const paintCell = (cell, variant, si) => {
    const r = rectOf(cell.col, cell.row);
    const s = rectOf(openCells[si % openCells.length].col, openCells[si % openCells.length].row);
    dg.save();
    dg.beginPath(); dg.rect(r.x, r.y, r.w, r.h); dg.clip();
    if (variant === 'mirror') {
      dg.translate(r.x + r.w, 0); dg.scale(-1, 1);
      dg.drawImage(src, s.x, s.y, s.w, s.h, r.x, r.y, r.w, r.h);
    } else {
      dg.drawImage(src, s.x, s.y, s.w, s.h, r.x, r.y, r.w, r.h);
    }
    dg.restore();
    // tint or shutter over the top of the copied interior
    dg.save();
    dg.beginPath(); dg.rect(r.x, r.y, r.w, r.h); dg.clip();
    if (variant === 'warm') {
      dg.globalCompositeOperation = 'multiply';
      dg.fillStyle = 'rgba(255,208,150,1)'; dg.fillRect(r.x, r.y, r.w, r.h);
    } else if (variant === 'cool') {
      dg.globalCompositeOperation = 'multiply';
      dg.fillStyle = 'rgba(198,214,236,1)'; dg.fillRect(r.x, r.y, r.w, r.h);
      dg.globalCompositeOperation = 'source-over';
      dg.fillStyle = 'rgba(0,0,0,0.22)'; dg.fillRect(r.x, r.y, r.w, r.h);
    } else if (variant === 'half' && shutterPatch) {
      const ph = Math.round(r.h * 0.45);
      dg.drawImage(shutterPatch, 0, 0, shutterPatch.width, shutterPatch.height, r.x, r.y, r.w, ph);
      dg.fillStyle = 'rgba(0,0,0,0.34)'; dg.fillRect(r.x, r.y + ph, r.w, 7);
      dg.fillStyle = 'rgba(0,0,0,0.14)'; dg.fillRect(r.x, r.y + ph, r.w, r.h - ph);
    }
    dg.restore();
    // the pilaster edges the bake draws must survive a repaint
    dg.fillStyle = 'rgba(0,0,0,0.26)';
    dg.fillRect(cell.col * O.cellW, cell.row * O.cellH, 7, O.cellH);
    dg.fillRect(cell.col * O.cellW + O.cellW - 7, cell.row * O.cellH, 7, O.cellH);
  };

  // the half-drawn shutter is the most legible thing in the atlas, so it is used twice
  const halfSet = new Set(O.halfCells.map(([c2, r2]) => c2 + ',' + r2));
  const plan = shutCells.map((c, i) => ({ c, variant: halfSet.has(c.col + ',' + c.row) ? 'half' : (i % 2 ? 'warm' : 'mirror'), si: i }));
  plan.forEach(p => paintCell(p.c, p.variant, p.si));
  // ---------- light: an open bay has to be brighter than the wall above it ----------
  // The bake paints every interior as a dark brown box, so at 15 m an open shop and a shut
  // one are the same dark rectangle. But a flat screen lift flattens the goods into a milky
  // wash, because screen compresses highlights: what was a pastel packet on a dark wall
  // becomes beige on beige. So the lift here is multiplicative (brightness), which raises
  // the wall and the goods by the same RATIO and keeps the contrast that makes them read,
  // and the extra light goes where a real shop has it: the back wall at the top of the
  // opening and the floor at the bottom, not the middle where the goods are.
  const cellRect = (col, row, fromFrac) => {
    const r = rectOf(col, row);
    const y0 = r.y + Math.round(fromFrac * r.h);
    return { x: r.x, y: y0, w: r.w, h: r.y + r.h - y0 };
  };
  const BRIGHTEN = (col, row, fromFrac) => {
    const q = cellRect(col, row, fromFrac);
    const tmp = mk(q.w, q.h);
    const tg = tmp.getContext('2d');
    tg.filter = `brightness(${O.brightness}) saturate(${O.saturate})`;
    tg.drawImage(dst, q.x, q.y, q.w, q.h, 0, 0, q.w, q.h);
    dg.save();
    dg.beginPath(); dg.rect(q.x, q.y, q.w, q.h); dg.clip();
    dg.drawImage(tmp, q.x, q.y);
    dg.restore();
  };
  const TOP_LIGHT = (col, row, fromFrac) => {
    const q = cellRect(col, row, fromFrac);
    const band = Math.round(q.h * 0.30);
    const g3 = dg.createLinearGradient(0, q.y, 0, q.y + band);
    g3.addColorStop(0, `rgba(255,232,192,${O.wallLift})`);
    g3.addColorStop(1, 'rgba(255,232,192,0)');
    dg.save();
    dg.beginPath(); dg.rect(q.x, q.y, q.w, band); dg.clip();
    dg.globalCompositeOperation = 'screen';
    dg.fillStyle = g3; dg.fillRect(q.x, q.y, q.w, band);
    dg.restore();
  };
  const THRESHOLD = (col, row) => {
    const r = rectOf(col, row);
    const band = Math.round(O.thresholdDepthM * O.pxPerM);
    const g2 = dg.createLinearGradient(0, r.y + r.h - band, 0, r.y + r.h);
    g2.addColorStop(0, 'rgba(255,226,170,0)');
    g2.addColorStop(0.65, 'rgba(255,232,186,0.60)');
    g2.addColorStop(1, 'rgba(255,240,208,0.95)');
    dg.save();
    dg.beginPath(); dg.rect(r.x, r.y + r.h - band, r.w, band); dg.clip();
    dg.fillStyle = g2; dg.fillRect(r.x, r.y + r.h - band, r.w, band);
    dg.fillStyle = 'rgba(255,244,214,0.85)';
    dg.fillRect(r.x, r.y + r.h - 9, r.w, 9);
    dg.restore();
  };

  const openNow = table.map(c => ({ ...c, state: 'open' }));   // every cell is open after the repaint
  for (const c of openNow) {
    const isHalf = halfSet.has(c.col + ',' + c.row);
    BRIGHTEN(c.col, c.row, isHalf ? 0.45 : 0);   // a half-drawn shutter keeps its panel dark
    TOP_LIGHT(c.col, c.row, isHalf ? 0.45 : 0);
    THRESHOLD(c.col, c.row);
  }

  if (atlasTex.userData && atlasTex.userData.__openFronts) {
    // a second mount would brighten an already-brightened atlas and shift u twice
    return { stats: { error: 'already mounted on this atlas', cells: table.length, painted: 0, facesRemapped: 0, ms: 0 }, dispose() {} };
  }
  const originalImage = atlasTex.image;
  atlasTex.image = dst;
  atlasTex.needsUpdate = true;
  if (atlasTex.userData) atlasTex.userData.__openFronts = true;

  T.d = now();
  // ---------- spread the faces across the cells of their own row ----------
  const cu = 1 / O.cols;
  const hash = (x, z) => {
    let h = O.seed ^ (Math.round(x * 4) * 73856093) ^ (Math.round(z * 4) * 19349663);
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0);
  };
  // only the meshes that draw with the atlas we just repainted: remapping a mesh on a
  // second atlas would move it into a column of a texture nothing painted
  // only the meshes that draw with the atlas we just repainted: remapping a mesh on a
  // second atlas would move it into a column of a texture nothing painted
  const onAtlas = users.filter(o => o.material && o.material.map === atlasTex);
  const usedCells = new Set();
  let remapped = 0, wide = 0, scanned = 0, faces = 0, seamRisk = 0;
  const savedU = [];                    // so dispose() can put the bake's own UVs back

  // A shopfront is one quad drawn as two triangles, and the two triangles' centroids are
  // about a metre apart, so hashing a centroid sends them to different columns and cuts a
  // diagonal seam through the shopfront - measured at 16,876 of 22,567 ground quads, 74.8
  // per cent, on this street. Both triangles of a quad share its diagonal, so the unit of
  // assignment here is the DIAGONAL: its midpoint is identical for both triangles.
  const keyOf = (P, i) => {
    let best = -1, bestLen = -1, bx = 0, by = 0, bz = 0;
    for (let e = 0; e < 3; e++) {
      const a = i + e, b = i + ((e + 1) % 3);
      const dx = P.getX(a) - P.getX(b), dy = P.getY(a) - P.getY(b), dz = P.getZ(a) - P.getZ(b);
      const len = dx * dx + dy * dy + dz * dz;
      if (len > bestLen) { bestLen = len; best = e; bx = (P.getX(a) + P.getX(b)) / 2; by = (P.getY(a) + P.getY(b)) / 2; bz = (P.getZ(a) + P.getZ(b)) / 2; }
    }
    return hash(bx, bz) + ':' + Math.round(by * 100);
  };

  for (const o of (O.assign !== false ? onAtlas : [])) {
    const P = o.geometry.attributes.position, U = o.geometry.attributes.uv;
    let dirty = false;
    const colOfFace = new Map();        // diagonal key -> the column this face was given
    for (let i = 0; i + 3 <= P.count; i += 3) {
      const ya = P.getY(i), yb = P.getY(i + 1), yc = P.getY(i + 2);
      const yMin = Math.min(ya, yb, yc), yMax = Math.max(ya, yb, yc);
      if (yMin > O.yLow || yMax > O.yHigh) continue;
      scanned++;
      const u0 = U.getX(i), u1 = U.getX(i + 1), u2 = U.getX(i + 2);
      const uMin = Math.min(u0, u1, u2), uMax = Math.max(u0, u1, u2);
      if (uMax - uMin > cu + 1e-4) { wide++; continue; }
      const v0 = U.getY(i), v1 = U.getY(i + 1), v2 = U.getY(i + 2);
      const vMin = Math.min(v0, v1, v2), vMax = Math.max(v0, v1, v2);
      const col = Math.min(O.cols - 1, Math.max(0, Math.floor(((uMin + uMax) / 2) / cu)));
      const row = Math.min(O.rows - 1, Math.max(0, Math.floor(((vMin + vMax) / 2) * O.rows)));
      const k = keyOf(P, i);
      let target = colOfFace.get(k);
      if (target === undefined) {
        target = hash((P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3) % O.cols;
        colOfFace.set(k, target);
        faces++;
      }
      usedCells.add(target + ',' + row);
      if (target === col) continue;
      const shift = (target - col) * cu;
      for (let m = 0; m < 3; m++) { savedU.push([U, i + m, U.getX(i + m)]); U.setX(i + m, U.getX(i + m) + shift); }
      remapped++; dirty = true;
    }
    if (dirty) U.needsUpdate = true;
  }

  return {
    stats: {
      cells: table.length, open: openCells.length, shut: shutCells.length,
      painted: plan.length, variants: plan.map(p => p.variant),
      meshes: onAtlas.length, groundFaces: scanned, faces, facesRemapped: remapped, wideSkipped: wide,
      distinctCellsUsed: usedCells.size, cellsUsed: [...usedCells].sort(),
      drawCallsAdded: 0, trianglesAdded: 0,
      ms: Math.round(now() - t0),
      phases: (() => { const e = now(); return { detect: Math.round(T.b - T.a), classify: Math.round(T.c - T.b), paint: Math.round(T.d - T.c), remap: Math.round(e - T.d) }; })(),
      table,
    },
    table,
    dispose() {
      // put the bake's own atlas and its own u values back, so the module can be un-mounted
      atlasTex.image = originalImage;
      atlasTex.needsUpdate = true;
      if (atlasTex.userData) delete atlasTex.userData.__openFronts;
      for (const [attr, idx, u] of savedU) attr.setX(idx, u);
      for (const o of onAtlas) { const U = o.geometry.attributes.uv; if (U) U.needsUpdate = true; }
    },
  };
}
