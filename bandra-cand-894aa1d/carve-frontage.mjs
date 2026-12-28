/* carve-frontage.mjs - cut each building box's street edge back onto the drawn shopfront line.
 *
 * WHAT IT DOES
 *   The payload's bldbox rectangles are PLOTS, and a plot's street edge often stands one to three
 *   metres in front of the frontage that is actually drawn. A car on the pavement is then inside a
 *   rectangle that nothing on screen explains. This function moves only the street-facing edge of
 *   the boxes that cross a declared frontage, and only inward: a box can shrink here, never grow,
 *   so nothing is ever opened that is drawn as a wall.
 *
 * WHY IT SLICES
 *   A box edge is axis-aligned and a frontage is not. Setting one edge per box to the door's fascia
 *   point fixes the door and breaks the rest of the wall, because a constant x or z only meets a
 *   diagonal line at one point. So a box whose street edge stands in front of the wall is split
 *   along its RUN (the axis the wall's position varies with) into slices of `step` metres, and each
 *   slice's street edge is set to the innermost point of the wall over that slice. The wall stays
 *   closed and the slab stops at the line.
 *
 * THE STEP
 *   step = 1.2 m by default. Measured on the 195 payload against the 23 declared doors: 1.2 m and
 *   finer pass every door; 1.5 m leaves Merwans (BDR-042) open inside its own wall; 2.0 m leaves
 *   Merwans, Maaji's and Persian Darbar open. 1.2 m is the coarsest step that passes.
 *
 * THE RESULT IT PRODUCED (195 payload, 23 doors, measured by the independent 21-point march)
 *   23 of 23 doors pass: worst residual 0.02-0.04 m, no point with the wall open inside.
 *   3,243 boxes after the carve, from 2,966: +277, +9 per cent. The same payload at step 1.5
 *   fails Merwans (BDR-042) with the wall open inside, so 1.2 is the coarsest step that passes.
 *
 * WHERE IT MUST RUN
 *   Before the grid is built (world-r1.mjs builds it from `boxes` immediately after the carve).
 *   It RETURNS A NEW ARRAY and appends slices, so the caller must adopt the returned array before
 *   building the grid:  boxes = carveFrontage(boxes, faces);
 *   It never mutates its input, so it is safe to run twice or to run on a copy.
 *
 * INPUT
 *   boxes: Float32Array or Array, four numbers per box: x0, z0, x1, z1 (metres).
 *   faces: Array of { face: [x0, z0, x1, z1], stand: [x, z] } where `face` is the drawn frontage
 *          segment and `stand` is any point on the street side of it (the door's venue point).
 *          The outward normal is derived from the segment and oriented toward the stand.
 * OPTIONS
 *   step    slice length in metres along the box run (default 1.2)
 *   margin  how far from the face a box may be and still be examined (default 8 m)
 *   minKeep drop a slice thinner than this (default 0.05 m)
 */
export function carveFrontage(boxes, faces, { step = 1.2, margin = 8, minKeep = 0.05 } = {}) {
  const src = boxes;
  const n0 = Math.floor(src.length / 4);
  let list = new Array(n0);
  for (let i = 0; i < n0; i++) list[i] = [src[i*4], src[i*4+1], src[i*4+2], src[i*4+3]];

  for (const f of (faces || [])) {
    if (!f || !f.face || !f.stand) continue;
    const [x0, z0, x1, z1] = f.face;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    let nx = -(z1 - z0), nz = (x1 - x0);
    const L = Math.hypot(nx, nz);
    if (!(L > 0)) continue;                       /* a degenerate segment has no wall line */
    nx /= L; nz /= L;
    if (nx * (f.stand[0] - mx) + nz * (f.stand[1] - mz) < 0) { nx = -nx; nz = -nz; }
    const domX = Math.abs(nx) >= Math.abs(nz);
    const a0 = domX ? x0 : z0, a1 = domX ? x1 : z1;   /* the edge axis */
    const b0 = domX ? z0 : x0, b1 = domX ? z1 : x1;   /* the run axis */
    const wallAt = (b) => (b1 === b0) ? a0 : a0 + (a1 - a0) * ((b - b0) / (b1 - b0));
    const nDom = domX ? nx : nz;                      /* outward along the edge axis */

    const next = [];
    for (const b of list) {
      const [ax0, az0, ax1, az1] = b;
      if (mx < ax0 - margin || mx > ax1 + margin || mz < az0 - margin || mz > az1 + margin) { next.push(b); continue; }
      const lo = domX ? ax0 : az0, hi = domX ? ax1 : az1;
      const runLo = domX ? az0 : ax0, runHi = domX ? az1 : ax1;
      const wLo = wallAt(runLo), wHi = wallAt(runHi);
      const front = nDom > 0 ? Math.min(wLo, wHi) : Math.max(wLo, wHi);
      const stands = nDom > 0 ? hi > front : lo < front;
      if (!stands) { next.push(b); continue; }        /* already behind the wall: leave it alone */

      const S = Math.min(2000, Math.max(1, Math.ceil((runHi - runLo) / step)));
      for (let s = 0; s < S; s++) {
        const sLo = runLo + (runHi - runLo) * (s / S);
        const sHi = runLo + (runHi - runLo) * ((s + 1) / S);
        const wA = wallAt(sLo), wB = wallAt(sHi);
        const inn = nDom > 0 ? Math.min(wA, wB) : Math.max(wA, wB);
        const cut = domX
          ? (nDom > 0 ? [ax0, sLo, Math.min(ax1, inn), sHi] : [Math.max(ax0, inn), sLo, ax1, sHi])
          : (nDom > 0 ? [sLo, az0, sHi, Math.min(az1, inn)] : [sLo, Math.max(az0, inn), sHi, az1]);
        if (cut[2] - cut[0] > minKeep && cut[3] - cut[1] > minKeep) next.push(cut);
      }
    }
    list = next;
  }

  const out = new Float32Array(list.length * 4);
  for (let i = 0; i < list.length; i++) {
    out[i*4] = list[i][0]; out[i*4+1] = list[i][1]; out[i*4+2] = list[i][2]; out[i*4+3] = list[i][3];
  }
  return out;
}
export default carveFrontage;
