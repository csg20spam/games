// skydome4.mjs — vertical gradient dome, sized from the camera's own far plane and centred on the camera.
// skydome.mjs rendered black: radius 4000 was outside camera.far, so the BackSide sphere was clipped away
// and the nulled background showed through. This version reads far at mount time and follows the camera.
export function mountSkyDome(world, THREE) {
  THREE = THREE || window.__THREE;
  const scene = world.scene || world;
  const cam = world.camera;
  const far = (cam && cam.far) || 1000;
  const radius = far * 0.9;
  const geo = new THREE.SphereGeometry(radius, 32, 20);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const h = [0.87, 0.89, 0.88], z = [0.36, 0.56, 0.80], p = 0.55;
  for (let i = 0; i < pos.count; i++) {
    const y = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize().y;
    const t = Math.pow(Math.max(0, Math.min(1, y)), p);
    col[i*3] = h[0] + (z[0]-h[0])*t; col[i*3+1] = h[1] + (z[1]-h[1])*t; col[i*3+2] = h[2] + (z[2]-h[2])*t;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide,
    depthWrite: false, depthTest: false, fog: false, toneMapped: false });
  const dome = new THREE.Mesh(geo, mat);
  dome.name = 'skyDome'; dome.frustumCulled = false; dome.renderOrder = -1000;
  scene.add(dome);
  const prevBg = scene.background; scene.background = null;
  const follow = () => { if (cam) dome.position.copy(cam.position); };
  follow();
  return { dome, radius, far, prevBg, follow,
    stats: { radius: +radius.toFixed(1), far, triangles: 32*20*2 } };
}
