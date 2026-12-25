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
 *   ELCO IS THE ONE NO FARE REACHES IN EITHER DIRECTION: its nearest venue is Tavaa at 497.7 m,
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
   band at 497.7 m, and Maaji's is the one door that is not in this list at all.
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
const VENUES = [{"id":"BDR-055","name":"Dessertaria","stand":[235.83,218.9],"named":true,"street":"Linking Road"},{"id":"BDR-063","name":"Kuuraku","stand":[271.83,129.15],"named":true,"street":"Swami Vivekanand Road"},{"id":"BDR-064","name":"Seasee","stand":[271.98,124.12],"named":true,"street":"Swami Vivekanand Road"},{"id":"BDR-079","name":"Hakkasan","stand":[-12.49,150.53],"named":true,"street":"Waterfield Road"},{"id":"BDR-113","name":"Masa Bakery Bandra","stand":[253.49,-201.59],"named":true,"street":"36th Road"},{"id":"BDR-119","name":"Bombay Coffee House","stand":[20.0,-150.4],"named":true,"street":"Waterfield Road"},{"id":"BDR-125","name":"Doner Shack","stand":[23.7,-169.2],"named":true,"street":"Waterfield Road"},{"id":"BDR-127","name":"Eat Around the Corner","stand":[-179.87,-40.62],"named":true,"street":"24th Road"},{"id":"BDR-004","name":"ELCO","stand":[-142.97,679.83],"named":true,"street":"Hill Road"},{"id":"BDR-067","name":"Guru Kripa Pani Puri","stand":[200.41,126.05],"named":true,"street":"Linking Road"},{"id":"BDR-068","name":"Copper Chimney","stand":[199.14,120.29],"named":true,"street":"Linking Road"},{"id":"BDR-094","name":"Persian Darbar","stand":[231.4,207.21],"named":true,"street":"Linking Road"},{"id":"BDR-103","name":"Tavaa Restaurant","stand":[-219.35,263.81],"named":true,"street":"24th Road"},{"id":"BDR-108","name":"Bora Bora","stand":[-19.01,-17.99],"named":true,"street":"RK Patkar Marg"},{"id":"BDR-109","name":"GOH JIA TING","stand":[-22.65,-17.27],"named":true,"street":"RK Patkar Marg"},{"id":"BDR-198","name":"The Bar Stock Exchange","stand":[-44.52,-382.6],"named":true,"street":"33rd Road"},{"id":"BDR-235","name":"Vietnom Mumbai","stand":[-130.9,-431.03],"named":true,"street":"23rd Road"}];

/* driven metres, door -> venue */
const CARRY = {"BDR-055":{"BDR-004":663.2,"BDR-042":259.1,"BDR-063":127.7,"BDR-064":132.7,"BDR-067":107.8,"BDR-068":113.6,"BDR-079":279.0,"BDR-094":13.4,"BDR-103":493.1,"BDR-108":404.3,"BDR-109":407.8,"BDR-119":483.3,"BDR-127":548.9,"BDR-198":717.5,"BDR-235":802.1,"BDR-239":892.5,"BDR-242":895.9,"BDR-258":933.4,"BDR-260":937.9,"BDR-261":941.6,"BDR-267":957.8},"BDR-004":{"BDR-055":681.1,"BDR-063":778.5,"BDR-064":782.4,"BDR-079":591.7,"BDR-113":1106.3,"BDR-119":905.1,"BDR-125":926.6,"BDR-127":844.3,"BDR-067":722.9,"BDR-068":726.4,"BDR-094":688.1,"BDR-103":497.7,"BDR-108":777.3,"BDR-109":779.6,"BDR-198":1149},"BDR-042":{"BDR-055":265.3,"BDR-063":333.3,"BDR-064":340.7,"BDR-079":540.5,"BDR-113":697.5,"BDR-119":746.8,"BDR-125":759.8,"BDR-127":816.3,"BDR-004":640.8,"BDR-067":365.7,"BDR-068":371.7,"BDR-094":277.7,"BDR-103":691.5,"BDR-108":667.9,"BDR-109":672.6,"BDR-198":982.6,"BDR-235":1084.5},"BDR-067":{"BDR-055":110.1,"BDR-063":84.5,"BDR-064":84.8,"BDR-079":271,"BDR-113":396.9,"BDR-119":380.4,"BDR-125":394.1,"BDR-127":474,"BDR-004":719.4,"BDR-068":6,"BDR-094":91.2,"BDR-103":496.7,"BDR-108":312.4,"BDR-109":315.8,"BDR-198":616.3,"BDR-235":718.8},"BDR-068":{"BDR-055":114.2,"BDR-063":90,"BDR-064":90.5,"BDR-079":276.1,"BDR-113":390.5,"BDR-119":373.9,"BDR-125":388.1,"BDR-127":469.9,"BDR-004":724.7,"BDR-067":6,"BDR-094":97,"BDR-103":500.6,"BDR-108":306.3,"BDR-109":309.5,"BDR-198":609.8,"BDR-235":712.7},"BDR-094":{"BDR-055":13.9,"BDR-063":112.1,"BDR-064":115.9,"BDR-079":288.1,"BDR-113":487.1,"BDR-119":474.2,"BDR-125":488.6,"BDR-127":554.8,"BDR-004":681.4,"BDR-067":94,"BDR-068":100.4,"BDR-103":503.6,"BDR-108":406.9,"BDR-109":409.9,"BDR-198":711.1,"BDR-235":813.7},"BDR-103":{"BDR-055":514.2,"BDR-063":558.3,"BDR-064":559.9,"BDR-079":275.4,"BDR-113":808.9,"BDR-119":548,"BDR-125":570.6,"BDR-127":323.7,"BDR-004":494.2,"BDR-067":501.9,"BDR-068":507.2,"BDR-094":500.2,"BDR-108":417.7,"BDR-109":414,"BDR-198":727.4,"BDR-235":739.7},"BDR-108":{"BDR-055":413.6,"BDR-063":371.9,"BDR-064":368.6,"BDR-079":179.7,"BDR-113":411.2,"BDR-119":149,"BDR-125":169.7,"BDR-127":171,"BDR-004":766.4,"BDR-067":308.5,"BDR-068":303,"BDR-094":397.7,"BDR-103":415.6,"BDR-109":11.6,"BDR-198":402.9,"BDR-235":482.5},"BDR-109":{"BDR-055":416.1,"BDR-063":376.8,"BDR-064":372.1,"BDR-079":184.3,"BDR-113":412.4,"BDR-119":150.7,"BDR-125":171.7,"BDR-127":166.7,"BDR-004":770.5,"BDR-067":310.7,"BDR-068":307.9,"BDR-094":402.2,"BDR-103":412,"BDR-108":8.5,"BDR-198":403.7,"BDR-235":478.3},"BDR-198":{"BDR-055":725.5,"BDR-063":683.1,"BDR-064":678.4,"BDR-079":564.1,"BDR-113":396.7,"BDR-119":265.4,"BDR-125":248.8,"BDR-127":405.3,"BDR-004":1143.5,"BDR-067":616.3,"BDR-068":610.9,"BDR-094":707.5,"BDR-103":723.1,"BDR-108":406.3,"BDR-109":390.1,"BDR-235":133.3},"BDR-235":{"BDR-055":807.3,"BDR-063":779.7,"BDR-064":775.2,"BDR-079":634.9,"BDR-113":519.3,"BDR-119":342.9,"BDR-125":330.4,"BDR-127":411.3,"BDR-004":1223.8,"BDR-067":698.5,"BDR-068":710.6,"BDR-094":802.7,"BDR-103":734.2,"BDR-108":481.3,"BDR-109":469.7,"BDR-198":128.9},"BDR-239":{"BDR-055":926.6,"BDR-063":885.8,"BDR-064":882.3,"BDR-079":672.4,"BDR-113":688.3,"BDR-119":486.7,"BDR-125":469.8,"BDR-127":369.5,"BDR-004":1091.2,"BDR-067":813.2,"BDR-068":806.3,"BDR-094":907.9,"BDR-103":612.5,"BDR-108":514.2,"BDR-109":511.2,"BDR-198":394.7,"BDR-235":337.9},"BDR-242":{"BDR-055":932,"BDR-063":889.8,"BDR-064":886.3,"BDR-079":677.7,"BDR-113":693.8,"BDR-119":497.7,"BDR-125":473.7,"BDR-127":377.4,"BDR-004":1096.2,"BDR-067":818.6,"BDR-068":811.6,"BDR-094":913.3,"BDR-103":616.4,"BDR-108":519.5,"BDR-109":515,"BDR-198":389.9,"BDR-235":332.9},"BDR-258":{"BDR-055":954.4,"BDR-063":910.2,"BDR-064":916.7,"BDR-079":711.6,"BDR-113":683.9,"BDR-119":493.5,"BDR-125":461.4,"BDR-127":439.7,"BDR-004":1162.3,"BDR-067":844.6,"BDR-068":848.3,"BDR-094":940.7,"BDR-103":680.6,"BDR-108":549.9,"BDR-109":551.8,"BDR-198":350.7,"BDR-235":293.4},"BDR-260":{"BDR-055":961.7,"BDR-063":915.8,"BDR-064":921.5,"BDR-079":716.8,"BDR-113":691.2,"BDR-119":498.4,"BDR-125":467.6,"BDR-127":444.6,"BDR-004":1167.3,"BDR-067":852.3,"BDR-068":853.9,"BDR-094":945.9,"BDR-103":686.2,"BDR-108":556.2,"BDR-109":556.9,"BDR-198":352.7,"BDR-235":296.7},"BDR-261":{"BDR-055":964,"BDR-063":918.9,"BDR-064":924,"BDR-079":721.8,"BDR-113":693.5,"BDR-119":501,"BDR-125":470.9,"BDR-127":447.1,"BDR-004":1170,"BDR-067":854.6,"BDR-068":857.2,"BDR-094":950.8,"BDR-103":689.6,"BDR-108":559.5,"BDR-109":559.6,"BDR-198":349.7,"BDR-235":293.5},"BDR-267":{"BDR-055":982.5,"BDR-063":938.4,"BDR-064":939.7,"BDR-079":737,"BDR-113":712.3,"BDR-119":517.8,"BDR-125":490.3,"BDR-127":460.1,"BDR-004":1180.1,"BDR-067":872.2,"BDR-068":875.6,"BDR-094":966.4,"BDR-103":704.4,"BDR-108":579.6,"BDR-109":576.8,"BDR-198":351.2,"BDR-235":293.9},"BDR-063":{"BDR-055":127.2,"BDR-064":9.9,"BDR-079":338.9,"BDR-113":362.4,"BDR-119":450.1,"BDR-125":465.2,"BDR-127":550.4,"BDR-004":788.4,"BDR-067":86.4,"BDR-068":94.3,"BDR-094":114,"BDR-103":564.7,"BDR-108":378.1,"BDR-109":384.6,"BDR-198":685.2,"BDR-235":774.2},"BDR-064":{"BDR-055":133.9,"BDR-063":10.2,"BDR-079":343.8,"BDR-113":357.1,"BDR-119":444.8,"BDR-125":459.9,"BDR-127":545.1,"BDR-004":793.3,"BDR-067":91.3,"BDR-068":99.2,"BDR-094":120.7,"BDR-103":569.6,"BDR-108":372.8,"BDR-109":379.3,"BDR-198":679.8,"BDR-235":768.8},"BDR-079":{"BDR-055":300.5,"BDR-063":338.4,"BDR-064":343,"BDR-113":542.5,"BDR-119":316.2,"BDR-125":335.6,"BDR-127":303.1,"BDR-004":597.5,"BDR-067":277.6,"BDR-068":283,"BDR-094":292.5,"BDR-103":284.2,"BDR-108":180.7,"BDR-109":187.2,"BDR-198":566.5,"BDR-235":641.1},"BDR-119":{"BDR-055":491.4,"BDR-063":450,"BDR-064":444.3,"BDR-079":316.5,"BDR-113":266.4,"BDR-125":22.6,"BDR-127":267.6,"BDR-004":911.8,"BDR-067":384.9,"BDR-068":378.3,"BDR-094":480,"BDR-103":553.6,"BDR-108":151.3,"BDR-109":154.3,"BDR-198":269.9,"BDR-235":353.7},"BDR-127":{"BDR-055":567.5,"BDR-063":550.6,"BDR-064":545,"BDR-079":303.7,"BDR-113":523.3,"BDR-119":267.9,"BDR-125":281.3,"BDR-004":817.6,"BDR-067":476.8,"BDR-068":471.9,"BDR-094":557.8,"BDR-103":327.8,"BDR-108":175.7,"BDR-109":170.2,"BDR-198":411,"BDR-235":421.3}};

/* driven metres, venue -> door */
const TRANSIT = {"BDR-055":{"BDR-004":681.1,"BDR-042":265.3,"BDR-067":110.1,"BDR-068":114.2,"BDR-094":13.9,"BDR-103":514.2,"BDR-108":413.6,"BDR-109":416.1,"BDR-198":725.5,"BDR-235":807.3,"BDR-239":926.6,"BDR-242":932,"BDR-258":954.4,"BDR-260":961.7,"BDR-261":964,"BDR-267":982.5,"BDR-063":127.2,"BDR-064":133.9,"BDR-079":300.5,"BDR-119":491.4,"BDR-127":567.5},"BDR-063":{"BDR-004":778.5,"BDR-042":333.3,"BDR-067":84.5,"BDR-068":90,"BDR-094":112.1,"BDR-103":558.3,"BDR-108":371.9,"BDR-109":376.8,"BDR-198":683.1,"BDR-235":779.7,"BDR-239":885.8,"BDR-242":889.8,"BDR-258":910.2,"BDR-260":915.8,"BDR-261":918.9,"BDR-267":938.4,"BDR-064":10.2,"BDR-079":338.4,"BDR-119":450,"BDR-127":550.6},"BDR-064":{"BDR-004":782.4,"BDR-042":340.7,"BDR-067":84.8,"BDR-068":90.5,"BDR-094":115.9,"BDR-103":559.9,"BDR-108":368.6,"BDR-109":372.1,"BDR-198":678.4,"BDR-235":775.2,"BDR-239":882.3,"BDR-242":886.3,"BDR-258":916.7,"BDR-260":921.5,"BDR-261":924,"BDR-267":939.7,"BDR-063":9.9,"BDR-079":343,"BDR-119":444.3,"BDR-127":545},"BDR-079":{"BDR-004":591.7,"BDR-042":540.5,"BDR-067":271,"BDR-068":276.1,"BDR-094":288.1,"BDR-103":275.4,"BDR-108":179.7,"BDR-109":184.3,"BDR-198":564.1,"BDR-235":634.9,"BDR-239":672.4,"BDR-242":677.7,"BDR-258":711.6,"BDR-260":716.8,"BDR-261":721.8,"BDR-267":737,"BDR-063":338.9,"BDR-064":343.8,"BDR-119":316.5,"BDR-127":303.7},"BDR-113":{"BDR-004":1106.3,"BDR-042":697.5,"BDR-067":396.9,"BDR-068":390.5,"BDR-094":487.1,"BDR-103":808.9,"BDR-108":411.2,"BDR-109":412.4,"BDR-198":396.7,"BDR-235":519.3,"BDR-239":688.3,"BDR-242":693.8,"BDR-258":683.9,"BDR-260":691.2,"BDR-261":693.5,"BDR-267":712.3,"BDR-063":362.4,"BDR-064":357.1,"BDR-079":542.5,"BDR-119":266.4,"BDR-127":523.3},"BDR-119":{"BDR-004":905.1,"BDR-042":746.8,"BDR-067":380.4,"BDR-068":373.9,"BDR-094":474.2,"BDR-103":548,"BDR-108":149,"BDR-109":150.7,"BDR-198":265.4,"BDR-235":342.9,"BDR-239":486.7,"BDR-242":497.7,"BDR-258":493.5,"BDR-260":498.4,"BDR-261":501,"BDR-267":517.8,"BDR-063":450.1,"BDR-064":444.8,"BDR-079":316.2,"BDR-127":267.9},"BDR-125":{"BDR-004":926.6,"BDR-042":759.8,"BDR-067":394.1,"BDR-068":388.1,"BDR-094":488.6,"BDR-103":570.6,"BDR-108":169.7,"BDR-109":171.7,"BDR-198":248.8,"BDR-235":330.4,"BDR-239":469.8,"BDR-242":473.7,"BDR-258":461.4,"BDR-260":467.6,"BDR-261":470.9,"BDR-267":490.3,"BDR-063":465.2,"BDR-064":459.9,"BDR-079":335.6,"BDR-119":22.6,"BDR-127":281.3},"BDR-127":{"BDR-004":844.3,"BDR-042":816.3,"BDR-067":474,"BDR-068":469.9,"BDR-094":554.8,"BDR-103":323.7,"BDR-108":171,"BDR-109":166.7,"BDR-198":405.3,"BDR-235":411.3,"BDR-239":369.5,"BDR-242":377.4,"BDR-258":439.7,"BDR-260":444.6,"BDR-261":447.1,"BDR-267":460.1,"BDR-063":550.4,"BDR-064":545.1,"BDR-079":303.1,"BDR-119":267.6},"BDR-004":{"BDR-042":640.8,"BDR-067":719.4,"BDR-068":724.7,"BDR-094":681.4,"BDR-103":494.2,"BDR-108":766.4,"BDR-109":770.5,"BDR-198":1143.5,"BDR-235":1223.8,"BDR-239":1091.2,"BDR-242":1096.2,"BDR-258":1162.3,"BDR-260":1167.3,"BDR-261":1170,"BDR-267":1180.1,"BDR-063":788.4,"BDR-064":793.3,"BDR-079":597.5,"BDR-119":911.8,"BDR-127":817.6},"BDR-067":{"BDR-004":722.9,"BDR-042":365.7,"BDR-068":6,"BDR-094":94,"BDR-103":501.9,"BDR-108":308.5,"BDR-109":310.7,"BDR-198":616.3,"BDR-235":698.5,"BDR-239":813.2,"BDR-242":818.6,"BDR-258":844.6,"BDR-260":852.3,"BDR-261":854.6,"BDR-267":872.2,"BDR-063":86.4,"BDR-064":91.3,"BDR-079":277.6,"BDR-119":384.9,"BDR-127":476.8},"BDR-068":{"BDR-004":726.4,"BDR-042":371.7,"BDR-067":6,"BDR-094":100.4,"BDR-103":507.2,"BDR-108":303,"BDR-109":307.9,"BDR-198":610.9,"BDR-235":710.6,"BDR-239":806.3,"BDR-242":811.6,"BDR-258":848.3,"BDR-260":853.9,"BDR-261":857.2,"BDR-267":875.6,"BDR-063":94.3,"BDR-064":99.2,"BDR-079":283,"BDR-119":378.3,"BDR-127":471.9},"BDR-094":{"BDR-004":688.1,"BDR-042":277.7,"BDR-067":91.2,"BDR-068":97,"BDR-103":500.2,"BDR-108":397.7,"BDR-109":402.2,"BDR-198":707.5,"BDR-235":802.7,"BDR-239":907.9,"BDR-242":913.3,"BDR-258":940.7,"BDR-260":945.9,"BDR-261":950.8,"BDR-267":966.4,"BDR-063":114,"BDR-064":120.7,"BDR-079":292.5,"BDR-119":480,"BDR-127":557.8},"BDR-103":{"BDR-004":497.7,"BDR-042":691.5,"BDR-067":496.7,"BDR-068":500.6,"BDR-094":503.6,"BDR-108":415.6,"BDR-109":412,"BDR-198":723.1,"BDR-235":734.2,"BDR-239":612.5,"BDR-242":616.4,"BDR-258":680.6,"BDR-260":686.2,"BDR-261":689.6,"BDR-267":704.4,"BDR-063":564.7,"BDR-064":569.6,"BDR-079":284.2,"BDR-119":553.6,"BDR-127":327.8},"BDR-108":{"BDR-004":777.3,"BDR-042":667.9,"BDR-067":312.4,"BDR-068":306.3,"BDR-094":406.9,"BDR-103":417.7,"BDR-109":8.5,"BDR-198":406.3,"BDR-235":481.3,"BDR-239":514.2,"BDR-242":519.5,"BDR-258":549.9,"BDR-260":556.2,"BDR-261":559.5,"BDR-267":579.6,"BDR-063":378.1,"BDR-064":372.8,"BDR-079":180.7,"BDR-119":151.3,"BDR-127":175.7},"BDR-109":{"BDR-004":779.6,"BDR-042":672.6,"BDR-067":315.8,"BDR-068":309.5,"BDR-094":409.9,"BDR-103":414,"BDR-108":11.6,"BDR-198":390.1,"BDR-235":469.7,"BDR-239":511.2,"BDR-242":515,"BDR-258":551.8,"BDR-260":556.9,"BDR-261":559.6,"BDR-267":576.8,"BDR-063":384.6,"BDR-064":379.3,"BDR-079":187.2,"BDR-119":154.3,"BDR-127":170.2},"BDR-198":{"BDR-004":1149,"BDR-042":982.6,"BDR-067":616.3,"BDR-068":609.8,"BDR-094":711.1,"BDR-103":727.4,"BDR-108":402.9,"BDR-109":403.7,"BDR-235":128.9,"BDR-239":394.7,"BDR-242":389.9,"BDR-258":350.7,"BDR-260":352.7,"BDR-261":349.7,"BDR-267":351.2,"BDR-063":685.2,"BDR-064":679.8,"BDR-079":566.5,"BDR-119":269.9,"BDR-127":411},"BDR-235":{"BDR-042":1084.5,"BDR-067":718.8,"BDR-068":712.7,"BDR-094":813.7,"BDR-103":739.7,"BDR-108":482.5,"BDR-109":478.3,"BDR-198":133.3,"BDR-239":337.9,"BDR-242":332.9,"BDR-258":293.4,"BDR-260":296.7,"BDR-261":293.5,"BDR-267":293.9,"BDR-063":774.2,"BDR-064":768.8,"BDR-079":641.1,"BDR-119":353.7,"BDR-127":421.3}};

/* driven metres, spawn -> door, for the very first shift only */
const SPAWN_TO_DOOR = {"BDR-004":766.4,"BDR-042":648,"BDR-067":289.4,"BDR-068":283,"BDR-094":382.8,"BDR-103":431.6,"BDR-108":16.8,"BDR-109":20.8,"BDR-198":395.6,"BDR-235":472.4,"BDR-239":527,"BDR-242":530.6,"BDR-258":558.6,"BDR-260":564.6,"BDR-261":567.6,"BDR-267":586.2,"BDR-063":378.5,"BDR-064":372.8,"BDR-079":214,"BDR-119":108.7,"BDR-127":202.7,"BDR-055":393.4};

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
 * Tavaa at 497.7 m, past even the late ceiling. */
/* clock_s, computed by clockFor() below and carried on every fare, IS NOT DISPLAYED. The plate
   and the bill both print the job's own limit, derived by job.applyPatience() from the real
   carry; clock_s never reaches the glass. It is left in place because removing it risks a
   regression for no visible gain - but do not read it as the number a player gets. */
/* THE EARLY CEILING IS 378, NOT 340. At 340 every one of the six 16th Road cards had exactly one
   reachable venue; at 378 each has exactly two and none is stranded - the binding card is Tamari at
   377.4, which is why the edge is 378 and not 377.4: a band edge six tenths of a metre from a real
   value is a trap for whoever rounds it next. */
const BAND = { early: [60, 378], late: [60, 450], widensAtShift: 3 };
/* A VENUE IS NOT DEALT IF ITS CHEAPEST PAIR IS STILL FAR. Masa Bakery Bandra's only valid
 * pair is a 406.8 m carry, so a shift that ends there opens 387.8 m from the nearest door
 * that can serve - the worst opening in the game by more than 200 m. Every other venue is
 * 178.6 m or better. The threshold is the number that keeps the worst opening under 200 m. */
const VENUE_CHEAPEST_MAX = 350;
const SHIFT_LEN = 5;
const CLOCK = { pace: 3.85, overhead: 25, floor: 60 };

const bandFor = (shiftIndex) => (shiftIndex >= BAND.widensAtShift ? BAND.late : BAND.early);
const clockFor = (carryM) => Math.max(CLOCK.floor, Math.round(carryM / CLOCK.pace + CLOCK.overhead));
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
function deal({ from = null, served = [], shiftIndex = 1, freshBonus = 250, len = SHIFT_LEN, recentVenues = [] } = {}) {
  const band = bandFor(shiftIndex);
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
    let first = null, v = null;
    for (const x of firstCands) {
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
      clock_s: clockFor(v.carry), line: lineFor(v.venue), fresh: !servedSet.has(first.d.id),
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
    for (const cand of cands) {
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
      clock_s: clockFor(chosen.carry),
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
 * ceiling (ELCO, 497.7 m to Tavaa) cannot be dealt to or from either. */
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
    if (anyPaid && !state.score && paidSum) state.score = paidSum;
    const plan = state.lastPlan;
    const rows = plan
      ? shiftLoop.cardRows({ fares: plan.fares, shiftIndex: done, score: anyPaid ? state.score : null, nextRate: rateFor(done + 1) })
      : { headline: shiftLoop.headlineFromStreets(shiftLoop.streetsFromLedger(s && s.fares)),
          streetsLine: shiftLoop.streetsFromLedger(s && s.fares).join(' \u00b7 '),
          /* NOT "SCORE" ANY MORE. The card now prints a score out of 1000 as its own block, and
             two rows labelled SCORE on one card is two numbers for one player - the defect this
             build exists to remove. This row is the money he has banked across every shift, so
             it says so. */
          score: anyPaid ? 'EARNED ALL TIME \u20b9' + state.score : null,
          next: 'NEXT SHIFT PAYS x' + rateFor(done + 1).toFixed(2),
          note: null };

    const hl = cardEl.children[1];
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
    const note = cardEl.querySelector('.note');
    if (note) {
      const coldCount = (((s && s.fares) || []).filter(f => f && f.cold).length);
      const base = 'each shift pays more than the last. the cards you are missing are out on the street.';
      note.innerHTML = coldCount
        ? base + '<br><span style="color:#8f2f24">' + COLD_NOTE(coldCount) + '</span>'
        : base;
    }

    /* SCORE and NEXT SHIFT PAYS under the total */
    let row = cardEl.querySelector('.p2shift');
    if (!row) {
      row = doc.createElement('div');
      row.className = 'p2shift';
      row.style.cssText = 'display:flex;justify-content:space-between;margin-top:6px;font:800 11px/1.3 system-ui,sans-serif;letter-spacing:.06em;color:#6b6255';
      row.innerHTML = '<span></span><span></span>';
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
    rec.score = score; rec.parts = parts; rec.finishedAt = Date.now(); rec.results = results || [];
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
      /* THE DAY'S POSITION IS PERSISTED WITH ITS RECORD, so a reload can put the player back on
         the fare he was on instead of on a record that can never be finished. */
      try { const rec = readDaily(); if (rec && rec.day === d.day) { rec.idx = i; writeDaily(rec); } } catch (e) {}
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
    state.daily = { day: rec.day, active: true, idx: (typeof rec.idx === 'number' ? rec.idx : 0),
                    plan: { fares: rec.fares || [], shift: rec.day }, results: rec.results || [],
                    startedAt: rec.startedAt, adopted: true };
    win.__daily = state.daily;
    armDailyFare(state.daily.idx);
    return { adopted: true, day: rec.day, idx: state.daily.idx };
  }

  function startDaily() {
    const day = dayNumber();
    /* A FINISHED DAY CANNOT BE REPLAYED BY PRESSING THE DOOR AGAIN. It re-dealt and overwrote the
       record with parts:null score:null, so a second call erased a finished day - the same start
       with no end the writer was added to prevent, this time from the door. */
    { const prev = readDaily();
      if (prev && prev.day === day && prev.finishedAt) return { ok: false, why: 'today is already played', day }; }
    const plan = shiftLoop.deal({ from: SPAWN(), served: [], shiftIndex: day, recentVenues: [] });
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
                 parts: null, score: null, startedAt: state.daily.startedAt, finishedAt: null });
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
             to drop as the crow flies: 139 m on Bora Bora, where the driven carry is 148.6 m, and
             that gap made every fare 3 s shorter than its own card - 61 s against a card that says
             64 - so a player who drove exactly what the card promised could still lose the fare.
             The plan's carry_m is the driven metres the card's clock was computed from. */
          /* IT RUNS LAST, SO IT IS THE CLOCK THAT STANDS. setPatience takes SECONDS and landed
             after setCustomer had measured the road at r 1.75 and priced the clock from it, which
             is why the road reached only the fares index arms without a pin. setPatienceM takes
             the METRES and the job prices the clock itself, so road, job and plate agree. It
             needs a job that exports setPatienceM. */
          job.setPatienceM(f1.carry_m);
        }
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
  let waited = 0;
  const hook = () => {
    const billReady = hookBill();
    hookShift();
    if (!billReady && waited < timeoutMs) { waited += pollMs; setTimeout(hook, pollMs); }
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
  try { adoptDaily(); } catch (e) { state.error = 'adopt: ' + (e && e.message); }
  return state;
}

export { mountPhase2 };
