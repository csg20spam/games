/* lost.js - the fare that did not happen.
 *
 * The build has never had a loss. A cold dish still delivered and still paid, the clock
 * could only print a word, and the critic counted zero decisions in a fare. A spilled dish
 * is the decision arriving: the clock says run, the dish says do not, and one of them wins.
 *
 * The rules it obeys are the card's own: a loss is NAMED, never scored. No percentage, no
 * rank, no streak, no stars, no completion meter, no rupee sign. The band says FARE LOST
 * because that is the bookkeeping word; the sentence under it is in words.
 *
 * It is the bill's paper in the bill's column - same width, same place - so the player
 * already knows how to read it, and it does not stop the street: no freeze, no shake, no
 * buzzer, no timeout, and the world keeps running behind it.
 */
const PAPER = '#f3ebd8', INK = '#171512', FADED = '#6b6255', COLD = '#8f2f24';

export function createLost(root, { onRetry = null, onNext = null } = {}) {
  let wrap = null, card = null, els = null;

  function build() {
    wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;top:58px;right:10px;width:202px;z-index:9;display:none;pointer-events:auto';
    card = document.createElement('div');
    card.style.cssText = 'background:' + PAPER + ';color:' + INK + ';width:202px;box-sizing:border-box;' +
      'padding:11px 12px 0;border-radius:2px;box-shadow:0 12px 30px rgba(0,0,0,.45);' +
      'font:600 10.5px/1.42 ui-monospace,SFMono-Regular,Menlo,monospace';
    card.innerHTML =
      '<div class="band" style="font:800 9.5px/1 system-ui,sans-serif;letter-spacing:.16em;color:' + COLD + '">FARE LOST</div>' +
      '<div class="shop" style="font:800 10.5px/1.15 system-ui,sans-serif;letter-spacing:.1em;margin-top:7px"></div>' +
      '<div class="dish" style="font:800 15px/1.15 system-ui,sans-serif;margin:2px 0 8px;text-decoration:line-through;color:' + COLD + '"></div>' +
      '<div class="why" style="font:600 11px/1.4 ui-monospace,monospace"></div>' +
      '<div class="fare" style="margin-top:9px;font:800 12px/1 system-ui,sans-serif;letter-spacing:.06em"></div>' +
      '<button type="button" class="again" style="display:block;width:202px;margin:10px -12px 0;border:0;' +
      'height:48px;background:#171512;color:#f3ebd8;font:800 12px system-ui,sans-serif;letter-spacing:.06em">TRY IT AGAIN</button>' +
      '<button type="button" class="next" style="display:block;width:202px;margin:0 -12px;border:0;border-top:1px solid rgba(23,21,18,.18);' +
      'height:34px;background:#e7dfc9;color:#171512;font:800 11px system-ui,sans-serif;letter-spacing:.06em;' +
      'border-radius:0 0 2px 2px">NEXT FARE</button>';
    wrap.appendChild(card);
    root.appendChild(wrap);
    els = { band: card.querySelector('.band'), shop: card.querySelector('.shop'),
            dish: card.querySelector('.dish'), why: card.querySelector('.why'), fare: card.querySelector('.fare') };
    card.querySelector('.again').addEventListener('click', (e) => { e.stopPropagation(); hide(); if (onRetry) onRetry(); });
    card.querySelector('.next').addEventListener('click', (e) => { e.stopPropagation(); hide(); if (onNext) onNext(); });
    return wrap;
  }

  function show(l) {
    if (!wrap) build();
    els.band.textContent = (l.band || 'FARE LOST') + (l.street ? ' \u00b7 ' + String(l.street).toUpperCase() : '');
    els.shop.textContent = String(l.shop || '').toUpperCase();
    els.dish.textContent = l.dish || '';
    els.why.textContent = l.sentence || '';
    els.fare.textContent = 'FARE +0';
    wrap.style.display = 'block';
    window.__billUp = true;          /* nothing serves behind the paper */
    window.__lostUp = true;
  }
  function hide() { if (wrap) wrap.style.display = 'none'; window.__billUp = false; window.__lostUp = false; }
  return { show, hide, get visible() { return !!(wrap && wrap.style.display === 'block'); } };
}
