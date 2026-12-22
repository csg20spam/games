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
  let wrap = null, card = null, els = null;

  function build() {
    /* THE SLIP IN THE CARD'S OWN COLUMN, NOT A MODAL OVER THE STREET.
       The bill used to be a centred 400x309 card behind a 78 per cent black and a blur: a
       third of the frame, and every recognisable thing in the street dimmed to 22 per cent
       at the one moment the player has just walked through it. The card he read a minute
       earlier already solved this - a slip in the right column with nothing dimmed - so the
       bill is the same slip, in the same place, and the street stays his. */
    wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;top:58px;right:10px;width:202px;z-index:9;display:none;' +
      'pointer-events:auto;background:transparent';
    card = document.createElement('div');
    card.style.cssText = 'background:' + PAPER + ';color:' + INK + ';width:202px;box-sizing:border-box;' +
      'padding:11px 12px 0;border-radius:2px;box-shadow:0 12px 30px rgba(0,0,0,.45);' +
      'font:600 10.5px/1.42 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer';
    card.innerHTML =
      '<div class="h" style="font:800 9.5px/1 system-ui,sans-serif;letter-spacing:.16em;color:' + FADED + '">JOB 1</div>' +
      '<div class="shop" style="font:800 10.5px/1.15 system-ui,sans-serif;letter-spacing:.1em;margin-top:7px"></div>' +
      '<div class="dish" style="font:800 15px/1.15 system-ui,sans-serif;margin:2px 0 9px"></div>' +
      '<div class="r1"></div>' +
      '<div class="r2" style="margin-top:9px"></div>' +
      '<div class="street" style="margin-top:9px;font:700 9.5px/1 system-ui,sans-serif;letter-spacing:.08em;color:' + FADED + '"></div>' +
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
      shop: card.querySelector('.shop'), dish: card.querySelector('.dish'),
      r1: card.querySelector('.r1'), r2: card.querySelector('.r2'),
      street: card.querySelector('.street')
    };
    /* THE WHOLE SLIP IS THE TARGET. 202 px of column, and anywhere on it moves him on -
       one-handed, with a plaster on the other wrist, the target size is the design. */
    card.addEventListener('click', () => { hide(); if (onNext) onNext(); });
    card.querySelector('.next').addEventListener('click', (e) => { e.stopPropagation(); hide(); if (onNext) onNext(); });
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
      try { console.error('[bill] refused a partial fare', b); } catch (e) {}
      return;
    }
    if (!wrap) build();
    els.shop.textContent = String(b.shop || '').toUpperCase();
    els.dish.textContent = b.dish + ', to the table';
    /* THE COMPARISON SITS ON ONE LINE, NEXT TO THE NUMBER IT IS COMPARED AGAINST.
       "carried 0:40 of 0:35" is a verdict a player can check; "carried 0:40 / limit 1:00 /
       arrived cold at 0:35" was three durations on two labels, with the deciding number
       furthest from the one it decided. The limit stays the clock he watched, the budget is
       named on the row it grades, and "arrived cold" is the verdict with no number in it. */
    els.r1.innerHTML =
      row('carried', b.cold && b.carryBudget != null
        ? mmss(b.carried) + ' of ' + mmss(b.carryBudget)
        : mmss(b.carried)) +
      /* THE METRES UNDER THE ROW THEY DECIDE, AND ONLY WHEN THERE IS A VERDICT TO EXPLAIN.
         "0:23 of 0:21" is two durations with no visible relationship; "89 m at 3.34 m/s" is the
         same budget with its own derivation on the line below, so the receipt closes in his
         head: he drove 89 m, that pace allows 0:26, he took 0:23. The pace is DIVIDED out of the
         two numbers above rather than written as a constant here - a third copy of 3.35 would
         be the same defect this project keeps finding, a number that agrees until one of the
         other two moves. */
      (b.cold && b.carryBudget != null && b.drove > 0
        ? '<div style="color:' + FADED + ';font-size:9.5px;line-height:1.35;margin:2px 0 0">' +
          b.drove + ' m at ' + (b.drove / b.carryBudget).toFixed(2) + ' m/s</div>'
        : '') +
      row('limit', mmss(b.limit)) +
      row('arrived', b.cold ? (b.coldWord || 'cold') : 'hot', { cold: b.cold });
    els.r2.innerHTML =
      row('the dish', '+' + b.fare) +
      /* A DASH IS NOT A NUMBER AND IT INVITED THE WRONG SUM. On a hot job the slip printed
         "+10 / cold - / FARE +10", which reads as twenty. The deduction only exists when
         there is one, and the total is printed ONLY when it differs from the dish line - so
         a hot job shows one number and a cold job shows three that subtract. */
      (b.spilled ? row('spilled at', (b.spillAt || 0) + ' m', { cold: true })
                 : (b.cold ? row(b.coldWord || 'cold', '-' + b.coldCost, { cold: true }) : '')) +
      (b.paid !== b.fare ? row('FARE', '+' + b.paid, { strong: true }) : '');
    els.street.textContent = (b.street || 'linking road') + ' ' +
      (b.found != null ? b.found : 0) + ' of ' + (b.total != null ? b.total : 5);
    /* ONE SLIP IN THE COLUMN AT A TIME. The card and the bill are the same width in the same
       place, so a card still open at the hand-over put its Agla strip underneath the receipt
       - two pieces of paper in one column, and the lower one is a button he did not ask for. */
    try { window.__cards && window.__cards.close && window.__cards.close(); } catch (_) {}
    try { window.__bandraAudio && window.__bandraAudio.handover && window.__bandraAudio.handover(); } catch (_) {}
    wrap.style.display = 'block';
    /* a card must not serve behind the receipt: the chain reads this flag */
    window.__billUp = true;
  }
  function hide() { if (wrap) wrap.style.display = 'none'; window.__billUp = false; }
  return { show, hide, get visible() { return !!(wrap && wrap.style.display === 'block'); } };
}
