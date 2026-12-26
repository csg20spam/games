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
    /* THE BAND IS THE VERDICT ALONE, AND THE STREET APPEND WAS DEAD CODE, NOT A WRAP.
       It read "FARE LOST \u00b7 LINKING ROAD" - a middle dot, not a hyphen - and the note here
       claimed that string wrapped to two lines on 56. It could not have: the only caller,
       job.loss(), returns { band, shop, dish, sentence, fare, kind } and passes NO street, so
       l.street was always undefined and the append never fired. 56's band was nine characters.
       A comment that states a bug the caller could not cause is worse than no comment: the next
       reader trusts it and stops looking. What is true: the band is the verdict, the street
       belongs in the sentence under it where it is already said, and a verdict handed to this
       element should stay under about 24 characters - measured at 800 9.5px with .16em tracking
       in a 178 px content box, 24 fits on one line and 29 wraps to two. The slice below is the
       cap that keeps a future caller from bringing the wrap back. */
    els.band.textContent = String(l.band || 'FARE LOST').slice(0, 24);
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
