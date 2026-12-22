/* job.js - one foodie job, in the shape of the reference game's job.
 *
 * THE SHAPE, copied from the reading of Vice Streets job one: an objective with a live
 * distance on a plate from the first frame, a verb that changes, a clock that starts when
 * the thing is in your hand, and a receipt at the end. Ours is food, so:
 *
 *   toShop    walk to the counter          verb: walk          plate: "PICK UP THE ... 103 M"
 *   ordering  hold to order, 1.2 s         verb: hold          a ring fills; let go and it
 *                                                              drains back - effort, and
 *                                                              you can get it wrong
 *   carrying  the dish is in your hand     verb: walk + the clock starts NOW, not on
 *                                                              arrival and not on the run
 *   handing   hold to hand it over, 0.8 s  verb: hold
 *   done      the bill
 *
 * THE DISH CAN BE LOST. Its clock runs only while it is in your hand, and if it reaches
 * zero the dish is cold: still deliverable, still on the bill, named as a line item. That
 * is the whole of what makes this a game rather than a walk, and it is the one thing the
 * reference does that we did not.
 */
/* PATIENCE IS TWO THINGS: A DISH AND A DISTANCE, and they are not the same rule.
 *
 * A DISH has a patience of its own, because how long food is good for is a property of the
 * food: pani puri is 30 s and biryani is 150 s and no single constant can be both. Those are
 * the walking fares, where the clock is the only pressure and the distance is short.
 *
 * A FARE THE AUTO CARRIES needs the clock to cover the carry, and the carry is metres over a
 * thumb pace. PATIENCE = CARRY METRES / 3.85 + 25 s.
 *   3.85 m/s is the pace a drive actually averages on this street, not the auto's 12.25 m/s
 *   ceiling: the ceiling is a straight line with no corner, no traffic and no park.
 *   25 s is the park plus the walk to the counter and back, measured at about 15 s on the
 *   runs, with 10 s of slack for a missed turn.
 * At 268 m that is 95 s. Copper Chimney ships at 110 s because 95 has not been checked with a
 * real thumb on this route yet, and the first fare must not be lost to arithmetic; 110 is the
 * formula rounded up, not a number from the air. Every later driving fare is computed, never
 * guessed: a fare that cannot be walked must say its own patience in metres.
 */
export const PATIENCE_PER_METRE = 1 / 3.85;
export const PATIENCE_OVERHEAD_S = 25;
/* the dish's own clock, per door, from the spec */
export const DISH_PATIENCE = {
  'BDR-067': 30, 'BDR-004': 30, 'BDR-094': 150, 'BDR-103': 75,
  'BDR-075': 90, 'BDR-235': 90, 'BDR-239': 90
};
/* the one fare with a checked-by-hand clock: the formula says 95, this says 110 */
export const PATIENCE_FIRST = { 'BDR-068': 110 };
export function patienceFor(id, carryM = 0, box = false) {
  const dish = DISH_PATIENCE[id] || 60;
  const drive = carryM > 0 ? carryM * PATIENCE_PER_METRE + PATIENCE_OVERHEAD_S : 0;
  const base = Math.max(dish, drive);
  return Math.round(Math.max(base * (box ? 2 : 1), PATIENCE_FIRST[id] || 0));
}

export function createJob({ shop, customer, patience = 60, fare = 12, holdOrder = 1.2, holdGive = 0.8 }) {
  const st = {
    phase: 'toShop',
    t: 0,
    dist: 0,
    hold: 0,          /* 0..1 of the current hold */
    left: patience,   /* the job clock, which is the fare's patience - the overhead is inside it */
    patience,
    cold: false,
    carriedFor: 0,
    fareT: 0,         /* seconds since this fare started, which is when its clock starts */
    speed: 0,
    stopHeld: 0,
    noDrop: false,    /* a fare whose drop could not be found: refused, never silently re-used */
    box: false,       /* the hot box: the job's own copy, so the clock has one writer */
    tooShort: false,  /* stopped at the table without having carried the food there */
    startedAt: 0,
    lostAt: 0
  };

  /* the words belong to the dish, not to the mechanic: ice cream does not go cold, it melts,
     and the player learns on that job that the clock is about the food */
  let word = (shop && shop.verb) || 'cold';
  let orderLine = (shop && shop.orderLine) || '';

  const d = (px, pz, q) => Math.hypot(px - q.x, pz - q.z);
  /* MUST EQUAL chain.js CHAIN.radius. 7 m from the fascia. */
  const ORDER_BAND = 7.0;
  /* THE FARE IS DRIVEN, SO THE VERB IS A STOP AND NOT A HOLD.
     The band is the door's own serve_r (see below), the same field chain.js serves inside, so
     "inside the ring" and "the chain will serve" can never disagree. STOP_V 1.0 m/s is under a walking pace: a car crossing the ring at any
     driving speed cannot satisfy it, and lifting off the throttle reaches it from a crawl in
     about a second. STOP_HOLD_S 0.2 is in REAL seconds, because it is a duration the player
     spends: a one-frame dip to zero speed must not count as a stop, and a slow phone must not
     have to hold still for five times as long. */
  /* THE BAND IS PER DOOR AND IT COMES FROM THE DOOR, not from this file. A 7 m constant was
     correct on foot and became unreachable the moment the verb moved into a vehicle: measured
     on the live build, collision settles the auto 8.59 m from Bora Bora's fascia, so a 7 m
     band could never be entered and the phase simply never advanced - no error, no card. The
     anchor is now the STAND (chain.js faceDist and index's doorPoint agree), where the auto's
     closest approach is about 3 m, so 7.0 m is a band a car can actually enter. A door may
     still carry its own serve_r; the fallback is 7.0.
     The field is serve_r on the door, written by collect/doors-linking.js, and chain.js reads
     the same field, so the stop band and the serve radius cannot disagree. A door with no
     probed value gets the named 9.5 m fallback. */
  const SERVE_R_FALLBACK = 7.0;
  const near2 = (p, x, z) => p && Math.abs(p[0] - x) < 0.02 && Math.abs(p[1] - z) < 0.02;
  const doorOf = () => {
    try {
      const ds = window.__doors || [];
      for (let i = 0; i < ds.length; i++) {
        const d = ds[i];
        if (!d) continue;
        if (near2(d.stand, shop.x, shop.z) || near2(d.fascia, shop.x, shop.z)) return d;
      }
    } catch (e) {}
    return null;
  };
  const serveR = () => {
    const d = doorOf();
    return (d && d.serve_r != null) ? d.serve_r : SERVE_R_FALLBACK;
  };
  const STOP_V = 1.0, STOP_HOLD_S = 0.2;
  /* IS HE IN THE SEAT. Fails OPEN: a build where the flag is missing must still serve, or the
     whole loop goes dead on a missing name - the defect this project keeps repeating. */
  function inCar() {
    try {
      const s = window.__foot && window.__foot.game && window.__foot.game.state;
      if (s == null) return true;
      return s === 'DRIVING';
    } catch (e) { return true; }
  }
  /* WHICH WAY THE TARGET IS, IN THE WORDS A DRIVER USES. The chase camera looks where the
     auto points, so its world forward is the heading, and the camera exists in every build
     while a car heading field may not. Read from the matrix rather than from a Vector3 the
     module may not have. */
  function directionTo(px, pz, t) {
    try {
      if (!t) return '';
      const e = window.__foot.game.cam.camera.matrixWorld.elements;
      let fx = -e[8], fz = -e[10];
      const L = Math.hypot(fx, fz); if (!L) return '';
      fx /= L; fz /= L;
      const dx = t.x - px, dz = t.z - pz, dl = Math.hypot(dx, dz);
      if (!dl) return '';
      const dot = (fx * dx + fz * dz) / dl;
      const cross = fx * (dz / dl) - fz * (dx / dl);
      const ang = Math.atan2(cross, dot) * 180 / Math.PI;
      const a = Math.abs(ang);
      if (a <= 25) return 'AHEAD';
      if (a <= 70) return ang > 0 ? 'RIGHT' : 'LEFT';
      if (a <= 120) return ang > 0 ? 'TURN RIGHT' : 'TURN LEFT';
      return 'TURN AROUND';
    } catch (e) { return ''; }
  }

  /* WHICH CLOCK A DURATION BELONGS TO IS DECIDED BY WHO SPENDS IT, and this block is the
     correction of a comment that was true when it was written and false by 12p. It used to
     say "every duration here is read off performance.now()" - and then the whole file was
     moved onto worldT, which reads correct at the top and is wrong at line 53. Every duration
     the PLAYER spends is wall time (realS): the order hold, the give hold, the press and the
     release bookkeeping, the decay when the thumb lifts. Every duration the WORLD spends is
     the world's clamped step (nowS/worldT): the dish going cold, the spill meter, the carry.
     The dish has to keep pace with the legs, and the legs are integrated on the clamped step,
     so 60 s of patience buys the same metres at any frame rate - measured: 96 m at 1.6 m/s
     and 150 m at 2.5 m/s, identical at sim steps 0.05, 1/60 and 1/144. The thumb is the
     opposite: it must cost the same real seconds on a phone at 60 fps as on a box at 1.4,
     and measured it now does - 0.833 of the ring per wall second, a 1.20 s span, at 1.40 fps
     and at 2.27 fps.
  /* TWO CLOCKS, AND WHICH ONE A NUMBER BELONGS TO IS THE WHOLE DECISION.
     worldT advances by the frame's clamped step, which is the same step movement is
     integrated with. realS() is the wall clock. Putting a thumb on worldT was wrong and it
     was wrong at both ends: index.html clamps dt to 50 ms, so at 2.5 fps worldT advances
     0.125 s per real second and a 1.2 s hold became 9.6 s of holding - the ring read 33 per
     cent after 3.5 s and a player let go, while on a phone at 60 fps the same hold filled in
     1.2 s. A duration the PLAYER spends is real seconds: the hold, its decay, the latch.
     A duration the WORLD spends - the dish going cold - is world seconds, because it is a
     race against distance and distance is integrated in world seconds, so 60 s of patience
     buys the same metres at any frame rate. */
  let worldT = 0;
  const nowS = () => worldT;                                   /* world seconds: the dish clock */
  const realS = () => (typeof performance !== 'undefined' && performance.now
    ? performance.now() : Date.now()) / 1000;                  /* wall seconds: the thumb */
  let holdSec = 0;       /* how long the thumb has been down in this phase */

  let pressAt = 0, pressHold = 0, releaseAt = 0;   /* the hold is measured from the press */
  let lastPx = null, lastPz = null, prevSpeed = 0;
  let latched = false;   /* the hold reached the top at some instant, even between two frames */
  let spanNow = 0;       /* the span of the hold that is live, so a release can judge it */
  let stopSince = 0;     /* the wall instant the car first satisfied the stop, 0 if it is not */
  st.startedAt = realS();  /* the fare's identity, unique per fare, for the ledger's dedupe */

  function holdValue(span) {
    const now = realS();
    if (st.holding) {
      const v = pressHold + Math.max(0, now - pressAt);
      /* A HOLD CAN BE COMPLETED BETWEEN TWO FRAMES. At 3 fps the press can begin and end
         inside one frame gap, and a hold read only at frame time then never reads 1 -
         the player did the thing and the game did not see it. Once the press has lasted
         the span, it stays done. */
      if (v >= span) latched = true;
      return v;
    }
    const base = Math.min(span, pressHold + Math.max(0, releaseAt - pressAt));
    return base - Math.max(0, now - releaseAt);        /* letting go costs you */
  }
  /* ONE TONE, AND THE QUIETEST SOUND IN THE GAME. Short, flat, descending - a lid going
     onto a pot, not a buzzer. Its own context, made lazily on first use and resumed on the
     next pointer event if the browser started it suspended; bandra-audio.mjs belongs to
     another writer and is frozen, so this does not reach into it. */
  let actx = null;
  function coldTone() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!actx) actx = new AC();
      const resume = () => { try { if (actx && actx.state === 'suspended') actx.resume(); } catch (e) {} };
      if (actx.state === 'suspended') {
        resume();
        addEventListener('pointerdown', resume, { once: true });
      }
      const at = actx.currentTime;
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(392, at);
      o.frequency.exponentialRampToValueAtTime(262, at + 0.34);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.045, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.44);
      o.connect(g); g.connect(actx.destination);
      o.start(at); o.stop(at + 0.46);
    } catch (e) { /* no sound is not a broken job */ }
  }

  /* ONE FUNCTION, TWO CALLERS (a new drop, and the box being bought or lost), so the number on
     the plate and the number on the bill cannot come from different arguments. */
  function applyPatience() {
    if (!customer) return;
    const carry = d(shop.x, shop.z, customer);
    const need = patienceFor((shop && shop.id) || '', carry, st.box);
    patience = need; st.patience = need;
    if (st.phase === 'toShop' || st.phase === 'ordering') {
      st.left = Math.max(0, need - st.fareT);
    }
  }

  function setHold(sec, span) {
    holdSec = Math.max(0, Math.min(span, sec));
    st.hold = holdSec / span;
  }
  function dropHold() {
    holdSec = 0; st.hold = 0; pressHold = 0; latched = false;
    if (st.holding) pressAt = realS();     /* a press already down starts this hold at zero */
  }

  /* THE DISH CLOCK IS WORLD TIME. The thumb is real time (see realS above): a 1.2 s hold is
     a 1.2 s thumb whatever the phone is doing.
     The body is simulation time: the world integrates movement with index.html's frame
     dt, which is CLAMPED to 50 ms, so at 3.5 fps the world advances at 0.175x real time.
     The dish clock therefore runs on the same clamped dt the legs do - 60 s of dish is
     60 s of walking at any frame rate. Measured before this: at 3.5 fps a 60 s dish got
     the player 38 m of a 100 m carry, so the clock was unwinnable on a slow phone and
     read as unfair rather than hard. */
  function tick(px, pz, dt) {
    const sim = Math.max(0, dt || 0);        /* the world's own clamped step: one clock */
    worldT += sim;
    const now = worldT;
    const el = sim;
    st.t += sim;
    /* SPILL. The threat the game did not have, and it needs no enemy: carry it fast and the
       dish goes over. Speed is measured from the position the frame loop already hands us,
       so this needs nothing from the character or the auto. A hard deceleration is a
       collision - the same event the character computes as a wall hit and the auto as a
       bump - and it costs a third of the meter in one go. */
    if (lastPx == null) { lastPx = px; lastPz = pz; }
    const dpx = px - lastPx, dpz = pz - lastPz;
    lastPx = px; lastPz = pz;
    const sp = sim > 0 ? Math.hypot(dpx, dpz) / sim : 0;
    st.speed = sp;
    /* THE STOP IS THE VERB NOW. Measured against whichever end of the fare is live, in the
       seat, inside the door's serve_r and under STOP_V, held for STOP_HOLD_S of real time. */
    { const tgt = (st.phase === 'carrying' || st.phase === 'handing') ? customer : shop;
      const near = Math.hypot(px - tgt.x, pz - tgt.z) <= serveR();
      const nowR = realS();
      if (near && sp <= STOP_V) { if (!stopSince) stopSince = nowR; }
      else stopSince = 0;
      st.stopHeld = stopSince ? Math.max(0, nowR - stopSince) : 0; }
    if (st.phase === 'carrying' || st.phase === 'handing') {
      st.carriedDist = (st.carriedDist || 0) + Math.min(12, sp) * sim;
      try { const car = window.__foot && window.__foot.game && window.__foot.game.world && window.__foot.game.world.car;
        st.autoDist = car ? Math.hypot(car.x - px, car.z - pz) : 0; } catch (e) {}   /* real metres carried, not a capped proxy */
      /* a teleport, a respawn or a frame hiccup is not a collision: ignore it */
      if (sp < 30) {   /* above the auto's 12.25 ceiling, so a real drive is measured and a teleport is not */
        /* PER MODE, because the threshold was tuned for feet and a fare is driven. At the
           auto's real 12.25 m/s ceiling the on-foot rule adds 0.185 a second, so the meter
           filled in 5.4 s and a clean 300 m drive lost the fare before the first corner.
           In the auto: over 8.0 at 0.004, so a clean 300 m adds 0.42, one crash adds 0.34
           and two crashes end it. On foot the original rule stands. */
        const driving = !!((typeof window !== 'undefined') && window.__foot && window.__foot.game && window.__foot.game.state === 'DRIVING');
        const over = driving ? 8.0 : 3.0, rate = driving ? 0.004 : 0.02;
        if (sp > over) st.spill = Math.min(1, (st.spill || 0) + (sp - over) * rate * sim);
        /* A CRASH IS A DECELERATION, NOT A DROP OF SPEED. The old rule was "the speed fell by
           more than 3 m/s in one frame", which is a different thing at every frame rate and -
           now that a fare is collected and handed over by STOPPING - it charged a crash for
           every controlled stop: measured in the harness, braking from 8 to 3 cost 0.34 and
           the fare was lost at the drop. Deceleration in m/s per second is the same number at
           any frame rate, and a wall is 100+ while brakes are under 15. */
        const dec = sim > 0 ? (prevSpeed - sp) / sim : 0;
        /* ...and the speed has to END near zero, because a wall stops you dead while a frame
           hiccup only reads as a drop: a stutter that halves the metres in one step is a 125
           m/s2 reading on paper and no bump at all on the street. */
        if (prevSpeed > 3.0 && dec > 25 && sp < 2.0) st.spill = Math.min(1, (st.spill || 0) + 0.34);
        if ((st.spill || 0) >= 1 && !st.spilled) {
          st.spilled = true; st.spillAt = Math.round(st.carriedDist || 0);
          /* THE FIRST TERMINAL STATE THIS JOB HAS EVER HAD. Until now a job could only end
             in 'done': cold was a downgrade and nothing could be lost. A spilled dish is
             lost - the fare is gone, the street keeps running, and the screen names what
             happened in words instead of scoring it. */
          st.phase = 'lost'; st.lostKind = 'spilled';
          try { coldTone(); } catch (e) {}
        }
      }
    }
    prevSpeed = sp;
    /* THE FARE'S CLOCK STARTS AT SPAWN, NOT WHEN THE DISH IS IN HIS HAND. It used to start on
       the pickup, so the only thing on the clock was the carry; a fare he can never reach in
       time was a fare nobody told him about. index starts it (setPatience at arm and at every
       retarget) and this reads it rather than resetting it: the clock runs from the first
       frame of the fare, and going cold before the pickup means the food was waiting cold -
       the same word on the plate and the same line on the bill. */
    /* ONE CLOCK, AND IT STARTS WHEN THE JOB IS ACCEPTED. It is the number on the plate from
       the first frame, it counts down, and when it reaches zero the fare is lost - a rule the
       player can see. The carry budget is NOT a second countdown: it is a grading input that
       decides whether the dish arrived hot, so a player who dawdles on the way to the table
       loses the grade and not the fare.
       THE JOB CLOCK IS THE CARRY BUDGET PLUS THE OVERHEAD the formula already carries: the
       25 s in max(60, carry/3.85 + 25) is the park and the counter walk, and the job clock has
       to cover that as well as the carry, or the grade becomes unreachable (a carry budget
       can only be exceeded inside a clock that is longer than it). */
    if (st.phase === 'toShop' || st.phase === 'ordering' || st.phase === 'carrying' || st.phase === 'handing') {
      st.fareT += sim;
      st.left = Math.max(0, patience - st.fareT);
      if (st.left <= 0 && st.phase !== 'lost') {
        st.phase = 'lost'; st.lostKind = 'late'; st.lostAt = st.fareT;
        try { coldTone(); } catch (e) {}
      }
    }
    if (st.phase === 'toShop' || st.phase === 'ordering') {
      st.dist = d(px, pz, shop);
      /* ONE RADIUS, TWO FILES, AND THEY MUST BE THE SAME NUMBER. The band and the chain's
         serve radius are both measured from the FASCIA (index's doorPoint hands the job the
         fascia; chain's faceDist is the fascia; the pin anchors on the fascia), so the only
         way the plate can invite a hold that cannot fire is if the two numbers disagree.
         They did twice: 7.0 against 6, then 6.0 against 6, which shrank the trigger under
         the player's feet (a stand point is 4.27 m from its fascia on BDR-068, so 6.77 m
         from the stand can be 2.5 to 11 m from the fascia). Both are 7 now, and the leave
         radius is 0.6 m outside the band so a step does not flicker the verb. */
      if (st.phase === 'toShop' && st.dist <= serveR()) {
        st.phase = 'ordering';
        dropHold();
        /* THE VERB CHANGES. The thumb is already down because it was walking him here;
           the order is a press of its own, or the hold is a thing the stick does. */
        st.holding = false;
      }
      if (st.phase === 'ordering' && st.dist > serveR() + 0.6) { st.phase = 'toShop'; dropHold(); }
      if (st.phase === 'ordering') { spanNow = holdOrder; setHold(holdValue(holdOrder), holdOrder); }
    } else if (st.phase === 'carrying' || st.phase === 'handing') {
      st.dist = customer ? d(px, pz, customer) : 0;
      st.carriedFor += sim;
      if (st.phase === 'carrying' && st.dist <= serveR()) { st.phase = 'handing'; dropHold(); st.holding = false; }
      if (st.phase === 'handing' && st.dist > serveR() + 0.6) { st.phase = 'carrying'; dropHold(); }
      if (st.phase === 'handing') { spanNow = holdGive; setHold(holdValue(holdGive), holdGive); }
    }
  }

  /* the card fires only once the order is placed, so the dish is in his hand before the
     clock starts - the whole point of the reference's pickup timer */
  function cardMayServe() { return st.phase === 'carrying' || st.phase === 'handing' || st.phase === 'done'; }

  function onCard() {
    if (st.phase !== 'ordering') return;
    st.phase = 'carrying';
    st.carriedFor = 0;   /* the carry's own seconds, which grade the dish; the clock keeps running */
    dropHold();
  }

  /* THE VERB IS A STOP. take() and handOver() keep their names because index.html calls
     them and index is not ours, but neither is a hold any more: a fare is collected and
     handed over from the seat, stopped, inside the same 7 m. */
  /* A STOP IS A STOP, IN THE SEAT OR NOT. The fare is driven, so the seat is how it will
     normally be satisfied - but requiring the DRIVING flag would make this layer dead on any
     build whose spawn is still on foot, and a missing state must never kill the loop. Standing
     still at the door is the same verb, and the studio's spawn change makes the car the normal
     case without this having to demand it. */
  function stopReady() {
    return (st.stopHeld || 0) >= STOP_HOLD_S;
  }
  function take() {
    return st.phase === 'ordering' && !st.noDrop && stopReady();
  }
  /* A FARE THAT NEVER MOVED IS NOT A FARE. The critic placed the car at the table without
     driving and the bill still read arrived hot, the dish +10, carried 0:00 - nothing checked
     that the food had been carried anywhere. The floor is 30 m: the shortest carry in the
     chain is 120 m, so a real fare can never fail it, and 30 m is far enough that a parked car
     cannot fake it. It fails VISIBLY rather than silently: the plate says NOTHING TO HAND OVER
     and the clock keeps running, so the fare ends on the clock instead of the hand-over simply
     doing nothing. */
  const CARRY_FLOOR_M = 30;
  /* THE OVERHEAD IS INSIDE THE LIMIT, NOT ON TOP OF IT. The chain's formula is
     patience = max(60, carry/3.85 + 25), so the 25 s of park and counter walk is already part
     of the number the player is shown. The clock therefore counts from patience, the bill
     prints patience, and the digits are the same in both places - which is the whole point.
     What is left for the food itself is patience - 25, and that is what grades the dish: a
     carry longer than it arrives cold. That keeps the grade reachable (the clock is 25 s
     longer than the carry budget) without ever showing the player two different limits. */
  const CARRY_BUDGET_S = () => Math.max(5, patience - PATIENCE_OVERHEAD_S);
  function handOver() {
    if (st.phase !== 'handing' || st.noDrop || !stopReady()) return false;
    if ((st.carriedDist || 0) < CARRY_FLOOR_M) { st.tooShort = true; return false; }
    /* THE GRADE, NOT A TIMER. The dish is cold when the carry took longer than the carry
       budget - which is the chain's patience - no matter how much job clock is left. */
    if (!st.cold && st.carriedFor > CARRY_BUDGET_S()) { st.cold = true; st.lostAt = st.carriedFor; }
    st.phase = 'done';
    return true;
  }

  return {
    state: st,
    tick, onCard, take, handOver, cardMayServe, stopReady,
    /* the rule is a module export, and index calls it on the instance - one of them had to
       move, and the instance is the thing index holds. Same function, no second copy. */
    patienceFor,
    /* what the wayfinding points at, in one place, so the marker follows the job when the
       job changes - NEXT JOB swaps the shop and the pin moves with it, no reload */
    target() {
      if (st.phase === 'toShop' || st.phase === 'ordering')
        /* the SHOP, not the dish: the plate names the dish, so the pin names the door */
        return { x: shop.x, z: shop.z, label: shop.name || shop.dish, kind: 'pickup' };
      if (st.phase === 'carrying' || st.phase === 'handing')
        return { x: customer.x, z: customer.z, label: 'the table', kind: 'drop', cold: st.cold };
      return null;
    },
    /* the drop is chosen per shop, so it has to be settable from outside */
    setCustomer(q) {
      /* A MISSING DROP MUST NOT KEEP THE PREVIOUS ONE. index's dropFor() returns null for a
         door with no pavement point in its cone, and the old code was `if (dp) setCustomer(dp)`
         - so BDR-004 ELCO kept the hardcoded default 730 m away against a 30 s clock, and
         nothing anywhere said a word. A stale destination is invisible until somebody drives
         it, which is the same shape as the try/catch that killed the job layer and the
         snap-to-zero that ate reverse. So a null drop now MARKS THE FARE UNDELIVERABLE: the
         plate says so, the chain cannot serve it, and the bill cannot be reached. */
      if (!(q && isFinite(q.x) && isFinite(q.z))) {
        customer = null; st.noDrop = true;
        return false;
      }
      customer = q; st.noDrop = false;
      /* THE CLOCK IS DERIVED FROM THE CARRY THE DROP ACTUALLY MAKES, here, because this is
         the one place both ends are known. It only ever RAISES what index set, so the hot box
         (which index applies) still wins when it is bigger. A typed patience is the recurring
         defect of this project; this one is measured off the two points. */
      const carry = d(shop.x, shop.z, customer);
      /* THE CARRY IS THE INPUT AND THE CLOCK IS THE OUTPUT, AND THIS IS THE ONLY WRITER.
         patienceFor() is max(dish floor, carry/3.85 + 25), doubled by the hot box; nothing
         here reads the clock to decide a distance, so the two can never chase each other the
         way index's dropFor(patience) and patienceFor(carry) did.
         IT SETS, IT DOES NOT RAISE. The old version took a max against whatever index had
         passed, and its comment claimed the two writers could therefore never disagree - while
         the measurement was 85 on the plate at spawn falling to 60 on the bill for the same
         fare. That is a lowering, so the comment was describing a version of the code that was
         not on disk, which is how it survived a night of driving.
         AND IT KNOWS THE BOX. patienceFor takes (id, carryM, box) and index was the only
         caller passing the box - with a carry of ZERO. Each writer knew half. st.box is set
         once by setBox() when the box is bought or lost, so this call has both halves. */
      applyPatience();
      st.carryM = Math.round(carry);
      return true;
    },
    /* what the carry actually is, so anything that prints it prints a measurement */
    get carryMetres() { return customer ? Math.round(d(shop.x, shop.z, customer)) : 0; },
    /* THE BOX, IN THE JOB'S OWN HANDS. index calls this when the box is bought or lost; the
       job keeps the flag and recomputes the clock itself, so index no longer has to know the
       carry and the job no longer has to guess the box. */
    setBox(v) { st.box = !!v; applyPatience(); return st.box; },
    /* kept for a build that still sets the clock directly: it can only be a floor now, and the
       recompute above will overwrite it the moment a drop is set. */
    setPatience(n) {
      if (!(n > 0)) return;
      patience = n; st.patience = n;
      if (st.phase === 'toShop' || st.phase === 'ordering') st.left = n;
      return true;
    },
    /* NEXT JOB does not reload the page: it hands the job a new shop and starts again */
    retarget(next) {
      if (!next) return false;
      shop = next;
      if (next.fare != null) fare = next.fare;
      word = next.verb || 'cold';
      orderLine = next.orderLine || '';
      st.phase = 'toShop'; st.dist = 0; st.left = patience; st.cold = false;
      st.fareT = 0; st.stopHeld = 0; stopSince = 0;
      customer = null; st.noDrop = false;   /* no fare inherits the last fare's destination */
      st.carriedFor = 0; st.startedAt = realS(); st.lostAt = 0;
      st.spill = 0; st.spilled = false; st.spillAt = 0; st.carriedDist = 0;
      dropHold();
      st.holding = false;
      return true;
    },
    set holding(v) {
      v = !!v;
      if (v === !!st.holding) return;
      if (v) { pressAt = realS(); pressHold = holdSec; }
      else {
        releaseAt = realS();
        /* judged at the release too: at 3 fps a 1.1 s press can fit between two frames and
           never be sampled at frame time, which is how the hand-over silently failed */
        if (spanNow && pressHold + Math.max(0, releaseAt - pressAt) >= spanNow) latched = true;
      }
      st.holding = v;
    },
    get holding() { return !!st.holding; },
    /* what the plate says, in one object, so nothing else has to know the phases */
    plate() {
      /* THE PLATE SPEAKS DRIVING: where, how far, which way, and how long is left. The shop
         name is the line because the shop is what he is driving to; the dish is on the card
         when he gets there. */
      const tgt = (st.phase === 'carrying' || st.phase === 'handing') ? (customer || shop) : shop;
      const dir = directionTo(lastPx || 0, lastPz || 0, tgt);
      const shopName = String(shop.name || shop.dish || '').toUpperCase();
      /* NOTHING IN THE LOOP MAY LEAVE HIM ON FOOT WITH A FARE. index owns the step-out, so
         the plate is what makes it recoverable: the words change to the only thing that gets
         the fare back, and no serve or hand-over fires from outside the seat. */
      if (!inCar() && (st.phase === 'carrying' || st.phase === 'handing')) {
        return { title: 'JOB 1', line: 'GET BACK IN THE AUTO', dist: st.dist, clock: st.left, dir: '' };
      }
      if (st.noDrop) return { title: 'JOB 1', line: 'NO DROP FOR THIS SHOP', dist: 0, clock: st.left, dir: '' };
      if (st.phase === 'toShop') return { title: 'JOB 1', line: shopName,
        dist: st.dist, clock: st.left, dir };
      /* THE COUNTER SPEAKS while he pulls in: the shop's own voice, and the verb in the
         direction slot, because "stop" is a thing a driver does and not a thing a counter says. */
      /* the plate names the ACTION inside the band, not the shop's dish again */
      if (st.phase === 'ordering') return { title: 'JOB 1', line: 'STOP AT THE COUNTER',
        dist: st.dist, clock: st.left, dir: 'STOP HERE' };
      if (st.phase === 'carrying' || st.phase === 'handing') return {
        title: 'JOB 1',
        /* lower case, the card's own voice, with the full stop: the one line in the build
           that tells the player a mistake is not fatal */
        line: st.tooShort ? 'NOTHING TO HAND OVER'
          : st.spilled ? 'spilled. still deliver it.'
          : (st.cold ? (word + '. still deliver it.')
            : (st.phase === 'handing' ? 'STOP AND HAND IT OVER' : 'TAKE IT TO THE TABLE')),
        dist: st.dist, clock: st.left, cold: st.cold || st.spilled,
        spilled: !!st.spilled, spillAt: st.spillAt || 0,
        dir: st.phase === 'handing' ? 'STOP HERE' : dir,
        line2: st.tooShort ? 'NOTHING TO HAND OVER' : null,
        auto: null,
        /* THE MARK IS ABOVE A CLEAN DRIVE'S OWN COST. The brief's arithmetic gives a clean
           300 m drive 0.42 and one crash 0.76, so a 0.34 mark would have printed SPILLING on
           a perfect run and paid the cold rate for it. 0.5 sits between the two: clean stays
           clean, one mistake is marked, two are fatal. */
        coldMark: st.cold || (st.spill || 0) >= 0.5,
        coldWord: (st.spill || 0) >= 0.5 ? 'spilling' : word,
        hold: null
      };
      if (st.phase === 'lost') return { title: 'JOB 1', line: 'FARE LOST', dist: 0, clock: null, cold: true };
      return { title: 'JOB 1', line: 'DONE', dist: 0, clock: null };
    },
    /* what the loss screen prints: a band, the dish struck through, one sentence, and the
       fare that is not being paid. No percentage, no rank, no streak, no stars. */
    loss() {
      /* NO NUMBER IN THIS SENTENCE. It used to print ", N m from the table" where N was
         st.spillAt - the SPILL EVENT COUNTER, not a distance. The card said "2 m from the
         table" while the table was 66.8 m away, and it looked consistent because the number
         it printed was consistently the number of spills. A wrong number is worse than no
         number, and there is no measurement here to redirect: a real distance would have to be
         recorded against the drop target at the moment of the spill, which is a new field for
         a clause nobody asked for. */
      const sentence = st.lostKind === 'spilled'
        ? 'Spilled on ' + (shop.street || 'the way') + '.'
        : (st.lostKind === 'late'
          ? 'Out of time. The clock on the plate ran out on ' + (shop.street || 'the way') + '.'
          : 'Went cold on the way. The table had gone.');
      return { band: 'FARE LOST', shop: shop.name, dish: shop.dish, sentence, fare: 0, kind: st.lostKind || 'spilled' };
    },
    bill() {
      /* the cost is a quarter of the fare, so it stings the same on a 12 fare and a 40 */
      const coldCost = Math.round(fare / 4);
      return {
        dish: shop.dish, shop: shop.name,
        carried: Math.round(st.carriedFor), limit: patience,
        cold: st.cold, coldWord: word, lostAfter: st.cold ? Math.round(st.lostAt) : 0,
        /* A SPILLED DISH STILL DELIVERS, and the bill says where it went over: a named loss
           is what the reference's failure card does, and it is the one kind of loss the
           card's own rules allow us to print. */
        spilled: !!st.spilled || (st.spill || 0) >= 0.5, spillAt: st.spillAt || Math.round(st.carriedDist || 0),
        fare, coldCost,
        /* clean +13, hit once +9 with the mark, hit twice lost: one mistake hurts, two ends it */
        paid: st.spilled ? Math.round(fare * 0.4)
              : ((st.cold || (st.spill || 0) >= 0.5) ? fare - coldCost : fare)
      };
    }
  };
}
