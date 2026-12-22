/* bill.js - the receipt at the end of a job.
 *
 * The reference ends on a paper receipt: line items, a total, and two ways on. Ours is the
 * bill from the counter, so the lines are the food, the time it was carried, and - the one
 * that matters - the loss, named as a line item rather than taken off a score.
 */
const PAPER = '#f3ebd8', INK = '#171512', FADED = '#6b6255', COLD = '#8f2f24';

export function createBill(root, { onNext = null, onFree = null } = {}) {
  let wrap = null;

  function build() {
    wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:9;display:none;align-items:center;' +
      'justify-content:center;background:rgba(8,10,9,.78);backdrop-filter:blur(3px);pointer-events:auto';
    const card = document.createElement('div');
    card.style.cssText = 'background:' + PAPER + ';color:' + INK + ';width:min(88vw,420px);' +
      'padding:20px 22px 16px;border-radius:2px;box-shadow:0 22px 50px rgba(0,0,0,.6);' +
      'font:600 13px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace';
    card.innerHTML = '<div class="h" style="font:800 12px/1 system-ui,sans-serif;letter-spacing:.16em;color:' + FADED + '">JOB 1</div>' +
      '<div class="t" style="font:800 22px/1.15 system-ui,sans-serif;margin:8px 0 14px"></div>' +
      '<div class="rows"></div>' +
      '<div style="border-top:1px dashed rgba(23,21,18,.35);margin:12px 0 10px"></div>' +
      '<div class="total" style="display:flex;justify-content:space-between;font:800 16px/1 system-ui,sans-serif"></div>' +
      '<div style="display:flex;gap:10px;margin-top:16px">' +
      '<button type="button" class="next" style="flex:1;border:0;border-radius:2px;padding:11px 14px;' +
      'background:#171512;color:#f3ebd8;font:800 12px system-ui,sans-serif;letter-spacing:.06em">NEXT JOB</button>' +
      '<button type="button" class="free" style="flex:1;border:1px solid rgba(23,21,18,.4);border-radius:2px;' +
      'padding:11px 14px;background:transparent;color:#171512;font:800 12px system-ui,sans-serif;letter-spacing:.06em">FREE ROAM</button>' +
      '</div>';
    wrap.appendChild(card);
    root.appendChild(wrap);
    card.querySelector('.next').addEventListener('click', () => { hide(); if (onNext) onNext(); });
    card.querySelector('.free').addEventListener('click', () => { hide(); if (onFree) onFree(); });
    wrap.__card = card;
    return wrap;
  }

  function show(b) {
    if (!wrap) build();
    const card = wrap.__card;
    card.querySelector('.t').textContent = b.dish.charAt(0).toUpperCase() + b.dish.slice(1);
    const rows = card.querySelector('.rows');
    const line = (k, v, cold) => '<div style="display:flex;justify-content:space-between;' +
      (cold ? 'color:' + COLD + ';font-weight:800' : '') + '"><span>' + k + '</span><span>' + v + '</span></div>';
    const secs = b.carried;
    rows.innerHTML =
      line(b.shop, '') +
      line('carried', Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0')) +
      (b.cold ? line('went cold', 'the dish', true) : line('delivered hot', 'yes'));
    /* THE SAME WORD THE CARD USES. The card prints FARE and +12, never a rupee sign:
       a number with a currency on it is a price, and the banned list on every card and
       in the album is rating, price, percentage, rank, streak and completion meter. The
       bill is the card's paper, so it speaks the card's language. */
    card.querySelector('.total').innerHTML = '<span>FARE</span><span>' +
      (b.cold ? '+' + b.paid + ' <span style="color:' + FADED + ';font-weight:600;text-decoration:line-through">+' + b.fare + '</span>'
              : '+' + b.paid) + '</span>';
    wrap.style.display = 'flex';
  }
  function hide() { if (wrap) wrap.style.display = 'none'; }
  return { show, hide, get visible() { return !!(wrap && wrap.style.display === 'flex'); } };
}
