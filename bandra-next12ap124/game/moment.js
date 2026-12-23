/* moment.js - the two seconds after the hand-over, before the receipt.
 *
 * WHAT THIS IS FOR, AND WHAT IT IS NOT. The receipt already says everything the player needs
 * to know and more than the reference's does. What it did not have was a BEAT: the slip
 * appeared in the right column at the instant the dish left his hands, into a HUD that never
 * yielded, with the next fare following straight on. The reference stops the world for two and
 * a half seconds, drops the HUD, and puts the total on an otherwise empty screen - and that is
 * the whole difference between a screen that reports and a screen that lands.
 *
 * SO: the fare total alone, big, for under two seconds, OVER LIVE PLAY - the car, the street and
 * the controls stay behind it and nothing is paused. The HUD is hidden while it is up because
 * the point of the moment is that it is the only thing on screen, and it comes back with the
 * receipt. The sting fires on the frame this appears, not on the frame the receipt does, because
 * a sound that arrives with the paper arrives late.
 *
 * THE RANK IS A NAME, NOT A LEVEL BAR. It moves on fares handed over and never moves back. The
 * thresholds are the reference's shape - start, 3, 6, 10 - with Bandra's own words, and the rank
 * is read from the count this module itself increments, so the number on the card and the number
 * that chose the name are the same number.
 */
const PAPER = '#f3ebd8', INK = '#171512', FADED = '#6b6255';
const STORE = 'bandra.fares.v1';

/* the ladder, lowest first. `at` is the count at which the name starts. */
const RANKS = [
  { at: 0, name: 'NAYA DRIVER' },        /* the new one: nobody knows him yet */
  { at: 3, name: 'BANDRA REGULAR' },     /* three fares in, the street knows the auto */
  { at: 6, name: 'KHAANA EXPRESS' },     /* six: he is the one they call when it must be hot */
  { at: 10, name: 'BANDRA LEGEND' }      /* ten: the corner says his name */
];

export function rankFor(n) {
  let r = RANKS[0];
  for (const k of RANKS) if (n >= k.at) r = k;
  return r.name;
}

export function faresDone() {
  let n = 0;
  try { n = parseInt(localStorage.getItem(STORE) || '0', 10) || 0; } catch (_) { n = 0; }
  return n;
}

export function countFare() {
  const n = faresDone() + 1;
  try { localStorage.setItem(STORE, String(n)); } catch (_) {}
  return n;
}

export function createMoment(root) {
  let wrap = null, bigEl = null, rankEl = null, subEl = null;
  let timer = 0, onEnd = null, up = false;

  function build() {
    wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:20;display:none;align-items:center;' +
      'justify-content:center;pointer-events:none;background:rgba(8,10,9,.34);' +
      'font:800 14px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
    const paper = document.createElement('div');
    paper.style.cssText = 'background:' + PAPER + ';color:' + INK + ';padding:22px 30px 20px;' +
      'border-radius:3px;box-shadow:0 18px 44px rgba(0,0,0,.55),0 3px 8px rgba(0,0,0,.4);' +
      'text-align:center;transform:rotate(-.7deg);min-width:186px';
    rankEl = document.createElement('div');
    rankEl.style.cssText = 'font:800 9.5px/1 system-ui,sans-serif;letter-spacing:.2em;color:' + FADED;
    bigEl = document.createElement('div');
    bigEl.style.cssText = 'font:800 62px/1 system-ui,sans-serif;letter-spacing:-.045em;margin:9px 0 2px';
    subEl = document.createElement('div');
    subEl.style.cssText = 'font:700 10px/1 system-ui,sans-serif;letter-spacing:.22em;color:' + FADED;
    paper.appendChild(rankEl); paper.appendChild(bigEl); paper.appendChild(subEl);
    wrap.appendChild(paper);
    root.appendChild(wrap);
    return wrap;
  }

  /* THE STING: three triangle tones rising to the octave, A to A, over about half a second.
     It reads the page's own audio context rather than making one, so it cannot play into a
     context the game has not started and cannot outlive a mute. A missing or suspended context
     is not an error and not worth a warning: the moment works silently. */
  function sting() {
    try {
      const a = window.__bandraAudio;
      const ctx = a && a.ctx;
      if (!ctx || ctx.state !== 'running' || (a && a.muted)) return;
      const t0 = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
      [[0, 440], [0.11, 554.37], [0.22, 659.25], [0.33, 880]].forEach(([off, hz]) => {
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0 + off);
        g.gain.exponentialRampToValueAtTime(0.9, t0 + off + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.30);
        o.connect(g); g.connect(master);
        o.start(t0 + off); o.stop(t0 + off + 0.32);
      });
    } catch (_) {}
  }

  /* show({ paid, fare, jobs }) - jobs is the fare count AFTER this one, and it is what the
     rank is chosen from, so the card cannot print a name that disagrees with its own number. */
  function show(o, done) {
    if (!wrap) build();
    const paid = o && o.paid != null ? o.paid : 0;
    const jobs = o && o.jobs != null ? o.jobs : faresDone();
    rankEl.textContent = rankFor(jobs);
    bigEl.textContent = (paid >= 0 ? '+' : '') + paid;
    subEl.textContent = jobs + (jobs === 1 ? ' FARE' : ' FARES');
    onEnd = typeof done === 'function' ? done : null;
    wrap.style.display = 'flex';
    up = true;
    /* the HUD yields for exactly as long as this is up. It is hidden here rather than by the
       caller so the two cannot drift apart. */
    try { window.__runhud && window.__runhud.hide && window.__runhud.hide(); } catch (_) {}
    try { window.__plate && window.__plate.hide && window.__plate.hide(); } catch (_) {}
    sting();
    clearTimeout(timer);
    timer = setTimeout(() => { hide(); if (onEnd) { const f = onEnd; onEnd = null; f(); } }, 1900);
    return true;
  }

  function hide() {
    clearTimeout(timer); timer = 0;
    if (wrap) wrap.style.display = 'none';
    up = false;
    try { window.__runhud && window.__runhud.show && window.__runhud.show(); } catch (_) {}
  }

  return { show, hide, get visible() { return up; } };
}
