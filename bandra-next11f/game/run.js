/* run.js - one run, one clock.
 *
 * THE SHAPE, and it is mine to choose: a run is three minutes of real time. It starts
 * on the first card you take, not on a button, so there is nothing to press and nothing
 * new on the chrome. The album is permanent and every run adds to it; the run is what
 * you replay. When the clock reaches zero the run card says what you got, what you did
 * not, and which street you were one away from.
 *
 * Real time rather than a distance budget: the player can already see the clock, and a
 * number counting down is the one pressure that needs no explaining. A distance budget
 * would have been a second thing to learn before the first card.
 */
export function createRun({ duration = 180, onEnd = null, onTick = null } = {}) {
  const state = { live: false, left: duration, duration, got: [], startedAt: 0, endedAt: 0, runs: 0 };
  let lastEnd = null;

  function start() {
    state.live = true;
    state.left = duration;
    state.got = [];
    state.startedAt = performance.now();
    state.runs += 1;
    return state;
  }

  /* dt in seconds, straight off the build's own frame loop */
  function tick(dt) {
    if (!state.live) return state;
    state.left = Math.max(0, state.left - Math.min(0.25, dt || 0));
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
    state.endedAt = performance.now();
    lastEnd = {
      got: state.got.slice(),
      seconds: Math.round((state.endedAt - state.startedAt) / 1000),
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
