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
   of door rows this build has on that street - zero means there is nothing there to
   walk to, and a surface that sends him there or counts it as missed is promising what
   is not built.

   NO STREET CARRIES A PLACE COUNT HERE ANY MORE. The album used to keep its own copy
   (Swami Vivekanand Road 3) while the completion screen kept another (2), and they
   disagreed. The count a screen shows is the number of rows in the doors data for that
   street, read where the rows are, so there is nothing left to drift: a street with no
   rows prints its name and NOT YET and no number at all, and a street with rows prints
   exactly as many as it has. */
export const STREETS = [
  { id: 'linking-road', name: 'Linking Road', doors: null, at_m: 0 },
  { id: 'sv-road', name: 'Swami Vivekanand Road', doors: 0 },
  { id: 'hill-road', name: 'Hill Road', doors: 0 },
  { id: 'waterfield-road', name: 'Waterfield Road', doors: 0 }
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
  'BDR-067': { dish: 'pani puri', also: 'sev puri', fare: 6 },
  'BDR-068': { dish: 'butter chicken', also: '', fare: 13 },
  'BDR-094': { dish: 'mutton raan biryani', also: '', fare: 11 },
  'BDR-055': { dish: 'ice cream', also: '', fare: 8 },
  'BDR-098': { dish: 'baida roti', also: '', fare: 12 },
  'BDR-033': { dish: 'fish fry', also: 'prawns fry', fare: 9 },
  'BDR-034': { dish: 'cheese masala toast', also: '', fare: 7 },
};

export const DOORS = [
  { id: 'BDR-067', name: 'Guru Kripa Pani Puri', street: 'Linking Road', walk_m: 8.8, cuisine: 'Chaat', line: 'A pani puri counter on Linking Road, six at a time.',
    playable: true, stand: [202.25, 128.62], stand_source: 'plan', facing_deg: 249.6,
    face: [203.2, 122.8, 202.6, 128.8], face_visible: true },
  { id: 'BDR-068', name: 'Copper Chimney', street: 'Linking Road', walk_m: 15.2, cuisine: 'North Indian', line: 'North Indian on Linking Road. Butter chicken.',
    playable: true, stand: [199.34, 120.8], stand_source: 'plan', facing_deg: 249.6,
    face: [203.9, 116.1, 203.3, 122.1], face_visible: true },
  { id: 'BDR-094', name: 'Persian Darbar', street: 'Linking Road', walk_m: 80.8, cuisine: 'Mughlai', line: 'Mughlai on Linking Road. Mutton raan biryani.',
    playable: true, stand: [230.03, 203.31], stand_source: 'plan', facing_deg: 249.6,
    face: [234.6, 202.0, 236.4, 206.7], face_visible: true },
  { id: 'BDR-055', name: 'Dessertaria', street: 'Linking Road', walk_m: 98.1, cuisine: 'Ice cream', line: 'Ice cream on Linking Road.',
    playable: true, stand: [235.83, 218.9], stand_source: 'plan', facing_deg: 249.6,
    face: [238.7, 219.1, 238.5, 223.8], face_visible: true },
  { id: 'BDR-098', name: 'Bademiya', street: 'Linking Road', walk_m: 111.1, cuisine: 'Kebabs', line: 'A kebab counter on Linking Road. Baida roti.',
    playable: true, stand: [168.41, 37.74], stand_source: 'plan', facing_deg: 249.6,
    face: [171.4, 43.0, 172.9, 47.3], face_visible: false },
  { id: 'BDR-033', name: 'Jai Jawan', street: 'Linking Road', walk_m: 460.9, cuisine: 'Punjabi street food', line: 'Fish fry and tandoori from a roadside stall on Linking Road.',
    playable: false, stand: [23.67, -251.22], stand_source: 'derived', facing_deg: 69.8,
    face: null, face_visible: null },
  { id: 'BDR-034', name: 'Jai Mahavir Sandwich Stall', street: 'Linking Road', walk_m: 600.7, cuisine: 'Sandwiches', line: 'A stall on Linking Road. Cheese masala toast.',
    playable: false, stand: [-16.8, -374.8], stand_source: 'derived', facing_deg: 69.6,
    face: null, face_visible: null },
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
