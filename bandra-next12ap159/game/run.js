/* run.js - one run, one clock.
 *
 * THE SHAPE, and it is mine to choose: a run is three minutes of real time. It starts
 * on the first card you take, not on a button, so there is nothing to press and nothing
 * new on the chrome. The album is permanent and every run adds to it; the run is what
 * you replay. When the clock reaches zero the run card says what you got, what you did
 * not, and which street you were one away from.
 *
 * THE RUN TICK MUST STAY INSIDE THE FRAME LOOP. Its step and the world's dt are sums of
 * min(0.05, frame gap) over the same frames, which is what makes the two agree exactly
 * (measured: under 2 ms over 10,800 frames). If this ever moves to its own rAF the two
 * integrate different frame sets and that equivalence is gone.
 *
 * Real time rather than a distance budget: the player can already see the clock, and a
 * number counting down is the one pressure that needs no explaining. A distance budget
 * would have been a second thing to learn before the first card.
 */
export function createRun({ duration = 180, onEnd = null, onTick = null } = {}) {
  const state = { live: false, left: duration, duration, got: [], startedAt: 0, endedAt: 0, runs: 0 };
  let lastEnd = null, lastNow = 0;

  /* THE RUN HAS ITS OWN WALL CLOCK. It used to take the renderer's frame delta, which is
     clamped to 0.05 s per frame: on a phone dropping to 2.5 fps each frame took 0.05 s off
     a 0.4 s frame, so a three minute run lasted twenty-four and the clock looked frozen.
     It now reads performance.now() itself. dt is still accepted, and used only when there
     is no clock to read (a harness stepping it by hand), so nothing that already calls
     tick() has to change. The 1 s cap is not for the clock - it is so a backgrounded tab
     does not come back and end the run in one jump. */
  const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  /* a tab that goes away and comes back must not end the run in one jump: the clock is
     reset when the page is visible again, which is what lets the per-frame cap be
     generous enough to stay honest on a page running below one frame a second */
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) lastNow = nowMs();
    });
  }

  function start() {
    state.live = true;
    lastNow = nowMs();
    state.left = duration;
    state.got = [];
    state.startedAt = performance.now();
    state.runs += 1;
    return state;
  }

  /* dt in seconds, straight off the build's own frame loop */
  function tick(dt) {
    if (!state.live) return state;
    const now = nowMs();
    /* A PAUSED RUN DOES NOT SPEND ITS MINUTES. The step comes off the WALL CLOCK, not off the dt
       argument, so a caller handing dt = 0 - which is what the frame loop does while the payoff
       card is up - changed nothing at all: the three minutes ran behind a card the player cannot
       dismiss without a tap, measured 2:05 -> 1:25 across the same window. dt === 0 is the
       caller saying the world did not move this frame, and the run must not charge for it;
       lastNow is reset so the paused interval is not billed on resume. */
    if (dt === 0) { lastNow = now; return state; }
    /* THE CLOCK SPENDS THE SAME STEP THE WORLD DOES. It spent WALL seconds - min(2, ...) - while
       the world advances by a separately capped dt = min(0.05, ...), so below 20 fps the world
       ran in slow motion and the clock ran at full speed: a device at 15 fps got 135 physics
       seconds out of the 180 the run promises, at 12 fps 108, at 10 fps 90, and was then told it
       had run out of time. Nothing gets easier by capping the step at the world's own 0.05,
       because the physics slows by exactly the same factor - the clock stops measuring the
       phone. At 60, 30 and 20 fps the number is unchanged at 180.0, so his own device cannot
       regress; and a backgrounded tab now comes back having spent 0.05 s, not 2. */
    /* THE CLOCK SPENDS EXACTLY WHAT THE WORLD DOES, AND NOTHING ELSE. A gap rule was tried
       here - a gap over 1 s spends zero, to stop a player backgrounding the app to think - and
       it was wrong in a way worth writing down: on a page drawing slower than one frame a
       second the WORLD still advanced by min(0.05, gap) every frame while the clock advanced by
       nothing, so a slow page got unlimited time. Measured on the same harness: 80 ran the
       clock through a carry (175.69 -> 161.10 across 14.4 s), the gap-rule build froze it
       (179.95 -> 179.95) at about one frame every 1.5 s. And the exploit the rule was meant to
       close does not exist: with both the clock and the world on the same min(0.05, gap), a
       backgrounded app freezes both, so the player comes back to the same street with the same
       clock and has gained nothing. A pause is a pause, not a gift. */
    const step = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : Math.min(0.05, dt || 0);
    lastNow = now;
    state.left = Math.max(0, state.left - step);
    if (onTick) onTick(state);
    if (state.left <= 0) end();
    return state;
  }

  /* a card taken. The first one starts the clock: the run begins when you play, not
     when you press something. */
  function add(cardId) {
    if (!state.live) start();
    if (!state.got.includes(cardId)) state.got.push(cardId);
    return state;
  }

  function end() {
    if (!state.live) return lastEnd;
    state.live = false;
    state.endedAt = nowMs();
    lastEnd = {
      got: state.got.slice(),
      /* THE END CARD MUST NOT CONTRADICT THE CLOCK IT JUST SHOWED. This was wall time, and the
         run card prints it beside the card count; while the clock also spent wall time the two
         agreed, but a device at 10 fps would now read "3 cards in 6 minutes" on a card whose own
         clock said 3:00 - the game saying two different things in one frame, on exactly the
         devices the capped step exists for. It is the clock's own spent time. */
      seconds: Math.round(state.duration - state.left),
      left: state.left
    };
    if (onEnd) onEnd(lastEnd);
    return lastEnd;
  }

  return {
    state, start, tick, add, end,
    get last() { return lastEnd; },
    get live() { return state.live; },
    get left() { return state.left; },
    setDuration(s) { duration = state.duration = s; }
  };
}
