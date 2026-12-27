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
