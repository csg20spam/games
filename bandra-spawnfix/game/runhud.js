/* runhud.js - the clock, and the only thing on screen during a run.
 *
 * A strip of the same paper as everything else, top centre: the time left and how many
 * cards are in the album. No bar, no percentage, no rank. It is mounted on the first
 * card of a run and taken down when the run ends, so the street is bare when nothing is
 * being played.
 */
const PAPER = '#f3ebd8';

export function createRunHud(root) {
  let el = null, timeEl = null, countEl = null, nextEl = null;

  function build() {
    el = document.createElement('div');
    el.style.cssText = [
      'position:fixed',
      /* CENTRED ON THE BAND AS IT IS WHEN THE CARD IS DOWN, BECAUSE THAT IS THE BAND. The first
         measurement was taken with a card up, when the top-right cluster held only the fullscreen
         button and started at x 313; with the card down it holds sound, reset and fullscreen and
         starts at 228. Centred on 156.5 the pill is 161 px wide and ran 76..237, so its paper
         ended flush against the sound button with about 7 px of it underneath - and "RUN 15 of
         15" is about 8 px wider, which puts 13 px of paper under the button. The band with the
         card down is x 8..228, midpoint 118, which is 77 px left of centre, and the strip may not
         be wider than that band. Both live here because nothing outside this file can select the
         element: it has no id and no class. */
      'left:calc(50% - 77px)', 'top:calc(8px + env(safe-area-inset-top))',
      'transform:translateX(-50%)', 'max-width:220px',
      'z-index:6', 'display:none', 'align-items:center',
      'gap:10px', 'padding:7px 12px', 'border-radius:2px', 'background:' + PAPER,
      'color:#171512', 'box-shadow:0 4px 14px rgba(0,0,0,.45)',
      'font:800 13px/1 ui-monospace,SFMono-Regular,Menlo,monospace',
      'letter-spacing:.04em', 'pointer-events:none'
    ].join(';');
    timeEl = document.createElement('span');
    timeEl.style.whiteSpace = 'nowrap';
    countEl = document.createElement('span');
    nextEl = document.createElement('span');
    nextEl.style.cssText = 'font:700 12px system-ui,sans-serif;color:#2a251f;letter-spacing:.01em;' +
      'max-width:min(66vw,420px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    countEl.style.cssText = 'font:800 12px/1 system-ui,sans-serif;color:#3a332b;letter-spacing:.02em;' +
      'white-space:nowrap';
    const dot = document.createElement('i');
    dot.style.cssText = 'width:1px;height:12px;background:rgba(23,21,18,.28)';
    el.appendChild(timeEl); el.appendChild(dot); el.appendChild(countEl);
    /* THE NEXT: LINE IS GONE FROM THE STRIP, AND IT NEVER FIT. Measured at 390x844 on a real
       fare: the strip is 297 px and its three items need about 420 - time 33, count 83, next 116
       against 260 needed - so the span rendered "Next: Crispy Prawn Tempura Rol..." with the
       ellipsis landing before the comma and the distance never on screen at all. Every argument
       about whether it said 4 m or 63 m was about a number no player could see. There is no
       arrangement of the same three that fits: dividers and gaps save 40 px, "1/15" saves 43, a
       twelve-character dish saves 100, and the longest dish is still 40 px short.
       It is also the third copy of the same fact: the plate says "95 m AHEAD" for the job he is
       on, and the minimap marker carries the destination. The strip's own header says its job is
       the clock and the count, so it now does exactly that. */
    nextEl.style.display = 'none';
    root.appendChild(el);
    return el;
  }

  function show() {
    if (!el) build();
    el.style.display = 'flex';
  }
  function update(left, count, total, next) {
    if (!el) return;
    const s = Math.max(0, Math.ceil(left));
    const mm = Math.floor(s / 60), ss = s % 60;
    timeEl.textContent = mm + ':' + String(ss).padStart(2, '0');
    /* the last thirty seconds are the only colour change: it is a warning, not a mood */
    timeEl.style.color = left <= 30 ? '#8f2f24' : '#171512';
    /* THE COUNT IS OFF THE CHIP. It printed "RUN 3 of 22" - album progress, three cards of the
       twenty-two dealable doors - under the word RUN, beside a run clock, next to a plate that
       says JOB 1. Three surfaces and two vocabularies for one number, and the card's own till row
       already shows album progress, so this was the third copy of it. Main's call: keep the
       clock, drop the count. countEl stays in the DOM, hidden, so the number is still there to
       read for anything that wants it and nothing has to be rebuilt. */
    countEl.textContent = '';
    countEl.style.display = 'none';
    /* the next line is not rendered: see the note where it is appended */
  }
  function hide() { if (el) el.style.display = 'none'; }
  return { show, update, hide, get el() { return el; } };
}
