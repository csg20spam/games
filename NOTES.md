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

## Trusted clicks (from the playthrough lane)

The playthrough lane found that synthetic clicks do not always count as user input on this page and that the
trusted-click route is what gets a control to fire. Its exact note is not in this lane's record - main has the
wording and should paste it here rather than have it reconstructed.
