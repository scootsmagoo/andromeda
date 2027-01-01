"""Packs seven craft of Kenney's Space Kit 2.0 (www.kenney.nl, CC0 1.0) into src/render/motor/kenney.ts: points and faces only, nothing else of the files.
   python3 -I tools/models/kenney-craft.py <folder of the kit> src/render/motor/kenney.ts
   Each: points (u8), faces (u16), points as three i16 (1/8192 of a kit unit), faces as three u8 and what it is made of: 0 pale, 1 colour, 2 grey, 3 dark."""
import base64, pathlib, struct, sys

KIT, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
WANT = ['speederA', 'speederB', 'speederD', 'racer', 'miner', 'cargoA', 'cargoB']
STUFF = {'metal': 0, 'metalRed': 1, 'metalDark': 2, 'dark': 3}

def read(path):
    pts, where, faces, now = [], {}, [], 0
    index = []
    for line in path.read_text('ascii', 'replace').splitlines():
        w = line.split()
        if not w: continue
        if w[0] == 'v':
            p = tuple(round(float(x) * 8192) for x in w[1:4])
            if any(abs(x) > 32767 for x in p): raise SystemExit(f'{path.name}: too big')
            # Points that are the same point become one, or no edge would have two sides.
            k = tuple(round(x / 8) for x in p)
            index.append(where.setdefault(k, len(pts)))
            if where[k] == len(pts): pts.append(p)
        elif w[0] == 'usemtl': now = STUFF.get(w[1], 0)
        elif w[0] == 'f':
            f = [index[int(x.split('/')[0]) - 1] for x in w[1:]]
            for i in range(1, len(f) - 1):
                t = (f[0], f[i], f[i + 1])
                if len(set(t)) == 3: faces.append((*t, now))
    if len(pts) > 255 or len(faces) > 2000: raise SystemExit(f'{path.name}: {len(pts)} points, {len(faces)} faces')
    return struct.pack('<BH', len(pts), len(faces)) + b''.join(struct.pack('<3h', *p) for p in pts) + b''.join(bytes(f) for f in faces)

body = ',\n'.join(f"  {n}: '{base64.b64encode(read(next(KIT.glob(f'Models/OBJ*/craft_{n}.obj')))).decode()}'" for n in WANT)
OUT.write_text(f"/** Made by tools/models/kenney-craft.py out of Kenney's Space Kit 2.0 (www.kenney.nl), which is CC0 1.0. Not to be edited by hand. */\nexport const KENNEY = {{\n{body},\n}} as const;\n")
print(OUT, OUT.stat().st_size)
