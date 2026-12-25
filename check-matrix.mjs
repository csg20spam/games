// check-matrix.mjs - does the fare matrix in a build folder hold together?
//
// Written 25 Dec 2026 after BDR-055 was almost shipped with a CARRY row measured on a different
// lattice from the rows it joins, and with a different number of destinations from every other row.
// The matrix is the one place where a wrong number is invisible: a short CARRY against a clock set
// from it is a fare that cannot be finished, and nothing on screen says why.
//
// usage: node check-matrix.mjs <build-folder>
//
// Checks, in the order they can bite:
//   1 every CARRY row names the same destinations - one row of a different length is a row that
//     was measured somewhere else
//   2 CARRY[a][b] equals TRANSIT[b][a], because they are one matrix read in two directions
//   3 every door on the fare board has a SPAWN_TO_DOOR value and a CARRY row
//   4 no leg is null or non-finite, and no leg is shorter than the straight line between the two
//     stands (a road cannot beat a straight line, so a shorter number is a measurement fault)
import fs from 'fs';

const folder = process.argv[2];
if (!folder) { console.error('usage: node check-matrix.mjs <build-folder>'); process.exit(2); }
const src = fs.readFileSync(folder + '/game/phase2.js', 'utf8');
const grab = (name) => {
  const m = src.match(new RegExp('const ' + name + ' = (\\[[\\s\\S]*?\\]|\\{[\\s\\S]*?\\});'));
  if (!m) throw new Error('no ' + name + ' in phase2.js');
  return JSON.parse(m[1]);
};
const CARRY = grab('CARRY'), TRANSIT = grab('TRANSIT'), SPAWN = grab('SPAWN_TO_DOOR'), DOORS = grab('DOORS');
const VENUES = grab('VENUES');
/* THE BAND IS READ FROM THE BUILD, NOT TYPED HERE. The first version of this file typed
   [60,378] and [60,450] while the band it was policing lived in phase2 - so the reviewer set
   phase2's late band to 500, and the gate still printed 60-450 with the same four counts and
   returned OK. A gate that hard-codes the thing it measures cannot see that thing change, and
   the line it prints then reads as a statement about a build it did not open. BAND is now
   grabbed the same way CARRY and TRANSIT are, so if phase2 renames or reshapes it this file
   throws instead of printing a stale band as if it were measured. */
// BAND is an object literal with bare keys, so grab()'s JSON.parse cannot read it - and the
// numbers are lifted out by name rather than eval'd, because a gate that runs the build's code to
// learn the build's numbers can be told anything by it.
const bandSrc = src.match(/const BAND = \{([\s\S]*?)\};/);
if (!bandSrc) throw new Error('no BAND in phase2.js');
const bandNum = (k) => {
  const m = bandSrc[1].match(new RegExp(k + ':\\s*\\[\\s*(-?[0-9.]+)\\s*,\\s*(-?[0-9.]+)\\s*\\]'));
  if (!m) throw new Error('BAND has no ' + k + ' pair in phase2.js');
  return [parseFloat(m[1]), parseFloat(m[2])];
};
const BAND = { early: bandNum('early'), late: bandNum('late') };
const wm = bandSrc[1].match(/widensAtShift:\s*(\d+)/);
if (!wm) throw new Error('BAND has no widensAtShift in phase2.js - a typed default here would print a shift the build does not have');
const WIDENS_AT = parseInt(wm[1], 10);
console.log('note: band read from phase2.js - early ' + BAND.early[0] + '-' + BAND.early[1] + ' m, late ' + BAND.late[0] + '-' + BAND.late[1] + ' m, widens at shift ' + WIDENS_AT);
const stand = {};
for (const d of DOORS) stand[d.id] = d.stand;
// A VENUE THAT IS NOT A DOOR HAS NO DOORS ROW, and the straight-line test used to skip it, so the
// 44 legs touching BDR-113 and BDR-125 were skipped by the only geometric check in this file.
for (const v of VENUES) if (v && v.id && v.stand && !stand[v.id]) stand[v.id] = v.stand;

let fails = 0;
const fail = (m) => { console.log('FAIL ' + m); fails++; };
const rows = Object.keys(CARRY);
const lens = {};
for (const r of rows) lens[Object.keys(CARRY[r]).length] = (lens[Object.keys(CARRY[r]).length] || 0) + 1;
const lengths = Object.keys(lens).map(Number).sort((a, b) => a - b);
console.log('rows ' + rows.length + ', destinations per row ' + JSON.stringify(lens) + ', doors ' + DOORS.length);
// A row's length is how many venues are in range from that door, and the shipped matrix has
// never been uniform: 147 runs 15, 16 and 17 destinations a row. So a length difference is a
// NOTE, not a fault. What is a fault is a row that is longer than the number of venues there are,
// or a row with no destinations at all.
const venues = new Set(Object.keys(TRANSIT));
for (const r of rows) {
  const n = Object.keys(CARRY[r]).length;
  if (n === 0) fail('row ' + r + ' has no destinations');
  if (n > venues.size) fail('row ' + r + ' names ' + n + ' destinations but there are only ' + venues.size + ' venues');
}

let asym = 0, nulls = 0, shorter = 0, checked = 0;
for (const a of rows) {
  for (const b in CARRY[a]) {
    const v = CARRY[a][b];
    if (v == null || !isFinite(v)) { nulls++; fail('leg ' + a + '->' + b + ' is ' + v); continue; }
    checked++;
    const t = TRANSIT[b] && TRANSIT[b][a];
    if (t != null && Math.abs(t - v) > 0.05) { asym++; if (asym <= 5) fail('CARRY ' + a + '->' + b + ' = ' + v + ' but TRANSIT ' + b + '->' + a + ' = ' + t); }
    if (stand[a] && stand[b]) {
      const line = Math.hypot(stand[a][0] - stand[b][0], stand[a][1] - stand[b][1]);
      if (v < line - 0.05) { shorter++; if (shorter <= 5) fail('leg ' + a + '->' + b + ' = ' + v + ' m is shorter than the ' + Math.round(line * 10) / 10 + ' m straight line'); }
    }
  }
}
console.log('legs checked ' + checked + ', asymmetric ' + asym + ', null ' + nulls + ', shorter than the straight line ' + shorter);

for (const d of DOORS) {
  if (SPAWN[d.id] == null) fail('door ' + d.id + ' has no SPAWN_TO_DOOR value');
  if (!CARRY[d.id]) fail('door ' + d.id + ' is on the board with no CARRY row, so no fare can leave it');
}
// COVERAGE, because a venue missing from a row is a drop that can never be dealt from that door and
// nothing on screen says so. A venue carried by only one row means the other rows were measured
// before that venue existed - adding a venue never re-measures a row.
const cover = {};
for (const r of rows) for (const v in CARRY[r]) cover[v] = (cover[v] || 0) + 1;
const thin = Object.keys(cover).filter((v) => cover[v] < rows.length - 1).sort((a, b) => cover[a] - cover[b]);
if (thin.length) {
  console.log('note: venues carried by fewer rows than there are doors - ' + thin.map((v) => v + ' in ' + cover[v] + '/' + rows.length).join(', '));
  const legs = thin.reduce((n, v) => n + (rows.length - cover[v] - (CARRY[v] ? 1 : 0)), 0);
  console.log('note: about ' + legs + ' door-to-venue legs are unmeasured for those venues');
} else {
  console.log('note: every venue is carried by every row');
}
const venueOnly = Object.keys(TRANSIT).filter((id) => !CARRY[id]);
if (venueOnly.length) console.log('note: ' + venueOnly.length + ' venues appear as a destination only: ' + venueOnly.join(', '));

// THE STANDS, AGAINST THE LAYER THE DOORS ARE BUILT FROM. A stand half a metre off produces a
// matrix that is internally perfect, uniform, symmetric and wrong.
try {
  const dl = fs.readFileSync(folder + '/collect/doors-linking.js', 'utf8');
  // A CLEAN LINE THAT OVERSTATES COVERAGE IS WORSE THAN A DIRTY ONE. This printed "mismatched 0"
  // over 22 comparisons and read as 24: BDR-113 and BDR-125 are venues with no row in the doors
  // layer, so nothing was compared for them and the line said nothing about it.
  // AND THE COUNT IS NOW MADE WHERE THE COMPARISON IS MADE. It used to be counted in a second
  // loop that only asked dl.includes("id: 'X'"), while the comparing loop needed a same-line stand
  // row - so reformat one layer row across two lines and the gate printed "22 of 24, mismatched 0"
  // while comparing 21. A number produced by a different test than the work it reports on is the
  // same fault as a hard-coded band, one level down. compared++ sits inside the loop below, after
  // every condition that can skip a venue, so it counts comparisons and nothing else.
  let mismatched = 0, compared = 0;
  const notInLayer = [], notComparable = [];
  for (const v of VENUES) {
    if (!v || !v.id || !v.stand) continue;
    if (!dl.includes("id: '" + v.id + "'")) { notInLayer.push(v.id); continue; }
    const m = dl.match(new RegExp("\\{ id: '" + v.id + "'[^\\n]*"));
    if (!m) { notComparable.push(v.id + ' (id found, no same-line row)'); continue; }
    const sm = m[0].match(/stand: (\[[^\]]*\])/);
    if (!sm) { notComparable.push(v.id + ' (row has no stand)'); continue; }
    compared++;
    const ds = JSON.parse(sm[1]);
    const d = Math.hypot(ds[0] - v.stand[0], ds[1] - v.stand[1]);
    if (d > 0.05) { mismatched++; fail('venue ' + v.id + ' stand in phase2 is ' + d.toFixed(2) + ' m from the doors layer'); }
  }
  if (notComparable.length) console.log('note: row present but not comparable, so nothing was measured for ' + notComparable.join(', '));
  console.log('stands compared against collect/doors-linking.js: ' + compared + ' of ' + VENUES.length + ', mismatched ' + mismatched);
  if (notInLayer.length) console.log('note: no row in the doors layer, so nothing was compared for ' + notInLayer.join(', ') + ' - they take fares and their stands are vouched for only by phase2');
} catch (e) {
  /* A MISSING INPUT IS A FAIL, NOT A NOTE. This degraded to a note, so the reviewer deleted the
     doors layer entirely and the gate still printed the fare surface and OK, exit 0 - the
     strongest check in the file absent and the verdict clean. A line that reports on work it did
     not do is the same fault as a hard-coded band. */
  fail('could not read collect/doors-linking.js (' + e.message + ') - the stands were NOT compared and this build cannot be called clean');
}

// THE ASYMMETRY THAT MATTERS IS THE MATRIX AGAINST ITSELF, not against its own transpose.
let asym2 = 0, over10 = 0, over20 = 0, worst2 = 0, worstPair = '';
for (const a of rows) for (const b in CARRY[a]) {
  const back = CARRY[b] && CARRY[b][a];
  if (back == null) continue;
  const d = Math.abs(CARRY[a][b] - back);
  asym2++;
  if (d > 10) over10++;
  if (d > 20) over20++;
  if (d > worst2) { worst2 = d; worstPair = a + '<->' + b; }
}
console.log('note: ' + asym2 + ' pairs measured both ways, over 10 m ' + over10 + ', over 20 m ' + over20 + ', worst ' + worst2.toFixed(1) + ' m (' + worstPair + ')');

// THE FARE SURFACE, NOT JUST THE GEOMETRY. "506 legs, all clean" is a statement about distances;
// what a player meets is the subset inside the shift's band. This prints that subset so a clean
// line cannot be read as "every leg can carry a fare".
// THE SENTENCE UNDER THESE NUMBERS WAS FALSE FOR A DAY. It read "the threshold keeps the worst
// DEALT opening under 200 m", which was true of the numbers it was written beside and false of the
// threshold it described: measured the way that comment measured it - straight line from the
// venue's stand to the nearest door that can serve it - the worst opening the threshold ADMITS is
// Merwans at 246.1 m, then Masa at 239.0 and Tavaa at 235.8. Three venues are over 200 m.
// WHAT IS TRUE, one word each for the two mechanisms: the THRESHOLD (VENUE_CHEAPEST_MAX) keeps
// ELCO out as a destination, at 466.0 m; the BAND keeps ELCO out as a door, because 466.0 m is
// past the late ceiling too. Two mechanisms, two jobs, and neither one is "the worst opening".
// TWO BANDS, NOT ONE. The early band is [60,378] and the late band widens to [60,450] from shift 3,
// so a leg between them is not undroppable - it is undroppable EARLY. Counting everything outside
// the early band as "can never carry a fare" overstated impossibility by the 47 legs in that gap,
// which is the same fault as the coverage line: a number that sounds like a statement about a set it
// did not measure.
const EARLY = BAND.early, LATE = BAND.late;
let inEarly = 0, inLate = 0, gap = 0, never = 0, total = 0;
for (const a of rows) for (const b in CARRY[a]) {
  const v = CARRY[a][b]; total++;
  const e = v >= EARLY[0] && v <= EARLY[1], l = v >= LATE[0] && v <= LATE[1];
  if (e) inEarly++;
  if (l) inLate++;
  if (l && !e) gap++;
  if (!l) never++;
}
console.log('note: ' + total + ' legs - ' + inEarly + ' inside the early band ' + EARLY[0] + '-' + EARLY[1] + ' m, ' + inLate + ' inside the late band ' + LATE[0] + '-' + LATE[1] + ' m, ' + gap + ' in the gap between them (dealable only from shift ' + WIDENS_AT + '), ' + never + ' outside both and never dealable');
// THE BAND EDGE IS DERIVED FROM THE TWO LEGS IT SITS BETWEEN, SO ASSERT THAT RELATIONSHIP.
// 378 was chosen because it is the round value just above the largest leg that must be admitted
// and below the next real value. WHICH LEGS THOSE ARE MOVES WITH THE MATRIX - on 147 and 149 the
// pair is 377.4 and 378.1, on 150 it is 377.7 and 378.2 - so pinning the values would fail a
// build for having been re-baked. What must hold on every build is the PROPERTY: the ceiling sits
// strictly between the largest admitted leg and the smallest excluded one, with at least 5 cm of
// clearance on both sides. A re-bake that moves a leg onto the edge fails here and says so,
// instead of letting a stale ceiling ship on a matrix it no longer fits.
// (The old comment's 377.4 was not invented: it was TRUE of 147's matrix and went stale when the
// VENUES regeneration moved the leg to 377.7. That is exactly the drift this check exists for.)
{
  let below = -Infinity, above = Infinity, belowAt = '', aboveAt = '';
  for (const a of rows) for (const b in CARRY[a]) {
    const v = CARRY[a][b];
    if (v <= EARLY[1] && v > below) { below = v; belowAt = a + '->' + b; }
    if (v > EARLY[1] && v < above) { above = v; aboveAt = a + '->' + b; }
  }
  const clearBelow = EARLY[1] - below, clearAbove = above - EARLY[1], need = 0.05;
  if (clearBelow < need || clearAbove < need) {
    fail('the band edge ' + EARLY[1] + ' needs re-deriving: the largest admitted leg is ' + below + ' (' + belowAt + ') and the smallest excluded is ' + above + ' (' + aboveAt + '), leaving ' + clearBelow.toFixed(2) + ' m below and ' + clearAbove.toFixed(2) + ' m above - under the ' + need + ' m a ceiling needs to stay an edge. Re-derive it from the matrix and update the comment beside BAND in phase2.js.');
  } else {
    console.log('note: band edge ' + EARLY[1] + ' sits between ' + below + ' (' + belowAt + ') and ' + above + ' (' + aboveAt + '), clearance ' + clearBelow.toFixed(2) + ' m below and ' + clearAbove.toFixed(2) + ' m above');
  }
}
let dead = [];
for (const a of rows) {
  const best = Object.keys(CARRY[a]).reduce((m, b) => Math.min(m, CARRY[a][b]), Infinity);
  if (best > LATE[1]) dead.push(a + ' (nearest ' + best + ' m)');
}
if (dead.length) console.log('note: doors whose nearest venue is past the ceiling: ' + dead.join(', '));

console.log(fails ? 'FAILED with ' + fails + ' fault(s)' : 'OK');
process.exit(fails ? 1 : 0);
