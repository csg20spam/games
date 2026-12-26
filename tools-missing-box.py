#!/usr/bin/env python3
"""The mirror of tools-tighten-bldbox: find drawn walls with no collision box near them.

Reads a world payload, takes every wall vertex the game draws, and asks whether any building box
is within --radius metres of it. A vertex with no box within the radius is a piece of wall the car
can drive through - or, when it is beside the road, stand in.

    python3 tools-missing-box.py <payload.gz> [--radius 1.5] [--out DIR]
"""
import argparse, base64, gzip, json, math, os, struct

def b64_i16(b64):
    raw = base64.b64decode(b64); n = len(raw) // 2
    return [v * 0.1 for v in struct.unpack('<%dh' % n, raw)]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('payload'); ap.add_argument('--radius', type=float, default=1.5)
    ap.add_argument('--out', default='/tmp/missing-box')
    a = ap.parse_args()
    d = json.loads(gzip.open(a.payload, 'rb').read())
    flat = b64_i16(d['bldbox'])
    boxes = [[flat[i], flat[i+1], flat[i+2], flat[i+3]] for i in range(0, len(flat), 4)]

    CELL = 16.0
    grid = {}
    for i, (x0, z0, x1, z1) in enumerate(boxes):
        for cx in range(int(math.floor(x0/CELL)), int(math.floor(x1/CELL)) + 1):
            for cz in range(int(math.floor(z0/CELL)), int(math.floor(z1/CELL)) + 1):
                grid.setdefault((cx, cz), []).append(i)

    def nearest_box(x, z):
        best = 1e9
        gx, gz = int(math.floor(x/CELL)), int(math.floor(z/CELL))
        for cx in range(gx-2, gx+3):
            for cz in range(gz-2, gz+3):
                for i in grid.get((cx, cz), ()):
                    x0, z0, x1, z1 = boxes[i]
                    dx = max(x0 - x, 0.0, x - x1); dz = max(z0 - z, 0.0, z - z1)
                    dd = math.hypot(dx, dz)
                    if dd < best: best = dd
        return best

    verts = []
    for w in d.get('walls') or []:
        p = b64_i16(w['p'])
        for i in range(0, len(p) - 2, 3):
            verts.append((p[i], p[i+2]))

    bad = []
    for (x, z) in verts:
        if nearest_box(x, z) > a.radius:
            bad.append((x, z))

    # cluster the offending vertices on a 10 m grid
    CL = 10.0
    cells = {}
    for (x, z) in bad:
        cells.setdefault((int(math.floor(x/CL)), int(math.floor(z/CL))), []).append((x, z))

    # streets: the nearest door within 80 m, else 'elsewhere'
    doors = []
    dj = os.path.join(os.path.dirname(a.payload), 'collect', 'doors-linking.js')
    if os.path.exists(dj):
        import re
        src = open(dj).read()
        for m in re.finditer(r"\{ id: '(BDR-\d+)', name: '([^']+)', street: '([^']+)'.*?stand: \[([-\d.]+), ([-\d.]+)\]", src):
            doors.append((m.group(2), m.group(3), float(m.group(4)), float(m.group(5))))

    by_street = {}
    for cell, pts in cells.items():
        cx = sum(p[0] for p in pts)/len(pts); cz = sum(p[1] for p in pts)/len(pts)
        best = None
        for (nm, st, sx, sz) in doors:
            dd = math.hypot(sx-cx, sz-cz)
            if best is None or dd < best[0]: best = (dd, st, nm)
        key = (best[1] if best and best[0] <= 80 else 'elsewhere', round(best[0]) if best else -1)
        by_street.setdefault(key[0], []).append((cell, len(pts), round(cx, 1), round(cz, 1), key[1]))

    os.makedirs(a.out, exist_ok=True)
    json.dump({'payload': os.path.basename(a.payload), 'radius': a.radius,
               'wall_vertices': len(verts), 'orphan_vertices': len(bad),
               'cells': {str(k): v for k, v in cells.items()},
               'by_street': {k: v for k, v in by_street.items()}},
              open(os.path.join(a.out, 'missing.json'), 'w'))

    print('payload            %s' % os.path.basename(a.payload))
    print('wall vertices      %d' % len(verts))
    print('with no box within %.1f m: %d vertices in %d places of 10 m' % (a.radius, len(bad), len(cells)))
    for st, lst in sorted(by_street.items(), key=lambda kv: -len(kv[1])):
        near = min((x[4] for x in lst), default=None)
        print('  %-46s %3d places  (nearest door %s m)' % (st[:46], len(lst), near))

if __name__ == '__main__':
    main()
