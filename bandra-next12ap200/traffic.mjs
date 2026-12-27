// traffic.mjs - moving traffic and a real auto for the Bandra build.
//
// One module, one entry point: mountTraffic(ctx). Nothing runs at import time,
// nothing is fetched at runtime, everything is drawn from ctx.seed.
//
// ctx = { THREE, scene, camera, world, seed, stats }
//   world.lanes  (or ctx.lanes / ctx.W.lanes / globalThis.WORLD.lanes)
//                the road graph the engine itself drives on: [{pts:[[x,z],..], side, name, len}]
//   world.car    the drivable auto's state ({x,z,heading,speed}) - read only, for the
//                parked-auto keep-out and the "am I in the vehicle" test
//   world.auto.group  the parked auto's group - its body is replaced, its transform is not
//   world.addSystem(name, order, fn)  the engine's per-frame hook
//
// Returns { stats, dispose, honk, setHornEnabled, vehicles }
//
// Draw budget: 13 draw calls, ~26k triangles. Instance meshes per body type, one
// wheel mesh, one shadow mesh, one plate mesh.

const PI = Math.PI;

function mulberry32(a){
  return function(){
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// sRGB hex -> linear floats. The scene lights with Lambert and the engine's own
// vertex colours are linear, so painting in sRGB here keeps the yellow from going chalky.
function lin(hex){
  const r = (hex >> 16 & 255) / 255, g = (hex >> 8 & 255) / 255, b = (hex & 255) / 255;
  const f = (v) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  return [f(r), f(g), f(b)];
}
function shade(c, k){ return [c[0] * k, c[1] * k, c[2] * k]; }

const C = {
  /* rubber in shade, not a hole: #16181c on an unlit body read as a black ellipse.
     The rim was already here at 40% radius; what was missing was a hub inside it. */
  tyre:      lin(0x2b2e34),
  rim:       lin(0x8d949a),
  hub:       lin(0xb9bfc6),
  chrome:    lin(0xc3c8cb),
  dark:      lin(0x23262a),
  black:     lin(0x15171a),
  glass:     lin(0x3c4c58),
  glassLit:  lin(0x6f8798),
  plate:     lin(0xf1eee2),
  red:       lin(0xc02a1e),
  amber:     lin(0xe8a319),
  lamp:      lin(0xfdf3cf),
  skin:      lin(0x8a5a3b),
  skin2:     lin(0x6e4630),
  shirtA:    lin(0x3f6f9e),
  shirtB:    lin(0xa8412f),
  shirtC:    lin(0xd8d2c4),
  hair:      lin(0x1a1614),
  helmet:    lin(0x2b3038),
};

// ---------------------------------------------------------------- geometry builder
// Triangle soup with per-vertex colour. Every quad's winding is checked against the
// direction it is meant to face, so a face can never end up inside out.
function Builder(){ this.p = []; this.n = []; this.c = []; this.i = []; this.v = 0; }

Builder.prototype.tri = function(ax,ay,az, bx,by,bz, cx,cy,cz, col, out){
  let ux = bx-ax, uy = by-ay, uz = bz-az;
  let vx = cx-ax, vy = cy-ay, vz = cz-az;
  let nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx;
  const L = Math.hypot(nx, ny, nz) || 1;
  nx /= L; ny /= L; nz /= L;
  if (out && (nx*out[0] + ny*out[1] + nz*out[2]) < 0){
    const tx = bx, ty = by, tz = bz; bx = cx; by = cy; bz = cz; cx = tx; cy = ty; cz = tz;
    nx = -nx; ny = -ny; nz = -nz;
  }
  const b = this.v;
  this.p.push(ax,ay,az, bx,by,bz, cx,cy,cz);
  for (let k = 0; k < 3; k++){ this.n.push(nx,ny,nz); this.c.push(col[0],col[1],col[2]); }
  this.i.push(b, b+1, b+2);
  this.v += 3;
};

Builder.prototype.quad = function(ax,ay,az, bx,by,bz, cx,cy,cz, dx,dy,dz, col, out){
  let ux = bx-ax, uy = by-ay, uz = bz-az;
  let vx = cx-ax, vy = cy-ay, vz = cz-az;
  let nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx;
  const L = Math.hypot(nx, ny, nz) || 1;
  nx /= L; ny /= L; nz /= L;
  if (out && (nx*out[0] + ny*out[1] + nz*out[2]) < 0){
    // flip the winding: b and d swap
    const tx = bx, ty = by, tz = bz; bx = dx; by = dy; bz = dz; dx = tx; dy = ty; dz = tz;
    nx = -nx; ny = -ny; nz = -nz;
  }
  const b = this.v;
  this.p.push(ax,ay,az, bx,by,bz, cx,cy,cz, dx,dy,dz);
  for (let k = 0; k < 4; k++){ this.n.push(nx,ny,nz); this.c.push(col[0],col[1],col[2]); }
  this.i.push(b, b+1, b+2, b, b+2, b+3);
  this.v += 4;
};

// axis-aligned box; faces get their own normals so edges stay crisp
Builder.prototype.box = function(cx, cy, cz, sx, sy, sz, col, top){
  const x0 = cx - sx/2, x1 = cx + sx/2, y0 = cy - sy/2, y1 = cy + sy/2, z0 = cz - sz/2, z1 = cz + sz/2;
  const tc = top || col;
  this.quad(x0,y1,z0, x0,y1,z1, x1,y1,z1, x1,y1,z0, tc, [0,1,0]);      // top
  this.quad(x0,y0,z1, x0,y0,z0, x1,y0,z0, x1,y0,z1, col, [0,-1,0]);     // bottom
  this.quad(x1,y0,z1, x1,y0,z0, x1,y1,z0, x1,y1,z1, col, [1,0,0]);      // +x
  this.quad(x0,y0,z0, x0,y0,z1, x0,y1,z1, x0,y1,z0, col, [-1,0,0]);     // -x
  this.quad(x0,y0,z1, x1,y0,z1, x1,y1,z1, x0,y1,z1, col, [0,0,1]);      // +z
  this.quad(x1,y0,z0, x0,y0,z0, x0,y1,z0, x1,y1,z0, col, [0,0,-1]);     // -z
};

// box rotated about its own x axis (seats, screens)
Builder.prototype.boxX = function(cx, cy, cz, sx, sy, sz, rot, col){
  const c = Math.cos(rot), s = Math.sin(rot);
  const P = (dx, dy, dz) => [cx + dx, cy + dy*c - dz*s, cz + dy*s + dz*c];
  const a = P(-sx/2, sy/2, -sz/2), b = P(sx/2, sy/2, -sz/2), c2 = P(sx/2, sy/2, sz/2), d = P(-sx/2, sy/2, sz/2);
  const e = P(-sx/2, -sy/2, -sz/2), f = P(sx/2, -sy/2, -sz/2), g = P(sx/2, -sy/2, sz/2), h = P(-sx/2, -sy/2, sz/2);
  const nTop = [0, c, s];
  this.quad(a[0],a[1],a[2], d[0],d[1],d[2], c2[0],c2[1],c2[2], b[0],b[1],b[2], col, nTop);
  this.quad(e[0],e[1],e[2], f[0],f[1],f[2], g[0],g[1],g[2], h[0],h[1],h[2], col, [0,-c,-s]);
  this.quad(a[0],a[1],a[2], b[0],b[1],b[2], f[0],f[1],f[2], e[0],e[1],e[2], col, [0, s, -c]);
  this.quad(d[0],d[1],d[2], h[0],h[1],h[2], g[0],g[1],g[2], c2[0],c2[1],c2[2], col, [0, -s, c]);
  this.quad(b[0],b[1],b[2], c2[0],c2[1],c2[2], g[0],g[1],g[2], f[0],f[1],f[2], col, [1,0,0]);
  this.quad(a[0],a[1],a[2], e[0],e[1],e[2], h[0],h[1],h[2], d[0],d[1],d[2], col, [-1,0,0]);
};

// profile in the (z,y) plane, extruded along x - the auto's nose, a car's cabin
Builder.prototype.extrudeX = function(profile, x0, x1, col, capCol){
  const n = profile.length;
  for (let k = 0; k < n; k++){
    const a = profile[k], b = profile[(k + 1) % n];
    // side wall, outward normal from the profile winding
    const dz = b[0] - a[0], dy = b[1] - a[1];
    this.quad(x0, a[1], a[0], x1, a[1], a[0], x1, b[1], b[0], x0, b[1], b[0], col, [0, -dz, dy]);
  }
  // caps: fan from the profile's first point
  const cc = capCol || col;
  for (let k = 1; k < n - 1; k++){
    const a = profile[0], b = profile[k], c = profile[k + 1];
    this.tri(x1, a[1], a[0], x1, b[1], b[0], x1, c[1], c[0], cc, [1,0,0]);
    this.tri(x0, a[1], a[0], x0, c[1], c[0], x0, b[1], b[0], cc, [-1,0,0]);
  }
};

// cylinder with its axis along x (wheels) or y (poles, bars)
Builder.prototype.cyl = function(cx, cy, cz, r0, r1, h, seg, col, axis){
  const ax = axis || 'y';
  const put = (ang, rr, off) => {
    const u = Math.cos(ang) * rr, v = Math.sin(ang) * rr;
    if (ax === 'x') return [cx + off, cy + u, cz + v];
    if (ax === 'z') return [cx + u, cy + v, cz + off];
    return [cx + u, cy + off, cz + v];
  };
  for (let k = 0; k < seg; k++){
    const a0 = k / seg * PI * 2, a1 = (k + 1) / seg * PI * 2;
    const p0 = put(a0, r0, -h/2), p1 = put(a1, r0, -h/2), p2 = put(a1, r1, h/2), p3 = put(a0, r1, h/2);
    const nx = Math.cos((a0+a1)/2), ny = Math.sin((a0+a1)/2);
    const out = ax === 'x' ? [0, nx, ny] : ax === 'y' ? [nx, 0, ny] : [nx, ny, 0];
    this.quad(p0[0],p0[1],p0[2], p1[0],p1[1],p1[2], p2[0],p2[1],p2[2], p3[0],p3[1],p3[2], col, out);
  }
  // caps
  for (const s of [-1, 1]){
    const rr = s < 0 ? r0 : r1;
    for (let k = 1; k < seg - 1; k++){
      const a0 = k / seg * PI * 2, a1 = (k + 1) / seg * PI * 2;
      const c0 = put(0, 0, s * h/2), p1 = put(a0, rr, s * h/2), p2 = put(a1, rr, s * h/2);
      this.tri(c0[0],c0[1],c0[2], p1[0],p1[1],p1[2], p2[0],p2[1],p2[2], col,
        ax === 'x' ? [s,0,0] : ax === 'y' ? [0,s,0] : [0,0,s]);
    }
  }
};

Builder.prototype.geometry = function(THREE){
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
  g.setIndex(this.i);
  g.computeBoundingSphere();
  return g;
};

Builder.prototype.tris = function(){ return this.i.length / 3; };

// ---------------------------------------------------------------- the auto
// A Mumbai three-wheeler at 2.62 m long: open sides, green lower body and skirt,
// yellow belt and canopy, a bench you can see over, the meter pod with its red flag,
// the handlebar and fork, a single front wheel, mudguards, plates. Front is -z,
// origin is the ground between the wheels - the engine's rick group uses the same frame.
function buildAuto(cw, opts){
  const b = new Builder();
  const BODY = cw.body, BELT = cw.belt, SKIRT = cw.skirt, CANOPY = cw.canopy, SEAT = cw.seat;

  b.box(0, 0.30, 0.02, 1.02, 0.10, 2.02, C.dark);
  b.box(0, 0.40, 0.14, 1.16, 0.06, 1.80, C.dark);
  b.box(0, 0.30, 1.24, 1.20, 0.05, 0.16, C.dark);

  b.box(0, 0.56, 1.06, 1.28, 0.34, 0.48, SKIRT);
  b.box(0, 0.86, 1.18, 1.30, 0.46, 0.22, BODY);
  b.box(0, 1.08, 1.31, 0.84, 0.26, 0.04, C.glass);

  for (const sx of [-1, 1]){
    b.box(sx * 0.63, 0.57, 0.20, 0.06, 0.32, 1.76, SKIRT);
    b.box(sx * 0.645, 0.84, 0.18, 0.05, 0.26, 1.92, BELT);
  }

  b.extrudeX([[-0.70, 0.44], [-0.70, 1.06], [-1.12, 1.06], [-1.30, 0.92], [-1.30, 0.44]],
             -0.60, 0.60, BODY);
  b.box(0, 0.50, -1.31, 1.08, 0.14, 0.06, C.dark);
  b.box(0, 0.86, -1.32, 0.92, 0.10, 0.04, BELT);
  b.cyl(0, 0.90, -1.31, 0.10, 0.08, 0.05, 8, C.lamp, 'z');
  b.cyl(0, 0.90, -1.28, 0.12, 0.12, 0.03, 8, C.chrome, 'z');

  b.box(0, 1.00, -0.74, 1.14, 0.14, 0.20, C.dark);
  b.box(-0.32, 1.10, -0.80, 0.18, 0.14, 0.12, C.dark);
  b.box(-0.32, 1.11, -0.868, 0.13, 0.09, 0.02, C.plate);
  b.box(-0.32, 1.19, -0.865, 0.04, 0.07, 0.02, C.red);
  b.cyl(0, 1.14, -0.94, 0.028, 0.028, 0.66, 6, C.chrome, 'x');
  b.cyl(-0.30, 1.14, -0.94, 0.036, 0.036, 0.10, 6, C.black, 'x');
  b.cyl(0.30, 1.14, -0.94, 0.036, 0.036, 0.10, 6, C.black, 'x');
  for (const sx of [-1, 1]) b.box(sx * 0.09, 0.80, -1.03, 0.05, 0.60, 0.05, C.dark);
  b.box(0, 0.50, -1.06, 0.19, 0.08, 0.58, SKIRT);

  b.box(0, 0.70, 0.46, 1.18, 0.08, 0.58, C.dark);
  b.box(0, 0.80, 0.40, 1.12, 0.13, 0.54, SEAT);
  b.boxX(0, 1.02, 0.70, 1.12, 0.44, 0.10, -0.14, SEAT);

  b.box(0, 1.74, 0.08, 1.40, 0.07, 2.10, CANOPY);
  b.box(0, 1.70, 1.15, 1.40, 0.10, 0.10, CANOPY);
  b.box(0, 1.695, 0.08, 1.30, 0.02, 1.98, C.dark);
  for (const sx of [-1, 1]) b.box(sx * 0.69, 1.70, 0.08, 0.05, 0.10, 2.08, SKIRT);
  for (const sx of [-1, 1]) for (const pz of [-0.62, 0.26, 1.08])
    b.box(sx * 0.62, 1.40, pz, 0.05, 0.64, 0.05, C.dark);

  for (const sx of [-1, 1]) b.box(sx * 0.50, 0.70, 1.30, 0.10, 0.07, 0.03, C.red);
  b.box(0, 0.44, 1.31, 1.24, 0.10, 0.07, C.chrome);

  if (!opts || opts.driver !== false) buildDriver(b);
  return b;
}

// the driver, separate from the body: when the player is sitting in the parked auto the
// seat has to be empty, and a head 30 cm in front of the chase camera is not a detail
function buildDriver(b){
  b.box(0, 1.02, -0.40, 0.34, 0.44, 0.24, C.shirtA);
  b.box(0, 1.33, -0.42, 0.20, 0.22, 0.19, C.skin);
  b.box(0, 1.46, -0.42, 0.22, 0.06, 0.21, C.dark);
  for (const sx of [-1, 1]) b.boxX(sx * 0.19, 1.12, -0.62, 0.09, 0.09, 0.40, 0.85, C.shirtA);
  return b;
}

// ---------------------------------------------------------------- bike + rider
function buildBike(paint){
  const b = new Builder();
  b.box(0, 0.60, 0.04, 0.15, 0.12, 1.02, C.dark);
  b.box(0, 0.78, -0.16, 0.25, 0.19, 0.46, paint);
  b.box(0, 0.79, 0.36, 0.24, 0.10, 0.52, C.black);
  b.box(0, 0.52, 0.66, 0.17, 0.06, 0.40, paint);
  b.box(0, 0.66, -0.66, 0.17, 0.05, 0.32, paint);
  for (const sx of [-1, 1]) b.box(sx * 0.075, 0.62, -0.62, 0.05, 0.52, 0.05, C.chrome);
  b.cyl(0, 0.96, -0.56, 0.022, 0.022, 0.58, 6, C.dark, 'x');
  b.box(0, 0.92, -0.68, 0.15, 0.13, 0.09, C.lamp);
  b.box(0, 0.42, 0.04, 0.26, 0.26, 0.34, C.dark);
  b.cyl(0.15, 0.40, 0.34, 0.05, 0.042, 0.72, 6, C.chrome, 'z');
  b.box(0, 0.34, 0.30, 0.30, 0.04, 0.30, C.dark);
  return b;
}

function buildRider(shirt, trouser, pillion){
  const b = new Builder();
  b.boxX(0, 1.04, 0.02, 0.36, 0.50, 0.24, 0.16, shirt);
  b.box(0, 1.35, -0.06, 0.20, 0.21, 0.20, C.skin);
  b.box(0, 1.44, -0.06, 0.23, 0.13, 0.23, C.helmet);
  b.box(0, 1.40, -0.17, 0.18, 0.08, 0.02, C.glass);
  for (const sx of [-1, 1]){
    b.boxX(sx * 0.17, 1.02, -0.26, 0.09, 0.09, 0.46, 1.15, shirt);
    b.boxX(sx * 0.13, 0.62, 0.10, 0.14, 0.44, 0.20, -0.35, trouser);
    b.box(sx * 0.15, 0.40, 0.02, 0.12, 0.34, 0.14, trouser);
  }
  if (pillion){
    b.boxX(0, 1.06, 0.44, 0.26, 0.46, 0.36, 0.10, shirt);
    b.box(0.02, 1.34, 0.46, 0.19, 0.20, 0.19, C.skin);
    b.box(0.02, 1.43, 0.46, 0.20, 0.10, 0.20, C.hair);
    b.box(0.20, 0.66, 0.42, 0.13, 0.36, 0.30, trouser);
    b.box(0.20, 0.44, 0.46, 0.10, 0.14, 0.22, C.skin);
  }
  return b;
}

// ---------------------------------------------------------------- car / taxi
function buildCar(paint, roof){
  const b = new Builder();
  const RF = roof || paint;
  b.box(0, 0.56, 0, 1.60, 0.52, 3.78, paint);
  b.box(0, 0.84, -1.48, 1.54, 0.12, 0.88, paint);
  b.box(0, 0.84, 1.62, 1.54, 0.12, 0.56, paint);
  b.extrudeX([[-1.36, 0.80], [-0.72, 1.44], [0.96, 1.44], [1.32, 0.80]], -0.73, 0.73, C.glass);
  b.box(0, 1.46, 0.10, 1.50, 0.05, 1.72, RF);
  for (const sx of [-1, 1]){
    b.box(sx * 0.72, 1.13, -0.72, 0.06, 0.66, 0.10, paint);
    b.box(sx * 0.72, 1.13, 0.96, 0.06, 0.66, 0.10, paint);
    b.box(sx * 0.72, 1.14, 0.12, 0.05, 0.60, 0.06, paint);
  }
  b.box(0, 0.42, -1.93, 1.58, 0.24, 0.14, C.dark);
  b.box(0, 0.42, 1.93, 1.58, 0.24, 0.14, C.dark);
  b.box(0, 0.72, -1.94, 0.94, 0.13, 0.05, C.dark);
  for (const sx of [-1, 1]){
    b.box(sx * 0.56, 0.80, -1.93, 0.30, 0.14, 0.06, C.lamp);
    b.box(sx * 0.62, 0.84, 1.93, 0.22, 0.16, 0.05, C.red);
    b.box(sx * 0.84, 1.10, -0.86, 0.11, 0.09, 0.16, paint);
    b.box(sx * 0.80, 0.60, 0.02, 0.04, 0.06, 2.60, C.dark);
  }
  return b;
}

function buildTaxi(){
  const b = buildCar(lin(0x17191b), lin(0xf0c020));
  b.box(0, 1.56, -0.20, 0.72, 0.15, 0.26, C.amber);
  b.box(0, 1.56, -0.34, 0.30, 0.09, 0.02, C.dark);
  return b;
}

// ---------------------------------------------------------------- bus / truck
function buildBus(){
  const b = new Builder();
  b.box(0, 0.92, 0, 2.44, 1.24, 10.40, C.red);
  b.box(0, 2.02, 0, 2.44, 1.00, 10.40, C.red);
  b.box(0, 1.56, 0, 2.46, 0.20, 10.40, lin(0xe8e0c8));
  b.box(0, 2.12, 0.10, 2.47, 0.68, 9.10, C.glass);
  b.box(0, 2.74, 0, 2.28, 0.14, 10.20, lin(0xded6c0));
  b.box(0, 2.16, -5.18, 2.16, 0.94, 0.08, C.glass);
  b.box(0, 2.68, -5.18, 1.70, 0.26, 0.06, C.dark);
  b.box(0, 0.62, -5.20, 2.38, 0.44, 0.12, C.dark);
  b.box(0, 0.62, 5.20, 2.38, 0.44, 0.12, C.dark);
  for (const sx of [-1, 1]){
    b.box(sx * 0.92, 0.80, -5.21, 0.30, 0.20, 0.06, C.lamp);
    b.box(sx * 1.00, 0.86, 5.21, 0.22, 0.24, 0.06, C.red);
    b.box(sx * 1.235, 1.30, -3.60, 0.02, 1.10, 1.10, C.dark);
    b.box(sx * 1.235, 1.30, 3.30, 0.02, 1.10, 1.10, C.dark);
  }
  return b;
}

function buildTruck(){
  const b = new Builder();
  const W = lin(0xe9e6dc);
  b.box(0, 1.02, -1.44, 1.56, 1.10, 1.52, W);
  b.box(0, 1.30, -2.22, 1.42, 0.64, 0.06, C.glass);
  b.box(0, 0.70, -2.24, 1.50, 0.30, 0.08, C.dark);
  for (const sx of [-1, 1]) b.box(sx * 0.52, 0.86, -2.25, 0.26, 0.16, 0.06, C.lamp);
  b.box(0, 1.24, 0.80, 1.70, 1.36, 2.86, lin(0xd8d4c8));
  b.box(0, 1.96, 0.80, 1.72, 0.16, 2.90, lin(0x5a5f63));
  b.box(0, 0.44, -2.26, 1.56, 0.22, 0.12, C.dark);
  b.box(0, 0.44, 2.24, 1.60, 0.22, 0.12, C.dark);
  b.box(0, 1.02, -0.62, 1.58, 0.90, 0.30, W);
  return b;
}

// ---------------------------------------------------------------- the road graph
// The engine already ships a directional lane per carriageway: each lane's points run
// in the direction traffic flows on it. Traffic follows those lanes, chained into
// routes long enough that a vehicle leaving one end is far out of sight.
const TYPES = {
  auto:  { len: 2.62, wid: 1.34, v0: 9.4,  aMax: 1.9, b: 2.7, T: 1.00, s0: 2.1,
           wheelR: 0.245, wheelW: 0.13, plateY: 0.56, plateF: -1.36, plateR: 1.36, horn: 'auto',
           wheels: [[0, 0.245, -1.02], [-0.56, 0.245, 0.78], [0.56, 0.245, 0.78]] },
  car:   { len: 3.95, wid: 1.62, v0: 12.2, aMax: 2.0, b: 2.8, T: 1.05, s0: 2.4,
           wheelR: 0.30, wheelW: 0.16, plateY: 0.50, plateF: -1.98, plateR: 1.98, horn: 'car',
           wheels: [[-0.72, 0.30, -1.25], [0.72, 0.30, -1.25], [-0.72, 0.30, 1.25], [0.72, 0.30, 1.25]] },
  taxi:  { len: 3.95, wid: 1.62, v0: 11.8, aMax: 2.0, b: 2.8, T: 1.05, s0: 2.4,
           wheelR: 0.30, wheelW: 0.16, plateY: 0.50, plateF: -1.98, plateR: 1.98, horn: 'car',
           wheels: [[-0.72, 0.30, -1.25], [0.72, 0.30, -1.25], [-0.72, 0.30, 1.25], [0.72, 0.30, 1.25]] },
  bike:  { len: 2.05, wid: 0.62, v0: 11.6, aMax: 2.2, b: 3.0, T: 0.90, s0: 1.7,
           wheelR: 0.30, wheelW: 0.10, plateY: 0.56, plateF: -0.92, plateR: 0.92, horn: 'bike',
           wheels: [[0, 0.30, -0.62], [0, 0.30, 0.62]] },
  bus:   { len: 10.60, wid: 2.45, v0: 8.0, aMax: 1.4, b: 2.4, T: 1.30, s0: 3.4,
           wheelR: 0.50, wheelW: 0.26, plateY: 0.62, plateF: -5.30, plateR: 5.30, horn: 'bus',
           wheels: [[-1.05, 0.50, -3.40], [1.05, 0.50, -3.40], [-1.05, 0.50, 3.40], [1.05, 0.50, 3.40]] },
  truck: { len: 4.50, wid: 1.70, v0: 9.2, aMax: 1.7, b: 2.6, T: 1.15, s0: 2.6,
           wheelR: 0.30, wheelW: 0.18, plateY: 0.50, plateF: -2.30, plateR: 2.30, horn: 'car',
           wheels: [[-0.76, 0.30, -1.35], [0.76, 0.30, -1.35], [-0.76, 0.30, 1.50], [0.76, 0.30, 1.50]] },
};

function prepLanes(raw){
  const out = [];
  for (let i = 0; i < raw.length; i++){
    const l = raw[i];
    const pts = [];
    for (const p of (l.pts || [])){
      if (!p || !isFinite(p[0]) || !isFinite(p[1])) continue;
      const q = pts[pts.length - 1];
      if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.4) continue;
      pts.push([p[0], p[1]]);
    }
    if (pts.length < 2) continue;
    const cum = [0];
    for (let k = 1; k < pts.length; k++)
      cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    const total = cum[cum.length - 1];
    if (total < 30) continue;
    out.push({ pts, cum, total, name: l.name || '', side: l.side || 0, i, kerb: 0 });
  }
  return out;
}

// where the pavement is, per lane, so a wide vehicle can keep off the kerb
function markKerbs(lanes, world){
  if (!world || typeof world.pavementAt !== 'function') return;
  for (const l of lanes){
    let left = 0, right = 0, n = 0;
    for (let k = 1; k < l.pts.length; k++){
      const ax = l.pts[k - 1][0], az = l.pts[k - 1][1], bx = l.pts[k][0], bz = l.pts[k][1];
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
      if (L < 1) continue;
      const nx = -dz / L, nz = dx / L;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (world.pavementAt(mx + nx * 2.3, mz + nz * 2.3) !== null) left++;
      if (world.pavementAt(mx - nx * 2.3, mz - nz * 2.3) !== null) right++;
      n++;
    }
    if (!n) continue;
    l.kerb = left > right * 1.5 ? 1 : right > left * 1.5 ? -1 : 0;
  }
}

// chain lanes into routes, seeded from the lanes nearest the anchor so the street the
// player is standing on becomes the longest chain in the network
function chainLanes(lanes, anchor){
  const dist = (l) => {
    let best = 1e9;
    for (const p of l.pts){ const d = Math.hypot(p[0] - anchor[0], p[1] - anchor[1]); if (d < best) best = d; }
    return best;
  };
  const order = lanes.slice().sort((a, b) => dist(a) - dist(b));
  const dirStart = (l) => Math.atan2(l.pts[1][0] - l.pts[0][0], l.pts[1][1] - l.pts[0][1]);
  const dirEnd = (l) => Math.atan2(l.pts[l.pts.length - 1][0] - l.pts[l.pts.length - 2][0],
                                     l.pts[l.pts.length - 1][1] - l.pts[l.pts.length - 2][1]);
  const used = new Set();
  const routes = [];
  for (const seed of order){
    if (used.has(seed)) continue;
    used.add(seed);
    const chain = [seed];
    let total = seed.total;
    // forward
    for (let guard = 0; guard < 14; guard++){
      const cur = chain[chain.length - 1];
      const pe = cur.pts[cur.pts.length - 1], de = dirEnd(cur);
      let best = null;
      for (const m of lanes){
        if (used.has(m)) continue;
        const dd = Math.hypot(m.pts[0][0] - pe[0], m.pts[0][1] - pe[1]);
        if (dd > 26) continue;
        const ang = Math.abs(((dirStart(m) - de + PI * 3) % (PI * 2)) - PI);
        if (ang > 1.05) continue;
        const score = dd + ang * 14 + (m.name === cur.name ? 0 : 7);
        if (!best || score < best.score) best = { score, m };
      }
      if (!best || total + best.m.total > 2600) break;
      chain.push(best.m); used.add(best.m); total += best.m.total;
    }
    // backward
    for (let guard = 0; guard < 14; guard++){
      const cur = chain[0];
      const ps = cur.pts[0], ds = dirStart(cur);
      let best = null;
      for (const m of lanes){
        if (used.has(m)) continue;
        const pe = m.pts[m.pts.length - 1];
        const dd = Math.hypot(pe[0] - ps[0], pe[1] - ps[1]);
        if (dd > 26) continue;
        const ang = Math.abs(((dirEnd(m) - ds + PI * 3) % (PI * 2)) - PI);
        if (ang > 1.05) continue;
        const score = dd + ang * 14 + (m.name === cur.name ? 0 : 7);
        if (!best || score < best.score) best = { score, m };
      }
      if (!best || total + best.m.total > 2600) break;
      chain.unshift(best.m); used.add(best.m); total += best.m.total;
    }
    if (total < 90) continue;
    const pts = [], cum = [0], names = new Set(), kerbs = new Set();
    for (const l of chain){
      names.add(l.name);
      if (l.kerb) kerbs.add(l.kerb);
      for (const p of l.pts){
        const q = pts[pts.length - 1];
        if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.4) continue;
        if (pts.length) cum.push(cum[cum.length - 1] + Math.hypot(p[0] - q[0], p[1] - q[1]));
        pts.push(p);
      }
    }
    if (pts.length < 3) continue;
    const len = cum[cum.length - 1];
    if (len < 90) continue;
    // coarse samples for "where am I on this route"
    const samp = [];
    for (let s = 0; s < len; s += 4){
      const p = sample(pts, cum, s);
      samp.push([p[0], p[1], s]);
    }
    routes.push({ pts, cum, len, samp, names: Array.from(names), kerb: kerbs.size === 1 ? Array.from(kerbs)[0] : 0,
                  sNear: 0, winA: 0, winB: 0, vehicles: [], gateOpen: true, gateT: 0,
                  rnd: mulberry32((seed * 7919 + routes.length * 104729) >>> 0) });
  }
  return routes;
}

function sample(pts, cum, s){
  const n = pts.length;
  if (s <= 0) s = 0;
  if (s >= cum[n - 1]) s = cum[n - 1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1){
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= s) lo = mid; else hi = mid;
  }
  const seg = (cum[hi] - cum[lo]) || 1;
  const f = (s - cum[lo]) / seg;
  const ax = pts[lo][0], az = pts[lo][1], bx = pts[hi][0], bz = pts[hi][1];
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
  return [ax + dx * f, az + dz * f, dx / L, dz / L];
}

// ---------------------------------------------------------------- plates + shadow paint
/* EIGHT TRADE PLATES, AND NONE OF THEM CAN BE A PRIVATE REGISTRATION.
   An Indian plate is SS-NN-SS-NNNN, where NN is the RTO office and offices are numbered
   from 01: no state issues 00. So the prefix here cannot resolve to an office and a Vahan
   lookup fails on the number rather than on a missing record. TR marks a trade plate, the
   series a dealer carries on vehicles it is moving and has not registered - which is what
   these vehicles are. Same eight strings, same twelve characters, same atlas cell size. */
const PLATES = ['MH 00 TR 0001', 'MH 00 TR 0002', 'MH 00 TR 0003', 'MH 00 TR 0004',
                'MH 00 TR 0005', 'MH 00 TR 0006', 'MH 00 TR 0007', 'MH 00 TR 0008'];

function plateTexture(THREE){
  // eight plates in one 4x2 atlas: one draw call, eight numbers, picked per instance
  const CW = 256, CH = 72;
  const c = document.createElement('canvas');
  c.width = CW * 4; c.height = CH * 2;
  const g = c.getContext('2d');
  for (let i = 0; i < 8; i++){
    const x = (i % 4) * CW, y = Math.floor(i / 4) * CH;
    g.fillStyle = '#e9e6d8'; g.fillRect(x, y, CW, CH);
    g.strokeStyle = '#151515'; g.lineWidth = 5; g.strokeRect(x + 5, y + 5, CW - 10, CH - 10);
    g.fillStyle = '#141414';
    g.font = 'bold 44px "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(PLATES[i], x + CW / 2, y + CH / 2 + 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function shadowTexture(THREE){
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grd.addColorStop(0, 'rgba(0,0,0,0.62)');
  grd.addColorStop(0.55, 'rgba(0,0,0,0.42)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- mount
export function mountTraffic(ctx){
  const THREE = ctx && ctx.THREE;
  const scene = ctx && ctx.scene;
  const camera = (ctx && ctx.camera) || null;
  const world = (ctx && ctx.world) || null;
  const opts = (ctx && ctx.options) || {};
  const seed = ((ctx && ctx.seed) | 0) || 7;
  const rnd = mulberry32(seed * 2654435761 >>> 0);
  const W = (ctx && ctx.W) || (typeof globalThis !== 'undefined' ? globalThis.WORLD : null);

  const out = {
    stats: { drawCalls: 0, triangles: 0, vehicles: 0, routes: 0, lanes: 0, byType: {} },
    vehicles: [], update(){}, honk(){}, setHornEnabled(){}, dispose(){},
  };
  if (!THREE || !scene) return out;

  const laneSource = (world && world.lanes) ? 'world.lanes'
    : (ctx && ctx.lanes) ? 'ctx.lanes'
    : (ctx && ctx.W && ctx.W.lanes) ? 'ctx.W.lanes'
    : (W && W.lanes) ? 'globalThis.WORLD.lanes' : 'none';
  const rawLanes = ((world && world.lanes) || (ctx && ctx.lanes) || (W && W.lanes) || []);
  const lanes = prepLanes(rawLanes);
  if (!lanes.length){
    if (typeof console !== 'undefined') console.warn('[traffic] no lane data on ctx.world.lanes / WORLD.lanes - nothing mounted');
    return out;
  }
  markKerbs(lanes, world);

  const anchor0 = (() => {
    if (ctx && ctx.anchor) return [ctx.anchor[0], ctx.anchor[1]];
    if (world && world.car && isFinite(world.car.x)) return [world.car.x, world.car.z];
    if (camera && isFinite(camera.position.x)) return [camera.position.x, camera.position.z];
    return [lanes[0].pts[0][0], lanes[0].pts[0][1]];
  })();

  const routes = chainLanes(lanes, anchor0);

  // ---------------- geometry
  const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const plateTex = plateTexture(THREE);
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex, side: THREE.DoubleSide });
  const plateMatI = new THREE.MeshBasicMaterial({ map: plateTex, side: THREE.DoubleSide });
  let plateShaderPatched = false;
  plateMatI.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader;
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n#ifdef USE_MAP\n' +
      ' vMapUv = vec2(vMapUv.x * 0.25 + mod(aCell, 4.0) * 0.25, vMapUv.y * 0.5 + floor(aCell * 0.25) * 0.5);\n' +
      '#endif');
    plateShaderPatched = true;
  };
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTexture(THREE), transparent: true,
    depthWrite: false, opacity: 0.85 });

  const cwA = { body: lin(0xf2c31c), belt: lin(0xf6cc2a), skirt: lin(0x1d6b3c), canopy: lin(0xf2c31c), seat: lin(0x27452f) };
  const cwB = { body: lin(0x1b1e21), belt: lin(0xf2c31c), skirt: lin(0x1b1e21), canopy: lin(0xf2c31c), seat: lin(0x2c3a33) };
  const geoAutoA = buildAuto(cwA).geometry(THREE);
  const geoAutoNoDriver = buildAuto(cwA, { driver: false }).geometry(THREE);
  const geoDriver = buildDriver(new Builder()).geometry(THREE);
  const geoAutoB = buildAuto(cwB).geometry(THREE);
  const geoCar   = buildCar(lin(0xd9d6cd)).geometry(THREE);
  const geoTaxi  = buildTaxi().geometry(THREE);
  const geoBike  = buildBike(lin(0x8f2a22)).geometry(THREE);
  const geoRider = buildRider(C.shirtB, lin(0x2b3038), false).geometry(THREE);
  const geoPillion = buildRider(C.shirtC, lin(0x4a2f3a), true).geometry(THREE);
  const geoBus   = buildBus().geometry(THREE);
  const geoTruck = buildTruck().geometry(THREE);
  const wheelB = new Builder();
  wheelB.cyl(0, 0, 0, 1, 1, 1, 10, C.tyre, 'x');
  wheelB.cyl(0, 0, 0, 0.40, 0.40, 1.06, 10, C.rim, 'x');
  wheelB.cyl(0, 0, 0, 0.17, 0.17, 1.10, 8, C.hub, 'x');
  const geoWheel = wheelB.geometry(THREE);

  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  const plateGeo = new THREE.PlaneGeometry(1, 1);
  const plateGeoI = new THREE.PlaneGeometry(1, 1);

  // ---------------- the fleet plan
  // Autos are the street: 16 of the 41 vehicles. Bikes filter, two cars are white
  // hatchbacks, one is the black-and-yellow taxi, one BEST bus and two tempos.
  const PLAN = [
    ['autoA', 13, 'auto'], ['autoB', 7, 'auto'], ['car', 12, 'car'], ['taxi', 4, 'taxi'],
    ['bike', 13, 'bike'], ['bus', 2, 'bus'], ['truck', 3, 'truck'],
  ];
  const GEO = { autoA: geoAutoA, autoB: geoAutoB, car: geoCar, taxi: geoTaxi,
                bike: geoBike, bus: geoBus, truck: geoTruck };
  const meshes = [];
  const V = [];

  function makeInst(name, geo, count, mat){
    const m = new THREE.InstancedMesh(geo, mat || bodyMat, Math.max(1, count));
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.name = name;
    m.count = count;
    scene.add(m);
    meshes.push(m);
    return m;
  }

  const counts = {};
  for (const [key, n] of PLAN) counts[key] = n;
  const meshByKey = {};
  for (const [key, n] of PLAN) meshByKey[key] = makeInst('traffic-' + key, GEO[key], n);
  const riderMesh = makeInst('traffic-rider', geoRider, counts.bike);
  const pillionMesh = makeInst('traffic-pillion', geoPillion, counts.bike);
  const wheelMesh = makeInst('traffic-wheels', geoWheel, 190);
  const shadowMesh = makeInst('traffic-shadow', shadowGeo, 64, shadowMat);
  const plateMesh = makeInst('traffic-plates', plateGeoI, 128, plateMatI);
  const plateCells = new Float32Array(128);
  plateGeoI.setAttribute('aCell', new THREE.InstancedBufferAttribute(plateCells, 1));
  shadowMesh.renderOrder = 1;
  plateMesh.renderOrder = 2;

  const slot = {};
  for (const k in meshByKey) slot[k] = 0;
  let riderSlot = 0, pillionSlot = 0, wheelSlot = 0, shadowSlot = 0, plateSlot = 0;

  const BIKE_SHIRTS = [C.shirtB, C.shirtC, lin(0x2e4a2f), lin(0x6b5a3a)];

  function addVehicle(typeKey, meshKey){
    const T = TYPES[typeKey];
    const v = {
      key: typeKey, T, mesh: meshByKey[meshKey], slot: slot[meshKey]++,
      len: T.len, wid: T.wid, v0: T.v0 * (0.88 + rnd() * 0.26),
      aMax: T.aMax, b: T.b, Tt: T.T, s0: T.s0,
      route: null, s: 0, v: 0, o: 0, spin: 0, state: 'wait', wait: rnd() * 2,
      phase: rnd() * PI * 2, wob: 0.9 + rnd() * 0.9,
      wobAmp: typeKey === 'bike' ? 0.34 : typeKey === 'bus' || typeKey === 'truck' ? 0.04 : 0.12,
      honkAt: 4 + rnd() * 30, horn: T.horn, rnd: mulberry32((seed + V.length * 7919) >>> 0),
      rider: null, pillion: null, cell: V.length % 8,
      passOff: 0, passTarget: 0, passT: 0, blockT: 0,
    };
    if (typeKey === 'bike'){
      const withP = V.filter(x => x.key === 'bike').length % 2 === 0;
      v.rider = riderSlot++;
      v.pillion = withP ? pillionSlot++ : -1;
    }
    V.push(v);
    return v;
  }

  for (const [key, n, typeKey] of PLAN){
    for (let i = 0; i < n; i++) addVehicle(typeKey, key);
  }
  riderMesh.count = riderSlot;
  pillionMesh.count = Math.max(1, pillionSlot);

  // the engine ships a placeholder fleet of 12 boxes driving the same lanes. Two traffic
  // systems would drive through each other, so the placeholder is switched off here and
  // switched back on in dispose. options.hideLegacyFleet === false leaves it alone.
  const legacy = scene.getObjectByName ? scene.getObjectByName('traffic') : null;
  if (legacy && opts.hideLegacyFleet !== false) legacy.visible = false;

  // ---------------- the parked auto: the engine keeps the transform, we replace the body
  let parked = null;
  if (opts.parkedAuto !== false){
    const grp = (opts.parkedAuto && opts.parkedAuto.isObject3D) ? opts.parkedAuto
              : (world && world.auto && world.auto.group) || null;
    if (grp){
      const hidden = [];
      for (const ch of grp.children.slice()){ hidden.push([ch, ch.visible]); ch.visible = false; }
      const body = new THREE.Mesh(geoAutoNoDriver, bodyMat);
      body.name = 'traffic-parked-auto';
      grp.add(body);
      const driver = new THREE.Mesh(geoDriver, bodyMat);
      driver.name = 'traffic-parked-driver';
      grp.add(driver);
      const addPlate = (y, z, flip) => {
        const p = new THREE.Mesh(plateGeo, plateMat);
        p.scale.set(0.34, 0.11, 1);
        p.position.set(0, y, z);
        if (flip) p.rotation.y = PI;
        p.name = 'traffic-parked-plate';
        grp.add(p);
        return p;
      };
      const pf = addPlate(TYPES.auto.plateY, TYPES.auto.plateF, true);
      const pr = addPlate(TYPES.auto.plateY, TYPES.auto.plateR, false);
      const wb = new Builder();
      for (const w of TYPES.auto.wheels){
        wb.cyl(w[0], w[1], w[2], TYPES.auto.wheelR, TYPES.auto.wheelR, TYPES.auto.wheelW, 10, C.tyre, 'x');
        wb.cyl(w[0], w[1], w[2], TYPES.auto.wheelR * 0.42, TYPES.auto.wheelR * 0.42, TYPES.auto.wheelW * 1.06, 10, C.rim, 'x');
        wb.cyl(w[0], w[1], w[2], TYPES.auto.wheelR * 0.18, TYPES.auto.wheelR * 0.18, TYPES.auto.wheelW * 1.10, 8, C.hub, 'x');
      }
      const wheels = new THREE.Mesh(wb.geometry(THREE), bodyMat);
      wheels.name = 'traffic-parked-wheels';
      grp.add(wheels);
      parked = { grp, body, wheels, driver, plates: [pf, pr], hidden,
        restore(){
          grp.remove(body); grp.remove(wheels); grp.remove(driver); grp.remove(pf); grp.remove(pr);
          for (const [ch, vis] of hidden) ch.visible = vis;
        } };
    }
  }

  // ---------------- where the traffic is
  // The population follows the player: routes near the anchor are active, and every
  // active route keeps its vehicles inside a window around the player, so the street
  // he is on is always the busy one. Entries and exits happen at the window ends,
  // 150 m behind and 330 m ahead - inside the fog - and fade over 5 m.
  let time = 0, nextAnchor = 0;
  const anchor = [anchor0[0], anchor0[1]];
  let active = [];
  const obs = [{ x: 0, z: 0, r: 0 }, { x: 0, z: 0, r: 0 }];
  let obsN = 0;

  function routeDist(r){
    let best = 1e9;
    for (let i = 0; i < r.samp.length; i += 2){
      const d = Math.hypot(r.samp[i][0] - anchor[0], r.samp[i][1] - anchor[1]);
      if (d < best) best = d;
    }
    return best;
  }

  function pickActive(){
    const scored = routes.map(r => ({ r, d: routeDist(r) })).sort((a, b) => a.d - b.d);
    const keep = [];
    for (const s of scored){
      if (s.d > 45 && keep.length >= 2) break;
      if (keep.length >= 5) break;
      s.r._d = s.d;
      keep.push(s.r);
    }
    for (const r of keep){
      let best = 1e9, bs = 0;
      for (const p of r.samp){
        const d = Math.hypot(p[0] - anchor[0], p[1] - anchor[1]);
        if (d < best){ best = d; bs = p[2]; }
      }
      r.sNear = bs;
      r.winA = Math.max(0, bs - 140);
      r.winB = Math.min(r.len, bs + 235);
      if (r.winB - r.winA < 80){ r.winA = Math.max(0, r.winB - 150); }
    }
    return keep.filter(r => r.winB - r.winA >= 60);
  }

  function seatVehicles(list){
    for (const r of routes) r.vehicles.length = 0;
    if (!list.length) return;
    // the street he is standing on gets the traffic: weight each route by its window
    // and by how near it is, so two lanes at his feet are busier than a road 40 m off
    const wins = list.map(r => Math.max(60, r.winB - r.winA) / (1 + (r._d || 0) / 25));
    const totW = wins.reduce((a, b) => a + b, 0) || 1;
    const counts = wins.map(w => Math.max(3, Math.round(V.length * w / totW)));
    let sum = counts.reduce((a, b) => a + b, 0);
    while (sum > V.length){ let i = counts.indexOf(Math.max.apply(null, counts)); counts[i]--; sum--; }
    while (sum < V.length){ let i = counts.indexOf(Math.min.apply(null, counts)); counts[i]++; sum++; }
    let idx = 0;
    for (let i = 0; i < list.length; i++){
      const r = list[i];
      const n = counts[i];
      let s = r.winA + 8 + r.rnd() * 12;
      let knot = 0, knotSize = 2 + Math.floor(r.rnd() * 4);
      for (let k = 0; k < n && idx < V.length; k++){
        if (k > 0){
          if (knot >= knotSize){ s += 34 + r.rnd() * 52; knot = 0; knotSize = 2 + Math.floor(r.rnd() * 4); }
          else { s += 9 + r.rnd() * 9; knot++; }
        }
        if (s > r.winB - 10) s = r.winA + 6 + r.rnd() * 10;
        const v = V[idx++];
        v.route = r; v.s = s; v.v = Math.min(v.v0, 5 + r.rnd() * 5);
        v.state = 'run'; v.spin = 0;
        r.vehicles.push(v);
      }
    }
  }

  function refreshAnchor(force){
    // the player, not the camera: the camera is placed after the modules mount, and a
    // camera at the origin put the whole fleet on the wrong street
    const foot = (typeof globalThis !== 'undefined') ? globalThis.__foot : null;
    const pl = (foot && foot.game && foot.game.player) || null;
    const src = (pl && isFinite(pl.x)) ? pl
              : (world && world.car && isFinite(world.car.x)) ? world.car
              : (camera && isFinite(camera.position.x)) ? camera.position : null;
    if (src){
      const nx = src.x, nz = src.z;
      if (!force && Math.hypot(nx - anchor[0], nz - anchor[1]) < 22) return;
      anchor[0] = nx; anchor[1] = nz;
    }
    const list = pickActive();
    const same = list.length === active.length && list.every((r, i) => r === active[i]);
    active = list;
    if (!same) seatVehicles(active);
  }

  // ---------------- per frame
  const _m = new THREE.Matrix4(), _mR = new THREE.Matrix4(), _mS = new THREE.Matrix4(), _mY = new THREE.Matrix4();
  const _v3 = new THREE.Vector3();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

  function writeInstance(mesh, slot, x, y, z, theta, sx, sy, sz){
    const c = Math.cos(theta), s = Math.sin(theta);
    _m.set(c * sx, 0, s * sx, x,
           0, sy, 0, y,
           -s * sz, 0, c * sz, z,
           0, 0, 0, 1);
    mesh.setMatrixAt(slot, _m);
  }

  function update(dt){
    if (!(dt > 0)) return;
    dt = Math.min(0.1, dt);
    time += dt;
    if (time >= nextAnchor){ nextAnchor = time + 0.8; refreshAnchor(false); }

    obsN = 0;
    if (world && world.car && isFinite(world.car.x)){
      obs[0].x = world.car.x; obs[0].z = world.car.z; obs[0].r = 1.45; obs[0].driven = !!world.car.driverSeated; obsN = 1;
    }
    const foot = (typeof globalThis !== 'undefined') ? globalThis.__foot : null;
    const seated = inVehicle();
    if (!seated && foot && foot.game && foot.game.player && isFinite(foot.game.player.x)){
      obs[obsN].x = foot.game.player.x; obs[obsN].z = foot.game.player.z; obs[obsN].r = 0.5; obsN++;
    }

    for (const r of active){
      const list = r.vehicles;
      if (!list.length) continue;
      // the gate: bursts of traffic, then a gap - this is what makes knots, not a queue
      r.gateT -= dt;
      if (r.gateT <= 0){
        r.gateOpen = !r.gateOpen;
        r.gateT = r.gateOpen ? (2.4 + r.rnd() * 2.8) : (4.6 + r.rnd() * 6.4);
      }
      list.sort((a, b) => a.s - b.s);
      // a vehicle that fell behind a moving window is off the map: re-enter at the front
      for (const v of list){
        if (v.state === 'run' && v.s < r.winA - 6){ v.state = 'wait'; v.wait = v.rnd() * 1.2; }
      }
      let rearmost = 1e9;
      for (const v of list) if (v.state === 'run' && v.s < rearmost) rearmost = v.s;

      for (let i = 0; i < list.length; i++){
        const v = list[i];
        if (v.state !== 'run'){
          v.v = 0;
          v.wait -= dt;
          if (v.wait <= 0 && r.gateOpen && (rearmost > r.winA + 16 || rearmost === 1e9)){
            v.state = 'run'; v.s = r.winA + 1; v.v = Math.min(v.v0, 6.5); v.spin = 0;
            rearmost = v.s;
          }
          continue;
        }
        const lead = (i + 1 < list.length && list[i + 1].state === 'run') ? list[i + 1] : null;
        let gap = Infinity, leadV = 0;
        if (lead){
          gap = Math.max(0.4, (lead.s - v.s) - lead.len * 0.5 - v.len * 0.5);
          leadV = lead.v;
        }
        // THE DRIVEN AUTO IS A VEHICLE, NOT SCENERY: it becomes the leader in the
        // car-following model while it is ahead and in my lane, and a blocker worth
        // going round when it has held me up for two seconds.
        let blocked = false, inLane = false, vlat = 0, bodyGate = false;
        const car = world && world.car;
        if (car && car.driverSeated && isFinite(car.x)){
          const p = sample(r.pts, r.cum, v.s);
          const tx = p[2], tz = p[3], nx = -tz, nz = tx;
          const dx = car.x - p[0], dz = car.z - p[1];
          const along = dx * tx + dz * tz, lat = dx * nx + dz * nz;
          const fx = Math.sin(car.heading || 0), fz = -Math.cos(car.heading || 0);
          const rx = Math.cos(car.heading || 0), rz = Math.sin(car.heading || 0);
          const sameWay = (fx * tx + fz * tz) > -0.3;      // oncoming keeps its lane
          if (sameWay && along > 0 && along < 45 && Math.abs(lat) < 2.6){
            vlat = lat;
            inLane = true;
            v._along = along;
            if (Math.abs(v.passOff - lat) < 2.4){
              const vg = along - v.len * 0.5 - 2.2;
              if (vg < gap){ gap = Math.max(0.6, vg); leadV = Math.max(0, (car.speed || 0) * Math.max(0, fx * tx + fz * tz)); }
              blocked = true;
            }
          }
          // SECOND GATE, ADDED NOT SWAPPED: distance to his actual body. The lane gate
          // misses a vehicle already inside him and lets a passer clip his nose, because
          // parked across the lane his body is 2.9 m wide across it. This gate only ever
          // blocks more, never less.
          const vx = p[0] - car.x, vz = p[1] - car.z;
          const lf = vx * fx + vz * fz, lr = vx * rx + vz * rz;
          const qf = Math.max(-1.35, Math.min(1.35, lf)), qr = Math.max(-0.74, Math.min(0.74, lr));
          const boxD = Math.hypot(lf - qf, lr - qr);
          bodyGate = sameWay && along > -6 && along < 45 && boxD < v.wid * 0.5 + 0.95;
          if (bodyGate){
            inLane = true;
            vlat = lat;
            const vg = boxD - v.len * 0.4;
            if (vg < gap){ gap = Math.max(0.6, vg); leadV = Math.max(0, (car.speed || 0) * Math.max(0, fx * tx + fz * tz)); }
            blocked = true;
          }
        }
        if (inLane && v.v < v.v0 * 0.85) v.blockT += dt;
        else if (!inLane) v.blockT = Math.max(0, v.blockT - dt * 2.5);
        if (inLane && v.blockT > 2 && v.passTarget === 0){
          v.passTarget = (vlat >= 0 ? -1 : 1) * 3.2;
          v.passT = 0;
          const dc = camera ? Math.hypot(camera.position.x - (v._x || 0), camera.position.z - (v._z || 0)) : 30;
          honkAt(v.horn, Math.min(60, dc), 0);
        }
        // a pass ends when he is behind me or it has run too long - never the moment I
        // start moving out, which is what made the first version stall at 4.5 m
        if (v.passTarget !== 0){
          v.passT += dt;
          if (v.passT > 10 || (v._along !== undefined && v._along < -4)) v.passTarget = 0;
        }
        const pr = 2.2 * dt;
        v.passOff += Math.max(-pr, Math.min(pr, v.passTarget - v.passOff));
        if (v.passOff > 3.6) v.passOff = 3.6;
        if (v.passOff < -3.6) v.passOff = -3.6;
        let a;
        if (gap < Infinity){
          const dv = v.v - leadV;
          const sStar = v.s0 + v.v * v.Tt + (v.v * dv) / (2 * Math.sqrt(v.aMax * v.b));
          a = v.aMax * (1 - Math.pow(v.v / v.v0, 4) - Math.pow(sStar / gap, 2));
        } else {
          a = v.aMax * (1 - Math.pow(v.v / v.v0, 4));
        }
        a = Math.max(-6.5, Math.min(v.aMax, a));
        v.v = Math.max(0, v.v + a * dt);
        // slide out first, then go, but only while his body is still beside me: when he
        // drives off the gate clears and the vehicle is free, which keeps the escape clean
        if (v.passTarget !== 0 && bodyGate && v.v > 2.5) v.v = 2.5;
        v.s += v.v * dt;
        v.spin += (v.v / v.T.wheelR) * dt;
        if (v.s >= r.winB){ v.s = r.winB; v.state = 'wait'; v.wait = 0.4 + v.rnd() * 2.2; v.v = 0; }
      }
    }

    // ---------------- matrices
    for (const k in slot) slot[k] = 0;
    riderSlot = 0; pillionSlot = 0; wheelSlot = 0; shadowSlot = 0; plateSlot = 0;
    for (const v of V){
      const r = v.route;
      let sc = 0, x = 0, z = 0, theta = 0, o = 0;
      if (r && v.state === 'run'){
        const p = sample(r.pts, r.cum, v.s);
        o = -r.kerb * (v.wid > 1.9 ? 0.40 : 0.10) + Math.sin(v.s * 0.32 + v.phase) * v.wobAmp + v.passOff;
        const tx = p[2], tz = p[3];
        const nx = -tz, nz = tx;
        let px = p[0], pz = p[1];
        // keep out of the way of the parked (or driven) auto and of the player on foot
        for (let k = 0; k < obsN && v.passOff === 0; k++){
          const ob = obs[k];
          if (k === 0 && ob.driven) continue;
          const dx = ob.x - px, dz = ob.z - pz;
          const along = dx * tx + dz * tz, lat = dx * nx + dz * nz;
          if (along > -2.5 && along < 10 && Math.abs(lat) < ob.r + v.wid * 0.5 + 0.9){
            const need = ob.r + v.wid * 0.5 + 0.55;
            const k2 = 1 - Math.max(0, along) / 10;
            if (Math.abs(lat) < need) o -= Math.sign(lat || 1) * (need - Math.abs(lat)) * k2;
          }
        }
        o = Math.max(-1.8, Math.min(1.8, o));
        x = p[0] + nx * o; z = p[1] + nz * o;
        // NEVER ON THE PAVEMENT. Some of the engine's lane centre lines run close enough
        // to the kerb that a 2.45 m bus overhangs it, and an overhanging vehicle reads as
        // a broken street. If my centre is over a pavement cell, step away from that kerb
        // using the engine's own pavement mask until it is not.
        if (world && typeof world.pavementAt === 'function' && world.pavementAt(x, z) !== null){
          const away = r.kerb || 1;
          for (let k = 1; k <= 5; k++){
            const oo = o - away * 0.45 * k;
            const xx = p[0] + nx * oo, zz = p[1] + nz * oo;
            if (world.pavementAt(xx, zz) === null){ x = xx; z = zz; o = oo; break; }
          }
        }
        theta = Math.atan2(-tx, -tz);
        const fadeIn = (v.s - r.winA) / 15, fadeOut = (r.winB - v.s) / 15;
        sc = Math.max(0, Math.min(1, fadeIn, fadeOut));
        if (sc < 0.02) sc = 0;
        v._x = x; v._z = z; v._t = theta; v._sc = sc;
      } else {
        v._sc = 0;
      }
      const mesh = v.mesh;
      if (v._sc <= 0){ mesh.setMatrixAt(v.slot, ZERO); }
      else writeInstance(mesh, v.slot, v._x, 0, v._z, v._t, v._sc, v._sc, v._sc);

      // wheels
      if (v._sc > 0){
        const cs = Math.cos(v._t), sn = Math.sin(v._t);
        for (const w of v.T.wheels){
          if (wheelSlot >= 190) break;
          const lx = w[0] * v._sc, ly = w[1] * v._sc, lz = w[2] * v._sc;
          const wx = v._x + (lx * cs + lz * sn), wz = v._z + (-lx * sn + lz * cs);
          _mS.makeScale(v.T.wheelW * v._sc, v.T.wheelR * v._sc, v.T.wheelR * v._sc);
          _mR.makeRotationX(v.spin);
          _mS.multiply(_mR);
          _mY.makeRotationY(v._t);
          _mS.premultiply(_mY);
          _mS.setPosition(wx, ly, wz);
          wheelMesh.setMatrixAt(wheelSlot++, _mS);
        }
      }
      // shadow
      if (v._sc > 0 && shadowSlot < 64){
        _mS.makeScale(v.wid * 1.7 * v._sc, v.len * 1.12 * v._sc, 1);
        _mR.makeRotationX(-PI / 2);
        _mS.multiply(_mR);
        _mY.makeRotationY(v._t);
        _mS.premultiply(_mY);
        _mS.setPosition(v._x, 0.035, v._z);
        shadowMesh.setMatrixAt(shadowSlot++, _mS);
      }
      // plates: one at each end
      if (v._sc > 0){
        for (const end of [0, 1]){
          if (plateSlot >= 128) break;
          const lz = (end ? v.T.plateR : v.T.plateF) * v._sc;
          const cs = Math.cos(v._t), sn = Math.sin(v._t);
          const wx = v._x + lz * sn, wz = v._z + lz * cs;
          const th = v._t + (end ? 0 : PI);
          plateCells[plateSlot] = v.cell;
          writeInstance(plateMesh, plateSlot++, wx, v.T.plateY * v._sc, wz, th,
            (v.key === 'bus' ? 0.44 : 0.34) * v._sc, (v.key === 'bus' ? 0.14 : 0.11) * v._sc, 1);
        }
      }
      // riders
      if (v.rider !== null && v._sc > 0){
        writeInstance(riderMesh, v.rider, v._x, 0, v._z, v._t, v._sc, v._sc, v._sc);
        if (v.pillion >= 0) writeInstance(pillionMesh, v.pillion, v._x, 0, v._z, v._t, v._sc, v._sc, v._sc);
      } else if (v.rider !== null){
        riderMesh.setMatrixAt(v.rider, ZERO);
        if (v.pillion >= 0) pillionMesh.setMatrixAt(v.pillion, ZERO);
      }
    }
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    wheelMesh.count = Math.max(1, wheelSlot);
    shadowMesh.count = Math.max(1, shadowSlot);
    plateMesh.count = Math.max(1, plateSlot);
    for (const m of [wheelMesh, shadowMesh, plateMesh]) m.instanceMatrix.needsUpdate = true;
    if (plateGeoI.attributes.aCell) plateGeoI.attributes.aCell.needsUpdate = true;

    // ---------------- horns
    if (hornEnabled && actx && actx.state === 'running'){
      for (const v of V){
        if (v._sc <= 0) continue;
        if (time < v.honkAt) continue;
        const d = camera ? Math.hypot(camera.position.x - v._x, camera.position.z - v._z) : 40;
        v.honkAt = time + 7 + v.rnd() * 26;
        if (d > 85 || time - lastHonk < 1.1) continue;
        let pan = 0;
        if (camera && typeof camera.getWorldDirection === 'function'){
          const dir = camera.getWorldDirection(_v3);
          const rx = -dir.z, rz = dir.x;
          const vx = v._x - camera.position.x, vz = v._z - camera.position.z;
          const L = Math.hypot(vx, vz) || 1;
          pan = Math.max(-1, Math.min(1, (vx * rx + vz * rz) / L));
        }
        honkAt(v.horn, d, pan);
        lastHonk = time;
        break;
      }
    }
    // the driver leaves the seat when the player takes it, so neither the chase camera
    // nor the view over the handlebar is looking at the back of a static head
    if (parked && parked.driver) parked.driver.visible = !inVehicle();
    // the horn button belongs to being in a vehicle and to nothing else
    const on = inVehicle();
    if (hornBtn && hornBtn.__on !== on){
      hornBtn.__on = on;
      hornBtn.style.display = on ? 'flex' : 'none';
      hornBtn.tabIndex = on ? 0 : -1;
    }
  }

  // ---------------- the horn
  // It belongs to being in a vehicle and to nothing else: on foot the button is not in
  // the DOM flow at all (display none, tab -1, and pressHorn refuses), and the only
  // other horn in the build is the traffic's own.
  let actx = null, master = null, hornEnabled = true, lastHonk = -10, hornBtn = null;
  const HORNS = {
    auto: { f: [436, 552], dur: 0.26, type: 'square', q: 7 },
    car:  { f: [404, 508], dur: 0.30, type: 'sawtooth', q: 6 },
    bus:  { f: [252, 316], dur: 0.55, type: 'square', q: 5 },
    bike: { f: [392, 392], dur: 0.18, type: 'square', q: 9 },
  };

  function ensureAudio(){
    if (actx) return actx;
    try {
      const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      actx = new AC();
      master = actx.createGain();
      master.gain.value = 0.55;
      const comp = actx.createDynamicsCompressor();
      master.connect(comp);
      comp.connect(actx.destination);
    } catch (e){ actx = null; }
    return actx;
  }

  function honkAt(kind, dist, pan, self){
    if (!hornEnabled) return;
    const ac = ensureAudio();
    if (!ac || ac.state !== 'running') return;
    const sp = HORNS[kind] || HORNS.auto;
    const t0 = ac.currentTime;
    const g = ac.createGain();
    const gv = self ? 0.30 : Math.max(0.012, 0.20 * Math.pow(Math.max(0, 1 - dist / 90), 1.5));
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gv, t0 + 0.018);
    g.gain.setValueAtTime(gv, t0 + sp.dur * 0.74);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + sp.dur);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = (sp.f[0] + sp.f[1]) * 1.1;
    bp.Q.value = sp.q;
    const pn = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (pn) pn.pan.value = Math.max(-1, Math.min(1, pan || 0));
    for (const f of sp.f){
      const o = ac.createOscillator();
      o.type = sp.type;
      o.frequency.setValueAtTime(f, t0);
      o.frequency.linearRampToValueAtTime(f * 0.94, t0 + sp.dur);
      o.connect(bp);
      o.start(t0);
      o.stop(t0 + sp.dur + 0.03);
    }
    bp.connect(g);
    if (pn){ g.connect(pn); pn.connect(master); } else g.connect(master);
  }

  function inVehicle(){
    const car = world && world.car;
    if (car && car.driverSeated === true) return true;
    const inp = world && world.input;
    if (inp && inp.drive === true && car && car.driverSeated !== false) return true;
    return false;
  }

  function pressHorn(){
    if (!inVehicle()) return;
    const ac = ensureAudio();
    if (ac && ac.state === 'suspended' && ac.resume) ac.resume().catch(() => {});
    honkAt('auto', 0, 0, true);
    if (hornBtn){
      hornBtn.style.background = 'rgba(242,196,0,.9)';
      hornBtn.style.color = '#12140f';
      setTimeout(() => { if (hornBtn){ hornBtn.style.background = 'rgba(14,17,20,.5)'; hornBtn.style.color = '#f6f2e6'; } }, 130);
    }
  }

  function unlockAudio(){
    const ac = ensureAudio();
    if (ac && ac.state === 'suspended' && ac.resume) ac.resume().catch(() => {});
  }

  if (typeof window !== 'undefined'){
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
  }

  if (typeof document !== 'undefined'){
    const host = document.getElementById('actions') || document.body;
    if (host){
      const b = document.createElement('button');
      b.id = 'actHorn';
      b.className = 'act';
      b.type = 'button';
      b.setAttribute('aria-label', 'horn');
      b.textContent = 'HORN';
      b.style.cssText = 'position:absolute;right:128px;bottom:92px;width:48px;height:48px;' +
        'font-size:11px;letter-spacing:.06em;background:rgba(14,17,20,.5);' +
        'border:1.5px solid rgba(246,242,230,.55);color:#f6f2e6;display:none;' +
        'align-items:center;justify-content:center;border-radius:50%;font-weight:800;' +
        'font-family:inherit;touch-action:none;z-index:7;';
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); pressHorn(); });
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
      host.appendChild(b);
      hornBtn = b;
    }
  }

  // ---------------- bookkeeping
  const trisOf = (g) => (g && g.index ? g.index.count / 3 : 0);
  const byType = {};
  for (const v of V) byType[v.key] = (byType[v.key] || 0) + 1;
  let tris = 0, dc = 0;
  for (const [key, n] of PLAN){ tris += trisOf(GEO[key]) * n; dc++; }
  tris += trisOf(geoRider) * riderSlot + trisOf(geoPillion) * pillionSlot; dc += 2;
  tris += trisOf(geoWheel) * 190; dc++;
  tris += 2 * 64; dc++;                       // shadows
  tris += 2 * 128; dc++;                      // plates
  if (parked){ tris += trisOf(geoAutoNoDriver) + trisOf(geoDriver) + trisOf(parked.wheels.geometry) + 4; dc += 5; }

  out.stats = {
    drawCalls: dc, triangles: Math.round(tris), vehicles: V.length, routes: routes.length,
    lanes: lanes.length, laneSource, byType, parkedAuto: !!parked,
    autoTris: trisOf(geoAutoA), wheelTris: trisOf(geoWheel),
  };
  out.vehicles = V;
  out.update = update;
  out.honk = pressHorn;
  out.setHornEnabled = (on) => { hornEnabled = !!on; };
  out.inVehicle = inVehicle;
  out.debug = () => ({
    plateShader: plateShaderPatched,
    headingPlusZ: V.filter(v => v._sc > 0 && -Math.cos(v._t) > 0).length,
    headingMinusZ: V.filter(v => v._sc > 0 && -Math.cos(v._t) <= 0).length,
    anchor: [Math.round(anchor[0]), Math.round(anchor[1])],
    active: active.map(r => ({ name: r.names.join('|'), d: +(r._d || 0).toFixed(1), sNear: Math.round(r.sNear),
      winA: Math.round(r.winA), winB: Math.round(r.winB), n: r.vehicles.length,
      running: r.vehicles.filter(v => v.state === 'run').length })),
    near: V.map(v => ({ k: v.key, st: v.state, s: Math.round(v.s), v: +v.v.toFixed(1),
      x: Math.round(v._x || 0), z: Math.round(v._z || 0),
      d: Math.round(Math.hypot((v._x || 0) - anchor[0], (v._z || 0) - anchor[1])) }))
      .sort((a, b) => a.d - b.d).slice(0, 14),
  });

  let removeSystem = null;
  if (world && typeof world.addSystem === 'function'){
    removeSystem = world.addSystem('traffic-live', 201, update);
  }

  out.dispose = () => {
    if (removeSystem) removeSystem();
    for (const m of meshes){ if (m.parent) m.parent.remove(m); if (m.dispose) m.dispose(); }
    for (const g of [geoAutoA, geoAutoNoDriver, geoDriver, geoAutoB, geoCar, geoTaxi, geoBike, geoRider, geoPillion, geoBus, geoTruck, geoWheel, shadowGeo, plateGeo, plateGeoI]){
      if (g && g.dispose) g.dispose();
    }
    if (plateMat.map) plateMat.map.dispose();
    if (shadowMat.map) shadowMat.map.dispose();
    bodyMat.dispose(); plateMat.dispose(); shadowMat.dispose();
    if (parked) parked.restore();
    if (legacy) legacy.visible = true;
    if (hornBtn && hornBtn.parentNode) hornBtn.parentNode.removeChild(hornBtn);
    if (typeof window !== 'undefined'){
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    }
    if (actx && actx.close) actx.close().catch(() => {});
    actx = null;
  };

  refreshAnchor(true);
  // settle before the first frame: the street starts as traffic, not as a grid of
  // vehicles that have to accelerate into place in front of the player
  const warm = (opts.warmup == null ? 5 : opts.warmup);
  for (let i = 0, n = Math.round(warm * 30); i < n; i++) update(1 / 30);
  /* WARM THE THREE PROGRAMS AND THEIR TEXTURES HERE, NOT IN THE FIRST FRAME THE PLAYER SEES.
     plateMat, plateMatI (which carries an onBeforeCompile that rewrites vMapUv per atlas cell) and
     shadowMat have never been compiled when they are added to the scene, and their two canvas
     textures have never been uploaded, so the whole cost is paid by the first render that uses
     them - measured as a single 6,698 ms task on the served build while mountTraffic's own body
     was 429 ms. Rendering them once into a 1x1 target at mount time pays the same cost inside the
     boot instead of leaving it to land wherever the next frame happens to be. */
  try {
    const R = (typeof window !== 'undefined') && window.__renderer;
    if (R && R.render){
      const warmScene = new THREE.Scene();
      const warmCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const warmGeo = new THREE.PlaneGeometry(1, 1);
      for (const m of [plateMat, plateMatI, shadowMat]) warmScene.add(new THREE.Mesh(warmGeo, m));
      const rt = new THREE.WebGLRenderTarget(1, 1);
      const prev = R.getRenderTarget ? R.getRenderTarget() : null;
      R.setRenderTarget(rt);
      R.render(warmScene, warmCam);
      R.setRenderTarget(prev);
      rt.dispose(); warmGeo.dispose(); warmScene.clear();
      if (typeof console !== 'undefined') console.log('[traffic] programs warmed at mount');
    }
  } catch (e) { if (typeof console !== 'undefined') console.warn('[traffic] warm skipped:', e.message); }
  return out;
}
