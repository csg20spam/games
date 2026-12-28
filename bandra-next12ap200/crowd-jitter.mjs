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
 */
export function mountCrowdJitter({ scene, THREE, options = {} } = {}) {
  THREE = THREE || window.__THREE;
  const o = { yaw: 0.16, tilt: 0.035, seed: 7.0, minVerts: 280, maxVerts: 400,
    namePattern: /^(pedestrians-|standingFigures$|figureBillboards|billboard$)/, ...options };
  const stats = { instancedMeshes: 0, matched: 0, instances: 0, touched: 0, yaw: o.yaw, tilt: o.tilt };
  const done = [];
  const h1 = (n) => { const s = Math.sin(n) * 43758.5453123; return s - Math.floor(s); };

  scene.traverse((obj) => {
    if (!obj.isInstancedMesh || !obj.geometry) return;
    stats.instancedMeshes++;
    const pos = obj.geometry.attributes.position;
    if (!pos) return;
    // select by the crowd's own mesh names first (bodies, heads, standing figures, billboards);
    // the vertex window is only a fallback for an unnamed figure mesh
    const byName = o.namePattern.test(obj.name || '');
    const byVerts = pos.count >= o.minVerts && pos.count <= o.maxVerts;
    if (!byName && !byVerts) return;
    if (byName) stats.byName = (stats.byName || 0) + 1;
    stats.matched++;
    const n = obj.count;
    stats.instances += n;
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
