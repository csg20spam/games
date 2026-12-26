# The two fare clocks, and which one a player actually gets

Written 26 Dec 2026 after the food lane reconciled its deal model against the browser. **There is
one clock on the glass.** The game computes a second one and never shows it. This file exists so
nobody assumes one law covers the game, and nobody re-derives the other.

## The two laws

| | law | constants | where | on the glass? |
|---|---|---|---|---|
| **patienceFor** | `CLOCK_FLAT_S + carry / CLOCK_PACE_MPS` | 6.5 s flat, 4.07 m/s | `game/job.js:146`, constants at `game/job.js:79` and `:97` | **YES** - this is the number the plate, the bill and the spill gate all use |
| **clockFor** | `max(CLOCK.floor, round(carry / CLOCK.pace + CLOCK.overhead))` | floor 60 s, pace 3.85 m/s, overhead 25 s | `game/phase2.js:155`, constants at `game/phase2.js:154` | **NO** - carried on every fare as `clock_s`, never displayed |

`patienceFor` has no floor and a 6.5 s overhead. `clockFor` has a 60 s floor and a 25 s overhead.
For the same carry they disagree by a lot, and the disagreement grows as the carry grows:

| carry | patienceFor (shown) | clockFor (`clock_s`, not shown) |
|---|---|---|
| 88.6 m | 28 s | 60 s |
| 149 m | 43 s | 64 s |
| 167.3 m | 48 s | 68 s |
| 192 m | 54 s | 75 s |

## What actually happens on a daily

`game/phase2.js:728` arms a daily fare by pinning **metres**, not seconds:
`job.setPatienceM(f.carry_m)`. The job then prices that fare with `patienceFor` from the road it
measured (`applyPatience`, `game/job.js:1053`). So a daily's fare gets the same law as free roam.

Measured on the served 154, one load, daily started:

- the day's five carries are 149, 149.2, 167.3, 167.3 and 88.6 m, and their `clock_s` values are
  64, 64, 68, 68 and 60;
- the fare armed at that moment is BDR-108 BORA BORA - the day's first fare - and the job's own
  state reads `patience: 43`, `basis: 'road'`;
- 43 s is `patienceFor(149 m)` and 64 s is `clockFor(149 m)`. Same fare, two numbers, and the one
  on the plate is 43.

`game/phase2.js:123-126` says this in its own words: `clock_s` "IS NOT DISPLAYED. The plate and the
bill both print the job's own limit, derived by job.applyPatience() from the real carry; clock_s
never reaches the glass."

## What is NOT settled

**`clockFor` has never been examined the way `patienceFor` has.** All of the clock work - the one
law, the 20 s cliff, the constant cushion - was done on `patienceFor`. `clockFor` is a second
pricing of the same fare that nothing displays, and nobody has checked whether its constants (60 /
3.85 / 25) are right, or whether it should exist at all. It is bookkeeping carried on every fare,
and `clocks: fares.map(f => f.clock_s)` (`game/phase2.js:336`) is the only reader found.

So: **do not assume one clock covers the game.** If a number is quoted for a fare, say which law
produced it and whether it is the displayed one. A `clock_s` is not a player-facing clock.

## Do not change either one from this file

This is a record of what the code does, not a mandate. Changing a law is a build, and the two must
be changed together or not at all - otherwise a number that is invisible today becomes visible
tomorrow at a different value.

## The one case where the two paths can still differ, in the second opinion's words

When the router cannot measure a leg, a **daily** fare falls back to `patienceFor(carry_m)` - the
plan's own metres - while **free roam** falls to the dish floor. That is the only case left where
the two paths could print different clocks for the same fare, and it is worth knowing before
anyone reports "the daily and free roam disagree": they disagree exactly when the road is
unmeasurable, and the daily's fallback is the more generous of the two.

## Two comment corrections, made in 155 and not in 154

Both are sentences, not numbers, and both were false on the bytes being served:

1. `game/phase2.js` said the crow-versus-driven gap "made every fare 3 s shorter than its own card -
   61 s against a card that says 64". A card never says 64: `clock_s` is displayed nowhere. The
   sentence described a build where the job was also on `clockFor`, and it contradicted
   `phase2.js:123-126` six hundred lines above it.
2. `game/job.js`'s `patienceFor` comment said "flat 8 s plus the road" three lines above a constant
   of 6.5. The 8 was never a value in the law.

They were not edited into 154, which is staged: a served module's bytes do not change under a
build that has been published. They go in with the next build number.

## The pickup transition, checked and closed (26 Dec 2026)

A queued item called "the carry-transition stale field" turned out to be four words with no
definition behind them anywhere in the record. It was inspected anyway, and the inspection is
worth keeping because it says which fields a plate reads across `toShop -> carrying` (`onCard`,
`game/job.js:1397-1413`) and why none of them goes stale:

- `st.dist` is not reset at the pickup, but the tick recomputes it against the current target
  every frame, so the worst case is the plate showing the shop's distance for the remainder of the
  frame the card fired in. One frame, and it could not be made to last longer.
- The clock is not stale there: during `toShop` `st.left` is rewritten to `patience` every frame,
  and once carrying begins `st.left = patience - fareT` with `fareT` accumulating
  (`game/job.js:1293-1294`). The carry clock starts at the pickup by construction.
- The held route and `roadDrive` are measured shop-to-drop at arm, which is the leg that is
  starting, not a stale one.

So the item closes as a lost item rather than a finding.
