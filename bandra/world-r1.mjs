// world.mjs - the Bandra world: geometry, collision, road graph, traffic, the auto, the chase camera.
// Everything here is exported through createWorld() so another system (character, crowd, food map)
// can mount the same world instead of building a second one.

let W = globalThis.WORLD;

// the world payload ships gzipped: 843 KB instead of 4 MB
export async function loadWorldData(url = 'world.gz'){
  const res = await fetch(url, {cache:'force-cache'});
  if (!res.ok) throw new Error('world data ' + res.status);
  const buf = await res.arrayBuffer();
  if (typeof DecompressionStream === 'function'){
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([buf]).stream().pipeThrough(ds);
    W = JSON.parse(await new Response(stream).text());
  } else {
    W = JSON.parse(new TextDecoder().decode(buf));
  }
  globalThis.WORLD = W;
  return W;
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

export function createWorld(THREE, opts = {}){
  if (opts.W) W = opts.W;
  const device = opts.device || {fogNear:190, fogFar:560};
  const input = opts.input || {throttle:0, brake:0, steer:0, camYaw:0, camHeld:false, followCam:true, keys:new Set()};
  const keys = input.keys || new Set();
  const getCamHeld = () => !!input.camHeld;

const scene = new THREE.Scene();
// Mumbai air: warm and thick at the horizon, cooler overhead, and the haze that
// the far buildings sit back into is the same colour as the sky it meets
const HORIZON = 0xd8d0c2, ZENITH = 0x8fa6bd;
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

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.35, 1400);

// Mumbai light is mostly sky. A dark ground term here is what turned every surface
// facing away from the sun into a black silhouette, so the bounce is warm and strong.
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
const ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.06;
scene.add(ground);


// ---------- baked meshes ----------
function meshFrom(baked, mat){
  const pos = decodePos(baked.p);
  const col = decodeColor(baked.c);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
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
const roadMat = new THREE.MeshLambertMaterial({color:0x55565a});
scene.add(meshFrom(W.roads, roadMat));
scene.add(meshFrom(W.pave, litMat));
// ---------- facade textures (drawn in code: no image files, tiles per 3.2 m bay / 3.05 m floor) ----------
// ---------- facade atlas, drawn in code: no downloads ----------
// Each window wall is a 4 x 4 atlas of 256 px cells: four bays across, four floors
// up, so a wall repeats every four bays instead of every one. A cell carries a
// window with frame, sill and reveal, and then whatever that particular flat has:
// a grille, an AC with its rust stain, patched paint, a cable run, a parapet stain.
const SHOP_NAMES = [
  ['AL-MADINA STORES', 'श्री गणेश किराना', 'BOMBAY TAILORS', 'साई मेडिकल'],
  ['NEW STAR SALOON', 'हाजी होटल', 'CRYSTAL BAKERY', 'आनंद स्वीट्स'],
  ['MODERN OPTICAL', 'न्यू स्टार टेलर्स', 'GOLDEN CUTLERY', 'रॉयल फैब्रिक्स'],
  ['SUNRISE MOBILES', 'बॉम्बे टेलर्स', 'ROYAL FABRICS', 'गोल्डन स्टोर्स']
];
const SHOP_INK = ['#f4e9c8', '#ffe14d', '#e8f0ff', '#ffd9a0', '#d8ffe0'];
const SHOP_BG = ['#b32a1e', '#1f5b3a', '#1b3f7a', '#7a1f5c', '#c2691a', '#22303a', '#8a1f1f'];

function mottle(g, S, amount){
  for (let i = 0; i < amount; i++){
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.035})`;
    g.fillRect(Math.random() * S, Math.random() * S, Math.random() * 26 + 4, Math.random() * 12 + 2);
  }
  for (let i = 0; i < amount / 3; i++){
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`;
    g.fillRect(Math.random() * S, Math.random() * S, Math.random() * 18 + 3, Math.random() * 9 + 2);
  }
}

function makeFacadeAtlas(kind){
  const S = 1024, C = 256;                       // 4 x 4 cells of 256 px
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, S, S);

  for (let cy = 0; cy < 4; cy++){
    for (let cx = 0; cx < 4; cx++){
      const x0 = cx * C, y0 = cy * C;
      g.save();
      g.beginPath(); g.rect(x0, y0, C, C); g.clip();
      mottle(g, C, 90);
      // floor line: a faint shadow where the slab above meets this floor
      g.fillStyle = 'rgba(0,0,0,0.10)';
      g.fillRect(x0, y0, C, 7);
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.fillRect(x0, y0 + 7, C, 2);

      const one = kind === 1 ? false : (kind === 0 ? true : Math.random() < 0.5);
      const win = (wx, wy, ww, wh) => {
        g.fillStyle = 'rgba(0,0,0,0.26)';                 // reveal shadow
        g.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
        const grd = g.createLinearGradient(wx, wy, wx + ww * 0.6, wy + wh);
        grd.addColorStop(0, '#7d909c');
        grd.addColorStop(0.45, '#3d4b54');
        grd.addColorStop(1, '#202a31');
        g.fillStyle = grd;
        g.fillRect(wx, wy, ww, wh);
        g.strokeStyle = 'rgba(238,236,228,0.9)';          // frame
        g.lineWidth = 3;
        g.strokeRect(wx + 1.5, wy + 1.5, ww - 3, wh - 3);
        g.beginPath();                                    // mullions
        g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh);
        g.moveTo(wx, wy + wh * 0.58); g.lineTo(wx + ww, wy + wh * 0.58);
        g.stroke();
        g.fillStyle = 'rgba(252,250,244,0.62)';           // sill
        g.fillRect(wx - 7, wy + wh + 5, ww + 14, 7);
        g.fillStyle = 'rgba(0,0,0,0.16)';                 // sill shadow on the wall
        g.fillRect(wx - 7, wy + wh + 12, ww + 14, 5);
        if (Math.random() < 0.45){                        // grille
          g.strokeStyle = 'rgba(28,30,32,0.72)';
          g.lineWidth = 2;
          for (let gx = wx + 7; gx < wx + ww; gx += 11){
            g.beginPath(); g.moveTo(gx, wy + 3); g.lineTo(gx, wy + wh - 3); g.stroke();
          }
        }
      };
      if (one) win(x0 + 82, y0 + 64, 92, 96);
      else { win(x0 + 30, y0 + 66, 74, 92); win(x0 + 152, y0 + 66, 74, 92); }

      // what this flat has that its neighbour does not
      const roll = Math.random();
      if (roll < 0.26){                                   // split AC with a rust stain
        const ax = x0 + 150 + Math.random() * 40, ay = y0 + 176;
        g.fillStyle = '#cfccc2';
        g.fillRect(ax, ay, 52, 30);
        g.fillStyle = 'rgba(0,0,0,0.28)';
        g.fillRect(ax + 3, ay + 24, 46, 4);
        const st = g.createLinearGradient(ax + 22, ay + 30, ax + 22, ay + 96);
        st.addColorStop(0, 'rgba(92,64,38,0.30)');
        st.addColorStop(1, 'rgba(92,64,38,0)');
        g.fillStyle = st;
        g.fillRect(ax + 14, ay + 30, 22, 66);
      } else if (roll < 0.44){                            // patched paint
        g.fillStyle = `rgba(${180 + Math.random() * 60 | 0},${170 + Math.random() * 60 | 0},${150 + Math.random() * 60 | 0},0.30)`;
        g.fillRect(x0 + Math.random() * 90, y0 + 40 + Math.random() * 120, 70 + Math.random() * 90, 50 + Math.random() * 90);
      } else if (roll < 0.58){                            // a cable run across the floor
        g.strokeStyle = 'rgba(24,24,26,0.55)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x0, y0 + 196 + Math.random() * 12);
        g.bezierCurveTo(x0 + 70, y0 + 186, x0 + 170, y0 + 214, x0 + C, y0 + 198);
        g.stroke();
      } else if (roll < 0.70){                            // water staining from the slab
        const st = g.createLinearGradient(x0, y0 + 8, x0, y0 + 84);
        st.addColorStop(0, 'rgba(74,64,50,0.22)');
        st.addColorStop(1, 'rgba(74,64,50,0)');
        g.fillStyle = st;
        g.fillRect(x0 + 6, y0 + 8, C - 12, 76);
      }
      g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, (opts.renderer ? opts.renderer.capabilities.getMaxAnisotropy() : 4));
  return tex;
}

// shopfronts: signage board, shutter or open interior, awning. 4 bays x 2 rows.
function makeShopAtlas(){
  const S = 1024, CW = 256, CH = 512;             // 4 across, 2 up
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = 512;
  const g = cv.getContext('2d');
  for (let row = 0; row < 2; row++){
    for (let col = 0; col < 4; col++){
      const x0 = col * CW, y0 = row * CH;
      g.save();
      g.beginPath(); g.rect(x0, y0, CW, CH); g.clip();
      g.fillStyle = '#e8e2d4';
      g.fillRect(x0, y0, CW, CH);
      mottle(g, CW, 40);
      // signage board
      const bg = SHOP_BG[(col + row * 4) % SHOP_BG.length];
      const ink = SHOP_INK[(col + row * 3) % SHOP_INK.length];
      g.fillStyle = bg;
      g.fillRect(x0 + 4, y0 + 14, CW - 8, 74);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(x0 + 4, y0 + 84, CW - 8, 6);
      const name = SHOP_NAMES[row % SHOP_NAMES.length][col % 4];
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let fs = 34;
      g.font = `bold ${fs}px "Noto Sans Devanagari","Nirmala UI","DejaVu Sans",sans-serif`;
      while (g.measureText(name).width > CW - 30 && fs > 14){ fs -= 2; g.font = `bold ${fs}px "Noto Sans Devanagari","Nirmala UI","DejaVu Sans",sans-serif`; }
      g.fillText(name, x0 + CW / 2, y0 + 52);
      // awning on some
      if ((col + row) % 3 !== 0){
        g.fillStyle = 'rgba(0,0,0,0.20)';
        g.fillRect(x0 + 2, y0 + 92, CW - 4, 14);
        for (let i = 0; i < 8; i++){
          g.fillStyle = i % 2 ? 'rgba(246,240,228,0.95)' : 'rgba(120,40,36,0.95)';
          g.fillRect(x0 + 2 + i * (CW - 4) / 8, y0 + 92, (CW - 4) / 8, 14);
        }
      }
      // shutter or open shop
      const open = (col + row) % 2 === 1;
      const gy = y0 + 108, gh = CH - 116;
      if (open){
        const grd = g.createLinearGradient(x0, gy, x0, gy + gh);
        grd.addColorStop(0, '#6b5238');
        grd.addColorStop(0.55, '#4a3826');
        grd.addColorStop(1, '#241a12');
        g.fillStyle = grd;
        g.fillRect(x0 + 8, gy, CW - 16, gh);
        // goods on shelves, a lit patch
        g.fillStyle = 'rgba(255,206,132,0.55)';
        g.fillRect(x0 + 18, gy + 14, CW - 36, 46);
        g.fillStyle = 'rgba(255,224,170,0.30)';
        g.fillRect(x0 + 10, gy + 60, CW - 20, gh - 70);
        for (let i = 0; i < 26; i++){
          g.fillStyle = `rgba(${190 + Math.random() * 60 | 0},${150 + Math.random() * 70 | 0},${110 + Math.random() * 70 | 0},0.85)`;
          g.fillRect(x0 + 16 + Math.random() * (CW - 60), gy + 24 + Math.random() * (gh - 50), 8 + Math.random() * 16, 8 + Math.random() * 22);
        }
      } else {
        const grd = g.createLinearGradient(x0, gy, x0, gy + gh);
        grd.addColorStop(0, '#6d7880');
        grd.addColorStop(1, '#3a444b');
        g.fillStyle = grd;
        g.fillRect(x0 + 8, gy, CW - 16, gh);
        g.strokeStyle = 'rgba(255,255,255,0.28)';
        g.lineWidth = 2;
        for (let y = gy + 8; y < gy + gh; y += 12){ g.beginPath(); g.moveTo(x0 + 8, y); g.lineTo(x0 + CW - 8, y); g.stroke(); }
      }
      // pilasters between shops
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(x0, y0, 5, CH);
      g.fillRect(x0 + CW - 5, y0, 5, CH);
      g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, (opts.renderer ? opts.renderer.capabilities.getMaxAnisotropy() : 4));
  return tex;
}

const facadeMats = [0, 1, 2, 3].map(k => new THREE.MeshLambertMaterial({
  map: k === 2 ? makeShopAtlas() : makeFacadeAtlas(k), vertexColors: true, side: THREE.DoubleSide
}));
(W.walls || []).forEach((w, i) => {
  const pos = decodePos(w.p);
  const col = decodeColor(w.c);
  const uv = decodePos(w.uv);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, facadeMats[i]);
  m.matrixAutoUpdate = false; m.updateMatrix();
  scene.add(m);
});
if (W.roofs) scene.add(meshFrom(W.roofs, litMat));
// older data files carry one merged building buffer instead of facade variants
if (!W.walls && W.bld) scene.add(meshFrom(W.bld, litMat));
const markMat = new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide});
scene.add(meshFrom(W.marks, markMat));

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
  if (device.cls === 'phone' && n > 400){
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

const SKIN = 0x9a7355, TROUSER = 0x4a4c50, WHEEL = 0x24262a, WOOD = 0x8a7452;

// a person: legs, torso, shoulders, arms, head. Torso is white so the per-instance
// colour shows through as clothing; trousers and head keep their own colour.
const figGeo = mergeParts([
  {geo:new THREE.BoxGeometry(0.15, 0.82, 0.20), color:TROUSER, pos:[-0.10, 0.41, 0]},
  {geo:new THREE.BoxGeometry(0.15, 0.82, 0.20), color:TROUSER, pos:[0.10, 0.41, 0]},
  {geo:new THREE.BoxGeometry(0.34, 0.60, 0.22), color:0xffffff, pos:[0, 1.10, 0]},
  {geo:new THREE.BoxGeometry(0.40, 0.11, 0.23), color:0xffffff, pos:[0, 1.36, 0]},
  {geo:new THREE.SphereGeometry(0.108, 7, 5), color:SKIN, pos:[0, 1.50, 0]}
]);
if (W.figs) instancedColored(figGeo, i16(W.figs), 5, (d, o, p, e, sc) => {
  p.set(d[o], 0, d[o+1]); e.set(0, -d[o+2] * Math.PI / 180, 0);
  const k = d[o+3]; sc.set(k, k, k);
}, FIG_COL, 'standingFigures');

// a handcart: bed, raised lip, four wheels, four uprights, canvas canopy.
// The canopy used to be a white slab on two posts, which is what read as a pale
// grey awning floating over the pavement. Now it has four posts and its own cloth.
function makeCartGeo(canvas, valance){ return mergeParts([
  {geo:new THREE.BoxGeometry(1.02, 0.09, 1.62), color:WOOD, pos:[0, 0.62, 0]},
  {geo:new THREE.BoxGeometry(1.02, 0.16, 0.06), color:WOOD, pos:[0, 0.72, 0.78]},
  {geo:new THREE.BoxGeometry(1.02, 0.16, 0.06), color:WOOD, pos:[0, 0.72, -0.78]},
  {geo:new THREE.CylinderGeometry(0.22, 0.22, 0.07, 6), color:WHEEL, rot:[0, 0, Math.PI / 2], pos:[-0.52, 0.22, -0.56]},
  {geo:new THREE.CylinderGeometry(0.22, 0.22, 0.07, 6), color:WHEEL, rot:[0, 0, Math.PI / 2], pos:[0.52, 0.22, -0.56]},
  {geo:new THREE.CylinderGeometry(0.22, 0.22, 0.07, 6), color:WHEEL, rot:[0, 0, Math.PI / 2], pos:[-0.52, 0.22, 0.56]},
  {geo:new THREE.CylinderGeometry(0.22, 0.22, 0.07, 6), color:WHEEL, rot:[0, 0, Math.PI / 2], pos:[0.52, 0.22, 0.56]},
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
  {geo:new THREE.CylinderGeometry(0.33, 0.33, 0.05, 12), color:WHEEL, rot:[0, 0, Math.PI / 2], pos:[0, 0.33, -0.60]},
  {geo:new THREE.CylinderGeometry(0.33, 0.33, 0.05, 12), color:WHEEL, rot:[0, 0, Math.PI / 2], pos:[0, 0.33, 0.60]},
  {geo:new THREE.BoxGeometry(0.07, 0.10, 1.15), color:0xffffff, pos:[0, 0.62, 0]},
  {geo:new THREE.BoxGeometry(0.07, 0.42, 0.07), color:0xffffff, rot:[-0.35, 0, 0], pos:[0, 0.80, -0.42]},
  {geo:new THREE.BoxGeometry(0.52, 0.05, 0.05), color:0x2a2c2e, pos:[0, 1.02, -0.52]},
  {geo:new THREE.BoxGeometry(0.13, 0.06, 0.26), color:0x2a2c2e, pos:[0, 0.86, 0.34]}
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
const wheelGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.12, 12);
wheelGeo.rotateZ(Math.PI / 2);
const wheelMat = new THREE.MeshLambertMaterial({color:0x16181c});
const wFront = part(wheelGeo, wheelMat, 0, 0.26, -0.92);
const wRearL = part(wheelGeo, wheelMat, -0.57, 0.26, 0.70);
const wRearR = part(wheelGeo, wheelMat, 0.57, 0.26, 0.70);
// rear light + plate
part(new THREE.BoxGeometry(0.09, 0.07, 0.03), new THREE.MeshBasicMaterial({color:0xd23b2a}), -0.42, 0.80, 0.94);
part(new THREE.BoxGeometry(0.09, 0.07, 0.03), new THREE.MeshBasicMaterial({color:0xd23b2a}), 0.42, 0.80, 0.94);
part(new THREE.BoxGeometry(0.34, 0.11, 0.02), paintDark, 0, 0.62, 0.95);
// headlight
part(new THREE.SphereGeometry(0.085, 8, 6), new THREE.MeshBasicMaterial({color:0xfff3c4}), 0, 1.12, -1.02);
scene.add(rick);

// ---------- car state ----------
const CAR = {
  x: 0, z: 0, heading: 0, speed: 0, steer: 0,
  maxSpeed: 13.6,        // ~49 km/h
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

function resetCar(){
  CAR.x = START.x; CAR.z = START.z; CAR.heading = START.heading;
  CAR.speed = 0; CAR.steer = 0;
  camera.position.set(CAR.x, 3.4, CAR.z + 8);
}

// ---------- physics ----------
function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }
const BND = W.bounds || [-492, -492, 492, 492];   // the tile's own edge, not a 1 km assumption

let hitCooldown = 0, shake = 0, lastHit = 0;

function bump(impact){
  // one speed cost per impact, not per frame of scraping, and never while crawling
  if (hitCooldown > 0) return;
  if (Math.abs(CAR.speed) > 1.6) CAR.speed *= 0.4;
  shake = Math.min(1, 0.35 + Math.abs(impact) * 0.05);
  hitCooldown = 0.22;
  lastHit = performance.now();
  world.hits = (world.hits || 0) + 1;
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
          bump(Math.abs(CAR.speed));
          slide(nx, nz);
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
      bump(Math.abs(CAR.speed));
      slide(nx, nz);
      hit = true;
    }
  }
  CAR.x = clamp(CAR.x, BND[0] + 7.2, BND[2] - 7.2);
  CAR.z = clamp(CAR.z, BND[1] + 7.2, BND[3] - 7.2);
  return hit;
}


function step(dt){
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
  if (Math.abs(CAR.speed) < 0.06 && throttle === 0) CAR.speed = 0;

  // heading
  const yawRate = (CAR.speed / CAR.wheelBase) * Math.tan(CAR.steer);
  CAR.heading += yawRate * dt;

  // move
  const fx = Math.sin(CAR.heading), fz = -Math.cos(CAR.heading);
  CAR.x += fx * CAR.speed * dt;
  CAR.z += fz * CAR.speed * dt;
  collide();

  // pose
  rick.position.set(CAR.x, 0, CAR.z);
  rick.rotation.y = -CAR.heading;
  const roll = clamp(yawRate * CAR.speed * 0.028, -0.10, 0.10);
  const pitch = clamp(-a * 0.006, -0.03, 0.03);
  const bounce = Math.min(1, Math.abs(CAR.speed) / 4) * Math.sin(performance.now() * 0.011) * 0.008;
  rick.rotation.z = roll;
  rick.rotation.x = pitch + bounce;

  // wheels
  const spin = (CAR.speed * dt) / 0.27;
  wFront.rotation.x -= spin; wRearL.rotation.x -= spin; wRearR.rotation.x -= spin;

  if (input.followCam === false) return;
  // camera yaw: dragged by the right thumb, eases back only while the vehicle is moving
  if (!getCamHeld() && Math.abs(CAR.speed) > 1.0){
    input.camYaw *= Math.exp(-2.2 * dt);
    if (Math.abs(input.camYaw) < 0.002) input.camYaw = 0;
  }
  const camAngle = CAR.heading + input.camYaw;
  const back = 6.4 + Math.abs(CAR.speed) * 0.14;
  const height = 2.55;
  const lagX = CAR.x - Math.sin(camAngle) * back + Math.cos(CAR.heading) * steerIn * 0.5;
  const lagZ = CAR.z + Math.cos(camAngle) * back - Math.sin(CAR.heading) * steerIn * 0.5;
  const k = 1 - Math.exp(-7.5 * dt);
  camera.position.x += (lagX - camera.position.x) * k;
  camera.position.z += (lagZ - camera.position.z) * k;
  camera.position.y += (height - camera.position.y) * k;
  camera.position.y = Math.min(4.6, Math.max(1.4, camera.position.y));
  const lookX = CAR.x + fx * 6.0;
  const lookZ = CAR.z + fz * 6.0;
  if (shake > 0.001){
    const a = shake * 0.16;
    camera.position.x += (Math.random() - 0.5) * a;
    camera.position.y += (Math.random() - 0.5) * a * 0.7;
    camera.position.z += (Math.random() - 0.5) * a;
    shake *= Math.exp(-7 * dt);
  }
  camera.lookAt(lookX, 1.15, lookZ);
  const targetFov = 60 + 9 * clamp(Math.abs(CAR.speed) / CAR.maxSpeed, 0, 1);
  camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-3 * dt));
  camera.updateProjectionMatrix();

  // audio is the page's business: it owns the AudioContext
  if (opts.onAudio) opts.onAudio(Math.abs(CAR.speed));
}


  // ---------- footpath height mask, rasterised from the same pavement geometry that is drawn ----------
  const PAVE = (() => {
    const m = W.paveMask;
    if (!m) return null;
    const bytes = b64ToBytes(m.data);
    return {cell: m.cell, n: m.n, data: bytes};
  })();

  function pavementAt(x, z){
    if (!PAVE) return null;
    const gx = Math.round((x + 500) / PAVE.cell);
    const gz = Math.round((z + 500) / PAVE.cell);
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

  const world = {
    scene, camera, input, auto, PHASE,
    groundHeight, solid, raycast2D, pavementAt, nearestPavement, batches,
    addSystem, tick,
    car: CAR,
    reset: resetCar,
    systems,
    device
  };

  // the world's own systems, in the shared phase order
  addSystem('vehicle', PHASE.vehicle, d => { if (input.drive !== false) step(d); });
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

  // ---------- chunked streaming ----------
  // Everything above is built as one mesh per material, which is fine for one square
  // kilometre and hopeless for four. Split each mesh into CHUNK-sized pieces once at
  // load and draw only the pieces around the car. Geometry and materials are shared, so
  // this buys a bounded triangle count at the cost of draw calls.
  const CHUNK = 250;
  const VIEW_CHUNKS = 1;              // the 3x3 block of chunks around the car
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

  (function buildChunks(){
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
        nm.name = (m.name || 'mesh') + '@' + k;
        scene.add(nm);
        reg(k, nm);
      }
      g.dispose();
    }

    const insts = scene.children.filter(o => o.isInstancedMesh && !o.userData.noChunk);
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
