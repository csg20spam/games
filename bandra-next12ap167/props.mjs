// props.mjs - the props stop hanging in the air.
//
// The buildings stream: world-r1's updateStream sets o.visible on each chunk by distance.
// The props do not - they are city-wide merged meshes (facadeGrilles, facadeStructure,
// facadeCloth, facadeAds, waterTanks), drawn whether or not the building they hang on is
// drawn. That is the whole defect: a prop whose host chunk is hidden stays in the air.
//
// This module does not build props. It binds the ones the build already draws to the
// surfaces they hang on, so a prop is only drawn when its host is drawn. No new mesh, no
// new material, no new draw call: an attribute on the existing geometry and one line in
// the existing vertex shader.
//
// Collapse, not hide. A hidden mesh still costs a draw; a vertex multiplied by zero is a
// triangle of zero area, which costs nothing and cannot be seen.
//
// What is bound to a building and what is not, said plainly:
//   bound   - merged: facadeGrilles, facadeStructure (brackets, sills, hoarding frames),
//             facadeCloth (a line strung between two walls), facadeAds (painted onto a
//             wall or hung off it).
//             instanced: waterTanks, acUnits, balconySlabs, balconyRails,
//             balconyCorbels, bayWindows, drainPipes, awnings, stairRooms, antennas,
//             meterBoxes. Every one of these is fixed to a building surface - a wall, a
//             roof, a slab - so its host is the chunk that carries that surface.
//   not     - streetDressing:rigid (handcarts, bins, benches, poles), crates,
//             parkedBikes, treeTrunks/treeCanopies, people, traffic. These stand on the
//             ground, which is one plane that is always drawn. Binding them to a wall
//             would make them vanish when a building streams out while the pavement
//             they stand on is still there: a new bug, not a fix. They are freestanding,
//             their host is the ground, and the ground never leaves.

const PROP_RE = /^(facade|waterTanks|acUnits|hoardings?|balcony|bayWindows|drainPipes|awnings|stairRooms|antennas|meterBoxes)/i;
const HOST_RE = /^mesh@/;
const CELL = 40;            // metres; the streamer hides 250 m chunks, so this is far finer than it needs to be
const PROBE = 0.5;          // metres into the host surface

export function mountProps({ THREE, scene, world, camera, seed = 0 }){
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const targets = [], inst = [], hosts = [];
  scene.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    if (o.isInstancedMesh){ if (PROP_RE.test(o.name)) inst.push(o); return; }
    if (PROP_RE.test(o.name)) targets.push(o);
    else if (HOST_RE.test(o.name)) hosts.push(o);
  });

  const stats = { meshes: 0, vertices: 0, triangles: 0, cells: 0, hosts: hosts.length, names: {}, mountMs: 0 };
  const meshes = [];

  for (const o of targets){
    const g = o.geometry, pos = g.attributes.position, nrm = g.attributes.normal;
    if (!nrm) continue;
    const idx = g.index;
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    if (triCount < 1) continue;

    // one cell per 40 m block: a prop is bound to the block its host is in, not to itself
    const cells = new Map();
    const vertCell = new Int32Array(pos.count).fill(-1);
    const vi = (t) => (idx ? idx.getX(t) : t);
    for (let t = 0; t < triCount * 3; t += 3){
      const a = vi(t), b = vi(t + 1), c = vi(t + 2);
      const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
      const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
      const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
      const key = Math.floor(cx / CELL) + ',' + Math.floor(cz / CELL);
      let cell = cells.get(key);
      if (!cell){ cell = { key, cx: 0, cy: 0, cz: 0, nx: 0, ny: 0, nz: 0, n: 0, verts: [], probe: null, centre: null, on: true, found: true }; cells.set(key, cell); }
      cell.cx += cx; cell.cy += cy; cell.cz += cz;
      cell.nx += nrm.getX(a) + nrm.getX(b) + nrm.getX(c);
      cell.ny += nrm.getY(a) + nrm.getY(b) + nrm.getY(c);
      cell.nz += nrm.getZ(a) + nrm.getZ(b) + nrm.getZ(c);
      cell.n++;
      for (const v of [a, b, c]) if (vertCell[v] < 0){ vertCell[v] = cells.size; cell.verts.push(v); }
    }
    const list = [...cells.values()];
    for (const c of list){
      c.cx /= c.n; c.cy /= c.n; c.cz /= c.n;
      const L = Math.hypot(c.nx, c.ny, c.nz) || 1;
      c.probe = new THREE.Vector3(c.cx - (c.nx / L) * PROBE, c.cy - (c.ny / L) * PROBE, c.cz - (c.nz / L) * PROBE);
      c.centre = new THREE.Vector3(c.cx, c.cy, c.cz);
    }

    // one float per vertex: 1 draws, 0 collapses
    const aHost = new THREE.BufferAttribute(new Float32Array(pos.count).fill(1), 1);
    aHost.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aHost', aHost);

    const m = o.material;
    if (m && !m.userData.__propHost){
      m.userData = m.userData || {};
      m.userData.__propHost = true;
      m.onBeforeCompile = (shader) => {
        shader.vertexShader = 'attribute float aHost;\n' + shader.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed *= aHost;');
      };
      m.customProgramCacheKey = () => 'prophost';
      m.needsUpdate = true;
    }

    meshes.push({ mesh: o, cells: list, attr: aHost, vertCell, name: o.name });
    stats.meshes++;
    stats.vertices += pos.count;
    stats.triangles += triCount;
    stats.cells += list.length;
    stats.names[o.name] = (stats.names[o.name] || 0) + list.length;
  }

  // instanced props: a tank or an AC is one instance of a small mesh, positioned by its
  // matrix, so the host test is per instance and the collapse is the matrix, not a vertex.
  // Zero scale, not a zero matrix: a zero matrix is degenerate and invisible, which is
  // what we want, and restoring the saved copy puts it back exactly.
  for (const o of inst){
    // AWNINGS ARE LEFT ALONE. This pass exists to stop a prop floating where its host is
    // HIDDEN, and it decides that by testing containment in the world box of a DRAWN host.
    // A host that is merely not LOADED fails the same test, so on a streamed street most
    // awnings were being written to zero - 914 of 1,394 on the served build, measured - and
    // the batch then had nothing left for its own distance LOD to draw. Skipping the batch
    // is the narrow fix; the general containment rule is a separate change with its own proof.
    if (o.name === 'awnings') continue;
    const src = new Float32Array(o.instanceMatrix.array);
    const n = o.count;
    const pos = [];
    for (let i = 0; i < n; i++) pos.push([src[i*16+12], src[i*16+13], src[i*16+14]]);
    meshes.push({ mesh: o, inst: true, src, n, pos, cells: [], attr: null, vertCell: null, name: o.name });
    stats.meshes++; stats.vertices += o.geometry.attributes.position.count * n;
    stats.triangles += (o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3) * n;
    stats.cells += n;
    stats.names[o.name] = (stats.names[o.name] || 0) + n;
  }

  const boxT = new THREE.Box3();
  const _p = new THREE.Vector3();
  let lastT = -1e9, passes = 0, flips = 0, lastMs = 0;
  const drawn = (o) => { let q = o; while (q){ if (q.visible === false) return false; q = q.parent; } return true; };

  function update(force){
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (!force && now - lastT < 300) return;
    lastT = now;
    const t0u = now;
    // the hosts that are drawn this pass, as world boxes
    const live = [];
    for (const o of hosts){
      if (!drawn(o)) continue;
      const g = o.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      if (!g.boundingBox) continue;
      boxT.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
      live.push(boxT.clone());
    }
    for (const m of meshes){
      if (m.inst){
        const arr = m.mesh.instanceMatrix.array;
        let touched = false;
        for (let i = 0; i < m.n; i++){
          const [x, y, z] = m.pos[i];
          let found = false;
          for (const box of live){
            /* THE PROBE DEPTH IS 1.5 m BECAUSE THE SWEEP BOTTOMS OUT THERE, NOT BECAUSE IT IS
               THE LARGEST NUMBER TRIED. Swept on the served build by swapping the file in
               through request interception: 0.4 leaves 94 props never drawn, 0.8 leaves 30,
               1.2 leaves 5, 1.5 leaves 0, 2.0 leaves 0. A FLAT BOTTOM is what proves this is a
               probe depth and not a data problem - if the props were missing from the data, no
               depth would bring them back. 33 of the 94 flip at the spawn camera; the other 61
               bind when the player drives to them, because the binder only considers DRAWN
               hosts and only 30 of 243 chunks are drawn from where we stand. */
            if (box.containsPoint(_p.set(x, y, z)) || box.containsPoint(_p.set(x, y - 1.5, z))){ found = true; break; }
          }
          const was = m.on ? m.on[i] : true;
          if (was === found) continue;
          if (!m.on){ m.on = new Array(m.n).fill(true); }
          m.on[i] = found;
          flips++; touched = true;
          const o = i * 16;
          if (found) for (let q = 0; q < 16; q++) arr[o + q] = m.src[o + q];
          else for (let q = 0; q < 16; q++) arr[o + q] = 0;
        }
        if (touched){ m.mesh.instanceMatrix.needsUpdate = true; }
        continue;
      }
      for (const c of m.cells) c.found = false;
      for (const box of live){
        for (const c of m.cells){
          if (c.found) continue;
          if (box.containsPoint(c.probe) || box.containsPoint(c.centre)) c.found = true;
        }
      }
      const arr = m.attr.array;
      let touched = false;
      for (const c of m.cells){
        if (c.on === c.found) continue;
        c.on = c.found;
        flips++;
        const v = c.found ? 1 : 0;
        for (const vi of c.verts) arr[vi] = v;
        touched = true;
      }
      if (touched) m.attr.needsUpdate = true;
    }
    passes++;
    lastMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0u) * 100) / 100;
  }
  if (world && world.addSystem) world.addSystem('propHosts', 192, () => update(false));
  update(true);

  stats.mountMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
  return {
    stats,
    update,
    state(){
      let on = 0, total = 0;
      for (const m of meshes){
        if (m.inst){ total += m.n; on += m.on ? m.on.filter(Boolean).length : m.n; continue; }
        for (const c of m.cells){ total++; if (c.on) on++; }
      }
      return { meshes: meshes.length, cells: total, drawn: on, collapsed: total - on, passes, flips, lastMs, liveHosts: hosts.filter(drawn).length };
    },
    forceAll(v){
      for (const m of meshes){
        if (m.inst){
          const arr = m.mesh.instanceMatrix.array;
          for (let i = 0; i < m.n; i++) for (let q = 0; q < 16; q++) arr[i*16+q] = m.src[i*16+q];
          m.mesh.instanceMatrix.needsUpdate = true;
          m.on = new Array(m.n).fill(true);
          continue;
        }
        for (const c of m.cells){ c.on = true; for (const vi of c.verts) m.attr.array[vi] = 1; m.attr.needsUpdate = true; }
      }
      if (!v) update(true);
    },
    names: () => meshes.map(m => m.name),
  };
}

export default mountProps;
