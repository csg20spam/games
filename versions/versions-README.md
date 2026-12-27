# Known-good builds

Every build of Spot Landing that has been live or handed over, kept whole so a bad build is one copy away from a good one. Each file is self-contained: rename it over the canonical name, or link to it directly.

| file | bytes | what it is |
|---|---|---|
| `spot-landing-2026-12-24-0113.html` | 70,512 | the build sent to Chirag at 01:13 — four parts, marker predicts the stop, flare row tells the truth, landing verdict on the result screen |
| `spot-landing-2026-12-24-0148.html` | 71,782 | 01:48 — adds the one shared landing record (`pa-record-v1`) |
| `spot-landing-2026-12-24-0148-wingslevel.html` | 73,156 | the daily as it was live from 01:48 until 22:00 — 0148 plus the wings-level sink, so `soft` tests the flare and not the bank. **Rollback copy for the daily** (md5 `e3365f39`) |
| `spot-ladder-2026-12-24-0130.html` | 79,758 | the ladder as first published at 01:30 — five rungs, rung circles, streak/bests/badges on their own key |
| `spot-ladder-2026-12-24-0148.html` | 81,021 | 01:48 — the ladder reading and writing the shared record |
| `spot-ladder-2026-12-24-0206.html` | 83,082 | the ladder as it stood at 02:06, kept whole; the file carries no build note of its own |
| `spot-ladder-2026-12-24-0214.html` | 83,480 | the 02:12 build — five rungs R1-R5, R4 crosswind 0.9, reachability check in `?autotest=1`. Its header still points at `versions/spot-ladder-2026-12-24-0212.html`, which was never uploaded; the file it describes is this one |
| `spot-ladder-2026-12-24-1128.html` | 83,525 | 11:28 — the ladder with the corrected header, byte-identical to what was canonical from 11:28 to 22:00 |
| `spot-ladder-2026-12-24-2155.html` | 83,917 | 21:55 — the 11:28 ladder with the distance wording fixed: the card, the rung line and the share card all say the number measures from the centre. Byte-identical to the canonical ladder. **Rollback copy for the ladder** |
| `spot-landing-2026-12-24-2210.html` | 73,156 | 22:10 — the daily with the same wording fix at the result card. Byte-identical to the canonical daily. Note it is the **same byte count as the file it replaces** (73,156) with a different md5: check the md5, not the size |
| `spot-landing-loss-2026-12-24-1850.html` | 79,077 | 18:50 — the daily of 24 Dec (73,156 bytes) plus the loss card: a five-word name and one action line for each way a landing fails, a zeroed row that describes what happened instead of what the challenge wanted, and the 12 m downwind limit shown on the wind chip. Versioned only: not linked from the hub, not the canonical daily |
| `spot-ladder-2026-12-25-1335.html` | 87,288 | 25 Dec 13:35 — the ladder after the closest-landing line, before the marker fix. **Rollback copy for the ladder** |
| `spot-landing-2026-12-25-1335.html` | 76,571 | 25 Dec 13:35 — the daily in the same state. **Rollback copy for the daily** |
| `spot-ladder-2026-12-25-1345.html` | 88,550 | 25 Dec 13:45 — the ladder with the first marker fix, exactly as it was live: LEVEL OFF latched to one frame, and a marker that drew two models. The build the second review examined. |
| `spot-landing-2026-12-25-1345.html` | 77,709 | 25 Dec 13:45 — the daily in the same state. |
| `spot-ladder-2026-12-25-1740.html` | 90,698 | 25 Dec 17:40 — the ladder with the seven review fixes, exactly as it was live (md5 `6cce0ef6`). **Rollback copy for the ladder** |
| `spot-landing-2026-12-25-1740.html` | 80,542 | 25 Dec 17:40 — the daily in the same state (md5 `27af9213`). **Rollback copy for the daily** |
| `spot-landing-2026-12-25-2010.html` | 81,166 | 25 Dec 20:10 — the daily as it was live before the crash-card wording rule: on a crash the part words still printed beside the zeroes (md5 `7a98c929`). **Rollback copy for the daily** |
| `spot-ladder-2026-12-25-2010.html` | 91,322 | 25 Dec 20:10 — the ladder in the same state (md5 `7e179675`). **Rollback copy for the ladder** |
| `block-puzzle-2026-12-25-2010.html` | 45,246 | 25 Dec 20:10 — Almari as it was live before the fit-rejection flash (md5 `36f80af3`). Not a spot build; kept here because this is where the rollbacks live |
| `auto-raja-gen2-2026-12-26-0057.html` | 3,388,079 | 26 Dec 00:57 - Auto Raja route 1 as it was live before the flat-hazard fix (md5 `b99f7758`): a pothole or dog could take a heart once its centre was behind the player's, which is the lane-change clip this build removes **Rollback copy for Auto Raja** |
| `spot-ladder-2026-12-26-0153.html` | 91,337 | 26 Dec 01:53 - the ladder as it was live before rung 2 was made reachable (md5 `fb4f9875`). R2 shipped with 25 m of excess height against a 9 m spot: a scripted pilot flying the dump the rung names cleared it 0 times in 20, landing 19.5 m out at the median. The claim is that R2 could not be cleared by doing what it tells you to do, not that it was impossible for a person - the instrument is a script, not a human. R2 now carries 12 m of excess, which the same pilot clears 20 of 20. **Rollback copy for the ladder** || `spot-ladder-2026-12-26-0210.html` | 91,905 | 26 Dec 02:10 - the ladder as it was live before rung 3 was made reachable (md5 `3ac6da2a`). R3 shipped with 18 m of excess height against a 6 m spot and a wind that flips to a tailwind every other attempt: a scripted pilot flying the technique the rung names cleared it 0 times in 20 and crashed on all 20 tailwind attempts, because braking early enough to pull the landing inside the 12 m downwind rule stalled the wing and not braking left it 14-16 m out. At 12 m the same pilot clears 9 of 20 with no crashes. The claim is what the rung can be cleared by doing, not what a person can do. The height that works is a function of the flight model; re-sweep it if the model changes. **Rollback copy for the ladder** |
| `spot-ladder-2026-12-25-1305.html` | 86,867 | 25 Dec 13:05 — the ladder after the audit change, before the closest-landing line. **Rollback copy for the ladder** |
| `spot-landing-2026-12-25-1305.html` | 75,973 | 25 Dec 13:05 — the daily in the same state. **Rollback copy for the daily** |
| `index-2026-12-25-1305.html` | 40,212 | 25 Dec 13:05 — the hub before it started reading the closest landing. **Rollback copy for the hub** |
| `spot-ladder-2026-12-25-1055.html` | 84,423 | 25 Dec 10:55 — the ladder as the other agent's key patch left it, before the audit change: the challenge row measured the autopilot alone. **Rollback copy for the ladder** |
| `spot-landing-2026-12-25-1055.html` | 73,681 | 25 Dec 10:55 — the daily in the same state, before the audit change. **Rollback copy for the daily** |
| `spot-ladder-2026-12-25-0345.html` | 83,741 | 25 Dec 03:45 — the ladder after the title fix and before the wind fix: the sound followed ground speed. **Rollback copy for the ladder** |
| `spot-landing-2026-12-25-0345.html` | 73,156 | 25 Dec 03:45 — the daily before the wind fix, byte-identical to `spot-landing-2026-12-24-2210.html` above. **Rollback copy for the daily** |

Live at 25 Dec 2026, 13:40:

- `spot-landing.html` — 77,709 bytes, md5 `4cbca4a8` — the daily with the centre wording fixed, the wind sound on airflow, the two-row challenge audit and the closest-landing line
- `spot-ladder.html` — 88,550 bytes, md5 `a0b614fd` — five rungs with R4 crosswind 0.9, centre wording fixed, title says ladder, wind sound on airflow, two-row challenge audit, closest-landing line

Rolling back: copy the wanted file over the canonical name and publish. Nothing else refers to these files, so they are safe to keep indefinitely.

## Known ambiguity for the next build

On a crash every parts row on the result screen is zeroed while still printing its real number, so a good touchdown reads as `1.8 m/s` beside `0/300`. The loss card now describes what happened in words, but the number beside a zero can still read as credit. Fixing it means deciding what a crash actually banks, which is a scoring decision, not a display one. Not changed on 24 Dec: the crash scores zero everywhere.

## The hub

| file | bytes | what it is |
|---|---|---|
| `index-2026-12-24-2310.html` | 39,511 | the hub as it stood before the Spot Ladder was linked: eleven games, no ladder card. Copy it over `index.html` at the repo root and publish to roll the hub back |
| `index-2026-12-24-2335.html` | 39,754 | the hub as it stood for the first half hour of the Spot Ladder being listed: twelve games, and the Spot Landing card reading `pa-best-<day>` (a score out of 1000) and printing it as metres. Copy it over `index.html` at the repo root to roll the hub back |

The hub is hand-maintained: it is the one page in this repo that no script writes, so its rollback copy lives here rather than next to a build folder.

For the ladder change of the same night (title, share title and descriptions name the ladder rather than the daily) the rollback copy is `spot-ladder-2026-12-24-2155.html` above: it was byte-identical to the canonical ladder until this change, so it is the copy to restore.

## The wind you hear (25 Dec)

Both pages handed `audioWind` the ground speed, `air + wind.z`. On today's run that is 11.74 m/s against a wing doing 9.8, and it does not move when the wing turns: 253 rendered frames, straight and banked, every one of them 11.74. So a tailwind sounded like a gale the wing was not in, and a turn was silent.

It now follows the wing's speed through the air: forward airspeed plus the sideways airspeed of a turn. Straight it is 9.8, at full bank 12.16 (`sqrt(9.8^2 + 7.2^2)`), measured in the same 253 frames. Nothing else moved: the touchdown-speed check still uses ground speed, and the physics audit returns the same twelve distances and the same 1.53 m best as the build before it.

## The challenge audit, two rows (25 Dec)

The audit had one row, `CHALLENGE AUDIT (conditions where the autopilot passes)`, and on a normal day it read `soft 0/12`. That reads as a broken challenge. It is not: the autopilot brakes early to lose height, so it arrives with energy 0.10 to 0.13 and has no flare left, which is a fact about the controller.

So there are now two rows and they cannot be confused:
- `CHALLENGE AUDIT, a player`: nine ways a person flies it, three lines (hold the line, bank to burn the height, bank then level) each flaring at 2.4, 3.2 or 4.0 m, on today's run. It reports how many land and the best distance. On 25 Dec it reads `landed 9 of 9, best 1.3 m (bank, then level, flare at 2.4 m, 843/1000)` with `soft 3/9`.
- `CHALLENGE AUDIT, the autopilot`: the old row, labelled as the bot.

A third line states that `r.sink` and `r.sinkLevel` are different numbers and only `sinkLevel` is gated. The `SOFTEST TOUCHDOWN` line is relabelled to say it reports `r.sink`, because it was being read against the 1.6 m/s soft gate and the two were never comparable.

The first attempt at this row held the bank constant for the whole flight, and it read `landed 0 of 64` on a day when a modest player scores 920/1000 with a dead-centre landing. A constant bank is not how anyone flies; the row would have been the same false alarm in a new coat.

## The closest landing (25 Dec)

The result line carried a score to beat (`BEST TODAY 693/1000`) and nothing else, so a player chasing feet in the circle had no distance to chase. The shared record now keeps `closest`: the smallest distance any landing has stopped from the centre, on either page, kept across days. The result line reads `TRY 4 · CLOSEST 1.9 m · BEST TODAY ...` and adds `(this one)` on the landing that set it. A crash never sets it.

The hub's Spot Landing card reads it too, and falls back to the last landing's distance for a record written before this build, so no player sees a blank line or a stale number.

## The marker was lying about the bank (25 Dec)

Chirag: "Still i am not able to reach landing spot even without pressing flare." He was right, and the physics was fine.

Day 359, Nandi Hills, 3.2 m/s tailwind: spawn 203.2 m out and 45.6 m up. Hands off, the glider stops 19.4 m PAST the centre. The reachable band runs from about 164 m to 223 m from spawn, so the centre sits 20 m inside it and 22 of 50 bank/level-off combinations land inside 4 m.

The fault was the marker. `predict()` held the player's current input for the whole remaining flight, so the moment you banked to lose height - the one lever the title screen tells you to use - it read 63.2 m from the centre at 40 m up, at 30, at 20, at 10 and at 3, and never moved. A hard bank held to the ground really does land 39.4 m short, so the marker was telling the truth about a flight nobody intends to fly.

It now predicts the finish a player intends: level the wing, hold the line, flare at 3.2 m. Against the same 50 combinations the marker's number and the actual landing agree to a median of 0.11 m and a worst of 0.34 m when the player steers as assumed, and stay inside 2 m for every combination when they steer half as hard or twice as hard.

Nothing in the physics, the spawn or the target changed. The other half of his sentence - nothing tells you when to let go - is now a single callout: at 10 m, if you are still banked, it says LEVEL OFF instead of 10 METRES, once.

## One marker, one pilot (25 Dec, second pass)

A second review found seven faults in the marker fix. All seven are fixed in this build. None of them touch the physics, the spawn or the target.

1. LEVEL OFF was latched to the single frame that crossed 10 m, and only if you happened to be banked on that frame. It is a window now: any frame below 10 m while still banked, once per run.
2. It said LEVEL OFF while the marker's pilot kept correcting. The words now say what the pilot does: LEVEL OFF, KEEP THE LINE.
3. The marker's label says whose flight it describes. "if you hold the line" sits under the number.
4. The title screen taught "bank hard to come down", which the marker's pilot does not do. Reworded: bank to lose the extra, then level the wing and hold the line.
5. The flare numbers lived in four places. They are one family in `K` now: `flareAt` 3.2 (the score centre), `flareCue` 4.6 (where FLARE NOW fires and where the marker flares), `handsUp` 12 (the discipline badge, not a flare height). The copy bands and the score read from them. Obeying the callout the instant it appears flares at 4.6 and scores 91 of 250; taking the half second it allows flares at 3.2 and scores the lot.
6. The marker drew two models at once: the intended pilot, and a second simulation whose stall warning could say YOU WILL STALL about a flight the marker was not predicting. One model now, and a brake that is becoming a stall gets its own callout, EASE OFF.
7. The colour could be flat wrong because the error was bigger than the ring. The model's worst error against the pilot it describes is 0.26 m over the same 50 combinations, so the colour follows the number.

Measured, the same 50 combinations, marker against the landing it actually produced: the pilot the page asks for median 0.10 m, worst 0.26 m, 50 of 50 inside 1 m; flaring at the score centre instead 1.62/1.87; steering half as hard 0.70/1.72; twice as hard 0.23/1.29; never steering after levelling 4.02/8.84.

Known, and not fixed: when the line is already lost, the marker's pilot spends height correcting and can land worse than a player who flies straight. At 24 m up and 33 m off the line the marker says 66.7 m and the pilot it describes lands 67.0 m, while flying straight lands 48.2 m. The number is honest for the pilot it names, but it is not the best finish available; letting the pilot save the height when the line is gone is the next change.

## The best finish available (25 Dec, third pass)

A player 33 m off the line and 24 m up was being told they would land 66.7 m from the centre. The marker's pilot was spending height to chase a line it could no longer reach, and the same pilot flying it straight would have landed 48.2 m out: the correction cost more than it bought.

`predict()` flies both now and shows the better one. It is still one pilot with one lever - bank toward the line, or do not - so there is still one number and one flight drawn on the ground, and the label under the number says which answer it found: "if you hold the line" when correcting pays, "if you fly it straight" when it does not.

Measured on the same frames: 24 m up and 33 m off the line, marker 47.9 m against a straight flight of 48.2 m (0.3 m error); 24 m up and 21 m off, 28.4 against 28.6 (0.2 m); 20 m up and 17 m off, 22.3 against 22.4 (0.1 m); 35 m up and 9 m off, where correcting still wins, 14.5 against 14.9 (0.4 m) with the label still saying hold the line. The pilot the page asks for is unchanged: over the same 50 combinations, median 0.10 m and worst 0.26 m, and half-steering and double-steering are unchanged at 0.70/1.72 and 0.23/1.29.

Nothing in the physics, the spawn or the target changed.

## broker-survival.html carries an appended fix - a rebuild must carry it too (27 Dec 12:55)

`broker-survival.html` at the repo root (sha256 `8e176be3c7cded222f737cef2fa545a78dc4ba7b59bc471b269a5a40800ba7d9`,
53,626 bytes) is the build that was live from 12:54 on 27 Dec. It differs from the 52,059-byte build before it by
one script appended before `</body>`, which brings a round's primary advance control into view when that control
renders below the fold.

The defect it fixes, measured at 390x844: round 3's "Lock this layout" sat at y 948 and round 2's next control at
y 1048 against an 844 px viewport, with nothing cut off at the fold to show the page continued - a finished-looking
screen that looks stuck. After the fix, round 3 arrives at scrollY 98 with the control at y 724, in view.

**The caveat, in the terms it has to be carried in: the fix lives in the built HTML, not in the game's source.**
That file is a minified bundle, so a rebuild from source will drop the script and the defect will come back
silently - and it will look fixed in this record while being broken on the page. Any rebuild of broker-survival
must either carry this script forward or add the same behaviour at the source (bring the primary advance control
into view when it renders past the viewport).

Next thing to fix in that game, not done: round 4's "Check my two" gives no readable sign of which clauses are
selected, so a player - and any harness - has to guess before pressing it. A "2 of 2 picked" count would remove it.

### Second change to the same file, same day: the clause selection is readable now (27 Dec 13:03)

`broker-survival.html` at the repo root is now sha256 `5d8c60abc92969e6a30f71b02c74c5fe440a425d6d49ca75ac7446d6fe126c97`, 55,792 bytes.
On top of the scroll-into-view script it carries a second appended script: each round-4 clause button gets
`aria-pressed` (false, then true/false as it is tapped), and a live "n of 2 picked" line sits beside "Check my two".

The gap it closes, measured: all five clauses were `<button class="b-clause">` with no aria-pressed, no
aria-selected, no role and no class change after a tap, so a player could not tell what they had picked, a
screen reader could not announce it, and a harness could not read the screen. Verified on the served bytes:
"0 of 2 picked" with all five false, then "1 of 2 picked" with clause 2 true, then "2 of 2 picked" with clauses
2 and 4 true.

**Same rebuild caveat as the script above, and it applies to both: neither lives in the game's source.** A
rebuild from source drops both and the defects return silently - the fold that looks stuck, and the selection
that cannot be read - while this record says they were fixed.

## gully-umpire.html carries an appended fix: the share card is brought into view (27 Dec 13:18)

`gully-umpire.html` at the repo root is now sha256 `ada32529c76ed695bdaf39ec2978480999c06cfcb874aca2c12499dc437b4984`, 61,057 bytes.
Commit `ae83df078e2aed654e89333ad9a7fc7b59ee8d3c`.

The defect, measured on the served bytes at 390x844 before the fix: the rank screen ends and "Make a share card"
sits at y 619. Tapping it inserts the generated card into the flow below the rank card the player has already read.
The card is 350x438 at top 521, so its bottom is 958 against a 844 viewport - cut by 114px - and "Save the image"
lands at top 968, 124px below the fold. The page does not move: scrollY stays 0, and the game contains no scroll
call at all. A player taps the game's own share button and the screen looks unchanged except a card edge at the
bottom; the only control that saves the card is off screen.

The fix, appended before `</body>`: listen for the click on "Make a share card" / "Make the card again", wait for
`img.gu-card-img` to exist, and scroll so its top sits 56px below the top of the viewport if its bottom is not
already visible. It keys on the click rather than on the image element, because a remake reuses the same element
and an observer keyed on the element reveals only the first card.

Verified on the served bytes after the fix: rank screen scrollY 0 with no image; after the tap scrollY 465, card at
top 56 / bottom 493, "Save the image" at 503 in view, "Make the card again" at 671 in view, zero console errors;
"Play again" from there restarts at dispute 1 of 10 with agreement 0.

**Any rebuild from source drops this and the defect returns silently.** The game's source has no scroll behaviour
of its own, so a rebuild will look correct in the editor and put the save control under the fold again. Carry the
script forward or add the same behaviour at the source.

Rest of the game, played twice to the end card: ten disputes a run, four verdicts each, every control in view at
390x844 with no scrolling needed, the situation text identical between the question and the ruling, and the
GULLY AGREEMENT counter incrementing only on a match (7 of 10 read back as 7, and a 4 of 10 run read back as 4).
"Copy my verdict" swaps itself for "Copied. Paste it in the group." in view. Untested: what "Save the image" does
on a real iOS or Android browser, and the rank thresholds above ten disputes.

## blockade.html carries an appended fix: the share row is brought into view at round end (27 Dec 13:27)

`blockade.html` at the repo root is now sha256 `cd4d339806f34f3f14e3e87655a8113391c1b8b760361f3570cc686c384320cc`, 46,375 bytes.
Commit `dd3cde9f944a678e26df701e9ddf0516be049798`.

The defect, measured on the served page at 390x844 before the fix: the round-end screen is 1150 tall against an
844 viewport. "Rematch" 696-750 and "Play another game" 760-820 are in view, then "Make a share card" lands at
830-886 - cut by the bottom edge with 14px showing - and "Copy my result" at 896-948 is entirely under the fold,
with scrollY at 0. The player who has just finished a match sees a sliver of a button where the page appears to
end, and the share action they were offered is not reachable without discovering a scroll.

The fix, appended before `</body>`: when a round ends, find the last of the share controls ("Copy my result", else
"Make a share card") and scroll the minimum that puts its bottom 16px above the fold. It runs once per round end,
keyed on the score line, so it never fights a player's own scrolling afterwards - checked: after a manual scroll
back to the top the page stays at 0.

Verified on the served bytes after the fix: scrollY 120, "Make a share card" 710-766 in view, "Copy my result"
776-828 in view, "Rematch" still at 576-630 and the board and pad still on screen, zero console errors.

**Any rebuild from source drops this and the defect returns silently**, exactly as with broker-survival and
gully-umpire. The source has no scroll behaviour of its own.

Steering, checked on the served page before this change, because a thumb that cannot steer outranks any fold:
real touch drags at 110ms three-step flicks and 700-1000ms slow drags, horizontal and vertical, all turn the head,
read from the grid state (26x16, head = the cell carrying is-you is-head). One reading that looks like a bug is
not one: a swipe that reverses the current direction (left while the head is running right) is ignored, so the
head carries on right - the trail game will not let you turn back into yourself. Sampling the head at 130ms also
reads "still" between ticks; 55ms sampling is what makes a direction readable.

## One fault, five screens

The same defect - a control the player needs, rendered below the fold, on a page that does not move - has now been
found in four places: broker-survival's round-3 advance control, gully-umpire's generated share card, blockade's
share row, and aaya-kya's generated share card. The card block is the same shape in every game (a share button, then an optional card div
holding an img plus a "Save the image" link and a foot note), but it is **not** a shared component at runtime: each
game ships its own bundled copy with its own class prefix - `gu-card-img` in gully-umpire, `bd-card-img` in
blockade, `ak-card-img` in aaya-kya, `almari-card-img` in block-puzzle - and there is no source tree or generator
for these pages in this repo. So a single fix cannot be made once here; the honest options are the appended
snippet per game (what has been done so far) or fixing whatever generates the pages, which lives outside this repo.

## meter-down.html: clean pass, no change (27 Dec 13:32)

`meter-down.html` unchanged at sha256 `73f33746ff33b8d5`-family build served on 27 Dec, 44,855 bytes - no edit was
needed, and none was made.

Steering, measured on the served page at 390x844 by reading the game's own state (`G.px`, `G.ptx`, `G.speed`,
`G.meter`), not the pixels: a tap at x 70 pulls the car from px 195 to 70.2; a drag to x 320 takes it to 319.9;
pointerdown/pointermove/pointerup counts match the drag, with zero pointercancel, and the canvas carries
`touch-action:none` while the body is `overflow:hidden`, so nothing eats the gesture. Hold-to-boost measured: speed
414.4 -> 657.8 while held with `G.boost` true, back to 523.2 after release.

Panels all fit, at 390x844, 360x640 and 320x568: on the start panel the three routes, "Start the shift" and "Garage"
are all in view at every size; the end panel's "Another shift" / "Garage" / "Change route" are at 640 / 704 / 768 of
844; the garage's three upgrades and "Back" are in view at all three sizes. No page overflow anywhere (the body
cannot scroll at all), so there is no below-fold class of defect to fix here.

Also checked: route selection moves `routeIdx` 0 -> 1 and the run starts on the new route; the garage's upgrade
buttons are genuinely `disabled` when the bank is under the price (`b.disabled = max || save.bank < c` in
buildShop), so a ₹0 player is not tapping a dead live button.

Untested and not claimed: buying an upgrade with a bank that can afford it, the meter-empty ending (only the crash
ending was reached), the reversed-wheel curse in play, and the sound toggle.

## aaya-kya.html carries an appended fix: the generated share card is brought into view (27 Dec 16:45)

`aaya-kya.html` at the repo root is now sha256 `7dacee7a43dc31154a89e980ef116726c47fd0bbc42cebe651bbe658d8144ae6`, 53,615 bytes.
Commit `5c34ae66e25f0637607dc4e3a1235f55c201547c`.

The defect, measured on the served page at 390x844 before the fix: the result screen is 1055 tall with "Make a share
card" in view at 528-584. Tapping it inserts the card at the very bottom of the page - top 795, bottom 1232, so only
49px of a 438px card is visible - with "Save the image" at 1242-1303, entirely under the fold, scrollY still 0 and
the page grown to 1604. The player taps the share button and nothing they can see changes.

The fix is the same snippet as gully-umpire's, with the class swapped: on the click that makes the card, wait for
`img.ak-card-img` and scroll the minimum that puts its bottom inside the fold. It keys on the click because "Make the
card again" reuses the same image element.

Verified on the served bytes after the fix: scrollY 739, card at top 56 / bottom 493 fully in view, "Save the image"
at 503-564 in view, zero console errors.

**Any rebuild from source drops this and the defect returns silently**, as with the other three.

The game itself, measured on the served page: both controls are real `input type=range` sliders, 0-100, no min/max
attributes but min 0 and max 100. A tap on the direction track jumps it (11 -> 100) and a drag walks it back
(100 -> 0); the same for height. The signal meter responds to both: a 7x7 sweep at 390x844 peaked at 75% around
direction 39 / height 55, and a fine sweep around that reached 92%, so the meter is a real two-axis readout and not
decoration. The round ends when patience runs out (about 20-21 seconds), and the result screen's own controls are
all in view.

**Open, and the next change to this game:** the two sliders have no accessible name - no `aria-label`, no `id`, no
`<label>` - so a screen reader announces two unnamed sliders and cannot say which is direction and which is height.
The values are printed as text for sighted players, which is why it reads fine on screen. Same class as the
aria-pressed fix on broker-survival; deliberately left as the next single change so this one stayed one change.

### Second change to aaya-kya.html, same day: both sliders now have an accessible name (27 Dec 16:49)

`aaya-kya.html` is now sha256 `be602ebcf6b73c4b6a25ee5c5188f47bb78167490f988ca1023c01eb3e514c33`, 54,504 bytes.
Commit `528b1f793ae68b78b9ba6180c64963e1cf48909b`.

The gap: the two antenna controls are plain `input type=range` elements with no `aria-label`, no `id` and no `<label>`,
so a screen reader announces two unnamed sliders and cannot say which is direction and which is height. The
DIRECTION and HEIGHT numbers are printed as text, so sighted players are unaffected - which is exactly why it
survived.

The fix, appended before `</body>`: name them "Antenna direction" and "Antenna height" in DOM order, and re-apply on
mutation so the names are there whenever the play screen renders. Verified on the served bytes: both inputs report
their new aria-labels, a tap on the direction track still moves it 13.5 -> 100 and a drag on the height track still
moves it 41 -> 70, zero console errors.

**Both appended fixes on this file need carrying on any rebuild from source**: the share-card reveal and these
labels. Neither exists in the source.

## block-puzzle.html carries an appended fix: the share card is brought into view (27 Dec 21:45)

`block-puzzle.html` at the repo root is now sha256 `911447142b131d8da54f`-family build, 46,989 bytes, committed
through the GitHub web UI as `05570b4f52f1` (the publish path is the signed-in browser now, not a token).

The defect, measured on the served page at 390x844 before the fix: when the cupboard fills and no shape fits, the
page is already scrolled to 393 and the result panel sits with "Make a share card" in view at 689-745. Tapping it
inserts the card at the bottom of the page: top 829, bottom 1287 against an 844 viewport - 15px of a 458px card
visible - with "Save the image" at 1297-1357 entirely under the fold, scrollY unchanged at 393 and the page grown
to 1954. The player taps the share button and nothing they can see changes.

The fix is the same snippet as the other three card fixes, with the class swapped to `img.ap-card-img`: on the click
that makes the card, wait for it and scroll the minimum that puts its bottom inside the fold.

Verified on the served bytes after the fix: scrollY 1194, card at top 112 / bottom 569 fully in view, "Save the
image" at 579-640 in view, zero console errors. The no-piece-fits state itself is reached and correct: "No shape
fits. That is the run." with a rank panel, and "Play again" resets the board to zero.

**Any rebuild from source drops this and the defect returns silently.**

Block-puzzle's earlier "refused placements" were mine, not the game's: a placement that clears a shelf lowers the
filled-cell count, and a driver that reads "more filled cells" as success calls that a refusal. With success read
from points/shelves/tray instead, 46 taps ran with zero refusals.

### Third change to broker-survival.html: the fold fix now covers "Next: ..." (27 Dec 22:00)

`broker-survival.html` is now sha256 `ef53b2a52b480bad7db2`-family build, 55,798 bytes, commit `6820f7d5ce3a`.

The gap, in my own first fix: it scrolls a primary advance control into view when it renders below the fold, but it
matched a fixed label list whose entry was a bare "Next". Round 4's advance control after the two clauses is
labelled "Next: the money", so it was never matched. Measured on the served page at 390x844: after "Check my two"
the ruling renders and "Next: the money" sits at y 972 against an 844 viewport, below the fold with no cue - the
exact defect the first fix exists to close, left open by a label.

The fix: the pattern's `next` became `next(:.*)?`, so any "Next: ..." control is covered. Verified on the served
bytes after the fix: scrollY 337 and "Next: the money" at 702-756, in view; the clause aria-pressed and the picked
count still read 2 of 2 on the same run.

**Rebuild caveat as before: all three appended fixes on this file live outside the source and a rebuild drops them.**

## How these files get published now (27 Dec 22:05)

Publishes go through a commit in the signed-in browser session on github.com, not a git push: no credential sits in
a shell, and the git token is being retired on 2026-12-28 22:33. After every publish the committed bytes are compared
byte-for-byte against the local file (the GitHub editor is a whole-document fill, so a silent truncation is the one
failure that would corrupt a file), then the Pages build for that commit is read back and the served file hashed
against the copy that was driven. If the browser is blocked, the publish waits; it never falls back to the token.

## The live stub now points at bandra-next12ap200 (27 Dec 22:15)

`bandra/index.html` - the file the published address redirects through - now sends players to
`../bandra-next12ap200/`, replacing `bandra-next12ap191`. Committed through the web UI as `49dc824d33dc`, 462 bytes,
sha256 `3e17b40e790c3d82598f`, all four references (meta refresh, canonical, location.replace, fallback link) updated
together.

Verified from the published address, not from a local copy: https://csg20spam.github.io/games/bandra/ serves those
exact 462 bytes, follows through to https://csg20spam.github.io/games/bandra-next12ap200/, and that build's
index.html is served at 248,569 bytes, sha256 `2a88a6eba7b701563d6b`, identical to the repo copy. A car was then
driven on the live URL itself - a real ArrowUp press moved it from (-5.69, -17.43) to (7.50, -52.02) - and the console
read clean: zero errors, with the world exposing its full system list on boot.

ap191 is still on disk and still served at its own address; only the stub's pointer changed, so rolling back is the
same one-file edit in reverse.

### broker-survival, round 5 and the end card: two more changes (27 Dec 22:30)

`broker-survival.html` is now sha256 `04cf7ec774f134f91bfc`-family build, 57,288 bytes, commits `cbb8b5a352a2`
(the card reveal) and `f496fd61f312` (the picked-count cleanup), both through the web UI.

ROUND 5 AND THE END CARD, measured on the served page at 390x844: round 5 is "THE HANDOVER" - the cash-or-UPI
question - and it completes to the certificate: rank, red flags 6/6, deposit saved, brokerage paid, dignity left,
with "Copy my certificate" 529, "Make a share card" 593, "Play again" 659 and "Play another game" 727 all in view
against an 844 fold. No defect in the end card's own controls.

THE SHARE CARD WAS THE SIXTH INSTANCE of the same fault: tapping "Make a share card" put the card at top 766 /
bottom 1203 (78px of 437 visible) with "Save the image" at 1213-1274, scrollY 0 and the page grown to 1530. Fixed
with the same click-keyed snippet, class `bs-card-img`. Verified on the served bytes after: scrollY 660, card at
106-543, "Save the image" at 553-614, in view.

AND A DEFECT OF MY OWN MAKING: the clause fix from earlier today inserted a "2 of 2 picked" line before "Check my
two" and never removed it when the round ended, so it was still sitting at the bottom of the end card. Fixed by
removing the element when the "Check my two" button is gone; verified on the served page that the end card no longer
contains the string at all.

**All five appended fixes on this file live outside the source; a rebuild drops them and every one of these defects
returns silently.**

### gully-umpire gets a date-driven daily: today's ten (27 Dec 22:45)

`gully-umpire.html` is sha256 `4e7e39bd3d4439cf`, 62,929 bytes, commit `ecc2326714a3`, published through the web UI.

WHAT IT IS: the game's content is one shuffle of a 30-dispute bank, dealt ten at a time. An appended classic script at
the end of the body seeds that shuffle from YYYYMMDD in local time and overrides `Math.random` before the deferred
module builds the deck; the same script adds "Today's ten · 27 Dec 2026 · the same ten for everyone today" above the
whistle button on the start screen, and hides it once the whistle is pressed so it never pushes the dispute header.

EVIDENCE ON THE SERVED PAGE at 390x844: two loads on 27 Dec deal the same ten in the same order (D1 "The umpire's son
is batting..." through D10 "The ball hits a fielder's cap that he left on..."); a load with the clock forced to 28 Dec
deals a different deck (D1 becomes "The fielder dives...", D1-D8 all different, D9 and D10 coincide, which is what a
reshuffle of the same 30 gives). Console clean in every run. The date line sits at top 424 in an 844 viewport, above
the whistle.

UNMEASURED: a real day boundary. The 28 Dec run injects a Date override before the page's scripts; it proves the seed
follows the date, not that a page left open across midnight re-deals.

**The daily lives outside the source; a rebuild drops the appended script and the game goes back to a fresh random
deck on every load.**

### bandra 200: lighting-face1 and the plate write guards (27 Dec 23:20)

TWO CHANGES ON THE LIVE LINE, each published on its own through the web UI.

`bandra-next12ap200/lighting.mjs` served sha256 `cae3641a5f97cb99`, 20,118 B, commit `4fad53ee180c`. Only the paper
preset's three intensities moved: sun 4.2 -> 5.4, hemi 0.55 -> 0.20, ambient 0.85 -> 0.16, plus a header comment. The
raw API copy is byte-identical to the file that was published. GitHub rewrote the commit message to "Adjust lighting
intensities in lighting.mjs", so the commit log does not describe the change; the file header does.

`bandra-next12ap200/game/plate.js` served sha256 `ae645c955a6b2c4e`, 31,972 B, commit `760e3c7211e0`. The plate now
writes only when a value it draws has changed - a signature over the rendered values, an early return, and guarded
setText/setStyle on all 22 call sites. The 10 Hz throttle in the patch was removed entirely, so the clock and distance
still update on the frame they change. Verified on the served build: boot, 22 s drive at 4x CPU throttle, plate read
"JOB 1 BORA BORA 44 M BEHIND LEFT", console 0 errors.

Both live in the source files themselves, so unlike the appended fixes on the games they survive a rebuild.

### bandra 200: the spawn nudge snaps to the nearest clear lane point (27 Dec 23:53)

`bandra-next12ap200/index.html` served sha256 `189a7fc000bc68e8`, 250,741 B, commit `63dc3152a094`, with
`build.json` regenerated in the same session (served `5a52b2f5013536cc`, commit `5701c34b0253`, naming
`63dc3152a094`).

THE DEFECT: the player's car was teleported 35 m from its spawn on the first frame. `nudgeOffFootpath` fires when
`world.pavementAt(car)` is not null and moved the car to a literal `SPAWN_ON_ROAD = {x:7.5, z:-52}`. The spawn the
build actually uses (-5.69,-17.43, from `placeAutoNearPlayer` on `SPAWN_FIX`) is deliberately beside the player's
footpath position, so the guard tripped every boot and threw away a spawn chosen for a clear line to the first shop:
the plate read 43 M to Bora Bora instead of 13 M. The comment above the function claimed the nudge's overwrite was
gone; the function and its call site were both still there.

THE FIX: the nudge keeps its trigger and its safety-net role, the literal is deleted, and the target is computed from
`world.lanes` - bounded to 15 m, accepting only points `pavementAt` calls clear, sampled every 0.5 m along each lane.
No clear point inside 15 m means no snap and a console warning, never a teleport.

MEASURED ON THE SERVED BUILD at 390x844: car at -2.16,-16.67 after a 3.61 m snap; `pavementAt(car)` null; 0.00 m from
the lane centreline; heading 158 deg from the lane direction with the existing job-facing tie-break; plate
BORA BORA 17 M RIGHT; console clean. The 17 m against the old 13 m is the trade: 13 m came from a spawn that parked
the car on the footpath.

BOTH SAFETY PATHS TESTED: with the radius forced to 0.05 m the nudge logs "no clear lane point within 15 m - left
where the world put him" and does not move the car; with the car at the placeholder (300.4,-430.5, `pavementAt` null)
the nudge returns without acting and keeps polling, which is the original placeholder-at-origin net.
