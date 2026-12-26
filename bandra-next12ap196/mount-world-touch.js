// mount-world.js — mounts the on-foot character system into the engine's world module.
// The world owns the scene, the camera, the collision and the auto; this file owns
// the person: walking, running, the enter/exit handover and the camera while on foot.
//
//   import { createWorld, PHASE } from './world.mjs';
//   import { mountOnFoot } from './mount-world.js';
//   const world = createWorld(THREE, { device, input, renderer });
//   const foot = await mountOnFoot({ THREE, world, playerGltf, spawn, doors, dom });

import { OnFootGame, bindControls, readControls } from './character.js';

// wrap world.auto (position/setDriver/isOccupied) in the shape the character system wants
function autoShim(auto) {
  const toWorld = (v, heading) => {
    const s = Math.sin(-heading), c = Math.cos(-heading);
    return new (v.constructor === Array ? Object : Object)();
  };
  const shim = {
    external: true,
    group: auto.group,
    x: 0, z: 0, heading: 0, speed: 0,
    occupied: false,
    get pos() { return auto.position; },
    sync() {
      const p = auto.position;
      shim.x = p.x; shim.z = p.z; shim.heading = p.heading; shim.speed = p.speed;
    },
    worldSeat() {
      shim.sync();
      const [sx, sy, sz] = auto.seat;
      const s = Math.sin(-shim.heading), c = Math.cos(-shim.heading);
      return { x: shim.x + (sx * c + sz * s), y: sy, z: shim.z + (-sx * s + sz * c) };
    },
    worldDoor() {
      shim.sync();
      const [dx, , dz] = auto.doorLeft;
      const s = Math.sin(-shim.heading), c = Math.cos(-shim.heading);
      return { x: shim.x + (dx * c + dz * s), y: 0, z: shim.z + (-dx * s + dz * c) };
    },
    setDriver(on) {
      shim.occupied = !!on;
      // world.mjs's setDriver touches an undefined `car` reference today; do not let
      // the engine's bug take the character loop down with it.
      try { auto.setDriver(on); } catch (err) { if (!shim._warned) { shim._warned = true; console.warn('world.auto.setDriver failed:', err.message); } }
    },
  };
  return shim;
}

// the engine's rickshaw ships a placeholder driver (torso, head, arms). Our character
// is the driver, so hide those three meshes once; identified by their local offsets.
const DRIVER_MARKS = [[0, 1.20, -0.34], [0, 1.56, -0.36], [0, 1.12, -0.50]];
function hidePlaceholderDriver(group) {
  let n = 0;
  group.traverse((o) => {
    if (!o.isMesh) return;
    for (const [x, y, z] of DRIVER_MARKS) {
      if (Math.abs(o.position.x - x) < 0.01 && Math.abs(o.position.y - y) < 0.01 && Math.abs(o.position.z - z) < 0.01) {
        o.visible = false; n++;
      }
    }
  });
  return n;
}

export async function mountOnFoot({ THREE, world, playerGltf, spawn, doors = [], dom }) {
  const auto = autoShim(world.auto);
  if (world.auto && world.auto.group) hidePlaceholderDriver(world.auto.group);
  const game = new OnFootGame({
    scene: world.scene,
    camera: world.camera,
    world,
    playerGltf,
    spawn,
    auto,
    doors,
  });
  const controls = bindControls(dom, game.cam);
  if (typeof window !== 'undefined') window.__controls = controls;   // test hook

  // the visible stick owns its own gesture. bindControls listens on the canvas, which
  // the stick used to sit on top of, so a thumb on the ring never reached it and the
  // character never moved. Here the stick element itself writes controls.stick, in the
  // same units bindControls uses, so readControls maps it into camera space unchanged.
  {
    const el = dom && dom.stick, knob = dom && dom.knob;
    const R = 38, DEAD = 0.08;
    let id = null, ox = 0, oy = 0;
    const set = (vx, vy) => { controls.stick.vx = vx; controls.stick.vy = vy; };
    // ONE way out of a gesture, used by every release path. The old handler cleared only
    // on a pointerup carrying the id it had stored, so a release that landed on another
    // element left the stick at its last deflection and every later pointerdown was a
    // no-op: the player walked in a straight line whatever his thumb did. A thumb that
    // leaves the screen must never leave him walking.
    const release = () => {
      id = null; set(0, 0);
      if (knob) knob.style.transform = 'translate(-50%,-50%)';
      if (el) el.classList.remove('active');
    };
    const down = (e) => {
      if (id !== null) return;
      id = e.pointerId; ox = e.clientX; oy = e.clientY;
      // capture routes the pointerup back to this element wherever the finger goes
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      el.classList.add('active');
      e.preventDefault(); e.stopPropagation();
    };
    const move = (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const len = Math.hypot(dx, dy);
      if (len > R){ dx = dx / len * R; dy = dy / len * R; }
      if (knob) knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      const nx = dx / R, ny = dy / R, m = Math.hypot(nx, ny);
      if (m < DEAD) set(0, 0);
      else { const k = (m - DEAD) / (1 - DEAD) / m; set(nx * k, ny * k); }
      e.preventDefault(); e.stopPropagation();
    };
    const up = (e) => {
      if (e.pointerId !== id) return;
      try { el.releasePointerCapture(e.pointerId); } catch (_) {}
      release();
    };
    if (el){
      el.style.pointerEvents = 'auto';
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      // nets for the ways a gesture can end without that pointerup: the capture is lost,
      // the pointer is cancelled elsewhere, the up lands on another element, the tab goes
      // to the background, or the window loses focus mid-drag
      el.addEventListener('lostpointercapture', (e) => { if (e.pointerId === id) release(); });
      addEventListener('pointerup', (e) => { if (e.pointerId === id) release(); }, true);
      addEventListener('pointercancel', (e) => { if (e.pointerId === id) release(); }, true);
      addEventListener('blur', release);
      document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
    }
  }
  // COAST_FIX false restores the old Math.max merge in one edit
  const COAST_FIX = true;
  const input = { mx: 0, my: 0, run: false, steer: 0, throttle: 0, brake: 0, actionEdge: false };
  const state = { mode: 'street', prompt: '' };
  let pendingAction = false;   // the host page's action button feeds this

  // the character system owns one phase: characters (200). The camera phase (300) is
  // shared: the world's chase camera writes while driving, ours writes afterwards.
  world.addSystem('characters', world.PHASE.characters, (dt) => {
    readControls(controls, game.cam.yaw, input);
    // the on-screen gas and brake buttons drive the vehicle, and on foot they walk him
    // forward and back along the camera's heading, on top of whatever the stick says.
    const gas = (world.input.throttle || 0) - (world.input.brake || 0);
    if (game.state !== 'DRIVING' && gas > 0) {
      input.mx += Math.sin(game.cam.yaw) * gas;
      input.my += -Math.cos(game.cam.yaw) * gas;
    }
    // run is the run button's job, not something that switches on at 0.85 of travel:
    // at 0.8 of travel the player must be walking at the walk speed, not sprinting
    // no run threshold: the speed curve is linear in stick magnitude, so there is no cliff
    input.run = false;
    if (pendingAction) { input.actionEdge = true; pendingAction = false; }
    const st = game.update(dt, input);
    state.mode = st;
    state.prompt = game.prompt;
    // hand the vehicle over: the world's own vehicle system drives while we are seated
    world.input.drive = st === 'DRIVING';
    if (st === 'DRIVING') {
      // merge, never clobber: the on-screen gas and brake buttons write straight into
      // world.input, and the stick writes into our input. Both have to survive.
      if (COAST_FIX){
        // one writer, and it can go back to zero: the gas button wins while it is held,
        // otherwise the stick's forward component, otherwise nothing. No Math.max against
        // a remembered value, which is what kept the throttle pinned after release.
        world.input.throttle = window.__gasBtn ? 1 : Math.max(0, input.throttle || 0);
        world.input.brake = window.__brakeBtn ? 1 : Math.max(0, input.brake || 0);
        world.input.steer = input.steer || 0;
      } else {
        world.input.throttle = Math.max(world.input.throttle || 0, input.throttle || 0);
        world.input.brake = Math.max(world.input.brake || 0, input.brake || 0);
        world.input.steer = input.steer || world.input.steer || 0;
      }
      auto.setDriver(true);
    } else if (st === 'ON_FOOT') {
      auto.setDriver(false);
      if (COAST_FIX){ world.input.throttle = 0; world.input.brake = 0; world.input.steer = 0; }
    }
    // the action button is ours alone: display and label in one place. index.html used to
    // set the same button's display from the frame loop, so the affordance depended on the
    // render loop running and two writers shared one control.
    if (dom && dom.action) {
      const show = !!state.prompt;
      dom.action.style.display = show ? 'block' : 'none';
      dom.action.style.visibility = 'visible';
      if (show) dom.action.textContent = state.prompt;
    }
  });

  // our camera must run after the world's chase camera so it wins while on foot
  world.addSystem('onfoot-camera', world.PHASE.camera + 1, () => {});

  return { game, controls, input, state, queueAction() { pendingAction = true; } };
}
