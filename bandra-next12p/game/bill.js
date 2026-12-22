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
    wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:9;display:none;align-items:center;' +
      'justify-content:center;background:rgba(8,10,9,.78);backdrop-filter:blur(3px);pointer-events:auto';
    card = document.createElement('div');
    card.style.cssText = 'background:' + PAPER + ';color:' + INK + ';width:min(88vw,400px);' +
      'padding:18px 20px 16px;border-radius:2px;box-shadow:0 22px 50px rgba(0,0,0,.6);' +
      'font:600 12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace';
    card.innerHTML =
      '<div class="h" style="font:800 11px/1 system-ui,sans-serif;letter-spacing:.16em;color:' + FADED + '">JOB 1</div>' +
      '<div class="shop" style="font:800 12px/1 system-ui,sans-serif;letter-spacing:.12em;margin-top:10px"></div>' +
      '<div class="dish" style="font:800 20px/1.15 system-ui,sans-serif;margin:2px 0 14px"></div>' +
      '<div class="r1"></div>' +
      '<div class="r2" style="margin-top:12px"></div>' +
      '<div class="street" style="margin-top:14px;font:700 10.5px/1 system-ui,sans-serif;letter-spacing:.1em;color:' + FADED + '"></div>' +
      '<div style="display:flex;gap:10px;margin-top:16px">' +
      '<button type="button" class="next" style="flex:1;border:0;border-radius:2px;padding:11px 14px;' +
      'background:#171512;color:#f3ebd8;font:800 12px system-ui,sans-serif;letter-spacing:.06em">NEXT JOB</button>' +
      '<button type="button" class="free" style="flex:1;border:1px solid rgba(23,21,18,.4);border-radius:2px;' +
      'padding:11px 14px;background:transparent;color:#171512;font:800 12px system-ui,sans-serif;letter-spacing:.06em">FREE ROAM</button>' +
      '</div>';
    wrap.appendChild(card);
    root.appendChild(wrap);
    els = {
      shop: card.querySelector('.shop'), dish: card.querySelector('.dish'),
      r1: card.querySelector('.r1'), r2: card.querySelector('.r2'),
      street: card.querySelector('.street')
    };
    card.querySelector('.next').addEventListener('click', () => { hide(); if (onNext) onNext(); });
    card.querySelector('.free').addEventListener('click', () => { hide(); if (onFree) onFree(); });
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
         "+10 / cold - / FARE +10", which reads as twenty. Now the deduction only exists when
         there is one, and the last line is named for what it is - the total he is paid. */
      (b.cold ? row(b.coldWord || 'cold', '-' + b.coldCost, { cold: true }) : '') +
      row('TOTAL', '+' + b.paid, { strong: true });
    els.street.textContent = (b.street || 'linking road') + ' ' +
      (b.found != null ? b.found : 0) + ' of ' + (b.total != null ? b.total : 5);
    try { window.__bandraAudio && window.__bandraAudio.handover && window.__bandraAudio.handover(); } catch (_) {}
    wrap.style.display = 'flex';
  }
  function hide() { if (wrap) wrap.style.display = 'none'; }
  return { show, hide, get visible() { return !!(wrap && wrap.style.display === 'flex'); } };
}
