/* runendview.js - the paper a run ends on, and the way into the next one. */
import { renderRunEnd } from '../collect/runend.js';

export function createRunEnd(root, { onAnother = null } = {}) {
  let wrap = null, cv = null;
  function build() {
    wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:9;display:none;align-items:center;' +
      'justify-content:center;background:rgba(8,10,9,.78);backdrop-filter:blur(3px);pointer-events:auto';
    cv = document.createElement('canvas');
    cv.style.cssText = 'height:100vh;width:auto;max-width:100vw;border-radius:2px;' +
      'box-shadow:0 22px 50px rgba(0,0,0,.6)';
    wrap.appendChild(cv);
    const bar = document.createElement('div');
    bar.style.cssText = 'position:absolute;left:0;right:0;bottom:14px;display:flex;gap:10px;' +
      'justify-content:center;pointer-events:none';
    const again = document.createElement('button');
    again.type = 'button';
    again.textContent = 'Another run';
    again.style.cssText = 'pointer-events:auto;border:0;border-radius:2px;padding:11px 18px;' +
      'background:#f3ebd8;color:#171512;font:800 13px system-ui,sans-serif;letter-spacing:.03em;' +
      'box-shadow:0 6px 18px rgba(0,0,0,.5)';
    const done = document.createElement('button');
    done.type = 'button';
    done.textContent = 'Theek hai';
    done.style.cssText = 'pointer-events:auto;border:1px solid rgba(243,235,216,.5);border-radius:2px;' +
      'padding:11px 18px;background:rgba(8,10,9,.5);color:#f3ebd8;font:800 13px system-ui,sans-serif';
    again.addEventListener('click', () => { hide(); if (onAnother) onAnother(); });
    done.addEventListener('click', hide);
    bar.appendChild(again); bar.appendChild(done);
    wrap.appendChild(bar);
    root.appendChild(wrap);
    return wrap;
  }
  function show(data) {
    if (!wrap) build();
    renderRunEnd(cv, data);
    wrap.style.display = 'flex';
  }
  function hide() { if (wrap) wrap.style.display = 'none'; }
  return { show, hide, get visible() { return !!(wrap && wrap.style.display === 'flex'); } };
}
