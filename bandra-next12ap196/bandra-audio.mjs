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
  bed: 0.30,          // master level of the bed
  bedMode: 'wash',    // 'wash' broadband city wash | 'events' events only | 'floor' low floor + events
  steps: 0.55,
  horn: 2.20,         // multiplier on the horn peak: it has to cut through the bed
  collect: 1.25,
  shop: 0.26,
  handover: 1.35,      // the money landing: the tray down, then two coins
  crowd: 0.10,        // murmur, scaled by how many people are near
  air: 0.014,         // the thin high layer: fans, a radio two doors down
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

  // ---- 1c. CROWD AND AIR ---------------------------------------------------
  // Two more continuous layers under the bed, quiet enough to be felt rather than
  // heard, which is the point: a wash on its own reads as a motorway, not as a
  // street with people on it.
  //   crowd  a murmur around 450 Hz, two slow LFOs, level following how many
  //          people are near, so an empty stretch goes thin
  //   air    a thin high hiss that drifts across the stereo field: fans, a radio
  //          two doors down, the general Bandra something
  const crowdGain = ctx.createGain(); crowdGain.gain.value = 0; crowdGain.connect(master);
  {
    const s = noiseSrc(white);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 450; bp.Q.value = 0.8;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100;
    const sh = ctx.createStereoPanner(); sh.pan.value = -0.1;
    const base = ctx.createGain(); base.gain.value = 0.55;
    const l1 = ctx.createOscillator(); l1.type = 'sine'; l1.frequency.value = 0.07;
    const l1g = ctx.createGain(); l1g.gain.value = 0.45;
    const l2 = ctx.createOscillator(); l2.type = 'sine'; l2.frequency.value = 0.13;
    const l2g = ctx.createGain(); l2g.gain.value = 0.35;
    l1.connect(l1g); l1g.connect(base.gain);
    l2.connect(l2g); l2g.connect(base.gain);
    s.connect(bp); bp.connect(lp); lp.connect(base); base.connect(sh); sh.connect(crowdGain);
    [s, l1, l2].forEach(x => x.start(now()));
  }
  const airGain = ctx.createGain(); airGain.gain.value = 0; airGain.connect(master);
  {
    const s = noiseSrc(white);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3800;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 0.9;
    const sh = ctx.createStereoPanner(); sh.pan.value = 0.35;
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.043;
    const lg = ctx.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg); lg.connect(sh.pan);
    s.connect(hp); hp.connect(bp); bp.connect(sh); sh.connect(airGain);
    [s, lfo].forEach(x => x.start(now()));
    airGain.gain.setValueAtTime(0, now());
    airGain.gain.linearRampToValueAtTime(O.air, now() + 4);
  }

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
    const peak = 0.065 * level * O.steps * rnd(0.85, 1.15);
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
    tg.gain.exponentialRampToValueAtTime(0.105 * level * O.steps, t0 + 0.008);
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
    const peak = 0.085 * level * O.horn * rnd(0.7, 1.2);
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


  // ---- 6. THE HANDOVER ----------------------------------------------------
  // The end screen used to arrive in whatever was left of the street bed. This is
  // the money landing, and it is the last thing he hears before he decides whether
  // to do another job: the tray set down on the counter, then two coins on steel.
  // Dry and short, no bell, and nothing that sounds like a till.
  function handover(level = 1) {
    fired.handovers = (fired.handovers || 0) + 1;
    const t0 = now();
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(190, t0);
    o.frequency.exponentialRampToValueAtTime(118, t0 + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.150 * level * O.handover, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.17);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + 0.19);
    for (const [off, hz, amp] of [[0.105, 2480, 0.115], [0.198, 3120, 0.085]]) {
      const c = ctx.createOscillator(); c.type = 'triangle'; c.frequency.value = hz;
      const cb = ctx.createBiquadFilter(); cb.type = 'bandpass'; cb.frequency.value = hz; cb.Q.value = 2.4;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, t0 + off);
      cg.gain.exponentialRampToValueAtTime(amp * level * O.handover, t0 + off + 0.004);
      cg.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.11);
      c.connect(cb); cb.connect(cg); cg.connect(master);
      c.start(t0 + off); c.stop(t0 + off + 0.13);
    }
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
    // crowd murmur: follows how many people are near, and never goes to zero
    const near = typeof s.crowd === 'number' ? clamp(s.crowd / 40, 0, 1) : 0.45;
    crowdGain.gain.setTargetAtTime((0.35 + 0.65 * near) * O.crowd, now(), 0.8);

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
  return { update, setMuted, dispose, collect, horn, step, handover, fired, get muted() { return O.muted; }, get time() { return t; }, ctx };
}

// ---------------------------------------------------------------- mount ----

export function mountAudio({ THREE, scene, camera, world, options = {} } = {}) {
  // Nothing here may assume the world exists yet: the page may import this module
  // before the street has loaded, and on a phone that is the normal case.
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

  // ---- the button, hidden ---------------------------------------------------
  // The HUD draws the speaker, top right, and that is the only control a player
  // sees. This module used to append a second one at left:22 bottom:186, which is
  // how a stray speaker ended up floating in the street in next11r. It is still
  // created, because index.html drives it (it clones the HUD node and calls
  // modBtn.click()), but it is display:none from the start and can never be seen.
  const btn = document.createElement('button');
  btn.id = 'bandra-audio-btn';
  btn.type = 'button';
  btn.title = 'street sound';
  btn.setAttribute('aria-label', 'street sound on or off');
  btn.textContent = api.muted ? '\u{1F507}' : '\u{1F50A}';
  btn.style.cssText = 'display:none';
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
      // THE RESUME IS THE WHOLE GAME. A context created on a gesture usually starts
      // running, but not always: iOS hands you a suspended one, and Android does it
      // whenever the creation lands outside the activation. The old code tried once
      // and swallowed the failure, so a suspended context stayed suspended forever
      // and the game was silent with a speaker icon that looked normal. Now it
      // retries on every gesture, and the frame loop checks the state as well.
      const resume = () => {
        if (!api.ctx) return;
        if (api.ctx.state === 'suspended') { try { const p = api.ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (_) {} }
      };
      api.resume = resume;
      api.handover = () => { try { if (api.engine) api.engine.handover(); } catch (_) {} };
      /* THE COLLECT CUE, ON THE SAME HANDLE AS THE HANDOVER. engine.collect() has always fired
         from the card observer below when a slip gets the read class; the hand-over moment is
         the same beat one screen earlier and had no way to ask for it, because this object
         exposed only handover. One line, one sound, no second copy of the cue. */
      api.collect = () => { try { if (api.engine) api.engine.collect(); } catch (_) {} };
      resume();
      const player = () => (window.__foot && window.__foot.game && window.__foot.game.player) || null;
      const car = () => (window.__world && window.__world.car) || null;
      let lastT = performance.now();
      let lastCardUp = false;
      let doorsNow = null;
      let doorTries = 0;
      let frames = 0;
      const tick = (ms) => {
        const dt = clamp((ms - lastT) / 1000, 0, 0.1);
        lastT = ms;
        if (ctx.state !== 'running') resume();
        // the doors were not there at mount time if the world was still loading; take
        // them the first time the scene exists, and keep looking for a while
        if (!doorsNow && doorTries < 300) {
          doorTries++;
          try { if (window.__world && window.__world.scene) { const d = findDoors(); if (d && d.length) doorsNow = d; } } catch (_) {}
        }
        if (api.muted !== engine.muted) engine.setMuted(api.muted);
        if ((frames++ % 15) === 0) {
          window.__soundStatus = 'ready=' + api.ready + ' ' + ctx.state + ' t=' + ctx.currentTime.toFixed(1) +
            ' muted=' + api.muted + ' steps=' + engine.fired.steps + ' horns=' + engine.fired.horns + ' collects=' + engine.fired.collects;
        }
        const p = player();
        const c = car();
        const seated = !!(window.__world && window.__world.input && window.__world.input.drive !== false);
        engine.update(dt, {
          onFoot: !seated,
          speed: seated ? Math.abs((c && c.speed) || 0) : Math.abs((p && p.speed) || 0),
          x: seated ? (c ? c.x : 0) : (p ? p.x : 0),
          z: seated ? (c ? c.z : 0) : (p ? p.z : 0),
          cardUp: false,
          doors: doorsNow || undefined,
          crowd: (window.__crowd && (window.__crowd.count || (window.__crowd.figures && window.__crowd.figures.length))) || 0
        });
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } catch (err) {
      api.error = err && err.message;
    }
  }
  const gesture = () => { if (!started) start(); else if (api.resume) api.resume(); };
  for (const ev of ['pointerdown', 'touchstart', 'keydown']) {
    window.addEventListener(ev, gesture, { passive: true });
  }
  // if a gesture already happened before this module loaded, start on the next frame

  return api;
}

// ---- self-mount -----------------------------------------------------------
// The page may import this module before the game is up, or never call mountAudio at
// all. Either way the street gets sound: mount now, wait for the world inside the
// module instead of refusing to start, and keep trying for five minutes. index.html's
// own mount still wins, because mountAudio() hands back whatever is already on window.
if (typeof window !== 'undefined' && !window.__bandraAudio) {
  const boot = () => {
    if (window.__bandraAudio) return;
    try {
      const w = window.__world;
      mountAudio({ THREE: window.__THREE, scene: w && w.scene, camera: w && w.camera, world: w || null });
      if (window.__bandraAudio && !window.__bandraAudio.ready) {
        window.__soundStatus = 'self-mounted, waiting for a tap';
      }
    } catch (_) {}
  };
  boot();
  const t0 = Date.now();
  const iv = setInterval(() => {
    if (window.__bandraAudio || Date.now() - t0 > 300000) { clearInterval(iv); return; }
    boot();
  }, 500);
}

export default mountAudio;
