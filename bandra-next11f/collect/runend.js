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
  const open = streets.filter(s => s.left > 0).sort((a, b) => a.left - b.left)[0];
  if (!open || open.left > 2) return '';
  return (open.left === 1 ? 'One away from ' : 'Two away from ') + open.name + '.';
}

export function renderRunEnd(canvas, { got = [], minutes = 3, streets = [], url = 'csg20spam.github.io/games/bandra' }) {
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
  ctx.fillText(got.length === 1 ? 'card in ' + minutes + ' minutes' : 'cards in ' + minutes + ' minutes', M + wCount + 18, 264);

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
  const missed = streets.filter(s => s.left > 0);
  /* the list sits at the foot of the paper, not straight under the slips: paper with a
     hole in the middle reads as a card that failed to draw */
  y = Math.max(y, H - 300 - missed.length * 34);
  if (missed.length) {
    ctx.strokeStyle = 'rgba(23,21,18,0.22)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(M, y + 14); ctx.lineTo(W - M, y + 14); ctx.stroke();
    ctx.fillStyle = FADED;
    ctx.font = '700 20px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('NOT THIS TIME', M, y + 52);
    ctx.fillStyle = '#2a251f';
    ctx.font = '600 24px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    let yy = y + 90;
    for (const s of missed.slice(0, 5)) {
      ctx.fillText(s.name + '  ' + s.left + (s.left === 1 ? ' place' : ' places') + ' still out there', M, yy);
      yy += 34;
    }
  }
  /* one line so a player who has just failed knows the game has not ended. Not a
     control, not a cheer: the same register as the rest of the paper. */
  ctx.fillStyle = '#6b6255';
  ctx.font = '600 21px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('The next card you take starts another three minutes.', M, H - 112);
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
