# Known-good builds

Every build of Spot Landing that has been live or handed over, kept whole so a bad build is one copy away from a good one. Each file is self-contained: rename it over the canonical name, or link to it directly.

| file | bytes | what it is |
|---|---|---|
| `spot-landing-2026-12-24-0113.html` | 70,512 | the build sent to Chirag at 01:13 — four parts, marker predicts the stop, flare row tells the truth, landing verdict on the result screen |
| `spot-landing-2026-12-24-0148.html` | 71,782 | 01:48 — adds the one shared landing record (`pa-record-v1`) |
| `spot-ladder-2026-12-24-0130.html` | 79,758 | the ladder as first published at 01:30 — five rungs, rung circles, streak/bests/badges on their own key |
| `spot-ladder-2026-12-24-0148.html` | 81,021 | 01:48 — the ladder reading and writing the shared record |
| `spot-ladder-2026-12-24-0206.html` | 83,082 | the ladder as it stood at 02:06, kept whole; the file carries no build note of its own |
| `spot-ladder-2026-12-24-0214.html` | 83,480 | the 02:12 build — five rungs R1-R5, R4 crosswind 0.9, reachability check in `?autotest=1`. Its header still points at `versions/spot-ladder-2026-12-24-0212.html`, which was never uploaded; the file it describes is this one |
| `spot-ladder-2026-12-24-1128.html` | 83,525 | 11:28 — the canonical ladder, byte-identical to it, with the corrected header. This is the rollback copy for the ladder |
| `spot-landing-loss-2026-12-24-1850.html` | 79,077 | 18:50 — the daily of 24 Dec (73,156 bytes) plus the loss card: a five-word name and one action line for each way a landing fails, a zeroed row that describes what happened instead of what the challenge wanted, and the 12 m downwind limit shown on the wind chip. Versioned only: not linked from the hub, not the canonical daily |

Live at 24 Dec 2026, 18:55:

- `spot-landing.html` — 73,156 bytes — the daily, unchanged since 01:48
- `spot-ladder.html` — 83,525 bytes — five rungs with R4 crosswind 0.9

Rolling back: copy the wanted file over the canonical name and publish. Nothing else refers to these files, so they are safe to keep indefinitely.

## Known ambiguity for the next build

On a crash every parts row on the result screen is zeroed while still printing its real number, so a good touchdown reads as `1.8 m/s` beside `0/300`. The loss card now describes what happened in words, but the number beside a zero can still read as credit. Fixing it means deciding what a crash actually banks, which is a scoring decision, not a display one. Not changed on 24 Dec: the crash scores zero everywhere.
