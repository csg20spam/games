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

## What is settled and must not be reopened

- Served `repeat.x = -1` makes the FRONT read correctly and the BACK reversed (fixed-camera pair:
  हाजी होटल upright at -1, YREKAB at +1, same pixels, same UVs).
- Flipping the winding is not the fix: it changes which cell a face samples and leaves the text
  upright while the mirror is in place, and unreadable with it removed (attempts 1 and 2 above).
- Scoped to the playable area, 267 of 494 shop-band faces front into a building with open street
  behind, so FrontSide alone would leave those faces as bare wall from the road.
- The 22-door sweep on 151 read 21 of 22 correctly, ELCO unread because its fascia point sits
  outside the visible city.
