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
export function createJob({ shop, customer, patience = 60, fare = 12, holdOrder = 1.2, holdGive = 0.8 }) {
  const st = {
    phase: 'toShop',
    t: 0,
    dist: 0,
    hold: 0,          /* 0..1 of the current hold */
    left: patience,   /* the dish's clock, only running in 'carrying' */
    patience,
    cold: false,
    carriedFor: 0,
    startedAt: 0,
    lostAt: 0
  };

  /* the words belong to the dish, not to the mechanic: ice cream does not go cold, it melts,
     and the player learns on that job that the clock is about the food */
  let word = (shop && shop.verb) || 'cold';
  let orderLine = (shop && shop.orderLine) || '';

  const d = (px, pz, q) => Math.hypot(px - q.x, pz - q.z);

  /* THE CLOCK IS THE WALL'S, NOT THE FRAME LOOP'S. index.html clamps dt to 50 ms a frame,
     so a hold measured in dt takes 1.2 s on a phone at 60 fps and eight seconds on one
     dropping to 8 fps, and a dish measured in dt never goes cold on a slow frame at all.
     Both of those are the same defect the run clock had. Every duration here is read off
     performance.now(), and the frame's dt is not used. */
  /* ONE TIME BASE. The thumb used to run on performance.now while the dish ran on the
     world's clamped step, so at 20 fps a 1.2 s hold was a real 1.2 s against a world moving
     at half speed - the player paid real seconds for a hold the game measured in world
     seconds, and every headless measurement of a clock was a lie. Both now read worldT,
     which advances by the same dt the movement integrates. */
  let worldT = 0;
  const nowS = () => worldT;
  const t0 = 0;
  let last = t0;         /* the previous tick, so a hold is measured in real seconds */
  let holdSec = 0;       /* how long the thumb has been down in this phase */
  let pickedAt = 0;      /* when the dish came into his hand: the only clock that matters */

  let pressAt = 0, pressHold = 0, releaseAt = 0;   /* the hold is measured from the press */
  let lastPx = null, lastPz = null, prevSpeed = 0;
  let latched = false;   /* the hold reached the top at some instant, even between two frames */
  let spanNow = 0;       /* the span of the hold that is live, so a release can judge it */

  function holdValue(span) {
    const now = nowS();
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

  function setHold(sec, span) {
    holdSec = Math.max(0, Math.min(span, sec));
    st.hold = holdSec / span;
  }
  function dropHold() {
    holdSec = 0; st.hold = 0; pressHold = 0; latched = false;
    if (st.holding) pressAt = nowS();      /* a press already down starts this hold at zero */
  }

  /* TWO CLOCKS, AND THEY ARE NOT THE SAME CLOCK.
     The thumb is real time: a 1.2 s hold is a 1.2 s thumb whatever the phone is doing.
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
    last = now;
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
        if (prevSpeed > 3.0 && sp < prevSpeed - 3.0) st.spill = Math.min(1, (st.spill || 0) + 0.34);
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
    if (st.phase === 'toShop' || st.phase === 'ordering') {
      st.dist = d(px, pz, shop);
      /* THE ORDER BAND IS INSIDE THE SERVE BAND. The chain serves within 6 m of the fascia;
         entering the ordering phase at 7 m meant the plate could say HOLD TO ORDER where the
         hold could never fire. 5 m is inside 6 with a metre of slack for the frame it takes
         to cross. */
      if (st.phase === 'toShop' && st.dist <= 6.0) {
        st.phase = 'ordering';
        dropHold();
        /* THE VERB CHANGES. The thumb is already down because it was walking him here;
           the order is a press of its own, or the hold is a thing the stick does. */
        st.holding = false;
      }
      if (st.phase === 'ordering' && st.dist > 6.6) { st.phase = 'toShop'; dropHold(); }
      if (st.phase === 'ordering') { spanNow = holdOrder; setHold(holdValue(holdOrder), holdOrder); }
    } else if (st.phase === 'carrying' || st.phase === 'handing') {
      st.dist = d(px, pz, customer);
      st.carriedFor += sim;
      st.left = st.cold ? 0 : Math.max(0, patience - st.carriedFor);
      if (!st.cold && st.left <= 0) {
        st.cold = true; st.lostAt = st.carriedFor;
        coldTone();                     /* the clock stops and something acknowledges it */
      }
      if (st.phase === 'carrying' && st.dist <= 5) { st.phase = 'handing'; dropHold(); st.holding = false; }
      if (st.phase === 'handing' && st.dist > 6) { st.phase = 'carrying'; dropHold(); }
      if (st.phase === 'handing') { spanNow = holdGive; setHold(holdValue(holdGive), holdGive); }
    }
  }

  /* the card fires only once the order is placed, so the dish is in his hand before the
     clock starts - the whole point of the reference's pickup timer */
  function cardMayServe() { return st.phase === 'carrying' || st.phase === 'handing' || st.phase === 'done'; }

  function onCard() {
    if (st.phase !== 'ordering') return;
    st.phase = 'carrying';
    pickedAt = nowS();          /* the clock starts here: the dish is in his hand */
    st.carriedFor = 0;
    st.left = patience;
    st.carriedFor = 0;
    st.startedAt = st.t;
    dropHold();
  }

  function take() {                       /* the order hold reached 1 */
    if (st.phase !== 'ordering' || !(st.hold >= 1 || latched)) return false;
    return true;                          /* the caller asks the chain to serve */
  }
  function handOver() {                   /* the give hold reached 1 */
    if (st.phase !== 'handing' || !(st.hold >= 1 || latched)) return false;
    st.phase = 'done';
    return true;
  }

  return {
    state: st,
    tick, onCard, take, handOver, cardMayServe,
    /* what the wayfinding points at, in one place, so the marker follows the job when the
       job changes - NEXT JOB swaps the shop and the pin moves with it, no reload */
    target() {
      if (st.phase === 'toShop' || st.phase === 'ordering')
        return { x: shop.x, z: shop.z, label: shop.dish, kind: 'pickup' };
      if (st.phase === 'carrying' || st.phase === 'handing')
        return { x: customer.x, z: customer.z, label: 'the table', kind: 'drop', cold: st.cold };
      return null;
    },
    /* the drop is chosen per shop, so it has to be settable from outside */
    setCustomer(q) { if (q && isFinite(q.x) && isFinite(q.z)) { customer = q; return true; } return false; },
    /* the hot box: the limit is the payoff, so it has to be settable from outside */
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
      st.carriedFor = 0; st.startedAt = 0; st.lostAt = 0;
      st.spill = 0; st.spilled = false; st.spillAt = 0; st.carriedDist = 0;
      dropHold();
      st.holding = false;
      return true;
    },
    set holding(v) {
      v = !!v;
      if (v === !!st.holding) return;
      if (v) { pressAt = nowS(); pressHold = holdSec; }
      else {
        releaseAt = nowS();
        /* judged at the release too: at 3 fps a 1.1 s press can fit between two frames and
           never be sampled at frame time, which is how the hand-over silently failed */
        if (spanNow && pressHold + Math.max(0, releaseAt - pressAt) >= spanNow) latched = true;
      }
      st.holding = v;
    },
    get holding() { return !!st.holding; },
    /* what the plate says, in one object, so nothing else has to know the phases */
    plate() {
      /* SAY THE AUTO OUT LOUD. A fare that is genuinely a drive must say so in words: a
         timer that silently demands a vehicle is the worst kind of rule, and a player who
         walks 300 m and fails the clock will never learn why. */
      if (st.phase === 'toShop') return { title: 'JOB 1', line: 'PICK UP THE ' + shop.dish.toUpperCase(),
        dist: st.dist, clock: null, far: st.dist > 200, auto: st.dist > 200 ? 'take the auto' : null };
      /* THE COUNTER SPEAKS. The order line is the shop's own voice - what he wants, how long
         it takes, whether there is a chair - so the same verb reads five different ways on
         the same street. */
      /* the plate prints the distance it actually measured, not a hardcoded zero: a number
         that is always 0 cannot be wrong, and that is exactly why it was never noticed */
      if (st.phase === 'ordering') return { title: 'JOB 1', line: orderLine || 'HOLD TO ORDER', dist: st.dist, hold: st.hold, clock: null };
      if (st.phase === 'carrying' || st.phase === 'handing') return {
        title: 'JOB 1',
        /* lower case, the card's own voice, with the full stop: the one line in the build
           that tells the player a mistake is not fatal */
        line: st.spilled ? 'spilled. still deliver it.'
          : (st.cold ? (word + '. still deliver it.') : 'TAKE IT TO THE TABLE'),
        dist: st.dist, clock: st.left, cold: st.cold || st.spilled,
        spilled: !!st.spilled, spillAt: st.spillAt || 0,
        /* THE CARRY CAN NEED THE AUTO TOO. The hint used to key on the pickup being far, so
           a fare with a 15 m pickup and a 300 m carry never told the player the auto existed. */
        /* WHERE THE AUTO IS, not just that it is needed. A player who walked the 303 m to
           the shop has no auto at the door, and the carry is 268 m on a 60 s clock: without
           the distance back to it the only recovery is to guess. */
        auto: st.dist > 200
          ? (st.autoDist > 40 ? 'take the auto, ' + Math.round(st.autoDist) + ' m back' : 'take the auto')
          : null,
        /* THE MARK IS ABOVE A CLEAN DRIVE'S OWN COST. The brief's arithmetic gives a clean
           300 m drive 0.42 and one crash 0.76, so a 0.34 mark would have printed SPILLING on
           a perfect run and paid the cold rate for it. 0.5 sits between the two: clean stays
           clean, one mistake is marked, two are fatal. */
        coldMark: st.cold || (st.spill || 0) >= 0.5,
        coldWord: (st.spill || 0) >= 0.5 ? 'spilling' : word,
        hold: st.phase === 'handing' ? st.hold : null
      };
      if (st.phase === 'lost') return { title: 'JOB 1', line: 'FARE LOST', dist: 0, clock: null, cold: true };
      return { title: 'JOB 1', line: 'DONE', dist: 0, clock: null };
    },
    /* what the loss screen prints: a band, the dish struck through, one sentence, and the
       fare that is not being paid. No percentage, no rank, no streak, no stars. */
    loss() {
      const m = st.spillAt || 0;
      const sentence = st.lostKind === 'spilled'
        ? 'Spilled on ' + (shop.street || 'the way') + ', ' + m + ' m from the table.'
        : 'Went cold on the way. The table had gone.';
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
