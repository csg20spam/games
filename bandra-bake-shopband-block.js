  /* THE SHOP BAND READS THE RIGHT WAY FROM THE ROAD, AND THE SIDE IS DECIDED PER WALL.
     The served build gives every shop-band face the same horizontally mirrored atlas, and a
     census of 103 legible shop-band panels at a driver's eye height across 36 street poses
     found 36 of them reading backwards (35.0%) - BAKERY as YREKAB, SALOON as NOOLAS, and the
     Devanagari names mirrored too, which is what says the fault is the sampler and not the art.
     A wall's u direction in world space is a property of the bake, and it runs one way on some
     walls and the other way on others, so no single texture can be right for all of them.
     This decides it per wall, as the earlier measurement asked for:
       1. cluster the band's triangles into planar walls (same canonical normal, same plane, and
          contiguous along the wall - a gap of more than 2 m starts a new wall);
       2. decide the wall's PLAYER SIDE once, by casting from its centroid along each of its two
          normals against ROAD - solid() false and pavementAt() null - up to 15 m. A wall sits on
          a footprint boundary and is solid on both sides at half a metre, which is why solid()
          alone could never answer this; road exists on one side of a shopfront only;
       3. take the viewer's right standing on that side, right = up x N_road, and ask which way
          the wall's u runs against it. u rising to the right reads correctly on the unmirrored
          atlas, so it needs the cell-mirrored one; u falling to the right keeps the mirrored one.
     THE FLIP HAPPENS INSIDE THE ATLAS CELL, so no name moves to another wall. The second
     texture is the shop atlas with its four columns reversed and its glyphs left alone, which
     is exactly the mirrored atlas with each cell's art flipped: the same cell is sampled at the
     same u, so the same shop keeps the same wall, and only the letters turn round.
     A wall with no road within 15 m on either side (an inside corner, a courtyard) inherits the
     nearest decided wall on its own plane, and keeps the mirrored atlas if there is none. */
  (function bakeShopBand(){
    const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const mesh = wallMeshes[2];
    const g = mesh && mesh.geometry;
    if (!g) return;
    const P = g.attributes.position, U = g.attributes.uv, C = g.attributes.color;
    if (!P || !U || !C) return;
    const nTri = Math.floor(P.count / 3);
    if (!nTri) return;

    const fnx = new Float32Array(nTri), fnz = new Float32Array(nTri), fpl = new Float32Array(nTri),
          fal = new Float32Array(nTri), fcx = new Float32Array(nTri), fcz = new Float32Array(nTri),
          far = new Float32Array(nTri), fux = new Float32Array(nTri), fuz = new Float32Array(nTri),
          triAt = new Int32Array(nTri);
    let used = 0;
    for (let t = 0; t < nTri; t++){
      const i0 = t * 3, i1 = i0 + 1, i2 = i0 + 2;
      const ax = P.getX(i0), ay = P.getY(i0), az = P.getZ(i0);
      const bx = P.getX(i1), by = P.getY(i1), bz = P.getZ(i1);
      const qx = P.getX(i2), qy = P.getY(i2), qz = P.getZ(i2);
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = qx - ax, e2y = qy - ay, e2z = qz - az;
      let mx = e1y * e2z - e1z * e2y, my = e1z * e2x - e1x * e2z, mz = e1x * e2y - e1y * e2x;
      const len = Math.hypot(mx, my, mz);
      if (!(len > 1e-6)) continue;                 /* degenerate: keeps the mirrored atlas */
      const area = len / 2;
      mx /= len; my /= len; mz /= len;
      if (Math.abs(my) > 0.35) continue;           /* a soffit, not a frontage: keeps the mirrored atlas */
      let fx = mx, fz = mz;
      /* one canonical name per plane, so the two sides of a wall cluster together */
      if (fx < -1e-6 || (Math.abs(fx) <= 1e-6 && fz < 0)) { fx = -fx; fz = -fz; }
      const c0x = (ax + bx + qx) / 3, c0z = (az + bz + qz) / 3;
      const ax2 = fz, az2 = -fx;                   /* along the wall */
      let best = 0, dux = 0, duz = 0;
      const ea = [i0, i1, i2], eb = [i1, i2, i0];
      for (let e = 0; e < 3; e++){
        const p0 = ea[e], p1 = eb[e];
        const dx = P.getX(p1) - P.getX(p0), dz = P.getZ(p1) - P.getZ(p0);
        const proj = Math.abs(dx * ax2 + dz * az2);
        if (proj > best){ best = proj; const dv = U.getX(p1) - U.getX(p0); const sg = dv >= 0 ? 1 : -1; dux = sg * dx; duz = sg * dz; }
      }
      fnx[used] = fx; fnz[used] = fz; fpl[used] = Math.round((fx * c0x + fz * c0z) * 2) / 2;
      fal[used] = Math.round((c0x * ax2 + c0z * az2) * 2) / 2;
      fcx[used] = c0x; fcz[used] = c0z; far[used] = area; fux[used] = dux; fuz[used] = duz;
      triAt[used] = t;
      used++;
    }
    if (!used) return;

    /* ---- planar walls: same normal and plane, contiguous along the wall ---- */
    const byPlane = new Map();
    for (let i = 0; i < used; i++){
      const k = fnx[i] + ',' + fnz[i] + ',' + fpl[i];
      let arr = byPlane.get(k);
      if (!arr) { arr = []; byPlane.set(k, arr); }
      arr.push(i);
    }
    const walls = [];
    byPlane.forEach((arr, k) => {
      arr.sort((a, b) => fal[a] - fal[b]);
      let cur = [arr[0]], end = fal[arr[0]];
      for (let j = 1; j < arr.length; j++){
        const i = arr[j];
        if (fal[i] - end > 2.0) { walls.push(cur); cur = [i]; }
        else cur.push(i);
        if (fal[i] > end) end = fal[i];
      }
      walls.push(cur);
    });

    /* ---- the road test: the side a player stands on ---- */
    function roadAt(cx0, cz0, nx0, nz0, sign){
      for (let d = 0.5; d <= 15.01; d += 0.5){
        const x = cx0 + nx0 * sign * d, z = cz0 + nz0 * sign * d;
        if (solid(x, z, 0.3)) continue;
        if (pavementAt(x, z) === null) return d;
      }
      return null;
    }

    const flip = new Uint8Array(nTri);             /* 1 = needs the cell-mirrored atlas */
    const wallInfo = [];
    let needNorm = 0, keepMirror = 0, ambiguous = 0, dissent = 0, mixed = 0, oneSide = 0, bothSides = 0;
    for (let wi = 0; wi < walls.length; wi++){
      const W2 = walls[wi];
      let area = 0, sx = 0, sz = 0;
      for (let f = 0; f < W2.length; f++){ const i = W2[f]; area += far[i]; sx += fcx[i] * far[i]; sz += fcz[i] * far[i]; }
      if (!(area > 0)) continue;
      sx /= area; sz /= area;
      const i0 = W2[0], nx0 = fnx[i0], nz0 = fnz[i0];
      const hp = roadAt(sx, sz, nx0, nz0, 1), hm = roadAt(sx, sz, nx0, nz0, -1);
      let side = 0;
      if (hp !== null && hm === null) { side = 1; oneSide++; }
      else if (hp === null && hm !== null) { side = -1; oneSide++; }
      else if (hp !== null && hm !== null) { side = hp <= hm ? 1 : -1; bothSides++; }
      else ambiguous++;
      const rec = { x: sx, z: sz, nx: nx0, nz: nz0, plane: fpl[i0], along: fal[i0], area, tris: W2, side, need: null };
      if (side !== 0){
        /* the viewer's right, standing on the road side: right = up x N_road */
        const rx = side * nz0, rz = -side * nx0;
        let posA = 0, negA = 0, posN = 0, negN = 0;
        for (let f = 0; f < W2.length; f++){
          const i = W2[f];
          const s = fux[i] * rx + fuz[i] * rz;
          if (s > 0) { posA += far[i]; posN++; } else if (s < 0) { negA += far[i]; negN++; }
        }
        const need = posA > negA;
        rec.need = need;
        if (need) needNorm++; else keepMirror++;
        const dis = need ? negN : posN;
        dissent += dis;
        if (dis > 0) mixed++;
      }
      wallInfo.push(rec);
    }
    /* a wall with no road either side inherits the nearest decided wall on its own plane */
    let inherited = 0;
    for (let wi = 0; wi < wallInfo.length; wi++){
      const w = wallInfo[wi];
      if (w.need !== null) continue;
      let bestD = 25 * 25, bestNeed = null;
      for (let wj = 0; wj < wallInfo.length; wj++){
        const o = wallInfo[wj];
        if (o.need === null || o.plane !== w.plane) continue;
        const d2 = (o.x - w.x) * (o.x - w.x) + (o.z - w.z) * (o.z - w.z);
        if (d2 < bestD) { bestD = d2; bestNeed = o.need; }
      }
      if (bestNeed !== null){ w.need = bestNeed; inherited++; if (bestNeed) needNorm++; else keepMirror++; }
    }
    for (let wi = 0; wi < wallInfo.length; wi++){
      const w = wallInfo[wi];
      if (w.need !== true) continue;               /* false or unresolved keeps the mirrored atlas */
      for (let f = 0; f < w.tris.length; f++) flip[triAt[w.tris[f]]] = 1;
    }

    /* ---- split the band into two geometries, one per atlas ---- */
    const keepPos = [], keepUv = [], keepCol = [], flipPos = [], flipUv = [], flipCol = [];
    let nFlipTri = 0;
    for (let t = 0; t < nTri; t++){
      const dstP = flip[t] ? flipPos : keepPos, dstU = flip[t] ? flipUv : keepUv, dstC = flip[t] ? flipCol : keepCol;
      if (flip[t]) nFlipTri++;
      for (let v = 0; v < 3; v++){
        const i = t * 3 + v;
        dstP.push(P.getX(i), P.getY(i), P.getZ(i));
        dstU.push(U.getX(i), U.getY(i));
        dstC.push(C.getX(i), C.getY(i), C.getZ(i));
      }
    }
    function buildGeo(p, u, c){
      const ng = new THREE.BufferGeometry();
      ng.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      ng.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      ng.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      ng.computeVertexNormals();
      ng.computeBoundingSphere();
      return ng;
    }
    const cellMat = new THREE.MeshLambertMaterial({ map: shopAtlasCellMirror, vertexColors: true, side: THREE.DoubleSide });
    const keepMesh = new THREE.Mesh(buildGeo(keepPos, keepUv, keepCol), facadeMats[2]);
    const flipMesh = new THREE.Mesh(buildGeo(flipPos, flipUv, flipCol), cellMat);
    keepMesh.matrixAutoUpdate = false; keepMesh.updateMatrix(); keepMesh.name = 'facade2';
    flipMesh.matrixAutoUpdate = false; flipMesh.updateMatrix(); flipMesh.name = 'facade2b';
    scene.remove(mesh);
    scene.add(keepMesh); scene.add(flipMesh);
    /* the dressing module raycasts the walls, so both halves have to be in the list */
    wallMeshes[2] = keepMesh;
    wallMeshes.push(flipMesh);
    if (g.dispose) g.dispose();
    const ms = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0;
    /* ONE LINE, SO THE NUMBERS THIS BUILD ACTUALLY RAN WITH ARE READABLE FROM THE CONSOLE
       rather than from a comment that may be describing an older version of this file. */
    console.log('[shopband] walls ' + walls.length + ' one-side ' + oneSide + ' both-sides ' + bothSides
      + ' no-road ' + ambiguous + ' inherited ' + inherited + ' need-cellmirror ' + needNorm
      + ' keep-mirror ' + keepMirror + ' dissent-faces ' + dissent + ' mixed-walls ' + mixed
      + ' tris ' + nTri + ' flipped ' + nFlipTri + ' in ' + Math.round(ms) + ' ms');
    world.shopBandBake = { walls: walls.length, oneSide, bothSides, noRoad: ambiguous, inherited,
      needCellMirror: needNorm, keepMirror, dissentFaces: dissent, mixedWalls: mixed,
      tris: nTri, flippedTris: nFlipTri, ms: Math.round(ms) };
  })();
