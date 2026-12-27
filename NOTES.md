# Notes for the next lane on the Bandra game

## The instrument lesson of the night (27 Dec 06:07)

The driven fare failed twice for instrument reasons before it failed for a driving reason.

1. `__controls` is not the input the car physics reads. `world.input` is, with throttle, brake, steer, keys
   and drive on it. Every "drive" that used `__controls` moved nothing.
2. Stepping the car from outside the page - one Runtime.evaluate per frame - caps the run at about one frame
   per 0.7 s and dies with the shell that launched it. At that rate a 138 m carry covers 13 m in 108 s.

The only harness that produced real driving all night is an autopilot **inside the page**: a
requestAnimationFrame loop that sets `world.input` every frame from `window.__job.target()` and the car's own
position, with a stuck counter that reverses when speed stays under 0.15 for 25 frames. It runs at the page's
own frame rate, and because the sim clamps dt at 0.05 s it advances the world at roughly fps/20 of real time -
1.46 fps measured, so a long carry is about ten times its sim time in wall clock. Run it as a background job
in the cloud browser (`execute-js --background`) and poll the handle, or the browser dies with your call.

Bearing to a target is `atan2(dx, -dz)`; the game's forward is `(sin h, -cos h)`. At the drop, the game wants
the car stopped inside the ring - full throttle all the way in spills the dish (measured: 12.17 m/s, spill
50 m into the carry, `kind:"spilled", lost:true, paid:0`).

## Trusted clicks (the playthrough lane's own words)

> a JS element.click() on NEXT JOB does nothing - the button needs a trusted pointer click. If their harness drives the DOM directly it will report the slip as stuck.

Beside the autopilot line above, because between them they are the two instrument faults that cost the most
time tonight: drive the real input (`world.input`, not `__controls`), and click with a real pointer
(`element.click()` is not a click on this page).

## broker-survival: the scroll-into-view fix is appended to the built HTML (27 Dec)

`broker-survival.html` carries one fix added to the built file, not to a source tree: a script before `</body>`
that scrolls a round's primary advance control into view when it renders below the fold. Measured before it:
round 3's "Lock this layout" at y 948, round 2's next control at y 1048, viewport 844, cutAtFold empty. After:
round 3 arrives at scrollY 98 with the control at y 724.

**Any rebuild from source drops it and the defect returns silently.** Carry the script forward or add the same
behaviour at the source. Also recorded in `versions/versions-README.md`.

## Driver rule, learned the hard way three times in one day (27 Dec)

A driver must advance on a STATE TRANSITION, never on a control's presence. Three runs were lost to this today:
a menu that had already been replaced (so the same coordinates hit the game's own answer button), an "All ten
games" link that no longer existed when the tap landed, and round 4's "Sign anyway", which stays in the DOM after
it fires - so a loop that keys on "is the control there" presses it sixteen times and calls the game stuck.
Read the page's state, or read a state field the page exposes, and act on the change.

## The driver lesson, one more time, with a number (27 Dec 13:15)

After the gully-umpire fix was in, my own driver reported that the remake path was broken. It was not: after
scrolling back to the top, "Make the card again" sits at y 1164, and my driver tapped at y 1164 - outside an 844
viewport, so the touch hit nothing and the card never regenerated. A tap outside the viewport is not a tap. Scroll
the control into view first, or assert `inView` before tapping, and print the scroll position next to the result.

This is the same family as the state-transition rule below: the driver's belief about the page is not the page.

## Reading a direction out of a game that has no heading (27 Dec)

blockade exposes no direction anywhere: the head cell carries `is-you is-head` and nothing else. Two samples of the
head 130ms apart often read the same cell, because the head advances on a tick - so a driver that samples too slowly
reports "did not turn" for a turn that happened. Sample every 55ms and read the direction from the last two distinct
cells. And before calling a swipe broken, check what the game means to allow: a swipe that reverses the current
direction is ignored by a trail game, so "left does nothing while running right" is the rule, not the defect.
