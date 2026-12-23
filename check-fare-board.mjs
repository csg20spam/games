// check-fare-board.mjs <build-folder>
// THE GATE FOR A HALF-ADDED DOOR. 142 shipped with five doors armed in collect/doors-linking.js
// and absent from game/phase2.js's own DOORS table. The album counted them (its denominator is
// the armed set) and FARE_BOARD_IDS/DEALABLE_DOORS are counted from the phase2 table, so five of
// twenty-one cards could never be collected and POORA BANDRA could never be completed. Every
// other gate passed: the doors armed, the cards existed, the page booted. This one asks the only
// question that matters for a collectable - can a fare reach it.
// It asserts against FARE_BOARD_IDS, not DEALABLE_DOORS: ELCO is on the board and out of band on
// purpose, so a dealable assertion would fail a correct build.
const folder = process.argv[2];
if (!folder) { console.error('usage: node check-fare-board.mjs <build-folder>'); process.exit(2); }
const linking = await import(new URL('./' + folder + '/collect/doors-linking.js', import.meta.url).href);
const phase2 = await import(new URL('./' + folder + '/game/phase2.js', import.meta.url).href);
const CARD_DOORS = linking.CARD_DOORS || [];
const FARE_BOARD_IDS = phase2.FARE_BOARD_IDS || [];
const DEALABLE_DOORS = phase2.DEALABLE_DOORS || [];
if (!CARD_DOORS.length) { console.error('FAIL: collect/doors-linking.js exports no CARD_DOORS'); process.exit(1); }
if (!FARE_BOARD_IDS.length) { console.error('FAIL: game/phase2.js exports no FARE_BOARD_IDS'); process.exit(1); }
console.log('   CARD_DOORS ' + CARD_DOORS.length + ', FARE_BOARD ' + FARE_BOARD_IDS.length + ', DEALABLE ' + DEALABLE_DOORS.length);
const missing = CARD_DOORS.filter(d => !FARE_BOARD_IDS.includes(d.id)).map(d => d.id);
if (missing.length) {
  console.error('FAIL: armed door with no fare: ' + missing.join(', ') +
    ' - it is in the album and no fare can reach it, so the album cannot be completed');
  process.exit(1);
}
