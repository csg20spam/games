/* bill.js - the receipt at the end of a job.
 *
 * The reference ends on a paper receipt, so this is the bill from the counter. Every line
 * has a reason and the reasons are the design:
 *
 *   carried 1:39      a duration with no scale means nothing. The limit under it turns the
 *   limit   1:00      same number into a verdict without one word of explanation.
 *   arrived cold      the same word and the same red the plate used at the moment it
 *                     happened, so the paper confirms what he already saw.
 *
 *   the dish   +12    a label already on screen, finally given a value, and the same +12
 *   cold        -4    the pickup receipt printed. The only new number, a quarter of the
 *   FARE        +8    fare so it stings the same on a 12 and a 40, and the arithmetic
 *                     closes in the player's head, which is the point of a receipt.
 *
 *   linking road 2 of 5   answers "is there more, and where am I", in the same counter the
 *                         card prints, so the two cannot disagree.
 *
 * Hot is the same shape with carried 0:41, arrived hot, cold as a dash and FARE +12. The
 * dash stays: the absence of a cost is information, and collapsing the column would change
 * the receipt's shape between a good job and a bad one and he would stop reading it.
 */
const PAPER = '#f3ebd8', INK = '#171512', FADED = '#6b6255';
/* the same darker red as the plate's clock, so the plate cannot warn in one red and the slip
   settle in another - see the note in plate.js for why it moved */
const COLD = '#6e1a12';

export function createBill(root, { onNext = null, onFree = null, freeRoam = false } = {}) {
  let wrap = null, card = null, els = null, advanceT = 0;

  function build() {
    /* THE SLIP IN THE CARD'S OWN COLUMN, NOT A MODAL OVER THE STREET.
       The bill used to be a centred 400x309 card behind a 78 per cent black and a blur: a
       third of the frame, and every recognisable thing in the street dimmed to 22 per cent
       at the one moment the player has just walked through it. The card he read a minute
       earlier already solved this - a slip in the right column with nothing dimmed - so the
       bill is the same slip, in the same place, and the street stays his. */
    wrap = document.createElement('div');
    /* A NAMED NODE. This was a classless div, so no selector could find the receipt and four
       separate probes reported it missing while it sat on the screen. */
    wrap.className = 'bill';
    wrap.style.cssText = 'position:fixed;top:58px;right:10px;width:202px;z-index:9;display:none;' +
      'pointer-events:auto;background:transparent';
    card = document.createElement('div');
    card.style.cssText = 'background:' + PAPER + ';color:' + INK + ';width:202px;box-sizing:border-box;' +
      'padding:11px 12px 0;border-radius:2px;box-shadow:0 12px 30px rgba(0,0,0,.45);' +
      'font:600 10.5px/1.42 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer';
    card.innerHTML =
      '<div class="h" style="font:800 9.5px/1 system-ui,sans-serif;letter-spacing:.16em;color:' + FADED + '">JOB</div>' +
      '<div class="shop" style="font:800 10.5px/1.15 system-ui,sans-serif;letter-spacing:.1em;margin-top:7px"></div>' +
      '<div class="dish" style="font:800 15px/1.15 system-ui,sans-serif;margin:2px 0 9px"></div>' +
      '<div class="r1"></div>' +
      '<div class="r2" style="margin-top:9px"></div>' +
      '<button type="button" class="next" style="display:block;width:202px;margin:9px -12px 0;border:0;border-radius:0 0 2px 2px;' +
      'height:48px;background:#171512;color:#f3ebd8;font:800 12px system-ui,sans-serif;letter-spacing:.06em">NEXT JOB</button>' +
      /* FREE ROAM IS NOT ON THE SLIP UNTIL IT HAS SOMEWHERE TO GO. index passes onFree as an
         empty function, so one tap hid the slip, armed no fare, and left the player looking at
         DONE with no way back but a reload - one tap away after every fare. A control that
         strands the player is worse than an absent one, and this returns in one line (pass
         freeRoam: true) the moment there is a free roam to enter. */
      (freeRoam === true
        ? '<button type="button" class="free" style="display:block;width:202px;margin:0 -12px;border:0;border-top:1px solid rgba(23,21,18,.18);' +
          'height:34px;background:#e7dfc9;color:#171512;font:800 11px system-ui,sans-serif;letter-spacing:.06em;' +
          'border-radius:0 0 2px 2px">FREE ROAM</button>'
        : '');
    wrap.appendChild(card);
    root.appendChild(wrap);
    els = {
      h: card.querySelector('.h'),
      shop: card.querySelector('.shop'), dish: card.querySelector('.dish'),
      r1: card.querySelector('.r1'), r2: card.querySelector('.r2')
    };
    /* THE WHOLE SLIP IS THE TARGET. 202 px of column, and anywhere on it moves him on -
       one-handed, with a plaster on the other wrist, the target size is the design. */
    /* NEXT JOB IS THE ONLY WAY PAST THE RECEIPT, AND THAT IS THE POINT. The slip used to advance
       itself 2.5 s after it drew, which meant the receipt was also the timer that took it away.
       The whole card is the target (202 px of column, one-handed, anywhere on it moves him on),
       so dismissing it costs one tap and nothing else in the game can take it off the screen. */
    const advance = () => { clearTimeout(advanceT); advanceT = 0; hide(); if (onNext) onNext(); };
    card.addEventListener('click', advance);
    card.querySelector('.next').addEventListener('click', (e) => { e.stopPropagation(); advance(); });
    const freeEl = card.querySelector('.free');
    if (freeEl) freeEl.addEventListener('click', (e) => { e.stopPropagation(); hide(); if (onFree) onFree(); });
    return wrap;
  }

  /* ROUND THE WHOLE VALUE, THEN SPLIT. Flooring minutes and rounding seconds separately made
     mmss(59.6) into "0:00", which is a minute out and looks like a bug in the clock. */
  const mmss = s => {
    /* FLOOR THE WHOLE VALUE. Rounding it printed 0.65 s of carry as "carried 0:01" - a second
       that never elapsed, on the row that decides his verdict. Flooring the whole number, not
       the minutes and seconds separately, is what keeps mmss(59.6) at "0:59". */
    const t = Math.max(0, Math.floor(Number(s)));
    return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  };
  function row(k, v, { cold = false, strong = false } = {}) {
    return '<div style="display:flex;justify-content:space-between;gap:12px;' +
      (cold ? 'color:' + COLD + ';font-weight:800' : '') + (strong ? 'font-weight:800' : '') + '">' +
      '<span>' + k + '</span><span>' + v + '</span></div>';
  }

  /* A RECEIPT REFUSES RATHER THAN INVENTS. Given a partial object it used to render
     "undefined, to the table | carried NaN:NaN | limit 1:00 | arrived hot | the dish +undefined"
     - four untrue statements and a verdict - and it defaulted a MISSING limit to 60, which is
     a fabricated number inside a receipt. If the fare is not complete, nothing is drawn and the
     console says why. */
  const COMPLETE = (b) => b && b.dish && b.shop
    && Number.isFinite(Number(b.fare)) && Number.isFinite(Number(b.limit))
    && Number.isFinite(Number(b.carried));
  function show(b) {
    if (!COMPLETE(b)) {
      /* A REFUSAL IS THE WHOLE STORY OF A MISSING RECEIPT, SO IT HAS TO SAY WHICH TERM. The old
         line named the fault and handed over an object; a reader on a phone log could not tell a
         missing dish from a fare that was a string. This prints COMPLETE's five terms by name,
         each as the value it was tested with, and names the ones that failed. Diagnostic only:
         the refusal itself is unchanged and still draws nothing. */
      try {
        const bad = [];
        if (!(b && b.dish)) bad.push('dish');
        if (!(b && b.shop)) bad.push('shop');
        if (!Number.isFinite(Number(b && b.fare))) bad.push('fare');
        if (!Number.isFinite(Number(b && b.limit))) bad.push('limit');
        if (!Number.isFinite(Number(b && b.carried))) bad.push('carried');
        const v = (k) => { try { const x = b && b[k]; return typeof x === 'string' ? JSON.stringify(x) : String(x); } catch (e) { return '?'; } };
        console.error('[bill] refused a partial fare: dish=' + v('dish') + ' shop=' + v('shop') +
          ' fare=' + v('fare') + ' limit=' + v('limit') + ' carried=' + v('carried') +
          ' | missing=' + (bad.join(',') || 'none'), b);
      } catch (e) {}
      return;
    }
    if (!wrap) build();
    /* THE HEADER NAMED A FARE THAT WAS NOT THIS ONE. It was the literal "JOB 1" written into the
       innerHTML when the card was built and never touched again, so every payoff in the build
       printed JOB 1 - the second fare's receipt said JOB 1 on a card whose own body said the same
       thing about a different shop. The number now comes from the fare the slip is for (index
       passes it: the day's fare index while a daily is on, the ledger's count in free play) and
       is absent when neither knows, because "JOB" alone is honest and "JOB 1" twice is not. */
    els.h.textContent = (Number(b && b.n) > 0) ? 'JOB ' + Math.floor(Number(b.n)) : 'JOB';
    els.shop.textContent = String(b.shop || '').toUpperCase();
    els.dish.textContent = b.dish + ', to the table';
    /* THE COMPARISON SITS ON ONE LINE, NEXT TO THE NUMBER IT IS COMPARED AGAINST.
       "carried 0:40 of 0:35" is a verdict a player can check; "carried 0:40 / limit 1:00 /
       arrived cold at 0:35" was three durations on two labels, with the deciding number
       furthest from the one it decided. The limit stays the clock he watched, the budget is
       named on the row it grades, and "arrived cold" is the verdict with no number in it. */
    /* "0:23 OF 0:21" READS AS A BROKEN FRACTION, NOT AS A VERDICT. Two durations either side of
       the word "of" make the reader work out which one is which and which way round it went -
       the same defect as a toast that repeats the plate. So a cold slip states the overshoot and
       nothing else: carried 0:23, over by +0:02, and the caption underneath says what the
       allowance came from (73 m at 3.34 m/s). The signed row is the receipt's own idiom, the
       same shape as cold -3, and it closes: 0:21 + 0:02 = 0:23.
       The "of" form survives only for a sub-second overshoot, where a rounded +0:00 would be a
       lie in the other direction. */
    /* THE ROW AND THE NUMBERS IT SITS UNDER MUST USE THE SAME ARITHMETIC. This was
       round(carried - carryBudget) while the two rows above print floor(carried) and
       mmss(carryBudget), which also floors. With carried 27 and a budget of 26.64 the display
       showed a one-second overshoot and the row that would explain it was suppressed, because
       the true difference was 0.36. Both sides are floored now, so a slip that shows a second
       of overshoot always says so. */
    const overS = (b.cold && b.carryBudget != null)
      ? Math.floor(b.carried) - Math.floor(b.carryBudget) : 0;
    els.r1.innerHTML =
      row('carried', b.cold && b.carryBudget != null && overS < 1
        ? mmss(b.carried) + ' of ' + mmss(b.carryBudget)
        : mmss(b.carried)) +
      /* "OVER BY" DID NOT SAY WHAT IT WAS OVER. It sat between "carried 0:23" and "limit 1:50",
         so a reader took it as one second over the LIMIT - and he was nowhere near the limit, he
         was one second over the HOT ALLOWANCE. Naming the allowance is the whole job of this row:
         the word hot is the fare's own verdict word, so "over hot by" says which of the two
         numbers it is measured against without adding a second number to reconcile. */
      (overS >= 1 ? row('over hot by', '+' + mmss(overS), { cold: true }) : '') +
      /* THE METRES UNDER THE ROW THEY DECIDE, AND ONLY WHEN THERE IS A VERDICT TO EXPLAIN.
         "0:23 of 0:21" is two durations with no visible relationship; "89 m at 3.34 m/s" is the
         same budget with its own derivation on the line below, so the receipt closes in his
         head: he drove 89 m, that pace allows 0:26, he took 0:23.
         IT IS AN ALLOWANCE AND IT IS LABELLED AS ONE, because dividing the two numbers above
         gives back a constant: the budget is drove/3.85*1.15 by construction, so the ratio is
         3.3478 on every cold slip ever printed whatever the player did. The old label said
         "at 3.34 m/s" as if it were his pace, and on a slip for a man who drove 89 m in 28 s
         (3.18 m/s) that was a number that is right where it is written and wrong where it is
         read. The word allowance is the fix: it names what the number is, and it does not
         pretend to know how he drove. */
      (b.cold && b.carryBudget != null && b.drove > 0
        ? '<div style="color:' + FADED + ';font-size:9.5px;line-height:1.35;margin:2px 0 0">' +
          b.drove + ' m, allowance ' + (b.drove / b.carryBudget).toFixed(2) + ' m/s</div>'
        : '') +
      row('limit', mmss(b.limit)) +
      row('arrived', b.cold ? (b.coldWord || 'cold') : 'hot', { cold: b.cold });
    els.r2.innerHTML =
      row('the dish', '+' + b.fare) +
      /* THE SCORE'S OWN ROW, AND ONLY WHEN THERE IS ONE. A hot delivery that arrived with the
         clock dead has no bonus and prints no row - the receipt prints lines that exist, the
         same rule as the cold row. It sits between the dish and the total so the arithmetic
         reads down the paper: the dish +10, time left +4, FARE +14. */
      /* THE CLOCK ITSELF, NOT ONLY WHAT IT PAID. timeLeft has been on the bill object since the
         score build and nothing printed it, which is how a latched 26 s limit sat beside a
         carried 0:08 and looked like a bonus rather than a bug. The bonus row is the money; this
         row is the number it was computed from. */
      /* NO CLOCK ON A SPILLED DISH: the clock is irrelevant once the food is on the floor, and a
         row reading time left 0:20 beside spilled at 0 m invites the player to think it counted. */
      /* A ROW THAT SAYS THE FULL ALLOWANCE SAYS NOTHING: if the clock is untouched the row is not
         printed, because "time left 0:26" beside "limit 0:26" reads as a fare that used no time. */
      (b.timeLeft != null && !b.spilled && b.limit != null && b.timeLeft < b.limit ? row('time left', mmss(b.timeLeft)) : '') +
      (b.repeat ? row('repeat', 'no bonus') : (b.bonus > 0 ? row('bonus', '+' + b.bonus) : '')) +
      /* A DASH IS NOT A NUMBER AND IT INVITED THE WRONG SUM. On a hot job the slip printed
         "+10 / cold - / FARE +10", which reads as twenty. The deduction only exists when
         there is one, and the total is printed ONLY when it differs from the dish line - so
         a hot job shows one number and a cold job shows three that subtract. */
      /* THE ROW CARRIES WHAT THE SPILL COST. It printed only where the food hit the floor, so the
         slip read the dish +10, spilled at 155 m, FARE +4 and six rupees left the paper with no
         line to account for them. The amount is not a second expression: it is fare minus paid,
         which is the number the arithmetic actually took, so the card cannot disagree with the
         settle. On a spill the cold cost is never subtracted (the 40 per cent is the whole
         penalty), and the cold row is already skipped in this branch for exactly that reason. */
      /* THE GATE SAYS OPEN, NOT FAILED. Nothing is lost and the gate re-arms on the next visit;
         a word that reads like a punishment for a fare he was paid for is the wrong word. The two
         numbers are the ones the expression compared, so the slip can be checked by hand. */
      (b.gate ? (b.gate.pass
        ? row('gate', 'CLEARED - ' + (Math.round(b.gate.left * 10) / 10) + ' s left, ' + (Math.round(b.gate.need * 10) / 10) + ' needed')
        : row('gate', 'STILL OPEN - ' + (Math.round(b.gate.left * 10) / 10) + ' s left, ' + (Math.round(b.gate.need * 10) / 10) + ' needed', { cold: true })) : '') +
      (b.spilled ? row('spilled at', (b.spillAt || 0) + ' m  -' + (b.fare - b.paid), { cold: true })
                 : (b.cold ? row(b.coldWord || 'cold', '-' + b.coldCost, { cold: true }) : '')) +
      /* ONE NOTION OF A FARE, HERE AND IN COMPLETE. COMPLETE admits a fare through
         Number.isFinite(Number(b.fare)), which coerces, so the string "12" passes; this line then
         compared b.paid !== b.fare strictly, so paid 12 against fare "12" was unequal, and the
         slip printed the dish at +12 AND a FARE row at +12 - the one thing that row exists to
         prevent. Both sides now read the fare as a number. */
      (Number(b.paid) !== Number(b.fare) ? row('FARE', '+' + b.paid, { strong: true }) : '');
    /* NO BOTTOM LINE, AND NOTHING ABOUT THE ROUTER ON A RECEIPT. This row printed
       "linking road 0 of 17": 17 was the number of armed doors and 0 the album's collected
       count, so a bill showed chain-progress debug copy where a receipt says where he is.
       Dropping only the counter left the label - "linking road" with its number missing, which
       is not even a fact. So the row is gone: the street is on the plate while he drives and the
       shop is named at the top of this slip, and a receipt is about what he earned. If the album
       ever wants "how many of the shift", it belongs on the album, in the card's own counter. */
    /* ONE SLIP IN THE COLUMN AT A TIME. The card and the bill are the same width in the same
       place, so a card still open at the hand-over put its Agla strip underneath the receipt
       - two pieces of paper in one column, and the lower one is a button he did not ask for. */
    try { window.__cards && window.__cards.close && window.__cards.close(); } catch (_) {}
    try { window.__bandraAudio && window.__bandraAudio.handover && window.__bandraAudio.handover(); } catch (_) {}
    wrap.style.display = 'block';
    /* a card must not serve behind the receipt: the chain reads this flag */
    window.__billUp = true;
    /* THE RECEIPT STAYS UNTIL HE DISMISSES IT. This armed a 2500 ms timer that hid the slip and
       advanced the day, and it was also the only thing that hid the slip - so a player who looked
       away for three seconds lost the one place his money was shown. The money is the point of
       the fare; the beat between fares is not. NEXT JOB (or a tap anywhere on the slip) is now the
       only thing that advances the day, and nothing on a timer can take the receipt off the
       screen. */
    clearTimeout(advanceT); advanceT = 0;
  }
  function hide() { clearTimeout(advanceT); advanceT = 0; if (wrap) wrap.style.display = 'none'; window.__billUp = false; }
  return { show, hide, get visible() { return !!(wrap && wrap.style.display === 'block'); } };
}
