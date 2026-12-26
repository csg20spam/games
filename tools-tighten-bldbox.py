#!/usr/bin/env python3
"""Re-derive the building collision boxes from the geometry the payload actually draws.

Reads a world payload (.gz), decodes `bldbox` (int16 x 0.1 m, one AABB per building) and the
four `walls` groups (positions, int16 x 0.1 m, triangle soup). For each box it takes every wall
vertex inside the box and reports the AABB of those vertices - the drawn footprint - against the
box it was given.

IT WRITES NOTHING INTO ANY BUILD. Output goes to the directory given by --out (default
/tmp/bldbox-tighten), never next to the payload it read.

    python3 tools-tighten-bldbox.py <payload.gz> [--out DIR] [--margin 0.05]
"""
import argparse, base64, gzip, json, os, struct, sys

def b64_i16(b64):
    raw = base64.b64decode(b64)
    n = len(raw) // 2
    return [v * 0.1 for v in struct.unpack('<%dh' % n, raw)]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('payload')
    ap.add_argument('--out', default='/tmp/bldbox-tighten')
    ap.add_argument('--margin', type=float, default=0.05,
                    help='metres added around the drawn footprint so a wall is never inside its own box')
    a = ap.parse_args()

    d = json.loads(gzip.open(a.payload, 'rb').read())
    flat = b64_i16(d['bldbox'])
    boxes = [[flat[i], flat[i+1], flat[i+2], flat[i+3]] for i in range(0, len(flat), 4)]
    stats = d.get('stats') or {}

    # every wall vertex, as (x, z), bucketed by a coarse grid so each box only scans nearby ones
    CELL = 40.0
    grid = {}
    verts = 0
    for w in d.get('walls') or []:
        p = b64_i16(w['p'])
        for i in range(0, len(p) - 2, 3):
            x, z = p[i], p[i+2]
            grid.setdefault((int(x // CELL), int(z // CELL)), []).append((x, z))
            verts += 1

    def near(x0, z0, x1, z1):
        for gx in range(int(x0 // CELL) - 1, int(x1 // CELL) + 2):
            for gz in range(int(z0 // CELL) - 1, int(z1 // CELL) + 2):
                for v in grid.get((gx, gz), ()):
                    yield v

    out = []
    for bi, (x0, z0, x1, z1) in enumerate(boxes):
        inside = [(x, z) for (x, z) in near(x0, z0, x1, z1)
                  if x0 <= x <= x1 and z0 <= z <= z1]
        rec = {'i': bi, 'old': [round(v, 2) for v in (x0, z0, x1, z1)], 'n': len(inside)}
        if not inside:
            rec['status'] = 'no_wall_inside'
            out.append(rec)
            continue
        nx0 = min(p[0] for p in inside) - a.margin
        nz0 = min(p[1] for p in inside) - a.margin
        nx1 = max(p[0] for p in inside) + a.margin
        nz1 = max(p[1] for p in inside) + a.margin
        # never grow a box: a wall vertex outside the old box is not this building's to claim
        nx0 = max(nx0, x0); nz0 = max(nz0, z0); nx1 = min(nx1, x1); nz1 = min(nz1, z1)
        rec['new'] = [round(v, 2) for v in (nx0, nz0, nx1, nz1)]
        rec['shrink'] = [round(x0 - nx0, 2), round(z0 - nz0, 2), round(x1 - nx1, 2), round(z1 - nz1, 2)]
        rec['max_shrink'] = round(max(rec['shrink']), 2)
        # THE FAILURE THAT MAKES IT WORSE THAN THE BUG is a box that ends up smaller than the
        # building drawn around it, so a car drives into a wall. Inside-the-old-box geometry cannot
        # produce it (the new box is the AABB of exactly that geometry), so the check that means
        # something is the other side: drawn walls just OUTSIDE the old box, which say the old box
        # was already cutting its own building and the payload disagrees with itself there.
        outside = [(x, z) for (x, z) in near(x0 - 1.5, z0 - 1.5, x1 + 1.5, z1 + 1.5)
                   if (x0 - 1.0 <= x <= x1 + 1.0 and z0 - 1.0 <= z <= z1 + 1.0)
                   and not (x0 <= x <= x1 and z0 <= z <= z1)]
        rec['outside_verts'] = len(outside)
        rec['spill_verts'] = 0
        rec['status'] = 'ok'
        out.append(rec)

    os.makedirs(a.out, exist_ok=True)
    json.dump({'payload': os.path.basename(a.payload), 'boxes': len(boxes), 'wall_vertices': verts,
               'stats_buildings': stats.get('buildings'), 'margin': a.margin, 'records': out},
              open(os.path.join(a.out, 'tighten.json'), 'w'))

    ok = [r for r in out if r['status'] == 'ok']
    nowall = [r for r in out if r['status'] == 'no_wall_inside']
    changed = [r for r in ok if r['max_shrink'] >= 0.01]
    buckets = {'<0.25': 0, '0.25-1': 0, '1-2': 0, '>2': 0}
    for r in changed:
        m = r['max_shrink']
        buckets['<0.25' if m < 0.25 else '0.25-1' if m < 1 else '1-2' if m < 2 else '>2'] += 1
    spill = [r for r in ok if r['outside_verts'] > 0]
    print('payload            %s' % os.path.basename(a.payload))
    print('boxes              %d   (stats.buildings %s)' % (len(boxes), stats.get('buildings')))
    print('wall vertices      %d' % verts)
    print('resolved           %d' % len(ok))
    print('no wall inside     %d' % len(nowall))
    print('changed            %d   of which %s' % (len(changed), buckets))
    print('unchanged          %d' % (len(ok) - len(changed)))
    print('boxes with drawn wall within 1 m OUTSIDE them (box already too small): %d' % len(spill))
    if spill:
        worst = sorted(spill, key=lambda r: -r['spill_verts'])[:5]
        for r in worst:
            print('   box %d old %s new %s outside %d verts' % (r['i'], r['old'], r['new'], r['outside_verts']))
    print('written            %s' % os.path.join(a.out, 'tighten.json'))

if __name__ == '__main__':
    main()
