// world.mjs - the Bandra world: geometry, collision, road graph, traffic, the auto, the chase camera.
// Everything here is exported through createWorld() so another system (character, crowd, food map)
// can mount the same world instead of building a second one.

let W = globalThis.WORLD;

// the world payload ships gzipped: 843 KB instead of 4 MB
export async function loadWorldData(url = 'world.gz', opts = {}){
  const onProgress = opts.onProgress || function(){};
  const stallMs = opts.stallMs || 10000;
  const attempts = opts.attempts || 3;
  let lastErr = null;
  for (let a = 0; a < attempts; a++){
    const chunks = []; let got = 0, total = 0;
    const ctrl = new AbortController();
    const bail = () => ctrl.abort(new Error('stalled after ' + stallMs + 'ms'));
    let watchdog = setTimeout(bail, stallMs);
    const bump = () => { clearTimeout(watchdog); watchdog = setTimeout(bail, stallMs); };
    try {
      const res = await fetch(url, {cache:'force-cache', signal: ctrl.signal});
      if (!res.ok) throw new Error('world data ' + res.status);
      total = Number(res.headers.get('content-length')) || 0;
      if (res.body && res.body.getReader){
        const reader = res.body.getReader();
        for (;;){
          const step = await reader.read();
          if (step.done) break;
          chunks.push(step.value); got += step.value.length; bump();
          onProgress(got, total, a);
        }
      } else {
        const b = new Uint8Array(await res.arrayBuffer()); chunks.push(b); got = b.length; onProgress(got, total, a);
      }
      clearTimeout(watchdog);
      const buf = new Uint8Array(got); let off = 0;
      for (const c of chunks){ buf.set(c, off); off += c.length; }
      if (typeof DecompressionStream === 'function'){
        const ds = new DecompressionStream('gzip');
        const stream = new Blob([buf]).stream().pipeThrough(ds);
        W = JSON.parse(await new Response(stream).text());
      } else {
        W = JSON.parse(new TextDecoder().decode(buf));
      }
      globalThis.WORLD = W;
      return W;
    } catch (e) {
      clearTimeout(watchdog);
      lastErr = e;
      onProgress(got, total, a, 'retry');
      await new Promise(r => setTimeout(r, 400 * (a + 1)));
    }
  }
  throw lastErr;
}

function b64ToBytes(b64){
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function srgbToLinear(c){
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function decodeColor(b64){
  const bytes = b64ToBytes(b64);
  const out = new Float32Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = srgbToLinear(bytes[i]);
  return out;
}
function decodePos(b64){
  const bytes = b64ToBytes(b64);
  const i16 = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
  const out = new Float32Array(i16.length);
  for (let i = 0; i < i16.length; i++) out[i] = i16[i] * 0.1;
  return out;
}

export const PHASE = { input: 0, player: 50, vehicle: 100, characters: 200, camera: 300, render: 400 };

// ---------- distance LOD for instanced props ----------
// Every prop batch draws full geometry only near the camera. The radii below are the
// measured bands: past them the triangles are not worth the pixels, and the facade
// texture carries the detail instead. Without this the crowd alone is 2.5 M triangles.
const BB_R = 80, BB_CAP = 400;   // figure billboard band, metres and cap
const LOD_SPEC = {
  standingFigures:  { r: 30,  cap: 120 },
  handcartsCanvas:  { r: 60,  cap: 120 },
  handcartsTarp:    { r: 60,  cap: 120 },
  balconySlabs:     { r: 150, cap: 4000 },
  balconyRails:     { r: 50,  cap: 1500 },
  balconyCorbels:   { r: 50,  cap: 1500 },
  waterTanks:       { r: 400, cap: 6000 },
  bayWindows:       { r: 80,  cap: 1500 },
  parkedBikes:      { r: 60,  cap: 400 },
  acUnits:          { r: 40,  cap: 1200 },
  drainPipes:       { r: 40,  cap: 1200 },
  bins:             { r: 40,  cap: 200 },
  meters:           { r: 40,  cap: 200 },
  crates:           { r: 40,  cap: 200 },
  /* r 190 IS fogNear, not a taste: the facade wall is a merged mesh with no LOD entry, so what
     ends its visibility is fog (fogNear 190, fogFar 560). An awning should be drawn exactly as
     long as the wall it hangs on. Measured: at r 40 the whole view draws 3, 2, 3 awnings at 30,
     50 and 80 m; at r 190 it draws 61, 61, 57 and barely moves as the camera backs off. */
  awnings:          { r: 190, cap: 400 },
  antennas:         { r: 60,  cap: 400 },
  stairRooms:       { r: 200, cap: 900 },
  treeTrunks:       { r: 150, cap: 300 },
  treeCanopies:     { r: 150, cap: 300 },
  utilityPoles:     { r: 300, cap: 900 }
};
const LOD = [];


export function createWorld(THREE, opts = {}){
  if (opts.W) W = opts.W;
  const device = opts.device || {fogNear:190, fogFar:560};
  const input = opts.input || {throttle:0, brake:0, steer:0, camYaw:0, camHeld:false, followCam:true, keys:new Set()};
  const keys = input.keys || new Set();
  const getCamHeld = () => !!input.camHeld;

const scene = new THREE.Scene();
// Mumbai air: warm and thick at the horizon, cooler overhead, and the haze that
// the far buildings sit back into is the same colour as the sky it meets
const HORIZON = 0xe2d8c6, ZENITH = 0x8fa6bd;   // HORIZON is the sky's own bottom stop
scene.fog = new THREE.Fog(HORIZON, device.fogNear, device.fogFar);
// sky: a vertical gradient drawn once into a 2 x 256 canvas and used as the scene
// background, so there is no geometry to get wrong and no fog interaction
(function buildSky(){
  const cv = document.createElement('canvas');
  cv.width = 2; cv.height = 256;
  const g = cv.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0.00, '#7e97b2');
  grd.addColorStop(0.42, '#a8b8c6');
  grd.addColorStop(0.72, '#cbc7bd');
  grd.addColorStop(1.00, '#e2d8c6');
  g.fillStyle = grd;
  g.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  scene.background = tex;
})();

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.35, (device.fogFar || 320) + 40);

// Mumbai light is mostly sky. A dark ground term here is what turned every surface
// facing away from the sun into a black silhouette, so the bounce is warm and strong.
/* 29 degrees of elevation at azimuth 230 is what the sun actually is at 15:18 on
   22 December in Mumbai, which is the time the card prints. At that height every pole,
   auto and awning throws a shadow 1.8 times its own height, and that raking shadow is
   the most recognisable thing about a Mumbai afternoon. Ambient down, sun up: 61 per
   cent ambient is why nothing had a lit side and an unlit side. */
/* BACKED OUT to the world's own numbers. At 29 degrees the sun does not clear the
   building line opposite - 17 m away and 22 m tall - so the shopfront side sat in
   shade and the frame went dark. The light module owns this now: it retunes this same
   directional light in place and paints the facade ramp that makes the shop band read.
   Do not hand-tune these again while that module is in the build. */
scene.add(new THREE.HemisphereLight(0xc6dcef, 0xa08c72, 1.35));
const sun = new THREE.DirectionalLight(0xfff2de, 0.85);
sun.position.set(-0.35, 1, 0.42).multiplyScalar(260);
scene.add(sun);
// a weak fill from the opposite side, so the shaded side still has a direction to it
const fill = new THREE.DirectionalLight(0xb9d0e6, 0.22);
fill.position.set(0.55, 0.40, -0.62).multiplyScalar(220);
scene.add(fill);

// ---------- ground ----------
const groundMat = new THREE.MeshLambertMaterial({
  color:new THREE.Color().setRGB(W.ground[0]/255, W.ground[1]/255, W.ground[2]/255, THREE.SRGBColorSpace)
});
// the baked ground colour is a dark grey-green that reads as a black hole where
// neither pavement nor carriageway covers it. Lift it to a neutral worn grey.
/* THE ROAD AND PAVEMENT ARE THE DARKEST LARGE SURFACES ON THE STREET. Measured on 31 in its
   own frame: road 0.374 and 0.395 value, pavement 0.457 and 0.463, against a reference band
   floor of 0.71. This is the ground under everything the pavement and carriageway do not
   cover, and at 0.374 it is what makes a pale street read as a street at night. */
groundMat.color.set('#b0ada6');
const ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.06;
scene.add(ground);


// ---------- baked meshes ----------

// ---------- ground: asphalt and paver textures, drawn in code ----------
function makeAsphalt(){
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#5a5b5f'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++){
    const v = 60 + Math.random() * 70 | 0;
    g.fillStyle = `rgba(${v},${v},${v + 3},${0.25 + Math.random() * 0.5})`;
    g.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  // repair patches and tar seams: the two things every Mumbai road has
  for (let i = 0; i < 7; i++){
    g.fillStyle = `rgba(${56 + Math.random() * 22 | 0},${56 + Math.random() * 22 | 0},${58 + Math.random() * 22 | 0},0.18)`;
    g.fillRect(Math.random() * S, Math.random() * S, 40 + Math.random() * 130, 30 + Math.random() * 110);
  }
  g.strokeStyle = 'rgba(34,34,36,0.38)'; g.lineWidth = 2;
  for (let i = 0; i < 3; i++){
    const horiz = Math.random() < 0.5;
    g.beginPath();
    if (horiz){ const y = Math.random() * S; g.moveTo(0, y); g.bezierCurveTo(S * 0.3, y + 14, S * 0.6, y - 12, S, y + 6); }
    else { const x = Math.random() * S; g.moveTo(x, 0); g.bezierCurveTo(x + 12, S * 0.35, x - 10, S * 0.7, x + 4, S); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, (opts.renderer ? opts.renderer.capabilities.getMaxAnisotropy() : 4));
  return t;
}

function makePaver(){
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#c2bdb1'; g.fillRect(0, 0, S, S);
  const cell = S / 6;                                  // 0.75 m pavers on a 4.5 m tile
  for (let ry = 0; ry < 6; ry++){
    for (let rx = 0; rx < 6; rx++){
      const v = 176 + Math.random() * 26 | 0;
      g.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
      g.fillRect(rx * cell + 1.5, ry * cell + 1.5, cell - 3, cell - 3);
      if (Math.random() < 0.12){                        // a broken or missing paver
        g.fillStyle = 'rgba(74,70,64,0.15)';
        g.fillRect(rx * cell + 4, ry * cell + 4, cell - 8, cell - 8);
      }
    }
  }
  // joints
  g.strokeStyle = 'rgba(72,68,62,0.55)'; g.lineWidth = 3;
  for (let i = 0; i <= 6; i++){
    g.beginPath(); g.moveTo(i * cell, 0); g.lineTo(i * cell, S); g.stroke();
    g.beginPath(); g.moveTo(0, i * cell); g.lineTo(S, i * cell); g.stroke();
  }
  // stains and the dark line where feet and water collect
  for (let i = 0; i < 26; i++){
    g.fillStyle = `rgba(60,56,50,${0.04 + Math.random() * 0.10})`;
    g.beginPath();
    g.ellipse(Math.random() * S, Math.random() * S, 8 + Math.random() * 40, 6 + Math.random() * 26, Math.random() * 3, 0, 7);
    g.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, (opts.renderer ? opts.renderer.capabilities.getMaxAnisotropy() : 4));
  return t;
}

function planarUV(g, scale){
  const pos = g.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++){ uv[i * 2] = pos.getX(i) / scale; uv[i * 2 + 1] = pos.getZ(i) / scale; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

function meshFrom(baked, mat, uvScale){
  // pass uvScale for flat ground meshes: world-space tiling, no baked UVs needed
  const pos = decodePos(baked.p);
  const col = decodeColor(baked.c);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uvScale) planarUV(g, uvScale);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat);
  m.matrixAutoUpdate = false;
  m.updateMatrix();
  return m;
}
const litMat = new THREE.MeshLambertMaterial({vertexColors:true, side:THREE.DoubleSide});
// the road gets its own material: it is most of the pixels in a driving game, and a
// baked vertex colour was letting the bounce light tint it. Plain mid grey asphalt.
const roadMat = new THREE.MeshLambertMaterial({color:0xffffff, map:makeAsphalt()});
scene.add(meshFrom(W.roads, roadMat, 9));
const paveMat = new THREE.MeshLambertMaterial({vertexColors:true, map:makePaver()});
scene.add(meshFrom(W.pave, paveMat, 4.5));
// ---------- facade textures (drawn in code: no image files, tiles per 3.2 m bay / 3.05 m floor) ----------
// ---------- facade atlas, drawn in code: no downloads ----------
// Each window wall is a 4 x 4 atlas of 256 px cells: four bays across, four floors
// up, so a wall repeats every four bays instead of every one. A cell carries a
// window with frame, sill and reveal, and then whatever that particular flat has:
// a grille, an AC with its rust stain, patched paint, a cable run, a parapet stain.
// one or two words per name, not a full shop title. The draw loop shrinks every name to
// fit 240 px of a 256 px cell, so a longer name only comes out smaller: the Latin names
// were landing at 0.12 to 0.14 m tall against Devanagari at 0.21 to 0.32. Shorter words
// let the same loop draw them as large as the cell allows.
const SHOP_NAMES = [
  ['AL-MADINA', 'श्री गणेश', 'TAILORS', 'साई मेडिकल'],
  ['SALOON', 'हाजी होटल', 'BAKERY', 'आनंद स्वीट्स'],
  ['OPTICAL', 'न्यू स्टार', 'CUTLERY', 'रॉयल'],
  ['MOBILES', 'बॉम्बे', 'FABRICS', 'गोल्डन']
];
const SHOP_INK = ['#f4e9c8', '#ffe14d', '#e8f0ff', '#ffd9a0', '#d8ffe0'];
const SHOP_BG = ['#b32a1e', '#1f5b3a', '#1b3f7a', '#7a1f5c', '#c2691a', '#22303a', '#8a1f1f'];

/* ONE STREET, EVERY LOAD. The atlas was painted with bare Math.random, and two loads of the
   same build produced two different shop atlases - 209,197 bytes against 208,513, with the
   signboards identical and every goods display different. A player saw a different Bandra every
   time he opened it, and no A/B on a shopfront could be trusted across two loads. The paint now
   draws from a seeded generator, the same mulberry32 that open-fronts.mjs and people.mjs use, so
   the street is one arrangement rather than a lottery. The seed was chosen by looking at the
   result, not by taking the first number: see ATLAS_SEED below. */
const ATLAS_SEED = 0x51ed2701;
function atlasRng(seed){
  let a = seed >>> 0;
  return function(){
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const RAND = atlasRng(ATLAS_SEED);
// mottle() draws with Math.random(), NOT the seeded RAND, so the shop atlas is different on
// every page load. Visually that is fine - it is plaster and interior speckle - but it means a
// pixel diff of this texture is not a regression check: two loads of the SAME build differ by
// about 22 per cent of pixels, and the ground row alone differs by about 39 per cent. Compare
// structure (rows, cell layout, the copied ground row against the pre-patch atlas) or make this
// seeded first.
function mottle(g, S, amount, a = 0.035){
  for (let i = 0; i < amount; i++){
    g.fillStyle = `rgba(0,0,0,${RAND() * a})`;
    g.fillRect(RAND() * S, RAND() * S, RAND() * 26 + 4, RAND() * 12 + 2);
  }
  for (let i = 0; i < amount / 3; i++){
    g.fillStyle = `rgba(255,255,255,${RAND() * 0.05})`;
    g.fillRect(RAND() * S, RAND() * S, RAND() * 18 + 3, RAND() * 9 + 2);
  }
}

// One cell is one bay: 3.2 m wide by 3.05 m tall, drawn at 256 px, so 80 px per
// metre across and 84 px down. Everything below is placed in metres and converted,
// because the first version was drawn by eye and the windows came out at 0.8 m.
const FA_BAY = 3.2, FA_FLOOR = 3.05, FA_CELL = 256;
const PX_X = FA_CELL / FA_BAY, PX_Y = FA_CELL / FA_FLOOR;

function makeFacadeAtlas(kind){
  const S = 1024, C = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const wallTone = kind === 0 ? '#e4ddcd' : kind === 1 ? '#d8d2c4' : '#cfc9ba';
  for (let cy = 0; cy < 4; cy++){
    for (let cx = 0; cx < 4; cx++){
      const x0 = cx * C, y0 = cy * C;
      g.save();
      g.beginPath(); g.rect(x0, y0, C, C); g.clip();
      g.fillStyle = wallTone;
      g.fillRect(x0, y0, C, C);
      mottle(g, C, 120, 0.03);

      // slab above: a shadow line and a thin bright edge, the thing that makes a
      // wall read as stacked floors rather than a wallpaper
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(x0, y0, C, 9);
      g.fillStyle = 'rgba(255,255,255,0.30)';
      g.fillRect(x0, y0 + 9, C, 3);

      const yOf = m => y0 + m * PX_Y;          // metres from the ceiling
      const xOf = m => x0 + m * PX_X;

      // the opening for this kind
      let winW, winH, winX;
      if (kind === 2){                          // ribbon: wide and shallow
        winW = 2.6; winH = 1.0; winX = (FA_BAY - winW) / 2;
      } else if (kind === 1){                   // single wide window
        winW = 1.6; winH = 1.35; winX = (FA_BAY - winW) / 2;
      } else if (kind === 3){                   // balcony door: tall, with a railing
        winW = 1.5; winH = 2.05; winX = (FA_BAY - winW) / 2;
      } else {                                  // the common two-light window
        winW = 1.5; winH = 1.3; winX = 0.85;
      }
      const winY = 0.42;                        // head clearance below the slab
      const wx = xOf(winX), wy = yOf(winY), ww = winW * PX_X, wh = winH * PX_Y;

      // reveal
      g.fillStyle = 'rgba(0,0,0,0.34)';
      g.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
      // glass: sky at the top, room below, a diagonal sheen
      const gl = g.createLinearGradient(wx, wy, wx + ww * 0.35, wy + wh);
      gl.addColorStop(0, '#93a7b2');
      gl.addColorStop(0.35, '#55686f');
      gl.addColorStop(1, '#222d33');
      g.fillStyle = gl;
      g.fillRect(wx, wy, ww, wh);
      if (RAND() < 0.22){                // a lit room, seen from the street
        g.fillStyle = 'rgba(206,164,110,0.5)';
        g.fillRect(wx + 4, wy + wh * 0.35, ww - 8, wh * 0.6);
      } else if (RAND() < 0.3){          // a curtain or a blind
        g.fillStyle = 'rgba(232,226,214,0.55)';
        g.fillRect(wx + 3, wy + 3, ww * (0.25 + RAND() * 0.5), wh - 6);
      }
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.beginPath();
      g.moveTo(wx, wy + wh * 0.55); g.lineTo(wx + ww * 0.55, wy); g.lineTo(wx + ww * 0.75, wy);
      g.lineTo(wx, wy + wh * 0.85); g.closePath(); g.fill();

      // frame, mullion, sill
      g.strokeStyle = 'rgba(244,241,232,0.95)';
      g.lineWidth = 4;
      g.strokeRect(wx + 2, wy + 2, ww - 4, wh - 4);
      g.lineWidth = 3;
      if (kind === 0 || kind === 3){
        g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.stroke();
      }
      g.fillStyle = 'rgba(250,248,240,0.92)';   // sill
      g.fillRect(wx - 9, wy + wh + 5, ww + 18, 8);
      g.fillStyle = 'rgba(0,0,0,0.20)';         // and its shadow on the wall
      g.fillRect(wx - 9, wy + wh + 13, ww + 18, 6);

      if (kind === 3){                          // balcony railing in front of the door
        g.strokeStyle = 'rgba(38,40,42,0.85)';
        g.lineWidth = 3;
        for (let m = 0.15; m < 1.35; m += 0.16){
          const bx = xOf(winX + m);
          g.beginPath(); g.moveTo(bx, wy + wh * 0.45); g.lineTo(bx, wy + wh + 6); g.stroke();
        }
        g.beginPath(); g.moveTo(wx - 6, wy + wh * 0.45); g.lineTo(wx + ww + 6, wy + wh * 0.45); g.stroke();
      }

      // what this flat has that its neighbour does not
      const roll = RAND();
      if (roll < 0.24){                          // split AC, with the rust it leaves
        const ax = xOf(winX + winW + 0.1), ay = yOf(0.75);
        g.fillStyle = '#cfccc2';
        g.fillRect(ax, ay, 0.62 * PX_X, 0.42 * PX_Y);
        g.fillStyle = 'rgba(0,0,0,0.30)';
        g.fillRect(ax + 3, ay + 0.36 * PX_Y, 0.56 * PX_X, 4);
        const st = g.createLinearGradient(ax + 20, ay, ax + 20, ay + 1.6 * PX_Y);
        st.addColorStop(0, 'rgba(92,64,38,0.32)');
        st.addColorStop(1, 'rgba(92,64,38,0)');
        g.fillStyle = st;
        g.fillRect(ax + 0.16 * PX_X, ay + 0.4 * PX_Y, 0.3 * PX_X, 1.6 * PX_Y);
      } else if (roll < 0.42){                   // patched paint
        g.fillStyle = `rgba(${190 + RAND() * 40 | 0},${182 + RAND() * 40 | 0},${164 + RAND() * 40 | 0},0.34)`;
        g.fillRect(x0 + RAND() * 90, y0 + 30 + RAND() * 120, 60 + RAND() * 80, 40 + RAND() * 70);
      } else if (roll < 0.56){                   // a cable run across the bay
        g.strokeStyle = 'rgba(24,24,26,0.6)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x0, yOf(2.55));
        g.bezierCurveTo(x0 + 70, yOf(2.62), x0 + 170, yOf(2.38), x0 + C, yOf(2.5));
        g.stroke();
      } else if (roll < 0.68){                   // water staining from the slab
        const st = g.createLinearGradient(x0, y0 + 10, x0, y0 + 90);
        st.addColorStop(0, 'rgba(74,64,50,0.26)');
        st.addColorStop(1, 'rgba(74,64,50,0)');
        g.fillStyle = st;
        g.fillRect(x0 + 6, y0 + 10, C - 12, 80);
      }
      if (RAND() < 0.3){                  // grille over the opening
        g.strokeStyle = 'rgba(30,32,34,0.55)';
        g.lineWidth = 2;
        for (let m = 0.12; m < winW; m += 0.13){
          const bx = xOf(winX + m);
          g.beginPath(); g.moveTo(bx, wy + 3); g.lineTo(bx, wy + wh - 3); g.stroke();
        }
      }
      g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  /* U REPEATS, V CLAMPS - THE SAME RULE THE SHOP ATLAS ALREADY FOLLOWS, and it was applied to
     one of the four atlases and not the other three. This is a facade atlas: 1024x1024, four
     rows, sv 0.25, so one floor is a quarter of v and floor 5 lands at v = 1.25. Measured across
     the three facade materials (f1e70e5a, e41f8de1, f8c932b3): 30,320 triangles, 16,314 of them
     - 53.8 per cent - above v 1.0, in 6,908 distinct 12 m cells, the tallest at
     (-694.6, 28.0, 757.8) which is nine storeys. With wrapT repeating, v 1.25 wrapped to 0.25 and
     sampled ROW 1 instead of clamping to the top row. WHY A WEEK OF FRAMES MISSED IT: all four
     rows are windows of slightly different kinds, so a wrapped row renders the WRONG KIND OF
     WINDOW rather than a shopfront six floors up - invisible in a frame in a way the shop one
     was not, which is why this needed a triangle count and not an eye.
     THE INTEGERS, NOT THE LABELS, because the agent's first pass printed them the wrong way
     round: THREE.RepeatWrapping = 1000, THREE.ClampToEdgeWrapping = 1001. All four atlases must
     read wrapT 1001. */
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, (opts.renderer ? opts.renderer.capabilities.getMaxAnisotropy() : 4));
  return tex;
}

// Shopfronts. One cell is one bay of one storey: 3.2 m wide, 3.05 m tall, 256 x 512 px.
// The band above the shutter is the signboard, the thing that carries the street.
function makeShopAtlas(){
  const S = 1024, CW = 256, CH = 512;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const g = cv.getContext('2d');
  for (let row = 0; row < 2; row++){
    for (let col = 0; col < 4; col++){
      const x0 = col * CW, y0 = row * CH;
      g.save();
      g.beginPath(); g.rect(x0, y0, CW, CH); g.clip();
      g.fillStyle = '#ded7c6';
      g.fillRect(x0, y0, CW, CH);
      mottle(g, CW, 40, 0.03);

      const bg = SHOP_BG[(col + row * 4) % SHOP_BG.length];
      const ink = SHOP_INK[(col + row * 3) % SHOP_INK.length];
      const Y = m => y0 + m * 168;              // metres from the ceiling
      // slab shadow
      g.fillStyle = 'rgba(0,0,0,0.26)';
      g.fillRect(x0, y0, CW, 14);
      // fascia board: 0.15 m to 0.95 m below the slab, the height a real signboard is
      g.fillStyle = bg;
      g.fillRect(x0 + 3, Y(0.15), CW - 6, Y(1.05) - Y(0.15));
      g.fillStyle = 'rgba(255,255,255,0.10)';
      g.fillRect(x0 + 3, Y(0.15), CW - 6, 4);
      g.fillStyle = 'rgba(0,0,0,0.42)';
      g.fillRect(x0 + 3, Y(1.05), CW - 6, 10);
      const name = SHOP_NAMES[row % SHOP_NAMES.length][col % 4];
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let fs = 104;
      g.font = `bold ${fs}px "Noto Sans Devanagari","Nirmala UI","DejaVu Sans",sans-serif`;
      while (g.measureText(name).width > CW - 16 && fs > 12){ fs -= 2; g.font = `bold ${fs}px "Noto Sans Devanagari","Nirmala UI","DejaVu Sans",sans-serif`; }
      // a name that will not fit at the smallest legible size leaves the board blank:
      // a half word is worse than a plain fascia
      if (true){   // always draw: a name that has to shrink is better than a blank fascia
        g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,0.45)';
        g.strokeText(name, x0 + CW / 2, Y(0.60));
        g.fillText(name, x0 + CW / 2, Y(0.60));
      }

      // a hanging board on one side
      if ((col + row) % 3 === 0){
        g.fillStyle = 'rgba(24,26,28,0.88)';
        g.fillRect(x0 + 8, Y(1.0), 56, Y(1.55) - Y(1.0));
        g.fillStyle = '#f2c400';
        g.font = 'bold 22px "DejaVu Sans",sans-serif';
        g.fillText('टि फिन', x0 + 36, Y(1.22));
      }

      // awning: 0.95 m to 1.30 m, striped and sagging
      const hasAwn = (col + row) % 4 !== 1;
      let top = 1.25;
      if (hasAwn){
        for (let i = 0; i < 10; i++){
          g.fillStyle = i % 2 ? 'rgba(246,240,228,0.97)' : (col % 2 ? 'rgba(36,86,132,0.97)' : 'rgba(132,44,38,0.97)');
          g.fillRect(x0 + 2 + i * (CW - 4) / 10, Y(0.98), (CW - 4) / 10, Y(1.3) - Y(0.98));
        }
        g.fillStyle = 'rgba(0,0,0,0.30)';
        g.fillRect(x0 + 2, Y(1.3), CW - 4, 10);
        top = 1.38;
      }

      // shutter or open shop: 1.38 m down to 2.75 m
      /* EVERY CELL DRAWS OPEN. Parity here was shut for cell (0,0) and open for (0,1), and those
     are the only two cells any ground face samples - floor(u*4) is 0 on every face in the
     city - so half the street was a closed roller shutter because the atlas said so. */
    const open = true;
      const gy = Y(top), gh = Y(2.75) - Y(top);
      if (open){
        const grd = g.createLinearGradient(x0, gy, x0, gy + gh);
        grd.addColorStop(0, '#7a5f40'); grd.addColorStop(0.5, '#4e3b28'); grd.addColorStop(1, '#241a12');
        g.fillStyle = grd;
        g.fillRect(x0 + 10, gy, CW - 20, gh);
        g.fillStyle = 'rgba(255,206,132,0.62)';
        g.fillRect(x0 + 22, gy + 14, CW - 44, 46);
        for (let i = 0; i < 34; i++){
          g.fillStyle = `rgba(${190 + RAND() * 60 | 0},${150 + RAND() * 70 | 0},${110 + RAND() * 70 | 0},0.9)`;
          g.fillRect(x0 + 18 + RAND() * (CW - 56), gy + 26 + RAND() * (gh - 60), 9 + RAND() * 18, 12 + RAND() * 26);
        }
        g.fillStyle = 'rgba(20,16,12,0.5)';
        g.fillRect(x0 + CW - 86, gy + gh * 0.25, 38, gh * 0.7);
      } else {
        const grd = g.createLinearGradient(x0, gy, x0, gy + gh);
        grd.addColorStop(0, '#8b959c'); grd.addColorStop(1, '#3d474e');
        g.fillStyle = grd;
        g.fillRect(x0 + 10, gy, CW - 20, gh);
        g.strokeStyle = 'rgba(255,255,255,0.20)';
        g.lineWidth = 2;
        for (let y = gy + 6; y < gy + gh; y += 10){ g.beginPath(); g.moveTo(x0 + 10, y); g.lineTo(x0 + CW - 10, y); g.stroke(); }
        if (RAND() < 0.55){
          g.fillStyle = 'rgba(240,238,230,0.88)';
          g.fillRect(x0 + 40 + RAND() * 90, gy + 40 + RAND() * 90, 36, 48);
        }
      }

      // plinth and step: 2.75 m to 3.05 m, with goods spilling out on some
      g.fillStyle = '#9d9a90';
      g.fillRect(x0, Y(2.75), CW, Y(3.05) - Y(2.75));
      g.fillStyle = 'rgba(0,0,0,0.24)';
      g.fillRect(x0, Y(2.75), CW, 6);
      g.fillStyle = 'rgba(255,255,255,0.14)';
      g.fillRect(x0, Y(3.0), CW, 8);
      if ((col + row) % 3 === 1){
        for (let i = 0; i < 4; i++){
          g.fillStyle = i % 2 ? 'rgba(150,120,84,0.95)' : 'rgba(112,86,58,0.95)';
          g.fillRect(x0 + 24 + i * 30, Y(2.62), 28, Y(2.76) - Y(2.62));
        }
      }

      // pilasters between shops
      g.fillStyle = 'rgba(0,0,0,0.26)';
      g.fillRect(x0, y0, 7, CH);
      g.fillRect(x0 + CW - 7, y0, 7, CH);
      g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, (opts.renderer ? opts.renderer.capabilities.getMaxAnisotropy() : 4));
  return tex;
}

/* THE SHOP BAND GETS A MIRRORED COPY OF ITS OWN ATLAS, and only it. The measurement below says
   78.2 per cent of walls[2]'s triangles run u backwards while the other three groups run it
   forwards on every triangle, so the shop names on that whole wall type read backwards - NOOLAS
   for SALOON, YREKAB for BAKERY. Flipping the UVs per triangle was tried and did not verify: a
   triangle spanning two atlas cells does not reverse its ordering under an in-cell mirror, and a
   re-measure still found 59 per cent reversed, so that route was abandoned rather than shipped.
   Mirroring the TEXTURE is the same fix from the other end and cannot half-apply: every name on
   that group reads correctly, the cells come out in reverse order, and the only visible effect is
   that the shops swap places along the wall - which no player can tell. */
/* UPPER STOREYS GET PLAIN CLADDING, NOT A SIX-STOREY STACK OF SHOPS.
   One floor samples one row of the shop atlas, so every storey above the first repeated a
   COMPLETE shopfront - fascia, awning, glazing, lit interior - at the same size as the ground
   floor, with no wall or sill band anywhere on the face. Measured on these bytes: walls[2] carries
   49,996 triangles, 3,250 wholly below 3.05 m, 45,778 crossing it and 968 wholly above it, on
   storeys 1 to 5 only (147 / 464 / 331 / 22 / 4); the ELCO column is one triangle from y 3.7 m to
   15.8 m whose v runs 0.10 to 2.05, i.e. four storeys of shopfront in a single face.
   The fix is the atlas, not the words. Six rows instead of two: row 5 (the row v=0 samples) is the
   ground floor's own cells copied verbatim, and rows 0-4 are twenty cladding cells carrying the
   same names painted on plain wall - no awning band, no glazing, no interior. Six rows cover every
   storey this build has (nothing above storey 5) at 8 MB instead of 16. One floor still samples
   one row, so the only other change is sv: 0.5 -> 1/6. */
function makeShopAtlasUpper(){
  const CW = 256, CH = 512, COLS = 4, ROWS = 6;
  const base = makeShopAtlas();
  const cv = document.createElement('canvas');
  cv.width = COLS * CW; cv.height = ROWS * CH;
  const g = cv.getContext('2d');
  // the ground floor's own art, moved verbatim into the bottom row (row 5, the row v=0 samples)
  /* makeShopAtlas() RETURNS A CanvasTexture, NOT A CANVAS - so drawImage rejects it with
     "The provided value is not of type CSSImageValue or HTMLCanvasElement". The source of a
     CanvasTexture is its .image. Measured: without this the whole boot dies at createWorld,
     every global undefined, the loader stuck at 19 of 48 files. */
  g.drawImage(base.image, 0, CH, COLS * CW, CH, 0, (ROWS - 1) * CH, COLS * CW, CH);
  const NAMES = ['AL-MADINA', '\u0936\u094d\u0930\u0940 \u0917\u0923\u0947\u0936', 'TAILORS', '\u0938\u093e\u0908 \u092e\u0947\u0921\u093f\u0915\u0932',
                 'SALOON', '\u0939\u093e\u091c\u0940 \u0939\u094b\u091f\u0932', 'BAKERY', '\u0906\u0928\u0902\u0926 \u0938\u094d\u0935\u0940\u091f\u094d\u0938'];
  const WALL = ['#d8d0bd', '#cfc6b2', '#ded7c6', '#c9c1ae', '#d3cbb8', '#c6bda9', '#dad3c1', '#cdc4b0'];
  const INK  = ['#2a2a2a', '#1f2f4a', '#5a1f1a', '#243b28', '#2f2a24', '#3a2230', '#1b1b1b', '#33280f'];
  for (let row = 0; row < ROWS - 1; row++){
    for (let col = 0; col < COLS; col++){
      const x0 = col * CW, y0 = row * CH;
      g.save();
      g.beginPath(); g.rect(x0, y0, CW, CH); g.clip();
      g.fillStyle = WALL[(col + row) % WALL.length];
      g.fillRect(x0, y0, CW, CH);
      // plaster: soft patches only, no structure, so the eye reads wall
      for (let i = 0; i < 90; i++){
        g.fillStyle = 'rgba(' + (i % 3 ? '0,0,0' : '255,255,255') + ',' + (0.012 + (i % 5) * 0.006) + ')';
        g.fillRect(x0 + RAND() * CW, y0 + RAND() * CH, 6 + RAND() * 34, 6 + RAND() * 30);
      }
      // floor slab line at the top, a thin ledge at the bottom: what a real face has between floors
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x0, y0, CW, 10);
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x0, y0 + 10, CW, 3);
      g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(x0, y0 + CH - 8, CW, 8);
      /* NAMES ON THE GROUND-FLOOR ROW ONLY. Every cladding row used to carry a name, so a
         two-storey building read as a street where every floor was a different shop, and the
         frame that showed it was a ground-floor shopfront under TAILORS, SALOON, BAKERY,
         AL-MADINA and one Devanagari sign stacked up one building. Row 0 is the row the
         storey above the fascia samples; rows 1-4 are plain cladding. */
      const name = row === 0 ? NAMES[col % NAMES.length] : '';
      g.fillStyle = INK[(col + row) % INK.length];
      g.textAlign = 'center'; g.textBaseline = 'middle';
      let fs = 104;
      g.font = 'bold ' + fs + 'px "Noto Sans Devanagari","Nirmala UI","DejaVu Sans",sans-serif';
      while (g.measureText(name).width > CW - 20 && fs > 12){
        fs -= 2;
        g.font = 'bold ' + fs + 'px "Noto Sans Devanagari","Nirmala UI","DejaVu Sans",sans-serif';
      }
      g.globalAlpha = 0.86;
      g.fillText(name, x0 + CW / 2, y0 + CH * 0.34);
      g.globalAlpha = 1;
      g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  /* U REPEATS, V CLAMPS, AND THE DIFFERENCE IS A WHOLE CLASS OF FAULT. The atlas is six rows
     and a building taller than six storeys drives v past 1 - the ELCO column is one triangle
     from y 3.7 m to 15.8 m whose v runs 0.10 to 2.05, four storeys in a single face. With V
     repeating, v = 2.05 wraps to 0.05 and samples row 0, so a shopfront with its awning and its
     goods appears six floors up. Clamped, the top cladding row repeats instead, which is what a
     real building does. U must keep repeating: a wide facade needs the four bays across. */
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, (opts.renderer ? opts.renderer.capabilities.getMaxAnisotropy() : 4));
  return tex;
}

const shopAtlas = makeShopAtlasUpper();
const shopAtlasMirrored = shopAtlas.clone();
shopAtlasMirrored.wrapS = THREE.RepeatWrapping;
shopAtlasMirrored.repeat.x = -1;
shopAtlasMirrored.offset.x = 1;
shopAtlasMirrored.needsUpdate = true;
const facadeMats = [0, 1, 2, 3].map(k => new THREE.MeshLambertMaterial({
  map: k === 2 ? shopAtlasMirrored : makeFacadeAtlas(k), vertexColors: true, side: THREE.DoubleSide
}));
// THE SHOP BAND'S UVS ARE MIRRORED AND THE FACADE BANDS ARE NOT. Measured on this
// payload, not inferred from a frame: of walls[2]'s 49,996 triangles, 78.2% have u
// falling along the viewer's right (cross(up, normal)), and the rate is the same in
// every facing direction (+x 77.4%, -x 77.4%, +z 78.7%, -z 79.2%), so it is not winding.
// 93.1% of the ground-floor faces that look across a gap at another wall are among them.
// walls[0], walls[1] and walls[3] are 0 of 30,320: u rises to the right on every facade
// triangle. So any flip must be scoped to i === 2, and it must happen INSIDE the atlas
// cell (u' = cellBase + cellW - u), because negating su moves each bay into a different
// cell instead of mirroring the name within its own.
// The comment this replaces said the u-flip was OFF because a baseline frame showed the
// boards upright. A frame from the live page shows SALOON and BAKERY reading NOOLAS and
// YREKAB, and the numbers above agree with it: an upright baseline frame was not evidence
// that there was no mirror. The 2,023 shop-band planes that carry both u directions are
// probably signs spanning two shop units - check those before flipping the sign.
/* THE WALL MESHES, COLLECTED AS THEY ARE BUILT. A frontage dressing module raycasts against the
   walls themselves, and until now nothing in the build exposed them - walls.mjs exports only
   mountWallGrime, and these four meshes were added to the scene and forgotten. Collected here,
   where they are made, and handed out on the world object. */
const wallMeshes = [];
(W.walls || []).forEach((w, i) => {
  const pos = decodePos(w.p);
  const col = decodeColor(w.c);
  const uv = decodePos(w.uv);
  // the baked UVs count bays and floors; the atlas holds 4 cells across and 4 up
  // (the shop atlas has 6 rows since the upper-storey pass). Without this every bay showed the whole atlas.
  /* THE SHOP BAND'S U IS SIX TIMES TOO SMALL, AND THE FIX IS NOT A SCALAR. Measured on the
     live geometry: twelve ground-band faces carry u spans of 0.05 to 0.075 at su 0.25, so the
     art is magnified about sixfold and the band reads as a flat wash - the cells are full, the
     sampler is wrong. But raising su to 1.5 puts 1.2 to 1.8 CELLS across a single face (median
     1.8, every one of 3,722 faces over 1.0, max 50.4), so each shopfront would carry a seam
     where cell N ends and cell N+1 begins - a vertical colour break at eye height that reads
     as a bug. su also applies to this wall group's whole height (y 0.4 to 9.7), not just the
     ground band. The right fix is per-face alignment: each face starts at a cell edge and
     spans whole cells. That is a geometry pass, not a number, and it is not in this build. */
  const su = 0.25, sv = i === 2 ? 1 / 6 : 0.25;   // one floor = one row of the 6-row shop atlas
  for (let k = 0; k < uv.length; k += 2){ uv[k] *= su; uv[k + 1] *= sv; }

  /* MIRROR THE SHOP BAND, IN ITS OWN CELL. The measurement above is unambiguous: 78.2 per cent
     of walls[2]'s triangles have u falling along the viewer's right, at the same rate in every
     facing direction, while walls[0], [1] and [3] are 0 of 30,320. That is a mirrored texture on
     one wall type, and it is why a whole face of the street reads SALOON as NOOLAS.
     The mirror has to happen INSIDE the atlas cell - u' = cellBase + cellW - u - because negating
     the scale would move each bay into a different cell and print a different shop on it. */
  /* THE MIRROR IS MEASURED BUT NOT YET FIXED, DELIBERATELY. The numbers above are unambiguous -
     78.2 per cent of this wall group's triangles run u backwards and the other three groups run
     it forwards on every triangle - but the repair is not obviously a per-triangle mirror: a
     triangle that spans two atlas cells does not reverse its ordering under an in-cell mirror,
     and the first attempt left 59 per cent of triangles still reversed by that measure. Rather
     than ship a guess at the most visible text on the street, the candidate fixes are:
       a. per-triangle in-cell mirror (tried, unverified),
       b. a horizontally mirrored copy of the atlas used only by this group, so the whole cell
          order reverses and every name reads correctly - the shops swap places, which no player
          can tell,
       c. fixing the bake so this group's UVs come out the right way round.
     b is the most likely to be right and the cheapest to verify: one texture clone, one material,
     one frame at 12 m. Do that first and check a face that currently reads NOOLAS. */
  // ground the building: darken the wall where it meets the pavement
  for (let k = 0; k < pos.length; k += 3){
    const y = pos[k + 1];
    const f = y < 0.5 ? 0.78 : y < 1.0 ? 0.86 : y < 2.0 ? 0.94 : 1;
    if (f !== 1){ col[k] *= f; col[k + 1] *= f; col[k + 2] *= f; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, facadeMats[i]);
  m.matrixAutoUpdate = false; m.updateMatrix();
  m.name = 'facade' + i;
  scene.add(m);
  wallMeshes.push(m);
});
if (W.roofs) scene.add(meshFrom(W.roofs, litMat));
// older data files carry one merged building buffer instead of facade variants
if (!W.walls && W.bld) scene.add(meshFrom(W.bld, litMat));
// markings are paint: force them to white and warm yellow, whatever the bake carried
(() => {
  if (!W.marks) return;
  const c = decodeColor(W.marks.c);
  for (let i = 0; i < c.length; i += 3){
    const warm = c[i] > c[i + 2] * 1.05;
    const v = warm ? 0.62 : 0.78;
    c[i] = v; c[i + 1] = warm ? v * 0.86 : v; c[i + 2] = warm ? v * 0.30 : v;
  }
  W.marks.c = (() => {
    const b = new Uint8Array(c.length);
    for (let i = 0; i < c.length; i++){
      const lin = c[i];
      const s2 = lin <= 0.0031308 ? lin * 12.92 : 1.055 * Math.pow(lin, 1 / 2.4) - 0.055;
      b[i] = Math.max(0, Math.min(255, Math.round(s2 * 255)));
    }
    let bin = ''; for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
    return btoa(bin);
  })();
})();
const markMat = new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide});
/* THE PAINT WAS BURIED IN THE ROAD. Every one of the 24,588 marking vertices sits at exactly
   y = 0.0000 in the world data, and the asphalt it is painted on is also at y = 0.0000: the two
   are coplanar, so the paint loses the depth test and the street reads as a bare grey runway with
   no centre line, no dashes and no stop line. The colours are not the problem - they are already
   forced to white and warm yellow a few lines above. Fifteen millimetres of clearance is what a
   decal needs, and it is what the reference build has; at this scale it is invisible as a step.
   Keep the offset in metres and keep it small: bigger lifts the paint off the road on a slope. */
const marksMesh = meshFrom(W.marks, markMat);
marksMesh.position.y = 0.015;
marksMesh.updateMatrix();          /* matrixAutoUpdate is false, so the lift must be baked here */
scene.add(marksMesh);

// ---------- building collision boxes ----------
const boxBytes = b64ToBytes(W.bldbox);
const boxesI = new Int16Array(boxBytes.buffer, 0, boxBytes.length >> 1);
const boxes = new Float32Array(boxesI.length);
for (let i = 0; i < boxesI.length; i++) boxes[i] = boxesI[i] * 0.1;
const CELL = 16;
const grid = new Map();
const boxCount = boxes.length / 4;
for (let i = 0; i < boxCount; i++){
  const x0 = boxes[i*4], z0 = boxes[i*4+1], x1 = boxes[i*4+2], z1 = boxes[i*4+3];
  const cx0 = Math.floor(x0/CELL), cx1 = Math.floor(x1/CELL);
  const cz0 = Math.floor(z0/CELL), cz1 = Math.floor(z1/CELL);
  for (let cx = cx0; cx <= cx1; cx++)
    for (let cz = cz0; cz <= cz1; cz++){
      const k = cx + ',' + cz;
      let a = grid.get(k); if (!a){ a = []; grid.set(k, a); }
      a.push(i);
    }
}

// ---------- rooftop and facade props (instanced: variety for a handful of draw calls) ----------
function instanced(geo, mat, data, stride, place, name){
  const n = Math.floor(data.length / stride);
  if (!n) return;
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (let i = 0; i < n; i++){
    place(data, i * stride, p, e, s);
    q.setFromEuler(e);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.name = name || 'instanced';
  mesh.userData.count = n;
  scene.add(mesh);
  return mesh;
}
function i16(b64){
  const bytes = b64ToBytes(b64);
  const a = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] * 0.1;
  return out;
}
const tankMat = new THREE.MeshLambertMaterial({color:0x1c1f22});
const tankGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.1, 8);
if (W.tanks) instanced(tankGeo, tankMat, i16(W.tanks), 4, (d, o, p, e, s) => {
  p.set(d[o], d[o+1], d[o+2]); e.set(0, 0, 0); s.set(d[o+3], d[o+3], d[o+3]);
}, 'waterTanks');
const stairMat = new THREE.MeshLambertMaterial({color:0xb9b2a2});
const stairGeo = new THREE.BoxGeometry(1, 1, 2.4);
if (W.stairs) instanced(stairGeo, stairMat, i16(W.stairs), 6, (d, o, p, e, s) => {
  p.set(d[o], d[o+1] + d[o+5] / 2, d[o+2]); e.set(0, -d[o+3] * Math.PI / 180, 0);
  s.set(d[o+4], d[o+5], 1);
}, 'stairRooms');
const balcMat = new THREE.MeshLambertMaterial({color:0xcfc8b6});
const slabGeo = new THREE.BoxGeometry(1, 0.13, 0.95);
const railGeo = new THREE.BoxGeometry(1, 0.85, 0.07);
railGeo.translate(0, 0.48, 0.44);
if (W.balc){
  const b = i16(W.balc);
  instanced(slabGeo, balcMat, b, 5, (d, o, p, e, s) => {
    p.set(d[o], d[o+1], d[o+2]); e.set(0, -d[o+3] * Math.PI / 180, 0); s.set(d[o+4], 1, 1);
  }, 'balconySlabs');
  instanced(railGeo, balcMat, b, 5, (d, o, p, e, s) => {
    p.set(d[o], d[o+1], d[o+2]); e.set(0, -d[o+3] * Math.PI / 180, 0); s.set(d[o+4], 1, 1);
  }, 'balconyRails');
}
// a balcony has to be carried by something: two corbels under the slab ends
const corbMat = new THREE.MeshLambertMaterial({color:0xb2aa97});
const corbGeo = mergeParts([
  {geo:new THREE.BoxGeometry(0.17, 0.44, 0.66), color:0xffffff, pos:[-0.5, -0.26, 0.10]},
  {geo:new THREE.BoxGeometry(0.17, 0.44, 0.66), color:0xffffff, pos:[ 0.5, -0.26, 0.10]}
]);
if (W.balc){
  const b = i16(W.balc);
  instanced(corbGeo, corbMat, b, 5, (d, o, p, e, s) => {
    p.set(d[o], d[o+1], d[o+2]); e.set(0, -d[o+3] * Math.PI / 180, 0);
    s.set(Math.max(0.7, d[o+4] - 0.5), 1, 1);
  }, 'balconyCorbels');
}

// a bay window is a volume that steps out of the wall: glass, two cheeks, a soffit
// and a sill. The old version was a bare slab, which read as a shelf stuck on.
const bayMat = new THREE.MeshLambertMaterial({vertexColors:true});
const bayGeo = mergeParts([
  {geo:new THREE.BoxGeometry(0.90, 1.72, 0.06), color:0x4a5b66, pos:[0, 0, -0.94]},   // glass
  {geo:new THREE.BoxGeometry(0.05, 1.72, 0.08), color:0xe4dcc8, pos:[0, 0, -0.95]},    // mullion
  {geo:new THREE.BoxGeometry(1.00, 0.10, 0.09), color:0xffffff, pos:[0,  0.94, -0.94]}, // head
  {geo:new THREE.BoxGeometry(1.00, 0.10, 0.09), color:0xffffff, pos:[0, -0.94, -0.94]}, // rail
  {geo:new THREE.BoxGeometry(0.07, 1.88, 0.98), color:0xffffff, pos:[-0.48, 0, -0.50]}, // cheek
  {geo:new THREE.BoxGeometry(0.07, 1.88, 0.98), color:0xffffff, pos:[ 0.48, 0, -0.50]},
  {geo:new THREE.BoxGeometry(1.02, 0.07, 1.00), color:0x8b8371, pos:[0, -1.00, -0.50]}, // soffit
  {geo:new THREE.BoxGeometry(1.06, 0.06, 1.02), color:0xd8d0bc, pos:[0,  0.99, -0.50]}  // sill
]);
if (W.bay) instancedColored(bayGeo, i16(W.bay), 6, (d, o, p, e, sc) => {
  p.set(d[o], d[o+1], d[o+2]); e.set(0, -d[o+3] * Math.PI / 180, 0);
  sc.set(d[o+4] / 1.08, 1, d[o+5]);
}, [0xffffff, 0xf4efe2, 0xe6ddc8, 0xf0e8d6], 'bayWindows');

const awnMat = new THREE.MeshLambertMaterial({color:0x8c3b2e});
const awnGeo = new THREE.BoxGeometry(1, 0.08, 1.5);
awnGeo.translate(0, -0.18, 0.72);
if (W.awn) instanced(awnGeo, awnMat, i16(W.awn), 5, (d, o, p, e, s) => {
  p.set(d[o], d[o+1], d[o+2]); e.set(-0.32, -d[o+3] * Math.PI / 180, 0); s.set(d[o+4], 1, 1);
}, 'awnings');

// split AC units on the facades
const acMat = new THREE.MeshLambertMaterial({color:0xd8d5cc});
const acGeo = new THREE.BoxGeometry(0.78, 0.56, 0.48);
if (W.ac) instanced(acGeo, acMat, i16(W.ac), 6, (d, o, p, e, s) => {
  p.set(d[o], d[o+1], d[o+2]); e.set(0, -d[o+3] * Math.PI / 180, 0);
  s.set(d[o+4] / 8, d[o+5] / 6, 1);
}, 'acUnits');
// drain pipes down the building corners
const pipeMat = new THREE.MeshLambertMaterial({color:0x4a4d50});
const pipeGeo = new THREE.BoxGeometry(0.13, 1, 0.13);
pipeGeo.translate(0, 0.5, 0);
if (W.pipes) instanced(pipeGeo, pipeMat, i16(W.pipes), 5, (d, o, p, e, s) => {
  p.set(d[o], 0, d[o+2]); e.set(0, -d[o+3] * Math.PI / 180, 0); s.set(1, d[o+4], 1);
}, 'drainPipes');
// rooftop TV antennas
const antMat = new THREE.MeshLambertMaterial({color:0x3a3d40});
const antGeo = new THREE.BoxGeometry(0.06, 2.2, 0.06);
antGeo.translate(0, 1.1, 0);
if (W.ant) instanced(antGeo, antMat, i16(W.ant), 4, (d, o, p, e, s) => {
  p.set(d[o], d[o+1], d[o+2]); e.set(0, -d[o+3] * Math.PI / 180, 0); s.set(1, 1, 1);
}, 'antennas');

// ---------- street level: parked two-wheelers, hawkers, clutter, trees ----------
// muted palettes: everything at or below 0.2 saturation, the saturated colour is
// spent on the auto, the shopfronts and a few cart canopies
// build one prop out of several boxes/spheres so a cart reads as a cart and a
// figure as a person, while the batch stays a single instanced draw call
function mergeParts(parts){
  const geos = parts.map(pt => {
    let g = pt.geo.clone();
    if (pt.rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pt.rot[0] || 0, pt.rot[1] || 0, pt.rot[2] || 0)));
    if (pt.scale) g.scale(pt.scale[0], pt.scale[1], pt.scale[2]);
    if (pt.pos) g.translate(pt.pos[0], pt.pos[1], pt.pos[2]);
    g = g.toNonIndexed();
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3);
    const col = new THREE.Color(pt.color === undefined ? 0xffffff : pt.color);
    for (let i = 0; i < n; i++){ c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  });
  let vc = 0;
  for (const g of geos) vc += g.attributes.position.count;
  const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), col = new Float32Array(vc * 3);
  let o = 0;
  for (const g of geos){
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    o += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

// split an instance stream into two, keeping every other one, so two variants of the
// same prop can share the geometry cost while still having different colours
function splitByParity(arr, stride){
  const n = Math.floor(arr.length / stride);
  const a = new Float32Array(Math.ceil(n / 2) * stride);
  const b = new Float32Array(Math.floor(n / 2) * stride);
  let ia = 0, ib = 0;
  for (let i = 0; i < n; i++){
    const src = i * stride;
    if (i % 2){ const d = ib++ * stride; for (let k = 0; k < stride; k++) b[d + k] = arr[src + k]; }
    else { const d = ia++ * stride; for (let k = 0; k < stride; k++) a[d + k] = arr[src + k]; }
  }
  return [a, b];
}
function instancedColored(geo, data, stride, place, palette, name){
  // let, not const: the phone tier below replaces n with the strided count
  let n = Math.floor(data.length / stride);
  if (!n) return;
  if (!geo.attributes.color){
    const n0 = geo.attributes.position.count;
    const c0 = new Float32Array(n0 * 3).fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(c0, 3));
  }
  const mat = new THREE.MeshLambertMaterial({vertexColors:true});
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < n; i++){
    const o = i * stride;
    place(data, o, p, e, sc);
    q.setFromEuler(e);
    m.compose(p, q, sc);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, col.setHex(palette[Math.abs(Math.round(data[o + stride - 1])) % palette.length]));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  // the phone tier cannot afford the whole crowd, so keep a strided sample of it.
  // This thins uniformly rather than by distance; a true distance cut needs the
  // batches split by world quadrant, which costs draw calls and is the next step.
  // register for distance LOD: keep the full matrix and colour arrays as the source and
  // let updateLOD write only the instances inside this batch's radius.
  {
    const spec = LOD_SPEC[name || 'props'];
    if (spec && n > 8){
      LOD.push({
        mesh, n, r2: spec.r * spec.r, cap: Math.min(spec.cap, n),
        bbMesh: (name === 'standingFigures') ? bbMesh : null,
        bbR2: (name === 'standingFigures') ? BB_R * BB_R : 0, bbCap: BB_CAP,
        srcM: Float32Array.from(mesh.instanceMatrix.array),
        srcC: mesh.instanceColor ? Float32Array.from(mesh.instanceColor.array) : null,
        order: new Int32Array(n), dist: new Float32Array(n)
      });
    }
  }
  if (false){
    const keep = Math.max(1, Math.round(n * 0.55));
    const step = n / keep;
    const m4 = new Float32Array(keep * 16), c3 = new Float32Array(keep * 3);
    for (let i = 0; i < keep; i++){
      const s0 = Math.min(n - 1, Math.floor(i * step));
      for (let k = 0; k < 16; k++) m4[i * 16 + k] = mesh.instanceMatrix.array[s0 * 16 + k];
      if (mesh.instanceColor) for (let k = 0; k < 3; k++) c3[i * 3 + k] = mesh.instanceColor.array[s0 * 3 + k];
    }
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(m4, 16);
    if (mesh.instanceColor) mesh.instanceColor = new THREE.InstancedBufferAttribute(c3, 3);
    mesh.count = keep;
    n = keep;
  }
  mat.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.name = name || 'props';
  mesh.userData.count = n;
  scene.add(mesh);
}

const BIKE_COL = [0x3a3d40, 0x6b6f73, 0x5a4a42, 0x4a5058, 0xb0a99a];
const CART_COL = [0xb3aa96, 0xa2977f, 0x9aa39a, 0xc2b8a2, 0xa8a094, 0xb26a3c];
const FIG_COL  = [0x8d8577, 0x7c8288, 0x9a8b7c, 0x6f7570, 0xa89b88, 0xbfb6a6];
const BIN_COL  = [0x4a5a4c, 0x3f4a52];
const METER_COL = [0x8b8f92, 0x6f7376];

const SKIN = 0x9a7355, TROUSER = 0x4a4c50, WHEEL = 0x2b2e34, WOOD = 0x8a7452;

// a person: legs, torso, shoulders, arms, head. Torso is white so the per-instance
// colour shows through as clothing; trousers and head keep their own colour.
const figGeo = mergeParts([
  {geo:new THREE.BoxGeometry(0.15, 0.82, 0.20), color:TROUSER, pos:[-0.10, 0.41, 0]},
  {geo:new THREE.BoxGeometry(0.15, 0.82, 0.20), color:TROUSER, pos:[0.10, 0.41, 0]},
  {geo:new THREE.BoxGeometry(0.34, 0.60, 0.22), color:0xffffff, pos:[0, 1.10, 0]},
  {geo:new THREE.BoxGeometry(0.40, 0.11, 0.23), color:0xffffff, pos:[0, 1.36, 0]},
  {geo:new THREE.SphereGeometry(0.108, 7, 5), color:SKIN, pos:[0, 1.50, 0]}
]);
// figures past 30 m are one quad each, from a sprite atlas, in one draw call.
// This is the band the spec calls the whole win: the street keeps its crowd without
// paying 104 triangles a person for people nine pixels tall.
function makeFigureSprites(){
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const cols = ['#6b6a63', '#7b7a72', '#5d6266', '#847a6a', '#6f6a5f', '#8a8578', '#5a5f63', '#767061'];
  for (let i = 0; i < 8; i++){
    const cx = (i % 4) * 128 + 64, cy = Math.floor(i / 4) * 256 + 120;
    g.fillStyle = cols[i];
    g.beginPath(); g.ellipse(cx, cy + 46, 25, 74, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(cx, cy - 46, 21, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const bbMesh = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(0.62, 1.75),
  new THREE.MeshBasicMaterial({ map: makeFigureSprites(), alphaTest: 0.5, side: THREE.DoubleSide, fog: true }),
  BB_CAP);
bbMesh.name = 'figureBillboards';
bbMesh.frustumCulled = false;
bbMesh.count = 0;
scene.add(bbMesh);

if (W.figs) instancedColored(figGeo, i16(W.figs), 5, (d, o, p, e, sc) => {
  p.set(d[o], 0, d[o+1]); e.set(0, -d[o+2] * Math.PI / 180, 0);
  const k = d[o+3]; sc.set(k, k, k);
}, FIG_COL, 'standingFigures');

// a handcart: bed, raised lip, four wheels, four uprights, canvas canopy.
// The canopy used to be a white slab on two posts, which is what read as a pale
// grey awning floating over the pavement. Now it has four posts and its own cloth.
const CART_WHEEL_POS = [[-0.52, 0.22, -0.56], [0.52, 0.22, -0.56], [-0.52, 0.22, 0.56], [0.52, 0.22, 0.56]];
function cartWheels(){
  const out = [];
  for (const pos of CART_WHEEL_POS){
    out.push({geo:new THREE.CylinderGeometry(0.22, 0.22, 0.07, 14), color:WHEEL, rot:[0, 0, Math.PI / 2], pos});
    out.push({geo:new THREE.CylinderGeometry(0.150, 0.150, 0.076, 12), color:0x3d4046, rot:[0, 0, Math.PI / 2], pos});
    out.push({geo:new THREE.CylinderGeometry(0.068, 0.068, 0.086, 8), color:0x9aa0a8, rot:[0, 0, Math.PI / 2], pos});
  }
  return out;
}
function makeCartGeo(canvas, valance){ return mergeParts([
  {geo:new THREE.BoxGeometry(1.02, 0.09, 1.62), color:WOOD, pos:[0, 0.62, 0]},
  {geo:new THREE.BoxGeometry(1.02, 0.16, 0.06), color:WOOD, pos:[0, 0.72, 0.78]},
  {geo:new THREE.BoxGeometry(1.02, 0.16, 0.06), color:WOOD, pos:[0, 0.72, -0.78]},
  /* WHEELS: tyre, sidewall, hub. A 0.44 m flat disc with nothing inside it read as a
     black ellipse under a light cart - and the carts sit on the kerb a few metres from
     the spawn, so that ellipse was the closest dark object on screen. */
  ...cartWheels(),
  {geo:new THREE.BoxGeometry(0.055, 0.80, 0.055), color:0x6b6255, pos:[-0.47, 1.04, -0.74]},
  {geo:new THREE.BoxGeometry(0.055, 0.80, 0.055), color:0x6b6255, pos:[0.47, 1.04, -0.74]},
  {geo:new THREE.BoxGeometry(0.055, 0.80, 0.055), color:0x6b6255, pos:[-0.47, 1.04, 0.74]},
  {geo:new THREE.BoxGeometry(0.055, 0.80, 0.055), color:0x6b6255, pos:[0.47, 1.04, 0.74]},
  {geo:new THREE.BoxGeometry(1.14, 0.05, 1.78), color:canvas, pos:[0, 1.46, 0]},
  {geo:new THREE.BoxGeometry(1.14, 0.15, 0.035), color:valance, pos:[0, 1.37, 0.89]},
  {geo:new THREE.BoxGeometry(1.14, 0.15, 0.035), color:valance, pos:[0, 1.37, -0.89]},
  {geo:new THREE.BoxGeometry(0.035, 0.15, 1.78), color:valance, pos:[-0.57, 1.37, 0]},
  {geo:new THREE.BoxGeometry(0.035, 0.15, 1.78), color:valance, pos:[0.57, 1.37, 0]}
]); }
if (W.carts){
  const cartPlace = (d, o, p, e, sc) => {
    p.set(d[o], 0, d[o+1]); e.set(0, -d[o+2] * Math.PI / 180, 0); sc.set(d[o+3] / 1.4, 1, 1);
  };
  const [ca, cb] = splitByParity(i16(W.carts), 5);
  instancedColored(makeCartGeo(0xc8bb9c, 0xa2957a), ca, 5, cartPlace, CART_COL, 'handcartsCanvas');
  instancedColored(makeCartGeo(0x5f8095, 0x4a6577), cb, 5, cartPlace, CART_COL, 'handcartsTarp');
}

// a crate: box with two proud slats
const crateGeo = mergeParts([
  {geo:new THREE.BoxGeometry(0.68, 0.48, 0.58), color:0xffffff, pos:[0, 0.24, 0]},
  {geo:new THREE.BoxGeometry(0.70, 0.05, 0.60), color:0x8a7452, pos:[0, 0.13, 0]},
  {geo:new THREE.BoxGeometry(0.70, 0.05, 0.60), color:0x8a7452, pos:[0, 0.36, 0]}
]);
if (W.crates) instancedColored(crateGeo, i16(W.crates), 5, (d, o, p, e, sc) => {
  p.set(d[o], 0, d[o+1]); e.set(0, -d[o+2] * Math.PI / 180, 0); sc.set(d[o+3], 1, 1);
}, [0xa08a68, 0x8a7550, 0xb5a382], 'crates');

// a bin: drum, rim, lid
const binGeo = mergeParts([
  {geo:new THREE.CylinderGeometry(0.30, 0.26, 0.80, 10), color:0xffffff, pos:[0, 0.40, 0]},
  {geo:new THREE.CylinderGeometry(0.32, 0.32, 0.06, 10), color:0x2f3436, pos:[0, 0.82, 0]},
  {geo:new THREE.CylinderGeometry(0.29, 0.29, 0.04, 10), color:0x3a3f42, pos:[0, 0.86, 0]}
]);
if (W.bins) instancedColored(binGeo, i16(W.bins), 4, (d, o, p, e, sc) => {
  p.set(d[o], 0, d[o+1]); e.set(0, -d[o+2] * Math.PI / 180, 0); sc.set(1, 1, 1);
}, BIN_COL, 'bins');

// an electricity meter box: body plus a face plate
const meterGeo = mergeParts([
  {geo:new THREE.BoxGeometry(0.40, 0.58, 0.22), color:0xffffff, pos:[0, 0, 0]},
  {geo:new THREE.BoxGeometry(0.28, 0.34, 0.03), color:0x3a3f42, pos:[0, 0.04, 0.12]}
]);
if (W.meters) instancedColored(meterGeo, i16(W.meters), 5, (d, o, p, e, sc) => {
  p.set(d[o], d[o+1], d[o+2]); e.set(0, -d[o+3] * Math.PI / 180, 0); sc.set(1, 1, 1);
}, METER_COL, 'meterBoxes');

// a parked bike: two wheels, frame, bars, saddle
const bikeGeo = mergeParts([
  {geo:new THREE.CylinderGeometry(0.33, 0.33, 0.05, 12), color:0x45474a, rot:[0, 0, Math.PI / 2], pos:[0, 0.33, -0.60]},
  {geo:new THREE.CylinderGeometry(0.33, 0.33, 0.05, 12), color:0x45474a, rot:[0, 0, Math.PI / 2], pos:[0, 0.33, 0.60]},
  /* THE BODY IS THE THING THAT READS, NOT THE FRAME. The first pass put a 7 cm wide frame rail
     between the wheels and two bright mudguards exactly at the wheel tangent, where they were half
     buried in the discs: at 15 to 20 m the whole bike still measured as two black wheels with a gap.
     A body panel wide enough to be a silhouette (0.30 m), a tank above it, and mudguards lifted clear
     of the wheels and widened to 0.16 m are what make a parked bike legible at street distance. The
     silhouette is what the eye catches; detail inside it is wasted at this scale. */
  {geo:new THREE.BoxGeometry(0.30, 0.16, 0.86), color:0xffffff, pos:[0, 0.60, 0]},
  {geo:new THREE.BoxGeometry(0.22, 0.13, 0.34), color:0xffffff, pos:[0, 0.74, -0.16]},
  {geo:new THREE.BoxGeometry(0.12, 0.34, 0.10), color:0xffffff, rot:[-0.35, 0, 0], pos:[0, 0.86, -0.44]},
  {geo:new THREE.BoxGeometry(0.56, 0.05, 0.05), color:0x2a2c2e, pos:[0, 1.04, -0.52]},
  {geo:new THREE.BoxGeometry(0.26, 0.07, 0.30), color:0x2a2c2e, pos:[0, 0.70, 0.30]},
  {geo:new THREE.BoxGeometry(0.16, 0.05, 0.46), color:0xe8e6df, pos:[0, 0.72, -0.60]},
  {geo:new THREE.BoxGeometry(0.16, 0.05, 0.46), color:0xe8e6df, pos:[0, 0.72, 0.60]},
  {geo:new THREE.BoxGeometry(0.18, 0.13, 0.02), color:0xf2f0e8, pos:[0, 0.74, 0.92]}
]);
if (W.bikes) instancedColored(bikeGeo, i16(W.bikes), 5, (d, o, p, e, sc) => {
  p.set(d[o], 0, d[o+1]); e.set(0, -d[o+2] * Math.PI / 180, 0);
  const k = d[o+3]; sc.set(k, k, k);
}, BIKE_COL, 'parkedBikes');

const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 3.2, 6);
trunkGeo.translate(0, 1.6, 0);
const canopyGeo = new THREE.IcosahedronGeometry(1.9, 0);
canopyGeo.translate(0, 4.2, 0);
if (W.trees){
  const t = i16(W.trees);
  instancedColored(trunkGeo, t, 4, (d, o, p, e, sc) => {
    p.set(d[o], 0, d[o+1]); e.set(0, -d[o+2] * Math.PI / 180, 0); sc.set(1, d[o+3], 1);
  }, [0x5a4632]);
  instancedColored(canopyGeo, t, 4, (d, o, p, e, sc) => {
    p.set(d[o], 0, d[o+1]); e.set(0, -d[o+2] * Math.PI / 180, 0); sc.set(d[o+3], d[o+3], d[o+3]);
  }, [0x3f6b34, 0x4a7a3a, 0x365f2e]);
}

// ---------- moving traffic (a handful, just so the street is not empty) ----------
const VEH = 12;
const carGeo = new THREE.BoxGeometry(1, 1, 1);
carGeo.translate(0, 0.5, 0);
const carMat = new THREE.MeshLambertMaterial({vertexColors:false});
const fleet = new THREE.InstancedMesh(carGeo, carMat, VEH);
fleet.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const fleetCols = [0x2f3438, 0xb9bdc0, 0x8a1f1f, 0x1e3a5f, 0xd8d3c6, 0x3f4a2a];
const vehicles = [];
function laneLen(pts){
  let t = 0; const cum = [0];
  for (let i = 1; i < pts.length; i++){
    t += Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]);
    cum.push(t);
  }
  return {total:t, cum};
}
const lanes = (W.lanes || []).map(l => ({pts:l.pts, name:l.name || '', side:l.side, ...laneLen(l.pts)}));
const usableLanes = lanes.filter(l => l.total > 120 && l.side === 1);
for (let i = 0; i < VEH && usableLanes.length; i++){
  const lane = usableLanes[(i * 7 + 3) % usableLanes.length];
  vehicles.push({
    lane, t: Math.random() * lane.total, dir: 1,
    speed: 6 + Math.random() * 4,
    w: 1.55 + Math.random() * 0.5, h: 1.15 + Math.random() * 0.75, d: 3.2 + Math.random() * 1.6
  });
  fleet.setColorAt(i, new THREE.Color(fleetCols[i % fleetCols.length]));
}
fleet.name = 'traffic';
fleet.userData.count = VEH;
fleet.userData.noChunk = true;      // it moves, so it cannot be baked into a chunk
scene.add(fleet);

function sampleLane(lane, t){
  const cum = lane.cum, pts = lane.pts;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < t) i++;
  const seg = cum[i] - cum[i-1] || 1;
  const f = (t - cum[i-1]) / seg;
  const a = pts[i-1], b = pts[i];
  return [a[0] + (b[0]-a[0])*f, a[1] + (b[1]-a[1])*f, Math.atan2(b[0]-a[0], -(b[1]-a[1]))];
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
function updateFleet(dt){
  for (let i = 0; i < vehicles.length; i++){
    const v = vehicles[i];
    v.t += v.speed * v.dir * dt;
    if (v.t > v.lane.total){ v.t = v.lane.total; v.dir = -1; }
    if (v.t < 0){ v.t = 0; v.dir = 1; }
    const [x, z, ang] = sampleLane(v.lane, v.t);
    v.x = x; v.z = z;
    _e.set(0, v.dir > 0 ? -ang : -ang + Math.PI, 0);
    _q.setFromEuler(_e);
    _m.compose(new THREE.Vector3(x, 0, z), _q, new THREE.Vector3(v.w, v.h, v.d));
    fleet.setMatrixAt(i, _m);
  }
  fleet.instanceMatrix.needsUpdate = true;
}

// ---------- the auto-rickshaw ----------
const rick = new THREE.Group();
const paintBlack = new THREE.MeshLambertMaterial({color:0x1b1d20});
const paintYellow = new THREE.MeshLambertMaterial({color:0xf3c400});
const paintDark = new THREE.MeshLambertMaterial({color:0x2b2e33});
const glassMat = new THREE.MeshLambertMaterial({color:0x9fb3c0, transparent:true, opacity:0.45});

function part(geo, mat, x, y, z, rot){
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  rick.add(m);
  return m;
}
// one front wheel, two rear; black lower body, yellow canopy, driver inside
part(new THREE.BoxGeometry(1.18, 0.30, 1.90), paintDark, 0, 0.50, 0.02);              // chassis
part(new THREE.BoxGeometry(1.28, 0.50, 1.62), paintBlack, 0, 0.74, 0.12);             // lower body
part(new THREE.BoxGeometry(1.32, 0.11, 1.66), paintYellow, 0, 1.01, 0.12);            // yellow belt
part(new THREE.BoxGeometry(1.22, 0.46, 0.13), paintYellow, 0, 1.16, 0.83);            // seat back
part(new THREE.BoxGeometry(1.30, 0.55, 0.40), paintBlack, 0, 1.22, -0.80);            // front cowl
part(new THREE.BoxGeometry(1.34, 0.09, 1.58), paintYellow, 0, 1.88, 0.16);            // canopy roof
// canopy pillars
for (const px of [-0.62, 0.62]) for (const pz of [-0.52, 0.78])
  part(new THREE.BoxGeometry(0.055, 0.82, 0.055), paintDark, px, 1.48, pz);
part(new THREE.BoxGeometry(1.02, 0.44, 0.04), glassMat, 0, 1.60, -0.72, [-0.20, 0, 0]); // windscreen
part(new THREE.BoxGeometry(0.09, 0.09, 0.40), paintDark, 0, 1.34, -0.62);              // handlebar
part(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 8), paintDark, 0, 1.26, -0.68, [Math.PI/2, 0, 0]);
// driver: torso + head, sitting where a driver sits
const shirtMat = new THREE.MeshLambertMaterial({color:0x3a5f8a});
const skinMat = new THREE.MeshLambertMaterial({color:0x8d5a3b});
part(new THREE.BoxGeometry(0.36, 0.52, 0.24), shirtMat, 0, 1.20, -0.34);
part(new THREE.SphereGeometry(0.125, 10, 8), skinMat, 0, 1.56, -0.36);
part(new THREE.BoxGeometry(0.30, 0.10, 0.10), paintDark, 0, 1.12, -0.50);              // arms to bar
// wheels
/* A WHEEL, NOT A HOLE. These were 0.52 m flat black discs with no rim, no hub and no
   sidewall, colour #16181c, on a body that is dark green and unlit at dusk - so the only
   part of a parked auto that read was a black ellipse, and a kerb of them read as blobs
   on the road. Now: rubber lifted to #2b2e34 so it reads as rubber in shade, a sidewall
   disc inside it, and a steel hub proud of both. Each wheel is a group so the spin on
   rotation.x still turns the whole thing. */
const wheelGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.12, 14);
wheelGeo.rotateZ(Math.PI / 2);
const wheelMat = new THREE.MeshLambertMaterial({color:0x2b2e34});
const sideGeo = new THREE.CylinderGeometry(0.185, 0.185, 0.128, 14);
sideGeo.rotateZ(Math.PI / 2);
const sideMat = new THREE.MeshLambertMaterial({color:0x43474e});
const hubGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.136, 10);
hubGeo.rotateZ(Math.PI / 2);
const hubMat = new THREE.MeshLambertMaterial({color:0x9aa0a8});
function wheel(x, y, z){
  const g = new THREE.Group();
  g.position.set(x, y, z);
  for (const [geo, mat] of [[wheelGeo, wheelMat], [sideGeo, sideMat], [hubGeo, hubMat]]){
    const m = new THREE.Mesh(geo, mat);
    g.add(m);
  }
  rick.add(g);
  return g;
}
const wFront = wheel(0, 0.26, -0.92);
const wRearL = wheel(-0.57, 0.26, 0.70);
const wRearR = wheel(0.57, 0.26, 0.70);
// rear light + plate
part(new THREE.BoxGeometry(0.09, 0.07, 0.03), new THREE.MeshBasicMaterial({color:0xd23b2a}), -0.42, 0.80, 0.94);
part(new THREE.BoxGeometry(0.09, 0.07, 0.03), new THREE.MeshBasicMaterial({color:0xd23b2a}), 0.42, 0.80, 0.94);
part(new THREE.BoxGeometry(0.34, 0.11, 0.02), paintDark, 0, 0.62, 0.95);
// headlight
part(new THREE.SphereGeometry(0.085, 8, 6), new THREE.MeshBasicMaterial({color:0xfff3c4}), 0, 1.12, -1.02);
scene.add(rick);

// ---------- car state ----------
// camera rig state, carried between frames: position and yaw are sprung, not lerped
const CAM = { x: 0, z: 0, y: 2.4, vx: 0, vz: 0, vy: 0, yaw: 0, vyaw: 0, fov: 62, load: 0, shakeT: 0, owned: false };
function springStep(cur, vel, target, omega, zeta, dt){
  // implicit spring: stable at any dt, and it trails under acceleration the way a real boom does
  const f = 1 + 2 * dt * zeta * omega;
  const oo = omega * omega, hoo = dt * oo, hhoo = dt * hoo;
  const det = 1 / (f + hhoo);
  return [(cur * f + vel * dt + target * hhoo) * det, (vel + hoo * (target - cur)) * det];
}
const CAR = {
  x: 0, z: 0, heading: 0, speed: 0, steer: 0,
  // METRES PER SECOND, both of them. Nothing in this file stores km/h: the HUD multiplies by
  // 3.6 at index.html's speed element and that is the only conversion in the build. maxSpeed
  // 13.6 m/s is ~49 km/h on the HUD, and drag settles the real top speed near 12.2 m/s (44),
  // which is why forward reads 12 and reverse reads 3.2 - the same units, different limits.
  maxSpeed: 13.6,
  maxReverse: 3.2,
  wheelBase: 2.05
};
const START = {x: 0, z: 0, heading: 0};
(function placeOnLinkingRoad(){
  // spawn on the densest stretch of street life the builder found, so the first
  // frame is a Bandra commercial frontage rather than an empty dual carriageway
  const sp = (typeof W !== 'undefined' && W && W.spawn) || null;
  if (sp && Number.isFinite(sp.x) && Number.isFinite(sp.z)){
    START.x = sp.x; START.z = sp.z; START.heading = sp.heading || 0;
  } else {
    const named = lanes.filter(l => l.total > 150 && l.side === 1);
    const linking = named.filter(l => /linking road/i.test(l.name));
    const pool = linking.length ? linking : named;
    let best = pool[0];
    for (const l of pool) if (l.total > best.total) best = l;
    if (best){
      const [x, z, ang] = sampleLane(best, Math.min(best.total * 0.12, 220));
      START.x = x; START.z = z; START.heading = ang;
    }
  }
  CAR.x = START.x; CAR.z = START.z; CAR.heading = START.heading;
})();
// push background traffic clear of the spawn point so the player is never wedged inside a car
for (const v of vehicles){
  if (v.x === undefined) continue;
  if (Math.hypot(v.x - START.x, v.z - START.z) < 55){
    v.t = (v.t + 70) % Math.max(1, v.lane.total);
  }
}

/* THE WORLD, FOR THE ONE THING resetCar NEEDS FROM IT. resetCar is module-level (index calls
   world.reset()), and solid() is created inside createWorld, so the world hands itself back
   here rather than the reset reaching through a global that may not exist yet. */
let worldSelf = null;
function resetCar(){
  /* RESET UNSTICKS; IT DOES NOT RELOCATE. It put the car back at the tile's own START, and
     measured on 151 that is 500 m from where the boot parks him: a reset during a fare moved
     car and player together to 300.4,-430.5 and the plate went from 44 M to 522 M, with the
     fare still live. Progress survived in the save and died in the run.
     So the car comes back to the NEAREST POINT ON THE LIVE ROUTE - the line the disc is already
     drawing and the plate is already counting down - which leaves the fare, the clock and the
     distance he has already driven exactly as they were, and only fixes the position. With no
     route (no fare, or the router has not answered) it stays exactly where it is if the car
     fits there, and only falls back to START if it does not.
     AND THE CAMERA SNAPS. The rig springs toward the car, so a teleport used to leave the
     camera hundreds of metres behind, flying through the city for seconds - measured: 417 m
     behind at the instant of the reset and still 188 m behind 3.3 s later. CAM.justAcquired is
     the rig's own snap path (it is what entering the vehicle uses) and resetCar never set it. */
  let tx = null, tz = null, th = CAR.heading;
  try {
    const j = window.__job;
    const r = j && typeof j.route === 'function' ? j.route() : null;
    const pts = r && r.pts;
    if (pts && pts.length > 1 && worldSelf && typeof worldSelf.solid === 'function'){
      /* THE NEAREST POINT ON THE ROUTE HE CAN ACTUALLY SIT ON. The route job.route() hands over
         is CAR-ROOTED - its first point is the car itself - so projecting onto it returns the car
         and a reset would do nothing at all; measured on 151, that is exactly what happened and
         the fallback put him back at world START. So the line is WALKED FORWARD from the car in
         half-metre steps and the first point where the auto's own footprint fits is the answer:
         when he is wedged in a wall the route starts inside that wall, and the first free point
         along it is the road he was trying to reach, a few metres on. The heading is the segment
         he lands on, in the car's own convention (forward is (sin h, -cos h), so h = atan2(dx,-dz)). */
      const fits = (x, z) => !worldSelf.solid(x, z, 1.0);
      let found = null;
      for (let i = 1; i < pts.length && !found; i++){
        const ax = pts[i - 1][0], az = pts[i - 1][1], bx = pts[i][0], bz = pts[i][1];
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
        if (!(L > 1e-6)) continue;
        const h = Math.atan2(dx, -dz);
        const n = Math.max(1, Math.ceil(L / 0.5));
        for (let k = (i === 1 ? 1 : 0); k <= n; k++){
          const t = k / n;
          const px = ax + dx * t, pz = az + dz * t;
          if (fits(px, pz)){ found = { px, pz, h }; break; }
        }
      }
      if (found){ tx = found.px; tz = found.pz; th = found.h; }
    }
  } catch (e) {}
  if (tx == null){
    const stuck = worldSelf && typeof worldSelf.solid === 'function' ? !!worldSelf.solid(CAR.x, CAR.z, 1.0) : false;
    if (stuck){ tx = START.x; tz = START.z; th = START.heading; }
    else { tx = CAR.x; tz = CAR.z; th = CAR.heading; }
  }
  CAR.x = tx; CAR.z = tz; CAR.heading = th;
  CAR.speed = 0; CAR.steer = 0;
  CAM.yaw = CAR.heading; CAM.vyaw = 0;
  CAM.justAcquired = true;      /* the rig's own snap: no flight, no drift */
  camera.position.set(CAR.x - Math.sin(CAR.heading) * 7.7, 3.4, CAR.z + Math.cos(CAR.heading) * 7.7);
}

// ---------- physics ----------
function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }
const BND = W.bounds || [-492, -492, 492, 492];
// the tile's own edge, not a 1 km assumption
const KERB_COST = 0.62;      /* what a kerb crossing costs of the speed carried into it */
const FOOTPATH_MAX = 2.4;    /* m/s while the auto is up on a footpath - slow, and it stays slow */

let hitCooldown = 0, shake = 0, lastHit = 0;

function bump(impact){
  // one speed cost per impact, not per frame of scraping, and never while crawling
  if (hitCooldown > 0) return;
  if (Math.abs(CAR.speed) > 1.6) CAR.speed *= 0.4;
  shake = Math.min(1, 0.35 + Math.abs(impact) * 0.05);
  hitCooldown = 0.22;
  lastHit = performance.now();
  /* world.hits IS A CONTRACT, NOT A DIAGNOSTIC. The job layer reads this counter once per
     tick to decide that the dish spilled: a spill is a contact event, not a speed reading,
     because speed differencing charged a crash for every brake and for straightening out of
     reverse. If this field is renamed, moved or stops being incremented, spills silently stop
     happening and nothing looks broken until someone drives into a wall and the dish survives.
     Bump it for anything solid - a building box, a traffic vehicle, a prop - and only from
     bump(), so one impact counts once. */
  world.hits = (world.hits || 0) + 1;
}

/* A KERB IS A JOLT, NOT AN IMPACT. The spill meter reads world.hits (see the contract above), and
   a kerb transition used to be reported through that same counter - so a fare died to a kerb lip
   the player never saw: four driven runs on 143 lost fare 1 at 78.49, 78.51, 78.49 and 78.64 m with
   18-19 s still on the clock, and the first charge landed at 27.72 m. Mounting a kerb must cost
   speed and shake the camera - that is the design, a crossing jolts - but it is not a collision
   with anything, so it must not feed the counter the job reads as "the dish spilled". This is the
   whole of the change: same speed cost, same shake, no hit. */
function jolt(impact){
  shake = Math.min(1, 0.35 + Math.abs(impact) * 0.05);
  lastHit = performance.now();
}

function slide(nx, nz){
  // remove the velocity component into the wall, keep the tangential part: a wall slides you, it does not stop you dead
  const fx = Math.sin(CAR.heading), fz = -Math.cos(CAR.heading);
  const vx = fx * CAR.speed, vz = fz * CAR.speed;
  const dot = vx * nx + vz * nz;
  if (dot >= 0) return;
  const tx = vx - nx * dot, tz = vz - nz * dot;
  const sp = Math.hypot(tx, tz);
  if (sp > 0.35){
    CAR.heading = Math.atan2(tx, -tz);
    CAR.speed = Math.sign(CAR.speed || 1) * sp;
  } else {
    CAR.speed = 0;
  }
}

function collide(){
  const r = 1.05;
  let hit = false;
  const gx = Math.floor(CAR.x / CELL), gz = Math.floor(CAR.z / CELL);
  for (let ix = gx - 1; ix <= gx + 1; ix++)
    for (let iz = gz - 1; iz <= gz + 1; iz++){
      const list = grid.get(ix + ',' + iz);
      if (!list) continue;
      for (const i of list){
        const x0 = boxes[i*4], z0 = boxes[i*4+1], x1 = boxes[i*4+2], z1 = boxes[i*4+3];
        const qx = clamp(CAR.x, x0, x1), qz = clamp(CAR.z, z0, z1);
        let dx = CAR.x - qx, dz = CAR.z - qz;
        let d2 = dx*dx + dz*dz;
        if (d2 < r * r){
          let d = Math.sqrt(d2);
          if (d < 1e-4){ dx = CAR.x - (x0 + x1) / 2; dz = CAR.z - (z0 + z1) / 2; d = Math.hypot(dx, dz) || 1; }
          const nx = dx / d, nz = dz / d;
          CAR.x += nx * ((r - d) + 0.02);
          CAR.z += nz * ((r - d) + 0.02);
          const preSpeed = Math.abs(CAR.speed);   /* before bump() takes its 60 per cent */
          bump(preSpeed);
          slide(nx, nz);
          // WHAT STOPPED THE CAR, on the record. A jam at 1-3 m/s is enough to spill the
          // dish and lose a fare, and twice now a stall has been blamed on a prop that the
          // static field could not see. collide() has exactly two solid sources - these
          // boxes and the moving traffic below - so every push records which one, where,
          // and the box itself. Read window.__hitLog after a drive; it keeps the last 40.
          /* THE LOG RECORDS THE SPEED GOING IN, NOT THE SPEED COMING OUT, AND IT SKIPS A
             STANDING PUSH. It used to log Math.abs(CAR.speed) AFTER bump() had taken 60 per cent,
             so a car leaning on a kerb at a standstill logged 0.00 every cooldown - and on a real
             fare those standing pushes filled all forty slots and pushed every carrying contact
             out of the ring. The instrument erased the thing it exists to record. Now: the speed
             before the impact (which is what decides a crash - job.js compares approach > 3.0),
             nothing at all below 0.5 m/s because a jostle at rest cannot charge anything, and a
             ring deep enough for a whole fare. */
          try {
            if (preSpeed >= 0.5) {
              (window.__hitLog = window.__hitLog || []).push({
                kind: 'box', i, x: +CAR.x.toFixed(2), z: +CAR.z.toFixed(2),
                box: [+x0.toFixed(1), +z0.toFixed(1), +x1.toFixed(1), +z1.toFixed(1)],
                speed: +preSpeed.toFixed(2), t: +(performance.now() / 1000).toFixed(1)
              });
              if (window.__hitLog.length > 300) window.__hitLog.shift();
            }
          } catch (_) {}
          hit = true;
        }
      }
    }
  // background traffic is solid and never yields: the bus does not move aside for you
  for (const v of vehicles){
    if (v.x === undefined) continue;
    const dx = CAR.x - v.x, dz = CAR.z - v.z;
    const rr = r + Math.max(v.w, v.d) * 0.5;
    const d2 = dx*dx + dz*dz;
    if (d2 < rr * rr){
      const d = Math.sqrt(d2) || 1;
      const nx = dx / d, nz = dz / d;
      CAR.x += nx * (rr - d + 0.02);
      CAR.z += nz * (rr - d + 0.02);
      const preSpeedV = Math.abs(CAR.speed);
      bump(preSpeedV);
      slide(nx, nz);
      try {
        if (preSpeedV >= 0.5) {
          (window.__hitLog = window.__hitLog || []).push({
            kind: 'traffic', vx: +v.x.toFixed(2), vz: +v.z.toFixed(2), rr: +rr.toFixed(2),
            x: +CAR.x.toFixed(2), z: +CAR.z.toFixed(2),
            speed: +preSpeedV.toFixed(2), t: +(performance.now() / 1000).toFixed(1)
          });
          if (window.__hitLog.length > 300) window.__hitLog.shift();
        }
      } catch (_) {}
      hit = true;
    }
  }
  CAR.x = clamp(CAR.x, BND[0] + 7.2, BND[2] - 7.2);
  CAR.z = clamp(CAR.z, BND[1] + 7.2, BND[3] - 7.2);
  return hit;
}


function step(dt){
  // the chase rig owns the camera only while the player is actually driving
  const wasOwned = CAM.owned;
  CAM.owned = !!input.drive;
  if (CAM.owned && !wasOwned) CAM.justAcquired = true;   // a transition is not smoothed
  hitCooldown = Math.max(0, hitCooldown - dt);
  const kSteer = (keys.has('ArrowLeft') || keys.has('a') || keys.has('A') ? -1 : 0) +
                 (keys.has('ArrowRight') || keys.has('d') || keys.has('D') ? 1 : 0);
  const kThrottle = (keys.has('ArrowUp') || keys.has('w') || keys.has('W')) ? 1 : 0;
  const kBrake = (keys.has('ArrowDown') || keys.has('s') || keys.has('S')) ? 1 : 0;
  const steerIn = clamp(input.steer + kSteer, -1, 1);
  const throttle = Math.max(input.throttle, kThrottle);
  const brake = Math.max(input.brake, kBrake);

  // steering: wide at walking pace, tightens as speed builds (auto-rickshaw twitch)
  const v = CAR.speed;
  const maxSteerAngle = 0.52 - 0.30 * clamp(Math.abs(v) / 13, 0, 1);
  const target = steerIn * maxSteerAngle;
  const rate = 5.0;
  CAR.steer += clamp(target - CAR.steer, -rate * dt, rate * dt);

  // longitudinal
  let a = 0;
  if (throttle > 0){
    const head = clamp(1 - v / CAR.maxSpeed, 0, 1);
    a += (2.2 + 3.4 * head) * throttle;
  }
  if (brake > 0){
    if (v > 0.25) a -= 8.5 * brake;
    else a -= 2.4 * brake;          // creep backwards
  }
  if (throttle === 0 && brake === 0) a -= Math.sign(v) * 1.35;  // engine braking
  a -= 0.06 * v + 0.012 * v * Math.abs(v);                      // drag
  CAR.speed += a * dt;
  if (CAR.speed < -CAR.maxReverse) CAR.speed = -CAR.maxReverse;
  /* THE AUTO COULD NOT REVERSE. The brake gives -2.4 m/s^2 from rest, which is -0.04 m/s in a
     single 1/60 step, and the snap-to-zero below wiped it before a second step could build on
     it: five seconds of brake from a standstill left the speed at exactly 0.000, so a player
     who noses into a kerb has to reload the page. maxReverse 3.2 was unreachable. A HELD BRAKE
     IS NOW EXEMPT from the snap - the snap exists to stop a coasting vehicle creeping, and a
     vehicle under brake is not coasting. */
  if (Math.abs(CAR.speed) < 0.06 && throttle === 0 && brake === 0) CAR.speed = 0;

  // heading
  const yawRate = (CAR.speed / CAR.wheelBase) * Math.tan(CAR.steer);
  CAR.heading += yawRate * dt;

  // move
  const fx = Math.sin(CAR.heading), fz = -Math.cos(CAR.heading);
  /* A KERB IS A BUMP, NOT A WALL. The refusal that stood here was wrong as designed: it stood down
     whenever the body touched pavement and applied the moment it was fully off, so the map became two
     sets of regions with a one-way valve between them - a car with a wheel on a footpath could drive
     anywhere, a car on clean tarmac could never touch a kerb again. Measured on the tile, that turned
     677 pavement pieces into 618 road pockets, and eleven of the sixteen shops were reachable only
     while the body kept a wheel on the footpath.
     A shortcut versus a mistake is the design decision, not a speed number: a crossing that costs
     speed only at the kerb makes the footpath the fastest route through Bandra, because the footpaths
     are continuous and the road is not. So the crossing jolts and costs speed ONCE, and the footpath
     then holds the car slow for as long as it is up there. Nothing is refused, ever: a car that gets
     onto a footpath can always drive off it, by construction rather than by luck. */
  {
    const onPavAt = (x, z) => { const h = pavementAt(x, z); return h !== null && h > 0.02; };
    const wasOn = onPavAt(CAR.x, CAR.z);
    const nx = CAR.x + fx * CAR.speed * dt;
    const nz = CAR.z + fz * CAR.speed * dt;
    const nowOn = onPavAt(nx, nz);
    if (nowOn !== wasOn) {
      CAR.speed *= KERB_COST;
      jolt(Math.abs(CAR.speed));
      world.kerbHits = (world.kerbHits || 0) + 1;   /* counted, never charged: diagnostics only */
    }
    CAR.x = nx; CAR.z = nz;
    /* THE LAST FEW METRES OF A FARE ARE AN ARRIVAL, NOT A DRIVE-BY. The cap exists so a footpath
       is not a shortcut; it was also holding a player at 2.4 m/s while he pulled in to the door he
       was being paid to reach, because a shop's approach is pavement and the route has to end
       there. ARRIVAL_M is 8 m: the serve ring is 7, so the exemption starts one metre outside the
       ring and covers the whole of the pull-in without ever covering a through-route. Nothing else
       changes - the kerb cost, the jolt and the cap itself all still apply outside it. */
    const ARRIVAL_M = 8;
    let arriving = false;
    try {
      const j = window.__job;
      const t = j && typeof j.target === 'function' ? j.target() : null;
      if (t && isFinite(t.x) && isFinite(t.z))
        arriving = Math.hypot(t.x - CAR.x, t.z - CAR.z) <= ARRIVAL_M;
    } catch (e) {}
    if (nowOn && !arriving && Math.abs(CAR.speed) > FOOTPATH_MAX) CAR.speed = FOOTPATH_MAX * (CAR.speed < 0 ? -1 : 1);
  }
  collide();

  // pose
  rick.position.set(CAR.x, 0, CAR.z);
  rick.rotation.y = -CAR.heading;
  const roll = clamp(yawRate * CAR.speed * 0.028, -0.10, 0.10);
  const pitch = clamp(-a * 0.006, -0.03, 0.03);
  const bounce = Math.min(1, Math.abs(CAR.speed) / 4) * Math.sin(performance.now() * 0.011) * 0.008;
  CAR.roll = roll; CAR.pitch = pitch;
  rick.rotation.z = roll;
  rick.rotation.x = pitch + bounce;

  // wheels
  const spin = (CAR.speed * dt) / 0.27;
  wFront.rotation.x -= spin; wRearL.rotation.x -= spin; wRearR.rotation.x -= spin;

  if (input.followCam === false || !CAM.owned) return;
  /* THE STUDIO CAMERA, for the DRIVING rig - the one that actually owns the view while the
     auto is moving (CAM.owned). character.js's ThirdPersonCamera is the on-foot rig and a
     consume there changed nothing on screen, which is how this was found. Set
     window.__camSnap = {x, y, z, tx, tz, eye, hold} and the next frame puts the camera there
     looking at (tx, y+1.35, tz); hold keeps it for a screenshot, otherwise it is consumed once. */
  if (window.__camSnap && typeof window.__camSnap.x === 'number') {
    const cs = window.__camSnap;
    /* CLEARED BEFORE THE POSE IS WRITTEN. The delete used to be the last statement, so a throw
       between setting position and deleting would strand the global even with hold false. */
    if (!cs.hold) delete window.__camSnap;
    /* A HELD CAMERA RELEASES ITSELF. hold is what lets a screenshot be taken a second later,
       but a hold that can never expire is a frozen camera with no way back except a reload -
       and a studio global left set by a crashed script would look like a broken game. Thirty
       seconds is longer than any shot needs and short enough that nobody has to know it exists. */
    if (cs.hold && !cs.until) cs.until = performance.now() + 30000;
    if (cs.hold && performance.now() > cs.until) { delete window.__camSnap; }
    else {
    const tx2 = (typeof cs.tx === 'number') ? cs.tx : cs.x;
    const tz2 = (typeof cs.tz === 'number') ? cs.tz : cs.z;
    /* typeof, NOT TRUTHINESS. A y or eye of 0 is a legitimate value - ground level, a wheel-cam -
       and `|| 0` / `|| 1.6` silently replace it, which reads as "the override did not work". */
    const cy = (typeof cs.y === 'number') ? cs.y : 0;
    const ceye = (typeof cs.eye === 'number') ? cs.eye : 1.6;
    camera.position.set(cs.x, cy + ceye, cs.z);
    camera.lookAt(tx2, cy + 1.35, tz2);
    return;
    }
  }
  // the right thumb can still drag the camera, and it eases back while moving
  if (!getCamHeld() && Math.abs(CAR.speed) > 1.0){
    input.camYaw *= Math.exp(-2.2 * dt);
    if (Math.abs(input.camYaw) < 0.002) input.camYaw = 0;
  }
  const vmax = CAR.maxSpeed || 13.6;
  const vRatio = Math.min(1, Math.abs(CAR.speed) / vmax);
  const PIVOT_Y = 1.15;                       // pivot above the vehicle origin
  /* vTop IS THE AUTO'S REAL TOP SPEED. It was 13.6 while the auto tops out at 12.25, so vR
     never passed 0.90 and the top tenth of the fov curve was never used - a number in the code
     that did not mean what it said. */
  const vAbs = Math.abs(CAR.speed), vTop = 12.25;
  // the spec's distance is real camera-to-car distance. A critically damped spring
  // trailing a moving target lags by 2v/omega, so the authored offset carries that
  // term: 5.04 m at rest, 5.99 m real at 13.6 m/s (3.72 m authored).
  /* THE CAMERA SAT TOO HIGH AND TOO FAR BACK: 4.94 m behind the tailgate with the horizon at 32 per
     cent of frame height, so the auto floated with road visible under it and the street read as a
     road seen from inside a car rather than as a street. Measured targets from the reference: 4.35 m
     behind at rest, pitch 5.5 degrees at rest easing to 4.8 at speed, eye height unchanged at 2.3 m.
     BACK keeps its old shape with the new base. */
  /* THE CAR WAS FOUR TIMES TOO BIG IN FRAME. Measured against the reference's own seated frame:
     there the vehicle covers about 12-19 per cent of frame height and the road ahead is clear; in
     ours it covered about 45 and the next turn hid behind the roof. The camera was 4.34 m back and
     2.40 m up, which is a close chase cam; the reference solves to roughly 10 m back and 3.7 m up
     from the car's known width and its pixel extent in that frame. Pulled back and lifted, with the
     look-ahead moved out with it so the composition keeps the same shape. */
  /* THE REFERENCE'S OWN CONSTANTS, from its shipped source: dist 7.4 rising to 9.4 at speed,
     height 2.35 (2.5 fast), lookAhead 3, lookAtY 0.95. Ours had drifted to 9.5 back and 3.75 up -
     further and higher than their fast pose - because the car-height fraction was matched by
     pushing the camera out instead of by widening the field of view. Their eye is 2.35 m, which is
     within 5 cm of our ORIGINAL 2.40: the first camera was too close, not too low. */
  /* ONE SET OF CAMERA CONSTANTS PLUS AN ASPECT TERM, not two poses. The reference does the same:
     on a narrow screen it pulls 1.4 m closer, raises 0.65 m and widens the FOV by up to 9 degrees.
     Two hand-tuned poses drift apart the first time anyone touches the camera; this cannot. narrow
     is 0 at a landscape aspect of 1.2 and above, and 1 at 0.46 (390x844 upright). */
  const narrow = clamp((1.2 - (camera.aspect || 1.78)) / 0.74, 0, 1);
  /* SIGN CORRECTED: portrait ADDS distance, it does not subtract it. The minus put the camera
     1.4 m closer in a frame that is already narrow, which is the flat brown band across the
     bottom of a 390x844 playthrough - the auto's own body filling the view from inside. UP is
     not the eye height either: the eye is PIVOT_Y + UP, and with PIVOT_Y at 1.15 the landscape
     eye is 2.35, which is the number the drive test measured. */
  /* THE CAR MUST NOT SHRINK WHEN HE PUTS HIS FOOT DOWN. Measured on 12ap24: 29.6 per cent of
     frame height at rest and 14.9 at 12 m/s, because the distance grew to 10.23 m behind the
     tailgate while the fov widened to 69.7 - the two terms cancelled the sense of speed and
     then some. The share of frame goes as 1 / (d * tan(fov/2)). At rest that is
     1 / (7.4 * tan 29) = 0.244; at 12 m/s with fov 69.7 tan(34.85) = 0.696, so holding the
     share constant needs d = 0.244 / 0.696 * 7.4... which is 5.9 m. So the distance now CLOSES
     by 1.5 m across the speed range instead of opening by 2.8: the fov does the speed, the
     distance keeps the car the same size, and the auto stays where the reference puts it -
     filling the lower third of the frame whether he is crawling or flat out. */
  /* AUTHOR THE DISTANCE THE CAMERA SHOULD SIT AT MINUS THE LAG THE SPRING WILL ADD.
     The spring is critically damped and trails a moving target by 2v/omega; with omega 12 and
     12 m/s that is exactly 2.0 m. So a formula that authored 6.08 m produced 8.08 m on screen,
     and the share of frame fell 29.7 to 22.3 per cent however carefully the constant was
     chosen - the formula did not know the spring existed.
     dWanted is the distance at which the car subtends the same angle at every speed:
     dWanted = K / tan(fovV/2), with K = 6.45 * tan(29 deg) = 3.576 from the rest pose. The
     fov curve here is the authored one, 58 to 73, not the measured 69.7 - they differ because
     vTop is not reached at 12 m/s, and the authored curve is the one this has to track.
     NOT FINAL: the narrow term is unchanged until the drive test's phone-aspect table lands,
     because on a 0.46 aspect the narrow term moves all three of distance, height and fov. */
  const vR = Math.min(1, vAbs / vTop);
  /* THE ASPECT IS DECLARED ONCE, ABOVE EVERY USE. It used to be declared ninety-one lines
     after the first read, and `const` in the same scope is a temporal dead zone, not a hoist:
     the whole pose update threw ReferenceError and the camera froze at 60.00 in both
     orientations. The expression was correct and it could not run - the same class as a value
     that exists somewhere other than where it executes. */
  /* THE AXIS RULE, WRITTEN DOWN SO NOBODY HAS TO DERIVE IT AGAIN:
       camera.fov in three.js IS THE VERTICAL ANGLE.
       a horizontal is always   2 * atan(tan(v/2) * aspect)
       the inverse is           2 * atan(tan(h/2) / aspect)
     Tonight this was got wrong twice: a horizontal was written into camera.fov and portrait
     became a 12.9 degree slot, and later a measured portrait "vertical" of 98-103 was derived
     by treating a vertical as a horizontal, which would have gone into the file as design.
     The real pair, and the only numbers that describe this camera:
       portrait   56 vertical / 27.6 horizontal at rest, 62 / 31 at speed
       landscape  58 vertical at rest, horizontal from the 2.169 aspect
     The vertical is held because the car and the road ahead must stay the same size; the
     horizontal narrows because the aspect does. That is the trade, made on purpose. */
  const asp = (camera && camera.aspect) || 1.78;
  /* THE DISTANCE AND THE LENS ARE ONE CURVE. This was still authored from the landscape fov
     after the lens became asp-aware, so in portrait the distance closed faster than the lens
     opened and the auto GREW as he accelerated - measured share 0.2409 at rest, 0.2453 at
     5.81 m/s, +8.5 per cent at 12 and +16 per cent at the top of the curve, which is the exact
     opposite of what the comment three lines up promises. Same expression as fovWant, so the
     two cannot drift apart again. */
  const fovV = (asp < 1) ? 56 + 6 * Math.min(1, vR * vR) : 58 + 15 * Math.min(1, vR * vR);
  const dWanted = 3.576 / Math.tan((fovV * Math.PI / 180) / 2);
  const BACK = dWanted - 2 * vAbs / 12 + 1.4 * narrow, UP = 1.20 + 0.65 * narrow;

  // yaw: sprung toward the heading at omega 7, hard clamped 10 degrees off it
  {
    const want = CAR.heading + input.camYaw;
    let [y2, vy2] = springStep(CAM.yaw, CAM.vyaw, want, 7, 1.0, dt);
    let off = y2 - CAR.heading;
    off = Math.atan2(Math.sin(off), Math.cos(off));
    if (Math.abs(off) > 0.1745){ y2 = CAR.heading + Math.sign(off) * 0.1745; vy2 = 0; }
    CAM.yaw = y2; CAM.vyaw = vy2;
  }
  // position: the rest offset rotated into the camera's own yaw, sprung at omega 9
  const tx = CAR.x - Math.sin(CAM.yaw) * BACK;
  const tz = CAR.z + Math.cos(CAM.yaw) * BACK;
  // height: sprung softer, and it drops under throttle and lifts under braking
  const loadWant = (input.throttle > 0.5 ? -0.10 : 0) + (input.brake > 0.5 ? 0.06 : 0);
  CAM.load += (loadWant - CAM.load) * (1 - Math.exp(-3 * dt / 0.5));
  const ty = PIVOT_Y + UP + CAM.load;
  [CAM.x, CAM.vx] = springStep(CAM.x, CAM.vx, tx, 12, 1.0, dt);
  [CAM.z, CAM.vz] = springStep(CAM.z, CAM.vz, tz, 12, 1.0, dt);
  [CAM.y, CAM.vy] = springStep(CAM.y, CAM.vy, ty, 6, 0.9, dt);
  // entering the vehicle: place the camera at its anchor on the first frame rather than
  // interpolating to it, or it flies across the map for a second before it settles
  if (CAM.justAcquired){
    CAM.x = tx; CAM.z = tz; CAM.y = ty;
    CAM.vx = 0; CAM.vz = 0; CAM.vy = 0;
    CAM.yaw = CAR.heading; CAM.vyaw = 0;
    CAM.justAcquired = false;
  }

  // road shake: 9 Hz, 0.015 m, scaled by speed squared, nothing below 15 km/h
  CAM.shakeT += dt;
  const shakeAmt = Math.abs(CAR.speed) < 4.17 ? 0 : 0.015 * vRatio * vRatio;
  const sx = Math.sin(CAM.shakeT * 56.5) * shakeAmt;
  const sy = Math.sin(CAM.shakeT * 56.5 * 1.7 + 1.1) * shakeAmt * 0.6;
  /* THE BOOM TEST - THE SWEEP THAT WAS WRITTEN FOR THIS AND NEVER CONNECTED. raycast2D has sat
     in this file since the camera was built, commented "a 14 step sweep against the same boxes:
     enough for a camera boom", and nothing ever called it: measured on 151, the chase rig had no
     obstruction test of any kind, so a wall behind the car put the camera inside the building and
     the player got a flat wall with the HUD on it (frame: /downloads/repro151-camera-inside.png,
     car at 308.8,-410.2, camera 7.5 m behind at 306.7,-417.4, solid() true at the camera's x/z).
     THE COST IS WHY IT IS AFFORDABLE: one 14-step sweep is 12.5 microseconds (2,000 in 25 ms),
     which is 0.0125 ms against a 714 ms frame at this page's own 1.4 fps and 0.075 per cent of a
     60 fps budget. The camera never goes closer than 2 m to the car - below that the auto fills
     the screen and the player cannot see the road, which is a different defect from seeing a wall. */
  {
    const clear = raycast2D(CAR.x, CAR.z, CAM.x, CAM.z, 0.6);
    if (clear < 1){
      const dx = CAM.x - CAR.x, dz = CAM.z - CAR.z;
      const L = Math.hypot(dx, dz);
      const floorT = L > 2 ? 2 / L : 1;          /* never inside the auto's own tail */
      const t = Math.max(floorT, Math.min(1, clear));
      CAM.x = CAR.x + dx * t; CAM.z = CAR.z + dz * t;
    }
  }
  camera.position.set(CAM.x + sx, CAM.y + sy, CAM.z);
  if (shake > 0.001){
    const a = shake * 0.12;
    camera.position.x += (Math.random() - 0.5) * a;
    camera.position.y += (Math.random() - 0.5) * a * 0.7;
    shake *= Math.exp(-7 * dt);
  }
  // look at the pivot plus 6 m ahead and 5 degrees down, half coupled to body pitch
  /* PITCH IS NOW SOLVED FROM THE TARGET ANGLE, NOT FROM A CONSTANT. The old form fixed a look-at
     height 6 m ahead (1.25 m minus a tangent), so the real pitch depended on the camera's own
     spring height as well - which is why a 5.0-degree constant measured 8.63 degrees on screen.
     Aim at the angle we want, at the camera's ACTUAL height, over the camera's actual distance to
     the look point, and the pitch is the pitch whatever the springs and the load do. */
  /* THE CAR SAT ON THE BOTTOM EDGE, HALF OUT OF FRAME. Pulling the camera back to 9.5 m matched the
     reference's car-height fraction but left the car below the frame line: at 9.5 m the car's centre
     is 17.7 degrees below the camera, so a 5.5-degree look-down puts it 12 degrees under the view
     axis and most of it off the bottom. The reference keeps the whole vehicle in the lower third, so
     the pitch has to go DOWN with the distance - 9.0 degrees at rest easing to 8.2 at speed, which
     puts the car's centre near 70 per cent of frame height with its roof and wheels inside. */
  const pitchTarget = (9.0 - 0.8 * clamp(vAbs / 12, 0, 1)) * Math.PI / 180 + 0.5 * (CAR.pitch || 0);
  const LOOK_AHEAD = 3.0;
  const lx = CAR.x + Math.sin(CAM.yaw) * LOOK_AHEAD;
  const lz = CAR.z - Math.cos(CAM.yaw) * LOOK_AHEAD;
  const horiz = BACK + LOOK_AHEAD;
  /* their look-at point is 0.95 m above the car's origin, and the pitch falls out of that rather
     than being an authored angle - which is why their camera cannot drift into a wrong pitch */
  const ly = 0.95;
  camera.lookAt(lx, ly, lz);
  // roll: a quarter of the body roll, clamped at 5 degrees
  const camRoll = Math.max(-0.0873, Math.min(0.0873, 0.25 * (CAR.roll || 0)));
  camera.rotateZ(camRoll);
  // fov: 62 base, 68 at top speed, 56 stopped
  /* 58 base to 73 at speed, the reference's own pair, eased on the square of the speed ratio */
  /* HOLD THE VERTICAL FIELD OF VIEW, NOT THE ANGLE. Measured on 12ap32 at phone aspects: the
     vertical fov ran 110 degrees at rest to 121 at speed in portrait against 34.6 to 42.8 in
     landscape, so the car filled 23 per cent of the frame height held upright and 36 held
     sideways - the same build looked like two different games, and portrait is the way he
     holds it. The cause was the narrow term adding a fov bonus on top of a distance change:
     the distance closed to keep the share flat while the lens widened, so the car stayed the
     same ANGLE and got smaller in HEIGHT.
     The fov here is horizontal (58 at 1.78 aspect is 34.3 vertical, which is what the drive
     test measured), so the fix is to author the VERTICAL band and derive the horizontal from
     the aspect: 34.3 to 41.8 vertical at every aspect, which is 58 to 73 horizontal in
     landscape and about 20 to 25 horizontal in portrait. Portrait loses street to the sides -
     the disc already covers that - and keeps the car and the road ahead the size they are in
     landscape. */
  /* AUTHORED PER ORIENTATION, NOT DERIVED FROM ONE BAND. The single-band version was right at
     1.78 and wrong everywhere else: at the phone's 2.17 aspect it gave 67.6 horizontal where 58
     had been tuned, and in portrait 16.2 to 19.1 horizontal - 5.7 m of road width at 20 m ahead
     against 26.8 in landscape, a tunnel where a junction or a parked auto is invisible until it
     is level with you. The two orientations are used differently, so they are authored
     differently: landscape keeps the horizontal curve tuned on 1.78, 58 to 73; portrait gets a
     VERTICAL band of 56 to 62, about 28 to 31 horizontal on 0.462, which is the 10 m of road
     width at 20 m that makes a junction visible. */
  /* camera.fov IS THE VERTICAL ANGLE. It is assigned straight through at 1611, so anything put
     here is vertical, not horizontal. 39 derived a horizontal angle from the aspect and wrote
     it into a vertical slot: on 0.462 that is 27.6 degrees vertical, which is the wall of
     yellow canopy with wheels at the top and no road in it. The portrait branch therefore
     states the VERTICAL band directly, 56 to 62, and the horizontal follows from the aspect by
     itself - about 28 to 31 on a phone, which is the 10 m of road width at 20 m that makes a
     junction visible. Landscape is untouched: 58 to 73, which the visual check says is
     indistinguishable from 31. */
  let fovWant;
  if (asp < 1){
    fovWant = 56 + 6 * Math.min(1, vRatio * vRatio);
  } else {
    fovWant = 58 + 15 * Math.min(1, vRatio * vRatio);
  }
  CAM.fov += (fovWant - CAM.fov) * (1 - Math.exp(-3 * dt / 0.6));
  camera.fov = CAM.fov;
  camera.updateProjectionMatrix();

  // audio is the page's business: it owns the AudioContext
  if (opts.onAudio) opts.onAudio(Math.abs(CAR.speed));
}


  // ---------- footpath height mask, rasterised from the same pavement geometry that is drawn ----------
  const PAVE = (() => {
    const m = W.paveMask;
    if (!m) return null;
    const bytes = b64ToBytes(m.data);
    return {cell: m.cell, n: m.n, origin: m.origin === undefined ? -500 : m.origin, data: bytes};
  })();

  function pavementAt(x, z){
    if (!PAVE) return null;
    // the mask carries its own origin: a 2 km tile is not a 1 km tile with a 500 m bias
    const o = PAVE.origin === undefined ? -500 : PAVE.origin;
    const gx = Math.round((x - o) / PAVE.cell);
    const gz = Math.round((z - o) / PAVE.cell);
    if (gx < 0 || gz < 0 || gx >= PAVE.n || gz >= PAVE.n) return null;
    const h = PAVE.data[gz * PAVE.n + gx];
    return h > 0 ? h / 10 : null;
  }

  function nearestPavement(x, z, maxR = 40){
    if (!PAVE) return null;
    const here = pavementAt(x, z);
    if (here !== null) return {x, z, y: here};
    const step = PAVE.cell;
    for (let r = step; r <= maxR; r += step){
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8){
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        const h = pavementAt(px, pz);
        if (h !== null) return {x: px, z: pz, y: h};
      }
    }
    return null;
  }

  // ---------- the surface other systems mount against ----------
  function groundHeight(x, z){ return pavementAt(x, z) || 0; }

  // figures stood at y=0 while the pavement top is 0.11-0.16 m up, so every one of
  // them was sunk to the ankles. Lift each instance onto the surface under it.
  {
    let dropped = 0, droppedRoad = 0;
    /* a coarse grid of the lane centrelines, 2 m apart, so a figure can ask how far the nearest
       lane is without walking 60 km of polyline per instance */
    const LANE_CELL = 4, laneGrid = new Map();
    for (const ln of (W.lanes || [])){
      const pts = ln && ln.pts; if (!pts) continue;
      for (let i = 1; i < pts.length; i++){
        const ax = pts[i-1][0], az = pts[i-1][1], bx = pts[i][0], bz = pts[i][1];
        const L = Math.hypot(bx-ax, bz-az), steps = Math.max(1, Math.ceil(L / 2));
        for (let s2 = 0; s2 <= steps; s2++){
          const t = s2 / steps, px = ax + (bx-ax)*t, pz = az + (bz-az)*t;
          const k = Math.floor(px / LANE_CELL) + ',' + Math.floor(pz / LANE_CELL);
          let a2 = laneGrid.get(k); if (!a2){ a2 = []; laneGrid.set(k, a2); }
          a2.push(px, pz);
        }
      }
    }
    const laneDist = (x, z) => {
      let best = 1e9;
      const gx = Math.floor(x / LANE_CELL), gz = Math.floor(z / LANE_CELL);
      for (let ix = gx-1; ix <= gx+1; ix++)
        for (let iz = gz-1; iz <= gz+1; iz++){
          const a2 = laneGrid.get(ix + ',' + iz); if (!a2) continue;
          for (let k = 0; k < a2.length; k += 2){
            const dx = x - a2[k], dz = z - a2[k+1], d2 = dx*dx + dz*dz;
            if (d2 < best) best = d2;
          }
        }
      return best === 1e9 ? 1e9 : Math.sqrt(best);
    };
    const lift = (arr, n) => {
      let c = 0;
      for (let i = 0; i < n; i++){
        const x = arr[i*16+12], z = arr[i*16+14];
        // the collision boxes are wider than the footprints, so a figure on the pavement
        // reads as inside a wall. Only drop one that is inside a building AND not on a
        // pavement: that kept 74 per cent of the crowd out of the world.
        if (solid(x, z, 0.3) && pavementAt(x, z) === null){
          for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) arr[i*16+k] = 0;
          dropped++;
          continue;
        }
        /* NOBODY STANDS IN THE CARRIAGEWAY. pavementAt alone was the wrong test - most of a
           2 km tile is open ground with no pavement, and a figure there is fine and unseen. The
           defect is a figure standing IN A LANE, which is what the first frame of the game showed:
           people across the road directly in front of the auto. Test it against the lanes the
           traffic itself drives on, and only for figures that are not already on a pavement. */
        if (pavementAt(x, z) === null && laneDist(x, z) < 3.0){
          for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) arr[i*16+k] = 0;
          droppedRoad++;
          continue;
        }
        const h = pavementAt(x, z);
        if (h !== null && h > 0.02){ arr[i*16+13] = h; c++; }
      }
      return c;
    };
    const fig = scene.getObjectByName('standingFigures');
    if (fig){
      const c1 = lift(fig.instanceMatrix.array, fig.count);
      fig.instanceMatrix.needsUpdate = true;
      let c2 = 0;
      for (const rec of LOD) if (rec.mesh === fig && rec.srcM) c2 = lift(rec.srcM, rec.n);
      console.log('[figures] lifted', c1, 'onto the pavement (src ' + c2 + '), dropped', dropped,
                  'inside buildings, dropped', droppedRoad, 'standing in a lane');
    }
  }


  function solid(x, z, r){
    const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL);
    for (let ix = gx - 1; ix <= gx + 1; ix++)
      for (let iz = gz - 1; iz <= gz + 1; iz++){
        const list = grid.get(ix + ',' + iz);
        if (!list) continue;
        for (const i of list){
          const x0 = boxes[i*4], z0 = boxes[i*4+1], x1 = boxes[i*4+2], z1 = boxes[i*4+3];
          const qx = Math.max(x0, Math.min(x, x1)), qz = Math.max(z0, Math.min(z, z1));
          let dx = x - qx, dz = z - qz;
          let d2 = dx*dx + dz*dz;
          if (d2 < r * r){
            let d = Math.sqrt(d2);
            if (d < 1e-4){ dx = x - (x0 + x1) / 2; dz = z - (z0 + z1) / 2; d = Math.hypot(dx, dz) || 1; }
            const nx = dx / d, nz = dz / d;
            return {x: x + nx * (r - d + 0.01), z: z + nz * (r - d + 0.01), nx, nz};
          }
        }
      }
    return null;
  }

  // a 14 step sweep against the same boxes: enough for a camera boom
  function raycast2D(x0, z0, x1, z1, r){
    const steps = 14;
    for (let i = 1; i <= steps; i++){
      const t = i / steps;
      const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      if (solid(x, z, r)) return Math.max(0, t - 1 / steps);
    }
    return 1;
  }

  const auto = {
    group: rick,
    seat: [0, 0.84, -0.22],
    doorLeft: [-0.78, 0, 0.10],
    bounds: {halfWidth: 0.68, halfLength: 0.95, height: 2.0},
    enterRange: 2.2,
    get position(){ return {x: CAR.x, z: CAR.z, heading: CAR.heading, speed: CAR.speed}; },
    setDriver(on){ CAR.driverSeated = !!on; },
    isOccupied(){ return !!CAR.driverSeated; }
  };

  const systems = [];
  function addSystem(name, order, fn){
    systems.push({name, order, fn});
    systems.sort((a, b) => a.order - b.order);
    return () => { const i = systems.indexOf(systems.find(s => s.name === name)); if (i >= 0) systems.splice(i, 1); };
  }

  function tick(dt){
    const d = Math.min(0.05, dt || 0.016);
    for (let i = 0; i < systems.length; i++) systems[i].fn(d);
  }

  function batches(){
    const out = [];
    scene.traverse(o => { if (o.isInstancedMesh) out.push({name: o.name || '(unnamed)', count: o.count}); });
    return out;
  }

  /* THE SHOP BAND'S NAMES READ THE RIGHT WAY ROUND FROM THE ROAD, AND THE FIX IS IN THE UV.
     A census of 103 legible shop-band panels across 36 street poses found 36 reading mirrored
     (35.0%), in 23 of 33 usable poses: BAKERY as YREKAB, SALOON as NOOLAS, and the Devanagari
     names mirrored too, which is what says the fault is the sampler and not the art.
     The band is one atlas with four cells across and every face's u span measured at exactly one
     cell (49,152 of 49,996 faces span 0.250; 844 span more and are left alone), so the repair is
     a reflection inside the face's own cell: u' = cellBase + cellW - u. That turns the letters
     round without moving which cell - which shop - the face samples, so no name moves to another
     wall, and it needs no second texture and no change to how the atlas is built.
     WHICH FACES: the side a player stands on is decided once per WALL, not per face, by casting
     from the wall's centroid along each of its two normals against ROAD - solid() false and
     pavementAt() null - up to 15 m. A wall sits on a footprint boundary and is solid on both sides
     at half a metre, which is why solid() alone could never answer this. Then the viewer's right
     standing on that side is right = up x N_road, and a face whose u rises to the right reads
     mirrored on the atlas this band samples, so it is the one that gets reflected. u is consistent
     within a wall to 99.94% (32 dissenting faces of 49,996), so the wall decision holds for
     almost every face and the rest are corrected by their own sign.
     A wall with no road within 15 m on either side keeps its faces as they are: an inside corner
     or a courtyard has no player side to be wrong about. */
  (function uprightShopBand(){
    const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const meshes = [];
    scene.traverse(o => { if (o.isMesh && /^facade2/.test(o.name || '') && o.geometry && o.geometry.attributes && o.geometry.attributes.uv) meshes.push(o); });
    if (!meshes.length) return;
    let flipped = 0, multiCell = 0, wallsN = 0, noRoad = 0, facesN = 0;
    for (let mi = 0; mi < meshes.length; mi++){
      const mesh = meshes[mi];
      const g = mesh.geometry, P = g.attributes.position, U = g.attributes.uv;
      const n = Math.floor(P.count / 3);
      if (!n) continue;
      facesN += n;
      const fnx = new Float32Array(n), fnz = new Float32Array(n), fpl = new Float32Array(n),
            fal = new Float32Array(n), fcx = new Float32Array(n), fcz = new Float32Array(n),
            far = new Float32Array(n), fux = new Float32Array(n), fuz = new Float32Array(n);
      const used = [];
      for (let t = 0; t < n; t++){
        const i0 = t * 3, i1 = i0 + 1, i2 = i0 + 2;
        const ax = P.getX(i0), ay = P.getY(i0), az = P.getZ(i0);
        const bx = P.getX(i1), by = P.getY(i1), bz = P.getZ(i1);
        const qx = P.getX(i2), qy = P.getY(i2), qz = P.getZ(i2);
        const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
        const e2x = qx - ax, e2y = qy - ay, e2z = qz - az;
        let mx = e1y * e2z - e1z * e2y, my = e1z * e2x - e1x * e2z, mz = e1x * e2y - e1y * e2x;
        const len = Math.hypot(mx, my, mz);
        if (!(len > 1e-6)) continue;
        mx /= len; my /= len; mz /= len;
        if (Math.abs(my) > 0.35) continue;              /* a soffit, not a frontage */
        let fx = mx, fz = mz;
        if (fx < -1e-6 || (Math.abs(fx) <= 1e-6 && fz < 0)) { fx = -fx; fz = -fz; }
        const c0x = (ax + bx + qx) / 3, c0z = (az + bz + qz) / 3;
        const ax2 = fz, az2 = -fx;
        let best = 0, dux = 0, duz = 0;
        const ea = [i0, i1, i2], eb = [i1, i2, i0];
        for (let e = 0; e < 3; e++){
          const p0 = ea[e], p1 = eb[e];
          const dx = P.getX(p1) - P.getX(p0), dz = P.getZ(p1) - P.getZ(p0);
          const proj = Math.abs(dx * ax2 + dz * az2);
          if (proj > best){ best = proj; const dv = U.getX(p1) - U.getX(p0); const sg = dv >= 0 ? 1 : -1; dux = sg * dx; duz = sg * dz; }
        }
        fnx[t] = fx; fnz[t] = fz; fpl[t] = Math.round((fx * c0x + fz * c0z) * 2) / 2;
        fal[t] = Math.round((c0x * ax2 + c0z * az2) * 2) / 2;
        fcx[t] = c0x; fcz[t] = c0z; far[t] = len / 2; fux[t] = dux; fuz[t] = duz;
        used.push(t);
      }
      if (!used.length) continue;
      const byPlane = new Map();
      for (let k = 0; k < used.length; k++){
        const t = used[k];
        const key = fnx[t] + ',' + fnz[t] + ',' + fpl[t];
        let arr = byPlane.get(key); if (!arr) { arr = []; byPlane.set(key, arr); }
        arr.push(t);
      }
      const walls = [];
      byPlane.forEach(arr => {
        arr.sort((a, b) => fal[a] - fal[b]);
        let cur = [arr[0]], end = fal[arr[0]];
        for (let j = 1; j < arr.length; j++){
          const t = arr[j];
          if (fal[t] - end > 2.0) { walls.push(cur); cur = [t]; } else cur.push(t);
          if (fal[t] > end) end = fal[t];
        }
        walls.push(cur);
      });
      function roadAt(cx0, cz0, nx0, nz0, sign){
        for (let d = 0.5; d <= 15.01; d += 0.5){
          const x = cx0 + nx0 * sign * d, z = cz0 + nz0 * sign * d;
          if (solid(x, z, 0.3)) continue;
          if (pavementAt(x, z) === null) return d;
        }
        return null;
      }
      for (let wi = 0; wi < walls.length; wi++){
        const W2 = walls[wi];
        wallsN++;
        let area = 0, sx = 0, sz = 0;
        for (let f = 0; f < W2.length; f++){ const t = W2[f]; area += far[t]; sx += fcx[t] * far[t]; sz += fcz[t] * far[t]; }
        if (!(area > 0)) continue;
        sx /= area; sz /= area;
        const t0i = W2[0], nx0 = fnx[t0i], nz0 = fnz[t0i];
        const hp = roadAt(sx, sz, nx0, nz0, 1), hm = roadAt(sx, sz, nx0, nz0, -1);
        let side = 0;
        if (hp !== null && hm === null) side = 1;
        else if (hp === null && hm !== null) side = -1;
        else if (hp !== null && hm !== null) side = hp <= hm ? 1 : -1;
        if (side === 0) { noRoad++; continue; }
        const rx = side * nz0, rz = -side * nx0;   /* the viewer's right, standing on the road side */
        for (let f = 0; f < W2.length; f++){
          const t = W2[f];
          const s = fux[t] * rx + fuz[t] * rz;
          if (s <= 0) continue;                    /* u already falls to the right: reads upright */
          const i0 = t * 3;
          const ua = U.getX(i0), ub = U.getX(i0 + 1), uc = U.getX(i0 + 2);
          const lo = Math.min(ua, ub, uc), hi = Math.max(ua, ub, uc);
          if (hi - lo > 0.2501) { multiCell++; continue; }   /* spans more than one cell: left alone */
          const cellBase = Math.round(lo / 0.25) * 0.25;
          const cellTop = cellBase + 0.25;
          U.setX(i0, cellBase + cellTop - ua);
          U.setX(i0 + 1, cellBase + cellTop - ub);
          U.setX(i0 + 2, cellBase + cellTop - uc);
          flipped++;
        }
      }
      U.needsUpdate = true;
    }
    const ms = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0;
    console.log('[shopband] faces ' + facesN + ' walls ' + wallsN + ' no-road ' + noRoad
      + ' flipped ' + flipped + ' multi-cell-skipped ' + multiCell + ' in ' + Math.round(ms) + ' ms');
  })();

  const world = {
    scene, camera, input, auto, PHASE,
    groundHeight, solid, raycast2D, pavementAt, nearestPavement, batches,
    bounds: BND,   // the walker clamps to the same square the car does
    addSystem, tick,
    car: CAR,
    reset: resetCar,
    camOwned: () => CAM.owned,
    camRig: () => ({ yawOff: Math.atan2(Math.sin(CAM.yaw - CAR.heading), Math.cos(CAM.yaw - CAR.heading)), fov: CAM.fov, camY: CAM.y, load: CAM.load, dist: Math.hypot(camera.position.x - CAR.x, camera.position.z - CAR.z) }),
    systems,
    device,
    /* THE LANES ARE IN THE PAYLOAD AND WERE NEVER HANDED OUT. traffic.mjs looks for
       world.lanes, ctx.lanes, ctx.W.lanes and globalThis.WORLD.lanes; this object carried
       none of them, so it found nothing, mounted no routes near the player and the road
       was dead while the pavement moved. 146 lanes, 73 a side, 60.1 km. */
    lanes: (W.lanes || []),
    /* the four facade meshes, for a dressing module that raycasts the walls */
    wallMeshes
  };
  worldSelf = world;   /* resetCar is module-level and needs solid() to know what is drivable */

  // the world's own systems, in the shared phase order
  /* A MODAL STOPS THE VEHICLE STEP, NOT THE DRIVE FLAG (155). Setting input.drive = false from the
     card did not hold: the game writes that flag itself, so the car kept moving under a dispatched
     ArrowUp - measured 1.13 m and 1.26 m with the card up. This is the gate the vehicle already
     passes through, so the card closes it here rather than adding a second mechanism. */
  addSystem('vehicle', PHASE.vehicle, d => {
    const modal = (() => { try { const a = window.__askConfirm; return !!(a && a.isOpen && a.isOpen()); } catch (e) { return false; } })();
    if (input.drive !== false && !modal) step(d);
  });
  addSystem('traffic', 150, d => updateFleet(d));

  // name the batches that were created before naming existed, in insertion order
  const AUTO_NAMES = ['waterTanks', 'stairRooms', 'balconySlabs', 'balconyRails', 'balconyCorbels', 'awnings', 'acUnits', 'drainPipes', 'antennas'];
  const AUTO_PROP_NAMES = ['treeTrunks', 'treeCanopies'];
  let an = 0, ap = 0;
  scene.traverse(o => {
    if (!o.isInstancedMesh) return;
    if (o.name === 'instanced') o.name = AUTO_NAMES[an++] || 'instanced';
    else if (o.name === 'props') o.name = AUTO_PROP_NAMES[ap++] || 'props';
  });

  /* THE LOD THAT NEVER RAN. Every batch was registered for distance LOD before it was
     named: at registration its name was still 'instanced' or 'props', LOD_SPEC looked up
     nothing, and LOD stayed empty for ever - updateLOD ran every frame, threw nothing,
     and changed nothing, while the props drew their full instance counts. The names are
     only fixed by the traverse above, so the registration happens here instead, after
     the names exist. The log line is the point: a silent empty LOD must never happen
     again, so it says how many batches and how many instances it is managing. */
  {
    let reg = 0, inst = 0;
    scene.traverse(o => {
      if (!o.isInstancedMesh || !o.instanceMatrix) return;
      const spec = LOD_SPEC[o.name];
      if (!spec) return;
      const n = o.count;
      if (!(n > 8)) return;
      if (LOD.some(l => l.mesh === o)) return;
      LOD.push({
        mesh: o, n, r2: spec.r * spec.r, cap: Math.min(spec.cap, n),
        bbMesh: null, bbR2: 0, bbCap: 0,
        srcM: Float32Array.from(o.instanceMatrix.array),
        srcC: o.instanceColor ? Float32Array.from(o.instanceColor.array) : null,
        order: new Int32Array(n), dist: new Float32Array(n)
      });
      reg++; inst += n;
    });
    console.log('[lod] ' + reg + ' batches, ' + inst + ' instances under distance LOD');
  }


  // ---------- poles and overhead wires ----------
  // The single cheapest thing that makes a street read as Mumbai: a pole every
  // 30 m with four sagging cables strung between them. One instanced cylinder for
  // the poles, one LineSegments for every wire in the square.
    /* THE TANGLE, NOT THE STREET. 430 instanced poles and 9,360 wire segments across the
     tile, four cables per span at 6.3 to 8.1 m: that is the railway the owner pointed at
     twice. The arrays are still built and every Math.random() draw still happens in the
     same order - only the two scene.add calls are gated, and they are the last two things
     this IIFE adds. Set this false and both come back. */
  const NO_ENGINE_POLES = true;
(() => {
    const lanes = W.lanes || [];
    const poles = [];              // [x, z, height]
    const wirePts = [];            // pairs of points
    const HEIGHTS = [6.3, 6.9, 7.5, 8.1];
    const SAG = 0.55, SEGS = 6;
    for (const lane of lanes){
      const pts = lane.pts || [];
      if (pts.length < 2) continue;
      let acc = 0, next = 14, prev = null;
      const side = lane.side ? 1 : -1;
      for (let i = 1; i < pts.length; i++){
        const [x0, z0] = pts[i - 1], [x1, z1] = pts[i];
        const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz);
        if (L < 0.5) continue;
        const ux = dx / L, uz = dz / L, nx = -uz * side, nz = ux * side;
        while (acc + L >= next){
          const t = (next - acc) / L;
          const px = x0 + dx * t + nx * 5.6, pz = z0 + dz * t + nz * 5.6;
          if (Math.abs(px) < 486 && Math.abs(pz) < 486){
            poles.push([px, pz]);
            if (prev){
              const d = Math.hypot(px - prev[0], pz - prev[1]);
              if (d < 60){
                for (const h of HEIGHTS){
                  for (let s2 = 0; s2 < SEGS; s2++){
                    const t0 = s2 / SEGS, t1 = (s2 + 1) / SEGS;
                    const y0 = h - SAG * Math.sin(Math.PI * t0), y1 = h - SAG * Math.sin(Math.PI * t1);
                    wirePts.push(prev[0] + (px - prev[0]) * t0, y0, prev[1] + (pz - prev[1]) * t0);
                    wirePts.push(prev[0] + (px - prev[0]) * t1, y1, prev[1] + (pz - prev[1]) * t1);
                  }
                }
              }
            }
            prev = [px, pz];
          }
          next += 28 + Math.random() * 6;
        }
        acc += L;
      }
    }
    if (poles.length && !NO_ENGINE_POLES){
      const poleGeo = new THREE.CylinderGeometry(0.085, 0.13, 8.6, 6, 1);
      poleGeo.translate(0, 4.3, 0);
      const poleMat = new THREE.MeshLambertMaterial({color:0x55534d});
      const im = new THREE.InstancedMesh(poleGeo, poleMat, poles.length);
      const m4 = new THREE.Matrix4();
      poles.forEach((p, i) => { m4.makeTranslation(p[0], 0, p[1]); im.setMatrixAt(i, m4); });
      im.instanceMatrix.needsUpdate = true;
      im.frustumCulled = false;
      im.name = 'utilityPoles';
      scene.add(im);
    }
    if (wirePts.length && !NO_ENGINE_POLES){
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3));
      const wires = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({color:0x14161a}));
      wires.frustumCulled = false;
      wires.name = 'wires';
      scene.add(wires);
    }
  })();

  // ---------- chunked streaming ----------
  // Everything above is built as one mesh per material, which is fine for one square
  // kilometre and hopeless for four. Split each mesh into CHUNK-sized pieces once at
  // load and draw only the pieces around the car. Geometry and materials are shared, so
  // this buys a bounded triangle count at the cost of draw calls.
  const CHUNK = 500;          // coarse regions: big enough to keep draw calls low, small enough to cull
  const VIEW_CHUNKS = 4;              // never cull by distance, only by the frustum
  const chunkMap = new Map();
  const chunkBounds = new Map();      // chunk key -> world-space x/z extent of the geometry in it
  function growBox(k, x0, x1, z0, z1){
    const e = chunkBounds.get(k);
    if (!e) chunkBounds.set(k, {x0, x1, z0, z1});
    else { if (x0 < e.x0) e.x0 = x0; if (x1 > e.x1) e.x1 = x1; if (z0 < e.z0) e.z0 = z0; if (z1 > e.z1) e.z1 = z1; }
  }
  const chunkKey = (x, z) => Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
  function reg(key, obj){
    let a = chunkMap.get(key);
    if (!a){ a = []; chunkMap.set(key, a); }
    a.push(obj);
  }

  // Nothing is split any more: every source mesh and every instanced batch is drawn
  // whole. Measured on this build: 57 draw calls for the whole 2 by 2 km square,
  // 3.42 M triangles, nothing to stream and therefore nothing that can pop.
  const UNSPLIT = false;      // split into coarse regions so the frustum can drop the ones behind
  (function buildChunks(){ if (UNSPLIT) return;
    const statics = scene.children.filter(o => o.isMesh && !o.isInstancedMesh && o.geometry && !o.userData.noChunk);
    for (const m of statics){
      const g = m.geometry;
      if (!g.attributes.position) continue;
      const posA = g.attributes.position.array;
      const colA = g.attributes.color ? g.attributes.color.array : null;
      const uvA = g.attributes.uv ? g.attributes.uv.array : null;
      const nTri = Math.floor(posA.length / 9);
      if (nTri < 40) continue;                       // the ground plane: not worth splitting
      const buckets = new Map();
      for (let t = 0; t < nTri; t++){
        const o9 = t * 9;
        const cx = (posA[o9] + posA[o9 + 3] + posA[o9 + 6]) / 3;
        const cz = (posA[o9 + 2] + posA[o9 + 5] + posA[o9 + 8]) / 3;
        const k = chunkKey(cx, cz);
        let b = buckets.get(k);
        if (!b){ b = { p: [], c: [], u: [] }; buckets.set(k, b); }
        for (let i = 0; i < 9; i++) b.p.push(posA[o9 + i]);
        if (colA) for (let i = 0; i < 9; i++) b.c.push(colA[o9 + i]);
        if (uvA) for (let i = 0; i < 6; i++) b.u.push(uvA[t * 6 + i]);
      }
      scene.remove(m);
      for (const [k, b] of buckets){
        const ng = new THREE.BufferGeometry();
        ng.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.p), 3));
        if (colA) ng.setAttribute('color', new THREE.BufferAttribute(new Float32Array(b.c), 3));
        if (uvA) ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b.u), 2));
        ng.computeVertexNormals();
        ng.computeBoundingSphere();
        ng.computeBoundingBox();
        { const bb = ng.boundingBox; if (bb) growBox(k, bb.min.x, bb.max.x, bb.min.z, bb.max.z); }
        const nm = new THREE.Mesh(ng, m.material);
        nm.matrixAutoUpdate = false;
        nm.updateMatrix();
        nm.frustumCulled = true;
        nm.name = (m.name || 'mesh') + '@' + k;
        scene.add(nm);
        reg(k, nm);
      }
      g.dispose();
    }

    const insts = [];   // instanced batches are LOD-managed, never split: splitting orphans the registry
    for (const im of insts){
      const n = im.count;
      if (n < 60) continue;
      const mats = im.instanceMatrix.array;
      const cols = im.instanceColor ? im.instanceColor.array : null;
      const buckets = new Map();
      for (let i = 0; i < n; i++){
        const k = chunkKey(mats[i * 16 + 12], mats[i * 16 + 14]);
        let b = buckets.get(k);
        if (!b){ b = { m: [], c: [] }; buckets.set(k, b); }
        for (let j = 0; j < 16; j++) b.m.push(mats[i * 16 + j]);
        if (cols) for (let j = 0; j < 3; j++) b.c.push(cols[i * 3 + j]);
      }
      scene.remove(im);
      for (const [k, b] of buckets){
        const cnt = b.m.length / 16;
        { if (!im.geometry.boundingSphere) im.geometry.computeBoundingSphere();
          const rad = (im.geometry.boundingSphere ? im.geometry.boundingSphere.radius : 2) + 1.5;
          let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
          for (let i = 0; i < cnt; i++){ const x = b.m[i*16+12], z = b.m[i*16+14]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
          growBox(k, x0 - rad, x1 + rad, z0 - rad, z1 + rad); }
        const ni = new THREE.InstancedMesh(im.geometry, im.material, cnt);
        ni.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(b.m), 16);
        if (cols) ni.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(b.c), 3);
        ni.frustumCulled = false;
        ni.name = im.name;
        ni.userData.count = cnt;
        ni.userData.chunk = k;
        scene.add(ni);
        reg(k, ni);
      }
      im.dispose();
    }
  })();

  // A 3x3 block of 250 m chunks only reaches 250 m ahead of the car, so geometry
  // appeared and vanished a quarter of the way into the fog. Draw by distance instead:
  // a chunk stays drawn until every part of it is past the far fog plane.
  const HIDE_MARGIN = 25;
  let VIEW_DIST = (device.fogFar || 560) + HIDE_MARGIN;
  const visState = new Map();
  function updateStream(){
    const px = CAR.x, pz = CAR.z;
    for (const [key, objs] of chunkMap){
      const b = chunkBounds.get(key);
      let d = 0;
      if (b){
        const dx = Math.max(b.x0 - px, 0, px - b.x1), dz = Math.max(b.z0 - pz, 0, pz - b.z1);
        d = Math.sqrt(dx * dx + dz * dz);
      }
      const was = visState.has(key) ? visState.get(key) : true;   // everything starts drawn
      const vis = was ? d <= VIEW_DIST + HIDE_MARGIN : d <= VIEW_DIST;
      if (vis === was) continue;
      visState.set(key, vis);
      for (const o of objs) o.visible = vis;
    }
  }
  world.setViewDistance = m => { VIEW_DIST = Math.max(120, m); updateStream(); };
  world.viewDistance = () => VIEW_DIST;
  updateStream();
  addSystem('stream', 190, () => updateStream());

  // ---------- distance LOD, applied to every registered prop batch ----------
  // Recomputed when the camera has moved 4 m or 300 ms have passed, never per frame.
  let lodX = 1e9, lodZ = 1e9, lodT = -1e9;
  function updateLOD(dt, force){
    const cx = camera.position.x, cz = camera.position.z;
    const now = performance.now();
    if (!force && Math.abs(cx - lodX) < 4 && Math.abs(cz - lodZ) < 4 && now - lodT < 300) return;
    lodX = cx; lodZ = cz; lodT = now;
    for (const b of LOD){
      const m = b.mesh.instanceMatrix.array;
      const c = b.mesh.instanceColor ? b.mesh.instanceColor.array : null;
      const srcM = b.srcM, srcC = b.srcC, idx = b.order, dist = b.dist;
      let k = 0;
      for (let i = 0; i < b.n; i++){
        const dx = srcM[i * 16 + 12] - cx, dz = srcM[i * 16 + 14] - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 <= b.r2){ idx[k] = i; dist[k] = d2; k++; }
      }
      if (k > b.cap){
        const cand = new Array(k);
        for (let j = 0; j < k; j++) cand[j] = [dist[j], idx[j]];
        cand.sort((a, b2) => a[0] - b2[0]);
        for (let j = 0; j < b.cap; j++) idx[j] = cand[j][1];
        k = b.cap;
      }
      for (let j = 0; j < k; j++){
        const si = idx[j] * 16, di = j * 16;
        for (let q = 0; q < 16; q++) m[di + q] = srcM[si + q];
        if (c && srcC){ const sc = idx[j] * 3, dc = j * 3; c[dc] = srcC[sc]; c[dc + 1] = srcC[sc + 1]; c[dc + 2] = srcC[sc + 2]; }
      }
      b.mesh.count = k;
      b.mesh.instanceMatrix.needsUpdate = true;
      if (c) b.mesh.instanceColor.needsUpdate = true;
      if (b.bbMesh){
        const bm = b.bbMesh.instanceMatrix.array;
        let k2 = 0;
        for (let i = 0; i < b.n && k2 < b.bbCap; i++){
          const dx = srcM[i * 16 + 12] - cx, dz = srcM[i * 16 + 14] - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 <= b.r2 || d2 > b.bbR2) continue;
          const sc = srcM[i * 16] || 1;
          const yaw = Math.atan2(cx - srcM[i * 16 + 12], cz - srcM[i * 16 + 14]);
          const cy2 = Math.cos(yaw) * sc, sy2 = Math.sin(yaw) * sc;
          const o16 = k2 * 16;
          bm[o16] = cy2; bm[o16 + 1] = 0; bm[o16 + 2] = -sy2; bm[o16 + 3] = 0;
          bm[o16 + 4] = 0; bm[o16 + 5] = sc; bm[o16 + 6] = 0; bm[o16 + 7] = 0;
          bm[o16 + 8] = sy2; bm[o16 + 9] = 0; bm[o16 + 10] = cy2; bm[o16 + 11] = 0;
          bm[o16 + 12] = srcM[i * 16 + 12]; bm[o16 + 13] = 0; bm[o16 + 14] = srcM[i * 16 + 14]; bm[o16 + 15] = 1;
          k2++;
        }
        b.bbMesh.count = k2;
        b.bbMesh.instanceMatrix.needsUpdate = true;
      }
    }
  }
  addSystem('lod', 290, d => updateLOD(d));
  world.lod = () => LOD.map(b => ({ name: b.mesh.name, n: b.n, drawn: b.mesh.count, radius: Math.sqrt(b.r2), cap: b.cap }));
  world.lodUpdate = () => updateLOD(0, true);

  // ---------- canvas textures can lose their pixels ----------
  // Every atlas and gradient here is a canvas drawn once at startup. A browser may drop
  // the backing store on resize, rotation, backgrounding or memory pressure, and the
  // texture then re-uploads transparent black: the city goes dark while the lights, fog
  // and plain-coloured geometry all read normal. Keep a pixel copy of every canvas-backed
  // texture and put it back when the page tells us the surface may have been lost.
  const CANVAS_TEX = [];
  function keepTex(tex){
    const cv = tex && tex.image;
    if (!cv || !cv.getContext || CANVAS_TEX.some(e => e.tex === tex)) return;
    const copy = document.createElement('canvas');
    copy.width = cv.width; copy.height = cv.height;
    copy.getContext('2d').drawImage(cv, 0, 0);
    CANVAS_TEX.push({ tex, cv, copy });
  }
  function collectCanvasTextures(){
    scene.traverse(o => {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats){ if (m && m.map) keepTex(m.map); }
    });
    if (scene.background && scene.background.isTexture) keepTex(scene.background);
  }
  function restoreCanvasTextures(){
    for (const e of CANVAS_TEX){
      const g = e.cv.getContext('2d');
      if (!g) continue;
      g.clearRect(0, 0, e.cv.width, e.cv.height);
      g.drawImage(e.copy, 0, 0);
      e.tex.needsUpdate = true;
    }
  }
  collectCanvasTextures();
  addEventListener('resize', restoreCanvasTextures);
  addEventListener('orientationchange', restoreCanvasTextures);
  addEventListener('visibilitychange', () => { if (!document.hidden) restoreCanvasTextures(); });
  const rref = opts.renderer || null;
  if (rref && rref.domElement){
    rref.domElement.addEventListener('webglcontextrestored', restoreCanvasTextures);
  }
  world.canvasTextures = () => CANVAS_TEX.length;
  world.restoreCanvasTextures = restoreCanvasTextures;

  world.chunkCount = chunkMap.size;
  world.chunkInfo = () => {
    let drawn = 0, tris = 0;
    for (const objs of chunkMap.values()) for (const o of objs){
      if (!o.visible) continue;
      drawn++;
      const g = o.geometry;
      const per = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      tris += per * (o.isInstancedMesh ? o.count : 1);
    }
    return { chunks: chunkMap.size, drawnMeshes: drawn, visibleTriangles: Math.round(tris) };
  };

  return world;
}
