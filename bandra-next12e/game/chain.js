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

export const CHAIN = { radius: 7, armAfter: 3, fare: 10 };

export function createChain({ doors, handover, card, save = null, onServe = null, onComplete = null,
                              radius = CHAIN.radius, armAfter = CHAIN.armAfter, fare = CHAIN.fare }) {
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

  /* THE JOB LEADS THE CHAIN. The card is what says the dish is in his hand, so the door
     the job sends him to has to be the door that serves next - otherwise he orders a
     baida roti at Bademiya, the chain is still waiting on Guru Kripa six metres from the
     spawn, and no card comes. The job moves its door to the head of the order; every
     other door keeps the walk order it had. */
  const order = doors.slice();
  function nextDoor() {
    return order.find(d => !served.has(d.id)) || null;
  }
  /* A DOOR CAN BE HELD SHUT. The job's shop must not serve its card the moment he walks
     up to the counter - the card is what says the dish is in his hand, so it comes when
     the order is placed. Every other door serves on approach, as before. */
  const blocked = new Set();
  function setNext(id) {
    const i = order.findIndex(d => d.id === id);
    if (i <= 0) return false;
    const [d] = order.splice(i, 1);
    order.unshift(d);
    return true;
  }

  /* one frame of the world: px, pz are the player's position in tile metres */
  function frame(px, pz) {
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
    const next = nextDoor();
    if (!next) return null;
    if (blocked.has(next.id)) return null;
    if (Math.hypot(px - next.stand[0], pz - next.stand[1]) > radius) return null;

    served.add(next.id);
    const res = handover.complete(next.id, { fare: next.fare == null ? fare : next.fare });
    if (res.ok) {
      /* the card prints the dish and the line the card-dish file gave this shop,
         not the placeholder the collection was built with */
      res.face.dish = next.dish || res.face.dish;
      res.face.line = res.firstCollection ? (next.line || '') : '';
      res.face.street = next.street || res.face.street;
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
    get next() { return nextDoor(); },
    setNext,
    blockDoor(id) { blocked.add(id); },
    unblockDoor(id) { blocked.delete(id); },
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
