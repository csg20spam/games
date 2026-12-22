/* plate.js - the objective plate at the top centre.
 *
 * The cheapest single thing the reference has and we did not: from the first frame, what
 * you are doing and how far away it is, in one line, on a plate at the top centre. It
 * never says "objective" or "mission" and it never counts down to nothing - it is a
 * distance that gets smaller, and then a clock that gets smaller, and that is the whole
 * vocabulary.
 */
const PAPER = '#f3ebd8', INK = '#171512', FADED = '#6b6255', COLD = '#8f2f24';
/* AMBER IS THE GRADE, RED IS THE FARE. Two meanings on one clock have to be told apart at a
   glance, and red already means the fare is about to be lost. Amber says the lesser, already-
   decided thing: this dish will arrive cold. */
const AMBER = '#96601a';
const LOW_CLOCK_S = 10;   /* see the note in show(): a third of the shortest carry */

export function createPlate(root) {
  let pastGrade = false, lastClock = null;
  let el = null, titleEl = null, lineEl = null, distEl = null, clockEl = null, dirEl = null, bar = null, barFill = null, coldEl = null;

  function build() {
    el = document.createElement('div');
    el.id = 'plate';   /* addressable from CSS: portrait gives the plate its own row */
    el.style.cssText = [
      'position:fixed', 'left:50%', 'top:calc(8px + env(safe-area-inset-top))',
      'transform:translateX(-50%)', 'z-index:6', 'display:none', 'flex-direction:column',
      'align-items:center', 'gap:4px', 'padding:7px 14px 8px', 'border-radius:2px',
      /* NO DROP SHADOW. The reference has none anywhere across five frames, and a shadow is
         the one thing that makes flat paper read as a floating UI panel instead of a slip of it. */
      'background:' + PAPER, 'color:' + INK,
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
    /* THE THIRD SLOT IS THE DRIVER'S: AHEAD, LEFT, TURN RIGHT, STOP HERE. A fare is driven
       now, and a distance with no direction is a number a player has to solve. */
    dirEl = document.createElement('span');
    dirEl.style.cssText = 'font:800 11px/1 system-ui,sans-serif;letter-spacing:.12em;color:' + INK;
    row.appendChild(distEl); row.appendChild(clockEl); row.appendChild(dirEl);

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

  /* A NAME THAT DISAPPEARS IS WORSE THAN A NAME THAT IS SMALL. The line box is 305 px with
     nowrap and hidden overflow, so PICK UP THE AFRICAN GRILLED CHICKEN filled it exactly and
     every longer dish name was cut with no ellipsis on a phone at 9 px of slack. Measure the
     line and step the type down instead of cutting, and if nine pixels is still too wide let
     it take a second line. Measured only when the words change, so it is one reflow per new
     order, not one per frame. */
  let lastLine = null;
  function fitLine(text) {
    lineEl.style.whiteSpace = 'nowrap';
    lineEl.style.overflow = 'hidden';
    lineEl.style.textOverflow = 'ellipsis';
    lineEl.style.lineHeight = '1.1';
    let size = 13;
    lineEl.style.fontSize = size + 'px';
    for (let i = 0; i < 4 && lineEl.scrollWidth > lineEl.clientWidth + 1; i++) {
      size -= 1; lineEl.style.fontSize = size + 'px';
    }
    if (lineEl.scrollWidth > lineEl.clientWidth + 1) {
      lineEl.style.whiteSpace = 'normal';
      lineEl.style.overflow = 'visible';
      lineEl.style.textOverflow = 'clip';
      lineEl.style.lineHeight = '1.05';
    }
  }

  function show(p) {
    if (!el) build();
    el.style.display = 'flex';
    titleEl.textContent = p.title || 'JOB';
    const line = (p.line || '') + (p.auto ? ' \u00b7 ' + p.auto.toUpperCase() : '');
    if (line !== lastLine) { lineEl.textContent = line; lastLine = line; fitLine(line); }
    lineEl.style.color = p.cold ? COLD : INK;
    /* A HIDDEN WORD IS STILL A WORD TO A READER THAT READS THE DOM. The COLD pill was set to
       display:none but its text stayed in the element, so a text dump of the plate read
       "JOB 1 COLD BORA BORA" on the opening frame - a warning about food nobody had picked up
       yet - while the pixels showed no such thing. Both instruments have to agree, so the text
       is cleared when the pill is not shown rather than merely hidden. */
    coldEl.style.display = p.coldMark ? 'block' : 'none';
    coldEl.textContent = p.coldMark ? String(p.coldWord || 'cold').toUpperCase() : '';
    /* the distance while you are walking, the clock while you are carrying: one number at
       a time, the same slot, so the plate never becomes a dashboard */
    if (p.clock != null) {
      const s = Math.max(0, Math.ceil(p.clock));
      distEl.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      /* THE LAST TEN SECONDS ARE RED, AND ONLY THE CLOCK IS. Measured on 12ao at 0:05: the
         plate looked exactly as it did at 1:25 - same paper, same ink, same weight - so the
         only warning a player got was a number he had read two minutes earlier, and a fare
         lost to that reads as cheating. Ten seconds because it is about a third of the
         shortest carry in the chain (60 s) and long enough to react at the auto's 12.25 m/s
         ceiling: 122 m of road at full speed. ONE ATTRIBUTE: no border, no pulse, no sound,
         no change to any other element - a plate that panics is worse than a plate that is
         quiet, and the clock is the thing that is running out, so the clock is the thing that
         changes colour. Do not lower this to five without redoing that arithmetic. */
      const low = p.clock <= LOW_CLOCK_S;
      /* ONE-WAY, LATCHED: once the clock is past the grade boundary it stays amber even if he
         somehow gains ground, because a verdict does not un-happen. Reset only when the clock
         jumps UP, which is a new fare. */
      if (lastClock != null && p.clock > lastClock + 0.5) pastGrade = false;
      if (p.hotLeft != null && p.clock <= p.hotLeft) pastGrade = true;
      lastClock = p.clock;
      distEl.style.color = (p.cold || low) ? COLD : (pastGrade ? AMBER : INK);
      /* GUARD THE DISTANCE ITSELF, not the combination. Guarding only the branch where the
         clock was also null moved the zero from the big slot to the small one: a NO DROP
         fare rendered "1:00 | 0 m" because Math.round(null) is 0. */
      clockEl.textContent = (p.dist == null) ? '' : Math.round(p.dist) + ' m';
    } else {
      /* a plate with no distance prints no distance - not a zero standing in for one */
      distEl.textContent = (p.dist == null) ? '' : Math.round(p.dist) + ' M';
      distEl.style.color = INK;
      clockEl.textContent = '';
    }
    dirEl.textContent = p.dir ? String(p.dir) : '';
    dirEl.style.display = p.dir ? 'inline' : 'none';
    if (p.hold != null) {
      bar.style.display = 'block';
      barFill.style.width = Math.round(p.hold * 100) + '%';
    } else {
      bar.style.display = 'none';
    }
  }
  function hide() { if (el) el.style.display = 'none'; }
  /* A ROTATED PHONE KEEPS ITS OLD FIT. fitLine only re-measures when the words change, so the
     line stayed sized for the old width until the next fare. A resize drops the cache and the
     next show re-fits. */
  window.addEventListener('resize', () => { lastLine = null; });
  return { show, hide, get el() { return el; } };
}
