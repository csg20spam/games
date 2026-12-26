// shop-uv-face.mjs - per-face UV correction for the shop atlas, referenced to the ROAD SIDE OF THE
// FACE, not to the nearest sampled road vertex.
//
// WHY. The shipped shop-uv.mjs corrects every band face against "street normal" = direction from
// the face to the nearest of 2,502 sampled road vertices (shop-uv.mjs:190-200, :299-301). Measured
// on bandra-next12ap162 over 49,028 band faces: only 353 faces have that sample within 3 m, 31,584
// have it more than 20 m away, and 26,259 (53.6%) have it BEHIND the face - where the right vector
// is 180 degrees out and the pass reflects u the wrong way while its gate re-measures with the same
// broken reference and reports revAfter 0.
//
// v2. THE SIDE is taken from the road vertex nearest the face (side = sign(n . roadDir)), and
// screen-right is right = -side * (n x up). v1 walked the occupancy grid along the face axis, which
// picked the wrong side at a corner face (BAKERY: grid said +Z, the street is -Z) and left that
// quad mirrored while its re-measure, using the same wrong right, reported revAfter 0.
//
// THIS RULE. For each vertical face, find which side the road is actually on: walk out along the
// face's horizontal axis in both directions on a road occupancy grid rasterised from the road
// meshes, and take the first side that lands on road. The direction from the face toward that road
// is the viewer's forward; right = cross(up, forward) = (fz, -fx). Where the face's u does not run
// along right, reflect u about the quad's own u range, and with cellAlign snap it to whole atlas
// cells. No winding normal is used to decide the side, so an inconsistent bake winding cannot flip
// the decision; winding is only COUNTED, so the confound is a number in the stats.
//
// THE QUAD KEY IS THE LONGEST EDGE'S MIDPOINT, the same key the shipped pass uses. Two triangles of
// one quad share their longest edge, so they share a key and one u range; keying on the centroid
// instead splits them and reflects each half about its own range, which reads as a mirrored first
// letter followed by a correct word.
//
// COST. The grid is a bit array over the road meshes' bounding box, 2 m cells, no string keys: the
// first version rasterised into a Set of strings and cost 3.9 s on the live page.
//
// Pure geometry: no THREE, no imports. Reads and writes BufferGeometry attributes only.
// Exports mountShopUVFace({ scene, options }) -> { stats, restore }

export function mountShopUVFace({ scene, options = {} } = {}) {
  const O = Object.assign({
    yLow: 0.7, yHigh: 4.6,
    allY: true,              // false: only the ground band, exactly like the shipped pass
    roadCell: 2.0,           // metres per occupancy cell
    roadSearch: 12,          // metres to look for the road, each way
    cellAlign: true,         // snap each corrected face to whole atlas cells
    minImageWidth: 256,      // ignore tiny sprite atlases
    dryRun: false,
  }, options);

  const stats = { faces: 0, quads: 0, roadMeshes: 0, gridCells: 0, roadMissing: 0,
                  revBefore: 0, fwdBefore: 0, written: 0, revAfter: 0, fwdAfter: 0,
                  windingAway: 0, gridMs: 0, scanMs: 0, byImage: {} };

  scene.updateMatrixWorld(true);
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());

  // ---------- 1. the road, as a bit grid over its own bounding box ----------
  const cell = O.roadCell;
  const roadMeshes = [];
  let mnx = Infinity, mxx = -Infinity, mnz = Infinity, mxz = -Infinity;
  scene.traverse(o => {
    const g = o.geometry;
    if (!o.isMesh || !g || !g.attributes || !g.attributes.position) return;
    const P = g.attributes.position;
    let lmnx = Infinity, lmxx = -Infinity, lmnz = Infinity, lmxz = -Infinity, lmy = -Infinity;
    const step = Math.max(1, Math.floor(P.count / 3000));
    for (let i = 0; i < P.count; i += step) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      if (x < lmnx) lmnx = x; if (x > lmxx) lmxx = x;
      if (z < lmnz) lmnz = z; if (z > lmxz) lmxz = z;
      if (y > lmy) lmy = y;
    }
    if (lmy > 0.6 || (lmxx - lmnx) < 60 || (lmxz - lmnz) < 60) return;
    roadMeshes.push(o);
    if (lmnx < mnx) mnx = lmnx; if (lmxx > mxx) mxx = lmxx;
    if (lmnz < mnz) mnz = lmnz; if (lmxz > mxz) mxz = lmxz;
  });
  stats.roadMeshes = roadMeshes.length;
  let grid = null, gx = 0, gz = 0, gbits = null;
  if (roadMeshes.length) {
    gx = Math.ceil((mxx - mnx) / cell) + 1;
    gz = Math.ceil((mxz - mnz) / cell) + 1;
    gbits = new Uint8Array(Math.ceil(gx * gz / 8));
    const setCell = (ix, iz) => {
      if (ix < 0 || iz < 0 || ix >= gx || iz >= gz) return;
      const b = iz * gx + ix; gbits[b >> 3] |= (1 << (b & 7));
    };
    for (const o of roadMeshes) {
      const g = o.geometry, P = g.attributes.position;
      const mw = o.matrixWorld.elements;
      const wx = (x, y, z) => mw[0]*x + mw[4]*y + mw[8]*z + mw[12];
      const wz = (x, y, z) => mw[2]*x + mw[6]*y + mw[10]*z + mw[14];
      const idx = g.index, n = idx ? idx.count : P.count;
      for (let t = 0; t + 2 < n; t += 3) {
        const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t+1) : t+1, c = idx ? idx.getX(t+2) : t+2;
        const ax = wx(P.getX(a), P.getY(a), P.getZ(a)), az = wz(P.getX(a), P.getY(a), P.getZ(a));
        const bx = wx(P.getX(b), P.getY(b), P.getZ(b)), bz = wz(P.getX(b), P.getY(b), P.getZ(b));
        const cx = wx(P.getX(c), P.getY(c), P.getZ(c)), cz = wz(P.getX(c), P.getY(c), P.getZ(c));
        const x0 = Math.floor((Math.min(ax,bx,cx) - mnx) / cell), x1 = Math.ceil((Math.max(ax,bx,cx) - mnx) / cell);
        const z0 = Math.floor((Math.min(az,bz,cz) - mnz) / cell), z1 = Math.ceil((Math.max(az,bz,cz) - mnz) / cell);
        if ((x1-x0) * (z1-z0) > 250000) continue;
        const d = (bz-cz)*(ax-cx) + (cx-bx)*(az-cz);
        if (Math.abs(d) < 1e-9) continue;
        for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
          const px = mnx + (ix + 0.5) * cell, pz = mnz + (iz + 0.5) * cell;
          const l1 = ((bz-cz)*(px-cx) + (cx-bx)*(pz-cz)) / d;
          const l2 = ((cz-az)*(px-cx) + (ax-cx)*(pz-cz)) / d;
          const l3 = 1 - l1 - l2;
          if (l1 >= -0.001 && l2 >= -0.001 && l3 >= -0.001) setCell(ix, iz);
        }
      }
    }
    grid = {
      has(x, z) {
        const ix = Math.floor((x - mnx) / cell), iz = Math.floor((z - mnz) / cell);
        if (ix < 0 || iz < 0 || ix >= gx || iz >= gz) return false;
        const b = iz * gx + ix;
        return (gbits[b >> 3] & (1 << (b & 7))) !== 0;
      }
    };
    stats.gridCells = gx * gz;
  }
  const steps = Math.max(1, Math.round(O.roadSearch / cell));
  const roadSide = (x, z, ax, az) => {
    if (!grid) return 0;
    for (let s = 1; s <= steps; s++) {
      const d = s * cell;
      if (grid.has(x + ax * d, z + az * d)) return 1;
      if (grid.has(x - ax * d, z - az * d)) return -1;
    }
    return 0;
  };
  stats.gridMs = +((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(0);

  // THE SIDE, from the road vertex nearest the face: side = sign(n . roadDir). This only needs the
  // road to be on the correct side, not to be perpendicular, so it is robust to a bent street. The
  // grid walk below is kept for the count and for faces the vertex sample misses.
  const roadVert = [];
  for (const o of roadMeshes) {
    const P = o.geometry.attributes.position; const step = Math.max(1, Math.floor(P.count / 1200));
    const mw = o.matrixWorld.elements;
    for (let i = 0; i < P.count; i += step) {
      roadVert.push([mw[0]*P.getX(i)+mw[4]*P.getY(i)+mw[8]*P.getZ(i)+mw[12],
                     mw[2]*P.getX(i)+mw[6]*P.getY(i)+mw[10]*P.getZ(i)+mw[14]]);
    }
  }
  /* THE SIDE, FROM A BUCKETED ROAD-VERTEX GRID. The shipped version scanned every sampled road
     vertex for every quad - O(quads x vertices) - which is where the 7,491 ms went. The vertices are
     bucketed once into 8 m cells here and a quad only looks at the rings around its own cell until
     it finds the nearest, so the same answer costs a lookup instead of a scan. */
  const CELL = 8;
  const bucket = new Map();
  for (let i = 0; i < roadVert.length; i++){
    const k = Math.floor(roadVert[i][0]/CELL) + ',' + Math.floor(roadVert[i][1]/CELL);
    let a = bucket.get(k); if (!a){ a = []; bucket.set(k, a); } a.push(roadVert[i]);
  }
  stats.roadBucketCells = bucket.size;
  const sideAt = (fx, fz, nx, nz) => {
    if (!roadVert.length) return 0;
    let bx = 0, bz = 0, bd = Infinity;
    const cx = Math.floor(fx/CELL), cz = Math.floor(fz/CELL);
    let found = -1;
    for (let ring = 0; ring <= 8; ring++){
      if (found >= 0 && ring > found + 1) break;      /* one extra ring past the first hit */
      for (let i = cx-ring; i <= cx+ring; i++) for (let j = cz-ring; j <= cz+ring; j++){
        if (Math.max(Math.abs(i-cx), Math.abs(j-cz)) !== ring) continue;
        const a = bucket.get(i+','+j); if (!a) continue;
        for (let v = 0; v < a.length; v++){
          const dx = a[v][0]-fx, dz = a[v][1]-fz, d = dx*dx+dz*dz;
          if (d < bd){ bd = d; bx = dx; bz = dz; }
        }
      }
      if (found < 0 && bd < Infinity) found = ring;
    }
    if (!isFinite(bd)) return 0;
    return (nx*bx + nz*bz) > 0 ? 1 : -1;
  };

  // ---------- 2. every textured mesh, every vertical face ----------
  const meshes = [];
  scene.traverse(o => {
    const m = o.material && o.material.map;
    if (!o.isMesh || !m || !m.image || !m.image.width || m.image.width < O.minImageWidth) return;
    if (!o.geometry || !o.geometry.attributes || !o.geometry.attributes.uv) return;
    meshes.push(o);
  });

  const saved = [];
  const t1 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  for (const o of meshes) {
    const g = o.geometry, P = g.attributes.position, U = g.attributes.uv;
    const img = o.material.map.image;
    const cols = Math.max(1, Math.round(img.width / 256));
    const tag = img.width + 'x' + img.height;
    if (!stats.byImage[tag]) stats.byImage[tag] = { meshes: 0, faces: 0, revBefore: 0, written: 0, revAfter: 0 };
    stats.byImage[tag].meshes++;

    const mw = o.matrixWorld.elements;
    const wx = (x, y, z) => mw[0]*x + mw[4]*y + mw[8]*z + mw[12];
    const wy = (x, y, z) => mw[1]*x + mw[5]*y + mw[9]*z + mw[13];
    const wz = (x, y, z) => mw[2]*x + mw[6]*y + mw[10]*z + mw[14];
    const det = mw[0]*(mw[5]*mw[10]-mw[6]*mw[9]) - mw[4]*(mw[1]*mw[10]-mw[2]*mw[9]) + mw[8]*(mw[1]*mw[6]-mw[2]*mw[5]);
    const rx = (o.material.map.repeat && o.material.map.repeat.x) || 1;

    // THE KEY: the midpoint of the triangle's longest edge, in world space. Both triangles of a quad
    // share that edge, so both land on one key and one u range.
    const quadKey = (i) => {
      const vx = [wx(P.getX(i),P.getY(i),P.getZ(i)), wx(P.getX(i+1),P.getY(i+1),P.getZ(i+1)), wx(P.getX(i+2),P.getY(i+2),P.getZ(i+2))];
      const vy = [wy(P.getX(i),P.getY(i),P.getZ(i)), wy(P.getX(i+1),P.getY(i+1),P.getZ(i+1)), wy(P.getX(i+2),P.getY(i+2),P.getZ(i+2))];
      const vz = [wz(P.getX(i),P.getY(i),P.getZ(i)), wz(P.getX(i+1),P.getY(i+1),P.getZ(i+1)), wz(P.getX(i+2),P.getY(i+2),P.getZ(i+2))];
      let best = -1, k = 0;
      for (let e = 0; e < 3; e++) {
        const a = e, b = (e + 1) % 3;
        const d = (vx[a]-vx[b])*(vx[a]-vx[b]) + (vy[a]-vy[b])*(vy[a]-vy[b]) + (vz[a]-vz[b])*(vz[a]-vz[b]);
        if (d > best) { best = d; k = e; }
      }
      const a = k, b = (k + 1) % 3;
      return ((vx[a]+vx[b])/2).toFixed(2) + ',' + ((vy[a]+vy[b])/2).toFixed(2) + ',' + ((vz[a]+vz[b])/2).toFixed(2);
    };

    const quads = new Map();
    for (let i = 0; i + 3 <= P.count; i += 3) {
      const ys = [wy(P.getX(i),P.getY(i),P.getZ(i)), wy(P.getX(i+1),P.getY(i+1),P.getZ(i+1)), wy(P.getX(i+2),P.getY(i+2),P.getZ(i+2))];
      if (!O.allY && (Math.min(...ys) > O.yLow || Math.max(...ys) > O.yHigh)) continue;
      const ax0 = P.getX(i+1)-P.getX(i), ay0 = P.getY(i+1)-P.getY(i), az0 = P.getZ(i+1)-P.getZ(i);
      const bx0 = P.getX(i+2)-P.getX(i), by0 = P.getY(i+2)-P.getY(i), bz0 = P.getZ(i+2)-P.getZ(i);
      let nx = ay0*bz0 - az0*by0, ny = az0*bx0 - ax0*bz0, nz = ax0*by0 - ay0*bx0;
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      if (Math.abs(ny) > 0.5) continue;
      const fx = (wx(P.getX(i),P.getY(i),P.getZ(i)) + wx(P.getX(i+1),P.getY(i+1),P.getZ(i+1)) + wx(P.getX(i+2),P.getY(i+2),P.getZ(i+2))) / 3;
      const fz = (wz(P.getX(i),P.getY(i),P.getZ(i)) + wz(P.getX(i+1),P.getY(i+1),P.getZ(i+1)) + wz(P.getX(i+2),P.getY(i+2),P.getZ(i+2))) / 3;
      const k = quadKey(i);
      let q = quads.get(k);
      if (!q) {
        const axisX = Math.abs(nx) > Math.abs(nz) ? 1 : 0;
        const axx = axisX ? 1 : 0, axz = axisX ? 0 : 1;
        let side = sideAt(fx, fz, nx, nz);
        if (!side) side = roadSide(fx, fz, axx, axz);
        if (!side) { stats.roadMissing++; quads.set(k, { skip: true }); continue; }
        const fwdX = nx * side, fwdZ = nz * side;
        if (nx * fwdX + nz * fwdZ < 0) stats.windingAway++;
        // screen-right for a viewer standing on the road side: right = -side * (n x up)
        q = { uMin: Infinity, uMax: -Infinity, rev: false, rightX: -side * nz, rightZ: side * nx };
        quads.set(k, q);
      }
      if (q.skip) continue;
      stats.faces++;
      stats.byImage[tag].faces++;
      q.uMin = Math.min(q.uMin, U.getX(i), U.getX(i+1), U.getX(i+2));
      q.uMax = Math.max(q.uMax, U.getX(i), U.getX(i+1), U.getX(i+2));
      const us = [U.getX(i), U.getX(i+1), U.getX(i+2)];
      let a = 0, b = 1, bd = Math.abs(us[1] - us[0]);
      for (const pr of [[0,2],[1,2]]) { const d = Math.abs(us[pr[1]] - us[pr[0]]); if (d > bd) { bd = d; a = pr[0]; b = pr[1]; } }
      const sgn = us[b] > us[a] ? 1 : -1;
      let dux = (wx(P.getX(i+b),P.getY(i+b),P.getZ(i+b)) - wx(P.getX(i+a),P.getY(i+a),P.getZ(i+a))) * sgn;
      let duz = (wz(P.getX(i+b),P.getY(i+b),P.getZ(i+b)) - wz(P.getX(i+a),P.getY(i+a),P.getZ(i+a))) * sgn;
      if (rx < 0) { dux = -dux; duz = -duz; }
      if (det < 0) { dux = -dux; duz = -duz; }
      if ((dux * q.rightX + duz * q.rightZ) < 0) { q.rev = true; stats.revBefore++; stats.byImage[tag].revBefore++; }
    }
    for (const q of quads.values()) if (!q.skip) stats.quads++;

    if (!O.dryRun) {
      for (let i = 0; i + 3 <= P.count; i += 3) {
        const ys = [wy(P.getX(i),P.getY(i),P.getZ(i)), wy(P.getX(i+1),P.getY(i+1),P.getZ(i+1)), wy(P.getX(i+2),P.getY(i+2),P.getZ(i+2))];
        if (!O.allY && (Math.min(...ys) > O.yLow || Math.max(...ys) > O.yHigh)) continue;
        const ax0 = P.getX(i+1)-P.getX(i), ay0 = P.getY(i+1)-P.getY(i), az0 = P.getZ(i+1)-P.getZ(i);
        const bx0 = P.getX(i+2)-P.getX(i), by0 = P.getY(i+2)-P.getY(i), bz0 = P.getZ(i+2)-P.getZ(i);
        let nx = ay0*bz0 - az0*by0, ny = az0*bx0 - ax0*bz0, nz = ax0*by0 - ay0*bx0;
        const nl = Math.hypot(nx, ny, nz) || 1; ny /= nl;
        if (Math.abs(ny) > 0.5) continue;
        const q = quads.get(quadKey(i));
        if (!q || q.skip) continue;
        const span = q.uMax - q.uMin;
        let tMin = q.uMin, target = span;
        if (O.cellAlign && span > 1e-6) {
          const cells = Math.max(1, Math.min(cols, Math.round(span * cols)));
          target = cells / cols;
          tMin = Math.round(q.uMin * cols) / cols;
        }
        for (let m2 = 0; m2 < 3; m2++) {
          const u0 = U.getX(i + m2);
          const uf = q.rev ? (q.uMin + q.uMax - u0) : u0;
          const un = (O.cellAlign && span > 1e-6) ? (tMin + (uf - q.uMin) / span * target) : uf;
          if (un === u0) continue;
          saved.push([U, i + m2, u0]);
          U.setX(i + m2, un);
        }
      }
    }
    if (saved.length) U.needsUpdate = true;
  }
  stats.scanMs = +((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t1).toFixed(0);

  // ---------- 3. re-measure with the same reference the correction used ----------
  for (const o of meshes) {
    const g = o.geometry, P = g.attributes.position, U = g.attributes.uv;
    const mw = o.matrixWorld.elements;
    const wx = (x, y, z) => mw[0]*x + mw[4]*y + mw[8]*z + mw[12];
    const wy = (x, y, z) => mw[1]*x + mw[5]*y + mw[9]*z + mw[13];
    const wz = (x, y, z) => mw[2]*x + mw[6]*y + mw[10]*z + mw[14];
    const det = mw[0]*(mw[5]*mw[10]-mw[6]*mw[9]) - mw[4]*(mw[1]*mw[10]-mw[2]*mw[9]) + mw[8]*(mw[1]*mw[6]-mw[2]*mw[5]);
    const rx = (o.material.map.repeat && o.material.map.repeat.x) || 1;
    const tag = o.material.map.image.width + 'x' + o.material.map.image.height;
    const seen = new Set();
    for (let i = 0; i + 3 <= P.count; i += 3) {
      const ys = [wy(P.getX(i),P.getY(i),P.getZ(i)), wy(P.getX(i+1),P.getY(i+1),P.getZ(i+1)), wy(P.getX(i+2),P.getY(i+2),P.getZ(i+2))];
      if (!O.allY && (Math.min(...ys) > O.yLow || Math.max(...ys) > O.yHigh)) continue;
      const ax0 = P.getX(i+1)-P.getX(i), ay0 = P.getY(i+1)-P.getY(i), az0 = P.getZ(i+1)-P.getZ(i);
      const bx0 = P.getX(i+2)-P.getX(i), by0 = P.getY(i+2)-P.getY(i), bz0 = P.getZ(i+2)-P.getZ(i);
      let nx = ay0*bz0 - az0*by0, ny = az0*bx0 - ax0*bz0, nz = ax0*by0 - ay0*bx0;
      const nl = Math.hypot(nx, ny, nz) || 1; ny /= nl; nx /= nl; nz /= nl;
      if (Math.abs(ny) > 0.5) continue;
      const fx = (wx(P.getX(i),P.getY(i),P.getZ(i)) + wx(P.getX(i+1),P.getY(i+1),P.getZ(i+1)) + wx(P.getX(i+2),P.getY(i+2),P.getZ(i+2))) / 3;
      const fz = (wz(P.getX(i),P.getY(i),P.getZ(i)) + wz(P.getX(i+1),P.getY(i+1),P.getZ(i+1)) + wz(P.getX(i+2),P.getY(i+2),P.getZ(i+2))) / 3;
      const axisX = Math.abs(nx) > Math.abs(nz) ? 1 : 0;
      const axx = axisX ? 1 : 0, axz = axisX ? 0 : 1;
      const k2 = quadKey2(i);
      if (seen.has(k2)) continue; seen.add(k2);
      let side = sideAt(fx, fz, nx, nz);
      if (!side) side = roadSide(fx, fz, axx, axz);
      if (!side) continue;
      const rightX = -side * nz, rightZ = side * nx;
      const us = [U.getX(i), U.getX(i+1), U.getX(i+2)];
      let a = 0, b = 1, bd = Math.abs(us[1] - us[0]);
      for (const pr of [[0,2],[1,2]]) { const d = Math.abs(us[pr[1]] - us[pr[0]]); if (d > bd) { bd = d; a = pr[0]; b = pr[1]; } }
      const sgn = us[b] > us[a] ? 1 : -1;
      let dux = (wx(P.getX(i+b),P.getY(i+b),P.getZ(i+b)) - wx(P.getX(i+a),P.getY(i+a),P.getZ(i+a))) * sgn;
      let duz = (wz(P.getX(i+b),P.getY(i+b),P.getZ(i+b)) - wz(P.getX(i+a),P.getY(i+a),P.getZ(i+a))) * sgn;
      if (rx < 0) { dux = -dux; duz = -duz; }
      if (det < 0) { dux = -dux; duz = -duz; }
      if ((dux * rightX + duz * rightZ) < 0) { stats.revAfter++; stats.byImage[tag].revAfter++; }
      else stats.fwdAfter++;
    }
    function quadKey2(i) {
      const vx = [wx(P.getX(i),P.getY(i),P.getZ(i)), wx(P.getX(i+1),P.getY(i+1),P.getZ(i+1)), wx(P.getX(i+2),P.getY(i+2),P.getZ(i+2))];
      const vy = [wy(P.getX(i),P.getY(i),P.getZ(i)), wy(P.getX(i+1),P.getY(i+1),P.getZ(i+1)), wy(P.getX(i+2),P.getY(i+2),P.getZ(i+2))];
      const vz = [wz(P.getX(i),P.getY(i),P.getZ(i)), wz(P.getX(i+1),P.getY(i+1),P.getZ(i+1)), wz(P.getX(i+2),P.getY(i+2),P.getZ(i+2))];
      let best = -1, k = 0;
      for (let e = 0; e < 3; e++) {
        const a = e, b = (e + 1) % 3;
        const d = (vx[a]-vx[b])*(vx[a]-vx[b]) + (vy[a]-vy[b])*(vy[a]-vy[b]) + (vz[a]-vz[b])*(vz[a]-vz[b]);
        if (d > best) { best = d; k = e; }
      }
      const a = k, b = (k + 1) % 3;
      return ((vx[a]+vx[b])/2).toFixed(2) + ',' + ((vy[a]+vy[b])/2).toFixed(2) + ',' + ((vz[a]+vz[b])/2).toFixed(2);
    }
  }
  stats.written = saved.length;
  return { stats, restore: () => { for (const [U, i, u0] of saved) U.setX(i, u0); for (const U of new Set(saved.map(s => s[0]))) U.needsUpdate = true; } };
}

if (typeof window !== 'undefined') window.__mountShopUVFace = mountShopUVFace;
