/* complete.js - the moment the street is done.
 *
 * It appears when the seventh card is closed, not when it is thrown: the last card
 * is the reward, this is the receipt for the whole street. It names the count, says
 * the street is done, says how much of it was inside the play square, and says what
 * is next without promising anything that is not built.
 */

/* NO FALLBACK STREET. This used to name Swami Vivekanand Road with a typed count, which
   is a promise about a road this build has no doors on. The caller passes the street the
   build can actually walk him to (doors-linking's NEXT_ARMED), and when there is none
   there is nothing to name. */
const NEXT = null;

export function createComplete(root) {
  const style = document.createElement('style');
  style.textContent = `
  .gl-done{position:fixed;inset:0;z-index:8;display:none;align-items:center;justify-content:center;
    background:rgba(8,10,9,.55);backdrop-filter:blur(2px);pointer-events:auto;
    font:600 15px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  .gl-done.on{display:flex}
  .gl-done .paper{width:min(86vw,380px);background:#f3ebd8;color:#171512;border-radius:3px;
    box-shadow:0 18px 40px rgba(0,0,0,.5),0 3px 6px rgba(0,0,0,.35);overflow:hidden;
    transform:rotate(-.6deg)}
  .gl-done .band{background:#1f5f5b;color:#f6f1e6;font-weight:800;letter-spacing:.14em;
    font-size:11.5px;text-transform:uppercase;padding:9px 14px}
  .gl-done .body{padding:16px 16px 18px}
  .gl-done .count{font-weight:800;font-size:44px;line-height:1;letter-spacing:-.03em}
  .gl-done .count em{font-style:normal;font-size:19px;color:#6b6255;margin-left:6px;letter-spacing:0}
  .gl-done .said{margin-top:8px;font-size:14px;color:#2a251f}
  .gl-done .fine{margin-top:10px;font-size:12px;color:#6b6255;font-weight:500}
  .gl-done .next{margin-top:14px;border-top:1px dashed rgba(0,0,0,.25);padding-top:11px;
    font-size:12.5px;color:#3a332b;font-weight:600}
  .gl-done .next b{font-weight:800}
  .gl-done button{margin-top:14px;width:100%;padding:11px;border:0;border-radius:6px;
    background:#171512;color:#f3ebd8;font:800 12.5px/1 system-ui,sans-serif;letter-spacing:.04em}
  .gl-done button.share{background:#f3ebd8;color:#171512;border:1px solid rgba(0,0,0,.35);margin-top:8px}
  .gl-done .shot{margin-top:12px;display:none}
  .gl-done .shot.on{display:block}
  .gl-done .shot img{width:100%;border-radius:4px;box-shadow:0 6px 18px rgba(0,0,0,.35)}
  .gl-done .shot .hint{font-size:11px;color:#6b6255;margin-top:6px;text-align:center}
  `;
  document.head.appendChild(style);
  const wrap = document.createElement('div');
  wrap.className = 'gl-done';
  wrap.innerHTML = `<div class="paper">
    <div class="band"></div>
    <div class="body">
      <div class="count"><span class="n">0</span><em>of 0</em></div>
      <div class="said"></div>
      <div class="fine"></div>
      <div class="next"></div>
      <button type="button" class="share">Share the run</button>
      <div class="shot"><img alt="run card"><div class="hint">Press and hold the image to save it.</div></div>
      <button type="button" class="ok">Theek hai</button>
    </div></div>`;
  root.appendChild(wrap);
  const bandEl = wrap.querySelector('.band');
  const nEl = wrap.querySelector('.n');
  const saidEl = wrap.querySelector('.said');
  const fineEl = wrap.querySelector('.fine');
  const nextEl = wrap.querySelector('.next');
  let onClose = null, onShare = null;

  const shotEl = wrap.querySelector('.shot');
  wrap.querySelector('button.ok').addEventListener('click', () => {
    wrap.classList.remove('on');
    if (onClose) onClose();
  });
  /* the run card is the growth mechanic: the screen that ends the street is the
     only place it can be made, so the button that makes it lives here */
  wrap.querySelector('button.share').addEventListener('click', () => {
    if (!onShare) return;
    const png = onShare();
    if (!png) return;
    shotEl.querySelector('img').src = png;
    shotEl.classList.add('on');
  });

  /* show({ street, count, total, inside, outside }) */
  function show(o) {
    const total = o.total == null ? 0 : o.total;
    const inside = o.inside == null ? total : o.inside;
    const outside = o.outside == null ? 0 : o.outside;
    /* NEITHER OF THESE INVENTED A VALUE. The heading fell back to 'Linking Road' - the default the
       comment below says was removed - so a street completion with no street was credited to a
       road he may not have touched; and the count used `o.count || total`, which turns a genuine 0
       into the total and would print "22 of 22" above "22 cards still out". Both now say what they
       were given: a neutral heading, and `== null` so zero stays zero, the same shape line 100
       below already used. */
    bandEl.textContent = String(o.street || 'Street done').toUpperCase();
    nEl.textContent = String(o.count == null ? total : o.count);
    /* the denominator is the doors this build arms, never a number typed into the markup:
       it read "of 7" on a street with five */
    const ofEl = wrap.querySelector('.count em');
    if (ofEl) ofEl.textContent = 'of ' + total;
    /* THE STREET IS NOT LINKING ROAD BY DEFAULT. This fell back to 'Linking Road' whenever the
       caller did not pass a street, so a completion on any other road credited the wrong one -
       and on 16th Road, where six of the sixteen doors are, it read as a claim about a street he
       had not touched. No street, no claim: the sentence says what it knows. */
    /* THE SENTENCE MUST BE TRUE OF THE NUMBERS BESIDE IT. The street card now counts the
       doors the WORLD holds on that street, so a street with six doors and five served prints
       "5 of 6" - and this sentence said "Every card on <street> is in the album" in the same
       breath. It says what is left instead, and only claims the street is in the album when
       the count has actually reached the total. */
    const got = (o.count == null ? total : o.count);
    saidEl.textContent = o.street
      ? (got >= total
          ? 'Street done. Every card on ' + o.street + ' is in the album.'
          : 'Street done. ' + (total - got) + ' card' + ((total - got) === 1 ? '' : 's') +
            ' still out on ' + o.street + '.')
      : 'Street done.';
    fineEl.textContent = outside
      ? inside + ' inside the play square, ' + outside + ' further down the road.'
      : inside + ' inside the play square.';
    /* ONLY A STREET THIS BUILD CAN WALK HIM TO IS NAMED AS NEXT. With nothing armed
       beyond this one there is no next street, and the line says so instead of naming a
       road with no doors on it. */
    const nx = o.next || NEXT;
    nextEl.innerHTML = nx
      ? 'Next: <b>' + nx.name + '</b>. Not built yet.'
      : 'Nothing else built yet.';
    wrap.classList.add('on');
    return state;
  }
  function hide() { wrap.classList.remove('on'); }
  const state = { show, hide, get visible() { return wrap.classList.contains('on'); },
                  set onClose(fn) { onClose = fn; }, set onShare(fn) { onShare = fn; }, el: wrap };
  return state;
}
