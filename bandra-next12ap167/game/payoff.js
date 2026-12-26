/* payoff.js - the hand-over timeline, straight from payoff-design.md.
 *
 * The ceremony decays with repetition; the content does not. Three bands, and the
 * numbers are the design's own, except the two card-in-place totals it states only
 * as totals (1.4 s at the fortieth, 0.8 s target) - those are solved for here from
 * the stated entrance durations.
 *
 *   band   visits    camera   supply arc   card entrance      card in place
 *   1-4    1-4       1.2 m    0.9 s        fly 0.35 overshoot  2.15 s
 *   5-19   5-19      0.6 m    0.6 s        slide 0.22          1.40 s
 *   20+    20+       none     0.4 s        fade 0.12           0.80 s
 *
 * The vendor's line always plays, in every band. The joke is printed once per
 * place and never again.
 */

export const BANDS = [
  { key: 'A', from: 1, to: 4, camera: 1.2, cameraDur: 0.5, arc: 0.9, arcStart: 0.1, entrance: 'fly', cardStart: 1.8, cardDur: 0.35, joke: true },
  { key: 'B', from: 5, to: 19, camera: 0.6, cameraDur: 0.4, arc: 0.6, arcStart: 0.1, entrance: 'slide', cardStart: 1.18, cardDur: 0.22, joke: true },
  { key: 'C', from: 20, to: Infinity, camera: 0, cameraDur: 0, arc: 0.4, arcStart: 0.1, entrance: 'fade', cardStart: 0.68, cardDur: 0.12, joke: false }
];

export function planFor(visits, fastHandover) {
  if (fastHandover) return BANDS[2];
  for (const b of BANDS) if (visits >= b.from && visits <= b.to) return b;
  return BANDS[0];
}

/* the one number that decides whether the payoff works */
export function cardInPlaceMs(band) {
  return Math.round((band.cardStart + band.cardDur) * 1000);
}

/* the slip's content. dish, place and street always; the line only on a first
   collection; the mark only on a hunt. No claim about the food, ever. */
export function slipFor({ dish, place, street, line, mark, fare, joke, garageLine }) {
  return {
    dish,
    place,
    street,
    line: joke ? line : null,
    mark: mark || null,
    fare,
    garageLine: garageLine || null
  };
}
