# Bandra: harness notes

How to boot this game headlessly on the build box, and the two rules that cost the most to learn.

## A FULL BOX DOES NOT LOOK LIKE A FULL BOX

On 2026-12-26 four consecutive headless runs attached to Chrome and then never reached
`__booted`, across two builds and three ports, and it read as a page that would not load. It was
the box: **36 MB free of 1,992 MB**, fifty leftover chrome processes and dozens of stale profile
directories in `/tmp`. Every one of those runs was a browser being starved while it loaded the
3 MB world.

Before blaming the page, read the box:

    free -m | head -2          # want > 1 GB available, not 36 MB
    ps -eo pid,stat,args | grep "[c]hrome" | awk '$2!="Z"' | wc -l

Zombies (state `Z`, RSS 0) hold no memory and can be left alone. The **live** processes are the
ones that eat it.

## KILL THE BROWSER AT THE END OF EVERY RUN

A node harness that spawns Chrome and exits leaves the browser running. Ten of those fill the box
and the eleventh run "fails to boot". Kill what you started, every time, in the same bash call:

    timeout 65 node /tmp/<script>.mjs <url>
    pkill -9 -f "user-data-dir=/tmp/<tag>-"

and clear old profiles when the box is short:

    rm -rf /tmp/*-1798* /tmp/*-1799* /tmp/*prof* /tmp/br-* /tmp/wg-*

With that done, the live alias boots first time: 7.8 s to drivable, console 0 errors, 0 warns.

## THE SHAPE OF A USABLE BOOT RUN

- Fresh `--user-data-dir` per run, `--headless=new --no-sandbox --disable-gpu
  --disable-dev-shm-usage --enable-unsafe-swiftshader`.
- `Emulation.setDeviceMetricsOverride` at 390x844 before navigating, so the phone layout is the
  one being measured.
- Wait for `window.__booted && window.__job`, then read the plate, the character state and the
  console, and take a frame. A run that does not produce all four is not a boot record.
- Record the numbers in the build's own `boot-check.json`; a record that does not name the
  build, the time and the plate line is not a record.

## WHAT THE HARNESS CANNOT DO

The sim runs at roughly 0.065 s of sim per wall second on this box, so a 43 m fare is minutes of
wall clock. Driving to a drop is not possible here; synthetic state pokes do not survive a frame
(`job.tick` recomputes distance from the car's real position). Teleporting the car with
`window.__foot.game.world.car` works for placing it, and that is the only reliable way to put the
car anywhere. Anything that needs a driven fare, a real wedge or a hand-over belongs to the
playthrough.
