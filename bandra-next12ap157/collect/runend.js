/* runend.js - the card a run ends with.
 *
 * It shows what the run was: the cards you took, the streets you never reached, and the
 * one line that makes you start another run - the near miss. It is the same paper as the
 * album and the run card, so it reads as part of the same record rather than a score
 * screen.
 *
 * BANNED HERE, as everywhere: no percentage, no rank, no streak, no completion meter.
 * The count of cards is a fact about the run. The near miss is a fact about the album.
 */
import { drawSlip } from './atlas.js';

const W = 1080, H = 1350;
const PAPER = '#f3ebd8', INK = '#171512', FADED = '#8a7f6c';

/* THE NEAR MISS IS DERIVED, NOT PASSED IN. It reads the same `streets` array the
   NOT THIS TIME list prints, so the two can never disagree: if the list says Linking
   Road has five out there, this line cannot say he was two away. */
export function nearMissLine(streets = []) {
  /* only a street with doors can be missed: a locked street has nothing to find */
  const open = streets.filter(s => s.left > 0 && !s.locked).sort((a, b) => a.left - b.left)[0];
  if (!open || open.left > 2) return '';
  /* THE RED LINE IS ABOUT THE ALBUM, NOT THIS RUN. It is computed from lifetime progress, so
     on a run that served nothing "One away from ..." reads as a near miss that did not happen.
     It says which book it is counting and phrases it as a thing to unlock. */
  const n = Number(open.left);
  return 'Album: ' + (n === 1 ? 'one card' : n + ' cards') + ' left on ' + open.name + '.';
}

/* THE TIME THE RUN TOOK, not the time it was allowed. A run that lasted thirteen
   seconds says thirteen seconds: the card is a record, and a record that rounds up to
   the budget is the same defect as any other number that did not happen. */
export function durationPhrase(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (s < 60) return s + (s === 1 ? ' second' : ' seconds');
  const m = Math.floor(s / 60), r = s % 60;
  const mm = m + (m === 1 ? ' minute' : ' minutes');
  if (r === 0) return mm;
  return mm + ' ' + r + (r === 1 ? ' second' : ' seconds');
}

export function renderRunEnd(canvas, { got = [], seconds = 0, streets = [], earned = null, url = (location.host + location.pathname).replace(/index\.html$/, '') }) {
  const nearMiss = nearMissLine(streets);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  let seed = 987654;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 5000; i++) {
    ctx.fillStyle = `rgba(90,70,40,${(rnd() * 0.05).toFixed(3)})`;
    ctx.fillRect(rnd() * W, rnd() * H, 1.2, 1.2);
  }
  const M = 72;
  ctx.fillStyle = INK;
  ctx.font = '800 34px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('RUN OVER', M, 108);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M, 128); ctx.lineTo(W - M, 128); ctx.stroke();

  ctx.font = '800 132px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(String(got.length), M, 268);
  const wCount = ctx.measureText(String(got.length)).width;
  ctx.font = '700 26px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = FADED;
  const took = durationPhrase(seconds);
  /* THIS RUN, SAID OUT LOUD. "0 cards in 3 minutes" beside a big 0 reads as a lifetime total,
     and on a run that served nothing it reads as a lie about the player's whole album. */
  ctx.fillText((got.length === 1 ? 'card' : 'cards') + ' this run, in ' + took, M + wCount + 18, 264);
  /* THE RUN'S OTHER OUTCOME, BESIDE ITS FIRST. This is a food delivery game and the one screen
     that summarises a run said what he collected and never what he made. It sits in the head on
     the same baseline as the count so the two read as one answer to "how did it go", and it is
     right-aligned because the count's own width varies with the number. Null prints nothing:
     a caller that does not know the money must not print a zero. */
  if (earned != null) {
    ctx.save();
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.font = '800 58px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('\u20b9' + earned, W - M, 246);
    ctx.fillStyle = FADED;
    ctx.font = '700 21px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('earned this run', W - M, 274);
    ctx.restore();
  }

  /* the slips, the same ones the album page pins, in the order they were taken */
  const cw = 216, ch = 128, gap = 18;
  const perRow = 4;
  got.forEach((c, i) => {
    const col = i % perRow, row = Math.floor(i / perRow);
    drawSlip(ctx, c, { x: M + col * (cw + gap), y: 320 + row * (ch + gap), w: cw, h: ch, i, rot: (i % 2 ? -1 : 1) * 0.006 });
  });
  const rows = Math.ceil(got.length / perRow) || 1;
  let y = 320 + rows * (ch + gap) + 26;

  if (nearMiss) {
    ctx.fillStyle = '#8f2f24';
    ctx.font = '800 30px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(nearMiss, M, y + 6);
    y += 46;
  }
  /* the streets with something out there, then the ones this build cannot walk him to:
     the cover stamps those NOT YET, and the card says the same thing rather than
     counting places he could never reach */
  /* NEAREST FIRST, AND SAY WHEN THE LIST IS SHORT. This printed the first five streets in the
     order the album happens to hold them, so a run that ended with nothing collected listed
     five of the seven streets that had cards out and silently dropped RK Patkar Marg, Linking
     Road and 16th Road - the three richest in the book. A player finishing a run and being told
     what he nearly did was being told a shorter list than the truth on the one screen that
     exists to tell him the truth. The five printed are now the five closest to done, which is
     what "not this time" means, and the remainder is counted out loud rather than dropped. */
  const missed = streets.filter(s => !s.locked && s.left > 0)
    .sort((a, b) => (Number(a.left) || 0) - (Number(b.left) || 0));
  const locked = streets.filter(s => s.locked);
  const moreMissed = Math.max(0, missed.length - 5);
  /* the list sits at the foot of the paper, not straight under the slips: paper with a
     hole in the middle reads as a card that failed to draw */
  const rows_n = Math.min(missed.length, 5) + (moreMissed > 0 ? 1 : 0) + locked.length;
  y = Math.max(y, H - 300 - rows_n * 34);
  if (rows_n) {
    ctx.strokeStyle = 'rgba(23,21,18,0.22)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(M, y + 14); ctx.lineTo(W - M, y + 14); ctx.stroke();
    ctx.fillStyle = FADED;
    ctx.font = '700 20px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('NOT THIS TIME', M, y + 52);
    ctx.fillStyle = '#2a251f';
    ctx.font = '600 24px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    let yy = y + 90;
    for (const s of missed.slice(0, 5)) {
      /* Number(), because s.left has been a string on at least one path and "2 place still out
         there" is what that prints - the count is a number everywhere it is used, so it is read
         as one here rather than trusted to be one. */
      const left = Number(s.left) || 0;
      ctx.fillText(s.name + '  ' + left + (left === 1 ? ' place' : ' places') + ' still out there', M, yy);
      yy += 34;
    }
    ctx.fillStyle = FADED;
    if (moreMissed > 0) {
      ctx.fillText('and ' + moreMissed + ' more street' + (moreMissed === 1 ? '' : 's') +
                   ' with cards out there', M, yy);
      yy += 34;
    }
    for (const s of locked) {
      ctx.fillText(s.name + '  not built yet', M, yy);
      yy += 34;
    }
  }
  ctx.fillStyle = INK;
  ctx.font = '700 20px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(url, M, H - 58);
  ctx.textAlign = 'right';
  ctx.fillStyle = FADED;
  ctx.font = '600 17px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Bandra, on foot', W - M, H - 58);
  ctx.textAlign = 'left';
  return canvas;
}
