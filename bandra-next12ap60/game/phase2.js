/* phase2.js - ONE FILE, NO IMPORTS, for the page to mount.
 *
 * WHY THIS EXISTS: an earlier mount imported four sibling modules that lived in the agent's
 * deliverable folder and never in the build tree, so a studio that copied the mount alone got
 * failed imports on its first line and a try/catch that swallowed them - a build that looked
 * mounted and did nothing. This file is the generator and the mount in one scope, so copying
 * one file cannot fail.
 *
 * WHAT IT USES, all of it already in the page: BANDRA_CARDS.save.state.seen,
 * BANDRA_CARDS.chain.replan(doors), __foot.game.player, __bill, __job, __shift.
 *
 * Mount with:  import('./phase2.js').then(m => m.mountPhase2())
 *
 * V5 IS AUTHORED; THIS GENERATOR DEALS FROM SHIFT 2. The two are required to agree on the
 * door-drop PAIRS - the same shop, the same venue, the same driven carry and the same clock -
 * and not on the order. A fresh profile re-dealt from the spawn takes Guru Kripa before Copper
 * Chimney at fare 3, because the arc scores hop + carry minus the freshness discount rather
 * than nearest-door-first. That is not a defect: the player never sees a generated shift 1.
 *
 * THE RECENT WINDOW IS THE LEVER, NOT THE PASS ORDER. There are eight venue boards and five
 * fares a shift, so a two-shift window excludes all eight venues and can never be satisfied:
 * every fare falls through to a repeat whatever the pass order is. A one-shift window leaves
 * exactly three venues free, which is all the variety this pool can give. Measured over six
 * shifts from the v5 spawn: two shifts 22/30 venue repeats, one shift 14/29. Re-tuning the pass
 * order instead moves nothing - with every venue named, the two orders are identical.
 */





/* ---------- the shift generator ---------- */
const __loop = (() => {
/* shift-loop.js - WHAT HAPPENS AFTER FARE FIVE.
 *
 * The chain is five fares and then the card. This is the thing that deals the next five.
 *
 * THE RULE THAT MAKES IT WORK, and it is the one property v5 has that a hand-written order
 * cannot keep: FARE 1 IS THE NEAREST UNSERVED DOOR TO WHERE THE PLAYER IS STANDING. The
 * opening is the first thirty seconds of the game and it has to be short every time, not
 * just the first time. v5 opens 16.8 m from the spawn; this keeps that true on every shift,
 * wherever the last one ended, with no authored order at all.
 *
 * THEN THE ARC, the same rule the chain was built on: each next pickup is the nearest
 * unserved door to the previous drop, and venues are dealt without repeats inside a shift.
 *
 * FRESH FIRST, THEN THE LEAST-RECENTLY-SERVED. The album is the long progression, so a door
 * the player has never served is always preferred. When the fresh doors run out for a venue
 * - and they do, see THE CONTENT BUDGET below - the shift fills with the shops served
 * longest ago rather than refusing to deal.
 *
 * THE BAND WIDENS TWICE AND THEN STOPS. Shifts 1 and 2 deal inside 60-300 m; from shift 3
 * the band is 60-450 m. It does not widen again: the next step needs a 688 m carry and a
 * twelve-minute shift, which is a different game. Carries and transits below are DRIVEN
 * metres, measured with a BFS over the tile's collision grid on 12ap3, the same matrix
 * chain-five-v5.json came from. They are not straight lines and must not be recomputed as
 * such: the 3.85 m/s the clock formula uses is a driven pace.
 *
 * THE CONTENT BUDGET, measured, so nobody expects more than there is:
 *   after shift 1 (the five authored fares) the album is 5 of 17
 *   shift 2 can take 3 fresh shops, shift 3 takes 2, then 1 a shift
 *   the album reaches 14 of 17 after seven shifts; ELCO and Sixteen 33 can never be a fare
 *   at a 450 m band and stay free-roam cards, which is the owner's call and a feature.
 */

const DOORS = [{"id":"BDR-004","name":"ELCO","street":"Hill Road","stand":[-142.97,679.83],"dish":"pani puri","fare":6},{"id":"BDR-042","name":"Merwans Cake Shop","street":"Gurunanak Marg","stand":[383.07,416.1],"dish":"Fresh Cream Pastry","fare":9},{"id":"BDR-067","name":"Guru Kripa Pani Puri","street":"Linking Road","stand":[200.41,126.05],"dish":"pani puri","fare":6},{"id":"BDR-068","name":"Copper Chimney","street":"Linking Road","stand":[199.14,120.29],"dish":"butter chicken","fare":13},{"id":"BDR-094","name":"Persian Darbar","street":"Linking Road","stand":[231.4,207.21],"dish":"mutton raan biryani","fare":11},{"id":"BDR-103","name":"Tavaa Restaurant","street":"24th Road","stand":[-219.35,263.81],"dish":"Mutton Seekh Kabab","fare":11},{"id":"BDR-108","name":"Bora Bora","street":"30th Road","stand":[-18.55,-17.1],"dish":"African Grilled Chicken","fare":10},{"id":"BDR-109","name":"GOH JIA TING","street":"30th Road","stand":[-22.65,-17.27],"dish":"Crispy Prawn Tempura Roll","fare":10},{"id":"BDR-198","name":"The Bar Stock Exchange","street":"33rd Road","stand":[-44.52,-382.6],"dish":"Truffle Fries","fare":10},{"id":"BDR-235","name":"Vietnom Mumbai","street":"23rd Road (St. Theresa\\","stand":[-130.9,-431.03],"dish":"Pho With Chicken","fare":12},{"id":"BDR-239","name":"Pomodoro","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-366.65,-266.64],"dish":"Handmade Pasta","fare":13},{"id":"BDR-242","name":"Tamari","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-366.32,-272.07],"dish":"Sushi Tacos","fare":12},{"id":"BDR-258","name":"Bombay Brioche","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-365.15,-337.21],"dish":"Strawberry French Toast","fare":10},{"id":"BDR-260","name":"Chocolateria San Churro","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-365.11,-342.81],"dish":"Churros Medio","fare":8},{"id":"BDR-261","name":"Kunafa World","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-365.11,-346.01],"dish":"Classic Cream Kunafa","fare":10},{"id":"BDR-267","name":"Sixteen 33","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-376.1,-361.35],"dish":"1633 Chilli Chicken","fare":10}];

/* SEVENTEEN DOORS EXIST IN THE WORLD; SIXTEEN ARE HERE. The seventeenth is BDR-075 Maaji's
   Foods on General Arun Kumar Vaidya Marg, stand [-270.03, 991.57]. Its nearest venue is
   Hakkasan at 879.6 m straight line, so no driven carry can ever fall inside a 450 m band and
   it can never be a fare in this game. It is left out rather than carried as a door that can
   never serve. The album still reads 14 of 17: ELCO (BDR-004) and Sixteen 33 (BDR-267) are in
   this list and out of band, and Maaji's is the seventeenth. */

const VENUES = [{"id":"BDR-055","name":"Dessertaria","stand":[235.83,218.9],"named":true,"street":"Linking Road"},{"id":"BDR-063","name":"Kuuraku","stand":[271.83,128.65],"named":true,"street":"Swami Vivekanand Road"},{"id":"BDR-064","name":"Seasee","stand":[271.98,124.12],"named":true,"street":"Swami Vivekanand Road"},{"id":"BDR-079","name":"Hakkasan","stand":[-12.49,150.53],"named":true,"street":"Waterfield Road"},{"id":"BDR-125","name":"Doner Shack","stand":[24.2,-169.2],"named":true,"street":"Waterfield Road"},{"id":"BDR-119","name":"Bombay Coffee House","stand":[20.0,-150.4],"named":true,"street":"Waterfield Road"},{"id":"BDR-113","name":"Masa Bakery Bandra","stand":[253.49,-201.09],"named":true,"street":"36th Road"},{"id":"BDR-127","name":"Eat Around the Corner","stand":[-179.87,-40.62],"named":true,"street":"24th Road"}];

/* driven metres, door -> venue */
const CARRY = {"BDR-004":{"BDR-055":668.4,"BDR-063":772.2,"BDR-064":774.8,"BDR-079":589.2,"BDR-125":923.6,"BDR-119":903,"BDR-113":1098.4,"BDR-127":831.8},"BDR-042":{"BDR-055":257.8,"BDR-063":332.6,"BDR-064":337.6,"BDR-079":549.2,"BDR-125":756.4,"BDR-119":743,"BDR-113":707,"BDR-127":808.2},"BDR-067":{"BDR-055":107.4,"BDR-063":82.8,"BDR-064":85.4,"BDR-079":270,"BDR-125":392,"BDR-119":378.6,"BDR-113":393.6,"BDR-127":468.4},"BDR-068":{"BDR-055":113.8,"BDR-063":89.2,"BDR-064":91.8,"BDR-079":275.6,"BDR-125":385.6,"BDR-119":372.2,"BDR-113":387.2,"BDR-127":465},"BDR-094":{"BDR-055":15.4,"BDR-063":111.4,"BDR-064":116.4,"BDR-079":289,"BDR-125":486,"BDR-119":472.6,"BDR-113":487.6,"BDR-127":548},"BDR-103":{"BDR-055":526,"BDR-063":557.2,"BDR-064":559.8,"BDR-079":277,"BDR-125":567.2,"BDR-119":546.6,"BDR-113":799,"BDR-127":322.8},"BDR-108":{"BDR-055":412,"BDR-063":373.2,"BDR-064":368.2,"BDR-079":179.2,"BDR-125":169.2,"BDR-119":148.6,"BDR-113":393.8,"BDR-127":171.2},"BDR-109":{"BDR-055":416,"BDR-063":377.2,"BDR-064":372.2,"BDR-079":183.2,"BDR-125":170.8,"BDR-119":150.2,"BDR-113":395.4,"BDR-127":167.2},"BDR-198":{"BDR-055":720,"BDR-063":679.8,"BDR-064":674.8,"BDR-079":567.2,"BDR-125":247.2,"BDR-119":264.6,"BDR-113":406.8,"BDR-127":403.2},"BDR-235":{"BDR-055":801.6,"BDR-063":761.4,"BDR-064":756.4,"BDR-079":644.6,"BDR-125":324.6,"BDR-119":342,"BDR-113":528.2,"BDR-127":411},"BDR-239":{"BDR-055":918.6,"BDR-063":878.4,"BDR-064":873.4,"BDR-079":659,"BDR-125":477.2,"BDR-119":488.6,"BDR-113":696.6,"BDR-127":369.4},"BDR-242":{"BDR-055":923.4,"BDR-063":883.2,"BDR-064":878.2,"BDR-079":663.8,"BDR-125":484.6,"BDR-119":496,"BDR-113":704,"BDR-127":374.2},"BDR-258":{"BDR-055":950.8,"BDR-063":910.6,"BDR-064":905.6,"BDR-079":703.8,"BDR-125":459.4,"BDR-119":470.8,"BDR-113":678.8,"BDR-127":433.4},"BDR-260":{"BDR-055":956.8,"BDR-063":916.6,"BDR-064":911.6,"BDR-079":709.8,"BDR-125":465.4,"BDR-119":476.8,"BDR-113":684.8,"BDR-127":439.4},"BDR-261":{"BDR-055":959.8,"BDR-063":919.6,"BDR-064":914.6,"BDR-079":712.8,"BDR-125":468.4,"BDR-119":479.8,"BDR-113":687.8,"BDR-127":442.4},"BDR-267":{"BDR-055":994.4,"BDR-063":954.2,"BDR-064":949.2,"BDR-079":731.4,"BDR-125":501.2,"BDR-119":512.6,"BDR-113":720.6,"BDR-127":461}};

/* driven metres, venue -> door */
const TRANSIT = {"BDR-055":{"BDR-004":669,"BDR-042":257.2,"BDR-067":108,"BDR-068":114.4,"BDR-094":15.4,"BDR-103":525.4,"BDR-108":411.4,"BDR-109":415.4,"BDR-198":720.6,"BDR-235":801.6,"BDR-239":919.2,"BDR-242":922.8,"BDR-258":950.8,"BDR-260":956.8,"BDR-261":959.8,"BDR-267":978.4},"BDR-063":{"BDR-004":772.2,"BDR-042":331.4,"BDR-067":82.8,"BDR-068":89.2,"BDR-094":110.8,"BDR-103":556.6,"BDR-108":372.6,"BDR-109":376.6,"BDR-198":679.8,"BDR-235":760.8,"BDR-239":878.4,"BDR-242":882,"BDR-258":910,"BDR-260":916,"BDR-261":919,"BDR-267":937.6},"BDR-064":{"BDR-004":774.8,"BDR-042":336.4,"BDR-067":85.4,"BDR-068":91.8,"BDR-094":115.8,"BDR-103":559.2,"BDR-108":367.6,"BDR-109":371.6,"BDR-198":674.8,"BDR-235":755.8,"BDR-239":873.4,"BDR-242":877,"BDR-258":905,"BDR-260":911,"BDR-261":914,"BDR-267":932.6},"BDR-079":{"BDR-004":589.2,"BDR-042":548,"BDR-067":270,"BDR-068":275.6,"BDR-094":289,"BDR-103":276.4,"BDR-108":178.6,"BDR-109":182.6,"BDR-198":567.2,"BDR-235":644,"BDR-239":659,"BDR-242":662.6,"BDR-258":703.2,"BDR-260":709.2,"BDR-261":712.2,"BDR-267":730.8},"BDR-125":{"BDR-004":929.2,"BDR-042":755.2,"BDR-067":392,"BDR-068":385.6,"BDR-094":485.4,"BDR-103":566.6,"BDR-108":169.2,"BDR-109":170.8,"BDR-198":247.2,"BDR-235":324,"BDR-239":477.2,"BDR-242":483.4,"BDR-258":466,"BDR-260":472,"BDR-261":475,"BDR-267":501.2},"BDR-119":{"BDR-004":908.6,"BDR-042":741.8,"BDR-067":378.6,"BDR-068":372.2,"BDR-094":472,"BDR-103":546,"BDR-108":148.6,"BDR-109":150.2,"BDR-198":264.6,"BDR-235":341.4,"BDR-239":488.6,"BDR-242":494.8,"BDR-258":477.4,"BDR-260":483.4,"BDR-261":486.4,"BDR-267":512.6},"BDR-113":{"BDR-004":1099,"BDR-042":696,"BDR-067":394.2,"BDR-068":387.8,"BDR-094":487.6,"BDR-103":799,"BDR-108":394.4,"BDR-109":396,"BDR-198":406.8,"BDR-235":527.6,"BDR-239":697.2,"BDR-242":703.4,"BDR-258":686,"BDR-260":692,"BDR-261":695,"BDR-267":721.2},"BDR-127":{"BDR-004":827,"BDR-042":807,"BDR-067":468.4,"BDR-068":465,"BDR-094":548,"BDR-103":322.2,"BDR-108":170.6,"BDR-109":166.6,"BDR-198":403.2,"BDR-235":410.4,"BDR-239":369.4,"BDR-242":373,"BDR-258":432.8,"BDR-260":438.8,"BDR-261":441.8,"BDR-267":460.4}};

/* driven metres, spawn -> door, for the very first shift only */
const SPAWN_TO_DOOR = {"BDR-004":766.4,"BDR-042":648,"BDR-067":289.4,"BDR-068":283,"BDR-094":382.8,"BDR-103":431.6,"BDR-108":16.8,"BDR-109":20.8,"BDR-198":395.6,"BDR-235":472.4,"BDR-239":527,"BDR-242":530.6,"BDR-258":558.6,"BDR-260":564.6,"BDR-261":567.6,"BDR-267":586.2};

const BAND = { early: [60, 300], late: [60, 450], widensAtShift: 3 };
/* A VENUE IS NOT DEALT IF ITS CHEAPEST PAIR IS STILL FAR. Masa Bakery Bandra's only valid
 * pair is a 406.8 m carry, so a shift that ends there opens 387.8 m from the nearest door
 * that can serve - the worst opening in the game by more than 200 m. Every other venue is
 * 178.6 m or better. The threshold is the number that keeps the worst opening under 200 m. */
const VENUE_CHEAPEST_MAX = 350;
const SHIFT_LEN = 5;
const CLOCK = { pace: 3.85, overhead: 25, floor: 60 };

const bandFor = (shiftIndex) => (shiftIndex >= BAND.widensAtShift ? BAND.late : BAND.early);
const clockFor = (carryM) => Math.max(CLOCK.floor, Math.round(carryM / CLOCK.pace + CLOCK.overhead));
const lineFor = (venue) => (venue && venue.named ? 'STOP AT ' + venue.name.toUpperCase() : 'STOP IN THE RING');

const byId = (list) => { const m = {}; for (const x of list) m[x.id] = x; return m; };
const DOOR = byId(DOORS), VENUE = byId(VENUES);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/* how far it is to a door from wherever the player is: from a venue the driven matrix, from
   anywhere else the straight line, because the caller only knows a position at that point */
function toDoor(from, doorId) {
  if (!from) return null;
  if (from.venue && TRANSIT[from.venue.id] && TRANSIT[from.venue.id][doorId] != null)
    return TRANSIT[from.venue.id][doorId];
  const d = DOOR[doorId];
  if (!d) return null;
  return dist([from.x, from.z], d.stand);
}
function toVenue(fromVenueId, doorId) {
  if (fromVenueId && TRANSIT[fromVenueId] && TRANSIT[fromVenueId][doorId] != null)
    return TRANSIT[fromVenueId][doorId];
  return null;
}

/* THE DEAL. Pure: give it where the player is, which doors they have served, and which
   shift this is, and it returns five fares or fewer, plus why. */
function deal({ from = null, served = [], shiftIndex = 1, freshBonus = 250, len = SHIFT_LEN, recentVenues = [] } = {}) {
  const band = bandFor(shiftIndex);
  const servedSet = new Set(served);
  const usedDoors = new Set();
  const usedVenues = new Set();
  const recentSet = new Set(recentVenues || []);   /* venues the last shifts already used */
  const fares = [];
  let pos = from;                 /* {x,z} or {venue:{id,...}} */
  const order = [];               /* every door, sorted by distance from the current position, once */

  /* THE VENUE IS CHOSEN TO KEEP THE SHIFT SHORT, NOT TO HIT A TARGET CARRY. The first version
     of this picked the venue whose carry was closest to 140 m and it dealt twelve-minute
     shifts: a carry that lands mid-band can leave the player a quarter of the map from the
     next pickup, and the transit is what the shift is actually made of. So the pair is scored
     on what the player actually drives - the hop to the door plus the carry - with the
     freshness discount applied at the door, one level up. */
  const cheapestOf = (v) => {
    let c = Infinity;
    for (const did in CARRY) { const x = CARRY[did] && CARRY[did][v.id]; if (x != null && x < c) c = x; }
    return c;
  };
  /* A DROP NAMES THE SHOP ON THE PLATE, SO THE BOARD HAS TO CARRY THE NAME. VENUES marks the
     five boards that do; the other three are places in the places data whose board does not read
     the name, and lineFor() sends those to 'STOP IN THE RING' rather than name a shop the player
     cannot see. So a named venue is preferred on every fare, and an unnamed one is dealt only
     when nothing named can serve from that door inside the band. A named-only rule would have
     matched chain-five-v5.json exactly, but it leaves eight of the seventeen doors with an
     in-band drop - Tavaa, Pomodoro, Tamari, Bombay Brioche, Chocolateria and Kunafa lose their
     only one - and the album would stall at 8 of 17 instead of the 14 in the budget above. */
  const pickVenue = (doorId, hopM) => {
    /* FOUR PASSES, IN THIS ORDER, AND WHY EACH ONE EXISTS:
         1 named, not used in the last shifts    a name on the plate AND a board he has not used
         2 unnamed, not used recently            fresh beats named when the name is only a repeat
         3 named, even if a recent shift used it the name, once no fresh board can serve the door
         4 unnamed, recent                       the repeat that cannot be avoided - marked on
                                                 the fare as venueAgain so the card and the plate
                                                 can name it as a repeat
       FRESH BEFORE NAMED, ON THE OWNER'S CALL, AND THE ARITHMETIC IS WHY. There are eight venues
       and five fares in a shift, so with named first the named pass fills every shift with the
       same five and every fare from shift 2 is a repeat: a flag that fires on four fares out of
       five is not a flag, it is the loop. Swapping the two trades named plates for variety, and
       the price is counted per shift in shift-loop.md rather than assumed. What is left as a
       repeat is still marked, never silent. */
    for (const [namedOnly, avoidRecent] of [[true, true], [false, true], [true, false], [false, false]]) {
      let best = null;
      for (const v of VENUES) {
        if (usedVenues.has(v.id)) continue;
        if (namedOnly && !v.named) continue;
        if (avoidRecent && recentSet.has(v.id)) continue;
        if (cheapestOf(v) > VENUE_CHEAPEST_MAX) continue;
        const c = CARRY[doorId] && CARRY[doorId][v.id];
        if (c == null || c < band[0] || c > band[1]) continue;
        const score = (hopM || 0) + c;
        if (!best || score < best.score) best = { score, venue: v, carry: c };
      }
      if (best) return best;
    }
    return null;
  };

  /* THE RULE, NOT A WEIGHTING OF ZERO: fare 1 is the nearest door that can serve, full stop.
     It is handled before the cost loop and it cannot be outbid by freshness or by anything
     else that gets added to the cost function later. A cost function that can outbid the
     nearest door has broken the only property this whole design rests on. */
  if (len > 0) {
    const first = DOORS
      .filter(d => !usedDoors.has(d.id))
      .map(d => ({ d, dd: toDoor(pos, d.id) }))
      .filter(x => x.dd != null)
      .sort((a, b) => a.dd - b.dd)
      .find(x => pickVenue(x.d.id, x.dd));
    if (!first) return { shift: shiftIndex, band, fares: [], fresh: 0, repeats: 0, streets: [], carries: [], clocks: [], drive_m: 0 };
    const v = pickVenue(first.d.id, first.dd);
    const fare = {
      n: 1, id: first.d.id, shop: first.d.name, street: first.d.street,
      dish: first.d.dish, fare: first.d.fare,
      venue: v.venue.id, venueName: v.venue.name, venueStreet: v.venue.street,
      drop: v.venue.stand, carry_m: v.carry, transit_m: first.dd,
      clock_s: clockFor(v.carry), line: lineFor(v.venue), fresh: !servedSet.has(first.d.id),
      venueAgain: recentSet.has(v.venue.id)
    };
    fares.push(fare);
    usedDoors.add(fare.id); usedVenues.add(fare.venue);
    pos = { venue: v.venue };
  }

  for (let i = (len > 0 ? 1 : 0); i < len; i++) {
    /* every candidate door, nearest first from where the player is now */
    const cands = DOORS
      .filter(d => !usedDoors.has(d.id))
      .map(d => ({ d, dd: toDoor(pos, d.id) }))
      .filter(x => x.dd != null)
      .sort((a, b) => a.dd - b.dd);
    /* fresh doors first; if none of the nearest can serve, the least-recently-served take over */
    /* FRESHNESS IS A DISCOUNT, NOT A VETO. A never-served door is worth up to `freshBonus`
       metres of extra driving; past that the loop takes the nearer shop it has served before,
       because a shift that crosses the map for the album is not a delivery shift. */
    /* THE LAST FARE IS THE NEW ONE IF THE SHIFT HAS NOT FOUND ONE. No magic discount and no
       post-hoc swap: by the final fare the loop knows whether anything fresh has been dealt,
       so it simply refuses a familiar door there. If no fresh door can serve at that point
       the shift goes out with fewer new shops and says so in `fresh`. */
    const mustBeFresh = i === len - 1 && !fares.some(f => f.fresh);
    let chosen = null, bestCost = Infinity;
    for (const cand of cands) {
      if (mustBeFresh && servedSet.has(cand.d.id)) continue;
      const v = pickVenue(cand.d.id, cand.dd);
      if (!v) continue;
      const cost = v.score - (servedSet.has(cand.d.id) ? 0 : freshBonus);
      if (cost < bestCost) { bestCost = cost; chosen = { door: cand.d, venue: v.venue, carry: v.carry, transit: cand.dd }; }
    }
    if (!chosen) break;
    const fare = {
      n: i + 1,
      id: chosen.door.id, shop: chosen.door.name, street: chosen.door.street,
      dish: chosen.door.dish, fare: chosen.door.fare,
      venue: chosen.venue.id, venueName: chosen.venue.name, venueStreet: chosen.venue.street,
      drop: chosen.venue.stand,
      carry_m: chosen.carry,
      transit_m: chosen.transit,
      clock_s: clockFor(chosen.carry),
      line: lineFor(chosen.venue),
      fresh: !servedSet.has(chosen.door.id),
      venueAgain: recentSet.has(chosen.venue.id)
    };
    fares.push(fare);
    usedDoors.add(fare.id); usedVenues.add(fare.venue);
    pos = { venue: chosen.venue };
  }
  const freshCount = fares.filter(f => f.fresh).length;
  return {
    shift: shiftIndex, band, fares,
    fresh: freshCount, repeats: fares.length - freshCount,
    venueRepeats: fares.filter(f => f.venueAgain).length,
    streets: streetsOf(fares),
    carries: fares.map(f => f.carry_m),
    clocks: fares.map(f => f.clock_s),
    drive_m: Math.round(fares.reduce((a, f) => a + f.carry_m + (f.transit_m || 0), 0))
  };
}

/* the streets actually driven, in the order they were driven, each once: the shift card's
   headline. The authored card says "Linking Road, five of five" whatever happened, and v5
   runs on Linking Road, 30th Road, Waterfield Road and SV Road. */
function streetsOf(fares) {
  const seen = [];
  for (const f of fares) {
    for (const s of [f.street, f.venueStreet]) {
      if (!s) continue;
      const short = shortStreet(s);
      if (seen.indexOf(short) < 0) seen.push(short);
    }
  }
  return seen;
}
function shortStreet(s) {
  const m = String(s).match(/\(([^)]+)\)/);
  if (m) return m[1];
  return String(s).replace(/^Padmashree Mohammed Rafi Marg$/, '16th Road');
}
/* THE HEADLINE NAMES THE STREETS, IN A LENGTH A HEADLINE CAN HOLD. A five-fare shift can
   touch six streets, and a 20 px line listing six of them is a paragraph. So: one or two
   streets are named; three or more become "first to last", which is true, short, and tells
   the player the shift crossed the map. The full list is a row of its own underneath. */
function headline(fares) {
  const s = streetsOf(fares);
  if (!s.length) return 'five fares';
  if (s.length === 1) return s[0] + ', five of five';
  if (s.length === 2) return s[0] + ' and ' + s[1];
  const first = fares[0] && fares[0].street ? shortStreet(fares[0].street) : s[0];
  const lastFare = fares[fares.length - 1];
  const last = lastFare && lastFare.venueStreet ? shortStreet(lastFare.venueStreet) : s[s.length - 1];
  return first + ' to ' + last;
}

/* the rows the shift card gains. Kept here so the card has one writer and the numbers on it
   come from the same deal the shift was played from. */
function cardRows({ fares, shiftIndex = 1, nextRate = 1.25, score = 0 }) {
  const s = streetsOf(fares);
  return {
    headline: headline(fares),
    streetsLine: s.length ? s.join(' \u00b7 ') : null,
    /* NO SCORE, NO ROW. A card that says SCORE 0 when the player scored 52 is worse than a
       card without the line: it is a number that is wrong, on the screen that reports. */
    score: (score == null ? null : 'SCORE ' + score),
    next: 'NEXT SHIFT PAYS x' + Number(nextRate).toFixed(2),
    /* THE FOOTER DOES TWO JOBS IN TWO SENTENCES: it explains the x1.25 that is otherwise a
       bare number, and it points at free roam without telling anybody to go there. */
    note: 'each shift pays more than the last. the cards you are missing are out on the street.',
    streets: s
  };
}

/* THE AUTHORED SHIFT HAS NO PLAN OBJECT, so the card falls back to the ledger the bill
   already carries: the shops' own streets, which is what the first shift's card can honestly
   name. From shift 2 on the deal is in hand and the card names the venue streets as well. */
function streetsFromLedger(fares) {
  const seen = [];
  for (const f of (fares || [])) {
    const s = f && f.street ? shortStreet(f.street) : null;
    if (s && seen.indexOf(s) < 0) seen.push(s);
  }
  return seen;
}
function headlineFromStreets(list) {
  if (!list || !list.length) return 'five fares';
  if (list.length === 1) return list[0] + ', five of five';
  if (list.length === 2) return list[0] + ' and ' + list[1];
  return list[0] + ' to ' + list[list.length - 1];
}

/* A SHIFT THAT SURVIVES A RELOAD. The plan is the only thing about a shift that is not
 * already in the build's save: the cards are in state.seen, the score is in bandra.score.v1,
 * but the five fares exist only in memory, so a reload used to drop the player back to fare
 * one with the shift's ledger gone - which reads as a bug and pays the same fares twice.
 *
 * The store holds the dealt plan and the shops already handed over. On mount, resume()
 * returns the fares that are left, and the errands mount takes them from there. When the
 * fifth is handed over the record is cleared, so a finished shift leaves nothing behind.
 *
 * If storage is unavailable (private mode, a blocked origin) every call here is a no-op and
 * the shift restarts from fare one. Nothing on the card claims otherwise: a card that says
 * "resumed" when it did not resume is worse than no line at all.
 */
const STORE_KEY = 'bandra.shift.v1';
/* THE VENUES OF THE LAST SHIFT LIVE IN THEIR OWN KEY. The shift record below holds the shift
   in hand and is cleared the moment the fifth fare is handed over, so it cannot answer "where
   did I deliver last shift" - that is a second small key, not a read of the first.
   ONE SHIFT, NOT TWO, AND IT IS MEASURED: with eight venues and five fares a shift, a two-shift
   window excludes all eight and can never be satisfied, so every fare falls through to a repeat.
   One shift leaves exactly three venues free, which is the variety the pool can actually give. */
const VENUE_HISTORY_KEY = 'bandra.shift.venues.v1';

function createShiftStore({ storage = (typeof localStorage !== 'undefined' ? localStorage : null),
                                   key = STORE_KEY, historyKey = VENUE_HISTORY_KEY, historyDepth = 1 } = {}) {
  const read = () => { try { const raw = storage && storage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } };
  const write = (v) => { try { if (storage) storage.setItem(key, JSON.stringify(v)); return !!storage; } catch (e) { return false; } };
  const clear = () => { try { if (storage) storage.removeItem(key); return !!storage; } catch (e) { return false; } };
  const readHistory = () => { try { const raw = storage && storage.getItem(historyKey); const v = raw ? JSON.parse(raw) : null; return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const writeHistory = (v) => { try { if (storage) storage.setItem(historyKey, JSON.stringify(v)); return !!storage; } catch (e) { return false; } };
  const recentVenues = (depth = historyDepth) => {
    const out = [];
    for (const e of readHistory().slice(-depth)) for (const id of ((e && e.venues) || [])) if (out.indexOf(id) < 0) out.push(id);
    return out;
  };
  const rememberShift = ({ shiftIndex, plan }) => {
    const venues = ((plan && plan.fares) || []).map(f => f && f.venue).filter(Boolean);
    if (!venues.length) return readHistory();
    const h = readHistory().filter(e => e && e.shift !== shiftIndex);
    h.push({ shift: shiftIndex, venues });
    const trimmed = h.slice(-historyDepth);
    writeHistory(trimmed);
    return trimmed;
  };
  return {
    read, write, clear, recentVenues, rememberShift,
    start({ plan, shiftIndex }) { return write({ v: 1, shiftIndex, plan, served: [], at: Date.now() }); },
    markServed(shop) {
      const s = read(); if (!s || !s.plan) return null;
      if (s.served.indexOf(shop) < 0) s.served.push(shop);
      const total = (s.plan.fares || []).length;
      if (total && s.served.length >= total) { rememberShift({ shiftIndex: s.shiftIndex, plan: s.plan }); clear(); return null; }
      write(s); return s;
    },
    resume() {
      const s = read();
      if (!s || !s.plan || !s.plan.fares || !s.plan.fares.length) return null;
      const remaining = s.plan.fares.filter(f => s.served.indexOf(f.shop) < 0);
      if (!remaining.length) { clear(); return null; }
      return { shiftIndex: s.shiftIndex, served: s.served.slice(), plan: s.plan, remaining };
    }
  };
}

/* THE SHOP OBJECT job.retarget() READS, built from the fare. retarget takes x and z and
 * optionally fare, verb and orderLine; the plate and the bill read name, dish and street off
 * the same object. Keeping this here means the mount never has to know the job's shape. */
function shopFor(fare) {
  const d = DOOR[fare.id] || {};
  return {
    id: fare.id, name: fare.shop, dish: fare.dish || d.dish || '', street: fare.street,
    x: d.stand ? d.stand[0] : null, z: d.stand ? d.stand[1] : null,
    fare: fare.fare != null ? fare.fare : (d.fare || 10)
  };
}
function dropFor(fare) {
  return fare && fare.drop ? { x: fare.drop[0], z: fare.drop[1] } : null;
}

return { DOORS, VENUES, CARRY, TRANSIT, SPAWN_TO_DOOR, BAND, SHIFT_LEN, CLOCK, VENUE_CHEAPEST_MAX, bandFor, clockFor, lineFor, deal, shopFor, dropFor, streetsOf, shortStreet, headline, headlineFromStreets, streetsFromLedger, cardRows, createShiftStore, STORE_KEY };
})();

/* ---------- the mount ---------- */
const shiftLoop = __loop;
/* phase2-mount.js - ONE LINE for the page, wired to the interface the build actually has.
 *
 *   import('./phase2.js').then(m => m.mountPhase2())
 *
 * WHAT IT TOUCHES: nothing it does not read. BANDRA_CARDS.save.state.seen for the served set,
 * __foot.game.player for where the player is standing, __bill for the hand-overs, __shift for
 * the card, and on KEEP DELIVERING the job and the chain through the calls they already
 * publish:
 *
 *   chain.replan(doors)          the chain's own door list for the new shift
 *   job.retarget(shop)           moves the job: phase back to toShop, fareT/stopHeld/spill
 *                                zeroed, the customer cleared so no fare inherits the last drop
 *   job.setCustomer(drop)        writes the carry, and therefore the clock
 *   job.setPatienceM(metres)     prices the clock from the metres, so it comes last
 *
 * That order is index's own order and it is load-bearing: retarget first would clear the
 * customer after it was set, and setPatienceM before setCustomer would be overwritten by the
 * clock setCustomer derives. replan comes first because it is the chain, not the job, that
 * decides which five doors this shift is.
 *
 * NO IMPORTS BUT THE GENERATOR. An earlier version imported three sibling modules that lived
 * in the agent's folder and never in the build tree; a studio that copied the mount alone got
 * three failed imports and a try/catch that swallowed them. The score is fifteen lines here
 * and the album is not in this file at all.
 */

function mountPhase2({ win = (typeof window !== 'undefined' ? window : null),
                              doc = (typeof document !== 'undefined' ? document : null),
                              pollMs = 250, timeoutMs = 60000 } = {}) {
  if (!win) return null;
  if (win.__phase2) return win.__phase2;

  const SCORE_KEY = 'bandra.score.v2';
  const RATE_STEP = 0.25;
  const rateFor = (shift) => 1 + RATE_STEP * (Math.max(1, shift) - 1);

  const readNum = (k, dflt) => { try { const v = JSON.parse(win.localStorage.getItem(k)); return (v == null ? dflt : v); } catch (e) { return dflt; } };
  const writeNum = (k, v) => { try { win.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  const state = { mounted: false, handovers: 0, last: null, lastPlan: null, lastDeal: null,
                  score: readNum(SCORE_KEY, 0), shiftIndex: readNum('bandra.shift.index', 1),
                  cardShownFor: 0, resumed: null, error: null };
  win.__phase2 = state;
  const store = shiftLoop.createShiftStore({});

  const saveState = () => { try { return (win.__cards && win.__cards.save && win.__cards.save.state) || {}; } catch (e) { return {}; } };
  const servedDoors = () => { const seen = saveState().seen || {}; return Object.keys(seen).filter(k => seen[k] > 0); };
  const playerPos = () => {
    try { const pl = win.__foot && win.__foot.game && win.__foot.game.player;
      if (pl && isFinite(pl.x) && isFinite(pl.z)) return { x: pl.x, z: pl.z }; } catch (e) {}
    return null;
  };

  /* ---------- the card ---------- */
  const COLD_NOTE = (n) => n + ' of the five arrived ' + (n === 1 ? 'cold' : 'cold') + ', and the total says so.';

  function paintCard(s, completedShift) {
    if (!doc || !doc.querySelector) return;
    const totalEl = doc.querySelector('.total');
    const cardEl = totalEl && totalEl.parentNode;
    if (!cardEl) return;
    /* THE CARD REPORTS THE SHIFT THAT JUST ENDED, and the multiplier it offers is for the one
       after it. The shift counter is advanced after the paint, not before, or the card offers
       the rate for two shifts ahead. */
    const done = (completedShift == null ? state.shiftIndex : completedShift);
    const anyPaid = (((s && s.fares) || []).some(f => f && f.paid > 0));
    /* A CARD MUST NEVER SAY NOTHING WAS SCORED WHEN SOMETHING WAS. If the score store has not
       been written yet (a card shown before the bill hook has seen a fare), the ledger's own
       paid column is the fallback, so the row is either right or absent. */
    const paidSum = (((s && s.fares) || []).reduce((a, f) => a + ((f && f.paid) || 0), 0));
    if (anyPaid && !state.score && paidSum) state.score = paidSum;
    const plan = state.lastPlan;
    const rows = plan
      ? shiftLoop.cardRows({ fares: plan.fares, shiftIndex: done, score: anyPaid ? state.score : null, nextRate: rateFor(done + 1) })
      : { headline: shiftLoop.headlineFromStreets(shiftLoop.streetsFromLedger(s && s.fares)),
          streetsLine: shiftLoop.streetsFromLedger(s && s.fares).join(' \u00b7 '),
          score: anyPaid ? 'SCORE ' + state.score : null,
          next: 'NEXT SHIFT PAYS x' + rateFor(done + 1).toFixed(2),
          note: null };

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

    /* the footer explains the multiplier and points at the street; the cold count stays,
       because it is the one line on the card that tells the player something new */
    const note = cardEl.querySelector('.note');
    if (note) {
      const coldCount = (((s && s.fares) || []).filter(f => f && f.cold).length);
      const base = 'each shift pays more than the last. the cards you are missing are out on the street.';
      note.innerHTML = coldCount
        ? base + '<br><span style="color:#8f2f24">' + COLD_NOTE(coldCount) + '</span>'
        : base;
    }

    /* SCORE and NEXT SHIFT PAYS under the total */
    let row = cardEl.querySelector('.p2shift');
    if (!row) {
      row = doc.createElement('div');
      row.className = 'p2shift';
      row.style.cssText = 'display:flex;justify-content:space-between;margin-top:6px;font:800 11px/1.3 system-ui,sans-serif;letter-spacing:.06em;color:#6b6255';
      row.innerHTML = '<span></span><span></span>';
      if (totalEl.parentNode) totalEl.parentNode.insertBefore(row, totalEl.nextSibling);
    }
    const sp = row.firstElementChild, np = row.lastElementChild;
    if (sp) { sp.textContent = rows.score || ''; sp.style.display = rows.score ? '' : 'none'; }
    if (np) np.textContent = rows.next;

    state.cardRows = rows;
  }

  /* ---------- KEEP DELIVERING: the next shift ---------- */
  function nextShift() {
    const prevPlan = state.lastPlan, prevDeal = state.lastDeal;
    const plan = shiftLoop.deal({ from: playerPos(), served: servedDoors(), shiftIndex: state.shiftIndex,
                                  recentVenues: store.recentVenues(1) });
    state.lastPlan = plan;
    state.lastDeal = { shift: plan.shift, fares: plan.fares.length, fresh: plan.fresh, repeats: plan.repeats,
                       venueRepeats: plan.venueRepeats, drive_m: plan.drive_m };
    if (!plan.fares.length) { state.lastPlan = prevPlan; state.lastDeal = prevDeal; state.error = 'the generator dealt no fares'; return plan; }
    /* A REFUSAL LEAVES THE SHIFT WHERE IT WAS. Nothing below this point has run yet, so the
       chain still holds the door the player is driving to and the job still holds the fare.
       The only thing a refusal costs is the next shift, which is what was asked for. */
    const refuse = (why) => { state.error = why; state.replanned = false; state.lastPlan = prevPlan; state.lastDeal = prevDeal; return plan; };

    const chain = win.__cards && win.__cards.chain;
    const job = win.__job;
    /* 1. the chain's own door list for the new shift, and the position the walk order starts
       from. The chain's doors are the page's own objects, so they are looked up by id in the
       array the job layer already reads rather than rebuilt here. */
    if (chain && typeof chain.replan === 'function') {
      try {
        const ids = plan.fares.map(f => f.id);
        const byId = {};
        for (const d of (win.__doors || [])) if (d && d.id) byId[d.id] = d;
        const objs = ids.map(id => byId[id]).filter(Boolean);
        /* A PARTIAL LIST IS A REFUSAL, NOT A FALLBACK. Handing the chain bare id strings looked
           like graceful degradation and was the opposite: every d.id reads undefined on a
           string, so the chain marks every door served after the first card and stalls with the
           plate still naming a shop. The generator deals from doors the page already holds, so a
           missing one means the two lists have drifted apart, and the honest answer is to keep
           the shift the player is in. */
        if (objs.length !== ids.length) return refuse('replan: ' + (ids.length - objs.length) + ' of ' + ids.length + ' doors are not in the page');
        /* THE CHAIN CAN REFUSE THE LIST ITSELF, and it now does: anything that is not a list of
           objects carrying an id comes back false at the boundary instead of stalling later. */
        if (chain.replan(objs, playerPos()) === false) return refuse('replan: the chain would not take the list');
        state.replanned = 'doors';
      } catch (e) { state.error = 'replan: ' + (e && e.message); }
    } else { state.replanned = false; }
    /* 2. the job, in index's own order */
    if (job && typeof job.retarget === 'function') {
      const f1 = plan.fares[0];
      const shop = shiftLoop.shopFor(f1), drop = shiftLoop.dropFor(f1);
      try {
        job.retarget(shop);
        if (drop) job.setCustomer(drop);
        if (typeof job.setPatienceM === 'function') {
          /* THE METRES ARE THE DRIVEN ONES, NOT THE STRAIGHT LINE. job.carryMetres measures shop
             to drop as the crow flies: 139 m on Bora Bora, where the driven carry is 148.6 m, and
             that gap made every fare 3 s shorter than its own card - 61 s against a card that says
             64 - so a player who drove exactly what the card promised could still lose the fare.
             The plan's carry_m is the driven metres the card's clock was computed from. */
          /* IT RUNS LAST, SO IT IS THE CLOCK THAT STANDS. setPatience takes SECONDS and landed
             after setCustomer had measured the road at r 1.75 and priced the clock from it, which
             is why the road reached only the fares index arms without a pin. setPatienceM takes
             the METRES and the job prices the clock itself, so road, job and plate agree. It
             needs a job that exports setPatienceM. */
          job.setPatienceM(f1.carry_m);
        }
        state.jobArmed = { shop: shop.name, drop, carry: f1.carry_m };
      } catch (e) { state.error = 'retarget: ' + (e && e.message); }
    } else { state.jobArmed = null; }

    try { store.start({ plan, shiftIndex: plan.shift }); } catch (e) {}
    if (typeof win.__phase2Deal === 'function') { try { win.__phase2Deal(plan); } catch (e) {} }
    return plan;
  }

  function hookKeep(btn) {
    if (!btn || btn.__phase2Keep) return;
    btn.__phase2Keep = true;
    /* registered after shift.js's own listener, so the hot box is still bought and the chain
       is still reopened before the new shift replaces it */
    btn.addEventListener('click', () => { try { nextShift(); } catch (e) { state.error = String(e && e.message || e); } });
  }

  /* ---------- the shift card ---------- */
  function hookShift() {
    const sh = win.__shift;
    if (!sh || typeof sh.show !== 'function' || sh.__phase2Hooked) return false;
    const prev = sh.show.bind(sh);
    sh.show = (s) => {
      prev(s);
      try {
        const completed = state.shiftIndex;
        paintCard(s, completed);
        if (state.cardShownFor !== completed) {
          state.cardShownFor = completed;
          state.shiftIndex = completed + 1;
          writeNum('bandra.shift.index', state.shiftIndex);
        }
        hookKeep(doc && doc.querySelector ? doc.querySelector('.keep') : null);
      } catch (e) { state.error = String(e && e.message || e); }
    };
    sh.__phase2Hooked = true;
    return true;
  }

  /* ---------- the bill: the score ---------- */
  function hookBill() {
    const bill = win.__bill;
    if (!bill || typeof bill.show !== 'function' || bill.__phase2Hooked) return false;
    const prev = bill.show.bind(bill);
    bill.show = (b) => {
      prev(b);
      try {
        const added = Math.round((b && b.paid || 0) * rateFor(state.shiftIndex));
        state.score += added;
        writeNum(SCORE_KEY, state.score);
        state.handovers += 1;
        state.last = { paid: b && b.paid, added, shop: b && b.shop, dish: b && b.dish,
                       street: b && b.street, shift: state.shiftIndex, rate: rateFor(state.shiftIndex) };
        try { store.markServed(b && b.shop); } catch (e) {}
      } catch (e) { state.error = String(e && e.message || e); }
    };
    bill.__phase2Hooked = true;
    return true;
  }

  /* ---------- mount ---------- */
  let waited = 0;
  const hook = () => {
    const billReady = hookBill();
    hookShift();
    if (!billReady && waited < timeoutMs) { waited += pollMs; setTimeout(hook, pollMs); }
    state.mounted = true;
  };
  hook();

  /* a shift that was dealt and not finished continues, instead of silently restarting */
  try {
    const back = store.resume();
    if (back && back.remaining.length) {
      state.resumed = { shiftIndex: back.shiftIndex, served: back.served.length, left: back.remaining.length };
      if (typeof win.__phase2Deal === 'function') { try { win.__phase2Deal({ ...back.plan, fares: back.remaining, resumed: true }); } catch (e) {} }
    }
  } catch (e) {}

  /* the studio and the next agent both need a way to deal a shift without playing one */
  state.nextShift = nextShift;
  state.paintCard = paintCard;
  return state;
}

export { mountPhase2 };
