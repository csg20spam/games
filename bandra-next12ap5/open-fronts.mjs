// open-fronts.mjs - stop half the city's shopfronts reading as shutters.
//
// The bake draws the shopfront atlas as 4 columns by 2 rows of cells, and for each cell
// it decides open or shut by parity: world-r1.mjs:481 `const open = (col + row) % 2 === 1;`
// Every ground-storey face in the city samples u inside [0, 0.25], which is column 0 only,
// so the street can only ever show cells (0,0) and (0,1): one shut, one open, alternating
// down the row. Measured on next12s: 22,697 of 45,484 ground-storey faces - 49.9 per cent -
// sample a cell the bake painted as a closed shutter.
//
// This module does not touch the bake. It rewrites the u coordinate of every ground-storey
// face that lands on a shutter cell into a cell that was painted open, keeping the face's
// own v and its position inside the cell. No new geometry, no extra draw call, and it is
// idempotent: a face already on an open cell is left alone.
//
//   const fronts = mountOpenFronts({ THREE, scene: world.scene });
//   fronts.stats  // { meshes, groundFaces, remapped, openPct, ms }
//   fronts.dispose()
//
// One writer per file: this is a module the studio mounts; it does not edit world-r1.mjs.

export function mountOpenFronts({ THREE, scene, options = {} } = {}) {
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const O = Object.assign({
    cols: 4, rows: 2,          // the atlas grid
    minVerts: 4000,            // ignore small meshes: the shop wall sheets are the big ones
    minMapWidth: 1024,         // the shopfront atlas is a 1024 texture
    yLow: 0.7, yHigh: 4.6,     // the ground storey band, same band the shopfront fix uses
    openParity: 1,             // (col + row) % 2 === this  ->  the bake painted it open
    seed: 0x9e3779b9,
  }, options);

  const cu = 1 / O.cols, cv = 1 / O.rows;
  const touched = [];
  let meshes = 0, ground = 0, remapped = 0, alreadyOpen = 0, wide = 0;

  // a stable per-face number, so two faces on the same building get the same front and
  // the row does not flicker when the module is mounted again
  const hash = (x, z) => {
    let h = O.seed ^ (Math.round(x * 4) * 73856093) ^ (Math.round(z * 4) * 19349663);
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0);
  };

  scene.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry, P = g.attributes.position, U = g.attributes.uv;
    if (!P || !U || P.count < O.minVerts) return;
    const mi = o.material && o.material.map && o.material.map.image;
    if (!mi || mi.width < O.minMapWidth) return;
    let didMesh = false;
    for (let i = 0; i + 3 <= P.count; i += 3) {
      const ys = [P.getY(i), P.getY(i + 1), P.getY(i + 2)];
      if (Math.min(...ys) > O.yLow || Math.max(...ys) > O.yHigh) continue;
      ground++;
      const us = [U.getX(i), U.getX(i + 1), U.getX(i + 2)];
      const vs = [U.getY(i), U.getY(i + 1), U.getY(i + 2)];
      const uMin = Math.min(...us), uMax = Math.max(...us);
      const vc = (Math.min(...vs) + Math.max(...vs)) / 2;
      if (uMax - uMin > cu + 1e-4) { wide++; continue; }          // spans cells: leave it alone
      const col = Math.min(O.cols - 1, Math.max(0, Math.floor(((uMin + uMax) / 2) / cu)));
      const row = Math.min(O.rows - 1, Math.max(0, Math.floor(vc / cv)));
      if ((col + row) % 2 === O.openParity) { alreadyOpen++; continue; }
      // an open column for this row, chosen per building so the row is not uniform
      const want = [];
      for (let c2 = 0; c2 < O.cols; c2++) if ((c2 + row) % 2 === O.openParity) want.push(c2);
      if (!want.length) continue;
      const cx = (P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3;
      const cz = (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3;
      const target = want[hash(cx, cz) % want.length];
      const shift = (target - col) * cu;
      for (let k = 0; k < 3; k++) U.setX(i + k, U.getX(i + k) + shift);
      remapped++; didMesh = true;
    }
    if (didMesh) { U.needsUpdate = true; touched.push(o.name || '(unnamed)'); meshes++; }
  });

  return {
    stats: {
      meshes, groundFaces: ground, remapped, alreadyOpen, wideSkipped: wide,
      openPct: ground ? +((100 * (ground - remapped - wide)) / ground).toFixed(1) : 0,
      drawCalls: 0, triangles: 0,
      ms: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0),
    },
    touched,
    dispose() { /* nothing allocated: the u attribute is the bake's own */ },
  };
}
