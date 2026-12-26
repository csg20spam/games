const folder = process.argv[2];
const { createSave, SAVE_VERSION } = await import(folder + '/collect/save.js');
const { COLLECTION } = await import(folder + '/collect/data.js');
const mk = (obj) => ({ v: obj === null ? null : JSON.stringify(obj), getItem() { return this.v; }, setItem(x) { this.v = x; } });
const base = { v: 2, data: COLLECTION.fingerprint ? COLLECTION.fingerprint() : undefined, player: { first: 1, last: 2 }, seen: {}, fares: 0, vehicle: 'auto', bought: ['auto'], collectedAs: {}, stamps: {}, fastHandover: false, dayHistory: [] };
const cases = [
  ['newer build (v3) with no stamps', { v: 3, player: { first: 1, last: 2 }, seen: { a: 1 }, fares: 5 }],
  ['player as a string', { ...base, player: 'Chirag' }],
  ['stamps as a string', { ...base, stamps: 'x' }],
  ['seen as a string', { ...base, seen: 'x' }],
  ['dayHistory as a string', { ...base, dayHistory: 'x' }],
  ['no save at all', null],
  ['a v1 save', { v: 1, first: 10, last: 20, seen: ['BDR-108'], settings: { fastHandover: true } }],
  ['a v2 save with cards', { v: 2, player: { first: 1, last: 2 }, seen: {}, cards: { 'BDR-108': { n: 2, first: 5 } }, stamps: {} }],
  ['fares as a string', { ...base, fares: '9' }]
];
let pass = 0, fail = 0;
for (const [name, save] of cases) {
  const store = mk(save);
  try {
    const sv = createSave({ data: COLLECTION, store });
    let wrote = false;
    try { sv.write(); wrote = store.v !== JSON.stringify(save); } catch (e) { wrote = 'WRITE THREW ' + e.message; }
    let stampErr = null;
    try { if (typeof sv.reconcile === 'function') sv.reconcile(); if (typeof sv.record === 'function') sv.record('BDR-108'); }
    catch (e) { stampErr = String(e && e.message).slice(0, 60); }
    if (stampErr) { console.log('THROWS ' + name + ' on the stamp path  ' + stampErr); fail++; continue; }
    const seenOk = sv.state && sv.state.seen && typeof sv.state.seen === 'object';
    console.log('BOOTS  ' + name + '  (seen ok: ' + seenOk + ', write: ' + (wrote === true ? 'wrote' : wrote === false ? 'no change' : wrote) + ')');
    pass++;
  } catch (e) {
    console.log('THROWS ' + name + '  ' + String(e && e.message).slice(0, 90));
    fail++;
  }
}
console.log('\n' + pass + ' boot, ' + fail + ' throw');
