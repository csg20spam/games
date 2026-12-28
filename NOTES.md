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

## The below-fold reveal snippet, written once (27 Dec)

Three games now carry the same appended fix, so here is the block itself and the reasoning, to be copied into any
new game before it ships rather than after a measurement finds it.

**What it does.** When a control the player needs renders below the fold, bring it into view - the minimum scroll
that shows the whole thing, with a small margin - and do it once, on the state change that produced it.

**Why it keys on the transition, not the element.** The same element is reused across states (gully-umpire's card
image is the same node on "Make the card again"; blockade's share row is the same node every round end). A rule of
"scroll when you see the element" either fires once and never again, or fires on every mutation and fights the
player's own scrolling. So key on the event that produces the state - the click that makes the card, the round end
that shows the share row - and remember a key for that occurrence (the image element, the score line) so the same
occurrence never triggers twice.

**The minimum-scroll rule.** Compute how far the target's bottom sits past `innerHeight - margin` (margin 16px),
scroll by exactly that, and do nothing when it is already visible. Never scroll to the top, never centre, never
animate: the player is looking at a board or a result, and moving it further than needed is its own defect.

**The shape.**

```js
(function(){
  var lastKey=null;
  function reveal(){
    var el=<the control the player needs>;            // by its own text, not a class that changes
    if(!el) return;
    var k=<a string that changes once per occurrence>; // score line, round number, image element
    if(k===lastKey) return; lastKey=k;
    var r=el.getBoundingClientRect();
    var over=r.bottom-(window.innerHeight-16);
    if(over>0) window.scrollTo(0, window.pageYOffset+over);
  }
  new MutationObserver(function(){ /* debounce ~80ms, then */ reveal(); })
    .observe(document.body,{childList:true,subtree:true});
})();
```

Measured instances: broker-survival round 3's "Lock this layout" at y 948 of an 844 viewport; gully-umpire's
generated card at 521-958 with "Save the image" at 968; blockade's "Make a share card" at 830-886 and "Copy my
result" at 896-948. All three verified after the fix on the served bytes, and all three revert silently on a
rebuild from source, because none of these pages has any scroll behaviour of its own.

## block-puzzle: what is established, what is still open (27 Dec 13:39)

Input is sound, checked on the served page by reading the grid's own cells (`ap-cell` with `is-filled`), not the
pixels. A real touch drag from the tray into the grid places the piece and the piece follows the finger; tap the
piece then tap a square also places it. Checked at 390x844, 320x844, 390x568 and 327x581 (the last two are short
viewports where the page scrolls), and the page never scrolled instead of dragging. An invalid drop is refused with
a toast, which is the game behaving, not failing.

Two of my own readings were wrong before that was established, both instrument faults: hard-coded cell coordinates
from a 390-wide layout do not land on a cell at 320 wide, and a "first empty cell" anchor is not a legal anchor for
most pieces, so a run of refused placements looked like a dead board.

Still open: filling a shelf edge to edge and the clear, the score/combo progression, what happens when no piece
fits, the two-tap "Start over" confirm, and the end card. Do those with a driver that picks a legal anchor for the
piece's actual shape, not the first empty cell.

## block-puzzle: the clear, the score, and the restart confirm (27 Dec 13:43)

Measured on the served page. Placements accepted, rows cleared, and the game's own counters read Points 174 /
Shelves 4 with the combo line showing "+2 x3" and a "CUPBOARD ON FIRE" state, zero console errors - so the loop past
the first screen runs. The two-tap restart also works: the first tap on "Start over" swaps the label to "Tap again to
wipe this run", and it reverts to "Start over" within about three seconds, so a second tap after a pause only
re-arms the confirm rather than wiping. That is a safety behaviour, not a defect, but it is worth knowing before
anyone calls the restart broken.

Unmeasured and left open: what happens when no piece fits, the end card, and whether a refused placement says
anything to the player.

## aaya-kya: the two sliders work, and they have no names (27 Dec 16:45)

Both antenna controls are real range inputs and both move under a thumb: a tap on the track jumps the value, a drag
walks it, and the signal meter answers on both axes (a 7x7 sweep peaked at 75% near direction 39 / height 55, a fine
sweep reached 92%). The round ends on patience at about 20-21 seconds; "Aaya kya?" is a shout that costs patience,
not a give-up button - I first read it as one because patience had already expired.

The next change here is the accessible name: neither slider has an aria-label, an id, or a label element, so a screen
reader reads two unnamed sliders. The printed DIRECTION and HEIGHT values cover sighted players only.

## A label read wrong until the state was checked - twice in one day (27 Dec)

Twice today I named a control's job from its label and was wrong. "Aaya kya?" reads like a give-up button and is a
shout that costs patience; the round had ended because patience expired, not because I pressed it. Round 4's "Sign
anyway" stayed in the DOM after it fired, so a loop that keyed on its presence pressed it sixteen times. In both
cases the label was a hypothesis and the state was the evidence. Read the state, then say what the control does.

## Where the six-game sweep stands (27 Dec 16:50)

Served and hash-verified today: broker-survival (fold reveal + clause aria-pressed and picked count), gully-umpire
(share card reveal), blockade (share row reveal at round end), aaya-kya (share card reveal + accessible names on both
sliders). Every one is an appended script; every one reverts silently on a rebuild from source.

Clean, no change: meter-down (steering by tap and drag read from G.px, boost 414 -> 658, every panel in view at
390x844, 360x640, 320x568) and block-puzzle's input (drag and tap-tap at four viewports, shelf clear, score 178 /
shelves 5, restart confirm).

Unmeasured, per game, so the next session starts here:
- broker-survival: round 5, the end card, reload mid-round, a lost round, the share/score path.
- gully-umpire: "Save the image" on a real iOS or Android browser, rank thresholds above ten disputes.
- blockade: the win path (only losses were played), "Copy my result", the sound toggle.
- meter-down: buying an upgrade with a bank that can afford it, the meter-empty ending, the reversed-wheel curse in
  play, the sound toggle.
- block-puzzle: the no-piece-fits state and the end card (never reached), refused-placement feedback.
- aaya-kya: the lock/win path (92% signal reached, never a locked picture), the second-phone mode, saving the card
  on a device.

block-puzzle's end state is the one that keeps escaping: a shape-aware driver that re-reads the tray still gets
refusals it cannot explain (23 of 37 attempts in the last run), so the piece-selection step is the thing to fix
before the end card can be reached honestly.

## The token route is closed (27 Dec 17:47)

A secret cannot reach a git remote from an agent without passing through a logged channel. The vault will not hand a
saved password to a shell, and a browser will not hand a one-time token to a shell - I created a correctly scoped
90-day token in the signed-in session and then deleted it, because the only bridge from the page to a shell is the
agent's own tool output, which is a log. So no vault-stored and no agent-created token can ever be installed by an
agent, whatever its scope. Publishing has to go through something the agent can already authenticate: the signed-in
browser session, committing through the web UI.

## block-puzzle's share card, and the fifth fold (27 Dec 21:45)

The no-fit end state had the same defect as the other four: tapping "Make a share card" put the card at 829-1287 of
an 844 viewport with "Save the image" at 1297, and the page never moved. Fixed with the documented snippet keyed on
the click, verified on the served bytes (scrollY 1194, card 112-569, save 579-640). Committed through the GitHub web
UI, not a push: that is the publish path now.

## A label list is a hidden assumption (27 Dec 22:00)

The fold fix I wrote for broker-survival matched advance controls by a fixed list of labels, with a bare "Next" in
it. Round 4's control is "Next: the money" and was never matched, so the defect the fix was written to close stayed
open one round later - on the served page, measured at y 972 in an 844 viewport. Fixed by matching `next(:.*)?`.
The lesson is the day's lesson again: a rule that enumerates what it recognises is a bet that the page will not say
anything new, and the page always does.

## Publishing rule after tonight (27 Dec 22:05)

The publish path is the web-UI commit in the signed-in browser. Never fall back to the git token: it expires
2026-12-28 22:33 and depending on it is the thing we are retiring. If the browser is blocked, say so and wait - a
publish an hour late is fine, a publish that quietly reverts to the dying credential is not.

One false alarm worth remembering: a lease held by another task (the campaign watch had config-c's saving browser for
read-only checks) reports as "another agent is using this config's saving browser", and that is not the same as your
own stale lease. Ask the parent rather than trying to release or navigate someone else's lease - both are refused,
correctly.

## The cheapest daily is a seed, not new content (27 Dec 22:45)

gully-umpire had no daily and needed none of the usual machinery: its whole content is one shuffle of a 30-item bank.
Seeding that shuffle from the calendar date turns "ten random disputes" into "today's ten" with no new writing, no new
layout and no server. Two details made it work: the classic script sits before `</body>` so it runs before the deferred
module that builds the deck, and the date line is inserted relative to the whistle button, which exists only on the
start screen, so it is there when it matters and hidden during play.

The measurement that makes it a daily rather than a claim: two loads on one date produce the same ten in the same
order, and a load on another date produces a different one. Read off the served page, not the source. Partial overlap
across dates is expected and is not a defect - ten out of thirty.

Driver lesson, the same shape as the label-list one: the verdict chips are not always "OUT. / NOT OUT." - dispute 6 is
a broken window and its chips are "THE BATTER PAYS. / SPLIT BETWEEN ALL PLAYERS. / NOBODY PAYS. RUN. / MATCH
CANCELLED. Everyone inside." A driver that matches chip labels stops at six disputes and reports a deck of six. Advance
by clicking the first button that is not page chrome ("Sound off", "All ten games", "Next dispute"), preferring "Next
dispute" when it exists.

And an instrument note for this publish path: GitHub's code editor took about 30 seconds to mount tonight and showed
"Loading editor" the whole time. A fill attempted before `.cm-editor` exists goes into whatever element the finder
returns first - in one attempt that was the File name input, which swallowed the whole file as a filename. Wait for
`.cm-editor`, and check the filename field before committing.

## A-then-B is not a control (27 Dec 23:20)

Two numbers from tonight died the same way. The errand lane's 4 MB heap leak and my "shadows cost 30 per cent of
frames" were each produced by one A-then-B pair. Repeated, the leak swung by the size of the effect and turned out to
be the instrument; my shadow pair is the same shape. The evidence for the rule, measured on the served build at a
fixed 4x CPU throttle: two runs of one condition gave 7.2 fps and 1.9 fps, a 3.8x spread, the difference being
whether the probe landed during world construction or after it. Interleave the conditions, quote the median, and
treat a single pair as an anecdote.

## A shadow map that is never allocated (27 Dec 23:20)

Turning shadows on does nothing on this build, for two separate reasons. The paper preset sets sun.shadowRadius 0,
and the lighting module only flags a mesh as a caster when it is within shadowRadius * 1.35 of the player, so with
radius 0 the caster list is empty whatever `cast` says: stats came back shadows:true, casters:0 and the frame did not
move. Give it a real box (radius 26) and 52 casters appear - and the frame still shows no shadow, no patch under an
auto, nothing on the road. At runtime every light reports shadow.map null, so the pass never ran at all, which is why
draw calls stayed at 82 with the map on and with it off. Until something makes the pass run, the flag is pure cost
with no pixel: leave `cast: false`.

## Nothing is written unless something changed (27 Dec 23:20)

The plate's DOM writes are guarded now: a signature of exactly the values the plate draws, an early return when it has
not changed, and setText/setStyle wrappers so a same-value assignment is not a mutation. The 10 Hz throttle that came
with the patch was removed, not disabled - it moved the measured cost by 0.3 ms, below what three windows resolve, and
it risks making the clock feel less live. bandra-next12ap200/game/plate.js served ae645c955a6b2c4e, commit 760e3c7211e0.

## The 201 plate patch now rebases (27 Dec 23:20)

bandra-next12ap201 is parked with a plate patch that touches game/job.js, game/plate.js, game/offer.js and
collect/doors-linking.js as they were at 200. game/plate.js has changed on the live line since, so that patch is stale
and must be rebased on the current 200 before it is applied to 201. Do not apply it to changed files and expect it to
land.

## A publish is not finished until build.json agrees with it (27 Dec 23:42)

build.json went stale tonight: it named e55b6b78 with the old sizes while lighting.mjs, game/plate.js and
road-mumbai.mjs had all changed under it. Regenerating it is part of publishing, not a separate step. The manifest is
path -> {bytes, sha256} for all 62 files, and it can be checked against the repo file by file.

A file cannot contain its own commit hash - the hash is computed over content that would include it - so build.json
names the commit whose tree it describes, and the commit carrying build.json is always the next one. Report both
hashes together so the gap is never silent. The old file used single quotes and was not strict JSON; the regenerated
one is.

## The palette lift was the wrong prescription, and the walls say so (28 Dec 02:10)

The prescription was a +11.7 per cent lift on wall albedo. Applied and measured, it does nothing. The four wall
materials - facade0 through facade3 - are pure white, color ffffff, so multiplying the material colour is a no-op; the
albedo lives in the map and in the vertex colours. Scaling the vertex colours of all 108 wall meshes, 240,948 vertices,
each component times 1.117 and clamped at 1, gives mean luminance 131.30 -> 132.51 on a fixed-pose wall crop: a ratio of
1.0092, and a median that does not move at all. Whole frame below the HUD: 1.0042 mean, 1.0009 median.

It clips. The wall is already at or near white where the eye lands, which is the same failure the facade lane was warned
about when it was told to darken below 1.0 rather than brighten. The patch's own darkening is the only real change here.
If the walls need lifting later it is a map change or a darkening pass somewhere else, not a multiplier on a white
material. Dropped by the parent after looking at both 3x crops.

## The traffic warm-up was a fix for a stall that no longer existed (28 Dec 02:19)

The premise came from a profile where traffic.mjs landed six seconds after __booted and its program compile sat in a
single 6,698 ms frame. But traffic has been preloaded since the first publish of the night, so it mounts inside the boot,
and the compile was never a frame the player had to sit through. Warming the three programs into a 1x1 target at mount
measured 12,225 / 12,380 / 12,319 ms drivable against 11,737 / 12,353 / 11,742 before it: the ranges overlap and the
medians differ by 577 ms in the wrong direction. Reverted. A warm-up that adds a render call and half a second for
nothing is a regression dressed as a fix.

Two prescriptions from the same hand died by measurement tonight, this and the palette lift. Both were plausible. The
rule that caught them is the one to keep: measure before and after, on the served bytes, and report the pair even when
it contradicts the person who asked.

## Below 20 fps the game runs in slow motion, which is why the frame work matters (28 Dec 02:40)

world.tick clamps dt to 0.05 s and steps every system with that, so at 60 or 20 fps the world runs in real time and
below 20 fps it slows in proportion: at 1 fps the game advances at 5 per cent of real time, and a 43-second fare
patience takes about 860 frames, 14 real minutes, to lose. Every frame number in these notes is therefore not a
smoothness metric - it is how much of the player's time the game eats. The clamp stays: it is what stops the world
tunnelling at low frame rate. The answer is to stay above 20 fps, not to weaken the clamp.

## The boot record is gated by a script now, because a habit got skipped (28 Dec 03:20)

boot-check.json went stale twice in one night. First make-build-json stamped a hand-written record with its own HEAD, so
a file from the previous morning read as though it covered the bytes being published. Then the prose was corrected and
the measurement was not, so the record claimed 12,319 ms for an index.html the site had already replaced - measured
served_index_sha256 e73cc1b56d69 against a folder serving bdea8bb5b43c.

The rule was written down at 01:32 and broken at 03:15, which is what a rule that lives in a habit does on a short run.
So it is a file now: verify-boot-check.mjs <build-folder>, run after make-build-json and before publishing. It fails if
the served index.html does not hash to measured.served_index_sha256, if the local index.html does not hash to the same
value, or if the measured block has no timestamp or method. Run against the stale record it failed both checks with the
two hashes named; run after a fresh measurement of the served bytes it passed. Refuse to publish on a failure rather
than remembering to check.

## The 11 m blob hole was a mount-order bug, not a cutoff (28 Dec 03:56)

The ring of contact shadows stopped 11 to 14 m short of the player's auto while 132 blobs sat inside 30 m, and the one
vehicle the player looks at all session had none at all. Two causes, both measured.

The ring: the blob system collected its sources where the block sits in index.html, about 3,200 lines above the
pedestrian (3806), people (3823) and traffic (3848) mounts. It tracked 23,914 slots against 24,634 instances that
qualified by the first frame - a difference of exactly the 720 pedestrian body and head slots. The people walking
1.61 m from the auto were not sources at all; the nearest tracked figure was a street-dressing one 14.31 m away. Sources
are now collected on every frame until window.__booted is set, which only happens after every module has mounted, and
each frame reads each batch's live count so a batch that grows later is picked up without a collect. The first version
of that fix collected on the first drawn frame only and was still wrong on some boots - one run caught 838 instances and
another 24,274 from the same build - which is why it is a repeated collect and not a single one.

The auto: it is a plain mesh in world.auto.group, not an instanced batch, so no cutoff could ever have given it a blob.
It is placed explicitly after the source loop, at the centre the cutoffs are measured from, with its footprint measured
from its own geometry with the group's yaw zeroed (1.42 by 2.22 m, turned to the car's heading) so the shadow is the
auto's shape rather than its world axis-aligned box.

Measured at the 03:18 pose, same camera, one page load each: nearest blob 14.31 m to 0 m, blobs within 5 m 0 to 2,
within 30 m 132 to 405, placed 256 to 588, tracked slots 23,914 to 24,274, one draw call either way. Heads are no
longer sources: a head sits at its body's own x and z, so tracking both drew two blobs in one place at 0.30 alpha each,
0.51 where every vehicle has 0.30.

## Facade patch amplitude is 0.60, and its own verify() flag cannot be trusted (28 Dec 03:57)

Swept on one page load, same pose, same traffic: green mass flatness 31.6 per cent at amp 0.35, 25.0 at 0.60, 23.1 at
0.85, against a cost of 4 per cent mean luminance at 0.60 and 9 per cent at 0.85. Draw calls and triangles identical at
every amplitude, 71 and 461,813. At 0.60 the green mass breaks into tonal patches that read as staining on a wall; at
0.85 it reads blotchy and dirty. 0.60 is the pick.

The module's verify() flag is not an acceptance test on this build: across a dispose-and-remount it reports patched 0
and skipped 4 even when the amplitude has visibly taken effect. Accept on the frame and on the flatness number.

## Traffic moves between page loads, so a before/after pair is not pixel-diffable (28 Dec 03:57)

Two loads of the identical build differ on 23.9 per cent of pixels with a max delta of 251, because traffic and the
crowd are seeded by wall clock and move. Any pair shot from two separate loads is same-pose but cannot be diffed pixel
by pixel, so a small real change can hide inside the traffic's own movement. Every honest comparison has to be inside
one page load with requestAnimationFrame stubbed after boot, so nothing advances between the two renders.

## Chrome only publishes DevToolsActivePort on port 0, so hardcoded-port harnesses fail (28 Dec 04:05)

Every capture harness in /tmp from before this run launches Chrome with --remote-debugging-port=<fixed> and polls
127.0.0.1:<fixed>/json/version. On this box that now never comes up: Chrome starts, runs, and simply never writes
DevToolsActivePort or opens the port, so the harness reports CHROME_FAIL after twelve seconds and it reads like Chrome
is broken. Asked for --remote-debugging-port=0, it writes the chosen port into <user-data-dir>/DevToolsActivePort and
everything works as before. Read the port out of that file after launch; boot-check.mjs is patched that way and the rest
of the older harnesses still need it. Anyone hitting CHROME_FAIL on a harness that used to work should look here first.

## Before/after shots go in one evaluate, not just one page load (28 Dec 04:29)

The traffic rule said one page load. That is not enough, and it cost a pair tonight. Two renders in separate
Runtime.evaluate calls in the SAME page gave different worlds: between two evaluates the page gets idle time, the game's
own timers run, and traffic and people arrive. The first driver-height pair read 87 draw calls and 6,991,952 triangles
in the "on" frame and 80 calls and 4,649,333 triangles in the "off" frame, with a vehicle and pedestrians that had not
been there a moment earlier. It looked exactly like a 7-call regression and it was nothing but time passing.

Both renders belong in one evaluate, back to back, with nothing awaited between them. A control of five shots at one
pose - patch on, on, on, dispose, off, off, remount, on, on - read 87 calls and 6,991,952 triangles every time, which is
what a stable instrument looks like. The same rule caught nothing wrong in the blob pair because that pair was already
inside one evaluate; it is now written down so it is not a habit that depends on remembering.

## The box payload carries footprints, not heights (28 Dec 05:01)

W.bldbox is 2,966 boxes as a flat [x0,z0,x1,z1] sequence - four numbers per box, two dimensions, and no height in
any field. Height is a property of the shell generator that baked the meshes, not of the data, so "raise the
buildings" is a shell regeneration and not a payload edit. Worth writing down because it costs an hour to rediscover.

Measured by casting a ray straight down from 80 m onto the shell and facade meshes at the centre of every fourth
footprint (742 samples, 8 misses): height p10 6.7 m, p25 9.7, p50 12.8, p75 18.9, p90 25.0, max 40.2; 67 per cent
above 10 m, 48 per cent above 15, 21 per cent above 20, 0.7 per cent above 30. Footprints: area p25 178 sq m, p50
294, p75 466, p90 775, max 18,486, with 881 under 200 sq m. At a 3.2 m storey the median is four storeys and the
upper quartile six, which is 16th Road's real band - the map is not short. Caveat: a ray can land on a stair room,
water tank or antenna rather than the roof slab, so the heights are biased up and the true median is at or below
12.8 m. The sample is per box, not per unit of floor area, so the few very large footprints are under-weighted.

## The plaza is not an untextured plane (28 Dec 05:01)

It was described twice tonight as "the unnamed two-triangle plane with no map and no uv", and that mesh is not the
plaza. The only 2-triangle unnamed plane in the scene is 2,600 by 2,600 with zero extent in z - a vertical backdrop
- and it carries a uv attribute and colour b0ada6. Every large ground mesh is a mesh@ chunk with a 512 by 512 map and
uv present: mesh@1,1 574 by 670 m mapped, mesh@0,1 601 by 579 mapped, and so on down the list.

So the plaza's flatness comes from a mapped chunk sampling a flat region of its atlas, which is what the facades lane
said at 03:52, not from a mesh that cannot sample anything. The fix is therefore a remap - choosing a different atlas
cell for those faces - which is a bake-level decision, not a uv attribute added at mount. Any work that starts from
"give the untextured plane a uv" is starting from a mesh that is not the plaza.

## THE STUDIO'S RULE: a value that differs per mesh cannot live in a uniform on a shared material (28 Dec 05:17)

A material is shared by many meshes, so anything stored on the material is global to all of them. Writing a per-mesh
value into a shared material's uniform inside onBeforeRender looks per-draw and is not: three uploads a material's
uniforms when the material changes between draws, not on every draw, so consecutive meshes that share a material all
render with whichever mesh set the value first. The worked example is facade-patch-shader-v4.mjs: four materials serve
108 wall meshes, lines 326-332 write that mesh's gate and top into rec.uniforms, and the shader reads them at lines
174-176 - so one building's gate and another building's height are used for every wall on that material, while
stats.gates records the correct per-mesh numbers and the console stays clean. The rule: a value that differs per mesh
cannot live in a uniform on a shared material. Either make it uniform across all users (one global constant), or put it
in a per-vertex attribute, or give the mesh its own material and accept the extra program. The same trap has a second
face: if the mesh hook is replaced by anything that mounts later, the value silently falls back to its initial 1000, and
reassert() does not put mesh hooks back.

The grep list, in this order: onBeforeRender, and whether the value it writes differs per mesh; `.value =` inside an
onBeforeRender or a per-mesh loop; shader.uniforms. written inside onBeforeCompile for anything mutated per draw;
customProgramCacheKey, and whether every baked-in constant is in it and whether it composes with another system's key
rather than replacing it; onBeforeCompile, and whether it chains the previous hook; .clone() on a material another
system has patched; and optional handles like window.__THREE, where a missing handle turns a fallback into a silent
unbounded default. Every one of those except the first is something that went wrong in this build tonight or in the
last two days.

## Parked autos overlap because a finished route clamps every vehicle to the same point (28 Dec 08:31)

NOT a spacing defect, and NOT a graphics job. traffic.mjs line 923 computes the car-following gap bumper to
bumper - `gap = (lead.s - v.s) - lead.len * 0.5 - v.len * 0.5` - so the per-class s0 in TYPES (auto 2.1 m
against a 2.62 m body) is a real gap of air and the arithmetic that looks wrong is a coincidence.

Line 997 is the defect: `if (v.s >= r.winB) { v.s = r.winB; v.state = 'wait'; ... }`. Every vehicle that
finishes a route is clamped to exactly r.winB, so vehicles finishing on the same route in the same window
stack on one coordinate instead of queueing behind each other. That is the nose-to-tail pile with the middle
auto clipping its neighbour, and it is why the overlaps run one way along the kerb - they are all at the same
end of the same route.

The fix belongs to the traffic owner, not the graphics lane: a finished vehicle needs a reserved slot behind
the previous finisher, or to be despawned and respawned at a window start. Either way it changes how traffic
occupies the street, which feeds route time, fares and winnability - so it goes with the day-seed and fare
checks attached, not as a graphics change.

## A number is about the artefact it was measured on (28 Dec 05:49)

If the artefact is not the served build, the number is a hypothesis.

Five numbers tonight were true where they were written and false where they were read:
- 7 million triangles: renderer.info accumulating across frames with autoReset off. Real per frame: 840,843 in 93 calls.
- 58 invisible walls: a collision test that measured something other than the walls, disproven against the build with no kerbs module.
- below 20 fps on a phone: SwiftShader software-rasteriser runs, no device ever measured. The dt clamp is real; the frame rate was never measured.
- 3.61, 8.16 and 1.87 per cent of facade pixels: measured in a harness page where the module was the only thing on those materials, never on the served build.
- patched 0 on the served build: the mount-time stats print, before any frame had compiled a material. The post-render verify() read patched 4, verified true, stillOurs true.
- a before/after pair whose pictures came from Page.captureScreenshot while the numbers came from readPixels: the screenshot composites the page and can return a later frame, so a pedestrian walked through one image and not the other. A capture must come from the same code that diffed it - write the PNG out of the buffer - or the picture and the number are about different frames.
- a median of two runs, written twice into a boot record as if it were a median (19,431 then 19,532) while the other run on the same bytes was 13.3 s. The median of two is a choice. The routine now refuses to write one from fewer than three.

The rule that catches all five: read the served build's own console after a frame, and quote the number the product produces, not the number the instrument produces. When a module can report a state before that state exists, make the module refuse to print it - a mount print that says "patched 0" reads as a failure and cost a lane an hour.

## What the ground actually is, so no lane inherits the wrong picture (28 Dec 05:04)

Measured on the served build, in the scene, not from a report. Every large ground surface is a mesh@ chunk carrying a
512 by 512 map and a uv attribute - mesh@1,1 is 574 by 670 m mapped, mesh@0,1 601 by 579 m mapped, and there are
fourteen of those before any unmapped surface appears. The pavements are the same chunks raised 0.100 m above the
carriageway (42 lateral edge samples, every one at exactly 0.100). Road wear is its own set of chunks, road-wear--1,-1
and so on, sitting 0.13 m above the road with no map. Road paint is one 2,420 by 3,525 m mesh with no map and no uv.
And the mesh that has twice been called "the plaza, an unnamed two-triangle plane with no map and no uv" is a 2,600 by
2,600 vertical backdrop with zero extent in z, which carries a uv attribute and colour b0ada6 - it is not ground at
all. The pale surface in the driver frame is a mapped chunk sampling a flat region of its atlas.

Two surfaces have now been misidentified from a report rather than measured in one night, and both times it aimed work
at the wrong mesh: the "21.4 per cent of the frame is untextured wall" that was mostly road and footpath, and this
plaza. The rule that comes out of it: name a surface by raycasting into it and reading the mesh name, never by
matching a description.

## "Clean up the ads" has a wrong version, and it is the obvious one (28 Dec 05:13)

The facadeAds ladder was fixed by clamping every ad into a 3.0 to 6.0 m fascia band: 976 quads kept, vertices above
10 m from 2,758 to 0, above 20 m from 632 to 0. The version a future lane will reach for first is deletion - drop every
ad outside the band - and it took the map from 976 quads to 13. Thirteen. The street reads bare and the fix that looked
cleaner on paper is the one that empties it. Deleting a misplacement and re-seating it are different jobs: a ladder is
one ad in the wrong place, not eight ads too many.

## The sun is a preset, not a constant, so a baked ground shadow has a condition (28 Dec 05:13)

lighting.mjs carries PRESETS with sun elevation and azimuth per rig: late afternoon 64 degrees at azimuth 128, gold 10
at 22, and the default rig 52 at 128. The light also follows the player - its position is set from the player's x and z
every frame - and the module exposes preset('gold') as "one call, both times of day". index.html mounts it with no
preset, so the build opens on the default rig, but a baked shadow is only correct while the preset does not change. If
the daily clock or anything else calls preset(), a shadow baked for 52/128 points the wrong way under the gold rig at
10/22 and that reads worse than no shadow. Before shipping any bake, find out whether preset() is ever called at
runtime; if it is, the bake has to be regenerated on the switch (one 1024 texture, milliseconds) or the shadow has to be
computed per fragment from the box list instead of baked.

## The spawn heading was checked (28 Dec 09:50) - SUPERSEDED by the kerb entry below; the heading was never the problem

The declared spawn pose is -5.69,-17.43 heading -89.2 deg, with pavement under it, and it is real. But the
placement routine wins before the first frame the player sees: by frame 1 the car is at -2.16,-16.66 heading
-176.5 deg with the console line "placed on the road: ... facing -176 deg (road -173 deg, clear 0 m; at the job)",
the heading is unchanged at frames 1, 2, 5 and 60, and 60 frames of full throttle from there travel 18.14 m
ending at 9.79 m/s, then 33.73 m more at 11.27 m/s, 51.9 m total with nothing in the way. No defect at spawn.

A "fix" was written and then pulled back from next12ap200 (it stays only as a controlled experiment on the
throwaway path /bandra-spawnfix/, unlinked from the alias, to be driven head to head against the served build),
and the reason is the instrument lesson. I read the car's pose a few frames
after boot on the served build, saw -89.2 deg, and concluded the nudge's write was being overwritten by
placeAutoNearPlayer. It was not: boot reports __booted before the frame the nudge runs in, so the pose I read
was the pose before the placement, not the build's settled pose. Worse, my local run of the edited tree took a
DIFFERENT branch of spawnHeading - "down the road, job is 116 deg off" rather than "at the job" - because the
door list was not armed yet at that moment, so the local run was measuring a branch the served build does not
take. 158 deg, the heading that branch produces, is the heading the errand lane's drive hit a building along
15 m out.

Two rules out of it. A pose read from a page is only the pose at that frame, so a spawn question is answered by
a frame trace, not by one read. And a local tree is not the served build when a module arms asynchronously:
compare the console lines, not just the geometry, before calling a local run a reproduction.

## Nothing you can see is solid, and something you cannot see may be (28 Dec 09:50)

traffic.mjs registers nothing with the collision system - there is no solid, collide or obstacle call in it
anywhere. The car's collision loop in world-r1 iterates the engine's own placeholder fleet, twelve boxes:
"background traffic is solid and never yields: the bus does not move aside for you". traffic.mjs hides that
mesh at mount (scene.getObjectByName('traffic').visible = false) and restores it only on dispose. So every
vehicle a player can see is passable, all 54 of them, and the parked auto at spawn is not a special case - the
errand lane's drive through it at 0.70 m is the whole fleet's behaviour.

THE WORSE HALF, stated as a hypothesis with a mechanism because my runtime check could not confirm it: hiding the
mesh does not unregister the system. addSystem('traffic', 150, d => updateFleet(d)) in world-r1 is unconditional
and nothing removes it, so if that system still ticks, the twelve placeholder boxes still drive the lanes and the
collision loop still finds them (it skips a vehicle only while v.x is undefined, and updateFleet sets v.x every
tick). That would mean the player can be stopped by a vehicle that is not drawn.

WHAT I COULD NOT CONFIRM: all twelve instance matrices read identity (position 0,0, scale 1) at the boot frame on
the served build, which is what an InstancedMesh looks like when nothing has written to it - consistent with the
system not having ticked in my harness, and equally consistent with updateFleet never running. So the hidden-solid
half is unproven. Next instrument: step real frames and read the same matrices again, and read whether any
placeholder vehicle's x/z is defined; if the matrices move, the invisible fleet is live and solid.

For the user, when he is asked: driving through traffic is an immersion break, and making visible traffic solid is
a difficulty change. That is his call, not a bug fix. The half that is a bug either way is that the collision set
and the drawn set are two different fleets.

## THE SPAWN DEFECT IS THE KERB, NOT THE HEADING (28 Dec 09:53)

Paired drive, errand lane, both urls, same script, nothing placed. The heading is 158 deg on BOTH builds (the
build's own log says "facing 158 deg (road -173 deg, clear 0 m; down the road, job is 116 deg off)", settling at
frame 40 on the control and 44 on the treatment). The -176.5 deg the playthrough lane reported does not appear in
either cold load and was that harness's artefact.

CONTROL (next12ap200, 3e284e14): held throttle, 80 frames, peak 8.60 m/s, 14.8 m travelled, ends at 3.13,-0.07.
The car is on the carriageway for 13.24 m and on the pavement at 13.25 m, at (2.80,-4.39), and the speed collapses
in that frame from 8.60 to 2.40 m/s - it hits the kerb and climbs it, then crawls along the footpath at 1.0 to 2.4.

TREATMENT (the spawn-heading change, now deleted): plate arms "GET BACK IN THE AUTO" instead of "BORA BORA" and a
held throttle gives 0.0 m/s across 80 frames. The player is not seated. Worse than the kerb, and the change is
reverted and the throwaway path removed.

WHY THE KERB IS THE CAUSE AND WHY NO LOG SAID SO: the kerb is a 0.16 m lip in the `kerbs` mesh at y 0.16, with the
pavement at y 0.10 behind it and road-wear at y 0.012 in front. world.solid does not include it - the first blocked
cell along that heading is a building wall at 15.00 m. So kerb at 13.25, wall at 15.00, and the 1.75 m between them
is where the car parks itself. The nudge's "clear 0 m" was not lying: it asks world.solid, and the thing the car
actually hits is not in world.solid.

FIX, costed by the errand lane and agreed: put the kerb line into world.solid at the car's radius, not a step-height
rule on the car. A step-height rule changes every kerb everywhere at once; a collision-set entry is one line and
uses the same source as the rest of the collision. Then re-drive the four routed legs against 17.3 / 33.3 / 64.0 /
96.3 s with patience 37 / 48 / 99 / 117 - they are all on roads so they should be unaffected, but that is a
prediction, not a measurement.

## A card's seconds and its last clock can sum to 181, and nothing can see it (28 Dec 13:16)

run.js:105 rounds the elapsed time while runhud.js:66 ceils the time remaining, so a run ended
early would print a card whose seconds and last clock add to one more than the run's length - 181
on a three-minute run. Nothing calls run.end() outside window.__run, so it is not reachable in a
played shift, and it is recorded here rather than fixed: the two lines are the same rounding of
two different quantities and changing one would move a number a player does read.
