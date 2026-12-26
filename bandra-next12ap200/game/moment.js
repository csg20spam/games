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
/* COUNTED IN CARDS, NOT FARES, AND THE TOP RUNG IS THE ALBUM'S EDGE. A ladder measured in fares
   can never reach sixteen: ELCO is a free-roam card no fare deals, so a player can hold the whole
   album having handed over fifteen. And 10 of 16 put the last rank on screen with six cards still
   to find - the reference's own mistake at a smaller scale. Cards at 0, 4, 8, 12 and 16, so the
   last rank and the last card land in the same moment and no player can hold a rank he has not
   earned. THE KEY IS STILL bandra.fares.v1 AND ITS VALUE IS NOW A CARD COUNT - a save written by
   the old ladder carries a fare count in the same slot, which reads one or two cards low for a
   player who has run every card. Fresh save is the honest answer; a migration would have to know
   which fares dealt which card and nothing records that. */
const RANKS = [
  { at: 0, name: 'NAYA DRIVER' },        /* the new one: nobody knows him yet */
  { at: 4, name: 'BANDRA REGULAR' },     /* four cards in, the street knows the auto */
  { at: 8, name: 'KHAANA EXPRESS' },     /* eight: he is the one they call when it must be hot */
  { at: 12, name: 'BANDRA LEGEND' },     /* twelve: the corner says his name */
  { at: 16, name: 'POORA BANDRA' }       /* the top rung: ALL of Bandra, eaten - his to change in a word */
];

/* THE TOP RUNG IS DERIVED, NOT TYPED. It said 16, then 18, then 21 in one day, and every move was a
   number written down somewhere - so a rung that counts to a typed 16 goes wrong again the next time
   a door is armed, silently. The denominator is CARD_DOORS.length: the doors the player can actually
   collect, not DOORS.length (which includes a playable:false row) and not the collection's cards.
   rankFor(n, total) takes it; callers that do not pass one fall back to the typed rung, which is the
   behaviour of every build before this one. */
export function rankFor(n, total) {
  const rungs = (total > 0)
    ? RANKS.map(k => (k === RANKS[RANKS.length - 1] ? { at: total, name: k.name } : k))
    : RANKS;
  let r = rungs[0];
  for (const k of rungs) if (n >= k.at) r = k;
  return r.name;
}

/* THE SESSION COPY IS NOT AN OPTIMISATION, IT IS THE FALLBACK. When the write throws - private
   mode, a full quota, a browser that blocks storage - the old code returned stored+1 for the card
   and persisted nothing, so the next hand-over read the same stale value and printed the SAME
   number again: "1 FARE / NAYA DRIVER" after every fare, forever, with nothing wrong on screen
   and nothing said. A rank that never moves is the quiet wrong number this build has spent the
   day killing. The count is now held in memory for the session, so the rank still moves even when
   it cannot be saved, and the failure is said once rather than swallowed. */
let sessionFares = null, persistWarned = false;

export function faresDone() {
  if (sessionFares != null) return sessionFares;
  let n = 0;
  try { n = parseInt(localStorage.getItem(STORE) || '0', 10) || 0; } catch (_) { n = 0; }
  sessionFares = n;
  return n;
}

export function countFare() {
  const n = faresDone() + 1;
  sessionFares = n;
  try {
    localStorage.setItem(STORE, String(n));
  } catch (e) {
    if (!persistWarned) {
      persistWarned = true;
      try { console.warn('[rank] fares are not being saved: ' + (e && e.message) + ' - the rank will move this session and start again next load'); } catch (_) {}
    }
  }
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

  /* THE SOUND IS OURS AND IT ALREADY EXISTS. This used to synthesise a four-note rising
     arpeggio here, which is the reference's cue note for note and the wrong instrument for a
     biryani. bandra-audio.mjs already carries two one-shots written for exactly these two
     beats - `collect` for the card, `handover(level)` for the money landing, a tray going down
     and two coins - and the module's own note insists on no bell and nothing that sounds like a
     till. The build is wiring them up, not composing a third: `collect` fires here, on the
     frame the moment appears, and `handover` fires from bill.js when the slip lands, which is
     where it has always been called. */
  function sting() {
    try {
      const a = window.__bandraAudio;
      if (!a || a.muted) return;
      if (typeof a.collect === 'function') a.collect();
    } catch (_) {}
  }

  /* show({ paid, fare, jobs }) - jobs is the fare count AFTER this one, and it is what the
     rank is chosen from, so the card cannot print a name that disagrees with its own number. */
  function show(o, done) {
    if (!wrap) build();
    const paid = o && o.paid != null ? o.paid : 0;
    const jobs = o && o.jobs != null ? o.jobs : faresDone();
    rankEl.textContent = rankFor(jobs, o && o.total);
    bigEl.textContent = (paid >= 0 ? '+' : '') + paid;
    subEl.textContent = jobs + (jobs === 1 ? ' CARD' : ' CARDS');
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
