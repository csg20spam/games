#!/usr/bin/env python3
"""Pixel assertion for control labels.

A label can lose a word while its DOM string, its layout and its character
rects all stay correct - a decoration painted over the glyphs does exactly
that. Character-box geometry cannot see it, because the boxes are unchanged.
Only the rendered pixels can.

So: given a frame and a control's bounding box, find the label's ink and fail
if the ink has a hole wider than a word space.

Usage:
  python3 label_ink_check.py --png FRAME --rect x,y,w,h [--max-gap 14] [--label TEXT]
  python3 label_ink_check.py --png FRAME --manifest labels.json

manifest.json: [{"label": "How it works", "rect": [405,659,456,56]}, ...]

Exit code 0 = every label's ink is continuous within the threshold.
Exit code 1 = at least one label has a gap wider than the threshold.
Exit code 2 = the frame or a rect could not be read (treat as a failure too:
              a check that cannot run must not report a pass).
"""
import argparse
import json
import sys

from PIL import Image

BG_DIST = 60       # a pixel this far from the box's dominant colour is ink
INSET = 4          # ignore the button's border when looking for the label
MIN_INK_ROW = 3    # pixels of ink in a row before the row counts as text


def _dominant(px, rect):
    """The box's dominant colour is its background; the label is what differs."""
    x, y, w, h = rect
    counts = {}
    for yy in range(y, y + h, 2):
        for xx in range(x, x + w, 2):
            c = px[xx, yy]
            counts[c] = counts.get(c, 0) + 1
    return max(counts, key=counts.get)


def bands(px, rect, bg_dist=BG_DIST):
    """Group the label's ink into text rows and return their column extents."""
    x, y, w, h = rect
    x, y, w, h = x + INSET, y + INSET, w - 2 * INSET, h - 2 * INSET
    if w < 8 or h < 8:
        return []
    bg = _dominant(px, [x, y, w, h])

    def dist(c, d):
        return max(abs(c[0] - d[0]), abs(c[1] - d[1]), abs(c[2] - d[2]))

    # The label's own colour is the most common colour far from the background.
    # Decoration that crosses a label (a spectator's head, a stripe) sits near
    # the background, not near the label, so it is not mistaken for ink and a
    # hole in the label stays a hole.
    far = {}
    for yy in range(y, y + h):
        for xx in range(x, x + w):
            c = px[xx, yy]
            if dist(c, bg) > 100:
                far[c] = far.get(c, 0) + 1
    if not far:
        return []
    ink_colour = max(far, key=far.get)

    def ink(xx, yy):
        return dist(px[xx, yy], ink_colour) < 50

    rows = [yy for yy in range(y, y + h)
            if sum(1 for xx in range(x, x + w) if ink(xx, yy)) >= MIN_INK_ROW]
    if not rows:
        return []
    groups, cur = [], [rows[0]]
    for yy in rows[1:]:
        if yy - cur[-1] <= 2:
            cur.append(yy)
        else:
            groups.append(cur)
            cur = [yy]
    groups.append(cur)
    out = []
    for g in groups:
        cols = [xx for xx in range(x, x + w)
                if any(ink(xx, yy) for yy in range(g[0], g[-1] + 1))]
        gaps, prev = [], cols[0]
        for xx in cols[1:]:
            if xx - prev > 2:
                gaps.append([prev, xx])
            prev = xx
        out.append({"y0": g[0], "y1": g[-1], "x0": cols[0], "x1": cols[-1],
                    "gaps": [g for g in gaps if g[1] - g[0] > 2]})
    return out


def check(png, rect, max_gap=14):
    im = Image.open(png).convert("RGB")
    px = im.load()
    bs = bands(px, rect)
    if not bs:
        return {"png": png, "rect": rect, "ok": False,
                "reason": "no label ink found in the control box"}
    holes = []
    for b in bs:
        for a, e in b["gaps"]:
            if e - a > max_gap:
                holes.append({"y": [b["y0"], b["y1"]], "gap": [a, e], "width": e - a})
    return {"png": png, "rect": rect, "ok": not holes,
            "bands": [{"y": [b["y0"], b["y1"]], "x": [b["x0"], b["x1"]],
                       "max_gap": max([e - a for a, e in b["gaps"]], default=0)} for b in bs],
            "holes": holes}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--png", required=True)
    ap.add_argument("--rect")
    ap.add_argument("--label", default="")
    ap.add_argument("--manifest")
    ap.add_argument("--max-gap", type=int, default=14)
    a = ap.parse_args()
    items = []
    if a.manifest:
        with open(a.manifest) as f:
            items = json.load(f)
    elif a.rect:
        items = [{"label": a.label, "rect": [int(v) for v in a.rect.split(",")]}]
    else:
        print(json.dumps({"error": "need --rect or --manifest"}))
        return 2
    results, failed = [], False
    for it in items:
        try:
            r = check(a.png, it["rect"], a.max_gap)
        except Exception as exc:                     # unreadable frame = failure
            r = {"ok": False, "reason": f"{type(exc).__name__}: {exc}"}
            failed = True
        r["label"] = it.get("label", "")
        results.append(r)
        failed = failed or not r["ok"]
    print(json.dumps({"png": a.png, "max_gap": a.max_gap, "ok": not failed,
                      "results": results}, indent=1))
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
