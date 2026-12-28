/* game/confirm.js - the confirmation card, in the page (153).

   WHY THIS EXISTS. window.confirm is a native dialog and the OS owns it: on a phone a
   notification, a call, an orientation change or the browser's own focus rules can close it
   before the player answers. A playtester saw exactly that on the reset - "Reset the run and the
   album? 4 collected cards will be cleared" appeared and dismissed itself, so nothing was reset
   and the only record was a dialog he never answered. A confirmation that closes itself is worse
   than no confirmation, because it looks like one.

   SO THE QUESTION IS DRAWN WHERE THE GAME ALREADY DRAWS: cream stock, dark edge, two buttons in
   the payoff card's treatment. One component, two callers (the reset button and TODAY'S FIVE),
   because they are the same question - are you sure you want to lose what you have - and two
   hand-built dialogs would drift apart inside a week.

   The promise resolves false on cancel, on a tap outside the card, and on a second ask replacing
   an unanswered one, so a caller can never be left waiting. */
export function createConfirm(root) {
  const doc = root || document.body;
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;inset:0;z-index:60;display:none;align-items:center;' +
    'justify-content:center;background:rgba(12,10,8,.55);padding:18px;box-sizing:border-box';
  const card = document.createElement('div');
  card.style.cssText = 'max-width:330px;width:100%;background:#f3ebd8;color:#171512;' +
    'border:2px solid #171512;border-radius:3px;box-shadow:0 14px 40px rgba(0,0,0,.5);' +
    'padding:15px 15px 12px;box-sizing:border-box;font:600 15px/1.35 system-ui,-apple-system,sans-serif';
  const title = document.createElement('div');
  title.style.cssText = 'font:800 11px/1 system-ui,sans-serif;letter-spacing:.13em;' +
    'text-transform:uppercase;opacity:.6;margin-bottom:9px';
  const body = document.createElement('div');
  body.style.cssText = 'font:600 15px/1.35 system-ui,-apple-system,sans-serif';
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:10px;margin-top:15px';
  const no = document.createElement('button');
  no.type = 'button';
  no.style.cssText = 'flex:1;border:2px solid #171512;background:transparent;color:#171512;' +
    'border-radius:2px;padding:13px 8px;font:800 12px/1 system-ui,sans-serif;letter-spacing:.08em;cursor:pointer';
  const yes = document.createElement('button');
  yes.type = 'button';
  yes.style.cssText = 'flex:1;border:2px solid #171512;background:#171512;color:#f3ebd8;' +
    'border-radius:2px;padding:13px 8px;font:800 12px/1 system-ui,sans-serif;letter-spacing:.08em;cursor:pointer';
  row.appendChild(no); row.appendChild(yes);
  card.appendChild(title); card.appendChild(body); card.appendChild(row);
  wrap.appendChild(card); doc.appendChild(wrap);

  let done = null;
  function close(v) { wrap.style.display = 'none'; holdDrive(false); const d = done; done = null; if (d) d(v); }
  no.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); close(false); });
  yes.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); close(true); });
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(false); });
  wrap.addEventListener('pointerdown', (e) => e.stopPropagation());

  /* THE SCRIM TAKES THE TOUCH STICK BUT NOT THE KEYBOARD (155). A dispatched ArrowUp moved the car
     with the card up, so "cannot drive while the card is up" was false for anyone on a keyboard.
     THE FIX IS NOT HERE. Setting world.input.drive = false from this module did not hold - the game
     writes that flag itself and the car kept rolling - so the gate lives at the vehicle step in
     world-r1.mjs, where it cannot be overwritten. This block is left as a courtesy for the on-foot
     case and is not what makes the card stop the car. */
  let driveBefore = null;
  function holdDrive(off) {
    try {
      const w = window.__world;
      if (!w || !w.input) return;
      if (off) { if (driveBefore === null) driveBefore = w.input.drive; w.input.drive = false; }
      else if (driveBefore !== null) { w.input.drive = driveBefore; driveBefore = null; }
    } catch (e) { /* a missing world must never wedge the card */ }
  }
  function ask(opts) {
    const o = opts || {};
    title.textContent = o.title || 'ARE YOU SURE';
    body.textContent = o.body || '';
    yes.textContent = o.ok || 'OK';
    no.textContent = o.cancel || 'CANCEL';
    if (done) { const d = done; done = null; d(false); }
    wrap.style.display = 'flex';
    holdDrive(true);
    return new Promise((res) => { done = res; });
  }
  ask.hide = () => close(false);
  ask.isOpen = () => wrap.style.display === 'flex';
  return ask;
}
