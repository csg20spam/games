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
 * LOAD ORDER: mount AFTER walls.mjs and props.mjs have run (they run during the world build, before
 * the first frame). Mounted before them, they replace the hook and the key and only the materials
 * they do not touch stay patched. If the order cannot be guaranteed, call patch.reassert() after
 * they run: it re-chains whatever is installed now without duplicating ours.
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
  namePattern: /^(?:facade\d+@|mesh@)/,
  markDirty: true
};

const VERT_PARS = 'varying vec3 vBandraWorldPos;';
const VERT_MAIN = [
  '  vec4 bandraWP = vec4( transformed, 1.0 );',
  '  #ifdef USE_INSTANCING',
  '    bandraWP = instanceMatrix * bandraWP;',
  '  #endif',
  '  vBandraWorldPos = ( modelMatrix * bandraWP ).xyz;'
].join('\n');
const VERT_ANCHORS = ['#include <project_vertex>'];

const FRAG_PARS = [
  '  varying vec3 vBandraWorldPos;',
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

export function mountFacadePatchShader({ scene, options = {} }){
  const o = Object.assign({}, DEFAULTS, options);

  const num = v => Number(v).toFixed(3);
  const parts = {
    amp: num(o.amp), cell: num(o.cell), cell2: num(o.cell2),
    mix2: num(o.mix2), hue: num(o.hueAmp)
  };
  const cacheKey = 'bandraPatch|' + parts.amp + '|' + parts.cell + '|' + parts.cell2 +
                   '|' + parts.mix2 + '|' + parts.hue;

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
    '  }'
  ].join('\n');

  const records = [];
  const seen = new Set();
  const stats = {
    meshes: 0, matched: 0, patched: 0, skipped: 0,
    alreadyClaimed: 0, alreadyClaimedHook: 0, alreadyClaimedKey: 0,
    overwritten: 0, unmatched: 0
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
      if (typeof rec.prevHook === 'function') rec.prevHook.call(this, shader);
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
      const ok = shader.vertexShader.indexOf('vBandraWorldPos') >= 0 &&
                 shader.fragmentShader.indexOf('bandraHash') >= 0 &&
                 shader.fragmentShader.indexOf('bandraFactor') >= 0;
      if (ok && !rec.verified){ rec.verified = true; stats.patched++; }
    };
    rec.ours = ours;
    mat.onBeforeCompile = ours;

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
    records.length = 0; seen.clear();
    return { restored };
  };

  if (typeof console !== 'undefined') console.log('[facade-patch-shader] ' + JSON.stringify(stats));
  return { stats, verify, reassert, dispose, cacheKey, records };
}
