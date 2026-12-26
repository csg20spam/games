/* save.js - what persists, in what shape, and how it survives a data change.
 *
 * THE INTERFACE THE PAYOFF ASKS FOR, and nothing more:
 *   seen[placeId]  one integer, incremented every time a hand-over at that place
 *                  completes. 5 means the middle ceremony band, 20 the fast one.
 *   fastHandover   one global boolean, the player's own preference.
 * Both are read straight off the state object: save.state.seen[id] and
 * save.state.fastHandover. Nothing else in the save is part of that contract.
 *
 * THE ONE RULE: a card id is the only identity. A save never stores a street
 * name, a street index, a dish, a place name or a position. Everything a player
 * sees is looked up in collection.json at read time. So renaming Waterfield Road,
 * re-spelling a street, moving a card to a different street, or changing a dish
 * cannot touch a player's save: none of those facts are in it.
 *
 * WHAT IS STORED
 *   seen[id]        the integer the payoff reads. 0 or absent = never collected.
 *   fastHandover    the player's preference.
 *   collectedAs[id] = { street, name, at, src }
 *       what the card was collected AS: the stamp street it belonged to at the
 *       moment it was collected, or null for a lane find. This is the field that
 *       keeps a stamp together when the data layer corrects a street, and it is
 *       written once, on the first collection, and never rewritten.
 *   stamps[street_id] = { label, found, total, at, carriedFrom? }
 *       a completed stamp is history, not a derivation. If a street later leaves
 *       the data, the player keeps the stamp they earned.
 *   settings   = { fastHandover }
 *   v, data    = the save schema version and the data fingerprint last reconciled
 *
 * WHAT IS DELIBERATELY NOT STORED
 *   progress on an incomplete stamp. It is derived from cards every time, so a
 *   card added to a street in a data update appears as "not found yet" rather
 *   than as a corrupt count.
 *
 * THE HARD CASES, AND WHAT HAPPENS
 *   1. A card is withdrawn from the data. Its seen count stays forever.
 *      reconcile() reports it as orphaned; progress excludes it because progress
 *      is computed over the current data. If the card comes back, it is simply
 *      found again - the record was never deleted.
 *   2. A card's street changes in the data. It still counts toward the street it
 *      was collected as (collectedAs), so the stamp it was part of does not fall
 *      apart. Fourteen rows carry no street today and more may follow: a card
 *      collected as a lane find stays a lane find.
 *   3. A street is renamed. Its street_id is the key, so nothing moves. If the
 *      id itself changes, reconcile() carries a completed stamp across by card
 *      overlap (>= 60% of the old street's cards present on the new one) and
 *      records carriedFrom, so the history is legible.
 *   3. A card moves to a different street. Its record is untouched; the street
 *      totals in the data change and the stamps follow the data.
 *   4. A threshold changes. Nothing is stored about incomplete stamps, so the
 *      new threshold applies immediately. A completed stamp stays completed.
 *   5. The save is newer than this code. It is left alone and reported, never
 *      rewritten downward.
 *   6. The save is older. Migrations run in order, each pure, each tested.
 */

import { createCollection } from './model.js';

export const SAVE_VERSION = 2;
export const SAVE_KEY = 'bandra.collection.v2';

/* ---------- storage ---------- */
export function memoryStore() {
  let raw = null;
  return {
    kind: 'memory',
    getItem: () => raw,
    setItem: v => { raw = v; },
    removeItem: () => { raw = null; },
    dump: () => raw
  };
}

export function localStorageStore(key = SAVE_KEY) {
  try {
    localStorage.setItem(key + '.probe', '1');
    localStorage.removeItem(key + '.probe');
  } catch (_) { return memoryStore(); }
  return {
    kind: 'local',
    getItem: () => { try { return localStorage.getItem(key); } catch (_) { return null; } },
    setItem: v => { try { localStorage.setItem(key, v); } catch (_) {} },
    removeItem: () => { try { localStorage.removeItem(key); } catch (_) {} }
  };
}

/* ---------- migrations ----------
   v1 was the shape the first collection sketch used: stamps keyed by the street's
   display name, with an array of card ids under each. It is kept here as the
   worked example of how a shape change is survived rather than by luck. */
export const MIGRATIONS = {
  1: function v1ToV2(old, collection) {
    const seen = {};
    const collectedAs = {};
    const stamps = {};
    const byName = new Map();
    for (const s of collection.streetList()) byName.set(s.name.toLowerCase(), s);
    for (const [streetName, ids] of Object.entries(old.street || {})) {
      const street = byName.get(String(streetName).toLowerCase());
      for (const id of (ids || [])) {
        if (!id) continue;
        seen[id] = 1;
        const c = collection.card(id) || collection.hunt(id);
        collectedAs[id] = { street: c && c.stampStreet ? c.stampStreet : null, name: street ? street.name : '', at: old.last || 0, src: 'v1' };
      }
      /* a v1 street that had reached its threshold had already been stamped */
      if (street) {
        const found = (ids || []).filter(id => collection.isCard(id)).length;
        if (found >= street.threshold) {
          stamps[street.id] = { label: street.label, found, total: street.cards || street.cardIds.length, at: old.last || 0 };
        }
      }
    }
    return {
      v: 2, data: collection.fingerprint(),
      player: { first: old.first || 0, last: old.last || 0 },
      seen, collectedAs, stamps,
      fastHandover: !!(old.settings && old.settings.fastHandover)
    };
  }
};

function blank(collection, now) {
  return {
    v: SAVE_VERSION,
    data: collection.fingerprint(),
    player: { first: now, last: now },
    /* the interface */
    seen: {},
    fastHandover: false,
    /* the wallet and the garage: fares only ever go up, a ride is bought, never lost */
    fares: 0,
    vehicle: 'auto',
    bought: ['auto'],
    /* what the collection needs on top of it */
    collectedAs: {},
    stamps: {},
    /* ONE LINE PER FINISHED DAY. A daily's own record is a single key that the next day overwrites,
       so a finished day's score, parts and fare rows were gone the moment 361 started - the card
       showed a breakdown and then threw it away. This is the smallest thing that keeps the day:
       number, date, score, delivered count and the postable line, ninety of them, oldest dropped.
       An older save has no dayHistory at all and reads as empty; nothing here is required to load. */
    dayHistory: []
  };
}

export function migrate(raw, collection, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return { state: blank(collection, now), from: null, notes: ['no save'] };
  let s = raw;
  const from = s.v || 1;
  const notes = [];
  if (from > SAVE_VERSION) {
    /* A NEWER SAVE IS LEFT ALONE, AND THE PLAYER IS NOT GIVEN A DEAD GAME. Returning the raw object
       was the right intent - never rewrite a newer save downward - but the rest of this module
       then read fields that save does not have (state.stamps) and threw at boot: a player who
       used a newer build, hit a rollback, and could not load anything. The state this build works
       with is blank, and createSave refuses to write while this is set, so the file is untouched. */
    return { state: blank(collection, now), from, refused: true, newer: true,
             notes: [`save is v${from}, this build speaks v${SAVE_VERSION}; left untouched, this session starts empty`] };
  }
  let v = from;
  while (v < SAVE_VERSION) {
    const fn = MIGRATIONS[v];
    if (!fn) { notes.push(`no migration from v${v}`); break; }
    s = fn(s, collection);
    notes.push(`v${v} -> v${v + 1}`);
    v++;
  }
  /* fill any field a migration did not know about, without touching what it did */
  const base = blank(collection, now);
  s = Object.assign(base, s);
  /* EVERY FIELD ADOPTED FROM A SAVE IS CHECKED FOR THE SHAPE THE REST OF THIS MODULE ASSUMES.
     A string where an object belongs used to be copied in and then written into - player threw at
     boot ("Cannot assign to read only property '0'"), stamps booted and threw on the first stamp,
     and seen booted with a string where a record belongs. fares was already checked this way;
     this is the same check on the same line for every field that is later treated as a structure
     or a number. A save that carries a wrong type is not rewritten: the field is replaced in the
     state this build works with, and the next write saves the corrected shape. */
  const asObject = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : null;
  const num = (v, fallback) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : fallback);
  const p = asObject(s.player) || {};
  s.player = Object.assign({}, base.player, { first: num(p.first, base.player.first), last: num(p.last, base.player.last) });
  s.seen = asObject(s.seen) || {};
  s.fares = num(s.fares, 0);
  s.vehicle = (typeof s.vehicle === 'string' && s.vehicle) ? s.vehicle : 'auto';
  s.bought = Array.isArray(s.bought) && s.bought.length ? s.bought : ['auto'];
  s.collectedAs = asObject(s.collectedAs) || {};
  s.stamps = asObject(s.stamps) || {};
  s.dayHistory = Array.isArray(s.dayHistory) ? s.dayHistory : [];
  /* a v2 save written before this shape carried cards[id].n: fold it in */
  if (s.cards && typeof s.cards === 'object') {
    for (const [id, c] of Object.entries(s.cards)) {
      if (!s.seen[id]) s.seen[id] = c && c.n ? c.n : 1;
      if (!s.collectedAs[id]) {
        const card = collection.card(id) || collection.hunt(id);
        s.collectedAs[id] = { street: card && card.stampStreet ? card.stampStreet : null, name: card ? card.street : '', at: (c && c.first) || 0, src: 'v2-fold' };
      }
    }
    delete s.cards;
  }
  if (s.settings && s.settings.fastHandover != null && s.fastHandover == null) s.fastHandover = !!s.settings.fastHandover;
  delete s.settings;
  delete s.counts;
  return { state: s, from, notes };
}

export function createSave({ data, store = memoryStore(), now = () => Date.now(), collection: injected } = {}) {
  let collection = injected || createCollection(data);
  const loaded = migrate(store.getItem() ? safeParse(store.getItem()) : null, collection, now());
  const state = loaded.state;
  /* A SAVE THIS BUILD DOES NOT UNDERSTAND IS NEVER WRITTEN OVER. */
  const readonly = !!(loaded.refused && loaded.newer);
  let lastReport = null;

  const stamped = () => new Set(Object.keys(state.seen).filter(id => state.seen[id] > 0));
  const asOf = () => {
    const out = {};
    for (const [id, rec] of Object.entries(state.collectedAs || {})) out[id] = rec ? rec.street : null;
    return out;
  };

  function write() {
    if (readonly) return;
    state.player.last = now();
    try { store.setItem(JSON.stringify(state)); } catch (_) {}
  }

  /* ---------- reconcile against a (possibly changed) data layer ---------- */
  function reconcile(col = collection) {
    const known = new Set([...col.cardIds(), ...col.huntIds()]);
    const orphaned = Object.keys(state.seen).filter(id => !known.has(id));
    const fresh = [...known].filter(id => !state.seen[id]);
    const carried = [];

    /* a completed stamp whose street no longer exists: carry it by card overlap */
    const liveIds = new Set(col.streetList().map(s => s.id));
    for (const [streetId, stamp] of Object.entries(state.stamps)) {
      if (liveIds.has(streetId)) continue;
      const oldCards = oldStreetCards(streetId, col, stamp);
      let best = null;
      for (const s of col.streetList()) {
        if (!s.cardIds.length) continue;
        const overlap = s.cardIds.filter(id => oldCards.has(id)).length / Math.max(1, oldCards.size);
        if (overlap >= 0.6 && (!best || overlap > best.overlap)) best = { id: s.id, overlap };
      }
      if (best) {
        state.stamps[best.id] = Object.assign({}, stamp, { carriedFrom: streetId });
        delete state.stamps[streetId];
        carried.push({ from: streetId, to: best.id, overlap: best.overlap });
      }
    }

    /* THE RECORD IS DERIVED FROM THE ALBUM, NOT THE OTHER WAY ROUND. A save can hold a card
       collected before a street was corrected: the album re-derives the street from the door's
       current street and shows it complete, while state.stamps kept nothing, because a stamp is
       only written when a serve completes a street. That is the same divergence the asOf rule
       had, moved into the record. So the missing stamps are written here, from the same
       derivation the album uses - complete now, and not already recorded. A street that IS
       already recorded is never rewritten: its date is when the player earned it, and a later
       load is not a second earning. The date comes from collectedAs, the last card that earned
       the stamp, not from the street's last collection: the album's row prints when the street's
       count was reached, which is a different fact and stays the album's to print. */
    const derived = [];
    {
      const now_ = stamped();
      for (const st of col.streetList()) {
        if (state.stamps[st.id]) continue;
        const prog = col.streetProgress(st.id, now_, asOf());
        if (!prog || !prog.complete) continue;
        const at = prog.foundIds.reduce((m, id) => {
          const rec = state.collectedAs[id];
          return Math.max(m, (rec && rec.at) || 0);
        }, 0);
        state.stamps[st.id] = { label: prog.label, found: prog.found, total: prog.total, at, cards: prog.foundIds.slice(), derived: 'reconcile' };
        derived.push({ street: st.id, at });
      }
    }
    state.data = col.fingerprint();
    write();
    lastReport = {
      data: state.data,
      cards: stamped().size,
      orphaned,
      added: fresh.length,
      carried,
      derived,
      stamps: Object.keys(state.stamps).length
    };
    return lastReport;
  }

  /* the ids a vanished street used to hold, recovered from the data we still have:
     a card that names the vanished street id, plus whatever the stamp counted */
  function oldStreetCards(streetId, col, stamp) {
    const ids = new Set();
    for (const id of Object.keys(state.seen)) {
      const rec = state.collectedAs[id];
      if (rec && rec.street === streetId) ids.add(id);
      else {
        const c = col.card(id);
        if (c && c.streetId === streetId) ids.add(id);
      }
    }
    if (!ids.size && stamp && stamp.cards) for (const id of stamp.cards) ids.add(id);
    return ids;
  }

  /* ---------- the one write path ---------- */
  function record(cardId, { fare = 0, late = false, hunt = null, credit = false } = {}) {
    const t = now();
    const known = collection.isCard(cardId) || collection.isHunt(cardId);
    if (!known) return { ok: false, reason: 'not in the data', cardId };

    const before = stamped();
    const prevN = state.seen[cardId] || 0;
    state.seen[cardId] = prevN + 1;
    /* what it was collected as, written once and never rewritten */
    if (!prevN) {
      const card = collection.card(cardId) || collection.hunt(cardId);
      state.collectedAs[cardId] = {
        street: card && card.stampStreet ? card.stampStreet : null,
        name: card ? card.street : '',
        at: t,
        src: state.data
      };
    }

    /* THE WALLET IS CREDITED AT DELIVERY, NOT AT THE PICKUP. This line used to run inside record(),
       and record() is what the SERVE calls - so a fare was banked the moment the parcel was in his
       hand, and a fare collected and then spilled or abandoned kept the whole base fare. Money gets
       credited when the fare settles, which is the hand-over, through credit() below. `fare` is still
       recorded here because the CARD prints it: the card is what he is collecting, the slip is what
       he settled for, and only one of them is money. */
    if (credit) state.fares = (state.fares || 0) + Math.max(0, fare);

    const after = stamped();
    const newStamps = collection.stampsBetween(before, after, asOf());
    for (const s of newStamps) {
      state.stamps[s.id] = { label: s.label, found: s.found, total: s.total, at: t, cards: s.cards.filter(c => c.stamped).map(c => c.id) };
    }
    write();
    return {
      ok: true,
      cardId,
      first: prevN === 0,
      n: state.seen[cardId],
      stamps: newStamps,
      progress: collection.progress(after)
    };
  }

  function reload() {
    const raw = store.getItem();
    const again = migrate(raw ? safeParse(raw) : null, collection, now());
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, again.state);
    return state;
  }

  function reset() {
    const fresh = blank(collection, now());
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, fresh);
    write();
    return state;
  }

  /* a save the player can lose a phone over: same cards, new data */
  function applyData(newData) {
    const next = createCollection(newData);
    const report = reconcile(next);
    /* the save follows the data: every later read uses the new layer */
    collection = next;
    return { report, progress: collection.progress(stamped(), asOf()) };
  }

  const initial = reconcile(collection);

  /* THE ONE PLACE MONEY ENTERS THE WALLET. Called once per delivered fare with what the bill says
     was paid, so a fare that is spilled pays 0.4 of it and a fare that is abandoned pays nothing. */
  /* THE BEST-TIME WRITER IS NOT IN THIS BUILD. It was written and it never ran: the harness could
     not produce a legal hand-over (carriedDist stayed under the 20 m floor however the pose was
     written), and credit() sits ON THE HAND-OVER PATH - the same call that credits the wallet - so
     unproven code there is a risk to the fare itself, which is the game. The album's BEST FARE row
     is a nicety on a screen reached after twenty cards, and it prints the em dash until a writer
     lands with its test written first. The rename and the reader stay: the row says BEST FARE and
     reads state.bestFareMs, which nothing writes yet, so the em dash is honest rather than wrong. */
  function credit(n) {
    const v = Math.max(0, Math.round(Number(n) || 0));
    if (v) { state.fares = (state.fares || 0) + v; write(); }
    return state.fares || 0;
  }

  function addDay(entry) {
    if (!entry || typeof entry !== 'object') return 0;
    if (!Array.isArray(state.dayHistory)) state.dayHistory = [];
    state.dayHistory.push(entry);
    while (state.dayHistory.length > 90) state.dayHistory.shift();
    write();
    return state.dayHistory.length;
  }
  return {
    state, store, stamped, record, reconcile, reload, reset, applyData, credit, addDay,
    get collection() { return collection; },
    progress: () => collection.progress(stamped(), asOf()),
    seen: id => state.seen[id] || 0,
    write,
    setFast: on => { state.fastHandover = !!on; write(); },
    asOf,
    toJSON: () => JSON.stringify(state),
    raw: () => store.getItem(),
    get report() { return lastReport; },
    get migrationNotes() { return loaded.notes; },
    get migratedFrom() { return loaded.from; },
    get readonly() { return readonly; },
    initial
  };
}

function safeParse(s) {
  try { return JSON.parse(s); } catch (_) { return null; }
}
