/* score.js - THE SCORE, AS ONE PURE FUNCTION OVER THE SHIFT'S OWN LEDGER.
 *
 * There is no state in here and no DOM: give it the ledger the shift already keeps and it
 * returns the five parts and the total. That is deliberate - the number on the card, the
 * number in the postable line and the number in the daily record must be the same number,
 * and the only way to guarantee that is to compute it once, in one place, from one array.
 *
 * THE CAPS ARE SET FROM THE CLOCK AND THE FARE TABLE, NOT FROM THE PAYMENT LADDER'S TOP END.
 * A cap nobody can reach is the same as no cap, so the ceilings are the numbers a perfect
 * drive on a GOOD deal actually produces: 64 rupees and 23 s of leftover time, which is what
 * makes a perfect run land exactly on 1000 and the best deal in the game overshoot and clip.
 *
 * DEDUCTIONS GO PER OCCURRENCE, FLOORED AT ZERO. A second spill costs the same 40 as the
 * first, because "each once" leaves the second one free and a free mistake is not a mistake.
 */
export const CAPS = { rupees: 64, bestFare: 15, onTime: 23, fares: 5, clean: 5 };
export const WEIGHTS = { rupees: 200, fares: 100, bestFare: 150, clean: 300, onTime: 250 };
export const DEDUCT = { spill: 40, cold: 20, lost: 100 };

const n = (v) => (Number.isFinite(+v) ? +v : 0);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/* THE LEDGER, AS THE SHIFT KEEPS IT. A fare that was handed over is an entry with paid and
   netLeft; one that was lost is an entry with lost:true. `spilled` and `cold` are flags the
   bill already knows. Anything else in the array is ignored rather than guessed at. */
export function scoreShift(entries) {
  const list = Array.isArray(entries) ? entries.filter(e => e && typeof e === 'object') : [];
  const paidFares = list.filter(e => !e.lost);
  const lostFares = list.filter(e => e.lost);
  const rupees = paidFares.reduce((a, e) => a + n(e.paid), 0);
  const best = paidFares.reduce((a, e) => Math.max(a, n(e.paid)), 0);
  const onTime = paidFares.reduce((a, e) => a + n(e.netLeft), 0);
  const clean = paidFares.filter(e => !e.spilled && !e.cold).length;
  const spills = paidFares.filter(e => !!e.spilled).length;
  const colds = paidFares.filter(e => !!e.cold).length;
  const lost = lostFares.length;

  const parts = {
    rupees: Math.round(WEIGHTS.rupees * clamp01(rupees / CAPS.rupees)),
    fares: Math.round(WEIGHTS.fares * clamp01(paidFares.length / CAPS.fares)),
    bestFare: Math.round(WEIGHTS.bestFare * clamp01(best / CAPS.bestFare)),
    clean: Math.round(WEIGHTS.clean * clamp01(clean / CAPS.clean)),
    onTime: Math.round(WEIGHTS.onTime * clamp01(onTime / CAPS.onTime))
  };
  const rawDeduction = spills * DEDUCT.spill + colds * DEDUCT.cold + lost * DEDUCT.lost;
  const gross = parts.rupees + parts.fares + parts.bestFare + parts.clean + parts.onTime;
  /* A DEDUCTION CANNOT COST MORE THAN THE SHIFT EARNED. Five lost fares are -500 against a gross
     near 100, and the card printed "-500" above a total that had floored at 0 - a number no
     arithmetic on that card produces. Clamped here, where both numbers are computed, and the raw
     figure is kept so the card can say what the losses would have cost. */
  const deduction = Math.min(gross, rawDeduction);
  const total = Math.max(0, Math.min(1000, gross - deduction));
  return {
    parts, gross, deduction, rawDeduction, total,
    counts: { paid: paidFares.length, lost, spills, colds, clean, rupees, best, onTime }
  };
}

/* THE LINE HE CAN PASTE. Wordle's grammar: the number first, then what it was made of, then
   the way in. No name, no location, nothing about him. */
/* ONE LINE, TWO RENDERINGS. The card draws the bar as CSS blocks, because a bar that depends on
   a font renders as eight identical dark boxes on any device without an emoji face - which is
   what happened in the capture, where 632 and 1000 looked the same. The COPIED string keeps the
   emoji squares: it is pasted into a caption, the phones that read it have the font, and squares
   are what reads as a bar in a chat. Same segments, two technologies, so the bar on screen and
   the bar in the clipboard cannot disagree about the score. */
export function postableParts(day, result) {
  const t = result && Number.isFinite(result.total) ? result.total : 0;
  const p = (result && result.parts) || {};
  const c = (result && result.counts) || {};
  const k = (v, cap) => Math.round(4 * clamp01(n(v) / cap));
  return [
    { text: 'Bandra ' + day + ': ' + t + '/1000 ' },
    { bar: k(p.clean, WEIGHTS.clean) },
    { bar: k(p.onTime, WEIGHTS.onTime) },
    { text: ' \u00b7 ' + (n(c.paid) || 0) + ' fares \u00b7 ' + (n(c.best) || 0) + ' best' }
  ];
}

export function postableLine(day, result) {
  return postableParts(day, result).map(s => (s.text !== undefined)
    ? s.text
    : ('\ud83d\udfe9'.repeat(s.bar) + '\u2b1b'.repeat(4 - s.bar))).join('');
}
