/* plate.js - the objective plate at the top centre.
 *
 * The cheapest single thing the reference has and we did not: from the first frame, what
 * you are doing and how far away it is, in one line, on a plate at the top centre. It
 * never says "objective" or "mission" and it never counts down to nothing - it is a
 * distance that gets smaller, and then a clock that gets smaller, and that is the whole
 * vocabulary.
 */
const PAPER = '#f3ebd8', INK = '#171512', FADED = '#6b6255', COLD = '#8f2f24';

export function createPlate(root) {
  let el = null, titleEl = null, lineEl = null, distEl = null, clockEl = null, bar = null, barFill = null, coldEl = null;

  function build() {
    el = document.createElement('div');
    el.style.cssText = [
      'position:fixed', 'left:50%', 'top:calc(8px + env(safe-area-inset-top))',
      'transform:translateX(-50%)', 'z-index:6', 'display:none', 'flex-direction:column',
      'align-items:center', 'gap:4px', 'padding:7px 14px 8px', 'border-radius:2px',
      'background:' + PAPER, 'color:' + INK, 'box-shadow:0 4px 14px rgba(0,0,0,.45)',
      'pointer-events:none', 'min-width:210px', 'max-width:min(92vw,560px)'
    ].join(';');

    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:baseline;gap:8px';
    titleEl = document.createElement('div');
    titleEl.style.cssText = 'font:800 10px/1 system-ui,sans-serif;letter-spacing:.14em;color:' + FADED;
    /* the condition of the food, not a banner: one small red word that stays on the plate
       for the rest of the carry once the dish has gone cold */
    coldEl = document.createElement('div');
    coldEl.style.cssText = 'font:800 9px/1 system-ui,sans-serif;letter-spacing:.16em;color:' + COLD + ';display:none';
    coldEl.textContent = 'COLD';
    head.appendChild(titleEl); head.appendChild(coldEl);

    lineEl = document.createElement('div');
    lineEl.style.cssText = 'font:800 13px/1.1 system-ui,sans-serif;letter-spacing:.02em;' +
      'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:min(92vw,540px)';

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:baseline;gap:10px';
    distEl = document.createElement('span');
    distEl.style.cssText = 'font:800 15px/1 ui-monospace,monospace;letter-spacing:.02em';
    clockEl = document.createElement('span');
    clockEl.style.cssText = 'font:800 13px/1 ui-monospace,monospace;color:' + FADED;
    row.appendChild(distEl); row.appendChild(clockEl);

    /* the hold ring, as a bar: 2 px, the width of the plate, only while a hold is live */
    bar = document.createElement('div');
    bar.style.cssText = 'width:100%;height:2px;background:rgba(23,21,18,.14);display:none';
    barFill = document.createElement('div');
    barFill.style.cssText = 'height:2px;width:0%;background:' + INK;
    bar.appendChild(barFill);

    el.appendChild(head); el.appendChild(lineEl); el.appendChild(row); el.appendChild(bar);
    root.appendChild(el);
    return el;
  }

  function show(p) {
    if (!el) build();
    el.style.display = 'flex';
    titleEl.textContent = p.title || 'JOB';
    lineEl.textContent = (p.line || '') + (p.auto ? ' \u00b7 ' + p.auto.toUpperCase() : '');
    lineEl.style.color = p.cold ? COLD : INK;
    coldEl.style.display = p.coldMark ? 'block' : 'none';
    if (p.coldMark) coldEl.textContent = String(p.coldWord || 'cold').toUpperCase();
    /* the distance while you are walking, the clock while you are carrying: one number at
       a time, the same slot, so the plate never becomes a dashboard */
    if (p.clock != null) {
      const s = Math.max(0, Math.ceil(p.clock));
      distEl.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      distEl.style.color = p.cold ? COLD : INK;
      clockEl.textContent = Math.round(p.dist) + ' m';
    } else {
      distEl.textContent = Math.round(p.dist) + ' M';
      distEl.style.color = INK;
      clockEl.textContent = '';
    }
    if (p.hold != null) {
      bar.style.display = 'block';
      barFill.style.width = Math.round(p.hold * 100) + '%';
    } else {
      bar.style.display = 'none';
    }
  }
  function hide() { if (el) el.style.display = 'none'; }
  return { show, hide, get el() { return el; } };
}
