/* phase2.js - ONE FILE, NO IMPORTS, for the page to mount.
 *
 * WHY THIS EXISTS: an earlier mount imported four sibling modules that lived in the agent's
 * deliverable folder and never in the build tree, so a studio that copied the mount alone got
 * failed imports on its first line and a try/catch that swallowed them - a build that looked
 * mounted and did nothing. This file is the generator and the mount in one scope, so copying
 * one file cannot fail.
 *
 * WHAT IT USES, all of it already in the page: BANDRA_CARDS.save.state.seen,
 * BANDRA_CARDS.chain.replan(doors), __foot.game.player, __bill, __job, __shift.
 *
 * Mount with:  import('./phase2.js').then(m => m.mountPhase2())
 *
 * V5 IS AUTHORED; THIS GENERATOR DEALS FROM SHIFT 2. The two are required to agree on the
 * door-drop PAIRS - the same shop, the same venue, the same driven carry and the same clock -
 * and not on the order. A fresh profile re-dealt from the spawn takes Guru Kripa before Copper
 * Chimney at fare 3, because the arc scores hop + carry minus the freshness discount rather
 * than nearest-door-first. That is not a defect: the player never sees a generated shift 1.
 *
 * THE RECENT WINDOW IS THE LEVER, NOT THE PASS ORDER. There are eight venue boards and five
 * fares a shift, so a two-shift window excludes all eight venues and can never be satisfied:
 * every fare falls through to a repeat whatever the pass order is. A one-shift window leaves
 * exactly three venues free, which is all the variety this pool can give. Measured over six
 * shifts from the v5 spawn: two shifts 22/30 venue repeats, one shift 14/29. Re-tuning the pass
 * order instead moves nothing - with every venue named, the two orders are identical.
 */





/* ---------- the shift generator ---------- */
const __loop = (() => {
/* shift-loop.js - WHAT HAPPENS AFTER FARE FIVE.
 *
 * The chain is five fares and then the card. This is the thing that deals the next five.
 *
 * THE RULE THAT MAKES IT WORK, and it is the one property v5 has that a hand-written order
 * cannot keep: FARE 1 IS THE NEAREST UNSERVED DOOR TO WHERE THE PLAYER IS STANDING. The
 * opening is the first thirty seconds of the game and it has to be short every time, not
 * just the first time. v5 opens 16.8 m from the spawn; this keeps that true on every shift,
 * wherever the last one ended, with no authored order at all.
 *
 * THEN THE ARC, the same rule the chain was built on: each next pickup is the nearest
 * unserved door to the previous drop, and venues are dealt without repeats inside a shift.
 *
 * FRESH FIRST, THEN THE LEAST-RECENTLY-SERVED. The album is the long progression, so a door
 * the player has never served is always preferred. When the fresh doors run out for a venue
 * - and they do, see THE CONTENT BUDGET below - the shift fills with the shops served
 * longest ago rather than refusing to deal.
 *
 * THE BAND WIDENS TWICE AND THEN STOPS. Shifts 1 and 2 deal inside 60-300 m; from shift 3
 * the band is 60-450 m. It does not widen again: the next step needs a 688 m carry and a
 * twelve-minute shift, which is a different game. Carries and transits below are DRIVEN
 * metres, measured with a BFS over the tile's collision grid on 12ap3, the same matrix
 * chain-five-v5.json came from. They are not straight lines and must not be recomputed as
 * such: the 3.85 m/s the clock formula uses is a driven pace.
 *
 * THE CONTENT BUDGET, measured against the served CARRY matrix, so nobody expects more than
 * there is. TWO LINES HERE WERE STALE AND ARE CORRECTED AT 67: this block used to say Sixteen
 * 33 could never be a fare, which stopped being true when the venue list went from eight to
 * seventeen - it has two in-band venues in the late band (Bar Stock Exchange 351.2, Vietnom
 * 293.9). What is actually dealable, counted from CARRY and the band rather than asserted:
 *   after shift 1 (the five authored fares) the album is 5 of 17
 *   shift 2 can take 3 fresh shops, shift 3 takes 2, then 1 a shift
 *   DEALABLE ORIGINS: 13 of the 16 doors at an early ceiling of 300, 15 at a late ceiling of
 *   450, and 16 at the early ceiling of 340 this build deals - Pomodoro (337.9) and Tamari
 *   (332.9) come in, and Sixteen 33 is in at both late-band venues above.
 *   ELCO IS THE ONE NO FARE REACHES IN EITHER DIRECTION: its nearest venue is Tavaa at 464.6 m,
 *   past the late ceiling too, so it stays a free-roam card - the owner's call and a feature.
 *   Maaji's Foods (BDR-075) is the seventeenth door and has no CARRY row at all, so it can be
 *   neither dealt from nor to until the food map gives it one.
 */

const DOORS = [{"id":"BDR-004","name":"ELCO","street":"Hill Road","stand":[-142.97,679.83],"dish":"pani puri","fare":6},{"id":"BDR-042","name":"Merwans Cake Shop","street":"Gurunanak Marg","stand":[383.07,416.1],"dish":"mawa cake","fare":9},{"id":"BDR-067","name":"Guru Kripa Pani Puri","street":"Linking Road","stand":[200.41,126.05],"dish":"pani puri","fare":6},{"id":"BDR-068","name":"Copper Chimney","street":"Linking Road","stand":[199.14,120.29],"dish":"butter chicken","fare":13},{"id":"BDR-094","name":"Persian Darbar","street":"Linking Road","stand":[231.4,207.21],"dish":"mutton raan biryani","fare":11},{"id":"BDR-103","name":"Tavaa Restaurant","street":"24th Road","stand":[-219.35,263.81],"dish":"mutton biryani","fare":11},{"id":"BDR-108","name":"Bora Bora","street":"RK Patkar Marg","stand":[-19.01,-17.99],"dish":"African Grilled Chicken","fare":10},{"id":"BDR-109","name":"GOH JIA TING","street":"RK Patkar Marg","stand":[-22.65,-17.27],"dish":"chilli crab","fare":10},{"id":"BDR-198","name":"The Bar Stock Exchange","street":"33rd Road","stand":[-44.52,-382.6],"dish":"Truffle Fries","fare":10},{"id":"BDR-235","name":"Vietnom Mumbai","street":"23rd Road (St. Theresa's Road)","stand":[-130.9,-431.03],"dish":"Pho With Chicken","fare":12},{"id":"BDR-239","name":"Pomodoro","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-366.65,-266.64],"dish":"Handmade Pasta","fare":13},{"id":"BDR-242","name":"Tamari","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-366.32,-272.07],"dish":"Sushi Tacos","fare":12},{"id":"BDR-258","name":"Bombay Brioche","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-365.15,-337.21],"dish":"brioche","fare":10},{"id":"BDR-260","name":"Chocolateria San Churro","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-365.11,-342.81],"dish":"Churros Medio","fare":8},{"id":"BDR-261","name":"Kunafa World","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-365.11,-346.01],"dish":"Classic Cream Kunafa","fare":10},{"id":"BDR-267","name":"Sixteen 33","street":"Padmashree Mohammed Rafi Marg (16th Road)","stand":[-376.1,-361.35],"dish":"1633 Chilli Chicken","fare":10},{"id":"BDR-063","name":"Kuuraku","street":"Swami Vivekanand Road","stand":[271.83,129.15],"dish":"yakitori","fare":10},{"id":"BDR-064","name":"Seasee","street":"Swami Vivekanand Road","stand":[271.98,124.12],"dish":"ramen","fare":10},{"id":"BDR-079","name":"Hakkasan","street":"Waterfield Road","stand":[-12.49,150.53],"dish":"dim sum","fare":10},{"id":"BDR-119","name":"Bombay Coffee House","street":"Waterfield Road","stand":[20,-150.4],"dish":"filter coffee","fare":10},{"id":"BDR-127","name":"Eat Around the Corner","street":"24th Road","stand":[-179.87,-40.62],"dish":"roast chicken","fare":10},{"id":"BDR-055","name":"Dessertaria","street":"Linking Road","stand":[235.83,218.9],"dish":"mastani","fare":10}];

/* TWENTY-TWO DOORS EXIST IN THE WORLD; TWENTY-ONE ARE HERE. The twenty-second is BDR-075
   Maaji's Foods on General Arun Kumar Vaidya Marg, stand [-270.03, 991.57]. Its nearest venue
   is Hakkasan at 879.6 m straight line, so no driven carry can ever fall inside a 450 m band
   and it can never be a fare in this game. It is left out rather than carried as a door that
   can never serve. The album reads 21 armed doors; ELCO (BDR-004) is in this list and out of
   band at 464.6 m, and Maaji's is the one door that is not in this list at all.
   THE FIVE DOORS ADDED IN 143 - Kuuraku, Seasee, Hakkasan, Bombay Coffee House, Eat Around the
   Corner - WERE MISSING HERE IN 142. They were armed in collect/doors-linking.js and had cards,
   so the album counted them, and this table is what FARE_BOARD_IDS and DEALABLE_DOORS are
   counted from, so no fare could reach them and POORA BANDRA could not be completed. Adding a
   door is now three files and publish.sh refuses a build where an armed door is not on the
   board. Their carry rows are not typed: every distance in them was measured with the game's
   own router over the world's own solid() at ROUTE_R 0.8 and a 3 m cell, which reproduces 232
   of the 262 rows that were already here at a median ratio of 1.005. */

/* THE VENUE TABLE IS DERIVED FROM THE DOOR TABLE AND MUST NEVER BE EDITED ON ITS OWN. It is a
   second copy of the same stands, and it had drifted: Tavaa and Persian Darbar carried coordinates
   that FAIL the standability test while the door table one entry away carried points 3.19 m and
   4.13 m apart that pass, and Bora Bora was 1.00 m out. Two places for one truth, and the copy the
   player meets is the stale one - the same fault as the two clocks, the two denominators and the
   typed sixteen. BDR-103, BDR-094 and BDR-108 now read the door table's own points.
   Three more stands sat on a mask edge rather than on a hole in the world - Kuuraku, Masa Bakery
   and Doner Shack - and each moved half a metre onto pavement, measured over a 0.5 m grid with
   hundreds of passing points around each, so none of them is a knife edge. */
const VENUES = [{"id":"BDR-055","name":"Dessertaria","stand":[235.83,218.9],"named":true,"street":"Linking Road"},{"id":"BDR-063","name":"Kuuraku","stand":[271.83,129.15],"named":true,"street":"Swami Vivekanand Road"},{"id":"BDR-064","name":"Seasee","stand":[271.98,124.12],"named":true,"street":"Swami Vivekanand Road"},{"id":"BDR-079","name":"Hakkasan","stand":[-12.49,150.53],"named":true,"street":"Waterfield Road"},{"id":"BDR-113","name":"Masa Bakery Bandra","stand":[253.49,-201.59],"named":true,"street":"36th Road"},{"id":"BDR-119","name":"Bombay Coffee House","stand":[20.0,-150.4],"named":true,"street":"Waterfield Road"},{"id":"BDR-125","name":"Doner Shack","stand":[23.7,-169.2],"named":true,"street":"Waterfield Road"},{"id":"BDR-127","name":"Eat Around the Corner","stand":[-179.87,-40.62],"named":true,"street":"24th Road"},{"id":"BDR-004","name":"ELCO","stand":[-142.97,679.83],"named":true,"street":"Hill Road"},{"id":"BDR-067","name":"Guru Kripa Pani Puri","stand":[200.41,126.05],"named":true,"street":"Linking Road"},{"id":"BDR-068","name":"Copper Chimney","stand":[199.14,120.29],"named":true,"street":"Linking Road"},{"id":"BDR-094","name":"Persian Darbar","stand":[231.4,207.21],"named":true,"street":"Linking Road"},{"id":"BDR-103","name":"Tavaa Restaurant","stand":[-219.35,263.81],"named":true,"street":"24th Road"},{"id":"BDR-108","name":"Bora Bora","stand":[-19.01,-17.99],"named":true,"street":"RK Patkar Marg"},{"id":"BDR-109","name":"GOH JIA TING","stand":[-22.65,-17.27],"named":true,"street":"RK Patkar Marg"},{"id":"BDR-198","name":"The Bar Stock Exchange","stand":[-44.52,-382.6],"named":true,"street":"33rd Road"},{"id":"BDR-235","name":"Vietnom Mumbai","stand":[-130.9,-431.03],"named":true,"street":"23rd Road"},{"id":"BDR-042","name":"Merwans Cake Shop","stand":[383.07,416.1],"named":true,"street":"Gurunanak Marg"},{"id":"BDR-239","name":"Pomodoro","stand":[-366.65,-266.64],"named":true,"street":"Padmashree Mohammed Rafi Marg (16th Road)"},{"id":"BDR-242","name":"Tamari","stand":[-366.32,-272.07],"named":true,"street":"Padmashree Mohammed Rafi Marg (16th Road)"},{"id":"BDR-258","name":"Bombay Brioche","stand":[-365.15,-337.21],"named":true,"street":"Padmashree Mohammed Rafi Marg (16th Road)"},{"id":"BDR-260","name":"Chocolateria San Churro","stand":[-365.11,-342.81],"named":true,"street":"Padmashree Mohammed Rafi Marg (16th Road)"},{"id":"BDR-261","name":"Kunafa World","stand":[-365.11,-346.01],"named":true,"street":"Padmashree Mohammed Rafi Marg (16th Road)"},{"id":"BDR-267","name":"Sixteen 33","stand":[-376.1,-361.35],"named":true,"street":"Padmashree Mohammed Rafi Marg (16th Road)"}];

/* driven metres, door -> venue */
const CARRY = {"BDR-004":{"BDR-055":660.2,"BDR-063":765.7,"BDR-064":770.8,"BDR-079":590.2,"BDR-113":1078.8,"BDR-119":902.2,"BDR-125":925.9,"BDR-127":786.6,"BDR-067":714.1,"BDR-068":714.7,"BDR-094":662.5,"BDR-103":464.6,"BDR-108":768.4,"BDR-109":776.8,"BDR-198":1143.3,"BDR-235":1184.3,"BDR-042":651.8,"BDR-239":1074.5,"BDR-242":1076,"BDR-258":1131.9,"BDR-260":1133.5,"BDR-261":1135.4,"BDR-267":1145.7},"BDR-042":{"BDR-055":258.2,"BDR-063":332.6,"BDR-064":337.6,"BDR-079":522.9,"BDR-113":693.8,"BDR-119":728,"BDR-125":742.7,"BDR-127":800.6,"BDR-004":639.5,"BDR-067":365.3,"BDR-068":371.6,"BDR-094":271.4,"BDR-103":671.3,"BDR-108":650.1,"BDR-109":653.9,"BDR-198":981.4,"BDR-235":1075.4,"BDR-239":1142.9,"BDR-242":1144.9,"BDR-258":1174.5,"BDR-260":1188.7,"BDR-261":1192.5,"BDR-267":1215.6},"BDR-067":{"BDR-055":107.4,"BDR-063":88.2,"BDR-064":90.1,"BDR-079":244,"BDR-113":386.4,"BDR-119":362.7,"BDR-125":376.8,"BDR-127":460.6,"BDR-004":719.9,"BDR-068":5.9,"BDR-094":93.7,"BDR-103":502.1,"BDR-108":305.3,"BDR-109":313,"BDR-198":616,"BDR-235":708.5,"BDR-042":367.2,"BDR-239":790.9,"BDR-242":793.2,"BDR-258":823.3,"BDR-260":837.7,"BDR-261":829.1,"BDR-267":863.7},"BDR-068":{"BDR-055":113.5,"BDR-063":88.6,"BDR-064":90.6,"BDR-079":240.6,"BDR-113":380,"BDR-119":356.2,"BDR-125":370.8,"BDR-127":457.1,"BDR-004":721.3,"BDR-067":5.9,"BDR-094":99.7,"BDR-103":507.2,"BDR-108":298.9,"BDR-109":306.6,"BDR-198":609.9,"BDR-235":702.7,"BDR-042":372.5,"BDR-239":784.5,"BDR-242":787,"BDR-258":817.6,"BDR-260":832,"BDR-261":823.5,"BDR-267":857.5},"BDR-094":{"BDR-055":13.8,"BDR-063":122.1,"BDR-064":127,"BDR-079":271.2,"BDR-113":480.3,"BDR-119":456.7,"BDR-125":470.7,"BDR-127":539.7,"BDR-004":674.2,"BDR-067":93.7,"BDR-068":99.7,"BDR-103":510.7,"BDR-108":390.5,"BDR-109":394,"BDR-198":709.7,"BDR-235":802.7,"BDR-042":277.7,"BDR-239":884.9,"BDR-242":886.9,"BDR-258":916,"BDR-260":929.8,"BDR-261":923,"BDR-267":957.6},"BDR-103":{"BDR-055":520.1,"BDR-063":563.7,"BDR-064":568.6,"BDR-079":277.7,"BDR-113":776.8,"BDR-119":540,"BDR-125":564.4,"BDR-127":325.2,"BDR-004":466,"BDR-067":494.5,"BDR-068":500.6,"BDR-094":484.4,"BDR-108":415.7,"BDR-109":408.7,"BDR-198":726,"BDR-235":732.4,"BDR-042":679.4,"BDR-239":612.2,"BDR-242":620.4,"BDR-258":675.8,"BDR-260":681.4,"BDR-261":684.6,"BDR-267":692.6},"BDR-108":{"BDR-055":410.2,"BDR-063":375.6,"BDR-064":370.7,"BDR-079":180.8,"BDR-113":380.3,"BDR-119":149,"BDR-125":168.3,"BDR-127":169.7,"BDR-004":770.3,"BDR-067":305.9,"BDR-068":300,"BDR-094":384.6,"BDR-103":407.1,"BDR-109":3.7,"BDR-198":401.3,"BDR-235":470.9,"BDR-042":652.6,"BDR-239":491.5,"BDR-242":496.4,"BDR-258":524.8,"BDR-260":539.3,"BDR-261":534.1,"BDR-267":564.2},"BDR-109":{"BDR-055":416.3,"BDR-063":381.3,"BDR-064":376.3,"BDR-079":184.8,"BDR-113":380.4,"BDR-119":152.6,"BDR-125":170.7,"BDR-127":167.3,"BDR-004":776.8,"BDR-067":309.9,"BDR-068":303.6,"BDR-094":388.3,"BDR-103":405.2,"BDR-108":3.7,"BDR-198":403.1,"BDR-235":470.2,"BDR-042":656.4,"BDR-239":487.9,"BDR-242":492.7,"BDR-258":521.9,"BDR-260":535.7,"BDR-261":531.8,"BDR-267":560.6},"BDR-198":{"BDR-055":725.3,"BDR-063":674.1,"BDR-064":669,"BDR-079":569.5,"BDR-113":395.7,"BDR-119":265.7,"BDR-125":241.6,"BDR-127":400.8,"BDR-004":1159.1,"BDR-067":616.4,"BDR-068":613,"BDR-094":710.7,"BDR-103":726,"BDR-108":402,"BDR-109":393.1,"BDR-235":116.1,"BDR-042":981.7,"BDR-239":394.5,"BDR-242":389.1,"BDR-258":347.6,"BDR-260":345.6,"BDR-261":341.2,"BDR-267":347.1},"BDR-235":{"BDR-055":801.4,"BDR-063":751.9,"BDR-064":747,"BDR-079":641.5,"BDR-113":511.2,"BDR-119":342.8,"BDR-125":330.2,"BDR-127":411.2,"BDR-004":1199.7,"BDR-067":696.8,"BDR-068":690.9,"BDR-094":788.1,"BDR-103":736.5,"BDR-108":473.8,"BDR-109":470.8,"BDR-198":124.9,"BDR-042":1076.4,"BDR-239":330.4,"BDR-242":324.9,"BDR-258":284.5,"BDR-260":282.3,"BDR-261":279.1,"BDR-267":283.7},"BDR-239":{"BDR-055":898.8,"BDR-063":857.5,"BDR-064":862.2,"BDR-079":653.6,"BDR-113":666.8,"BDR-119":472.9,"BDR-125":465.5,"BDR-127":372.2,"BDR-004":1063.8,"BDR-067":803,"BDR-068":791,"BDR-094":883.4,"BDR-103":611.9,"BDR-108":496.3,"BDR-109":465,"BDR-198":388.9,"BDR-235":327,"BDR-042":1155.1,"BDR-242":19.2,"BDR-258":73.6,"BDR-260":79.1,"BDR-261":82.6,"BDR-267":98.6},"BDR-242":{"BDR-055":904.2,"BDR-063":862.3,"BDR-064":865,"BDR-079":657.3,"BDR-113":672.1,"BDR-119":478.4,"BDR-125":475.6,"BDR-127":377.7,"BDR-004":1066.9,"BDR-067":808,"BDR-068":796.5,"BDR-094":889,"BDR-103":617.4,"BDR-108":504.8,"BDR-109":471.1,"BDR-198":383.7,"BDR-235":317.8,"BDR-042":1159.5,"BDR-239":12.4,"BDR-258":68.5,"BDR-260":73.9,"BDR-261":77.5,"BDR-267":93.4},"BDR-258":{"BDR-055":938.6,"BDR-063":900.4,"BDR-064":895.2,"BDR-079":695.3,"BDR-113":683.8,"BDR-119":470.9,"BDR-125":461.2,"BDR-127":419.6,"BDR-004":1132.7,"BDR-067":843.5,"BDR-068":823.7,"BDR-094":920,"BDR-103":683.5,"BDR-108":533.3,"BDR-109":526.9,"BDR-198":356.3,"BDR-235":282.8,"BDR-042":1192.1,"BDR-239":74.9,"BDR-242":69.4,"BDR-260":5.6,"BDR-261":8.8,"BDR-267":28.4},"BDR-260":{"BDR-055":943.9,"BDR-063":905.7,"BDR-064":900.5,"BDR-079":702.7,"BDR-113":690.6,"BDR-119":474.9,"BDR-125":467.1,"BDR-127":425.2,"BDR-004":1143.1,"BDR-067":848.4,"BDR-068":829,"BDR-094":925,"BDR-103":688.7,"BDR-108":538.3,"BDR-109":532,"BDR-198":351.9,"BDR-235":279.4,"BDR-042":1198.8,"BDR-239":80.5,"BDR-242":75,"BDR-258":5.6,"BDR-261":3.2,"BDR-267":22.8},"BDR-261":{"BDR-055":948.5,"BDR-063":909.3,"BDR-064":904.4,"BDR-079":705.5,"BDR-113":693.8,"BDR-119":478.1,"BDR-125":470.3,"BDR-127":428.4,"BDR-004":1142.4,"BDR-067":848.7,"BDR-068":832.2,"BDR-094":930.5,"BDR-103":693.4,"BDR-108":543.8,"BDR-109":537.2,"BDR-198":344.9,"BDR-235":275.5,"BDR-042":1201.9,"BDR-239":83.8,"BDR-242":78.3,"BDR-258":8.8,"BDR-260":3.2,"BDR-267":19.6},"BDR-267":{"BDR-055":962.1,"BDR-063":921.2,"BDR-064":916.4,"BDR-079":724.7,"BDR-113":710,"BDR-119":497.7,"BDR-125":487.7,"BDR-127":448,"BDR-004":1155.7,"BDR-067":862.8,"BDR-068":850.5,"BDR-094":943,"BDR-103":702.6,"BDR-108":555.4,"BDR-109":555.1,"BDR-198":345.6,"BDR-235":284.2,"BDR-042":1218.5,"BDR-239":98.6,"BDR-242":93.4,"BDR-258":28.4,"BDR-260":22.8,"BDR-261":19.6},"BDR-055":{"BDR-063":134.8,"BDR-064":139.8,"BDR-079":280.8,"BDR-113":493.6,"BDR-119":470.2,"BDR-125":484.5,"BDR-127":549.3,"BDR-004":660.2,"BDR-067":107.4,"BDR-068":113.5,"BDR-094":13.8,"BDR-103":520.4,"BDR-108":399.4,"BDR-109":402.9,"BDR-198":723.3,"BDR-235":816.1,"BDR-042":260.7,"BDR-239":893.7,"BDR-242":895.5,"BDR-258":924.7,"BDR-260":938.6,"BDR-261":936.5,"BDR-267":966.4},"BDR-063":{"BDR-055":129.6,"BDR-064":5,"BDR-079":313.5,"BDR-113":369.3,"BDR-119":427.4,"BDR-125":442.1,"BDR-127":538,"BDR-004":766.2,"BDR-067":80.8,"BDR-068":87.1,"BDR-094":106.4,"BDR-103":561.8,"BDR-108":366.9,"BDR-109":378.2,"BDR-198":674.6,"BDR-235":773.4,"BDR-042":332.6,"BDR-239":852.6,"BDR-242":854.9,"BDR-258":884.9,"BDR-260":899.3,"BDR-261":893.8,"BDR-267":928.3},"BDR-064":{"BDR-055":131.9,"BDR-063":5,"BDR-079":317.6,"BDR-113":364.2,"BDR-119":422.4,"BDR-125":437.2,"BDR-127":533.1,"BDR-004":771.5,"BDR-067":83.1,"BDR-068":90.9,"BDR-094":111.4,"BDR-103":564,"BDR-108":361.9,"BDR-109":373.2,"BDR-198":669.6,"BDR-235":768.4,"BDR-042":337.6,"BDR-239":847.6,"BDR-242":849.9,"BDR-258":879.9,"BDR-260":894.3,"BDR-261":888.8,"BDR-267":923.3},"BDR-079":{"BDR-055":294.9,"BDR-063":332.1,"BDR-064":334.2,"BDR-113":507.2,"BDR-119":313.9,"BDR-125":334.4,"BDR-127":289.2,"BDR-004":589,"BDR-067":244,"BDR-068":280.2,"BDR-094":267,"BDR-103":274.8,"BDR-108":177,"BDR-109":181.9,"BDR-198":567.1,"BDR-235":633,"BDR-042":529,"BDR-239":651.6,"BDR-242":651.1,"BDR-258":683.6,"BDR-260":691.9,"BDR-261":694.7,"BDR-267":724.7},"BDR-119":{"BDR-055":485.6,"BDR-063":432.3,"BDR-064":427.4,"BDR-079":313.9,"BDR-113":258.7,"BDR-125":20.3,"BDR-127":264.1,"BDR-004":903.1,"BDR-067":367.7,"BDR-068":358.4,"BDR-094":470.3,"BDR-103":539.8,"BDR-108":149.2,"BDR-109":150.7,"BDR-198":265,"BDR-235":342.8,"BDR-042":735.1,"BDR-239":462.9,"BDR-242":468.2,"BDR-258":473.4,"BDR-260":477.8,"BDR-261":478.1,"BDR-267":498.9},"BDR-127":{"BDR-055":546.3,"BDR-063":535,"BDR-064":537.8,"BDR-079":296,"BDR-113":515.3,"BDR-119":264.1,"BDR-125":271.5,"BDR-004":786.7,"BDR-067":460.6,"BDR-068":463,"BDR-094":530.9,"BDR-103":325.2,"BDR-108":169.7,"BDR-109":167.3,"BDR-198":400.8,"BDR-235":410.3,"BDR-042":804.6,"BDR-239":381.6,"BDR-242":382.1,"BDR-258":416.7,"BDR-260":425.2,"BDR-261":425.2,"BDR-267":449.8}};

/* driven metres, venue -> door */
const TRANSIT = {"BDR-055":{"BDR-004":660.2,"BDR-042":258.2,"BDR-067":107.4,"BDR-068":113.5,"BDR-094":13.8,"BDR-103":520.1,"BDR-108":410.2,"BDR-109":416.3,"BDR-198":725.3,"BDR-235":801.4,"BDR-239":898.8,"BDR-242":904.2,"BDR-258":938.6,"BDR-260":943.9,"BDR-261":948.5,"BDR-267":962.1,"BDR-063":129.6,"BDR-064":131.9,"BDR-079":294.9,"BDR-119":485.6,"BDR-127":546.3},"BDR-063":{"BDR-004":765.7,"BDR-042":332.6,"BDR-067":88.2,"BDR-068":88.6,"BDR-094":122.1,"BDR-103":563.7,"BDR-108":375.6,"BDR-109":381.3,"BDR-198":674.1,"BDR-235":751.9,"BDR-239":857.5,"BDR-242":862.3,"BDR-258":900.4,"BDR-260":905.7,"BDR-261":909.3,"BDR-267":921.2,"BDR-055":134.8,"BDR-064":5,"BDR-079":332.1,"BDR-119":432.3,"BDR-127":535},"BDR-064":{"BDR-004":770.8,"BDR-042":337.6,"BDR-067":90.1,"BDR-068":90.6,"BDR-094":127,"BDR-103":568.6,"BDR-108":370.7,"BDR-109":376.3,"BDR-198":669,"BDR-235":747,"BDR-239":862.2,"BDR-242":865,"BDR-258":895.2,"BDR-260":900.5,"BDR-261":904.4,"BDR-267":916.4,"BDR-055":139.8,"BDR-063":5,"BDR-079":334.2,"BDR-119":427.4,"BDR-127":537.8},"BDR-079":{"BDR-004":590.2,"BDR-042":522.9,"BDR-067":244,"BDR-068":240.6,"BDR-094":271.2,"BDR-103":277.7,"BDR-108":180.8,"BDR-109":184.8,"BDR-198":569.5,"BDR-235":641.5,"BDR-239":653.6,"BDR-242":657.3,"BDR-258":695.3,"BDR-260":702.7,"BDR-261":705.5,"BDR-267":724.7,"BDR-055":280.8,"BDR-063":313.5,"BDR-064":317.6,"BDR-119":313.9,"BDR-127":296},"BDR-113":{"BDR-004":1078.8,"BDR-042":693.8,"BDR-067":386.4,"BDR-068":380,"BDR-094":480.3,"BDR-103":776.8,"BDR-108":380.3,"BDR-109":380.4,"BDR-198":395.7,"BDR-235":511.2,"BDR-239":666.8,"BDR-242":672.1,"BDR-258":683.8,"BDR-260":690.6,"BDR-261":693.8,"BDR-267":710,"BDR-055":493.6,"BDR-063":369.3,"BDR-064":364.2,"BDR-079":507.2,"BDR-119":258.7,"BDR-127":515.3},"BDR-119":{"BDR-004":902.2,"BDR-042":728,"BDR-067":362.7,"BDR-068":356.2,"BDR-094":456.7,"BDR-103":540,"BDR-108":149,"BDR-109":152.6,"BDR-198":265.7,"BDR-235":342.8,"BDR-239":472.9,"BDR-242":478.4,"BDR-258":470.9,"BDR-260":474.9,"BDR-261":478.1,"BDR-267":497.7,"BDR-055":470.2,"BDR-063":427.4,"BDR-064":422.4,"BDR-079":313.9,"BDR-127":264.1},"BDR-125":{"BDR-004":925.9,"BDR-042":742.7,"BDR-067":376.8,"BDR-068":370.8,"BDR-094":470.7,"BDR-103":564.4,"BDR-108":168.3,"BDR-109":170.7,"BDR-198":241.6,"BDR-235":330.2,"BDR-239":465.5,"BDR-242":475.6,"BDR-258":461.2,"BDR-260":467.1,"BDR-261":470.3,"BDR-267":487.7,"BDR-055":484.5,"BDR-063":442.1,"BDR-064":437.2,"BDR-079":334.4,"BDR-119":20.3,"BDR-127":271.5},"BDR-127":{"BDR-004":786.6,"BDR-042":800.6,"BDR-067":460.6,"BDR-068":457.1,"BDR-094":539.7,"BDR-103":325.2,"BDR-108":169.7,"BDR-109":167.3,"BDR-198":400.8,"BDR-235":411.2,"BDR-239":372.2,"BDR-242":377.7,"BDR-258":419.6,"BDR-260":425.2,"BDR-261":428.4,"BDR-267":448,"BDR-055":549.3,"BDR-063":538,"BDR-064":533.1,"BDR-079":289.2,"BDR-119":264.1},"BDR-004":{"BDR-042":639.5,"BDR-067":719.9,"BDR-068":721.3,"BDR-094":674.2,"BDR-103":466,"BDR-108":770.3,"BDR-109":776.8,"BDR-198":1159.1,"BDR-235":1199.7,"BDR-239":1063.8,"BDR-242":1066.9,"BDR-258":1132.7,"BDR-260":1143.1,"BDR-261":1142.4,"BDR-267":1155.7,"BDR-055":660.2,"BDR-063":766.2,"BDR-064":771.5,"BDR-079":589,"BDR-119":903.1,"BDR-127":786.7},"BDR-067":{"BDR-004":714.1,"BDR-042":365.3,"BDR-068":5.9,"BDR-094":93.7,"BDR-103":494.5,"BDR-108":305.9,"BDR-109":309.9,"BDR-198":616.4,"BDR-235":696.8,"BDR-239":803,"BDR-242":808,"BDR-258":843.5,"BDR-260":848.4,"BDR-261":848.7,"BDR-267":862.8,"BDR-055":107.4,"BDR-063":80.8,"BDR-064":83.1,"BDR-079":244,"BDR-119":367.7,"BDR-127":460.6},"BDR-068":{"BDR-004":714.7,"BDR-042":371.6,"BDR-067":5.9,"BDR-094":99.7,"BDR-103":500.6,"BDR-108":300,"BDR-109":303.6,"BDR-198":613,"BDR-235":690.9,"BDR-239":791,"BDR-242":796.5,"BDR-258":823.7,"BDR-260":829,"BDR-261":832.2,"BDR-267":850.5,"BDR-055":113.5,"BDR-063":87.1,"BDR-064":90.9,"BDR-079":280.2,"BDR-119":358.4,"BDR-127":463},"BDR-094":{"BDR-004":662.5,"BDR-042":271.4,"BDR-067":93.7,"BDR-068":99.7,"BDR-103":484.4,"BDR-108":384.6,"BDR-109":388.3,"BDR-198":710.7,"BDR-235":788.1,"BDR-239":883.4,"BDR-242":889,"BDR-258":920,"BDR-260":925,"BDR-261":930.5,"BDR-267":943,"BDR-055":13.8,"BDR-063":106.4,"BDR-064":111.4,"BDR-079":267,"BDR-119":470.3,"BDR-127":530.9},"BDR-103":{"BDR-004":464.6,"BDR-042":671.3,"BDR-067":502.1,"BDR-068":507.2,"BDR-094":510.7,"BDR-108":407.1,"BDR-109":405.2,"BDR-198":726,"BDR-235":736.5,"BDR-239":611.9,"BDR-242":617.4,"BDR-258":683.5,"BDR-260":688.7,"BDR-261":693.4,"BDR-267":702.6,"BDR-055":520.4,"BDR-063":561.8,"BDR-064":564,"BDR-079":274.8,"BDR-119":539.8,"BDR-127":325.2},"BDR-108":{"BDR-004":768.4,"BDR-042":650.1,"BDR-067":305.3,"BDR-068":298.9,"BDR-094":390.5,"BDR-103":415.7,"BDR-109":3.7,"BDR-198":402,"BDR-235":473.8,"BDR-239":496.3,"BDR-242":504.8,"BDR-258":533.3,"BDR-260":538.3,"BDR-261":543.8,"BDR-267":555.4,"BDR-055":399.4,"BDR-063":366.9,"BDR-064":361.9,"BDR-079":177,"BDR-119":149.2,"BDR-127":169.7},"BDR-109":{"BDR-004":776.8,"BDR-042":653.9,"BDR-067":313,"BDR-068":306.6,"BDR-094":394,"BDR-103":408.7,"BDR-108":3.7,"BDR-198":393.1,"BDR-235":470.8,"BDR-239":465,"BDR-242":471.1,"BDR-258":526.9,"BDR-260":532,"BDR-261":537.2,"BDR-267":555.1,"BDR-055":402.9,"BDR-063":378.2,"BDR-064":373.2,"BDR-079":181.9,"BDR-119":150.7,"BDR-127":167.3},"BDR-198":{"BDR-004":1143.3,"BDR-042":981.4,"BDR-067":616,"BDR-068":609.9,"BDR-094":709.7,"BDR-103":726,"BDR-108":401.3,"BDR-109":403.1,"BDR-235":124.9,"BDR-239":388.9,"BDR-242":383.7,"BDR-258":356.3,"BDR-260":351.9,"BDR-261":344.9,"BDR-267":345.6,"BDR-055":723.3,"BDR-063":674.6,"BDR-064":669.6,"BDR-079":567.1,"BDR-119":265,"BDR-127":400.8},"BDR-235":{"BDR-004":1184.3,"BDR-042":1075.4,"BDR-067":708.5,"BDR-068":702.7,"BDR-094":802.7,"BDR-103":732.4,"BDR-108":470.9,"BDR-109":470.2,"BDR-198":116.1,"BDR-239":327,"BDR-242":317.8,"BDR-258":282.8,"BDR-260":279.4,"BDR-261":275.5,"BDR-267":284.2,"BDR-055":816.1,"BDR-063":773.4,"BDR-064":768.4,"BDR-079":633,"BDR-119":342.8,"BDR-127":410.3},"BDR-042":{"BDR-004":651.8,"BDR-067":367.2,"BDR-068":372.5,"BDR-094":277.7,"BDR-103":679.4,"BDR-108":652.6,"BDR-109":656.4,"BDR-198":981.7,"BDR-235":1076.4,"BDR-239":1155.1,"BDR-242":1159.5,"BDR-258":1192.1,"BDR-260":1198.8,"BDR-261":1201.9,"BDR-267":1218.5,"BDR-055":260.7,"BDR-063":332.6,"BDR-064":337.6,"BDR-079":529,"BDR-119":735.1,"BDR-127":804.6},"BDR-239":{"BDR-004":1074.5,"BDR-042":1142.9,"BDR-067":790.9,"BDR-068":784.5,"BDR-094":884.9,"BDR-103":612.2,"BDR-108":491.5,"BDR-109":487.9,"BDR-198":394.5,"BDR-235":330.4,"BDR-242":12.4,"BDR-258":74.9,"BDR-260":80.5,"BDR-261":83.8,"BDR-267":98.6,"BDR-055":893.7,"BDR-063":852.6,"BDR-064":847.6,"BDR-079":651.6,"BDR-119":462.9,"BDR-127":381.6},"BDR-242":{"BDR-004":1076,"BDR-042":1144.9,"BDR-067":793.2,"BDR-068":787,"BDR-094":886.9,"BDR-103":620.4,"BDR-108":496.4,"BDR-109":492.7,"BDR-198":389.1,"BDR-235":324.9,"BDR-239":19.2,"BDR-258":69.4,"BDR-260":75,"BDR-261":78.3,"BDR-267":93.4,"BDR-055":895.5,"BDR-063":854.9,"BDR-064":849.9,"BDR-079":651.1,"BDR-119":468.2,"BDR-127":382.1},"BDR-258":{"BDR-004":1131.9,"BDR-042":1174.5,"BDR-067":823.3,"BDR-068":817.6,"BDR-094":916,"BDR-103":675.8,"BDR-108":524.8,"BDR-109":521.9,"BDR-198":347.6,"BDR-235":284.5,"BDR-239":73.6,"BDR-242":68.5,"BDR-260":5.6,"BDR-261":8.8,"BDR-267":28.4,"BDR-055":924.7,"BDR-063":884.9,"BDR-064":879.9,"BDR-079":683.6,"BDR-119":473.4,"BDR-127":416.7},"BDR-260":{"BDR-004":1133.5,"BDR-042":1188.7,"BDR-067":837.7,"BDR-068":832,"BDR-094":929.8,"BDR-103":681.4,"BDR-108":539.3,"BDR-109":535.7,"BDR-198":345.6,"BDR-235":282.3,"BDR-239":79.1,"BDR-242":73.9,"BDR-258":5.6,"BDR-261":3.2,"BDR-267":22.8,"BDR-055":938.6,"BDR-063":899.3,"BDR-064":894.3,"BDR-079":691.9,"BDR-119":477.8,"BDR-127":425.2},"BDR-261":{"BDR-004":1135.4,"BDR-042":1192.5,"BDR-067":829.1,"BDR-068":823.5,"BDR-094":923,"BDR-103":684.6,"BDR-108":534.1,"BDR-109":531.8,"BDR-198":341.2,"BDR-235":279.1,"BDR-239":82.6,"BDR-242":77.5,"BDR-258":8.8,"BDR-260":3.2,"BDR-267":19.6,"BDR-055":936.5,"BDR-063":893.8,"BDR-064":888.8,"BDR-079":694.7,"BDR-119":478.1,"BDR-127":425.2},"BDR-267":{"BDR-004":1145.7,"BDR-042":1215.6,"BDR-067":863.7,"BDR-068":857.5,"BDR-094":957.6,"BDR-103":692.6,"BDR-108":564.2,"BDR-109":560.6,"BDR-198":347.1,"BDR-235":283.7,"BDR-239":98.6,"BDR-242":93.4,"BDR-258":28.4,"BDR-260":22.8,"BDR-261":19.6,"BDR-055":966.4,"BDR-063":928.3,"BDR-064":923.3,"BDR-079":724.7,"BDR-119":498.9,"BDR-127":449.8}};

/* driven metres, spawn -> door, for the very first shift only */
const SPAWN_TO_DOOR = {"BDR-004":760.6,"BDR-042":639.7,"BDR-067":290.8,"BDR-068":285.3,"BDR-094":374.2,"BDR-103":413.8,"BDR-108":15.6,"BDR-109":19.2,"BDR-198":395.6,"BDR-235":477,"BDR-239":507.2,"BDR-242":509,"BDR-258":538.2,"BDR-260":552.1,"BDR-261":543,"BDR-267":580,"BDR-055":393.2,"BDR-063":359.3,"BDR-064":354.4,"BDR-079":171.6,"BDR-119":143.2,"BDR-127":185.7};

/* WHICH HALF OF THE BAND IS FIDELITY AND WHICH WAS A GUESS, because the next person will want
 * to change one of them and only one of them is a rule. THE CEILING IS FIDELITY: 450 is the
 * last step before the next one needs a 688 m carry and a twelve-minute shift, which the
 * design called a different game. THE FLOOR WAS A GUESS: nothing in the source says why 60
 * rather than 40, and it is inert - sweeping it from 60 down to 20 over the served CARRY
 * matrix changes no door's dealability at all (34 in-band pairs at every floor down to 20, 39
 * at zero), because a dead door is killed by the CEILING and never by the floor.
 * THE EARLY CEILING MOVED 300 -> 340 ON THE OWNER'S DECISION: Pomodoro's nearest venue is
 * 337.9 m and Tamari's is 332.9 m, both inside 340 and both outside 300, so the two shops
 * become dealable in shifts 1 and 2. ELCO stays a free-roam card - its nearest venue is
 * Tavaa at 464.6 m, past even the late ceiling. */
/* clock_s, computed by clockFor() below and carried on every fare, IS NOT DISPLAYED. The plate
   and the bill both print the job's own limit, derived by job.applyPatience() from the real
   carry; clock_s never reaches the glass. It is left in place because removing it risks a
   regression for no visible gain - but do not read it as the number a player gets. */
/* THE EARLY CEILING IS 378, AND IT IS DERIVED FROM TWO LEGS IN THIS MATRIX, NOT FROM A ROUND NUMBER.
   Measured on the shipped CARRY: at a 340 ceiling the six 16th Road cards reach 5, 5, 3, 3, 3, 3
   venues; at 378 they reach 6, 6, 4, 4, 4, 4. So the edge buys every one of the six exactly one
   more venue, and 377.4 is not enough because BDR-242's sixth venue is the 377.7 leg.
   THE EDGE SITS BETWEEN 377.7 AND 378.2 - 0.3 m below one real value and 0.2 m above the next, which
   is TIGHTER than the six tenths an earlier version of this comment claimed to be avoiding. Any
   ceiling in (377.7, 378.2] does the same job; 378 is the round value just above the leg that must
   be admitted. THIS IS WHY check-matrix.mjs ASSERTS IT: if a re-bake moves either leg onto the edge,
   the gate fails and says the ceiling needs re-deriving, rather than letting a stale 378 ship.
   (The 377.4 and 337.9 in the old comment were true of build 147's matrix and went stale when the
   VENUES regeneration moved the leg to 377.7. That is the drift the assertion exists for.) */
const BAND = { early: [60, 378], late: [60, 450], widensAtShift: 3 };
/* A VENUE IS NOT DEALT IF ITS CHEAPEST PAIR IS STILL FAR. Measured on this matrix, cheapest
 * carry to each venue from any door: ELCO 466.0 m, Tavaa 274.8, Merwans 260.7, Masa Bakery
 * 258.7; every other venue is 180.8 m or better. THE THRESHOLD EXCLUDES ELCO AT 466.0 m AS A
 * DESTINATION; the worst opening it ADMITS is Merwans at 246.1 m (then Masa 239.0, Tavaa 235.8),
 * measured straight from the venue's stand to the nearest door that can serve it. Two mechanisms,
 * one word each: the THRESHOLD keeps ELCO out as a destination, the BAND keeps it out as a door,
 * because 466.0 m is past the late ceiling too. The sentence here used to say the threshold kept
 * the worst dealt opening under 200 m, which was false for three venues - it was written beside
 * numbers that were themselves wrong. These are
 * the numbers on disk - if the matrix is re-baked, re-measure them rather than trusting this
 * comment, which said 406.8 m for Masa and 178.6 m for the rest until 25 Dec 2026. */
const VENUE_CHEAPEST_MAX = 350;
const SHIFT_LEN = 5;
/* NO FLOOR. The clock the job enforces has no minimum, and a floor here was a second limit
   nothing enforced - on a short fare it could exceed the real clock, which is the same defect as
   a ceiling below it. pace and overhead stay because they are what clockFor prices with. */
const CLOCK = { pace: 3.85, overhead: 25 };

const bandFor = (shiftIndex) => (shiftIndex >= BAND.widensAtShift ? BAND.late : BAND.early);

/* THE DAY ORDERS THE DOORS, AND THE ORDER IS A PERMUTATION, NOT A JITTER. Adding a random
   amount to the cost was tried first and it does not work: the cost function absorbs it, so
   day 361 and day 364 dealt the identical five in the identical order (and 362 and 363 did the
   same). A jitter asks the cost to notice a small number; a permutation changes which doors are
   in the running at all. Seeded from the day number and the shift index, so the same day deals
   the same five to everybody, a different day deals a different five, and nothing here reads
   Math.random - a daily that nobody can reproduce is not a daily. */
function dayRnd(day, shiftIndex) {
  let h = (Math.imul(day | 0, 2654435761) ^ Math.imul(shiftIndex | 0, 40503)) >>> 0;
  return () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
}
function permute(list, rnd) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
/* HOW MANY OF THE PERMUTED DOORS ARE CONSIDERED. The day decides the order, the order decides
   which few doors are in the running, and the cost function still picks the cheapest of those -
   so a day varies without a shift crossing the map for it. Fare 1 is the nearest door that can
   serve, permuted among the THREE nearest so the opener changes with the day too; the rest of
   the list stays behind them in distance order as a fallback. */
const DAY_POOL = 5;
/* A DEAL-TIME ESTIMATE, AND IT IS NOT THE CLOCK. clockFor runs before any job exists, so it can
   only use the straight-line carry, and it produced 60 / 68 / 123 / 142 on four legs the job then
   priced at 41 / 49 / 105 / 126 - a number up to 19 s larger than the one enforced. It is kept so
   the deal payload has a field of the right shape, and it is OVERWRITTEN the moment the fare is
   armed (see the write-back at the arm below), so every reader of a live fare sees what the job
   enforces. The 60 s floor is gone: it could exceed the real clock on a short fare (a 40 m carry
   is 16 s) and a floor above the truth is the same defect as a ceiling below it. */
const clockFor = (carryM) => Math.round(carryM / CLOCK.pace + CLOCK.overhead);
const lineFor = (venue) => (venue && venue.named ? 'STOP AT ' + venue.name.toUpperCase() : 'STOP IN THE RING');

const byId = (list) => { const m = {}; for (const x of list) m[x.id] = x; return m; };
const DOOR = byId(DOORS), VENUE = byId(VENUES);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/* how far it is to a door from wherever the player is: from a venue the driven matrix, from
   anywhere else the straight line, because the caller only knows a position at that point */
function toDoor(from, doorId) {
  if (!from) return null;
  if (from.venue && TRANSIT[from.venue.id] && TRANSIT[from.venue.id][doorId] != null)
    return TRANSIT[from.venue.id][doorId];
  const d = DOOR[doorId];
  if (!d) return null;
  return dist([from.x, from.z], d.stand);
}
function toVenue(fromVenueId, doorId) {
  if (fromVenueId && TRANSIT[fromVenueId] && TRANSIT[fromVenueId][doorId] != null)
    return TRANSIT[fromVenueId][doorId];
  return null;
}

/* A DEAD DOOR IS A NUMBER, NOT A SILENCE. pickVenue returns null when no venue has a carry
 * inside the band, and the deal used to skip that door without recording it - so a shop that
 * can never be dealt looked exactly like a shop the player had not reached yet. Every skip is
 * counted here by door id; the running count is readable at window.__phase2.deadDoors, and
 * the plan a shift was dealt with carries the doors it skipped in `deadDoors`. Nothing about
 * the deal changes: the same doors are skipped, they are simply counted now. */
const DEAD_DOOR_HITS = Object.create(null);

/* THE DEAL. Pure: give it where the player is, which doors they have served, and which
   shift this is, and it returns five fares or fewer, plus why. */
function deal({ from = null, served = [], shiftIndex = 1, freshBonus = 250, len = SHIFT_LEN, recentVenues = [], day = null } = {}) {
  const band = bandFor(shiftIndex);
  const rnd = (day == null) ? null : dayRnd(day, shiftIndex);
  const servedSet = new Set(served);
  const usedDoors = new Set();
  const usedVenues = new Set();
  const recentSet = new Set(recentVenues || []);   /* venues the last shifts already used */
  const fares = [];
  const deadDoors = new Set();    /* doors this deal found no legal venue for - see DEAD_DOOR_HITS */
  let pos = from;                 /* {x,z} or {venue:{id,...}} */
  const order = [];               /* every door, sorted by distance from the current position, once */

  /* THE VENUE IS CHOSEN TO KEEP THE SHIFT SHORT, NOT TO HIT A TARGET CARRY. The first version
     of this picked the venue whose carry was closest to 140 m and it dealt twelve-minute
     shifts: a carry that lands mid-band can leave the player a quarter of the map from the
     next pickup, and the transit is what the shift is actually made of. So the pair is scored
     on what the player actually drives - the hop to the door plus the carry - with the
     freshness discount applied at the door, one level up. */
  const cheapestOf = (v) => {
    let c = Infinity;
    for (const did in CARRY) { const x = CARRY[did] && CARRY[did][v.id]; if (x != null && x < c) c = x; }
    return c;
  };
  /* A DROP NAMES THE SHOP ON THE PLATE, SO THE BOARD HAS TO CARRY THE NAME. VENUES marks the
     five boards that do; the other three are places in the places data whose board does not read
     the name, and lineFor() sends those to 'STOP IN THE RING' rather than name a shop the player
     cannot see. So a named venue is preferred on every fare, and an unnamed one is dealt only
     when nothing named can serve from that door inside the band. A named-only rule would have
     matched chain-five-v5.json exactly, but it leaves eight of the seventeen doors with an
     in-band drop - Tavaa, Pomodoro, Tamari, Bombay Brioche, Chocolateria and Kunafa lose their
     only one - and the album would stall at 8 of 17 instead of the 14 in the budget above. */
  const pickVenue = (doorId, hopM) => {
    /* FOUR PASSES, IN THIS ORDER, AND WHY EACH ONE EXISTS:
         1 named, not used in the last shifts    a name on the plate AND a board he has not used
         2 unnamed, not used recently            fresh beats named when the name is only a repeat
         3 named, even if a recent shift used it the name, once no fresh board can serve the door
         4 unnamed, recent                       the repeat that cannot be avoided - marked on
                                                 the fare as venueAgain so the card and the plate
                                                 can name it as a repeat
       FRESH BEFORE NAMED, ON THE OWNER'S CALL, AND THE ARITHMETIC IS WHY. There are eight venues
       and five fares in a shift, so with named first the named pass fills every shift with the
       same five and every fare from shift 2 is a repeat: a flag that fires on four fares out of
       five is not a flag, it is the loop. Swapping the two trades named plates for variety, and
       the price is counted per shift in shift-loop.md rather than assumed. What is left as a
       repeat is still marked, never silent. */
    for (const [namedOnly, avoidRecent] of [[true, true], [false, true], [true, false], [false, false]]) {
      let best = null;
      for (const v of VENUES) {
        if (usedVenues.has(v.id)) continue;
        if (namedOnly && !v.named) continue;
        if (avoidRecent && recentSet.has(v.id)) continue;
        if (cheapestOf(v) > VENUE_CHEAPEST_MAX) continue;
        const c = CARRY[doorId] && CARRY[doorId][v.id];
        if (c == null || c < band[0] || c > band[1]) continue;
        const score = (hopM || 0) + c;
        if (!best || score < best.score) best = { score, venue: v, carry: c };
      }
      if (best) return best;
    }
    return null;
  };

  /* THE RULE, NOT A WEIGHTING OF ZERO: fare 1 is the nearest door that can serve, full stop.
     It is handled before the cost loop and it cannot be outbid by freshness or by anything
     else that gets added to the cost function later. A cost function that can outbid the
     nearest door has broken the only property this whole design rests on. */
  if (len > 0) {
    const firstCands = DOORS
      .filter(d => !usedDoors.has(d.id))
      .map(d => ({ d, dd: toDoor(pos, d.id) }))
      .filter(x => x.dd != null)
      .sort((a, b) => a.dd - b.dd);
    /* the same doors in the same order, and the same first one wins: the loop only replaces
       .find() so that the doors it walks past are counted instead of dropped */
    /* THE OPENER IS THE DAY'S TOO, BUT ONLY AMONG THE THREE NEAREST DOORS. A daily whose first
       fare is the same shop every day opens the same way every time, and the opener is the first
       thing a player notices - so the nearest-door rule is kept as a pool rather than as a single
       answer: the three nearest doors are permuted by the day's seed and the first of them that
       can serve is fare 1. The guard survives (the opener is always one of the three closest) and
       the shop changes with the day. The rest of the list follows in distance order as a
       fallback, so a day where none of the three can serve still opens with the nearest door that can. */
    const opener = rnd ? permute(firstCands.slice(0, 3), rnd).concat(firstCands.slice(3)) : firstCands;
    let first = null, v = null;
    for (const x of opener) {
      const pv = pickVenue(x.d.id, x.dd);
      if (pv) { first = x; v = pv; break; }
      deadDoors.add(x.d.id);
      DEAD_DOOR_HITS[x.d.id] = (DEAD_DOOR_HITS[x.d.id] || 0) + 1;
    }
    if (!first) return { shift: shiftIndex, band, fares: [], fresh: 0, repeats: 0, streets: [], carries: [], clocks: [], drive_m: 0, deadDoors: [...deadDoors] };
    const fare = {
      n: 1, id: first.d.id, shop: first.d.name, street: first.d.street,
      dish: first.d.dish, fare: first.d.fare,
      venue: v.venue.id, venueName: v.venue.name, venueStreet: v.venue.street,
      drop: v.venue.stand, carry_m: v.carry, transit_m: first.dd,
      /* NULL UNTIL THE FARE ARMS. clockFor is a deal-time estimate from the straight-line carry
         and it is not the clock the job enforces, so it does not go in the field: a null cannot be
         rendered as a wrong number, and armClock writes the job's own patience here the moment the
         fare arms (and again on every retarget). */
      clock_s: null, line: lineFor(v.venue), fresh: !servedSet.has(first.d.id),
      venueAgain: recentSet.has(v.venue.id)
    };
    fares.push(fare);
    usedDoors.add(fare.id); usedVenues.add(fare.venue);
    pos = { venue: v.venue };
  }

  for (let i = (len > 0 ? 1 : 0); i < len; i++) {
    /* every candidate door, nearest first from where the player is now */
    const cands = DOORS
      .filter(d => !usedDoors.has(d.id))
      .map(d => ({ d, dd: toDoor(pos, d.id) }))
      .filter(x => x.dd != null)
      .sort((a, b) => a.dd - b.dd);
    /* THE DAY'S ORDER DECIDES WHICH DOORS ARE IN THE RUNNING. Without a day this is the old
       nearest-first list and the old behaviour, which is what the shift loop and the tests use. */
    const pool = rnd ? permute(cands, rnd).slice(0, Math.min(DAY_POOL, cands.length)) : cands;
    /* fresh doors first; if none of the nearest can serve, the least-recently-served take over */
    /* FRESHNESS IS A DISCOUNT, NOT A VETO. A never-served door is worth up to `freshBonus`
       metres of extra driving; past that the loop takes the nearer shop it has served before,
       because a shift that crosses the map for the album is not a delivery shift. */
    /* THE LAST FARE IS THE NEW ONE IF THE SHIFT HAS NOT FOUND ONE. No magic discount and no
       post-hoc swap: by the final fare the loop knows whether anything fresh has been dealt,
       so it simply refuses a familiar door there. If no fresh door can serve at that point
       the shift goes out with fewer new shops and says so in `fresh`. */
    const mustBeFresh = i === len - 1 && !fares.some(f => f.fresh);
    let chosen = null, bestCost = Infinity;
    for (const cand of pool) {
      if (mustBeFresh && servedSet.has(cand.d.id)) continue;
      const v = pickVenue(cand.d.id, cand.dd);
      if (!v) {
        deadDoors.add(cand.d.id);
        DEAD_DOOR_HITS[cand.d.id] = (DEAD_DOOR_HITS[cand.d.id] || 0) + 1;
        continue;
      }
      const cost = v.score - (servedSet.has(cand.d.id) ? 0 : freshBonus);
      if (cost < bestCost) { bestCost = cost; chosen = { door: cand.d, venue: v.venue, carry: v.carry, transit: cand.dd }; }
    }
    if (!chosen) break;
    const fare = {
      n: i + 1,
      id: chosen.door.id, shop: chosen.door.name, street: chosen.door.street,
      dish: chosen.door.dish, fare: chosen.door.fare,
      venue: chosen.venue.id, venueName: chosen.venue.name, venueStreet: chosen.venue.street,
      drop: chosen.venue.stand,
      carry_m: chosen.carry,
      transit_m: chosen.transit,
      clock_s: null,   /* set by armClock when this fare arms; never the deal-time estimate */
      line: lineFor(chosen.venue),
      fresh: !servedSet.has(chosen.door.id),
      venueAgain: recentSet.has(chosen.venue.id)
    };
    fares.push(fare);
    usedDoors.add(fare.id); usedVenues.add(fare.venue);
    pos = { venue: chosen.venue };
  }
  const freshCount = fares.filter(f => f.fresh).length;
  return {
    shift: shiftIndex, band, fares,
    fresh: freshCount, repeats: fares.length - freshCount,
    venueRepeats: fares.filter(f => f.venueAgain).length,
    deadDoors: [...deadDoors],
    streets: streetsOf(fares),
    carries: fares.map(f => f.carry_m),
    clocks: fares.map(f => f.clock_s),
    drive_m: Math.round(fares.reduce((a, f) => a + f.carry_m + (f.transit_m || 0), 0))
  };
}

/* the streets actually driven, in the order they were driven, each once: the shift card's
   headline. The authored card says "Linking Road, five of five" whatever happened, and v5
   runs on Linking Road, 30th Road, Waterfield Road and SV Road. */
function streetsOf(fares) {
  const seen = [];
  for (const f of fares) {
    for (const s of [f.street, f.venueStreet]) {
      if (!s) continue;
      const short = shortStreet(s);
      if (seen.indexOf(short) < 0) seen.push(short);
    }
  }
  return seen;
}
function shortStreet(s) {
  const m = String(s).match(/\(([^)]+)\)/);
  if (m) return m[1];
  return String(s).replace(/^Padmashree Mohammed Rafi Marg$/, '16th Road');
}
/* THE HEADLINE NAMES THE STREETS, IN A LENGTH A HEADLINE CAN HOLD. A five-fare shift can
   touch six streets, and a 20 px line listing six of them is a paragraph. So: one or two
   streets are named; three or more become "first to last", which is true, short, and tells
   the player the shift crossed the map. The full list is a row of its own underneath. */
function headline(fares) {
  const s = streetsOf(fares);
  if (!s.length) return 'five fares';
  if (s.length === 1) return s[0] + ', five of five';
  if (s.length === 2) return s[0] + ' and ' + s[1];
  const first = fares[0] && fares[0].street ? shortStreet(fares[0].street) : s[0];
  const lastFare = fares[fares.length - 1];
  const last = lastFare && lastFare.venueStreet ? shortStreet(lastFare.venueStreet) : s[s.length - 1];
  return first + ' to ' + last;
}

/* the rows the shift card gains. Kept here so the card has one writer and the numbers on it
   come from the same deal the shift was played from. */
function cardRows({ fares, shiftIndex = 1, nextRate = 1.25, score = 0 }) {
  const s = streetsOf(fares);
  return {
    headline: headline(fares),
    streetsLine: s.length ? s.join(' \u00b7 ') : null,
    /* NO SCORE, NO ROW. A card that says SCORE 0 when the player scored 52 is worse than a
       card without the line: it is a number that is wrong, on the screen that reports. */
    /* AND IT IS NOT CALLED SCORE. The card now prints a score out of 1000 as its own block with
       its own SCORE row, so this row - the money banked across every shift - was a second SCORE
       on the same card: two numbers for one player, the defect this build exists to remove. The
       rename was made on the no-plan branch only, which is the branch a real card never takes. */
    score: (score == null ? null : 'EARNED ALL TIME \u20b9' + score),
    next: 'NEXT SHIFT PAYS x' + Number(nextRate).toFixed(2),
    /* THE FOOTER DOES TWO JOBS IN TWO SENTENCES: it explains the x1.25 that is otherwise a
       bare number, and it points at free roam without telling anybody to go there. */
    note: 'each shift pays more than the last. the cards you are missing are out on the street.',
    streets: s
  };
}

/* THE AUTHORED SHIFT HAS NO PLAN OBJECT, so the card falls back to the ledger the bill
   already carries: the shops' own streets, which is what the first shift's card can honestly
   name. From shift 2 on the deal is in hand and the card names the venue streets as well. */
function streetsFromLedger(fares) {
  const seen = [];
  for (const f of (fares || [])) {
    const s = f && f.street ? shortStreet(f.street) : null;
    if (s && seen.indexOf(s) < 0) seen.push(s);
  }
  return seen;
}
function headlineFromStreets(list) {
  if (!list || !list.length) return 'five fares';
  if (list.length === 1) return list[0] + ', five of five';
  if (list.length === 2) return list[0] + ' and ' + list[1];
  return list[0] + ' to ' + list[list.length - 1];
}

/* A SHIFT THAT SURVIVES A RELOAD. The plan is the only thing about a shift that is not
 * already in the build's save: the cards are in state.seen, the score is in bandra.score.v1,
 * but the five fares exist only in memory, so a reload used to drop the player back to fare
 * one with the shift's ledger gone - which reads as a bug and pays the same fares twice.
 *
 * The store holds the dealt plan and the shops already handed over. On mount, resume()
 * returns the fares that are left, and the errands mount takes them from there. When the
 * fifth is handed over the record is cleared, so a finished shift leaves nothing behind.
 *
 * If storage is unavailable (private mode, a blocked origin) every call here is a no-op and
 * the shift restarts from fare one. Nothing on the card claims otherwise: a card that says
 * "resumed" when it did not resume is worse than no line at all.
 */
const STORE_KEY = 'bandra.shift.v1';
/* THE VENUES OF THE LAST SHIFT LIVE IN THEIR OWN KEY. The shift record below holds the shift
   in hand and is cleared the moment the fifth fare is handed over, so it cannot answer "where
   did I deliver last shift" - that is a second small key, not a read of the first.
   ONE SHIFT, NOT TWO, AND IT IS MEASURED: with eight venues and five fares a shift, a two-shift
   window excludes all eight and can never be satisfied, so every fare falls through to a repeat.
   One shift leaves exactly three venues free, which is the variety the pool can actually give. */
const VENUE_HISTORY_KEY = 'bandra.shift.venues.v1';

function createShiftStore({ storage = (typeof localStorage !== 'undefined' ? localStorage : null),
                                   key = STORE_KEY, historyKey = VENUE_HISTORY_KEY, historyDepth = 1 } = {}) {
  const read = () => { try { const raw = storage && storage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } };
  const write = (v) => { try { if (storage) storage.setItem(key, JSON.stringify(v)); return !!storage; } catch (e) { return false; } };
  const clear = () => { try { if (storage) storage.removeItem(key); return !!storage; } catch (e) { return false; } };
  const readHistory = () => { try { const raw = storage && storage.getItem(historyKey); const v = raw ? JSON.parse(raw) : null; return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const writeHistory = (v) => { try { if (storage) storage.setItem(historyKey, JSON.stringify(v)); return !!storage; } catch (e) { return false; } };
  const recentVenues = (depth = historyDepth) => {
    const out = [];
    for (const e of readHistory().slice(-depth)) for (const id of ((e && e.venues) || [])) if (out.indexOf(id) < 0) out.push(id);
    return out;
  };
  const rememberShift = ({ shiftIndex, plan }) => {
    const venues = ((plan && plan.fares) || []).map(f => f && f.venue).filter(Boolean);
    if (!venues.length) return readHistory();
    const h = readHistory().filter(e => e && e.shift !== shiftIndex);
    h.push({ shift: shiftIndex, venues });
    const trimmed = h.slice(-historyDepth);
    writeHistory(trimmed);
    return trimmed;
  };
  return {
    read, write, clear, recentVenues, rememberShift,
    start({ plan, shiftIndex }) { return write({ v: 1, shiftIndex, plan, served: [], at: Date.now() }); },
    markServed(shop) {
      const s = read(); if (!s || !s.plan) return null;
      if (s.served.indexOf(shop) < 0) s.served.push(shop);
      const total = (s.plan.fares || []).length;
      if (total && s.served.length >= total) { rememberShift({ shiftIndex: s.shiftIndex, plan: s.plan }); clear(); return null; }
      write(s); return s;
    },
    resume() {
      const s = read();
      if (!s || !s.plan || !s.plan.fares || !s.plan.fares.length) return null;
      const remaining = s.plan.fares.filter(f => s.served.indexOf(f.shop) < 0);
      if (!remaining.length) { clear(); return null; }
      return { shiftIndex: s.shiftIndex, served: s.served.slice(), plan: s.plan, remaining };
    }
  };
}

/* THE SHOP OBJECT job.retarget() READS, built from the fare. retarget takes x and z and
 * optionally fare, verb and orderLine; the plate and the bill read name, dish and street off
 * the same object. Keeping this here means the mount never has to know the job's shape. */
function shopFor(fare) {
  const d = DOOR[fare.id] || {};
  return {
    id: fare.id, name: fare.shop, dish: fare.dish || d.dish || '', street: fare.street,
    x: d.stand ? d.stand[0] : null, z: d.stand ? d.stand[1] : null,
    fare: fare.fare != null ? fare.fare : (d.fare || 10)
  };
}
/* THE DROP CARRIES THE VENUE'S NAME, so the plate can name the far end while he is carrying it.
   job.setCustomer() keeps the object it is given and job.plate() prints customer.venue; a drop
   with no venue falls back to the plate's own fixed line, which is what every rule-placed drop
   still gets. Nothing else about the drop changes. */
function dropFor(fare) {
  /* A RECORD WRITTEN BEFORE THE DROP WAS STORED STILL HAS ITS VENUE ID, and the venue is where
     the drop is, so the stand answers when the coordinates are missing. Nothing dealt today takes
     this path; it is here so a record from the older build is not sent to the wrong table. */
  if (!fare) return null;
  const d = fare.drop || (fare.venue && VENUE[fare.venue] ? VENUE[fare.venue].stand : null);
  if (!d) return null;
  return { x: d[0], z: d[1], venue: fare.venueName || (fare.venue && VENUE[fare.venue] ? VENUE[fare.venue].name : '') || '' };
}

return { DOORS, VENUES, CARRY, TRANSIT, SPAWN_TO_DOOR, BAND, SHIFT_LEN, CLOCK, VENUE_CHEAPEST_MAX, bandFor, clockFor, lineFor, deal, shopFor, dropFor, streetsOf, shortStreet, headline, headlineFromStreets, streetsFromLedger, cardRows, createShiftStore, STORE_KEY, DEAD_DOOR_HITS };
})();

/* ---------- the mount ---------- */
const shiftLoop = __loop;

/* THE ALBUM'S DENOMINATOR IS COUNTED, NOT TYPED. A door belongs in it when a fare can reach it
 * at the WIDEST BAND THIS BUILD WILL EVER DEAL - the late ceiling - so the number cannot move
 * under the player when the early band widens. Do not filter this on the early band: that is
 * how the denominator becomes one number in shift 1 and a different one in shift 3.
 * Counted from the loop's own CARRY and BAND rather than listed, so it is re-runnable. A door
 * with no CARRY row at all cannot be dealt from; a door whose nearest venue is past the late
 * ceiling (ELCO, 464.6 m to Tavaa) cannot be dealt to or from either. */
export const FARE_BOARD_IDS = shiftLoop.DOORS.filter(d => !!shiftLoop.CARRY[d.id]).map(d => d.id);
/* THE PLANNER, REACHABLE FROM THE PAGE. Shift 2+ deals through this loop and gets a venue for
   every fare; shift 1 was the only path that invented a drop with a geometric fan. One planner
   or two, and two is how the first fare a player ever takes ended up being the only fare in the
   game placed by a different rule. Callers pass len: 1 and read fares[0]. */
export const planFare = (opts = {}) => __loop.deal(opts);

export const DEALABLE_DOORS = (() => {
  const out = [];
  for (const d of shiftLoop.DOORS) {
    const row = shiftLoop.CARRY[d.id];
    if (!row) continue;
    let nearest = Infinity;
    for (const k in row) if (row[k] < nearest) nearest = row[k];
    if (nearest <= shiftLoop.BAND.late[1]) out.push(d.id);
  }
  return out;
})();
/* phase2-mount.js - ONE LINE for the page, wired to the interface the build actually has.
 *
 *   import('./phase2.js').then(m => m.mountPhase2())
 *
 * WHAT IT TOUCHES: nothing it does not read. BANDRA_CARDS.save.state.seen for the served set,
 * __foot.game.player for where the player is standing, __bill for the hand-overs, __shift for
 * the card, and on KEEP DELIVERING the job and the chain through the calls they already
 * publish:
 *
 *   chain.replan(doors)          the chain's own door list for the new shift
 *   job.retarget(shop)           moves the job: phase back to toShop, fareT/stopHeld/spill
 *                                zeroed, the customer cleared so no fare inherits the last drop
 *   job.setCustomer(drop)        writes the carry, and therefore the clock
 *   job.setPatienceM(metres)     prices the clock from the metres, so it comes last
 *
 * That order is index's own order and it is load-bearing: retarget first would clear the
 * customer after it was set, and setPatienceM before setCustomer would be overwritten by the
 * clock setCustomer derives. replan comes first because it is the chain, not the job, that
 * decides which five doors this shift is.
 *
 * NO IMPORTS BUT THE GENERATOR. An earlier version imported three sibling modules that lived
 * in the agent's folder and never in the build tree; a studio that copied the mount alone got
 * three failed imports and a try/catch that swallowed them. The score is fifteen lines here
 * and the album is not in this file at all.
 */

function mountPhase2({ win = (typeof window !== 'undefined' ? window : null),
                              doc = (typeof document !== 'undefined' ? document : null),
                              pollMs = 250, timeoutMs = 60000 } = {}) {
  if (!win) return null;
  if (win.__phase2) return win.__phase2;

  const SCORE_KEY = 'bandra.score.v2';
  const RATE_STEP = 0.25;
  const rateFor = (shift) => 1 + RATE_STEP * (Math.max(1, shift) - 1);

  const readNum = (k, dflt) => { try { const v = JSON.parse(win.localStorage.getItem(k)); return (v == null ? dflt : v); } catch (e) { return dflt; } };
  const writeNum = (k, v) => { try { win.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  const state = { mounted: false, handovers: 0, last: null, lastPlan: null, lastDeal: null,
                  score: readNum(SCORE_KEY, 0), shiftIndex: readNum('bandra.shift.index', 1),
                  cardShownFor: 0, resumed: null, error: null };
  win.__phase2 = state;
  const store = shiftLoop.createShiftStore({});

  const saveState = () => { try { return (win.__cards && win.__cards.save && win.__cards.save.state) || {}; } catch (e) { return {}; } };
  const servedDoors = () => { const seen = saveState().seen || {}; return Object.keys(seen).filter(k => seen[k] > 0); };
  const playerPos = () => {
    try { const pl = win.__foot && win.__foot.game && win.__foot.game.player;
      if (pl && isFinite(pl.x) && isFinite(pl.z)) return { x: pl.x, z: pl.z }; } catch (e) {}
    return null;
  };

  /* ---------- the card ---------- */
  /* WHAT ACTUALLY HAPPENED, not "the total says so" - the total is a number, the deduction is
     what says so, and a player reading the line twice deserves to be told the rule. */
  const COLD_NOTE = (n) => n + ' of the five arrived cold \u2014 a cold fare is worth less, which is why the total is what it is.';

  function paintCard(s, completedShift) {
    if (!doc || !doc.querySelector) return;
    const totalEl = doc.querySelector('.total');
    const cardEl = totalEl && totalEl.parentNode;
    if (!cardEl) return;
    /* THE CARD REPORTS THE SHIFT THAT JUST ENDED, and the multiplier it offers is for the one
       after it. The shift counter is advanced after the paint, not before, or the card offers
       the rate for two shifts ahead. */
    const done = (completedShift == null ? state.shiftIndex : completedShift);
    const anyPaid = (((s && s.fares) || []).some(f => f && f.paid > 0));
    /* A CARD MUST NEVER SAY NOTHING WAS SCORED WHEN SOMETHING WAS. If the score store has not
       been written yet (a card shown before the bill hook has seen a fare), the ledger's own
       paid column is the fallback, so the row is either right or absent. */
    const paidSum = (((s && s.fares) || []).reduce((a, f) => a + ((f && f.paid) || 0), 0));
    /* THE CARD DERIVES WHAT IT SHOWS; IT DOES NOT WRITE THE SCORE. This used to seed state.score
       with the RAW paidSum when it was still 0, and hookBill separately adds paid x rateFor(shift)
       on every hand-over - so when the card painted before the bill hook had written, the raw
       seed landed and then the multiplied add landed on top: the first shift counted twice, at
       two different rates, under one label. Now the score has exactly one writer (the hook) and
       the card falls back to the ledger's own paid column multiplied by this shift's rate, which
       is the same law the hook applies. Nothing is added to state, so nothing can be added twice. */
    const scoreForCard = state.score || (anyPaid ? Math.round(paidSum * rateFor(done)) : 0);
    const plan = state.lastPlan;
    const rows = plan
      ? shiftLoop.cardRows({ fares: plan.fares, shiftIndex: done, score: anyPaid ? scoreForCard : null, nextRate: rateFor(done + 1) })
      : { headline: shiftLoop.headlineFromStreets(shiftLoop.streetsFromLedger(s && s.fares)),
          streetsLine: shiftLoop.streetsFromLedger(s && s.fares).join(' \u00b7 '),
          /* NOT "SCORE" ANY MORE. The card now prints a score out of 1000 as its own block, and
             two rows labelled SCORE on one card is two numbers for one player - the defect this
             build exists to remove. This row is the money he has banked across every shift, so
             it says so. */
          score: anyPaid ? 'EARNED ALL TIME \u20b9' + state.score : null,
          next: 'NEXT SHIFT PAYS x' + rateFor(done + 1).toFixed(2),
          note: null };

    /* BY CLASS, NEVER BY INDEX. This line is shift.js's element (class .headline, which it also
       prints as the fallback); phase2 only sets its text. children[1] would have put phase2's
       headline on the fares list the moment anything was inserted above it. */
    const hl = cardEl.querySelector('.headline');
    if (hl) hl.textContent = rows.headline;

    let sub = cardEl.querySelector('.p2streets');
    if (!sub) {
      sub = doc.createElement('div');
      sub.className = 'p2streets';
      sub.style.cssText = 'font:800 10px/1.3 system-ui,sans-serif;letter-spacing:.1em;color:#6b6255;margin:0 0 4px';
      if (hl && hl.nextSibling) cardEl.insertBefore(sub, hl.nextSibling); else cardEl.appendChild(sub);
    }
    sub.textContent = rows.streetsLine || '';

    /* the footer explains the multiplier and points at the street; the cold count stays,
       because it is the one line on the card that tells the player something new */
    /* THE NOTE HAS ONE OWNER AND IT IS shift.js. This module used to assign .note and destroy
       what shift.js had just written there - the card printed its kept block and lost it
       microseconds later in the same call. The line that used to be written here ("each shift
       pays more than the last. the cards you are missing are out on the street.") now lives
       inside shift.js's note, in its own place in the order. phase2 does not touch .note. */

    /* SCORE and NEXT SHIFT PAYS under the total */
    let row = cardEl.querySelector('.p2shift');
    if (!row) {
      row = doc.createElement('div');
      row.className = 'p2shift';
      /* TWO HALVES, NOT ONE RUN-ON LINE. At 390 px the two spans met in the middle with no gap
         and the row read "EARNED ALL TIME 75NEXT SHIFT PAYS x1.50" - legible, but one line. It
         wraps now, and the two halves are never closer than 12 px. */
      row.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 12px;margin-top:6px;font:800 11px/1.3 system-ui,sans-serif;letter-spacing:.06em;color:#6b6255';
      row.innerHTML = '<span style="min-width:0"></span><span style="min-width:0;text-align:right"></span>';
      /* THE MULTIPLIER IS NOT PART OF THE SUM. It sat directly under TOTAL inside the money
         block, so "NEXT SHIFT PAYS x1.50" read as part of what had just been added up. It goes
         under the score block when there is one, because that is where the shift ends now. */
      const scoreEl = cardEl.querySelector('.score');
      if (scoreEl) scoreEl.appendChild(row);
      else if (totalEl.parentNode) totalEl.parentNode.insertBefore(row, totalEl.nextSibling);
    }
    const sp = row.firstElementChild, np = row.lastElementChild;
    if (sp) { sp.textContent = rows.score || ''; sp.style.display = rows.score ? '' : 'none'; }
    if (np) np.textContent = rows.next;

    state.cardRows = rows;
  }

  /* ---------- KEEP DELIVERING: the next shift ---------- */
  function nextShift() {
    const prevPlan = state.lastPlan, prevDeal = state.lastDeal;
    /* THE DAY'S FARES DO NOT CARRY INTO THE NEXT SHIFT. startDaily clears the ledger when a day
       begins and nothing cleared it when the day ended, so a normal shift played after a daily
       printed a card - and a score - made of the daily's five fares plus its own. Cleared here,
       at the one place a shift begins. */
    try { const L = win.__ledger && win.__ledger(); if (L && L.length) L.length = 0; } catch (e) {}
    const plan = shiftLoop.deal({ from: playerPos(), served: servedDoors(), shiftIndex: state.shiftIndex,
                                  recentVenues: store.recentVenues(1) });
    return armPlan(plan, prevPlan, prevDeal);
  }

  /* ---------- THE DAILY ----------
   * ONE DEAL, THE SAME DEAL FOR EVERYBODY. deal() plans the whole five-fare shift in a single
   * pass and the only per-player inputs are `from` and `recentVenues`, so seeding it with the
   * spawn, an empty served list, no recent venues and the day number as the shift index gives
   * every player the identical five fares, venues, carries and clocks. It is NOT built by
   * calling replan() per fare: that makes `from` the live player position and every comparison
   * between two players becomes noise.
   *
   * THE DAILY DOES NOT TOUCH THE SAVE. Its fares pay into the daily record, not the wallet, and
   * they record no cards, so a run can be abandoned without leaving a mark on his album. The
   * flag is one object on the window so the hand-over path in index can ask one question.
   */
  const DAILY_KEY = 'bandra.daily.v3';
  function readDaily() {
    try { const v = JSON.parse(win.localStorage.getItem(DAILY_KEY)); return v && typeof v === 'object' ? v : null; }
    catch (e) { return null; }
  }
  function writeDaily(v) { try { win.localStorage.setItem(DAILY_KEY, JSON.stringify(v)); } catch (e) {} }

  /* THE END OF THE DAY HAS A WRITER, AND UNTIL NOW IT HAD NONE. startDaily() writes the record
     with parts:null, score:null, finishedAt:null and nothing ever wrote them back, so a finished
     daily left a start with no end: the album could only ever show a day that never landed, and
     the end-of-daily card would print a number the save did not hold. One writer, called by the
     card that prints the same numbers, so the card and the record cannot disagree. */
  function finishDaily(day, score, parts, results) {
    const rec = readDaily();
    if (!rec || rec.day !== day) return null;
    /* TWO TABS CAN BOTH ADOPT TODAY'S DAILY, and the second one to finish replaced the first one's
       score - the record was overwritten with whatever the later tab happened to have. A finished
       record is finished: the first tab to land keeps its numbers and the second is refused. */
    if (rec.finishedAt) return null;
    rec.score = score; rec.parts = parts; rec.finishedAt = Date.now(); rec.results = results || [];
    /* "FARES" MEANT TWO THINGS IN ONE PERSISTED RECORD. results holds every fare of the day -
       delivered and lost together, five on a finished day - while the card's FARES DELIVERED is
       three. Same word, two quantities, and anything reading the record had to infer one from the
       other. results stays the list it was; the delivered and lost counts are written beside it so
       neither has to be derived by whoever reads this next. */
    {
      const rows = rec.results;
      rec.faresTotal = rows.length;
      rec.faresDelivered = rows.filter(r => r && !r.lost).length;
      rec.faresLost = rows.filter(r => r && r.lost).length;
    }
    writeDaily(rec);
    if (state.daily && state.daily.day === day) { state.daily.finished = rec; state.daily.active = false; }
    return rec;
  }

  /* THE DAY'S OWN ORDER, ONE FARE AT A TIME. The daily deals five fares and arms the first;
     NEXT JOB then dealt a fresh fare from the generator, so the day's second fare was never the
     day's second fare - five random fares played under a daily's name, and a card describing a
     shift nobody dealt. This arms the next PLANNED fare through the same three calls armPlan uses
     for the first one, and returns false when the day has no fare left, which is the day's end. */
  function armDailyFare(i) {
    const d = state.daily;
    if (!d || !d.active || !d.plan || !d.plan.fares) return false;
    const f = d.plan.fares[i];
    if (!f) return false;
    const chain = win.__cards && win.__cards.chain;
    const job = win.__job;
    try {
      if (chain && typeof chain.setNext === 'function') chain.setNext(f.id);
      const shop = shiftLoop.shopFor(f), drop = shiftLoop.dropFor(f);
      if (job && typeof job.retarget === 'function') {
        job.retarget(shop);
        if (drop) job.setCustomer(drop);
        if (typeof job.setPatienceM === 'function') job.setPatienceM(f.carry_m);
      }
      d.idx = i;
      /* A PENDING RESTORE BELONGS TO THE FARE IT WAS SAVED FOR. Without this a restore still in
         flight when a fare completed landed on the NEXT fare's clock. */
      d.resumeElapsed = 0;
      d.applyTries = 0;
      /* THE DAY'S POSITION IS PERSISTED WITH ITS RECORD, so a reload can put the player back on
         the fare he was on instead of on a record that can never be finished. */
      /* A NEWLY ARMED FARE STARTS AT ZERO SECONDS, AND THE RECORD SAYS SO. The day persists how
         long the fare in progress has been carried (noteDailyClock writes it every second) so a
         reload can resume the clock instead of handing it back; arming a different fare must
         clear that number or the next fare would inherit the last one's seconds. */
      try { const rec = readDaily(); if (rec && rec.day === d.day) { rec.idx = i; rec.elapsed = 0; writeDaily(rec); } } catch (e) {}
      state.jobArmed = { shop: shop.name, drop, carry: f.carry_m, daily: i };
      return true;
    } catch (e) { state.error = 'daily next: ' + (e && e.message); return false; }
  }
  function advanceDaily() {
    const d = state.daily;
    if (!d || !d.active) return false;
    return armDailyFare((typeof d.idx === 'number' ? d.idx : 0) + 1);
  }
  /* A RELOAD MID-DAY LOST THE DAY. state.daily was memory only, so after a reload the card could
     not call finishDaily and the stored record kept parts:null score:null forever. The record is
     the source of truth: an unfinished record for today is adopted and the player is put back on
     the fare he was on; an unfinished record from an earlier day is closed as abandoned, so no
     record can sit open forever. */
  function adoptDaily() {
    const rec = readDaily();
    if (!rec || typeof rec !== 'object' || rec.finishedAt) return null;
    const today = dayNumber();
    if (rec.day !== today) {
      rec.finishedAt = Date.now();
      rec.score = rec.score == null ? 0 : rec.score;
      rec.parts = rec.parts || { rupees: 0, fares: 0, bestFare: 0, clean: 0, onTime: 0 };
      rec.abandoned = true;
      writeDaily(rec);
      return { adopted: false, closed: rec.day };
    }
    /* THE CLOCK COMES BACK WHERE IT WAS LEFT. Reading the seconds before armDailyFare matters:
       arming writes elapsed back to zero for the new fare, so the saved number has to be taken
       first. A day with no stored seconds adopts exactly as it always did. */
    const keepElapsed = typeof rec.elapsed === 'number' && rec.elapsed > 0 ? rec.elapsed : 0;
    /* WHAT THE FIRST ADOPT QUEUED. adoptDaily runs twice - at phase2's mount, where win.__job is
       still undefined, and again from index once the job is real. The first call arms the fare,
       which writes elapsed 0 to the record, so the second call reads a zero and its own fresh
       state object has no resumeElapsed: the guard below could never fire, because it was testing
       the object it had just replaced. The pending value is read off the OLD state here, before
       the replacement, and the two are merged after the arm. */
    const prevPending = (state.daily && state.daily.resumeElapsed) || 0;
    state.daily = { day: rec.day, active: true, idx: (typeof rec.idx === 'number' ? rec.idx : 0),
                    plan: { fares: rec.fares || [], shift: rec.day }, results: rec.results || [],
                    startedAt: rec.startedAt, adopted: true };
    win.__daily = state.daily;
    armDailyFare(state.daily.idx);
    /* THE JOB MAY NOT EXIST YET. This runs at phase2's mount, and index assigns window.__job
       further down the same boot - so a restore attempted right here read a null job, dropped the
       seconds on the floor, and the arm above had already written elapsed 0 into the record. A
       reload then showed a full clock, which is exactly the farmable behaviour this was meant to
       remove. The seconds are kept on the day instead, and applied by whoever first sees a job:
       applyResumeElapsed is idempotent and index's beat calls it before it writes anything. */
    /* AND IT CAN BE CALLED TWICE. It runs at phase2's mount and again once the job is real; the
       first call arms the fare, which writes elapsed 0 into the record, so the second call read a
       zero and overwrote the seconds the first had just queued. A pending restore is therefore
       never clobbered by a later adopt that read the record after its own arm had zeroed it. */
    state.daily.resumeElapsed = keepElapsed > 0 ? keepElapsed : prevPending;
    applyResumeElapsed();
    /* A FARE WHOSE CLOCK HAS ALREADY RUN OUT COMES BACK LOST, NOT RE-ARMED DEAD. The restore was
       faithful and that was the fault: a reload with the fare's seconds at or past its patience
       re-armed it, the first carrying tick recomputed left to zero, and the fare died instantly on
       a clock the player never had a chance at. Measured on 161: fareT 48 restored against a
       patience of 48. The fare is marked lost here instead - the same state the tick sets when a
       clock runs out - so index's own lost path raises the card and the day advances from it like
       any other time-up. The pending seconds are cleared with it: there is nothing left to spend. */
    try {
      const j = win.__job;
      const v = state.daily.resumeElapsed;
      const P = j && j.state ? (j.state.patience || 0) : 0;
      /* THE INPUTS ARE PRINTED ON EVERY ADOPT, NOT ONLY WHEN THE BRANCH FIRES. A silent console
         could otherwise mean three different things - the reload never adopted, the comparison is
         right and the state is wrong, or patience was stale - and a failed run would look exactly
         like a branch that was never reached. This runs AFTER armDailyFare above, so patience here
         is the resumed fare's own, written by setPatienceM inside the arm; the line is what proves
         that on any given build rather than the comment asserting it. */
      console.log('[daily] adopt idx ' + state.daily.idx + ' resumeElapsed ' + v + ' patience ' + P
        + ' phase ' + (j && j.state ? j.state.phase : 'no-job') + ' fareT ' + (j && j.state ? Math.round((j.state.fareT || 0) * 10) / 10 : '-'));
      if (j && j.state && v > 0 && P > 0 && v >= P) {
        state.daily.resumeElapsed = 0;
        state.daily.applyTries = 0;
        j.state.phase = 'lost';
        j.state.lostKind = 'late';
        j.state.lostAt = v;
        j.state.left = 0;
        console.log('[daily] fare ' + state.daily.idx + ' came back with ' + v + ' s spent of ' + P + ' s - counted lost, not re-armed');
      }
    } catch (e) { state.error = 'daily spent clock: ' + (e && e.message); }
    return { adopted: true, day: rec.day, idx: state.daily.idx, elapsed: keepElapsed };
  }

  /* THE DAY'S CLOCK SURVIVES A RELOAD, AND THAT IS THE POINT OF IT. A fare's seconds were memory
     only, so reloading mid-fare re-armed the same fare with the full clock and a player losing a
     fare could reload and start it again - the one way the daily could be farmed, and enough to
     make its score worth nothing between players. The seconds are written here, about once a
     second by index's beat and once more as the page goes away, and adoptDaily hands them back
     to the job. A reload now costs the clock it had spent, not nothing; a crash costs the seconds
     since the last write (at most one) and not the whole fare. */
  /* THE RESTORE, APPLIED BY WHOEVER HAS A JOB. Idempotent: it clears the pending seconds once
     they are in the job, so a beat that runs every second cannot apply them twice. */
  function applyResumeElapsed() {
    const d = state.daily;
    if (!d || !d.resumeElapsed) return false;
    /* EVERY PATH COUNTS. The ceiling used to increment only after a successful setElapsed, so a
       job that threw left applyTries undefined and the pending flag set forever - which switched
       clock persistence off for the whole session and made every reload a full clock. */
    d.applyTries = (d.applyTries || 0) + 1;
    if (d.applyTries > 8) { d.resumeElapsed = 0; d.applyTries = 0; return false; }
    const j = win.__job;
    if (!j || typeof j.setElapsed !== 'function' || !j.state) return false;
    const v = d.resumeElapsed;
    /* IT IS NOT ENOUGH TO SET IT ONCE. index arms its own fare after phase2 mounts, and arming a
       fare resets the clock to zero - so a restore written at the first tick was wiped by the
       boot's own arm a moment later, and the reload read a full clock. The seconds stay pending
       until the job actually holds them, and the beat tries again each second. Eight tries, then
       it stops: a restore that cannot land must not fight the game forever. */
    if ((j.state.fareT || 0) >= v - 0.5) { d.resumeElapsed = 0; d.applyTries = 0; return true; }
    try { j.setElapsed(v); } catch (e) { state.error = 'daily clock: ' + (e && e.message); return false; }
    return true;
  }

  function noteDailyClock(sec) {
    const d = state.daily;
    if (!d || !d.active) return false;
    /* NOT WHILE A RESTORE IS PENDING. The job is not there yet at mount, so the beat can see a
       fareT of 0 before the seconds are handed back; writing that would zero the record and
       destroy the very number being restored. */
    if (d.resumeElapsed > 0) return false;
    const v = Math.round(Math.max(0, Number(sec) || 0) * 10) / 10;
    const rec = readDaily();
    if (!rec || rec.day !== d.day || rec.finishedAt) return false;
    if (rec.elapsed === v) return true;
    rec.elapsed = v;
    writeDaily(rec);
    return true;
  }

  function startDaily() {
    const day = dayNumber();
    /* A FINISHED DAY CANNOT BE REPLAYED BY PRESSING THE DOOR AGAIN. It re-dealt and overwrote the
       record with parts:null score:null, so a second call erased a finished day - the same start
       with no end the writer was added to prevent, this time from the door. */
    { const prev = readDaily();
      if (prev && prev.day === day && prev.finishedAt) return { ok: false, why: 'today is already played', day };
      /* AND IT MUST NOT RE-DEAL A DAY THAT IS UNDER WAY. The URL parameter called startDaily
         unconditionally, and startDaily only refused a FINISHED day - so ?daily=1 on an active
         day re-dealt it and rewrote the record with elapsed 0, which is a full clock for free.
         The button path asks first; this is the same refusal, without the dialog. */
      if (prev && prev.day === day && !prev.finishedAt) return { ok: false, why: 'today is already under way', day }; }
    const plan = shiftLoop.deal({ from: SPAWN(), served: [], shiftIndex: day, recentVenues: [], day });
    if (!plan || !plan.fares || !plan.fares.length) return { ok: false, why: 'the generator dealt no fares for today' };
    state.daily = { day, active: true, idx: 0, plan, results: [], startedAt: Date.now() };
    /* THE DAY OWNS ITS FIVE FARES AND NOTHING ELSE. The ledger is the list the card sums, and it
       survives a session, so a day started after any other play would print a card carrying fares
       the day never dealt. Cleared here, at the one place a day begins. */
    try { const L = win.__ledger && win.__ledger(); if (L && L.length) L.length = 0; } catch (e) {}
    win.__daily = state.daily;
    /* THE RECORD KEEPS THE DROP. It stored the shop, the venue id and the venue's name but not
       the drop's own coordinates, so adoptDaily re-armed a fare whose dropFor() returned null and
       the job kept whatever customer the page had booted with - a reload on fare 3 of 5 sent him
       to the wrong table and the card credited a fare he never ran. Measured on 144: the day's
       fare 2 drops at [-179.87,-40.62] (Eat Around the Corner); after a reload the carrying
       target read [20,-150.4] (Bombay Coffee House), the boot fare's drop. The drop, the dish and
       the street travel with the record, because armDailyFare reads all three. */
    writeDaily({ v: 3, day, fares: plan.fares.map(f => ({ id: f.id, shop: f.shop, dish: f.dish, street: f.street,
                                                           venue: f.venue, venueName: f.venueName, drop: f.drop,
                                                           carry_m: f.carry_m, clock_s: f.clock_s, fare: f.fare })),
                 parts: null, score: null, elapsed: 0, startedAt: state.daily.startedAt, finishedAt: null });
    armPlan(plan, state.lastPlan, state.lastDeal);
    return { ok: true, day, fares: plan.fares.length };
  }
  /* THE DAY NUMBER IS THE SAME LAW THE PARAGLIDING DAILY USES: local midnight, counted from a
     fixed epoch, so the daily turns over for everyone at their own midnight and nobody can move
     it by changing the clock on the wall. */
  function dayNumber() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.floor((today - new Date(2026, 0, 1)) / 86400000) + 1;
  }
  function SPAWN() {
    const sp = shiftLoop.SPAWN_POINT || null;
    if (sp) return sp;
    try { const p = win.__spawn || (win.__world && win.__world.spawn); if (p) return { x: p.x, z: p.z }; } catch (e) {}
    return { x: 7.5, z: -52 };
  }

  /* ARM ONE PLAN. nextShift and the daily differ only in how the plan was dealt, so they share
     every step after it: the chain's door list, the job's first fare, the store, the deal event. */
  /* ONE LAW, ONE NUMBER, AND IT IS THE JOB'S. The job is the only thing that knows the driven
     metres and the pavement on them, so when a fare arms its patience IS that fare's clock: it is
     copied onto the fare object the shift record and the card hold, and onto the persisted daily
     entry, here and at every retarget. The page retargets the live fare without going through the
     deal (index's retry and next-door paths), which is why this is exposed on window and called
     from there too - the one path that changes the live fare is not allowed to be the one path
     that misses the write-back.
     A fare that arms without a price is a warn, not a silent null: a live fare with no clock and
     nobody told is how the next person loses a day. */
  function armClock(shopId) {
    let armed = 0;
    try { armed = (win.__job && win.__job.state && win.__job.state.patience) || 0; } catch (e) {}
    const plan = state.lastPlan;
    const fare = (plan && Array.isArray(plan.fares)) ? plan.fares.find(f => f && f.id === shopId) : null;
    if (!(armed > 0)) {
      console.warn('[clock] no patience to write back for ' + (shopId || 'the armed fare') +
        ' - the job has not priced it, so clock_s stays null');
      return null;
    }
    if (fare) fare.clock_s = armed;
    /* ONE LINE, FOUR NUMBERS, SO THE WRITE-BACK CAN BE AUDITED FROM THE CONSOLE. The field is
       re-derived elsewhere in the job (the pickup prices the delivery clock), so the value at arm
       and the value read later are not the same number by design; without both printed there is no
       way to tell a correct write from a stale read. */
    try {
      const ph = (win.__job && win.__job.state && win.__job.state.phase) || '?';
      console.info('[clock] armed ' + (shopId || '?') + ' patience ' + armed + ' phase ' + ph +
        ' inPlan ' + !!fare + ' wrote ' + (fare ? armed : 'daily-only'));
    } catch (e) {}
    /* THE FARE MAY NOT BE IN THE PLAN, AND THAT IS THE KEEP-THE-BOX PATH. shift.onKeep reopens the
       chain before it arms, so state.lastPlan is still the previous shift's plan and a lookup by
       shop id either misses or - worse - matches a different fare that happens to carry the same
       door. A wrong number where a null is honest is the defect this field exists to end, so a
       miss writes the daily row only and says so once, naming the shop. Re-dealing before arming
       would have fixed the lookup by changing the shift the player is in, which is a bigger change
       than the defect. */
    if (!fare) console.warn('[clock] ' + (shopId || 'the armed fare') + ' is not in the current plan - ' +
      'daily row only, no plan write-back');
    try {
      const rec = readDaily();
      if (rec && Array.isArray(rec.fares)) {
        const row = rec.fares.find(f => f && f.id === shopId);
        if (row) { row.clock_s = armed; writeDaily(rec); }
      }
    } catch (e) {}
    return armed;
  }
  win.__clockArm = armClock;

  function armPlan(plan, prevPlan, prevDeal) {
    state.lastPlan = plan;
    state.lastDeal = { shift: plan.shift, fares: plan.fares.length, fresh: plan.fresh, repeats: plan.repeats,
                       venueRepeats: plan.venueRepeats, drive_m: plan.drive_m };
    if (!plan.fares.length) { state.lastPlan = prevPlan; state.lastDeal = prevDeal; state.error = 'the generator dealt no fares'; return plan; }
    /* A REFUSAL LEAVES THE SHIFT WHERE IT WAS. Nothing below this point has run yet, so the
       chain still holds the door the player is driving to and the job still holds the fare.
       The only thing a refusal costs is the next shift, which is what was asked for. */
    const refuse = (why) => { state.error = why; state.replanned = false; state.lastPlan = prevPlan; state.lastDeal = prevDeal; return plan; };

    const chain = win.__cards && win.__cards.chain;
    const job = win.__job;
    /* 1. the chain's own door list for the new shift, and the position the walk order starts
       from. The chain's doors are the page's own objects, so they are looked up by id in the
       array the job layer already reads rather than rebuilt here. */
    if (chain && typeof chain.replan === 'function') {
      try {
        const ids = plan.fares.map(f => f.id);
        const byId = {};
        for (const d of (win.__doors || [])) if (d && d.id) byId[d.id] = d;
        const objs = ids.map(id => byId[id]).filter(Boolean);
        /* A PARTIAL LIST IS A REFUSAL, NOT A FALLBACK. Handing the chain bare id strings looked
           like graceful degradation and was the opposite: every d.id reads undefined on a
           string, so the chain marks every door served after the first card and stalls with the
           plate still naming a shop. The generator deals from doors the page already holds, so a
           missing one means the two lists have drifted apart, and the honest answer is to keep
           the shift the player is in. */
        if (objs.length !== ids.length) return refuse('replan: ' + (ids.length - objs.length) + ' of ' + ids.length + ' doors are not in the page');
        /* THE CHAIN CAN REFUSE THE LIST ITSELF, and it now does: anything that is not a list of
           objects carrying an id comes back false at the boundary instead of stalling later. */
        if (chain.replan(objs, playerPos()) === false) return refuse('replan: the chain would not take the list');
        state.replanned = 'doors';
      } catch (e) { state.error = 'replan: ' + (e && e.message); }
    } else { state.replanned = false; }
    /* 2. the job, in index's own order */
    if (job && typeof job.retarget === 'function') {
      const f1 = plan.fares[0];
      const shop = shiftLoop.shopFor(f1), drop = shiftLoop.dropFor(f1);
      try {
        job.retarget(shop);
        if (drop) job.setCustomer(drop);
        if (typeof job.setPatienceM === 'function') {
          /* THE METRES ARE THE DRIVEN ONES, NOT THE STRAIGHT LINE. job.carryMetres measures shop
             to drop as the crow flies: 139 m on Bora Bora, where the driven carry is 148.6 m.
             CORRECTED 26 Dec 2026: this comment used to end "- that gap made every fare 3 s
             shorter than its own card, 61 s against a card that says 64". THAT SENTENCE IS FALSE
             ON THESE BYTES and contradicts 123-126 above. A card never says 64: clock_s is not
             displayed anywhere (no reader of it survives in index.html), and the job's clock comes
             from patienceFor on the metres pinned below. The reason to pin the driven metres
             stands on its own - a clock priced on a distance the player cannot drive is a clock
             priced on a number he cannot reach - and it does not need the 61-against-64 story,
             which described a build where the job was also on clockFor. */
          /* IT RUNS LAST, SO IT IS THE CLOCK THAT STANDS. setPatience takes SECONDS and landed
             after setCustomer had measured the road at r 1.75 and priced the clock from it, which
             is why the road reached only the fares index arms without a pin. setPatienceM takes
             the METRES and the job prices the clock itself, so road, job and plate agree. It
             needs a job that exports setPatienceM. */
          job.setPatienceM(f1.carry_m);
        }
        /* ONE LAW, ONE NUMBER. The job is the only thing that knows the driven metres and the
           pavement on them, so once it has armed, its patience IS the fare's clock: it is written
           back onto the fare the deal handed out, which is the same object the shift record and
           any card read. clockFor above stays as the shape of the field before arming and can
           never survive an armed fare. */
        try { armClock(f1.id); } catch (e) {}
        state.jobArmed = { shop: shop.name, drop, carry: f1.carry_m };
      } catch (e) { state.error = 'retarget: ' + (e && e.message); }
    } else { state.jobArmed = null; }

    try { store.start({ plan, shiftIndex: plan.shift }); } catch (e) {}
    if (typeof win.__phase2Deal === 'function') { try { win.__phase2Deal(plan); } catch (e) {} }
    return plan;
  }

  function hookKeep(btn) {
    if (!btn || btn.__phase2Keep) return;
    btn.__phase2Keep = true;
    /* registered after shift.js's own listener, so the hot box is still bought and the chain
       is still reopened before the new shift replaces it */
    btn.addEventListener('click', () => { try { nextShift(); } catch (e) { state.error = String(e && e.message || e); } });
  }

  /* ---------- the shift card ---------- */
  function hookShift() {
    const sh = win.__shift;
    if (!sh || typeof sh.show !== 'function' || sh.__phase2Hooked) return false;
    const prev = sh.show.bind(sh);
    sh.show = (s) => {
      prev(s);
      try {
        const completed = state.shiftIndex;
        paintCard(s, completed);
        if (state.cardShownFor !== completed) {
          state.cardShownFor = completed;
          state.shiftIndex = completed + 1;
          writeNum('bandra.shift.index', state.shiftIndex);
        }
        hookKeep(doc && doc.querySelector ? doc.querySelector('.keep') : null);
      } catch (e) { state.error = String(e && e.message || e); }
    };
    sh.__phase2Hooked = true;
    return true;
  }

  /* ---------- the bill: the score ---------- */
  function hookBill() {
    const bill = win.__bill;
    if (!bill || typeof bill.show !== 'function' || bill.__phase2Hooked) return false;
    const prev = bill.show.bind(bill);
    bill.show = (b) => {
      prev(b);
      try {
        const added = Math.round((b && b.paid || 0) * rateFor(state.shiftIndex));
        state.score += added;
        writeNum(SCORE_KEY, state.score);
        state.handovers += 1;
        state.last = { paid: b && b.paid, added, shop: b && b.shop, dish: b && b.dish,
                       street: b && b.street, shift: state.shiftIndex, rate: rateFor(state.shiftIndex) };
        try { store.markServed(b && b.shop); } catch (e) {}
      } catch (e) { state.error = String(e && e.message || e); }
    };
    bill.__phase2Hooked = true;
    return true;
  }

  /* ---------- mount ---------- */
  /* THE HOOK RETRIES ON BOTH HOOKS, NOT ON ONE. hookShift fails while win.__shift is still
     unpublished - index publishes it after phase2 mounts - so a retry gated only on the bill
     left the shift unhooked on every boot where the bill was ready first: the card was then
     never painted, or painted late and the note was wiped. Which card a player got depended on
     poll timing. Retry until BOTH hooks are installed, and say so when either never lands. */
  let waited = 0;
  let saidInstalled = false;
  const hook = () => {
    const billReady = hookBill();
    const shiftReady = hookShift();
    if (billReady && shiftReady && !saidInstalled) { saidInstalled = true; console.log('[phase2] hooks installed: bill and shift'); }
    if (!billReady || !shiftReady) {
      if (waited < timeoutMs) { waited += pollMs; setTimeout(hook, pollMs); }
      else console.warn('[phase2] hooks NOT installed after ' + timeoutMs + 'ms - bill:', billReady, 'shift:', shiftReady);
    }
    state.mounted = true;
  };
  hook();

  /* a shift that was dealt and not finished continues, instead of silently restarting */
  try {
    const back = store.resume();
    if (back && back.remaining.length) {
      state.resumed = { shiftIndex: back.shiftIndex, served: back.served.length, left: back.remaining.length };
      if (typeof win.__phase2Deal === 'function') { try { win.__phase2Deal({ ...back.plan, fares: back.remaining, resumed: true }); } catch (e) {} }
    }
  } catch (e) {}

  /* the studio and the next agent both need a way to deal a shift without playing one */
  state.nextShift = nextShift;
  state.deadDoors = shiftLoop.DEAD_DOOR_HITS;   /* door id -> how many deals found no legal venue for it */
  state.paintCard = paintCard;
  /* THE DAILY, REACHABLE FROM THE PAGE. One entry point, one exit: startDaily() deals today's
     five fares from the spawn and arms them; the record it writes is the only thing a daily run
     leaves behind. */
  state.startDaily = startDaily;
  state.readDaily = readDaily;
  state.finishDaily = finishDaily;
  state.advanceDaily = advanceDaily;
  state.adoptDaily = adoptDaily;
  state.noteDailyClock = noteDailyClock;
  state.applyResumeElapsed = applyResumeElapsed;
  try { adoptDaily(); } catch (e) { state.error = 'adopt: ' + (e && e.message); }
  return state;
}

export { mountPhase2 };
