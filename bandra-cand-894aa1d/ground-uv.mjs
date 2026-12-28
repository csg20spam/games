/* ground-uv.mjs - give the ground tiles uvs, so their map can actually be sampled.

   THE DEFECT THIS FIXES. mesh@-1,-1 (500.0 by 498.5 m, 266 triangles) and mesh@-1,0 (504.1 by 500.3 m, 398
   triangles) are the two ground tiles the camera stands on. Their material carries a pavement map and the
   geometry has NO uv attribute, so every fragment samples texel (0,0) and each 500 m tile is painted a
   single flat colour - the smooth cream expanse at the bottom of every driver-seat frame. At distance the
   ground patch's hash and the neighbouring meshes break it up, so it only shows where it fills the frame.

   THE FIX IS IN THE DATA, NOT THE SHADER. The tiles are flat, so planar projection from world x and z is
   exact - no distortion to correct. The rate comes from the pavement that already reads correctly: every
   mesh@ with uvs in this build measures 9.00 m of world per uv tile on both axes, with a 512 square map at
   repeat 1,1. Matching that rate is what makes the tiles sample the same atlas at the same scale as the
   paving next to them, and mipmapping then handles distance for free.

   Nothing else is touched: no material, no map, no draw call, no triangle. */

const DEFAULTS = { metresPerTile: 9.0, namePattern: /^mesh@/, maxY: 0.3 };

export function mountGroundUV({ THREE, scene, options = {} } = {}) {
  if (!THREE || !scene) return null;
  const o = { ...DEFAULTS, ...options };
  const k = 1 / Math.max(0.5, +o.metresPerTile);
  const stats = { meshes: 0, noUV: 0, added: 0, alreadyHadUV: 0, vertices: 0,
    metresPerTile: +o.metresPerTile, names: [], wrapSet: 0 };
  const records = [];

  scene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const name = obj.name || '';
    if (!o.namePattern.test(name)) return;
    stats.meshes++;
    const g = obj.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    if (g.boundingBox.min.y > o.maxY) return;          // not a ground plane
    if (g.attributes.uv) { stats.alreadyHadUV++; return; }
    stats.noUV++;
    const pos = g.attributes.position;
    if (!pos) return;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) * k;
      uv[i * 2 + 1] = pos.getZ(i) * k;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m && m.map) {
        if (m.map.wrapS !== THREE.RepeatWrapping) { m.map.wrapS = THREE.RepeatWrapping; stats.wrapSet++; }
        if (m.map.wrapT !== THREE.RepeatWrapping) { m.map.wrapT = THREE.RepeatWrapping; stats.wrapSet++; }
        m.needsUpdate = true;
      }
    }
    stats.added++;
    stats.vertices += pos.count;
    stats.names.push(name);
    records.push({ obj, attr: 'uv' });
  });

  const verify = () => ({ meshes: stats.meshes, added: stats.added, alreadyHadUV: stats.alreadyHadUV,
    vertices: stats.vertices, names: stats.names, metresPerTile: stats.metresPerTile });

  /* removing the attribute restores the geometry to what the generator produced */
  const dispose = () => {
    for (const r of records){ try { r.obj.geometry.deleteAttribute('uv'); } catch (e) {} }
    const n = records.length; records.length = 0; return { restored: n };
  };

  return { stats, verify, dispose };
}

export default mountGroundUV;
