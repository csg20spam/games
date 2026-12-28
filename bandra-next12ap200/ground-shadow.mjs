/* ground-shadow.mjs - one bake of the sun's shadow on the ground, sampled by the ground patch.

   WHY A BAKE IS SAFE HERE. The paper preset's sun is fixed for the whole session: elevation 52, azimuth
   128, and lighting.preset() has no call site anywhere in the game - index.html mounts lighting with no
   preset argument, so the direction never changes while the page is open. The shadow under a building is
   therefore the same shape for the whole session.

   WHAT IT COSTS. One render of the city at mount into a 1024 square RGBA depth target (about 4 MB), and
   then one texture fetch per ground fragment. No shadow pass per frame, no per-mesh value, no second owner
   of the ground materials: the ground patch samples this and multiplies its own colour, so the sky, the
   shopfronts and the walls are untouched by construction.

   The direction comes from the live rig when there is one, so ?look=gold bakes its own shadow rather than
   the paper one. The casters are the scene minus the sky dome and minus the ground itself: the ground would
   otherwise write its own depth into the map and shadow itself everywhere. */

const FALLBACK_DIR = [0.409, 0.788, 0.458];   // elevation 52, azimuth 128

export function bakeGroundShadow({ THREE, scene, renderer, world, sun, size = 1024 } = {}) {
  if (!THREE || !scene || !renderer) return null;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const t0 = now();

  const dir = new THREE.Vector3(FALLBACK_DIR[0], FALLBACK_DIR[1], FALLBACK_DIR[2]);
  if (sun && sun.position) {
    const tp = (sun.target && sun.target.position) || new THREE.Vector3();
    const d = new THREE.Vector3().copy(sun.position).sub(tp);
    if (d.lengthSq() > 1e-6) dir.copy(d).normalize();
  }

  /* the city's own building boxes give the extent; the scene's box would include the sky dome */
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  try {
    const b = world && world.bldbox;
    if (b) {
      const bin = atob(b);
      const i16 = new Int16Array(bin.length >> 1);
      for (let i = 0; i < i16.length; i++) i16[i] = (bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8)) << 16 >> 16;
      for (let i = 0; i + 3 < i16.length; i += 4) {
        const ax = i16[i] * 0.1, az = i16[i + 1] * 0.1, bx = i16[i + 2] * 0.1, bz = i16[i + 3] * 0.1;
        if (ax < x0) x0 = ax; if (bx > x1) x1 = bx;
        if (az < z0) z0 = az; if (bz > z1) z1 = bz;
      }
    }
  } catch (e) {}
  let boundsFrom = 'bldbox';
  if (!(isFinite(x0) && isFinite(x1) && x1 > x0 && isFinite(z0) && isFinite(z1) && z1 > z0)) {
    /* the boxes are not on the world object here, so take the extent from the meshes themselves: every
       world-space geometry box except the sky, the fog planes and anything over 3 km across */
    const bb = new THREE.Box3(); const tmp = new THREE.Box3();
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (/sky|dome|hemi|fog|cloud/i.test(o.name || '')) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      if (!isFinite(tmp.min.x) || !isFinite(tmp.max.x) || !isFinite(tmp.min.z) || !isFinite(tmp.max.z)) return;
      if (tmp.max.x - tmp.min.x > 3000 || tmp.max.z - tmp.min.z > 3000) return;
      bb.union(tmp);
    });
    if (!bb.isEmpty()) { x0 = bb.min.x; x1 = bb.max.x; z0 = bb.min.z; z1 = bb.max.z; boundsFrom = 'mesh-boxes'; }
    else {
      const c = (world && world.car && world.car.position) || { x: 0, z: 0 };
      x0 = c.x - 1100; x1 = c.x + 1100; z0 = c.z - 1100; z1 = c.z + 1100;
      boundsFrom = 'car-fallback';
    }
  }
  if (!(isFinite(x0) && isFinite(x1) && x1 > x0)) return null;

  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  /* pad by what a tall building throws: the tallest measured shell is 40.2 m and the sun sits at 52
     degrees, so 31 m of shadow, plus the 4 m of a texel row at this resolution */
  const pad = 60;
  const extent = Math.min(1600, Math.max((x1 - x0) / 2, (z1 - z0) / 2) + pad);
  const centre = new THREE.Vector3(cx, 0, cz);

  const cam = new THREE.OrthographicCamera(-extent, extent, extent, -extent, 1, 6000);
  cam.position.copy(centre).addScaledVector(dir, 2500);
  cam.up.set(0, 1, 0);
  cam.lookAt(centre);
  cam.updateMatrixWorld(true);

  const rt = new THREE.WebGLRenderTarget(size, size, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat, type: THREE.UnsignedByteType,
    depthBuffer: true, stencilBuffer: false,
  });

  /* the casters: everything except the sky and the ground. Hiding beats a layer because the scene has no
     layers in use and a hidden mesh cannot write depth into the bake. */
  const hidden = [];
  const hide = (o) => { if (o.visible) { hidden.push(o); o.visible = false; } };
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const name = o.name || '';
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    if (/sky|dome|hemi/i.test(name)) { hide(o); return; }
    if (mat && mat.type === 'ShaderMaterial' && mat.side === THREE.BackSide) { hide(o); return; }
    const isGroundName = /^(?:mesh@|road-)/.test(name);
    if (isGroundName) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (o.geometry.boundingBox.min.y <= 0.3) { hide(o); return; }
    }
  });

  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const prevOverride = scene.overrideMaterial;
  const prevTarget = renderer.getRenderTarget();
  const prevShadow = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  scene.overrideMaterial = depthMat;
  renderer.setRenderTarget(rt);
  renderer.clear();
  renderer.render(scene, cam);
  renderer.setRenderTarget(prevTarget);
  scene.overrideMaterial = prevOverride;
  renderer.shadowMap.enabled = prevShadow;
  depthMat.dispose();
  for (const o of hidden) o.visible = true;

  const matrix = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);

  const stats = {
    size,
    dir: [+dir.x.toFixed(3), +dir.y.toFixed(3), +dir.z.toFixed(3)],
    elevationDeg: +(Math.asin(Math.max(-1, Math.min(1, dir.y))) * 180 / Math.PI).toFixed(1),
    boundsFrom,
    bounds: [Math.round(x0), Math.round(z0), Math.round(x1), Math.round(z1)],
    extent: Math.round(extent),
    mPerTexel: +(2 * extent / size).toFixed(2),
    hiddenMeshes: hidden.length,
    ms: Math.round(now() - t0),
  };

  return {
    texture: rt.texture, matrix, size, stats,
    dispose() { try { rt.dispose(); } catch (e) {} },
  };
}

export default bakeGroundShadow;
