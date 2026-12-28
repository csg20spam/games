/* ground-patch.mjs - the street floor stops being one flat colour, at zero draw calls and zero textures.
 *
 * WHAT THIS IS. The ground in this build is one continuous untextured-to-flat-cream plane under and around
 * the car: measured at the street pose (eye 8.2315/2.9982/-43.9425, rot -0.30/0.06496/0.01202, fov 72) the
 * ground surfaces are 71 of 336 rays, 21.1 per cent of the frame, and at a frontage facing pose the
 * playthrough lane measured nearer 45 per cent. It is the largest uninterrupted area in the picture and it
 * carries no variation at all.
 *
 * WHAT IT DOES. Multiplies the ground fragment colour by a per-patch factor derived from world position:
 * one hash for the large patch, one for the fine grain, and (in tarmac mode) a two-tone shift between a
 * cool and a warm grey so carriageway and paving read as different surfaces. Darken only - every factor is
 * in [1-amp, 1] per channel, so nothing can clip on a near-white pavement; the cost is a mean luminance
 * drop the palette has to give back, and that number is quoted per variant below.
 *
 * WHY PER-MESH CLONED MATERIALS. The four street materials are shared by dozens of meshes, and the shell
 * chunks share theirs with props. Patching a shared material leaks onto whatever else uses it - measured on
 * the blank-wall attempt, a shared patch moved 6.2 per cent of the pixels in the wrong part of the frame.
 * Cloning per mesh costs one material instance each, compiles one program (the cache key does not carry the
 * per-mesh seed), and adds no draw call.
 *
 * WHY THE FRAGMENT IS GATED ON WORLD Y. A chunk mesh named mesh@x,z carries the street floor AND the
 * building walls above it. The gate at groundY (0.35 m default) keeps the treatment on the floor and off
 * everything standing on it. Do not raise it without re-shooting a frame.
 *
 * MEASURED, at the pose above, 900x600, one page load, threshold 2 levels, against the same-load base:
 *   subtle  amp 0.07 cell 7   7.5 per cent of pixels changed, ground mean 93.0 -> 92.4
 *   tarmac  amp 0.06 cell 3.5 28.8 per cent changed, mean 93.0 -> 90.9
 *   bold    amp 0.20 cell 4.5 46.8 per cent changed, mean 93.0 -> 88.6
 * Draw calls and triangles identical in all three: 71 calls, 466,626 tris. The 16x16 block flatness metric
 * does NOT move on ground at this distance (21.1 base, 21.8 tarmac, 21.1 bold) because a block is smaller
 * than a patch; use the changed-pixel share and the mean for ground, not the block metric.
 *
 * KNOWN GAP. The large cream plaza between the footpath and the buildings still reads flat under all three
 * variants: it is a mapped surface sampling a flat cream region of the atlas and the treatment lands on it
 * weakly. Targeting that mesh is separate work.
 *
 * MOUNT ORDER. After boot, like the facade patch: the street materials are claimed during the world build.
 */

const DEFAULTS = {
  variant: 'tarmac',   // 'subtle' | 'tarmac' | 'bold'
  amp: null, cell: null, cell2: null, tone: null, grain: null,
  groundY: 0.35,
  namePattern: /^(?:mesh@|road-)/,
  shadow: null,        // {texture, matrix, size} from ground-shadow.mjs, or null for no sun shadow
  shadowK: 0.30,       // how far a fully shaded ground pixel goes down, 0 = off
  shadowSoft: 1.0,     // PCF radius in shadow-map texels; the map is ~2.15 m per texel, so 1 is ~2 m
};

const PRESETS = {
  subtle: { amp: 0.07, cell: 7.0,  cell2: 28.0, tone: 0.00, grain: 0.000, mode: 0 },
  tarmac: { amp: 0.06, cell: 3.5,  cell2: 22.0, tone: 0.10, grain: 0.060, mode: 1 },
  bold:   { amp: 0.20, cell: 4.5,  cell2: 14.0, tone: 0.00, grain: 0.000, mode: 2 },
};

export function mountGroundPatch({ scene, options = {} } = {}) {
  const o = { ...DEFAULTS, ...options };
  const preset = PRESETS[o.variant] || PRESETS.tarmac;
  const num = (v, d) => (v === null || v === undefined || v === '' || !Number.isFinite(+v)) ? d : +v;
  const parts = {
    amp: num(o.amp, preset.amp), cell: Math.max(0.5, num(o.cell, preset.cell)), cell2: Math.max(0.5, num(o.cell2, preset.cell2)),
    tone: num(o.tone, preset.tone), grain: num(o.grain, preset.grain),
    mode: preset.mode, groundY: num(o.groundY, DEFAULTS.groundY),
  };
  const sh = o.shadow && o.shadow.texture ? o.shadow : null;
  const shK = sh ? Math.max(0, Math.min(1, +o.shadowK)) : 0;
  const shSoft = sh ? Math.max(0.25, +o.shadowSoft) : 0;
  const U = {
    amp: { value: parts.amp }, cell: { value: parts.cell }, cell2: { value: parts.cell2 },
    mode: { value: parts.mode }, tone: { value: parts.tone }, grain: { value: parts.grain },
    gy: { value: parts.groundY },
    shMap: { value: sh ? sh.texture : null },
    shMat: { value: sh ? sh.matrix : null },
    shK: { value: shK },
    shSoft: { value: shSoft },
    shTexel: { value: sh ? 1 / (sh.size || 1024) : 0 },
  };
  const cacheKey = 'bandraGround|' + parts.mode + '|' + parts.amp.toFixed(3) + '|' +
    parts.cell.toFixed(2) + '|' + parts.cell2.toFixed(2) + '|' + parts.tone.toFixed(3) + '|' +
    parts.grain.toFixed(3) + '|' + parts.groundY.toFixed(2) +
    (sh ? '|sh' + shK.toFixed(2) + '|' + shSoft.toFixed(2) : '|sh0');

  const stats = { meshes: 0, matched: 0, patched: 0, skipped: 0, mode: 'ground-patch-darken-only',
    variant: o.variant, amp: parts.amp, cell: parts.cell, cell2: parts.cell2, tone: parts.tone,
    grain: parts.grain, groundY: parts.groundY,
    shadow: !!sh, shadowK: shK, shadowSoft: shSoft, shadowSize: sh ? sh.size : 0,
    shadowMPerTexel: sh && sh.stats ? sh.stats.mPerTexel : 0, cacheKey };

  const records = [];
  scene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    stats.meshes++;
    const name = obj.name || '';
    const named = o.namePattern.test(name);
    let unnamedGround = false;
    if (!named && name === '') {
      const gg = obj.geometry;
      if (!gg.boundingBox) gg.computeBoundingBox();
      unnamedGround = gg.boundingBox.max.y - gg.boundingBox.min.y < 0.5 && Math.abs(gg.boundingBox.min.y) < 0.5;
    }
    if (!named && !unnamedGround) return;
    const src = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!src || src.type !== 'MeshLambertMaterial') return;
    const g = obj.geometry;
    const idx = g.index, pos = g.attributes.position;
    const tris = idx ? idx.count / 3 : (pos ? pos.count / 3 : 0);
    if (tris < 20) return;
    if (!g.boundingBox) g.computeBoundingBox();
    if (g.boundingBox.min.y > 0.3) return;      // no ground in this mesh
    stats.matched++;
    if (obj.userData.__groundPatched) { stats.skipped++; return; }

    const make = (base) => {
    const m = base.clone();
    m.onBeforeCompile = (shader) => {
      shader.uniforms.bwAmp = U.amp; shader.uniforms.bwCell = U.cell; shader.uniforms.bwCell2 = U.cell2;
      shader.uniforms.bwMode = U.mode; shader.uniforms.bwTone = U.tone; shader.uniforms.bwGrain = U.grain;
      shader.uniforms.bwGY = U.gy;
      shader.uniforms.bwShadow = U.shMap; shader.uniforms.bwShadowMat = U.shMat;
      shader.uniforms.bwShadowK = U.shK; shader.uniforms.bwShadowSoft = U.shSoft;
      shader.uniforms.bwShadowTexel = U.shTexel;
      shader.vertexShader = 'varying vec3 vGPos;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vGPos=(modelMatrix*vec4(transformed,1.0)).xyz;');
      shader.fragmentShader = `varying vec3 vGPos;
uniform float bwAmp, bwCell, bwCell2, bwMode, bwTone, bwGrain, bwGY;
uniform sampler2D bwShadow;
uniform mat4 bwShadowMat;
uniform float bwShadowK, bwShadowSoft, bwShadowTexel;
float gh(vec3 p){ p=floor(p); float n=dot(p,vec3(127.1,311.7,74.7)); return fract(sin(n)*43758.5453123); }
float bwUnpack(vec4 v){ return dot(v, vec4(1.0, 1.0/255.0, 1.0/65025.0, 1.0/16581375.0)); }
` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float gw = 1.0 - smoothstep(bwGY - 0.15, bwGY + 0.10, vGPos.y);   // soft edge at the gate
  if (gw > 0.001) {
    float big = gh(vGPos / bwCell2);
    float fine = gh(vGPos / bwCell);
    float f = 1.0 - bwAmp * fine;
    if (bwMode > 0.5) {
      vec3 cool = vec3(0.94, 0.96, 1.00), warmc = vec3(1.00, 0.97, 0.92);
      f *= mix(1.0, dot(mix(cool, warmc, big), vec3(0.33333)), bwTone * 2.0);
      f *= 1.0 - bwGrain * fine;
    }
    if (bwMode > 1.5) {
      float mid = gh(vGPos / (bwCell * 0.35));
      f *= 1.0 - bwAmp * 0.6 * mid;
    }
    /* THE BAKED SUN SHADOW. One fetch per ground fragment from the map baked once at mount; the sun never
       moves, so nothing here re-renders. Nine taps over a 1-2 texel radius give the edge its metre or two
       of softness - a hard edge at 2.15 m per texel would read as a jagged grey shape. */
    if (bwShadowK > 0.001) {
      vec4 lp = bwShadowMat * vec4(vGPos, 1.0);
      vec3 sc = lp.xyz / lp.w * 0.5 + 0.5;
      if (sc.x > 0.002 && sc.x < 0.998 && sc.y > 0.002 && sc.y < 0.998 && sc.z < 0.9995) {
        float lit = 0.0;
        for (int iy = -1; iy <= 1; iy++) {
          for (int ix = -1; ix <= 1; ix++) {
            vec2 uv = sc.xy + vec2(float(ix), float(iy)) * bwShadowTexel * bwShadowSoft;
            float d = bwUnpack(texture2D(bwShadow, uv));
            lit += (sc.z - 0.0022 <= d) ? 1.0 : 0.0;
          }
        }
        lit /= 9.0;
        f *= mix(1.0, 1.0 - bwShadowK, 1.0 - lit);
      }
    }
    diffuseColor.rgb *= mix(1.0, f, gw);
  }`);
    };
    m.customProgramCacheKey = () => cacheKey;
    return m;
    };
    // a mesh with a material ARRAY must keep its per-group materials: clone each slot, never collapse
    const prev = Array.isArray(obj.material) ? obj.material.slice() : obj.material;
    const made = Array.isArray(obj.material) ? obj.material.map(make) : make(obj.material);
    obj.material = made;
    obj.userData.__groundPatched = true;
    (Array.isArray(made) ? made : [made]).forEach((m) => { m.needsUpdate = true; });
    records.push({ obj, prev, mat: made });
    stats.patched++;
  });

  const verify = () => ({ matched: stats.matched, patched: stats.patched, skipped: stats.skipped,
    records: records.length, cacheKey });

  const dispose = () => {
    for (const r of records) {
      r.obj.material = r.prev;
      r.obj.userData.__groundPatched = false;
      (Array.isArray(r.mat) ? r.mat : [r.mat]).forEach((m) => { try { m.dispose(); } catch (e) {} });
    }
    const n = records.length;
    records.length = 0;
    stats.patched = 0;
    return { restored: n };
  };

  return { stats, verify, dispose, cacheKey, uniforms: U };
}

export default mountGroundPatch;
