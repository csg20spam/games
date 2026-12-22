// bandra-audio.mjs — the sound of the street, as a drop-in module.
//
//   import { mountAudio } from './bandra-audio.mjs';
//   const audio = mountAudio({ THREE, scene, camera, world });
//
// Nothing in index.html has to change and nothing has to call it per frame: it runs its
// own loop, reads the character system's own state, and attaches to the first tap.
//
// Everything is synthesised with WebAudio. There are no audio files: the whole street is
// noise through filters plus a handful of oscillators, which costs no download and no
// decode on a phone that is already carrying a 2 km tile.
//
// THE FIVE LAYERS, in the order they matter:
//   bed     distant traffic wash, never stops, most of the effect
//   steps   one-shots on the walk cycle, faster and brighter when he runs
//   horn    now and then, from somewhere down the road, panned and quiet
//   collect the reward on a card: paper, then a stamp, then the paper settling
//   shop    a radio-and-fan wash that swells within a few metres of a door
//
// Browser autoplay policy: nothing can play until a gesture. mountAudio() arms itself on
// the first pointerdown/keydown/touchstart anywhere and starts then; until it has a
// gesture it is completely silent and costs nothing.

const STORE_KEY = 'bandra.audio.muted';
const DEFAULTS = {
  bed: 0.40,          // master level of the bed
  bedMode: 'wash',    // 'wash' broadband city wash | 'events' events only | 'floor' low floor + events
  steps: 0.55,
  horn: 0.5,
  collect: 0.9,
  shop: 0.55,
  muted: false,
  doors: null,        // [{x,z}] - auto-detected from the ground pools when null
  // the two card doors in the build today, used only if the scene has no markers
  fallbackDoors: [{ x: 202.20, z: 126.80 }, { x: 200.21, z: 122.85 }],
  shopNear: 5.5,      // metres at which a door's ambience is at full
  shopFar: 15.0       // metres at which it is gone
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- engine ----

export function createEngine(ctx, opts = {}) {
  const O = Object.assign({}, DEFAULTS, opts);
  const offline = !!opts.offline;
  const startTime = ctx.currentTime;
  let t = 0;                       // seconds since start, our own clock
  const now = () => (offline ? startTime + t : ctx.currentTime);

  // ---- master: one place to mute, and a compressor so the bed and the horns
  // ---- cannot sum into clipping on a phone speaker
  const master = ctx.createGain();
  master.gain.value = O.muted ? 0 : 0.75;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 18; comp.ratio.value = 3.5;
  comp.attack.value = 0.008; comp.release.value = 0.25;
  master.connect(comp); comp.connect(ctx.destination);

  // ---- a stereo noise source: two decorrelated buffers, so the wash has width
  // seeded noise: the collect has to be bit-identical every time it plays, and the bed
  // should be the same bed on every load, so the noise is generated from a fixed seed
  // rather than from Math.random. The horn and the footsteps still jitter on purpose.
  let seed = 0x9e3779b9;
  const rnd01 = () => {
    seed ^= seed << 13; seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5; seed >>>= 0;
    return seed / 4294967296;
  };
  function noiseBuffer(seconds, colour) {
    const n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < n; i++) {
        const w = rnd01() * 2 - 1;
        if (colour === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
        else d[i] = w;
      }
    }
    return buf;
  }
  const white = noiseBuffer(4, 'white');
  const brown = noiseBuffer(4, 'brown');
  function noiseSrc(buf, loop = true) {
    const s = ctx.createBufferSource();
    s.buffer = buf; s.loop = loop;
    s.loopStart = 0; s.loopEnd = buf.duration;
    return s;
  }

  // ---- 1. THE BED ----------------------------------------------------------
  // Three different ideas of what a street is, chosen by O.bedMode, because the only
  // person who can settle it is the one who walks Linking Road:
  //   wash    continuous broadband traffic, the safe one
  //   events  no continuous noise at all: things happening, and silence between them
  //   floor   a very low rumble you feel more than hear, with events on top
  const bedGain = ctx.createGain();
  bedGain.gain.value = 0;
  bedGain.connect(master);
  const bedMode = O.bedMode || 'wash';
  if (bedMode !== 'events') {
    const wash = bedMode === 'wash';
    const a = noiseSrc(white), af = ctx.createBiquadFilter(), ag = ctx.createGain();
    if (wash) { af.type = 'lowpass'; af.frequency.value = 380; af.Q.value = 0.7; ag.gain.value = 0.42; }
    else { af.type = 'lowpass'; af.frequency.value = 90; af.Q.value = 0.9; ag.gain.value = 0.9; }
    const ap = ctx.createStereoPanner(); ap.pan.value = -0.25;
    a.connect(af); af.connect(ag); ag.connect(ap); ap.connect(bedGain);

    if (wash) {
      const b = noiseSrc(white), bf = ctx.createBiquadFilter(), bg = ctx.createGain();
      bf.type = 'bandpass'; bf.frequency.value = 1150; bf.Q.value = 1.4;
      bg.gain.value = 0.035;
      const bp = ctx.createStereoPanner(); bp.pan.value = 0.30;
      b.connect(bf); bf.connect(bg); bg.connect(bp); bp.connect(bedGain);

      const c = noiseSrc(brown), cf = ctx.createBiquadFilter(), cg = ctx.createGain();
      cf.type = 'lowpass'; cf.frequency.value = 95; cf.Q.value = 0.9;
      cg.gain.value = 0.50;
      c.connect(cf); cf.connect(cg); cg.connect(bedGain);

      const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain(); lfoGain.gain.value = 60;
      lfo.connect(lfoGain); lfoGain.connect(af.frequency);
      const lfo2 = ctx.createOscillator(); lfo2.type = 'sine'; lfo2.frequency.value = 0.031;
      const lfo2g = ctx.createGain(); lfo2g.gain.value = 0.05;
      lfo2.connect(lfo2g); lfo2g.connect(bg.gain);
      [b, c, lfo, lfo2].forEach(x => x.start(now()));
    } else {
      // the floor breathes almost imperceptibly: 0.05 Hz on the cutoff
      const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.05;
      const lfoGain = ctx.createGain(); lfoGain.gain.value = 14;
      lfo.connect(lfoGain); lfoGain.connect(af.frequency);
      lfo.start(now());
    }
    a.start(now());
    bedGain.gain.setValueAtTime(0, now());
    bedGain.gain.linearRampToValueAtTime(O.bed, now() + 2.5);
  }

  // ---- 1b. THE STREET AS EVENTS -------------------------------------------
  // No wash: a scooter going past, a snatch of a song out of a shop, somebody
  // calling out, a horn two streets away, and silence in between. Each one is
  // panned somewhere and filtered by distance.
  const eventBus = ctx.createGain();
  eventBus.gain.value = Math.max(1.0, O.bed * 2.6);
  eventBus.connect(master);

  function shopSong() {
    const t0 = now();
    const notes = 3 + Math.floor(rnd01() * 4);
    const scale = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3];
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = rnd(700, 1200); bp.Q.value = 1.1;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
    const g = ctx.createGain(); g.gain.value = 0.0001;
    const pan = ctx.createStereoPanner(); pan.pan.value = rnd(-0.7, 0.7);
    bp.connect(lp); lp.connect(g); g.connect(pan); pan.connect(eventBus);
    let t = t0;
    for (let i = 0; i < notes; i++) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      const f = scale[Math.floor(rnd01() * scale.length)];
      o.frequency.setValueAtTime(f, t);
      const ng = ctx.createGain();
      const dur = rnd(0.16, 0.30);
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.exponentialRampToValueAtTime(0.30 * rnd(0.7, 1.1), t + 0.02);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(ng); ng.connect(bp);
      o.start(t); o.stop(t + dur + 0.02);
      t += dur + rnd(0.02, 0.08);
    }
    g.gain.setValueAtTime(0.9, t0);
  }

  function scooter() {
    const t0 = now();
    const dur = rnd(1.1, 1.9);
    const pan = ctx.createStereoPanner();
    const p0 = rnd(-0.9, 0.9), p1 = -Math.sign(p0 || 1) * rnd(0.5, 0.95);
    pan.pan.setValueAtTime(p0, t0);
    pan.pan.linearRampToValueAtTime(p1, t0 + dur);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(rnd(500, 800), t0);
    bp.frequency.linearRampToValueAtTime(rnd(900, 1500), t0 + dur * 0.45);
    bp.frequency.linearRampToValueAtTime(rnd(380, 600), t0 + dur);
    const g = ctx.createGain();
    const peak = 0.26 * rnd(0.7, 1.3);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const src = noiseSrc(white, false);
    src.connect(bp); bp.connect(g); g.connect(pan); pan.connect(eventBus);
    src.start(t0); src.stop(t0 + dur + 0.05);
    // a small engine under the tyre noise
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(rnd(78, 105), t0);
    o.frequency.linearRampToValueAtTime(rnd(110, 150), t0 + dur * 0.5);
    o.frequency.linearRampToValueAtTime(rnd(70, 95), t0 + dur);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t0);
    og.gain.exponentialRampToValueAtTime(0.11, t0 + dur * 0.4);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const olp = ctx.createBiquadFilter(); olp.type = 'lowpass'; olp.frequency.value = 500;
    o.connect(olp); olp.connect(og); og.connect(pan);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function voice() {
    const t0 = now();
    const syl = 2 + Math.floor(rnd01() * 3);
    const pan = ctx.createStereoPanner(); pan.pan.value = rnd(-0.8, 0.8);
    const g = ctx.createGain(); g.gain.value = 1; g.connect(pan); pan.connect(eventBus);
    let t = t0;
    for (let i = 0; i < syl; i++) {
      const dur = rnd(0.10, 0.20);
      const f1 = rnd(430, 780);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f1; bp.Q.value = 4.5;
      const bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = f1 * rnd(2.0, 2.8); bp2.Q.value = 5;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.exponentialRampToValueAtTime(0.26, t + 0.03);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      const src = noiseSrc(white, false);
      src.connect(bp); src.connect(bp2); bp.connect(ng); bp2.connect(ng); ng.connect(g);
      src.start(t); src.stop(t + dur + 0.02);
      t += dur + rnd(0.05, 0.12);
    }
  }

  function hornFar() {
    // the same horn, two streets away: heavily low-passed and quiet
    const t0 = now();
    const dur = rnd(0.25, 0.5);
    const pan = ctx.createStereoPanner(); pan.pan.value = rnd(-0.9, 0.9);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = rnd(380, 700); lp.Q.value = 0.8;
    const g = ctx.createGain();
    const peak = 0.20 * rnd(0.8, 1.3);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.03);
    g.gain.setValueAtTime(peak, t0 + dur - 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    lp.connect(g); g.connect(pan); pan.connect(eventBus);
    const base = rnd(340, 420);
    for (const [m, d] of [[1, 0], [1.26, 3]]) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = base * m + d;
      const og = ctx.createGain(); og.gain.value = m === 1 ? 0.6 : 0.3;
      o.connect(og); og.connect(lp); o.start(t0); o.stop(t0 + dur + 0.02);
    }
  }

  const EVENT_SETS = {
    events: [scooter, shopSong, voice, hornFar, scooter, voice],
    floor: [hornFar, scooter, voice, shopSong]
  };
  let nextEvent = bedMode === 'wash' ? Infinity : rnd(0.12, 0.5);
  function fireEvent() {
    const set = EVENT_SETS[bedMode] || EVENT_SETS.events;
    const fn = set[Math.floor(rnd01() * set.length)];
    fn();
    nextEvent = bedMode === 'floor' ? rnd(3.2, 7.5) : rnd(1.3, 3.8);
  }

  // ---- 2. FOOTSTEPS -------------------------------------------------------
  // A step is two things: the scuff of the sole (band-passed noise, ~60 ms) and
  // the weight landing (a short low thump). Alternating pan, small pitch and
  // level jitter, so no two steps are the same sample.
  let stepTimer = 0, stepSide = 1;
  const fired = { steps: 0, horns: 0, collects: 0 };
  function step(level) {
    const t0 = now();
    const scuff = noiseSrc(white, false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = rnd(820, 1500);
    bp.Q.value = 1.1;
    const g = ctx.createGain();
    const peak = 0.065 * level * rnd(0.85, 1.15);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);
    const pan = ctx.createStereoPanner(); pan.pan.value = 0.16 * stepSide;
    scuff.connect(bp); bp.connect(g); g.connect(pan); pan.connect(master);
    scuff.start(t0); scuff.stop(t0 + 0.10);

    const thud = ctx.createOscillator(); thud.type = 'sine';
    thud.frequency.setValueAtTime(rnd(105, 130), t0);
    thud.frequency.exponentialRampToValueAtTime(62, t0 + 0.06);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, t0);
    tg.gain.exponentialRampToValueAtTime(0.105 * level, t0 + 0.008);
    tg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
    thud.connect(tg); tg.connect(pan);
    thud.start(t0); thud.stop(t0 + 0.12);
    stepSide = -stepSide;
    fired.steps++;
  }

  // ---- 3. THE HORN --------------------------------------------------------
  // An Indian auto horn is two reeds a fourth or a fifth apart, slightly out of
  // tune, and it is always somewhere else. Distance is a lowpass plus level; the
  // pan is wherever the road is, never dead centre.
  function horn(level = 1) {
    fired.horns++;
    const t0 = now();
    const dur = rnd(0.22, 0.5);
    const pan = ctx.createStereoPanner(); pan.pan.value = rnd(-0.85, 0.85);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = rnd(480, 1150); lp.Q.value = 0.9;
    const g = ctx.createGain();
    const peak = 0.085 * level * rnd(0.7, 1.2);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.02);
    g.gain.setValueAtTime(peak, t0 + dur - 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    lp.connect(g); g.connect(pan); pan.connect(master);
    const base = rnd(360, 430);
    for (const [mult, det] of [[1, 0], [1.26, 3], [1.5, -4]]) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = base * mult + det;
      const og = ctx.createGain(); og.gain.value = mult === 1 ? 0.6 : (mult < 1.4 ? 0.3 : 0.16);
      o.connect(og); og.connect(lp);
      o.start(t0); o.stop(t0 + dur + 0.02);
    }
  }

  // ---- 4. THE COLLECT -----------------------------------------------------
  // Paper, not a coin. Three events 150 ms apart: the slip being pulled out of a
  // pad (a dry rustle with a couple of micro-bursts), the stamp coming down
  // (a click plus a body thump), then the paper settling. No bell, no ping.
  function collect() {
    fired.collects++;
    // DETERMINISTIC ON PURPOSE. This is the sound he will hear two hundred times, so
    // it is the same every single time: three fixed rustle bursts, a fixed stamp, a
    // fixed settle. No random pitch, no random level, no swell. Short: 0.46 s end to end.
    const t0 = now();
    const RUSTLE = [[0, 3200, 0.085, 0.050], [0.036, 2900, 0.060, 0.040], [0.074, 3600, 0.075, 0.060]];
    for (const [off, hz, peak, dec] of RUSTLE) {
      const s0 = t0 + off;
      const src = noiseSrc(white, false);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1700;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = hz; bp.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, s0);
      g.gain.exponentialRampToValueAtTime(peak * O.collect, s0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, s0 + dec);
      src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(master);
      src.start(s0); src.stop(s0 + 0.09);
    }
    // the stamp: a broadband click with a wooden body, 150 ms after the paper
    const ts = t0 + 0.15;
    const cl = noiseSrc(white, false);
    const clf = ctx.createBiquadFilter(); clf.type = 'bandpass'; clf.frequency.value = 2200; clf.Q.value = 0.6;
    const clg = ctx.createGain();
    clg.gain.setValueAtTime(0.0001, ts);
    clg.gain.exponentialRampToValueAtTime(0.22 * O.collect, ts + 0.003);
    clg.gain.exponentialRampToValueAtTime(0.0001, ts + 0.035);
    cl.connect(clf); clf.connect(clg); clg.connect(master);
    cl.start(ts); cl.stop(ts + 0.05);

    const body = ctx.createOscillator(); body.type = 'sine';
    body.frequency.setValueAtTime(150, ts);
    body.frequency.exponentialRampToValueAtTime(88, ts + 0.10);
    const bg2 = ctx.createGain();
    bg2.gain.setValueAtTime(0.0001, ts);
    bg2.gain.exponentialRampToValueAtTime(0.16 * O.collect, ts + 0.005);
    bg2.gain.exponentialRampToValueAtTime(0.0001, ts + 0.13);
    body.connect(bg2); bg2.connect(master);
    body.start(ts); body.stop(ts + 0.15);
    // the paper settling, a fixed soft tail
    const st = t0 + 0.26;
    const src2 = noiseSrc(white, false);
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1500; f2.Q.value = 0.5;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, st);
    g2.gain.exponentialRampToValueAtTime(0.05 * O.collect, st + 0.02);
    g2.gain.exponentialRampToValueAtTime(0.0001, st + 0.20);
    src2.connect(f2); f2.connect(g2); g2.connect(master);
    src2.start(st); src2.stop(st + 0.24);
  }

  // ---- 5. THE SHOP --------------------------------------------------------
  // A shop is a radio and a fan and somebody talking behind both. One noise bed
  // through a moving band gives the fan and the talk; a second narrow band that
  // wanders gives the radio. Its level is the distance to the nearest door.
  const shopGain = ctx.createGain();
  shopGain.gain.value = 0;
  shopGain.connect(master);
  {
    const s = noiseSrc(white);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.9;
    const lg = ctx.createGain(); lg.gain.value = 120;
    lfo.connect(lg); lg.connect(bp.frequency);
    s.connect(bp); bp.connect(g); g.connect(shopGain);
    s.start(now()); lfo.start(now());

    const r = noiseSrc(white);
    const rb = ctx.createBiquadFilter(); rb.type = 'bandpass'; rb.frequency.value = 1200; rb.Q.value = 6;
    const rg = ctx.createGain(); rg.gain.value = 0.30;
    const rl = ctx.createOscillator(); rl.type = 'sine'; rl.frequency.value = 0.11;
    const rlg = ctx.createGain(); rlg.gain.value = 260;
    rl.connect(rlg); rlg.connect(rb.frequency);
    const pan = ctx.createStereoPanner(); pan.pan.value = 0.2;
    r.connect(rb); rb.connect(rg); rg.connect(pan); pan.connect(shopGain);
    r.start(now()); rl.start(now());
  }

  // ---- the frame: one call per tick ---------------------------------------
  let nextHorn = rnd(9, 20);
  let lastCard = false;
  const state = { onFoot: true, speed: 0, x: 0, z: 0, cardUp: false, doors: O.doors || null };

  function update(dt, s = state) {
    if (!(dt > 0)) dt = 1 / 60;
    t += dt;
    if (s.doors) state.doors = s.doors;
    if (typeof s.x === 'number') { state.x = s.x; state.z = s.z; }
    state.onFoot = s.onFoot !== false;
    state.speed = s.speed || 0;

    // footsteps: interval follows speed, and stops the moment he does
    if (state.onFoot && state.speed > 0.35) {
      stepTimer -= dt;
      if (stepTimer <= 0) {
        const interval = clamp(0.70 - 0.10 * state.speed, 0.28, 0.56);
        step(clamp(0.55 + state.speed * 0.16, 0.55, 1.0));
        stepTimer = interval * rnd(0.94, 1.06);
      }
    } else {
      stepTimer = Math.min(stepTimer, 0.12);
    }

    // the event bed schedules itself; the wash bed leaves nextEvent at Infinity
    if (nextEvent !== Infinity) {
      nextEvent -= dt;
      if (nextEvent <= 0) fireEvent();
    }

    // horns: sparse. a city is not a traffic jam
    nextHorn -= dt;
    if (bedMode === 'wash' && nextHorn <= 0) {
      horn(rnd(0.7, 1.25));
      if (Math.random() < 0.25) setTimeoutLike(() => horn(rnd(0.6, 1.0)), 0.28);
      nextHorn = rnd(12, 26);
    }

    // the shop: nearest door decides the level
    if (state.doors && state.doors.length) {
      let best = 1e9;
      for (const d of state.doors) {
        const dd = Math.hypot(state.x - d.x, state.z - d.z);
        if (dd < best) best = dd;
      }
      const k = clamp((O.shopFar - best) / (O.shopFar - O.shopNear), 0, 1);
      const want = k * k * O.shop;
      shopGain.gain.setTargetAtTime(want, now(), 0.25);
    }

    // the card: fire on the rising edge, and never twice for one card
    if (s.cardUp && !lastCard) collect();
    lastCard = !!s.cardUp;
  }

  // a tiny scheduler for the second horn tap, so offline renders stay deterministic
  const pending = [];
  function setTimeoutLike(fn, delay) { pending.push({ at: t + delay, fn }); }
  function flush() {
    for (let i = pending.length - 1; i >= 0; i--) if (t >= pending[i].at) { const p = pending.splice(i, 1)[0]; p.fn(); }
  }
  const _update = update;
  update = function (dt, s) { _update(dt, s); flush(); };

  function setMuted(m) {
    O.muted = !!m;
    master.gain.setTargetAtTime(O.muted ? 0 : 0.75, now(), 0.05);
  }
  function dispose() {
    try { master.disconnect(); comp.disconnect(); } catch (_) {}
  }
  return { update, setMuted, dispose, collect, horn, step, fired, get muted() { return O.muted; }, get time() { return t; }, ctx };
}

// ---------------------------------------------------------------- mount ----

export function mountAudio({ THREE, scene, camera, world, options = {} } = {}) {
  if (typeof window === 'undefined') return null;
  if (window.__bandraAudio) return window.__bandraAudio;      // one per page

  let muted = false;
  try { muted = localStorage.getItem(STORE_KEY) === '1'; } catch (_) {}
  if (options.muted === undefined) options.muted = muted;

  const api = { ready: false, engine: null, ctx: null, muted: !!options.muted };
  window.__bandraAudio = api;

  // ---- where the doors are: the ground pools the build already draws ----------
  function findDoors() {
    if (options.doors) return options.doors.slice();
    const found = [];
    try {
      scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.parameters) return;
        const p = o.geometry.parameters;
        if (p.width !== 1.2 || p.height !== 1.2) return;
        const m = o.material;
        if (!m || !m.transparent || m.blending !== THREE.AdditiveBlending) return;
        found.push({ x: o.position.x, z: o.position.z });
      });
    } catch (_) {}
    return found.length ? found : DEFAULTS.fallbackDoors.slice();
  }

  // ---- the button ------------------------------------------------------------
  const btn = document.createElement('button');
  btn.id = 'bandra-audio-btn';
  btn.type = 'button';
  btn.title = 'street sound';
  btn.setAttribute('aria-label', 'street sound on or off');
  btn.textContent = api.muted ? '\u{1F507}' : '\u{1F50A}';
  btn.style.cssText = [
    'position:fixed', 'z-index:9', 'left:22px', 'bottom:186px',
    'width:44px', 'height:44px', 'border-radius:12px',
    'border:1px solid rgba(255,255,255,.16)', 'background:rgba(16,18,21,.55)',
    'color:#f4f1e8', 'font-size:17px', 'line-height:1', 'padding:0',
    'backdrop-filter:blur(6px)', 'touch-action:manipulation',
    '-webkit-tap-highlight-color:transparent'
  ].join(';');
  btn.addEventListener('pointerdown', e => e.stopPropagation());
  btn.addEventListener('click', e => {
    e.stopPropagation();
    api.muted = !api.muted;
    btn.textContent = api.muted ? '\u{1F507}' : '\u{1F50A}';
    try { localStorage.setItem(STORE_KEY, api.muted ? '1' : '0'); } catch (_) {}
    if (api.engine) api.engine.setMuted(api.muted);
  });
  const attachButton = () => { if (!btn.isConnected && document.body) document.body.appendChild(btn); };
  attachButton();

  // ---- start on the first gesture --------------------------------------------
  let started = false;
  function start() {
    if (started) return;
    started = true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = new AC();
      api.ctx = ctx;
      const engine = createEngine(ctx, { muted: api.muted, doors: findDoors() });
      api.engine = engine;
      /* THE COLLECT IS AN EVENT, NOT A SAMPLE. The card lands by adding the class
         'read' to .gl-payoff .slip, and a frame loop that samples for that class can
         miss it whenever the card is dismissed between two frames - which is exactly
         what happens on a slow phone, and what happened in the first test against
         next11g at one frame a second: five cards landed, five doors were served, and
         the counter said zero. A MutationObserver fires on the class change itself,
         so the sound no longer depends on the frame rate at all. Once per landing,
         re-armed when 'read' comes off. */
      try {
        const seen = new WeakSet();
        const mo = new MutationObserver(muts => {
          for (const m of muts) {
            const el = m.target;
            if (!el || !el.classList || !el.classList.contains('slip')) continue;
            if (!el.closest || !el.closest('.gl-payoff')) continue;
            if (el.classList.contains('read')) {
              if (seen.has(el)) continue;
              seen.add(el);
              engine.collect();
            } else {
              seen.delete(el);
            }
          }
        });
        mo.observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true });
        api.cardObserver = mo;
      } catch (_) {}
      api.ready = true;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const player = () => (window.__foot && window.__foot.game && window.__foot.game.player) || null;
      const car = () => (window.__world && window.__world.car) || null;
      let lastT = performance.now();
      let lastCardUp = false;
      const tick = (ms) => {
        const dt = clamp((ms - lastT) / 1000, 0, 0.1);
        lastT = ms;
        const p = player();
        const c = car();
        const seated = !!(window.__world && window.__world.input && window.__world.input.drive !== false);
        engine.update(dt, {
          onFoot: !seated,
          speed: seated ? Math.abs((c && c.speed) || 0) : Math.abs((p && p.speed) || 0),
          x: seated ? (c ? c.x : 0) : (p ? p.x : 0),
          z: seated ? (c ? c.z : 0) : (p ? p.z : 0),
          cardUp: false
        });
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } catch (err) {
      api.error = err && err.message;
    }
  }
  const gesture = () => { start(); };
  for (const ev of ['pointerdown', 'touchstart', 'keydown']) {
    window.addEventListener(ev, gesture, { once: true, passive: true });
  }
  // if a gesture already happened before this module loaded, start on the next frame
  if (document.visibilityState === 'visible') setTimeout(() => { attachButton(); }, 0);

  return api;
}

export default mountAudio;
