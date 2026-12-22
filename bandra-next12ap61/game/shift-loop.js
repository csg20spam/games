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

export const DOORS = [{"id":"BDR-004","name":"ELCO","street":"Hill Road","stand":[-142.97,679.83]},{"id":"BDR-042","name":"Merwans Cake Shop","street":"Gurunanak Marg","stand":[381.83,416.95]},{"id":"BDR-067","name":"Guru Kripa Pani Puri","street":"Linking Road","stand":[200.41,126.05]},{"id":"BDR-068","name":"Copper Chimney","street":"Linking Road","stand":[199.14,120.29]},{"id":"BDR-094","name":"Persian Darbar","street":"Linking Road","stand":[230.93,207.39]},{"id":"BDR-103","name":"Tavaa Restaurant","street":"24th Road","stand":[-220.34,263.7]},{"id":"BDR-108","name":"Bora Bora","street":"30th Road","stand":[-19.57,-18.49]},{"id":"BDR-109","name":"GOH JIA TING","street":"30th Road","stand":[-22.49,-17.75]},{"id":"BDR-198","name":"The Bar Stock Exchange","street":"33rd Road","stand":[-44.52,-382.6]},{"id":"BDR-235","name":"Vietnom Mumbai","street":"23rd Road (St. Theresa\\","stand":[-130.4,-430.97]},{"id":"BDR-239","name":"Pomodoro","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-367.87,-264.46]},{"id":"BDR-242","name":"Tamari","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-367.87,-273.34]},{"id":"BDR-258","name":"Bombay Brioche","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-365.84,-335.99]},{"id":"BDR-260","name":"Chocolateria San Churro","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-366.11,-342.79]},{"id":"BDR-261","name":"Kunafa World","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-365.76,-346.85]},{"id":"BDR-267","name":"Sixteen 33","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-375.7,-361.3]}];

export const VENUES = [{"id":"BDR-055","name":"Dessertaria","stand":[235.83,218.9],"named":true,"street":"Linking Road"},{"id":"BDR-063","name":"Kuuraku","stand":[271.83,128.65],"named":true,"street":"Swami Vivekanand Road"},{"id":"BDR-064","name":"Seasee","stand":[271.98,124.12],"named":true,"street":"Swami Vivekanand Road"},{"id":"BDR-079","name":"Hakkasan","stand":[-12.49,150.53],"named":true,"street":"Waterfield Road"},{"id":"BDR-125","name":"Doner Shack","stand":[24.2,-169.2],"named":true,"street":"Waterfield Road"},{"id":"BDR-119","name":"Bombay Coffee House","stand":[20.0,-150.4],"named":false,"street":"Waterfield Road"},{"id":"BDR-113","name":"Masa Bakery Bandra","stand":[253.49,-201.09],"named":false,"street":"36th Road"},{"id":"BDR-127","name":"Eat Around the Corner","stand":[-179.87,-40.62],"named":false,"street":"24th Road"}];

/* driven metres, door -> venue */
export const CARRY = {"BDR-004":{"BDR-055":668.4,"BDR-063":772.2,"BDR-064":774.8,"BDR-079":589.2,"BDR-125":923.6,"BDR-119":903,"BDR-113":1098.4,"BDR-127":831.8},"BDR-042":{"BDR-055":257.8,"BDR-063":332.6,"BDR-064":337.6,"BDR-079":549.2,"BDR-125":756.4,"BDR-119":743,"BDR-113":707,"BDR-127":808.2},"BDR-067":{"BDR-055":107.4,"BDR-063":82.8,"BDR-064":85.4,"BDR-079":270,"BDR-125":392,"BDR-119":378.6,"BDR-113":393.6,"BDR-127":468.4},"BDR-068":{"BDR-055":113.8,"BDR-063":89.2,"BDR-064":91.8,"BDR-079":275.6,"BDR-125":385.6,"BDR-119":372.2,"BDR-113":387.2,"BDR-127":465},"BDR-094":{"BDR-055":15.4,"BDR-063":111.4,"BDR-064":116.4,"BDR-079":289,"BDR-125":486,"BDR-119":472.6,"BDR-113":487.6,"BDR-127":548},"BDR-103":{"BDR-055":526,"BDR-063":557.2,"BDR-064":559.8,"BDR-079":277,"BDR-125":567.2,"BDR-119":546.6,"BDR-113":799,"BDR-127":322.8},"BDR-108":{"BDR-055":412,"BDR-063":373.2,"BDR-064":368.2,"BDR-079":179.2,"BDR-125":169.2,"BDR-119":148.6,"BDR-113":393.8,"BDR-127":171.2},"BDR-109":{"BDR-055":416,"BDR-063":377.2,"BDR-064":372.2,"BDR-079":183.2,"BDR-125":170.8,"BDR-119":150.2,"BDR-113":395.4,"BDR-127":167.2},"BDR-198":{"BDR-055":720,"BDR-063":679.8,"BDR-064":674.8,"BDR-079":567.2,"BDR-125":247.2,"BDR-119":264.6,"BDR-113":406.8,"BDR-127":403.2},"BDR-235":{"BDR-055":801.6,"BDR-063":761.4,"BDR-064":756.4,"BDR-079":644.6,"BDR-125":324.6,"BDR-119":342,"BDR-113":528.2,"BDR-127":411},"BDR-239":{"BDR-055":918.6,"BDR-063":878.4,"BDR-064":873.4,"BDR-079":659,"BDR-125":477.2,"BDR-119":488.6,"BDR-113":696.6,"BDR-127":369.4},"BDR-242":{"BDR-055":923.4,"BDR-063":883.2,"BDR-064":878.2,"BDR-079":663.8,"BDR-125":484.6,"BDR-119":496,"BDR-113":704,"BDR-127":374.2},"BDR-258":{"BDR-055":950.8,"BDR-063":910.6,"BDR-064":905.6,"BDR-079":703.8,"BDR-125":459.4,"BDR-119":470.8,"BDR-113":678.8,"BDR-127":433.4},"BDR-260":{"BDR-055":956.8,"BDR-063":916.6,"BDR-064":911.6,"BDR-079":709.8,"BDR-125":465.4,"BDR-119":476.8,"BDR-113":684.8,"BDR-127":439.4},"BDR-261":{"BDR-055":959.8,"BDR-063":919.6,"BDR-064":914.6,"BDR-079":712.8,"BDR-125":468.4,"BDR-119":479.8,"BDR-113":687.8,"BDR-127":442.4},"BDR-267":{"BDR-055":994.4,"BDR-063":954.2,"BDR-064":949.2,"BDR-079":731.4,"BDR-125":501.2,"BDR-119":512.6,"BDR-113":720.6,"BDR-127":461}};

/* driven metres, venue -> door */
export const TRANSIT = {"BDR-055":{"BDR-004":669,"BDR-042":257.2,"BDR-067":108,"BDR-068":114.4,"BDR-094":15.4,"BDR-103":525.4,"BDR-108":411.4,"BDR-109":415.4,"BDR-198":720.6,"BDR-235":801.6,"BDR-239":919.2,"BDR-242":922.8,"BDR-258":950.8,"BDR-260":956.8,"BDR-261":959.8,"BDR-267":978.4},"BDR-063":{"BDR-004":772.2,"BDR-042":331.4,"BDR-067":82.8,"BDR-068":89.2,"BDR-094":110.8,"BDR-103":556.6,"BDR-108":372.6,"BDR-109":376.6,"BDR-198":679.8,"BDR-235":760.8,"BDR-239":878.4,"BDR-242":882,"BDR-258":910,"BDR-260":916,"BDR-261":919,"BDR-267":937.6},"BDR-064":{"BDR-004":774.8,"BDR-042":336.4,"BDR-067":85.4,"BDR-068":91.8,"BDR-094":115.8,"BDR-103":559.2,"BDR-108":367.6,"BDR-109":371.6,"BDR-198":674.8,"BDR-235":755.8,"BDR-239":873.4,"BDR-242":877,"BDR-258":905,"BDR-260":911,"BDR-261":914,"BDR-267":932.6},"BDR-079":{"BDR-004":589.2,"BDR-042":548,"BDR-067":270,"BDR-068":275.6,"BDR-094":289,"BDR-103":276.4,"BDR-108":178.6,"BDR-109":182.6,"BDR-198":567.2,"BDR-235":644,"BDR-239":659,"BDR-242":662.6,"BDR-258":703.2,"BDR-260":709.2,"BDR-261":712.2,"BDR-267":730.8},"BDR-125":{"BDR-004":929.2,"BDR-042":755.2,"BDR-067":392,"BDR-068":385.6,"BDR-094":485.4,"BDR-103":566.6,"BDR-108":169.2,"BDR-109":170.8,"BDR-198":247.2,"BDR-235":324,"BDR-239":477.2,"BDR-242":483.4,"BDR-258":466,"BDR-260":472,"BDR-261":475,"BDR-267":501.2},"BDR-119":{"BDR-004":908.6,"BDR-042":741.8,"BDR-067":378.6,"BDR-068":372.2,"BDR-094":472,"BDR-103":546,"BDR-108":148.6,"BDR-109":150.2,"BDR-198":264.6,"BDR-235":341.4,"BDR-239":488.6,"BDR-242":494.8,"BDR-258":477.4,"BDR-260":483.4,"BDR-261":486.4,"BDR-267":512.6},"BDR-113":{"BDR-004":1099,"BDR-042":696,"BDR-067":394.2,"BDR-068":387.8,"BDR-094":487.6,"BDR-103":799,"BDR-108":394.4,"BDR-109":396,"BDR-198":406.8,"BDR-235":527.6,"BDR-239":697.2,"BDR-242":703.4,"BDR-258":686,"BDR-260":692,"BDR-261":695,"BDR-267":721.2},"BDR-127":{"BDR-004":827,"BDR-042":807,"BDR-067":468.4,"BDR-068":465,"BDR-094":548,"BDR-103":322.2,"BDR-108":170.6,"BDR-109":166.6,"BDR-198":403.2,"BDR-235":410.4,"BDR-239":369.4,"BDR-242":373,"BDR-258":432.8,"BDR-260":438.8,"BDR-261":441.8,"BDR-267":460.4}};

/* driven metres, spawn -> door, for the very first shift only */
export const SPAWN_TO_DOOR = {"BDR-004":766.4,"BDR-042":648,"BDR-067":289.4,"BDR-068":283,"BDR-094":382.8,"BDR-103":431.6,"BDR-108":16.8,"BDR-109":20.8,"BDR-198":395.6,"BDR-235":472.4,"BDR-239":527,"BDR-242":530.6,"BDR-258":558.6,"BDR-260":564.6,"BDR-261":567.6,"BDR-267":586.2};

export const BAND = { early: [60, 300], late: [60, 450], widensAtShift: 3 };
export const SHIFT_LEN = 5;
export const CLOCK = { pace: 3.85, overhead: 25, floor: 60 };

export const bandFor = (shiftIndex) => (shiftIndex >= BAND.widensAtShift ? BAND.late : BAND.early);
export const clockFor = (carryM) => Math.max(CLOCK.floor, Math.round(carryM / CLOCK.pace + CLOCK.overhead));
export const lineFor = (venue) => (venue && venue.named ? 'STOP AT ' + venue.name.toUpperCase() : 'STOP IN THE RING');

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
export function deal({ from = null, served = [], shiftIndex = 1, freshBonus = 250, len = SHIFT_LEN } = {}) {
  const band = bandFor(shiftIndex);
  const servedSet = new Set(served);
  const usedDoors = new Set();
  const usedVenues = new Set();
  const fares = [];
  let pos = from;                 /* {x,z} or {venue:{id,...}} */
  const order = [];               /* every door, sorted by distance from the current position, once */

  /* THE VENUE IS CHOSEN TO KEEP THE SHIFT SHORT, NOT TO HIT A TARGET CARRY. The first version
     of this picked the venue whose carry was closest to 140 m and it dealt twelve-minute
     shifts: a carry that lands mid-band can leave the player a quarter of the map from the
     next pickup, and the transit is what the shift is actually made of. So the pair is scored
     on what the player actually drives - the hop to the door plus the carry - with the
     freshness discount applied at the door, one level up. */
  const pickVenue = (doorId, hopM) => {
    let best = null;
    for (const v of VENUES) {
      if (usedVenues.has(v.id)) continue;
      const c = CARRY[doorId] && CARRY[doorId][v.id];
      if (c == null || c < band[0] || c > band[1]) continue;
      const score = (hopM || 0) + c;
      if (!best || score < best.score) best = { score, venue: v, carry: c };
    }
    return best;
  };

  for (let i = 0; i < len; i++) {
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
    let chosen = null, bestCost = Infinity;
    for (const cand of cands) {
      const v = pickVenue(cand.d.id, cand.dd);
      if (!v) continue;
      /* FARE 1 IS STRICTLY THE NEAREST DOOR THAT CAN SERVE. No freshness discount on the
         opening, ever: the first thirty seconds are the whole game and a new shop 80 m
         further down the road is not worth them. From fare 2 the discount applies. */
      const cost = v.score - (i === 0 || servedSet.has(cand.d.id) ? 0 : freshBonus);
      if (cost < bestCost) { bestCost = cost; chosen = { door: cand.d, venue: v.venue, carry: v.carry, transit: cand.dd }; }
    }
    if (!chosen) break;
    const fare = {
      n: i + 1,
      id: chosen.door.id, shop: chosen.door.name, street: chosen.door.street,
      venue: chosen.venue.id, venueName: chosen.venue.name, venueStreet: chosen.venue.street,
      drop: chosen.venue.stand,
      carry_m: chosen.carry,
      transit_m: chosen.transit,
      clock_s: clockFor(chosen.carry),
      line: lineFor(chosen.venue),
      fresh: !servedSet.has(chosen.door.id)
    };
    fares.push(fare);
    usedDoors.add(fare.id); usedVenues.add(fare.venue);
    pos = { venue: chosen.venue };
  }
  /* AT LEAST ONE NEW SHOP A SHIFT, or the album stops moving. The cost function alone will
     sometimes deal five familiar shops because the nearest door is the cheapest; when it
     does, the plan is re-dealt with freshness worth a lot and the cheapest fresh fare is
     swapped in for the most expensive repeat, if the venues still stay distinct. */
  let freshCount = fares.filter(f => f.fresh).length;
  if (freshCount === 0 && len === SHIFT_LEN) {
    const forced = deal({ from, served, shiftIndex, freshBonus: 5000, len });
    const freshFare = forced.fares.filter(f => f.fresh).sort((a, b) => a.carry_m - b.carry_m)[0];
    if (freshFare) {
      const worst = fares.map((f, i) => ({ f, i })).filter(x => !x.f.fresh).sort((a, b) => b.f.carry_m - a.f.carry_m)[0];
      const venues = fares.map(f => f.venue).filter(v => v !== worst.f.venue);
      if (worst && venues.indexOf(freshFare.venue) < 0 && fares.every(f => f.id !== freshFare.id)) {
        freshFare.n = worst.i + 1;
        fares[worst.i] = freshFare;
        freshCount = 1;
      }
    }
  }
  return {
    shift: shiftIndex, band, fares,
    fresh: freshCount, repeats: fares.length - freshCount,
    streets: streetsOf(fares),
    carries: fares.map(f => f.carry_m),
    clocks: fares.map(f => f.clock_s),
    drive_m: Math.round(fares.reduce((a, f) => a + f.carry_m + (f.transit_m || 0), 0))
  };
}

/* the streets actually driven, in the order they were driven, each once: the shift card's
   headline. The authored card says "Linking Road, five of five" whatever happened, and v5
   runs on Linking Road, 30th Road, Waterfield Road and SV Road. */
export function streetsOf(fares) {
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
export function shortStreet(s) {
  const m = String(s).match(/\(([^)]+)\)/);
  if (m) return m[1];
  return String(s).replace(/^Padmashree Mohammed Rafi Marg$/, '16th Road');
}
/* THE HEADLINE NAMES THE STREETS, IN A LENGTH A HEADLINE CAN HOLD. A five-fare shift can
   touch six streets, and a 20 px line listing six of them is a paragraph. So: one or two
   streets are named; three or more become "first to last", which is true, short, and tells
   the player the shift crossed the map. The full list is a row of its own underneath. */
export function headline(fares) {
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
export function cardRows({ fares, shiftIndex = 1, nextRate = 1.25, score = 0 }) {
  const s = streetsOf(fares);
  return {
    headline: headline(fares),
    streetsLine: s.length ? s.join(' \u00b7 ') : null,
    score: 'SCORE ' + score,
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
export function streetsFromLedger(fares) {
  const seen = [];
  for (const f of (fares || [])) {
    const s = f && f.street ? shortStreet(f.street) : null;
    if (s && seen.indexOf(s) < 0) seen.push(s);
  }
  return seen;
}
export function headlineFromStreets(list) {
  if (!list || !list.length) return 'five fares';
  if (list.length === 1) return list[0] + ', five of five';
  if (list.length === 2) return list[0] + ' and ' + list[1];
  return list[0] + ' to ' + list[list.length - 1];
}
