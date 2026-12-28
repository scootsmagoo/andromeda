"""Dresses the people of the towns: bodies, heads and hair from MakeHuman's CC0 data, cut to a few thousand triangles.

  PYTHONPATH=<numpy, Pillow> python tools/models/people.py <ara3d-data/package/assets> <work folder>
  PYTHONPATH=... python tools/models/people-maps.py <work folder>   packs the pictures into src/assets/people-maps.bin
  node tools/models/people-moves.mjs <ara3d index.js> <work folder>  how they walk and run
  node tools/models/people-lod.mjs <work folder>                     thins them out and writes src/assets/people.bin

Bodies and heads are separate and any head fits any body of its frame: the shape of a body fades out at the neck and the
shape of a head fades in there, so the two always share the same ring of points.
Output axes: feet at 0, +y up, facing -z, metres. The person's right is +x.
"""
import gzip, json, struct, sys, os
import numpy as np
from PIL import Image, ImageFilter
SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

def pack(path):
    b = gzip.decompress(open(f'{SRC}/{path}', 'rb').read()); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); at = 8 + n; at += -at % 4
    T = {'Uint32Array': np.uint32, 'Float32Array': np.float32, 'Uint8Array': np.uint8, 'Uint16Array': np.uint16}
    return h['meta'], {a['name']: np.frombuffer(b, T[a['type']], a['length'], at + a['offset']) for a in h['arrays']}
BM, B = pack('base.pack')
TM, TA = pack('targets.pack')
CAT = json.load(open(f'{SRC}/catalog.json'))
def target(name):
    o, n, s = TM['targets'][name]; i = np.cumsum(TA['idx'][o:o + n].astype(np.int64)) & 0xffff if TM['format'] == 2 else TA['idx'][o:o + n]
    d = [np.cumsum((TA[c + 'lo'][o:o + n].astype(np.int64) | (TA[c + 'hi'][o:o + n].astype(np.int64) << 8))) for c in 'xyz']
    d = np.stack([((v + 32768) & 0xffff) - 32768 for v in d], 1) * s
    return i, d

BASE = B['positions'].reshape(-1, 3).astype(np.float64)
NV = len(BASE)
# ---- the twenty-three bones the game moves, and which of MakeHuman's go into each
BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'claR', 'armR', 'foreR', 'handR', 'fingR', 'claL', 'armL', 'foreL', 'handL', 'fingL', 'thighR', 'shinR', 'footR', 'toeR', 'thighL', 'shinL', 'footL', 'toeL']
PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 8, 2, 10, 11, 12, 13, 0, 15, 16, 17, 0, 19, 20, 21]
JOINT = ['spine05', 'spine03', 'spine01', 'neck01', 'head'] + [b + s for s in ('.R', '.L') for b in ('clavicle', 'upperarm01', 'lowerarm01', 'wrist', 'finger3-1')] + [b + s for s in ('.R', '.L') for b in ('upperleg01', 'lowerleg01', 'foot', 'toe2-1')]
def bone_of(n):
    s, side = n.split('.')[0], n[-1] if '.' in n else ''
    if s in ('root', 'spine05', 'pelvis'): return 'hips'
    if s in ('spine04', 'spine03'): return 'spine'
    if s in ('spine02', 'spine01', 'breast'): return 'chest'
    if s in ('neck01', 'neck02'): return 'neck'
    if s in ('clavicle', 'shoulder01'): return 'cla' + side
    if s.startswith('upperarm'): return 'arm' + side
    if s.startswith('lowerarm'): return 'fore' + side
    if s == 'wrist' or s.startswith('metacarpal') or s == 'finger1-1': return 'hand' + side
    if s.startswith('finger'): return 'fing' + side
    if s.startswith('upperleg'): return 'thigh' + side
    if s.startswith('lowerleg'): return 'shin' + side
    if s == 'foot': return 'foot' + side
    if s.startswith('toe'): return 'toe' + side
    return 'head'
W = np.zeros((NV, len(BONES)))
bmap = [BONES.index(bone_of(b['name'])) for b in BM['bones']]
for v in range(NV):
    for k in range(B['wOff'][v], B['wOff'][v + 1]): W[v, bmap[B['wBone'][k]]] += B['wVal'][k]
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
HEADOF = {b['name']: b['head'] for b in BM['bones']}
def joint(P, bone): return P[BM['joints'][HEADOF[bone]]].mean(0)

# ---- shapes
def macro(P, sex, age, race, muscle='averagemuscle', weight='averageweight', height=0.0, ideal=0.5):
    """MakeHuman's own recipe for somebody: `age` 0 child, 0.5 young, 1 old; weights as the program mixes them."""
    out = P.copy()
    ages = {'child': max(0, 1 - age / 0.35), 'young': max(0, 1 - abs(age - 0.5) / (0.15 if age < 0.35 else 0.5)) if age < 0.5 else 1 - (age - 0.5) / 0.5, 'old': max(0, (age - 0.5) / 0.5)}
    s = sum(ages.values()); ages = {k: v / s for k, v in ages.items() if v > 0}
    def add(n, k):
        if n in TM['targets'] and k: i, d = target(n); out[i] += d * k
    for a, k in ages.items():
        for r, q in race.items(): add(f'macrodetails/{r}-{sex}-{a}', k * q)
        add(f'macrodetails/universal-{sex}-{a}-{muscle}-{weight}', k)
        if height: add(f"macrodetails/height/{sex}-{a}-{muscle}-{weight}-{'max' if height > 0 else 'min'}height", k * abs(height))
        if ideal: add(f'macrodetails/proportions/{sex}-{a}-{muscle}-{weight}-idealproportions', k * ideal)
    return out
def more(P, d):
    out = P.copy()
    for n, k in d.items():
        if n not in TM['targets']: raise SystemExit('no target ' + n)
        i, v = target(n); out[i] += v * k
    return out
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
MID = {'caucasian': .4, 'african': .3, 'asian': .3}
FRAME = {s: macro(BASE, s, .5, MID) for s in ('male', 'female')}
def neck_line(P):
    """How far up the neck each point is: 0 at its foot, 1 where the jaw starts."""
    a, b = joint(P, 'neck01'), joint(P, 'neck03'); d = b - a; return ((P - a) @ d) / (d @ d)
CUT = 0.75
def merge(sex, body, head):
    F = FRAME[sex]; t = neck_line(F); up = W[:, BONES.index('head')] + W[:, BONES.index('neck')] > .5
    ring = up & (np.abs(t - CUT) < .25)
    m = np.where(up, smooth(CUT - .55, CUT, t), 0)[:, None]; h = np.where(up, smooth(CUT, CUT + .75, t), 0)[:, None]
    # The clothes helpers above the neck go with the body.
    if body is not None:
        shift = (body - F)[ring].mean(0)
        return F + (1 - m) * (body - F) + m * shift, shift
    shift = (head - F)[ring].mean(0)
    return F + h * (head - F - shift), None

# ---- meshes: base faces and fitted proxies, all as triangles with uv corners
def tris(sizes, fv, fu):
    o, V, U = 0, [], []
    for s in sizes.tolist():
        for k in range(1, s - 1): V.append((fv[o], fv[o + k], fv[o + k + 1])); U.append((fu[o], fu[o + k], fu[o + k + 1]))
        o += s
    return np.array(V, np.int64), np.array(U, np.int64)
bs = np.full(len(B['faceVerts']) // 4, 4)
BT, BU = tris(bs, B['faceVerts'], B['faceUVs'])
BUV = B['uvs'].reshape(-1, 2).astype(np.float64)
BODY = np.arange(NV) < 13380   # what is skin; the rest are the helpers that clothes hang on
def proxy(file, P):
    m, a = pack(file); refs = a['refs'].reshape(-1, 3).astype(np.int64); w = a['weights'].reshape(-1, 3); off = a['offsets'].reshape(-1, 3).astype(np.float64)
    s = np.array([abs(P[q[0]][i] - P[q[1]][i]) / q[2] if q else 1 for i, q in enumerate(m['scale'])])
    v = (P[refs] * w[..., None]).sum(1) + off * s; sk = (W[refs] * w[..., None]).sum(1)
    t, u = tris(a['faceSizes'], a['faceVerts'], a['faceUVs'])
    return dict(P=v, W=sk / np.maximum(sk.sum(1, keepdims=True), 1e-9), T=t, U=u, UV=a['uvs'].reshape(-1, 2).astype(np.float64), gone=a['deleteVerts'], mat=m.get('material'), refs=refs, w=w)

REG = dict(skin=0, top=1, bottom=2, hair=3, own=4, eye=5)
def tex(n): return Image.open(f'{SRC}/textures/{n}').convert('RGBA')

class Layer:
    """One map, filled with whatever pieces of the source maps a figure really shows."""
    def __init__(self, size): self.size, self.jobs = size, []
    def add(self, UV, U, img, dense, nrm=None, tag=None):
        """Cuts the used islands out of `img`. Returns the corner uvs' place, filled in by `close`."""
        n = len(UV); par = np.arange(n)
        def find(x):
            while par[x] != x: par[x] = par[par[x]]; x = par[x]
            return x
        for a, b, c in U: ra, rb, rc = find(a), find(b), find(c); par[rb] = ra; par[find(c)] = find(a)
        root = np.array([find(i) for i in range(n)]); used = np.unique(U)
        W_, H_ = img.size; out = np.zeros((n, 2)); isles = []
        for r in np.unique(root[used]):
            idx = used[root[used] == r]; q = UV[idx]; lo, hi = q.min(0), q.max(0)
            # Cloth that repeats is shown once over.
            isles.append([idx, lo, hi])
        # Islands that lie on one another share their place.
        isles.sort(key=lambda i: -np.prod(i[2] - i[1])); boxes = []
        for idx, lo, hi in isles:
            for b in boxes:
                if (lo >= b[0] - 1e-3).all() and (hi <= b[1] + 1e-3).all(): b[2].append(idx); break
            else: boxes.append([lo, hi, [idx]])
        for lo, hi, l in boxes: self.jobs.append(dict(lo=lo, hi=hi, idx=np.concatenate(l), img=img, nrm=nrm, UV=UV, out=out, w=(hi - lo)[0] * W_ * dense, h=(hi - lo)[1] * H_ * dense, tag=tag))
        return out
    def close(self):
        S = self.size; pad = 3; J = sorted(self.jobs, key=lambda j: -j['h'])
        def shelf(k):
            x = y = pad; row = 0; at = []
            for j in J:
                w, h = max(3, j['w'] * k), max(3, j['h'] * k)
                if w > S - 2 * pad: return None
                if x + w + pad > S: x = pad; y += row + 2 * pad; row = 0
                if y + h + pad > S: return None
                at.append((x, y, w, h)); x += w + 2 * pad; row = max(row, h)
            return at
        lo, hi = 0.0, 4.0
        for _ in range(26):
            m = (lo + hi) / 2
            if shelf(m): lo = m
            else: hi = m
        at = shelf(lo); im = Image.new('RGBA', (S, S)); nm = Image.new('RGB', (S, S), (128, 128, 255)); tag = np.zeros((S, S), np.uint8)
        for j, (x, y, w, h) in zip(J, at):
            a, b = j['lo'], j['hi']; W_, H_ = j['img'].size; du = (b - a) / np.array([w, h])
            x0, y0, x1, y1 = int(x) - pad, int(y) - pad, int(x + w) + pad + 1, int(y + h) + pad + 1
            def crop(img):
                IW, IH = img.size
                l, r = a[0] + (x0 - x) * du[0], a[0] + (x1 - x) * du[0]; t, d = 1 - (b[1] - (y0 - y) * du[1]), 1 - (b[1] - (y1 - y) * du[1])
                bx = (l * IW, t * IH, r * IW, d * IH); ox, oy = int(np.floor(bx[0])), int(np.floor(bx[1])); ex, ey = int(np.ceil(bx[2])) + 1, int(np.ceil(bx[3])) + 1
                # Repeats at the edges, so that cloth which runs over the side of its map still finds cloth.
                arr = np.asarray(img); arr = arr[np.arange(oy, ey) % IH][:, np.arange(ox, ex) % IW]
                return Image.fromarray(arr).resize((x1 - x0, y1 - y0), Image.LANCZOS, box=(bx[0] - ox, bx[1] - oy, bx[2] - ox, bx[3] - oy))
            im.paste(crop(j['img']), (max(x0, 0), max(y0, 0))); tag[max(y0, 0):y1, max(x0, 0):x1] = j['tag'] or 0
            if j['nrm'] is not None: nm.paste(crop(j['nrm']).convert('RGB'), (max(x0, 0), max(y0, 0)))
            q = j['UV'][j['idx']]; j['out'][j['idx']] = np.stack([(x + (q[:, 0] - a[0]) / du[0]) / S, (y + (b[1] - q[:, 1]) / du[1]) / S], 1)
        return im, nm, tag, lo

def turned(P, foot): Q = (P - [0, foot, 0]) * .1; return Q * [-1, 1, -1]
def assemble(parts, foot):
    """Parts to one mesh with a corner for every point and uv."""
    V, N, UV, SK, R, F1, F2, T = [], [], [], [], [], [], [], []; base = 0
    for p in parts:
        key = p['T'].reshape(-1) * 1000003 + p['U'].reshape(-1); uq, first, inv = np.unique(key, return_index=True, return_inverse=True)
        vi, ui = p['T'].reshape(-1)[first], p['U'].reshape(-1)[first]; P = turned(p['P'], foot)
        n = p.get('N'); 
        if n is None:
            fn = np.cross(P[p['T'][:, 1]] - P[p['T'][:, 0]], P[p['T'][:, 2]] - P[p['T'][:, 0]]); n = np.zeros_like(P)
            for k in range(3): np.add.at(n, p['T'][:, k], fn)
        n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        reg = p['reg'] if np.ndim(p['reg']) else np.full(len(p['P']), p['reg'])
        V.append(P[vi]); N.append(n[vi]); UV.append(p['uv'][ui]); SK.append(p['W'][vi]); R.append(reg[vi]); T.append(inv.reshape(-1, 3) + base); base += len(vi)
        for L, k in ((F1, 'blink'), (F2, 'talk')): d = p.get(k); L.append(d[vi] * [-.1, .1, -.1] if d is not None else np.zeros((len(vi), 3)))
    return [np.concatenate(x) for x in (V, N, UV, SK, R, F1, F2, T)]
def save(name, mesh):
    V, N, UV, SK, R, F1, F2, T = mesh; o = np.argsort(-SK, 1)[:, :4]; w = np.take_along_axis(SK, o, 1); w /= w.sum(1, keepdims=True)
    with open(f'{OUT}/{name}.mesh', 'wb') as f:
        f.write(struct.pack('<II', len(V), len(T)))
        for a, t in ((V, 'f4'), (N, 'f4'), (UV, 'f4'), (o, 'f4'), (w, 'f4'), (R, 'f4'), (F1, 'f4'), (F2, 'f4'), (T, 'u4')): f.write(np.ascontiguousarray(a).astype('<' + t).tobytes())

def skin_normals(P):
    n = np.zeros_like(P); t = BT[BODY[BT].all(1)]; fn = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], fn)
    return n * [-1, 1, -1]
CHEST = BU[BODY[BT].all(1) & (W[:, 2] > .8)[BT].all(1)]
def tone(img, UV, U):
    """Skin as a share of what its chest is, so that whoever wears it brings the colour and faces match hands."""
    a = np.asarray(img).astype(np.float64); lin = (a[..., :3] / 255) ** 2.2; h, w = lin.shape[:2]
    q = UV[np.unique(CHEST)]; s = lin[np.clip(((1 - q[:, 1]) * h).astype(int), 0, h - 1), np.clip((q[:, 0] * w).astype(int), 0, w - 1)]; mean = np.median(s, 0)
    r = np.clip(lin / mean * .42, 0, 1) ** (1 / 2.2)
    return Image.fromarray(np.dstack([np.round(r * 255).astype(np.uint8), np.full((h, w), 255, np.uint8)]))

OUTFIT = {o['id']: o for o in CAT['outfits']}; HAIR = {o['id']: o for o in CAT['hair']}; SHOE = {o['id']: o for o in CAT['shoes']}; SKIN = {o['id']: o for o in CAT['skins']}; EYE = {o['id']: o for o in CAT['eyes']}
C, A, S_ = 'caucasian', 'african', 'asian'
# name: frame, outfit, shoes, waist (share of the height where top turns to trousers; 0: one piece), casts, shape, plain (print off)
BODIES = [
    ('m-jacket', 'male', 'male_casualsuit01', 'shoes01', .555, 0, {}, 0), ('m-stripes', 'male', 'male_casualsuit03', 'shoes02', .555, 0, dict(weight='minweight'), 0),
    ('m-tee', 'male', 'male_casualsuit04', 'shoes03', .555, 0, dict(muscle='maxmuscle'), 1), ('m-vest', 'male', 'male_casualsuit05', 'shoes04', .555, 0, dict(weight='maxweight', k=.45), 0),
    ('m-suit', 'male', 'male_elegantsuit01', 'shoes03', .5, 0, {}, 0), ('m-double', 'male', 'toigo_male_double-breasted_suit', 'shoes03', .47, 0, dict(weight='maxweight', k=.25), 0),
    ('f-tee', 'female', 'female_casualsuit01', 'shoes03', .575, 0, {}, 1), ('f-skirt', 'female', 'female_elegantsuit01', 'shoes03', .58, 0, {}, 0),
    ('f-suit', 'female', 'toigo_female_suit', 'shoes03', .5, 0, {}, 0),
    ('f-midi', 'female', 'toigo_halter_dress_midi', 'shoes03', 0, 0, {}, 0), ('f-flapper', 'female', 'aethelraed_flapper_dress', 'shoes03', 0, 0, dict(weight='minweight', k=.5), 0),
    ('m-work', 'male', 'male_worksuit01', 'shoes01', 0, 1, dict(muscle='maxmuscle', k=.6), 0), ('f-work', 'female', 'male_worksuit01', 'shoes01', 0, 1, {}, 0),
    ('m-robe', 'male', 'mindfront_kimono', 'shoes02', 0, 2, {}, 0), ('f-robe', 'female', 'mindfront_kimono', 'shoes02', 0, 2, {}, 0),
    ('m-stout', 'male', 'male_casualsuit05', 'shoes01', .55, 3, dict(weight='maxweight', muscle='maxmuscle', height=-1, k=.9), 0), ('f-stout', 'female', 'mindfront_kimono', 'shoes01', 0, 3, dict(weight='maxweight', height=-1, k=.95), 0),
    ('m-tall', 'male', 'mindfront_kimono', 'shoes02', 0, 4, dict(weight='minweight', height=1, k=.62), 0), ('f-tall', 'female', 'toigo_halter_dress_with_fluted_skirt', 'shoes03', 0, 4, dict(weight='minweight', height=1, k=.62), 0),
]
# name: frame, age, race, skin, hair, brows, eyes, casts, extra targets
HEADS = [
    ('m1', 'male', .5, {C: 1}, 'young_caucasian_male', 'short01', 'eyebrow001', 'brown', 0, {}), ('m2', 'male', .52, {A: 1}, 'young_african_male', 'short04', 'eyebrow006', 'darkbrown', 0, {}),
    ('m3', 'male', .5, {S_: 1}, 'young_asian_male', 'short02', 'eyebrow003', 'blackbrown', 0, {}), ('m4', 'male', .74, {C: .6, S_: .4}, 'middleage_caucasian_male', 'short03', 'eyebrow006', 'green', 0, {}),
    ('m5', 'male', .72, {A: .8, C: .2}, 'middleage_african_male', None, 'eyebrow001', 'darkbrown', 0, {}), ('m6', 'male', .97, {C: 1}, 'old_caucasian_male', 'culturalibre_hair_02', 'eyebrow011', 'blue', 0, {}),
    ('f1', 'female', .5, {C: 1}, 'young_caucasian_female', 'ponytail01', 'eyebrow009', 'green', 0, {}), ('f2', 'female', .5, {A: 1}, 'young_african_female', 'afro01', 'eyebrow010', 'darkbrown', 0, {}),
    ('f3', 'female', .5, {S_: 1}, 'young_asian_female', 'bob02', 'eyebrow009', 'blackbrown', 0, {}), ('f4', 'female', .7, {C: .5, A: .5}, 'middleage_caucasian_female', 'braid01', 'eyebrow010', 'brown', 0, {}),
    ('f5', 'female', .68, {S_: .7, C: .3}, 'middleage_asian_female', 'toigo_inverted_bob', 'eyebrow009', 'brown', 0, {}), ('f6', 'female', .95, {C: .8, A: .2}, 'old_caucasian_female', 'rehmanpolanski_hair_bun_brown', 'eyebrow011', 'grey', 0, {}),
    ('m-stout', 'male', .7, {C: .6, A: .4}, 'middleage_caucasian_male', 'short04', 'eyebrow006', 'lightblue', 3, 'stout'), ('f-stout', 'female', .66, {C: .5, S_: .5}, 'middleage_asian_female', 'elvs_double_mh_braid', 'eyebrow011', 'lightblue', 3, 'stout'),
    ('m-tall', 'male', .55, {A: .5, S_: .5}, 'young_african_male', None, 'eyebrow009', 'ice', 4, 'tall'), ('f-tall', 'female', .55, {A: .5, S_: .5}, 'young_asian_female', 'culturalibre_hair_01', 'eyebrow009', 'ice', 4, 'tall'),
]
ALIEN = {  # what makes a face from somewhere else
    'stout': {'head/head-scale-horiz-incr': .9, 'nose/nose-scale-horiz-incr': .9, 'nose/nose-volume-incr': .7, 'chin/chin-width-incr': .8, 'forehead/forehead-scale-vert-decr': .6, 'ears/l-ear-scale-incr': .9, 'ears/r-ear-scale-incr': .9},
    'tall': {'head/head-scale-vert-incr': .9, 'head/head-back-scale-depth-incr': 1.0, 'eyes/l-eye-scale-incr': 1.0, 'eyes/r-eye-scale-incr': 1.0, 'nose/nose-scale-horiz-decr': .8, 'nose/nose-volume-decr': .8, 'mouth/mouth-scale-horiz-decr': .6, 'chin/chin-width-decr': .7},
}
def main():
    meta = dict(bones=BONES, parent=PARENT, bodies=[], heads=[]); report = []
    only = sys.argv[3:] 
    for name, sex, fit, shoe, waist, cast, shape, plain in BODIES:
        if only and name not in only: continue
        sh = dict(shape); k = sh.pop('k', 1); full = macro(BASE, sex, .5, MID, **sh); full = FRAME[sex] + (full - FRAME[sex]) * k
        P, shift = merge(sex, full, None)
        o = proxy(OUTFIT[fit]['file'], P); s = proxy(SHOE[shoe]['file'], P)
        foot = min(s['P'][:, 1].min(), o['P'][:, 1].min()); tall = joint(P, 'head')[1] - foot
        L = Layer(1024); m = o['mat']; img = tex(m['diffuse']); nrm = tex(m['normal']) if m.get('normal') else None
        if plain:
            # Somebody's badge is on the chest. Shirts here are plain, and the jeans keep their wash.
            sol = tex(OUTFIT[fit]['material']['solid']).resize(img.size).filter(ImageFilter.GaussianBlur(60)); img = sol if waist == 0 else img; o['plain'] = sol
        # Which part of the outfit each piece is: by where it hangs.
        y = (o['P'][:, 1] - foot) / tall; legs = o['W'][:, 15:].sum(1); arms = o['W'][:, 5:15].sum(1)
        reg = np.where((y < waist) & (arms < .5), REG['bottom'], REG['top']) if waist else np.full(len(y), REG['top'])
        # A piece of cloth is all one thing.
        n = len(o['P']); par = list(range(n))
        def find(x):
            while par[x] != x: par[x] = par[par[x]]; x = par[x]
            return x
        for a, b, c in o['T']: par[find(b)] = find(a); par[find(c)] = find(a)
        root = np.array([find(i) for i in range(n)])
        for r in np.unique(root): q = root == r; reg[q] = REG['bottom'] if (reg[q] == REG['bottom']).mean() > .5 else REG['top']
        fr = reg[o['T'][:, 0]]; parts = []
        for r in np.unique(fr):
            t, u = o['T'][fr == r], o['U'][fr == r]; src = o['plain'] if plain and r == REG['top'] else img
            parts.append(dict(P=o['P'], W=o['W'], T=t, U=u, reg=int(r), uv=L.add(o['UV'], u, src, 1, None if src is not img else nrm, int(r) + 1)))
        sm = s['mat']; parts.append(dict(P=s['P'], W=s['W'], T=s['T'], U=s['U'], reg=REG['own'], uv=L.add(s['UV'], s['U'], tex(sm['diffuse']), .5, tex(sm['normal']) if sm.get('normal') else None, REG['own'] + 1)))
        gone = np.zeros(NV, bool); gone[o['gone']] = True; gone[s['gone']] = True
        line = neck_line(FRAME[sex]); up = (W[:, 3] + W[:, 4] > .5) & (line > CUT); keep = BODY[BT].all(1) & ~gone[BT].any(1) & ~up[BT].any(1)
        t, u = BT[keep], BU[keep]
        if len(t): parts.append(dict(P=P, W=W, T=t, U=u, reg=REG['skin'], N=skin_normals(P), uv=L.add(BUV, u, tone(tex(SKIN[f'young_caucasian_{sex}']['material']['diffuse']), BUV, u), .75, None, 1)))
        im, nm, tag, scale = L.close(); mesh = assemble(parts, foot); save('body-' + name, mesh); im.save(f'{OUT}/body-{name}.png'); nm.save(f'{OUT}/body-{name}-n.png'); np.save(f'{OUT}/body-{name}-tag.npy', tag)
        J = turned(np.array([joint(P, j) for j in JOINT]), foot)
        meta['bodies'].append(dict(name=name, sex=sex, cast=cast, joints=np.round(J, 5).tolist(), top=float((tall) * .1))); report.append((name, len(mesh[0]), len(mesh[-1]), round(scale, 2), round(tall * .1, 3)))
    for name, sex, age, race, skin, hair, brow, eye, cast, extra in HEADS:
        if only and name not in only: continue
        full = macro(BASE, sex, age, race); full = more(full, ALIEN[extra]) if extra else full; P, _ = merge(sex, None, full); F = FRAME[sex]; at = joint(F, 'head')
        def close(d): Q = macro(BASE, sex, age, race) * 0; Q = more(Q, d); return Q
        blink = close({f'expression/units/caucasian/eye-{s}-closure': 1 for s in ('left', 'right')}); talk = close({'expression/units/caucasian/mouth-open': .55})
        line = neck_line(F); up = (W[:, 3] + W[:, 4] > .5) & (line > CUT - .3); inner = np.zeros(NV, bool)
        keep = BODY[BT].all(1) & (((W[:, 3] + W[:, 4] > .5) & (line > CUT))[BT].any(1)); L = Layer(1024); t, u = BT[keep], BU[keep]
        sk = SKIN[skin]['material']; img = tone(tex(sk['bare'] if hair is None or 'afro' in hair else sk['diffuse']), BUV, u)
        parts = [dict(P=P, W=W, T=t, U=u, reg=REG['skin'], N=skin_normals(P), blink=blink, talk=talk, uv=L.add(BUV, u, img, 1.0, None, 1))]
        def on(file, img, reg, dense, face=True, reach=None):
            q = proxy(file, P); extra = {}
            if face:
                for k_, d in (('blink', blink), ('talk', talk)): extra[k_] = (d[q['refs']] * q['w'][..., None]).sum(1)
            parts.append(dict(P=q['P'], W=q['W'], T=q['T'], U=q['U'], reg=reg, uv=L.add(q['UV'], q['U'], img, dense, None, reg + 1), **extra))
        on('proxies/eyes_low-poly.pack', tex(EYE[eye]['material']['diffuse']), REG['eye'], .35, False)
        on(f'proxies/eyebrows_{brow}.pack', tex(f'eyebrows_{brow}.png'), REG['hair'], .8); on('proxies/eyelashes_eyelashes02.pack', tex('eyelashes_eyelashes02.png'), REG['hair'], .5)
        if hair: h = HAIR[hair]; on(h['file'], tex(h['material'].get('dye') or h['material']['diffuse']), REG['hair'], .8, False)
        im, nm, tag, scale = L.close(); mesh = assemble(parts, 0); o = turned(np.array([at]), 0)[0]; mesh[0] = mesh[0] - o
        save('head-' + name, mesh); im.save(f'{OUT}/head-{name}.png'); np.save(f'{OUT}/head-{name}-tag.npy', tag)
        meta['heads'].append(dict(name=name, sex=sex, cast=cast, bald=hair is None, race=max(race, key=race.get), eye=np.round(turned(np.array([joint(P, 'eye.L'), joint(P, 'eye.R')]), 0) - o, 5).tolist())); report.append((name, len(mesh[0]), len(mesh[-1]), round(scale, 2)))
    json.dump(meta, open(f'{OUT}/meta.json', 'w')); [print(*r) for r in report]
main()
