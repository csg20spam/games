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
import { scoreShift, postableLine, postableParts, CAPS } from './score.js';

/* the same day law the daily uses: local midnight, fixed epoch */
function dayNumber() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((today - new Date(2026, 0, 1)) / 86400000) + 1;
}

const PAPER = '#f3ebd8', INK = '#171512', FADED = '#6b6255', COLD = '#8f2f24';

/* WHAT IS KEPT, SAID ONCE, AND THE LAST DAYS UNDER IT. "All time" is localStorage and nothing
 * here syncs, so the card says so rather than implying a record that outlives the browser.
 * THE ONLY GUARDED CALL IS THE READ OF THE SAVE, and it names its expression when it fails.
 * The block itself is built unguarded: a fault there is an error on the console, never a
 * silently missing line on a card. */
/* FOUR DAYS, MEASURED ON THE PHONE, NOT THE DESKTOP. The finish card is the screen a player sees
 * once a day, so a card they have to scroll to read their score is worse than fewer days.
 * At 390x844 with a cold clause present and the longest postable line the card can carry
 * ("Bandra 360: 920/1000  \u00b7 5 fares \u00b7 15 best"), 172 measured, card height against 844:
 *   5 rows 852  - 8 px past the bottom, does not fit
 *   4 rows 834  - fits, 5 px clear at the top and 5 px at the bottom
 *   3 rows 816  - fits, 14 px clear at each end
 * Clearance above the buttons is 16 px in all three. Four is the largest that fits, so four is
 * the cap. The overlay keeps overflow-y:auto as the safety net for a shorter window, not as the
 * mechanism - a scroll on this card is a fallback, not the design. */
const SHOWN_DAYS = 4;
function whatIsKept() {
  let hist = [];
  try {
    const st = window.__cards && window.__cards.save && window.__cards.save.state;
    if (st && Array.isArray(st.dayHistory)) hist = st.dayHistory.slice(-SHOWN_DAYS);
  } catch (e) {
    console.warn('[shift] dayHistory read failed: window.__cards.save.state.dayHistory -', e && e.message);
  }
  console.log('[shift] days kept', hist.length);
  const rows = hist.map(h => 'day ' + h.day + ' \u00b7 ' + h.score + ' \u00b7 ' + h.delivered + ' delivered').join('<br>');
  return '<br>each shift pays more than the last. the cards you are missing are out on the street.' +
    '<div style="margin-top:9px">' +
    '<span style="color:' + FADED + '">earned all time is this browser\u2019s total \u2014 clearing site data resets it.</span>' +
    (rows ? '<div style="margin-top:7px;border-top:1px dashed rgba(23,21,18,.35);padding-top:7px">' + rows + '</div>' : '') +
    '</div>';
}


export function createShift(root, { onKeep = null, onFree = null } = {}) {
  let wrap = null, els = null;

  function build() {
    wrap = document.createElement('div');
    /* A CARD TALLER THAN THE VIEWPORT SCROLLS, IT IS NOT CLIPPED. Centred flex with no overflow
       cut 34 px off the top and 34 px off the bottom of the seven-row card at 1400x800, so the
       SHIFT DONE line and the bottom of the buttons were outside the window. overflow-y:auto with
       margin:auto on the card keeps it centred when it fits and scrollable when it does not. */
    wrap.style.cssText = 'position:fixed;inset:0;z-index:9;display:none;align-items:center;' +
      'justify-content:center;overflow-y:auto;background:rgba(8,10,9,.78);backdrop-filter:blur(3px);pointer-events:auto';
    const card = document.createElement('div');
    card.style.cssText = 'background:' + PAPER + ';color:' + INK + ';width:min(90vw,420px);' +
      'margin:auto;padding:18px 20px 16px;border-radius:2px;box-shadow:0 22px 50px rgba(0,0,0,.6);' +
      'font:600 12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace';
    card.innerHTML =
      '<div style="font:800 11px/1 system-ui,sans-serif;letter-spacing:.16em;color:' + FADED + '">SHIFT DONE</div>' +
      /* THE HEADLINE IS NAMED, NOT POSITIONAL. phase2 paints this line from the ledger; it used
         to find it as children[1], so inserting one node above it would have landed phase2's
         headline on the fares list. One class, one owner, no writes by index. The text here is
         the fallback for a boot where phase2 has not painted. */
      '<div class="headline" style="font:800 20px/1.15 system-ui,sans-serif;margin:8px 0 2px">Linking Road, five of five</div>' +
      '<div class="fares" style="margin-top:12px"></div>' +
      '<div style="border-top:1px dashed rgba(23,21,18,.35);margin:10px 0 8px"></div>' +
      '<div class="total" style="display:flex;justify-content:space-between;font:800 15px/1 system-ui,sans-serif"></div>' +
      /* THE SCORE, FROM THE ONE FUNCTION. Five parts, each printing what it earned AND what it
         could have earned, because a ceiling the player cannot see is a ceiling he will read as
         a bug - the BEST FARE row says "13 of 15", not "13". */
      '<div class="score" style="border-top:1px dashed rgba(23,21,18,.35);margin:12px 0 8px;padding-top:10px"></div>' +
      '<div class="note" style="margin-top:14px;line-height:1.45"></div>' +
      '<div style="display:flex;gap:10px;margin-top:16px">' +
      '<button type="button" class="keep" style="flex:1;border:0;border-radius:2px;padding:11px 14px;' +
      'background:#171512;color:#f3ebd8;font:800 12px system-ui,sans-serif;letter-spacing:.06em">KEEP DELIVERING</button>' +
      '<button type="button" class="free" style="flex:1;border:1px solid rgba(23,21,18,.4);border-radius:2px;' +
      'padding:11px 14px;background:transparent;color:#171512;font:800 12px system-ui,sans-serif;letter-spacing:.06em">FREE ROAM</button>' +
      '</div>';
    wrap.appendChild(card);
    root.appendChild(wrap);
    els = { fares: card.querySelector('.fares'), total: card.querySelector('.total'), note: card.querySelector('.note'),
            score: card.querySelector('.score') };
    card.querySelector('.keep').addEventListener('click', () => { hide(); if (onKeep) onKeep(); });
    card.querySelector('.free').addEventListener('click', () => { hide(); if (onFree) onFree(); });
    return wrap;
  }

  const row = (k, v, cold) => '<div style="display:flex;justify-content:space-between;gap:12px' +
    (cold ? ';color:' + COLD + ';font-weight:800' : '') + '"><span>' + k + '</span><span>' + v + '</span></div>';

  /* THE BAR IS DRAWN, NOT TYPED. Four blocks per part as CSS, so it is a bar on every screen
     without asking any font for a glyph; the copied string keeps its emoji squares. */
  function pasteHtml(day, result) {
    /* BREAK AT THE MIDDOTS, NEVER INSIDE A PHRASE. At 390 px the paste line used to break after
       "15" and strand "best" on a line of its own, hard against the row below it - the one line
       on the card a player copies, looking like a mistake. Each middot-separated phrase and the
       bar are nowrap, so the only break opportunities are between them, and the same string is
       still what gets copied (pasteLine is built from postableParts, not from this HTML). */
    const bars = seg => '<span style="white-space:nowrap;display:inline-flex;gap:2px;vertical-align:middle;margin:0 1px">' +
      Array.from({ length: 4 }, (_, i) => '<i style="display:inline-block;width:7px;height:7px;border-radius:1px;background:' +
        (i < seg.bar ? '#2f6b3a' : 'rgba(23,21,18,.18)') + '"></i>').join('') + '</span>';
    return postableParts(day, result).map((seg, i) => {
      if (seg.text === undefined) return bars(seg);
      const pieces = seg.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').split('\u00b7').map(x => x.trim()).filter(Boolean);
      /* A SPACE THE SEGMENT ENDS WITH IS PART OF IT, AND SO IS ONE IT BEGINS WITH. Trimming the
         pieces put the score hard against the bar - "920/1000" and the green blocks touching - so
         the trailing space was restored. The leading one was not, and postableParts writes the
         count as " \u00b7 5 fares": the split trims that space away, and the bar ended up hard
         against "5 fares". The previous attempt tested the PREVIOUS segment for an '<i ' tag,
         which bars() never emits - it emits a span - so it was never true and the space was
         never restored. This reads the segment's own leading whitespace, which is what the
         comment always described, and the copied string is untouched because it is built from
         postableParts and not from this HTML. */
      /* THE SEPARATOR LEADS THE PHRASE IT SEPARATES. Joining the pieces with a middot put the
         middot in a text node of its own, so a wrap could leave it stranded at the end of the
         line - "5 fares \u00b7" then "best 14" - and a trailing middot reads as a typo. It now
         starts the following phrase's span, so a break falls before it and the line reads
         "5 fares" then "\u00b7 best 14", which reads as a continuation because that is what it is.
         The copied string is unchanged: it comes from postableParts, not from this HTML. */
      return (i > 0 && /^\s/.test(seg.text) ? ' ' : '')
        + pieces.map((piece, j) => '<span style="white-space:nowrap">' + (j > 0 ? '\u00b7 ' : '') + piece + '</span>').join(' ')
        + (/\s$/.test(seg.text) ? ' ' : '');
    }).join('');
  }

  function show(s) {
    if (!wrap) build();
    const fares = s.fares || [];
    /* a lost fare is a line on the bill and nothing on the total */
    /* THE TOTAL AND THE COLD COUNT COME FROM THE SCORE'S OWN COUNTS. They were computed here a
       second time from `fares`, and they agreed with score.js only because a lost entry is pushed
       with paid:0 and cold:false - two derivations of one number, agreeing by accident. */
    const _sc = scoreShift(fares);
    const total = _sc.counts.rupees;
    const coldCount = _sc.counts.colds;
    /* ONE LIST, ONE KIND OF LINE. The rows used to read "lost - filter coffee" beside "Bora Bora",
       so the player had to work out what kind of thing each line was - a dish on one, a shop on
       the next. Every row names the SHOP first and the dish beside it, and a lost row adds its
       reason where a delivered row adds what it paid. The metres on a spill are whole metres: a
       spill at 2.7 m is a spill at 3. */
    const label = f => (f.shop || '') + (f.dish ? ' - ' + f.dish : '');
    els.fares.innerHTML = fares.map(f => f.lost
      /* A LATE FARE IS NOT A SPILLED ONE. Every lost row said "spilled", including a fare lost to
         the clock, which has no spill and no distance - the kind is on the entry. */
      ? row(label(f), (f.kind === 'late' ? 'time up' : (f.spillAt ? 'spilled at ' + Math.round(f.spillAt) + ' m' : 'spilled')), true)
      /* A RED NUMBER WITH NO WORD BESIDE IT IS A MYSTERY. The reason a fare paid less goes on
         the row itself, not only in the small print at the bottom of the card. */
      : row(label(f), '+' + f.paid + (f.cold ? ' \u00b7 cold' : ''), f.cold)).join('');
    els.total.innerHTML = '<span>TOTAL</span><span>+' + total + '</span>';
    /* ONE DERIVATION: the card, the daily record and the postable line all call scoreShift(). */
    try {
      const sc = _sc;
      /* A CAP IS A FULL-MARKS THRESHOLD, NOT A CEILING. Once the count passes it, printing it
         beside the count reads as a contradiction - "RUPEES 100 of 64", "BEST FARE 20 of 15" -
         so past the cap the number stands alone. Below it, the cap stays visible: "13 of 15" is
         the fact that tells a player the deal he was given has a 15 rupee ceiling. */
      const capRow = (label, got, cap, pts, unit) => row(label + ' \u00b7 ' + got +
        ((cap === '' || (typeof got === 'number' && got >= cap)) ? '' : ' of ' + cap) + (unit || ''), String(pts));
      els.score.innerHTML =
        '<div style="font:800 11px/1 system-ui,sans-serif;letter-spacing:.16em;color:' + FADED + ';margin-bottom:6px">SCORE</div>' +
        /* THE CAPS ARE IMPORTED, NOT TYPED AGAIN. Every one of the five was a literal here and a
           second literal in score.js, which is the two-numbers-one-name class that has cost this
           build before. One source, read by the row that prints it. */
        capRow('RUPEES', sc.counts.rupees, CAPS.rupees, sc.parts.rupees) +
        capRow('FARES DELIVERED', sc.counts.paid, CAPS.fares, sc.parts.fares) +
        capRow('BEST FARE', sc.counts.best, CAPS.bestFare, sc.parts.bestFare) +
        capRow('CLEAN HANDS', sc.counts.clean, CAPS.clean, sc.parts.clean) +
        /* ONE MEANING, SPELLED OUT. "12 of 23 s" read as either twelve seconds used or twelve
           seconds to spare; the row now says which, and keeps the budget visible beside it. */
        /* THE SAME RULE AS THE OTHER ROWS, and this one is reachable: ON TIME is the SUM of the
           seconds left across the five fares, so a fast shift can pass the 23 s cap - 30 s to
           spare is a good day, not an error. Printing "30 s to spare of 23" is the contradiction
           the RUPEES and BEST FARE rows were fixed for, so past the cap the cap is dropped. */
        capRow('ON TIME', sc.counts.onTime + ' s to spare' + (sc.counts.onTime >= CAPS.onTime ? '' : ' of ' + CAPS.onTime), '', sc.parts.onTime, '') +
        /* THE DEDUCTION ROW SAYS WHAT IT IS. It printed only the -100 for a loss, beside a total
           that had also lost the fare's own earnings, so a five-fare shift that lost one fare read
           as "1 lost -100" over a number 214 below a clean one. The row now names the occurrences
           and, when the charge was clamped because the shift did not earn it, says so in the same
           line rather than printing a number bigger than the total under it. */
        /* THE ROW IS ABOUT WHAT WAS CHARGED, NOT ABOUT WHAT WAS LEFT TO CHARGE. It rendered only
           when the clamped deduction was above zero, and the clamp makes it zero whenever the
           gross is - so five lost fares printed SCORE 0 with no row at all and nothing on the card
           explaining the 500 they would have cost. rawDeduction is the number for that case. */
        (sc.rawDeduction > 0
          ? '<div style="display:flex;justify-content:space-between;color:' + COLD + ';font-weight:800"><span>' +
            [sc.counts.spills ? sc.counts.spills + ' spilled' : '', sc.counts.colds ? sc.counts.colds + ' cold' : '',
             sc.counts.lost ? sc.counts.lost + ' lost' : ''].filter(Boolean).join(', ') +
            (sc.rawDeduction > sc.deduction ? ' (charged ' + sc.deduction + ' of ' + sc.rawDeduction + ', the shift earned no more)' : '') +
            '</span><span>' + (sc.deduction > 0 ? '-\u2009' + sc.deduction : 'no charge') + '</span></div>'
          : '') +
        '<div style="display:flex;justify-content:space-between;font:800 16px/1.2 system-ui,sans-serif;margin-top:8px;' +
        'border-top:1px solid rgba(23,21,18,.25);padding-top:8px"><span>SCORE</span><span>' + sc.total +
        ' / 1000</span></div>' +
        /* THE LINE HE CAN PASTE. Built by the same function that produced the number above, so
           the line and the card cannot disagree about the shift they are both describing. */
        '<div class="paste" style="margin-top:10px;padding-top:9px;border-top:1px dashed rgba(23,21,18,.35);' +
        'font:600 10.5px/1.5 ui-monospace,Menlo,monospace;color:' + FADED +
        ';word-break:normal">' + pasteHtml(dayNumber(), sc) + '</div>' +
        /* THE LINE IS WORTH NOTHING IF THE ONLY WAY TO USE IT IS TO SELECT IT WITH A THUMB. Two
           buttons, on the card, beside the line: COPY puts the exact string on the clipboard and
           says so for a second and a half; SHARE hands it to the phone's own sheet where the
           browser has one and copies it where it does not, so the button never does nothing.
           Both read the string from postableLine(), the same call the card draws, so what is
           copied cannot drift from what is printed. */
        '<div style="display:flex;gap:8px;margin-top:9px">' +
        '<button type="button" class="copyl" style="flex:1;border:1px solid rgba(23,21,18,.35);border-radius:2px;' +
        'padding:9px 10px;background:transparent;color:#171512;font:800 11px system-ui,sans-serif;letter-spacing:.06em">COPY LINE</button>' +
        '<button type="button" class="sharel" style="flex:1;border:1px solid rgba(23,21,18,.35);border-radius:2px;' +
        'padding:9px 10px;background:transparent;color:#171512;font:800 11px system-ui,sans-serif;letter-spacing:.06em">SHARE</button>' +
        '</div>' +
        '<div class="pasteok" style="min-height:14px;margin-top:5px;font:700 10.5px/1.4 system-ui,sans-serif;color:#2f6b3a"></div>';
      /* THE DAILY RECORD GETS ITS RESULT FROM THE SAME FUNCTION THAT PRINTED THE CARD. Without
         this the record stays parts:null, score:null, finishedAt:null forever - a start and no
         end - so the day cannot be read back tomorrow and the card would be showing a number the
         save does not hold. */
      try {
        const d = window.__daily;
        if (d && d.active && window.__phase2 && typeof window.__phase2.finishDaily === 'function') {
          /* THE RECORD MUST REPRODUCE EVERY WORD ON ITS OWN CARD. Two fields were missing and each
             one broke a different line. netLeft is the seconds a fare had left, and without it the
             on-time part of the score cannot be recomputed at all: the real day 360, scored from
             its record, came to 328 instead of 578 because onTime read 0. kind and spillAt are the
             reason a fare was lost, and without them a time-up and a spill are the same row - the
             screen printed "spilled at 136 m" beside a record that could not say which kind of loss
             it was. at is when the fare started, the identity the ledger dedupes on. */
          window.__phase2.finishDaily(d.day, sc.total, sc.parts,
            fares.map(f => ({ shop: f.shop, dish: f.dish, paid: f.paid || 0, cold: !!f.cold,
                              spilled: !!f.spilled, lost: !!f.lost,
                              netLeft: Math.round((f.netLeft || 0) * 10) / 10,
                              kind: f.kind || null,
                              spillAt: f.spillAt ? Math.round(f.spillAt) : 0,
                              at: f.at || 0 })));
          /* AND THE DAY ITSELF IS KEPT. One line in the collection save, so tomorrow's start
             cannot erase it. */
          try {
            const sv = window.__cards && window.__cards.save;
            if (sv && typeof sv.addDay === 'function') {
              sv.addDay({ day: d.day, at: Date.now(), score: sc.total, delivered: sc.counts.paid,
                          line: postableLine(d.day, sc) });
            }
          } catch (e) { console.warn('[daily] day line:', e && e.message); }
        }
      } catch (e) {}
      /* THE ALBUM'S BEST SHIFT IS THE SAME NUMBER, WRITTEN ONCE, WHEN IT IS A RECORD. It lives
         in the collection save rather than a key of its own: it is the album's line, not a
         second score. */
      try {
        const sv = window.__cards && window.__cards.save;
        if (sv && sv.state) {
          let dirty = false;
          if (!sv.state.bestShift || sc.total > sv.state.bestShift) { sv.state.bestShift = sc.total; dirty = true; }
          /* THE ALBUM'S BEST FARE IS THIS NUMBER, IN RUPEES. It used to read bestFareMs - a fare
             TIME - under a label that says fare, so a finished album printed a dash beside a card
             that had just said "13 of 15". One quantity, one field, written by the same function
             that prints it. */
          if (!sv.state.bestFare || sc.counts.best > sv.state.bestFare) { sv.state.bestFare = sc.counts.best; dirty = true; }
          if (dirty && typeof sv.write === 'function') sv.write();
        }
      } catch (e) {}
    } catch (e) { console.warn('[score] not shown:', e && e.message); }
    /* ONE WRITE, AND THIS MODULE OWNS THIS ELEMENT. .note is written by shift.js only - the cold
       line and the "what is kept" block go in together in one assignment. phase2's own footer
       line lives in .p2note; a second writer on .note wiped this block twice before it was
       found, so the ownership is stated here where the write happens. */
    /* THE BUTTONS ARE WIRED ON EVERY SHOW, because the line they copy is rebuilt on every show:
       a handler bound once at build time would copy the previous shift's line. */
    try {
      const line = postableLine(dayNumber(), sc);
      const okEl = wrap.querySelector('.pasteok');
      const say = (msg, good) => { if (!okEl) return; okEl.style.color = good ? '#2f6b3a' : '#8a2f1f';
        okEl.textContent = msg; clearTimeout(okEl._t); okEl._t = setTimeout(() => { okEl.textContent = ''; }, 1800); };
      const put = async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(line); return true; }
        } catch (e) {}
        /* NO CLIPBOARD API, NO SILENT FAILURE: select the line so a long-press can copy it, and
           say that instead of claiming it was copied. */
        try {
          const el = wrap.querySelector('.paste'); const r = document.createRange(); r.selectNodeContents(el);
          const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
          if (document.execCommand && document.execCommand('copy')) return true;
        } catch (e) {}
        return false;
      };
      const cp = wrap.querySelector('.copyl'), shb = wrap.querySelector('.sharel');
      if (cp) cp.onclick = async () => { const done = await put(); say(done ? 'copied' : 'select the line above and copy', done); };
      if (shb) shb.onclick = async () => {
        if (navigator.share) { try { await navigator.share({ text: line }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
        const done = await put(); say(done ? 'copied \u2014 no share sheet here' : 'select the line above and copy', done);
      };
    } catch (e) { console.warn('[share] buttons:', e && e.message); }
    els.note.innerHTML = (coldCount
      ? 'the money goes on a hot box. the dish stays hot twice as long.<br>' +
        '<span style="color:' + COLD + '">' + coldCount + ' of the five arrived ' +
        (coldCount === 1 ? 'cold' : 'cold') + ' \u2014 a cold fare is worth less, which is why the total is what it is.</span>'
      : 'the money goes on a hot box. the dish stays hot twice as long.') + whatIsKept();
    wrap.style.display = 'flex';
  }
  function hide() { if (wrap) wrap.style.display = 'none'; }
  return { show, hide, get visible() { return !!(wrap && wrap.style.display === 'flex'); } };
}
