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

/* ==========================================================================
   THE ENDING. When every card is in the album, the cover stops being a list and
   becomes a record: the counter that had something left to count becomes a strip
   that has nothing left to count, the header carries the tile it belongs to, and
   the page offers one thing - the next square - which is not built.
   ========================================================================== */
const END = {
  tile: 'TILE ZERO \u00b7 BANDRA',
  line: "Bandra's eaten. The next square isn't mapped yet.",
  button: 'NEXT SQUARE - NOT MAPPED YET'
};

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
      /* THE ID ARM WAS DEAD. Zero of the 22 doors carry a streetId, so `d.streetId === s.id`
         never matched and every attribution rested on the name string. A comparison that looks
         safer than it is, is worse than none: it hides that the join is by name. */
      const mine = doors.filter(d => d.street === s.name);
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
      /* THE ROW'S CARD COUNT IS EVERY ARMED DOOR ON THE STREET; THE STAMP GATE IS NOT. These were
         one label over two denominators. RK Patkar Marg carries two armed, collectable doors - Bora
         Bora, a stamp card, and GOH JIA TING, a lane find - so the row printed "0 of 1 card" while
         the second card had no row anywhere: the last card to find was invisible in the album that
         asks him to find the rest, and full() still required it, so a player could see every street
         complete and get no ending. `total` and `done` now count every armed door on the street;
         `need` and `finished` below still read the STAMP cards, so one stamp is still one stamp and
         stamp_street: null keeps meaning what it meant. */
      const all = mine.filter(d => seen(d.id) > 0);
      const total = mine.length || s.places || 0;
      /* THE DATE BESIDE A STAMP IS THE STAMP'S DATE, NOT THE STREET'S LAST COLLECTION. The row used
         to print the last collection on the street, so on RK Patkar Marg - threshold 1 - the street
         was completed when Bora Bora landed, and a later GOH JIA TING (a lane find that stamps
         nothing) moved the printed date to a day the street was already complete. Each fact has one
         owner: the DOOR owns which street a card belongs to, and the THRESHOLD owns when a street
         was completed. So the date comes from the stamp record the completion wrote, and only a
         street with no stamp record falls back to its own cards - which is what a street with no
         stamp card has, and what the earned date is if a record is ever missing. */
      const allDates = all.map(d => at(d.id)).filter(Boolean);
      const stampRec = save && save.state && save.state.stamps && save.state.stamps[s.id];
      const earned = dates.length ? Math.max(...dates) : 0;   /* the last card that earned the stamp */
      /* THE MODEL'S RULE, NOT A SECOND ONE. This compared lengths - a street was finished
         only when every door on it had been seen - while the model calls a street complete at
         ceil(0.6 x cards). So the page could show a street unfinished that the model had
         already stamped, which is the same disagreement as the album count, one level down.
         The threshold arrives from the model's own street rows; a street without one keeps
         the old length test so nothing that used to finish stops finishing. */
      const need = s.threshold > 0 ? s.threshold : counted.length;
      const complete = !!(mine.length && got.length >= need);
      const finished = complete
        ? ((stampRec && stampRec.at) ? stampRec.at : (earned || Math.max(...(allDates.length ? allDates : dates), 0)))
        : 0;
      /* `locked` is carried, not dropped: the cover stamps NOT YET off this flag, and
         without it a street this build has no doors on renders as a blank row. */
      /* THE ROW NAMES THE STREET A PLAYER CAN FIND. "Padmashree Mohammed Rafi Marg (16th Road)" is
         the longest string on the page and the least useful one; the half a player uses is the
         short half, whichever side of the brackets it is on - 16th Road there, 23rd Road here,
         where the brackets carry the formal alias instead. Both halves are in the name already, so
         this is a rule and not a table. */
      const nm = /^(.+?)\s*\((.+)\)\s*$/.exec(s.name || '');
      const rowName = nm ? (nm[2].trim().length < nm[1].trim().length ? nm[2].trim() : nm[1].trim()) : s.name;
      /* LOCKED COMES FROM THE ARMED COUNT, NOT FROM A FIELD. A street with no armed door but
         places in the dataset is a promise, and it reads NOT YET; deriving it here means the
         cover cannot lose a street whose declared and armed counts disagree, which is how
         Vaidya Marg disappeared. */
      const locked = !mine.length;   /* no armed door on this street: a promise, not an empty row */
      return { id: s.id, name: rowName, fullName: s.name, total, done: all.length,
               need, stamp: !!stampCards.length, hasDoors: mine.length > 0,
               locked, walkIn: !!s.walkIn,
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

  /* THE ALBUM IS FULL WHEN EVERY ARMED DOOR IS IN IT. Nothing else qualifies: a street
     stamped early, a run finished, a number reached - none of them is the album. */
  function full() {
    return doors.length > 0 && doors.every(d => seen(d.id) > 0);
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

  /* THE ENDING PAGE. Drawn here rather than in atlas.js because it is not paper any
     street page is made of: same stock, same ink, different document. Nothing on it
     is a percentage and nothing on it counts down. */
  function renderEnding(canvas, d, opts) {
    const W = 1080, H = 1350, M = 96;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const PAPER = '#f3ebd8', INK = '#171512', FADED = '#8a7f6c', RULE = 'rgba(23,21,18,0.22)';
    const FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
    const cap = (txt, x, y, size, colour, track, weight) => {
      ctx.save();
      ctx.font = (weight || 600) + ' ' + size + 'px ' + FONT;
      ctx.fillStyle = colour;
      if ('letterSpacing' in ctx) ctx.letterSpacing = track + 'px';
      ctx.fillText(txt, x, y);
      ctx.restore();
    };
    const paint = t => {
      ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
      let seed = 1234567;
      const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
      for (let i = 0; i < 5200; i++) {
        const x = rnd() * W, y = rnd() * H, a = rnd() * 0.05;
        ctx.fillStyle = 'rgba(90,70,40,' + a.toFixed(3) + ')';
        ctx.fillRect(x, y, 1.2, 1.2);
      }
      const n = v => Math.round(v * t);
      cap('THE ALBUM', M, 112, 20, FADED, 6, 700);
      cap('BANDRA', M, 226, 96, INK, 6, 800);
      /* TILE ZERO WENT. It was the map's own name for the square, printed on the glass
         above a row that already says BANDRA. The tiling idea survives on the button. */
      ctx.fillStyle = RULE; ctx.fillRect(M, 306, W - M * 2, 1);
      /* THE HEADER WENT. It said 22 CARDS, 7 STAMPS and the rupees, and the three rows
         below it say the same three things with labels - six numbers for three facts. */
      /* ONE LABEL, ONE NUMBER, AND IT IS THE ONE THE ALBUM OWNS. The shift card's BEST FARE is
         this shift's best and the album's is the all-time record; on a first shift they agree,
         which is why two rows with one name looked fine. On any later shift with a lower best
         the card says one number and the album says another under the same words, and a player
         reads a contradiction. The card keeps BEST FARE - SHIFT DONE scopes it - and the album
         row names what it is. */
      /* THE TWO RECORD ROWS STAY. I removed them on the reading that nothing writes state.bestFare
         or state.bestShift; game/shift.js:165 and :170 write both into window.__cards.save, the
         same save this page reads, on every shift that sets a record. The dash means "no shift
         scored yet", not "nothing measures this". */
      /* A SCREEN DOES NOT PRINT A VALUE IT DOES NOT HAVE. The two record rows drew a permanent dash
         until a shift set them, and a dash beside "CARDS 22 of 22" reads as a missing value rather
         than an unplayed shift. They are written by game/shift.js:165 and :170 into this same save,
         so the rows appear the moment there is a record and not before. Hiding needs no words, which
         is why it is the fix here and a sentence like "no shift scored yet" is not. */
      const rows = [
        ['CARDS', n(d.cards) + ' of ' + d.cardsTotal],
        ['STAMPS', n(d.stamps) + ' of ' + d.stampsTotal],
        ['FARES', '\u20b9' + n(d.fares) + ' earned']
      ];
      if (d.bestFare != null) rows.push(['BEST FARE EVER', '\u20b9' + n(d.bestFare)]);
      /* A BARE SCORE IS A SCORE. 700 / 1000 was a fraction against a thousand the page never
         explains; the number alone is a record, and the card it came from already shows the scale. */
      if (d.bestShift != null) rows.push(['BEST SHIFT', n(d.bestShift)]);
      /* THE ROWS MOVE UP BY THE LINE THAT WENT. 410 keeps the 104 px the first row sat below
         the header, measured from the rule instead, so removing the header leaves no hole. */
      let y = 410;
      for (let i = 0; i < rows.length; i++) {
        cap(rows[i][0], M, y, 26, FADED, 4, 600);
        ctx.save();
        ctx.font = '800 40px ' + FONT;
        /* THE FADED INK BELONGS TO THE DASH, NOT TO THE RECORD. This tested `d.best`, a field
           renderEnding is never given - the quantity is d.bestFare - so the test was true on
           every paint and a real rupee record drew in the grey meant for an empty album. Same
           class as the label above: one quantity, and the name the row reads is the name the
           caller passes. */
        /* every row that exists has a value: the dash is gone with the rows it belonged to */
        ctx.fillStyle = INK;
        ctx.textAlign = 'right';
        ctx.fillText(rows[i][1], W - M, y);
        ctx.restore();
        ctx.fillStyle = RULE; ctx.fillRect(M, y + 26, W - M * 2, 1);
        y += 92;
      }
      /* THE CAPTION MOVED, IT DID NOT GO. It used to be drawn at y-52, which was under the last
         row when there were four; with BEST SHIFT added it landed on top of that row's label.
         It belongs under BEST FARE, so it is drawn from that row's own y. */
      /* THE CAPTION WENT WITH THE QUANTITY IT DESCRIBED. It said "no fare time is recorded yet"
         under a row labelled BEST FARE, which was reading milliseconds. The row now reads rupees
         from the same field the card writes, so there is nothing to caption. */
      ctx.save();
      ctx.font = '600 32px ' + FONT;
      ctx.fillStyle = INK;
      ctx.fillText(END.line, M, 930);
      ctx.restore();
      /* THE BUTTON IS DISABLED AND SAYS SO. A control that names a district and reloads
         the one he is standing in is worse than a control that says nothing is there. */
      const bx = M, by = 992, bw = W - M * 2, bh = 112;
      ctx.save();
      /* NO BOX. A control that cannot be pressed, drawn in the shape of the controls that can,
         is a lie told in layout rather than in words. The words stay; the chrome goes. */
      ctx.font = '700 30px ' + FONT;
      ctx.fillStyle = FADED;
      ctx.textAlign = 'center';
      if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
      ctx.fillText(END.button, bx + bw / 2, by + bh / 2 + 11);
      ctx.restore();
      ctx.fillStyle = RULE; ctx.fillRect(M, 1240, W - M * 2, 1);
      /* THE FOOTER IS AN ADDRESS, NOT A DEBUG STRING. It printed 127.0.0.1:8094 on the page
         that closes the album, which reads as part of the design. A local host prints nothing. */
      const footUrl = (function (u) {
        const t = String(u || '');
        return /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/i.test(t) ? '' : t;
      })(d.url);
      if (footUrl) cap(footUrl, M, 1276, 18, FADED, 2, 500);
      /* NOTHING PRINTS "NOT YET BUILT" UNDER THE BUTTON ANY MORE. The button directly above it
         already says NEXT SQUARE - NOT MAPPED YET, so the line repeated it in the smallest type
         on the page, at the end of the ending, where a player reads it as either a promise or a
         threat. One statement of what is not built, in the place that offers it. */
    };
    if (opts && opts.still) { paint(1); return; }
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const step = () => {
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      const t = Math.min(1, (now - t0) / 700);
      paint(t);
      if (t < 1) requestAnimationFrame(step);
    };
    step();
  }

  function paintCover() {
    view = 'cover';
    hideLoupe();
    /* WHEN THERE IS NOTHING LEFT TO FIND, THE COVER BECOMES THE RECORD. The counter it
       used to be said how much was left; with nothing left it says what was done, and
       the page stops asking him to go and find the rest. */
    /* NOTHING COLLECTED IS NOT AN ENDING. The closing line is true of a finished street and
       false of an untouched one, so it needs both: every door seen AND at least one card in
       the album. A page that congratulates a player for a street he has not touched is the
       worst sentence in the product, and it is the last one he reads. */
    if (full() && doors.some(d => seen(d.id) > 0)) {
      const mine = rows();
      /* A STAMP IS A STREET THE MODEL COUNTS, NOT EVERY STREET WITH A DOOR. Four of the
         armed streets carry one card and no stamp; counting them would print a
         denominator of eight against the five the album actually asks for. */
      const stampIds = streets.filter(s => (s.threshold || 0) > 0).map(s => s.id);
      const stampRows = mine.filter(r => stampIds.indexOf(r.id) >= 0);
      const done = stampRows.filter(r => r.finishedOn).length;
      const cards = doors.filter(d => seen(d.id) > 0).length;
      const fares = (save && save.state && save.state.fares) || 0;
      /* THE ROW IS NAMED FOR WHAT IT WOULD HOLD, AND NOTHING WRITES IT YET. state.bestFareMs is the
         field a best-time writer will fill at the hand-over; the writer is not in this build because
         it never ran, so this prints the em dash - which is honest, where a zero would be a claim
         that he has a best time of nothing. Formatted m:ss from the stored milliseconds when it does
         exist, the same number the slip prints. */
      /* THE ROW IS RUPEES, WRITTEN BY THE SHIFT CARD'S OWN SCORE FUNCTION. bestFareMs stays
         unread: nothing in the build writes a fare time, and a second quantity under the same
         label is how the dash appeared on a page that said 21 cards and Rs 55. */
      const bestFare = (save && save.state && Number(save.state.bestFare)) || 0;
      /* THE LIFETIME LINE IS THE ALBUM'S OWN, NOT THE DAILY'S. Cards held, streets stamped and
         the best shift he has ever scored - a number that only goes up, so the daily stays
         comparable and the album stays progress. It is read from the collection save because
         that is where it is written, by the same score function the card prints. */
      const bestShift = (save && save.state && Number(save.state.bestShift)) || 0;
      renderEnding(cv, {
        cards, cardsTotal: doors.length,
        stamps: done, stampsTotal: stampRows.length,
        fares,
        bestFare: bestFare > 0 ? bestFare : null,
        bestShift: bestShift > 0 ? bestShift : null,
        url
      });
      cv.__layout = { rows: [] };
      hint('');
      return;
    }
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
    /* A NOTE MAY BE A STRING OR A FUNCTION OF THE ROW. A function is asked here, at the draw, so
       a phrase that depends on how much of the street is collected is read from the same row the
       header and the slips read, at the same moment, and cannot disagree with them. */
    const noteSrc = notes[r.id];
    const note = (typeof noteSrc === 'function' ? noteSrc(r) : noteSrc) || '';
    renderStreetPage(cv, { street: r.name, doors: list, finishedOn: r.finishedOn || '', note, url });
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
