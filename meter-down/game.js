/* Meter Down - front end. The game itself (rules, physics, projection, depth
   sorting) lives in rickshaw.wasm; this file only paints the display list it
   returns, draws the hero auto, and wires input. */
(function () {
  'use strict';

  var canvas = document.getElementById('scene');
  var ctx = canvas.getContext('2d', { alpha: false });
  var wrap = document.getElementById('wrap');

  var elDist = document.getElementById('dist');
  var elClock = document.getElementById('clock');
  var elClockBox = document.getElementById('clockbox');
  var elScore = document.getElementById('score');
  var elCoins = document.getElementById('coins');
  var elFares = document.getElementById('fares');
  var elSpeed = document.getElementById('speed');
  var elBar = document.getElementById('barfill');
  var elDrop = document.getElementById('dropnote');
  var panel = document.getElementById('panel');
  var psub = document.getElementById('psub');
  var prules = document.getElementById('prules');
  var presult = document.getElementById('presult');
  var goBtn = document.getElementById('go');
  var soundBtn = document.getElementById('sound');

  var STRIDE = 13;
  var MAXREC = 1000;

  var wasm = null, hud = null, dl = null, mem = null;
  var cssW = 960, cssH = 600, dpr = 1;

  var input = 0;
  var state = 0;
  var lastEvents = 0;
  var best = 0;
  try { best = parseInt(localStorage.getItem('meterdown.best') || '0', 10) || 0; } catch (e) { best = 0; }

  // ---------------------------------------------------------------- sound
  var actx = null, soundOn = false;
  function audio() {
    if (!actx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      actx = new AC();
    }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function tone(f0, f1, dur, type, vol) {
    if (!soundOn) return;
    var a = audio(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(f0, a.currentTime);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, a.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.05, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0008, a.currentTime + dur);
    o.connect(g); g.connect(a.destination);
    o.start(); o.stop(a.currentTime + dur + 0.02);
  }
  function sfx(ev) {
    if (!soundOn) return;
    if (ev & 1) tone(1180, 1560, 0.07, 'square', 0.04);
    if (ev & 2) { tone(150, 60, 0.28, 'sawtooth', 0.09); }
    if (ev & 4) { tone(520, 780, 0.1, 'triangle', 0.05); }
    if (ev & 8) { tone(660, 990, 0.12, 'triangle', 0.06); setTimeout(function () { tone(990, 1320, 0.12, 'triangle', 0.05); }, 90); }
    if (ev & 16) { tone(523, 523, 0.12, 'triangle', 0.06); setTimeout(function () { tone(784, 784, 0.16, 'triangle', 0.06); }, 120); setTimeout(function () { tone(1046, 1046, 0.26, 'triangle', 0.06); }, 250); }
    if (ev & 32) { tone(300, 90, 0.5, 'sawtooth', 0.07); }
  }
  soundBtn.addEventListener('click', function () {
    soundOn = !soundOn;
    soundBtn.textContent = soundOn ? 'SOUND ON' : 'SOUND OFF';
    if (soundOn) { audio(); tone(660, 880, 0.08, 'triangle', 0.05); }
  });

  // ---------------------------------------------------------------- sizing
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cssW = Math.max(280, wrap.clientWidth);
    cssH = Math.max(240, wrap.clientHeight);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (wasm) wasm.exports.rk_resize(cssW, cssH);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

  // ---------------------------------------------------------------- input
  var keyLeft = false, keyRight = false, keyBrake = false;
  function recompute() {
    input = (keyLeft ? 1 : 0) | (keyRight ? 2 : 0) | (keyBrake ? 4 : 0);
  }
  window.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keyLeft = true; e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keyRight = true; e.preventDefault(); }
    else if (k === ' ' || k === 'ArrowDown' || k === 's' || k === 'S') { keyBrake = true; e.preventDefault(); }
    else if (k === 'Enter' || k === 'r' || k === 'R') { if (state !== 1) start(); e.preventDefault(); }
    recompute();
  });
  window.addEventListener('keyup', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') keyLeft = false;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') keyRight = false;
    else if (k === ' ' || k === 'ArrowDown' || k === 's' || k === 'S') keyBrake = false;
    recompute();
  });

  function pad(el, bit) {
    function on(e) { e.preventDefault(); input |= bit; }
    function off(e) { e.preventDefault(); input &= ~bit; }
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  }
  pad(document.getElementById('bl'), 1);
  pad(document.getElementById('br'), 2);
  pad(document.getElementById('bb'), 4);

  // ---------------------------------------------------------------- boot
  function start() {
    var seed = ((Date.now() ^ (Math.random() * 0xffffffff)) | 0) >>> 0;
    wasm.exports.rk_start(seed || 1);
    state = 1;
    panel.classList.remove('show');
    if (soundOn) tone(440, 660, 0.09, 'triangle', 0.05);
  }
  goBtn.addEventListener('click', start);

  function showPanel(kind) {
    panel.classList.add('show');
    prules.style.display = kind === 'ready' ? '' : 'none';
    if (kind === 'ready') {
      goBtn.textContent = 'START';
      psub.innerHTML = 'One street. One auto. <b>1900 m</b> to the stand, and the meter is running.';
      presult.innerHTML = best > 0 ? '<div class="row"><span>Your best</span><b>' + best + '</b></div>' : '';
    } else if (kind === 'win') {
      goBtn.textContent = 'RUN IT AGAIN';
      psub.innerHTML = 'You made the stand with the meter still ticking.';
      presult.innerHTML = resultHtml('YOU MADE IT', true);
    } else {
      goBtn.textContent = 'TRY AGAIN';
      psub.innerHTML = 'The clock beat you. The stand is still up the road.';
      presult.innerHTML = resultHtml('OUT OF TIME', false);
    }
  }

  var lastRun = { score: 0, coins: 0, fares: 0, crashes: 0, time: 0, dist: 0 };
  function resultHtml(head, won) {
    var r = lastRun;
    var short = Math.max(0, Math.round(1900 - r.dist));
    var rows = '' +
      '<div class="row"><span>Score</span><b>' + r.score + '</b></div>' +
      '<div class="row"><span>Coins collected</span><b>' + r.coins + '</b></div>' +
      '<div class="row"><span>Fares delivered</span><b>' + r.fares + '</b></div>' +
      '<div class="row"><span>Bumps</span><b>' + r.crashes + '</b></div>' +
      '<div class="row"><span>Distance</span><b>' + Math.round(r.dist) + ' m</b></div>' +
      (won
        ? '<div class="row"><span>Time to spare</span><b>' + Math.max(0, Math.round(r.time)) + ' s</b></div>'
        : '<div class="row"><span>Short of the stand by</span><b>' + short + ' m</b></div>') +
      '<div class="row"><span>Best ever</span><b>' + best + '</b></div>';
    return '<span class="big">' + head + '</span>' + rows;
  }

  // ---------------------------------------------------------------- sky
  var skyline = [];
  (function seedSkyline() {
    var s = 20261231;
    function rnd() { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }
    for (var i = 0; i < 60; i++) skyline.push({ w: 16 + rnd() * 46, h: 18 + rnd() * 74 });
  })();

  function paintSky(w, h, horizon, curve) {
    var g = ctx.createLinearGradient(0, 0, 0, horizon + 30);
    g.addColorStop(0, '#1d2a46');
    g.addColorStop(0.45, '#4d4162');
    g.addColorStop(0.78, '#a9715f');
    g.addColorStop(1, '#dda070');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, horizon + 30);

    var sunX = w * 0.56 - curve * 120;
    var sunY = horizon - h * 0.055;
    var rg = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, w * 0.3);
    rg.addColorStop(0, 'rgba(255,214,150,.55)');
    rg.addColorStop(0.35, 'rgba(255,180,120,.16)');
    rg.addColorStop(1, 'rgba(255,180,120,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, horizon + 30);
    ctx.beginPath();
    ctx.arc(sunX, sunY, w * 0.042, 0, 6.2832);
    ctx.fillStyle = 'rgba(255,226,170,.92)';
    ctx.fill();

    // distant skyline, nudged by the street's curve
    var off = -curve * 70;
    var x = -40 + off;
    ctx.fillStyle = 'rgba(46,44,66,.78)';
    var i = 0;
    while (x < w + 40) {
      var b = skyline[i % skyline.length];
      ctx.fillRect(x, horizon - b.h, b.w, b.h + 2);
      x += b.w + 4;
      i++;
    }
    ctx.fillStyle = 'rgba(216,150,110,.35)';
    ctx.fillRect(0, horizon - 2, w, 3);
  }

  // ---------------------------------------------------------------- auto
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawAuto(w, h, lean, speedFrac, t, flash) {
    var padH = (window.innerWidth < 820) ? 96 : 0;
    var W = Math.min(w * 0.27, h * 0.215);
    var H = W * 1.22;
    var cx = w * 0.5 + lean * W * 0.14;
    var baseY = h - padH - Math.max(10, h * 0.03) + Math.sin(t * 16) * 1.5 * speedFrac;

    ctx.save();
    ctx.translate(cx, baseY);
    ctx.rotate(lean * 0.05);

    // shadow on the road
    ctx.beginPath();
    ctx.ellipse(0, 0, W * 0.62, W * 0.075, 0, 0, 6.2832);
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fill();

    var bw = W * 0.47;   // half width at the waist
    var tw = W * 0.40;   // half width at the canopy

    // body
    ctx.beginPath();
    ctx.moveTo(-bw, 0);
    ctx.lineTo(-bw, -H * 0.52);
    ctx.quadraticCurveTo(-bw, -H * 0.66, -tw * 0.99, -H * 0.70);
    ctx.lineTo(-tw, -H * 0.88);
    ctx.quadraticCurveTo(-tw, -H * 0.91, -tw * 0.86, -H * 0.91);
    ctx.lineTo(tw * 0.86, -H * 0.91);
    ctx.quadraticCurveTo(tw, -H * 0.91, tw, -H * 0.88);
    ctx.lineTo(tw * 0.99, -H * 0.70);
    ctx.quadraticCurveTo(bw, -H * 0.66, bw, -H * 0.52);
    ctx.lineTo(bw, 0);
    ctx.closePath();
    var bodyG = ctx.createLinearGradient(0, -H, 0, 0);
    bodyG.addColorStop(0, '#f6d654');
    bodyG.addColorStop(0.55, '#e8bd35');
    bodyG.addColorStop(1, '#c9981f');
    ctx.fillStyle = bodyG;
    ctx.fill();

    // green band along the bottom
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#2b6a49';
    ctx.fillRect(-W, -H * 0.33, W * 2, H * 0.33);
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    ctx.fillRect(-W, -H * 0.332, W * 2, H * 0.008);
    ctx.fillStyle = 'rgba(0,0,0,.10)';
    ctx.fillRect(-W, -H * 0.10, W * 2, H * 0.10);
    ctx.restore();

    // rear window
    roundRect(-tw * 0.82, -H * 0.88, tw * 1.64, H * 0.215, W * 0.025);
    ctx.fillStyle = '#232f3c';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-tw * 0.82, -H * 0.70);
    ctx.lineTo(tw * 0.82, -H * 0.80);
    ctx.lineTo(tw * 0.82, -H * 0.88);
    ctx.lineTo(-tw * 0.82, -H * 0.88);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.fill();

    // black canopy with a small overhang
    ctx.beginPath();
    ctx.moveTo(-tw * 1.08, -H * 0.905);
    ctx.quadraticCurveTo(-tw * 1.14, -H * 0.99, -tw * 0.9, -H * 0.995);
    ctx.lineTo(tw * 0.9, -H * 0.995);
    ctx.quadraticCurveTo(tw * 1.14, -H * 0.99, tw * 1.08, -H * 0.905);
    ctx.closePath();
    ctx.fillStyle = '#191c22';
    ctx.fill();

    // side pillars
    ctx.fillStyle = '#1d2027';
    ctx.fillRect(-bw, -H * 0.70, bw * 0.16, H * 0.18);
    ctx.fillRect(bw - bw * 0.16, -H * 0.70, bw * 0.16, H * 0.18);

    // tail lamps
    ctx.fillStyle = '#d8402c';
    roundRect(-bw * 0.80, -H * 0.40, W * 0.115, H * 0.075, W * 0.02); ctx.fill();
    roundRect(bw * 0.80 - W * 0.115, -H * 0.40, W * 0.115, H * 0.075, W * 0.02); ctx.fill();
    ctx.fillStyle = 'rgba(255,140,100,' + (0.30 + 0.5 * speedFrac) + ')';
    roundRect(-bw * 0.79, -H * 0.392, W * 0.08, H * 0.04, W * 0.015); ctx.fill();
    roundRect(bw * 0.79 - W * 0.08, -H * 0.392, W * 0.08, H * 0.04, W * 0.015); ctx.fill();

    // number plate
    ctx.fillStyle = '#f2ecdd';
    roundRect(-W * 0.115, -H * 0.235, W * 0.23, H * 0.085, W * 0.012);
    ctx.fill();
    ctx.fillStyle = '#20242c';
    ctx.fillRect(-W * 0.08, -H * 0.198, W * 0.16, H * 0.014);

    // wheels, poking out past the body
    ctx.fillStyle = '#111318';
    roundRect(-bw - W * 0.055, -W * 0.20, W * 0.10, W * 0.20, W * 0.035); ctx.fill();
    roundRect(bw - W * 0.045, -W * 0.20, W * 0.10, W * 0.20, W * 0.035); ctx.fill();

    if (flash > 0.01) {
      ctx.globalAlpha = flash * 0.45;
      ctx.fillStyle = '#fff6c8';
      ctx.beginPath();
      ctx.ellipse(0, -H * 0.45, bw * 1.3, H * 0.6, 0, 0, 6.2832);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- paint
  function paint(evAcc) {
    var w = cssW, h = cssH;
    var horizon = h * 0.40;
    var curve = hud[16] || 0;
    var shake = hud[12] || 0;
    var lean = hud[11] || 0;
    var speedFrac = hud[22] || 0;
    var t = hud[15] || 0;

    ctx.save();
    if (shake > 0.01) {
      var s = shake * 9;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    paintSky(w, h, horizon, curve);

    var n = wasm.exports.rk_dl_count();
    if (n > MAXREC) n = MAXREC;
    for (var i = 0; i < n; i++) {
      var o = i * STRIDE;
      var op = dl[o];
      var r = dl[o + 2] | 0, g2 = dl[o + 3] | 0, b = dl[o + 4] | 0;
      ctx.fillStyle = 'rgb(' + r + ',' + g2 + ',' + b + ')';
      if (op === 0) {
        var npts = dl[o + 1] | 0;
        ctx.beginPath();
        ctx.moveTo(dl[o + 5], dl[o + 6]);
        for (var k = 1; k < npts; k++) ctx.lineTo(dl[o + 5 + k * 2], dl[o + 6 + k * 2]);
        ctx.closePath();
        ctx.fill();
      } else if (op === 1) {
        ctx.fillRect(dl[o + 5], dl[o + 6], dl[o + 7], dl[o + 8]);
      } else if (op === 2) {
        var rad = dl[o + 7];
        if (rad > 0.2) {
          ctx.beginPath();
          ctx.arc(dl[o + 5], dl[o + 6], rad, 0, 6.2832);
          ctx.fill();
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(dl[o + 5], dl[o + 6]);
        ctx.lineTo(dl[o + 7], dl[o + 8]);
        ctx.lineTo(dl[o + 9], dl[o + 10]);
        ctx.closePath();
        ctx.fill();
      }
    }

    drawAuto(w, h, lean, speedFrac, t, hud[13] || 0);

    // vignette
    var vg = ctx.createRadialGradient(w * 0.5, h * 0.55, h * 0.32, w * 0.5, h * 0.55, h * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(8,6,14,.45)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // ---------------------------------------------------------------- hud
  function paintHud() {
    var dist = hud[1] || 0;
    var goal = hud[2] || 1900;
    var tl = hud[3] || 0;
    var score = hud[4] | 0;
    elDist.textContent = Math.max(0, Math.round(goal - dist));
    elClock.textContent = Math.ceil(tl);
    elScore.textContent = score;
    elCoins.textContent = hud[5] | 0;
    elFares.textContent = hud[6] | 0;
    elSpeed.textContent = Math.round(hud[8] || 0);
    elBar.style.width = Math.max(0, Math.min(100, (dist / goal) * 100)) + '%';
    if (tl <= 15 && state === 1) elClockBox.classList.add('warn');
    else elClockBox.classList.remove('warn');
    if (hud[9] > 0.5) {
      elDrop.classList.add('on');
      elDrop.textContent = 'FARE ON BOARD - STOP BOARD IN ' + Math.round(hud[10]) + ' m';
    } else {
      elDrop.classList.remove('on');
    }
  }

  // ---------------------------------------------------------------- loop
  var acc = 0, prev = 0, running = false;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!wasm) return;
    if (!prev) prev = ts;
    var dt = (ts - prev) / 1000;
    prev = ts;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.25) dt = 0.25;

    var evAcc = 0;
    if (state === 1) {
      acc += dt;
      var guard = 0;
      while (acc >= 1 / 60 && guard < 4) {
        wasm.exports.rk_step(1 / 60, input);
        evAcc |= hud[17] | 0;
        acc -= 1 / 60;
        guard++;
      }
      if (guard === 4) acc = 0;
    } else {
      acc = 0;
    }

    if (evAcc) sfx(evAcc);

    var st = hud[0] | 0;
    if (st !== state) {
      if (st === 2 || st === 3) {
        lastRun = {
          score: hud[4] | 0, coins: hud[5] | 0, fares: hud[6] | 0,
          crashes: hud[7] | 0, time: hud[3] || 0, dist: hud[1] || 0
        };
        if (lastRun.score > best) {
          best = lastRun.score;
          try { localStorage.setItem('meterdown.best', String(best)); } catch (e) {}
        }
        state = st;
        showPanel(st === 2 ? 'win' : 'lose');
      } else {
        state = st;
      }
    }

    paint(evAcc);
    paintHud();
  }

  // ---------------------------------------------------------------- load
  function boot(mod) {
    wasm = mod;
    mem = wasm.exports.memory;
    hud = new Float32Array(mem.buffer, wasm.exports.rk_hud_ptr(), 24);
    dl = new Float32Array(mem.buffer, wasm.exports.rk_dl_ptr(), MAXREC * STRIDE);
    resize();
    wasm.exports.rk_init(1);
    state = 0;
    showPanel('ready');
    requestAnimationFrame(frame);
  }

  fetch('rickshaw.wasm')
    .then(function (r) {
      if (!r.ok) throw new Error('wasm fetch failed: ' + r.status);
      if (WebAssembly.instantiateStreaming) {
        return WebAssembly.instantiateStreaming(r, {}).then(function (o) { return o.instance; });
      }
      return r.arrayBuffer().then(function (b) {
        return WebAssembly.instantiate(b, {}).then(function (o) { return o.instance; });
      });
    })
    .catch(function (err) {
      return fetch('rickshaw.wasm').then(function (r) { return r.arrayBuffer(); })
        .then(function (b) { return WebAssembly.instantiate(b, {}); })
        .then(function (o) { return o.instance; });
    })
    .then(boot)
    .catch(function (e) {
      document.getElementById('presult').textContent = 'The auto did not start: ' + e.message;
      panel.classList.add('show');
    });

  // expose a tiny hook so an automated check can drive the game
  window.__meterdown = {
    step: function (dt, inp) { if (wasm) { wasm.exports.rk_step(dt, inp | 0); return Array.prototype.slice.call(hud); } return null; },
    start: function (seed) { if (wasm) { wasm.exports.rk_start(seed | 0); state = 1; panel.classList.remove('show'); } },
    hud: function () { return hud ? Array.prototype.slice.call(hud) : null; },
    dl: function () { return dl; },
    dlcount: function () { return wasm ? wasm.exports.rk_dl_count() : 0; },
    setState: function (s) { state = s; },
    panel: function (kind, run) { if (run) lastRun = run; showPanel(kind); }
  };
})();
