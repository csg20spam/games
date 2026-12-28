/* job.js - one foodie job, in the shape of the reference game's job.
 *
 * THE SHAPE, copied from the reading of Vice Streets job one: an objective with a live
 * distance on a plate from the first frame, a verb that changes, a clock that starts when
 * the thing is in your hand, and a receipt at the end. Ours is food, so:
 *
 *   toShop    walk to the counter          verb: walk          plate: "PICK UP THE ... 103 M"
 *   ordering  hold to order, 1.2 s         verb: hold          a ring fills; let go and it
 *                                                              drains back - effort, and
 *                                                              you can get it wrong
 *   carrying  the dish is in your hand     verb: walk + the clock starts NOW, not on
 *                                                              arrival and not on the run
 *   handing   hold to hand it over, 0.8 s  verb: hold
 *   done      the bill
 *
 * THE DISH CAN BE LOST. Its clock runs only while it is in your hand, and if it reaches
 * zero the dish is cold: still deliverable, still on the bill, named as a line item. That
 * is the whole of what makes this a game rather than a walk, and it is the one thing the
 * reference does that we did not.
 */
/* PATIENCE IS TWO THINGS: A DISH AND A DISTANCE, and they are not the same rule.
 *
 * THE CLOCK AND THE GRADE: WHAT WE CHOSE, AND WHAT WE CHOSE AGAINST.
 * The reference this game is measured against has ONE number. Its clock starts at the pickup
 * (same choice we made, independently), and on completion it pays max(0, round(seconds left x
 * rate)) - courier 350 + 6 a second, sprint 450 + 8, getaway 650 + 10. Continuous, not tiered:
 * no hot or cold state, no grade, and the rate is shown only on the completion banner. Its HUD
 * warning is a flat 10 s because that is its failure threshold and it has no second threshold
 * to warn about. Its answer to two numbers that can disagree is to never have two numbers.
 * WE KEPT TWO, ON PURPOSE. A crime delivery is paid by the second, so a smooth decay is the
 * natural shape. Food owes the player a binary verdict - the dish arrived as food or it did
 * not - and a smoothly decaying number tells him how much he lost, which is a different
 * question from whether it was still food. So the clock stays the deadline and the grade stays
 * a boundary. THE PRINCIPLE THAT MAKES THAT SAFE, AND THE ONE TO HOLD: if two numbers can
 * disagree, the player sees both, in one place, at the moment they diverge. That is the amber
 * clock at hotLeft - one attribute, on the same clock, latched. Not a second timer, not a
 * separate meter, not a warning word. Anything that shows the grade anywhere other than that
 * clock is a second place for the two to disagree, and it does not go in.
 *
 * A DISH has a patience of its own, because how long food is good for is a property of the
 * food: pani puri is 30 s and biryani is 150 s and no single constant can be both. Those are
 * the walking fares, where the clock is the only pressure and the distance is short.
 *
 * A FARE THE AUTO CARRIES is priced by the REFERENCE GAME'S OWN LAW, read out of its served
 * bundle (params at byte 8,585, job mapping at 1,335,671-1,335,978, sha256 a2559eaf78dc...):
 *   seconds = ceil(8 + guards*6 + Manhattan(pickup, drop) / 12)
 * shipped with courierClock "dispatch", which REPLACES each job's literal timeLimit - so the
 * number on screen is the formula's, not the table's. Four shipped fares: 114.4 m -> 24 s,
 * 186 m -> 24 s, 375 m -> 40 s, 47 m -> 12 s.
 * SO THERE IS NO DISH FLOOR AND NO DISH TERM. The clock is a flat 8 s plus distance, and the
 * dish's heat is a separate budget (the grade below, which still prices at 3.85 and is NOT
 * this number). The old law here was max(dish, carry/3.85 + 25), then max(dish, carry/9 + 6):
 * both let a dish floor govern a leg the drive could not finish, and neither is the reference's.
 *   THE DIVISOR IS 8.1, NOT THE REFERENCE'S 12 AND NOT OUR CRUISE. See the note at the constant:
 *   the reference charges the walk, we do not, so its 12 translates to 8.1 here to keep the same
 *   effective tightness. Our cruise is 12.253 m/s and is the number the walk would restore.
 *   THE 8 s IS THE REFERENCE'S FLAT, unchanged. Its guards add 6 s each; we have no guards, so
 *   no guard term - inventing one would be pricing a mechanic we do not have.
 * 6 s of the old 25 is gone with the law: the clock is frozen in toShop and ordering, so the
 * park and the counter are free, and the only charged overhead inside the carry is the 0.8 s
 * hand-over hold.
 */
export const CAR_CRUISE_MPS = 12.253;    /* the auto's measured speed on the served build */
/* THE LAW IS 6.5 + road/4.07, AND BOTH NUMBERS ARE THE MEASURED ONES.
   Three earlier laws are dead and are named here only so nobody restores one of them:
     8 + C/8.1   priced the clock at a pace this build does not drive at
     14 + C/6.5  still priced above the measured pace, so every fare was quietly short
     the 20 s long-leg allowance on top of that, which left a 20 s cliff at 200 m
   What ships now is the flat (the park-and-hold and the walk to the counter, 4.7 s measured) plus
   the road divided by the pace a real drive achieves. A 120 m fare is a 36 s clock, not a 32 s one;
   if you are grepping for 6.5 you have found the flat, not the pace. */
/* THE MEASURED PACE, AND THERE IS ONLY ONE. The 5.7 m/s this comment used to quote was not a
   measurement of this build and it disagreed by 47 per cent with the build-48 figure below
   (3.88 m/s: fare 3 carried 0:23 against 0:21, fare 4 0:30 against 0:27). The playthrough's own
   two runs on 143 measured 4.07 and 4.0 m/s average with a bad driver, and both were ahead of
   the 38 s clock when they died - one had 18.7 s left where 14.2 s would have finished it. So
   the clock stands at 38 s and the pace that prices it is ~4 m/s: the clock is not the binding
   constraint, the collisions are. */
export const CLOCK_FLAT_S = 6.5;   /* the park-and-hold (2.0 s) and the walk to the counter (2.7 s), measured - not a cushion */
/* THE DIVISOR IS 4.07 - THE MEASURED PACE - AND IT IS NOT THE CRUISE, ON PURPOSE. The reference's /12 is not a pace,
   it is ITS vehicles' cruise relative to ITS players, and its clock CHARGES THE WALK - 7.8 of
   its Metro fare's 24 s is walking to the parcel, and its Grand fare is 40 s against 39.5 to
   45.7 s of real-thumb driving. So on the drive alone the reference is generous, and what makes
   it tight overall is the walk eating the clock. OUR CLOCK IS FROZEN IN toShop AND ordering, so
   our player pays for the drive and nothing else; dividing by our cruise on top of that made us
   about 1.4x tighter than the game he asked us to copy, on a game with no walk to pay for.
   4.07 restores the reference's EFFECTIVE tightness here, because it is the pace the driver
   actually achieves rather than the car's top speed. It is also the right direction to be wrong
   in: a fare he cannot finish on the first evening reads as broken. The cost of pricing at the
   measured pace is that the cushion is a constant 6.5 s, so a long fare is proportionally tighter
   than a short one - 26.5 per cent slack at 100 m against 5.7 per cent at 464 m. That is a
   deliberate trade, not an oversight, and it is the open question in the 151 queue.
   IF THE WALK EVER COMES IN - if the clock starts running while he walks to the counter or the
   table - THE DIVISOR GOES BACK TOWARD THE CRUISE, because then we are charging the walk the
   reference charges and the two clocks become the same question again. Whoever builds the walk
   should not have to rediscover this. */
export const CLOCK_PACE_MPS = 4.07;
export const PATIENCE_PER_METRE = 1 / CLOCK_PACE_MPS;
export const PATIENCE_OVERHEAD_S = CLOCK_FLAT_S;

/* PAVEMENT IS DRIVEN AT 2.4 m/s AND WAS PRICED AT 4.07, SO EVERY PAVEMENT METRE CAME OUT OF THE
   CUSHION. Measured 28 Dec over four dealt legs: with the clock priced on the routed metres,
   margin = 6.5 - pavementMetres * (1/2.4 - 1/4.07) = 6.5 - 0.171 * pavementMetres at every length
   - 4.26 / 5.35 / 3.63 / 1.28 s of cushion on legs carrying 13.1 / 6.7 / 16.8 / 30.5 m of pavement.
   So the flat cushion was never the defect and the length was never the defect; the pavement
   portion was priced at a pace the car cannot hold on it. It is priced at the pace it is driven
   instead, which makes the cushion a constant 6.5 s at every length and on every surface.
   2.4 is world-r1.mjs's FOOTPATH_MAX, the cap the movement governor enforces; it is named here so
   the two numbers are visibly one number, and the metres come from the router's own pavement probe
   on the line the clock is priced on, not from a second measurement. */
export const PAVEMENT_PACE_MPS = 2.4;

/* THE CLOCK IS THE SCORE, AND THIS IS THE RATE. The reference pays reward + round(secondsLeft *
   bonusPerSec) with its rate at 1.3x the fare's own value per second of its clock (median over
   its eleven jobs: 6/(350/75)=1.29, 7/(400/80)=1.40, 6/(500/100)=1.20, 4/(250/70)=1.12,
   8/(450/60)=1.07, 9/(500/70)=1.26, 8/(650/120)=1.48, 10/(650/93)=1.43, 11/(700/91)=1.43,
   10/(900/160)=1.78). Our fares are 6 to 13 (mean 9.5) and our clocks are 44, 59 and 70 s
   (mean 57.7), so a fare is worth 0.165 a second and the literal translation is 0.215. It is
   raised to 0.25 for one reason: our currency is a tenth the size of the reference's, so the
   bonus has to be big enough to be the number he reads on the slip. At 0.25 a whole clock is
   +11 / +15 / +18 and a good run's leftovers (a quarter of the clock) are +3 / +4 / +4.
   A FLAT RATE, NOT A FRACTION OF THE FARE, ON PURPOSE: the fare is the dish's price and the
   clock is the road's price, so a proportional bonus would make a cheap dish on a long leg pay
   less than an expensive dish round the corner. The rate prices the road, which is what the
   clock measures.
   PAID ONLY ON A HOT DELIVERY. A cold dish arriving with 0:30 left would pay for speed on a
   delivery the plate has just called cold - the two-numbers-disagree defect in its purest form.
   Hot pays fare + bonus, cold pays fare - fare/4, spilled pays fare * 0.4. One arithmetic. */
export const BONUS_PER_SEC = 0.25;
export function timeBonus(leftS) {
  const s = Math.max(0, Number(leftS) || 0);
  return Math.round(s * BONUS_PER_SEC);
}
/* WHEN THE COUNTDOWN GOES URGENT: a fifth of the fare's own clock, floored at 6 s and capped at
   14 s. The 20 per cent and the 14 s cap both scale correctly and both stay; THE FLOOR DOES NOT.
   It was written at 10 when the shortest clock in the build was 32 s, where 10 s is a third of the
   fare. The shortest clock today is 13 s - 8 s of overhead plus a 40 m carry - where a 10 s floor
   is 77 per cent of the fare: the plate goes red three seconds in and stays red for the whole
   fare, so a competent run spends its last six seconds being told it is about to fail. A sixth of
   a 13 s fare is 2.6 s, and 6 s is the number that keeps the warning a warning at both ends:
   46 per cent of the shortest clock and a fifth of a 30 s one.
   Boxed clocks still cap at 14. The plate reads this from the payload rather than keeping a
   second copy. */
export function urgentFor(patienceS) {
  const p = Math.max(0, Number(patienceS) || 0);
  return Math.max(6, Math.min(14, Math.round(p * 0.20)));
}
/* the dish's own clock, per door, from the spec */
export const DISH_PATIENCE = {
  'BDR-067': 30, 'BDR-004': 30, 'BDR-094': 150, 'BDR-103': 75,
  'BDR-075': 90, 'BDR-235': 90, 'BDR-239': 90
};
/* the one fare with a checked-by-hand clock: the formula says 95, this says 110 */
export const PATIENCE_FIRST = { 'BDR-068': 110 };
/* THE GATES: three cards that are only earned by driving the fare properly. The visit number is
   the ladder rung - a gate arms on the visit it names and on every one after it. */
export const GATE_VISITS = { 'BDR-094': 4, 'BDR-260': 9, 'BDR-242': 14 };
export function patienceFor(id, carryM = 0, box = false, pavM = 0) {
  /* THE REFERENCE'S LAW: flat 6.5 s (CLOCK_FLAT_S, job.js:79) plus the road at the car's measured
     cruise (4.07 m/s, CLOCK_PACE_MPS, job.js:97). CORRECTED 26 Dec 2026: this comment said "flat
     8 s" three lines above a constant of 6.5, and the 8 was never a value in the law. The dish is NOT
     in this number - DISH_PATIENCE and PATIENCE_FIRST are kept exported because the card and
     the bill name a dish's own life, but nothing here reads them, and that is deliberate: a
     dish floor that outranks the drive is how a 290 m leg was priced at 100 s. */
  const drive = carryM > 0 ? carryM * PATIENCE_PER_METRE : 0;
  /* the pavement metres cost what they cost to drive, not what they would cost on road */
  const pav = (carryM > 0 && pavM > 0) ? pavM * (1 / PAVEMENT_PACE_MPS - PATIENCE_PER_METRE) : 0;
  const base = PATIENCE_OVERHEAD_S + drive + pav;
  /* THE BOX MULTIPLIES THE DOOR'S FLOOR TOO, AND THAT IS THE WHOLE DIFFERENCE BETWEEN THE TWO
     PATHS. It used to be max(base * 2, FLOOR), so the hand-checked floor never doubled: Kuuraku
     (DISH_PATIENCE 60, PATIENCE_FIRST 110) went 220 s on the seconds path - patienceFor(0,false)
     gives 110, then setPatience doubled the ROUNDED number - to 120 s on the metres path, a fare
     that lost a hundred seconds for being asked the same question a different way. With the floor
     inside the multiply both paths give max(base*2, floor*2): 220 and 220. It also removes the
     rounding disagreement - doubling a rounded number and rounding a doubled one differ by 1 s on
     24 door/carry combinations - because there is now one rounding and it is last. */
  /* ONE LAW, PRICED AT THE PACE THE DRIVER ACTUALLY ACHIEVES.
     The clock used to be 15 + carry/6.5: priced at 6.5 m/s when the measured pace on a real
     playthrough is 4.07, so every fare was quietly short and the shortfall grew with distance -
     3.5 s at 120 m, 23.7 s at 258 m, 34.7 s at 378 m. Two patches went on top of that (a flat
     +20 over 200 m, then a proportional one) and both left a cliff at the threshold: a margin of
     15 - 0.0919*carry reaches zero at 163 m and is MINUS 3.1 s at exactly 200 m against PLUS
     16.6 s at 201 m, with ten dealable legs in the 163-200 band that no rule covered. Two rules
     where one would do, which is the shape of every fault this build has produced.
     SO: clock = CLOCK_FLAT_S + carry/CLOCK_PACE_MPS, with the pace AT the measured 4.07 and the
     flat at 6.5 - the flat covers the park-and-hold and the walk to the counter (2.7 s on foot
     plus a 2.0 s hold, measured) and nothing else, because the clock is frozen in toShop and
     ordering and the player pays for the drive alone. The cushion is then a constant ~6.5 s at
     every distance instead of a cliff: 55 s at 199 m and 56 s at 201 m.
     A boxed fare still doubles the base, because a box is a second trip. */
  return Math.round(base * (box ? 2 : 1));
}

/* IS THE LINE CLEAR - ONE SAMPLER, BOTH LEGS.
 *
 * The plate prints a distance, and a straight line through a building is not a distance a
 * driver can drive. index's wrapper already probed the shop leg; this is the same test, moved
 * here so there is ONE implementation of "can I go straight at it" rather than two that can
 * disagree - two probes that disagree is worse than one probe that is wrong, because the wrong
 * one can be fixed.
 *
 * 0.25 m probe, and the samples are placed by DISTANCE, not by a count. The shop-leg test this
 * replaces took 20 samples whatever the length, so on a 300 m leg they were 15 m apart and a
 * 0.5 m wall sat between two of them and read as clear. I found that by running my own route
 * search against a synthetic wall: it came back with a "way round" that went straight through
 * the wall, because the second segment's 20 samples straddled it. At 0.75 m spacing a wall
 * thicker than the 0.5 m of uncovered ground between probes cannot hide, and a leg longer than
 * the cap is reported as unjudged rather than guessed.
 *
 * Endpoints are excluded: he is standing on one end and the other end is inside the serve
 * radius, so probing either would report the wall behind him or the counter itself.
 *
 * IT CANNOT SAMPLE, AND IT SAYS SO. No world, no end, a leg past the cap, or a throw inside
 * world.solid comes back sampled:false. The caller must then print the plain straight-line
 * distance with no correction and say nothing about corners. A missing correction is honest; an
 * invented one is the defect this project rejects a build for.
 */
export const PROBE_R = 0.25, PROBE_STEP = 0.75, PROBE_MAX = 600;
/* ONE BODY, ONE RADIUS. 0.25 m is a WALKER - a person is that wide and nothing more. 1.75 m is the
   AUTO's own footprint, the radius measureRoad and the A* already price the fare at. The plate used
   the walker's radius while he was driving, so it printed AHEAD over lines a car cannot fit through:
   measured on 141's Bora Bora fare, the straight leg is solid at 1.75 from 18 m onward - 33 of 138
   one-metre samples - and solid at only 17 of them at 0.25. A player who follows AHEAD into a wall
   hits it, is pushed back, hits it again, and fills the spill meter at 0.34 a bump. */
export const PROBE_R_CAR = 1.75;
/* THE ROAD, MEASURED BY THE A*, AND THE ONLY THING THE FARE CLOCK MAY READ.
   routeMetres is a self-contained module (6,637 B, sha aa8b892b) that plans over the world's own
   solid() at a stated radius and returns metres, or NULL when it cannot plan. It is imported here
   rather than reimplemented because the sampler below (3 m cell, r 0.8) is a DISPLAY probe for the
   live leg and is a different measurement of a different question - see the note at the clock. */
import { routeMetres } from './astar-route.mjs';
function worldProbe() {
  try {
    const w = window.__foot && window.__foot.game && window.__foot.game.world;
    return (w && typeof w.solid === 'function') ? w : null;
  } catch (e) { return null; }
}
/* true = clear, false = something solid in the way, null = could not be sampled */
function lineClear(w, ax, az, bx, bz, r) {
  if (!w) return null;
  const L = Math.hypot(bx - ax, bz - az);
  if (!(L > 1e-6)) return true;                    /* a zero-length line is clear by definition */
  const n = Math.ceil(L / PROBE_STEP);
  if (n > PROBE_MAX) return null;                  /* past the cap: unjudged, not clear */
  try {
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (w.solid(ax + (bx - ax) * t, az + (bz - az) * t, r == null ? PROBE_R : r)) return false;
    }
    return true;
  } catch (e) { return null; }
}
/* THE WAY ROUND, MEASURED. A grid search over ground the auto can occupy, so the number the
   plate prints is the length of a route that was walked cell by cell, not a guess at one. It
   only runs when the straight line is blocked, and the caller caches it. */
/* 0.8, AND IT WAS TRIED AT 1.75 AND PUT BACK. The argument for 1.75 was that the sampler should
   measure the auto the way the fare's router does. Measured on five carries, it does not work:
   this sampler tests CELL CENTRES on a 3 m grid, so a polyline of free centres can still connect
   two centres through ground a 1.75 m body does not fit - the re-measure from the auto's own
   position refused 6 and 7 times running on fares 2, 4 and 5, at positions the drawn line had
   just put the auto in. A radius of 1.75 is the FARE-PRICING measure (measureRoad), not a claim
   about where a car can be, and the two questions are now kept apart: this constant answers
   "can I get from here to there", measureRoad answers "how long is this fare". */
export const ROUTE_CELL = 3, ROUTE_R = 0.8, ROUTE_NODES = 1200;
function routeAround(w, px, pz, ex, ez, cap) {
  if (!w) return null;
  try {
    const C = ROUTE_CELL;
    const sx = Math.round(px / C), sz = Math.round(pz / C);
    const gx = Math.round(ex / C), gz = Math.round(ez / C);
    const free = new Map();
    const isFree = (x, z) => {
      const k = x + ',' + z;
      let v = free.get(k);
      if (v === undefined) { v = !w.solid(x * C, z * C, ROUTE_R); free.set(k, v); }
      return v;
    };
    if (!isFree(gx, gz)) return null;
    const h = (x, z) => Math.hypot(x - gx, z - gz) * C;
    /* a small binary heap: the first version scanned the open list for the smallest f, which
       cost 47 ms on a blocked leg with no way round. A frame cannot spend that. */
    const heap = [];
    const push = (n) => {
      heap.push(n); let i = heap.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break;
        const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last; let i = 0;
        for (;;) { const l = i * 2 + 1, r = l + 1; let m = i;
          if (l < heap.length && heap[l].f < heap[m].f) m = l;
          if (r < heap.length && heap[r].f < heap[m].f) m = r;
          if (m === i) break; const t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m; }
      }
      return top;
    };
    const start = { x: sx, z: sz, g: 0, f: h(sx, sz), p: null };
    push(start);
    const seen = new Map([[sx + ',' + sz, start]]);
    const N8 = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.4142],[1,-1,1.4142],[-1,1,1.4142],[-1,-1,1.4142]];
    /* NO DETOUR WORTH MORE THAN 2.2x THE STRAIGHT LINE IS PRINTED. Past that the plate says
       nothing about corners rather than sending him on a lap, and the bound is what keeps the
       search cheap when the drop really is walled in. */
    const gCap = (cap || Infinity) * 2.2;
    let best = null, steps = 0;
    while (heap.length && steps++ < ROUTE_NODES) {
      const cur = pop();
      if (cur.g > gCap) break;
      if (cur.x === gx && cur.z === gz) { best = cur; break; }
      for (const [dx, dz, w8] of N8) {
        const nx = cur.x + dx, nz = cur.z + dz;
        if (Math.abs(nx - sx) > 70 || Math.abs(nz - sz) > 70) continue;
        if (!isFree(nx, nz)) continue;
        /* no cutting a corner between two solid cells */
        if (dx && dz && (!isFree(cur.x + dx, cur.z) || !isFree(cur.x, cur.z + dz))) continue;
        const g = cur.g + w8 * C;
        const k = nx + ',' + nz;
        const prev = seen.get(k);
        if (prev && prev.g <= g) continue;
        if (g > gCap) continue;
        const node = { x: nx, z: nz, g, f: g + h(nx, nz), p: cur };
        seen.set(k, node); push(node);
      }
    }
    if (!best) return null;
    const pts = [];
    for (let n = best; n; n = n.p) pts.push([n.x * C, n.z * C]);
    pts.reverse();
    pts.push([ex, ez]);
    /* the polyline is re-probed at the same 0.75 m spacing before it is believed: a cell grid
       that lets a segment clip a corner is not a route, and this is the check that says so */
    let metres = Math.hypot(pts[0][0] - px, pts[0][1] - pz);
    let ax = px, az = pz;
    for (const [bx, bz] of pts) {
      if (Math.hypot(bx - ax, bz - az) < 1e-6) continue;   /* the goal cell and the drop can be one point */
      if (lineClear(w, ax, az, bx, bz) !== true) return null;
      metres += Math.hypot(bx - ax, bz - az); ax = bx; az = bz;
    }
    /* THE STAIRCASE IS THE GRID, NOT THE STREET. A* returns one point per 3 m cell, so a diagonal
       street comes back as a zigzag and the disc drew it as one - a wobbly ladder where the
       street is straight. Dropping points by angle was not enough: a staircase turns 45 degrees
       at every rung, so nothing qualified as collinear. What is dropped here is any point the
       path can see PAST - if the segment from the last kept point to a later one probes clear,
       every point between them is a rung and goes. The line stays the path it measured, it just
       stops drawing the grid. */
    const simp = [pts[0]];
    let k = 0;
    while (k < pts.length - 1) {
      let j = Math.min(pts.length - 1, k + 10);
      while (j > k + 1 && lineClear(w, pts[k][0], pts[k][1], pts[j][0], pts[j][1]) !== true) j--;
      simp.push(pts[j]); k = j;
    }
    const turn = turnOf(simp, px, pz);
    return { metres, turn, pts: simp };
  } catch (e) { return null; }
}

/* THE TURN, NOT THE FIRST METRE. Two earlier tries were wrong and both by running them: the
   first took the point 6 m along, which on a route that starts straight is AHEAD - a word that
   names no turn; the second took the point where the route left the straight bearing, and a
   corner 60 m ahead with a 12 m offset is only 11 degrees off it, so that named nothing either.
   A turn is a change of heading, so it is read off the route itself: the first corner where the
   heading changes by more than 40 degrees, and the side from the same cross product the compass
   uses, so TURN LEFT here means the same left as LEFT there.
   ONE RULE, TWO CALLERS: the measured route uses it, and so does the polyline job.route() hands
   the minimap, so the line on the disc and the word on the plate cannot name different turns. */
function turnOf(pts, px, pz) {
  for (let i = 1; i < pts.length; i++) {
    const ax0 = pts[i - 1][0] - (i - 1 ? pts[i - 2][0] : px), az0 = pts[i - 1][1] - (i - 1 ? pts[i - 2][1] : pz);
    const bx0 = pts[i][0] - pts[i - 1][0], bz0 = pts[i][1] - pts[i - 1][1];
    const la = Math.hypot(ax0, az0), lb = Math.hypot(bx0, bz0);
    if (la < 1e-6 || lb < 1e-6) continue;
    const ang = Math.acos(Math.max(-1, Math.min(1, (ax0 * bx0 + az0 * bz0) / (la * lb)))) * 180 / Math.PI;
    if (ang <= 40) continue;
    const cross = (ax0 / la) * (bz0 / lb) - (az0 / la) * (bx0 / lb);
    return cross > 0 ? 'TURN RIGHT' : 'TURN LEFT';
  }
  return '';
}

export function createJob({ shop, customer, patience = 60, fare = 12, holdOrder = 1.2, holdGive = 0.8 }) {
  const st = {
    phase: 'toShop',
    t: 0,
    dist: 0,
    hold: 0,          /* 0..1 of the current hold */
    left: patience,   /* the job clock, which is the fare's patience - the overhead is inside it */
    patience,
    cold: false,
    /* SECONDS, NOT METRES. This is the fare clock for the carry - it accumulates sim once a tick -
       and its name reads like a distance, which is exactly how it cost two agents a morning: the
       build critic sampled it on 85 while the car sat still and got 0.025 "m" per frame, and the
       drive test sampled the same field on a real fare and got a flat 12.298. Both readings were
       true of this field and neither was a distance. The metres are carriedDist, one line down;
       the floor, the refusal and the DRIVE ON counter all read that one. Rename this to
       carriedSeconds only when nothing outside the file samples it by name - the drive test and the
       critic both do, today. */
    carriedFor: 0,
    fareT: 0,         /* seconds since this fare started, which is when its clock starts */
    repeat: false,    /* a repeat visit pays the dish and no bonus - set by the chain at the serve */
    speed: 0,
    stopHeld: 0,
    noDrop: false,    /* a fare whose drop could not be found: refused, never silently re-used */
    box: false,       /* the hot box: the job's own copy, so the clock has one writer */
    tooShort: false,  /* stopped at the table without having carried the food there */
    startedAt: 0,
    lostAt: 0
  };

  /* the words belong to the dish, not to the mechanic: ice cream does not go cold, it melts,
     and the player learns on that job that the clock is about the food */
  let word = (shop && shop.verb) || 'cold';
  let orderLine = (shop && shop.orderLine) || '';
  /* THE PINNED CLOCK, AND WHY THE CLOCK IS ALLOWED TO BE AN INPUT AGAIN. Everything below
     derives the clock from the carry because a typed patience was this project's recurring
     defect - two numbers, one measured and one guessed. But the chain authors its clocks from
     the metres it MEASURED, and a chain clock is not a guess: it is a designed number for a
     designed fare. So a pin is allowed to win, exactly once per fare, and only through
     setPatience. It is cleared by setCustomer and by retarget, because a pin belongs to one
     fare and a new drop must never inherit the last one's clock - that is the same class of
     stale-value bug as a drop-less fare keeping the previous destination.
     The box still scales it: a hot box doubles the clock whether the clock was derived or
     pinned, which is the one place a fare's clock may legitimately move after it is set. */
  let pinned = 0;
  /* THE SETTLEMENT IS COMPUTED ONCE PER FARE AND THEN READ BY EVERYONE. The card is written by
     chain.js when the chain serves, and the chain serves a frame BEFORE index calls handOver()
     (index's frame loop runs BANDRA_CARDS.frame at ~2277 and job.handOver() at ~2297), so a bill
     computed on demand would answer twice about one fare with two different clocks - and the
     card would print a bonus for a dish the hand-over had not yet graded. Latching it here is
     what makes the card's FARE and the slip's FARE the same number by construction rather than
     by both callers being careful. Cleared where the fare is: setCustomer and retarget. */
  let settled = null;
  /* THE PIN CAN ALSO CARRY METRES, AND METRES ARE WHAT THE PLAN ACTUALLY KNOWS.
     phase2 pins a clock today with setPatience(patienceFor(id, f1.carry_m)) - seconds computed
     from an authored metre number - and because it runs last it overwrites the recompute. That
     made the A* invisible on every generator fare. So a pin may now carry METRES and the job
     converts, because the job is the only place that knows both the dish table and the road:
     one writer of seconds, which is the property that has been right all night.
     pinnedM is the plan's number and is used only when the A* cannot measure. */
  let pinnedM = 0;
  /* the road for the CURRENT fare, measured once when the drop is set. 0 means "not measured",
     and every reader must treat that as a decision to make rather than a distance. */
  let roadDrive = 0;
  /* the pavement metres on the line roadDrive was measured on, so the clock can price them */
  let roadPavM = 0;
  /* THE HELD ROUTE (R3). The carry is measured ONCE at arm, from the shop to the drop, at the
     auto's radius - the same measurement the clock is priced on. The plate's number and its
     word are read off THIS line, not off a route recomputed from the car every frame, because
     a route recomputed from a moving, turning car changes when the car turns: measured on 109,
     RIGHT at 0, 30 and 90 degrees off the bearing and AROUND at 60 and 120, and 0.1 m of creep
     re-planned a leg from 51.9 m / 16 points to 53.0 m / 15 points and moved the first segment
     13.6 degrees. A held line cannot do either, because neither the heading nor the position
     enters the choice of route.
     IT IS THROWN AWAY, NOT REPAIRED, on the three things that invalidate it: a new fare
     (retarget, setCustomer, a new shop - the same rule the clock follows where it clears
     pinned, pinnedM and roadDrive), a deviation past HELD_MAX_DEV, and a fresh measurement.
     A held route measured against the map knows nothing about what is on it now, so the
     deviation test is the one that matters: 4 m is a little over one 2.5 m lattice cell and
     well under a street width, so it fires when he has taken another street rather than when
     he drifted across his own lane. */
  let heldRoute = null;
  const HELD_MAX_DEV = 4;
  const d = (px, pz, q) => Math.hypot(px - q.x, pz - q.z);
  /* MUST EQUAL chain.js CHAIN.radius. 7 m from the STAND, not the fascia: the stand is the anchor
     chain.js's faceDist and index's doorPoint agree on, and on BDR-068 the fascia is 4.27 m from
     its own stand - so a radius quoted against the fascia is a different circle. */
  const ORDER_BAND = 7.0;
  /* THE FARE IS DRIVEN, SO THE VERB IS A STOP AND NOT A HOLD.
     The band is the door's own serve_r (see below), the same field chain.js serves inside, so
     "inside the ring" and "the chain will serve" can never disagree. STOP_V 1.0 m/s is under a walking pace: a car crossing the ring at any
     driving speed cannot satisfy it, and lifting off the throttle reaches it from a crawl in
     about a second. STOP_HOLD_S 0.2 is in REAL seconds, because it is a duration the player
     spends: a one-frame dip to zero speed must not count as a stop, and a slow phone must not
     have to hold still for five times as long.

     NO PRESS IS REQUIRED, AND THAT IS THE DESIGN RATHER THAN A GATE LEFT OPEN. The phase
     advances on the STOP alone - seated, inside the door's own serve_r, at or under 1 m/s,
     for 0.2 real seconds - so the plate's PICK UP THE ... names what the stop does, not a
     button he has to find. Seen on a live build and written down here so it is not read as a
     bug: the plate said PICK UP THE CRISP PRAWN TEMPURA ROLL, the auto came to rest inside the
     band, and the phase went toShop -> ordering -> carrying with no card press. What the gate
     refuses is still a rolling pass (any driving speed is over 1 m/s) and a car with nobody in
     the seat, and both of those are tested. */
  /* THE BAND IS PER DOOR AND IT COMES FROM THE DOOR, not from this file. A 7 m constant was
     correct on foot and became unreachable the moment the verb moved into a vehicle: measured
     on the live build, collision settles the auto 8.59 m from Bora Bora's fascia, so a 7 m
     band could never be entered and the phase simply never advanced - no error, no card. The
     anchor is now the STAND (chain.js faceDist and index's doorPoint agree), where the auto's
     closest approach is about 3 m, so 7.0 m is a band a car can actually enter. A door may
     still carry its own serve_r; the fallback is 7.0.
     The field is serve_r on the door, written by collect/doors-linking.js, and chain.js reads
     the same field, so the stop band and the serve radius cannot disagree. A door with no
     probed value gets the named 7.0 m fallback. */
  const SERVE_R_FALLBACK = 7.0;
  const near2 = (p, x, z) => p && Math.abs(p[0] - x) < 0.02 && Math.abs(p[1] - z) < 0.02;
  const doorOf = () => {
    try {
      const ds = window.__doors || [];
      for (let i = 0; i < ds.length; i++) {
        const d = ds[i];
        if (!d) continue;
        if (near2(d.stand, shop.x, shop.z) || near2(d.fascia, shop.x, shop.z)) return d;
      }
    } catch (e) {}
    return null;
  };
  const serveR = () => {
    const d = doorOf();
    return (d && d.serve_r != null) ? d.serve_r : SERVE_R_FALLBACK;
  };
  /* THE RING IS ONE RULE READ TWICE, NOT TWO RULES. Seated it is the car's own 7.0 m - every driven
     fare measured today was measured against that and it does not move. ON FOOT it is 3.6 m, the
     middle of the 3.4 to 4.0 pad the walk was specified with, so a player covers about 3 m from a
     good park and 6 from a lazy one and the distance is his choice. With 7.0 on both the walk was
     optional-short: a careful park left under a metre and the flat 15 paid for a beat he never
     performed. NO DOOR CARRIES serve_r TODAY - the fallback does the job for all sixteen - so this
     is also the first place a venue could ever ask for its own ring. */
  /* THE FLAT WAS COSTED AGAINST A 3.6 m WALK AND THE WORST LEGAL PARK LEAVES 3.4 m, so the budget
     has 0.26 s of headroom. IF ANYONE PUTS THIS RING UNDER 3.0 THE WALK SHORTENS AND THE FLAT MUST
     COME DOWN WITH IT, or the slack quietly grows by a second a fare and nobody notices until the
     bonus starts paying for itself. */
  const ON_FOOT_RING = 3.6;
  const ring = () => (inSeat() ? serveR() : Math.min(serveR(), ON_FOOT_RING));
  const STOP_V = 1.0, STOP_HOLD_S = 0.2;
  /* ONE QUESTION, ONE ANSWER. This was inCar(), the same test as inSeat() with the OPPOSITE
     default - inCar failed OPEN, inSeat fails CLOSED - and the plate's GET BACK IN THE AUTO
     guard read the open one. On a build where game.state is missing or renamed, the plate said
     nothing while all six gates refused: the player sits at a counter that will not serve, with
     a plate that invites the stop and never says why. THE DEFAULT IS CLOSED, and it is written
     here once: a stop verb that fires without a confirmed seat is a rolling stop, which is the
     defect this whole family of tests exists to kill. Keep the name inCar for the callers that
     read as English, but there is only one implementation and it is this one. */
  function inSeat() {
    try {
      const g = window.__foot && window.__foot.game;
      if (!g) return false;
      if (g.state == null) return false;      /* no state is not a seat */
      return g.state === 'DRIVING' && !!g.world && !!g.world.car;
    } catch (e) { return false; }
  }
  const inCar = inSeat;
  /* THE WALK IS ADDITIVE, NOT A REPLACEMENT. Every gate below used to demand a seat, and on foot
     none of them could fire - so an exit during a fare left the phase stuck in carrying with the
     dish aboard, the clock running and the plate saying GET BACK IN THE AUTO. The seat test was
     doing two jobs: "is he in the auto" and "has he stopped". They are two questions.
       atRing  - close enough to the live end of the fare to serve it, seat or no seat.
       stopped - in the seat: under STOP_V. On foot: always true, because a walker is stopped by
                 definition and the pad is a distance test. The car cannot serve from motion
                 because it still has to pass the seat test AND STOP_V together. */
  function atRing(px, pz, r) {
    try {
      const end = (st.phase === 'carrying' || st.phase === 'handing') ? customer : shop;
      if (!end || px == null || pz == null) return false;
      return Math.hypot(px - end.x, pz - end.z) <= r;
    } catch (e) { return false; }
  }
  /* THE WALK IS SHIPPED DORMANT - see WALK_FARE in index.html, which is the one writer of this value.
     With it false the gates are 137's again: a fare can only be served from the seat, so an on-foot
     player mid-fare cannot advance a phase and the exit stays shut for the whole fare. The on-foot
     branches below are written and stay written; they are just unreachable until the flag is on. */
  let walkFare = false;
  function canServe() { return inSeat() ? (st.speed <= STOP_V) : walkFare; }
  /* THE VERB AND THE GATE READ ONE EXPRESSION. The plate invited STOP HERE anywhere inside the
     ring - it tested atRing() against ring() itself - while the carrying advance demanded 0.6 m
     more than that, so on foot there was a band inside the ring where the plate named a stop the
     fare would not honour: a word and a threshold, which is the fault this build keeps paying for.
     At 7.0 m that band was 8 per cent of the ring; at 3.6 m it is 17, so the walk made it worse.
     The counter takes a fare AT the ring (its advance has always been st.dist <= ring()), the
     table takes it 0.6 m inside - the same 0.6 the exit already uses, so there is still one
     radius constant. Read by the advance and by the plate, so they cannot drift apart again. */
  function atTable() { return st.dist != null && st.dist <= ring() - 0.6; }
  function stopHere() {
    return (st.phase === 'toShop' || st.phase === 'ordering')
      ? (st.dist != null && st.dist <= ring())
      : atTable();
  }
  /* WHICH WAY THE TARGET IS, IN THE WORDS A DRIVER USES. */
  /* THE SAME ANGLE, KEPT FOR THE PLATE'S ARROW. directionTo already computes the signed bearing
     and spends it on three words; this is that number, published beside the word so the plate can
     draw it instead of only naming it. Null whenever the word is not a bearing (no target, no
     movement, a throw) so a stale angle can never be drawn under a fresh word. */
  let lastBear = null;
  function directionTo(px, pz, t) {
    lastBear = null;
    try {
      if (!t) return '';
      /* ONE SOURCE, AND IT IS THE VIEW. This read the chase camera's world forward, was moved to
         the auto's own heading for one build because the camera is damped - measured then, auto
         parked at one pose, the camera's horizontal forward went 105.1 to 76.1 deg in 1.2 s, a
         29 deg swing straight through the 25 deg AHEAD boundary - and that fix left two sources.
         At the spawn the car carried heading 0 while the player and the camera faced -89 deg, so
         the plate said BEHIND LEFT and the minimap drew the pin behind, for a shop 53 deg LEFT of
         what the player was looking at: two surfaces agreeing with each other and both disagreeing
         with the view. The bearing is measured from the camera again, in every state - on foot, at
         the spawn and while driving - so there is one forward and it is the one on screen. The
         parked swing is measured on this build and reported beside the change; if it returns, the
         input gets smoothed, not re-sourced. The auto's heading stays only as a fallback for a
         first paint whose camera matrix is not up yet. */
      let fx = null, fz = null;
      try {
        const g0 = window.__foot && window.__foot.game;
        const e = g0 && g0.cam && g0.cam.camera && g0.cam.camera.matrixWorld &&
          g0.cam.camera.matrixWorld.elements;
        if (e) { fx = -e[8]; fz = -e[10]; }
      } catch (e) { fx = null; }
      if (fx == null || (fx === 0 && fz === 0)) {
        const c = window.__foot && window.__foot.game && window.__foot.game.world && window.__foot.game.world.car;
        if (c && typeof c.heading === 'number' && isFinite(c.heading)) {
          fx = Math.sin(c.heading); fz = -Math.cos(c.heading);
        }
      }
      const L = Math.hypot(fx, fz); if (!L) return '';
      fx /= L; fz /= L;
      const dx = t.x - px, dz = t.z - pz, dl = Math.hypot(dx, dz);
      if (!dl) return '';
      const dot = (fx * dx + fz * dz) / dl;
      const cross = fx * (dz / dl) - fz * (dx / dl);
      const ang = Math.atan2(cross, dot) * 180 / Math.PI;
      /* FOUR WORDS, AND A FACT RATHER THAN AN INSTRUCTION. The slot says where the target is
         relative to the car's nose - AHEAD, RIGHT, LEFT, BEHIND - and never what to do with the
         wheel; the verb lives in the instruction line, which already carries verbs. The old words
         were TURN RIGHT / TURN LEFT / TURN AROUND, and AROUND was printed for anything from 60 to
         180 degrees off the bearing: a player who obeyed it turned round when the drop was sixty
         degrees to one side, and the playthrough's driver did exactly that and drove into
         buildings on every long carry.
         MONOTONIC BY CONSTRUCTION: a sweep of the heading in 15 degree steps gives AHEAD to 25,
         RIGHT (or LEFT on the other side) to 70, BEHIND past that. There is no band that returns
         to an earlier word, which is what the sweep on 109 found the routed word doing. */
      /* THE BANDS ARE 25 AND 120, NOT 25 AND 70. Narrowing the outer band to 70 made BEHIND start
         at 75 degrees, so at 75, 90, 105 and 120 - where the drop is BESIDE the car - the plate said
         BEHIND. The order test passed the whole time: monotonic is necessary and not sufficient,
         and an acceptance test that only checks order would have shipped this. BEHIND now means
         behind rather than "past a quarter turn". */
      lastBear = Math.round(ang * 10) / 10;
      const a = Math.abs(ang);
      if (a <= 25) return 'AHEAD';
      if (a <= 120) return ang > 0 ? 'RIGHT' : 'LEFT';
      /* BEHIND HAS A SIDE. "BEHIND" alone tells the player the shop is somewhere behind him and
         nothing else, so he has to guess which way to come round - and behind is exactly where a
         first fare starts when the spawn points the wrong way. The side comes from the same sign
         of the same angle that gives RIGHT and LEFT, so the word cannot disagree with the band
         next to it. */
      /* DEAD ASTERN HAS NO SIDE. At |ang| within 5 degrees of 180 the cross product is a zero, so
         the side flips frame to frame and a drop exactly behind prints BEHIND RIGHT and BEHIND
         LEFT alternately - a word that changes while the player is parked. */
      if (a > 175) return 'BEHIND';
      return ang > 0 ? 'BEHIND RIGHT' : 'BEHIND LEFT';
    } catch (e) { return ''; }
  }

  /* THE LIVE LEG, AND WHETHER IT CAN BE TAKEN STRAIGHT. The plate asks every frame and the
     search for a way round costs a few hundred probes, so the answer is cached: the straight
     test runs at most every 0.25 s, the search at most once a second, and both are thrown away
     when he has moved 3 m or the end of the leg has changed. */
  let legCache = null;
  let lastRoutePts = null;   /* the polyline the last routed leg was measured along */
  /* the length of the drive to the live leg's end, when the straight line is blocked */
  function routedMetres() {
    const l = legBlocked(lastPx || 0, lastPz || 0);
    return l && l.metres != null ? l.metres : null;
  }
  /* DRIVING AWAY IS A FACT THE ANGLE CANNOT SEE. A car pointing 20 degrees off the bearing while
     reversing down the street reads AHEAD by the angle and is going the wrong way. st.dist rising
     over the last second is that fact, and it prints BEHIND whatever the angle - it releases as
     soon as the climb stops, because a car that has stopped moving away is not being told
     anything by this. */
  /* THE ACTION IS SILENT OUT OF RANGE, AND THAT IS THE COMMONEST MOMENT IN THE GAME: he presses
     it and nothing happens. The message fires on the PRESS EDGE, only when he is outside the
     release threshold - serveR() + 0.6, the same hysteresis edge the ordering and handing blocks
     use - so the message and the phase transition can never disagree about where the ring is. It
     latches on the press and clears on the release, so a held thumb produces one message, and it
     holds for 1.2 s, the same span as holdOrder. */
  let refuseUntil = 0, refuseText = '';
  function refuseNow() {
    if (!(st.phase === 'toShop' || st.phase === 'carrying')) return;
    /* ring(), not serveR(): the refusal says "get closer" only when he is OUTSIDE the pad he can
       actually serve from, which on foot is 3.6, not 7.0. Reading serveR here told a walker 5 m from
       the table that he was already close enough. */
    if (st.dist == null || st.dist <= ring() + 0.6) return;   /* inside the live pad, or its band */
    if (st.stopHeld > 0 || latched) return;                     /* the phase is already advancing */
    refuseUntil = realS() + 1.2;
    refuseText = st.phase === 'toShop' ? 'GET CLOSER TO THE COUNTER' : 'GET CLOSER TO THE CUSTOMER';
  }
  const refusing = () => realS() < refuseUntil;

  let awayAt = 0, awayDist = null, awayRiseAt = 0, awayRising = false;
  /* THE CAR'S POSITION NOW, read at the moment the plate is built rather than remembered from the
     last tick. Falls back to the last tick's pair when the world is not up, which is the only case
     where there is nothing better to read. */
  function livePx() {
    try { const c = window.__foot && window.__foot.game && window.__foot.game.world && window.__foot.game.world.car;
          return (c && typeof c.x === 'number') ? c.x : (lastPx || 0); } catch (e) { return lastPx || 0; }
  }
  function livePz() {
    try { const c = window.__foot && window.__foot.game && window.__foot.game.world && window.__foot.game.world.car;
          return (c && typeof c.z === 'number') ? c.z : (lastPz || 0); } catch (e) { return lastPz || 0; }
  }
  function risingAway() {
    const now = realS();
    if (!awayAt || now - awayAt >= 0.25) {
      const d = st.dist || 0;
      if (awayDist != null && d > awayDist + 0.5) { awayRising = true; awayRiseAt = now; }
      awayDist = d; awayAt = now;
    }
    if (awayRising && now - awayRiseAt > 1.0) awayRising = false;
    return awayRising;
  }
  /* WHERE HE IS ON THE HELD LINE, AND HOW FAR IS LEFT ALONG IT. Projection onto the polyline,
     returning the remaining length, the perpendicular deviation that decides staleness, and the
     segment he is standing on - which is the one the word is read from. */
  function heldInfo(px, pz){
    if (!heldRoute || !heldRoute.pts || heldRoute.pts.length < 2) return null;
    if (px == null || pz == null || !isFinite(px) || !isFinite(pz)) return null;
    const pts = heldRoute.pts;
    let best = null, run = 0;
    for (let i = 1; i < pts.length; i++){
      const ax = pts[i-1][0], az = pts[i-1][1], bx = pts[i][0], bz = pts[i][1];
      const dx = bx - ax, dz = bz - az, L2 = dx*dx + dz*dz;
      const L = Math.sqrt(L2);
      const t = L2 > 1e-9 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2)) : 0;
      const qx = ax + dx * t, qz = az + dz * t;
      const dev = Math.hypot(px - qx, pz - qz);
      if (!best || dev < best.dev) best = { i, t, dev, run, L, ax, az, bx, bz };
      run += L;
    }
    if (!best) return null;
    const along = best.run + best.L * best.t;
    return { remaining: Math.max(0, heldRoute.len - along), dev: best.dev,
             i: best.i, t: best.t, ax: best.ax, az: best.az, bx: best.bx, bz: best.bz };
  }
  /* THE WORD IS A TURN ON THE HELD LINE, NOT A BEARING. It is the first corner the held route
     asks him to take, read off the same points the disc draws, and it does not know the car's
     heading at all - so turning the wheel cannot change it. That is the whole point of R3: the
     three-headings-stationary test turns a bearing into RIGHT, LEFT and BEHIND at one position,
     because a bearing is a relation to the car and the car moved; a turn is a property of the
     road and does not. Where the route asks for no turn within the next stretch, there is no
     word rather than a made-up one. */
  function heldTurnWord(px, pz){
    if (!heldRoute || !heldRoute.pts) return '';
    const hi = heldInfo(px, pz);
    if (!hi) return '';
    /* THE POLYLINE IS RE-ROOTED AT THE CAR, AND THAT IS NOT COSMETIC. The held route is measured
       from the SHOP, so its first point is the shop and the segment at index 1 runs shop -> first
       corner. turnOf is written for a polyline that STARTS AT THE CAR: at i=1 it takes the
       incoming direction as pts[0] minus the car's position, so on a shop-rooted line it compares
       the car-pointing-back-at-the-shop vector against the first road segment and returns at that
       corner - the real first corner is never examined. Measured on a synthetic 170 m route with
       three bends: the shop-rooted word and the car-rooted word disagree for 110 m of the 170,
       and for the last 30 m the shop-rooted one still names a turn while the car drives straight
       at the door. So the points behind the segment he is on are dropped and the car's own
       position is prepended - the shape routeOf already builds, which is why the two words can be
       compared at all. */
    const pts = [[px, pz]];
    for (let k = hi.i; k < heldRoute.pts.length; k++) pts.push(heldRoute.pts[k]);
    /* KNOWN LIMIT, WRITTEN DOWN SO IT IS A DECISION AND NOT AN OVERSIGHT: the segment he is on is
       chosen by NEAREST PROJECTION, and near a corner that can pick the NEXT segment while he is
       still short of the vertex - so the corner he is about to turn is dropped and the one after
       it is named. The window scales with how far off the line he is: 0.75 to 1.0 m of it at 1 m
       of lateral error, 1.75 to 2.0 m at 2 m, 2.75 to 3.0 m at 3 m - at the auto's ceiling that is
       0.12 to 0.25 s per corner, and only while he is cutting or drifting.
       A nearest-segment projection cannot tell "about to turn" from "already turned"; only an
       arc-length position along the held line can. That is the change to make if this is ever
       worth closing, and it is a bigger one than it looks: the projection would have to carry a
       running arc length that survives re-measurement, which is the same shape as the deviation
       trigger and should be built with it rather than bolted on. */
    return pts.length > 1 ? turnOf(pts, px, pz) : '';
  }
  /* THE PAVEMENT, AS A COST RATHER THAN A WALL. world.pavementAt returns a height on a footpath
     and null on the road; the router multiplies a pavement cell's length by 3 so it prefers the
     road without ever making a door unroutable. Guarded because a world without the probe (an
     older build, a harness stub) must still route - it just routes the way it used to. */
  function pavProbe(w){
    if (!w || typeof w.pavementAt !== 'function') return null;
    return (x, z) => { const h = w.pavementAt(x, z); return h !== null && h !== undefined && h > 0.02; };
  }
  function legEnd() {
    if (st.phase === 'carrying' || st.phase === 'handing') return customer || null;
    return shop || null;
  }
  function legBlocked(px, pz) {
    const end = legEnd();
    if (!end || px == null || pz == null)
      return { sampled: false, straightBlocked: false, metres: null, dir: '' };
    const nowR = realS();
    if (legCache && legCache.ex === end.x && legCache.ez === end.z
        && Math.hypot(px - legCache.px, pz - legCache.pz) < 3
        && nowR - legCache.at < (legCache.metres != null ? 1.0 : 0.25)) return legCache;
    const w = worldProbe();
    /* the body that will drive it: the auto's footprint seated, a walker's on foot */
    const straight = lineClear(w, px, pz, end.x, end.z, inSeat() ? PROBE_R_CAR : PROBE_R);
    lastRoutePts = null;
    const out = { sampled: straight !== null, straightBlocked: straight === false, metres: null, dir: '',
                  px, pz, ex: end.x, ez: end.z, at: nowR };
    if (straight === false) {
      /* A TURN, NOT A COMPASS WORD. The route is a real polyline over ground the auto can take,
         its length is measured along it, and the word in the direction slot names the first
         turn on it - so the plate shows a distance that is not the straight line and a
         direction that says which way to go, rather than AROUND THE CORNER on its own. */
      /* THE PLATE READS THE A*, NOT THE SAMPLER. routeAround() rounded the GOAL to a 3 m cell
         and refused when that cell's centre was solid, which is exactly Persian Darbar and
         Dessertaria - so on those legs the plate printed BLOCKED with no distance while a
         working router sat in the file pricing only the clock. routeMetres() snaps BOTH ends to
         the nearest free cell, so it answers where routeAround refused, and it returns null
         rather than a fallback: a null here leaves metres null and the plate prints no number,
         which is the behaviour the whole plate rework exists to protect.
         Cost is 1.2 to 4.8 ms a leg, so the cache above (3 m of travel, 1.0 s on success,
         0.25 s on failure) is what keeps it off the frame budget - do not call it per frame. */
      const trace = {};
      let routed = null;
      try {
        routed = routeMetres((x, z, r) => w.solid(x, z, r), [px, pz], [end.x, end.z],
                              { radius: 1.75, trace, pavement: pavProbe(w) });
      } catch (e) { routed = null; }
      if (routed != null && trace.path && trace.path.length > 1) {
        const pts = trace.path.slice();
        pts.push([end.x, end.z]);        /* the returned length already includes this last segment */
        out.metres = routed;
        out.dir = turnOf(pts, px, pz) || '';
        lastRoutePts = pts;
      } else {
        lastRoutePts = null;
      }
    }
    legCache = out;
    return out;
  }

  /* ONE POLYLINE, ONE ANSWER. The plate and the disc both read this, and the turn word is read
     off the same points the disc draws - the first version took the turn from the polyline as it
     was MEASURED, while the disc drew it from the current position, and a frame came back with
     the plate saying TURN RIGHT over a route that left the dot to the left. Two views of one
     measurement is only true if it is one measurement. */
  /* WHERE HE IS NOW, not where the last tick left him. lastPx is one frame old in normal play,
     but on a heavy frame - or a harness that steps the world without the loop - it is metres
     old, and the first version of routeOf() started the drawn line there. The map centres on
     the car; the line has to start from the same place or the first segment is an artefact
     pointing somewhere he never was. */
  function hereNow() {
    try {
      const g = window.__foot && window.__foot.game;
      const c = g && g.world && g.world.car;
      const pl = (g && g.state === 'DRIVING' && c) ? c : (g && g.player);
      if (pl && isFinite(pl.x) && isFinite(pl.z)) return [pl.x, pl.z];
    } catch (e) {}
    return [lastPx == null ? 0 : lastPx, lastPz == null ? 0 : lastPz];
  }
  function routeOf() {
    if (!(st.phase === 'toShop' || st.phase === 'ordering' || st.phase === 'carrying' || st.phase === 'handing'))
      return null;
    const end = legEnd();
    if (!end) return null;
    const here = hereNow();
    const hx = here[0], hz = here[1];
    const leg = legBlocked(hx, hz);
    let pts;
    if (leg.metres != null && lastRoutePts && lastRoutePts.length > 1) {
      /* THE STORED LINE STARTS WHERE IT WAS MEASURED, and he has moved since. Replacing only the
         first point left a two-metre hop backwards as the opening segment - which then became
         the "first turn" and put TURN RIGHT on the plate over a line that left the dot sideways.
         Every leading point still within 5 m of him is dropped, so the first segment drawn is a
         real leg of the route and the turn word is about a corner ahead of him. */
      const tail = lastRoutePts.slice(1);
      while (tail.length > 1 && Math.hypot(tail[0][0] - hx, tail[0][1] - hz) < 5) tail.shift();
      pts = [[hx, hz]].concat(tail);
    } else {
      pts = [[hx, hz], [end.x, end.z]];
    }
    const measured = leg.metres != null;
    /* THE FIRST LEG CAN BE BEHIND HIM. A route that leaves west from a car facing east is not a
       right turn, it is "you are pointing the wrong way" - and the compass word the plate uses
       for the un-routed leg already knows how to say that, so it is asked first and the route's
       own corner only speaks when the way out is not backwards. */
    const first = pts.length > 1 ? { x: pts[1][0], z: pts[1][1] } : end;
    const compass = directionTo(hx, hz, first);
    /* THE SAME ANGLE THE PICKUP LEG DRAWS. This leg's word comes from the router's turn, which is
       a lossy copy of an angle the plate can simply draw - so the bearing to the first point of the
       route is kept here and published beside the word. One objective, one bearing, whichever leg
       is live: the shop before the pickup, the dropoff after it. */
    const compassBear = lastBear;
    return { pts, end: { x: end.x, z: end.z }, measured,
             straightBlocked: !!leg.straightBlocked, sampled: !!leg.sampled,
             metres: measured ? leg.metres : Math.round(Math.hypot(end.x - hx, end.z - hz)),
             /* THE WORD IS THE BEARING'S, NOT THE ROUTER'S TURN. turnOf returns the next corner
                of the polyline, which is a different quantity from the angle to the target, and
                publishing both put a word on the plate that contradicted the arrow beside it. */
             dir: compass,
             bear: compassBear };
  }

  /* WHICH CLOCK A DURATION BELONGS TO IS DECIDED BY WHO SPENDS IT, and this block is the
     correction of a comment that was true when it was written and false by 12p. It used to
     say "every duration here is read off performance.now()" - and then the whole file was
     moved onto worldT, which reads correct at the top and is wrong at line 53. Every duration
     the PLAYER spends is wall time (realS): the order hold, the give hold, the press and the
     release bookkeeping, the decay when the thumb lifts. Every duration the WORLD spends is
     the world's clamped step (nowS/worldT): the dish going cold, the spill meter, the carry.
     The dish has to keep pace with the legs, and the legs are integrated on the clamped step,
     so 60 s of patience buys the same metres at any frame rate - measured: 96 m at 1.6 m/s
     and 150 m at 2.5 m/s, identical at sim steps 0.05, 1/60 and 1/144. The thumb is the
     opposite: it must cost the same real seconds on a phone at 60 fps as on a box at 1.4,
     and measured it now does - 0.833 of the ring per wall second, a 1.20 s span, at 1.40 fps
     and at 2.27 fps.
  /* TWO CLOCKS, AND WHICH ONE A NUMBER BELONGS TO IS THE WHOLE DECISION.
     worldT advances by the frame's clamped step, which is the same step movement is
     integrated with. realS() is the wall clock. Putting a thumb on worldT was wrong and it
     was wrong at both ends: index.html clamps dt to 50 ms, so at 2.5 fps worldT advances
     0.125 s per real second and a 1.2 s hold became 9.6 s of holding - the ring read 33 per
     cent after 3.5 s and a player let go, while on a phone at 60 fps the same hold filled in
     1.2 s. A duration the PLAYER spends is real seconds: the hold, its decay, the latch.
     A duration the WORLD spends - the dish going cold - is world seconds, because it is a
     race against distance and distance is integrated in world seconds, so 60 s of patience
     buys the same metres at any frame rate. */
  let worldT = 0;
  const nowS = () => worldT;                                   /* world seconds: the dish clock */
  const realS = () => (typeof performance !== 'undefined' && performance.now
    ? performance.now() : Date.now()) / 1000;                  /* wall seconds: the thumb */
  let holdSec = 0;       /* how long the thumb has been down in this phase */

  let pressAt = 0, pressHold = 0, releaseAt = 0;   /* the hold is measured from the press */
  let lastPx = null, lastPz = null, prevSpeed = 0;
  let lastHits = null;   /* the world's impact counter, as of the last tick */
  let prevCarSpeed = null;   /* the auto's own speed last tick, before any bump took 60 per cent of it */
  let latched = false;   /* the hold reached the top at some instant, even between two frames */
  let spanNow = 0;       /* the span of the hold that is live, so a release can judge it */
  let stopSince = 0;     /* the wall instant the car first satisfied the stop, 0 if it is not */
  st.startedAt = realS();  /* the fare's identity, unique per fare, for the ledger's dedupe */

  function holdValue(span) {
    const now = realS();
    if (st.holding) {
      const v = pressHold + Math.max(0, now - pressAt);
      /* A HOLD CAN BE COMPLETED BETWEEN TWO FRAMES. At 3 fps the press can begin and end
         inside one frame gap, and a hold read only at frame time then never reads 1 -
         the player did the thing and the game did not see it. Once the press has lasted
         the span, it stays done. */
      if (v >= span) latched = true;
      return v;
    }
    const base = Math.min(span, pressHold + Math.max(0, releaseAt - pressAt));
    return base - Math.max(0, now - releaseAt);        /* letting go costs you */
  }
  /* ONE TONE, AND THE QUIETEST SOUND IN THE GAME. Short, flat, descending - a lid going
     onto a pot, not a buzzer. Its own context, made lazily on first use and resumed on the
     next pointer event if the browser started it suspended; bandra-audio.mjs belongs to
     another writer and is frozen, so this does not reach into it. */
  let actx = null;
  function coldTone() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!actx) actx = new AC();
      const resume = () => { try { if (actx && actx.state === 'suspended') actx.resume(); } catch (e) {} };
      if (actx.state === 'suspended') {
        resume();
        addEventListener('pointerdown', resume, { once: true });
      }
      const at = actx.currentTime;
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(392, at);
      o.frequency.exponentialRampToValueAtTime(262, at + 0.34);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.045, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.44);
      o.connect(g); g.connect(actx.destination);
      o.start(at); o.stop(at + 0.46);
    } catch (e) { /* no sound is not a broken job */ }
  }
  /* THE LAST SECONDS TICK. The reference shakes its clock face and pulses its digits; our clock
     is a 53x22 chip inside the paper plate and the minimap disc hangs off the plate's bottom
     edge, so a shake moves the map. One quiet tick a second is the whole of the urgency that is
     not already the red chip - and it lives here, beside coldTone, because bandra-audio.mjs is
     another writer's file. */
  function tickTone() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!actx) actx = new AC();
      if (actx.state === 'suspended') { try { actx.resume(); } catch (e) {} }
      const at = actx.currentTime;
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(1240, at);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.022, at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
      o.connect(g); g.connect(actx.destination);
      o.start(at); o.stop(at + 0.08);
    } catch (e) { /* no sound is not a broken job */ }
  }

  /* ONE FUNCTION, TWO CALLERS (a new drop, and the box being bought or lost), so the number on
     the plate and the number on the bill cannot come from different arguments. */
  /* ONE MEASUREMENT FUNCTION, AND IT RETURNS 0 WHEN IT CANNOT MEASURE. It never substitutes the
     straight line: that is the defect that shipped in 12ap52, where a router refused the leg and
     the caller got a plausible number it had not measured. The decision lives in applyPatience,
     three lines down, where a reader can see it. */
  function measureRoad(radius) {
    if (!customer || !shop) return 0;
    const w = worldProbe();
    if (!w || typeof w.solid !== 'function') return 0;
    try {
      const trace = {};
      const probe = pavProbe(w);
      const m = routeMetres(w.solid.bind(w), [shop.x, shop.z], [customer.x, customer.z],
                            { radius, trace, pavement: probe });
      /* THE PAVEMENT METRES ON THIS LINE, measured the same way the margin was: 1 m samples along
         the path, each midpoint against the same probe the router used. */
      roadPavM = 0;
      if (m != null && m > 0 && probe && trace.path && trace.path.length > 1) {
        for (let i = 1; i < trace.path.length; i++) {
          const ax = trace.path[i - 1][0], az = trace.path[i - 1][1];
          const bx = trace.path[i][0], bz = trace.path[i][1];
          const L = Math.hypot(bx - ax, bz - az);
          if (L < 1e-6) continue;
          const n = Math.max(1, Math.round(L));
          for (let q = 0; q < n; q++) {
            const f = (q + 0.5) / n;
            if (probe(ax + (bx - ax) * f, az + (bz - az) * f)) roadPavM += L / n;
          }
        }
      }
      /* THE LINE THE CLOCK WAS PRICED ON IS KEPT, because the plate has to speak about the same
         road rather than about one it invents from wherever the car happens to be pointing. */
      heldRoute = (m != null && m > 0 && trace.path && trace.path.length > 1)
        ? { pts: trace.path.concat([[customer.x, customer.z]]), len: m, ex: customer.x, ez: customer.z }
        : null;
      return (m != null && m > 0) ? m : 0;
    } catch (e) { return 0; }
  }
  /* THE REMAINING ROAD, MEASURED FROM WHERE HE IS NOW.
     measureRoad above answers "how long is this fare" at arm time, from the shop to the drop. It
     is the number the clock was priced on, and it is measured once. The plate needs the OTHER
     question - how much road is left from here - and the straight line is not an answer to it:
     on a blocked leg the straight line is shorter than the road, so the plate under-reported the
     carry by about 11 m on this street and a player who trusts it stops outside the serve ring
     with the clock running. So the same router, the same radius, the same cell, from the auto's
     own position.
     IT IS CACHED, AND THE CACHE IS THE THING THAT MAKES IT AFFORDABLE. A plan is 6.4 ms mean and
     41 ms worst on this street (the module's own measured numbers), so it cannot run per frame.
     It runs when he has moved 8 m or the drop has changed, and returns the stored number in
     between. 8 m at the auto's 12.25 m/s ceiling is one plan every 0.65 s, and the bounding box
     shrinks as he drives, so the cost falls through the carry.
     NULL IS NOT A NUMBER AND NEVER BECOMES ONE. When the router refuses, the last MEASURED value
     is kept and the position it was measured from is NOT advanced - so the retry happens on the
     next 8 m rather than on the next frame - and a run of three refusals is counted in
     st.remNulls so the plate can stop vouching for the number instead of printing a stale one as
     if it were fresh. There is no straight-line fallback here: that is the 12ap52 defect, and it
     is not repeated in the one place a player reads the number. */
  const REM_R = 1.75, REM_STEP = 8;
  let remAt = null;
  function clearRem() { remAt = null; st.remM = null; st.remNulls = 0; st.budgetMax = null; }
  function measureRem(px, pz) {
    if (!customer || px == null || pz == null || !isFinite(px) || !isFinite(pz)) return null;
    const c = remAt;
    const moved = c ? Math.hypot(px - c.x, pz - c.z) : Infinity;
    const turned = c ? Math.hypot(customer.x - c.tx, customer.z - c.tz) : Infinity;
    /* a null is cached too: the retry waits for the next 8 m, not for the next frame */
    if (c && moved < REM_STEP && turned < 0.5) return c.m;
    const w = worldProbe();
    let m = null;
    if (w && typeof w.solid === 'function') {
      /* THE PLAN HAS TO START WHERE HE IS. routeMetres snaps each end to the nearest free cell
         within 20 cells, so a plan asked from a point the auto's own footprint does not fit in
         comes back as the road from somewhere else - measured here at 20 m into a carry, a
         fare of 183 m read 217 m remaining because the harness had parked the auto inside a
         wall and the router planned from the pavement outside it. The auto's collision resolver
         keeps its centre free, so this refuses only positions the game cannot produce; when it
         does refuse, that is a refusal and not a number. */
      if (!w.solid(px, pz, REM_R)) {
        try { m = routeMetres(w.solid.bind(w), [px, pz], [customer.x, customer.z], { radius: REM_R, pavement: pavProbe(w) }); }
        catch (e) { m = null; }
      }
      /* A ZERO IS A MEASUREMENT WHEN HE IS STANDING ON THE DROP. `!(m > 0)` threw it away and
         turned arrival into a refusal, which then printed the last number from 9 m back beside
         STOP AND HAND IT OVER. A null is a refusal; a zero is the answer. */
      if (m != null && (!isFinite(m) || m < 0)) m = null;
    }
    if (m == null) {
      remAt = { x: px, z: pz, tx: customer.x, tz: customer.z,
                m: c ? c.m : null, nulls: (c ? (c.nulls | 0) : 0) + 1 };
      st.remNulls = remAt.nulls; st.remM = remAt.m;
      return st.remM;
    }
    remAt = { x: px, z: pz, tx: customer.x, tz: customer.z, m, nulls: 0 };
    st.remNulls = 0; st.remM = m;
    return m;
  }
  function applyPatience() {
    if (!customer) return;
    /* THE CLOCK'S CARRY, IN THE ORDER IT IS TRUSTED, AND THE STRAIGHT LINE IS NOT ONE OF THEM.
       It was the third fallback, and it is the number this file used for everything until
       tonight: a plausible clock derived from a distance the player cannot drive. A fallback
       that quietly produces a plausible number is how a wrong clock ships unnoticed, so it is
       DELETED rather than reordered:
         1. THE A* ROAD at the auto's radius. This is the number the fare is priced on.
         2. THE PLAN'S OWN METRES when the A* returned null - a fare on a slightly wrong clock is
            better than a fare that refuses to arm, and the plate says UNMEASURED so nobody
            mistakes it for a measurement.
         3. NOTHING, and then the clock is the DISH FLOOR: carry 0, patienceFor(id, 0, box),
            a real number from the dish rather than an invented one from a straight line. The
            distance is UNMEASURED in that case, which is what the plate already prints.
       SO: a clock is always either the road (or the plan's metres) or the dish. A distance is
       either the road or UNMEASURED. Neither is ever the straight line wearing another name.
       st.carryBasis names which one won, so the plate payload and any report can say it. */
    const carryForClock = roadDrive > 0 ? roadDrive : (pinnedM > 0 ? pinnedM : 0);
    /* A SECONDS PIN OUTRANKS EVERYTHING, SO IT IS NAMED FIRST. Without it setPatience(200)
       reported basis 'road' on a fare a typed 200 had priced - the payload naming an arithmetic
       that had not run. */
    st.carryBasis = pinned > 0 ? 'pinned'
      : (roadDrive > 0 ? 'road' : (pinnedM > 0 ? 'plan' : 'dish'));
    /* A PINNED CLOCK IN SECONDS STILL WINS - setPatience is the old path and it stays until the
       new one is proven, so a caller that has not moved to metres keeps working exactly as it
       did. Everything else is derived from carryForClock, which is the road when the A* measured
       it. */
    const need = pinned > 0
      ? Math.round(pinned * (st.box ? 2 : 1))
      : patienceFor((shop && shop.id) || '', carryForClock, st.box, roadDrive > 0 ? roadPavM : 0);
    patience = need; st.patience = need;
    /* THE UNBOXED CLOCK, KEPT BESIDE THE CLOCK. The gate is measured against the fare the box did
       not double, and carryForClock is a local of this function - a gateCheck that read it would
       throw the moment it was asked, which is exactly what the first test of this did. One
       writer, one field, read by the gate. */
    st.patienceUnboxed = pinned > 0 ? Math.round(pinned) : patienceFor((shop && shop.id) || '', carryForClock, false, roadDrive > 0 ? roadPavM : 0);
    if (st.phase === 'toShop' || st.phase === 'ordering') {
      st.left = Math.max(0, need - st.fareT);
    }
  }

  function setHold(sec, span) {
    holdSec = Math.max(0, Math.min(span, sec));
    st.hold = holdSec / span;
  }
  function dropHold() {
    holdSec = 0; st.hold = 0; pressHold = 0; latched = false;
    if (st.holding) pressAt = realS();     /* a press already down starts this hold at zero */
  }

  /* THE DISH CLOCK IS WORLD TIME. The thumb is real time (see realS above): a 1.2 s hold is
     a 1.2 s thumb whatever the phone is doing.
     The body is simulation time: the world integrates movement with index.html's frame
     dt, which is CLAMPED to 50 ms, so at 3.5 fps the world advances at 0.175x real time.
     The dish clock therefore runs on the same clamped dt the legs do - 60 s of dish is
     60 s of walking at any frame rate. Measured before this: at 3.5 fps a 60 s dish got
     the player 38 m of a 100 m carry, so the clock was unwinnable on a slow phone and
     read as unfair rather than hard. */
  /* THE CARD MAY NOT COST FARE TIME, AND THE STOP MAY NOT BE A PAUSE BUTTON (154).
     A playthrough opened the reset card mid-fare and read 0:42 on the plate before the tap and
     0:36 after CANCEL, with the car stationary the whole time: reading a safety question cost six
     seconds of a fare. So the clock stops while the card is up.
     WHAT STOPS IT BEING FARMED: the stop is capped at six seconds of WALL time per fare, and the
     allowance is cleared when the next fare arms. A card takes two to four seconds to read, so the
     honest case is always covered; a player who opens the card to think cannot buy more than six
     seconds, once, and cannot drive while the card is up because the scrim takes the input. The
     accumulator counts wall time rather than sim time because wall time is what the player spent. */
  const CARD_PAUSE_CAP_S = 6;
  function tick(px, pz, dt) {
    let sim = Math.max(0, dt || 0);        /* the world's own clamped step: one clock */
    try {
      const ask = window.__askConfirm;
      if (ask && typeof ask.isOpen === 'function' && ask.isOpen()){
        const nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        const cp = st.cardPause || (st.cardPause = { sec: 0, last: 0 });
        if (!cp.last) cp.last = nowMs;                       /* first frame of THIS open: no gap to charge */
        const wall = Math.max(0, (nowMs - cp.last) / 1000);   /* the true wall gap: the cap below bounds it */
        cp.last = nowMs;
        const was = cp.sec;
        cp.sec = Math.min(CARD_PAUSE_CAP_S, cp.sec + wall);
        if (was < CARD_PAUSE_CAP_S) sim = 0;   /* the clock resumes the moment the allowance is spent */
      } else if (st.cardPause) {
        /* THE ALLOWANCE IS PER FARE, NOT PER OPEN (155). Clearing the accumulator here made the six
           seconds a per-open budget: close and reopen on the same fare and the clock froze again,
           measured at cp 0.67 -> 5.30 across 4.33 s of wall with st.t moving 0.000. A player could
           farm a fare clock by tapping the door chip and cancelling. The total is kept and only the
           wall gap is reset, so a reopen buys whatever is left of the same six seconds - nothing
           once they are spent. It is cleared at arm, in the new-fare reset, and nowhere else. */
        st.cardPause.last = 0;
      }
    } catch (e) { /* a broken card must never stop the clock */ }
    worldT += sim;
    const now = worldT;
    const el = sim;
    st.t += sim;
    /* SPILL. The threat the game did not have, and it needs no enemy: carry it fast and the
       dish goes over. Speed is measured from the position the frame loop already hands us,
       so this needs nothing from the character or the auto. A hard deceleration is a
       collision - the same event the character computes as a wall hit and the auto as a
       bump - and it costs a third of the meter in one go. */
    if (lastPx == null) { lastPx = px; lastPz = pz; }
    const dpx = px - lastPx, dpz = pz - lastPz;
    lastPx = px; lastPz = pz;
    /* TWO SPEEDS, AND THE STOP TEST WAS READING THE WRONG ONE. sp used to be the PLAYER's
       displacement per second in every state. While seated the player is carried by the auto, so
       the two agree - until they diverge, which is exactly what happens when the walker is left
       behind for a few frames: sp then reads near zero while the auto is still rolling, so a
       "stopped" test passes at 12 km/h. The auto's own speed field is the truth while seated;
       the walker's displacement is the truth on foot. Both are kept, and the state picks. */
    const spPlayer = sim > 0 ? Math.hypot(dpx, dpz) / sim : 0;
    const carNow = (() => {
      try { const g = window.__foot && window.__foot.game; const c = g && g.world && g.world.car;
        return (c && typeof c.speed === 'number') ? c : null; } catch (e) { return null; }
    })();
    const carSpeedNow = carNow ? Math.abs(carNow.speed) : null;
    const seated = inSeat();   /* the one test, so the tick and the gates cannot disagree */
    const sp = seated ? carSpeedNow : spPlayer;
    st.speed = sp;
    /* THE WORLD ALREADY KNOWS WHEN THE AUTO HIT SOMETHING. Its collision resolver calls bump()
       for every box and every moving vehicle - that is what costs the speed and shakes the
       camera - and bump() counts itself on world.hits. Read once here, so the spill rule below
       can ask "was there an impact" instead of inferring one from how fast the speed fell. */
    const hitNow = (() => { const w = worldProbe(); return w ? (w.hits | 0) : null; })();
    /* THE STOP IS THE VERB NOW. Measured against whichever end of the fare is live, in the
       seat, inside the door's serve_r and under STOP_V, held for STOP_HOLD_S of real time. */
    { /* NO CUSTOMER, NO STOP: there is nothing at the end of the leg to be stopped at, so
         the block is skipped rather than dereferenced. This was the line that took the card
         layer down - a fare re-armed without a drop, the first carrying frame threw here, the
         throw ran out through the frame loop's catch and BANDRA_CARDS went null for the
         session. A guard here is a sentence, not a crash. */
      const end = (st.phase === 'carrying' || st.phase === 'handing') ? customer : shop;
      if (!end) { stopSince = 0; st.stopHeld = 0; }
      else {
        const near = Math.hypot(px - end.x, pz - end.z) <= ring();
        const nowR = realS();
        /* ON FOOT THE HOLD STILL ACCRUES: the order beat at the counter is a press the player
           performs standing at the shop, and demanding a seat for it made the counter refuse a
           player who had walked to it. In the seat the stop rule is unchanged. */
        if (near && canServe() && (inSeat() || sp <= STOP_V)) { if (!stopSince) stopSince = nowR; }
        else stopSince = 0;
        st.stopHeld = stopSince ? Math.max(0, nowR - stopSince) : 0; } }
    if (st.phase === 'carrying' || st.phase === 'handing') {
      /* METRES ACTUALLY TRAVELLED, NOT AN INTEGRAL OF A CLAMPED STEP. min(12, sp) * sim counts
         the JOB's clamped step, so on a page running at 5 fps a real 43 m drive to the drop read
         11 m and the 30 m carry floor refused every hand-over - an uncompletable fare, on exactly
         the low-end phones a 3 MB street runs worst on, and invisible at 60 fps where the same
         drive reads 43. The player's own displacement between two ticks is the real number and
         it does not care what the frame rate is. The teleport guard below still applies: a jump
         of more than 30 m in one tick is not a drive. */
      /* sim > 0 as well as the distance test: spPlayer is 0 when sim is 0, so a zero-length
         tick would pass a `< 30` guard and add a real jump to the odometer. index never calls
         with dt 0, but tick() is exported and a guard that only holds for the caller's habits
         is not a guard. */
      if (sim > 0 && spPlayer < 30) st.carriedDist = (st.carriedDist || 0) + Math.hypot(dpx, dpz);
      try { const car = window.__foot && window.__foot.game && window.__foot.game.world && window.__foot.game.world.car;
        st.autoDist = car ? Math.hypot(car.x - px, car.z - pz) : 0; } catch (e) {}   /* real metres carried, not a capped proxy */
      /* a teleport, a respawn or a frame hiccup is not a collision: ignore it */
      if (spPlayer < 30) {   /* the PLAYER's jump: the auto's speed can never exceed 13.6, so a teleport shows up here */
        /* PER MODE, because the threshold was tuned for feet and a fare is driven. At the
           auto's real 12.25 m/s ceiling the on-foot rule adds 0.185 a second, so the meter
           filled in 5.4 s and a clean 300 m drive lost the fare before the first corner.
           In the auto: over 8.0 at 0.004, so a clean 300 m adds 0.42, one crash adds 0.34
           and two crashes end it. On foot the original rule stands. */
        const driving = !!((typeof window !== 'undefined') && window.__foot && window.__foot.game && window.__foot.game.state === 'DRIVING');
        const over = driving ? 8.0 : 3.0, rate = driving ? 0.004 : 0.02;
        if (sp > over) st.spill = Math.min(1, (st.spill || 0) + (sp - over) * rate * sim);
        /* THIS DECELERATION IS THE FALLBACK, NOT THE RULE, and it is kept because a build whose
           world cannot report hits must not make every wall free. It was itself a correction of
           "the speed fell by more than 3 m/s in one frame", which is a different number at every
           frame rate and charged a crash for every controlled stop once fares were handed over
           by stopping. Deceleration per second is at least the same at any frame rate; it is
           still the wrong question, which is why it only answers when the right signal is gone. */
        const dec = sim > 0 ? (prevSpeed - sp) / sim : 0;
        /* AN IMPACT IS AN EVENT, NOT AN ARITHMETIC READING - and this is the correction of a
           rule that answered a different question from the one it was asked. "Did the speed
           fall fast" is true of three control inputs the player made on purpose: holding the
           brake at full reverse (-3.2 m/s) and releasing it, straightening out of reverse, and
           braking hard mid-road. Measured on 12ap3: brake held at -3.20 for thirty seconds,
           released, and the dish went 0.34 to 0.68 for using a control. The world's own bump
           counter answers the question actually asked - did the auto touch something - and it
           covers traffic as well as walls, because bump() is called from both.
           The speed floor stays: a bump while crawling is a touch, not a crash. */
        const approach = (prevCarSpeed != null) ? prevCarSpeed : prevSpeed;
        let crashed = false;
        if (hitNow != null) {
          if (lastHits != null && hitNow > lastHits) crashed = approach > 3.0;
        } else {
          /* NO COUNTER, NO FREE CRASHES: a build whose world cannot report hits falls back to
             the old test rather than letting every wall be free. It is wrong about brakes, and
             it is the better of the two wrongs when the true signal is missing. */
          crashed = prevSpeed > 3.0 && dec > 25 && sp < 2.0;
        }
        /* A NUDGE IS NOT A CRASH. The charge was a flat 0.34 for anything over 3.0 m/s, so a
           3.0 m/s touch while pulling out of a stand cost the same as a 7.0 m/s hit at speed -
           and on the reference fare that made the first of three contacts, a nudge, worth a
           third of the meter. Under 4.5 m/s now costs 0.17, at or above costs 0.34: on the same
           drive 0.34/0.34/0.34 becomes 0.17/0.34/0.34, the fare survives at 0.85, and the HUD
           says SPILLING from the first bump instead of the second. Two crashes at speed still
           end a fare; this is a fairness fix, not a difficulty one, and it is one number to
           reverse. */
        if (crashed) st.spill = Math.min(1, (st.spill || 0) + (approach >= 4.5 ? 0.34 : 0.17));
        if ((st.spill || 0) >= 1 && !st.spilled) {
          st.spilled = true; st.spillAt = Math.round(st.carriedDist || 0);
          /* THE FIRST TERMINAL STATE THIS JOB HAS EVER HAD. Until now a job could only end
             in 'done': cold was a downgrade and nothing could be lost. A spilled dish is
             lost - the fare is gone, the street keeps running, and the screen names what
             happened in words instead of scoring it. */
          st.phase = 'lost'; st.lostKind = 'spilled';
          try { coldTone(); } catch (e) {}
        }
      }
    }
    prevSpeed = sp;
    /* every phase, so a bump on the way to the shop is not charged when the dish is in hand */
    if (hitNow != null) lastHits = hitNow;
    if (carSpeedNow != null) prevCarSpeed = carSpeedNow;
    /* THE CLOCK STARTS AT THE PICKUP, AND IT IS THE ONLY THING THAT DOES. It used to run from
       the moment the fare armed, transit included, while patience was computed from the carry
       alone - so the drive to the shop sat inside the clock and outside the budget. Measured
       off the chain, fare 2 asks for 5.7 m/s over 277 m of transit plus a 65 m carry on a 60 s
       clock, against a street that averages 3.85 m/s and a formula that already assumes it.
       That fare was not hard, it was unwinnable by a normal player, and nothing on the plate
       said why. The clock now grades the CARRY ONLY - the food going cold in his hands, which
       is the thing patience was built to measure - and the drive to the shop gets no clock,
       because nothing is getting cold yet. */
    /* ONE CLOCK, AND IT STARTS WHEN THE JOB IS ACCEPTED. It is the number on the plate from
       the first frame, it counts down, and when it reaches zero the fare is lost - a rule the
       player can see. The carry budget is NOT a second countdown: it is a grading input that
       decides whether the dish arrived hot, so a player who dawdles on the way to the table
       loses the grade and not the fare.
       THE JOB CLOCK IS THE CARRY BUDGET PLUS THE OVERHEAD the formula already carries: the
       25 s in max(60, carry/3.85 + 25) is the park and the counter walk, and the job clock has
       to cover that as well as the carry, or the grade becomes unreachable (a carry budget
       can only be exceeded inside a clock that is longer than it). */
    /* THE DISH IN HIS HANDS IS THE ONLY THING THAT AGES. carrying and handing, not toShop and
       not ordering: the counter wait is not his to lose either, and the card that says the dish
       is in his hand is what starts the count. */
    if (st.phase === 'carrying' || st.phase === 'handing') {
      st.fareT += sim;
      st.left = Math.max(0, patience - st.fareT);
      /* ONE TICK PER WHOLE SECOND ONCE THE CLOCK IS URGENT, and never twice for the same
         second: the key is the ceil, so a frame rate of 3 or 60 gives the same ticks. */
      if (st.left > 0 && st.left <= urgentFor(patience)) {
        const sec = Math.ceil(st.left);
        if (sec !== st.urgentAt) { st.urgentAt = sec; try { tickTone(); } catch (e) {} }
      }
      if (st.left <= 0 && st.phase !== 'lost') {
        st.phase = 'lost'; st.lostKind = 'late'; st.lostAt = st.fareT;
        try { coldTone(); } catch (e) {}
      }
    } else if (st.phase === 'toShop' || st.phase === 'ordering') {
      /* not running yet: the plate shows no clock at all rather than a frozen one, so the
         number he sees is always a number that is counting */
      st.left = patience;
    }
    if (st.phase === 'toShop' || st.phase === 'ordering') {
      st.dist = d(px, pz, shop);
      /* ONE RADIUS, TWO FILES, AND THEY MUST BE THE SAME NUMBER - MEASURED FROM THE STAND.
         This comment used to say the fascia was the anchor and that was wrong; it read like a
         spec, and it cost a fleet-day while two lanes checked a ring that was never where it
         said. The stand is the anchor: chain.js faceDist uses d.stand, an armed job's target()
         returns the stand coordinate, and the ring is 7 m from it. The measured evidence, from
         the playthrough lane driving all five contested doors: 1.03 to 1.13 m from every fascia,
         0.01 to 0.06 m from every stand, so every one of them is inside the ring with 6 to 7 m
         to spare and the album was never blocked. The two numbers still have to agree - they
         disagreed twice, 7.0 against 6 and 6.0 against 6 - and both are 7 now, with the leave
         radius 0.6 m outside the band so a step does not flicker the verb. */
      /* ARRIVING IS NOT THE SAME AS STOPPING, AND THIS LINE USED TO CONFUSE THEM. It advanced on
         distance alone, so a stranger rolling through the ring at 12 km/h was placed at the
         counter without touching the brake - and the plate was saying STOP AT THE COUNTER over a
         trigger that accepted a rolling pass. The gate is now the same two conditions the plate's
         instruction implies: inside the ring AND under STOP_V AND IN THE SEAT. The seat test is
         not decoration: sp is the auto's speed only while seated, and on foot it is the walker's
         displacement, which is zero while the auto rolls - so without it the gate fires on a
         rolling auto the moment he steps out. */
      if (st.phase === 'toShop' && st.dist <= ring() && canServe() && (inSeat() || sp <= STOP_V)) {
        st.phase = 'ordering';
        dropHold();
        /* THE VERB CHANGES. The thumb is already down because it was walking him here;
           the order is a press of its own, or the hold is a thing the stick does. */
        st.holding = false;
      }
      if (st.phase === 'ordering' && st.dist > ring() + 0.6) { st.phase = 'toShop'; dropHold(); }
      if (st.phase === 'ordering') { spanNow = holdOrder; setHold(holdValue(holdOrder), holdOrder); }
    } else if (st.phase === 'carrying' || st.phase === 'handing') {
      /* NULL, NOT ZERO, and nothing advances on it: `null <= 7` is TRUE in JS, so a zero here
         walked a drop-less fare into handing on its first frame - a phase change for a place
         that does not exist, decided by a coercion. Both transitions below now require the
         customer by name. */
      st.dist = customer ? d(px, pz, customer) : null;
      st.carriedFor += sim;   /* seconds, not metres - see the note at the declaration */
      /* THE DISTANCE THE PLATE PRINTS IS MEASURED ON THIS TICK, not inherited from the arm. The
         budget below it is latched UPWARD ONLY (st.budgetMax): a re-measure that finds a shorter
         way must not shrink the time he is allowed and turn a fair fare amber, while one that
         finds a longer way may hand him more. The latch is released at the drop, where the bill's
         own arithmetic takes over - see plate(). */
      if (customer) {
        measureRem(px, pz);
        if (st.remM != null) {
          const drove = st.carriedDist || 0;
          st.budgetMax = Math.max(st.budgetMax == null ? 0 : st.budgetMax, drove + Math.max(0, st.remM));
        }
      }
      /* ENTER THE HAND-OVER 0.6 m INSIDE THE HOLD'S OWN RING, NOT ON ITS EDGE. The hold that
         handOver() demands is measured at dist <= serveR(), and the phase entered handing at
         exactly that same 7.0 m while leaving it only past 7.6 - so a car parked on the boundary
         (the drive test measured Persian Darbar oscillating 6.98 to 7.04) flipped into handing,
         had its 0.2 s reset by two centimetres of drift, and refused eight times while the plate
         said STOP HERE. Entering at serveR() - 0.6 means the phase only claims he is at the table
         once he is comfortably inside the ring the hold is measured in, and the same 0.6 the exit
         already uses keeps one radius constant.
         DO NOT WIDEN THE HOLD TO 7.6 INSTEAD. That lets a car 7.5 m out latch a hold while the
         plate still says TAKE IT TO THE TABLE - the same inconsistency pointing the other way.
         The cost is that the drop is reachable to 6.4 m rather than 7.0 m, and it is reachable:
         measured on the live 78, all 168 sampled points within 7 m of the fare's drop are free
         road and the car sat at 6.09 m. */
      if (st.phase === 'carrying' && customer && atTable() && canServe() && (inSeat() || sp <= STOP_V)) { st.phase = 'handing'; dropHold(); st.holding = false; }
      /* the short-carry refusal clears itself: once the food has travelled the floor, the
         sentence stops being true and must stop being printed */
      if (st.tooShort && (st.carriedDist || 0) >= CARRY_FLOOR_M) st.tooShort = false;
      /* THE EXIT IS THE RING ITSELF, SO THE WINDOW IS ZERO. With the entry at serveR() - 0.6 this
         left handing only past serveR() + 0.6, which kept a 0.6 m band where the phase said he was
         at the table and the hold's own `near` test said he was not: the plate asked for a
         hand-over the verb refused. Exiting at serveR() closes that band exactly - the moment he
         leaves the ring the plate says TAKE IT TO THE TABLE, which is true. The hysteresis is the
         0.6 between entry (serveR() - 0.6) and exit (serveR()), and it is in the safe direction:
         a car oscillating across the boundary cannot enter handing without first coming 0.6 m
         inside it, so it cannot chatter in and out on a nudge. Measured: oscillating 6.95-7.05 m
         the phase never leaves carrying; oscillating 6.35-6.45 it enters once and stays. */
      /* THE EXIT READS THE SAME RING THE ENTRY DOES. It read serveR() - 7.0 - while the entry reads
         ring() - 0.6, which on foot is 3.0 against an exit at 7.0: a 4.0 m band where the phase said
         he was at the table, the plate said STOP HERE at 3.6, and the hand-over accepted from 6.9.
         Measured on the served 139: a player could deliver 3.9 m further than the walk was specified
         for and 3.3 m outside where his own plate told him to stop. One radius, read by both ends. */
      if (st.phase === 'handing' && (!customer || st.dist > ring())) { st.phase = 'carrying'; dropHold(); }
      if (st.phase === 'handing') { spanNow = holdGive; setHold(holdValue(holdGive), holdGive); }
    }
  }

  /* the card fires only once the order is placed, so the dish is in his hand before the
     clock starts - the whole point of the reference's pickup timer */
  /* THE CARD IS THE HAND-OVER, AND THE HAND-OVER IS NOW LEGAL ON FOOT. It used to demand a seat,
     which is what made the walk a dead end: the phase could reach handing and nothing could serve.
     A player at the door on foot is exactly who this is for. */
  function cardMayServe() { return (st.phase === 'carrying' || st.phase === 'handing' || st.phase === 'done'); }

  function onCard() {
    if (st.phase !== 'ordering') return;
    st.phase = 'carrying';
    st.carriedFor = 0;   /* the carry's own seconds, which grade the dish; the clock keeps running */
    /* A CARRY STARTS CLEAN, AND THIS IS WHERE THAT IS MADE TRUE. Both writers of the spill meter
       (the speed term and the crash term) sit inside the carrying/handing block, so nothing can
       have charged this fare before the pickup - the invariant held, but only because two other
       lines happened to be unreachable, and a fare CAN be interrupted and resumed through
       ordering -> toShop (:1183) and back without any retarget. The first writer ever added
       before the carry - charging for traffic on the way to the shop is the obvious one - would
       have leaked straight through that loop into the next carry with nothing on screen to show
       it. Reset here so the invariant is local to the arm rather than a property of two other
       functions. No behaviour change today: spill is already zero at this point. */
    st.spill = 0; st.spilled = false;
    dropHold();
  }

  /* THE VERB IS A STOP. take() and handOver() keep their names because index.html calls
     them and index is not ours, but neither is a hold any more: a fare is collected and
     handed over from the seat, stopped, inside the same 7 m. */
  /* A STOP IS A STOP, IN THE SEAT OR NOT. The fare is driven, so the seat is how it will
     normally be satisfied - but requiring the DRIVING flag would make this layer dead on any
     build whose spawn is still on foot, and a missing state must never kill the loop. Standing
     still at the door is the same verb, and the studio's spawn change makes the car the normal
     case without this having to demand it. */
  /* IS HE IN THE SEAT, RIGHT NOW? Every stop verb is a seated verb - the hold, the serve at the
     counter, the hand-over, the grade. sp is the auto's own speed while seated and the walker's
     displacement on foot, so a gate that reads sp WITHOUT this can be satisfied by a standing
     walker beside a rolling auto: the rolling stop, in the state the speed split did not cover.
     Measured before the fix: car at 6.98 m/s, state ON_FOOT, st.speed 0.22 then 0, and the gate
     read stopped. */
  function stopReady() {
    return (st.stopHeld || 0) >= STOP_HOLD_S;
  }
  function take() {
    return st.phase === 'ordering' && !st.noDrop && canServe() && stopReady();
  }
  /* A FARE THAT NEVER MOVED IS NOT A FARE. The critic placed the car at the table without
     driving and the bill still read arrived hot, the dish +10, carried 0:00 - nothing checked
     that the food had been carried anywhere. The floor is what refuses that.
     IT WAS 30 AND THE ARITHMETIC BESIDE IT WAS WRONG. The note used to say "the shortest carry
     in the chain is 120 m, so a real fare can never fail it". The drop is placed at
     want = max(40, round(patience * 1.12)) from the shop's stand and the fan searches want +- 8,
     so the shortest stand-to-drop is 32 m (the 30-second dishes, BDR-067 and BDR-004); and the
     order is taken from anywhere inside serveR, 7 m of the stand, so the shortest honest carry
     is 32 - 7 = 25 m. So 30 could fire on honest play - on two dishes, from the drop-facing side
     of the door - and it did: a player who did nothing wrong was refused a hand-over and told
     to drive.
     20 CANNOT FIRE ON ANY FARE THE GENERATOR DEALS, because 25 is the floor of the shortest one,
     and it still refuses a parked car, which has carried 0 m. The guard stays; the honest-play
     case it was accidentally catching does not.
     It fails VISIBLY rather than silently: the plate names the metres still to go and the clock
     keeps running, so the fare ends on the clock rather than the hand-over doing nothing. */
  const CARRY_FLOOR_M = 20;
  /* THE GRADE BUDGET IS THE AVERAGE PACE, PLUS 15 PER CENT - NOT THE AVERAGE ITSELF.
     It used to be patience - 25, and since patience = max(60, carry/3.85 + 25) that subtraction
     gives back exactly carry/3.85 on every fare above the floor. So the grade boundary sat on
     the mean: a clean drive at the street's own measured average arrived COLD, on every fare,
     by construction. A grade that fails the median run is the worst kind of unfair, because the
     player cannot see it coming and cannot tell it from bad luck. 1.15 puts the boundary far
     enough past the average that a normal run arrives hot with room, and a genuinely slow one
     still goes cold well before the clock can end the fare - so the grade still grades.
     The floor stays: a very short carry must not have a budget of nothing. */
  const GRADE_HEADROOM = 1.15;
  /* THE BUDGET IS METRES HE ACTUALLY DROVE, NOT METRES BETWEEN THE TWO POINTS.
     It used to be the straight line, and on the v5 chain that made two of five fares
     unwinnable: fare 3's routed carry is 89.2 m against a 73.2 m straight line (ratio 1.22) and
     fare 4's is 116.4 against 92.5 (1.26), both past the 1.15 headroom, so the detour alone
     exceeded the whole allowance before the player touched the throttle. Measured on 48 at the
     street's own average pace: fare 3 carried 0:23 against 0:21 and fare 4 0:30 against 0:27,
     cold on both, with the clock reading 1:50 and 2:30 at the time - the clock had not run out
     and never would have. A grade that fails the road the game itself laid down is not grading
     the player.
     So the two numbers now have two jobs, which is the point: the CLOCK punishes time (a detour
     costs seconds, which is what a clock is for) and the GRADE punishes pace (cold if and only
     if his average over the metres he drove is under 3.35 m/s). Long and fast is hot, short and
     slow is cold, and both readings are true.
     carriedDist is the real per-tick displacement of the carry, guarded by the same teleport
     test as the carry floor, so it cannot be inflated by a jump. The straight line stays as the
     fallback for a fare that has not moved yet, which is only reachable before the pickup. */
  const CARRY_BUDGET_S = () => Math.max(5, (((st.carriedDist || 0) > 0 ? st.carriedDist : carryMetresNow()) / 3.85) * GRADE_HEADROOM);
  /* the metres between the shop and the drop, from the same getter the bill and index use */
  function carryMetresNow() {
    /* NOT PHASE-DEPENDENT. It was, and handOver sets the phase to 'done' BEFORE the bill is
       built - so the bill printed a budget derived from the no-drop fallback (patience - 25)
       rather than from the carry that graded the dish. Measured on the live 43: fare 1 printed
       a budget of 40.3 s for a 120 m carry whose real budget is 35.8. The customer is the fact,
       not the phase. */
    const n = customer && shop ? Math.round(d(shop.x, shop.z, customer)) : 0;
    if (n > 0) return n;
    return Math.max(0, (patience - PATIENCE_OVERHEAD_S) * CLOCK_PACE_MPS);   /* no drop: fall back to the clock */
  }
  function handOver() {
    if (st.phase !== 'handing' || st.noDrop || !canServe() || !stopReady()) return false;
    if ((st.carriedDist || 0) < CARRY_FLOOR_M) { st.tooShort = true; return false; }
    /* THE GRADE, NOT A TIMER. The dish is cold when the carry took longer than the carry
       budget - which is the chain's patience - no matter how much job clock is left. */
    if (!st.cold && st.carriedFor > CARRY_BUDGET_S()) { st.cold = true; st.lostAt = st.carriedFor; }
    st.phase = 'done';
    return true;
  }

  return {
    state: st,
    /* SERVE_R IS LOAD-BEARING AND MUST SURVIVE EVERY HAND-OVER. The ground marker reads it
       rather than re-deriving the serve radius from the door data, and when the field goes
       missing the marker silently falls back to a SECOND COPY of the gate - the exact defect
       this file warns about three times. It has been dropped by three successive merges
       because nothing upstream knew it mattered, so it is named here: one radius, one owner,
       and it does not come out. */
    serveR,
    /* the floor a carried fare must pass before a hand-over is accepted, published so the
       hand-over diagnostic can print the number it is measured against */
    carryFloor: CARRY_FLOOR_M,
    /* the one flag that makes the walk live; false is the shipped state */
    setWalkFare(v) { walkFare = !!v; return walkFare; },
    get walkFare() { return walkFare; },
    /* THE LIVE PAD, so nothing re-derives it. index's ground marker read serveR() with a hardcoded 7
       fallback, which on foot pointed the pin 3.4 m past where the plate said STOP - the same defect
       as the exit, one layer out. It reads this instead. */
    ring,
    tick, onCard, take, handOver, cardMayServe, stopReady,
    /* the rule is a module export, and index calls it on the instance - one of them had to
       move, and the instance is the thing index holds. Same function, no second copy. */
    patienceFor,
    /* what the wayfinding points at, in one place, so the marker follows the job when the
       job changes - NEXT JOB swaps the shop and the pin moves with it, no reload */
    /* the line test, for whoever else needs it: index's wrapper calls this for BOTH legs so
       there is one sampler, and the plate calls it for the carrying leg's distance */
    legBlocked,
    /* THE PATH ON SCREEN IS THE PATH THE PLATE MEASURED. The minimap draws this and nothing
       else, and the plate's own turn word is read off it, so a line on the disc, the metres and
       the TURN LEFT can never disagree. A leg with no way round, or one that could not be
       sampled, is the straight line - which is exactly what the plate's number is in that case. */
    route: routeOf,
    target() {
      if (st.phase === 'toShop' || st.phase === 'ordering')
        /* the SHOP, not the dish: the plate names the dish, so the pin names the door */
        return { x: shop.x, z: shop.z, label: shop.name || shop.dish, kind: 'pickup' };
      /* NO CUSTOMER IS A DESTINATION OF NULL, NOT A THROW. index's retry path re-arms a fare
         without a drop, and this line used to dereference null on the first frame in the
         carrying phase - the throw ran up through the frame loop's catch and set BANDRA_CARDS
         to null, so one lost fare plus TRY IT AGAIN killed the card layer for the session. A
         marker and a disc both know what null means; nothing else needs to. */
      if (st.phase === 'carrying' || st.phase === 'handing')
        return customer
          ? { x: customer.x, z: customer.z, label: 'the table', kind: 'drop', cold: st.cold }
          : null;
      return null;
    },
    /* the drop is chosen per shop, so it has to be settable from outside */
    setCustomer(q) {
      /* A NEW DROP IS A NEW FARE AND MUST NOT INHERIT THE LAST FARE'S CLOCK. This sits ABOVE the
         null-drop return, because a null drop is still a new fare: with the clear below it, a
         fare that arrived with no destination kept the previous fare's pin and the next
         applyPatience - setBox, or the next real drop - would have used it. Patience is written
         in four places and the pin has to be cleared where the fare is, not where the customer
         is. */
      pinned = 0; pinnedM = 0; roadDrive = 0; roadPavM = 0; heldRoute = null;
      settled = null;   /* a new drop is a new fare: the last fare's money does not survive it */
      clearRem();   /* a new fare has no previous fare's remaining road */
      /* A MISSING DROP MUST NOT KEEP THE PREVIOUS ONE. index's dropFor() returns null for a
         door with no pavement point in its cone, and the old code was `if (dp) setCustomer(dp)`
         - so BDR-004 ELCO kept the hardcoded default 730 m away against a 30 s clock, and
         nothing anywhere said a word. A stale destination is invisible until somebody drives
         it, which is the same shape as the try/catch that killed the job layer and the
         snap-to-zero that ate reverse. So a null drop now MARKS THE FARE UNDELIVERABLE: the
         plate says so, the chain cannot serve it, and the bill cannot be reached. */
      if (!(q && isFinite(q.x) && isFinite(q.z))) {
        customer = null; st.noDrop = true;
        /* NO DROP MEANS NO CLOCK TO INHERIT. This used to return with patience and left still
           set to the PREVIOUS fare's numbers, so any reader of state.left saw a clock for a
           fare that has no destination. The plate blanks it, which is why nothing showed - but
           the state was wrong and the next reader would have trusted it. */
        patience = 0; st.patience = 0; st.left = 0; st.fareT = 0;
        return false;
      }
      customer = q; st.noDrop = false;
      /* THE ROAD, ONCE PER FARE, AT TWO RADII. r 1.75 is the auto's own footprint and is what the
         clock prices; r 0.9 is a walking body and is stored beside it so the two are never
         confused. A NULL is stored as 0 and is NOT a distance - the clock then falls back in a
         line the caller writes, and the plate says UNMEASURED where the player reads it. */
      /* ONE RADIUS IS MEASURED, NOT TWO. roadWalk at r 0.9 was computed here and read by nothing,
         which was half the arm cost (2.8 to 7.4 ms for both) buying a number no code consumed. If
         a walking leg ever needs its own road it gets its own call and its own reader, on the
         line where it is used. */
      roadDrive = measureRoad(1.75);
      /* THE CLOCK IS DERIVED FROM THE CARRY THE DROP ACTUALLY MAKES, here, because this is
         the one place both ends are known. It only ever RAISES what index set, so the hot box
         (which index applies) still wins when it is bigger. A typed patience is the recurring
         defect of this project; this one is measured off the two points. */
      const carry = d(shop.x, shop.z, customer);
      /* THE CARRY IS THE INPUT AND THE CLOCK IS THE OUTPUT, AND THIS IS THE ONLY WRITER.
         patienceFor() is max(dish floor, carry/3.85 + 25), doubled by the hot box; nothing
         here reads the clock to decide a distance, so the two can never chase each other the
         way index's dropFor(patience) and patienceFor(carry) did.
         IT SETS, IT DOES NOT RAISE. The old version took a max against whatever index had
         passed, and its comment claimed the two writers could therefore never disagree - while
         the measurement was 85 on the plate at spawn falling to 60 on the bill for the same
         fare. That is a lowering, so the comment was describing a version of the code that was
         not on disk, which is how it survived a night of driving.
         AND IT KNOWS THE BOX. patienceFor takes (id, carryM, box) and index was the only
         caller passing the box - with a carry of ZERO. Each writer knew half. st.box is set
         once by setBox() when the box is bought or lost, so this call has both halves. */
      applyPatience();
      /* DIAGNOSTIC ONLY, AND NAMED SO IT CANNOT BE MISTAKEN FOR THE CLOCK'S CARRY. This is the
         straight line from the shop to the drop, and it is NOT what the fare is priced on: the
         clock is priced on roadDrive (see applyPatience). It used to be called st.carryM, which
         reads like "the carry" - and on the served 86 it printed 71 on Guru Kripa while the
         clock was priced on 85, two numbers 14 m apart that both looked like the same fact.
         Nothing reads it; it is here so a report can say how much road the block costs. */
      st.carryStraight = Math.round(carry);
      return true;
    },
    /* THE STRAIGHT LINE, NAMED AS ONE. It is not the clock's carry and nothing prices a fare
       from it - see applyPatience. It was called carryMetres, which is a distance name on a
       value no clock uses; the served index names it only in a stale comment and no code calls
       it, so the rename costs nothing and stops the next reader believing it is the carry. */
    get carryStraight() { return customer ? Math.round(d(shop.x, shop.z, customer)) : 0; },
    /* THE BOX, IN THE JOB'S OWN HANDS. index calls this when the box is bought or lost; the
       job keeps the flag and recomputes the clock itself, so index no longer has to know the
       carry and the job no longer has to guess the box. */
    setBox(v) { st.box = !!v; applyPatience(); return st.box; },
    /* ONE RULE FOR A REPEAT, IN ONE PLACE. Three sites used to each decide whether a repeat was
       paid - the serve, the ledger and the chain - and they disagreed. A repeat pays the dish and no
       bonus, and the bill says so; the rule lives here and every reader asks the same field. */
    /* THE GATE, AS ONE EXPRESSION AND THREE THRESHOLDS GONE.
         P = the clock this fare would have had WITHOUT the box
         added = what the box put on it (0 on an unboxed fare)
         pass = (timeLeft - added) > 0.25 * P
       SUBTRACTION RATHER THAN DIVISION: a boxed fare's slack is not twice the unboxed slack, so
       dividing a boxed timeLeft by the unboxed patience lets a sloppy drive read 123 per cent and
       every boxed fare passes everything. Take the box's added time off first and boxed and
       unboxed give the same fraction. The box keeps its real value - it still doubles the clock
       and still saves a fare from going cold - and loses the free one: it no longer doubles the
       gate. A perfect drive leaves 39 to 49 per cent of the unboxed clock, an 80 per cent drive
       24 to 36, a two-thirds drive 9 to 23, so a quarter sits about a point either side of both.
       THE THRESHOLD IS COMPARED ON THE FLOAT and rounded only where it is printed: a gate that
       flips on a rounding step is a gate the player cannot predict. */
    gateCheck() {
      const id = (shop && shop.id) || '';
      const visit = GATE_VISITS[id];
      if (!visit) return null;
      /* NO GATE BEFORE THE DISH IS IN HIS HANDS. pass is (left - added) > 0.25P, and at the PICKUP
         serve left = patience = P + added, so pass = P > 0.25P - always true. Taking the order
         therefore cleared the gate before a metre was driven and the pickup card printed CLEARED
         with a full clock on it; it cost nothing visible only because nothing reads state.gates
         yet, and the day something does, every gated door in the game is already cleared.
         fareT is 0 at the take and reset at retarget, so this makes the gate exist only once the
         carry has actually begun. */
      if (!(st.fareT > 0)) return null;
      const P = st.patienceUnboxed > 0 ? st.patienceUnboxed : patienceFor(id, 0, false);
      const added = Math.max(0, patience - P);
      const left = Math.max(0, st.left);
      const need = 0.25 * P;
      const g = { door: id, visit, left, need, added, patience, pass: (left - added) > need };
      st.gate = g;
      return g;
    },
    setRepeat(v) { st.repeat = !!v; return st.repeat; },
    /* kept for a build that still sets the clock directly: it can only be a floor now, and the
       recompute above will overwrite it the moment a drop is set. */
    /* THE PIN IN METRES, WHICH IS WHAT A PLAN ACTUALLY KNOWS. phase2 calls this with the leg's
       authored carry instead of converting it to seconds itself: the job owns the dish table and
       the road, so the job owns the seconds. If the A* has measured this leg the road wins and
       these metres are only the fallback - the payload names which one priced the fare. */
    /* RESUME A FARE'S CLOCK WHERE IT WAS LEFT. The daily persists the seconds a fare has
       already spent (index's beat writes them to the day record) and hands them back here after
       a reload, so a page that crashed mid-fare costs the seconds it lost instead of handing
       the whole fare back. fareT is the clock's only accumulator and left is derived from it in
       exactly the expression the tick uses, so a restored clock cannot disagree with a running
       one. A non-number or a non-positive value is ignored: a fare that has not started keeps
       its zero. */
    setElapsed(sec) {
      const v = Number(sec);
      if (!(v > 0)) return st.fareT;
      st.fareT = v;
      st.left = Math.max(0, patience - st.fareT);
      return st.fareT;
    },
    setPatienceM(metres) {
      if (!(metres > 0)) return;
      pinnedM = metres; pinned = 0;
      applyPatience();
      return st.patience;
    },
    setPatience(n) {
      if (!(n > 0)) return;
      pinnedM = 0;   /* a setter that writes one basis clears the other, or the older pin survives
                        underneath and wins the moment a caller sets seconds after metres */
      /* A PIN, NOT A FLOOR. It used to be a floor that the next applyPatience overwrote, which
         is why index's clock never reached the plate. It now survives until the fare it
         belongs to ends (setCustomer, retarget).
         AND IT SCALES BY THE BOX, through the same expression applyPatience uses. It used to
         assign n raw, so index's own order - setBox(true) at boot or on the purchase, then
         retarget, then setCustomer, then the card's setPatience - put the clock back to the
         undoubled number at arm time and the hot box's doubling was lost until the next
         setBox. The pin stores the UNSCALED number, so a later setBox still doubles it. */
      pinned = n;
      const v = Math.round(n * (st.box ? 2 : 1));
      patience = v; st.patience = v;
      if (st.phase === 'toShop' || st.phase === 'ordering') st.left = v;
      return true;
    },
    /* NEXT JOB does not reload the page: it hands the job a new shop and starts again */
    retarget(next) {
      if (!next) return false;
      pinned = 0; pinnedM = 0; roadDrive = 0; roadPavM = 0; heldRoute = null;   /* a new shop is a new fare: no clock, no road, survives it */
      shop = next;
      if (next.fare != null) fare = next.fare;
      word = next.verb || 'cold';
      orderLine = next.orderLine || '';
      st.phase = 'toShop'; st.dist = 0; st.left = patience; st.cold = false;
      st.fareT = 0; st.stopHeld = 0; stopSince = 0; st.cardPause = null;   /* a new fare gets its own card allowance */
      customer = null; st.noDrop = false;   /* no fare inherits the last fare's destination */
      st.carriedFor = 0; st.startedAt = realS(); st.lostAt = 0;
      st.spill = 0; st.spilled = false; st.spillAt = 0; st.carriedDist = 0;
      /* THE ONE FLAG IN THIS LIST THAT WAS NOT RESET, AND IT IS THE ONE THE PLAYER READS. tooShort
         is latched when a hand-over is refused for a short carry and cleared in the tick once the
         odometer passes 30 m - but this reset puts the odometer back to 0 and left the latch
         standing. So a fare that ended short handed the NEXT fare a plate that already said NOT
         CARRIED FAR ENOUGH, about a carry that had not happened yet, and it stayed until that new
         fare had driven 30 m of its own. Every other fare-scoped flag in this block is cleared
         here; this one is now too. */
      st.tooShort = false;
      /* AND THE REPEAT FLAG, WHICH ARRIVED AFTER THIS BLOCK WAS WRITTEN. The comment above calls
         this list the place every fare-scoped flag is cleared; repeat was added later and was not.
         A fare that reaches the bill without a serve at its own door - TRY IT AGAIN, the lost NEXT
         FARE - inherited the previous fare's flag, so it printed REPEAT and paid no bonus for a
         reason that had nothing to do with it. It self-corrected at the next pickup, which is why
         it survived this long. */
      st.repeat = false;
      /* AND THE THIRD ONE, WHICH WAS THE WORST OF THE THREE. lostKind is set when a fare is lost
         and was never cleared, and settle() opens with `if (st.phase === 'lost' || st.lostKind)
         return null` - so from the moment of one loss NO fare could ever settle again. bill()
         returned null, the hand-over block read .shop on it and threw, and the game looked like it
         had stopped responding. Silent, session-long, and one line. */
      st.lostKind = '';
      settled = null;   /* a new fare is a new settlement: nothing inherits the last one's money */
      st.urgentAt = null;
      clearRem();
      dropHold();
      st.holding = false;
      return true;
    },
    set holding(v) {
      v = !!v;
      if (v === !!st.holding) return;
      if (v) { pressAt = realS(); pressHold = holdSec; try { refuseNow(); } catch (e) {} }
      else {
        releaseAt = realS();
        /* judged at the release too: at 3 fps a 1.1 s press can fit between two frames and
           never be sampled at frame time, which is how the hand-over silently failed */
        if (spanNow && pressHold + Math.max(0, releaseAt - pressAt) >= spanNow) latched = true;
      }
      st.holding = v;
    },
    get holding() { return !!st.holding; },
    /* what the plate says, in one object, so nothing else has to know the phases */
    plate() {
      /* THE PLATE SPEAKS DRIVING: where, how far, which way, and how long is left. The shop
         name is the line because the shop is what he is driving to; the dish is on the card
         when he gets there. */
      const tgt = (st.phase === 'carrying' || st.phase === 'handing') ? (customer || shop) : shop;
      const dir = directionTo(lastPx || 0, lastPz || 0, tgt);
      const shopName = String(shop.name || shop.dish || '').toUpperCase();
      /* THE CHIP IS A FORECAST, NOT A THRESHOLD, AND THE BUDGET IS WHY.
         The budget is derived from the metres DRIVEN, so it grows during the carry - which makes
         any fixed threshold on the clock wrong in the one direction that matters. Measured by a
         reviewer on the first version of the driven-metre budget, fare 3: carriedDist 0 gives
         the straight-line fallback and hotLeft 38.19; five seconds and 11 m later the budget
         floors at 5.00 and hotLeft jumps to 55.00 while the clock is at 55 - so the chip LATCHED
         AMBER five seconds into every fare, on a fare the bill then graded hot. A plate that
         says you are past the grade and a bill that says you were not, about the same fare, is
         the number-that-is-not-true class.
         So the chip now answers the bill's own question live: at the pace he is ACTUALLY
         driving, will he arrive cold? pace is the average so far (drove/carriedFor), the
         remaining metres are the ones to the drop, and the two are put together with the same
         3.85 and the same 1.15 the bill uses. At arrival the remaining metres are zero and the
         forecast collapses to exactly the bill's verdict, so the two cannot disagree by
         construction - which is the property the threshold could never have.
         GATES: no forecast until there is a pace worth projecting, which is why the chip stays
         off for the first seconds instead of guessing. 10 m AND 2 s, because either alone is
         gameable - 10 m in a second is a launch, 2 s standing still is not a drive.
         hotLeft is still published for readers that expect a number: it is the clock reading at
         which this same forecast would flip, computed from the same terms. */
      const droveNow = st.carriedDist || 0;
      /* THE CHIP'S REMAINING METRES ARE THE MEASURED ROAD when there is one, and st.dist is only
         the fallback for a fare whose router has not answered yet. One number: the same remM is
         what the distance slot prints, so the forecast and the distance under it cannot be two
         different readings of the same leg. */
      const remM = st.remM == null ? null : Math.max(0, st.remM);
      const remNow = remM != null ? remM : (st.dist == null ? null : Math.max(0, st.dist));
      /* THREE REFUSALS IN A ROW IS THE PLATE STOPPING VOUCHING FOR THE NUMBER, not a reason to
         invent one. It is the same word as a fare priced on a fallback, because it means the same
         thing to the player: what is in this slot is not a measurement. */
      const staleRem = (st.remNulls || 0) >= 3;
      /* THE WORD DISOWNS A NUMBER; IT IS NOT A PUNISHMENT FOR A YOUNG MEASUREMENT. A fare priced
         on a fallback says UNMEASURED from its first frame. A fare priced on the road says it
         only once it HAS a measured number it can no longer refresh - a re-measure refused three
         times running. Before the first good plan there is nothing to disown, and that window is
         the first few metres out of the stand, where the plate prints what it printed in 56. */
      const unmeasured = (st.carryBasis || '') !== 'road' || (staleRem && remM != null);
      const paceNow = st.carriedFor > 0 ? droveNow / st.carriedFor : 0;
      const haveGrade = remNow != null && droveNow >= 10 && st.carriedFor >= 2 && paceNow > 0.5;
      /* ONE-DIRECTIONAL, AND RELEASED AT THE DROP. st.budgetMax is the largest drove+remaining
         this fare has ever measured, so a re-measure can raise the allowance and never lower it
         mid-fare. At the hand-over the bill's own denominator is the verdict - the slip's budget
         is drove/3.85*1.15 by construction - so the latch is released to droveNow there and the
         chip collapses onto the slip exactly as it did before this change. */
      /* AT THE DROP THE REMAINING METRES ARE ZERO IN BOTH HALVES OF THE FORECAST. Releasing only
         the denominator (budgetM to drove) while the numerator still carried the last 8 m of road
         made the chip amber on three of the five fares at the hand-over, on fares the bill then
         graded hot: fare 3 read 23.3 s carried plus 2.4 s of remaining road against a 23.9 s
         allowance, and the slip printed hot because the slip's own rule is carried > drove/3.85
         * 1.15 with no remaining metres in it at all. Both halves now collapse onto that rule,
         which is the rule in the tick that sets st.cold - so the chip and the slip cannot
         disagree at the hand-over by construction, which is the property this forecast was
         built for and the one the first version of the latch broke. */
      const atDrop = st.phase === 'handing' || (remNow != null && remNow <= 0.5);
      const remGrade = atDrop ? 0 : remNow;
      const budgetM = atDrop ? droveNow
        : ((st.budgetMax || 0) > 0 ? st.budgetMax : droveNow + (remNow || 0));
      const budgetTotal = budgetM / 3.85 * GRADE_HEADROOM;
      const gradeNow = haveGrade ? (st.carriedFor + (remGrade || 0) / paceNow > budgetTotal) : null;
      const hotLeft = haveGrade
        ? Math.max(0, Math.min(patience, patience - budgetTotal + (remGrade || 0) / paceNow))
        : null;
      const shortCarry = (st.carriedDist || 0) < CARRY_FLOOR_M;
      /* WHICH ROW IS ON SCREEN, NAMED ONCE AND READ BY BOTH SLOTS THAT CARE.
         shortCarry is a CONDITION - "he has not carried the floor" - and it is true for the
         whole of a short fare, including the normal seconds of a 19 m carry with the plate
         saying TAKE IT TO THE TABLE. The refusal ROW is a different thing: the DRIVE ON
         sentence, drawn by st.tooShort when a hand-over has been refused, and by the handing
         branch below while the carry is still short. The distance used to be nulled on the
         CONDITION, so every short fare lost its metres whether or not the refusal was on
         screen - measured by toggle on 90: carriedDist 0, remM 68.7, remNulls 0, plate.dist
         null; carriedDist 25 and the same plate printed 68.7.
         So the test is the row, not the condition, and the row is spelled once here rather than
         copied into the line and the distance separately: two copies of one truth is how the
         mode gate broke the cards. */
      const refusalRow = !!st.tooShort || (st.phase === 'handing' && shortCarry);
      /* ONE SENTENCE, ONE NUMBER, AND IT COUNTS DOWN AS HE DRIVES. The plate used to print NOT
         CARRIED FAR ENOUGH three times at once - in the handing branch before any press, from the
         latch, and again as line2 - while the direction slot said STOP HERE. So a player was told
         to stop and to go in the same breath, three times, with no number for either the metres
         carried or the floor. What he needs is how much further, and the one verb that gets him
         there: the shortfall, live, so he can watch it fall. */
      const shortLeft = Math.max(0, Math.ceil(CARRY_FLOOR_M - (st.carriedDist || 0)));
      /* A CARRY SHORTFALL IS NOT A DISTANCE, and it used to print in the same unit and the same
         sentence shape as the distance slot beside it: "DRIVE ON - 15 M MORE" next to a slot reading
         0.22 m, which reads as fifteen metres to go when it means fifteen metres of TRAVEL OWED.
         The word CARRY separates them, and it is the verb the refusal is actually about. */
      const DRIVE_ON = 'CARRY ' + shortLeft + ' M MORE';
      /* AT THE TABLE THE VERB IS NOT "DRIVE". In handing the game is asking for a hold, and the
         short-carry row printed CARRY 1 M MORE - which reads as a metre to the table and sends a
         player who is already at it forward. The number is a shortfall in metres CARRIED, not a
         distance to the drop, so at the table it says so: the hold will be refused until the
         carry floor is met, and the sentence names the floor rather than a distance. */
      const SHORT_CARRY_ON = 'DRIVE ON \u00b7 ' + shortLeft + ' M SHORT OF THE CARRY';
      /* NOTHING IN THE LOOP MAY LEAVE HIM ON FOOT WITH A FARE. index owns the step-out, so
         the plate is what makes it recoverable: the words change to the only thing that gets
         the fare back, and no serve or hand-over fires from outside the seat. */
      /* THE SEAT SENTENCE COVERS EVERY LIVE PHASE, not only the ones with a dish aboard. With a
         missing state the stop cannot fire in toShop either, so a plate that says TURN AROUND
         and a distance there sends him to a counter that will not serve him, with nothing on
         screen saying why. The clock only exists once the dish does, so it stays null before
         the pickup. */
      if (!inCar() && st.phase !== 'lost' && st.phase !== 'done') {
        const onFootClock = (st.phase === 'carrying' || st.phase === 'handing') ? st.left : null;
        /* AND NOT WHEN HE IS ALREADY WHERE HE NEEDS TO BE. Walking to the counter is legal now,
           so "get back in the auto" over a player standing inside the ring at the door is a lie
           that sends him the wrong way. */
        /* AND THE STOP HERE BELOW IS stopHere(), NOT atRing(). Inside the ring but outside the
           table's own 0.6, the honest word is the one the driver gets in the same place - TAKE IT
           TO THE TABLE - because the stop he is being offered there would not move the fare. On
           the counter phases the two tests agree by construction, so this fallback is only ever
           printed with a dish aboard. */
        const footLine = inSeat() ? 'STOP HERE'
          : (!atRing(livePx(), livePz(), ring()) ? 'GET BACK IN THE AUTO'
            : (stopHere() ? 'STOP HERE' : 'TAKE IT TO THE TABLE'));
        return { title: 'JOB 1', line: footLine, dist: st.dist,
                 clock: onFootClock, hotLeft, dir: '',
                 /* the same threshold the carrying plate gets: a clock can be urgent while he is
                    out of the seat, and two plates reading two rules is the defect this payload
                    exists to prevent */
                 urgent: onFootClock == null ? null : urgentFor(patience) };
      }
      if (st.noDrop) return { title: 'JOB 1', line: 'NO DROP FOR THIS SHOP', dist: null, clock: st.left, dir: '',
                               urgent: urgentFor(patience) };   /* not the plate's 10 s fallback */
      /* A FARE WITH NO DROP HAS NO DISTANCE. The stop block survives a null customer now, but
         the plate was still printing 0 in the small slot and STOP HERE for a place that does
         not exist - a number for nothing is the same defect as the crash, one layer up. */
      if ((st.phase === 'carrying' || st.phase === 'handing') && !customer)
        return { title: 'JOB 1', line: 'THIS FARE HAS NO DROP', dist: null, clock: st.left, dir: '',
                 urgent: urgentFor(patience) };   /* not the plate's 10 s fallback */
      /* NO CLOCK BEFORE THE PICKUP. A frozen 1:00 that starts when the dish lands reads as a
         clock that was running all along, and the plate already has a vocabulary for a slot
         with nothing to say: clock null prints the distance in the big slot and leaves the
         small one empty. That is honest and it invents no second word. */
      if (st.phase === 'toShop') {
        /* THE CROW IS NOT A DISTANCE WHEN THE LEG WAS NOT JUDGED CLEAR. Three paths all printed
           the straight line and all three printed it as if it were drivable:
             blocked and unroutable - routeAround found no way round, metres stayed null, and the
                                      old expression fell back to st.dist;
             unjudged               - lineClear returns null past PROBE_MAX (600 samples at
                                      0.75 m, so any leg over 450 m), or with no world, or on a
                                      throw: sampled false, straightBlocked false, metres null;
             and the compass bearing at the top of plate() then labelled it AHEAD, which is what
           made an unroutable leg read exactly like a clear one.
           One condition covers the first two, and they are the two that arrive as metres null.
           The third case the reviewer names - a 0.25 m probe calling a line clear that a 1.75 m
           body cannot fit through - does NOT arrive here as a null: straightBlocked is false and the
           plate believes the line is clear, so no condition on this return can close it. That is
           a radius decision in lineClear (PROBE_R 0.25 against the auto's 1.75) and it is
           written down in the handover rather than changed under a fare. */
        const rr0 = routeOf() || {};
        const routed0 = !!rr0.measured, straight0 = !!rr0.straightBlocked, judged0 = rr0.sampled !== false;
        /* STRAIGHT-LINE CROSSING IS NOT A BLOCKED ROAD. straight0 says only that the crow's line
           from the car to the drop passes through a building - in a city where every drop is round
           a corner that is true for most fares, and the plate printed ROAD BLOCKED beside a 388 m
           route that was measured, drawn and correct. The word is now reserved for the leg the
           router could not answer either: a straight line crossed AND no routed metres. */
        const clear0 = judged0 && !(straight0 && rr0.metres == null);
        /* THE WORD AND THE ARROW COME FROM ONE CALL AND ONE DECISION. risingAway() is a stateful
           latch that the old line read twice - once to choose the word, once to choose the arrow -
           so within one frame the two could disagree. It is read once here, the word is built from
           that reading, and the arrow is published exactly when the word came from directionTo.
           Null only for the routed turn word, the empty road-blocked word and the BEHIND fallback:
           those are the three cases with no bearing behind them. */
        const wordAway = risingAway();
        const dirRouted = !!(judged0 && straight0 && rr0.metres != null);
        const dirEmpty = !!(judged0 && straight0 && rr0.metres == null);
        const wordNow = dirRouted ? (rr0.dir || '') : (dirEmpty ? '' : (wordAway ? 'BEHIND' : directionTo(livePx(), livePz(), shop)));
        /* NULL ONLY WHEN THERE IS NO BEARING TO DRAW. This withheld the arrow whenever the word
           came from the routed turn, which is 54 per cent of a toShop leg measured on 160 - and a
           routed LEFT, RIGHT or AHEAD is a bearing word, so the player read a direction with no
           direction drawn beside it. lastBear is the bearing to the target and it is the right
           arrow for a routed direction too. The two cases with no bearing behind them are the
           BEHIND latch, which is a distance behaviour rather than a direction, and the empty
           road-blocked word, which prints nothing at all. */
        const bearNow = (wordNow === 'BEHIND' || wordNow === '') ? null : lastBear;
        return { title: 'JOB 1', line: refusing() ? refuseText
                     : ((judged0 && straight0 && rr0.metres == null) ? shopName + ' \u00b7 ROAD BLOCKED' : shopName),
        /* THE FARE IS PRICED AT ARM, WHICH IS THIS PHASE, so the arithmetic that priced it travels
           here and not only in the carrying payload: a reader of this frame can see which number
           won before the clock exists. THE WORD IS NOT PRINTED IN THIS PHASE, deliberately - the
           slot here holds the distance to the shop, which IS measured (straight line, or the
           probed route when that line is blocked), and replacing a measured instruction with
           UNMEASURED would take the one number he is driving by off the screen to warn him about
           a clock that has not started. The fare's basis becomes visible where the clock does. */
        carryIn: pinnedM > 0 ? Math.round(pinnedM) : null,
        carryRoad: roadDrive > 0 ? Math.round(roadDrive) : null,
        carryRadius: roadDrive > 0 ? 1.75 : null,
        carryBasis: st.carryBasis || null,
        /* THE ROUTED METRES, WHEN THERE IS A ROUTE. st.dist is the straight line; the disc
           draws a routed line and on a blocked approach the two disagree, with the plate
           printing the smaller number beside the longer line. legBlocked only reports metres
           when the straight line is blocked, so a clear leg still uses the distance - and a leg
           it could not judge, or judged blocked with no way round, prints NO distance and one
           word instead of a crow with a compass bearing on it. */
          /* THE NUMBER THE PLAYER READS IS THE DISTANCE TO THE THING, not the length of a route
             recomputed from his heading. The routed length changed when he turned the wheel - two
             frames from the same spot read 37 M and 791 M - and a distance that moves because the
             car rotated is not a distance. The route still draws on the disc and still decides
             whether the way is blocked; it does not set the number on the plate. */
          /* THE CROW NUMBER IS THE CORRECT NUMBER, NOT A WORKAROUND, AND THIS IS THE SECOND TIME
             THIS FILE HAS HAD TO SAY SO. A router number was put in this slot on 12ap52 and
             measured on a live approach where the true distance went 35.5, 29.5, 23.6, 17.8 and
             11.8 m: it printed 41.7 five times running, frozen across 24 m of driving, because a
             route length is cached at 3 m of travel and 1.0 s while the polyline beside it is
             re-tailed from the live position - a line re-anchored to now with a number that is
             not. The crow distance is live, exact and never freezes, which is why it was chosen.
             It was tried again on 151 as "the length of the line the disc draws" and reverted the
             same night for the same reason, and for a second one: routeOf().metres is a NUMBER on
             every live leg (the routed length, or a rounded crow when nothing was routed), so the
             fallback fires only where st.dist was already right and the change silently re-printed
             the same quantity at lower precision. The disagreement the playtester hit was never
             the number - it was not knowing which way he faced, and a word that pointed through
             a wall. Those are the word (R3) and the disc (R5). */
          dist: st.dist,
          clock: null,
          /* THE SAME BEARING AS THE CARRYING LINE, for the same reason: a routed word changes
             when the car rotates, and the toShop slot is read by a player who is doing exactly
             that. Blocked legs still say BLOCKED - that is a fact about the road, not about the
             wheel - but the direction is two points and one angle. */
          /* BLOCKED IS AN ADDITION, NOT A REPLACEMENT. It used to occupy the bearing slot, so on a
             blocked leg the plate printed "47 M BLOCKED" at all thirteen headings and the player was
             given no direction at all - exactly when he most needs to know which way the drop is. The
             bearing keeps the slot and the road state is said in the instruction line beside the name. */
          /* THE WORD IS THE ROAD'S TURN WHEN THE ROAD IS NOT THE CROW. On a leg whose straight
             line is crossed AND which the router measured, the bearing is a direction through a
             building, so the word comes from the route's own first corner instead - the same
             polyline the disc draws, from legBlocked's own turnOf, which is why nothing new is
             computed here. On a clear leg the straight line IS the road, so the bearing is the
             honest word and it stays. When the line is crossed and nothing was measured the line
             above already says ROAD BLOCKED and no direction word is invented on top of it. */
          dir: wordNow,
          /* THE ARROW GOES OUT WITH THE WORD IT WAS QUANTISED FROM, EVERY TIME. This published
             null whenever risingAway() was latched - and risingAway() latches exactly once, at a
             fare arm, when the distance is recomputed from a new held line. So for the first three
             frames of every fare the row carried a word with no arrow, because the angle had been
             computed and then thrown away on the next line. The null is kept only where there is
             genuinely no bearing: the routed turn word and the BEHIND fallback. */
          /* WITHHOLD ONLY WHERE THE WORD IS NOT A BEARING. The previous condition also withheld
             it whenever the leg was judged straight ahead, which is not three frames but half a
             leg - so the row went word-only for the first 22 to 45 m of every straight toShop leg,
             and the carry picked up the mirror image where the distance rose. The word above can
             only be printed from a bearing when it came from directionTo; the routed turn word and
             the BEHIND fallback are the two cases with no bearing behind them, and they are the
             only two that get a null. */
          bear: bearNow };
      }
      /* THE COUNTER SPEAKS while he pulls in: the shop's own voice, and the verb in the
         direction slot, because "stop" is a thing a driver does and not a thing a counter says. */
      /* the plate names the ACTION inside the band, not the shop's dish again */
      /* KNOWN LIMIT, WRITTEN DOWN SO IT IS A DECISION AND NOT AN OVERSIGHT: the number on this
         line is the distance to the SHOP's door, and the dish is at the counter. Today the
         stand is 4.27 m from the fascia on BDR-068 and the band is 7 m, so the two are inside
         one another and the difference cannot be seen. IT BECOMES A BUG THE MOMENT A COUNTER
         SITS DEEPER THAN THE BAND INSIDE ITS SHOP - a mall unit, a food court, a counter at the
         back of a restaurant - because the plate would then say 2 m while the dish is 15 m
         away and the stop would fire at the door. The fix when that day comes is to measure to
         the counter point the chain serves from, not to the fascia; do not widen the band to
         cover it, which would move the stop away from the door for every other shop. */
      /* THE PLATE SPEAKS THE VERB AT THE COUNTER, not the thing he just did. He is already
         stopped inside the band - telling him to stop is narrating the past. What the press
         does is take the dish, and PICK UP THE ... is already this file's own phrase for it. */
      if (st.phase === 'ordering') return { title: 'JOB 1',
        line: refusing() ? refuseText : ('PICK UP THE ' + String(shop.dish || 'ORDER').toUpperCase()),
        dist: st.dist, clock: null, dir: '' };   /* STOP HERE was the same past tense one slot over */
      if (st.phase === 'carrying' || st.phase === 'handing') {
      /* THE DISTANCE ON THIS LEG IS MEASURED, NEVER CORRECTED FROM NOWHERE. legBlocked() gives
         one of three answers and the plate prints each honestly:
           clear            -> the straight line, as before
           blocked, routed  -> the probed route's metres and the turn he has to make first
           blocked, unrouted or unsampled -> the straight line, and NO direction word at all,
                               because the plate knows the line is not clear and has no route
                               to offer. Silence about a corner is honest; a made-up detour is
                               the defect this build gets rejected for. */
      const rr = routeOf() || {};
      /* THE HELD LINE ANSWERS FIRST, and the live route is the fallback for the two cases where
         the held one cannot speak: it was never measured for this fare, or he has left it by
         more than HELD_MAX_DEV and it is stale. A stale held line is not repaired - it is
         dropped, and the next arm measures a new one. */
      const heldAt = heldInfo(livePx(), livePz());
      const heldOk = !!(heldAt && heldAt.dev <= HELD_MAX_DEV);
      /* THE HELD ROUTE ANSWERS ONE QUESTION ONLY: WHICH WAY THE ROAD TURNS. It does not print a
         number - see the comment on the distance slot below. */
      const heldWord = heldOk ? heldTurnWord(livePx(), livePz()) : '';
      const routed = !!rr.measured;
      const judged = rr.sampled !== false;
      const leg = { straightBlocked: !!rr.straightBlocked, metres: rr.metres != null ? rr.metres : null };
      return {
        title: 'JOB 1',
        /* lower case, the card's own voice, with the full stop: the one line in the build
           that tells the player a mistake is not fatal */
        line: refusing() ? refuseText
          : refusalRow ? DRIVE_ON
          : (judged && leg.straightBlocked && rr.metres == null) ? ('TAKE IT TO THE TABLE \u00b7 ROAD BLOCKED')
          : st.spilled ? 'spilled. still deliver it.'
          : (st.cold ? (word + '. still deliver it.')
            : (st.phase === 'handing'
                /* THE FLOOR IS CHECKED BEFORE THE INSTRUCTION, NOT AFTER THE PRESS. The plate
                   used to say STOP AND HAND IT OVER to a player the hand-over was going to
                   refuse, and only then change to NOT CARRIED FAR ENOUGH. An instruction the
                   game has already decided to refuse costs him a decision. */
                ? (refusalRow ? SHORT_CARRY_ON : 'STOP AND HAND IT OVER')
                : 'TAKE IT TO THE TABLE')),
        /* INSIDE THE RING THE ROAD QUESTION IS OVER. The drop is a table inside a shop, so the
           road to it runs round the building to the nearest point an auto can reach: measured
           20.7 m from a position 3.4 m from the table, printed beside STOP AND HAND IT OVER.
           That is the same class as the wrapper's 12 m against a shop 247 m away, one order
           smaller, and it is not shipped. Inside the serve radius the number that matters is
           the walk to the table, and the walk is the straight line; outside it the road is the
           number and it is measured. */
        /* ONE NUMBER AT A TIME WHILE THE REFUSAL IS LIVE. The row prints the clock in one slot and
           the metres-to-the-drop in the next, so with the refusal sentence above it the plate read
           "DRIVE ON - 4 M MORE" beside an unlabelled "0 m": two quantities with no label on either,
           one of them the metres still to CARRY and the other the metres left to DRIVE. While the
           refusal is live the line above already carries the only number that gets him out of it,
           so the row's distance steps aside and the clock keeps the row. */
        /* THE CARRYING LINE PRINTS THE SAME NUMBER THE toSHOP LINE PRINTS: st.dist, the straight
           line to the thing. It printed remM outside the ring - a router result cached to an 8 m
           threshold - and on a measured approach where the true distance went 35.5, 29.5, 23.6,
           17.8, 11.8 m it printed 41.7 five times running, frozen across 24 m of driving. A player
           watching the only number that tells him how far he still has to go was told nothing.
           INSIDE THE RING IT WAS NULL: the comment above says the walk is the straight line and the
           code returned leg.metres, which is null, so the number disappeared where the last few
           metres matter most. One quantity, one expression, both branches. */
        /* st.dist, FOR THE REASON WRITTEN AT LENGTH ON THE toSHOP LINE ABOVE: the crow number is
           live and never freezes, a cached route length is not, and this slot has already carried
           a frozen router number once on 12ap52 and been reverted. The held route speaks in the
           WORD below, not in this number. */
        dist: refusalRow ? null : st.dist,
        unmeasured,
        clock: st.left, cold: st.cold || st.spilled,
        /* THE PLATE DOES NOT OWN THE THRESHOLD. It reads this instead of its own 10, so the
           urgency rule has one writer and a fare's own clock decides when it warns. */
        urgent: urgentFor(patience),
        spilled: !!st.spilled, spillAt: st.spillAt || 0,
        hotLeft, grade: gradeNow,
        /* THE ARITHMETIC THAT PRICED THIS FARE, so a reader can see which number won: the plan's
           metres, the road the A* measured, the radius it measured at, and the basis. */
        carryIn: pinnedM > 0 ? Math.round(pinnedM) : null,
        carryRoad: roadDrive > 0 ? Math.round(roadDrive) : null,
        carryRadius: roadDrive > 0 ? 1.75 : null,
        carryBasis: st.carryBasis || null,
        /* NOT STOP HERE WHILE HE IS BEING ASKED TO DRIVE. The two words were printed on the same
           plate. STOP AND HAND IT OVER still carries the press when the carry is long enough. */
        /* THE WORD IS A BEARING, NOT A ROUTE. It was read off the route the game recomputes from
           the car's own heading, so rotating the car changed which road it thought he would take
           and the word jumped between neighbouring headings - measured on 109: RIGHT at 0, 30 and
           90 degrees off the bearing, AROUND at 60 and 120. Two points give one answer. The route
           still drives the minimap line; it no longer speaks on the plate. */
        /* THE CURRENT POSITION, NOT THE PREVIOUS TICK'S. lastPx/lastPz are the position at the
           last tick; at 60 fps that is 16 ms of travel and invisible, and at 2.3 fps it is nearly
           three metres at 7 m/s - enough to flip a 70 degree bucket. The playthrough measured the
           consequence: BEHIND printed on forty frames while the distance to the drop was falling.
           The plate is read by whoever is driving, and the slow instrument is the one that has to
           be told the truth. */
        /* A LEG WHOSE CROW LINE IS CROSSED AND WHICH NOTHING MEASURED PRINTS NO WORD AT ALL -
           not the held route's, not the bearing's. The line above already says ROAD BLOCKED, and
           a direction invented on top of it is the thing the pickup leg's own comment forbids.
           The held word is checked only where the live leg is not in that state. */
        dir: st.phase === 'handing' ? (shortCarry ? '' : 'STOP HERE')
          : ((judged && leg.straightBlocked && rr.metres == null) ? ''
            : (heldWord
              || (rr.metres != null ? (rr.dir || '')
                : (risingAway() ? 'BEHIND' : directionTo(livePx(), livePz(), legEnd()))))),
        /* THE CARRY LEG PUBLISHES ITS BEARING, WHICH IT NEVER DID. The pickup leg has published
           bear since the arrow was drawn; this leg published only the word, so during a carry the
           plate had no angle to draw and no angle to quantise a word from - the glyph hid and the
           router's TURN word went through unchallenged. A fix that derived the word from the
           bearing therefore passed its test on the pickup leg and changed nothing on the carry,
           which is where a player spends the fare. lastBear is set by the directionTo call in the
           expression just above whenever that branch runs, and the drop is the target of this leg,
           so this is the bearing to the drop: the same quantity the arrow rotates to. */
        bear: lastBear,
        line2: null,   /* the third print of the same sentence: the line above carries it, once */
        auto: null,
        /* THE MARK IS ABOVE A CLEAN DRIVE'S OWN COST. The brief's arithmetic gives a clean
           300 m drive 0.42 and one crash 0.76, so a 0.34 mark would have printed SPILLING on
           a perfect run and paid the cold rate for it. 0.5 sits between the two: clean stays
           clean, one mistake is marked, two are fatal. */
        /* THE FIRST IMPACT IS NOW VISIBLE. It was 0.5, and a crash adds 0.34 - so the first of the
           two strikes that fill the meter printed NOTHING and the word SPILLING appeared only on the
           second, already past half. Measured on 137: bump 1 at 13 m carried was completely silent,
           bump 2 at 21 m was the first thing the player ever saw. The rule punishes from the first
           impact; it now says so from the first impact. 0.34 is one crash, exactly. */
        /* TWO WORDS, BECAUSE THE METER HAS TWO STATES. It printed SPILLING from the first
           impact, so a player read SPILLING for fifty metres while nothing had spilled and the
           fare was still winnable - measured on the playthrough: 186 frames and 50.65 m of
           SPILLING with the dish still in hand. A partly charged meter is AT RISK; SPILLED is
           only true once it is gone. */
        coldMark: st.cold || (st.spill || 0) >= 0.34,
        coldWord: st.spilled ? 'spilled' : ((st.spill || 0) >= 0.34 ? 'at risk' : word),
        hold: null
      };
      }
      /* NO DISTANCE IN THE LOST STATE. It printed "FARE LOST / 0 M", and a zero where a
         distance belongs is the same class of lie as a hidden pill with text in it. */
      if (st.phase === 'lost') return { title: 'JOB 1', line: st.lostKind === 'late' ? 'TIME UP' : 'FARE LOST', dist: null, clock: null, cold: true };
      return { title: 'JOB 1', line: 'DONE', dist: null, clock: null };
    },
    /* what the loss screen prints: a band, the dish struck through, one sentence, and the
       fare that is not being paid. No percentage, no rank, no streak, no stars. */
    loss() {
      /* NO NUMBER IN THIS SENTENCE. It used to print ", N m from the table" where N was
         st.spillAt - the SPILL EVENT COUNTER, not a distance. The card said "2 m from the
         table" while the table was 66.8 m away, and it looked consistent because the number
         it printed was consistently the number of spills. A wrong number is worse than no
         number, and there is no measurement here to redirect: a real distance would have to be
         recorded against the drop target at the moment of the spill, which is a new field for
         a clause nobody asked for. */
      const sentence = st.lostKind === 'spilled'
        ? 'Spilled on ' + (shop.street || 'the way') + '.'
        : (st.lostKind === 'late'
          ? 'Out of time. The clock on the plate ran out on ' + (shop.street || 'the way') + '.'
          : 'Went cold on the way. The table had gone.');
      /* THE BAND IS THE VERDICT, AND A TIMEOUT IS NOT A LOST FARE. A fare that ran out of time
         was never delivered and can be driven again with a full clock; a spilled dish is a fare
         that ended badly. Calling both FARE LOST is what made the shift bill print a timeout as
         "lost - <dish>  cold", the wrong word for the time and the wrong claim about the food. */
      return { band: st.lostKind === 'late' ? 'TIME UP' : 'FARE LOST',
               shop: shop.name, dish: shop.dish, sentence, fare: 0, kind: st.lostKind || 'spilled' };
    },
    /* THE ONE SETTLEMENT, IN ONE PLACE. cold and spilled are DERIVED rather than read off the
       flags, because the card is written before handOver() has had a chance to set them - the
       derivation is the same test handOver uses, so asking early and asking late give the same
       answer, and the first ask latches it for every later reader. */
    settle() {
      if (settled) return settled;
      /* THE LATCH WAS DESIGNED FOR A ONE-FRAME GAP AND USED ACROSS A MINUTE. settle() latched on
         the first ask, and the first ask is at the COUNTER: chain.js and index.html both ask while
         the phase is toShop, where st.left is rewritten to patience every frame and is not a clock
         at all. So a 26 s fare latched left 26 and paid round(26 x 0.25) = 7 whether the player
         arrived with 17 s on the clock or 2. The formula was always right; the moment was wrong.
         Nothing settles before the drop now - handing, done, or carrying with the stop held long
         enough to be the serve the chain acts on (the chain serves on stopReady while the job only
         enters handing 0.6 m inside the ring, so a car stopped 6.4 to 7.0 m out still asks).
         AND THE CLOCK MUST HAVE RUN: fareT > 0. Without it the carrying clause fires on the SERVE -
         the car is stopped at the shop, the phase has just turned to carrying and stopHeld is already
         past the hold, so the first ask latched st.left = patience with zero seconds carried. On an
         unboxed fare that reads the same as the truth, which is why it looked fixed; on a boxed fare
         it printed 26 s of bonus on a fare with 17 s left.
         AND THE CAR MUST BE AT THE DROP, not merely stopped. stopReady() has no phase and no distance,
         and the chain asks bill() at every door it serves, so a car that stopped inside ANOTHER shop's
         radius mid-carry satisfied the old clause and settled the fare there with the clock still high -
         measured on a Copper Chimney fare: bonus 21 of a possible 21 latched with zero metres driven.
         The distance to the drop is the test, so stopping anywhere that is not the table settles
         nothing. */
      /* A LOST FARE SETTLES NOTHING, STATED HERE RATHER THAN INFERRED. The clause below already
         excludes it - 'lost' is none of handing, done or carrying - but the playthrough printed a
         bill of fare 13, bonus 21, paid 34 beside a card reading FARE +0 on the same screen, because
         the value was LATCHED before the loss and the latch outranks every later test. A latch is
         only as good as its first write, so the first write is now refused while the fare is lost. */
      if (st.phase === 'lost' || st.lostKind) return null;
      if (!(st.phase === 'handing' || st.phase === 'done'
            || (st.phase === 'carrying' && (st.stopHeld || 0) >= STOP_HOLD_S && (st.fareT || 0) > 0
                && st.dist != null && st.dist <= ring()))) return null;   /* ring(), not serveR(): the settle and the stop name one pad */
      const coldNow = !!(st.cold || st.carriedFor > CARRY_BUDGET_S());
      const spilledNow = !!(st.spilled || (st.spill || 0) >= 0.5);
      const leftNow = Math.max(0, st.left);
      /* NO BONUS ON A COLD OR SPILLED DISH - see BONUS_PER_SEC. */
      /* THE BONUS PAYS ON NET TIME, NOT ON THE CLOCK. On a boxed fare patience is exactly twice
         patienceUnboxed, so left alone a doubled 32 s clock leaves 47 s and would pay +12 - more
         than the dish. The gate already subtracts the box's added seconds before comparing; the
         bonus does the same, so a boxed fare pays +4 like an unboxed one. The box saves a fare
         from going cold; it does not double the score.
         THE CLAMP LIVES AT THE SOURCE, not in the last function: on a boxed fare that used the
         box's time, left - boxAdded is negative (that is precisely the fare the box rescued), so
         netLeft is floored here and every reader downstream sees one number. */
      const boxAdded = Math.max(0, patience - (st.patienceUnboxed > 0 ? st.patienceUnboxed : patience));
      const netLeft = Math.max(0, leftNow - boxAdded);
      const bonus = (coldNow || spilledNow || st.repeat) ? 0 : timeBonus(netLeft);
      const coldCost = Math.round(fare / 4);
      /* clean +13 +bonus, hit once +9 with the mark, hit twice lost: one mistake hurts, two ends it */
      const paid = spilledNow ? Math.round(fare * 0.4)
                 : (coldNow ? fare - coldCost : fare + bonus);
      settled = { coldNow, spilledNow, leftNow, netLeft, boxAdded, bonus, coldCost, paid };
      return settled;
    },
    bill() {
      const S = this.settle();
      if (!S) return null;
      /* the cost is a quarter of the fare, so it stings the same on a 12 fare and a 40 */
      const coldCost = S.coldCost;
      return {
        dish: shop.dish, shop: shop.name,
        /* FLOORED ONCE, HERE, so the display and any other reader see the same number. Rounding it
           here printed 0.65 s of carry as one second on the row that decides the verdict. */
        carried: Math.floor(st.carriedFor), limit: patience,
        /* the metres the budget was derived from, so the slip can name them */
        drove: Math.round(st.carriedDist || 0),
        /* THE BILL'S COLD WORD IS A COLD WORD, NOT THE SHOP'S VERB. This field carried `word`,
           which is the shop's own verb ("TAKE IT TO THE TABLE"), and bill.js prints it in the
           row that says how the dish arrived - so a fare that went cold by time read
           "arrived TAKE IT TO THE TABLE". Both readers of this field (bill.js 164 and 198) want
           the cold word and nothing wants the verb, so the field is corrected, not the readers. */
        cold: S.coldNow, coldWord: S.coldNow ? 'cold' : null, lostAfter: (st.cold || S.coldNow) ? Math.round(st.lostAt) : 0,
        /* A SPILLED DISH STILL DELIVERS, and the bill says where it went over: a named loss
           is what the reference's failure card does, and it is the one kind of loss the
           card's own rules allow us to print. */
        /* TWO MEANINGS IN ONE NAME IS A DATA ERROR WAITING TO HAPPEN. This fell back to the
           distance carried when nothing spilled, so on a clean fare the field held the odometer
           and on a spilled one it held the spill - and the row that prints it is gated on
           `spilled`, so nothing on screen was wrong today and the next reader would have believed
           the odometer was a spill distance. Null unless something actually spilled; the row
           already reads the flag and needs no other guard. */
        spilled: S.spilledNow, spillAt: S.spilledNow ? (st.spillAt || Math.round(st.carriedDist || 0)) : null,
        /* the grade's own budget, so "arrived cold" can name what was exceeded: the clock on
           the plate is patience, the carry budget is patience - 25, and a bill that prints
           limit 1:00 beside carried 0:40 and the word cold reads as a mistake without it */
        carryBudget: CARRY_BUDGET_S(),
        /* the gate this fare was measured by, so the slip and the card describe the same fare */
        gate: st.gate || null,
        fare, coldCost,
        /* THE SCORE, ON THE SLIP: what the clock left is worth, and the total he is paid. The
           bill prints the bonus on its own row, so the receipt closes in his head:
           the dish +10, time left +4, FARE +14. */
        bonus: S.bonus, timeLeft: S.netLeft, repeat: !!st.repeat,
        paid: S.paid
      };
    }
  };
}
