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

## The four steps and their four checks

1. **Correct the winding so the outward side is the front face.**
   Check: with the sampler mirror removed, 100 per cent of `facade2`'s triangles have their winding
   front pointing outward.
2. **Drop the sampler mirror** (`repeat.x = 1`, `offset.x = 0` on `facade2`).
   Check: the boards still read correctly from the street on the 22-door sweep.
3. **Only then FrontSide** on the wall band.
   Check: no bare band from the road - every armed door still shows its board.
4. **The 22-door sweep again**, as the final gate.
   Check: no wall carries a name that belongs to another shop. The mirror moves a different name
   onto a wall rather than mirroring the same one, so this can fail even when 1-3 pass.

## Pass condition for the whole bake

With the sampler mirror REMOVED: 100 per cent of `facade2`'s triangles have their winding front
pointing outward, AND the boards still read correctly from the street on the 22-door sweep. If the
mirror is still needed to make the front read right, the bake has not finished.

## What is settled and must not be reopened

- Served `repeat.x = -1` makes the FRONT read correctly and the BACK reversed (fixed-camera pair:
  हाजी होटल upright at -1, YREKAB at +1, same pixels, same UVs).
- 78.2 per cent of `walls[2]`'s triangles have their winding front pointing inward.
- Scoped to the playable area, 267 of 494 shop-band faces front into a building with open street
  behind: neither a handful nor nearly all, so turning panels round is not a small fix and FrontSide
  alone would leave 267 faces as bare wall from the road.
- The 22-door sweep on 151 read 21 of 22 correctly, ELCO unread because its fascia point sits
  outside the visible city.
