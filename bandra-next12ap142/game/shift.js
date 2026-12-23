/* shift.js - the end of the chain.
 *
 * Five fares and then nothing is a demo. This is the moment the fifth fare lands and there
 * is no next door: what he earned, what it bought, and a way to keep working.
 *
 * THE MONEY BUYS A HOT BOX. He is carrying for the shops, not freelancing, so the thing
 * five fares buy is the thing a carrier buys - and it changes the mechanic he has spent
 * five jobs fighting: the limit goes from 1:00 to 2:00 on the plate and in the bill. The
 * payoff is a number he watches move, not a line of copy.
 *
 * It does not help the ice cream. A hot box keeps things hot; it does not stop a kulfi
 * melting, so Dessertaria keeps its minute and stays the job where the box does not save
 * you. That is the whole point of having given that shop its own verb.
 *
 * The total is the sum of what he actually earned - a cold delivery paid less, and the
 * panel says so. A payoff that ignores how he played is a lie, and he will find it.
 */
const PAPER = '#f3ebd8', INK = '#171512', FADED = '#6b6255', COLD = '#8f2f24';

export function createShift(root, { onKeep = null, onFree = null } = {}) {
  let wrap = null, els = null;

  function build() {
    wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:9;display:none;align-items:center;' +
      'justify-content:center;background:rgba(8,10,9,.78);backdrop-filter:blur(3px);pointer-events:auto';
    const card = document.createElement('div');
    card.style.cssText = 'background:' + PAPER + ';color:' + INK + ';width:min(90vw,420px);' +
      'padding:18px 20px 16px;border-radius:2px;box-shadow:0 22px 50px rgba(0,0,0,.6);' +
      'font:600 12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace';
    card.innerHTML =
      '<div style="font:800 11px/1 system-ui,sans-serif;letter-spacing:.16em;color:' + FADED + '">SHIFT DONE</div>' +
      '<div style="font:800 20px/1.15 system-ui,sans-serif;margin:8px 0 2px">Linking Road, five of five</div>' +
      '<div class="fares" style="margin-top:12px"></div>' +
      '<div style="border-top:1px dashed rgba(23,21,18,.35);margin:10px 0 8px"></div>' +
      '<div class="total" style="display:flex;justify-content:space-between;font:800 15px/1 system-ui,sans-serif"></div>' +
      '<div class="note" style="margin-top:14px;line-height:1.45"></div>' +
      '<div style="display:flex;gap:10px;margin-top:16px">' +
      '<button type="button" class="keep" style="flex:1;border:0;border-radius:2px;padding:11px 14px;' +
      'background:#171512;color:#f3ebd8;font:800 12px system-ui,sans-serif;letter-spacing:.06em">KEEP DELIVERING</button>' +
      '<button type="button" class="free" style="flex:1;border:1px solid rgba(23,21,18,.4);border-radius:2px;' +
      'padding:11px 14px;background:transparent;color:#171512;font:800 12px system-ui,sans-serif;letter-spacing:.06em">FREE ROAM</button>' +
      '</div>';
    wrap.appendChild(card);
    root.appendChild(wrap);
    els = { fares: card.querySelector('.fares'), total: card.querySelector('.total'), note: card.querySelector('.note') };
    card.querySelector('.keep').addEventListener('click', () => { hide(); if (onKeep) onKeep(); });
    card.querySelector('.free').addEventListener('click', () => { hide(); if (onFree) onFree(); });
    return wrap;
  }

  const row = (k, v, cold) => '<div style="display:flex;justify-content:space-between;gap:12px' +
    (cold ? ';color:' + COLD + ';font-weight:800' : '') + '"><span>' + k + '</span><span>' + v + '</span></div>';

  function show(s) {
    if (!wrap) build();
    const fares = s.fares || [];
    /* a lost fare is a line on the bill and nothing on the total */
    const total = fares.reduce((a, f) => a + (f.paid || 0), 0);
    const coldCount = fares.filter(f => f.cold).length;
    els.fares.innerHTML = fares.map(f => f.lost
      ? row('lost - ' + (f.dish || f.shop), (f.spillAt ? 'spilled at ' + f.spillAt + ' m' : 'spilled'), true)
      : row(f.shop, '+' + f.paid, f.cold)).join('');
    els.total.innerHTML = '<span>TOTAL</span><span>+' + total + '</span>';
    els.note.innerHTML = coldCount
      ? 'the money goes on a hot box. the dish stays hot twice as long.<br>' +
        '<span style="color:' + COLD + '">' + coldCount + ' of the five arrived ' +
        (coldCount === 1 ? 'cold' : 'cold') + ', and the total says so.</span>'
      : 'the money goes on a hot box. the dish stays hot twice as long.';
    wrap.style.display = 'flex';
  }
  function hide() { if (wrap) wrap.style.display = 'none'; }
  return { show, hide, get visible() { return !!(wrap && wrap.style.display === 'flex'); } };
}
