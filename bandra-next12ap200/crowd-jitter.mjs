/* crowd-jitter.mjs — item 08, the cheap pass: per-figure yaw and tilt, nothing rebuilt.
 *
 * WHY. The pedestrians are instanced copies of one 312-vertex figure with no per-person variation, so a
 * row of them reads as stamped. This writes a small deterministic rotation into each instance matrix:
 * a yaw of up to +-yaw radians about the figure's own up axis, and a tilt of up to +-tilt radians about
 * its own forward axis. Position, scale and stance are untouched, so no one leaves the pavement and the
 * silhouette does not change.
 *
 * WHAT IT DOES NOT DO. No geometry edit, no new mesh, no material change, no draw call change, and it
 * does not touch crowd.mjs - it only rewrites instance matrices of the meshes already in the scene.
 * The eye band is a separate pass and is not in this file.
 *
 * NAME ONLY, AND THAT IS DELIBERATE. Earlier versions also selected any unnamed instanced mesh whose
 * vertex count fell in 280..400, as a fallback for a figure mesh that lost its name. Measured on build
 * 06421854131c, that window caught four meshes that are not people: 25 bayWindows (288 verts), 2 bins
 * (360), 13 traffic-bike (336) and 7 traffic-pillion (360) - 47 instances, 3.8 per cent of the 1,233 the
 * pass touched, yawed up to 9 degrees off their walls and roads. A wrong rotation nobody notices until
 * they look closely is worse than a figure left unjittered, so the window is gone. If a future build
 * renames a figure mesh, it shows up in stats.skipped instead of being silently rotated.
 */
export function mountCrowdJitter({ scene, THREE, options = {} } = {}) {
  THREE = THREE || window.__THREE;
  const o = { yaw: 0.16, tilt: 0.035, seed: 7.0,
    namePattern: /^(pedestrians-|standingFigures$|figureBillboards|billboard$)/, ...options };
  // drawn and capacity are both reported because "instances" alone reads as capacity to anyone who did
  // not write this: a lane quoted 29,388 for a pass that touched 1,233 drawn instances (29,794 slots).
  const stats = { instancedMeshes: 0, matched: 0, drawn: 0, capacity: 0, touched: 0, skipped: 0,
    yaw: o.yaw, tilt: o.tilt };
  const done = [];
  const h1 = (n) => { const s = Math.sin(n) * 43758.5453123; return s - Math.floor(s); };

  scene.traverse((obj) => {
    if (!obj.isInstancedMesh || !obj.geometry) return;
    stats.instancedMeshes++;
    if (!o.namePattern.test(obj.name || '')) { stats.skipped++; return; }   // an unnamed mesh is not ours
    stats.matched++;
    const n = obj.count;                       // instances actually drawn
    stats.drawn += n;
    stats.capacity += obj.instanceMatrix.count; // slots allocated, which is what gets uploaded
    const saved = new Float32Array(obj.instanceMatrix.array);       // for dispose
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    const qy = new THREE.Quaternion(), qt = new THREE.Quaternion(), dq = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i < n; i++) {
      obj.getMatrixAt(i, m);
      m.decompose(p, q, s);
      const a = h1(i * 12.9898 + o.seed) * 2 - 1;                   // -1..1
      const b = h1(i * 78.233 + o.seed * 3.7) * 2 - 1;
      qy.setFromAxisAngle(up, a * o.yaw);
      qt.setFromAxisAngle(fwd, b * o.tilt);
      dq.copy(qy).multiply(qt);
      q.multiply(dq);                                               // local rotation, keeps the stance
      m.compose(p, q, s);
      obj.setMatrixAt(i, m);
      stats.touched++;
    }
    obj.instanceMatrix.needsUpdate = true;
    done.push({ obj, saved });
  });

  const dispose = () => {
    done.forEach((d) => { d.obj.instanceMatrix.array.set(d.saved); d.obj.instanceMatrix.needsUpdate = true; });
    const n = done.length; done.length = 0; stats.touched = 0; return { restored: n };
  };
  return { stats, dispose };
}
export default mountCrowdJitter;
