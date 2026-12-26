/* handover.js - the seam. The errand runner calls this when a hand-over lands.
 *
 *   const handover = createHandover({ collection, save });
 *   const result = handover.complete('BDR-084', { fare: 13, late: false });
 *
 * It writes the card, works out whether a stamp just completed, and returns
 * everything the payoff screen needs to draw: the card face values, the stamp
 * (if one just landed), and the new progress. It owns no rendering and no state
 * of its own - the save is the state.
 *
 * The payoff lines for the five authored errands come from errands.json. Every
 * other card has no line yet: the layer supplies one per place, and this returns
 * an empty line rather than inventing one, because the joke is the one thing on
 * the card that must not be written by a renderer.
 */

const PAYOFF_LINES = {
  'BDR-032': 'A vada pav cart that became a shop and never changed the recipe.',
  'BDR-050': 'Shakes so thick the spoon stands up in them.',   /* e2, Shakey Wakey: the layer's tagline, unedited */
  'BDR-084': 'Fast food in Bazar Road, for the walk between two buses.',
  'BDR-008': 'Curd rice with caviar, served above a sandwich shop.',
  'BDR-044': 'Mithai at the station end of Ramdas Naik Road.'
};

export function lineFor(cardId) {
  return PAYOFF_LINES[cardId] || '';
}

export function createHandover({ collection, save }) {
  /* The seam's contract: every key is always present, with null rather than
     absence. A missing key is indistinguishable from a bug, and the runner
     should render "no joke" from an explicit null. */
  function complete(cardId, { fare = 0, late = false } = {}) {
    const res = save.record(cardId, { fare, late });
    if (!res.ok) {
      return {
        ok: false, reason: res.reason, cardId,
        firstCollection: false, n: 0,
        joke: null, stamp: null, stamps: [],
        face: { dish: '', place: '', street: '', line: '', mark: '', fare: 0 },
        progress: null
      };
    }
    const card = collection.card(cardId) || collection.hunt(cardId);
    const hunt = collection.isHunt(cardId) ? collection.hunt(cardId) : null;
    const firstCollection = res.first === true;
    const joke = firstCollection ? (lineFor(cardId) || null) : null;
    return {
      ok: true,
      cardId,
      firstCollection,
      n: res.n,                                   /* the seen count: the whole interface */
      joke,                                       /* string on a first collection, null on a repeat */
      stamp: res.stamps.length ? res.stamps[0] : null,   /* the stamp that landed, or null */
      stamps: res.stamps,
      /* when it was written, off the save's own clock: a receipt carries a date */
      at: (save.state && save.state.player && save.state.player.last) || 0,
      face: {
        dish: card.dish || '',
        place: card.name || '',
        street: card.street || '',
        shortStreet: card.shortStreet || card.street || '',
        line: joke || '',                         /* what the card prints: nothing on a repeat */
        mark: hunt ? hunt.mark : '',
        fare
      },
      progress: res.progress
    };
  }
  return { complete, lineFor };
}
