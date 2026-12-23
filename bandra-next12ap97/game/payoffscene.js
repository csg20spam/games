/* payoffscene.js - the hand-over, on screen.
 *
 * Built against payoff-design.md. The ceremony decays with repetition, the
 * content does not: three bands from payoff.js, and the vendor's line plays in
 * every one of them.
 *
 * WHAT THIS OWNS, AND WHAT IT DOES NOT
 *   Owns: the carried object's arc, the dish prop, the slip (the same card face
 *   as the share card, drawn from cardface.js), the vendor's line as a subtitle
 *   anchored to their head, the fare counting up, the stamp, and the timing.
 *   Does not own: the vendor's body, the counter, the camera. Those are the
 *   world's. The scene asks for screen anchors and a camera push, and the world
 *   does the rest. A scene that animated a vendor it does not own would be the
 *   second place the vendor exists.
 *
 * THE ONE NUMBER
 *   Time from the hold completing to the card being readable: 2.15 s on the
 *   first, 1.40 s on the fifth to nineteenth, 0.80 s on the twentieth and after.
 *   Over three seconds at the fortieth and the payoff has become a tax.
 *
 * IT NEVER TAKES THE CONTROLS
 *   Nothing here captures input except the card itself and its one button. The
 *   world keeps running, the player can walk, drive and look, and the card is
 *   pinned to the screen, not to the camera.
 */

import { drawDishFace } from '../collect/cardface.js';
import { planFor } from './payoff.js';

export const PAYOFF_LAYOUT = {
  cardH: 0.60,        /* of viewport height: 247 px at 412. 0.51 gave a 167 px slip whose till rows
                         printed at 7.5 px, too small to read at arm's length; at 0.60 they are 9 px.
                         0.64 would be 9.5 px but the tallest card then reaches the gas button */
  aspect: 1080 / 1350,
  inset: 12,          /* from the right and the top: above the gas and the brake */
  chipH: 34
};

const easeOutCubic = u => 1 - Math.pow(1 - u, 3);
const easeOutBack = (u, s = 1.15) => 1 + (s + 1) * Math.pow(u - 1, 3) + s * Math.pow(u - 1, 2);
const clamp01 = u => (u < 0 ? 0 : u > 1 ? 1 : u);
const seg = (t, start, dur) => clamp01((t - start) / (dur || 1e-6));

/* the props, by supply and by dish family: one shape each, no models */
const SUPPLY = {
  pav:     { kind: 'crate', w: 34, h: 22, fill: '#a9793f', rim: '#7d5626' },
  ice:     { kind: 'tray',  w: 36, h: 16, fill: '#cfd6d9', rim: '#9aa4a8' },
  coffee:  { kind: 'cups',  w: 30, h: 20, fill: '#e7e2d6', rim: '#8d6a4a' },
  tray:    { kind: 'steel', w: 38, h: 12, fill: '#c3c8cc', rim: '#8f979c' },
  mithai:  { kind: 'tray',  w: 36, h: 14, fill: '#d9b45a', rim: '#a8862f' }
};
const DISH = {
  plate:  { fill: '#efe9dc', rim: '#b8ae9a' },
  leaf:   { fill: '#4f7a3a', rim: '#33512a' },
  paper:  { fill: '#e8dcc2', rim: '#b9a884' },
  bag:    { fill: '#c98d4b', rim: '#8d5f2c' },
  glass:  { fill: '#cfe3e8', rim: '#93b3ba' }
};
/* fascia colours: the band on the head of the slip. The world has the real fascia
   for each shop; until it passes one, the slip picks a stable colour from the
   place's name, so two shops on the same street never look like the same card. */
const FASCIA = ['#8f2f24', '#1f5f5b', '#b06a1f', '#2d3f6b', '#5c6b2f', '#7a2f4f', '#25505f', '#8a5a2b'];
function fasciaFor(name) {
  let h = 2166136261;
  for (let i = 0; i < String(name).length; i++) { h ^= String(name).charCodeAt(i); h = Math.imul(h, 16777619); }
  return FASCIA[Math.abs(h) % FASCIA.length];
}

const dishFamily = dish => {
  const d = String(dish || '').toLowerCase();
  if (/shake|coffee|juice|lassi|chai|drink|soda|cola|boba/.test(d)) return 'glass';
  if (/sandwich|roll|pav|burger|pizza|frankie|wrap/.test(d)) return 'paper';
  if (/mithai|sweet|barfi|ladoo|cake|brioche|dessert/.test(d)) return 'bag';
  if (/rice|sadam|biryani|thali|curry|dosa|idli/.test(d)) return 'leaf';
  return 'plate';
};


/* ---------- the receipt ----------
   A repeat visit has no joke, and a card with no joke used to be mostly air. A
   till slip is the densest paper a person handles: lines. Every row here is a
   fact the ledger already holds - how many times he has been here, what he took,
   how far the street is, and when. No invented numbers, no totals: the design
   forbids a running total on the card, so the fare stays the last line. */
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const two = n => String(n).padStart(2, '0');
function receiptRows(result) {
  const face = result.face || {};
  const n = result.n || 1;
  const rows = [['VISIT', String(n)]];
  /* THE QUANTITY ROW IS THE DISH COUNT, NOT THE VISIT COUNT. One integer was feeding both rows
     and only one of them means it: on a first visit n is 1, so the row read "x1" and looked like
     a quantity; on a repeat the same row printed n, and a seventeenth visit to Persian Darbar
     read "MUTTON RAAN BIRYANI x17" - telling the player he had ordered seventeen biryanis. The
     visit count belongs in the VISIT row above and nowhere else. The dish count is what the
     hand-over actually handed over, which is one dish per visit unless a caller says otherwise. */
  if (face.dish) rows.push([face.dish, 'x' + (result.qty > 0 ? Math.round(result.qty) : 1)]);
  const prog = result.progress && result.progress.streets;
  if (prog && face.street) {
    const row = prog.find(s => (s.name || '').toLowerCase() === face.street.toLowerCase());
    /* a till row is a label and a value on one line: the layer's short street is
       what the field exists for, and it never has to be truncated */
    /* ALBUM, BECAUSE THE STRIP PRINTS RUN. The card is the album's object, so its row is the
       album's count; the strip counts the run. */
    /* THE STREET PRINTS ONCE. The card already sets the street under the dish, and this row put it
       on the paper a second time - "30th Road" over "30TH ROAD  ALBUM 16/16", seen on a real served
       fare. The row keeps the album count and drops the repeat; the street keeps the line under the
       dish, where the hierarchy work put it. */
    if (row) rows.push(['ALBUM', `${row.found}/${row.total}`]);
  }
  if (result.at) {
    const d = new Date(result.at);
    if (!isNaN(d.getTime())) {
      rows.push([`${two(d.getDate())} ${MONTHS[d.getMonth()]}`, `${two(d.getHours())}:${two(d.getMinutes())}`]);
    }
  }
  return rows;
}

export function createPayoffScene(root, opts = {}) {
  const style = document.createElement('style');
  style.textContent = `
  .gl-payoff{position:absolute;inset:0;pointer-events:none;overflow:hidden}
  .gl-payoff canvas.ov{position:absolute;inset:0;width:100%;height:100%}
  .gl-payoff .slip{position:absolute;transform-origin:50% 50%;will-change:transform,opacity;
    pointer-events:auto;cursor:pointer;
    filter:drop-shadow(0 10px 18px rgba(0,0,0,.42)) drop-shadow(0 2px 3px rgba(0,0,0,.30))}
  .gl-payoff .slip canvas{width:100%;height:100%;display:block}
  /* THE STAMP. Once the dish is cold the paper in his hand says so, in the margin, the way
     a counter stamps a bill - so the receipt carries the fact to the end screen and the end
     screen confirms something he already saw instead of telling him news. */
  .gl-payoff .slip .coldstamp{position:absolute;left:50%;bottom:9px;transform:translateX(-50%) rotate(-4deg);
    border:2px solid #8f2f24;color:#8f2f24;font:800 10.5px/1 system-ui,sans-serif;
    letter-spacing:.2em;padding:4px 7px 3px;border-radius:2px;opacity:.92;display:none;
    background:rgba(243,235,216,.55)}
  .gl-payoff .slip.cold .coldstamp{display:block}
  /* THE FALLBACK THAT DOES NOT NEED A SINGLE FRAME OF JAVASCRIPT. The slip starts at
     opacity 0 and the entrance is JS-driven; if the main thread is starved - a slow
     phone, a heavy frame, a headless page at 2 fps - the slip stayed invisible while the
     player stood at the counter. This animation runs on the compositor's own clock, so
     the card becomes visible 1.2 s after it is created whether or not any tick ran. It
     starts after the JS entrance would have landed, so when frames are healthy the class
     is already gone and this never plays. */
  @keyframes gl-slip-fallback{from{opacity:0}to{opacity:1}}
  .gl-payoff .slip.autoin{animation:gl-slip-fallback 300ms ease-out 1200ms both}
  /* the button is a tear-off tab on the slip, not a web button under it */
  .gl-payoff .slip .next{position:absolute;left:0;right:0;bottom:-52px;height:44px;
    border:0;border-top:1px dashed rgba(0,0,0,.28);border-radius:0 0 5px 5px;
    background:#efe6d1;color:#171717;
    font:800 11.5px/1 system-ui,sans-serif;letter-spacing:.02em;cursor:pointer;
    display:none;align-items:center;justify-content:center}
  .gl-payoff .slip.read .next{display:flex}
  .gl-payoff .line{position:absolute;transform:translate(-50%,0);max-width:360px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
    background:rgba(10,12,12,.72);color:#fff;border-radius:10px;padding:7px 11px;
    font:600 13.5px/1.28 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
    opacity:0;transition:opacity .18s}
  .gl-payoff .line.on{opacity:1}
  .gl-payoff .chip{position:absolute;right:12px;top:12px;height:34px;border-radius:8px;
    background:rgba(14,18,16,.72);color:#fff;display:none;align-items:center;gap:7px;
    padding:0 10px;font:700 11.5px/1 system-ui,sans-serif;pointer-events:auto;cursor:pointer;
    /* a chip cut mid-word is worse than a shorter chip */
    max-width:min(62vw,300px);white-space:nowrap;overflow:hidden}
  .gl-payoff .chip span{overflow:hidden;text-overflow:ellipsis}
  .gl-payoff .chip.on{display:flex}
  .gl-payoff .chip i{width:7px;height:7px;border-radius:50%;background:#F2C400;display:block}
  `;
  document.head.appendChild(style);

  const wrap = document.createElement('div');
  wrap.className = 'gl-payoff';
  wrap.innerHTML = `<canvas class="ov"></canvas>
    <div class="line"></div>
    <div class="slip"><canvas></canvas><div class="coldstamp">COLD</div><button class="next" type="button"></button></div>
    <div class="chip"><i></i><span></span></div>`;
  root.appendChild(wrap);

  const ov = wrap.querySelector('canvas.ov');
  const ctx = ov.getContext('2d');
  const slipEl = wrap.querySelector('.slip');
  const slipCv = slipEl.querySelector('canvas');
  const sctx = slipCv.getContext('2d');
  const lineEl = wrap.querySelector('.line');
  const nextBtn = slipEl.querySelector('.next');
  const chipEl = wrap.querySelector('.chip');

  const state = {
    t: 0,
    phase: 'idle',          /* idle | handover | landing | read | dismissed */
    band: null,
    plan: null,
    cardInPlace: false,
    cardInPlaceMs: 0,
    camPush: 0,
    fare: 0,
    stampAt: null,
    stampShown: false,
    dismissed: false,
    cardRect: null
  };

  let anchors = {
    playerHand: { x: 0, y: 0 },
    vendorHand: { x: 0, y: 0 },
    vendorHead: { x: 0, y: 0 },
    counter: { x: 0, y: 0 }
  };
  let vw = 915, vh = 412;
  let result = null;
  let extras = { vendorLine: '', nextLabel: 'Agla', garage: '' };
  let onNext = null, onExpand = null;

  /* the card's resting slot: right edge, above the gas and the brake. The design
     says lower right; the driving chrome is at lower right, so the slip sits at
     the lower right of the space that is free, which is the same corner. */
  function cardSlot() {
    const inset = PAYOFF_LAYOUT.inset;
    let h = Math.round(vh * PAYOFF_LAYOUT.cardH);
    let w = Math.round(h * PAYOFF_LAYOUT.aspect);
    /* THE CARD MAY NEVER BE WIDER THAN THE SCREEN IT IS ON. The size is taken from the height
       (0.60 of the viewport, aspect 1080/1350), which on a tall phone is fine and on a short one
       is not: at 390x844 it computed 405 px wide against a 390 px screen, so the right edge sat
       at 378 and the left at -27, and the critic measured the box at [-32, 52, 415, 514] - a tap
       near its bottom landed on the street because the box and the drawing disagreed. The height
       is the preference; the width is capped at the screen less its two insets, and the height
       follows the cap so the card keeps its own aspect and the canvas is drawn at the size it is
       given rather than squashed into it. */
    const maxW = Math.max(120, vw - inset * 2);
    if (w > maxW) { w = maxW; h = Math.round(w / PAYOFF_LAYOUT.aspect); }
    return { w, h, right: vw - inset, top: inset };
  }

  /* declared above resize() so the resize path can invalidate it: a `let` below the first
     call would be in its temporal dead zone, which is a crash this build has already had once */
  let drawnKey = '';
  function resize(viewport) {
    /* A viewport of zero is a canvas that was never sized, and a card drawn into
       one is a card nobody sees. The scene never trusts the number it is handed:
       it keeps the last size that worked, and falls back to the window. */
    const ok = v => typeof v === 'number' && isFinite(v) && v >= 40;
    const w0 = ok(viewport.w) ? viewport.w : (ok(vw) ? vw : (window.innerWidth || 915));
    const h0 = ok(viewport.h) ? viewport.h : (ok(vh) ? vh : (window.innerHeight || 412));
    vw = Math.round(w0); vh = Math.round(h0);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    ov.width = Math.round(vw * dpr); ov.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = cardSlot();
    slipEl.style.width = s.w + 'px'; slipEl.style.height = s.h + 'px';
    /* A LAYOUT CHANGE CLEARS THE BITMAP AND THE DRAW THEN DECIDES THERE IS NOTHING TO DO.
       Setting width/height on a canvas resets it, and drawCard() returns early when its key
       matches the last draw - which it always does on a rotation, because the fare and the
       card are the same. So the card re-slotted, the canvas was cleared, and nothing repainted
       it: a player who rotated once had an empty card with only the Agla bar for the rest of
       the fare, in either orientation. The key is invalidated here so the redraw happens. */
    slipCv.width = Math.round(s.w * 2); slipCv.height = Math.round(s.h * 2);
    slipEl.style.right = PAYOFF_LAYOUT.inset + 'px';
    slipEl.style.top = s.top + 'px';
    state.slot = s;
    state.cardRect = { left: s.right - s.w, top: s.top, w: s.w, h: s.h };
    /* the resize cleared the bitmap above, and drawCard() would have returned early because
       its key had not changed - the same fare, the same card, a different canvas. */
    drawnKey = '';
    drawCard();
    place();
  }

  /* the line is anchored to the vendor, not centred on the screen, but it may
     never slide under the slip: clamp it to the space left of the card */
  function place() {
    const halfW = (lineEl.offsetWidth || 0) / 2;
    const maxRight = (state.cardRect ? state.cardRect.left : vw) - 10;
    let cx = Math.min(anchors.vendorHead.x, maxRight - halfW);
    cx = Math.max(cx, 10 + halfW);
    lineEl.style.left = cx + 'px';
    /* below the counter line, not across the hand-over: the counter face is the
       only part of the frame that is empty at the moment the tray changes hands */
    lineEl.style.top = (anchors.counter.y + 28) + 'px';
  }

  /* the slip: the same face as the share card, at slip size, redrawn only when
     the fare integer or the stamp changes */
  function drawCard() {
    if (!result) return;
    const w = slipCv.width, hMax = slipCv.height;
    /* the paper is a receipt every time: the joke is the extra line a first
       visit earns, not a different kind of card. extras.receiptAlways === false
       turns the till off and leaves the first visit spare. */
    const rows = extras.receiptAlways === false ? [] : receiptRows(result);
    const key = `${state.fare}|${state.stampShown}|${result.cardId}|${result.face.line ? 1 : 0}|${result.n}|${rows.length}`;
    if (key === drawnKey) return;
    drawnKey = key;
    sctx.clearRect(0, 0, w, hMax);
    const face = {
      w, h: hMax,
      values: {
        dish: result.face.dish,
        place: result.face.place,
        street: result.face.street,
        line: result.face.line || '',
        fare: state.fare,
        garage: extras.garage || '',
        fascia: extras.fascia || fasciaFor(result.face.place || result.face.dish),
        /* the band is the shopboard: the shop's own name, in the shop's colour */
        bandLabel: result.face.place || result.face.dish || '',
        rows
      },
      /* the stamp goes under the type: ink on paper, type on ink */
      under: state.stampShown ? (c2, w2, h2) => { state.underCalls = (state.underCalls || 0) + 1; drawStamp(w2, h2); } : undefined
    };
    /* measure, then cut the paper: the card is as long as what is printed on it,
       with a floor so a two-line receipt is still a card and a ceiling so it can
       never grow past the slot the layout gave it */
    const m = drawDishFace(sctx, face);
    /* THE FOOT WAS A QUARTER OF THE PAPER. need was content + w * 0.30, and with the fare riding the
       content that 0.30 became blank paper below the FARE - about 75 CSS px on a real served fare,
       which reads as a hole rather than as the foot of a receipt. 0.22 still clears the fare band and
       the stamp. Measured on both a repeat and a first visit. */
    const need = Math.round(((m && m.bottom) || 0) + w * 0.22);
    const h = Math.max(Math.round(w * 1.0), Math.min(hMax, need));
    if (h !== hMax) {
      slipCv.height = h;
      slipEl.style.height = (h / 2) + 'px';
    }
    sctx.clearRect(0, 0, w, h);
    drawDishFace(sctx, { ...face, h });
    state.cardH = h;
    if (state.slot) {
      state.cardRect = {
        left: state.slot.right - state.slot.w,
        top: state.slot.top,
        w: state.slot.w,
        h: h / 2
      };
    }
  }

  function drawStamp(w, h) {
    const mark = result.stamp ? (result.stamp.label + ' poora') : (result.face.mark || '');
    if (!mark) return;
    const lines = String(mark).split('\n');
    const hunt = !result.stamp;
    const u = state.stampScale == null ? 1 : state.stampScale;
    sctx.save();
    /* the stamp lands on empty paper: bottom left, where the fare band has nothing
       but the garage line, never across the place, the street or the joke */
    /* the stamp lands on empty paper: the bottom band, left of the fare, under the
       joke. Never across the dish, the place, the street or the line. */
    /* clear of the fare: FARE +13 is set hard right on the same band, so the
       rubber is smaller and further left than the free space would allow */
    sctx.translate(w * 0.295, h * 0.936);
    sctx.rotate(-0.085);
    sctx.scale(u, u);
    const bw = w * (hunt ? 0.53 : 0.56), bh = h * 0.086;
    sctx.strokeStyle = 'rgba(150,44,34,0.62)';
    sctx.lineWidth = Math.max(2, w * 0.012);
    sctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
    sctx.lineWidth = Math.max(1, w * 0.005);
    sctx.strokeRect(-bw / 2 + w * 0.018, -bh / 2 + h * 0.012, bw - w * 0.036, bh - h * 0.024);
    sctx.fillStyle = 'rgba(150,44,34,0.70)';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    const inner = bw - w * 0.05;
    lines.forEach((ln, i) => {
      const txt = ln.toUpperCase();
      let size = hunt ? w * 0.050 : w * 0.058;
      sctx.font = `800 ${Math.round(size)}px system-ui, sans-serif`;
      /* fit the word inside the rubber: a stamp that runs off the slip is a bug */
      let guard = 0;
      while (sctx.measureText(txt).width > inner && size > 8 && guard++ < 40) {
        size -= 1;
        sctx.font = `800 ${Math.round(size)}px system-ui, sans-serif`;
      }
      const y = lines.length === 1 ? 0 : (i === 0 ? -bh * 0.20 : bh * 0.24);
      sctx.fillText(txt, 0, y);
    });
    sctx.restore();
  }

  /* ---- its own clock --------------------------------------------------------
     The slip is DOM plus 2D canvas art. It does not need WebGL, so it must not
     stop when the world's frame loop stops: a lost GL context used to freeze the
     card mid hand-over and leave the player on a dimmed screen with no exit.
     The scene therefore drives itself from requestAnimationFrame, and a caller
     that steps it by hand (tests, harnesses) passes selfLoop: false. */
  const selfLoop = opts.selfLoop !== false;
  let raf = 0, lastMs = 0, landTimer = 0;

  /* THE CARD LANDS ON THE WALL CLOCK, NOT ON HOW MANY FRAMES HAPPENED.
     state.t used to be the only clock, fed by a dt clamped to 0.05 s per frame, so on a
     slow page the card's own timeline ran at a fraction of real time: at 2.5 fps the
     1.0 s entrance took eight seconds of walking, and at 1 fps it never arrived at all -
     the slip sat in the DOM at opacity 0 while the player stood at the counter. The
     timeline is now elapsed time since begin(), and a wall-clock watchdog lands the card
     even if not a single frame runs in between. */
  const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  function land() {
    if (state.cardInPlace || state.phase === 'dismissed' || state.phase === 'idle') return;
    state.cardInPlace = true;
    state.phase = 'read';
    /* how long the card took to arrive, in wall time from its own begin(): the number
       that says whether the entrance is honest on a slow phone */
    state.landedMs = Math.round(nowMs() - (state.bornAt || nowMs()));
    /* the JS entrance won: cancel the fallback outright rather than just unhooking the
       class, so a card that lands while the fallback is mid-fade snaps to opaque instead
       of dipping back to zero */
    slipEl.style.animation = 'none';
    slipEl.classList.remove('autoin');
    slipEl.style.transition = '';
    slipEl.style.transform = 'translate(0,0) rotate(-1.1deg) scale(1)';
    slipEl.style.opacity = '1';
    slipEl.classList.add('read');
    slipEl.classList.remove('autoin');
    lineEl.classList.remove('on');
    if (landTimer) { clearTimeout(landTimer); landTimer = 0; }
    drawnKey = '';
    drawCard();
  }
  function loop(ms) {
    const dt = Math.min(0.05, Math.max(0, (ms - lastMs) / 1000)) || 0.016;
    lastMs = ms;
    tick(dt);
    drawOverlay();
    /* nothing to animate once the card is read and dismissed: the chip is DOM */
    if (state.phase === 'idle' || state.phase === 'dismissed') { raf = 0; return; }
    raf = requestAnimationFrame(loop);
  }
  function startLoop() {
    if (!selfLoop || raf) return;
    lastMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    raf = requestAnimationFrame(loop);
  }
  function stopLoop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

  /* ONE PLACE DECIDES WHETHER THE SLIP IS ON SCREEN. Visibility is a function of the
     phase; nothing else writes display on this node. Before this, dismiss() set
     display:none and begin() never cleared it, so the SECOND card was born invisible -
     and the first one read to any instrument as "class slip read, opacity 1, nothing on
     screen", which is a card that deleted itself. Phase is the state; this is the only
     thing that turns it into pixels. */
  function syncVisibility() {
    const gone = state.phase === 'dismissed' || state.phase === 'idle';
    slipEl.style.display = gone ? 'none' : '';
    if (gone) {
      slipEl.style.opacity = '0';
      slipEl.classList.remove('read');
    }
  }

  function begin(res, o = {}) {
    slipEl.classList.remove('cold');      /* a new card starts clean */
    result = res;
    extras = { vendorLine: o.vendorLine || '', nextLabel: o.nextLabel || 'Agla', garage: o.garage || '', receiptAlways: !!o.receiptAlways };
    /* a handler given to the scene belongs to the scene: a per-card handler wins,
       but begin() must not silently drop one passed at construction */
    onNext = o.onNext || opts.onNext || null;
    onExpand = o.onExpand || opts.onExpand || null;
    const plan = planFor(o.visits || 1, !!o.fastHandover);
    const dishStart = plan.arcStart + plan.arc + 0.1;
    state.band = plan.key;
    state.plan = {
      ...plan,
      reachStart: plan.key === 'A' ? 0.3 : 0.22,
      reachDur: 0.6,
      lineStart: 0.4,
      dishStart,
      dishDur: plan.key === 'C' ? 0.35 : 0.6,
      stampDelay: 0.15
    };
    state.t = 0;
    /* the wall clock the entrance is measured from: see tick() */
    state.bornAt = nowMs();
    state.phase = 'handover';
    state.cardInPlace = false;
    state.cardInPlaceMs = Math.round((plan.cardStart + plan.cardDur) * 1000);
    /* THE FARE IS ON THE CARD FROM THE FIRST FRAME IT IS DRAWN, including the frames it
       is still falling in. It was 0 until the card landed, so any frame during the
       throw - or any frame after it on a slow phone - showed "FARE +0" on a card that
       says what the trip was worth. The number never animates now: it is printed. */
    state.fare = res.face.fare == null ? 0 : res.face.fare;
    state.stampShown = false;
    state.stampAt = res.stamp || res.face.mark ? plan.cardStart + plan.cardDur + state.plan.stampDelay : null;
    /* a second card must not inherit the first one's animation state */
    slipEl.style.animation = '';
    state.dismissed = false;
    state.camPush = 0;
    drawnKey = '';
    slipEl.className = 'slip autoin';
    syncVisibility();          /* the card that is about to be thrown is on screen */
    /* the slip does not exist before it is thrown: nothing on screen until cardStart */
    slipEl.style.opacity = '0';
    slipEl.style.transform = 'translate(0,0) scale(.9) rotate(6deg)';
    chipEl.classList.remove('on');
    lineEl.classList.remove('on');
    lineEl.textContent = extras.vendorLine;
    nextBtn.textContent = extras.nextLabel;
    drawCard();
    startLoop();
    /* the promise the card makes: it is visible within its own entrance, whatever the
       frame rate. One wall-clock timer, cleared the moment the card lands or is thrown. */
    if (landTimer) clearTimeout(landTimer);
    landTimer = setTimeout(land, Math.round((plan.cardStart + plan.cardDur + 0.35) * 1000));
    return state;
  }

  function tick(dt) {
    if (state.phase === 'idle' || state.phase === 'dismissed') return state;
    const p = state.plan;
    /* self-driven: elapsed time since begin, so a slow frame does not slow the card.
       stepped by hand (tests, harnesses): the caller's dt, as before. */
    if (selfLoop) state.t = Math.max(state.t, (nowMs() - (state.bornAt || nowMs())) / 1000);
    else state.t += dt;
    const t = state.t;

    /* the camera ease is the world's to apply; the scene only says how much */
    state.camPush = p.camera ? p.camera * easeOutCubic(seg(t, 0, p.cameraDur)) : 0;

    /* the line holds until the slip lands, then it goes: two competing text blocks
       at the same moment is one too many, and the card has earned the attention */
    /* a place with no line yet has nothing to say: an empty pill is a bug that
       looks like a design, so the subtitle only exists when there are words in it */
    if (!state.cardInPlace && t >= p.lineStart && extras.vendorLine) lineEl.classList.add('on');

    if (!state.cardInPlace) {
      if (t >= p.cardStart) {
        state.phase = 'landing';
        const u = seg(t, p.cardStart, p.cardDur);
        const e = p.entrance === 'fly' ? easeOutBack(u, 1.1) : easeOutCubic(u);
        const from = anchors.counter;
        const slot = state.cardRect;
        const restCx = slot.left + slot.w / 2, restCy = slot.top + slot.h / 2;
        const cx = from.x + (restCx - from.x) * e;
        const cy = from.y + (restCy - from.y) * e;
        const rot = p.entrance === 'fly' ? 6 * (1 - easeOutCubic(u)) : 0;
        const sc = p.entrance === 'fly' ? 0.62 + 0.38 * easeOutCubic(u) : 1;
        /* the slip's layout box sits at (slot.left, slot.top); move its centre to (cx,cy) */
        slipEl.style.transform =
          `translate(${Math.round(cx - restCx)}px, ${Math.round(cy - restCy)}px)` +
          ` rotate(${rot}deg) scale(${sc})`;
        slipEl.style.opacity = p.entrance === 'fade' ? String(u) : '1';
      }
      if (t >= p.cardStart + p.cardDur) land();
    }


    /* the stamp lands a beat after the slip */
    if (state.stampAt != null && t >= state.stampAt) {
      const u = seg(t, state.stampAt, 0.18);
      state.stampShown = true;
      state.stampScale = 1.12 - 0.12 * easeOutCubic(u);
      drawCard();
    }
    return state;
  }

  function drawOverlay() {
    ctx.clearRect(0, 0, vw, vh);
    if (!result || state.phase === 'idle') return;
    const p = state.plan;
    const t = state.t;
    const supply = SUPPLY[opts.supply] || SUPPLY.tray;

    /* the carried object leaves the player's hand in a shallow arc */
    if (t >= p.arcStart - 0.02 && t < p.arcStart + p.arc + 0.12) {
      const u = seg(t, p.arcStart, p.arc);
      const from = anchors.playerHand, to = anchors.vendorHand;
      const x = from.x + (to.x - from.x) * easeOutCubic(u);
      const lift = Math.sin(Math.PI * u) * 46;
      const y = from.y + (to.y - from.y) * easeOutCubic(u) - lift;
      drawSupply(ctx, supply, x, y, u);
    }

    /* the dish arrives in the vendor's hand after the object is taken */
    const du = seg(t, p.dishStart, p.dishDur);
    if (du > 0) {
      const family = dishFamily(result.face.dish);
      const fam = DISH[family];
      const y = anchors.vendorHand.y + 4 + (1 - easeOutCubic(du)) * 16;
      drawDish(ctx, fam, anchors.vendorHand.x + 12, y, 0.85 + 0.15 * easeOutCubic(du), family);
    }
  }

  function drawSupply(c, s, x, y, u) {
    c.save();
    c.translate(x, y);
    c.rotate(-0.06 + 0.1 * u);
    c.fillStyle = s.fill;
    c.strokeStyle = s.rim;
    c.lineWidth = 1.5;
    const w = s.w, h = s.h;
    if (s.kind === 'crate') {
      roundRect(c, -w / 2, -h / 2, w, h, 3); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-w / 2, -h / 2 + h * 0.42); c.lineTo(w / 2, -h / 2 + h * 0.42); c.stroke();
    } else if (s.kind === 'cups') {
      roundRect(c, -w / 2, -h / 2, w * 0.42, h, 2); c.fill(); c.stroke();
      roundRect(c, -w / 2 + w * 0.5, -h / 2, w * 0.42, h, 2); c.fill(); c.stroke();
    } else {
      roundRect(c, -w / 2, -h / 2, w, h, 4); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(0, -h / 2 + 1, w / 2 - 2, h * 0.28, 0, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
  }

  /* one prop per dish family: a plate, a leaf, a paper wrap, a bag, a glass.
     The family comes from the dish name, so the card and the prop always agree. */
  function drawDish(c, fam, x, y, sc, family) {
    c.save();
    c.translate(x, y);
    c.scale(sc, sc);
    c.fillStyle = fam.fill;
    c.strokeStyle = fam.rim;
    c.lineWidth = 1.4;
    if (family === 'glass') {
      roundRect(c, -7, -18, 14, 24, 3); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(2, -18); c.lineTo(6, -27); c.stroke();
      c.fillStyle = fam.rim;
      roundRect(c, -6, -15, 12, 8, 2); c.fill();
    } else if (family === 'paper') {
      roundRect(c, -13, -9, 26, 18, 3); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-13, -2); c.lineTo(13, -2); c.stroke();
    } else if (family === 'bag') {
      roundRect(c, -11, -12, 22, 22, 3); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-11, -6); c.lineTo(11, -6); c.stroke();
      c.beginPath(); c.moveTo(0, -12); c.lineTo(0, -6); c.stroke();
    } else if (family === 'leaf') {
      c.beginPath(); c.ellipse(0, 0, 22, 9, 0.06, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = fam.rim;
      c.beginPath(); c.ellipse(-2, -1, 9, 4, 0.06, 0, Math.PI * 2); c.fill();
    } else {
      c.beginPath(); c.ellipse(0, 0, 20, 8, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = fam.rim;
      c.beginPath(); c.ellipse(0, -1, 10, 4, 0, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  /* the card drops to a chip: the next errand begins, the receipt stays */
  function dismiss() {
    if (landTimer) { clearTimeout(landTimer); landTimer = 0; }
    if (state.dismissed) return state;
    state.dismissed = true;
    state.phase = 'dismissed';
    /* "Butter chicken, Linking Rd": dish first, street in its short form, never a
       cut-off word */
    const SHORT_STREET = { 'Linking Road': 'Linking Rd', 'Swami Vivekanand Road': 'SV Road',
      'Hill Road': 'Hill Rd', 'Waterfield Road': 'Waterfield Rd' };
    const dish = String(result.face.dish || result.face.place || '');
    const cap = dish ? dish.charAt(0).toUpperCase() + dish.slice(1) : '';
    const street = SHORT_STREET[result.face.street] || result.face.street || '';
    chipEl.querySelector('span').textContent = cap + (street ? ', ' + street : '');
    chipEl.classList.add('on');
    syncVisibility();          /* phase is dismissed: gone, and the button with it */
    lineEl.classList.remove('on');
    ctx.clearRect(0, 0, vw, vh);
    stopLoop();
    return state;
  }

  function skip() {
    if (landTimer) { clearTimeout(landTimer); landTimer = 0; }
    if (!state.plan) return state;
    state.t = Math.max(state.t, state.plan.cardStart + state.plan.cardDur);
    tick(0);
    state.cardInPlace = true;
    state.phase = 'read';
    slipEl.style.transform = 'translate(0,0) rotate(-1.1deg) scale(1)';
    slipEl.style.opacity = '1';
    slipEl.classList.add('read');
    slipEl.classList.remove('autoin');
    state.fare = result.face.fare;
    if (state.stampAt != null) { state.stampShown = true; state.stampScale = 1; }
    drawnKey = ''; drawCard();
    return state;
  }

  slipEl.addEventListener('click', e => {
    if (e.target === nextBtn) return;
    /* THE CARD BODY IS THE CARD. A tap on it collects, which is the gesture the hint
       teaches - it used to open the album instead, so the hint sent a player to tap a
       receipt and get a map. The album is the chip's job. A tap while the card is still
       coming in brings it in rather than collecting one he has not read. */
    if (state.phase === 'read') { if (onNext) onNext(result); return; }
    if (state.phase === 'landing' || state.phase === 'handover') skip();
  });
  nextBtn.addEventListener('click', e => { e.stopPropagation(); if (onNext) onNext(result); });
  chipEl.addEventListener('click', () => { if (onExpand) onExpand(result); });

  resize({ w: vw, h: vh });

  return {
    el: wrap, state, begin, tick, dismiss, skip, resize, drawOverlay, startLoop, stopLoop,
    /* called by the errand layer the frame the dish goes cold; the stamp stays on the
       paper for the rest of the carry and is cleared when the next card begins */
    stampCold() { slipEl.classList.add('cold'); },
    clearStamp() { slipEl.classList.remove('cold'); },
    get looping() { return !!raf; },
    setAnchors(a) { anchors = { ...anchors, ...a }; place(); },
    cardSlot,
    get result() { return result; }
  };
}
