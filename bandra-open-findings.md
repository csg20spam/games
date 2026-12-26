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
5. **A check that cannot fail is not a check.** Twice on 26 Dec a green measurement came from an
   instrument that filtered out the failure mode: a sampler that dropped samples with no arrow, and
   a word reader that did not know the word `RIGHT`.
