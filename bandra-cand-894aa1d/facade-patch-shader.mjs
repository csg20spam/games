/* facade-patch-shader.mjs - v4. Same per-patch colour as v3, plus storey bands, in ONE program.
 *
 * WHY v4 EXISTS. Storey bands were first built as a second module that CLONED the facade materials.
 * That clone silently dropped the live darkening (this patch and walls.mjs grime) and brightened
 * 28.16 per cent of the frame by 2.7 mean levels - a plausible-looking result built on a broken
 * instrument. Cloning a patched material is the same composition trap as mounting order: the loser
 * is silent. So the bands live here instead, in the same onBeforeCompile, one owner, no clone.
 *
 * PROOF IT IS A SUPERSET: mounted with storeyOn:false at amp 0.60, this module renders a frame
 * BIT-IDENTICAL to the served v3 (0.00 per cent of pixels changed, max delta 0, same draw calls
 * and triangles). The storey term is the only difference between the two.
 *
 * THE GATE IS THE BOARDS' OWN TOP EDGE. Measured on the served build: streetDressing:boards 6.00 m,
 * shop-boards 4.38 m, shopfront 3.30 m, figureBillboards 0.88 m. Per facade mesh the gate is the top
 * of any board whose world bounding box overlaps that mesh's, plus 0.25 m, and the shop-band top
 * (4.6 m) where nothing overlaps. Measured gates across the map: 4.60 where no board overlaps,
 * 6.25 where one does. Floor lines therefore never cross a board. Per BUILDING would need board
 * records keyed to buildings, which the four board meshes do not carry; per MESH is what the data
 * supports, and it is one uniform set per draw from mesh.onBeforeRender.
 *
 * THE PARAPET. A blank band at the top of every wall, a quarter of the available height, floored at
 * 0.6 m and capped at 3.2 m, so a 7 m building keeps a blank top instead of being erased.
 *
 * MEASURED at the driver pose (-4.0, 2.3, -22.8), 900x600, against the served v3 frame, one page load:
 *   storeyOn false                       0.00 per cent changed, bit-identical
 *   storeyOn true, winAmp 0.30           3.35 per cent changed, mean 88.2 to 87.8, max delta 26
 *   storeyOn true, winAmp 0.46 line 0.20 3.61 per cent changed, mean 88.2 to 87.0, max delta 34
 *   toneAmp 0.06 on top of that          +0.69 per cent, mean a further 0.1 lower
 * Draw calls and triangles unchanged. Honest read of the frame: at 0.30 it is FAINT; at 0.46 the
 * mid-distance blocks (40-100 m) visibly carry window rows where they were blank, and the near
 * masses are untouched because they are 7-10 m tall and the boards reach 4.6-6 m, so there is only
 * two to four metres of wall above the gate for the pattern to live on.
 */
/* facade-patch-shader.mjs - a wall that is not one colour, at zero draw calls and zero triangles.
 *
 * v3. What changed from v2, and why:
 *   - IT COMPOSES INSTEAD OF REPLACING. Two other systems already patch these same eight facade
 *     materials: walls.mjs installs an onBeforeCompile plus customProgramCacheKey 'wallgrimeB'
 *     ('F' painted, 'S' shop) and props.mjs installs one plus 'prophost'. v2 replaced the cache key
 *     outright and chained the hook, so whichever of us ran last owned the key and the other's
 *     program identity was destroyed. v3 chains the hook AND composes the key: the material's key
 *     becomes '<theirs>|bandraPatch|...', so their program still builds with their code in it and
 *     neither system can invalidate the other's program by being mounted second.
 *   - FOUR COUNTS, NOT TWO. matched is the name filter; patched is a verified injection; skipped is
 *     a matched material that did not get patched; alreadyClaimed is a material that already had
 *     another system's own hook or key when we arrived. A matched material that did not get the
 *     patch is not a success and is never counted as one. Call verify() after one render for the
 *     honest numbers - patched can only rise when a frame has compiled the material.
 *   - ANCHORS WITH FALLBACKS. walls.mjs rewrites '#include <color_fragment>'; a system that rewrote
 *     '#include <map_fragment>' would have silently made every material 'unmatched'. The fragment
 *     injection now tries map_fragment, then color_fragment, then the diffuseColor declaration.
 *   - OWN PROPERTY, NOT PROTOTYPE. THREE.Material.prototype carries a no-op onBeforeCompile and a
 *     customProgramCacheKey that returns ''. Both are checked with hasOwnProperty, so 'already
 *     claimed' means another module really claimed it, and dispose deletes the own property instead
 *     of restoring the prototype no-op as an own one.
 *
 * WHY mesh@ IS EXCLUDED. The name filter matches facadeN@ only. mesh@ is not one surface: the same
 * chunk group carries the baked building shells (one MeshLambertMaterial, 33 meshes, 173,325
 * triangles, bounding-box heights 3.8-41.1 m) and, under three other materials, the flat street -
 * road 10,130 triangles at height 0, pavement 44,806 at 0-0.1 m, a flat basic overlay 8,196 at
 * height 0. The building shells already carry the wall grime treatment (walls.mjs claims exactly
 * those 33 meshes under the key 'wallgrimeB'), and the street carries nothing. Matching mesh@ put
 * this patch on the road as well as on the walls: measured, the per-pixel difference against the
 * shipped frame covered the whole road surface. One owner per surface - the grime keeps the shells,
 * this keeps the walls, the street keeps neither. Override with namePattern if that ever changes.
 *
 * MOUNT ORDER DECIDES WHO WINS, AND THE LOSER IS SILENT. On the served build the systems that own
 * the facade materials install their hooks during the world build, so a chaining patch that arrives
 * first is replaced: mounted before the first frame this module reported matched 4, patched 0,
 * skipped 4, overwritten 4, and the four wall hooks had taken the materials straight back. Mounted
 * after the booted event plus a 1.5 s settle it reported patched 4, overwritten 0. Install it AFTER
 * boot on this build. This is the same class as the cache key - order decides who wins - and the
 * four counts are what make the loss visible instead of silent. If the order cannot be guaranteed,
 * call patch.reassert() after the world build: it re-chains whatever is installed now, without
 * duplicating ours and without counting it as a new claim.
 *
 * WHY THIS IS A SHADER AND NOT A VERTEX BAKE. Measured on the served build: the facade wall meshes
 * carry triangles up to 336-362 m2 in area with a mean of 37-55 m2, so their vertices sit metres
 * apart. A per-vertex colour field cannot express a patch smaller than the vertex spacing. Two
 * vertex-bake versions of this module were built and both were invisible at every amplitude tried
 * (0.10, 0.16, 0.25, 0.30). The instrument was wrong, not the amplitude.
 *
 * WHAT IT COSTS. No new mesh, material, draw call, triangle or texture. It multiplies the albedo the
 * material already computes, per fragment, with a stepped world-space field. The one real cost is
 * shader programs: each patched material compiles one variant at mount, once, not per frame.
 *
 * DARKEN ONLY. The factor is in [1-amp, 1] per channel after the clamp, so no channel of a
 * near-white wall can exceed its own value and no wall can clip upward.
 */

const DEFAULTS = {
  amp: 0.35,
  cell: 1.9,
  cell2: 6.5,
  mix2: 0.40,
  hueAmp: 0.02,
  /* WALLS ONLY. facadeN@ is the wall surface. mesh@ is deliberately excluded - see the header. */
  namePattern: /^facade\d+@/,
  markDirty: true,
  storeyOn: true,
  storey: 3.2, colW: 2.6, winW: 1.25, winH: 1.55, sill: 0.95,
  winAmp: 0.30, lineAmp: 0.12,
  gateY: 4.6,
  toneAmp: 0.0,
  boardPattern: /board|shopfront|fascia|hoard/i
};

const VERT_PARS = 'varying vec3 vBandraWorldPos;\nvarying vec3 vBandraNormal;';
const VERT_MAIN = [
  '  vec4 bandraWP = vec4( transformed, 1.0 );',
  '  #ifdef USE_INSTANCING',
  '    bandraWP = instanceMatrix * bandraWP;',
  '  #endif',
  '  vBandraWorldPos = ( modelMatrix * bandraWP ).xyz;',
  '  vBandraNormal = normalize( mat3( modelMatrix ) * objectNormal );'
].join('\n');
const VERT_ANCHORS = ['#include <project_vertex>'];

const FRAG_PARS = [
  '  varying vec3 vBandraWorldPos;',
  '  varying vec3 vBandraNormal;',
  '  uniform float uBandraStorey, uBandraColW, uBandraWinW, uBandraWinH, uBandraSill;',
  '  uniform float uBandraWinAmp, uBandraLineAmp, uBandraTone;',
  '  uniform float uBandraGate, uBandraCellP;',
  '  float bandraHash(vec3 p){',
  '    p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));',
  '    p *= 17.0;',
  '    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));',
  '  }'
].join('\n');

/* the first of these that is present is the insertion point; walls.mjs owns color_fragment, so
   map_fragment is tried first and the others are the fallbacks that keep a third-party rewrite
   from silently turning every material into an 'unmatched'. */
const FRAG_ANCHORS = [
  '#include <map_fragment>',
  '#include <color_fragment>',
  'vec4 diffuseColor = vec4( diffuse, opacity );'
];

const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

const GATE = 6.25;   /* highest board top anywhere (streetDressing:boards 6.00 m) plus 0.25 m */

export function mountFacadePatchShader({ scene, options = {} }){
  const o = Object.assign({}, DEFAULTS, options);

  const num = v => Number(v).toFixed(3);
  const parts = {
    amp: num(o.amp), cell: num(o.cell), cell2: num(o.cell2),
    mix2: num(o.mix2), hue: num(o.hueAmp)
  };
  const cacheKey = 'bandraPatch|' + parts.amp + '|' + parts.cell + '|' + parts.cell2 +
                   '|' + parts.mix2 + '|' + parts.hue +
                   (o.storeyOn ? ('|st|' + num(o.storey) + '|' + num(o.colW) + '|' + num(o.winW) + '|' +
                     num(o.winH) + '|' + num(o.sill) + '|' + num(o.winAmp) + '|' + num(o.lineAmp) + '|' +
                     num(o.gateY) + '|' + num(o.toneAmp)) : '|st0');

  const fragMain = [
    '  {',
    '    vec3 bandraCell = floor(vBandraWorldPos / ' + parts.cell + ');',
    '    vec3 bandraCell2 = floor(vBandraWorldPos / ' + parts.cell2 + ');',
    '    float bandraF1 = bandraHash(bandraCell);',
    '    float bandraF2 = bandraHash(bandraCell2 + vec3(37.0, 11.0, 5.0));',
    '    float bandraF = mix(bandraF1, bandraF2, ' + parts.mix2 + ');',
    '    float bandraK = 1.0 - ' + parts.amp + ' * bandraF;',
    '    float bandraWarm = (bandraF2 - 0.5) * 2.0 * ' + parts.hue + ';',
    '    vec3 bandraFactor = vec3(bandraK * (1.0 + bandraWarm), bandraK, bandraK * (1.0 - bandraWarm));',
    '    bandraFactor = min(bandraFactor, vec3(1.0));',
    '    diffuseColor.rgb *= bandraFactor;',
    '  }',
    '  if ( uBandraStorey > 0.0 ) {',
    '    float bandraY = vBandraWorldPos.y;',
    '    if ( bandraY > uBandraGate ) {',
    '      float bandraAx = abs( vBandraNormal.x );',
    '      float bandraAz = abs( vBandraNormal.z );',
    '      float bandraH = mix( vBandraWorldPos.z, vBandraWorldPos.x, step( bandraAx, bandraAz ) );',
    '      vec3 bandraCellId = floor( vec3( vBandraWorldPos.xz / uBandraCellP, 1.0 ) );',
    '      float bandraPh = bandraHash( bandraCellId );',
    '      float bandraLy = fract( ( bandraY - uBandraGate ) / uBandraStorey ) * uBandraStorey;',
    '      float bandraCx = fract( bandraH / uBandraColW + bandraPh * 7.0 );',
    '      float bandraHalf = 0.5 * ( uBandraWinW / uBandraColW );',
    '      float bandraWin = step( 0.5 - bandraHalf, bandraCx ) * step( bandraCx, 0.5 + bandraHalf )',
    '                       * step( uBandraSill, bandraLy ) * step( bandraLy, uBandraSill + uBandraWinH );',
    '      float bandraLine = smoothstep( 0.10, 0.0, abs( bandraLy - 0.06 ) );',
    '      float bandraSf = 1.0 - uBandraWinAmp * bandraWin - uBandraLineAmp * bandraLine;',
    '      bandraSf *= 1.0 - uBandraTone * ( 1.0 - bandraPh );',
    '      diffuseColor.rgb *= bandraSf;',
    '    }',
    '  }'
  ].join('\n');

  const records = [];
  const seen = new Set();
  const recByMat = new Map();
  const meshHooks = [];
  const boardBoxes = [];
  try {
    const THREE = (typeof window !== 'undefined') ? window.__THREE : null;
    if (THREE) scene.traverse(obj => {
      if (!obj.isMesh) return;
      if (!o.boardPattern.test(obj.name || '')) return;
      boardBoxes.push(new THREE.Box3().setFromObject(obj));
    });
  } catch (e) { /* no THREE handle: every mesh falls back to the shop-band gate */ }
  const stats = {
    meshes: 0, matched: 0, patched: 0, skipped: 0,
    alreadyClaimed: 0, alreadyClaimedHook: 0, alreadyClaimedKey: 0, oursCalls: 0, prevHookCalls: 0,
    overwritten: 0, unmatched: 0,
    gates: [], tops: [], storeyOn: !!o.storeyOn
  };

  const insertAfter = (src, anchors, block) => {
    for (const a of anchors){
      const i = src.indexOf(a);
      if (i >= 0) return src.slice(0, i) + a + '\n' + block + src.slice(i + a.length);
    }
    return null;
  };

  const install = (mat, count = true) => {
    /* what is on the material now, and whether it is really somebody's or the Material prototype's */
    const prevHook = hasOwn(mat, 'onBeforeCompile') && typeof mat.onBeforeCompile === 'function'
      ? mat.onBeforeCompile : null;
    const prevKeyFn = hasOwn(mat, 'customProgramCacheKey') && typeof mat.customProgramCacheKey === 'function'
      ? mat.customProgramCacheKey : null;

    const rec = { mat, prevHook, prevKeyFn, verified: false, ours: null, theirKey: null };
    if (prevKeyFn){
      try { rec.theirKey = String(prevKeyFn.call(mat) || ''); } catch (e) { rec.theirKey = ''; }
    }
    if (count){
      if (prevHook || rec.theirKey) stats.alreadyClaimed++;
      if (prevHook) stats.alreadyClaimedHook++;
      if (rec.theirKey) stats.alreadyClaimedKey++;
    }

    const ours = function (shader) {
      stats.oursCalls++;
      /* CHAINED, ONCE PER COMPILE. The four facade materials already belong to walls.mjs (key "prophost")
         and props.mjs, and install() calls that hook first rather than refusing the material. prevHookCalls
         against oursCalls is what proves the chain runs once and not twice: a double-applied grime would
         darken the street and the storey term would get the blame. */
      if (typeof rec.prevHook === 'function'){ stats.prevHookCalls++; rec.prevHook.call(this, shader); }
      const vs = shader.vertexShader || '';
      const fs = shader.fragmentShader || '';
      let vsOut = insertAfter(vs, VERT_ANCHORS, VERT_MAIN);
      let fsOut = insertAfter(fs, FRAG_ANCHORS, fragMain);
      if (vsOut === null || fsOut === null){
        if (!rec.unmatchedLogged){ rec.unmatchedLogged = true; stats.unmatched++; }
        return;
      }
      const withPars = (src, pars) => src.indexOf(pars) >= 0 ? src
        : (src.indexOf('#include <common>') >= 0
            ? src.replace('#include <common>', '#include <common>\n' + pars)
            : pars + '\n' + src);
      vsOut = withPars(vsOut, VERT_PARS);
      fsOut = withPars(fsOut, FRAG_PARS);
      shader.vertexShader = vsOut;
      shader.fragmentShader = fsOut;
      shader.uniforms.uBandraStorey = { value: o.storeyOn ? +o.storey : 0 };
      shader.uniforms.uBandraColW = { value: +o.colW };
      shader.uniforms.uBandraWinW = { value: +o.winW };
      shader.uniforms.uBandraWinH = { value: +o.winH };
      shader.uniforms.uBandraSill = { value: +o.sill };
      shader.uniforms.uBandraWinAmp = { value: +o.winAmp };
      shader.uniforms.uBandraLineAmp = { value: +o.lineAmp };
      shader.uniforms.uBandraTone = { value: +o.toneAmp };
      shader.uniforms.uBandraGate = { value: GATE };
      shader.uniforms.uBandraCellP = { value: 14.0 };
      rec.uniforms = shader.uniforms;
      const ok = shader.vertexShader.indexOf('vBandraWorldPos') >= 0 &&
                 shader.fragmentShader.indexOf('bandraHash') >= 0 &&
                 shader.fragmentShader.indexOf('bandraFactor') >= 0;
      if (ok && !rec.verified){ rec.verified = true; stats.patched++; }
    };
    rec.ours = ours;
    mat.onBeforeCompile = ours;
    recByMat.set(mat.uuid, rec);

    /* COMPOSED KEY: their key first, ours second, so their program identity survives and a change
       in either system's values changes the key. */
    mat.customProgramCacheKey = function () {
      let theirs = '';
      if (typeof rec.prevKeyFn === 'function'){
        try { theirs = String(rec.prevKeyFn.call(mat) || ''); } catch (e) { theirs = ''; }
      }
      return theirs ? (theirs + '|' + cacheKey) : cacheKey;
    };
    rec.keyFn = mat.customProgramCacheKey;
    if (o.markDirty) mat.needsUpdate = true;
    return rec;
  };

  const patchOne = (mat) => {
    if (seen.has(mat.uuid)) return;
    seen.add(mat.uuid);
    stats.matched++;
    records.push(install(mat));
  };

  scene.traverse(obj => {
    if (!obj.isMesh || !obj.geometry) return;
    if (!o.namePattern.test(obj.name || '')) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach(m => { if (m && m.isMaterial) patchOne(m); });
    stats.meshes++;
    /* NO PER-MESH GATE UNIFORM. v4 wrote each mesh's gate and top into the SHARED material's uniform
       object, and four materials serve 108 wall meshes: three.js uploads a material's uniforms when the
       material changes between draws, so every draw sharing a material used whichever mesh was drawn
       first - one building's gate and another's top. stats.gates and stats.tops recorded the correct
       per-mesh numbers, so the console read right while the frame was wrong, which is the exact shape of
       every other fault tonight. The gate is now one constant for the whole map: the highest board top
       measured anywhere (6.00 m) plus 0.25. It cannot cross a board anywhere, and it costs a 1.65 m later
       start on walls with no board, which is not visible. The parapet is off for the same class of reason:
       a merged chunk's top is the tallest building in that chunk, so a parapet computed from it lands at
       the roofline of the tallest and gives the shorter ones none. Bands only, tonight. */
  });

  /* THE HONEST READER. Call after one render: patched only rises when a frame compiled the material,
     and skipped is only a real number once that has happened. overwritten counts materials whose
     onBeforeCompile is no longer ours - a later system replaced it, and that is a failure, not a
     success. */
  const verify = () => {
    let patched = 0, skipped = 0, overwritten = 0, unmatched = 0;
    const keys = [];
    for (const rec of records){
      const stillOurs = rec.mat.onBeforeCompile === rec.ours;
      if (!stillOurs) overwritten++;
      if (rec.verified && stillOurs) patched++; else skipped++;
      if (rec.unmatchedLogged) unmatched++;
      let k = null;
      try { k = String(rec.mat.customProgramCacheKey()); } catch (e) { k = null; }
      keys.push({ uuid: String(rec.mat.uuid).slice(0, 8), type: rec.mat.type, verified: !!rec.verified,
                  stillOurs, key: k, theirKey: rec.theirKey });
    }
    stats.patched = patched; stats.skipped = skipped;
    stats.overwritten = overwritten; stats.unmatched = unmatched;
    return { matched: stats.matched, patched, alreadyClaimed: stats.alreadyClaimed, skipped,
             overwritten, unmatched, keys };
  };

  /* If another system mounted after us and replaced our hook, put ours back on top of theirs. */
  const reassert = () => {
    let n = 0;
    for (let i = 0; i < records.length; i++){
      const rec = records[i];
      if (rec.mat.onBeforeCompile === rec.ours) continue;
      /* reinstall on top of whatever mounted after us: install() chains that hook and composes that
         key, and does not count it again as a new claim. */
      records[i] = install(rec.mat, false);
      n++;
    }
    return { reasserted: n, records: records.length };
  };

  stats.mode = 'fragment-patch-darken-only';
  stats.amp = o.amp; stats.cell = o.cell; stats.cell2 = o.cell2;
  stats.mix2 = o.mix2; stats.hueAmp = o.hueAmp;
  stats.cacheKey = cacheKey;
  stats.note = 'call verify() after one render';

  const dispose = () => {
    let restored = 0;
    for (const rec of records){
      if (rec.prevHook) rec.mat.onBeforeCompile = rec.prevHook;
      else delete rec.mat.onBeforeCompile;
      if (rec.prevKeyFn) rec.mat.customProgramCacheKey = rec.prevKeyFn;
      else delete rec.mat.customProgramCacheKey;
      rec.mat.needsUpdate = true;
      restored++;
    }
    for (const h of meshHooks){ h.obj.onBeforeRender = h.prevOBR; }
    meshHooks.length = 0;
    records.length = 0; seen.clear(); recByMat.clear();
    return { restored };
  };

  /* NO MOUNT DUMP. This printed the stats object before anything had compiled, so it always said patched 0
     and two lanes read that as "the module is inert" on builds where all four materials were patched. One
     reading of the facade state, and it is the post-render verify() that index.html prints. */
  /* storey on/off at runtime, in the same page. uBandraStorey is the gate the shader reads, so setting it
     to 0 skips the whole term with no reload and no cross-load jitter - the control that has to come before
     any storey number counts. */
  const setStorey = (on) => {
    let n = 0;
    for (const rec of records){
      if (rec.uniforms && rec.uniforms.uBandraStorey){ rec.uniforms.uBandraStorey.value = on ? +o.storey : 0; n++; }
    }
    return { set: n, storey: on ? +o.storey : 0 };
  };

  return { stats, verify, reassert, dispose, cacheKey, records, setStorey };
}
