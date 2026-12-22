/* minimap.js - the disc in the corner, and the only thing in the build that answers "where do
 * I go" before the player asks.
 *
 * THE SHAPE IS THE REFERENCE'S, with one deliberate departure: the centre sits at 0.204 of the
 * frame width and 0.169 of the height, an orange ring 4 px wide, four notches on the ring - but
 * the radius is 0.085 of the width, not the reference's 0.072. At 0.072 a 390 px phone drew a
 * 56 px disc, which is too small to read a street off, and the range is fixed at 120 m because
 * every fare in the chain is 120 to 200 m long. The fineness comes from the disc's size, not
 * from showing less ground.
 *
 * CAR-UP, NOT NORTH-UP, and the reason is a disagreement I could see in a frame: the plate said
 * TURN RIGHT, the wedge pointed east, and the route ran north - so following the line meant
 * turning LEFT. The disc and the plate were both right and they were telling the driver
 * different things. The map now rotates by the heading and the wedge is fixed pointing up, so
 * the route always leaves the dot in the direction the words name: the line, the turn and the
 * wedge are three views of one measurement. The notches turn with the map, because a compass
 * that points north on a rotating disc is a lie; the ring stays a ring.
 *
 * IT USED TO BE A BLACK DISC WITH ONE DOT ON IT, and four frames across two builds showed it
 * reading as broken rather than as a stub: it is 175 px across, it sits where the eye goes
 * first, and it covered real view while saying one thing. So it now carries four layers, in the
 * order a driver needs them:
 *
 *   1. THE STREETS, from the world's own pavement mask - the same grid the character walks on,
 *      drawn at the same scale as the world, so the shape of the next turn is on screen before
 *      the plate says TURN LEFT. Sampled, not guessed: every cell in the disc is asked
 *      world.pavementAt(), and the road body between the footpaths is filled from world.solid().
 *   2. THE ROUTE, from job.route() - the same polyline the plate's distance and turn come from,
 *      so the line and the words can never disagree. It shrinks as the player drives it.
 *   3. THE DESTINATION, a paper marker at the drop, clamped to the ring when it is further than
 *      the disc shows, and drawn as an arrow at the ring in that case so "far" is not a lie.
 *   4. THE PLAYER, the orange dot the ring already implies, with a heading wedge, because the
 *      dot alone could not tell him which way he was facing.
 *
 * THE SCALE IS TRUE, which is what makes it a map: one fixed metres-per-pixel, chosen so the
 * disc shows 120 m of street in every direction. A true scale is also why the marker no longer
 * needs the old compression curve - a 17 m fare is 13 px out, a 300 m one is clamped to the
 * ring, and the distance between two things on the disc is the distance between them.
 *
 * THE ONE ASSUMPTION: +x is east and -z is north, which is this world's convention and is
 * invisible here - the four notches are identical. It matters for the direction the map draws
 * and the wedge points, and it comes from the same axes the player moves on.
 */
const RING = '#ff8a1e';        /* the reference's orange */
const INSIDE = '#0b0b0b';
const MARK = '#f3ebd8';        /* the build's paper, so the markers belong to this game */
const WALK = '#333b44';        /* the street network: dark grey on a darker disc */

/* the disc shows 120 m to the ring. A district's fares run 15 m to 300 m, so a near fare is
   clearly on the map and a cross-district one clamps to the ring, which the arrow says. */
const MAP_R_M = 120;
/* THE MASK'S OWN GRANULARITY, measured on the live build: scanning pavementAt() along a line
   gives runs of 1.5, 3, 4.5 and 6 m, so the tile's mask is a 1.5 m grid. Sampling it at 3 m
   aliased it into a dashed pattern - the first frame of this map was a dotted mess for exactly
   that reason. One sample per mask cell, and the rect is drawn a pixel wider than the cell so
   neighbours join into a ribbon. */
const CELL_M = 1.5;
const REBUILD_M = 8;           /* rebuild the street layer when he has moved this far */
const DOT_R = 3.5;             /* px, the player's dot */
const DEST_R = 5.2;            /* px, the destination marker */
const INSET = 6;               /* px, so a clamped marker sits inside the ring, not on it */

function worldOf() {
  try {
    const g = window.__foot && window.__foot.game;
    return (g && g.world) || null;
  } catch (e) { return null; }
}

export function createMinimap(root, opts = {}) {
  const doc = root && root.ownerDocument ? root.ownerDocument : document;
  const host = root || doc.body;
  const cxF = opts.cxF == null ? 0.204 : opts.cxF;
  const cyF = opts.cyF == null ? 0.169 : opts.cyF;
  const rF = opts.rF == null ? 0.085 : opts.rF;
  /* PORTRAIT GETS A BIGGER DISC, because it is carrying less: no street layer (see below), so
     the disc is the route, the ring, the arrow and the wedge, and at 0.085 of a 390 px screen
     that is 66 px across - a 24 px route line and a marker 12 px from the dot. 0.13 is 51 px
     radius, 102 px across: 2.4 times the area of the landscape-proportioned disc on the same
     screen, which is 2.4 times the length of route to read, and its top edge still clears the
     plate by 23 px on a 390x844 screen. */
  const rFP = opts.rFPortrait == null ? 0.13 : opts.rFPortrait;

  const cv = doc.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;z-index:8;pointer-events:none;display:block';
  host.appendChild(cv);
  const ctx = cv.getContext('2d');
  /* the street layer lives offscreen and is rebuilt only when he has moved far enough to
     change it: a phone must not re-sample a hundred metres of city 60 times a second */
  const layer = doc.createElement('canvas');
  const lctx = layer.getContext('2d');

  let w = 0, h = 0, r = 0, dpr = 1;
  let px = 0, pz = 0, hasTarget = false, tx = 0, tz = 0;
  let route = null;               /* [[x,z], ...] from the player to the destination */
  let headX = 0, headZ = 1;       /* the direction the wedge points, in world axes */
  let drawnX = null, drawnZ = null, drawnTarget = null, drawnRoute = null, drawnHead = null;
  let layerX = null, layerZ = null, layerOk = false, layerCells = 0, layerMs = 0;
  let lastMarker = null;          /* what the marker was drawn at, so a harness can check it */
  let draws = 0;                  /* how many times the disc has actually repainted */

  function size() {
    const vw = window.innerWidth || 891, vh = window.innerHeight || 412;
    const d = Math.min(3, window.devicePixelRatio || 1);
    const portrait = vh > vw;
    const rr = Math.round(vw * (portrait ? rFP : rF));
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
    layer.width = cv.width; layer.height = cv.height;
    drawnX = null; drawnHead = null; layerX = null; layerOk = false;   /* a resize redraws everything */
    return true;
  }

  const halfPx = () => r + 6;
  const centreDev = () => (r + 6) * dpr;
  const pxPerM = () => (r * dpr) / MAP_R_M;      /* device pixels per world metre */

  /* THE STREETS, SAMPLED FROM THE WORLD. A cell is drawn as a footpath when the pavement mask
     has a height there, and the body between the footpaths is filled from world.solid() at a
     coarser grid - the same two calls the character and the auto collide against, so the map is
     made of the geometry he can actually drive on rather than a hand-drawn picture of it. */
  /* NO STREETS IN PORTRAIT. At 0.13 of a 390 px screen the disc is 102 px across, which puts
     120 m at 2.35 m per pixel and the mask's 1.5 m cells at 0.64 of a pixel - the layer would be
     a grey haze behind the route, not a street plan, and a map that shows noise is worse than an
     instrument that shows direction. Landscape keeps it: 218 px across is 1.10 m per pixel and
     the same cells are 1.36 px. */
  function streetsWanted() {
    const vw = window.innerWidth || 891, vh = window.innerHeight || 412;
    return vw > vh;
  }
  function buildLayer() {
    if (!lctx) return false;
    if (!streetsWanted()) { layerOk = false; return false; }
    const wd = worldOf();
    if (!wd || typeof wd.pavementAt !== 'function') { layerOk = false; return false; }
    const c = centreDev(), s = pxPerM();
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, layer.width, layer.height);
    let cells = 0;
    const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
    try {
      /* THE NETWORK IS LINES, NOT BLOCKS. The first version also filled the open ground between
         the footpaths at a 9 m grid, and the frame came back as a patchwork of grey rectangles
         that read as terrain rather than as streets. The pavement mask alone traces every road
         twice, once down each side, which is what a street map is - and it costs one byte
         lookup per cell instead of a solid() call, so the layer is cheaper as well. */
      const walk = Math.max(1.6 * dpr, CELL_M * s + 1.0 * dpr);
      for (let wx = px - MAP_R_M; wx < px + MAP_R_M; wx += CELL_M) {
        for (let wz = pz - MAP_R_M; wz < pz + MAP_R_M; wz += CELL_M) {
          const mx = wx + CELL_M / 2, mz = wz + CELL_M / 2;
          if ((mx - px) * (mx - px) + (mz - pz) * (mz - pz) > MAP_R_M * MAP_R_M) continue;
          if (wd.pavementAt(mx, mz) == null) continue;
          const sx = c + (mx - px) * s, sy = c + (mz - pz) * s;
          lctx.fillStyle = WALK;
          lctx.fillRect(sx - walk / 2, sy - walk / 2, walk, walk);
          cells++;
        }
      }
    } catch (e) { layerOk = false; return false; }
    layerOk = cells > 0;
    layerCells = cells;
    layerMs = t0 ? +(performance.now() - t0).toFixed(2) : 0;
    layerX = px; layerZ = pz;
    return layerOk;
  }

  /* the rotation that puts the heading at the top of the disc */
  function headAngle() {
    const L = Math.hypot(headX, headZ);
    if (!(L > 1e-6)) return 0;
    const beta = Math.atan2(headZ / L, headX / L);   /* screen angle of the heading, y down */
    return -Math.PI / 2 - beta;
  }

  function draw() {
    if (!ctx) return;
    draws++;
    const half = halfPx(), c = centreDev(), R = r * dpr, d = dpr, s = pxPerM();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    /* the interior: black, so the orange ring is the only bright thing at the edge */
    ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2);
    ctx.fillStyle = INSIDE; ctx.fill();

    /* everything geographic is clipped to the disc, so nothing spills past the ring */
    ctx.save();
    ctx.beginPath(); ctx.arc(c, c, R - 1 * d, 0, Math.PI * 2); ctx.clip();
    /* everything geographic is drawn north-up and then turned, so the heading is at the top */
    const rot = headAngle();
    ctx.save();
    ctx.translate(c, c); ctx.rotate(rot); ctx.translate(-c, -c);

    if (streetsWanted() && (layerX == null || Math.hypot(px - layerX, pz - layerZ) > REBUILD_M || !layerOk)) buildLayer();
    if (layerOk) ctx.drawImage(layer, 0, 0);

    /* THE ROUTE. The same polyline job.route() gives the plate its distance from, so a line on
       the disc and a number on the plate are two views of one measurement. It runs from where he
       is now, through the corner it found, to the drop - and it gets shorter as he drives it. */
    if (route && route.length > 1) {
      ctx.beginPath();
      ctx.moveTo(c + (route[0][0] - px) * s, c + (route[0][1] - pz) * s);
      for (let i = 1; i < route.length; i++) {
        ctx.lineTo(c + (route[i][0] - px) * s, c + (route[i][1] - pz) * s);
      }
      ctx.strokeStyle = MARK;
      ctx.lineWidth = Math.max(2.4, 3.0 * d);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.globalAlpha = 0.9;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (hasTarget) {
      let dx = tx - px, dz = tz - pz;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-6) { dx /= dist; dz /= dist; }
      const edge = (R - INSET * d) / s;                 /* metres that still fit inside the ring */
      const far = dist > edge;
      /* A FLOOR, BECAUSE A TRUE SCALE PUTS A NEAR DROP UNDER THE PLAYER. At 1.10 m per pixel a
         15 m drop is 14 px from the centre, which is inside the wedge; on a phone at 3.6 m per
         pixel a 45 m drop was 12 px out and the ring sat on top of the dot. The marker is never
         drawn closer than 14 px, and never further than the ring - so a very near drop reads as
         "here" rather than as a puzzle. The plate still carries the real number. */
      const floor = Math.min(14 * d, R * 0.5);
      const k = far ? (R - INSET * d) : Math.max(floor, dist * s);
      const mx = c + dx * k, my = c + dz * k;
      lastMarker = { dist: +dist.toFixed(1), far, floor: dist * s < floor, px: +(k / d).toFixed(1) };
      if (far) {
        /* AN ARROW AT THE RING, NOT A DOT ON IT: a marker pinned to the edge would say the drop
           is 120 m away when it may be 300. The arrow says "that way, past the edge". */
        const a = Math.atan2(dz, dx);
        ctx.save();
        ctx.translate(mx, my); ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(6 * d, 0); ctx.lineTo(-4 * d, 4.5 * d); ctx.lineTo(-4 * d, -4.5 * d);
        ctx.closePath();
        ctx.fillStyle = MARK; ctx.fill();
        ctx.lineWidth = 1 * d; ctx.strokeStyle = INSIDE; ctx.stroke();
        ctx.restore();
      } else {
        /* A RING, NOT A DISC: the player's dot is paper too, and two solid dots of the same
           colour 30 px apart are a puzzle. The drop is hollow, so it reads as a place. */
        ctx.beginPath(); ctx.arc(mx, my, DEST_R * d, 0, Math.PI * 2);
        ctx.fillStyle = INSIDE; ctx.fill();
        ctx.lineWidth = 2.4 * d; ctx.strokeStyle = MARK; ctx.stroke();
      }
    }

    ctx.restore();   /* the rotation ends here: the player does not turn with the map */
    ctx.restore();   /* and the clip ends here: the notches stand outside the disc */

    /* THE PLAYER: a wedge for the way he faces, and because the map is car-up the wedge always
       points straight up. That is the whole point of turning the map instead: the one thing on
       the disc that never moves is the thing the player is. */
    {
      ctx.save();
      ctx.translate(c, c);
      ctx.beginPath();
      ctx.moveTo(0, -10 * d); ctx.lineTo(4.8 * d, -0.5 * d); ctx.lineTo(-4.8 * d, -0.5 * d);
      ctx.closePath();
      ctx.fillStyle = RING; ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.arc(c, c, DOT_R * d, 0, Math.PI * 2);
      ctx.fillStyle = MARK; ctx.fill();
      ctx.lineWidth = 1.2 * d; ctx.strokeStyle = INSIDE; ctx.stroke();
    }

    /* four notches, turned with the map: a compass that points north on a rotating disc lies */
    ctx.save();
    ctx.translate(c, c); ctx.rotate(rot); ctx.translate(-c, -c);
    ctx.strokeStyle = RING; ctx.lineWidth = 2 * d;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      const x0 = c + Math.cos(a) * (R - 5 * d), y0 = c + Math.sin(a) * (R - 5 * d);
      const x1 = c + Math.cos(a) * (R + 4 * d), y1 = c + Math.sin(a) * (R + 4 * d);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2);
    ctx.strokeStyle = RING; ctx.lineWidth = 4 * d; ctx.stroke();
  }

  /* one place that reads the world, so the disc can never name a different destination than
     the plate: the destination from job.target(), the line from job.route() */
  function pull() {
    try {
      const j = window.__job;
      const g = window.__foot && window.__foot.game;
      /* HE IS THE AUTO WHEN HE IS DRIVING. game.player is the walker and it stays where he got
         out, so centring the map on it put the disc on the pavement while the route was
         measured from the car - the first frame of this map had a route that started 13 m from
         the dot. The car is the player while DRIVING, and its position is what the job's own
         distance is measured from. */
      const car = g && g.world && g.world.car;
      const pl = (g && g.state === 'DRIVING' && car) ? car : (g && g.player);
      if (pl) { px = pl.x; pz = pl.z; }
      /* which way he faces: the auto's own heading when he is driving, else the camera's
         forward. Forward in this world is (sin h, -cos h). */
      if (car && typeof car.heading === 'number' && g.state === 'DRIVING') {
        headX = Math.sin(car.heading); headZ = -Math.cos(car.heading);
      } else {
        const e = g && g.cam && g.cam.camera && g.cam.camera.matrixWorld && g.cam.camera.matrixWorld.elements;
        if (e) { const fx = -e[8], fz = -e[10], L = Math.hypot(fx, fz); if (L > 1e-6) { headX = fx / L; headZ = fz / L; } }
      }
      const r = j && j.route ? j.route() : null;
      if (r && r.end && isFinite(r.end.x) && isFinite(r.end.z)) {
        tx = r.end.x; tz = r.end.z; hasTarget = true;
        route = (r.pts && r.pts.length > 1) ? r.pts : [[px, pz], [tx, tz]];
      } else {
        const t = j && j.target ? j.target() : null;
        if (t && isFinite(t.x) && isFinite(t.z)) { tx = t.x; tz = t.z; hasTarget = true; route = [[px, pz], [tx, tz]]; }
        else { hasTarget = false; route = null; }
      }
      return !!(pl && hasTarget);
    } catch (e) {
      /* A THROW MUST CLEAR THE DESTINATION. It used to return false and leave hasTarget set,
         so after a fare was lost the disc kept pointing at the table it used to have. */
      hasTarget = false; route = null;
      return false;
    }
  }

  /* update(px, pz) keeps the destination the loop pulled; update(px, pz, t) sets it;
     update(px, pz, null) clears it (no fare, no marker). The third argument being absent must
     not mean "no destination" - that is the bug that drew an empty disc on the first run. */
  function update(x, z, target) {
    if (isFinite(x) && isFinite(z)) { px = x; pz = z; }
    if (target && isFinite(target.x) && isFinite(target.z)) { tx = target.x; tz = target.z; hasTarget = true; }
    else if (target === null) { hasTarget = false; route = null; }
    size();
    /* redraw only when something on the disc would actually move: a phone should not repaint a
       175 px disc 60 times a second to move a dot by a tenth of a pixel */
    const rk = route ? route.length + ':' + route[route.length - 1][0] + ',' + route[route.length - 1][1] : '';
    /* THE HEADING IS PART OF THE KEY NOW, quantised to two degrees. The disc is car-up, so the
       map turns with him - and before this line the key did not mention the heading at all, which
       meant a car rotating on the spot left the disc pointing the old way until it moved. Two
       degrees is the reference's own number (1/30 rad) and it is why a turn costs a redraw every
       three or four frames instead of sixty a second. */
    const hq = Math.round(headAngle() / (Math.PI / 90));
    if (drawnX != null && Math.abs(px - drawnX) * 0.5 < 0.5 && Math.abs(pz - drawnZ) * 0.5 < 0.5
        && drawnTarget === (hasTarget ? tx + ',' + tz : null) && drawnRoute === rk && drawnHead === hq) return;
    drawnX = px; drawnZ = pz; drawnTarget = hasTarget ? tx + ',' + tz : null; drawnRoute = rk; drawnHead = hq;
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
  window.addEventListener('resize', () => { size(); drawnX = null; drawnHead = null; draw(); });

  return {
    update,
    /* one pull and one update: the loop's own body, exposed so a harness can drive the disc a
       frame at a time instead of waiting for rAF. The loop calls exactly this. */
    refresh() { pull(); update(px, pz); },
    get el() { return cv; },
    get size() { return r; },
    get marker() { return lastMarker; },
    /* what the harness needs to check the map without reading pixels: the scale, whether the
       street layer built, and how many cells it drew */
    get scale() { return { metresPerPx: +(MAP_R_M / r).toFixed(2), radiusPx: r, mapMetres: MAP_R_M }; },
    get streets() { return { built: layerOk, cells: layerCells, ms: layerMs, at: layerX == null ? null : [+layerX.toFixed(1), +layerZ.toFixed(1)] }; },
    get route() { return route ? { points: route.length, first: route[0], last: route[route.length - 1] } : null; },
    get draws() { return draws; }
  };
}
