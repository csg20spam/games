# Known-good builds

Every build of Spot Landing that has been live or handed over, kept whole so a bad build is one copy away from a good one. Each file is self-contained: rename it over the canonical name, or link to it directly.

| file | bytes | what it is |
|---|---|---|
| `spot-landing-2026-12-24-0113.html` | 70,512 | the build sent to Chirag at 01:13 — four parts, marker predicts the stop, flare row tells the truth, landing verdict on the result screen |
| `spot-landing-2026-12-24-0148.html` | 71,782 | 01:48 — adds the one shared landing record (`pa-record-v1`) |
| `spot-ladder-2026-12-24-0130.html` | 79,758 | the ladder as first published at 01:30 — five rungs, rung circles, streak/bests/badges on their own key |
| `spot-ladder-2026-12-24-0148.html` | 81,021 | 01:48 — the ladder reading and writing the shared record |

Live at the time of writing:

- `spot-landing.html` — 73,156 bytes — adds the wings-level sink so `soft` tests the flare, not the bank
- `spot-ladder.html` — 81,234 bytes — the same soft fix on the ladder

Rolling back: copy the wanted file over the canonical name and publish. Nothing else refers to these files, so they are safe to keep indefinitely.
