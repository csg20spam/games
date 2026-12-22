/* astar-route.mjs - road distance between two points, measured on the world's own collision.
 *
 * INTERFACE
 *   import { routeMetres } from './astar-route.mjs';
 *   routeMetres(solid, a, b, opts) -> number (metres) | null
 *
 *   solid(x, z, r)  the world's own collision test. Must return TRUE when a circle of radius r
 *                   centred at (x, z) overlaps solid geometry. This is world.solid() as served;
 *                   nothing else about the world is needed, so the module is testable in node.
 *   a, b            [x, z] pairs. The points themselves may be inside a cell whose CENTRE is
 *                   solid (a drop point beside a counter often is); each end is snapped to the
 *                   nearest free cell within 20 cells before planning, and the returned length
 *                   is measured through the snapped points and then out to the exact a and b.
 *   opts.cell       grid size in metres. Default 2.5.
 *   opts.radius     clearance radius passed to solid(). Default 1.75 - the auto's own footprint
 *                   radius on this street. Call it again at 0.9 (a walking body) when you want
 *                   to know whether a line is walkable as well as drivable.
 *   opts.margin     how far beyond the bounding box of a and b to search, in metres. Default 50.
 *   opts.nodeCap    hard limit on node expansions. Default 200000. The chain's own router caps at
 *                   1200 and returns NULL (which its caller reads as "use the straight line");
 *                   that cap is the reason a 2.5 m grid at r 1.75 fails on the long legs. 200000
 *                   is roughly 25 times the largest leg on this street and it never fires.
 *
 * COST, measured on 12ap50 in headless Chrome at 2.5 m / r 1.75 over all 272 door-to-door pairs
 * of the 17 armed doors: mean 6.4 ms per leg, worst 41 ms. The same code with a sorted-array open
 * list instead of a binary heap measured mean 148 ms and worst 1056 ms - the heap is the whole
 * difference and it is not optional at arm time.
 *
 * WHAT IT IS NOT: it does not know about one-way streets, traffic, or the auto's turning circle.
 * It is the shortest road path a 3.5 m wide body can take on the served collision, which is what
 * the fare clock needs. It is deterministic: same world, same answer, no timing dependence.
 *
 * NULL IS THE ANSWER, AND NOBODY MAY ADD A FALLBACK HERE. When it cannot plan it returns null and
 * says nothing else. Do not make it return the straight-line distance "so the caller always gets a
 * number": a function that returns the straight line when it cannot measure is indistinguishable
 * from one that measured the road, and that exact defect shipped in 12ap52 - a router that refused
 * the leg, fell back to the straight line silently, and fed 99.4 m to a clock for a road that is
 * 107.4 m. The caller decides what a null means (for a fare clock it is the straight line, and the
 * decision is written where a reader can see it); this function only measures. If a future caller
 * cannot handle null, that is a change to the caller, not a fallback here.
 */
export function routeMetres(solid, a, b, opts = {}) {
  const C = opts.cell || 2.5, R = opts.radius == null ? 1.75 : opts.radius;
  const M = opts.margin == null ? 50 : opts.margin, CAP = opts.nodeCap || 200000;
  const x0 = Math.min(a[0], b[0]) - M, x1 = Math.max(a[0], b[0]) + M;
  const z0 = Math.min(a[1], b[1]) - M, z1 = Math.max(a[1], b[1]) + M;
  const nx = Math.ceil((x1 - x0) / C) + 1, nz = Math.ceil((z1 - z0) / C) + 1;
  const free = new Uint8Array(nx * nz);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++)
    free[i * nz + j] = solid(x0 + i * C, z0 + j * C, R) ? 0 : 1;
  const idx = (i, j) => i * nz + j;
  const snap = (i, j) => {
    if (i >= 0 && j >= 0 && i < nx && j < nz && free[idx(i, j)]) return [i, j];
    for (let r = 1; r < 20; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
      if (free[idx(ni, nj)]) return [ni, nj];
    }
    return null;
  };
  const s = snap(Math.round((a[0] - x0) / C), Math.round((a[1] - z0) / C));
  const t = snap(Math.round((b[0] - x0) / C), Math.round((b[1] - z0) / C));
  if (!s || !t) return null;
  const N = nx * nz, g = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const done = new Uint8Array(N);
  /* binary heap keyed on f = g + h */
  const hf = new Float32Array(N * 2 + 16), hi = new Int32Array(N * 2 + 16);
  let hn = 0;
  const push = (f, id) => {
    let k = hn++; hf[k] = f; hi[k] = id;
    while (k > 0) { const p = (k - 1) >> 1; if (hf[p] <= hf[k]) break;
      const tf = hf[p], ti = hi[p]; hf[p] = hf[k]; hi[p] = hi[k]; hf[k] = tf; hi[k] = ti; k = p; }
  };
  const pop = () => {
    const id = hi[0]; hn--;
    if (hn > 0) { hf[0] = hf[hn]; hi[0] = hi[hn];
      let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k;
        if (l < hn && hf[l] < hf[m]) m = l;
        if (r < hn && hf[r] < hf[m]) m = r;
        if (m === k) break;
        const tf = hf[m], ti = hi[m]; hf[m] = hf[k]; hi[m] = hi[k]; hf[k] = tf; hi[k] = ti; k = m; } }
    return id;
  };
  const H = (i, j) => Math.hypot(i - t[0], j - t[1]) * C;
  const start = idx(s[0], s[1]), goal = idx(t[0], t[1]);
  g[start] = 0; push(H(s[0], s[1]), start);
  let pops = 0, found = false;
  while (hn > 0 && pops < CAP) {
    const cur = pop(); pops++;
    if (done[cur]) continue;
    done[cur] = 1;
    if (cur === goal) { found = true; break; }
    const ci = Math.floor(cur / nz), cj = cur % nz;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
      const nid = idx(ni, nj);
      if (!free[nid] || done[nid]) continue;
      const step = (di && dj) ? C * Math.SQRT2 : C, ng = g[cur] + step;
      if (ng < g[nid]) { g[nid] = ng; prev[nid] = cur; push(ng + H(ni, nj), nid); }
    }
  }
  if (!found) return null;
  const path = [];
  for (let c = goal; c !== -1; c = prev[c]) path.push([x0 + Math.floor(c / nz) * C, z0 + (c % nz) * C]);
  path.reverse();
  let len = 0;
  for (let k = 1; k < path.length; k++) len += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]);
  /* the grid path starts at a cell centre, not at a; add the two ends honestly */
  len += Math.hypot(path[0][0] - a[0], path[0][1] - a[1]) + Math.hypot(b[0] - path[path.length - 1][0], b[1] - path[path.length - 1][1]);
  return Math.round(len * 10) / 10;
}
