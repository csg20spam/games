#!/usr/bin/env node
/* prepare-index.mjs - make an index.html publishable without anyone having to remember.
 *
 * index.html has two writers: the gameplay agent rebuilds it, the studio patches it at
 * publish. The studio's mount blocks have now gone missing three times when a rebuild
 * landed on top of them, and each time the only thing that caught it was a human diff.
 *
 * This takes a build folder, inserts the boards block and the walls block if they are
 * absent, and FAILS if either is still missing afterwards. Run it before every commit:
 *
 *   node prepare-index.mjs bandra-next12p
 *
 * Exit 0 means both mounts are in the file. Exit 1 means do not publish.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = process.argv[2];
if (!folder) { console.error('usage: node prepare-index.mjs <build-folder>'); process.exit(2); }
const file = join(folder, 'index.html');

const BOARDS_ANCHOR = "} catch (e) { console.warn('[lighting] not mounted:', e && e.message); }";
const WALLS_ANCHOR  = "} catch (e) { console.warn('[boards] not mounted:', e && e.message); }";
const WALLS_FALLBACK = "} catch (e) { console.warn('[lighting] not mounted:', e && e.message); }";

const BOARDS_BLOCK = `

// boards: fifteen real shop boards, one draw call. Each board carries a probe point inside
// its wall and collapses its six vertices when no drawn host contains it, so a board whose
// building has streamed out costs a zero-area triangle rather than hanging in the air.
try {
  const { mountBoards } = await import('./boards.mjs');
  const boards = mountBoards({ THREE, scene, world, camera, seed: 1 });
  window.__boards = boards;
  console.log('[boards] mounted ' + JSON.stringify((boards && boards.stats) || {}).slice(0, 160));
} catch (e) { console.warn('[boards] not mounted:', e && e.message); }`;

const WALLS_BLOCK = `

// wall grime: the bare walls at the spawn are MeshLambertMaterial with vertex colours and
// NO texture and no UVs, so a patch keyed to an atlas never saw them. This one decides what
// a wall is from its geometry. Mounted after the world and the dressing, before the loop.
try {
  const { mountWallGrime } = await import('./walls.mjs');
  const walls = mountWallGrime({ THREE, scene, world, seed: 1 });
  window.__walls = walls;
  console.log('[walls] ' + JSON.stringify((walls && walls.stats) || {}));
} catch (e) { console.warn('[walls] not mounted:', e && e.message); }`;

const PROPS_BLOCK = `

// props: AC units, crates, hoardings, tanks and railings bound to the wall they sit on, so a
// prop dies with its chunk instead of hanging in clear air when the wall streams out. Visual
// fix only - the author's draw-call saving did not reproduce, so do not quote one.
try {
  const { mountProps } = await import('./props.mjs');
  const props = mountProps({ THREE, scene, world, camera, seed: 0 });
  window.__props = props;
  console.log('[props] ' + JSON.stringify((props && props.stats) || {}));
} catch (e) { console.warn('[props] not mounted:', e && e.message); }`;

let s = readFileSync(file, 'utf8');
const did = [];

if (!/mountBoards\s*\(/.test(s)) {
  if (!s.includes(BOARDS_ANCHOR)) { console.error('FAIL: no lighting mount anchor for the boards block'); process.exit(1); }
  s = s.replace(BOARDS_ANCHOR, BOARDS_ANCHOR + BOARDS_BLOCK);
  did.push('inserted boards mount');
}

if (!/mountWallGrime\s*\(/.test(s)) {
  const anchor = s.includes(WALLS_ANCHOR) ? WALLS_ANCHOR : (s.includes(WALLS_FALLBACK) ? WALLS_FALLBACK : null);
  if (!anchor) { console.error('FAIL: no anchor to place the walls block'); process.exit(1); }
  s = s.replace(anchor, anchor + WALLS_BLOCK);
  did.push('inserted walls mount');
}

if (!/mountProps\s*\(/.test(s)) {
  const anchor = "} catch (e) { console.warn('[walls] not mounted:', e && e.message); }";
  const fallback = s.includes(WALLS_ANCHOR) ? WALLS_ANCHOR : WALLS_FALLBACK;
  const where = s.includes(anchor) ? anchor : fallback;
  if (!where) { console.error('FAIL: no anchor to place the props block'); process.exit(1); }
  s = s.replace(where, where + PROPS_BLOCK);
  did.push('inserted props mount');
}

/* the check is the point of the script, so it runs on the final text, not on the intent */
const missing = [];
if (!/mountWallGrime\s*\(/.test(s)) missing.push('mountWallGrime');
if (!/mountBoards\s*\(/.test(s)) missing.push('mountBoards');
if (!/mountProps\s*\(/.test(s)) missing.push('mountProps');
if (missing.length) { console.error('FAIL: still missing after insert: ' + missing.join(', ')); process.exit(1); }

writeFileSync(file, s);
console.log((did.length ? did.join('; ') : 'nothing to insert') + ' - both mounts present in ' + file);
