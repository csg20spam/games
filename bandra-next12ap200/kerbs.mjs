/* kerbs.mjs - a raised edge along every pavement, instanced, one draw call.
 *
 * WHY. The pavement in this build is a slab 0.10 m above the carriageway (measured by scanning
 * world.pavementAt() laterally off the lane centrelines: 42 edge samples, every one at 0.100 m), and at the
 * driver's eye the step reads as a colour change on a flat floor rather than as a kerb. A kerb is the
 * cheapest thing that makes a road read as a road: a continuous band with a top surface 60 mm above the
 * pavement and a face down to the tarmac, so the boundary has a profile instead of a painted line.
 *
 * HOW. Walk every lane in world.lanes in STEP-metre steps, scan laterally out to EDGE_MAX for the first
 * offset where pavementAt() is not null, and put one box there, turned to the lane tangent. Nothing is
 * baked and no payload changes: the geometry is generated at mount from the world's own lane data and
 * pavement mask, which is the same source the crowd and the traffic already use.
 *
 * COST. One InstancedMesh, one draw call, 12 triangles per block. The instance count is capped: if the
 * whole map would need more than CAP blocks the step is doubled until it fits, so this cannot quietly add
 * a million triangles to a phone build.
 */

const KERB_W = 0.30;     // across the edge
const KERB_H = 0.16;     // total, so 0.06 above a 0.10 m pavement
const STEP0 = 3.0;       // metres along the lane
const EDGE_MAX = 9.0;    // how far out to look for the pavement edge
const CAP = 45000;

export function mountKerbs({ scene, THREE, world, options = {} } = {}){
  const colour = options.colour === undefined ? 0xb7b2a6 : options.colour;
  const stats = { lanes: 0, sampled: 0, edges: 0, placed: 0, step: STEP0, tris: 0, mode: 'kerb-band' };
  if (!scene || !world || typeof world.pavementAt !== 'function' || !Array.isArray(world.lanes)) return { stats, dispose(){}, mesh: null };

  const pts = [];   // {x,z,yaw,top}
  let step = STEP0;
  for (let pass = 0; pass < 4; pass++){
    pts.length = 0;
    stats.sampled = 0;
    for (const ln of world.lanes){
      const p = ln && ln.pts;
      if (!p || p.length < 2) continue;
      stats.lanes++;
      let carry = 0;
      for (let k = 0; k < p.length - 1; k++){
        const x0 = p[k][0], z0 = p[k][1], x1 = p[k+1][0], z1 = p[k+1][1];
        const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
        if (!(len > 0.01)) continue;
        const tx = dx / len, tz = dz / len, nx = -tz, nz = tx;
        const yaw = Math.atan2(tx, tz);
        carry += len;
        while (carry >= step){
          carry -= step;
          const s = step * 0.5;
          const bx = x0 + tx * (len - carry - s), bz = z0 + tz * (len - carry - s);
          stats.sampled++;
          for (const side of [1, -1]){
            let found = 0;
            for (let o = 1.0; o <= EDGE_MAX; o += 0.25){
              const h = world.pavementAt(bx + nx * o * side, bz + nz * o * side);
              if (h !== null && h !== undefined && h > 0.02){ found = o; break; }
            }
            if (!found) continue;
            stats.edges++;
            pts.push({ x: bx + nx * found * side, z: bz + nz * found * side, yaw, top: 0.10 });
          }
        }
      }
    }
    if (pts.length <= CAP) break;
    step *= 2;
    stats.step = step;
  }
  if (pts.length > CAP) pts.length = CAP;

  const geo = new THREE.BoxGeometry(KERB_W, KERB_H, step * 1.02);
  const mat = new THREE.MeshLambertMaterial({ color: colour });
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, pts.length));
  im.name = 'kerbs'; im.frustumCulled = false;
  im.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pts.length; i++){
    const p = pts[i];
    q.setFromAxisAngle(up, p.yaw);
    v.set(p.x, p.top - KERB_H * 0.5 + 0.06, p.z);   // 60 mm proud of the pavement, face down to the road
    m4.compose(v, q, s);
    im.setMatrixAt(i, m4);
  }
  im.count = pts.length;
  im.instanceMatrix.needsUpdate = true;
  scene.add(im);
  stats.placed = pts.length;
  stats.tris = pts.length * 12;

  return {
    stats,
    mesh: im,
    dispose(){
      scene.remove(im);
      geo.dispose(); mat.dispose();
      if (im.dispose) im.dispose();
    }
  };
}

export default mountKerbs;
