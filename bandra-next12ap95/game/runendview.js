/* runendview.js - the paper a run ends on, and the way into the next one. */
import { renderRunEnd } from '../collect/runend.js';

export function createRunEnd(root, { onAnother = null } = {}) {
  let wrap = null, cv = null, bar = null, shown = false;
  function build() {
    wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:9;display:none;align-items:center;' +
      'justify-content:center;background:rgba(8,10,9,.78);backdrop-filter:blur(3px);pointer-events:auto';
    cv = document.createElement('canvas');
    /* THE CARD SCALES UNIFORMLY, THE WAY THE ATLAS PAGE DOES. height:100vh with width:auto
       stretched the 1080x1350 bitmap to the screen's shape - at 360x800 it was drawn 360 across
       and 800 down, 0.333 against 0.593, so everything on the card was stretched 1.78x
       vertically. Both axes auto with a max on each keeps the bitmap's own ratio and
       letterboxes, which is the same fix and the same reason as collect/atlasview.js. */
    cv.style.cssText = 'width:auto;height:auto;max-width:100vw;max-height:100vh;border-radius:2px;' +
      'box-shadow:0 22px 50px rgba(0,0,0,.6)';
    wrap.appendChild(cv);
    bar = document.createElement('div');
    /* THE BUTTONS BELONG TO THE CARD, NOT TO THE SCREEN. They were pinned 14 px from the
       viewport's bottom while the card was drawn to the viewport's height, so at 360 they
       landed on the card's own footer - "csg20spa" cut off behind one button, "ap82" and
       "Bandra, on foot" between and behind them. They are placed under the card's own bottom
       edge now, and re-placed whenever the card is drawn or the window changes size. */
    bar.style.cssText = 'position:absolute;left:0;right:0;top:0;display:flex;gap:10px;' +
      'justify-content:center;pointer-events:none';
    const again = document.createElement('button');
    again.type = 'button';
    again.textContent = 'Another run';
    /* 44 PX TALL, BECAUSE A THUMB IS THE ONLY INPUT ON THIS SCREEN. These were 39 px - measured
       on 86 at 360x780 as [56,627,129,39] and [195,627,109,39] - which is under the minimum a
       touch target should be, on the one screen where there is nothing else to press. */
    again.style.cssText = 'pointer-events:auto;border:0;border-radius:2px;padding:0 20px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;' +
      'background:#f3ebd8;color:#171512;font:800 13px system-ui,sans-serif;letter-spacing:.03em;' +
      'box-shadow:0 6px 18px rgba(0,0,0,.5)';
    const done = document.createElement('button');
    done.type = 'button';
    done.textContent = 'Theek hai';
    done.style.cssText = 'pointer-events:auto;border:1px solid rgba(243,235,216,.5);border-radius:2px;' +
      'padding:0 20px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;background:rgba(8,10,9,.5);color:#f3ebd8;font:800 13px system-ui,sans-serif';
    again.addEventListener('click', () => { hide(); if (onAnother) onAnother(); });
    done.addEventListener('click', hide);
    bar.appendChild(again); bar.appendChild(done);
    wrap.appendChild(bar);
    root.appendChild(wrap);
    return wrap;
  }
  function placeBar() {
    if (!wrap || !cv || !bar) return;
    const r = cv.getBoundingClientRect();
    if (!r.height) return;
    const below = Math.round(r.bottom + 12);
    const room = Math.round((window.innerHeight || r.bottom) - below);
    /* under the card when there is room, otherwise just inside its bottom edge, so a short
       screen never pushes the way out off the glass */
    bar.style.top = (room >= 54 ? below : Math.round(r.bottom - 58)) + 'px';
  }
  function show(data) {
    if (!wrap) build();
    renderRunEnd(cv, data);
    wrap.style.display = 'flex';
    placeBar();
    if (!shown) {
      shown = true;
      window.addEventListener('resize', () => { if (wrap && wrap.style.display === 'flex') placeBar(); });
    }
  }
  function hide() { if (wrap) wrap.style.display = 'none'; }
  return { show, hide, get visible() { return !!(wrap && wrap.style.display === 'flex'); } };
}
