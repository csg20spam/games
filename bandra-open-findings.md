# Bandra: open findings

A queue, not a backlog of wishes. Each entry is a defect or a gap that has been **measured or
read in the code**, with where it lives and what would settle it. Nothing here is fixed by a
guess; an entry leaves when a build proves it gone.

Written 2026-12-26, after 161 became the build. The three faults that closed that day are not
here: the plate's word and arrow now come from one reading of one bearing, the compass reserve
is on the row that carries the long names, and the daily's clock survives a reload
(3.10/3.0 → 3.60/3.6 → 6.85/6.8 → 7.30/7.3 across two reloads, driven).

---

## 1. A record whose idx is past the end of its plan charges the wrong fare

`game/phase2.js`, `adoptDaily` → `armDailyFare`. If `rec.idx` is beyond `plan.fares`, `armDailyFare`
returns false without arming anything, so `state.jobArmed` stays null — and `applyResumeElapsed`
then hands the saved seconds to whatever fare the job happens to be holding. Reachable only from a
truncated or corrupt record, but the failure is silent and it lands on a fare the player is not on.

**Settles it:** check `state.jobArmed` before applying a restore, and refuse (clearing the pending
seconds with a console line) when the arm did not happen.

## 2. Ids are built before they are literals

The door ids are assembled at runtime in more than one place rather than being written as literals
at the point of use, which is how a mismatched id reads as a wrong door instead of an error. Not
measured to a line yet; it is a shape, and it should be settled by naming every place an id is
constructed.

## 3. The plate comment credits the wrong row

`game/plate.js`, the comment above `lineEl`: it says the title row carries the reserve "for the long
venue names". It does not — the head row draws `JOB 1`, four characters, and cannot reach the ring;
the long names are `lineEl`'s own text. The code is right (34 px on `lineEl`, confirmed 0 of 29
candidates reaching the ring on 161); the comment is wrong.

## 4. The door board has never landed

`doorboards-armed.mjs` (11,362 bytes, sha256 84f97d46f79030cd) is inert through the path it
advertises. `window.__job` is the job object (`index.html:2630`) and `target` is a **method**
(`game/job.js:1534`) returning `{x, z, label, kind}` — the shop's door in toShop/ordering, the
customer's table when carrying/handing. The module does `push(j.target)`, i.e. pushes the function,
which has no `id`, `x`, `stand` or `fascia`, so every candidate falls through and it never arms.
Its other candidates (`j.state.target`, `j.state.door`, `j.state.shop`, `j.shop`) are not set.

**Fix:** call `j.target()` and match its `x`/`z` against the door stands (the pickup branch returns
the shop's own stand). Also needed: something must call `update()` after the job state changes — a
world system after the job, or a call from wherever a fare ends — and `boards.mjs` must export its
`DOORS` table or the caller must pass it in.

**Acceptance:** one real driven fare, not a set `__job.target`. The board grows when the job is
given and is back to standard when the fare ends, delivered or lost, with a frame at each end and
the metres in between.

## 5. The shop band's mirrored names (the UV bake), measured and reverted

36 of 103 legible shop-band panels read mirrored across 36 street poses at driving height — 35.0%,
in 23 of 33 usable poses (BAKERY as YREKAB, SALOON as NOOLAS, the Devanagari names mirrored too).
The per-wall analysis on 156: 25,430 planar walls, road on one side for 14,746, both sides 9,187,
neither 1,497, and u direction consistent within a wall to 99.94% (32 dissenting faces of 49,996),
so one decision per wall is safe.

An implementation was attempted in 157 and **reverted**: the shipped pass flipped 44,409 of 49,996
triangles where the same algorithm run offline said 10,406 of 25,430 walls, and the sign flip inside
the shipped block was never found. `bandra-next12ap157/world-r1.mjs` was restored byte-identical to
156. Both halves of the work are in this repository, beside this document, so they outlive any
machine: **`bandra-bake-shopband-block.js`** is the per-wall pass exactly as it was written (the
block that flipped 89% where the analysis said 41%), and **`bandra-bake-wallplan.mjs`** is the
measurement harness — run it as `node bandra-bake-wallplan.mjs <build-url>` and it prints walls,
road-side counts, the per-wall decision split, dissent faces and its own run time. The unexplained
sign flip is between those two files, and reproducing the harness's 10,406-of-25,430 against the
block's 44,409-of-49,996 is the first step of settling it.

**Settles it:** find the sign flip, then re-take the 36 census poses and count the 103 panels — 103
of 103 upright is the target, anything less is a stated number with the failures listed.

## 5b. Decorative boards read backwards on one side of the street

Seen on the facades lane's frames after 161: YREKAB immediately beside a correct BAKERY on the 16th
Road left frontage, RAKAB on the right, NOOLAS at 150 m, and the same mirrored SALOON on Linking
Road at 50 m — three verified in the 16th Road frames alone.

**This is the same fault the panel census measured on 156**, and the census is the ready-made test:
`bandra-panel-census.csv` beside this file holds 36 street poses at driving height with their
coordinates, the legible and reversed panel counts read from each frame, and the frame and crop
names. Totals: **103 legible shop-band panels, 36 reversed, 35.0%**, in 23 of 33 usable poses
(015, 018 and 019 had nothing legible). So the rate is nearer a third than a half, and it is not a
scattering either — it clusters on walls, which is why a per-wall decision was measured to be safe
(the per-wall analysis found u consistent within a wall to 99.94%, 32 dissenting faces of 49,996).

**What settles it:** count the legible boards per street on both sides before and after, as the
facades lane is doing. If a street comes out at about half, a per-face sign flip is the fix; if it
is a third or a scattering, it is per-cell and the answer is different. The 36 frames themselves
live in the agent's downloads folder (`rate-BDR-001..036.png`, crops `crop-rate-BDR-001..036.png`)
and are re-takeable with the harness in this repo.

Two smaller items from the same report, for the same build: the venue boards' colour is assigned by
array index — `GROUNDS[(i * 5 + 2) % 7]` — so reordering `DOORS` silently repaints every street and
the rule deserves a warning in the file beside it; and a pale untextured panel stands at the 16th
Road frontage at 100 m, either a missing texture or a hoarding with nothing on it.

## 5e. 164: a spent clock comes back lost (163 superseded)

`bandra-next12ap164`, commit bfc6ee3, built on 161 with the world change kept out. 163 (306ab90)
carried the fix alone and is superseded: 164 adds the adopt line.

The adopt line prints on every adopt, before the comparison:
`[daily] adopt idx <n> resumeElapsed <v> patience <P> phase <phase> fareT <t>`.
On the served build it reads, on a plain reload after a short carry:
`adopt idx 0 resumeElapsed 0.7 patience 0 phase no-job fareT -` (the mount-time adopt, which has no
job) and then `adopt idx 0 resumeElapsed 0.7 patience 43 phase toShop fareT 0.7` (the second adopt,
after the arm, so patience is the resumed fare's own). A quiet console can no longer hide a branch
that never ran. Measured on 161:
a reload with a fare's clock already spent re-armed it at fareT 48 against a patience of 48, so the
first carrying tick recomputed left to zero and the fare died on a clock the player never had.

The fix marks that fare lost at adopt instead — phase `lost`, `lostKind` `late`, `lostAt` at the
spent seconds, `left` 0 — so index's own lost path (which watches `phase === 'lost'`) raises the
existing TIME UP card and the day advances from it. One loss path, not two.

**Acceptance:** reload mid-fare with the clock spent, confirm the fare comes back counted lost with
its card and the day advances; then five fares driven with at least two losses among them.

## 5f. Provenance, when a build is questioned

162's world change was briefly called a phantom because a diff walked `game/` and missed
`world-r1.mjs`, which sits at the site root. The answer, in one message, was the file and the two
shas: 161's served `world-r1.mjs` is 130,927 bytes at `4cca532f`, 162's is 138,218 at `81ed96fd`,
and the local copies hash identically to the served ones.

**The rule from here:** any report of a change names the file it lands in and its sha on the served
build in the same breath. It costs one line and it settles a challenge without a browser session.

## 5g. 165: the finish screen, and what the record actually keeps

`bandra-next12ap165`, commit b3c5f30, built on 164. Four changes: counts rounded where they are
made (a tenth on onTime/rupees/best, whole metres on a spill); the lost penalty moved inside `parts`
so the record sums to its own score, with the clamp written as a part when it bites; `faresTotal`,
`faresDelivered` and `faresLost` written beside `results` so one word stops meaning two quantities;
and every row naming its shop with the dish beside it. Rendered on served 165 with a finished-day
ledger: "Bora Bora - filter coffee +9 ... GOH JIA TING - chilli crab | time up | Pomodoro -
handmade pasta | spilled at 3 m", ON TIME 43.5 s to spare.

**Storage, as it actually is (read from the code, not inferred):**
- `bandra.daily.v3` is ONE key and `startDaily` overwrites it. When a new day starts, the finished
  day's score, parts, `results` and five fare rows are gone.
- What survives is the album's BEST SHIFT (`shift.js:171` → `state.bestShift` in the collection
  save; shown at `collect/atlasview.js:281`). One number, no breakdown.
- "EARNED ALL TIME" is `state.score` in its own key, `bandra.score.v2` (`phase2.js:566`), added on
  every hand-over (`:1043`) and read back at boot (`:574`). Survives a new day and a reload; does
  not survive a cleared cache, another profile or another device.
- There is no day list, graph or best-of: the album is the only place a past day shows up.

A finished day deals nothing on the next load: `adoptDaily` returns null on `finishedAt`
(`phase2.js:769`), the live fare is the next shift's boot fare, `startDaily` refuses a finished day
("today is already played", `:891`) and `shift.js` only calls `finishDaily` while a daily is live.
So a finished day cannot be re-finished or overwritten by a worse score; it is replaced only by the
next day's start.

**Open design question, not a bug:** the card shows a full breakdown that is discarded. One line per
finished day appended to the collection save would keep it, and would be a build of its own.

## 6. The dressing gap

The facades lane's own item: the frontage dressing does not cover the whole band. Not this lane's
file; recorded so it is not lost.

---

## How to publish here (learned the hard way on 26 Dec)

1. **Parse every module as a module.** Copy each `.js` to `.mjs` and `node --check` it. A bare
   `node --check foo.js` parses CommonJS and cannot see a module-level error — that shipped a build
   whose `job.js` had statements inside an object literal, and it booted with no job layer.
2. **Verify every file against `build.json`'s manifest digests before committing.** A version bump
   keeps the byte count and changes the hash; a size check passes it.
3. **Push in five bounded steps**, because `git commit` can hang on a stalled index:
   `GIT_INDEX_FILE=/tmp/idx git read-tree HEAD` → `git add <folder>` → `git write-tree` →
   `git commit-tree $T -p HEAD -F msg.txt` → `git update-ref refs/heads/main $C HEAD` → `git push`.
   Write commit messages to a file; parentheses and commas in `-m` break the shell.
4. **Pages lag has two shapes**: the folder can 404 while files inside it serve, and a folder can
   serve while a file inside is still the previous build. Always check a served marker in the bytes
   you care about, never a 200 on the folder.
5. **This machine loses its toolchains intermittently.** node stopped starting at 13:20 with
   0.05 s of user time, and Chrome stopped launching at 15:00; both had worked an hour earlier.
   Nothing may depend on re-running a capture here — the pose list, the census CSV and the harness
   live in this repository for that reason.
6. **A check that cannot fail is not a check.** Twice on 26 Dec a green measurement came from an
   instrument that filtered out the failure mode: a sampler that dropped samples with no arrow, and
   a word reader that did not know the word `RIGHT`.

---

# Findings entry: the promotion of 179, and two additions to "How to publish here"

Written 26 Dec 2026, 17:08 IST, by the outside-verification lane. Ready to append to
`bandra-open-findings.md`; nothing in the repo was touched by me.

## 179: the promotion, with the numbers that made it a promotion and not a hope

**The target was chosen on evidence, not on the newest number.** The rule applied: the newest folder that carries its
own `boot-check.json`. At 17:04, `179` was the newest such folder (`index.html` 200, `boot-check.json` 200); `180`
served `index.html` but had no boot record; `181` and `182` were 404. A promoted build that nobody has driven is
exactly what the day's three faults shipped through, so an undriven folder is not a candidate however new it is.

**Verified before acting**, with the committed `verify-build-json.mjs`:

```
== bandra-next12ap179
   build.json says: bandra-next12ap179  (folder is bandra-next12ap179)
   58 of 58 digests match, 58 files on disk
PASS: 58 of 58 digests match, every file on disk is listed
```

**The stub was byte-identical in three places** - the file handed over, the file in commit `b412dad`, and the file the
edge serves: 462 bytes, sha256 `576470d9cda6ea67df6d24f485f27331d0c3929e81bf6510de918013eab6db09`. The commit was
one file, 4 insertions and 4 deletions, and nothing else.

**The deploy lag was read as lag, not as failure.** At 17:05:23, three minutes after the push, `/games/bandra/` still
named 151 - with `age: 0` and `max-age: 600`, which is the tell: the edge had just asked the origin and the origin was
still serving the previous build, so the Pages build had not finished. That reading is *not-yet-propagated* and it is
not a reason to roll back. By 17:07 the same check read `bandra-next12ap179`, 462 B, sha256 `576470d9`, `age: 18`, with
`65` `v=179` queries in the build's own index - **took**. Four minutes from push to live.

**The redirect was proved before the push, away from live**: the stub served at a staging path so its `../` references
resolved as they would on the site, with the build folder proxied to the origin. One hop, 200 then 200, ready in 923 ms,
0 exceptions, and the console's own `[build] index 210e303b0cdf (231878 B)` matching 179's manifest digest for
`index.html` - the thing that booted was the thing that was digested.

## Two additions to "How to publish here"

7. **Verify the manifest, not just the files.** `node verify-build-json.mjs <folder>` hashes every file on disk against
   the folder's own `build.json` and also fails on a file the manifest does not list. Run it after `make-build-json`
   and again immediately before the push. Why it exists: `bandra-next12ap158` shipped a manifest recording
   `bandra-next12ap157`'s `index.html` - both files 231,558 bytes, differing only in 65 `?v=` queries - so every size
   check passed and one line of JSON was wrong for two hours. A size check cannot see this; a digest check cannot miss
   it.
8. **Nothing outside the target folder may be staged.** `33ffe4de` removed 299 files - folders 159 to 166 - inside a
   commit whose message was about a feature. The range is exactly what `bandra-next12ap1{59..66}` expands to in a shell,
   and no script in the repo stages or deletes anything (`publish.sh` uses explicit paths and never `-A`), so it was a
   hand-run command. A `git diff --name-status --cached HEAD` gate that refuses any `D`, and any `M` outside the target
   folder, would have stopped it at the commit step.

## Lane note: the outside lane has no push credential

The verification lane (mine) runs read-only against the repo. `git ls-remote` works because the repo is public; there is
no credential file, no SSH key and no token in the environment, so `git push` cannot be run from here. Anything that must
reach the repo goes to the studio through main as a file path. This is written down so the next lane does not spend a
turn discovering it, and so a promotion is never planned around an action this lane cannot take.

---

# Findings entry: a mechanism that must fire has to prove it fires

Written 26 Dec 2026, 18:22 IST, by the games studio.

## The rule

Any mechanism that must fire - a timer, a deadline, a retry, a watcher, a boot tick - has to carry a
counter or a log line, and the counter has to be read on the SERVED build. "It is wired" is not
evidence; "it fired N times" is.

## Three faults of this shape in one day, all caught the same way

1. **The boot card froze at 18 of 48.** 183's boot tick updated the card, then hit `if (LOAD.done)`
   and returned before the message update. The flag said the work was done; the thing the player
   was waiting for had not started. Measured by sampling the card's text every 250 ms: the sentence
   stopped changing the moment the 3 MB world file landed.
2. **The slip watcher never ticked.** 186 armed a deadline and checked it from a second
   `requestAnimationFrame` loop. On the served build, armed with a 120 ms deadline, it had fired
   0 times after 500 ms. A second animation loop in a page that already has one is not free.
3. **The check was behind an early return.** 187 moved the same check into `frame()` - after the
   `glDead` and `__paused` returns, which is exactly where a paused or throttled loop leaves. Fired
   0 again. 188 calls the check from `frame()` AND from a 500 ms interval, counts every call in
   `window.__slipBeats`, and the served build reports 14 beats, 1 fire, deadline cleared.

## What to do instead

- Put the check where it runs unconditionally, and prove it with a counter read from the served
  page.
- Do not add a second render loop to carry a check; call it from the loop the game already runs.
- When a flag gates work ("done", "paused", "dead"), check whether the work the player is waiting
  for is on the other side of that flag. Three of today's faults were.

## A log line that names a value nobody is using any more

`[job] armed: Hakkasan, dim sum, 168 m out, chain next BDR-004` sits at index.html:2873, at the
end of the boot block. It is a `console.log` only: nothing there arms, retargets or re-customers
the job. By the time it runs, the day's `adoptDaily()` at 2726 has already re-armed the live job
to the day's own fare, so the line prints the boot picker's `JOB_SHOP` - a shop the job no longer
holds. Two shops appear in one resume log and only one of them is real.

That cost a lane half an hour of chasing a "two writers on the fare" fault that did not exist. The
rule: a log line must print the value that is live at the moment it prints, or say which snapshot
it is reporting. `job.target()` is the live one; `JOB_SHOP` is the boot pick.

Same class as the `.note` two-writer fault and the boot card's `children[1]` headline: the value
was right where it was written and wrong where it was read.

## The payoff gate, on the record (189)

The bill is called from one branch and nowhere else, so a fare that pays without a receipt means
that branch was never entered or its condition was false. 189 wraps `job.handOver` and prints its
verdict with the five terms - phase, noDrop, canServe(), stopReady(), carriedDist against
CARRY_FLOOR_M - and prints, once a second at the drop, what the job holds, what the day holds and
what the plate says. Diagnostic only; no behaviour change.

Two facts learned while trying to make it print: `state.dist` in `toShop` is the distance to the
shop, not the drop, so the line cannot appear before a fare is being carried; and a headless
software-rendered drive moves at about 0.4 m/s, so a 43 m fare is minutes of wall clock and not a
usable harness for reaching the drop. The line is unproven until a car is at the drop and it
appears.

## The one wedge the vehicle code allows, and the unstick 193 owes it

collide() resolves penetration every frame by pushing out, and slide() zeroes only the component
into the wall while keeping the tangential one, so a car leaning on a building is held, not
trapped - steering releases it. A car parked on a stand with a building behind it looks frozen and
is not. That was the "locked car" on 191: the teleport, not the game, and the carry floor is
innocent.

The code does permit one permanent wedge: two boxes with opposing normals whose gap is narrower
than twice the collision radius (2.1 m). collide() applies both in the same frame, the last push
wins, the next frame the other pushes back, slide() keeps zeroing the speed, and nothing in the
vehicle path has a timeout or an unstick. resetCar exists but nothing calls it during play, and
whether the map contains a corner that tight is unknown.

193 gets a dumb unstick rather than a clever one: if the throttle is held and the car's
displacement over two seconds is under 0.05 m, place it 1.5 m back along its heading with speed 0.
No wall probing, no geometry queries, no state machine. A player who is genuinely stuck gets out;
a player who is not never notices.

## The camera sweep knows about buildings and nothing else

152 connected a boom test to the chase camera: one 14-step `raycast2D` from the car to the camera,
pulled in to the clear distance, floored at 2 m. The cold replay on 191 found the camera inside
geometry twice in twenty-three minutes - pushed through a shopfront while braking at the card, and
half inside a bench during a wedge. Both are the same hole.

`raycast2D` asks `solid(x, z, r)`, and `solid` walks one array: `boxes`, the world payload's
**building** collision AABBs (world-r1.mjs:827-836, "building collision boxes"). Street furniture
is placed in people.mjs as instanced meshes and registers no collision boxes at all; the shopfront
dressing is meshes too. So a bench cannot be in the camera's set because it is in nobody's set -
the sweep is not misconfigured, its world is smaller than the world on screen.

195's camera fix is therefore a second array, not a new test: the same 14-step sweep, the same
predicate, applied to the street furniture's own placement boxes (people.mjs knows where every
scooter, bin, handcart and bench stands, and their size), plus the shopfront dressing's world
boxes. One more array read per step, no raycasts, no per-frame geometry queries.

## What a first-time player said, and the condition

Asked whether they would play again: yes - specifically to see a fare pay out and land on the
shift card. With one condition: if the next session opens with a wedge in the first three
minutes, they stop. Their session had three wedges in twenty-three minutes and one of them cost
them the fare. That is the whole experience they took away, and it is why the unstick outranks
scoring, dedupe and polish.

## The building boxes stand in front of the walls: the overhang table

Measured on 191, in-page: for each of the 28 boards, march outward from the drawn fascia along its
own street normal in 5 cm steps asking `world.solid(x, z, 1.05)` until it answers false. `solid` is
a circle-vs-AABB test, so the box edge sits at (clear distance - 1.05). The fascia is the board
quad, 5-6 cm off the facade, so it is the drawn frontage to within a centimetre. **At every door
measured, the drawn frontage is itself inside the box.**

| shop | street | box edge in front of the drawn frontage |
|---|---|---|
| Eat Around the Corner | 24th Road | 2.15 m |
| Doner Shack | Waterfield Road | 2.00 m |
| Tavaa Restaurant | 24th Road | 1.75 m |
| ELCO | Hill Road | 1.65 m |
| Maaji's Foods | Vaidya Marg | 1.45 m |
| Kuuraku | Swami Vivekanand Rd | 1.45 m |
| Bora Bora | RK Patkar Marg | 1.35 m |
| Bombay Coffee House | Waterfield Road | 1.30 m |
| Seasee | Swami Vivekanand Rd | 1.25 m |
| Hakkasan | Waterfield Road | 1.15 m |
| Copper Chimney | Linking Road | 1.10 m |
| GOH JIA TING | RK Patkar Marg | 1.10 m |
| Dessertaria | Linking Road | 1.05 m |
| Sixteen 33 | 16th Road | 0.85 m |
| Tamari | 16th Road | 0.60 m |
| Bombay Brioche | 16th Road | 0.55 m |
| Chocolateria San Churro | 16th Road | 0.50 m |
| Kunafa World | 16th Road | 0.50 m |
| Pomodoro | 16th Road | 0.45 m |
| Vietnom Mumbai | 23rd Road | 0.45 m |
| The Bar Stock Exchange | 33rd Road | 0.15 m |
| Persian Darbar, Masa Bakery, Merwans Cake Shop | | solid past 4 m |

**Until the boxes are right, the pavement on 24th Road is a two metre invisible wall.** A car
standing at that kerb among the bollards is inside a rectangle `collide()` pushes it out of, with
nothing drawn there: `slide()` zeroes the speed and the car stops dead against a wall that does not
exist. That is the wedge. The unstick in 194 frees a car from it; it does not fix it, and nobody
should later read 194 as having fixed it.

The error runs both ways per building - Bar Stock Exchange is 0.15 m fat, Eat Around the Corner is
2.15 m - so no global inset can correct it: an inset big enough for 24th Road would bury the 33rd
Road building's frontage inside its own wall.

## Where bldbox comes from, and whether it can be regenerated

- The consumer reads `W.bldbox`: base64 in the world payload, int16 at 0.1 m, **2,966 boxes for
  2,966 buildings** (`stats.buildings`), one axis-aligned rectangle per building. `solid()` and
  `collide()` walk that array and nothing can add to it after init.
- The payload is an exporter artifact. **The exporter is not in this repository** - no script here
  writes `bldbox`, and the file name carries a content hash (`bandra-world-2km.087b2993b724.gz`),
  so it was produced elsewhere and copied in.
- It can still be re-derived, because the payload carries the geometry the boxes are supposed to
  match: `walls` (four groups of wall geometry), `roofs`, `pave`, `paveMask`, `roads`. A one-off
  offline script can read the payload, and for each of the 2,966 boxes intersect the wall geometry
  inside it to find the drawn facade planes and shrink the rectangle to them. Seconds of work per
  run, no exporter needed, and the result is a new bldbox to repack and re-hash.
- What that changes downstream: crowd and prop placement reads the same `solid()`, so a tighter
  box moves figures and props outward as well as freeing the pavement. That is why the boxes are a
  job of their own, not a line in a gameplay build.

## The check said the door was clear and the car could not get near it

Fourth time in a day: the measurement and the car disagreed, and the car was right. A march from a
door's fascia outward asking `solid()` until it answers false reports the distance to the first
box edge. Correct the containing box and the march reports 0.00 m - the door is "clear" - while a
SECOND box standing 0.9 m out from the wall still stops the car. Eat Around the Corner on 24th
Road is that door.

The rule that follows: a frontage is clear only when a car can stand in front of it. Probe the car
- `world.solid(x, z, 1.05)` at the radius the vehicle actually uses - and not the point. The
correction in 195 now cuts back every box within 6 m of the fascia that stands in front of the
wall, not just the one containing the door.

## The unstick is scrapped, with the numbers that killed it

194's unstick was driven on real wedges by the playthrough: twelve fires, and it freed the car
**not once**. It placed the car 1.5 m back, the throttle was still held, the car drove straight back
into the same wall, and it fired again - oscillating between two points 1.5 m apart at 0 km/h. Eight
of the twelve fires happened when the car was not stuck at all: with the reset dialog open the
dialog owns the input and the car cannot move, and the unstick walked it nine metres backwards while
the player could not touch it.

193 is superseded and 194 does not exist. The wedge it was written for is the invisible wall in the
entry above, and 195 puts the box on the wall, which is the fix. If a real wedge survives 195, the
three conditions the playtester named are the bar: no placement while a dialog or card is open,
an actual geometry block rather than mere stillness, and never place with the throttle latched.

## Moving 22 frontages moved nothing on the pavement

Measured on 194 and again on 195, same harness: instanced props and figures within 3 m of each of
the 24 door fascias. Identical on both builds, door for door - Bora Bora 14 with the nearest at
0.23 m, GOH JIA TING 15 at 0.90 m, Eat Around the Corner 1 at 2.31 m, and zero at the other 21.
So the placement consequence I flagged when this started does not exist: props and figures are
baked into the payload as instance transforms, not placed against `solid()` at load, and cutting
the boxes back does not move them. A figure standing 0.23 m from Bora Bora's wall was standing
inside a collision box before this build and is simply standing on the pavement after it.

## The opposite error: a drawn wall with no box under it

The mirror of the overhang. A playthrough on 195 left the car beside a drawn shopfront at
(4.0, -92.6), creeping at 0.05 to 0.3 m/s with the throttle held - 0.28 m in six seconds - and
`world.solid(x, z, 1.05)` reports clear at the car's position AND clear in all four directions at
1 m. There is no collision box there at all, beside a wall that is drawn. Whether the crawl is a
pavement penalty or something else is unmeasured; the missing box is the fault worth chasing.

Tomorrow's sweep, the same shape as the one that found the overhangs: for every armed door and the
streets between them, find drawn wall geometry with no box within 1.5 m. Two tables, opposite
errors, one map.

## 195's comment says 10 cm and its code says on the wall

The comment above the frontage correction says each edge is moved to 10 cm outside the drawn wall;
the code puts it on the fascia. The independent measurement agrees with the code (0.00 to 0.03 m of
wall remaining on all 22 doors), so the code is right and the comment is wrong. Fix the comment the
next time that file is opened - not in a build of its own.


## 199: two comment fixes, no behaviour (from main, 27 Dec 04:33)

198 is the freeze: the build Chirag is offered in the morning. No more builds of the game until he answers.

1. bandra-carve.mjs's generated header still credits tools-gen-carve.mjs and collect/doors-linking.js as its
   source. It is generated from bandra-faces.mjs, which is the union of the 24 VENUES and the 23 declared
   doors, and doors-linking's own header now says it is hand-kept and NOT the carve's input. The two
   headers contradict each other. One line, in tools-gen-carve.mjs so the generated file carries it.

2. collect/doors-linking.js's corrected header opens "the SIXTEEN armed doors". The game's armed count is
   22 and has been across 195 to 198; the sixteen is a different set (shopfront-bearing and dealable). A
   reader who sees "armed" takes it for the game's number, which is the exact mistake that header exists to
   apologise for. Say shopfront-bearing, or name which sixteen. It also lists five readers; index.html is a
   sixth, at line 710 plus its import-map entry and its modulepreload.

## shop-uv-face2, measured on 198 (27 Dec 04:33), for whenever 199 happens

Mounted on a scratch copy of 198: faces 85,910, quads 45,925, roadMeshes 86, gridCells 2,223,644,
roadMissing 0, revBefore 37,257, written 227,522, revAfter 61, fwdAfter 45,864 of 45,925.
Cost by the module's own timers: gridMs 321, scanMs 7,491 - 96 per cent is the per-face scan, so a
build-time precompute must target the scan, not the road grid. It does not report atlasW/atlasH/cols/rows/
cellWidthPx/cellHeightPx, so index.html's gate rejects it with "atlas/cols mismatch ,,,,," and the pass
switches itself off. The residual is a third number (61) against the lane's 288 and the module's own 1.


## Payoff on 198: open, narrowed (27 Dec 04:58)

A cold playthrough drove a fare end to end on 198: hand-over fired, plate went DONE, no receipt drew and the
shift ledger stayed empty through three reads over about 30 s. 191 was proved on exactly this.

What is established, by measurement and by diff:
- Only four files differ between 191 and 198: index.html, collect/doors-linking.js, world-r1.mjs,
  boot-check.json. game/job.js, game/bill.js and game/phase2.js are BYTE-IDENTICAL, so settle(), bill(),
  the hand-over and the phase machine are the same code that drew receipts on 191.
- On the served 198 at boot: window.__doors.length = 22, window.__ledger() length 0 paid 0, bill() null.
  So the write gate `paidSlots < (window.__doors || []).length` is 0 < 22 and open. The gate is not the cause.
- The only functional ledger change since 191 is the 192 fareIdentity dedupe, which removes a matching lost
  row and pushes the paid one. One row either way; it cannot empty the array.

What is left, and the one read that settles it: at the moment the plate reads DONE, call window.__job.bill().
Null means settle() is returning null (the build already warns "[ledger] no bill for this hand-over; nothing
recorded"). Non-null with an empty ledger means the write path; non-null with a row means the drawing.

Not reproducible from this lane: __step costs about a second a tick in headless with the crowd and traffic
running, so a teleport-and-dwell fare does not finish inside a run. The playthrough lane can drive it.


## shop-uv-face2: attempted, measured on the page, worse than not doing it (27 Dec 05:20)

PULLED from 200. Six poses, readable shop names in frame: 198 has 8 reversed of 33; 199, with the pass
mounted, has 21 of 33 - the number the pass exists to move went the wrong way by 2.5x - plus three names
no longer readable at all and one board sheared diagonally.
The frame that settles it, the dessert cluster at BDR-258: on 198 three clean plates read KUNAFA World,
CHOCOLATERIA San Churro and BOMBAY BRIOCHE; on 199 those three collapse to slivers with fragments of
Devanagari and one blue plate with nothing readable. That is the name band's UV scaled into a fraction of
its face, not a mirroring error.
The BAKERY question has two answers: the small background BAKERY fascias read forward on 199 where they
were mirrored on 198, and the big red BAKERY at Merwans, forward on 198, reads mirrored on 199. Masa
Bakery Bandra the same. The pass moves which signs are right rather than making them right.
Two separate faults in one module: the road-side decision is still wrong on most faces, and the reflection
now also corrupts the UV scale on some. Treat them as two problems when someone comes back to it.
Kept from the lane's work: the bucketed road-vertex lookup took the scan from 7,491 ms to 974 ms and the
mount is invisible in boot, so the cost problem is solved even though the geometry is not.

## The accounting fix that is 200 (27 Dec 05:20)

192's reload dedupe called fareIdentity from the frame loop, which cannot see a const declared in the
ledger's own block - the same scope trap the file already documents two lines above for the ledger
itself. The call threw "fareIdentity is not defined" between the accepted hand-over and the write, so
from 192 onward a delivered fare drew its receipt and recorded nothing: no row, no score, no handover
count. Fixed by handing it out on window the way the ledger already is, and calling it through window at
both call sites. Proved on 200: a hand-over drove phase carrying -> done and the ledger went 0 -> 1,
where on 198 the same path left it empty.

## Two things the driven fare left unexplained (27 Dec 06:07)

Neither is explained, and neither is blocking - both hand-overs tonight fired anyway - but both are on the
page of a build that is being offered, so they are written down rather than carried in someone's head.

**spillAt is not the quantity the harness measured.** The driven fare on 200 (Bombay Coffee House, filter
coffee) wrote `{kind:"spilled", lost:true, paid:0, spillAt:81}` while the harness's own closest approach to
the drop was carryMin 63.1 m, starting from 131.1 m. So spillAt 81 and 63.1 cannot both be distance to the
drop: either spillAt counts something else - distance carried, frames, an index into a path - or one of the
two is stale at the moment it is written. Nobody has read the spill code to say which. Anyone comparing a
ledger row against a driven run needs that answer first.

**A drop line that reads zero while the car is inside the ring.** The console printed, once, with
phase=carrying:

  [pay] at the drop: phase=carrying noDrop=false cardMayServe=true stopReady=true holding=false carried=0/20 dist=7 ring=7

The car was 7 m from the drop, inside the 7 m ring, stopReady true - and `carried` read 0 of 20, after the
car had already driven 68 m of the carry. If carried is distance carried, the counter is not incrementing
and that is a real bug. If it is something else, the field is misnamed in a line whose whole job is to say
why the drop did not fire. A diagnostic that reports zero while its condition looks satisfied costs the next
person an hour.

## Held for the next build, not worth one of its own (27 Dec 09:39)

Three one-line corrections ride along with whatever the next build is for. None of them is worth a folder
on its own, and two of them are already right in 200's own copies - so the work is to carry them forward
rather than to redo them.

1. **"sixteen armed doors" against 22 live.** 200's `collect/doors-linking.js` header already states 23
   declared doors, 22 playable, and that sixteen is the shopfront-bearing set and not the armed count.
   The stale sentence that remains is in the generator's own header, `tools-gen-carve.mjs` line 3, which
   still reads "Reads the build's own payload and collect/doors-linking.js". Fix it there.
2. **The reader list omitting index.html.** 200's `doors-linking.js` header now ends the reader list with
   "and index.html (line 710 plus its import-map entry and its modulepreload)". There is no copy of
   `doors-linking.js` outside a build folder, so the next build must carry 200's copy forward - copying
   198's regresses the header silently.
3. **bandra-carve.mjs naming doors-linking.js as its face source.** The header `tools-gen-carve.mjs`
   emits (its lines 70-72) is already correct: bandra-faces.mjs is the input, and "doors-linking is NOT
   this file's input". Only the generator's own top comment (line 3, above) is what still reads wrong.

Not held, done instead: `make-build-json.mjs` now stamps `boot-check.json`'s `commit` from the same
`git rev-parse HEAD` it uses for build.json, before it walks the folder so the manifest hashes the stamped
bytes. Until now the boot record said "pending at record time; set by make-build-json.mjs from git" and
that script never touched the file, so the claim was false and the record could not name its own build.
Tested on a throwaway folder: both files carried the same sha and the manifest's hash for boot-check.json
matched the stamped file.

## The unstick can place the car inside geometry - measured geometrically (27 Dec 10:35)

Found by sampling the placement as a function instead of driving into corners: the landing is
deterministic in (position, heading), so the question is enumerable.

THE NUMBERS, on the served 200 with the game's own `solid()`: a 12 m grid across the tile, -480 to 480 in
both axes, at 24 headings, is 91,680 (position, heading) pairs. Of those, 313 are genuine wedges by the
rule's own definition - the car fits where it stands (`solid` false at 1.05 m) and the box 1.1 m ahead is
solid. Of those 313, **152 place the landing - 1.5 m straight back along the heading - inside `solid()`**.
Just under half of the wedge cases on the grid.

Bounds on the claim: the grid samples positions rather than surveying every point, so the true fraction
differs; a grid wedge does not prove a player could drive into every one of those corners; and the heading
at a real fire is whatever the car was holding. Testing all 24 headings is the worst case for the rule,
which is how to find the failure, not an estimate of how often a player meets it.

THE RULE, as it runs: index.html in the frame body, the "DUMB UNSTICK" block after `world.tick(dt)`. If
throttle is above 0.05 and the state is DRIVING, it accumulates SIM seconds (clamped at 0.05 s a frame like
the world's own dt) and after 2 sim seconds, if the car has moved less than 0.05 m, it places the car 1.5 m
back along its heading at rest. It reads throttle from `window.__foot.input`, not from `world.input`, which
is a harness trap rather than a player defect: a real key press writes both (measured - one trusted
ArrowUp raises both to 1 and lowers both to 0), but any scripted driver that writes `world.input` alone
drives the car and never arms the rule.

THE EDIT, ready and unwritten - goes in only when he calls a build. In the build's own `index.html`, in
that block, at the placement:

    _c.x -= Math.sin(_c.heading) * 1.5;      // line 3120 in bandra-next12ap200
    _c.z += Math.cos(_c.heading) * 1.5;      // line 3121

replace the fixed 1.5 m step with a ladder: 1.5, then 1.0, then 0.5, then 0. For each step compute the
landing and test `world.solid(lx, lz, 1.05)` - the same test and the same radius the physics already uses,
one call per step. Take the first step whose landing is clear; if every step is solid, skip the move
entirely and leave the car where it is rather than move it somewhere worse. Still bump `window.__unstuck`
and log the step actually used, so the counter keeps meaning "the rule fired" and the log says how far it
could move.

WHY THE FIX HAS NOTHING TO TRADE OFF: with the throttle held, the current rule hops the car 1.5 m back and
the player drives straight back into the same corner, so a stuck player gets a repeated hop at the same
wall. A ladder that can end at 0 kills that loop as well as the placement into geometry, so it is strictly
better on both counts.
