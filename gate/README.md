# Frame gate: control labels must render whole

A label can lose a word while its string, its layout and its character rects all stay
correct, because a decoration is painted over the glyphs. Box geometry cannot see that.
Pixels can.

- `dump_controls.js` - paste into cloud_browser execute-js on the state to gate; returns
  every visible control with its box.
- `gate.py --png FRAME --controls CONTROLS.json [--max-gap 14]` - checks each label's ink
  for a hole wider than a word space.
- `label_ink_check.py` - the checker itself (usable on one control with `--rect x,y,w,h`).

Exit 0 clean, 1 a label has a hole, 2 nothing could be judged. A label clipped by the
frame is reported as skipped, never as passed.

How ink is found: the box's dominant colour is the background; the label's colour is the
most common colour far from it; ink is pixels near the label colour. Decoration that
crosses a label sits near the background colour, so it is not mistaken for ink.

Threshold: on these 17px labels a word space measures 6-7 px of gap; the crowd defect
measured 22 px on aaya-kya and 15, 16 and 75 px on gully-umpire. 14 px separates them.

Calibration record (2026-12-25): the first version used brightness only and false-failed
the yellow primary button (dark text on light). The second used "differs from background"
and missed the gully-umpire case, because the crowd heads sit between the button and the
label in colour. The third version above fails both broken frames and passes both fixed
ones.
