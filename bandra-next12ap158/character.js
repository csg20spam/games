// character.js — on-foot character system for the Bandra city game, phase one.
// Player: walk / run / enter auto / drive / exit / walk through a doorway.
// Built against the world contract: groundHeight(x,z), solid(x,z,r), lanes, doors, auto anchors.
// Drop-in for the engine agent: pass a `world` adapter and a THREE.Scene.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const CFG = {
  walkSpeed: 1.6,       // partial stick: a walk
  runSpeed: 3.7,        // full deflection of the stick is a run
  accel: 15,
  decel: 22,
  turnRate: 7.0,       // rad/s: 180 degrees in 0.433 s, a full reversal end to end in 0.47 s
  accelTime: 0.28,     // seconds from standing to full walk (spec)
  decelTime: 0.18,     // seconds from full walk to a stop (spec)
  deadZone: 0.167,     // same dead zone as the driving stick: 9 px on the 54 px ring
  radius: 0.32,
  height: 1.68,
  camDist: 3.6,        // pulled back 1.2 m: at 2.8 the avatar filled the middle of the frame and hid the street        // authored boom: 2.8 - 2v/omega, so the visible boom stays 2.8 m
  camOmega: 9,
  camHeight: 2.05,     // raised 0.35 m, which drops the horizon and puts his head below the midpoint
  camDriveDist: 6.4,
  camDriveHeight: 1.25,
  camFov: 58,          // kept for reference only: the fov is derived from camFovH
  camFovH: 78,         // horizontal fov cap. 58 vertical at aspect 1.97 was 96 horizontal,
                       // which leaned the buildings out at the edges and smeared the frontage
  camFovDrive: 64,
  enterRange: 2.6,
  exitSpeed: 3.0,
  /* THE AUTO'S OWN BOX, so the camera can tell "still inside the cab" from "in the street".
     Measured off the build: x span 1.41 m, z span 2.34 m, roof 1.77 m. */
  cabHalfX: 0.72, cabHalfZ: 1.18, cabRoofY: 1.77,
  seatDrop: 0.0,   // the pack's SitDown clip leaves the head above the canopy; drop the root to tuck it in
  doorRange: 1.8,
  // natural ground speeds measured from the Quaternius clips (foot excursion per cycle)
  walkNatural: 1.41,
  runNatural: 2.41,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
// critically damped spring (implicit), the same form the chase camera uses
function spring(cur, vel, target, omega, dt){
  const f = 1 + 2 * dt * omega, oo = omega * omega;
  const hoo = dt * oo, hhoo = dt * hoo, det = 1 / (f + hhoo);
  const nv = (vel + hoo * (target - cur)) * det;
  const nx = (cur * f + dt * vel + hhoo * target) * det;
  return [nx, nv];
}
const approach = (cur, want, maxDelta) => cur + clamp(want - cur, -maxDelta, maxDelta);
/* A NON-FINITE ANGLE IS NOT A HEADING, AND NORMALISING ONE CAN NEVER SUCCEED. These two whiles
   subtract 2*PI from a value that never changes when it is Infinity, so the loop never exits, never
   allocates and never calls anything - which is why the page wedges with no safepoint a debugger can
   reach and no console line to say where. One division by a zero-length dt upstream is enough to
   produce it. Guard the INPUT, not the loop: the loop is the symptom. */
const wrapPi = (a) => {
  if (!isFinite(a)) return 0;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

// ---------------------------------------------------------------- player ----

export class Player {
  constructor(world, gltf) {
    this.world = world;
    this.group = new THREE.Group();
    this.model = gltf.scene;
    // model is ~3.18 units tall in its own space (mesh node carries the scale)
    const box = new THREE.Box3().setFromObject(this.model);
    const h = box.max.y - box.min.y;
    this.scale = CFG.height / h;
    this.model.scale.setScalar(this.scale);
    this.model.position.y = -box.min.y * this.scale;
    // the pack ships linear-space base colours that read almost black; repaint by part name
    const PALETTE = {
      Skin: 0xa9714b, Shirt: 0x46628a, Pants: 0x4a4038, Belt: 0x33261c,
      Face: 0xf4efe6, Hair: 0x241a13,
    };
    this.model.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.frustumCulled = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          m.roughness = 1; m.metalness = 0;
          const c = PALETTE[m.name];
          if (c !== undefined) m.color.setHex(c);
        }
      }
    });
    this.model.rotation.y = Math.PI;   // the pack's mesh faces +Z; our forward is -Z
    this.group.add(this.model);

    this.mixer = new THREE.AnimationMixer(this.model);
    this.clips = {};
    for (const c of gltf.animations) this.clips[c.name] = c;
    this.actions = {};
    for (const name of ['Idle', 'Walk', 'Run', 'SitDown', 'StandUp', 'Jump', 'Punch']) {
      const clip = this.clips[name];
      if (!clip) continue;
      const a = this.mixer.clipAction(clip);
      a.enabled = true;
      a.setEffectiveWeight(0);
      a.play();
      this.actions[name] = a;
    }
    if (this.actions.Idle) this.actions.Idle.setEffectiveWeight(1);

    // the shipped figure has no clips and no skeleton: three meshes, one per state.
    // The mixer would find nothing and slide him along in the idle pose with no error,
    // so switch the meshes by speed instead.
    this.poseMeshes = null;
    if (!gltf.animations || !gltf.animations.length){
      const byName = {};
      this.model.traverse((o) => { if (o.isMesh) byName[o.name] = o; });
      const idle = byName.player_idle, walk = byName.player_walk, run = byName.player_run;
      if (idle && walk && run){
        this.poseMeshes = { idle, walk, run };
        walk.visible = false; run.visible = false;
      } else {
        console.warn('[player] no clips and no player_idle/walk/run meshes:', Object.keys(byName).join(','));
      }
    }

    // arm bones for the hands-on-the-handlebar pose while driving
    this.armBones = [];
    this.model.traverse((o) => {
      if (!o.isBone) return;
      const off = { UpperArmL: 0.75, UpperArmR: 0.75, LowerArmL: 0.5, LowerArmR: 0.5 }[o.name];
      if (off !== undefined) {
        this.armBones.push({ bone: o, off: new THREE.Quaternion().setFromEuler(new THREE.Euler(off, 0, 0)) });
      }
    });
    this.drivePose = 0;

    // seated hip height, measured once by posing the SitDown clip at its end
    this.seatedHipY = this._measureSeatedHip();

    this.x = 0; this.z = 0; this.y = 0;
    this.vx = 0; this.vz = 0;
    this.heading = 0;
    this.speed = 0;
    this.state = 'idle';
    this.locked = false;

    // contact shadow
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g2 = cv.getContext('2d');
    const grad = g2.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(0,0,0,0.5)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g2.fillStyle = grad; g2.fillRect(0, 0, 64, 64);
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.05, 1.05),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false })
    );
    this.shadow.rotation.x = -Math.PI / 2;
  }

  _measureSeatedHip() {
    const act = this.actions.SitDown;
    if (!act) return 0.45;
    const keep = this.mixer.time;
    const weights = {};
    for (const k in this.actions) { weights[k] = this.actions[k].getEffectiveWeight(); this.actions[k].setEffectiveWeight(k === 'SitDown' ? 1 : 0); }
    this.mixer.setTime(act.getClip().duration);
    this.model.updateMatrixWorld(true);
    let hips = null;
    this.model.traverse((o) => { if (o.isBone && /^Hips$/i.test(o.name)) hips = o; });
    let y = 0.45;
    if (hips) { const p = new THREE.Vector3(); hips.getWorldPosition(p); y = p.y - this.group.position.y; }
    this.mixer.setTime(keep);
    for (const k in this.actions) this.actions[k].setEffectiveWeight(weights[k]);
    return y;
  }

  placeAt(x, z, heading) {
    this.x = x; this.z = z; this.heading = heading;
    this.vx = this.vz = 0; this.speed = 0;
    this.y = this.world.groundHeight(x, z);
    this.sync();
  }

  sync() {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.heading;
    if (this.shadow.parent) {
      this.shadow.position.set(this.x, this.world.groundHeight(this.x, this.z) + 0.015, this.z);
    }
  }

  // input: {x, y} already in world space, magnitude 0..1; run: bool
  update(dt, input, run) {
    this.ticks = (this.ticks || 0) + 1;
    this.lastDt = dt; this.lastMag = Math.hypot(input.x, input.y);
    // inside the dead zone the body neither turns nor creeps: it holds the heading the
    // player last chose. The stick is already in camera space (readControls).
    const magRaw = Math.hypot(input.x, input.y);
    const mag = magRaw < CFG.deadZone ? 0 : Math.min(1, magRaw);

    let remain = 0;
    if (mag > 0 && !this.locked){
      const targetHeading = Math.atan2(input.x, -input.y);
      let d = wrapPi(targetHeading - this.heading);
      const step = Math.min(Math.abs(d), CFG.turnRate * dt);   // 7 rad/s, never faster
      this.heading += Math.sign(d) * step;
      remain = Math.abs(wrapPi(targetHeading - this.heading));
    }
    // speed is along the body's facing, scaled by how far the body still has to turn,
    // so a reversal stops him, pivots him and walks him back rather than moonwalking
    // one curve, no cliff: speed is runSpeed times the stick magnitude after the
    // deadzone rescale. 3.7 at full travel, 1.69 at half, zero at a resting thumb.
    const topSpeed = CFG.runSpeed;
    const wantSpeed = (this.locked || mag === 0) ? 0 : topSpeed * mag * Math.max(0, Math.cos(remain));
    const rampTime = wantSpeed > this.speed ? CFG.accelTime : CFG.decelTime;
    this.speed = approach(this.speed, wantSpeed, (topSpeed / rampTime) * dt);
    if (this.speed < 0.01 && wantSpeed === 0) this.speed = 0;
    const fx0 = Math.sin(this.heading), fz0 = -Math.cos(this.heading);
    this.vx = fx0 * this.speed; this.vz = fz0 * this.speed;

    const prevX = this.x, prevZ = this.z;
    let nx = this.x + this.vx * dt;
    let nz = this.z + this.vz * dt;
    const hit = this.world.solid(nx, nz, CFG.radius);
    if (hit) {
      nx = hit.x; nz = hit.z;
      // kill the velocity into the wall, keep the slide
      const vn = this.vx * hit.nx + this.vz * hit.nz;
      if (vn < 0) { this.vx -= vn * hit.nx; this.vz -= vn * hit.nz; }
    }
    // the walker stays inside the same square the car is clamped to. Without this he can
    // walk out of the tile into the fringe, where there are no lanes and no street names.
    const B = this.world.bounds || [-1000, -1000, 1000, 1000];
    nx = clamp(nx, B[0] + 7.2, B[2] - 7.2);
    nz = clamp(nz, B[1] + 7.2, B[3] - 7.2);
    this.x = nx; this.z = nz;

    /* THE CYCLE FOLLOWS THE GROUND, NOT THE THUMB. Commanded speed says what the stick asked
       for; displacement says what actually happened. A player pressed against a wall has full
       stick and no movement, and the run cycle was telling him he was running. So the
       measured ground speed drives the animation, and when the stick is pushing and the
       ground is not moving, the body turns to face what is stopping it - a wall reads as a
       wall instead of as a bug. */
    const inst = Math.hypot(this.x - prevX, this.z - prevZ) / Math.max(dt, 1e-4);
    this.groundSpeed = damp(this.groundSpeed == null ? inst : this.groundSpeed, inst, 12, dt);
    this.pushedIntoWall = mag > 0.2 && inst < 0.15;
    if (this.pushedIntoWall && hit) this.heading = Math.atan2(-hit.nx, hit.nz);
    this.y = damp(this.y, this.world.groundHeight(this.x, this.z), 14, dt);
    this.sync();
    this.updateAnim(dt);
  }

  updateAnim(dt) {
    const s = this.pushedIntoWall ? 0 : (this.groundSpeed == null ? this.speed : this.groundSpeed);
    if (this.poseMeshes){
      const { idle, walk, run } = this.poseMeshes;
      const wantRun = s > 3.0, wantWalk = s > 0.1;
      run.visible = wantRun;
      walk.visible = wantWalk && !wantRun;
      idle.visible = !wantWalk;
      return;
    }
    const idle = this.actions.Idle, walk = this.actions.Walk, run = this.actions.Run;
    if (!idle || !walk || !run) return;
    const runMix = clamp((s - 2.2) / 1.1, 0, 1);
    const walkMix = clamp(s / 1.1, 0, 1) * (1 - runMix);
    const idleMix = 1 - walkMix - runMix;
    idle.setEffectiveWeight(idleMix);
    walk.setEffectiveWeight(walkMix);
    run.setEffectiveWeight(runMix);
    walk.timeScale = clamp(s / CFG.walkNatural, 0, 1.7);
    run.timeScale = clamp(s / CFG.runNatural, 0, 1.7);
    this.mixer.update(dt);
    if (this.drivePose > 0.01 && this.armBones.length) {
      const w = this.drivePose;
      for (const { bone, off } of this.armBones) {
        const q = new THREE.Quaternion().slerp(off, w);
        bone.quaternion.multiply(q);
      }
    }
  }

  playOnce(name) {
    const a = this.actions[name];
    if (!a) return 0;
    for (const k in this.actions) this.actions[k].setEffectiveWeight(k === name ? 1 : 0);
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.setEffectiveWeight(1);
    a.play();
    return a.getClip().duration;
  }

  playLoop(name) {
    const a = this.actions[name];
    if (!a) return;
    for (const k in this.actions) this.actions[k].setEffectiveWeight(k === name ? 1 : 0);
    a.setLoop(THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = false;
    a.setEffectiveWeight(1);
    a.play();
  }
}

// ---------------------------------------------------------------- camera ----

export class ThirdPersonCamera {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.yaw = 0;
    this.pitch = 0.1;
    this.curDist = CFG.camDist;
    this.curHeight = CFG.camHeight;
    this.fromDist = CFG.camDist;
    this.fromHeight = CFG.camHeight;
    this.fromFov = CFG.camFov;
    this.target = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    this.velX = this.velY = this.velZ = 0;
    this.blend = 1;
    this.dragging = false;
    this.lastDrag = -99;
    this.time = 0;
  }

  drag(dx, dy) {
    this.yaw -= dx * 0.0070;   // 0.40 degrees per pixel, inside the 0.30-0.40 spec band
    this.pitch = clamp(this.pitch + dy * 0.004, -0.15, 0.75);
    this.lastDrag = this.time;
  }

  handover() {
    this.blend = 0;
    this.fromDist = this.curDist;
    this.fromHeight = this.curHeight;
    this.fromFov = this.camera.fov;
  }

  update(dt, targetPos, heading, opts = {}) {
    /* THE STUDIO CAMERA. A one-shot override so a frame can be shot from a chosen place
       without rebuilding the page or driving there: set window.__camSnap = {x, y, z, tx, tz,
       hold} and the next update puts the camera there looking at (tx, y+1.35, tz). With hold
       false it is consumed once and the rig resumes; with hold true it is re-applied every
       frame, which is what a screenshot a second later needs. It exists because every visual
       question tonight - the reversed band, the floating awning, the two awning instances in
       the whole frustum - needed a camera in a particular place, and the only way to get one
       was to drive. It touches nothing unless the global is set. */
    const snap = window.__camSnap;
    if (snap && typeof snap.x === 'number') {
      const tx = (typeof snap.tx === 'number') ? snap.tx : snap.x;
      const tz = (typeof snap.tz === 'number') ? snap.tz : snap.z;
      /* typeof, NOT TRUTHINESS - a y or eye of 0 is legitimate and `|| 0` / `|| 1.6` would
         replace it silently. Same rule as the driving rig in world-r1.mjs. */
      const cy = (typeof snap.y === 'number') ? snap.y : 0;
      const ceye = (typeof snap.eye === 'number') ? snap.eye : 1.6;
      this.target.set(tx, cy + 1.35, tz);
      this.pos.set(snap.x, cy + ceye, snap.z);
      this.camera.position.copy(this.pos);
      this.camera.lookAt(this.target);
      this.blend = 1;
      if (!snap.hold) delete window.__camSnap;
      return;
    }
    this.time += dt;
    const driving = !!opts.driving;
    const speed = opts.speed || 0;
    const moving = speed > 0.4;

    // on foot the camera's yaw comes only from the look drag. It used to spring toward
    // the body heading whenever he moved, which rotated the stick frame with him and made
    // the control feel like it was fighting the view.
    if (driving && moving && this.time - this.lastDrag > 1.1) {
      const want = heading;
      let d = want - this.yaw;
      /* THE SAME GUARD AS wrapPi, IN THE ONE LOOP THAT IS WRITTEN OUT BY HAND. Infinity - Infinity
         is NaN, and NaN fails both comparisons, so the NaN case was harmless by accident; Infinity
         itself is the one that hangs. It arrives when either heading or this.yaw is non-finite. */
      if (!isFinite(d)) d = 0;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * clamp((driving ? 2.4 : 1.2) * dt, 0, 1);
    }

    if (!driving) {
      // the on-foot boom, to the spec: authored 2.8 - 2v/omega so the visible boom stays
      // 2.8 m at every speed, 1.5 m up, looking 3 m ahead at 1.2 m. Critically damped at
      // omega 9, position only: the yaw comes from the drag and nothing else.
      let authored = Math.max(1.6, CFG.camDist - 2 * speed / CFG.camOmega);
      const dirX = -Math.sin(this.yaw), dirZ = Math.cos(this.yaw);
      const hit = this.world.raycast2D(targetPos.x, targetPos.z, targetPos.x + dirX * authored, targetPos.z + dirZ * authored, 0.3);
      if (hit < 1) authored = Math.max(1.6, hit * authored - 0.3);
      const wx = targetPos.x + dirX * authored;
      const wz = targetPos.z + dirZ * authored;
      const wy = targetPos.y + CFG.camHeight + Math.sin(this.pitch) * authored;
      if (!this.pos.lengthSq()) this.pos.set(wx, wy, wz);
      [this.pos.x, this.velX] = spring(this.pos.x, this.velX, wx, CFG.camOmega, dt);
      [this.pos.y, this.velY] = spring(this.pos.y, this.velY, wy, CFG.camOmega, dt);
      [this.pos.z, this.velZ] = spring(this.pos.z, this.velZ, wz, CFG.camOmega, dt);
      this.camera.position.copy(this.pos);
      const lx = targetPos.x + Math.sin(this.yaw) * 3;
      const lz = targetPos.z - Math.cos(this.yaw) * 3;
      this.camera.lookAt(lx, targetPos.y + 0.45 + this.pitch * 3, lz);   /* was 1.2: his feet sat 63 px below the frame */
      const hFov = this.camera.aspect >= 1 ? CFG.camFovH : CFG.camFovH * 0.86;
      const vFov = 2 * Math.atan(Math.tan(hFov * Math.PI / 360) / this.camera.aspect) * 180 / Math.PI;
      if (Math.abs(this.camera.fov - vFov) > 0.02){
        this.camera.fov = damp(this.camera.fov, vFov, 8, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    const wantDist = driving ? CFG.camDriveDist : CFG.camDist;
    const wantHeight = driving ? CFG.camDriveHeight : CFG.camHeight;
    /* a horizontal fov, not a vertical one: the aspect does the work, so a wide phone
       does not get a 96 degree lens that leans the buildings out at the edges */
    const hWant = (driving ? CFG.camFovH + 4 : CFG.camFovH) + clamp(speed / 13, 0, 1) * 3;
    const aspect = this.camera.aspect || 1.968;
    const wantFov = 2 * Math.atan(Math.tan(hWant * Math.PI / 360) / aspect) * 180 / Math.PI;

    this.blend = Math.min(1, this.blend + dt / 0.5);
    const b = this.blend * this.blend * (3 - 2 * this.blend);
    this.curDist = damp(this.curDist, this.fromDist + (wantDist - this.fromDist) * b, 10, dt);
    this.curHeight = damp(this.curHeight, this.fromHeight + (wantHeight - this.fromHeight) * b, 10, dt);
    const fov = this.fromFov + (wantFov - this.fromFov) * b;
    if (Math.abs(this.camera.fov - fov) > 0.02) {
      this.camera.fov = damp(this.camera.fov, fov, 8, dt);
      this.camera.updateProjectionMatrix();
    }

    const tgt = new THREE.Vector3(targetPos.x, targetPos.y + (driving ? 0.95 : 0.45), targetPos.z);
    this.target.lerp(tgt, 1 - Math.exp(-14 * dt));

    const hd = this.curDist * Math.cos(this.pitch);
    const want = new THREE.Vector3(
      this.target.x - Math.sin(this.yaw) * hd,
      this.target.y + this.curHeight + Math.sin(this.pitch) * this.curDist,
      this.target.z + Math.cos(this.yaw) * hd
    );

    // boom collision: a wall behind shortens the boom but never collapses it onto the player
    const MIN_BOOM = 1.8;
    const hit = this.world.raycast2D(this.target.x, this.target.z, want.x, want.z, 0.3);
    if (hit < 1) {
      const free = hit * this.curDist;
      const allowed = Math.max(MIN_BOOM, free - 0.35);
      const t = Math.min(1, allowed / Math.max(0.001, this.curDist));
      want.x = this.target.x + (want.x - this.target.x) * t;
      want.z = this.target.z + (want.z - this.target.z) * t;
      want.y = this.target.y + (want.y - this.target.y) * t;
      if (free < 2.4) {
        // no room behind: rise and look down over the shoulder instead of sitting in the wall
        want.y = Math.max(want.y, this.target.y + 2.7);
      } else {
        want.y += (1 - t) * 0.6;
      }
    }

    const gh = this.world.groundHeight(want.x, want.z);
    if (want.y < gh + 0.45) want.y = gh + 0.45;

    if (!this.pos.lengthSq()) this.pos.copy(want);
    this.pos.lerp(want, 1 - Math.exp(-(driving ? 11 : 6.7) * dt));
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.target);
  }

  snap(targetPos, heading) {
    this.yaw = heading;
    this.blend = 1;
    this.fromDist = this.curDist;
    this.fromHeight = this.curHeight;
    this.fromFov = this.camera.fov;
    this.target.set(targetPos.x, targetPos.y + 1.35, targetPos.z);
    this.pos.set(
      targetPos.x - Math.sin(this.yaw) * this.curDist,
      targetPos.y + this.curHeight + Math.sin(this.pitch) * this.curDist,
      targetPos.z + Math.cos(this.yaw) * this.curDist
    );
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.target);
  }
}

// ------------------------------------------------------------------ auto ----

export class Auto {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    const paintBlack = new THREE.MeshLambertMaterial({ color: 0x1b1d20 });
    const paintYellow = new THREE.MeshLambertMaterial({ color: 0xf3c400 });
    const paintDark = new THREE.MeshLambertMaterial({ color: 0x2b2e33 });
    const glass = new THREE.MeshLambertMaterial({ color: 0x9fb3c0, transparent: true, opacity: 0.42 });
    const part = (geo, mat, x, y, z, rot) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      this.group.add(m);
      return m;
    };
    part(new THREE.BoxGeometry(1.18, 0.30, 1.90), paintDark, 0, 0.50, 0.02);
    part(new THREE.BoxGeometry(1.28, 0.50, 1.62), paintBlack, 0, 0.74, 0.12);
    part(new THREE.BoxGeometry(1.32, 0.11, 1.66), paintYellow, 0, 1.01, 0.12);
    part(new THREE.BoxGeometry(1.22, 0.46, 0.13), paintYellow, 0, 1.16, 0.83);
    part(new THREE.BoxGeometry(1.30, 0.55, 0.40), paintBlack, 0, 1.22, -0.80);
    part(new THREE.BoxGeometry(1.34, 0.09, 1.58), paintYellow, 0, 1.98, 0.16);
    for (const px of [-0.62, 0.62]) for (const pz of [-0.52, 0.78])
      part(new THREE.BoxGeometry(0.055, 0.92, 0.055), paintDark, px, 1.52, pz);
    part(new THREE.BoxGeometry(1.02, 0.52, 0.04), glass, 0, 1.74, -0.72, [-0.20, 0, 0]);
    part(new THREE.BoxGeometry(0.09, 0.09, 0.42), paintDark, 0, 1.34, -0.60);
    part(new THREE.BoxGeometry(0.60, 0.30, 0.30), new THREE.MeshLambertMaterial({ color: 0x2a2d33 }), 0, 1.02, 0.42);
    const wheelGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.12, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x16181c });
    this.wheels = [
      part(wheelGeo, wheelMat, 0, 0.26, -0.92),
      part(wheelGeo, wheelMat, -0.57, 0.26, 0.70),
      part(wheelGeo, wheelMat, 0.57, 0.26, 0.70),
    ];
    part(new THREE.BoxGeometry(0.09, 0.07, 0.03), new THREE.MeshBasicMaterial({ color: 0xd23b2a }), -0.42, 0.80, 0.94);
    part(new THREE.BoxGeometry(0.09, 0.07, 0.03), new THREE.MeshBasicMaterial({ color: 0xd23b2a }), 0.42, 0.80, 0.94);
    part(new THREE.SphereGeometry(0.085, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }), 0, 1.12, -1.02);

    // anchors, in the auto's local space (matches the engine contract)
    this.seat = new THREE.Vector3(0, 0.84, -0.22);
    this.door = new THREE.Vector3(-0.78, 0, 0.10);
    this.bounds = new THREE.Vector3(1.36, 1.9, 2.0);

    this.x = 0; this.z = 0; this.heading = 0; this.speed = 0; this.steer = 0;
    this.maxSpeed = 13.6; this.maxReverse = 3.2; this.wheelBase = 2.05;
    this.occupied = false;
    this.bump = 0;
  }

  placeAt(x, z, heading) { this.x = x; this.z = z; this.heading = heading; this.speed = 0; this.steer = 0; this.sync(); }

  sync() {
    this.group.position.set(this.x, 0, this.z);
    this.group.rotation.y = -this.heading;
  }

  worldSeat() {
    const v = this.seat.clone();
    const s = Math.sin(-this.heading), c = Math.cos(-this.heading);
    return new THREE.Vector3(
      this.x + (v.x * c + v.z * s),
      v.y,
      this.z + (-v.x * s + v.z * c)
    );
  }

  worldDoor() {
    const v = this.door.clone();
    const s = Math.sin(-this.heading), c = Math.cos(-this.heading);
    return new THREE.Vector3(this.x + (v.x * c + v.z * s), 0, this.z + (-v.x * s + v.z * c));
  }

  update(dt, input) {
    const steerIn = clamp(input.steer || 0, -1, 1);
    const throttle = clamp(input.throttle || 0, 0, 1);
    const brake = clamp(input.brake || 0, 0, 1);
    const v = this.speed;
    const maxSteer = 0.52 - 0.30 * clamp(Math.abs(v) / 13, 0, 1);
    this.steer += clamp(steerIn * maxSteer - this.steer, -5 * dt, 5 * dt);

    let a = 0;
    if (throttle > 0) a += (2.2 + 3.4 * clamp(1 - v / this.maxSpeed, 0, 1)) * throttle;
    if (brake > 0) a -= (v > 0.25 ? 8.5 : 2.4) * brake;
    if (throttle === 0 && brake === 0) a -= Math.sign(v) * 1.35;
    a -= 0.06 * v + 0.012 * v * Math.abs(v);
    this.speed += a * dt;
    if (this.speed < -this.maxReverse) this.speed = -this.maxReverse;
    if (Math.abs(this.speed) < 0.06 && throttle === 0) this.speed = 0;

    const yawRate = (this.speed / this.wheelBase) * Math.tan(this.steer);
    this.heading += yawRate * dt;

    const fx = Math.sin(this.heading), fz = -Math.cos(this.heading);
    let nx = this.x + fx * this.speed * dt;
    let nz = this.z + fz * this.speed * dt;
    const hit = this.world.solid(nx, nz, 1.0);
    if (hit) {
      nx = hit.x; nz = hit.z;
      const vn = fx * hit.nx + fz * hit.nz;
      if (vn * this.speed < 0) {
        this.speed *= 0.4;
        this.bump = Math.min(1, Math.abs(this.speed) / 6 + 0.35);
      }
    }
    this.x = nx; this.z = nz;
    this.sync();
    for (const w of this.wheels) w.rotation.x -= (this.speed * dt) / 0.27;
    this.bump = Math.max(0, this.bump - dt * 3);
  }
}

// -------------------------------------------------------------- door zone ----

export class DoorZone {
  constructor({ x, z, facing, label = 'Enter', target = null }) {
    this.x = x; this.z = z; this.facing = facing; this.label = label; this.target = target;
  }
  near(px, pz, r = CFG.doorRange) {
    return Math.hypot(px - this.x, pz - this.z) < r;
  }
}

// -------------------------------------------------------------- the game ----

export class OnFootGame {
  constructor({ scene, camera, world, playerGltf, spawn, autoSpawn, doors = [], auto = null }) {
    this.scene = scene;
    this.camera = camera;
    this.world = world;
    this.doors = doors;

    this.player = new Player(world, playerGltf);
    scene.add(this.player.group);
    scene.add(this.player.shadow);
    this.player.placeAt(spawn.x, spawn.z, spawn.heading);

    this.auto = auto || new Auto(world);
    if (!auto) {
      this.auto.placeAt(autoSpawn.x, autoSpawn.z, autoSpawn.heading);
      scene.add(this.auto.group);
    }

    this.cam = new ThirdPersonCamera(camera, world);
    this.cam.snap({ x: this.player.x, y: this.player.y, z: this.player.z }, this.player.heading);

    this.state = 'ON_FOOT';
    this.timer = 0;
    this.prompt = '';
    this.onFade = null;
    this.interior = null;
    this.fadeCb = null;
  }

  setInterior(obj) { this.interior = obj; }

  get seatWorld() { return this.auto.worldSeat(); }
  get doorWorld() { return this.auto.worldDoor(); }

  // input: {mx,my (world-space move), run, steer, throttle, brake, action(bool, edge)}
  update(dt, input) {
    this.timer += dt;
    const p = this.player;

    switch (this.state) {
      case 'ON_FOOT': {
        p.locked = false;
        p.update(dt, { x: input.mx, y: input.my }, input.run);
        // prompts
        const dAuto = Math.hypot(p.x - this.doorWorld.x, p.z - this.doorWorld.z);
        this.prompt = '';
        if (dAuto < CFG.enterRange) this.prompt = 'Get in';
        for (const door of this.doors) {
          if (door.near(p.x, p.z)) this.prompt = door.label;
        }
        if (input.actionEdge) {
          if (dAuto < CFG.enterRange) this.beginEnter();
          else {
            const door = this.doors.find((d) => d.near(p.x, p.z));
            if (door) this.beginDoor(door);
          }
        }
        this.cam.update(dt, { x: p.x, y: p.y, z: p.z }, p.heading, { speed: p.speed });
        break;
      }
      case 'ENTERING': {
        p.locked = true;
        this.prompt = '';
        const STEP = 0.45, SIT = 0.95;
        const door = this.doorWorld, seat = this.seatWorld;
        const t = clamp(this.timer / (STEP + SIT), 0, 1);
        const facing = this.auto.heading + Math.PI / 2;
        if (this.timer < STEP) {
          // phase A: close the last step and step up onto the floor
          const a = clamp(this.timer / STEP, 0, 1);
          const e = a * a * (3 - 2 * a);
          const from = this.enterFrom || { x: p.x, z: p.z };
          p.x = from.x + (door.x - from.x) * e;
          p.z = from.z + (door.z - from.z) * e;
          p.y = 0.42 * e;
          p.group.position.set(p.x, p.y, p.z);
          p.group.rotation.y = this.enterHeading0 + ((facing - this.enterHeading0) * e);
          p.shadow.position.set(p.x, 0.02, p.z);
        } else {
          // phase B: settle into the seat while SitDown plays
          const b = clamp((this.timer - STEP) / SIT, 0, 1);
          const e = b * b * (3 - 2 * b);
          p.x = door.x + (seat.x - door.x) * e;
          p.z = door.z + (seat.z - door.z) * e;
          p.y = 0.42 + (seat.y - CFG.seatDrop - 0.42) * e;
          p.group.position.set(p.x, p.y - (p.seatedHipY * 0.0), p.z);
          p.group.rotation.y = facing + ((-this.auto.heading) - facing) * e;
          p.shadow.position.set(this.auto.x, 0.02, this.auto.z);
        }
        p.updateAnim(dt);
        if (!(this.world && this.world.camOwned && this.world.camOwned())) this.cam.update(dt, { x: this.auto.x, y: 0, z: this.auto.z }, this.auto.heading, { speed: 0, driving: true });
        if (t >= 1) {
          this.state = 'DRIVING';
          this.timer = 0;
          p.playOnce('SitDown');
          const seat2 = this.seatWorld;
          p.group.position.set(seat2.x, seat2.y - p.seatedHipY - CFG.seatDrop, seat2.z);
          p.group.rotation.y = -this.auto.heading;
          this.cam.yaw = this.auto.heading;
          this.cam.handover();
          this.auto.occupied = true;
        }
        break;
      }
      case 'DRIVING': {
        if (!this.auto.external) this.auto.update(dt, input);
        const seat = this.seatWorld;
        p.x = seat.x; p.z = seat.z;
        p.group.position.set(seat.x, seat.y - p.seatedHipY - CFG.seatDrop, seat.z);
        p.group.rotation.y = -this.auto.heading;
        p.shadow.position.set(this.auto.x, 0.02, this.auto.z);
        p.drivePose = Math.min(1, p.drivePose + dt * 3);
        p.updateAnim(dt);
        this.prompt = Math.abs(this.auto.speed) < CFG.exitSpeed ? 'Get out' : '';
        if (input.actionEdge && Math.abs(this.auto.speed) < CFG.exitSpeed) this.beginExit();
        if (!(this.world && this.world.camOwned && this.world.camOwned())) this.cam.update(dt, { x: this.auto.x, y: 0, z: this.auto.z }, this.auto.heading, { speed: Math.abs(this.auto.speed), driving: true });
        break;
      }
      case 'EXITING': {
        this.prompt = '';
        const STEP = 0.55, DOWN = 0.6;
        const seat = this.seatWorld, door = this.doorWorld;
        if (this.timer < STEP) {
          const a = clamp(this.timer / STEP, 0, 1);
          const e = a * a * (3 - 2 * a);
          p.x = seat.x; p.z = seat.z;
          p.y = (seat.y - CFG.seatDrop) * (1 - e);
          p.group.position.set(seat.x, p.y, seat.z);
          p.group.rotation.y = -this.auto.heading;
        } else {
          const b = clamp((this.timer - STEP) / DOWN, 0, 1);
          const e = b * b * (3 - 2 * b);
          p.x = seat.x + (door.x - seat.x) * e;
          p.z = seat.z + (door.z - seat.z) * e;
          p.y = 0.42 * (1 - e);
          p.group.position.set(p.x, p.y, p.z);
          p.group.rotation.y = (-this.auto.heading) + (0.0 * e);
        }
        p.shadow.position.set(p.x, 0.02, p.z);
        p.updateAnim(dt);
        /* THE CAMERA DOES NOT CHASE A MAN WHO IS STILL INSIDE THE CAB. For the first 0.55 s
           the player is at the seat, and the on-foot boom framed the cab from behind the
           rear at roof height with the roof in between - the camera was doing what it was
           told, and what it was told was wrong. So the driving camera stays until the
           player's own position is outside the auto's box, and hands over on that frame. */
        const inCab = Math.abs(p.x - this.auto.x) < CFG.cabHalfX &&
                      Math.abs(p.z - this.auto.z) < CFG.cabHalfZ &&
                      p.y > 0.05;
        if (inCab) this.cam.update(dt, { x: this.auto.x, y: 0, z: this.auto.z }, this.auto.heading, { speed: 0, driving: true });
        else this.cam.update(dt, { x: p.x, y: p.y, z: p.z }, p.heading, { speed: 0 });
        if (this.timer >= STEP + DOWN) {
          this.state = 'ON_FOOT';
          this.timer = 0;
          p.placeAt(door.x, door.z, this.auto.heading + Math.PI);
          p.playLoop('Idle');
          this.auto.occupied = false;
          this.cam.handover();
        }
        break;
      }
    }
    return this.state;
  }

  beginEnter() {
    if (this.state !== 'ON_FOOT') return;
    this.state = 'ENTERING';
    this.timer = 0;
    this.enterFrom = { x: this.player.x, z: this.player.z };
    this.enterHeading0 = this.player.heading;
    this.player.drivePose = 0;
    this.player.playOnce('SitDown');
  }

  /* 12ae: HE STARTS IN THE DRIVER'S SEAT. The enter animation is right when a player walks
     up to the auto, and wrong at second zero: a build that opens on a man standing on a
     pavement reads as a city you walk around in, which is exactly what the owner said.
     This puts the character in the seat with the same pose, camera handover and occupancy
     that the end of the enter animation sets, so nothing downstream can tell the difference
     except that there was no walk. */
  startSeated() {
    const p = this.player;
    const seat = this.seatWorld;
    this.state = 'DRIVING';
    this.timer = 0;
    this.auto.occupied = true;
    p.x = seat.x; p.z = seat.z;
    p.group.position.set(seat.x, seat.y - p.seatedHipY - CFG.seatDrop, seat.z);
    p.group.rotation.y = -this.auto.heading;
    p.drivePose = 1;
    this.cam.yaw = this.auto.heading;
    this.cam.handover();
    this.prompt = Math.abs(this.auto.speed) < CFG.exitSpeed ? 'Get out' : '';
    if (this.world && this.world.input) this.world.input.drive = true;
  }

  beginExit() {
    if (this.state !== 'DRIVING') return;
    this.player.drivePose = 0;
    this.state = 'EXITING';
    this.timer = 0;
    this.player.playOnce('StandUp');
  }

  beginDoor(door) {
    if (this.state !== 'ON_FOOT') return;
    if (this.onFade) this.onFade(door);
  }
}

// ------------------------------------------------------- mount surface ----
// The harness in index.html owns the world, the HUD and the door fades.
// These two helpers are the only control logic it needs, so any host page can
// mount the character system with: bindControls(dom, cam) once, then
// readControls(controls, cam.yaw) every tick and pass the result to game.update.

export function bindControls(dom, cam) {
  const state = {
    keys: new Set(), stick: { id: null, ox: 0, oy: 0, vx: 0, vy: 0, active: false },
    drag: { id: null, x: 0, y: 0 }, run: false, action: false, dom,
  };
  const R = 38;

  const onKeyDown = (e) => {
    state.keys.add(e.key.toLowerCase());
    /* the keyboard route to the same verb, invisible to index - gated the same way */
    if (e.key === 'e' || e.key === 'E') {
      if (typeof window !== 'undefined' && window.__exitBlocked && window.__exitBlocked()) return;
      state.action = true;
    }
  };
  const onKeyUp = (e) => state.keys.delete(e.key.toLowerCase());
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', () => state.keys.clear());

  const stickEl = dom.stick, knobEl = dom.knob;
  const stickStart = (e) => {
    if (e.clientX > innerWidth * 0.5) return;
    Object.assign(state.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, active: true });
    if (stickEl) {
      stickEl.classList.add('on');
      stickEl.style.left = (e.clientX - R) + 'px';
      stickEl.style.top = (e.clientY - R) + 'px';
    }
    if (knobEl) knobEl.style.transform = 'translate(-50%,-50%)';
  };
  const stickMove = (e) => {
    const st = state.stick;
    if (!st.active || e.pointerId !== st.id) return;
    let dx = e.clientX - st.ox, dy = e.clientY - st.oy;
    const len = Math.hypot(dx, dy), max = R;   // full ring travel is magnitude 1.0, not 1.18
    if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
    if (knobEl) knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const dead = 0.08;
    const nx = dx / max, ny = dy / max, m = Math.hypot(nx, ny);
    if (m < dead) { st.vx = 0; st.vy = 0; }
    else { const k = (m - dead) / (1 - dead) / m; st.vx = nx * k; st.vy = ny * k; }
  };
  const stickEnd = (e) => {
    const st = state.stick;
    if (e.pointerId !== st.id) return;
    st.id = null; st.active = false; st.vx = 0; st.vy = 0;
    if (stickEl) stickEl.classList.remove('on');
  };

  dom.canvas.addEventListener('pointerdown', (e) => {
    if (e.clientX <= innerWidth * 0.5) stickStart(e);
    else if (!e.target.closest || !e.target.closest('.btn')) {
      Object.assign(state.drag, { id: e.pointerId, x: e.clientX, y: e.clientY });
    }
  });
  dom.canvas.addEventListener('pointermove', (e) => {
    if (state.stick.active && e.pointerId === state.stick.id) stickMove(e);
    if (state.drag.id === e.pointerId) {
      cam.drag(e.clientX - state.drag.x, e.clientY - state.drag.y);
      state.drag.x = e.clientX; state.drag.y = e.clientY;
    }
  });
  const up = (e) => { stickEnd(e); if (state.drag.id === e.pointerId) state.drag.id = null; };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);

  if (dom.run) dom.run.addEventListener('pointerdown', (e) => {
    e.preventDefault(); state.run = !state.run;
    dom.run.classList.toggle('on', state.run);
  });
  /* THE SECOND ENTRANCE TO THE SAME VERB. #act carries this listener and index's gated one, so a
     press fired both and the ungated one won. It asks the page's own predicate now. */
  if (dom.action) dom.action.addEventListener('pointerdown', (e) => { e.preventDefault();
    if (typeof window !== 'undefined' && window.__exitBlocked && window.__exitBlocked()) return;
    state.action = true; });

  return state;
}

// One input frame: keyboard and stick merged, mapped into world space by camera yaw.
export function readControls(controls, camYaw, out = {}) {
  const k = controls.keys;
  let kx = 0, ky = 0;
  if (k.has('w') || k.has('arrowup')) ky -= 1;
  if (k.has('s') || k.has('arrowdown')) ky += 1;
  if (k.has('a') || k.has('arrowleft')) kx -= 1;
  if (k.has('d') || k.has('arrowright')) kx += 1;
  const jx = Math.abs(controls.stick.vx) > 0.001 ? controls.stick.vx : kx;
  const jy = Math.abs(controls.stick.vy) > 0.001 ? controls.stick.vy : ky;
  const f = -jy, s = jx;
  out.mx = Math.sin(camYaw) * f + Math.cos(camYaw) * s;
  out.my = -Math.cos(camYaw) * f + Math.sin(camYaw) * s;
  out.run = controls.run || k.has('shift');
  out.throttle = Math.max(0, f);
  out.brake = Math.max(0, jy);
  out.steer = jx;
  out.actionEdge = controls.action;
  controls.action = false;
  return out;
}
