// horizon.mjs — distance fog that dissolves into the sky instead of into a line.
//
// The world is drawn on a base plane with a sky behind it, and where the two meet there is
// a straight edge across the horizon. The fix is not a backdrop: it is that the fog has to
// end on the exact pixel the sky shows at the horizon. The lighting module paints its sky
// into a 2x256 canvas gradient on scene.background, which three draws as a full-screen
// quad, so the value at the horizon is the gradient's value at the horizon's screen row -
// and the bottom band of that gradient never appears there at all. The fog hex the lighting
// module sets is therefore not the colour on screen at the horizon. This module reads the
// pixel off the sky and fogs the world to it.
//
// Two things, and nothing else:
//   1. FogExp2 density set so the near street is untouched and everything past the streamed
//      edge has dissolved.
//   2. Fog colour sampled from the lighting module's own sky canvas at the fixed row a
//      level camera puts the horizon on - fixed, not per-frame: tracking the camera pitch
//      would tint the whole city every time he drove over a crest.
// The base plane under the world is repainted to a ground colour with fog ON, so past the
// city it converges on the sky colour rather than staying a dark sheet to the horizon.
//
// It works with the lighting module rather than over it: the sky stays that module's (this
// only reads it), the fog stays its FogExp2, and of its two values this touches density
// (once, re-asserted if a preset resets it) and colour.
//
// There is no silhouette ring and no haze skirt. An earlier version had both, for a city
// that appeared to end 500 m out; that edge turned out to be a streaming cutoff, and a
// fake skyline 250 m from the camera would occlude the real city once the draw distance
// covers the payload. Fog only. Zero draw calls.
//
// Usage (after lighting is mounted, because it paints the sky this reads):
//   import { mountHorizon } from './horizon.mjs';
//   const horizon = mountHorizon({ THREE, scene, camera, world });
//   horizon.sync();   // once per frame after the camera moves; harmless to call twice
//   horizon.stats     // { drawCalls: 0, fog: { color, density }, horizonPixel, basePlane }
//   horizon.dispose()

export function mountHorizon({ THREE, scene, camera, world, renderer = null, options = {} } = {}) {
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const O = Object.assign({
    density: 0.0036,   // 17% at 120 m, 40% at 200 m, 69% at 300 m, 87% at 400 m, 96% at 500 m
  }, options);

  const stats = { drawCalls: 0, triangles: 0, fog: null, ms: 0, skySource: 'none' };
  const made = [];

  const sRGBToLinear = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  function skyCanvas() {
    const bg = scene.background;
    const img = bg && bg.image;
    return (img && img.getContext && img.width) ? img : null;
  }
  const fogCol = new THREE.Color();
  let lastSky = null;
  function sampleSky(force) {
    const img = skyCanvas();
    if (!img) { stats.skySource = 'none'; return false; }
    const row = Math.round(0.5 * (img.height - 1));   // a level camera puts the horizon at the centre
    let px;
    try { px = img.getContext('2d').getImageData(0, row, 1, 1).data; } catch (e) { stats.skySource = 'blocked'; return false; }
    const key = px[0] + ',' + px[1] + ',' + px[2];
    if (!force && key === lastSky) return false;
    lastSky = key;
    // the canvas is sRGB and a three colour is linear, so converting back to linear is what
    // puts the pixel on screen unchanged after the renderer encodes the frame
    fogCol.setRGB(sRGBToLinear(px[0]), sRGBToLinear(px[1]), sRGBToLinear(px[2]));
    stats.skySource = 'canvas';
    stats.horizonPixel = [px[0], px[1], px[2]];
    stats.horizonRow = row;
    return true;
  }

  if (!scene.fog || !scene.fog.isFogExp2) {
    const base = scene.fog && scene.fog.color ? scene.fog.color.clone() : new THREE.Color(0xffc79a);
    scene.fog = new THREE.FogExp2(base.getHex(), O.density);
  }
  scene.fog.density = O.density;
  sampleSky(true);
  if (stats.skySource === 'canvas') scene.fog.color.copy(fogCol);
  stats.fog = { color: '#' + scene.fog.color.getHexString(), density: scene.fog.density };

  // ---------- the base plane: a ground colour with fog on, so it ends in haze ----------
  let basePlane = null;
  scene.traverse(o => {
    if (basePlane || !o.isMesh) return;
    const m = o.material;
    if (!m || m.type !== 'MeshLambertMaterial' || m.vertexColors || m.map) return;
    const g = o.geometry; if (!g) return;
    g.computeBoundingBox();
    const bb = g.boundingBox; if (!bb) return;
    const sc = o.getWorldScale(new THREE.Vector3());
    if ((bb.max.x - bb.min.x) * sc.x > 1500 && (bb.max.z - bb.min.z) * sc.z < 50) basePlane = o;
  });
  let prevBaseMat = null;
  if (basePlane) {
    prevBaseMat = basePlane.material;
    basePlane.material = new THREE.MeshBasicMaterial({ color: 0x6b5a48, fog: true });
    made.push(basePlane.material);
  }
  stats.basePlane = !!basePlane;

  // ---------- keep the fog on the sky it is seen against ----------
  function sync() {
    // re-assert the density in case a lighting preset was applied after this mounted
    if (scene.fog && scene.fog.density !== O.density) scene.fog.density = O.density;
    if (sampleSky(false) && scene.fog) {
      scene.fog.color.copy(fogCol);
      stats.fog.color = '#' + scene.fog.color.getHexString();
    }
  }

  stats.ms = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
  return {
    stats,
    sync,
    dispose() {
      for (const o of made) o.dispose();
      if (basePlane && prevBaseMat) basePlane.material = prevBaseMat;
    },
  };
}
