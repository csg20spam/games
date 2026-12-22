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
  const input = { mx: 0, my: 0, run: false, steer: 0, throttle: 0, brake: 0, actionEdge: false };
  const state = { mode: 'street', prompt: '' };

  // the character system owns one phase: characters (200). The camera phase (300) is
  // shared: the world's chase camera writes while driving, ours writes afterwards.
  world.addSystem('characters', world.PHASE.characters, (dt) => {
    readControls(controls, game.cam.yaw, input);
    const st = game.update(dt, input);
    state.mode = st;
    state.prompt = game.prompt;
    // hand the vehicle over: the world's own vehicle system drives while we are seated
    world.input.drive = st === 'DRIVING';
    if (st === 'DRIVING') {
      world.input.throttle = input.throttle;
      world.input.brake = input.brake;
      world.input.steer = input.steer;
      auto.setDriver(true);
    } else {
      world.input.throttle = 0; world.input.brake = 0; world.input.steer = 0;
      if (st === 'ON_FOOT') auto.setDriver(false);
    }
    if (dom && dom.action) {
      const show = !!state.prompt;
      dom.action.style.visibility = show ? 'visible' : 'hidden';
      if (show) dom.action.textContent = state.prompt;
    }
  });

  // our camera must run after the world's chase camera so it wins while on foot
  world.addSystem('onfoot-camera', world.PHASE.camera + 1, () => {});

  return { game, controls, input, state };
}
