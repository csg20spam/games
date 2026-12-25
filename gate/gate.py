#!/usr/bin/env python3
"""Standing gate: every control label on a page must render without a hole.

Two inputs, both produced by the driver for the state being gated:
  --png       the frame, saved at full resolution
  --controls  JSON from dump_controls.js: [{"text": "...", "rect": [x,y,w,h]}, ...]

Labels that are only partly in the frame are skipped and reported as skipped,
not passed - a label you cannot see whole is a label you cannot clear.

Exit 0 = every label that could be judged is clean.
Exit 1 = at least one label has a hole wider than --max-gap.
Exit 2 = nothing could be judged.
"""
import argparse
import json
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from label_ink_check import check  # noqa: E402

MIN_VISIBLE_H = 20   # a label clipped shorter than this cannot be judged


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--png", required=True)
    ap.add_argument("--controls", required=True)
    ap.add_argument("--max-gap", type=int, default=14)
    a = ap.parse_args()

    im = Image.open(a.png)
    W, H = im.size
    with open(a.controls) as f:
        controls = json.load(f)

    judged, skipped, failures = 0, [], []
    for c in controls:
        text = (c.get("text") or "").strip()
        if not text:
            continue
        x, y, w, h = c["rect"]
        x0, y0 = max(0, int(x)), max(0, int(y))
        x1, y1 = min(W, int(x + w)), min(H, int(y + h))
        if x1 - x0 < 20 or y1 - y0 < MIN_VISIBLE_H:
            skipped.append({"text": text, "rect": c["rect"], "why": "clipped by the frame"})
            continue
        r = check(a.png, [x0, y0, x1 - x0, y1 - y0], a.max_gap)
        r["text"] = text
        judged += 1
        if not r["ok"]:
            failures.append(r)

    print(json.dumps({"png": a.png, "viewport": [W, H], "max_gap": a.max_gap,
                      "judged": judged, "skipped": skipped,
                      "failures": failures, "ok": not failures and judged > 0}, indent=1))
    if failures:
        return 1
    return 0 if judged else 2


if __name__ == "__main__":
    sys.exit(main())
