/* minimap.js - the disc in the corner, and the only thing in the build that answers "where do
 * I go" before the player asks.
 *
 * THE SHAPE IS COPIED FROM THE REFERENCE, to the numbers: a circle whose centre sits at 0.204
 * of the frame width and 0.169 of the height, radius 0.072 of the width, an orange ring 4 px
 * wide, a black interior, four cardinal notches. NORTH-UP: the disc does not rotate with the
 * auto and does not zoom with speed. It draws NO roads, NO route line and no other vehicle -
 * an empty disc with one destination marker on it, and that marker is there in the first
 * rendered frame.
 *
 * WHY IT IS ONE MARKER AND NOT A MAP: the reference's disc carries no geography either. The
 * player learns the street from the street; the disc only ever says which way and how far.
 *
 * MOUNTING: one script tag. It finds the job and the player itself and runs its own frame
 * loop, so it is correct before anything else has woken up, and it cannot disagree with the
 * plate because it reads the same job.target() the plate and the pin read. A build that
 * prefers to drive it can call update(px, pz, target) instead; the loop is idempotent.
 *
 * THE ONE ASSUMPTION: +x is east and -z is north, which is this world's convention and is
 * invisible here - the four notches are identical, so no player can tell which is which. It
 * matters only for the direction the marker travels, and that comes from the same axes the
 * player moves on, so it is right by construction. Flip NORTH if the world ever changes.
 */
const RING = '#ff8a1e';        /* the reference's orange */
const INSIDE = '#0b0b0b';
const MARK = '#f3ebd8';        /* the build's paper, so the dot belongs to this game */

/* the disc is 150 m from the centre to the ring: a district's fares run 15 m to 300 m, so a
   near fare sits inside the disc and a cross-district one clamps to the ring instead of
   shrinking the disc. A fixed scale, because a disc that zooms is a disc that lies about
   distance. */
/* ZOOM TO THE FARE. A fixed 150 m disc put a 17 m fare 6.8 px from the centre - the corner
   of the screen then said nothing at all, and the first fare is the one a player judges the
   game on. The marker now sits well off the centre at any distance: a quarter of the radius
   at the target itself (so it never hides under the player's dot), three quarters at 40 m -
   the shortest approach in the chain - and compressed to 0.95 by 400 m, so a cross-district
   fare still reads as "far" without the disc pretending to be a map. The floor is what stops a
   short target spinning the map into a blur; the compression is what stops a long one pinning
   every marker to the ring. */
const NEAR_M = 40, FAR_M = 400;
function markerFrac(d) {
  if (d <= NEAR_M) return 0.25 + 0.5 * (d / NEAR_M);
  const t = Math.min(1, (d - NEAR_M) / (FAR_M - NEAR_M));
  return 0.75 + 0.20 * Math.sqrt(t);
}
const DISC_M = 150;   /* kept for a caller that still passes discMetres */
const DOT_R = 4;               /* px, the marker */
const INSET = 6;               /* px, so a clamped marker sits inside the ring, not on it */

export function createMinimap(root, opts = {}) {
  const doc = root && root.ownerDocument ? root.ownerDocument : document;
  const host = root || doc.body;
  const discMetres = opts.discMetres || DISC_M;
  const cxF = opts.cxF == null ? 0.204 : opts.cxF;
  const cyF = opts.cyF == null ? 0.169 : opts.cyF;
  const rF = opts.rF == null ? 0.072 : opts.rF;

  const cv = doc.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;z-index:8;pointer-events:none;display:block';
  host.appendChild(cv);
  const ctx = cv.getContext('2d');

  let w = 0, h = 0, r = 0, dpr = 1;
  let px = 0, pz = 0, hasTarget = false, tx = 0, tz = 0;
  let drawnX = null, drawnZ = null, drawnTarget = null;
  let lastMarker = null;   /* what the marker was drawn at, so a harness can check it */

  function size() {
    const vw = window.innerWidth || 891, vh = window.innerHeight || 412;
    const d = Math.min(3, window.devicePixelRatio || 1);
    const rr = Math.round(vw * rF);
    const cx = Math.round(vw * cxF), cy = Math.round(vh * cyF);
    const half = rr + 6;                     /* room for the ring and the notches */
    if (vw === w && vh === h && d === dpr) return false;
    w = vw; h = vh; dpr = d; r = rr;
    cv.width = Math.round(half * 2 * d);
    cv.height = Math.round(half * 2 * d);
    cv.style.width = (half * 2) + 'px';
    cv.style.height = (half * 2) + 'px';
    cv.style.left = (cx - half) + 'px';
    cv.style.top = (cy - half) + 'px';
    drawnX = null;                           /* a resize redraws everything */
    return true;
  }

  function draw() {
    if (!ctx) return;
    const half = r + 6, c = half * dpr, R = r * dpr, d = dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    /* the interior: black, so the orange ring is the only bright thing and the dot reads
       against it at a glance */
    ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2);
    ctx.fillStyle = INSIDE; ctx.fill();
    /* four cardinal notches, drawn UNDER the ring so the ring stays one unbroken circle */
    ctx.strokeStyle = RING; ctx.lineWidth = 2 * d;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      const x0 = c + Math.cos(a) * (R - 5 * d), y0 = c + Math.sin(a) * (R - 5 * d);
      const x1 = c + Math.cos(a) * (R + 4 * d), y1 = c + Math.sin(a) * (R + 4 * d);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2);
    ctx.strokeStyle = RING; ctx.lineWidth = 4 * d; ctx.stroke();

    if (!hasTarget) return;
    /* the destination, at a fixed scale, clamped to the ring rather than shrinking the disc:
       the marker's DIRECTION is the information and its distance is quantised by the clamp */
    let dx = tx - px, dz = tz - pz;
    const dist = Math.hypot(dx, dz);
    const frac = markerFrac(dist);
    const k = frac * (R - INSET * d);
    if (dist > 1e-6) { dx /= dist; dz /= dist; }
    const mx = c + dx * k, my = c + dz * k;
    lastMarker = { dist: +dist.toFixed(1), frac: +frac.toFixed(3), px: +(k / d).toFixed(1) };
    ctx.beginPath(); ctx.arc(mx, my, DOT_R * d, 0, Math.PI * 2);
    ctx.fillStyle = MARK; ctx.fill();
    ctx.lineWidth = 1.5 * d; ctx.strokeStyle = INSIDE; ctx.stroke();
  }

  /* one place that reads the world, so the disc can never name a different destination than
     the plate: both come from job.target() */
  function pull() {
    try {
      const j = window.__job;
      const pl = window.__foot && window.__foot.game && window.__foot.game.player;
      if (pl) { px = pl.x; pz = pl.z; }
      const t = j && j.target ? j.target() : null;
      if (t && isFinite(t.x) && isFinite(t.z)) { tx = t.x; tz = t.z; hasTarget = true; }
      else hasTarget = false;
      return !!(pl && hasTarget);
    } catch (e) {
      /* A THROW MUST CLEAR THE DESTINATION. It used to return false and leave hasTarget set,
         so after a fare was lost the disc kept pointing at the table it used to have. */
      hasTarget = false;
      return false;
    }
  }

  /* update(px, pz) keeps the destination the loop pulled; update(px, pz, t) sets it;
     update(px, pz, null) clears it (no fare, no marker). The third argument being absent must
     not mean "no destination" - that is the bug that drew an empty disc on the first run. */
  function update(x, z, target) {
    if (isFinite(x) && isFinite(z)) { px = x; pz = z; }
    if (target && isFinite(target.x) && isFinite(target.z)) { tx = target.x; tz = target.z; hasTarget = true; }
    else if (target === null) hasTarget = false;
    size();
    /* redraw only when the dot would actually move: a phone should not repaint a 140 px disc
       60 times a second to move a 4 px dot by a tenth of a pixel */
    if (drawnX != null && Math.abs(px - drawnX) * 0.5 < 0.5 && Math.abs(pz - drawnZ) * 0.5 < 0.5
        && drawnTarget === (hasTarget ? tx + ',' + tz : null)) return;
    drawnX = px; drawnZ = pz; drawnTarget = hasTarget ? tx + ',' + tz : null;
    draw();
  }

  /* the first frame: draw the disc immediately, then keep pulling until the job exists */
  size(); draw();
  let tries = 0;
  (function tick() {
    tries++;
    const ready = pull();
    update(px, pz);
    if (!ready && tries < 240) requestAnimationFrame(tick);
    else requestAnimationFrame(loop);
  })();
  function loop() {
    pull();
    update(px, pz);
    requestAnimationFrame(loop);
  }
  window.addEventListener('resize', () => { size(); drawnX = null; draw(); });

  return { update, get el() { return cv; }, get size() { return r; }, get marker() { return lastMarker; } };
}
