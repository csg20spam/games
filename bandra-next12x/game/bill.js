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
const PAPER = '#f3ebd8', INK = '#171512', FADED = '#6b6255', COLD = '#8f2f24';

export function createBill(root, { onNext = null, onFree = null } = {}) {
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
      '<button type="button" class="free" style="display:block;width:202px;margin:0 -12px;border:0;border-top:1px solid rgba(23,21,18,.18);' +
      'height:34px;background:#e7dfc9;color:#171512;font:800 11px system-ui,sans-serif;letter-spacing:.06em;' +
      'border-radius:0 0 2px 2px">FREE ROAM</button>';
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
    card.querySelector('.free').addEventListener('click', (e) => { e.stopPropagation(); hide(); if (onFree) onFree(); });
    return wrap;
  }

  const mmss = s => Math.floor(s / 60) + ':' + String(Math.max(0, Math.round(s) % 60)).padStart(2, '0');
  function row(k, v, { cold = false, strong = false } = {}) {
    return '<div style="display:flex;justify-content:space-between;gap:12px;' +
      (cold ? 'color:' + COLD + ';font-weight:800' : '') + (strong ? 'font-weight:800' : '') + '">' +
      '<span>' + k + '</span><span>' + v + '</span></div>';
  }

  function show(b) {
    if (!wrap) build();
    els.shop.textContent = String(b.shop || '').toUpperCase();
    els.dish.textContent = b.dish + ', to the table';
    els.r1.innerHTML =
      row('carried', mmss(b.carried)) +
      row('limit', mmss(b.limit != null ? b.limit : 60)) +
      row('arrived', b.cold ? (b.coldWord || 'cold') : 'hot', { cold: b.cold });
    els.r2.innerHTML =
      row('the dish', '+' + b.fare) +
      /* A DASH IS NOT A NUMBER AND IT INVITED THE WRONG SUM. On a hot job the slip printed
         "+10 / cold - / FARE +10", which reads as twenty. The deduction only exists when
         there is one, and the total is printed ONLY when it differs from the dish line - so
         a hot job shows one number and a cold job shows three that subtract. */
      (b.cold ? row(b.coldWord || 'cold', '-' + b.coldCost, { cold: true }) : '') +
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
