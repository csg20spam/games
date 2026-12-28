/* crowd-jitter.mjs — item 08, the cheap pass: per-figure yaw and tilt, nothing rebuilt.
 * Writes a small deterministic rotation into each instance matrix: yaw up to +-yaw about the figure's up
 * axis, tilt up to +-tilt about its forward axis. Position, scale and stance untouched, so nobody leaves
 * the pavement. No geometry, material or draw-call change, and it does not touch crowd.mjs.
 *
 * NAME ONLY. An earlier version also took any unnamed instanced mesh with 280..400 vertices; on
 * 06421854131c that caught 25 bayWindows, 2 bins, 13 traffic-bike and 7 traffic-pillion. stats.skipped
 * counts what was passed over, so a rename shows up as a number instead of as silence.
 *
 * CAPACITY, NOT obj.count. obj.count on these meshes is the distance-LOD draw count, not the crowd's
 * size: standingFigures measured 23,902 slots with count 66 in one session and count 23,902 in another.
 * A pass that walks count dresses whatever the LOD happened to be drawing - measured 1,186 of 25,022
 * slots on the served build, which leaves 23,836 figures stamped until the LOD swaps them in. Walking
 * instanceMatrix.count dresses every slot once; the undrawn ones cost a buffer write and nothing else.
 *
 * RE-APPLY. Per mesh it records how many instances it has rotated and rotates only the new ones, which is
 * idempotent because the rotation is a function of the index alone. One delayed re-apply catches a mesh
 * that arrives after the mount (figureBillboards landed 3 s late on one measured load). Every
 * application is logged, so the last line in the console is what was actually applied.
 */
export function mountCrowdJitter({ scene, THREE, options = {} } = {}) {
  THREE = THREE || window.__THREE;
  const o = { yaw: 0.16, tilt: 0.035, seed: 7.0, recheckMs: 3000, log: true,
    namePattern: /^(pedestrians-|standingFigures$|figureBillboards|billboard$)/, ...options };
  const stats = { instancedMeshes: 0, matched: 0, rotated: 0, capacity: 0, added: 0, applications: 0,
    skipped: 0, yaw: o.yaw, tilt: o.tilt };
  const seen = new Map();                     // mesh -> { saved, applied }
  const h1 = (n) => { const s = Math.sin(n) * 43758.5453123; return s - Math.floor(s); };
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const qy = new THREE.Quaternion(), qt = new THREE.Quaternion(), dq = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(1, 0, 0);

  function rotateTail(obj, e, from, to) {     // delta depends on i only, so the tail equals a full pass
    const arr = obj.instanceMatrix.array;
    for (let i = from; i < to; i++) {
      e.saved.set(arr.subarray(i * 16, i * 16 + 16), i * 16);
      obj.getMatrixAt(i, m);
      m.decompose(p, q, s);
      const a = h1(i * 12.9898 + o.seed) * 2 - 1;
      const b = h1(i * 78.233 + o.seed * 3.7) * 2 - 1;
      qy.setFromAxisAngle(up, a * o.yaw);
      qt.setFromAxisAngle(fwd, b * o.tilt);
      dq.copy(qy).multiply(qt);
      q.multiply(dq);
      m.compose(p, q, s);
      obj.setMatrixAt(i, m);
    }
    obj.instanceMatrix.needsUpdate = true;
  }

  function apply() {
    let added = 0, instanced = 0, matched = 0, skipped = 0;
    scene.traverse((obj) => {
      if (!obj.isInstancedMesh || !obj.geometry) return;
      instanced++;
      if (!o.namePattern.test(obj.name || '')) { skipped++; return; }
      matched++;
      let e = seen.get(obj);
      if (!e || e.saved.length !== obj.instanceMatrix.array.length) {
        e = { saved: new Float32Array(obj.instanceMatrix.array), applied: 0 };
        seen.set(obj, e);
      }
      const n = obj.instanceMatrix.count;     // every slot, not the LOD's current draw count
      if (n > e.applied) { rotateTail(obj, e, e.applied, n); added += n - e.applied; e.applied = n; }
    });
    let rotated = 0, capacity = 0;
    for (const [obj, e] of seen) {
      if (!obj.parent && obj !== scene) continue;
      rotated += e.applied; capacity += obj.instanceMatrix.count;
    }
    stats.instancedMeshes = instanced; stats.matched = matched; stats.skipped = skipped;
    stats.rotated = rotated; stats.capacity = capacity; stats.added = added;
    if (added > 0) {
      stats.applications++;
      if (o.log) console.log('[crowd-jitter] applied ' + JSON.stringify({
        meshes: matched, rotated, capacity, added, applications: stats.applications }));
    }
    return added;
  }

  apply();
  let timer = (typeof setTimeout === 'function')
    ? setTimeout(() => { timer = null; apply(); }, o.recheckMs) : null;

  const dispose = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    let restored = 0;
    for (const [obj, e] of seen) {
      obj.instanceMatrix.array.set(e.saved.subarray(0, Math.min(e.saved.length, obj.instanceMatrix.array.length)));
      obj.instanceMatrix.needsUpdate = true; restored++;
    }
    seen.clear(); stats.rotated = 0; stats.capacity = 0;
    return { restored };
  };
  return { stats, apply, dispose };   // apply() is exposed so a host can drive it from its own hook
}
export default mountCrowdJitter;
