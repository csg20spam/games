/* atlasview.js - the album as a thing he can open, not a screen he sees once.
 *
 * The paper is atlas.js; this file is only the hand that holds it: an overlay that
 * renders the cover, lets a street be tapped open, and lets the page be tapped back.
 * It owns no data. Everything it draws comes from the save and the doors, so a page
 * cannot disagree with the album.
 *
 * NOTHING IS IN THE DOM UNTIL THE FIRST OPEN. An empty overlay reads as a page that
 * failed to draw, and a screen that is always mounted is a screen that eats taps in
 * the middle of a drive.
 *
 * THE COUNTS. For a street with doors, the total is the doors themselves, and the
 * date it was finished is the day its last card was written to the save. For a street
 * with no doors yet the count comes from the place data and there is no date, which is
 * exactly what blank paper is.
 */
import { renderStreetPage, renderAtlasCover, drawSlip } from './atlas.js';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function shortDay(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  if (isNaN(d.getTime())) return '';
  return String(d.getDate()).padStart(2, '0') + ' ' + MONTHS[d.getMonth()];
}
function longDay(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  if (isNaN(d.getTime())) return '';
  return String(d.getDate()).padStart(2, '0') + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
}

export function createAtlas(root, { streets = [], doors = [], save = null, notes = {}, url = (location.host + location.pathname).replace(/index\.html$/, '') } = {}) {
  const style = document.createElement('style');
  style.textContent = `
  .gl-atlas{position:fixed;inset:0;z-index:9;display:none;align-items:center;justify-content:center;
    background:rgba(8,10,9,.78);backdrop-filter:blur(3px);pointer-events:auto}
  .gl-atlas.on{display:flex}
  /* the paper fills the screen's height: no margin above or below it. A page that
     sits in a letterbox reads as a picture of a page, not as one. */
  /* THE PAGE SCALES UNIFORMLY OR IT IS NOT THE SAME PAGE. height:100vh with width:auto and
     max-width:100vw resolves to 390x844 in a 390x844 frame - the box is stretched on one axis
     and the paper scales 0.361 across against 0.625 down, so every letter on it is 58 per cent
     of its width. Both axes auto with a max on each keeps the bitmap's own ratio (1080x1350):
     the page fits the width and letterboxes, and the backdrop above and below it is tappable
     again, which is the same escape the close control gives. */
  .gl-atlas canvas.page{width:auto;height:auto;max-width:100vw;max-height:100vh;border-radius:2px;
    box-shadow:0 22px 50px rgba(0,0,0,.6),0 2px 6px rgba(0,0,0,.4)}
  /* one slip, brought up large. The same slip, drawn by the same function. */
  .gl-atlas canvas.loupe{position:absolute;display:none;
    max-width:86vw;max-height:70vh;border-radius:2px;
    box-shadow:0 26px 60px rgba(0,0,0,.7),0 3px 8px rgba(0,0,0,.45)}
  .gl-atlas canvas.loupe.on{display:block}
  .gl-atlas .scrim{position:absolute;inset:0;display:none;background:rgba(8,10,9,.62)}
  .gl-atlas .scrim.on{display:block}
  /* THE WAY OUT EXISTS AT PHONE WIDTH, WHICH IT DID NOT. The overlay closes on a tap on its
     own backdrop, and at 390x844 the page canvas is 100vh tall with its width capped at 100vw,
     so the paper covers the whole window and the backdrop has no area left to hit: the probe
     returned CANVAS.page at every point it tried and the only exit was a reload, which throws
     the run away. The page is not inset, because insetting it is a redesign of the album; the
     way out is a control in the page's own corner, 44x44 - the minimum a thumb can be asked to
     hit - and it sits above the paper, the scrim and the loupe. */
  .gl-atlas .close{position:absolute;z-index:3;display:none;align-items:center;justify-content:center;
    /* BELOW THE ATLAS TAB, NOT ON TOP OF IT. At the screen's top-right the 44x44 close sat at
       x 338-382, y 8-52 and the album tab behind it at x 354-378, y 10-38 - the close is above
       it, which is right while the sheet is up, but the two want a gap rather than an overlap
       so neither ever reads as the other. The close now starts at 56, eighteen pixels under the
       tab's bottom edge, still in the band above the paper (the page begins at 178). */
    top:calc(56px + env(safe-area-inset-top));right:8px;width:44px;height:44px;padding:0;
    border:1px solid rgba(23,21,18,.55);border-radius:2px;background:#f3ebd8;color:#171512;
    font:800 22px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
    box-shadow:0 2px 8px rgba(0,0,0,.5);cursor:pointer;-webkit-tap-highlight-color:transparent}
  .gl-atlas.on .close{display:flex}
  .gl-atlas .hint{position:absolute;left:0;right:0;bottom:6px;text-align:center;
    color:rgba(243,235,216,.6);font:600 10.5px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
    letter-spacing:.04em;pointer-events:none;opacity:0;transition:opacity .2s}
  .gl-atlas .hint.on{opacity:1}
  `;
  document.head.appendChild(style);

  let wrap = null, cv = null, loupe = null, scrim = null, view = null;
  const seen = id => (save && save.state && save.state.seen && save.state.seen[id]) || 0;
  const at = id => {
    const rec = save && save.state && save.state.collectedAs && save.state.collectedAs[id];
    if (rec && rec.at) return rec.at;
    const st = save && save.state && save.state.stamps && save.state.stamps[id];
    return (st && st.at) || 0;
  };

  /* the streets as the page needs them: name, places, and the day the ink dried */
  function rows() {
    return streets.map(s => {
      const mine = doors.filter(d => d.streetId === s.id || d.street === s.name);
      /* A STREET COUNTS ITS STAMP CARDS, NOT EVERY CARD ON IT. RK Patkar Marg carries Bora Bora (a
         stamp card) and GOH JIA TING (a lane find), so counting both let the street be stamped by
         collecting GOH alone. THE GUARD MATTERS: four of the five non-stamp cards are the ONLY card
         on their street - 23rd Road, 33rd Road, Gurunanak Marg and Vaidya Marg - and applied
         literally this rule would leave three album streets reading 0 of 0 and permanently
         unwinnable. A street with no stamp card counts every card it has. */
      const stampCards = mine.filter(d => d.stampStreet && d.stampStreet === s.id);
      const counted = stampCards.length ? stampCards : mine;
      const got = counted.filter(d => seen(d.id) > 0);
      const dates = got.map(d => at(d.id)).filter(Boolean);
      const total = counted.length || s.places || 0;
      /* THE MODEL'S RULE, NOT A SECOND ONE. This compared lengths - a street was finished
         only when every door on it had been seen - while the model calls a street complete at
         ceil(0.6 x cards). So the page could show a street unfinished that the model had
         already stamped, which is the same disagreement as the album count, one level down.
         The threshold arrives from the model's own street rows; a street without one keeps
         the old length test so nothing that used to finish stops finishing. */
      const need = s.threshold > 0 ? s.threshold : counted.length;
      const finished = mine.length && got.length >= need
        ? Math.max(...dates, 0) : 0;
      /* `locked` is carried, not dropped: the cover stamps NOT YET off this flag, and
         without it a street this build has no doors on renders as a blank row. */
      return { id: s.id, name: s.name, total, done: got.length, hasDoors: mine.length > 0,
               locked: !!s.locked, walkIn: !!s.walkIn,
               finishedOn: finished ? longDay(finished) : null, finishedMs: finished };
    /* A STREET WITH NOTHING ON IT IS NOT A ROW. General Arun Kumar Vaidya Marg carries
       BDR-075, which this build cannot place, so the row read "no cards yet" on a street the
       page is not actually promising - an empty unlocked row looks like a street he has not
       found yet. Dropped here rather than in the data, because the collection file is a
       verbatim copy and hand-editing it is undone by the next regeneration. */
    /* LOCKED IS A PROMISE, NOT AN EMPTY ROW. A street whose places were typed by hand and then
       removed has total 0, and dropping it would take the promise away instead of the lie; the
       row stays and atlas.js prints NOT YET over "no cards yet" off this flag. */
    }).filter(r => r.total > 0 || r.hasDoors || r.locked);
  }

  function build() {
    wrap = document.createElement('div');
    wrap.className = 'gl-atlas';
    cv = document.createElement('canvas');
    cv.className = 'page';
    wrap.appendChild(cv);
    scrim = document.createElement('div');
    scrim.className = 'scrim';
    wrap.appendChild(scrim);
    loupe = document.createElement('canvas');
    loupe.className = 'loupe';
    wrap.appendChild(loupe);
    const hint = document.createElement('div');
    hint.className = 'hint';
    wrap.appendChild(hint);
    /* the close control, built with the overlay so it cannot be forgotten by a caller that
       only remembers openCover(): it closes the album, and it stops the tap from reaching the
       backdrop's own handler so one tap does one thing */
    const shut = document.createElement('button');
    shut.type = 'button';
    shut.className = 'close';
    shut.setAttribute('aria-label', 'close the album');
    shut.title = 'close';
    shut.textContent = '\u00d7';
    shut.addEventListener('click', (e) => { e.stopPropagation(); hideLoupe(); close(); });
    wrap.appendChild(shut);
    /* a tap on the backdrop closes; with a slip up, the first tap only puts it down */
    wrap.addEventListener('click', (e) => {
      if (e.target !== wrap) return;
      if (loupe.classList.contains('on')) { hideLoupe(); return; }
      close();
    });
    cv.addEventListener('click', onTap);
    loupe.addEventListener('click', hideLoupe);
    scrim.addEventListener('click', hideLoupe);
    root.appendChild(wrap);
    return wrap;
  }

  function hint(text) {
    const el = wrap.querySelector('.hint');
    el.textContent = text || '';
    el.classList.toggle('on', !!text);
  }

  function paintCover() {
    view = 'cover';
    hideLoupe();
    renderAtlasCover(cv, { streets: rows(), url });
    hint('');
  }

  function paintStreet(id) {
    const r = rows().find(s => s.id === id) || rows()[0];
    const mine = doors.filter(d => d.streetId === r.id || d.street === r.name);
    /* R1: every armed door on the street goes to the page with whether he holds it. The
       page decides what a card he does not hold looks like; it is never handed a list that
       has already been filtered by the save. */
    const list = mine.map(d => ({
      id: d.id, name: d.name, dish: d.dish, street: d.street,
      x: d.stand[0], z: d.stand[1],
      got: seen(d.id) > 0, on: seen(d.id) > 0 ? shortDay(at(d.id)) : ''
    }));
    view = 'street';
    hideLoupe();
    renderStreetPage(cv, { street: r.name, doors: list, finishedOn: r.finishedOn || '', note: notes[r.id] || '', url });
    hint('');
  }

  /* one slip, large and centred, dismissed by a tap anywhere */
  function showLoupe(slip) {
    const w = 760, h = Math.round(760 * slip.h / slip.w);
    loupe.width = w; loupe.height = h;
    const c = loupe.getContext('2d');
    c.clearRect(0, 0, w, h);
    drawSlip(c, slip.card, { x: 0, y: 0, w, h, i: slip.i });
    loupe.classList.add('on');
    scrim.classList.add('on');
  }
  function hideLoupe() {
    if (loupe) loupe.classList.remove('on');
    if (scrim) scrim.classList.remove('on');
  }

  function onTap(e) {
    const rect = cv.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width * cv.width;
    const y = (e.clientY - rect.top) / rect.height * cv.height;
    if (view === 'cover') {
      const hit = (cv.__layout.rows || []).find(r => y >= r.y && y <= r.y + r.h);
      /* a blank street is paper waiting, not a door: tapping it does nothing rather
         than opening an empty page */
      if (hit && hit.hasDoors) paintStreet(hit.id);
    } else {
      const slip = (cv.__layout.slips || []).find(s => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h);
      if (slip) showLoupe(slip);
      else paintCover();
    }
  }

  function openCover() {
    if (!wrap) build();
    paintCover();
    wrap.classList.add('on');
    return true;
  }
  function openStreet(id) {
    if (!wrap) build();
    paintStreet(id);
    wrap.classList.add('on');
    return true;
  }
  function close() { if (wrap) wrap.classList.remove('on'); }

  /* THE ENTRY. A small sheet of the page's own paper with the corner turned, sitting
     in the top-right row beside sound and reset. It is not a third round button: it is
     a page corner, so the row reads as two things about the driving and one about the
     run. Returns the element, or null when there is no such row to sit in. */
  function mountTab(host) {
    if (!host) return null;
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = 'atlasTab';
    tab.title = 'the album';
    tab.setAttribute('aria-label', 'the album');
    tab.style.cssText = [
      'pointer-events:auto', 'position:relative', 'width:24px', 'height:28px', 'padding:0',
      'border:1px solid rgba(23,21,18,.55)', 'border-radius:1px 1px 2px 2px',
      'background:#f3ebd8', 'cursor:pointer', 'box-shadow:0 1px 2px rgba(0,0,0,.45)',
      'overflow:hidden'
    ].join(';');
    /* the fold: a triangle of the dark chrome showing through the corner that is turned */
    const fold = document.createElement('i');
    fold.style.cssText = [
      'position:absolute', 'right:-1px', 'top:-1px', 'width:9px', 'height:9px',
      'background:rgba(16,18,21,.55)', 'border-left:1px solid rgba(23,21,18,.45)',
      'border-bottom:1px solid rgba(23,21,18,.45)',
      'clip-path:polygon(0 0, 100% 100%, 0 100%)'
    ].join(';');
    tab.appendChild(fold);
    /* two ruled lines, so it reads as a page and not as a blank chip */
    const ink = document.createElement('i');
    ink.style.cssText = [
      'position:absolute', 'left:4px', 'right:5px', 'bottom:9px', 'height:1px',
      'background:rgba(23,21,18,.35)', 'box-shadow:0 -5px 0 rgba(23,21,18,.28)'
    ].join(';');
    tab.appendChild(ink);
    tab.addEventListener('click', () => openCover());
    host.appendChild(tab);
    return tab;
  }

  return {
    openCover, openStreet, close, mountTab,
    get visible() { return !!(wrap && wrap.classList.contains('on')); },
    get view() { return view; },
    get rows() { return rows(); },
    el: () => wrap
  };
}
