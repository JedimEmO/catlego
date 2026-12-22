"""Compress the LeoCAD OBJ into a reusable mesh library and a brick placement list.
Run from the repo root with a Wavefront export of Winter-Hollow.mpd and LDraw root.
"""
import json
import sys
from pathlib import Path
from collections import defaultdict

import numpy as np

obj, library = map(Path, sys.argv[1:])
models = defaultdict(list)
for line in Path("output/Winter-Hollow.mpd").read_text().splitlines():
    if line.startswith("0 FILE "):
        current = line.split()[2]
    if line.startswith("1 "):
        _, col, *nums, part = line.split()
        a = np.array(list(map(float, nums)))
        models[current].append((part, int(col), a[:3], a[3:].reshape(3, 3)))


def expand(name, position=np.zeros(3), rotation=np.eye(3)):
    for part, col, offset, matrix in models[name]:
        point = position + rotation @ offset
        rot = rotation @ matrix
        if part in models:
            yield from expand(part, point, rot)
        else:
            yield part, col, point, rot, name


pieces = list(expand(next(iter(models))))
assert len(pieces) == 4794
# Standard rectangular bricks and plates can be drawn with a tiny bevel and
# a procedural stud layout. All speciality parts use the exported triangles.
blocks = set(
    "2456 3001 3002 3003 3004 3005 3008 3009 3010 3020 3021 3022 3023b 3024 3031 3035 3460 3622 3623 3666 3710 3795 3958 41539".split()
)
tiles = set("3068b 3069b 3070b 63864 2431".split())
flip = np.diag([1, -1, -1])


def compact(arr, places=4):
    return [int(n) if n == int(n) else float(n) for n in np.round(arr.ravel(), places)]


geos = {}
index = -1
new = False
points = []
normals = []
with obj.open() as f:
    for line in f:
        if line.startswith("v "):
            points.append(line[2:])
        elif line.startswith("vn "):
            normals.append(line[3:])
        elif line.startswith("g "):
            if index < 0:
                # Wavefront from LeoCAD has world positions in X, Z, -Y order.
                V = np.fromstring("".join(points), sep=" ").reshape(-1, 3)[:, [0, 2, 1]] * [
                    1,
                    -1,
                    1,
                ]
                N = np.fromstring("".join(normals), sep=" ").reshape(-1, 3)[:, [0, 2, 1]] * [
                    1,
                    -1,
                    1,
                ]
                del points, normals
            index += 1
            file, col, origin, R, _ = pieces[index]
            key = file[:-4]
            new = key not in geos
            if new:
                data = geos[key] = {"v": [], "n": [], "f": []}
                lookup = {}
                white = False
        elif new and line.startswith("usemtl "):
            white = key == "98138pz0" and "White" in line
        elif new and line.startswith("f "):
            for token in line.split()[1:]:
                if token not in lookup:
                    i, j = [int(num) - 1 for num in token.split("//")]
                    lookup[token] = len(lookup)
                    data["v"] += compact((V[i] - origin) @ R @ flip / 20)
                    data["n"] += compact(N[j] @ R @ flip, 2)
                if white:
                    data.setdefault("print", []).append(lookup[token])
                else:
                    data["f"].append(lookup[token])
assert index + 1 == len(pieces)
for key, g in geos.items():
    if key in blocks | tiles:
        v = np.array(g["v"]).reshape(-1, 3)
        w, h, d = compact(v.max(0) - v.min(0), 2)
        geos[key] = {"box": [w, round(-v[:, 1].min(), 2), d], "studs": key in blocks}
    else:
        v = np.array(g["v"]).reshape(-1, 3)
        ns = np.array(g["n"]).reshape(-1, 3)
        f = np.array(g["f"]).reshape(-1, 3)
        # Consistent front faces even when an export includes both windings.
        a, b, c = v[f].transpose(1, 0, 2)
        bad = np.sum(np.cross(b - a, c - a) * ns[f].mean(1), axis=1) < 0
        f[bad] = f[bad, ::-1]
        g["f"] = f.ravel().tolist()


# Give the base a sweeping start and save the ornaments and eyes for last.
def order(p):
    f, col, loc, rot, model = p
    x, y, z = loc / 20
    if model == "Snowfield.ldr":
        return (0, -y, x + z * 0.3)
    if "present" in model:
        return (3, x, -y)
    if f in ("98138pz0.dat", "63965a.dat", "39739.dat", "11609.dat"):
        return (4, x, y)
    return (1 if "head" not in model else 2, -y + 0.07 * x + 0.08 * z, x)


rows = []
for part, c, t, r, m in sorted(pieces, key=order):
    rows.append([part[:-4], c, *compact(flip @ t / 20), *compact(flip @ r @ flip, 6)])
Path("public/model.json").write_text(
    json.dumps(dict(shapes=geos, pieces=rows), separators=(",", ":"))
)
print(len(geos), "shapes", len(pieces), "placements")
print([(k, v["box"]) for k, v in geos.items() if "box" in v])
print("CAD triangles", sum(len(geos[p[0]].get("f", [])) for p in rows) // 3)

credits = [
    "Geometry adapted from the LDraw Parts Library, release 2303, via LeoCAD.",
    "https://library.ldraw.org/",
    "Creative Commons Attribution 2.0 and 4.0, as specified by each contributor.",
    "https://creativecommons.org/licenses/by/2.0/",
    "https://creativecommons.org/licenses/by/4.0/",
    "Adaptations include instancing, transformed coordinates, reduced precision and simplified rectangular elements.",
    "",
]
seen = set()


def credit(name):
    name = name.lower().replace(chr(92), "/")
    if name in seen:
        return
    seen.add(name)
    path = next(
        (library / dr / name for dr in ["parts", "p"] if (library / dr / name).exists()), None
    )
    if not path:
        return
    lines = path.read_text(encoding="latin1").splitlines()
    credits.append(
        name
        + " – "
        + next((l[10:] for l in lines if l.startswith("0 Author: ")), "LDraw.org contributors")
    )
    for line in lines:
        if line.startswith("1 "):
            credit(line.split()[-1])


for k in geos:
    credit(k + ".dat")
Path("public/credits.txt").write_text("\n".join(credits) + "\n")
