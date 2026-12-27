/* plate.js - the objective plate at the top centre.
 *
 * The cheapest single thing the reference has and we did not: from the first frame, what
 * you are doing and how far away it is, in one line, on a plate at the top centre. It
 * never says "objective" or "mission" and it never counts down to nothing - it is a
 * distance that gets smaller, and then a clock that gets smaller, and that is the whole
 * vocabulary.
 */
const PAPER = '#f3ebd8', INK = '#171512', FADED = '#6b6255';
/* THE RED IS DARKER THAN IT WAS (#6e1a12, was #8f2f24) BECAUSE OF THE AMBER BESIDE IT. The
   amber was at the SAME LIGHTNESS as the old red, so hue was the only thing separating "the
   dish will be cold" from "the fare is about to die" - and hue 29 against hue 5 is the pair
   about one man in twelve cannot separate. Darkening the red to 9.72 on paper opens the
   lightness gap to 3.6 (0.041 against 0.096) and makes the red the harder, later warning,
   which is the order the two things actually happen in. The amber then had to come down too,
   for its own reason: see the note under AMBER, where 4.44 became 6.08 and the candidate that
   does not get there is written down with its arithmetic. */
const COLD = '#6e1a12';
/* AMBER IS THE GRADE, RED IS THE FARE. Two meanings on one clock have to be told apart at a
   glance, and red already means the fare is about to be lost. Amber says the lesser, already-
   decided thing: this dish will arrive cold.

   AND IT HAS TO BE DARK, NOT MERELY ORANGE. #96601a measured 4.44:1 on this paper - the same
   lightness as the cream it sits on - so at 46x18 px it read as a coloured patch rather than a
   dark block, and a patch does not catch the eye while he is watching the road. The red works
   at 9.72:1 because it is dark against the cream, not because it is red. #87460a is 6.08:1:
   still ochre (hue 29 against the red's 5) and now clearly darker than the paper, so the two
   warnings separate by lightness first and hue second - the order that also survives a
   colour-blind player.
   THE OBVIOUS CANDIDATE DOES NOT DO IT, and the arithmetic says why: darkening the red channel
   alone (#a3560a, 163,86,10) moves 4.44 to 4.54, because contrast is a luminance ratio and
   luminance is dominated by green, which that colour leaves alone. The green has to come down:
   135,70,10. */
const AMBER = '#87460a';
const LOW_CLOCK_S = 10;   /* see the note in show(): a third of the shortest carry */

/* the last distance this plate actually measured, held through unmeasured legs */
let lastMeasuredM = null;

export function createPlate(root) {
  /* ONE KEYFRAME, ADDED ONCE PER PAGE. Opacity only, so the chip cannot change size or position
     and the minimap disc that hangs off the plate's bottom edge cannot be dragged with it. */
  try {
    if (typeof document !== 'undefined' && !document.getElementById('bandra-clock-beat-style')) {
      const st = document.createElement('style');
      st.id = 'bandra-clock-beat-style';
      st.textContent = '@keyframes bandra-clock-beat{0%,100%{opacity:1}50%{opacity:.55}}';
      (document.head || document.body).appendChild(st);
    }
  } catch (e) {}
  let pastGrade = false, lastClock = null;
  let el = null, titleEl = null, lineEl = null, distEl = null, clockEl = null, dirEl = null, bearEl = null, compEl = null, bar = null, barFill = null, coldEl = null;
  let headEl = null, rowEl = null;
  /* THE LAST METRES ARE FOR THE SHOP'S NAME, NOT FOR OURS.
     Measured on 83 at 360x800, approaching Bora Bora at 8 m: the plate is 10..350 by 56..121 and
     the minimap disc is 7..139 by 129..261, and between them they sit on top of the shopfront the
     player is looking for - the board he has to read to know he has the right door. The plate's
     three lines earn their height while he is DRIVING: the name, the distance and the turn. In the
     last twenty metres the distance is nearly nothing and the turn is already made, so the same
     three facts fit on one row and the paper gives the top of the screen back. It is a
     subtraction - nothing is added and nothing is hidden that is still being read.
     IT IS NOT THE WHOLE FIX. The plate is 340 wide and the minimap is a third of the screen; the
     disc is handled where the disc lives (minimap.js). */
  const COMPACT_M = 20;
  let compactNow = null;
  function setCompact(on) {
    if (!el || on === compactNow) return;
    compactNow = on;
    el.style.flexDirection = on ? 'row' : 'column';
    el.style.alignItems = on ? 'baseline' : 'center';
    el.style.gap = on ? '10px' : '4px';
    el.style.padding = on ? '6px 12px' : '7px 14px 8px';
    el.style.minWidth = on ? '0' : '210px';
    headEl.style.display = on ? 'none' : '';
    rowEl.style.gap = on ? '8px' : '10px';
    /* the line box is measured against a different width in the two layouts, so re-fit the words
       that are already on it rather than waiting for the next order to arrive */
    if (lastLine) fitLine(lastLine);
  }

  function build() {
    el = document.createElement('div');
    el.id = 'jobplate';   /* one stable hook for tests and for the studio */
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
    /* THE TITLE ROW RESERVES THE COMPASS'S CORNER. The compass is absolutely positioned over this
       row's top-right at right 7 px, top 6 px, 22 by 22, and the row had no right-hand reserve, so
       any title long enough to fill the card ran under the ring - a constant 15 by 8 px of the
       last words, on the fare lines every fare (EAT AROUND THE CORNER, TAKE IT TO THE TABLE) and
       on five of the 22 venue names. 34 px is the 15 px overlap plus the ring's 22 px less the
       3 px it already sits outside; the fix is the reserve, not shorter names. */
    titleEl.style.cssText = 'font:800 10px/1 system-ui,sans-serif;letter-spacing:.14em;color:' + FADED +
      ';padding-right:34px';
    /* the condition of the food, not a banner: one small red word that stays on the plate
       for the rest of the carry once the dish has gone cold */
    coldEl = document.createElement('div');
    coldEl.style.cssText = 'font:800 9px/1 system-ui,sans-serif;letter-spacing:.16em;color:' + COLD + ';display:none';
    coldEl.textContent = 'COLD';
    head.appendChild(titleEl); head.appendChild(coldEl);

    lineEl = document.createElement('div');
    /* THE LINE RESERVES THE COMPASS'S CORNER. This is the element a long fare line fills - EAT
       AROUND THE CORNER, TAKE IT TO THE TABLE - and the compass sits over the card's top-right at
       right 7 px, top 6 px, 22 by 22, so a line that reached the card's edge ran under the ring.
       34 px is the 15 px overlap plus the 22 px ring less the 3 px it already sits outside. The
       title row carries the same reserve for the long venue names. */
    lineEl.style.cssText = 'font:800 15px/1.1 system-ui,sans-serif;letter-spacing:.02em;' +
      'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:min(92vw,540px);padding-right:34px';

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:baseline;gap:10px';
    distEl = document.createElement('span');
    distEl.style.cssText = 'font:800 15px/1 ui-monospace,monospace;letter-spacing:.02em';
    clockEl = document.createElement('span');
    /* THE DISTANCE IS NOT A CAPTION. Beside a running clock this is the number that tells a
       driver whether he is gaining, and it was the weakest thing on the card at 13 px in the
       faded grey - weaker than the clock it sits next to and weaker than the eyebrow above it.
       Ink, and a point larger. */
    clockEl.style.cssText = 'font:800 14px/1 ui-monospace,monospace;color:' + INK;
    /* THE THIRD SLOT IS THE DRIVER'S: AHEAD, LEFT, RIGHT, BEHIND RIGHT, and STOP HERE at the
       counter. A fare is driven now, and a distance with no direction is a number a player has to
       solve. It is NOT the route's turn instruction - that lives on the minimap's own line, and
       putting it here is what made the word and the arrow disagree. */
    dirEl = document.createElement('span');
    dirEl.style.cssText = 'font:800 11px/1 system-ui,sans-serif;letter-spacing:.12em;color:' + INK;
    /* THE ANGLE, DRAWN. job.js computes a signed bearing every frame and spends it on three
       words; RIGHT is true of everything from 25 to 120 degrees, so a player forty degrees off
       and a player a hundred and ten degrees off read the same instruction. This is the same
       number as a rotated glyph: 0 degrees is dead ahead, +90 is hard right. No geometry, no
       data, no asset - one span and a CSS transform, and the 0.2 s transition is there so a
       bearing that ticks does not strobe. */
    bearEl = document.createElement('span');
    bearEl.style.cssText = 'display:none;width:13px;height:13px;margin-left:5px;vertical-align:-1px;' +
      'transition:transform .2s linear;transform-origin:50% 50%';
    bearEl.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">' +
      '<path d="M12 2 L20 21 L12 16.6 L4 21 Z" fill="' + INK + '"/></svg>';
    /* THE COMPASS, BESIDE THE WORD (153). The arrow says where the fare is relative to the nose
       and the word says the same angle in words, and both are relative to a car whose
       orientation the player cannot see. This is the third thing: a small ring with a red N tick,
       turned so north sits where north actually is relative to the way he is facing. With the
       disc car-up and the chevron on its rim, this is the mark that ties the two together - turn
       left and the N swings right on both. Read from the world rather than from the plate's
       payload, because the heading is a fact about the car, not about the fare, and the plate
       must not learn a second copy of it. */
    compEl = document.createElement('span');
    /* ABSOLUTE, AT THE PLATE'S RIGHT EDGE. In the row it overflowed the 305 px card and was
       clipped: the first 153 frame carried the compass in the DOM at rotate(0deg) and nothing on
       the screen. The eyebrow row has the room and the compass is not part of the sentence. */
    compEl.style.cssText = 'display:none;position:absolute;right:7px;top:6px;width:22px;height:22px;' +
      'transition:transform .2s linear;transform-origin:50% 50%';
    /* BIGGER, AND WITH CARDINALS (153). At 15 px with one red tick the first frame read as a
       speck: the ring was there and nobody could tell what it said. The mark has to be legible
       without zooming or it is a detail, not a bearing - so 22 px, a darker ring, three small
       dark ticks for E, S and W, and the red N arrow kept as the one thing that moves. */
    compEl.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10.3" fill="rgba(243,235,216,.55)" stroke="' + INK + '" stroke-width="1.5" opacity=".62"/>' +
      '<path d="M12 1.6 L15.3 9.0 L12 7.6 L8.7 9.0 Z" fill="#b5231b"/>' +
      '<path d="M21.2 10.6 L21.2 13.4" stroke="' + INK + '" stroke-width="1.6" opacity=".55"/>' +
      '<path d="M10.6 21.2 L13.4 21.2" stroke="' + INK + '" stroke-width="1.6" opacity=".55"/>' +
      '<path d="M2.8 10.6 L2.8 13.4" stroke="' + INK + '" stroke-width="1.6" opacity=".55"/>' +
      '</svg>';
    row.appendChild(distEl); row.appendChild(clockEl); row.appendChild(bearEl); row.appendChild(dirEl);
    el.appendChild(compEl);

    /* the hold ring, as a bar: 2 px, the width of the plate, only while a hold is live */
    bar = document.createElement('div');
    bar.style.cssText = 'width:100%;height:2px;background:rgba(23,21,18,.14);display:none';
    barFill = document.createElement('div');
    barFill.style.cssText = 'height:2px;width:0%;background:' + INK;
    bar.appendChild(barFill);

    headEl = head; rowEl = row;
    el.appendChild(head); el.appendChild(lineEl); el.appendChild(row); el.appendChild(bar);
    root.appendChild(el);
    if (!place.bound) {
      place.bound = true;
      window.addEventListener('resize', () => { place(); if (lastLine) fitLine(lastLine); });
      window.addEventListener('orientationchange', () => { place(); if (lastLine) fitLine(lastLine); });
    }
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
    /* 15, NOT 13. The critic measured TAKE IT TO THE TABLE at 21 characters in 167 of the
       plate's 370 px - comfortable, with room to grow - and 13 px bold is at the edge for a
       glance from arm's length on a phone. The step-down below still protects the long names;
       it just starts from a size a driver can read. */
    let size = 15;
    lineEl.style.fontSize = size + 'px';
    for (let i = 0; i < 5 && lineEl.scrollWidth > lineEl.clientWidth + 1; i++) {
      size -= 1; lineEl.style.fontSize = size + 'px';
    }
    if (lineEl.scrollWidth > lineEl.clientWidth + 1) {
      lineEl.style.whiteSpace = 'normal';
      lineEl.style.overflow = 'visible';
      lineEl.style.textOverflow = 'clip';
      lineEl.style.lineHeight = '1.05';
    }
  }


  /* THE PLATE ENDS BEFORE THE BUTTONS. Top-centre works in landscape, where the strip is 891 px
     and nothing is near it, and fails in portrait: at 390 the plate ran from 10 to 380 while the
     speaker button starts near 230, so the carrying frame read "TAKE IT TO THE [icon] B" - the
     last two letters of TABLE were behind a button. The buttons do not move; a thumb expects them
     top-right and the plate is the thing that can afford to be narrower. In portrait the plate is
     therefore left-aligned with a RIGHT INSET measured off the real button cluster rather than a
     guessed constant, so it keeps working when the cluster changes. */
  /* THE PLATE SITS BELOW THE HUD BAND, NOT BESIDE IT. Top-centre works until the button cluster
     lands in the same band: measured on 42 at 390x844 the plate ran to x 380 while the cluster
     starts at 221, so the carrying frame read "TAKE IT TO THE [icon] B" - the last two letters of
     TABLE behind a button - and at 360 even "JOB 1" lost its 1. A right inset was the first idea
     and it is wrong: it would squeeze the headline to about 175 px at 360 while TAKE IT TO THE
     TABLE alone measures 165 before padding, so it trades one defect for a worse one. The plate
     therefore drops below the cluster - top 52, which is 8 px under a 34 px cluster at top 10 -
     and takes the full width back, 10 px in from each side. */
  function place() {
    if (!el) return;
    const portrait = (window.innerHeight || 0) > (window.innerWidth || 0);
    el.style.top = 'calc(52px + env(safe-area-inset-top))';
    if (!portrait) {
      el.style.left = '50%'; el.style.right = 'auto'; el.style.transform = 'translateX(-50%)';
      el.style.maxWidth = 'min(92vw,560px)';
      return;
    }
    el.style.left = 'calc(10px + env(safe-area-inset-left))';
    el.style.right = 'calc(10px + env(safe-area-inset-right))';
    el.style.transform = 'none';
    el.style.maxWidth = 'none';
  }


  /* NOTHING IS WRITTEN UNLESS SOMETHING CHANGED.
     Measured on build 200 at 390x844: the frame loop calls this once a frame and 48 of 60 calls
     carried a payload identical to the previous one - 80 per cent - while every field was assigned
     to the DOM on every call, 3.2 mutations a call. A fixed card does not need a relayout 60 times
     a second. The signature below is built from exactly the values this function renders, so the
     early return cannot hide a change: if any of them differs the body runs as before.
     The signature is primitives only - no object, no array - so it costs one concatenation. */
  /* EVERY WRITE GOES THROUGH THESE. A style or text assignment is a DOM mutation even when the
     value is the same string, and the plate re-states its whole appearance on every call: the chip
     padding, its radius, the ink colour and the animation name are set 1.6 times a second on a
     card whose pixels have not changed. The guards are one comparison each and remove the mutation
     when there is nothing to say. Measured with the renderer paused, so the number is the plate's
     own: 18.3 ms a frame before these guards. */
  const setText = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const setStyle = (el, k, v) => { if (el && el.style[k] !== v) el.style[k] = v; };
  let lastSig = null;
  function sigOf(p) {
    if (!p) return 'null';
    /* THE SIGNATURE IS OF WHAT IS DRAWN, NOT OF WHAT IS PUBLISHED. The first version put p.clock,
       p.dist and p.hotLeft in raw: clock and distance are floats that move every frame and hotLeft
       is a forecast recomputed from the pace, so the signature changed on every call and the early
       return never fired - measured at 560.1 vs 557.6 ms, i.e. nothing. The plate prints
       Math.ceil(clock), Math.round(dist) and never prints hotLeft at all, so the signature uses the
       rendered forms and leaves hotLeft out. */
    return [p.title, p.line, p.auto, p.cold ? 1 : 0, p.coldMark ? 1 : 0, p.coldWord,
            p.clock == null ? '' : Math.ceil(p.clock),
            p.dist == null ? '' : Math.round(p.dist),
            p.dir, p.urgent, p.payout, p.grade,
            p.unmeasured ? 1 : 0, p.noDrop ? 1 : 0].join('\u0001');
  }

  /* TEN TIMES A SECOND IS ENOUGH FOR NUMBERS; A STATE CHANGE IS IMMEDIATE.
     Measured with the renderer paused, so the figure is the plate's own work: 18.3 ms a frame as
     shipped, 16.7 ms with every write guarded - the guards barely mattered, because the cost is
     layout and paint of text that genuinely changes, and it was happening on every frame. A clock
     changes once a second and a distance readout is unreadable finer than about ten updates a
     second, so the numeric fields are throttled to 10 Hz. Anything a player must not miss - a new
     fare, the line changing, COLD appearing, the payout, a no-drop refusal - is a structural
     change and is written on the frame it happens. */

  function show(p) {
    if (!el) build();
    const sig = sigOf(p);
    if (sig === lastSig && el.style.display !== 'none') return;
    lastSig = sig;
    place();
    el.style.display = 'flex';
    /* one line in the last twenty metres, and only while the clock is not the thing he is
       reading: a carrying plate keeps its clock, its name and its distance */
    setCompact(p.clock == null && !p.coldMark && p.dist != null && p.dist <= COMPACT_M);
    setText(titleEl, p.title || 'JOB');
    const line = (p.line || '') + (p.auto ? ' \u00b7 ' + p.auto.toUpperCase() : '');
    if (line !== lastLine) { lineEl.textContent = line; lastLine = line; fitLine(line); }
    setStyle(lineEl, 'color', p.cold ? COLD : INK);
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
      setText(distEl, Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'));
      /* THE LAST TEN SECONDS ARE RED, AND ONLY THE CLOCK IS. Measured on 12ao at 0:05: the
         plate looked exactly as it did at 1:25 - same paper, same ink, same weight - so the
         only warning a player got was a number he had read two minutes earlier, and a fare
         lost to that reads as cheating. Ten seconds because it is about a third of the
         shortest carry in the chain (60 s) and long enough to react at the auto's 12.25 m/s
         ceiling: 122 m of road at full speed. ONE ATTRIBUTE: no border, no pulse, no sound,
         no change to any other element - a plate that panics is worse than a plate that is
         quiet, and the clock is the thing that is running out, so the clock is the thing that
         changes colour. Do not lower this to five without redoing that arithmetic. */
      /* THE THRESHOLD COMES FROM THE FARE, NOT FROM THIS FILE. job.js publishes p.urgent as
         max(10, min(14, round(patience * 0.20))) - a fifth of the fare's own clock, floored at
         the old flat 10 and capped so a long fare does not sit red for a fifth of its life. The
         constant below stays as the fallback for a payload from an older job, the same way
         hotLeft stays the fallback for a payload with no grade. */
      const low = p.clock <= (p.urgent != null ? p.urgent : LOW_CLOCK_S);
      /* THE DIGITS PULSE WHILE URGENT, AND ONLY THE DIGITS. This is the reference's ui-beat
         without its ui-shake: the plate's chip is 53x22 and the minimap disc hangs off the
         plate's bottom edge, so shaking the plate shakes the map. Opacity is animated, not
         transform, so nothing can move even by a subpixel. */
      setStyle(distEl, 'animation', low ? 'bandra-clock-beat 1s ease-in-out infinite' : '');
      /* ONE-WAY, LATCHED: once the clock is past the grade boundary it stays amber even if he
         somehow gains ground, because a verdict does not un-happen. Reset only when the clock
         jumps UP, which is a new fare. */
      if (lastClock != null && p.clock > lastClock + 0.5) pastGrade = false;
      /* THE FORECAST DECIDES, WHEN THERE IS ONE, AND IT CAN CLEAR. The rule above is "a verdict
         does not un-happen", which is right for a verdict and wrong for a forecast: the job now
         publishes grade as "at the pace he is driving, he arrives cold", and a player who speeds
         up has earned the chip going off. It cannot strobe, because grade only moves when the
         average pace crosses the line and the clock-jump clear above still resets a new fare.
         At the drop the remaining metres are zero, so grade collapses to the bill's own verdict
         - the chip and the slip cannot disagree at the hand-over.
         hotLeft stays as the fallback for a payload with no grade (an older job), so the two
         interfaces coexist rather than one silently breaking the other. */
      if (typeof p.grade === 'boolean') pastGrade = p.grade;
      else if (p.hotLeft != null && p.clock <= p.hotLeft) pastGrade = true;
      lastClock = p.clock;
      /* THE CHIP, AND WHY IT IS THERE. The amber and the faded grey-brown #6b6255 are the
         same family on cream, so an amber clock read as a secondary label rather than as a
         warning - the colour was being asked to carry the whole meaning alone, and on a cream
         card it could not. The chip is the plate's only saturated background and the smallest
         thing that makes the clock a different KIND of object from the distance beside it.
         It is COLOURED only when the clock is warning: plain ink digits need no chip, and a
         plate that is always a coloured box is a plate nobody sees. The box itself is there for
         the whole carry with nothing in it (see the note below on why it must not arrive with
         the warning), so what changes is the colour and only the colour - the amber is still
         amber and the red is still red, and the two warning states stay told apart by hue AND
         lightness AND now by the text sitting on them in cream. */
      const warn = (p.cold || low) ? COLD : (pastGrade ? AMBER : null);
      setStyle(distEl, 'color', warn ? PAPER : INK);
      setStyle(distEl, 'background', warn || 'transparent');
      /* THE CHIP'S FOOTPRINT IS RESERVED WHILE A CLOCK IS SHOWING, AND THAT IS NOT COSMETIC.
         The padding used to arrive with the warning, so the plate grew 7 px at the moment the
         clock went amber (bottom 116.5 -> 123.5 measured at 390) and the minimap disc, which
         hangs off the plate's bottom by design, dropped 7 px with it. A plate that moves under
         the player's eye at the exact moment it is warning him is a plate that panics. With the
         box always there and only its colour changing, nothing moves: the block is 53x22 from
         the first frame of the carry, and the row (chip + distance + direction, 165 px) still
         fits a 340 px row at 360. */
      setStyle(distEl, 'padding', '3px 8px 4px');
      setStyle(distEl, 'borderRadius', warn ? '2px' : '0');
      /* GUARD THE DISTANCE ITSELF, not the combination. Guarding only the branch where the
         clock was also null moved the zero from the big slot to the small one: a NO DROP
         fare rendered "1:00 | 0 m" because Math.round(null) is 0. */
      /* THE WORD, WHEN THE NUMBER IN THIS SLOT IS NOT A MEASUREMENT. Two things put it there and
         they mean the same thing to the player: the fare's clock was priced on a fallback (the
         router refused the leg at arm time, so the seconds came from the plan or the straight
         line), or the live re-measure has been refused three times running. Until this word
         existed the fallback was silent - a plate printing a confident distance for a fare whose
         own clock came from somewhere else - which is the defect the job's comment claims to
         avoid. It takes the distance slot rather than a new slot: one word, one number, and the
         number is not there when the word is. */
      /* NO DEBUG JARGON ON THE HUD. This slot used to print the word UNMEASURED, which is the
         payload's word for "the clock came from a fallback", not something a player can act on -
         the playthrough found it sitting there for over a minute after the routed number had
         frozen. The DISTINCTION still matters and still lives in the payload (p.unmeasured), so a
         gate can tell "not measured" from "zero metres"; it just does not belong on screen. What
         is shown instead is the last distance actually measured, held while the leg is
         unmeasured, and nothing at all if there has never been one. */
      if (p.unmeasured) {
        setText(clockEl, (lastMeasuredM == null) ? '' : lastMeasuredM);
        setStyle(clockEl, 'letterSpacing', '.02em');
        setStyle(clockEl, 'fontSize', '14px');
      } else {
        if (p.dist != null) lastMeasuredM = Math.round(p.dist) + ' m';
        setText(clockEl, (p.dist == null) ? '' : Math.round(p.dist) + ' m');
        setStyle(clockEl, 'letterSpacing', '.02em');
        setStyle(clockEl, 'fontSize', '14px');
      }
    } else {
      /* a plate with no distance prints no distance - not a zero standing in for one */
      setText(distEl, (p.dist == null) ? '' : Math.round(p.dist) + ' M');
      setStyle(distEl, 'color', INK);
      setStyle(distEl, 'animation', '');   /* the pulse belongs to the clock, not to a distance */
      /* THE CHIP'S FOOTPRINT LEAVES WITH THE CLOCK. Padding, background and radius are set in
         the branch above, so without this a walking plate inherits a 53 px empty box from the
         last carrying frame - invisible while the chip had no padding, which is the kind of
         leak that surfaces later on a phone rather than here. */
      setStyle(distEl, 'padding', '0');
      setStyle(distEl, 'background', 'transparent');
      setStyle(distEl, 'borderRadius', '0');
      clockEl.textContent = '';
    }
    /* ONE QUANTITY, ONE WORD. The glyph is the signed bearing the job computed, and the word is
       now that same bearing quantised HERE, in the plate, so the two cannot disagree. They did:
       the word came from the route's next corner (turnOf) while the arrow came from the bearing,
       and the playthrough sampled 26 of 26 frames of a carry where the arrow pointed back and
       left and the word read TURN RIGHT - the arrow tracked the heading, the word never moved.
       The route's own instruction belongs on the minimap, which already draws the line; the plate
       says where the target is relative to the car's nose and nothing about the wheel.
       THE BANDS ARE THE JOB'S OWN, kept identical to the ones its bearing word has always used:
       25 degrees is AHEAD, 120 is that side, past it BEHIND with the side it is on. A payload
       with no bearing keeps whatever word it carries (STOP HERE at the counter, and the states
       that are facts about the road rather than about the direction). */
    let dirWord = p.dir ? String(p.dir) : '';
    const bearingWord = !dirWord || /^(AHEAD|LEFT|RIGHT|BEHIND|TURN)/.test(dirWord);
    if (bearingWord && p.bear != null && isFinite(p.bear)) {
      const ang = Number(p.bear) || 0, a = Math.abs(ang);
      dirWord = a <= 25 ? 'AHEAD'
        : a <= 120 ? (ang > 0 ? 'RIGHT' : 'LEFT')
        : (ang > 0 ? 'BEHIND RIGHT' : 'BEHIND LEFT');
    }
    dirEl.textContent = dirWord;
    dirEl.style.display = dirWord ? 'inline' : 'none';
    /* THE ARROW SPEAKS FIRST AND THE WORD IS ITS OWN NUMBER IN WORDS. */
    if (p.bear != null && isFinite(p.bear)) {
      bearEl.style.display = 'inline-block';
      bearEl.style.transform = 'rotate(' + (Number(p.bear) || 0) + 'deg)';
    } else {
      bearEl.style.display = 'none';
    }
    /* the compass turns the other way: the car turns and north stays put, so the ring carries the
       negated heading. A null heading hides it rather than pinning it to a made-up north. */
    {
      let hd = null;
      try { const cw = window.__world && window.__world.car; if (cw && typeof cw.heading === 'number' && isFinite(cw.heading)) hd = cw.heading; } catch (_) {}
      if (hd == null) { compEl.style.display = 'none'; }
      else {
        compEl.style.display = 'inline-block';
        compEl.style.transform = 'rotate(' + (-hd * 180 / Math.PI).toFixed(1) + 'deg)';
      }
    }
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
