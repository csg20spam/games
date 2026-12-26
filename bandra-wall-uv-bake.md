# The wall-UV bake: what it must achieve, in order

Written 26 Dec 2026 for the build after 154. **The order is load-bearing.** Each step's check is
the thing that proves the step before it, and FrontSide is last because doing it first hides the
defect instead of fixing it.

## Why this exists, in one paragraph

The shop band's names read correctly from the street and backwards from behind, and the sampler
carries a mirror (`facade2`'s map: `repeat.x = -1`, `offset.x = 1`) that compensates for the
winding rather than fixing it. Those are not two faults. They are one: the band's UVs and its
winding are inconsistent with each other. The bake's job is the single state where u runs
correctly for a viewer OUTSIDE the wall **and** the outward side is the front face. Reached, that
state makes FrontSide available, which kills the mirrored back for free - no blank band, no
reversed front.

## The restated spanning measure, and what it already says

Measure: per triangle, `max(u) - min(u) > 0.25`, one atlas cell of the four-column sheet. Counted
per wall group on the served 154 (80,316 triangles in the scene at boot), split at the bake's own
ground-floor line of 3.05 m:

| group | triangles | over 0.25 | % | below 3.05 m | of those over | largest span |
|---|---|---|---|---|---|---|
| facade0 | 14,484 | 13,516 | 93.3% | 258 | 230 | 14.125 |
| facade1 | 14,944 | 13,098 | 87.6% | 44 | 40 | 7.925 |
| **facade2 (shop band)** | 49,996 | **844** | **1.7%** | 48,808 | **6** | 4.825 |
| facade3 | 892 | 808 | 90.6% | 186 | 180 | 40.65 |

**The shop band is the healthy group on this measure** - one bay maps to one cell almost
everywhere - while the three cladding bands span many cells per triangle, which is what a window
band tiled across bays should do. Any statement about "the spanning" must name its group: the
answer is opposite in each.

Caveat to carry: counted on the meshes in the scene at boot; cells that stream in later are not in
it. Large sample, not the whole map.

## The lesson this measure replaces, written beside it so nobody rebuilds the old one

The old spanning definition was **wrong on both builds**. `floor(u * 4)` over a u range of 0..1 was
never right: u runs 0.000 to 13.300 on both. The clamp to 0..3 is what hid it on the old build,
quietly dumping every bay above the first into cell 3, which is why ap54's per-cell table looked
tidy. And the reversed percentage was **never comparable across builds**, because the walls
themselves changed: the 2048x1024 group went from 1 mesh and 86 triangles to 2 meshes and 142.

## The four steps and their four checks (REWRITTEN 26 Dec, after the first attempt failed)

**Step 1 as first written - "correct the winding so the outward side is the front face" - WAS
WRONG AND HAS BEEN REPLACED.** It was built and it failed; the failure and the isolation test that
followed it are below, and they are the reason step 1 now reads as it does.

1. **Correct the u direction PER FACE, in the face's own atlas cell.** Not a global mirror, not a
   winding flip. Each face's u must run the right way for a viewer standing outside the wall, and
   each face must start at a cell edge and span whole cells, so the name it carries is the name the
   bake put there.
   Check: with no sampler mirror anywhere, every shop-band face reads its own name correctly from
   the street on the 22-door sweep.
2. **Drop the sampler mirror** (`repeat.x = 1`, `offset.x = 0` on `facade2`).
   Check: the boards still read correctly from the street on the 22-door sweep, and no face shows a
   name that belongs to a different shop.
3. **Only then FrontSide** on the wall band.
   Check: no bare band from the road - every armed door still shows its board.
4. **The 22-door sweep again**, as the final gate.
   Check: nothing moved. The mirror moves a different name onto a wall rather than mirroring the
   same one, so this can fail even when 1-3 pass.

### Why step 1 was rewritten: the two experiments

**Attempt 1 - winding flip plus mirror removed.** Reverse every shop-band triangle's vertex order
at load (non-indexed buffer: swap the second and third vertex in position, colour and UV together)
and drop the sampler mirror. If the 78.2 per cent were a winding problem, the boards should read
correctly with no mirror.
RESULT: the board across the street at the Vietnom pose - हाजी होटल upright on the live 154 - goes
to a dark navy panel with faint marks and no readable name. Neither correct nor mirrored: nothing.
Frame: `/downloads/155-bake-front-crop.png`.

**Attempt 2 - the isolation test: winding flip only, sampler mirror KEPT.** Same camera, same pose.
RESULT: the same board reads **BAKERY, upright and correct** - a different name on the same wall,
correctly oriented.
Frame: `/downloads/155-testA-crop.png`.

**Attempt 3 - the attribution, which is the one the spec needed.** At the BDR-235 (Vietnom) pose,
five metres in front of an armed door, the mirrored panel that reads YREKAB and a reversed
Devanagari name - the top-left of the sweep frame, pixels 10-100 by 190-220 - was raycast at eight
points. Every one resolves to **`facade2@-1,-1`, side BACK, dot +0.69 to +0.75**, at y 3.8-4.5 m
and u 5.19-5.42.
So the face a player sees wrong IS a shop-band triangle, seen from behind, from a position he can
stand in. The bake's scope - facade2 - is right, and the defect is real rather than a winding
statistic.

**What the pair says.** The flip does not turn an inward-facing face outward; it reverses the u
mapping, which changes WHICH CELL the face samples and, with the mirror still in place, leaves the
text upright. So the mirror, not the winding, is what makes the street read correctly today, and a
triangle flip only moves names between walls. The defect is the u direction per face, and a global
mirror compensates for it while swapping names - which is exactly what a per-face alignment must
replace.

## Pass condition for the whole bake

With NO sampler mirror on the shop band: every shop-band face reads its own name correctly from the
street on the 22-door sweep, AND 100 per cent of those faces have their u running in the direction
a viewer outside the wall reads, measured per face rather than by a global sign. If a mirror is
still needed to make the front read right, the bake has not finished.


## The per-face alignment spec (drafted 26 Dec, for review before any build)

### The numbers it has to hit

Measured on the served 155, facade2 only, faces grouped the way the fix will group them - by mesh,
normal to 0.05, plane to 0.1 m, and 4 m along the wall (a bay is about 3.2 m):

| quantity | value |
|---|---|
| faces (two triangles or more) | 14,816 |
| faces with u falling along the viewer's right (WRONG today) | 6,866 - 46.3% |
| faces with u rising along the viewer's right (right today) | 7,941 |
| faces with no measurable u direction | 9 |
| median u span across a face | 0.25 |

**The median span of 0.25 is the finding that shapes the fix**: a face spans exactly one atlas
cell, so the bay-to-cell mapping is already right and the only thing wrong is the SIGN of u on
46 per cent of faces. This is a direction problem, not an alignment or a scale problem - which is
why the fix is a per-face mirror inside the cell, and why the per-triangle mirror failed before
(a triangle spanning two cells cannot be mirrored in-cell; with a median span of one cell, almost
every triangle can be).

### The algorithm

For each face whose u falls along the viewer's right (6,866 of them today):
`u' = cellBase + cellW - u`, where `cellBase = floor(u * 4) / 4` and `cellW = 0.25`, applied per
vertex with the face's own cell taken from its first vertex. Faces already rising are untouched.
The material then carries **no sampler mirror** (`repeat.x = 1`, `offset.x = 0`).

### The pass, measured

1. The same census re-run on the baked build: **0 faces wrong**, 14,816 faces, the median span
   still 0.25 (the fix must not change spans, only direction).
2. The 22-door sweep: 21 of 22 boards read correctly, ELCO unread as today - the fares' boards are
   a different system and must not move at all.
3. A name check at the BDR-235 pose: the panel at pixels 10-100 by 190-220 reads BAKERY and its
   Devanagari neighbour the right way round, where today it reads YREKAB.
4. No face shows a name that belongs to another shop: sample the panels a face samples before and
   after and confirm the cell index is unchanged for every face.

### What it must not do

- It must not move the 22-door sweep: those boards come from the shopfront system, and any change
  to their reading is a regression rather than a fix.
- It must not change the u span of any face, only its direction - a span change means the art is
  being magnified or repeated, which is the failure the old `su` discussion records.
- It must not be attempted with FrontSide. FrontSide stays last and stays out until 1-3 pass.

### Open question, now ANSWERED: the split is scattered, not systematic

Measured on the served 156 (same face grouping as the census, 14,816 faces, 6,866 wrong). The
answer is **no two-line shortcut**: the wrong faces are spread evenly across every cut that could
have been a wall, a side, or a sheet column.

| cut | faces | wrong | % wrong |
|---|---|---|---|
| outward normal +x | 3,717 | 1,743 | 46.9% |
| outward normal -x | 3,608 | 1,608 | 44.6% |
| outward normal +z | 3,735 | 1,694 | 45.4% |
| outward normal -z | 3,756 | 1,821 | 48.5% |
| atlas column 0 | 3,721 | 1,575 | 42.3% |
| atlas column 1 | 3,868 | 1,789 | 46.2% |
| atlas column 2 | 3,722 | 1,875 | 50.4% |
| atlas column 3 | 3,505 | 1,627 | 46.4% |

By mesh the same holds: every mesh with a real population sits between 42% and 52% wrong
(`facade2@-1,-1` 544 of 1,266, `facade2@0,-1` 545 of 1,155, `facade2@-2,-2` 402 of 800, and so on).
No mesh, no side, no column is clean, and none is wholly wrong. **So the fix is the per-face pass
as drafted - 6,866 faces, each mirrored inside its own cell - and there is no per-street-side sign
that would do it in two lines.**

### The front-solid test, made at the world's own solid(): NOT clean either

Proposed rule: flip u inside the face's cell when the front points into solid geometry, leave every
other face alone. Tested on the same 14,816 faces with `world.solid(x, z, 0.3)` sampled 2 m along
each face's normal and 2 m behind it.

| | front solid | front open |
|---|---|---|
| wrong (6,866) | 5,874 (85.6%) | 992 |
| right (7,941) | 7,167 (90.3%) | 774 |

45.0% of front-solid faces are wrong (5,874 of 13,041) against a 46.3% base rate - no separation.
Front-open faces are 56.2% wrong, the opposite way. Radius sweep 0.5 / 1.0 / 2.0 m, in case 2 m was
reaching across the street: wrong 98.3% / 93.0% / 85.6% solid, right 98.3% / 94.9% / 90.3% solid.
The same answer for both classes at every radius. **The rule is dead: it would flip 13,041 of
14,816 faces, 88 per cent of the band, and take the correct half with it.**

Why it cannot work, and worth keeping: at 0.5 m, **14,364 of 14,816 faces (97.0%) are solid on BOTH
sides.** A wall face sits on a footprint boundary, so solid() has no street side to name for almost
any of them; only 452 faces resolve one solid side and one open. solid() is a footprint test, not a
front/back test - which is why it answered the 267-of-494 question (building-scale: is there open
street behind this wall) and cannot answer this one (face-scale: which way does this face look).

Carry this caveat with the census figure: the du sign follows the triangle's winding order, and
nearly every facade2 triangle is wound so its normal points into the mass, so "46.3% wrong" means
"u falls along up cross normal", not "along the street's right". Winding-free re-measure on the 452
faces whose street side resolves (u per metre along up cross outward): 195 rising, 257 falling,
43.3% wrong - consistent with the census, but a small and biased sample of exposed walls, so a
consistency check rather than proof.

Second test, because a near-uniform 46% could also mean the census is secretly measuring triangle
winding rather than u: for every face I cast a 7 m ray from 0.06 m off the centre along the normal
and along its negation, against the facade2 meshes only. Wrong faces hit something along their
normal 6.4% of the time (440 of 6,866), right faces 6.0% (473 of 7,941); along the negation 10.7%
vs 9.2%. Indistinguishable. Caveat, honestly: both directions mostly hit nothing (the walls are
shells and a 7 m ray leaves the building through its far wall), so this test has low power and
does not PROVE the split is unrelated to winding - it only fails to find a relationship. What it
does settle is that "wrong" is not the inward-facing subset.

## What is settled and must not be reopened

- Served `repeat.x = -1` makes the FRONT read correctly and the BACK reversed (fixed-camera pair:
  हाजी होटल upright at -1, YREKAB at +1, same pixels, same UVs).
- Flipping the winding is not the fix: it changes which cell a face samples and leaves the text
  upright while the mirror is in place, and unreadable with it removed (attempts 1 and 2 above).
- Scoped to the playable area, 267 of 494 shop-band faces front into a building with open street
  behind, so FrontSide alone would leave those faces as bare wall from the road.
- The 22-door sweep on 151 read 21 of 22 correctly, ELCO unread because its fascia point sits
  outside the visible city.
