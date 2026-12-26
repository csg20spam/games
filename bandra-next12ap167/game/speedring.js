/* game/speedring.js - the speed dial.

   A ring with the number inside it, a pink arc for the speed he is actually carrying, and a
   dashed cream rim in the disc's own language so the two read as one instrument.

   WHERE IT SITS, AND WHY NOT UNDER THE THUMB. The joystick owns the bottom-left corner - 76 px
   at left 26 / bottom 26, so on a 390x844 screen its centre is (64,780) and its top edge is
   102 px above the bottom safe area - and the action cluster owns the bottom-right. A dial is
   READ, not pressed, so it does not need to be inside a thumb arc. It needs to be inside the
   line the eye already travels between the road and the disc. So it hangs directly under the
   disc, on the disc's own centre line, one gap below the torn edge: one instrument with two
   parts, and no new place on the screen for the player to learn. The anchor is read from the
   minimap's own box() rather than recomputed here, because two constants that each look right
   and disagree is this project's recurring defect.

   IT CANNOT SHOW A STALE NUMBER. The speed lives in the world and changes every frame, so the
   dial reads it itself on rAF instead of waiting for a caller to push it: one Math.abs and one
   Math.round per frame, and a repaint only when the integer changes. setSpeed() is there for
   the harness and for anything that would rather push. */

export function createSpeedRing(host, opts = {}) {
  const doc = document;
  const cv = doc.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;z-index:5;pointer-events:none;display:block';   /* under the payoff card, see the ladder in index.html */
  (host || doc.body).appendChild(cv);
  const ctx = cv.getContext('2d');

  const MAX_KMH = opts.maxKmh == null ? 50 : opts.maxKmh;   /* the auto's ceiling is 12.25 m/s = 44 km/h */
  const R_F_PORTRAIT = opts.rF == null ? 0.078 : opts.rF;    /* of the width: 30 px on 390 */
  const R_F_LANDSCAPE = opts.rFLandscape == null ? 0.040 : opts.rFLandscape;
  /* 12 -> 28. At 12 the dial's top rim sat over the disc's bottom rim by 11 px at all three
     viewports - 390x844, 360x800 and 844x390 - because the disc's own dashed rim extends
     MARGIN past its radius and the gap was measured from the radius. 28 clears the rim with
     5 px to spare in every case, and it is one number rather than a per-orientation pair
     because the overlap was 11 px in all three. */
  const GAP = opts.gap == null ? 28 : opts.gap;              /* clear of the disc's torn edge */

  const PAPER = opts.paper || '#fff4db';
  const PINK = opts.pink || '#e3556a';
  const ORANGE = opts.orange || '#ff8a1e';
  const INK = opts.ink || '#2a2a2a';
  const DASH = opts.dash || '#5c4b36';   /* the disc's rim dashes, so the two match */

  let w = 0, h = 0, dpr = 1, r = 0, cx = 0, cy = 0;
  let anchorCx = -1, anchorCy = -1, anchorR = -1;   /* the disc's box this dial was placed against */
  let kmh = 0, limit = 0, shown = false;
  let key = '', draws = 0, lastArcDeg = 0;
  let pushed = null;                                        /* setSpeed() value, m/s, or null */

  function minimapBox() {
    try { const m = window.__minimap; if (m && typeof m.box === 'function') return m.box(); } catch (e) {}
    return null;
  }

  function size() {
    const vw = window.innerWidth || 891, vh = window.innerHeight || 412;
    const d = Math.min(3, window.devicePixelRatio || 1);
    const portrait = vh > vw;
    const rr = Math.max(16, Math.round(vw * (portrait ? R_F_PORTRAIT : R_F_LANDSCAPE)));
    const box = minimapBox();
    const dcx = box ? box.cx : Math.round(vw * 0.169);
    const dbottom = box ? box.cy + box.r : Math.round(vh * 0.169) + Math.round(vw * (portrait ? 0.13 : 0.085));
    anchorCx = box ? box.cx : -1; anchorCy = box ? box.cy : -1; anchorR = box ? box.r : -1;
    const ccx = Math.round(dcx), ccy = Math.round(dbottom + GAP + rr);
    const half = rr + 4;
    if (vw === w && vh === h && d === dpr && rr === r && ccx === cx && ccy === cy) return false;
    w = vw; h = vh; dpr = d; r = rr; cx = ccx; cy = ccy;
    cv.width = Math.round(half * 2 * d);
    cv.height = Math.round(half * 2 * d);
    cv.style.width = (half * 2) + 'px';
    cv.style.height = (half * 2) + 'px';
    cv.style.left = (ccx - half) + 'px';
    cv.style.top = (ccy - half) + 'px';
    key = '';
    return true;
  }

  const centre = () => (r + 4) * dpr;

  /* THE DIAL READS WHAT THE CAR DOES, NOT WHAT IT IS ASKED TO DO (155).
     It used to return Math.abs(CAR.speed) - the speed the car is being driven at - which is a
     number about the input, not about the world. A playtester watched 19 km/h on a dial beside an
     auto that was visibly not moving, and six wedges in eleven minutes came from a human reading
     that instrument. So the dial now reads the car's own displacement.
     WHAT QUANTITY IT IS, EXACTLY: metres of ground covered divided by SIM seconds, taken from the
     world's own clock (the job's st.t, which the world integrates on the same clamped dt as every
     other system). Dividing by sim time rather than by wall time is what keeps it frame-rate
     independent: at 1.8 fps or 60 fps the same drive reads the same number, because both the
     distance and the clock advance by the same steps. It is therefore a number about the CAR.
     A wall-clock version of this would read low on a slow device - the fault this build already
     has once, in the fare clock - and would have made the dial a number about the browser.
     Below ~0.05 s of sim time between samples there is nothing to divide by, so the last good
     reading is held rather than a spike being printed. */
  let lastX = null, lastZ = null, lastT = null, measured = 0;
  function simClock() {
    try { const st = window.__job && window.__job.state; if (st && typeof st.t === 'number') return st.t; } catch (e) {}
    return null;
  }
  function readSpeed() {
    if (pushed != null) return pushed;
    try {
      const g = window.__foot && window.__foot.game;
      const c = g && g.world && g.world.car;
      if (!c || typeof c.x !== 'number' || typeof c.z !== 'number') return 0;
      const t = simClock();
      if (t == null) return Math.abs(typeof c.speed === 'number' ? c.speed : 0);
      if (lastX == null) { lastX = c.x; lastZ = c.z; lastT = t; return 0; }
      const dt = t - lastT;
      if (dt > 0.05) {
        const d = Math.hypot(c.x - lastX, c.z - lastZ);
        measured = d / dt;
        lastX = c.x; lastZ = c.z; lastT = t;
      }
      return measured;
    } catch (e) {}
    return 0;
  }

  /* SHOWN ONLY WHILE SEATED. On foot there is no speed to report and a dial reading 0 would say
     the auto is stopped, which is a different fact. Nothing is drawn rather than something
     wrong - and a hidden canvas carries no text for a screen reader to find. */
  function seatedNow() {
    if (opts.alwaysShow) return true;
    try {
      const g = window.__foot && window.__foot.game;
      if (!g) return false;
      if (g.state === 'DRIVING') return true;
      if (g.player && g.player.car) return true;
    } catch (e) {}
    return false;
  }

  function draw() {
    const c = centre(), R = r * dpr, d = dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!shown) return;

    const km = Math.min(MAX_KMH, kmh);
    const frac = Math.max(0, Math.min(1, km / MAX_KMH));
    const lim = limit > 0 ? Math.max(0, Math.min(1, limit / MAX_KMH)) : 0;
    const start = -Math.PI / 2;
    const ar = R * 0.80;                       /* the arc runs inside the paper, not on its edge */
    const lw = Math.max(3 * d, R * 0.17);

    /* A PAPER FACE, NOT A FLOATING RING. The first pass was a ring on nothing, and on the game's
       own dark ground the ink number disappeared into it. The dial is a slip of the same paper
       as the disc: cream face, dark dashes on the rim, the arc laid on the face. */
    ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2);
    ctx.fillStyle = PAPER; ctx.fill();
    ctx.beginPath(); ctx.arc(c, c, R - 0.8 * d, 0, Math.PI * 2);
    ctx.setLineDash([2.6 * d, 2.4 * d]);
    ctx.strokeStyle = DASH; ctx.lineWidth = 1.3 * d; ctx.stroke();
    ctx.setLineDash([]);

    /* the track: everything the arc could fill */
    ctx.beginPath(); ctx.arc(c, c, ar, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(42,42,42,0.14)'; ctx.lineWidth = lw; ctx.stroke();

    /* the arc: pink to the limit, orange past it, so the one number that matters has a colour */
    if (frac > 0.0005) {
      const upTo = lim > 0 ? Math.min(frac, lim) : frac;
      ctx.lineCap = 'round';
      if (upTo > 0.0005) {
        ctx.beginPath(); ctx.arc(c, c, ar, start, start + upTo * Math.PI * 2);
        ctx.strokeStyle = PINK; ctx.lineWidth = lw; ctx.stroke();
      }
      if (lim > 0 && frac > lim) {
        ctx.beginPath(); ctx.arc(c, c, ar, start + lim * Math.PI * 2, start + frac * Math.PI * 2);
        ctx.strokeStyle = ORANGE; ctx.lineWidth = lw; ctx.stroke();
      }
      lastArcDeg = frac * 360;
    } else { lastArcDeg = 0; }

    /* the number, in ink, optically centred: digits sit high in their em box, so the baseline
       goes down by a tenth of the size rather than the box being centred on the middle */
    const fs = Math.round(R * 0.52);
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '600 ' + fs + 'px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif';
    const txt = String(Math.round(km));
    ctx.fillText(txt, c, c + fs * 0.36);
    if (R >= 26 * d) {
      ctx.font = '600 ' + Math.round(fs * 0.34) + 'px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(42,42,42,0.62)';
      ctx.fillText('km/h', c, c + fs * 0.36 + Math.round(fs * 0.52));
    }
    draws++;
  }

  function tick() {
    /* THE ANCHOR IS RE-READ, not trusted from creation time: the disc is created by another
       module and can be sized or moved after this one exists (a rotate, a resize, a mount order
       that puts the dial first). If the disc's box has changed, the dial moves with it. */
    const b = minimapBox();
    if (b && (b.cx !== anchorCx || b.cy !== anchorCy || b.r !== anchorR)) size();
    const wasShown = shown;
    shown = seatedNow();
    const k = Math.min(MAX_KMH, Math.round(Math.abs(readSpeed()) * 3.6));
    const nk = shown ? (k + '|' + limit + '|' + r + '|' + dpr) : 'hidden';
    if (nk !== key) { key = nk; kmh = k; draw(); }
    else if (wasShown !== shown) { draw(); }
  }

  let raf = 0, alive = true;
  function loop() {
    if (!alive) return;
    if (typeof document === 'undefined' || document.visibilityState !== 'hidden') tick();
    raf = requestAnimationFrame(loop);
  }

  size();
  tick();
  raf = requestAnimationFrame(loop);
  window.addEventListener('resize', () => { size(); key = ''; tick(); });

  return {
    canvas: cv,
    /* the harness and anything that would rather push than be read */
    setSpeed(mps) { pushed = Math.abs(mps); key = ''; tick(); },
    release() { pushed = null; key = ''; },
    setLimit(kmhIn) { limit = kmhIn || 0; key = ''; tick(); },
    refresh() { size(); key = ''; tick(); },
    box() { return { cx, cy, r }; },
    state() { return { shown, kmh, limit, r, cx, cy, draws, arcDeg: lastArcDeg, key }; },
    destroy() { alive = false; if (raf) cancelAnimationFrame(raf); cv.remove(); },
  };
}
