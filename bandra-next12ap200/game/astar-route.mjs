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
  let C = opts.cell || 2.5;
  const R = opts.radius == null ? 1.75 : opts.radius;
  const M = opts.margin == null ? 50 : opts.margin, CAP = opts.nodeCap || 200000;
  /* THE LATTICE IS PINNED TO THE GOAL, NOT TO THE MOVING END. The goal is a fixed drop point
     for the whole approach, so a grid aligned to it does not slide while the car moves and the
     obstacle rasterisation is the same on every frame of that approach. Aligning to the goal
     rather than to an arbitrary world multiple keeps the phase the old grid had at the end the
     path is measured to, which is why the five fares' routes stay put where the world-pinned
     lattice moved Persian Darbar 20 m. Together with the exact-start seeding this removes the
     start quantisation without re-cutting the map. */
  /* A NON-FINITE ENDPOINT IS NOT A LEG. a and b are [x, z] PAIRS, not objects with .x/.z - the
     interface at the top of this file says so - so the test is on the elements. Infinity makes
     nx Infinity and a loop `i < Infinity` never ends; NaN makes it NaN and every engine decides
     differently what an array of NaN length is. Either way the answer is the same as an unroutable
     leg: null, which the caller already prints as no number rather than a wrong one. */
  if (!isFinite(a[0]) || !isFinite(a[1]) || !isFinite(b[0]) || !isFinite(b[1])) return null;
  /* THE CELL GIVES WAY BEFORE THE LEG DOES. The grid is the box plus the margin, and the cap
     below is on nx*nz, so a long pair used to return null BEFORE the search started: measured on
     12ap200, BDR-267 -> BDR-042 (1,086.6 m apart, box 759.2 by 777.5) is 120,744 cells at 2.5 m
     against a 40,000 cap and came back null in 0 ms, while the same call at 4.4 m planned
     1,244.5 m. The cell is therefore derived from the box so the grid lands under the cap by
     construction, and it is never FINER than the caller asked for. A long leg does not need
     2.5 m resolution; a short one keeps it, because the loop exits on the first pass whenever
     the box already fits. */
  const GRID_CAP = 40000, MAX_CELL = 12;
  let x0, z0, x1, z1, nx, nz;
  for (let pass = 0; ; pass++) {
    x0 = b[0] - Math.ceil((b[0] - (Math.min(a[0], b[0]) - M)) / C) * C;
    z0 = b[1] - Math.ceil((b[1] - (Math.min(a[1], b[1]) - M)) / C) * C;
    x1 = b[0] + Math.ceil(((Math.max(a[0], b[0]) + M) - b[0]) / C) * C;
    z1 = b[1] + Math.ceil(((Math.max(a[1], b[1]) + M) - b[1]) / C) * C;
    nx = Math.round((x1 - x0) / C) + 1; nz = Math.round((z1 - z0) / C) + 1;
    if (!isFinite(nx) || !isFinite(nz)) return null;
    if (nx * nz <= GRID_CAP) break;
    /* 2 per cent of slack for the +1 cell on each axis, so one pass is enough in practice */
    const grow = Math.sqrt((nx * nz) / GRID_CAP) * 1.02;
    if (C * grow > MAX_CELL) return null;   /* no useful resolution left: an honest null */
    C = C * grow;
  }
  /* THE SEARCH IS CAPPED AND THE MAP THAT FEEDS IT WAS NOT. nodeCap bounds the pops at :116, but
     every cell of the box is rasterised by one solid() call before the search takes its first step,
     and nothing bounded nx*nz: 50 m apart is 3,600 cells, 300 m is 25,921, 1,000 m is 193,600.
     MEASURED on this street: 0.7 us per cell, so 40,000 cells is 28 ms - the most that belongs
     inside a frame - and the real failing leg tonight (52 x 55 with the 50 m margin, 2,860 cells)
     costs 2 ms. So this cap does NOT fire on any leg the game deals; it is here so that a bad
     endpoint (a non-finite one, or two points a kilometre apart after a retarget) returns null,
     which the plate already prints as no number rather than a wrong one, instead of rasterising
     a map the size of the tile. */
  if (nx * nz > GRID_CAP) return null;   /* unreachable: the loop above lands under it */
  const free = new Uint8Array(nx * nz);
  /* PAVEMENT IS DRIVABLE AND WRONG. It is not a collision box, so solid() calls it free and the
     router walked the line along the footpath - measured on served 151, a 149 m carry had 11 per
     cent of its points on pavement, concentrated at every corner, and the movement cap then held
     the player at 2.4 m/s exactly where he was turning. A BAN would turn a slow fare into no fare
     at a door the footpath is the only approach to, so it is a COST: a pavement cell costs
     PAV_COST times a road cell of the same length, and the search takes the road whenever the
     detour is cheaper than the pavement. 3 is the multiplier that buys two extra cells of detour
     (5 m) to avoid one pavement cell (2.5 m): 5 < 7.5, so the road wins; a three-cell detour
     (7.5 m) does not, which is the point where the pavement is genuinely the way through. */
  const PAV_COST = 3;
  const pav = typeof opts.pavement === 'function' ? new Uint8Array(nx * nz) : null;
  /* A PROBE THAT THROWS FOR A WHOLE LATTICE WOULD OTHERWISE BE INVISIBLE: every cell reads
     "not pavement", the cost term is zero everywhere, and the route quietly reverts to the old
     behaviour with nothing said - the same shape as a gate that reports on a set it did not
     measure. So the failures are counted and published on the trace: a caller that passes a
     trace gets trace.pavementThrew, and a probe that fails every cell sets trace.pavementFailed,
     which is the difference between "the road won" and "nobody looked". */
  let pavThrew = 0;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const X = x0 + i * C, Z = z0 + j * C, k = i * nz + j;
    free[k] = solid(X, Z, R) ? 0 : 1;
    if (pav) { let on = false; try { on = !!opts.pavement(X, Z); } catch (e) { on = false; pavThrew++; } pav[k] = on ? 1 : 0; }
  }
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
  /* EXACT START, NOT A SNAPPED ONE. The car's own position seeds the frontier: the cell it is
     in and its eight neighbours each enter the open set with the TRUE distance from the car to
     that cell's centre, so there is no quantisation at the start at all. Because each seed is
     ordered by g + h, the route switches from one seed cell to another exactly where the two
     totals are equal, which makes the measured length continuous as the car moves inside a cell
     and through a boundary - the step that made the plate jump 1 m per frame on 12ap57.
     The goal is still snapped: it is a fixed drop point, so its snap cannot jitter. */
  const goal = idx(t[0], t[1]);
  const seeds = [];
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const ni = s[0] + di, nj = s[1] + dj;
    if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
    const nid = idx(ni, nj);
    if (!free[nid]) continue;
    const cx = x0 + ni * C, cz = z0 + nj * C;
    const d0 = Math.hypot(cx - a[0], cz - a[1]);
    if (d0 > C * 1.5) continue;              /* only the ring the car is actually in */
    if (d0 < g[nid]) { g[nid] = d0; prev[nid] = -1; seeds.push(nid); }
  }
  if (!seeds.length) { const st0 = idx(s[0], s[1]); g[st0] = 0; prev[st0] = -1; seeds.push(st0); }
  for (const sid of seeds) push(g[sid] + H(Math.floor(sid / nz), sid % nz), sid);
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
      const step = ((di && dj) ? C * Math.SQRT2 : C) * (pav && pav[nid] ? PAV_COST : 1), ng = g[cur] + step;
      if (ng < g[nid]) { g[nid] = ng; prev[nid] = cur; push(ng + H(ni, nj), nid); }
    }
  }
  if (!found) return null;
  const path = [];
  for (let c = goal; c !== -1; c = prev[c]) path.push([x0 + Math.floor(c / nz) * C, z0 + (c % nz) * C]);
  path.reverse();
  path.unshift([a[0], a[1]]);               /* the measured line starts at the car */
  let len = 0;
  for (let k = 1; k < path.length; k++) len += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]);
  /* path[0] IS the car; the goal end is still a cell centre and gets its honest tail */
  len += Math.hypot(b[0] - path[path.length - 1][0], b[1] - path[path.length - 1][1]);
  if (opts.trace) {
    opts.trace.path = path.map(q => [Math.round(q[0]*10)/10, Math.round(q[1]*10)/10]);
    opts.trace.pavementThrew = pavThrew;
    opts.trace.pavementFailed = !!pav && pavThrew >= nx * nz;
  }
  return Math.round(len * 10) / 10;
}
