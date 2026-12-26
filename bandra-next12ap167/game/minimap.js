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
/* THE PALETTE IS THE REFERENCE FRAME'S, sampled off it pixel by pixel and then handed to the
   studio as a default it can override: muted teal ground, cream and beige streets, pink for
   everything that is a place or a path, ink for the player. The orange rim is gone from the
   disc - the reference's rim is a DASHED CREAM RING, and ours was the one solid orange circle
   left on a screen that is otherwise paper. Orange still lives on the speed dial, where it
   means over the limit, so the colour keeps a job instead of being a decoration. */
const PAL = {
  ground: '#eddfb9',   /* the disc's paper: the reference's own most-common pixel value (237,223,185) */
  street: '#fff4db',   /* the STREETS ARE LIGHTER THAN THE GROUND in the reference, not darker:
                          cream roads on a beige sheet, which is why their disc reads as paper
                          rather than as a road map carved into it. (255,244,219) */
  pink: '#fa499d',     /* the reference's marker pink, as sampled */
  ink: '#2a2a2a',      /* the player and the type */
  backing: '#d8cbb8',  /* the torn sheet the disc is cut out of: tan, offset, behind */
  dash: '#5c4b36',     /* the rim's dashes, dark on the cream rim */
};
const PAPER = PAL.ground, STREET = PAL.street, PINK = PAL.pink, INK = PAL.ink;
const BACKING = PAL.backing, DASH = PAL.dash;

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
  /* the north badge stands OUTSIDE the ring, so the canvas has to be big enough to hold it */
  const MARGIN = 19;

  const cv = doc.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;z-index:5;pointer-events:none;display:block';   /* under the payoff card, see the ladder in index.html */
  host.appendChild(cv);
  const ctx = cv.getContext('2d');
  /* the street layer lives offscreen and is rebuilt only when he has moved far enough to
     change it: a phone must not re-sample a hundred metres of city 60 times a second */
  const layer = doc.createElement('canvas');
  const lctx = layer.getContext('2d');

  let w = 0, h = 0, r = 0, dpr = 1;
  let pcx = 0, pcy = 0, lastPlateFloor = -1;   /* where the disc was actually placed, after the edge clamp */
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
    /* THE DISC IS NEVER ALLOWED OFF THE EDGE, whatever the aspect. cyF is a fraction of the
       height and r is a fraction of the width, so on a short landscape screen the two disagree:
       at 891x412 the fraction put the centre at 70 with a radius of 76, which cut 6 px off the
       disc and 25 px off the badge above it. A clamp is the rule; the fraction is only the
       preferred position. */
    const need = rr + MARGIN + 2;
    const cx = Math.max(need, Math.min(vw - need, Math.round(vw * cxF)));
    /* THE DISC STARTS BELOW THE PLATE, MEASURED RATHER THAN ASSUMED. The plate moved down to
       clear the button cluster (top 52) and its bottom now reaches 117 on a 390x844 screen, while
       the fraction put the disc's top at 92 - a 25 px overlap, in the one corner both of them
       want. So the plate's real bottom is read and the disc is pushed under it. If the plate is
       not there (a harness, a build without it) the fraction stands alone. */
    let cyFloor = need;
    try {
      const pl = doc.getElementById('jobplate');
      if (pl) {
        const r = pl.getBoundingClientRect();
        /* CLEAR THE CANVAS, NOT THE RADIUS. The canvas extends rr + MARGIN (the dashed rim and
           the north badge), so a floor built from rr alone puts the canvas top MARGIN - 8 px
           above the plate's bottom on every screen: at 390x844 that was 106 against 117, and the
           badge and rim sat on the clock row while the disc itself looked clear. Clearing
           rr + MARGIN makes the canvas top exactly plateBottom + 8 whatever the radius is. */
        if (r && r.height > 0) cyFloor = Math.max(need, Math.round(r.bottom + 8 + rr + MARGIN));
      }
    } catch (e) {}
    const cy = Math.max(cyFloor, Math.min(vh - need, Math.round(vh * cyF)));
    const half = rr + MARGIN;                /* room for the dashed rim and the north badge */
    /* THE PLATE'S BOTTOM IS PART OF THE CACHE KEY. size() used to return early whenever the
       viewport and the dpr were unchanged - and the plate mounts AFTER the disc, so the first
       placement happened while getElementById('jobplate') was still null, the plate-relative
       floor fell back to the edge clamp, and the early return then meant the rule never ran
       again. Measured on 45: disc y 73 against a plate bottom of 117, 44 px of overlap sitting
       exactly on the clock row. A cached decision, not a stale value - so the thing that decides
       the placement is now in the key, and a plate that grows a second line moves the disc again. */
    const plateKey = cyFloor;
    if (vw === w && vh === h && d === dpr && plateKey === lastPlateFloor) return false;
    lastPlateFloor = plateKey;
    w = vw; h = vh; dpr = d; r = rr; pcx = cx; pcy = cy;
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

  const halfPx = () => r + MARGIN;
  const centreDev = () => (r + MARGIN) * dpr;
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
  /* THE STREETS COME BACK IN PORTRAIT, AS BLOCKS. Suppressing them was right for 1.5 m pavement
     ribbons - at the reference's disc size those are 0.6 px - and wrong as a blanket: the ROAD
     BODY is 9 m or more, which is 3.8 px at this disc's scale, and the reference draws exactly
     that, wide beige shapes rather than hairlines. So the blocks are drawn in both orientations,
     inflated by 1.5 px a side so a 9 m road reads at the weight the reference gives it, and the
     fine ribbon layer is added only where the scale supports it (landscape). */
  function streetsWanted() { return true; }
  function ribbonsWanted() {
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
      /* THE STREETS, IN BEIGE ON THE CREAM PAPER. One layer, one test: a cell the pavement test
         calls road becomes a beige square, and the paper shows through everywhere else as the
         land. Three metres a cell, because a street is 9 m wide and a 9 m grid can miss one
         entirely; each square is inflated 1.6 px so the band reads at this scale rather than
         breaking into dots. */
      const roadM = 3, road = Math.max(1.8 * dpr, roadM * s + 1.6 * dpr);
      for (let wx = px - MAP_R_M; wx < px + MAP_R_M; wx += roadM) {
        for (let wz = pz - MAP_R_M; wz < pz + MAP_R_M; wz += roadM) {
          const mx = wx + roadM / 2, mz = wz + roadM / 2;
          if ((mx - px) * (mx - px) + (mz - pz) * (mz - pz) > MAP_R_M * MAP_R_M) continue;
          if (wd.pavementAt(mx, mz) == null) continue;
          const sx = c + (mx - px) * s, sy = c + (mz - pz) * s;
          lctx.fillStyle = STREET;
          lctx.fillRect(sx - road / 2, sy - road / 2, road, road);
          cells++;
        }
      }
      /* the footpath ribbon, only where a 1.5 m cell is worth a pixel */
      if (ribbonsWanted()) {
        const walk = Math.max(1.6 * dpr, CELL_M * s + 1.0 * dpr);
        for (let wx = px - MAP_R_M; wx < px + MAP_R_M; wx += CELL_M) {
          for (let wz = pz - MAP_R_M; wz < pz + MAP_R_M; wz += CELL_M) {
            const mx = wx + CELL_M / 2, mz = wz + CELL_M / 2;
            if ((mx - px) * (mx - px) + (mz - pz) * (mz - pz) > MAP_R_M * MAP_R_M) continue;
            if (wd.pavementAt(mx, mz) == null) continue;
            const sx = c + (mx - px) * s, sy = c + (mz - pz) * s;
            lctx.fillStyle = STREET;
            lctx.fillRect(sx - walk / 2, sy - walk / 2, walk, walk);
            cells++;
          }
        }
      }
    } catch (e) { layerOk = false; return false; }
    layerOk = cells > 0;
    layerCells = cells;
    layerMs = t0 ? +(performance.now() - t0).toFixed(2) : 0;
    layerX = px; layerZ = pz;
    return layerOk;
  }

  /* THE TORN EDGE, BUILT ONCE. The reference's rim is a scalloped stamp edge, not a circle. A
     jagged circle of 72 points alternating two pixels in and out reads as torn at this size and
     costs nothing per frame, because the Path2D is built once per size and then only clipped
     against and stroked. A torn edge that had to be re-tessellated every frame would not be worth
     having; this one is one object. */
  let edgePath = null, edgeKey = '', backPath = null;
  /* A TEAR, NOT A STAR. The first pass alternated two radii and read as a starburst; a torn edge
     is irregular and fine, so each of 64 points takes its own offset from a seeded hash (the
     same seed every time, so the paper does not shimmer between frames) and the amplitude is
     under 1.5 px. Built once per size: one Path2D, then only a fill per frame. */
  function jitter(i, seed) {
    const x = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453;
    return x - Math.floor(x);                     /* 0..1, deterministic, no state */
  }
  function tornPath() {
    const key = r + 'x' + dpr;
    if (edgePath && edgeKey === key) return edgePath;
    const c = centreDev(), R = r * dpr, N = 64, p = new Path2D();
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const rr = R + (jitter(i, 7) - 0.45) * 2.6 * dpr;
      const x = c + Math.cos(a) * rr, y = c + Math.sin(a) * rr;
      if (i) p.lineTo(x, y); else p.moveTo(x, y);
    }
    p.closePath();
    edgePath = p; edgeKey = key;
    return p;
  }
  /* the sheet the disc is cut out of: the same tear, a shade bigger and offset, so the disc sits
     on the map like a cut-out rather than floating as a UI element */
  function backPath2() {
    const key = r + 'x' + dpr + 'b';
    if (backPath && backPath._k === key) return backPath;
    const c = centreDev(), R = (r + 4.5) * dpr, N = 64, p = new Path2D();
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const rr = R + (jitter(i, 19) - 0.4) * 3.4 * dpr;
      const x = c + 4.2 * dpr + Math.cos(a) * rr, y = c + 5.2 * dpr + Math.sin(a) * rr;
      if (i) p.lineTo(x, y); else p.moveTo(x, y);
    }
    p.closePath();
    p._k = key;
    backPath = p;
    return p;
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
    /* the torn sheet first, then the disc cut out of it, then the map inside the cut */
    const torn = tornPath();
    ctx.fillStyle = BACKING;
    ctx.fill(backPath2());
    ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2);
    ctx.fillStyle = PAPER; ctx.fill();

    /* everything geographic is clipped to the disc, so nothing spills past the rim */
    ctx.save();
    ctx.beginPath(); ctx.arc(c, c, R - 0.5 * d, 0, Math.PI * 2); ctx.clip();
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
      ctx.strokeStyle = PINK;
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
        ctx.fillStyle = PINK; ctx.fill();
        ctx.lineWidth = 1 * d; ctx.strokeStyle = PAPER; ctx.stroke();
        ctx.restore();
      } else {
        /* A RING, NOT A DISC: the player's dot is paper too, and two solid dots of the same
           colour 30 px apart are a puzzle. The drop is hollow, so it reads as a place. */
        ctx.beginPath(); ctx.arc(mx, my, DEST_R * d, 0, Math.PI * 2);
        ctx.fillStyle = PAPER; ctx.fill();
        ctx.lineWidth = 2.4 * d; ctx.strokeStyle = PINK; ctx.stroke();
      }
    }

    ctx.restore();   /* the rotation ends here: the player does not turn with the map */
    ctx.restore();   /* and the clip ends here: the notches stand outside the disc */

    /* THE PLAYER: a wedge for the way he faces, and because the map is car-up the wedge always
       points straight up. That is the whole point of turning the map instead: the one thing on
       the disc that never moves is the thing the player is. */
    {
      /* THE PLAYER IS AN A, as in the reference: a letter sitting on the map, in ink, in a
         serif face. It gets a cream halo rather than a badge, because a letter inside a disc
         reads as a button and the reference's does not - but a bare letter vanishes the moment
         it lands on a cream street, and the player is exactly where the route starts. */
      /* THE A IS DRAWN, NOT TYPED. A typed letter is a different hand on every phone - iOS
         answers to Georgia with a hard serif, Android to something else, and neither is the
         reference's written A - and a font file for one glyph is not worth a download. Four
         curved strokes with round caps and a lean cost nothing and are the same hand everywhere. */
      const u = Math.max(6 * d, R * 0.11);
      ctx.save();
      ctx.translate(c, c + u * 0.45);
      ctx.rotate(-0.10);
      const ap = new Path2D();
      ap.moveTo(0.10 * u, -u);
      ap.quadraticCurveTo(-0.18 * u, 0.04 * u, -0.62 * u, u);
      ap.moveTo(0.10 * u, -u);
      ap.quadraticCurveTo(0.32 * u, 0.04 * u, 0.74 * u, u);
      ap.moveTo(-0.40 * u, 0.30 * u);
      ap.quadraticCurveTo(0.12 * u, 0.18 * u, 0.56 * u, 0.32 * u);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.lineWidth = 3.2 * d; ctx.strokeStyle = PAPER; ctx.stroke(ap);
      ctx.lineWidth = 1.8 * d; ctx.strokeStyle = INK; ctx.stroke(ap);
      ctx.restore();
      /* THE HEADING IS DRAWN ON TOP OF THE LETTER, NOT UNDER IT (R5). It used to be filled
         before the A and the A's cream halo was painted over its base, so the one mark that says
         which way the player faces came out as a sliver behind a letter - measured on a crop of
         the live disc: the apex survived and the body of the wedge did not. The wedge is now
         painted last, moved clear of the letter's cap, and given a paper edge so it still reads
         where the map under it is dark. The disc is car-up, so the wedge always points up: it is
         the one mark on the disc that never moves, and it has to be the one that is unmistakable. */
      /* THE WEDGE IS GONE AS OF 153 AND THE CHEVRON BELOW IS THE HEADING MARK. Two triangles on
         one disc read as two arrows pointing the same way and neither of them says "you": the
         first 153 frame showed exactly that, a double chevron above the A. One mark, bigger,
         clear of the letter's cap. */
    }

    /* THE HEADING CHEVRON, AT THE TOP OF THE MAP AND CLEAR OF THE A (153).
       The wedge above sits on the letter and is about ten pixels tall on a phone: it says which
       way is up only to someone who already knows the disc is car-up. A playtester driving 21
       minutes read the plate's word and the route line as two things that disagreed and stopped
       trusting either, and the missing piece was not the word - it was a mark that says THIS IS
       THE WAY YOU ARE FACING where the eye lands without being told. The chevron is drawn at a
       fixed spot near the top of the disc and never moves: the map turns under it, the chevron
       does not, which is the whole claim. Paper halo first, so it reads over a cream street. */
    {
      const cy = c - R * 0.50, hw = 7.6 * d, hh = 8.6 * d;
      ctx.beginPath();
      ctx.moveTo(c, cy - hh);
      ctx.lineTo(c + hw, cy + hh * 0.62);
      ctx.lineTo(c, cy + hh * 0.12);
      ctx.lineTo(c - hw, cy + hh * 0.62);
      ctx.closePath();
      ctx.lineWidth = 3.0 * d; ctx.strokeStyle = PAPER; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.fillStyle = INK; ctx.fill();
    }

    /* THE RIM IS A CREAM BAND WITH DARK DASHES ON IT, which is what the reference actually has
       at 4x: the dashes are dark brown on a cream rim, not cream dashes on the map. Cream dashes
       on a cream sheet would be invisible, which is why the first pass looked rimless. */
    ctx.beginPath(); ctx.arc(c, c, R - 1.4 * d, 0, Math.PI * 2);
    ctx.setLineDash([2.8 * d, 2.6 * d]);
    ctx.strokeStyle = DASH; ctx.lineWidth = 1.5 * d; ctx.stroke();
    ctx.setLineDash([]);

    /* THE NORTH BADGE, OUTSIDE THE RING AND ON THE NORTH BEARING. On a car-up disc north moves
       as he turns, so the badge moves with it - that is the one bit of orientation the rotation
       would otherwise take away. */
    {
      const a = -Math.PI / 2 + headAngle();
      const bx = c + Math.cos(a) * (R - 0.5 * d), by = c + Math.sin(a) * (R - 0.5 * d);
      const bs = 13 * d, half = bs / 2;
      ctx.beginPath();
      ctx.moveTo(bx - half + 2.2 * d, by - half);
      ctx.lineTo(bx + half - 2.2 * d, by - half);
      ctx.quadraticCurveTo(bx + half, by - half, bx + half, by - half + 2.2 * d);
      ctx.lineTo(bx + half, by + half - 2.2 * d);
      ctx.quadraticCurveTo(bx + half, by + half, bx + half - 2.2 * d, by + half);
      ctx.lineTo(bx - half + 2.2 * d, by + half);
      ctx.quadraticCurveTo(bx - half, by + half, bx - half, by + half - 2.2 * d);
      ctx.lineTo(bx - half, by - half + 2.2 * d);
      ctx.quadraticCurveTo(bx - half, by - half, bx - half + 2.2 * d, by - half);
      ctx.closePath();
      ctx.fillStyle = PINK; ctx.fill();
      ctx.fillStyle = PAPER;
      ctx.font = '700 ' + Math.round(8.4 * d) + 'px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('N', bx, by + 0.4 * d);
    }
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
      /* which way he faces: THE CAMERA'S FORWARD, IN EVERY STATE. This read the auto's own
         heading while DRIVING, which is how the disc came to draw the pin behind the player for a
         shop that was 53 deg left of the view: the car carried heading 0 at the spawn while the
         camera and the player faced -89 deg. The plate reads the same forward now (job.js
         directionTo), so the two surfaces cannot disagree with each other or with the view. */
      {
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
  /* THE DISC GIVES BACK A THIRD OF ITSELF IN THE LAST TWENTY METRES.
     Measured on 83 at 360x800 approaching Bora Bora at 8 m: the disc is 7..139 by 129..261 - the
     left third of the screen, sitting on the shopfront the player is looking for. What the disc
     is FOR is the last hundred metres: which way the street runs, where the pin is, how far he
     has come. At eight metres every one of those answers is already on the glass in front of him,
     so the disc shrinks to 72 per cent and gives the board on the wall back. It stays a disc, it
     stays legible (132 px becomes 95), it still shows the pin and his own heading - and it comes
     back the moment he is more than twenty metres out. A scale, not a re-layout: the drawing code
     is untouched, so nothing about the map can drift. */
  const NEAR_M = 20, NEAR_SCALE = 0.72;
  let nearNow = null;
  function setNear(on) {
    if (on === nearNow) return;
    nearNow = on;
    cv.style.transformOrigin = '0 0';
    cv.style.transform = on ? 'scale(' + NEAR_SCALE + ')' : '';
  }

  function update(x, z, target) {
    if (isFinite(x) && isFinite(z)) { px = x; pz = z; }
    if (target && isFinite(target.x) && isFinite(target.z)) {
      setNear(Math.hypot(x - target.x, z - target.z) <= NEAR_M);
    }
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
    /* where the disc actually is, in CSS px, so anything that hangs off it (the speed dial)
       reads one source instead of recomputing the same fraction and drifting from it */
    box() { return { cx: pcx, cy: pcy, r }; },   /* the PLACED centre, after the edge clamp */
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
