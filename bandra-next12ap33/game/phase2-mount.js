/* phase2-mount.js - ONE LINE for the page, and the three parts are wired.
 *
 *   import('./phase2-mount.js').then(m => m.mountPhase2());
 *
 * It touches nothing the page owns: it reads the handles the page already publishes
 * (BANDRA_CARDS, __bill, __job, __doors), wraps the bill's own show() so the score is
 * taken at the moment the bill appears, and mounts the album button. No save format is
 * added for cards - the build's save already records the card and the street it was
 * collected on. Only the score has a store of its own (bandra.score.v1).
 *
 * Safe to call twice: the second call returns the first instance.
 */

import { createErrands, jobSpec } from './errands.js';
import { createScore } from './score.js';
import { mountAlbum, DOORS } from './cards-by-street.js';
import * as shiftLoop from './shift-loop.js';

export function mountPhase2({ win = (typeof window !== 'undefined' ? window : null),
                              doc = (typeof document !== 'undefined' ? document : null),
                              pollMs = 250, timeoutMs = 60000 } = {}) {
  if (!win) return null;
  if (win.__phase2) return win.__phase2;

  const score = createScore();
  const errands = createErrands();
  const state = { score, errands, album: null, mounted: false, handovers: 0, last: null };
  win.__phase2 = state;

  /* the album reads the build's own save state, never a copy */
  const saveState = () => {
    try { return (win.BANDRA_CARDS && win.BANDRA_CARDS.save && win.BANDRA_CARDS.save.state) || {}; }
    catch (_) { return {}; }
  };
  if (doc && doc.body) state.album = mountAlbum({ doc, getState: saveState, getScore: () => score });

  /* the hand-over is the bill appearing: bill.show(b) is called once per fare with b.paid,
     b.shop, b.dish - the bill's own numbers, which already handle hot, cold and spilled */
  let waited = 0;
  const hook = () => {
    const bill = win.__bill;
    if (!bill || typeof bill.show !== 'function') {
      if (waited >= timeoutMs) { state.error = 'no bill after ' + timeoutMs + 'ms'; return; }
      waited += pollMs;
      setTimeout(hook, pollMs);
      return;
    }
    if (bill.__phase2Hooked) { state.mounted = true; return; }
    const prev = bill.show.bind(bill);
    bill.show = (b) => {
      prev(b);
      try {
        const street = (b && b.street) || null;
        const added = score.add(b && b.paid, { door: state.doorId || null, street });
        state.handovers += 1;
        state.last = { paid: b && b.paid, added, shop: b && b.shop, dish: b && b.dish,
                       street, shift: score.shift, rate: score.rate };
        if (state.album) state.album.paint();
        try {
          const streetEl = doc && doc.querySelector ? doc.querySelector('.street') : null;
          if (streetEl && streetEl.parentNode) {
            let row = doc.getElementById('p2score');
            if (!row) {
              row = doc.createElement('div'); row.id = 'p2score';
              row.style.cssText = 'margin-top:7px;font:800 9.5px/1 system-ui,sans-serif;letter-spacing:.08em;color:#6b6255';
              streetEl.parentNode.insertBefore(row, streetEl);
            }
            row.textContent = 'SCORE +' + added + '  \u00b7  ' + score.score;
          }
        } catch (_) {}
      } catch (e) { state.error = String(e && e.message || e); }
    };
    bill.__phase2Hooked = true;
    state.mounted = true;
    hookShift();
  };

  /* THE SHIFT BOUNDARY. shift.js already draws the moment - "SHIFT DONE", the five fares, the
     total - so the boundary is not invisible. What it does not say is the score, or that the
     next shift pays more, so the multiplier would arrive without ever being announced. One
     row is added to the card, and the multiplier is advanced at the same moment. */
  /* THE LOOP AFTER FARE FIVE. KEEP DELIVERING is shift.js's own button and its own callback,
     which buys the hot box and reopens the chain - so this does not replace that listener, it
     runs after it and re-deals the five fares from the generator. One writer per file: the
     wrap lives here, not in theirs. */
  function hookKeep(btn) {
    if (!btn || btn.__phase2Keep) return;
    btn.__phase2Keep = true;
    btn.addEventListener('click', () => {
      try {
        if (!loop) return;
        const p = playerPos();
        const served = servedDoors();
        const plan = loop.deal({ from: p, served, shiftIndex: state.shiftIndex });
        state.lastPlan = plan;
        if (typeof win.__phase2Deal === 'function') win.__phase2Deal(plan);
        state.lastDeal = { shift: plan.shift, fares: plan.fares.length, fresh: plan.fresh, drive: plan.drive_m };
      } catch (e) { state.error = String(e && e.message || e); }
    });
  }

  let loop = shiftLoop;
  function playerPos() {
    try {
      const pl = win.__foot && win.__foot.game && win.__foot.game.player;
      if (pl && isFinite(pl.x) && isFinite(pl.z)) return { x: pl.x, z: pl.z };
    } catch (e) {}
    return null;
  }
  function servedDoors() {
    try {
      const st = win.BANDRA_CARDS && win.BANDRA_CARDS.save && win.BANDRA_CARDS.save.state;
      const seen = (st && st.seen) || {};
      return Object.keys(seen).filter(k => seen[k] > 0);
    } catch (e) { return []; }
  }

  function hookShift() {
    const sh = win.__shift;
    if (!sh || typeof sh.show !== 'function' || sh.__phase2Hooked) return false;
    const prev = sh.show.bind(sh);
    if (!state.shiftIndex) state.shiftIndex = 1;
    sh.show = (s) => {
      prev(s);
      try {
        const done = score.shift;
        const total = score.score;
        score.nextShift();
        state.shiftIndex = score.shift;
        /* the card's copy, from the plan if there is one and from the ledger if not */
        const plan = state.lastPlan;
        const rows = plan
          ? shiftLoop.cardRows({ fares: plan.fares, shiftIndex: done, score: total, nextRate: score.rate })
          : { headline: shiftLoop.headlineFromStreets(shiftLoop.streetsFromLedger(s && s.fares)),
              streetsLine: shiftLoop.streetsFromLedger(s && s.fares).join(' \u00b7 '),
              score: 'SCORE ' + total, next: 'NEXT SHIFT PAYS x' + Number(score.rate).toFixed(2),
              note: 'each shift pays more than the last. the cards you are missing are out on the street.' };
        const card = doc && doc.querySelector ? doc.querySelector('.total') : null;
        const cardEl = card && card.parentNode;
        if (cardEl) {
          const hl = cardEl.children[1];
          if (hl) hl.textContent = rows.headline;
          let sub = cardEl.querySelector('.p2streets');
          if (!sub) {
            sub = doc.createElement('div');
            sub.className = 'p2streets';
            sub.style.cssText = 'font:800 10px/1.3 system-ui,sans-serif;letter-spacing:.1em;color:#6b6255;margin:0 0 4px';
            if (hl && hl.nextSibling) cardEl.insertBefore(sub, hl.nextSibling); else cardEl.appendChild(sub);
          }
          sub.textContent = rows.streetsLine || '';
          const note = cardEl.querySelector('.note');
          if (note) note.textContent = rows.note;
        }
        hookKeep(doc && doc.querySelector ? doc.querySelector('.keep') : null);
        const totalEl = doc && doc.querySelector ? doc.querySelector('.total') : null;
        if (totalEl && totalEl.parentNode) {
          const old = doc.querySelector('.p2shift');
          if (old) old.remove();
          const row = doc.createElement('div');
          row.className = 'p2shift';
          row.style.cssText = 'display:flex;justify-content:space-between;margin-top:6px;font:800 11px/1.3 system-ui,sans-serif;letter-spacing:.06em;color:#6b6255';
          row.innerHTML = '<span>SCORE ' + total + '</span><span>NEXT SHIFT PAYS x' + Number(score.rate).toFixed(2) + '</span>';
          totalEl.parentNode.insertBefore(row, totalEl.nextSibling);
        }
        state.lastShift = { done, total, nextRate: score.rate };
      } catch (e) { state.error = String(e && e.message || e); }
    };
    sh.__phase2Hooked = true;
    return true;
  }
  hook();

  /* which errand is up: the page retargets the job to the door it serves, so the errand
     follows the door the chain names rather than deciding it */
  const trackDoor = () => {
    try {
      const d = win.BANDRA_CARDS && win.BANDRA_CARDS.chain && win.BANDRA_CARDS.chain.next;
      if (d && d.id) state.doorId = d.id;
    } catch (_) {}
    setTimeout(trackDoor, 500);
  };
  if (doc) trackDoor();

  return state;
}

export { createErrands, jobSpec, createScore, mountAlbum, DOORS };
