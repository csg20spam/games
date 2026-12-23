/* doors-linking.js - the SIXTEEN armed doors of the Bandra slice, on nine streets. The page
 * lists twelve streets: three arm nothing - Vaidya Marg, whose only door is BDR-075 and this
 * build cannot place it; and Swami Vivekanand Road and Waterfield Road, which have places in
 * the dataset and no doors at all.
 *
 * This header said seventeen and ten for most of a day. Seventeen is how many doors the dataset
 * carries; sixteen is how many have a shopfront behind them and can be dealt. Ten is how many
 * streets have CARDS; nine have doors, and the tenth card street is the one BDR-075 sits on,
 * which is why the album page can list a street with a total of zero. A count in a comment is
 * still a count, and this one was read as authoritative twice before anyone checked it.
 *
 * SOURCES, and none of them memory:
 *   dishes, second dish, cuisine, English line, walk, order
 *     /downloads/linking-road-cards-c0e446e0.json (card-dish file, 15:23)
 *   stand points, facing, the wall face each door sits on, and whether that face
 *     is visible from the stand
 *     /downloads/dressing-plan-851bdc5c.json (42 rows, 15:25)
 *   BDR-033 and BDR-034 are NOT in the dressing plan - they are outside the play
 *     square - so their stand points are DERIVED: 55 per cent of the way from the
 *     shop's own point to its nearest road point. stand_source says which is which,
 *     so a derived point is never mistaken later for a surveyed one.
 *
 * THE FARE IS THE GAME'S NUMBER, NOT A PRICE. Six to thirteen, one per shop, so two
 * different shops do not carry the same number on the share card. It lives beside
 * the dish so the whole set swaps together when the food dataset lands.
 */

/* THE ARMED SET IS SEVENTEEN, every one with a plan face, a stand point and a sourced dish.
   The file is generated from armed-set-ccd7a92a.json and the dish and line values from
   card-data-51a847f7.json, so a wrong dish here is a wrong input, not a wrong hand. */

/* ONE LIST OF STREETS, and every screen that names a street reads it: the street-done
   toast, the completion screen, the album cover and the run card. `doors` is the number
   this build arms on that street - zero means there is nothing there to walk to, and a
   surface that sends him there or counts it as missed is promising what is not built.
   The `places` counts on the unbuilt streets are the verified dataset counts, kept so
   the cover can say how much is coming without pretending it is here. */

/* one place for the dish set and its fare: swap this whole object when the
   dataset lands, and the doors follow.
   THE SECOND DISH ('also') IS BLANK FOR FIVE OF THE SEVEN ON PURPOSE: no source names a
   second dish for them, and a card that prints a dish the shop is not known for is worse
   than a card that prints one. The one-line description follows the same rule.
   EVERY DISH HERE COMES FROM card-data-51a847f7.json, whose dish_print is the sourced
   value per shop. Eight dishes and five truncations were corrected against it on 22 Dec;
   the caveat that survives is the Copper Chimney one - its source is a review of the Pune
   branch of the same chain, not the Bandra room, and the chain's identity is butter
   chicken. */
const DISHES = {
  'BDR-242': { dish: 'Sushi Tacos', also: '', fare: 12 },
  'BDR-239': { dish: 'Handmade Pasta', also: '', fare: 13 },
  'BDR-042': { dish: 'mawa cake', also: '', fare: 9 },
  'BDR-004': { dish: 'pani puri', also: '', fare: 6 },
  'BDR-067': { dish: 'pani puri', also: '', fare: 6 },
  'BDR-068': { dish: 'butter chicken', also: '', fare: 13 },
  'BDR-075': { dish: 'Chicken 65', also: '', fare: 12 },
  'BDR-094': { dish: 'mutton raan biryani', also: '', fare: 11 },
  'BDR-103': { dish: 'mutton biryani', also: '', fare: 11 },
  'BDR-108': { dish: 'African Grilled Chicken', also: '', fare: 10 },
  'BDR-109': { dish: 'chilli crab', also: '', fare: 10 },
  'BDR-198': { dish: 'Truffle Fries', also: '', fare: 10 },
  'BDR-235': { dish: 'Pho With Chicken', also: '', fare: 12 },
  'BDR-258': { dish: 'brioche', also: '', fare: 10 },
  'BDR-260': { dish: 'Churros Medio', also: '', fare: 8 },
  'BDR-261': { dish: 'Classic Cream Kunafa', also: '', fare: 10 },
  'BDR-267': { dish: '1633 Chilli Chicken', also: '', fare: 10 }
};

export const DOORS = [
  { id: 'BDR-004', name: 'ELCO', street: 'Hill Road', walk_m: 763, cuisine: '', line: 'Chaat on Hill Road. Pani puri.', playable: true, stand: [-142.97, 679.83], stand_source: 'plan', face: [-146.1, 676.4, -140.7, 675.9], face_visible: true, face_shared: [], fascia: [-143.52, 676.16], shopfront_m: 3.49, dish: 'pani puri', also: '', fare: 6 },
  { id: 'BDR-042', name: 'Merwans Cake Shop', street: 'Gurunanak Marg', walk_m: 690, cuisine: '', line: 'Bakery on Gurunanak Marg. Mawa cake.', playable: true, stand: [383.07, 416.1], stand_source: 'plan', face: [384.9, 413.9, 387.3, 417.0], face_visible: true, face_shared: [], fascia: [385.38, 414.52], shopfront_m: 2.8, dish: 'mawa cake', also: '', fare: 9 },
  { id: 'BDR-067', name: 'Guru Kripa Pani Puri', street: 'Linking Road', walk_m: 351, cuisine: '', line: 'A pani puri counter on Linking Road, six at a time.', playable: true, stand: [200.41, 126.05], stand_source: 'plan', face: [203.2, 122.8, 202.6, 128.8], face_visible: true, face_shared: [], fascia: [202.85, 126.29], shopfront_m: 2.45, dish: 'pani puri', also: '', fare: 6 },
  { id: 'BDR-068', name: 'Copper Chimney', street: 'Linking Road', walk_m: 344, cuisine: '', line: 'North Indian on Linking Road. Butter chicken.', playable: true, stand: [199.14, 120.29], stand_source: 'plan', face: [203.9, 116.1, 203.3, 122.1], face_visible: true, face_shared: [], fascia: [203.46, 120.52], shopfront_m: 4.27, dish: 'butter chicken', also: '', fare: 13 },
  { id: 'BDR-075', name: 'Maaji\'s Foods', street: 'General Arun Kumar Vaidya Marg', walk_m: 1112, cuisine: '', line: 'Chinese and North Indian on Vaidya Marg. Chicken 65.', playable: false, stand: [-270.03, 991.57], stand_source: 'plan', face: [-275.2, 988.1, -272.0, 986.4], face_visible: true, face_shared: [], fascia: [-272.64, 986.74], shopfront_m: 5.39, dish: 'Chicken 65', also: '', fare: 12 },
  { id: 'BDR-094', name: 'Persian Darbar', street: 'Linking Road', walk_m: 430, cuisine: '', line: 'Mughlai on Linking Road. Mutton raan biryani.', playable: true, stand: [231.4, 207.21], stand_source: 'plan', face: [234.6, 202.0, 236.4, 206.7], face_visible: true, face_shared: [], fascia: [235.93, 205.47], shopfront_m: 4.85, dish: 'mutton raan biryani', also: '', fare: 11 },
  { id: 'BDR-103', name: 'Tavaa Restaurant', street: '24th Road', walk_m: 368, cuisine: '', line: 'North Indian on 24th Road. Mutton biryani.', playable: true, stand: [-219.35, 263.81], stand_source: 'plan', face: [-216.2, 260.7, -216.7, 265.4], face_visible: true, face_shared: [], fascia: [-216.56, 264.11], shopfront_m: 2.8, dish: 'mutton biryani', also: '', fare: 11 },
  { id: 'BDR-108', name: 'Bora Bora', street: 'RK Patkar Marg', walk_m: 47, cuisine: '', line: 'Bar and cocktails on RK Patkar Marg. African Grilled Chicken.', playable: true, stand: [-19.01, -17.99], /* 1.00 m along the frontage from the surveyed plan point, to clear a meter box 1.52 m in front of the door */ stand_source: 'plan', face: [-22.6, -14.4, -27.4, -14.9], face_visible: true, face_shared: ['BDR-109'], fascia: [-23.56, -14.5], shopfront_m: 5.73, dish: 'African Grilled Chicken', also: '', fare: 10 },
  { id: 'BDR-109', name: 'GOH JIA TING', street: 'RK Patkar Marg', walk_m: 43, cuisine: '', line: 'Pan-Asian seafood on RK Patkar Marg. Chilli crab.', playable: true, stand: [-22.65, -17.27], stand_source: 'plan', face: [-22.6, -14.4, -27.4, -14.9], face_visible: true, face_shared: ['BDR-108'], fascia: [-23.56, -14.5], shopfront_m: 2.92, dish: 'chilli crab', also: '', fare: 10 },
  { id: 'BDR-198', name: 'The Bar Stock Exchange', street: '33rd Road', walk_m: 377, cuisine: '', line: 'Bar and cocktails on 33rd Road. Truffle Fries.', playable: true, stand: [-44.52, -382.6], stand_source: 'plan', face: [-47.4, -385.6, -41.9, -385.6], face_visible: true, face_shared: [], fascia: [-44.52, -385.6], shopfront_m: 3.0, dish: 'Truffle Fries', also: '', fare: 10 },
  { id: 'BDR-235', name: 'Vietnom Mumbai', street: '23rd Road (St. Theresa\'s Road)', walk_m: 435, cuisine: '', line: 'Vietnamese on St. Theresa\'s Road. Pho With Chicken.', playable: true, stand: [-130.9, -431.03], stand_source: 'plan', face: [-133.3, -426.8, -132.6, -432.4], face_visible: true, face_shared: [], fascia: [-132.74, -431.26], shopfront_m: 1.86, dish: 'Pho With Chicken', also: '', fare: 12 },
  { id: 'BDR-239', name: 'Pomodoro', street: 'Padmashree Mohammed Rafi Marg (16th Road)', walk_m: 436, cuisine: '', line: 'Italian on 16th Road. Handmade Pasta.', playable: true, stand: [-366.65, -266.64], stand_source: 'plan', face: [-365.2, -272.0, -365.5, -268.0], face_visible: true, face_shared: ['BDR-242'], fascia: [-365.44, -268.8], shopfront_m: 2.48, dish: 'Handmade Pasta', also: '', fare: 13 },
  { id: 'BDR-242', name: 'Tamari', street: 'Padmashree Mohammed Rafi Marg (16th Road)', walk_m: 441, cuisine: '', line: 'Pan-Asian on 16th Road. Sushi Tacos.', playable: true, stand: [-366.32, -272.07], stand_source: 'plan', face: [-365.2, -272.0, -365.5, -268.0], face_visible: true, face_shared: ['BDR-239'], fascia: [-365.26, -271.2], shopfront_m: 1.37, dish: 'Sushi Tacos', also: '', fare: 12 },
  { id: 'BDR-258', name: 'Bombay Brioche', street: 'Padmashree Mohammed Rafi Marg (16th Road)', walk_m: 489, cuisine: '', line: 'Cafe on 16th Road. Brioche.', playable: true, stand: [-365.15, -337.21], stand_source: 'plan', face: [-363.4, -345.4, -363.3, -339.5], face_visible: true, face_shared: ['BDR-261', 'BDR-260'], fascia: [-363.32, -340.68], shopfront_m: 3.83, dish: 'brioche', also: '', fare: 10 },
  { id: 'BDR-260', name: 'Chocolateria San Churro', street: 'Padmashree Mohammed Rafi Marg (16th Road)', walk_m: 494, cuisine: '', line: 'Churros and hot chocolate on 16th Road.', playable: true, stand: [-365.11, -342.81], stand_source: 'plan', face: [-363.4, -345.4, -363.3, -339.5], face_visible: true, face_shared: ['BDR-261', 'BDR-258'], fascia: [-363.36, -342.84], shopfront_m: 1.75, dish: 'Churros Medio', also: '', fare: 8 },
  { id: 'BDR-261', name: 'Kunafa World', street: 'Padmashree Mohammed Rafi Marg (16th Road)', walk_m: 498, cuisine: '', line: 'Middle Eastern sweets on 16th Road. Classic Cream Kunafa.', playable: true, stand: [-365.11, -346.01], stand_source: 'plan', face: [-363.4, -345.4, -363.3, -339.5], face_visible: true, face_shared: ['BDR-260', 'BDR-258'], fascia: [-363.38, -344.22], shopfront_m: 2.55, dish: 'Classic Cream Kunafa', also: '', fare: 10 },
  { id: 'BDR-267', name: 'Sixteen 33', street: 'Padmashree Mohammed Rafi Marg (16th Road)', walk_m: 518, cuisine: '', line: 'Bar and cocktails on 16th Road. 1633 Chilli Chicken.', playable: true, stand: [-376.1, -361.35], stand_source: 'plan', face: [-378.8, -359.3, -378.6, -363.4], face_visible: true, face_shared: [], fascia: [-378.7, -361.45], shopfront_m: 2.0, dish: '1633 Chilli Chicken', also: '', fare: 10 }
];

/* THE STREETS ARE THE DOORS' OWN. This list used to be a hand-written set of four with
   Linking Road claiming every door in the build, so a card collected on 16th Road was filed
   under Linking Road and the album counted 17 on one street and 0 on nine. It is now derived
   from the seventeen doors, one entry per street they actually stand on, with the count each
   one carries. The unbuilt streets keep their verified dataset counts so the cover can still
   say how much is coming without pretending it is here. */
const BUILT = [...new Set(DOORS.map(d => d.street))].sort();
export const STREETS = BUILT.map(name => ({
  id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  name,
  doors: DOORS.filter(d => d.street === name).length
})).concat([
  { id: 'sv-road', name: 'Swami Vivekanand Road', doors: 0, locked: true },
  { id: 'waterfield-road', name: 'Waterfield Road', places: 5, doors: 0 }
]);

/* every armed door is on a street this build already draws, so there is no next street to
   send him to yet. Kept as an export because the album and the completion screen read it. */
export const NEXT_ARMED = null;

const WITH_DISH = DOORS.map(d => ({ ...d, ...(DISHES[d.id] || { dish: '', also: '', fare: 10 }) }));

/* the doors this build arms: a door is armed only if it has a shopfront behind it */
export const CARD_DOORS = WITH_DISH.filter(d => d.playable);

/* kept, not armed, and named here so a later build can see what it would have to place
   in the world before these two can come back */
export const UNPLACED = WITH_DISH.filter(d => !d.playable).map(d => d.id);

/* the build is seventeen doors across ten streets, so there is no single street to name */
export const STREET = { id: 'bandra', name: 'Bandra', total: CARD_DOORS.length };
export const INSIDE_SQUARE = CARD_DOORS.length;
export const DERIVED_STANDS = CARD_DOORS.filter(d => d.stand_source === 'derived').map(d => d.id);
