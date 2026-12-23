/* chain.js - the seven Linking Road cards, in order, and the moment the street is done.
 *
 * The chain owns three things the block used to own: which door is next, the arming
 * that stops a card firing before he has walked, and the completion event. It owns
 * no rendering: the card is the payoff scene's, the completion screen is complete.js's.
 *
 * The order is the walk order from the spawn, nearest first. A door is only served
 * after the card on screen has been dismissed, so the second slip can never replace
 * the first before it has been read.
 */

/* RADIUS 7, AND IT IS NOT FREE: job.js ORDER_BAND is 7.0 against this same fascia origin, so
   the plate can never say HOLD TO ORDER outside the radius where this chain will serve. Change
   one and you must change the other - the two disagreeing is what made the ring dead twice. */
/* THE FALLBACK RADIUS, for a door with no probed serve_r. The real radius is per door and it
   lives on the door (collect/doors-linking.js), because the distance from a fascia to the
   nearest legal car position is a property of the shopfront: 2.4 m at a shallow counter, 8.6 m
   at a deep one. job.js reads the same field for its stop band. */
/* ONE NUMBER, AND IT IS 7.0 IN BOTH FILES. A 9.5 fallback here against a 7.0 band in job.js
   is how the card came up before the stop on 12an: the chain served at 9.5 m while the plate
   was still saying BORA BORA 8.9 M, so the dish was in his hand without him ever stopping.
   Measured on 12an, car 2.5 m off the stand = 8.1 m from the fascia: phase went straight to
   carrying. The door's own serve_r still wins when it has one. */
export const CHAIN = { radius: 7.0, armAfter: 3, fare: 10 };

export function createChain({ doors, handover, card, save = null, onServe = null, onComplete = null,
                              radius = CHAIN.radius, armAfter = CHAIN.armAfter, fare = CHAIN.fare }) {
  /* one radius per door, from the door, with the constant only as a fallback */
  const radiusFor = (d) => (d && d.serve_r != null ? d.serve_r : radius);
  /* the chain starts where the album is, not at the first door: a reload must not
     walk him back to Guru Kripa to collect a card he already has as a repeat */
  const served = new Set();
  let pendingComplete = false;
  if (save && save.state && save.state.seen) {
    for (const d of doors) if ((save.state.seen[d.id] || 0) > 0) served.add(d.id);
  }
  const startedAt = served.size;
  const seenOf = (id) => ((save && save.state && save.state.seen && save.state.seen[id]) || 0);
  let armed = false, first = null, done = false;
  let lockedId = null;          /* the door that just served: one interaction, one card */
  let lastPos = null;

  /* THE JOB LEADS THE CHAIN. The card is what says the dish is in his hand, so the door
     the job sends him to has to be the door that serves next - otherwise he orders a
     baida roti at Bademiya, the chain is still waiting on Guru Kripa six metres from the
     spawn, and no card comes. The job moves its door to the head of the order; every
     other door keeps the walk order it had. */
  const order = doors.slice();
  /* MEASURED FROM THE FASCIA, NOT THE STAND POINT. The stand is the pavement in front of
     the shop, 2.5 to 8 m out already, so a radius measured from it is that much bigger than
     it looks. Every door carries its fascia point and the measured distance to it; the
     radius is checked against the fascia, which is what everyone assumes it means. */
  /* MEASURED FROM THE STAND, NOT THE FASCIA. The fascia is the wall; the stand is the point on
     the pavement in front of it, and the auto cannot get closer than 8.59 m to Bora Bora's wall
     - so a band measured from the wall could never open for a car, and the phase simply never
     advanced with nothing thrown. The stand is 5.64 m in from the wall and the auto's closest
     approach to it is about 3 m, which is inside the band with room. The fascia stays the
     geometry anchor for the board and the awning only. index's doorPoint() makes the same swap
     so the plate, the job distance and the pin move together. */
  const faceDist = (d, px, pz) => (d.stand
    ? Math.hypot(px - d.stand[0], pz - d.stand[1])
    : Math.hypot(px - d.fascia[0], pz - d.fascia[1]));
  /* THE NEAREST DOOR, ALWAYS - not the first in a fixed order. */
  function nextDoor(px, pz) {
    /* A HELD-SHUT DOOR IS NOT A NEXT DOOR. This filtered on served alone, so `chain.next` could
       name the job's own door while it was blocked - the boot log printed "chain next BDR-108"
       for a door that could not serve, and the chain then refused it on the frame. A door that
       cannot serve is not an answer to "where next". */
    const left = order.filter(d => !served.has(d.id) && !blocked.has(d.id));
    if (!left.length) return null;
    if (px == null) return left[0];
    return left.slice().sort((a, b) => faceDist(a, px, pz) - faceDist(b, px, pz))[0];
  }
  /* A DOOR CAN BE HELD SHUT. The job's shop must not serve its card the moment he walks
     up to the counter - the card is what says the dish is in his hand, so it comes when
     the order is placed. Every other door serves on approach, as before. */
  const blocked = new Set();
  function setNext(id) {
    const i = order.findIndex(d => d.id === id);
    if (i <= 0) return false;
    /* A NEW ORDER IS A NEW INTERACTION, and the lock must hear it. Releasing the
       one-door-per-interaction lock by DISTANCE alone is fine for two shops across a lane
       and impossible for two shops on ONE STAND: BDR-108 and BDR-109 stand two metres
       apart, so after serving one, walking to the other never leaves the radius, the lock
       never releases, and the second fare can never be served - the loop dead-ended there.
       Being told a different door is next is the previous interaction ending. */
    if (lockedId && lockedId !== id) lockedId = null;
    const [d] = order.splice(i, 1);
    order.unshift(d);
    return true;
  }

  /* one frame of the world: px, pz are the player's position in tile metres */
  function frame(px, pz) {
    lastPos = { x: px, z: pz };
    /* THE RECEIPT IS UP, SO NOTHING SERVES. The bill is a slip in the corner now, not a
       full-screen modal, so a card could otherwise open behind it at the table. Same shape
       as the run-end gate: one flag, checked where serving happens. */
    if (window.__billUp) return null;
    if (!first) first = { x: px, z: pz };
    if (!armed && Math.hypot(px - first.x, pz - first.z) > armAfter) armed = true;
    if (pendingComplete && !done && (!card || card.state.phase === 'dismissed')) {
      pendingComplete = false;
      done = true;
      if (onComplete) onComplete({ served: [...served], total: doors.length, street: doors[0] && doors[0].street });
    }
    if (!armed || done) return null;
    /* the card on screen must be closed before the next door opens; before the
       first card there is nothing on screen, which is the idle phase */
    const clear = !card || card.state.phase === 'idle' || card.state.phase === 'dismissed';
    if (!clear) return null;
    /* ONE DOOR PER INTERACTION. A card that collects itself from across a lane is the same
       defect as a card that names the wrong shop: after a serve nothing else serves until
       the player leaves the radius and comes back. */
    if (lockedId) {
      const d = doors.find(x => x.id === lockedId);
      const away = !d || faceDist(d, px, pz) > radiusFor(d) + 2;
      /* THE INTERACTION ENDS WHEN ITS CARD IS DISMISSED, and standing at another door is
         the clearest possible statement that a new one has begun. Without this, two shops
         on one stand can never both be collected on foot: after serving BDR-108 the player
         is 2.9 m from its fascia while standing at BDR-109's door, the distance release
         never fires, and the second card is refused with no explanation. The distance rule
         still holds for every other case - you cannot collect twice without an intervening
         dismissal, which is what one-door-per-interaction means. */
      let other = false;
      if (!away && card && card.state.phase === 'dismissed') {
        other = doors.some(x => x.id !== lockedId && !served.has(x.id) && !blocked.has(x.id)
                                 && faceDist(x, px, pz) <= radiusFor(x));
      }
      if (away || other) lockedId = null; else return null;
    }
    const next = nextDoor(px, pz);
    if (!next) return null;
    if (blocked.has(next.id)) return null;
    if (faceDist(next, px, pz) > radiusFor(next)) return null;
    /* THE FARE IS COLLECTED FROM THE SEAT, SO THE CAR HAS TO BE STOPPED. job.js owns what a
       stop is - in the auto, inside this same radius, under 1.0 m/s, held 0.2 s - and this
       only asks it, so the card can never come up while he is driving past the shop. It fails
       CLOSED when the job layer is missing - the studio's change, adopted here rather than
       kept as a second copy: on 12aa the job never mounted, the gate passed because there was
       nothing to ask, and a card fired while the player was rolling with no error anywhere. A
       missing job is not permission. */
    /* FAIL CLOSED. This gate asked window.__job for stopReady() and passed whenever the job
       layer was absent, so on 12aa - where the job never mounted - a card could fire while the
       player was rolling, with no error anywhere. A missing job is not permission. */
    if (typeof window !== 'undefined' && !window.__job) {
      console.error('[chain] no job layer mounted - refusing to serve a card');
      return null;
    }
    if (typeof window !== 'undefined' && window.__job && window.__job.stopReady
        && !window.__job.stopReady()) return null;

    served.add(next.id);
    lockedId = next.id;
    const res = handover.complete(next.id, { fare: next.fare == null ? fare : next.fare });
    if (res.ok) {
      /* the card prints the dish and the line the card-dish file gave this shop,
         not the placeholder the collection was built with */
      res.face.dish = next.dish || res.face.dish;
      res.face.line = res.firstCollection ? (next.line || '') : '';
      res.face.street = next.street || res.face.street;
      /* THE CARD NAMES THE DOOR HE IS STANDING AT. The collection dataset is keyed by its own
         ids, so face.place came back empty for these doors and the canvas kept the name from
         the previous card - a player walked to Copper Chimney and was handed a Tavaa card
         while the plate beside it named the right shop. Every field the card prints now comes
         from the door that served, not from a lookup that can miss. */
      res.face.place = next.name || res.face.place;
      res.face.shortStreet = next.street || res.face.shortStreet;
      try { window.__lastFace = res.face; window.__lastDoor = next.id; } catch (e) {}
      /* THE TILL ROW COUNTS THE DOORS THIS BUILD ARMS. The collection's own progress
         counted every card in the dataset, so the card printed "3/7" on a street with
         five doors - on the card, which is the object the player keeps. */
      if (res.progress && Array.isArray(res.progress.streets)) {
        const name = (next.street || '').toLowerCase();
        res.progress = { ...res.progress, streets: res.progress.streets.map(s => {
          if ((s.name || '').toLowerCase() !== name) return s;
          const found = doors.filter(d => (seenOf(d.id) > 0)).length;
          return { ...s, found, total: doors.length };
        }) };
      }
      card.begin(res, { visits: res.n, receiptAlways: true, vendorLine: '' });
    }
    if (onServe) onServe(next, res, { served: [...served], total: doors.length });
    /* the seventh card is the reward: the street is done when it is CLOSED, not
       when it is thrown, or the completion screen covers the card it celebrates */
    if (served.size === doors.length) pendingComplete = true;
    return next;
  }

  return {
    frame,
    get served() { return [...served]; },
    get next() { return nextDoor(lastPos && lastPos.x, lastPos && lastPos.z); },
    faceDist,
    setNext,
    /* THE SHIFT GOES ON. After the fifth fare there is no next door, so the chain has to be
       able to start over: the same doors serve again (the card counts the visit), the
       album keeps what it has, and the walk order is rebuilt from where he is standing. */
    reopen(from) {
      served.clear();
      done = false;
      /* pendingComplete AS WELL, and it is the one that bit: it is set when served.size reaches
         doors.length and cleared only inside the done branch, so a replan between the last card
         being served and being dismissed left it true - and the new shift then marked itself
         done on its first tick and fired onComplete for a shift nobody had played. */
      pendingComplete = false;
      armed = false;
      lockedId = null;
      first = from ? { x: from.x, z: from.z } : null;
      blocked.clear();
      return true;
    },
    /* REPLAN: A NEW FIVE-FARE SHIFT, HANDED IN FROM OUTSIDE. The generator deals the next five
       from wherever the player is standing; this swaps the door list under the chain and starts
       the shift clean. IT CLEARS `served` ON PURPOSE AND THAT IS A CHOICE, NOT A DEFAULT: the
       chain's served set is PER SHIFT, while the album is the card save and spans shifts, so a
       new shift starts at zero cards served and the album keeps everything it already had. If
       that turns out wrong in front of a player it should be changed here and the reason
       rewritten, not worked around at the call site.
       It returns the list it replaced, so a caller can see what it overwrote without keeping
       its own copy, and it refuses an empty list rather than leaving the chain with no doors.
       IT DOES NOT SORT. `from` only sets the arm point; the walk order is the order of the
       incoming array, because the generator does the ordering and a second sort here would be
       a second opinion about what the shift is. */
    replan(next, from) {
      /* A LIST OF IDS IS NOT A LIST OF DOORS, AND THE DIFFERENCE IS A STALLED CHAIN. The caller
         was falling back to bare id strings when any one dealt id was missing from the page:
         every d.id would be undefined, served.add(undefined) would make every door look served
         after the first card, and the chain would stall after one fare with the plate still
         naming a shop. It could not fire - the generator deals from 16 doors and the page holds
         17 - but dead code that fails worse than doing nothing is the kind that goes live on the
         next data change. So this refuses anything that is not a list of objects carrying an id,
         and the caller's partial resolution becomes a refusal here rather than a silent stall. */
      if (!Array.isArray(next) || next.length === 0) return false;
      for (let i = 0; i < next.length; i++) {
        const d = next[i];
        if (!d || typeof d !== 'object' || d.id == null) return false;
      }
      const old = doors.slice();
      doors = next.slice();          /* a COPY: a caller that reuses its array must not rewrite ours */
      order.length = 0;
      for (let i = 0; i < next.length; i++) order.push(next[i]);
      /* the same reset reopen() does, spelled out rather than reached through `this`, so a
         destructured call cannot silently skip it */
      served.clear();
      done = false;
      /* pendingComplete AS WELL, and it is the one that bites: it is set when served.size
         reaches doors.length and cleared only when the completion card is dismissed, so a
         replan in the window between the last card being served and that dismissal leaves it
         true - and the first tick of the NEW shift then marks it done and fires onComplete for
         a shift nobody has played. The completion card shows twice. */
      pendingComplete = false;
      armed = false;
      lockedId = null;
      first = from ? { x: from.x, z: from.z } : null;
      blocked.clear();
      return old;
    },
    blockDoor(id) { blocked.add(id); },
    unblockDoor(id) { blocked.delete(id); if (lockedId && lockedId !== id) lockedId = null; },
    get done() { return done; },
    get armed() { return armed; },
    count() { return served.size; },
    get resumedFrom() { return startedAt; },
    /* the album, not the session: the run card must show every card he holds, so a
       reload does not shrink it to the cards collected since the page loaded */
    collectedCards() {
      const seen = (save && save.state && save.state.seen) || {};
      return doors.filter(d => (seen[d.id] || 0) > 0)
                  .map(d => ({ id: d.id, name: d.name, dish: d.dish, also: d.also,
                               street: d.street, n: seen[d.id] || 1, fare: d.fare }));
    }
  };
}
