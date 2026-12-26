/* model.js - the collection, derived from collection.json and nothing else.
 *
 * Four kinds of collectable, and the rules between them:
 *
 *   street card    set 'street', carries stamp_street. Counts toward that street's
 *                  stamp. The threshold is the street's own, from the data.
 *   lane find      set 'lane_find', no stamp_street. Belongs to no stamp, ever.
 *                  It is still a card, and it still counts as collected.
 *   hunt           one of the hidden eight. Its own set, with its own count. It
 *                  never gates a stamp and no stamp's threshold includes it, even
 *                  when the hunt sits on a stamp street (BDR-006 on Hill Road).
 *   background     not a card at all. Never enters this model.
 *
 * No count is written down here. Every total, threshold and completion is read
 * from the data, so a street that gains or loses a card changes the arithmetic
 * without a code change.
 */

export function createCollection(data) {
  const cards = data.cards || {};
  const streetRows = data.streets || [];
  const huntRows = (data.hidden_eight && data.hidden_eight.cards) || [];

  const streets = new Map();
  for (const s of streetRows) {
    /* The threshold is the data's, not recomputed - if the data says 7, it is 7.
       But a threshold that is larger than the number of cards that actually
       resolve to the street is a stamp that can never complete, and a data error
       must never be able to strand a player. So it is clamped to the reachable
       count, loudly. The save is the last line of defence; this is it. */
    const reachable = (s.card_ids || []).filter(id => cards[id]).length;
    let threshold = s.threshold;
    if (typeof threshold === 'number' && threshold > reachable) {
      console.warn(`[collection] ${s.street_id} ("${s.street}"): threshold ${threshold} exceeds the ${reachable} cards that resolve to it. Clamped to ${reachable}. A stamp that can never complete is worse than a stamp that is slightly easier. Fix the data; the save will not let this strand a player.`);
      threshold = reachable;
    }
    streets.set(s.street_id, {
      id: s.street_id,
      label: s.stamp && s.stamp.label ? s.stamp.label : s.street,
      name: s.street,
      aliases: s.aliases || [],
      cardIds: (s.card_ids || []).slice(),
      threshold,
      thresholdInData: s.threshold,
      thresholdClamped: threshold !== s.threshold,
      reachable,
      rule: s.rule,
      huntIds: (s.hunt_ids || []).slice(),
      huntGatesStamp: !!s.hunt_gates_stamp
    });
  }

  const hunts = new Map();
  for (const h of huntRows) {
    hunts.set(h.id, {
      id: h.id, name: h.display_name, street: h.street, streetId: h.street_id,
      dish: h.dish, mark: h.mark || 'dhoondh ke mila', at: h.at, radius: h.pin_radius_m,
      cueIds: h.cue_ids || [], set: 'hunt'
    });
  }

  const cardOf = id => {
    const c = cards[id];
    if (!c) return null;
    const stampStreet = c.stamp_street && streets.has(c.stamp_street) ? c.stamp_street : null;
    return {
      id,
      name: c.display_name,
      street: c.street,
      /* the layer's short form of the street, for surfaces that cannot wrap */
      shortStreet: c.short_street || null,
      streetId: c.street_id,
      dish: c.dish,
      pinType: c.pin_type,
      set: c.set,
      /* a card that names a street the stamp table does not have is a lane find:
         it belongs to no stamp rather than to a stamp that does not exist */
      stampStreet
    };
  };

  const huntOf = id => hunts.get(id) || null;
  const isCard = id => !!cards[id];
  const isHunt = id => hunts.has(id);
  const isLaneFind = id => {
    const c = cardOf(id);
    return !!c && !c.stampStreet;
  };

  function streetCards(streetId) {
    const s = streets.get(streetId);
    if (!s) return [];
    return s.cardIds.map(cardOf).filter(Boolean);
  }

  /* the state of one street given a set of stamped ids.
     `asOf` is what each card was collected as: id -> street id, or null for a
     lane find. IT NO LONGER DECIDES THE STREET. A card belongs to its door, and
     the door's current street is the street that stamps - the album, the ending
     and the slip all derive it that way, and the model follows them rather than
     keeping a second answer that agreed until a street was corrected. `asOf` is
     still accepted because every caller passes it and the save still writes it;
     it carries the collection DATE and nothing else. */
  function streetProgress(streetId, stamped, asOf) {
    const s = streets.get(streetId);
    if (!s) return null;
    /* THE DOOR'S CURRENT STREET DECIDES THE STAMP. `asOf` used to win here, so a card collected
       before a street was corrected counted toward the street it was collected as - which made
       the model disagree with the album, the ending and the slip in exactly the case the old
       comment was trying to protect. A card belongs to its door, and the door's street is the
       street that stamps. `asOf` is still accepted (callers pass it) and still written by the
       save; it carries the DATE and nothing else. One derivation, used everywhere. */
    const memberStreet = id => {
      const c = cardOf(id);
      return c ? c.stampStreet : null;
    };
    const onStreet = streetCards(streetId);
    const foundIds = [...stamped].filter(id => memberStreet(id) === streetId);
    const found = foundIds.length;
    return {
      id: s.id, label: s.label, name: s.name,
      found, total: onStreet.length, threshold: s.threshold,
      complete: found >= s.threshold,
      huntIds: s.huntIds, huntGatesStamp: s.huntGatesStamp,
      cards: onStreet.map(c => ({ id: c.id, name: c.name, dish: c.dish, stamped: stamped.has(c.id) })),
      foundIds
    };
  }

  /* everything the player can see, from a set of stamped ids */
  function progress(stampedIds, asOf) {
    const stamped = stampedIds instanceof Set ? stampedIds : new Set(stampedIds || []);
    const streetRows = [...streets.keys()].map(id => streetProgress(id, stamped, asOf));
    const huntRowsOut = [...hunts.values()].map(h => ({
      id: h.id, name: h.name, street: h.street, dish: h.dish, mark: h.mark,
      stamped: stamped.has(h.id)
    }));
    const laneIds = Object.keys(cards).filter(id => {
      const c = cardOf(id);
      return !!c && !c.stampStreet;      /* the same rule as memberStreet: the current data decides */
    });
    const laneFound = laneIds.filter(id => stamped.has(id)).length;
    const huntsFound = huntRowsOut.filter(h => h.stamped).length;

    return {
      streets: streetRows,
      hunts: huntRowsOut,
      laneFinds: { found: laneFound, total: laneIds.length },
      totals: {
        cards: Object.keys(cards).length,
        hunts: huntRowsOut.length,
        collectable: Object.keys(cards).length + huntRowsOut.length,
        stampedCards: Object.keys(cards).filter(id => stamped.has(id)).length,
        stampedHunts: huntsFound,
        stampsComplete: streetRows.filter(s => s.complete).length,
        stamps: streetRows.length
      }
    };
  }

  /* which streets cross their threshold between two states - the moment the
     player hears the stamp land. Derived, so a threshold change in the data
     moves the moment without a code change. */
  function stampsBetween(beforeIds, afterIds, asOf) {
    const before = beforeIds instanceof Set ? beforeIds : new Set(beforeIds || []);
    const after = afterIds instanceof Set ? afterIds : new Set(afterIds || []);
    const out = [];
    for (const id of streets.keys()) {
      const b = streetProgress(id, before, asOf);
      const a = streetProgress(id, after, asOf);
      if (!b.complete && a.complete) out.push(a);
    }
    return out;
  }

  function fingerprint() {
    const ids = Object.keys(cards).sort();
    let h = 2166136261;
    for (const id of ids) {
      for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
      h ^= 44; h = Math.imul(h, 16777619);
    }
    const huntIds = [...hunts.keys()].sort().join(',');
    for (let i = 0; i < huntIds.length; i++) { h ^= huntIds.charCodeAt(i); h = Math.imul(h, 16777619); }
    return `c${ids.length}-h${hunts.size}-${(h >>> 0).toString(36)}`;
  }

  return {
    data,
    streets, hunts, cards, huntRows,
    card: cardOf, hunt: huntOf, isCard, isHunt, isLaneFind,
    street: id => streets.get(id) || null,
    streetCards, streetProgress, progress, stampsBetween,
    streetList: () => [...streets.values()],
    huntList: () => [...hunts.values()],
    cardIds: () => Object.keys(cards),
    huntIds: () => [...hunts.keys()],
    fingerprint,
    /* the share templates, with their allowed and banned fields, straight from data */
    share: data.share || {},
    counts: data.counts || {}
  };
}
