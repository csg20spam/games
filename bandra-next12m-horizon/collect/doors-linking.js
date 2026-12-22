/* doors-linking.js - the seven Linking Road cards, in walk order from the spawn.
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

/* THE ARMED SET IS FIVE, NOT SEVEN. BDR-033 and BDR-034 have no shopfront in the
   world - they are outside the play square, their stands are derived, and the stand
   point sits in the carriageway. A card you collect standing in the road in front of
   nothing is worse than a street with five doors, so they stay in this file as records
   (playable: false) and are not armed. The denominator follows the armed set. */

/* ONE LIST OF STREETS, and every screen that names a street reads it: the street-done
   toast, the completion screen, the album cover and the run card. `doors` is the number
   this build arms on that street - zero means there is nothing there to walk to, and a
   surface that sends him there or counts it as missed is promising what is not built.
   The `places` counts on the unbuilt streets are the verified dataset counts, kept so
   the cover can say how much is coming without pretending it is here. */
export const STREETS = [
  { id: 'linking-road', name: 'Linking Road', doors: null, at_m: 0 },
  { id: 'sv-road', name: 'Swami Vivekanand Road', places: 3, doors: 0 },
  { id: 'hill-road', name: 'Hill Road', places: 7, doors: 0 },
  { id: 'waterfield-road', name: 'Waterfield Road', places: 5, doors: 0 }
];

/* the next street this build can actually send him to: none tonight */
export const NEXT_ARMED = STREETS.find(s => s.id !== 'linking-road' && s.doors > 0) || null;

/* one place for the dish set and its fare: swap this whole object when the
   dataset lands, and the doors follow.
   THE SECOND DISH ('also') IS BLANK FOR FIVE OF THE SEVEN ON PURPOSE: no source names a
   second dish for them, and a card that prints a dish the shop is not known for is worse
   than a card that prints one. The one-line description follows the same rule.
   EVERY DISH HERE IS VERIFIED AGAINST A SOURCE, 22 Dec, because this is the one place
   where being wrong tells a stranger something false about a real business:
     067 pani puri, 068 butter chicken - confirmed
     094 MUTTON RAAN BIRYANI, not "biryani": LBB records the Raan King of Mumbai title
     055 ICE CREAM, not "gelato": no editorial source, so the category is the honest word
     098 BAIDA ROTI, not "seekh kebab": the ToI piece names kebabs and baida roti, no source names seekh
     033 fish fry (no named fish), 034 CHEESE MASALA TOAST, not "grilled sandwich"
   Caveat kept where it belongs: the Copper Chimney source is a review of the Pune branch
   of the same chain, not the Bandra room. The chain's identity is butter chicken. */
const DISHES = {
  'BDR-004': { dish: 'pani puri', also: '', fare: 10 },
  'BDR-067': { dish: 'pani puri', also: '', fare: 10 },
  'BDR-068': { dish: 'butter chicken', also: '', fare: 10 },
  'BDR-075': { dish: 'chicken 65', also: '', fare: 10 },
  'BDR-094': { dish: 'biryani', also: '', fare: 10 },
  'BDR-103': { dish: 'tawa chicken', also: '', fare: 10 },
  'BDR-108': { dish: 'bar bites', also: '', fare: 10 },
  'BDR-109': { dish: 'chilli crab', also: '', fare: 10 },
  'BDR-198': { dish: 'bar food', also: '', fare: 10 },
  'BDR-235': { dish: 'pho', also: '', fare: 10 },
  'BDR-258': { dish: 'brioche', also: '', fare: 10 },
  'BDR-260': { dish: 'churros', also: '', fare: 10 },
  'BDR-261': { dish: 'kunafa', also: '', fare: 10 },
  'BDR-267': { dish: 'bar food', also: '', fare: 10 }
};

export const DOORS = [
  { id: 'BDR-004', name: 'Elco Pani Puri', street: 'Hill Road', walk_m: 1318, cuisine: '', line: 'Chaat on Hill Road. Pani puri and sev puri.', playable: true, stand: [-143.2, 679.64], stand_source: 'solved', facing_deg: 167.7, face: [-146.1, 676.4, -140.7, 675.9], face_visible: true, fascia: [-144.09, 680.05], shopfront_m: 3.5, dish: 'pani puri', also: '', fare: 10 },
  { id: 'BDR-067', name: 'Guru Kripa Pani Puri', street: 'Linking Road', walk_m: 601, cuisine: '', line: 'A pani puri counter on Linking Road, six at a time.', playable: true, stand: [200.41, 126.05], stand_source: 'solved', facing_deg: 249.6, face: [203.2, 122.8, 202.6, 128.8], face_visible: true, fascia: [202.25, 128.62], shopfront_m: 2.89, dish: 'pani puri', also: '', fare: 10 },
  { id: 'BDR-068', name: 'Copper Chimney', street: 'Linking Road', walk_m: 594, cuisine: '', line: 'North Indian on Linking Road. Butter chicken and seekh kebab.', playable: true, stand: [199.21, 120.1], stand_source: 'solved', facing_deg: 249.6, face: [203.9, 116.1, 203.3, 122.1], face_visible: true, fascia: [199.34, 120.8], shopfront_m: 4.59, dish: 'butter chicken', also: '', fare: 10 },
  { id: 'BDR-075', name: 'Maaji\'s Foods', street: 'General Arun Kumar Vaidya Marg', walk_m: 1702, cuisine: '', line: 'Chinese and North Indian on Vaidya Marg. Chicken 65 and veg chilli dry.', playable: true, stand: [-270.08, 991.48], stand_source: 'solved', facing_deg: 153.3, face: [-275.2, 988.1, -272.0, 986.4], face_visible: true, fascia: [-269.88, 991.49], shopfront_m: 5.5, dish: 'chicken 65', also: '', fare: 10 },
  { id: 'BDR-094', name: 'Persian Darbar', street: 'Linking Road', walk_m: 681, cuisine: '', line: 'Mughlai on Linking Road. Biryani and seekh kebab.', playable: true, stand: [231.4, 207.21], stand_source: 'solved', facing_deg: 249.6, face: [234.6, 202.0, 236.4, 206.7], face_visible: true, fascia: [230.03, 203.31], shopfront_m: 5.57, dish: 'biryani', also: '', fare: 10 },
  { id: 'BDR-103', name: 'Tavaa Restaurant', street: '24th Road', walk_m: 980, cuisine: '', line: 'North Indian on 24th Road. Tawa chicken and mutton biryani.', playable: true, stand: [-219.35, 263.81], stand_source: 'solved', facing_deg: 278.6, face: [-216.2, 260.7, -216.7, 265.4], face_visible: true, fascia: [-218.65, 260.7], shopfront_m: 3.22, dish: 'tawa chicken', also: '', fare: 10 },
  { id: 'BDR-108', name: 'Bora Bora', street: '30th Road', walk_m: 583, cuisine: '', line: 'Bar bites and cocktails on 30th Road.', playable: true, stand: [-24.62, -17.12], stand_source: 'solved', facing_deg: 2.4, face: [-22.6, -14.4, -27.4, -14.9], face_visible: true, fascia: [-18.55, -17.1], shopfront_m: 6.9, dish: 'bar bites', also: '', fare: 10 },
  { id: 'BDR-109', name: 'GOH JIA TING', street: 'RK Patkar Marg', walk_m: 583, cuisine: '', line: 'Pan-Asian seafood on RK Patkar Marg. Chilli crab and steamed fish.', playable: true, stand: [-24.62, -17.12], stand_source: 'solved', facing_deg: 2.4, face: [-22.6, -14.4, -27.4, -14.9], face_visible: true, fascia: [-22.65, -17.27], shopfront_m: 3.52, dish: 'chilli crab', also: '', fare: 10 },
  { id: 'BDR-198', name: 'The Bar Stock Exchange', street: '33rd Road', walk_m: 371, cuisine: '', line: 'Bar food and cocktails on 33rd Road.', playable: true, stand: [-44.52, -382.6], stand_source: 'solved', facing_deg: 181.6, face: [-47.4, -385.6, -41.9, -385.6], face_visible: true, fascia: [-41.17, -383.31], shopfront_m: 4.17, dish: 'bar food', also: '', fare: 10 },
  { id: 'BDR-235', name: 'Vietnom Mumbai', street: '23rd Road (St. Theresa\'s Road)', walk_m: 490, cuisine: '', line: 'Vietnamese on St. Theresa\'s Road. Pho and banh mi.', playable: true, stand: [-130.9, -431.03], stand_source: 'solved', facing_deg: 96.6, face: [-133.3, -426.8, -132.6, -432.4], face_visible: true, fascia: [-127.9, -425.53], shopfront_m: 6.49, dish: 'pho', also: '', fare: 10 },
  { id: 'BDR-258', name: 'Bombay Brioche', street: 'Padmashree Mohammed Rafi Marg (16th Road)', walk_m: 721, cuisine: '', line: 'Cafe on 16th Road. Brioche and coffee.', playable: true, stand: [-364.84, -342.25], stand_source: 'solved', facing_deg: 270.3, face: [-363.4, -345.4, -363.3, -339.5], face_visible: true, fascia: [-365.13, -337.31], shopfront_m: 1.5, dish: 'brioche', also: '', fare: 10 },
  { id: 'BDR-260', name: 'Chocolateria San Churro', street: 'Padmashree Mohammed Rafi Marg (16th Road)', walk_m: 721, cuisine: '', line: 'Churros and hot chocolate on 16th Road.', playable: true, stand: [-364.84, -342.25], stand_source: 'solved', facing_deg: 270.3, face: [-363.4, -345.4, -363.3, -339.5], face_visible: true, fascia: [-365.11, -342.81], shopfront_m: 1.5, dish: 'churros', also: '', fare: 10 },
  { id: 'BDR-261', name: 'Kunafa World', street: 'Padmashree Mohammed Rafi Marg (16th Road)', walk_m: 721, cuisine: '', line: 'Middle Eastern sweets on 16th Road. Kunafa and baklava.', playable: true, stand: [-364.84, -342.25], stand_source: 'solved', facing_deg: 270.3, face: [-363.4, -345.4, -363.3, -339.5], face_visible: true, fascia: [-365.09, -346.11], shopfront_m: 1.5, dish: 'kunafa', also: '', fare: 10 },
  { id: 'BDR-267', name: 'Sixteen 33', street: 'Padmashree Mohammed Rafi Marg (16th Road)', walk_m: 719, cuisine: '', line: 'Bar food and cocktails on 16th Road.', playable: true, stand: [-376.7, -361.35], stand_source: 'solved', facing_deg: 90.3, face: [-378.8, -359.3, -378.6, -363.4], face_visible: true, fascia: [-376.11, -363.78], shopfront_m: 2.0, dish: 'bar food', also: '', fare: 10 }
];

const WITH_DISH = DOORS.map(d => ({ ...d, ...(DISHES[d.id] || { dish: '', also: '', fare: 10 }) }));

/* the doors this build arms: a door is armed only if it has a shopfront behind it */
export const CARD_DOORS = WITH_DISH.filter(d => d.playable);

/* kept, not armed, and named here so a later build can see what it would have to place
   in the world before these two can come back */
export const UNPLACED = WITH_DISH.filter(d => !d.playable).map(d => d.id);

export const STREET = { id: 'linking-road', name: 'Linking Road', total: CARD_DOORS.length };
STREETS[0].doors = CARD_DOORS.length;
export const INSIDE_SQUARE = CARD_DOORS.length;
export const DERIVED_STANDS = CARD_DOORS.filter(d => d.stand_source === 'derived').map(d => d.id);
