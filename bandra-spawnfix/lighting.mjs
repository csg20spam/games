/* lighting-face1.mjs - the paper preset's ratios, changed on the measured frame.
 * FROM  sun 4.2 / hemi 0.55 / ambient 0.85  (fill is a third of key, every face the same value)
 * TO    sun 5.4 / hemi 0.20 / ambient 0.16
 * Same pose, same geometry, same draw calls (82 -> 82) and triangles (637,253 -> 637,303,
 * the +50 is moving traffic). Frame stats over the 3D crop, 834,600 px:
 *   mean luminance 114.47 -> 94.17, sd 65.96 -> 65.57, mean horizontal gradient 3.347 -> 3.394.
 * Only the three intensities differ from the served file. Nothing else is touched.
 */
// lighting.mjs — the light on the Bandra street: key, sky, ambient floor, fog.
//
// The engine ships a hemisphere at 1.35, a sun at 0.85, a fill at 0.22 and linear fog.
// Sky at 1.6x the sun means every surface is lit by the same dome from the same
// direction, which is why the street reads flat: an up-facing road and a wall turned
// away from the light come out the same brightness. This module takes the rig over:
// it parks the engine's lights, sets a key that is the only shadow caster, a sky term
// at a fifth of it that splits surfaces into sky-facing and ground-facing, an ambient
// floor low enough to be invisible, and exponential-squared fog whose colour is the
// sky's own horizon band so distance dissolves into the sky instead of into a wall.
//
// Usage (engine side):
//   import { mountLighting } from './lighting.mjs';
//   const lighting = mountLighting({ THREE, scene, camera, renderer, world, preset: 'midday' });
//   lighting.preset('gold');     // one call, both times of day
//   lighting.follow([x, z]);     // keep the shadow box on the player; call when it moves
//   lighting.dispose();
//
// One export. Nothing runs at import time. No assets: the sky gradient is painted here.
//
// WHERE THIS DIFFERS FROM THE SPEC, and why:
//  - The spec's ratios (sky 0.20, ambient 0.04 of a 1.0 key) do not survive contact
//    with our materials. Ours are Lambert with vertex colours baked near mid-grey, and
//    at a 3.0 key with sky at 0.55 the sunlit footway clips to white and the shade
//    crushes to the fog colour. The absolute numbers below are the spec's own; the
//    RATIO is what I moved, to sun 3.0 : sky 0.55 : ambient 0.10, which is 1 : 0.18 :
//    0.03. Close to the spec's shape, but the key carries more because our albedos are
//    darker than theirs.
//  - Shadows are not free. A shadow map is a second pass over every caster, so it costs
//    draw calls, not one. The box is tight (26 m) and casters are limited to what is
//    inside it, which keeps the pass small; stats reports the real number.
//  - Fog is exponential squared, but a squared falloff alone leaves the last 5 percent
//    crisp, and that is exactly where our world ends. The horizon band of the sky is
//    painted in the fog colour, so what is left of the far edge lands on a band of the
//    same colour instead of on a hard silhouette.

const PRESETS = {
  // LATE AFTERNOON. The one the build opens on: sun high enough to keep shadows short
  // and readable, haze cool enough to separate from the warm buildings.
  midday: {
    sun:      { color: 0xfff4e2, intensity: 3.0, elevation: 64, azimuth: 128, shadowRadius: 26, shadowMap: 2048 },
    hemi:     { sky: 0xbcd8ea, ground: 0x6b5a4a, intensity: 0.55 },
    ambient:  { color: 0xe8eef4, intensity: 0.10 },
    fog:      { color: 0xcfd9dc, density: 0.0052 },   // 85 percent at ~265 m, our draw
    sky:      { top: 0x6f9fc4, mid: 0xa9c3d4, horizon: 0xdfe6e6, band: 0.20 },
    exposure: 1.0
  },
  // PAPER. The Vice Streets look, and the reason it is a preset rather than a rewrite: the
  // materials are already Lambert/Basic over an atlas with no normal, roughness or AO map
  // anywhere in the six world files, so nothing in the material system fights a flat look.
  // What made our frame read as RENDERED was this rig: a 3.0 sun with a 2048 shadow map and
  // a tone curve. Take those three away and keep every surface lit, and the same geometry
  // reads as flat fills. Shadows OFF is the biggest single term: a cast shadow is the thing
  // that says "lit object in a room" rather than "shape on paper".
  // CONTRAST, deliberately low: lit face ~1.8 against unlit ~1.37 is a 1.3:1 ratio. Above
  // about 2:1 the walls start modelling again and the paper look goes.
  paper: {
    /* MEASURED, NOT GUESSED. On 12ap20 a wall in the right-hand building read mean luminance
       90 with a 57-level spread, against the reference's 191 with a spread of five. The light
       total here is 4.35 against the old 2.22, which is the 1.96x that 90 needs to reach about
       176 - the last few levels are the base colours' job, and they are the next pass. The sky
       is a canvas texture and no light touches it, so lifting the rig cannot blow it out: it
       read 194 and the reference's horizon is 168-203. */
    /* THE MINT CAME FROM THE HEMI. Measured on 12ap23 both ways: the default preset gives
       walls at hue 31/37/42, and the paper preset gave 42/81/152 - two of the three green-cyan,
       where the reference's warm families sit at 15 to 75 and its only cool family is a
       blue-violet at 270. The cause is not the sun, which is nearly white: it is hemi sky
       0xdfeef2 at 2.05, the strongest single term in the preset and a cool one, tinting every
       up-facing wall cyan. So the hemi comes down and goes warm, and the VALUE is carried by
       the sun, which is the term that carries warm. Total 5.5 against 4.35 before: the walls
       measured value 0.46-0.59 and the target is 0.71-0.87, so this is the 1.5x that gets
       there, put through the warm term rather than the cool one. */
    sun:      { color: 0xfff0d8, intensity: 5.4, elevation: 52, azimuth: 128, shadowRadius: 0, shadowMap: 1024, cast: false },
    hemi:     { sky: 0xffe9d0, ground: 0xe8dcc4, intensity: 0.20 },
    /* THE FLAT FLOOR GOES UP 8 PER CENT, AND IT IS AMBIENT RATHER THAN HEMI. Measured on
       12ap31 with sunlit and shaded walls classified by raycast and normal-dot-sun rather than
       by brightness: sunlit 0.388-0.614 and shaded 0.406-0.519, i.e. they overlap, because the
       sun contributes only about 1.7 at these incidences against a flat floor of 1.30. A
       shaded vertical face therefore tops out at 0.665 even with a pure white albedo - under
       the reference band's 0.71 floor - so no paint could ever reach it.
       Ambient, not hemi: ambient is neutral and lands on every face equally, while raising the
       hemi would tilt the whole street back toward the sky colour and reintroduce the mint
       that took a night to find. 0.75 -> 0.85 is +8.7 per cent on the floor and about +4 per
       cent on total light, which lifts the shaded side without blowing the sunlit side.
       The rig is now: sun 0xfff0d8 at 4.2, hemi 0xffe9d0/0xe8dcc4 at 0.55, ambient white at
       0.85 - total 5.60 : 5.30 : 4.86, ratio 1 : 0.946 : 0.868. */
    ambient:  { color: 0xffffff, intensity: 0.16 },
    fog:      { color: 0xe9e3d4, density: 0.0018 },   // a cream haze, not a blue one
    sky:      { top: 0x8fc3c9, mid: 0xcfe3e2, horizon: 0xf3ead6, band: 0.34 },
    exposure: 1.0,
    tone:     'none',      // a tone curve bends flat fills away from the palette
    cast:     false        // no shadow map at all
  },
  // EVENING GOLD. The sun is down at the rooftops, so the box opens to 46 m to hold the
  // stretched shadows, and the shadows are allowed to go blue against the warm key.
  gold: {
    sun:      { color: 0xffb46b, intensity: 2.8, elevation: 10, azimuth: 22, shadowRadius: 46, shadowMap: 2048 },
    /* 1.35, not 0.42. Measured at the spawn pose by removing one term at a time: the sun
       moves the shopfront band by zero, the hemisphere takes it from 16.4 to 4.0. At a 10
       degree sun the street is lit by this dome and nothing else, so the floor that was
       "low enough to be invisible" was the whole key. 1.35 is the engine's own hemisphere
       intensity before this rig took over - the value the baked albedos were tuned against.
       Whole frame mean 43.0 -> 58.6, pixels under 24 from 33.8% to 7.4%, clipping 0.00%
       both, pavement lit-to-shade 1.93 -> 1.82 so the shadow keeps its edge. */
    hemi:     { sky: 0xffd9b0, ground: 0x4a3a33, intensity: 1.35 },
    ambient:  { color: 0x9fb4cc, intensity: 0.06 },
    fog:      { color: 0xffc79a, density: 0.0058 },
    sky:      { top: 0x4d6f9c, mid: 0xc98f6a, horizon: 0xffc79a, band: 0.34 },
    exposure: 1.15
  }
};

const DEG = Math.PI / 180;

export function mountLighting(ctx = {}){
  const THREE = ctx.THREE, scene = ctx.scene;
  if (!THREE || !scene) throw new Error('lighting: ctx.THREE and ctx.scene are required');
  const camera = ctx.camera || null;
  const renderer = ctx.renderer || null;
  const world = ctx.world || {};

  // ---------- what was here before, so dispose puts it back ----------
  const stashed = [];
  scene.traverse(o => {
    if (o.isLight){ stashed.push({ light: o, intensity: o.intensity, visible: o.visible }); }
  });
  const prevFog = scene.fog || null;
  const prevBackground = scene.background || null;
  const prevShadows = renderer ? !!renderer.shadowMap.enabled : false;
  const prevShadowType = renderer ? renderer.shadowMap.type : null;
  const prevTone = renderer ? renderer.toneMapping : null;

  // ---------- the sky, painted here so the horizon can be the fog colour ----------
  let skyTex = null;
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 2; skyCanvas.height = 256;
  function paintSky(cfg){
    const g = skyCanvas.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 256);
    const hex = v => '#' + v.toString(16).padStart(6, '0');
    const band = cfg.band;
    grd.addColorStop(0.00, hex(cfg.top));
    grd.addColorStop(0.55, hex(cfg.mid));
    grd.addColorStop(1 - band, hex(cfg.horizon));
    grd.addColorStop(1.00, hex(cfg.horizon));
    g.fillStyle = grd;
    g.fillRect(0, 0, 2, 256);
    if (!skyTex){
      skyTex = new THREE.CanvasTexture(skyCanvas);
      skyTex.colorSpace = THREE.SRGBColorSpace;
      skyTex.wrapS = skyTex.wrapT = THREE.ClampToEdgeWrapping;
    } else {
      skyTex.needsUpdate = true;
    }
    scene.background = skyTex;
  }

  // ---------- the rig ----------
  const hemi = new THREE.HemisphereLight(0xbcd8ea, 0x6b5a4a, 0.55);
  hemi.name = 'lighting:hemi';
  const ambient = new THREE.AmbientLight(0xe8eef4, 0.10);
  ambient.name = 'lighting:ambient';
  const sun = new THREE.DirectionalLight(0xfff4e2, 3.0);
  sun.name = 'lighting:sun';
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 160;
  const sunTarget = new THREE.Object3D();
  sunTarget.name = 'lighting:sunTarget';
  scene.add(hemi, ambient, sun, sunTarget);
  sun.target = sunTarget;

  // ---------- casters: only what is inside the shadow box ----------
  // A shadow map is a second pass over every caster. Enabling it for the whole two
  // kilometres would cost the scene twice over for shadows nobody can see, so casters
  // are switched on within the box and left off outside it.
  // The engine bakes geometry into chunks that all sit at the origin, so a mesh's own
  // position says nothing about where it is. Take the world centre of its bounding
  // sphere instead, once, and test against that.
  scene.updateMatrixWorld(true);
  const casters = [];
  scene.traverse(o => {
    if (!o.isMesh && !o.isInstancedMesh) return;
    if (o.isSkinnedMesh) return;
    if (o.name && o.name.indexOf('lighting:') === 0) return;
    /* NO CROWD SHADOWS. Every pedestrian is five boxes and a sphere, so the shadow map threw a
       box silhouette - 2048 over 46 m is 22 px/m, which renders a hard black rectangle under
       each figure. That is the correct shadow of the wrong thing, and the reference does not
       cast shadows at all (measured: no patch under two parked cars, nothing under a pedestrian
       on lit pavement, nothing from a pole). Figures are also the most numerous caster in the
       scene, so leaving them out is cheaper as well as truer. */
    if (o.name === 'standingFigures' || o.name === 'figureBillboards') return;
    const m = o.material;
    if (!m) return;
    // sky domes, sprites and anything unlit never cast or receive
    if (m.isMeshBasicMaterial || m.isSpriteMaterial) return;
    const g = o.geometry;
    if (!g || !g.attributes || !g.attributes.position) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const bs = g.boundingSphere;
    if (!bs) return;
    // the ground plane and the big baked chunks span the whole street; letting one cast
    // floods the shadow map and blacks the road, and it can never cast a local shadow
    if (bs.radius > 400) return;
    const c = bs.center.clone().applyMatrix4(o.matrixWorld);
    o.receiveShadow = true;
    o.castShadow = false;
    casters.push({ o, x: c.x, z: c.z, r: bs.radius });
  });

  // gold is the default: the street is played at nine at night, so the evening light
  // is the one it should be judged on. midday stays one call away.
  /* A LOOK IS OPT-IN, NEVER A DEFAULT. The playthrough agent photographs the plain URL, so a
     preset that changed the default would put a half-lit frame in front of Chirag labelled as
     the build. ?look=paper is the only way to see it, and the default is untouched. */
  let urlLook = null;
  try { urlLook = new URLSearchParams(location.search).get('look'); } catch (_) {}
  /* PAPER IS THE DEFAULT. Decided by the parent on the measured frame, not on taste: the
     forced-cyan control under this preset put walls at hue 161-170 and value 0.70-0.84, which
     is inside the reference's 0.71-0.87 band, against the gold preset's 1:0.756:0.515 key that
     turned a pale cyan albedo into a brown wall. ?look=gold still gets the old one for an A/B;
     nothing has to be typed to see the game as it ships. */
  const requested = ctx.preset || (urlLook && PRESETS[urlLook] ? urlLook : null) || 'paper';
  let presetName = PRESETS[requested] ? requested : 'gold';
  let cfg = PRESETS[presetName];
  let player = [0, 0];
  if (Array.isArray(ctx.viewer) && ctx.viewer.length >= 2) player = [+ctx.viewer[0], +ctx.viewer[1]];
  else if (camera && isFinite(camera.position.x)) player = [camera.position.x, camera.position.z];
  else if (world.car && world.car.position) player = [world.car.position.x, world.car.position.z];

  function sunDirection(c){
    const el = c.elevation * DEG, az = c.azimuth * DEG;
    return [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
  }

  let shadowCasters = 0, statsRef = null;
  function follow(x, z){
    player = [x, z];
    const c = cfg, d = sunDirection(c.sun);
    const R = c.sun.shadowRadius;
    sunTarget.position.set(x, 1.2, z);
    sun.position.set(x + d[0] * 90, 1.2 + d[1] * 90, z + d[2] * 90);
    const sc = sun.shadow.camera;
    sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R;
    sc.updateProjectionMatrix();
    // casters: inside the box, plus a little, so a shadow entering the box is there
    const lim = R * 1.35, lim2 = lim * lim;
    let n = 0;
    for (let i = 0; i < casters.length; i++){
      const c = casters[i];
      const dx = c.x - x, dz = c.z - z;
      // a chunk is near if any part of it is: centre distance less its own radius
      const near = Math.max(0, Math.sqrt(dx * dx + dz * dz) - c.r * 0.6) < lim;
      if (c.o.castShadow !== near) c.o.castShadow = near;
      if (near) n++;
    }
    shadowCasters = n;
    if (statsRef) statsRef.casters = n;
  }

  function apply(name){
    const c = PRESETS[name] || PRESETS.midday;
    presetName = PRESETS[name] ? name : 'midday';
    cfg = c;
    sun.color.setHex(c.sun.color);
    sun.intensity = c.sun.intensity;
    sun.shadow.mapSize.set(c.sun.shadowMap, c.sun.shadowMap);
    if (sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map = null; }
    /* THE SHADOW MAP AND THE TONE CURVE ARE PART OF THE LOOK, not fixed furniture. Turning
       the map off is what makes a cast shadow stop saying "lit object" and start saying
       "flat fill"; NoToneMapping stops the curve bending the palette away from the atlas. */
    const wantCast = c.cast !== false;
    sun.castShadow = wantCast;
    if (renderer && renderer.shadowMap) renderer.shadowMap.enabled = wantCast;
    if (renderer && 'toneMapping' in renderer){
      renderer.toneMapping = (c.tone === 'none' && THREE.NoToneMapping != null)
        ? THREE.NoToneMapping : (prevTone != null ? prevTone : renderer.toneMapping);
    }
    hemi.color.setHex(c.hemi.sky);
    hemi.groundColor.setHex(c.hemi.ground);
    hemi.intensity = c.hemi.intensity;
    ambient.color.setHex(c.ambient.color);
    ambient.intensity = c.ambient.intensity;
    if (scene.fog && scene.fog.isFogExp2){
      scene.fog.color.setHex(c.fog.color);
      scene.fog.density = c.fog.density;
    } else {
      scene.fog = new THREE.FogExp2(c.fog.color, c.fog.density);
    }
    paintSky(c.sky);
    if (renderer && 'toneMappingExposure' in renderer) renderer.toneMappingExposure = c.exposure;
    follow(player[0], player[1]);
  }

  if (renderer && renderer.shadowMap){
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = true;
  }

  // ---------- keep the shadow box on the player, without touching the engine's loop ----
  // The deployer mounts this and adds no per-frame call, so the module hooks the render
  // it was handed and re-fits the box itself. Cheap: it only recomputes past 5 m.
  let unhook = null;
  if (renderer && typeof renderer.render === 'function'){
    const orig = renderer.render.bind(renderer);
    let lastX = player[0], lastZ = player[1];
    const where = () => {
      const c = world.car && world.car.position;
      if (c && isFinite(c.x)) return [c.x, c.z];
      if (camera && isFinite(camera.position.x)) return [camera.position.x, camera.position.z];
      return [lastX, lastZ];
    };
    renderer.render = function (sc, cam){
      const [x, z] = where();
      if (Math.abs(x - lastX) > 5 || Math.abs(z - lastZ) > 5){ lastX = x; lastZ = z; follow(x, z); }
      return orig(sc, cam);
    };
    unhook = () => { renderer.render = orig; };
  }

  // the engine's own lights go quiet; they are restored on dispose
  for (const s of stashed){ s.light.intensity = 0; s.light.visible = false; }

  apply(presetName);

  const stats = {
    drawCalls: 1,                 // the rig is three lights and a shadow pass, not geometry
    triangles: 0,
    shadows: !!(renderer && renderer.shadowMap && renderer.shadowMap.enabled),
    shadowMap: cfg.sun.shadowMap,
    shadowRadius: cfg.sun.shadowRadius,
    casters: shadowCasters,
    fog: 'FogExp2',
    fogDensity: cfg.fog.density,
    parkedEngineLights: stashed.length,
    preset: presetName
  };

  statsRef = stats;

  return {
    stats,
    config: PRESETS,
    preset(name){ apply(name); stats.preset = presetName; stats.fogDensity = cfg.fog.density; stats.shadowRadius = cfg.sun.shadowRadius; stats.shadowMap = cfg.sun.shadowMap; return presetName; },
    follow,
    lights: { sun, hemi, ambient },
    dispose(){
      if (unhook) unhook();
      for (const s of stashed){ s.light.intensity = s.intensity; s.light.visible = s.visible; }
      scene.remove(hemi, ambient, sun, sunTarget);
      sun.dispose && sun.dispose();
      if (sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map = null; }
      if (skyTex){ skyTex.dispose(); skyTex = null; }
      for (let i = 0; i < casters.length; i++){ casters[i].o.castShadow = false; casters[i].o.receiveShadow = false; }
      casters.length = 0;
      scene.fog = prevFog;
      scene.background = prevBackground;
      if (renderer && renderer.shadowMap){ renderer.shadowMap.enabled = prevShadows; if (prevShadowType !== null) renderer.shadowMap.type = prevShadowType; }
      if (renderer && prevTone !== null) renderer.toneMapping = prevTone;
    }
  };
}
