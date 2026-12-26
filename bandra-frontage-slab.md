# Frontage sweep: 195 moves the slab edge at three doors

Read this with the open findings file. It corrects the words used in the report of 27 Dec 00:49.

## What was measured

`tools-frontage-sweep.mjs`, same instrument on both builds. 24 doors from `doors-quad.json`.
Nine samples per door at 0.9 m spacing along the drawn frontage, plus or minus 3.6 m from the
door's fascia point. Ray from 6 m out in the street at 1.0 m height along the door normal; the
first non-ground hit is the drawn surface. Then `window.__world.solid()` at 0.8 m behind that
surface, margin 0.05.

| build | commit | doors with a sample not solid 0.8 m behind the drawn surface |
| --- | --- | --- |
| 194 | eaf029d | 0 of 24 |
| 195 | d8ec4ca | 3 of 24 |

| door | 194 | 195 |
| --- | --- | --- |
| Doner Shack | 0 | 2 |
| Merwans Cake Shop | 0 | 2 |
| Maaji's Foods | 0 | 1 |

## What it does not say

It is not a statement about drive-through. `tools-car-footprint.mjs` shows a car centre at its
own radius of 1.05 m is free 4 m inside the frontage line at all three of these doors on both
builds: the collision boxes are thin slabs along the frontage, not building footprints, and the
interior behind them is open. "Not solid 0.8 m behind the wall" therefore measures slab
thickness, not whether a car can pass. The change is real and it is 195's: at these doors the
slab's inner edge moves from about 0.8 m behind the drawn wall to about 1.4 m behind it, so a
car's nose reaches roughly 1.4 m past the wall before the slab stops it.

Coverage, plainly: plus or minus 3.6 m of each of 24 fascias, 0.9 m spacing, one height of
1.0 m, one point per sample, along the frontage only. Nothing beyond 3.6 m of a fascia, nothing
at other heights, nothing about a frontage with no door record, nothing about slab thickness.

## The drive

`tools-drive-wall.mjs` uses `window.__step(count, dt)` to step the sim without waiting on
frames. Placing the car 6 m out from Doner Shack and stepping 40 frames ends with the car
10.85 to 11.19 m from the fascia at every heading tried: the start point is inside something
and the physics ejects it. A drive needs a start point the car can actually sit at. Not settled
by a car yet.

## Second drive attempt (27 Dec 01:03)

`tools-drive-wall2.mjs`. At Merwans the car does drive: from 6 m out it reaches the frontage and
keeps going. But the run ended 21 m along the frontage from the fascia, so the signed distance
to the fascia plane (-9.84 m) is not a penetration figure; a car sliding along a curved frontage
changes that number with no penetration at all. Inconclusive as measured.

At Doner Shack every start point tried, 3 to 8 m out, is ejected: the car moves 3.47 to 8.47 m
on 30 idle frames, so it is standing inside something out in the street there and the physics
pushes it out. That is a separate observation and it is not yet explained.

Next: calibrate the forward vector from displacement at two known headings, cap the drive at
first contact, and measure penetration against the wall line at the point of contact.
