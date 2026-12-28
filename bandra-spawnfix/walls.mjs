// walls.mjs - the walls stop being one tone.
//
// A fragment-level patch on the world's four facade materials. No new mesh, no new
// material, no new draw call: the facade system is four materials shared by every
// building chunk on the street, so patching the materials patches every wall at once.
//
// Why not a texture: those four atlases are shared by the whole 2 km, so a stain painted
// into the atlas is the same stain on every building, tiled at the bay grid - and the
// ground-floor atlas is the shop atlas, the same canvas that carries the painted shop
// names. Per-building detail therefore has to be a function of where the fragment is in
// the world, not of where it sits in the atlas.
//
// What is observation and what is invention, said plainly: the four features are
// observed Bandra behaviour - staining under ledges and pipes, paint that changes between
// floors, grime rising off the pavement, patched plaster. The specific stains are
// invented. No wall here is claimed to be the actual wall.

const FRAG_PARS = `
varying vec3 vWGrime;
varying vec3 vNGrime;
uniform float uUndo;
uniform float uShop;
uniform float uOn;
uniform float uLime;
uniform float uBare;

// The five paint families, as a function of the building hash. It is a function and not a
// chain of mixes at the call site because a crossfade has to blend two COLOURS: blending the
// hash instead and then mapping the blended value through the thresholds walks the blend
// through every family in between, which put three paints inside 0.3 m bands every 11 m on
// the build this replaces. Colours in, colour out, and a fade from A to B stays between A
// and B.
vec3 wallPalette(float h){
  float bw = 0.035;                                   // half-width of a hand-over
  vec3 p = vec3(0.729, 0.649, 0.525);                 // w58  target h58  s0.150 v0.780
  p = mix(p, vec3(0.719, 0.711, 0.523), smoothstep(0.36 - bw, 0.36 + bw, h));  // w68
  p = mix(p, vec3(0.656, 0.719, 0.523), smoothstep(0.64 - bw, 0.64 + bw, h));  // w76
  p = mix(p, vec3(0.587, 0.719, 0.523), smoothstep(0.88 - bw, 0.88 + bw, h));  // w84
  p = mix(vec3(0.628, 0.603, 0.728), p, smoothstep(0.13 - bw, 0.13 + bw, h));  // cool 270
  return p;
}

float wg_h11(float n){ return fract(sin(n * 127.1) * 43758.5453123); }
float wg_h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float wg_noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = wg_h21(i), b = wg_h21(i + vec2(1.0, 0.0));
  float c = wg_h21(i + vec2(0.0, 1.0)), d = wg_h21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

const FRAG_MAIN = `
  if (uOn > 0.5){
    float y = vWGrime.y;
    // the world baked a three-step ground darkening into the wall's vertex colour
    // (0.78 below 0.5 m, 0.86 to 1 m, 0.94 to 2 m). Undo it here, with the same step
    // function, and replace it with a continuous rise - so the wall reads as one thing
    // and not as three bands under a gradient. Calibrated at mount: uUndo is 1 only if
    // the walls actually carry the bake.
    // The undo that used to live here divided the wall by 0.78/0.86/0.94 to cancel a bake
    // the module assumed was darkening the bottom two metres. Measured on this build it is
    // not there to cancel: the atlas vertex colours average 0.4402 below 0.5 m against
    // 0.2888 between 3 and 6 m, so the ground band is 1.52 times BRIGHTER, and the mount's
    // own staircase probe reports 0.949, well above the 0.92 the undo fired below. It has
    // never run on a shipped build, and if it did it would darken a band that is already
    // the lightest part of the wall. Removed rather than left armed on a false premise.
    // stats.staircase is still reported by the mount, so the evidence stays visible.
    // The face's own frame. n is the wall's horizontal normal, so dot(P, n) is constant
    // along the face - that is the PLANE - and the perpendicular dot product runs along it.
    // The version this replaces chose x or z by comparing the normal's components, which is
    // constant along an axis-aligned face: it gave the grime no columns at all on a wall
    // facing the street, and it gave the paint a plane coordinate that wandered on the 45
    // degree faces this world is mostly made of.
    vec2 nH = normalize(vec2(vNGrime.x, vNGrime.z));
    float planeC = dot(vWGrime.xz, nH);
    float horiz  = dot(vWGrime.xz, vec2(-nH.y, nH.x));
    // ONE building identity, shared by the grime and the paint so they agree about where a
    // building starts: the plane to 0.4 m, crossed with the 11 m cell along the face, with
    // the last 0.9 m of each cell crossfaded. Blending the HASH is right here and only here,
    // because every consumer of bh below feeds noise or a smooth term and never a threshold.
    float planeKey = floor(planeC * 2.5 + 0.5);
    float u  = horiz / 11.0;
    float i0 = floor(u);
    float fr = smoothstep(0.91, 0.99, fract(u));
    float h0 = wg_h21(vec2(planeKey * 0.37, i0));
    float h1 = wg_h21(vec2(planeKey * 0.37, i0 + 1.0));
    float bh = mix(h0, h1, fr);
    float FL = 3.05;                               // the world's storey height

    // 1. staining under every ledge, sill, tank and pipe: columns of dirty water
    //    running down from just under each floor line and fading as they fall.
    //    Two octaves, so the columns are not a comb.
    float n1 = wg_noise(vec2(horiz * 1.7, bh * 40.0));
    float n2 = wg_noise(vec2(horiz * 5.1 + 11.0, bh * 40.0));
    float colPick = smoothstep(0.40, 0.95, n1 * 0.75 + n2 * 0.25);
    float below = 1.0 - fract(y / FL);             // 0 at the ledge, 1 a storey below
    float fromLedge = smoothstep(0.0, 0.10, below) * exp(-below * 1.9);
    float streak = colPick * fromLedge;
    // the same water leaves a pale bloom at the edges of the streak: on a dark wall at
    // dusk, grime that only darkens is invisible, so the bloom is what actually reads
    float bloom = smoothstep(0.25, 0.80, n2 * 0.6 + n1 * 0.4) * fromLedge;

    // 2. paint that changes between floors - a decision per building and per storey,
    //    not a pattern: some buildings are two tones, some are one
    float fi = floor(y / FL);
    // The per-storey tone that used to run here multiplied the OLD colour by up to 15 per
    // cent, which after the paint mix is 18 per cent of 15 - about 2.7 per cent, and the
    // comment below claimed the old tone was gone when it was only diluted. It is gone now:
    // the per-storey variation lives in the paint itself, where it is a decision and not a
    // residue.
    float tone = 1.0;

    // 3. grime rising off the pavement
    float rise = smoothstep(2.4, 0.0, y) * 0.64;

    // 4. patches: a rectangle of newer plaster, a touch-up that does not match.
    //    Placed inside a jittered cell and inset from its edges, because a patch that
    //    fills a whole cell reads as a sticker, and patches on a lattice read as tiles.
    vec2 pcell = floor(vec2(horiz * 0.62, y * 1.05));
    float ph = wg_h21(pcell + bh * 57.0);
    vec2 jit = vec2(wg_h21(pcell + 3.1), wg_h21(pcell + 7.7)) * 0.5;
    vec2 pf = fract(vec2(horiz * 0.62, y * 1.05)) - jit;
    float inX = step(0.0, pf.x) * step(pf.x, 0.34);
    float inY = step(0.0, pf.y) * step(pf.y, 0.26);
    float patchSel = step(0.90, ph) * inX * inY * (1.0 - step(9.0, y));
    float patchLight = patchSel * 0.075;

    // 5. lime bloom. The water in a streak column has been running for years; where it
    //    stops, at the base, it evaporates and leaves its minerals behind as a pale
    //    deposit. This is the term that makes a wall read as rained on rather than
    //    painted grey, because it is the one thing on the wall that is lighter than the
    //    paint instead of darker. It is driven by colPick - the same column mask the
    //    streaks use - so the bloom sits under the runs by construction and not by luck.
    //    The lowest 30 cm is the splash zone and stays dirty, so the bloom starts above
    //    it; the top edge is ragged from two octaves so it is not a painted band.
    float colRun = colPick * colPick;               // tighter than the streak: a deposit is centred on the run
    // NOT a hash on floor(horiz * 1.7): that quantises the choice to 0.6 m columns, so the
    // bloom switched on and off in vertical stripes - a hard step every 0.6 m, which was
    // invisible on a dark wall and is not on a pale one. Value noise over the same scale
    // gives the same "not every run blooms" without a step anywhere.
    float colOn = 0.30 + 0.70 * wg_noise(vec2(horiz * 1.7, bh * 13.0));   // not every run blooms
    float rag = (wg_noise(vec2(horiz * 2.6, bh * 7.0)) - 0.5) * 0.46
              + (wg_noise(vec2(horiz * 7.9, bh * 3.0)) - 0.5) * 0.17;
    float yb = y + rag;
    float limeBand = smoothstep(1.80, 0.60, yb) * smoothstep(0.02, 0.26, yb);
    float lime = colRun * colOn * limeBand;

    // 6. plaster grain, so the surface is not a smooth gradient at 2 m
    float grain = (wg_noise(vec2(horiz * 3.2, y * 3.2) + bh * 31.0) - 0.5) * 0.22;

    // 7. bare walls. A wall with no atlas carries no detail at all - no joints, no
    //    repairs, nothing - so the surface itself has to supply it. Three things that
    //    exist on a plastered wall whatever is painted on it: the line where each lift
    //    of plaster ended, the rectangles of repair that do not match, and the pale
    //    where the water dried. Without them a bare wall is a slab, and a slab reads as
    //    unbuilt geometry rather than as a building. Windows are not in this module.
    //
    //    These are multiplicative, not additive, and that is the whole point: these
    //    walls stand in shade, where anything added to the colour is multiplied by an
    //    irradiance near zero and disappears. A change in tone survives shade, because
    //    it is a proportion of whatever light the wall does get.
    float bareK = step(0.5, uBare);
    float liftH = abs(fract(y / 1.15 + bh * 3.0) - 0.5);
    float liftV = abs(fract(horiz / 2.6 + bh * 5.0) - 0.5);
    float jointH = smoothstep(0.470, 0.5, liftH);
    float jointV = smoothstep(0.478, 0.5, liftV);
    float liftTone = 1.0 + (wg_h21(vec2(floor(y / 1.15 + bh * 3.0), bh * 71.0)) - 0.5) * 0.20 * bareK;
    float patchB = step(0.72, ph) * inX * inY * (1.0 - step(9.0, y));
    float patchTone = 1.0 - patchB * (0.50 + 0.50 * wg_h21(pcell + 9.3)) * 0.20 * bareK;
    float jointTone = 1.0 - (jointH * 0.34 + jointV * 0.20) * bareK;
    tone *= liftTone * patchTone * jointTone;
    // a bare wall in shade goes darker and darker with more grime and reads as a hole,
    // so the rise is pulled back
    float riseK = mix(1.0, 0.55, bareK);

    // the shopfront band carries the painted shop names, so it gets less: no patches,
    // and the rise and streaks at roughly half strength, so no name is eaten
    float shopFade = mix(1.0, 0.45, uShop);
    float dk = clamp(streak * 0.77 * shopFade + rise * riseK * shopFade + max(0.0, -grain) * shopFade, 0.0, 0.72);
    float lt = (patchLight * (1.0 - uShop) + bloom * 0.075 + max(0.0, grain) * 0.40) * mix(1.0, 0.45, uShop)
             + bareK * patchB * 0.055;
    // lime is pale and slightly green-yellow, never neutral white; kept under the shop
    // band's names so a deposit does not eat the contrast of painted lettering
    // a deposit is a coat, not a light: it is mixed toward a pale mineral colour rather
    // than added, because anything added to the colour is multiplied by the wall's own
    // irradiance and disappears in shade - which is exactly where most walls stand
    float limeAmt = lime * 0.46 * uLime * mix(1.0, 0.50, uShop) * (1.0 + bareK * 0.5);
    vec3 limeCol = vec3(0.80, 0.82, 0.75);

    // grime is not neutral: it takes blue out first and leaves the red
    vec3 grimeTint = mix(vec3(1.0), vec3(1.0, 0.955, 0.900), dk);
    diffuseColor.rgb = diffuseColor.rgb * tone * (1.0 - dk) * grimeTint + vec3(lt);
    diffuseColor.rgb = mix(diffuseColor.rgb, limeCol, clamp(limeAmt, 0.0, 0.45));

    // ---- colour pass: pale paint, one tone per building ----
    // Measured against the reference frame: its walls are pale (a cream, a pale cyan, a
    // warm ground tone) and a flat patch on one of them varies by five luminance levels.
    // Ours varied by twenty-one around a much darker mean, because five or six different
    // values sat side by side in a single wall line. The fix is not more light: it is one
    // paint per building, and the grime above kept as a fraction rather than as the colour.
    // Four warm families and one cool, all pale, all close in value, defined once above as
    // wallPalette() so the crossfade can blend two of them. Nothing here touches the atlas:
    // the shop names still sit in their own cells. These are LINEAR
    // albedo, and they were arrived at in three measured steps, not one solve:
    //   1. solved backwards from a target rendered patch (val 0.76-0.82, sat 0.14-0.17)
    //      against this rig's transfer;
    //   2. then rotated 20 degrees COOLER in hue and 20 per cent less saturated, because
    //      the first solve arrived on the green side of the warm family - the key is warm
    //      in linear light (0xfff0d8 is 1 : 0.87 : 0.69), so the paint has to cancel that
    //      toward blue, not toward green;
    //   3. then measured again on the built frame and kept because the patches landed.
    // The comment on each line is the hue/sat/val of the TARGET it was solved from, not of
    // the albedo below it. Do not read them as a description of the vector.
    // Measured on the frame (paper rig, wall pixels by on/off subtraction, three patches):
    // val 0.769 / 0.777 / 0.726, sat 0.158 / 0.194 / 0.227, hue 53.1 / 50.4 / 50.7.
    // the one cool family. A warm light pulls a blue albedo toward neutral, so this has to
    // be genuinely blue in the albedo to arrive as a cool grey on the wall.

    // WHICH WALL THIS IS, keyed on the plane and not on a lattice.
    // A cell taken from floor(vWGrime.xz / 11.0) changes at an 11 m grid line, and a party
    // wall longer than that changes paint down its own face - a defect that was invisible
    // at val 0.37 and reads at 0.78. So the cell is keyed on the plane the face lies in
    // (the axis it faces, and its coordinate on that axis to 0.4 m) and the along-face
    // term is crossfaded over the last metre of the cell, so two neighbours meet in a
    // 1 m gradient instead of a step. Both ends of one wall now agree.
    // Both ends of the fade are evaluated as COLOURS and then blended, so the hand-over
    // travels from one paint to the next and never through the families in between.
    vec3 paint = mix(wallPalette(h0), wallPalette(h1), fr);
    // A touch of value drift per storey, so a tall face is not one flat sheet - four per
    // cent, enough to see, not enough to read as a second colour. Keyed on h0, one end of
    // the cell, and not on a blended value: the drift used to jump 8 per cent across the
    // crossfade because its seed was moving with the blend.
    paint *= 1.0 + (wg_h21(vec2(fi, h0 * 91.0)) - 0.5) * 0.08;

    // a painted shop name is dark on a light board, so the band under the fascia keeps
    // most of the value it had: a pale board on a pale wall is an unreadable board
    float keepOld = mix(0.18, 0.68, uShop);
    // The atlas's detail arrives at 18 per cent, because that is all the value budget allows
    // - so a wall whose atlas carries joints, repairs and staining renders as a flat sheet
    // with the detail 82 per cent erased. The detail is re-applied here as a PROPORTION of
    // the old colour against a fixed reference: that keeps the variation and leaves the mean
    // where the paint put it, which is the difference between texture and darkening.
    float lumaOld = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    // 0.20 is the MEASURED mean of the old colour on this build (probe: paint forced white
    // at 18 per cent, patches inverted to 0.157, 0.211, 0.171 - luma 0.20). A reference that
    // is too high darkens every wall by exactly the ratio, which is what the first attempt
    // did at 0.32: the slab went from sd 1.7 to 9.8 and the patch from val 0.776 to 0.678.
    float atlasK = clamp(lumaOld / 0.20, 0.72, 1.30);
    vec3 painted = mix(paint, diffuseColor.rgb, keepOld) * mix(1.0, atlasK, 0.78 * (1.0 - uShop));
    // The grime above was computed against a wall whose own colour was the grime. On a
    // pale wall it has to be a proportion of the paint instead, or the pale wall goes
    // straight back to val 0.40 where the streaks are. A third strength, applied after
    // the paint, keeps the streaks visible without taking the value out of the band.
    // The shop band is deliberately left out of this overlay and keeps keepOld at 0.68, so
    // the painted shop names stay readable. The cost, measured: that band lands at sat 0.227
    // against a 0.19 ceiling, because the old colour it keeps is the green-tinted grime. A
    // name you cannot read is the worse defect, so the band stays over on saturation.
    float dk2 = dk * 0.18 * (1.0 - uShop);
    painted *= (1.0 - dk2) * mix(vec3(1.0), vec3(1.0, 0.965, 0.925), dk2);
    painted += lt * 0.40 * (1.0 - uShop);
    diffuseColor.rgb = painted;
  }
`;

const VERT_PARS = `
varying vec3 vWGrime;
varying vec3 vNGrime;
`;

export function mountWallGrime({ THREE, scene, world, seed = 0 }){
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const stats = { materials: 0, meshes: 0, vertices: 0, shopMaterials: 0, bareMaterials: 0, staircase: null, undo: 0 };

  // Which materials are walls. There are two classes in this build and both are walls:
  //
  //   A. the painted facades - a baked 1024x1024 atlas canvas plus vertex colour;
  //   B. bare facades - vertex colour only, no map at all and no UVs. These are the
  //      slabs that read as unbuilt geometry: a flat wash with no joints and no
  //      staining, because a texture-keyed patch never saw them. A map-based or
  //      atlas-keyed test cannot find a surface that has no texture, the same way the
  //      pavement could not be found by looking for a textured ground.
  //
  // Class B is recognised by its geometry, not its name: a mesh that is tall and whose
  // faces are mostly vertical is a wall, whatever it is painted with. Props merged into
  // the same mesh are the price of patching by material, and a prop with a little grime
  // on it is a smaller fault than a building that looks unbuilt.
  const wallLike = (o) => {
    const pos = o.geometry && o.geometry.attributes.position, nrm = o.geometry && o.geometry.attributes.normal;
    if (!pos || !nrm || pos.count < 24) return false;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    if (!bb || (bb.max.y - bb.min.y) < 2.5) return false;
    let vert = 0, tot = 0;
    const step = Math.max(1, Math.floor(pos.count / 400));
    for (let i = 0; i < pos.count; i += step){ tot++; if (Math.abs(nrm.getY(i)) < 0.4) vert++; }
    return tot > 20 && vert / tot > 0.55;
  };

  const groups = new Map();   // material.uuid -> { mat, meshes, verts, ySum, yN, bare }
  scene.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const m = o.material, img = m.map && m.map.image;
    const atlas = !!img && img.width === 1024 && img.height === 1024;
    const bare = !img && !!m.vertexColors && wallLike(o);
    if (!atlas && !bare) return;
    if (atlas && !m.vertexColors) return;
    let g = groups.get(m.uuid);
    if (!g){ g = { mat: m, meshes: 0, verts: 0, ySum: 0, yN: 0, low: 0, lowN: 0, atlas, bare }; groups.set(m.uuid, g); }
    g.meshes++;
    const pos = o.geometry.attributes.position;
    g.verts += pos.count;
    for (let i = 0; i < pos.count; i += 7){         // sample, not every vertex
      const y = pos.getY(i);
      g.ySum += y; g.yN++;
      if (y < 0.5){ g.low++; g.lowN++; }
    }
  });
  if (!groups.size) return { stats, meshes: [] };

  // Which of them is the ground-floor shop atlas: the material whose geometry sits low.
  const list = [...groups.values()];
  for (const g of list) g.meanY = g.yN ? g.ySum / g.yN : 0;
  const atlasList = list.filter(g => g.atlas);
  const lowest = atlasList.length ? atlasList.reduce((a, b) => (a.meanY <= b.meanY ? a : b)) : null;
  const shopIsLow = atlasList.length > 1 && lowest.meanY < 3.6;

  // Does the wall actually carry the baked staircase? Compare mean colour of vertices
  // below 0.5 m with those above 2.5 m on the same geometry. 0.78 means yes.
  {
    let loSum = 0, loN = 0, hiSum = 0, hiN = 0;
    scene.traverse(o => {
      if (!o.isMesh || !o.material || !o.material.vertexColors) return;
      const img = o.material.map && o.material.map.image;
      if (!img || img.width !== 1024 || img.height !== 1024) return;
      const pos = o.geometry.attributes.position, col = o.geometry.attributes.color;
      if (!col) return;
      for (let i = 0; i < pos.count; i += 5){
        const y = pos.getY(i);
        const lum = col.getX(i) * 0.6 + col.getY(i) * 0.3 + col.getZ(i) * 0.1;
        if (y < 0.5){ loSum += lum; loN++; } else if (y > 2.5 && y < 6){ hiSum += lum; hiN++; }
      }
    });
    if (loN > 50 && hiN > 50){
      const ratio = (loSum / loN) / (hiSum / hiN);
      stats.staircase = Math.round(ratio * 1000) / 1000;
      stats.undo = ratio < 0.92 ? 1 : 0;
    }
  }

  const uniforms = [];
  const limeU = [];
  for (const g of list){
    const m = g.mat;
    if (m.map && THREE && THREE.RepeatWrapping !== undefined && m.map.wrapT !== THREE.RepeatWrapping){
      m.map.wrapT = THREE.RepeatWrapping;
      m.map.needsUpdate = true;
      stats.wrapTFixed = (stats.wrapTFixed || 0) + 1;
    }
    if (m.userData && m.userData.__wallGrime) continue;
    const isShop = shopIsLow && lowest !== null && g === lowest;
    m.userData = m.userData || {};
    m.userData.__wallGrime = true;
    /* THE TOP OF THE ATLAS WAS BEING SMEARED UP EVERY BUILDING. All four wall materials shipped
       wrapT = ClampToEdge and the authored v runs to 3.4, so every fragment above v = 1 sampled the
       last texel row of the atlas - one colour, which is the flat band that covered the upper
       storey of every building in the game. The authored range only makes sense if the texture was
       meant to repeat. wrapS, repeat and offset are left exactly as they were: facade2's repeat of
       (-1, 1) and offset of (1, 0) are load-bearing for the shop band and are a separate matter. */
    const uUndo = { value: stats.undo };
    const uShop = { value: isShop ? 1 : 0 };
    const uOn = { value: 1 };
    const uLime = { value: 1 };
    const uBare = { value: g.bare ? 1 : 0 };
    limeU.push(uLime);
    uniforms.push(uOn);
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uUndo = uUndo;
      shader.uniforms.uShop = uShop;
      shader.uniforms.uOn = uOn;
      shader.uniforms.uLime = uLime;
      shader.uniforms.uBare = uBare;
      shader.vertexShader = VERT_PARS + shader.vertexShader
        .replace('#include <begin_vertex>',
          '#include <begin_vertex>\n  vWGrime = (modelMatrix * vec4(transformed, 1.0)).xyz;')
        .replace('#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\n  vNGrime = normalize(mat3(modelMatrix) * objectNormal);');
      shader.fragmentShader = FRAG_PARS + shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_MAIN);
    };
    m.customProgramCacheKey = () => 'wallgrime' + (isShop ? 'S' : (g.bare ? 'B' : 'F'));
    m.needsUpdate = true;
    stats.materials++;
    if (isShop) stats.shopMaterials++;
    if (g.bare) stats.bareMaterials++;
    stats.meshes += g.meshes;
    stats.vertices += g.verts;
  }
  /* FACADE2 IS NOT IN THE GROUP LOOP ABOVE, and it is the one that matters most: 31 wall meshes
     carry it, it is the shop-band material with its own repeat of (-1, 1) and offset of (1, 0), and
     it was still clamping after the first attempt - measured on the served build as wrapTFixed 3
     with facade2's map at 1001 while the other three sat at 1000. This pass touches wrapT only:
     repeat, offset and wrapS are left exactly as they are, because that mirror is load-bearing for
     the shop band and is a separate matter from the smeared top of the atlas. */
  scene.traverse((o) => {
    if (!o.isMesh || !/^facade\d+@/.test(o.name || '')) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms){
      if (m && m.map && THREE && THREE.RepeatWrapping !== undefined && m.map.wrapT !== THREE.RepeatWrapping){
        m.map.wrapT = THREE.RepeatWrapping;
        m.map.needsUpdate = true;
        stats.wrapTFixed = (stats.wrapTFixed || 0) + 1;
      }
    }
  });
  stats.mountMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
  stats.meanY = list.map(g => Math.round(g.meanY * 10) / 10);
  // a live switch, so before and after can be shot from one page at one pose
  const api = {
    stats,
    enable(){ for (const u of uniforms) u.value = 1; },
    disable(){ for (const u of uniforms) u.value = 0; },
    // isolate the lime term, so a frame can be diffed for the bloom alone
    limeOn(){ for (const u of limeU) u.value = 1; },
    limeOff(){ for (const u of limeU) u.value = 0; },
  };
  return api;
}

export default mountWallGrime;
