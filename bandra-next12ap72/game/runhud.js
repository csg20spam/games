/* runhud.js - the clock, and the only thing on screen during a run.
 *
 * A strip of the same paper as everything else, top centre: the time left and how many
 * cards are in the album. No bar, no percentage, no rank. It is mounted on the first
 * card of a run and taken down when the run ends, so the street is bare when nothing is
 * being played.
 */
const PAPER = '#f3ebd8';

export function createRunHud(root) {
  let el = null, timeEl = null, countEl = null, nextEl = null;

  function build() {
    el = document.createElement('div');
    el.style.cssText = [
      'position:fixed',
      /* CENTRED ON THE FREE BAND, NOT ON THE SCREEN. left 50% + translateX(-50%) measured 405 px
         wide at a 390 px viewport, so the strip overflowed BOTH edges and a right inset alone did
         nothing because the centring won. The free band is x 8 to 305 (the top-right cluster
         starts at 313), whose midpoint is 156.5 - 38.5 px left of centre - and the strip may not
         be wider than the band: calc(100vw - 93px) = 297 px. Both live here because nothing
         outside this file can select the element: it has no id and no class. */
      'left:calc(50% - 38.5px)', 'top:calc(8px + env(safe-area-inset-top))',
      'transform:translateX(-50%)', 'max-width:calc(100vw - 93px)',
      'z-index:6', 'display:none', 'align-items:center',
      'gap:10px', 'padding:7px 12px', 'border-radius:2px', 'background:' + PAPER,
      'color:#171512', 'box-shadow:0 4px 14px rgba(0,0,0,.45)',
      'font:800 13px/1 ui-monospace,SFMono-Regular,Menlo,monospace',
      'letter-spacing:.04em', 'pointer-events:none'
    ].join(';');
    timeEl = document.createElement('span');
    timeEl.style.whiteSpace = 'nowrap';
    countEl = document.createElement('span');
    nextEl = document.createElement('span');
    nextEl.style.cssText = 'font:700 12px system-ui,sans-serif;color:#2a251f;letter-spacing:.01em;' +
      'max-width:min(66vw,420px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    countEl.style.cssText = 'font:800 12px/1 system-ui,sans-serif;color:#3a332b;letter-spacing:.02em;' +
      'white-space:nowrap';
    const dot = document.createElement('i');
    dot.style.cssText = 'width:1px;height:12px;background:rgba(23,21,18,.28)';
    el.appendChild(timeEl); el.appendChild(dot); el.appendChild(countEl);
    const dot2 = document.createElement('i');
    dot2.style.cssText = 'width:1px;height:12px;background:rgba(23,21,18,.28);display:none';
    el.appendChild(dot2); el.appendChild(nextEl);
    el.__dot2 = dot2;
    root.appendChild(el);
    return el;
  }

  function show() {
    if (!el) build();
    el.style.display = 'flex';
  }
  function update(left, count, total, next) {
    if (!el) return;
    const s = Math.max(0, Math.ceil(left));
    const mm = Math.floor(s / 60), ss = s % 60;
    timeEl.textContent = mm + ':' + String(ss).padStart(2, '0');
    /* the last thirty seconds are the only colour change: it is a warning, not a mood */
    timeEl.style.color = left <= 30 ? '#8f2f24' : '#171512';
    /* RUN, BECAUSE THE CARD PRINTS ALBUM. Both numbers are true of different things: this one
       counts the doors a fare can reach in this run, the card's till row counts the cards the
       street holds. Unlabelled and three lines apart they read as a contradiction. */
    countEl.textContent = 'RUN ' + count + ' of ' + total;
    /* WHERE TO GO NEXT. The 3D marker cannot carry a direction at fifteen metres, so
       the strip does: the nearest place still out there, and how far. It only appears
       when there is one within 80 m, so the strip never lies about a street he is not on. */
    const show = !!next;
    /* THE DISH LEADS. The dish is what he is collecting and the only word on this strip
       he would repeat to a friend; the shop is what he looks up at; the distance is last
       because it changes every second. If the strip is too narrow the order of what gets
       dropped is shop, then distance - never the dish. */
    const m = show ? Math.round(next.m) + ' m' : '';
    const shop = show && next.name ? ' - ' + next.name : '';
    nextEl.textContent = show ? 'Next: ' + (next.dish || next.name) + shop + ', ' + m : '';
    /* IF IT DOES NOT FIT, THE SHOP GOES FIRST. The dish and the distance are the two
       things the strip is for; the shop is what he reads off the board when he is there.
       Measured, not guessed: the strip is re-composed only when it would overrun. */
    if (show && nextEl.scrollWidth > nextEl.clientWidth + 1) {
      nextEl.textContent = 'Next: ' + (next.dish || next.name) + ', ' + m;
    }
    el.__dot2.style.display = show ? 'block' : 'none';
  }
  function hide() { if (el) el.style.display = 'none'; }
  return { show, update, hide, get el() { return el; } };
}
