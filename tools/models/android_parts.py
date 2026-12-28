"""The android, piece by piece. Every solid here is modelled on the right side and mirrored where asked."""
import numpy as np
from android_sdf import *

# Bones, as in src/render/android.ts. From 27 on: eyelids, then three joints for each finger and the thumb.
B = dict(pelvis=0, spine=1, chest=2, neck=3, head=4, armR=5, foreR=6, handR=7, armL=10, foreL=11, handL=12,
         thighR=15, shinR=16, footR=17, toeR=18, thighL=19, shinL=20, footL=21, toeL=22, tail=23,
         lidUR=27, lidDR=28, lidUL=29, lidDL=30, digR=31, digL=46)
def left(b):
    if 5 <= b < 10: return b + 5
    if 15 <= b < 19: return b + 4
    if b in (27, 28): return b + 2
    if 31 <= b < 46: return b + 15
    return b
K = dict(hard=0, rubber=1, metal=2, eye=3, cloth=4, strap=5, scarf=6, glow=7)
HIP_X, HIP_Y, KNEE_Y, ANKLE, BALL = 0.092, 0.92, 0.5, 0.085, 0.085
SH = (0.17, 1.4, 0.012); UPPER, FORE, SPLAY = 0.275, 0.245, 0.62
HC = (0.0, 1.632, -0.006)
EYE = (0.0335, -0.002, -0.0635); EYE_R = 0.0205
JET = (0.108, 0.187)

class Part:
    def __init__(s, name, kind, bone, lo, hi, sdf, paint, cell=0.0025, tris=600, mirror=False, arm=False, uv=1.0):
        s.name, s.kind, s.bone, s.lo, s.hi, s.sdf, s.paint = name, K[kind], bone, lo, hi, sdf, paint
        s.cell, s.tris, s.mirror, s.arm, s.uv = cell, tris, mirror, arm, uv
PARTS = []
def add(*a, **k): PARTS.append(Part(*a, **k))
def blend(b0, b1, y0, y1):
    """Skins from bone b0 at y0 to b1 at y1."""
    return lambda x, y, z: [(b0, 1 - sstep(y0, y1, y)), (b1, sstep(y0, y1, y))]

def screws(fine, u, v, at, r=0.0026):
    """Sunk hex-socket screws. Returns the height they take off."""
    h = 0
    for (a, b) in at:
        q = hyp(u - a, v - b); an = np.arctan2(v - b, u - a + 1e-9)
        hexr = q * np.cos((an + np.pi / 6) % (np.pi / 3) - np.pi / 6)
        h = h + 0.0009 * (1 - sstep(r, r + 0.0006, q)) - 0.0006 * (1 - sstep(r * 0.72, r * 0.86, q)) + 0.0011 * (1 - sstep(r * 0.36, r * 0.48, hexr))
    return h
def screw_paint(P, u, v, at, r=0.0026, col=STEEL):
    for (a, b) in at: P.inside(hyp(u - a, v - b) - r * 0.95, col, 0.36, 0.9, coat=0)

ASH = (0.30, 0.285, 0.258)      # the greyer glaze behind, so that the back view still reads in shade
# ================================================================================= head
def H(f): return lambda x, y, z, *a: f(x, y - HC[1], z - HC[2], *a)
def skull(x, y, z):
    ax = np.abs(x)
    d = smin(egg(x, y - 0.024, z - 0.012, 0.081, 0.092, 0.100), egg(x, y + 0.036, z + 0.012, 0.062, 0.064, 0.074), 0.055)
    d = smax(d, ax - 0.0765 - 0.10 * (y - 0.02) ** 2 * 6, 0.014)      # flats at the temples
    d = smax(d, -0.0915 - y + 0.25 * np.maximum(z - 0.01, 0), 0.012)  # under the chin, rising to the nape
    return d
_fw = curve([0.062, 0.05, 0.03, 0.0, -0.03, -0.055, -0.080], [0.046, 0.060, 0.0715, 0.0735, 0.064, 0.050, 0.037])
def face_out(x, y, z):
    """Outline of the face on the unrolled head: below zero is face."""
    u = np.arctan2(x, -z) * 0.088
    return smax(smax((np.abs(u) - _fw(y)) * 0.93, y - 0.052 + 1.6 * u * u, 0.016), -0.0765 - y, 0.012)
def crest(x, z): return np.abs(x) - 0.0125 - 0.006 * sstep(-0.03, 0.09, z)

def shell(x, y, z, fine):
    d0 = skull(x, y, z); o = face_out(x, y, z); ax = np.abs(x)
    d = d0
    d = d - 0.0016 * sstep(0.0008, -0.0008, np.maximum(crest(x, z), 0.05 - y - z * 0.9))          # crest strip stands proud
    d = np.where(z < 0.045, cmax(d, -np.maximum(o, -(d0 + 0.011)), 0.0028), d)                       # face opening
    # Occipital bay.
    bay = np.maximum(rrect(x, y + 0.012, 0.036, 0.040, 0.010), 0.04 - z)
    d = cmax(d, -np.maximum(bay, -(d0 + 0.0065)), 0.0016)
    d = smax(d, -cap(x, y, z, (0, -0.125, 0.03), (0, -0.074, 0.075), 0.034, 0.024), 0.006)
    if fine:
        s1 = np.where(y > -0.04, z - 0.030 - y * 0.22, 1)                       # coronal seam, ear to ear over the crest
        s2 = np.where((z > 0.032 + y * 0.22) & (z < 0.09), y - 0.036 - z * 0.1, 1)
        s3 = np.where((z < 0.028 + y * 0.22) & (o > 0.004), y + 0.034 + 0.25 * z, 1)      # cheek line
        d = d + groove(np.minimum(np.minimum(np.abs(s1), np.abs(s2)), np.abs(s3)), 0.0016, 0.0018)
        d = d + groove(crest(x, z) + 0.004 + np.where(y + z * 0.9 < 0.056, 1, 0), 0.0008, 0.0006)
        u = np.arctan2(x, -z) * 0.088
        d = d + screws(fine, ax, z + y * 0.0, [(0.034, 0.052)], 0.0022) * (y > 0.06)
        d = d + screws(fine, np.abs(u), y, [(0.0905, -0.052), (0.083, 0.028)], 0.0020) * (z < 0.03)
    return d
def shell_paint(P):
    x, y, z = P.x, P.y - HC[1], P.z - HC[2]; P.coat[:] = 1; ax = np.abs(x); u = np.arctan2(x, -z) * 0.088
    o = face_out(x, y, z)
    cr = np.maximum(crest(x, z), 0.052 - y - z * 0.9)
    P.inside(np.maximum(cr + 0.0045, -1), CLAY, 0.42)
    P.inside(np.where(z < 0.045, np.maximum(o - 0.0022, skull(x, y, z) + 0.0022), 1), (0.02, 0.02, 0.022), 0.6, coat=0)       # wall of the opening
    bay = np.maximum(rrect(x, y + 0.012, 0.036, 0.040, 0.010), 0.04 - z); P.inside(bay, GRAPHITE, 0.55, coat=0)
    P.fill(text(np.where(z < 0.05, -u, 0), np.where(z < 0.05, y, 9), 'C-01', (-0.104, 0.026), 0.0062), INK, 0.5)
    for a, m in (((0.034, 0.052), y > 0.06),): P.fill((hyp(ax - a[0], z - a[1]) < 0.0021) * m, STEEL, 0.36, 0.9, coat=0)
    for a in ((0.0905, -0.052), (0.083, 0.028)): P.fill((hyp(np.abs(u) - a[0], y - a[1]) < 0.0019) * (z < 0.03), STEEL, 0.36, 0.9, coat=0)
add('shell', 'hard', B['head'], (-0.1, 1.53, -0.12), (0.1, 1.76, 0.12), H(shell), shell_paint, 0.0018, 1950, uv=1.35)

def eye_ax(x, y, z):
    """Socket frame: along the eye's outward axis, and round it."""
    ax = np.abs(x) - EYE[0]; q = y - EYE[1]; w = z - EYE[2]; c, s = np.cos(0.16), np.sin(0.16)
    return -(w * c) + ax * s, hyp(ax * c + w * s, q), ax * c + w * s, q
def face(x, y, z, fine):
    ax = np.abs(x); d0 = skull(x, y, z); o = face_out(x, y, z)
    f = d0 + 0.0052
    # Brow over, cheeks under, and a keel between.
    f = f - 0.0042 * np.exp(-((y - 0.0335 + 0.5 * np.maximum(ax - 0.03, 0)) / 0.0085) ** 2) * sstep(0.066, 0.045, ax)
    f = f - 0.0030 * np.exp(-((y + 0.0345) / 0.012) ** 2 - ((ax - 0.036) / 0.016) ** 2)
    f = f - 0.0026 * np.exp(-(x / 0.0085) ** 2) * sstep(-0.045, -0.02, y) * sstep(0.05, 0.02, y)
    a, r, _, _ = eye_ax(x, y, z)
    f = smax(f, -np.maximum(r - 0.0252 - 0.35 * np.maximum(a - 0.010, 0), 0.0 - a), 0.004)
    d = np.maximum(np.maximum(f, -(f + 0.02)), o + 0.0012)
    if fine:
        # A mouth that is only a seam, turned up a little at the ends.
        m = np.where(ax < 0.019, y + 0.0555 - 7.5 * x * x, 1); d = d + groove(m, 0.0013, 0.0018)
        d = d + groove(np.where((ax > 0.0215) & (y < -0.02), ax - 0.0265 - 0.35 * (y + 0.05), 1), 0.0010, 0.0011)
        d = d + groove(np.where(y > 0.040, ax - 0.017, 1), 0.0010, 0.0011)
        for i in range(3): d = d + sunk(rrect(ax - 0.0085 + 0.0, y + 0.0655 + i * 0.0, 0.0045, 0.0009, 0.0009), 0.0012) if i == 0 else d
    return d
def face_paint(P):
    x, y, z = P.x, P.y - HC[1], P.z - HC[2]; P.c[:] = (0.058, 0.058, 0.062); P.r[:] = 0.40; ax = np.abs(x)
    a, r, _, _ = eye_ax(x, y, z); P.inside(r - 0.0256, (0.012, 0.012, 0.013), 0.6)
    P.inside(np.where(ax < 0.0185, np.abs(y + 0.0555 - 7.5 * x * x) - 0.0009, 1), (0.05, 0.022, 0.014), 0.5)
    P.inside(rrect(x, y - 0.0445, 0.0055, 0.0016, 0.0016), (0.02, 0.02, 0.025), 0.15)
add('face', 'hard', B['head'], (-0.085, 1.54, -0.115), (0.085, 1.70, 0.0), H(face), face_paint, 0.0016, 1040, uv=1.5)

def bezel(x, y, z, fine):
    a, r, p, q = eye_ax(x, y, z); d = cmax(rrect(a - 0.0095, r - 0.0239, 0.0046, 0.0013, 0.0006), -1, 0.001)
    if fine: d = d + groove((np.arctan2(q, p) + 9) % (TAU / 24) * 0.0243 - 0.0032, 0.0008, 0.0008)
    return d
def bezel_paint(P): P.c[:] = DARKSTEEL; P.m[:] = 0.9; P.r[:] = 0.32
add('bezel', 'metal', B['head'], (0.0, 1.595, -0.1), (0.066, 1.665, -0.055), H(bezel), bezel_paint, 0.0011, 290, True)
def ball(x, y, z, fine): return hyp(x - EYE[0], y - EYE[1], z - EYE[2]) - EYE_R
def ball_paint(P): P.c[:] = 0.01; P.r[:] = 0.06
add('ball', 'eye', B['head'], (0.01, 1.605, -0.095), (0.06, 1.655, -0.066), H(lambda x, y, z, f: np.maximum(ball(x, y, z, f), z + 0.0635)), ball_paint, 0.0015, 240, True, uv=0.3)
def lid(up):
    def f(x, y, z, fine):
        a, q, w = x - EYE[0], y - EYE[1], z - EYE[2]; r = hyp(a, q, w); el = np.arctan2(q * up, -w)
        # Open, as modelled: edge 38 degrees up, the rest rolled away inside the brow.
        edge = (0.66 if up > 0 else 0.78) - el; back = el - 2.7
        d = np.maximum(np.maximum(np.abs(r - EYE_R - 0.0014) - 0.0009 - 0.0006 * (edge > -0.16), edge * 0.02), back * 0.02)
        return np.maximum(d, hyp(a, q) - 0.0224)
    return f
def lid_paint(P): P.c[:] = (0.20, 0.19, 0.18); P.r[:] = 0.4; P.m[:] = 0.3; P.coat[:] = 1
add('lidU', 'hard', B['lidUR'], (0.008, 1.60, -0.095), (0.06, 1.66, -0.04), H(lid(1)), lid_paint, 0.0011, 200, True)
add('lidD', 'hard', B['lidDR'], (0.008, 1.60, -0.095), (0.06, 1.66, -0.04), H(lid(-1)), lid_paint, 0.0011, 170, True)

def ear(x, y, z, fine):
    r = hyp(y + 0.004, z - 0.012); a = x - 0.0785
    d = cmax(np.abs(a) - 0.0085, r - 0.0305, 0.003); d = cmax(d, -np.maximum(r - 0.0215, 0.0025 - a), 0.0012)
    d = np.minimum(d, cmax(np.abs(a + 0.001) - 0.0085, r - 0.0125, 0.002))
    d = np.minimum(d, rbox(x - 0.0785, y + 0.004, z - 0.012, 0.0072, 0.0025, 0.026, 0.001) * 1.0)
    if fine:
        an = np.arctan2(y + 0.004, z - 0.012); d = d + groove(r - 0.026, 0.0009, 0.0009) * (a > 0.004)
        d = d + sunk(np.maximum(np.abs(((an * 9 / TAU) % 1) - 0.5) * TAU / 9 * r - 0.0016, np.abs(r - 0.0168) - 0.003), 0.0025)
        d = d + sunk(r - 0.0055, 0.001)
    return d
def ear_paint(P):
    x, y, z = P.x, P.y - HC[1], P.z - HC[2]; r = hyp(y + 0.004, z - 0.012); P.coat[:] = 1
    P.inside(r - 0.0262, CLAY, 0.42); P.inside(r - 0.0212, DARKSTEEL, 0.4, 0.85, coat=0); P.inside(r - 0.0118, STEEL, 0.3, 0.95, coat=0); P.inside(r - 0.0055, (0.3, 0.08, 0.02), 0.3, 0, 0.55, coat=0)
add('ear', 'hard', B['head'], (0.062, 1.59, -0.03), (0.092, 1.665, 0.05), H(ear), ear_paint, 0.0014, 420, True)
def aerial(x, y, z, fine):
    q = z - 0.022 - (y - 0.0) * 0.36; w = lerp(0.0085, 0.0045, sat(y / 0.115))
    d = cmax(cmax(np.abs(x + 0.0825 + y * 0.045) - lerp(0.0032, 0.0016, sat(y / 0.115)), np.abs(q) - w, 0.0015), np.abs(y - 0.055) - 0.062, 0.003)
    return np.minimum(d, cbox(x + 0.082, y - 0.004, z - 0.022, 0.0055, 0.012, 0.012, 0.002))
def aerial_paint(P):
    y = P.y - HC[1]; P.c[:] = GRAPHITE; P.r[:] = 0.45; P.inside(np.abs(y - 0.099) - 0.0055, CLAY, 0.45, coat=1)
add('aerial', 'hard', B['head'], (-0.1, 1.61, -0.01), (-0.065, 1.76, 0.085), H(aerial), aerial_paint, 0.0014, 170)
def nape(x, y, z, fine):
    d0 = skull(x, y, z); o = np.maximum(rrect(x, y + 0.012, 0.0335, 0.0375, 0.008), 0.04 - z)
    d = cmax(np.maximum(np.abs(d0 + 0.005) - 0.003, 0.0), o, 0.0015)
    if fine:
        for i in range(4): d = d + 0.0032 * sstep(0.0004, -0.0004, rrect(x, y + 0.030 - i * 0.0085, 0.0235, 0.0021, 0.002)) * sstep(-0.004, 0.0021, y + 0.030 - i * 0.0085)
        d = d + groove(y - 0.0085, 0.001, 0.001) + screws(fine, np.abs(x), y, [(0.0285, 0.0195), (0.0285, -0.0435)], 0.0020)
        d = d + sunk(rrect(x, y - 0.0165, 0.011, 0.0035, 0.0015), 0.0012)
    return d
def nape_paint(P):
    x, y = P.x, P.y - HC[1]; P.c[:] = (0.075, 0.075, 0.078); P.r[:] = 0.46
    screw_paint(P, np.abs(x), y, [(0.0285, 0.0195), (0.0285, -0.0435)], 0.0020)
    P.inside(rrect(x, y - 0.0165, 0.0095, 0.0020, 0.001), (0.6, 0.2, 0.07), 0.3, 0, 1.0)
add('nape', 'hard', B['head'], (-0.04, 1.565, 0.03), (0.04, 1.665, 0.12), H(nape), nape_paint, 0.0016, 240, uv=1.2)

# ================================================================================= neck
def neck(x, y, z, fine):
    d = cap(x, y, z, (0, 1.43, 0.012), (0, 1.585, 0.004), 0.050, 0.043)
    return d + 0.0024 * (0.5 - 0.5 * np.cos(y * TAU / 0.0125))
def neck_paint(P): P.c[:] = RUBBER; P.r[:] = 0.7
add('neck', 'rubber', blend(B['chest'], B['head'], 1.46, 1.57), (-0.06, 1.42, -0.05), (0.06, 1.6, 0.07), neck, neck_paint, 0.0024, 420, uv=0.6)
def rods(x, y, z, fine):
    ax = np.abs(x)
    d = np.minimum(cap(ax, y, z, (0.034, 1.44, 0.060), (0.030, 1.590, 0.052), 0.0042), cyl(ax, y, z, (0.034, 1.45, 0.0595), (0.032, 1.515, 0.056), 0.0082, 0.0015))
    return np.minimum(d, np.minimum(cap(ax, y, z, (0.030, 1.44, -0.036), (0.044, 1.585, -0.018), 0.0034), cyl(ax, y, z, (0.030, 1.45, -0.0355), (0.036, 1.505, -0.029), 0.0066, 0.0012)))
def rods_paint(P): P.c[:] = STEEL; P.r[:] = 0.28; P.m[:] = 0.95; P.inside(np.abs(P.y - 1.512) - 0.004, DARKSTEEL, 0.4)
add('rods', 'metal', blend(B['chest'], B['head'], 1.50, 1.56), (0.02, 1.43, -0.05), (0.052, 1.6, 0.075), rods, rods_paint, 0.0016, 200, True, uv=0.6)

# ================================================================================= trunk
TRUNK = Loft([[0.86, 0.120, 0.082, 0.086], [0.95, 0.128, 0.086, 0.092], [1.03, 0.108, 0.076, 0.076], [1.10, 0.108, 0.078, 0.074], [1.20, 0.132, 0.092, 0.086], [1.32, 0.148, 0.098, 0.092], [1.40, 0.130, 0.084, 0.086], [1.46, 0.075, 0.056, 0.066]])
def trunk(x, y, z, fine):
    d = TRUNK(x, y, z) + 0.004; w = sstep(1.18, 1.12, y) * sstep(0.95, 1.0, y)
    return smax(d + 0.0028 * w * (0.5 - 0.5 * np.cos((y + 0.02 * np.abs(x)) * TAU / 0.0155)), np.abs(y - 1.16) - 0.30, 0.01)
def trunk_paint(P): P.c[:] = RUBBER; P.r[:] = 0.72
def trunk_bone(x, y, z):
    a, b = sstep(0.98, 1.06, y), sstep(1.08, 1.17, y); return [(B['pelvis'], 1 - a), (B['spine'], a * (1 - b)), (B['chest'], a * b)]
add('trunk', 'rubber', trunk_bone, (-0.16, 0.85, -0.12), (0.16, 1.47, 0.12), trunk, trunk_paint, 0.0042, 520, uv=0.6)

CHEST = Loft([[1.09, 0.112, 0.086, 0.076, 0, 0, 2.3], [1.16, 0.128, 0.099, 0.086, 0, 0, 2.4], [1.25, 0.148, 0.112, 0.094, 0, 0, 2.5], [1.33, 0.158, 0.114, 0.098, 0, 0, 2.6], [1.39, 0.150, 0.103, 0.095, 0, 0, 2.5], [1.44, 0.116, 0.082, 0.086, 0, 0, 2.3], [1.48, 0.080, 0.064, 0.072, 0, 0, 2.1]])
CORE_Y = 1.318
def chest_y(x): return 1.135 + 0.35 * np.abs(x)      # lower edge, a shallow V
def plates(x, y, z, fine):
    ax = np.abs(x); d0 = CHEST(x, y, z); d = d0
    pec = np.maximum(np.maximum(0.030 + 0.10 * (1.30 - y) - ax, y - 1.415 + 0.35 * ax), 1.232 + 0.30 * ax - y)   # breast panels stand proud
    d = d - np.where(z < 0, 0.0035 * sstep(0.0014, -0.0014, pec), 0)
    d = cmax(d, chest_y(x) - y, 0.004); d = cmax(d, -(hyp(ax - 0.182, y - 1.392, z - 0.010) - 0.078), 0.004); d = cmax(d, y - 1.462, 0.003)
    c = hyp(x, y - CORE_Y); d = np.where(z < 0, cmax(d, -np.maximum(c - 0.0265, -(d0 + 0.009)), 0.002), d)
    if fine:
        front = z < 0
        s = np.where(front, np.minimum(np.abs(pec) , np.abs(y - 1.190 - 0.30 * ax)), np.minimum(np.abs(ax - 0.05), np.abs(y - 1.30)))
        d = d + groove(s, 0.0014, 0.0016) + groove(np.abs(z - 0.004), 0.0016, 0.002)
        d = d + np.where(front, screws(fine, ax, y, [(0.122, 1.262), (0.060, 1.398), (0.088, 1.205), (0.017, 1.262)], 0.0026), 0)
        for i in range(3): d = d + np.where(front, sunk(rrect(ax - 0.095 + 0.1 * (y - 1.3), y - 1.372 + i * 0.0085 + 0.3 * (ax - 0.09), 0.014, 0.0018, 0.0018), 0.0028), 0)
        d = d + np.where(front, sunk(rrect(x, y - 1.222, 0.0085, 0.022, 0.003), 0.0012), 0)
    return d
def plates_paint(P):
    x, y, z = P.x, P.y, P.z; ax = np.abs(x); P.coat[:] = 1; f = z < 0
    c = hyp(x, y - CORE_Y); mid = np.where(f, ax - (0.030 + 0.10 * (1.30 - y)), 1); P.inside(np.maximum(mid, 1.19 + 0.3 * ax - y), GRAPHITE, 0.42)
    P.inside(np.where(f, np.maximum(1.19 + 0.3 * ax - y, 0) * 0 + (y - 1.19 - 0.3 * ax), 1), GRAPHITE, 0.45)
    P.inside(np.where(f, c - 0.029, 1), STEEL, 0.32, 0.92, coat=0); P.inside(np.where(f, c - 0.0262, 1), (0.02, 0.02, 0.02), 0.5, 0, coat=0)
    P.inside(np.where(f & (x > 0), np.maximum(np.abs(y - 1.3445 + 0.3 * (ax - 0.09)) - 0.0022, np.abs(ax - 0.095) - 0.016), 1), CLAY, 0.42)
    screw_paint(P, np.where(f, ax, 9), y, [(0.122, 1.262), (0.060, 1.398), (0.088, 1.205), (0.017, 1.262)], 0.0026)
    P.fill(text(np.where(f, x, 9), y, 'CLAUDE', (0.094, 1.300), 0.0095), INK, 0.5)
    P.inside(np.where(f, rrect(x, y - 1.222, 0.0070, 0.0205, 0.002), 1), (0.10, 0.10, 0.105), 0.3, 0.6, coat=0)
add('plates', 'hard', B['chest'], (-0.175, 1.10, -0.13), (0.175, 1.48, 0.115), plates, plates_paint, 0.0032, 1040, uv=0.85)
def core(x, y, z, fine):
    c = hyp(x, y - CORE_Y); return np.maximum(egg(x, y - CORE_Y, z + 0.0985, 0.026, 0.026, 0.0105), -0.0 - z - 0.112)
def core_paint(P):
    k = spark(P.x, P.y - CORE_Y, 0.0195); P.c[:] = (0.04, 0.03, 0.026); P.r[:] = 0.12
    P.fill(sstep(0.004, -0.001, k) * 0.35, (0.5, 0.16, 0.06), glow=0.12); P.inside(k, (1.0, 0.52, 0.22), 0.2, 0, 0.62)
add('core', 'hard', B['chest'], (-0.028, 1.29, -0.115), (0.028, 1.346, -0.092), core, core_paint, 0.0016, 200, uv=1.2)

# Three overlapping lames over the belly.
def lames(x, y, z, fine):
    d = 9
    for i, yy in enumerate((1.128, 1.092, 1.056)):
        f = TRUNK(x, y, z) - 0.0065 - 0.12 * (yy + 0.018 - y); o = np.maximum(np.abs(y - yy - 0.28 * np.abs(x) * (1 - i * 0.25)) - 0.0205, np.abs(x) - 0.074 + 0.006 * i)
        d = np.minimum(d, cmax(np.maximum(np.maximum(f, -(f + 0.005)), z + 0.02), o, 0.0022))
    return d
def lames_paint(P):
    P.c[:] = GRAPHITE; P.r[:] = 0.44; P.coat[:] = 1
    screw_paint(P, np.abs(P.x), P.y - 0.28 * np.abs(P.x), [(0.06, 1.128), (0.056, 1.092)], 0.002)
def lames_bone(x, y, z):
    a, b = sstep(1.03, 1.07, y), sstep(1.10, 1.16, y); return [(B['pelvis'], (1 - a) * 0.6), (B['spine'], (1 - a) * 0.4 + a * (1 - b)), (B['chest'], a * b)]
add('lames', 'hard', lames_bone, (-0.085, 1.03, -0.12), (0.085, 1.175, -0.03), lames, lames_paint, 0.0022, 420, uv=0.8)

def girdle(x, y, z, fine):
    ax = np.abs(x); d = smin(egg(x, y - 0.955, z, 0.150, 0.066, 0.104), cap(x, y, z, (0, 0.93, -0.01), (0, 0.872, 0.0), 0.062, 0.046), 0.05)
    d = smax(d, -(hyp(ax - HIP_X - 0.012, y - HIP_Y + 0.022, z) - 0.081), 0.005); d = cmax(d, y - 1.0, 0.004)
    if fine: d = d + groove(np.minimum(np.abs(ax - 0.034), np.where(z < 0, np.abs(y - 0.965), 1)), 0.0014, 0.0016) + groove(np.where(ax > 0.034, np.abs(z + 0.02), 1), 0.0014, 0.0016)
    return d
def girdle_paint(P): P.coat[:] = 1; P.inside(np.abs(P.x) - 0.034, GRAPHITE, 0.45); P.inside(np.where(P.z > 0, 0.034 - np.abs(P.x) + 0.03, 1), GRAPHITE, 0.45)
add('girdle', 'hard', B['pelvis'], (-0.16, 0.82, -0.12), (0.16, 1.01, 0.12), girdle, girdle_paint, 0.0034, 560, uv=0.75)

# ================================================================================= pack
def box_pack(x, y, z, fine):
    ax = np.abs(x); top = np.maximum(0, y - 1.36)
    d = cmax(cmax(ax - 0.074 + 0.10 * np.maximum(0, 1.24 - y), np.abs(y - 1.285) - 0.150, 0.016), np.abs(z - 0.178) - 0.056 + 0.32 * top + 0.12 * np.maximum(0, 1.2 - y), 0.012)
    lid = np.maximum(rrect(x, y - 1.300, 0.046, 0.072, 0.008), 0.19 - z); d = d - 0.0045 * sstep(0.0016, -0.0016, lid)                      # raised hatch
    d = cmax(d, -np.maximum(np.abs(ax - 0.0595) - 0.0042, np.maximum(np.abs(y - 1.295) - 0.068, 0.2245 - z)), 0.001)                        # light slots
    # Handle on top.
    h = np.maximum(rrect(x, y - 1.441, 0.040, 0.018, 0.012), -rrect(x, y - 1.440, 0.031, 0.0105, 0.007)); d = np.minimum(d, cmax(h, np.abs(z - 0.158) - 0.007, 0.002))
    if fine:
        b = z > 0.19; d = d + np.where(b, groove(rrect(x, y - 1.300, 0.0485, 0.0745, 0.0095), 0.0012, 0.0014), 0)
        d = d + groove(np.where(b, 1, np.minimum(np.abs(z - 0.158), np.abs(y - 1.25))), 0.0016, 0.0018) + groove(y - 1.395 - 0 * x, 0.0013, 0.0015)
        for i in range(4): d = d + np.where(b, 0.0045 * sstep(0.0005, -0.0005, rrect(x, y - 1.206 + i * 0.0105, 0.030, 0.0026, 0.0024)) * sstep(-0.005, 0.0026, y - 1.206 + i * 0.0105), 0)
        for i in range(5): d = d + np.where(~b & (ax > 0.05), sunk(rrect(z - 0.178, y - 1.350 + i * 0.011, 0.018, 0.0024, 0.0022), 0.004), 0)
        d = d + np.where(b, screws(fine, ax, y, [(0.040, 1.366), (0.040, 1.234), (0.060, 1.383), (0.056, 1.208), (0.046, 1.158)], 0.0028), 0)
        d = d + np.where(b, sunk(rrect(x, y - 1.248, 0.013, 0.0055, 0.002), 0.002) - 0.002 * sstep(0.0004, -0.0004, rrect(x, y - 1.2465, 0.010, 0.002, 0.001)), 0)
    return d
def pack_paint(P):
    x, y, z = P.x, P.y, P.z; ax = np.abs(x); b = z > 0.19; P.coat[:] = 1; P.c[:] = (0.60, 0.55, 0.475)
    P.inside(1.215 - y + 9 * (y > 1.215) * 0, None); P.inside(y - 1.2185, GRAPHITE, 0.45)
    P.inside(np.where(b, np.abs(ax - 0.0595) - 0.0052, 1), (0.02, 0.02, 0.02), 0.6, coat=0); P.inside(np.abs(y - 1.408) - 0.0062, CLAY, 0.42)
    P.inside(np.where(y > 1.4365, -1, 1), (0.03, 0.03, 0.03), 0.65, coat=0)
    P.inside(np.where(b, spark(x, y - 1.318, 0.030), 1), CLAY, 0.42)
    P.inside(np.where(b, rrect(x, y - 1.2465, 0.0105, 0.0025, 0.001), 1), STEEL, 0.35, 0.9, coat=0)
    P.fill(text(np.where(b, x, 9), y, 'PERSEID', (-0.0, 1.2675), 0.0058), INK, 0.5)
    P.fill(text(np.where(b, x, 9), y, 'M31-07', (-0.026, 1.1585), 0.0052), (0.5, 0.46, 0.4), 0.5)
    for i in range(6): P.inside(np.where(b, np.maximum(np.abs(((-x + y) * 0.7071 - 0.8235 - i * 0.0062)) - 0.0016, rrect(x - 0.0255, y - 1.1585, 0.017, 0.0032, 0.0004)), 1), (0.62, 0.36, 0.05), 0.45)
    screw_paint(P, np.where(b, ax, 9), y, [(0.040, 1.366), (0.040, 1.234), (0.060, 1.383), (0.056, 1.208), (0.046, 1.158)], 0.0028)
add('pack', 'hard', B['chest'], (-0.085, 1.125, 0.11), (0.085, 1.465, 0.245), box_pack, pack_paint, 0.0026, 1420, uv=1.0)
def slot(x, y, z, fine): return rbox(x - 0.0595, y - 1.295, z - 0.2265, 0.0040, 0.0675, 0.0030, 0.002)
def slot_paint(P): P.c[:] = (1.0, 0.50, 0.20); P.r[:] = 0.3; P.g[:] = 0.42 * (0.75 + 0.25 * np.cos((P.y - 1.295) * 40)); P.c *= 1
add('slot', 'hard', B['chest'], (0.052, 1.22, 0.22), (0.067, 1.37, 0.232), slot, slot_paint, 0.0016, 36, True, uv=0.5)
def pad(x, y, z, fine): return smax(rbox(x, y - 1.28, z - 0.118, 0.066, 0.135, 0.020, 0.014) + 0.002 * np.cos(y * TAU / 0.03), -1 * (z * 0 + 1), 0.01)
add('pad', 'rubber', B['chest'], (-0.075, 1.13, 0.09), (0.075, 1.42, 0.145), pad, trunk_paint, 0.004, 160, uv=0.5)

def jr(x, z): return hyp(x - JET[0], z - JET[1])
def pod(x, y, z, fine):
    r = jr(x, z); a = np.arctan2(z - JET[1], x - JET[0])
    R = curve([1.150, 1.19, 1.30, 1.375, 1.405, 1.422], [0.0355, 0.0385, 0.0375, 0.0360, 0.0310, 0.0235])(y)
    d = np.maximum((r - R) * 0.95, np.abs(y - 1.286) - 0.136); d = cmax(d, y - 1.416, 0.003)
    d = np.maximum(d, -np.maximum(r - 0.0195, 1.408 - y))                                      # intake
    d = np.minimum(d, cbox(x - 0.079, y - 1.335, z - 0.180, 0.016, 0.016, 0.014, 0.004)); d = np.minimum(d, cbox(x - 0.079, y - 1.215, z - 0.180, 0.016, 0.012, 0.014, 0.004))
    if fine:
        d = d + groove(y - 1.352, 0.0014, 0.0016) + groove(y - 1.196, 0.0014, 0.0016) + np.where((y < 1.352) & (y > 1.196), groove(((a / TAU * 3 + 0.12) % 1 - 0.5) * TAU / 3 * r, 0.0012, 0.0014), 0)
        d = d + np.where((y > 1.156) & (y < 1.190), sunk(np.abs((a / TAU * 16) % 1 - 0.5) * TAU / 16 * r - 0.0038 + 9 * (np.abs(y - 1.173) > 0.010), 0.003), 0)
        d = d + np.where(np.abs(r - 0.009) < 0.03, np.where(y > 1.403, 0.002 * (np.abs((r * 260) % 1 - 0.5) < 0.25), 0), 0)
        d = d + screws(fine, ((a / TAU * 6) % 1 - 0.5) * TAU / 6 * r, y, [(0, 1.362)], 0.0022)
    return d
def pod_paint(P):
    r = jr(P.x, P.z); y = P.y; a = np.arctan2(P.z - JET[1], P.x - JET[0]); P.coat[:] = 1; P.c[:] = (0.60, 0.55, 0.475)
    P.inside(np.abs(y - 1.331) - 0.0085, CLAY, 0.42); P.inside(y - 1.196, DARKSTEEL, 0.42, 0.8, coat=0); P.inside(np.maximum(r - 0.0205, 1.400 - y), DARKSTEEL, 0.5, 0.7, coat=0)
    P.inside(0.0405 - r, GRAPHITE, 0.5, coat=0.6)
    P.inside(np.where(y < 1.352, hyp(((a / TAU * 6) % 1 - 0.5) * TAU / 6 * r, y - 1.362) - 0.0019, 1), STEEL, 0.36, 0.9, coat=0)
    # Soot off the nozzles.
    P.fill(sstep(1.24, 1.15, y + 0.02 * (noise(P.x, y * 0.3, P.z, 90, 2) - 0.5)) * 0.65, (0.03, 0.028, 0.027), 0.75)
add('pod', 'hard', B['chest'], (0.06, 1.145, 0.14), (0.152, 1.425, 0.232), pod, pod_paint, 0.0022, 580, True, uv=0.9)
def bell(x, y, z, fine):
    r = jr(x, z); R = curve([1.070, 1.095, 1.125, 1.142, 1.156], [0.0365, 0.0335, 0.0270, 0.0245, 0.0290])(y)
    d = cmax(np.abs(r - R + 0.0018) - 0.0018, np.abs(y - 1.113) - 0.044, 0.001); g = np.abs(y - 1.139); d = np.minimum(d, ring(y - 1.139, r, 0.0285, (0.0045, 0.0030), 0.001))
    if fine: a = np.arctan2(z - JET[1], x - JET[0]); d = d + np.where(y < 1.132, groove(((a / TAU * 12) % 1 - 0.5) * TAU / 12 * r, 0.0011, 0.0011), 0)
    return d
def bell_paint(P):
    t = sat((1.150 - P.y) / 0.075); P.m[:] = 0.92; P.r[:] = 0.34
    heat = np.stack([lerp(0.36, 0.17, t) + 0.10 * np.exp(-((t - 0.55) / 0.13) ** 2), lerp(0.33, 0.15, t), lerp(0.30, 0.17, t) + 0.09 * np.exp(-((t - 0.8) / 0.12) ** 2)], 1); P.c[:] = heat
    P.fill(sstep(0.0, 0.004, bell_R(P.y) - 0.0028 - jr(P.x, P.z)), (0.05, 0.045, 0.042), 0.7, 0.4)
def bell_R(y): return curve([1.070, 1.095, 1.125, 1.142, 1.156], [0.0365, 0.0335, 0.0270, 0.0245, 0.0290])(y)
add('bell', 'metal', B['chest'], (0.066, 1.065, 0.145), (0.150, 1.162, 0.229), bell, bell_paint, 0.0016, 400, True, uv=0.9)
def fire(x, y, z, fine): return puck(y - 1.1335, jr(x, z), 0.0225, 0.003, 0.001)
def fire_paint(P): P.c[:] = 0.02; P.r[:] = 0.6; P.g[:] = sstep(0.022, 0.012, jr(P.x, P.z))
add('fire', 'glow', B['chest'], (0.08, 1.128, 0.16), (0.136, 1.139, 0.214), fire, fire_paint, 0.0015, 40, True, uv=0.4)
def hose(x, y, z, fine):
    P0 = [(0.050, 1.165, 0.150), (0.088, 1.120, 0.142), (0.138, 1.122, 0.112), (0.158, 1.160, 0.062), (0.150, 1.205, 0.030)]; d = 9; t = 0
    for i in range(4): d = smin(d, cap(x, y, z, P0[i], P0[i + 1], 0.0075), 0.008) if i else cap(x, y, z, P0[0], P0[1], 0.0075)
    return d + (0.0009 * np.cos((x * 0.7 + z * 0.7 - y * 0.3) * TAU / 0.0042) if fine else 0)
def hose_paint(P): P.c[:] = (0.03, 0.029, 0.029); P.r[:] = 0.55; P.inside(np.abs(P.y - 1.187) - 0.006 + 9 * (P.z > 0.09), STEEL, 0.35, 0.9)
add('hose', 'hard', B['chest'], (0.035, 1.105, 0.015), (0.172, 1.22, 0.165), hose, hose_paint, 0.0022, 230, True, uv=0.6)

# ================================================================================= arm, hanging from the shoulder
E0 = -UPPER; WR = -(UPPER + FORE)
def upper(x, y, z, fine): return cap(x, y, z, (0, -0.02, 0), (0, -0.262, 0), 0.044, 0.034) + 0.0016 * (0.5 - 0.5 * np.cos(y * TAU / 0.013)) * sstep(-0.16, -0.19, y)
add('upper', 'rubber', B['armR'], (-0.05, -0.30, -0.05), (0.05, 0.03, 0.05), upper, trunk_paint, 0.003, 150, True, True, uv=0.55)
def clevis(x, y, z, fine):
    ax = np.abs(x); r = hyp(y - E0, z)
    d = cmax(cmax(np.abs(ax - 0.0375) - 0.0050, np.where(y > E0, np.abs(z) - 0.0185 - 0.10 * (y - E0), r - 0.0185), 0.0016), y + 0.205, 0.003)
    d = np.minimum(d, cmax(np.abs(y + 0.222) - 0.013, hyp(x, z) - 0.0425, 0.003))
    d = np.minimum(d, cyl(x, y, z, (-0.0445, E0, 0), (0.0445, E0, 0), 0.0095, 0.0012))
    if fine: d = d + groove(y + 0.222, 0.0012, 0.0012) + np.where(ax > 0.036, groove(np.abs(np.abs(z) - 0.0) - 0.008 + 9 * (y < E0 + 0.02), 0.0009, 0.0009) + sunk(hyp(y - E0, z) - 0.0045, 0.0012), 0)
    return d
def clevis_paint(P):
    P.c[:] = DARKSTEEL; P.m[:] = 0.85; P.r[:] = 0.38; r = hyp(P.y - E0, P.z); P.inside(np.where(np.abs(P.x) > 0.041, r - 0.0095, 1), STEEL, 0.26, 0.95); P.inside(np.abs(P.y + 0.222) - 0.0135, GRAPHITE, 0.45, 0.0, coat=1)
add('clevis', 'metal', B['armR'], (-0.05, -0.30, -0.05), (0.05, -0.20, 0.05), clevis, clevis_paint, 0.0018, 380, True, True, uv=0.9)
def elbow(x, y, z, fine):
    r = hyp(y - E0, z); d = cmax(np.abs(x) - 0.0315, r - 0.0262, 0.0025); d = cmax(d, -cmax(np.abs(np.abs(x) - 0.0145) - 0.0035, 0.0215 - r, 0.0005), 0.0008)
    d = smin(d, cap(x, y, z, (0, E0, 0), (0, -0.335, 0), 0.0185, 0.024), 0.006)
    d = np.minimum(d, np.minimum(cap(np.abs(x), y, z, (0.0145, E0 - 0.020, -0.022), (0.016, -0.36, -0.026), 0.0032), cap(np.abs(x), y, z, (0.0145, E0 + 0.004, 0.0245), (0.016, -0.35, 0.026), 0.0032)))
    if fine: a = np.arctan2(y - E0, z); d = d + np.where(np.abs(x) > 0.0195, 0, np.where(np.abs(x) < 0.0095, 0.0010 * (np.abs((a / TAU * 30) % 1 - 0.5) < 0.22), 0))
    return d
def elbow_paint(P): P.c[:] = STEEL; P.m[:] = 0.92; P.r[:] = 0.33; r = hyp(P.y - E0, P.z); P.inside(np.where(P.y < E0 - 0.02, -1, 1) * 1.0, RUBBER, 0.6, 0.0); P.inside(np.abs(np.abs(P.x) - 0.0145) - 0.0036, DARKSTEEL, 0.45); P.inside(np.maximum(0.030 - hyp(P.x * 0, P.z) + 0.004, P.y + 0.29) * 0 + 1, None)
add('elbow', 'metal', B['foreR'], (-0.04, -0.37, -0.04), (0.04, -0.24, 0.04), elbow, elbow_paint, 0.0018, 380, True, True, uv=0.9)

FOREARM = Loft([[-0.52, 0.029, 0.031, 0.031, 0, 0, 2.4], [-0.485, 0.0315, 0.0335, 0.0330, 0, 0, 2.5], [-0.43, 0.0375, 0.0400, 0.0400, 0, 0, 2.6], [-0.37, 0.0435, 0.0465, 0.0465, 0, 0, 2.6], [-0.32, 0.0455, 0.0480, 0.0490, 0, 0, 2.5], [-0.29, 0.0440, 0.0460, 0.0480, 0, 0, 2.4]])
def bay(y, z): return rrect(y + 0.400, z + 0.001, 0.042, 0.0135, 0.004)
def gaunt(x, y, z, fine):
    d0 = FOREARM(x, y, z); d = cmax(d0, y + 0.318 - z * 0.55, 0.004); d = cmax(d, -0.494 - y, 0.003)
    d = d - 0.002 * sstep(0.0014, -0.0014, np.abs(y + 0.470) - 0.0085)                     # cuff
    d = np.where(x > 0, cmax(d, -np.maximum(bay(y, z), -(d0 + 0.0045)), 0.0014), cmax(d, -np.maximum(rrect(y + 0.40, z, 0.060, 0.0095, 0.006), -(d0 + 0.009)), 0.0016))
    d = np.maximum(d, -(d0 + 0.013) - 9 * (y < -0.330))                                     # hollow at the elbow
    if fine:
        s = np.minimum(np.abs(y + 0.4565), np.where(y > -0.4565, np.abs(z - 0.021 - 0 * y), 1)); s = np.minimum(s, np.where((y > -0.4565) & (x > 0), np.abs(z + 0.023), 1))
        d = d + groove(s, 0.0013, 0.0015) + np.where(x > 0, screws(fine, z, y, [(0.0145, -0.352), (-0.0165, -0.352), (0.0145, -0.448), (-0.0165, -0.448)], 0.0018), 0)
        for i in range(4): d = d + np.where(x > 0, 0.0022 * sstep(0.0004, -0.0004, rrect(y + 0.418 + i * 0.0082, z + 0.001, 0.0021, 0.0100, 0.002)), 0)
        d = d + np.where(z > 0, sunk(rrect(x, y + 0.385, 0.010, 0.028, 0.004), 0.0012), 0)
    return d
def gaunt_paint(P):
    x, y, z = P.x, P.y, P.z; P.coat[:] = 1; d0 = FOREARM(x, y, z); o = x > 0
    P.inside(np.where(o, bay(y, z), 1), GRAPHITE, 0.42, coat=0); P.inside(np.where(~o, rrect(y + 0.40, z, 0.060, 0.0095, 0.006), 1), (0.03, 0.03, 0.03), 0.6, coat=0)
    P.inside(np.where(o, rrect(y + 0.378, z + 0.001, 0.0115, 0.0088, 0.0015), 1), (0.03, 0.02, 0.016), 0.12, coat=0)
    # A small readout: bars and a line, in the house colour.
    q = np.maximum(rrect(y + 0.378, z + 0.001, 0.0100, 0.0074, 0.001), np.abs((y * 330) % 1 - 0.5) / 330 - 0.0009); P.inside(np.where(o & (z + 0.001 < 0.0065 * np.sin(y * 900) * 0.5 + 0.003), q, 1), (1.0, 0.45, 0.16), 0.2, 0, 0.5)
    P.inside(np.abs(y + 0.470) - 0.0035, CLAY, 0.42); P.inside(d0 + 0.010, (0.03, 0.03, 0.03), 0.6, coat=0); P.inside(y + 0.4915, GRAPHITE, 0.5)
    P.inside(np.where(z > 0, rrect(x, y + 0.385, 0.0095, 0.0275, 0.0035), 1), GRAPHITE, 0.45)
    screw_paint(P, np.where(o, z, 9), y, [(0.0145, -0.352), (-0.0165, -0.352), (0.0145, -0.448), (-0.0165, -0.448)], 0.0018)
add('gaunt', 'hard', B['foreR'], (-0.055, -0.50, -0.055), (0.055, -0.275, 0.056), gaunt, gaunt_paint, 0.0021, 660, True, True, uv=1.25)
def wrist(x, y, z, fine):
    d = cap(x, y, z, (0, -0.47, 0), (0, -0.535, 0), 0.0235, 0.0205) + 0.0014 * (0.5 - 0.5 * np.cos(y * TAU / 0.0075))
    return np.minimum(d, cmin(cyl(x, y, z, (-0.012, -0.47, -0.020), (-0.012, -0.528, -0.020), 0.0030, 0.0005), cyl(x, y, z, (-0.012, -0.47, 0.020), (-0.012, -0.528, 0.020), 0.0030, 0.0005), 0.0005))
def wrist_paint(P): P.c[:] = RUBBER; P.r[:] = 0.6; P.inside(np.where(P.x < -0.008, np.abs(np.abs(P.z) - 0.0215) - 0.0035, 1), STEEL, 0.3, 0.9)
add('wrist', 'metal', blend(B['handR'], B['foreR'], -0.530, -0.506), (-0.03, -0.555, -0.03), (0.03, -0.465, 0.03), wrist, wrist_paint, 0.0018, 230, True, True, uv=1.0)

# ---- hand: palm faces -X, thumb towards -Z
def palm(x, y, z, fine):
    v = y - WR; hz = lerp(0.0425, 0.031, sat((v + 0.078) / 0.07))
    d = smin(rbox(x + 0.001, v + 0.044, z, 0.0115, 0.040, hz, 0.011), cap(x, v, z, (-0.006, -0.026, -0.024), (-0.010, -0.058, -0.030), 0.0125, 0.0100), 0.010)
    d = smin(d, cap(x, v, z, (-0.007, -0.030, 0.022), (-0.007, -0.062, 0.026), 0.0085), 0.010); d = smin(d, cap(x, v, z, (0, 0.004, 0), (0, -0.02, 0), 0.0195), 0.012)
    for (yy, zz) in FK: d = smax(d, -(hyp(x, v - yy - 0.001, 0) - 0.0100 + 9 * (np.abs(z - zz) > 0.0095)), 0.002)
    if fine:
        s = np.where(x < -0.004, np.minimum(np.abs(v + 0.066 - 0.25 * z), np.minimum(np.abs(hyp(v + 0.012, z + 0.045) - 0.040), np.abs(v + 0.046 + 0.35 * z) + 9 * (z < -0.004))), 1); d = d + groove(s, 0.0014, 0.0012)
    return d
FK = [(-0.086, -0.0315), (-0.090, -0.0105), (-0.086, 0.0105), (-0.078, 0.030)]      # knuckles, y from the wrist and z
FL = [(0.041, 0.025, 0.0235), (0.045, 0.028, 0.0245), (0.042, 0.026, 0.0235), (0.033, 0.020, 0.0215)]
def palm_paint(P): v = P.y - WR; P.c[:] = (0.050, 0.049, 0.050); P.r[:] = 0.60; P.inside(np.where(P.x < -0.009, -1, 1), (0.066, 0.060, 0.056), 0.74); P.c *= (0.8 + 0.4 * noise(P.x, P.y, P.z, 90, 2))[:, None]; P.inside(np.abs(v + 0.008) - 0.0022, DARKSTEEL, 0.4, 0.8)
add('palm', 'hard', B['handR'], (-0.035, -0.62, -0.05), (0.022, -0.495, 0.05), palm, palm_paint, 0.0017, 470, True, True, uv=1.45)
def back(x, y, z, fine):
    v = y - WR; hz = lerp(0.0395, 0.030, sat((v + 0.078) / 0.06)); bow = 0.0042 * (z / 0.04) ** 2
    edge = np.maximum(np.abs(z) - hz, np.maximum(v + 0.018 + 0.25 * np.abs(z), -0.0755 - 0.004 * np.cos(z * 150) + 0.0035 * (z / 0.03) ** 2 - v))
    d = cmax(np.abs(x + bow - 0.0142 + 0.03 * (v + 0.045)) - 0.0042, edge, 0.0024)
    if fine:
        d = d + groove(np.minimum(np.abs(v + 0.036 + 0.25 * np.abs(z)), np.where(v < -0.036, np.abs(np.abs(z) - 0.0205), 1)), 0.0012, 0.0014)
        d = d + screws(fine, np.abs(z), v, [(0.013, -0.028), (0.029, -0.068)], 0.0018) + sunk(rrect(v + 0.056, z, 0.0085, 0.0125, 0.002), 0.0010)
    return d
def back_paint(P):
    v = P.y - WR; P.coat[:] = 1; P.inside(rrect(v + 0.056, P.z, 0.0078, 0.0118, 0.002), GRAPHITE, 0.45); P.inside(rrect(v + 0.0505, P.z, 0.0012, 0.0105, 0.0006), CLAY, 0.42); P.inside(P.x - 0.0095, GRAPHITE, 0.5); screw_paint(P, np.abs(P.z), v, [(0.013, -0.028), (0.029, -0.068)], 0.0018)
add('back', 'hard', B['handR'], (0.0, -0.61, -0.045), (0.024, -0.53, 0.045), back, back_paint, 0.0014, 360, True, True, uv=1.6)

def phalanx(L, r0, r1, tip, plate):
    """A finger bone from its hinge at 0 down to -L: hinge barrel, dark core, pale plate on the back (+x), pad on the front."""
    def f(x, v, z, fine):
        q = hyp(x, v); w = r0 * 0.94
        end = -L + (0.0 if not tip else -0.0005)
        core = cap(x + (0.0015 if tip else 0), v, z, (0, -0.004, 0), (0, end + (r1 if tip else r1 * 1.15), 0), r0 * 0.86, r1 * (1.0 if tip else 0.84))
        d = smin(core, cmax(np.abs(z) - w, q - r0 * 0.80, 0.0008), 0.0012)
        if not tip: d = cmax(d, -(hyp(x, v + L) - r1 * 1.02), 0.0008); d = np.minimum(d, cmax(np.abs(z) - w * 0.42, hyp(x, v + L) - r1 * 0.60, 0.0004))
        lo, hi = (-L + 0.0065 if not tip else -L + 0.0035), -0.0048
        shell_ = cap(x - 0.0012, v, z, (0, 0, 0), (0, end + r1 * 0.6, 0), r0 * 1.04, r1 * 1.04)
        p = cmax(np.maximum(shell_, 0.0012 - x), np.maximum(v - hi, lo - v), 0.0012); d = np.minimum(d, p)
        if tip: d = smin(d, cap(x, v, z, (-0.0032, -0.010, 0), (-0.0030, -L + 0.009, 0), r1 * 0.80), 0.002)
        if fine:
            d = d + np.where(np.abs(z) > w * 0.8, sunk(q - r0 * 0.36, 0.0008), 0) + np.where(x > 0.002, groove(v - lo - 0.0028, 0.0007, 0.0007), 0)
            if tip: d = d + np.where(x < -0.004, 0.0005 * (0.5 + 0.5 * np.cos(v * TAU / 0.0021)), 0)
        return d
    def paint(P, x, v, z):
        q = hyp(x, v); P.c[:] = (0.05, 0.05, 0.053); P.r[:] = 0.5; P.m[:] = 0.15
        P.inside(np.maximum(q - r0 * 0.8, 0.8 * r0 * 0.94 - np.abs(z)), STEEL, 0.32, 0.92); P.inside(np.maximum(0.0014 - x, np.maximum(v + 0.0050, -L + 0.0062 - v if not tip else -L - v)), CERAMIC if plate else GRAPHITE, 0.40, 0.0, coat=1)
        if tip: P.inside(np.maximum(x + 0.0012, v + 0.006), (0.030, 0.028, 0.028), 0.78, 0)
        if tip and plate: P.inside(np.maximum(0.0015 - x, np.abs(v + L * 0.42) - 0.0012), CLAY, 0.42)
    return f, paint
def finger(j):
    y0, z0 = FK[j]; l = FL[j]; R = [(0.0092, 0.0084), (0.0086, 0.0078), (0.0079, 0.0068)] if j < 3 else [(0.0082, 0.0075), (0.0077, 0.0070), (0.0071, 0.0060)]; y = WR + y0
    for k in range(3):
        f, pt = phalanx(l[k], *R[k], k == 2, True); yk, r = y, R[k][0]
        add(f'dig{j}{k}', 'hard', B['digR'] + j * 3 + k, (-0.013, yk - l[k] - 0.003, z0 - 0.0115), (0.014, yk + 0.011, z0 + 0.0115),
            (lambda x, y, z, fine, f=f, yk=yk: f(x, y - yk, z - z0, fine)), (lambda P, pt=pt, yk=yk: pt(P, P.x, P.y - yk, P.z - z0)), 0.0011, [126, 96, 116][k], True, True, uv=1.35); y -= l[k]
for j in range(4): finger(j)
TH = np.array([-0.25, -0.84, -0.48]); TH /= np.linalg.norm(TH); TAX = np.array([0, 0.496, -0.868]); TIN = np.cross(TAX, TH); TIN /= np.linalg.norm(TIN); TAX = np.cross(TH, TIN)
def thumb():
    at = np.array([-0.006, WR - 0.026, -0.028])
    for k, (L, R) in enumerate(((0.042, (0.0108, 0.0096)), (0.032, (0.0096, 0.0086)), (0.0275, (0.0088, 0.0074)))):
        f, pt = phalanx(L, *R, k == 2, k > 0); a = at.copy()
        def loc(x, y, z, a=a): px, py, pz = x - a[0], y - a[1], z - a[2]; return -(px * TIN[0] + py * TIN[1] + pz * TIN[2]), -(px * TH[0] + py * TH[1] + pz * TH[2]), px * TAX[0] + py * TAX[1] + pz * TAX[2]
        c = a + TH * L / 2; h = np.abs(TH) * L / 2 + 0.015
        add(f'thumb{k}', 'hard', B['digR'] + 12 + k, tuple(c - h), tuple(c + h), (lambda x, y, z, fine, f=f, loc=loc: f(*loc(x, y, z), fine)), (lambda P, pt=pt, loc=loc: pt(P, *loc(P.x, P.y, P.z))), 0.0012, [140, 110, 120][k], True, True, uv=1.35); at = at + TH * L
thumb()

# ================================================================================= leg
def L_(f): return lambda x, y, z, *a: f(x - HIP_X, y, z, *a)
def lp(f): return lambda P: f(P, P.x - HIP_X, P.y, P.z)
THIGH = Loft([[0.90, 0.079, 0.080, 0.080, 0.003, 0, 2.2], [0.82, 0.0785, 0.083, 0.082, 0.003, -0.002, 2.3], [0.73, 0.071, 0.078, 0.073, 0.002, -0.003, 2.4], [0.64, 0.0585, 0.066, 0.057, 0.001, -0.003, 2.4], [0.56, 0.0505, 0.056, 0.047, 0, -0.002, 2.3]])
def ham(x, y): return np.maximum(np.abs(x) - 0.026 + 0.04 * (0.80 - y), np.abs(y - 0.715) - 0.125)
def thighcore(x, y, z, fine): return np.minimum(hyp(x, y - HIP_Y, z) - 0.064, np.maximum(THIGH(x, y, z) + 0.0135, np.maximum(y - 0.90, 0.53 - y))) + 0.0018 * (0.5 - 0.5 * np.cos(y * TAU / 0.013))
add('thighcore', 'rubber', B['thighR'], (0.02, 0.52, -0.075), (0.17, 0.99, 0.075), L_(thighcore), trunk_paint, 0.0036, 250, True, uv=0.6)
def cuisse(x, y, z, fine):
    d0 = THIGH(x, y, z); d = d0
    # A front plate stands proud, and a dark bay down the outside.
    fr = np.maximum(np.maximum(np.abs(THIGH.wrap(x, y, z, 0.07) + 0.004) - 0.052 + 0.10 * (0.8 - y), 0.640 - y), y - 0.842); d = d - 0.0035 * sstep(0.0016, -0.0016, fr)
    d = np.maximum(d, -(d0 + 0.0115)); d = cmax(d, y - 0.872 - x * 0.62 + z * 0.10, 0.004); d = cmax(d, 0.566 - y - z * 0.30, 0.0035)
    d = np.where(z > 0, cmax(d, -ham(x, y), 0.003), d)
    d = np.where(x > 0, cmax(d, -np.maximum(rrect(y - 0.735, z - 0.006, 0.046, 0.0165, 0.005), -(d0 + 0.0055)), 0.0016), d)
    if fine:
        s = np.minimum(np.abs(y - 0.622 + z * 0.3), np.where((y > 0.622) & (np.abs(x) > 0.02), np.abs(z - 0.034), 1)); s = np.minimum(s, np.abs(fr - 0.0022)); d = d + groove(s, 0.0014, 0.0017)
        u = THIGH.wrap(x, y, z, 0.07); d = d + screws(fine, np.abs(u + 0.004), y, [(0.036, 0.824), (0.024, 0.658)], 0.0026) + np.where(x > 0, screws(fine, z, y, [(0.041, 0.795), (0.040, 0.660)], 0.0024), 0)
        for i in range(5): d = d + np.where(x > 0, 0.0030 * sstep(0.0004, -0.0004, rrect(y - 0.763 + i * 0.0115, z - 0.006, 0.0028, 0.0125, 0.0025)) * sstep(-0.005, 0.003, y - 0.763 + i * 0.0115), 0)
        d = d + np.where(z < 0, sunk(rrect(u + 0.004, y - 0.752, 0.0055, 0.034, 0.0025), 0.0013), 0)
    return d
def cuisse_paint(P, x, y, z):
    P.coat[:] = 1; d0 = THIGH(x, y, z); u = THIGH.wrap(x, y, z, 0.07); o = x > 0
    P.inside(0.034 - z, ASH, 0.44); P.inside(np.where(z > 0, ham(x, y) - 0.005, 1), GRAPHITE, 0.46); band = y - 0.622 + z * 0.3
    P.inside(np.maximum(band, -(band + 0.0075)), CLAY, 0.42); P.inside(d0 + 0.0030, (0.03, 0.03, 0.032), 0.55, coat=0)
    P.inside(np.where(z < 0, rrect(u + 0.004, y - 0.752, 0.0050, 0.0335, 0.002), 1), GRAPHITE, 0.42, coat=0); P.inside(np.where(z < 0, rrect(u + 0.004, y - 0.775, 0.0050, 0.008, 0.002), 1), CLAY, 0.42)
    screw_paint(P, np.abs(u + 0.004), y, [(0.036, 0.824), (0.024, 0.658)], 0.0026); screw_paint(P, np.where(o, z, 9), y, [(0.041, 0.795), (0.040, 0.660)], 0.0024)
    # Small caution mark: a triangle, the same either way round.
    tr = np.where(o, np.maximum(0.808 - y, np.abs(z + 0.024) * 0.866 + (y - 0.808) * 0.5 - 0.0062), 1); P.inside(np.abs(tr + 0.001) - 0.0006, CLAY, 0.5)
add('cuisse', 'hard', B['thighR'], (0.0, 0.54, -0.095), (0.19, 0.935, 0.09), L_(cuisse), lp(cuisse_paint), 0.0028, 820, True, uv=0.95)
def hamrod(x, y, z, fine):
    d = np.minimum(cap(x, y, z, (0, 0.83, 0.052), (0, 0.565, 0.034), 0.0052), cyl(x, y, z, (0, 0.815, 0.0515), (0, 0.700, 0.0445), 0.0125, 0.002)); d = np.minimum(d, cyl(x, y, z, (0, 0.704, 0.0447), (0, 0.690, 0.0437), 0.0150, 0.002))
    d = np.minimum(d, cap(np.abs(x), y, z, (0.017, 0.81, 0.050), (0.015, 0.58, 0.034), 0.0030)); return d
def hamrod_paint(P): P.c[:] = STEEL; P.r[:] = 0.24; P.m[:] = 0.95; P.inside(0.6985 - P.y, (0.20, 0.195, 0.19), 0.4); P.inside(np.abs(P.y - 0.697) - 0.0075, DARKSTEEL, 0.4); P.inside(0.0125 - np.abs(P.x - HIP_X), (0.03, 0.03, 0.03), 0.55, 0)
add('hamrod', 'metal', B['thighR'], (0.065, 0.555, 0.02), (0.12, 0.84, 0.07), L_(hamrod), hamrod_paint, 0.0018, 290, True, uv=0.8)
def half(a, b): return lambda x, y, z: [(a, 0.5 + 0 * y), (b, 0.5 + 0 * y)]
def knee(x, y, z, fine):
    r = hyp(y - KNEE_Y, z); d = cmax(np.abs(x) - 0.0405, r - 0.0345, 0.003); d = cmax(d, -cmax(np.abs(np.abs(x) - 0.020) - 0.0045, 0.0275 - r, 0.0005), 0.001)
    if fine: a = np.arctan2(y - KNEE_Y, z); d = d + np.where(np.abs(x) < 0.0135, 0.0014 * (np.abs((a / TAU * 34) % 1 - 0.5) < 0.24), 0)
    return d
def knee_paint(P): P.c[:] = STEEL; P.r[:] = 0.33; P.m[:] = 0.92; P.inside(np.abs(np.abs(P.x - HIP_X) - 0.020) - 0.0048, DARKSTEEL, 0.5)
add('knee', 'metal', half(B['thighR'], B['shinR']), (0.045, 0.46, -0.04), (0.14, 0.54, 0.04), L_(knee), knee_paint, 0.0019, 320, True, uv=0.9)
def disc(x, y, z, fine):
    r = hyp(y - KNEE_Y, z); ax = np.abs(x); d = cmax(np.abs(ax - 0.0465) - 0.0065, r - 0.0325, 0.0032); d = cmax(d, -np.maximum(r - 0.0205, 0.0490 - ax), 0.0012); d = np.minimum(d, cmax(np.abs(ax - 0.0475) - 0.0055, r - 0.0095, 0.0016))
    if fine: a = np.arctan2(y - KNEE_Y, z); d = d + np.where(ax > 0.04, groove(r - 0.0265, 0.0010, 0.0010) + sunk(np.maximum(np.abs((a / TAU * 6) % 1 - 0.5) * TAU / 6 * r - 0.0022, np.abs(r - 0.0152) - 0.0022), 0.0016) + sunk(r * np.cos((a + np.pi / 6) % (np.pi / 3) - np.pi / 6) - 0.0042, 0.002), 0)
    return d
def disc_paint(P):
    r = hyp(P.y - KNEE_Y, P.z); P.coat[:] = 1; P.inside(r - 0.0268, GRAPHITE, 0.42); P.inside(r - 0.0208, DARKSTEEL, 0.4, 0.85, coat=0); P.inside(r - 0.0095, STEEL, 0.28, 0.95, coat=0); P.inside(np.abs(r - 0.0237) - 0.0012, CLAY, 0.42)
add('disc', 'hard', B['shinR'], (0.03, 0.46, -0.04), (0.155, 0.54, 0.04), L_(disc), disc_paint, 0.0018, 400, True, uv=0.9)
def cop(x, y, z, fine):
    f = egg(x, y - 0.504, z + 0.021, 0.0435, 0.062, 0.044); f = smax(f, -(z + 0.058) , 0.012)
    o = np.maximum(np.abs(x) - 0.0385 + 0.25 * np.abs(y - 0.51), np.maximum(y - 0.556 + 0.35 * np.abs(x), 0.452 - y + 0.25 * np.abs(x)))
    d = cmax(np.maximum(np.maximum(f, -(f + 0.007)), z + 0.022), o, 0.003); q = rrect(x, y - 0.500, 0.017, 0.024, 0.006)
    if fine: d = d + sunk(q, 0.0016) - 0.0014 * np.where(q < -0.002, 0.5 + 0.5 * np.cos((y + 0.4 * np.abs(x)) * TAU / 0.0075), 0) + groove(np.where(y > 0.525, np.abs(x) - 0.0, 1) * 0 + (y - 0.533 + 0.35 * np.abs(x)), 0.0012, 0.0013) + screws(fine, np.abs(x), y, [(0.026, 0.518), (0.022, 0.470)], 0.0021)
    return d
def cop_paint(P):
    x = P.x - HIP_X; P.coat[:] = 1; P.inside(rrect(x, P.y - 0.500, 0.017, 0.024, 0.006), (0.032, 0.031, 0.032), 0.75, coat=0); P.inside(P.z + 0.030 - 0.0 * x, None); screw_paint(P, np.abs(x), P.y, [(0.026, 0.518), (0.022, 0.470)], 0.0021)
add('cop', 'hard', lambda x, y, z: [(B['thighR'], 0.45 + 0 * y), (B['shinR'], 0.55 + 0 * y)], (0.045, 0.44, -0.075), (0.14, 0.565, -0.015), L_(cop), cop_paint, 0.0019, 360, True, uv=1.0)

SHIN = Loft([[0.46, 0.0500, 0.050, 0.046, 0, -0.001, 2.3], [0.40, 0.0535, 0.052, 0.061, 0, 0, 2.4], [0.33, 0.0540, 0.051, 0.068, 0.001, 0, 2.4], [0.25, 0.0470, 0.0475, 0.056, 0.001, 0.001, 2.4], [0.17, 0.0385, 0.0415, 0.0410, 0, 0.003, 2.4], [0.11, 0.0365, 0.0390, 0.0375, 0, 0.004, 2.3]])
def shincore(x, y, z, fine): return np.maximum(np.maximum(SHIN(x, y, z) + 0.013, y - 0.475), 0.10 - y)
add('shincore', 'rubber', B['shinR'], (0.045, 0.09, -0.05), (0.14, 0.48, 0.06), L_(shincore), trunk_paint, 0.0036, 120, True, uv=0.5)
def greave(x, y, z, fine):
    d0 = SHIN(x, y, z); d = d0 - 0.0035 * np.exp(-(x / 0.009) ** 2) * (z < 0) * sstep(0.12, 0.2, y)   # keel down the shin
    u = SHIN.wrap(x, y, z, 0.05); calf = np.maximum(0.055 - np.abs(u) + 0.04 * (0.35 - y), np.maximum(y - 0.405, 0.185 - y)); d = d - 0.0030 * sstep(0.0015, -0.0015, calf)
    d = np.maximum(d, -(d0 + 0.0115)); d = cmax(d, y - 0.447 + z * 0.60, 0.0035); d = cmax(d, 0.128 - y + 0.25 * z, 0.003)
    gap = np.maximum(np.abs(np.abs(u) - 0.0465 + 0.04 * (0.35 - y)) - 0.0032, np.abs(y - 0.295) - 0.10); d = cmax(d, -gap, 0.0014)
    if fine:
        d = d + groove(np.where(np.abs(u) < 0.045, np.abs(y - 0.215 - 0.6 * np.abs(x)), 1), 0.0013, 0.0015) + groove(np.abs(y - 0.158), 0.0012, 0.0014)
        for i in range(5): d = d + np.where(z > 0, 0.0035 * sstep(0.0005, -0.0005, rrect(x, y - 0.350 + i * 0.0130, 0.0185 - i * 0.0012, 0.0030, 0.0028)) * sstep(-0.0055, 0.0032, y - 0.350 + i * 0.0130), 0)
        d = d + screws(fine, np.abs(u), y, [(0.030, 0.400), (0.026, 0.182), (0.064, 0.388), (0.066, 0.205)], 0.0023)
        d = d + np.where(z < 0, sunk(np.maximum(np.abs(np.abs(x) - 0.0195) - 0.0040, np.abs(y - 0.335) - 0.030), 0.0014), 0)
    return d
def greave_paint(P, x, y, z):
    P.coat[:] = 1; u = SHIN.wrap(x, y, z, 0.05); d0 = SHIN(x, y, z)
    P.inside(np.where(np.abs(u) > 0.0465 - 0.04 * (0.35 - y), np.maximum(y - 0.409, 0.1585 - y), 1), ASH, 0.44); P.inside(np.where(z > 0, rrect(x, y - 0.324, 0.0245, 0.036, 0.006), 1), GRAPHITE, 0.46); P.inside(y - 0.1575, GRAPHITE, 0.46)
    P.inside(np.maximum(np.abs(y - 0.1625) - 0.0042, 0 * y - 1), CLAY, 0.42)
    P.inside(np.where(z < 0, np.maximum(np.abs(np.abs(x) - 0.0195) - 0.0038, np.abs(y - 0.335) - 0.0295), 1), GRAPHITE, 0.45); P.inside(d0 + 0.0032, (0.03, 0.03, 0.032), 0.55, coat=0)
    screw_paint(P, np.abs(u), y, [(0.030, 0.400), (0.026, 0.182), (0.064, 0.388), (0.066, 0.205)], 0.0023)
add('greave', 'hard', B['shinR'], (0.025, 0.105, -0.07), (0.158, 0.485, 0.085), L_(greave), lp(greave_paint), 0.0026, 740, True, uv=0.95)

# ---- ankle and boot
def anklebone(x, y, z): return [(B['shinR'], sstep(0.080, 0.125, y)), (B['footR'], 1 - sstep(0.080, 0.125, y))]
def ankle(x, y, z, fine): return cap(x, y, z, (0, 0.145, 0.003), (0, 0.070, 0.004), 0.0285, 0.0315) + 0.002 * (0.5 - 0.5 * np.cos(y * TAU / 0.0115))
add('ankle', 'rubber', anklebone, (0.05, 0.05, -0.04), (0.135, 0.165, 0.045), L_(ankle), trunk_paint, 0.0024, 200, True, uv=0.8)
def struts(x, y, z, fine):
    ax = np.abs(x); d = np.minimum(cap(ax, y, z, (0.0335, 0.150, 0.004), (0.0375, 0.075, 0.006), 0.0032), cyl(ax, y, z, (0.0335, 0.150, 0.004), (0.0355, 0.112, 0.005), 0.0062, 0.001)); d = np.minimum(d, cyl(ax, y, z, (0.030, 0.076, 0.006), (0.0445, 0.076, 0.006), 0.0090, 0.0015))
    return np.minimum(d, np.minimum(cap(x, y, z, (0, 0.150, 0.036), (0, 0.075, 0.050), 0.0034), cyl(x, y, z, (0, 0.155, 0.035), (0, 0.112, 0.043), 0.0066, 0.001)))
def struts_paint(P): P.c[:] = STEEL; P.r[:] = 0.28; P.m[:] = 0.95; P.inside(0.110 - P.y, DARKSTEEL, 0.42)
add('struts', 'metal', anklebone, (0.04, 0.06, -0.008), (0.145, 0.165, 0.062), L_(struts), struts_paint, 0.0016, 280, True, uv=0.8)
_lw = curve([0.078, 0.070, 0.050, 0.02, -0.03, -0.08, -0.115, -0.150, -0.175, -0.190], [-0.012, 0.020, 0.032, 0.0355, 0.0375, 0.0455, 0.0480, 0.0420, 0.0285, -0.012])
_lc = curve([0.07, 0.0, -0.06, -0.11, -0.19], [0.0, 0.0, 0.004, 0.005, -0.004]); _lh = curve([0.075, 0.045, 0.015, -0.015, -0.045, -0.085, -0.13, -0.165, -0.19], [0.066, 0.078, 0.086, 0.088, 0.078, 0.058, 0.0465, 0.038, 0.022])
def last(x, z): return (np.abs(x - _lc(z)) - _lw(z)) * 0.88
def upperfoot(x, y, z): return smax(last(x, z) - 0.001 + 0.55 * np.maximum(y - 0.030, 0) ** 1.25 * 1.2, (y - _lh(z)) * 0.88, 0.022)
def footw(x, y, z): t = sstep(-0.075, -0.098, z); return [(B['footR'], 1 - t), (B['toeR'], t)]
def sole(x, y, z, fine):
    d = last(x, z) - 0.0052 + 0.10 * np.abs(y - 0.02); lift = 0.012 * sstep(-0.13, -0.19, z) + 0.006 * sstep(0.055, 0.08, z)
    d = cmax(d, np.abs(y - 0.0145 - lift * 0.6) - 0.0145 + lift * 0.2, 0.003)
    if fine:
        s = np.abs((z / 0.0165) % 1 - 0.5) * 0.0165; d = d + np.where(y < 0.012, sunk(np.minimum(s - 0.0028, np.abs(x - _lc(z)) - 0.0022), 0.005), 0) + groove(y - 0.0195, 0.0012, 0.0014)
        d = d + np.where((y > 0.004) & (y < 0.0165), sunk(np.maximum(s - 0.0024, 0.0100 - y), 0.0026), 0)
    return d
def sole_paint(P): P.c[:] = (0.034, 0.032, 0.031); P.r[:] = 0.82; P.inside(np.abs(P.y - 0.0235) - 0.0028, (0.22, 0.20, 0.175), 0.7)
add('sole', 'hard', footw, (0.03, -0.004, -0.205), (0.155, 0.045, 0.092), L_(sole), sole_paint, 0.0024, 380, True, uv=0.75)
def boot(x, y, z, fine):
    d0 = upperfoot(x, y, z); d = cmax(d0 + 0.0030, 0.024 - y, 0.002)
    toe = np.maximum(z + 0.104 + 0.10 * np.maximum(y - 0.02, 0), -1); heel = np.maximum(0.018 - z + 0.45 * (y - 0.02), y - 0.071)
    inst = np.maximum(np.abs(z + 0.040 + 0.30 * (y - 0.06)) - 0.034, 0.041 - y + 0.12 * np.abs(z + 0.04))
    for o, h in ((toe, 0.0045), (heel, 0.0045), (inst, 0.0045)): d = np.minimum(d, cmax(cmax(d0 + 0.0030 - h, 0.027 - y, 0.0015), o, 0.0026))
    d = cmax(d, -(hyp(x, z - 0.004) - 0.0335 + 9 * (y < 0.066)), 0.003)
    if fine:
        d = d + np.where(inst < 0, groove(np.abs(z + 0.040 + 0.30 * (y - 0.06)) - 0.0115, 0.0013, 0.0015) + groove(np.abs(x) - 0.0160, 0.0011, 0.0012), 0) + np.where(toe < 0, groove(z + 0.122 + 0.1 * y, 0.0012, 0.0014), 0) + np.where(heel < 0, groove(y - 0.045, 0.0012, 0.0014), 0)
        flex = np.where((toe > 0.001) & (inst > 0.001) & (z < -0.06) & (z > -0.115), 0.0020 * (0.5 - 0.5 * np.cos(z * TAU / 0.0072)), 0); d = d + flex
    return d
def boot_paint(P, x, y, z):
    P.c[:] = (0.038, 0.037, 0.038); P.r[:] = 0.7; q = upperfoot(x, y, z) + 0.0020; toe = z + 0.104 + 0.10 * np.maximum(y - 0.02, 0); heel = np.maximum(0.018 - z + 0.45 * (y - 0.02), y - 0.071); inst = np.maximum(np.abs(z + 0.040 + 0.30 * (y - 0.06)) - 0.034, 0.041 - y + 0.12 * np.abs(z + 0.04))
    P.inside(toe, CERAMIC, 0.42, coat=1); P.inside(heel, CERAMIC, 0.42, coat=1); P.inside(inst, GRAPHITE, 0.42, coat=1); P.inside(np.maximum(toe, np.abs(z + 0.122 + 0.1 * y + 0.0062) - 0.0040), CLAY, 0.42); P.inside(np.maximum(inst, np.maximum(np.abs(z + 0.040 + 0.30 * (y - 0.06)) - 0.0100, np.abs(x) - 0.0145)), CERAMIC, 0.42)
add('boot', 'hard', footw, (0.035, 0.018, -0.195), (0.15, 0.095, 0.086), L_(boot), lp(boot_paint), 0.0022, 700, True, uv=0.95)

# ================================================================================= what it carries
def satchel(x, y, z, fine):
    a, b, c = x - 0.214, y - 0.925, z - 0.020
    d = smax(rbox(a, b, c, 0.0290, 0.064, 0.070, 0.012) - 0.003 * np.cos(np.clip(b, -0.06, 0.06) * 26), a * 0 - 1, 0.01); flap = np.maximum(rbox(a - 0.0025, b - 0.018, c, 0.0320, 0.049, 0.0725, 0.012), -0.030 - b + 0.010 * np.cos(c * 40))
    d = smin(d, flap, 0.0015); d = np.minimum(d, rbox(a - 0.0335, b + 0.004, c, 0.0032, 0.050, 0.0105, 0.0022))
    if fine:
        q = np.maximum(np.abs(rrect(b - 0.018, c, 0.0455, 0.0685, 0.010)) - 0.0, -0.022 - b); d = d + 0.0009 * (1 - sstep(0.0006, 0.002, np.abs(q))) * (a > 0.02) + 0.0012 * (noise(x, y, z, 60, 3) - 0.5) + groove(np.abs(a - 0.012), 0.0010, 0.0010) * (np.abs(c) > 0.066)
    return d
def leather(P, x, y, z):
    a = noise(x, y, z, 70, 3); b = noise(x, y, z, 420, 2); P.c[:] = LEATHER; P.c *= (0.7 + 0.6 * a)[:, None]; P.r[:] = 0.52 + 0.22 * b; P.coat[:] = 0
def satchel_paint(P):
    leather(P, P.x, P.y, P.z); a, b, c = P.x - 0.214, P.y - 0.925, P.z - 0.020; q = np.abs(rrect(b - 0.018, c, 0.0455, 0.0685, 0.010))
    P.fill(((np.abs(q - 0.0030) < 0.0007) & (np.sin((b + c) * 1300) > -0.2) & (a > 0.02) & (b > -0.028)) * 0.8, (0.36, 0.27, 0.16)); P.inside(np.maximum(np.abs(c) - 0.0098, 0.0325 - a), (0.055, 0.034, 0.020), 0.55)
    P.fill(sstep(0.35, 0.75, noise(P.x, P.y, P.z, 24, 3)) * 0.22, (0.19, 0.125, 0.075), 0.7)
add('satchel', 'strap', B['pelvis'], (0.175, 0.845, -0.06), (0.26, 1.0, 0.10), satchel, satchel_paint, 0.0026, 620, uv=0.85)
def clasp(x, y, z, fine):
    a, b, c = x - 0.2515, y - 0.917, z - 0.020; d = np.maximum(rbox(a, b, c, 0.0028, 0.0125, 0.0150, 0.0024), -rbox(a, b, c, 0.02, 0.0082, 0.0105, 0.002)); d = np.minimum(d, rbox(a, b, c, 0.0022, 0.0018, 0.0145, 0.0014))
    return np.minimum(d, np.maximum(rbox(x - 0.196, y - 0.995, np.abs(c) - 0.040, 0.0045, 0.022, 0.0085, 0.002), -1))
def clasp_paint(P): P.c[:] = BRASS; P.r[:] = 0.34; P.m[:] = 0.92; P.inside(0.24 - P.x, None); P.inside(P.x - 0.24, LEATHER, 0.6, 0)
add('clasp', 'metal', B['pelvis'], (0.185, 0.89, -0.035), (0.258, 1.022, 0.075), clasp, clasp_paint, 0.0016, 260, uv=0.8)
def pouch(x, y, z, fine):
    d = 9
    for zz in (-0.052, 0.012):
        a, b, c = x + 0.196, y - 0.965, z - zz - 0.012 * 0; e = rbox(a, b, c, 0.0205, 0.036, 0.0265, 0.007) - 0.0015 * np.cos(np.clip(b, -0.036, 0.036) * 45); e = smin(e, np.maximum(rbox(a + 0.0015, b - 0.016, c, 0.0225, 0.0225, 0.0280, 0.007), -1), 0.001); d = np.minimum(d, e)
    if fine: d = d + 0.0012 * (noise(x, y, z, 80, 3) - 0.5)
    return d
def pouch_paint(P): leather(P, P.x, P.y, P.z); P.c *= 0.75; q = np.minimum(hyp(P.y - 0.958, P.z + 0.052), hyp(P.y - 0.958, P.z - 0.012)); P.inside(np.where(P.x < -0.215, q - 0.0042, 1), BRASS, 0.34, 0.9)
add('pouch', 'strap', B['pelvis'], (-0.235, 0.92, -0.09), (-0.165, 1.012, 0.05), pouch, pouch_paint, 0.0024, 420, uv=0.8)

TAIL0, TAIL_SEG = (-0.168, 1.468, 0.128), 0.105
def tail_bone(x, y, z):
    t = clamp((TAIL0[1] - y) / TAIL_SEG - 0.5, 0, 3); i = np.minimum(np.floor(t), 2); f = sstep(0, 1, t - i); return [(B['tail'] + i, 1 - f), (B['tail'] + i + 1, f)]
def tail(x, y, z, fine):
    s = sat((1.49 - y) / 0.44); w = lerp(0.019, 0.043, sstep(0, 0.55, s)); u = (x - TAIL0[0]) / w
    zz = z - TAIL0[2] - 0.0100 * np.sin(u * 2.7 + s * 5) * sstep(0, 0.25, s) - 0.0045 * np.sin(u * 6.3 + s * 9 + 1) * (1 - 0.6 * s) - 0.003 * np.sin(s * 21 + u * 2)
    d = smax(smax(np.abs(zz) - 0.0042 - 0.006 * (1 - sstep(0, 0.16, s)), np.abs(x - TAIL0[0]) - w, 0.004), np.abs(y - 1.248) - 0.222, 0.003)
    fr = np.maximum(np.maximum(np.abs(((x - TAIL0[0]) / 0.0086 + 0.5) % 1 - 0.5) * 0.0086 - 0.0026 - 0.0008 * np.sin(y * 300 + np.floor(u * 5) * 2), np.maximum(np.abs(x - TAIL0[0]) - w + 0.002, np.abs(zz) - 0.0028)), np.maximum(0.988 + 0.004 * np.sin(np.floor((x - TAIL0[0]) / 0.0086 + 0.5) * 5) - y, y - 1.030))
    d = np.minimum(d, fr) * 0.75
    if fine: d = d + 0.0018 * (noise(x, y, z, 45, 3) - 0.5)
    return d
DYE = (0.42, 0.135, 0.062)
def dyed(P, x, y, z): a = noise(x, y, z, 26, 3); b = noise(x, y, z, 210, 2); P.c[:] = DYE; P.c *= (0.72 + 0.56 * a)[:, None]; P.r[:] = 0.95; P.g[:] = 1; P.fill(sstep(0.55, 0.8, b) * 0.22, (0.60, 0.25, 0.14))
def tail_paint(P):
    dyed(P, P.x, P.y, P.z); y = P.y; P.inside(np.minimum(np.abs(y - 1.075) - 0.0075, np.abs(y - 1.102) - 0.0035), (0.55, 0.45, 0.33), glow=0.0)
add('tail', 'scarf', tail_bone, (-0.225, 0.98, 0.098), (-0.112, 1.485, 0.160), tail, tail_paint, 0.0022, 640, uv=0.75)
def knot(x, y, z, fine):
    a = np.arctan2(y - 1.485, z - 0.09); d = smin(egg(x + 0.094, y - 1.497, z - 0.080, 0.030, 0.024, 0.026), cap(x, y, z, (-0.100, 1.496, 0.085), (-0.168, 1.474, 0.128), 0.019, 0.0165), 0.018)
    return d + 0.0024 * np.sin(a * 5 + x * 60) + 0.0016 * np.sin(a * 9 - x * 90) + (0.0016 * (noise(x, y, z, 60, 3) - 0.5) if fine else 0)
def knot_paint(P): dyed(P, P.x, P.y, P.z)
add('knot', 'scarf', lambda x, y, z: [(B['chest'], sstep(-0.172, -0.150, x)), (B['tail'], 1 - sstep(-0.172, -0.150, x))], (-0.195, 1.445, 0.04), (-0.055, 1.535, 0.155), knot, knot_paint, 0.003, 320, uv=0.75)

# Two loose turns round the neck, the lower one hanging in front.
def turn(x, y, z, y0, R, r, tilt, seed, fine):
    a = np.arctan2(x, -(z - 0.008)); rr = hyp(x, z - 0.008); c, s = np.cos(a), np.sin(a)
    q = rr - R - 0.004 * np.sin(a * 2 + seed); v = y - y0 - tilt * c - 0.007 * np.sin(a * 2 + seed * 1.7)
    ph = np.arctan2(v, q); n1 = noise(c * 0.1 + seed, s * 0.1, ph * 0.02, 22, 2) - 0.5; fat = r * (1 + 0.13 * np.sin(a * 3 + seed) + 0.09 * np.sin(a * 5 - seed * 2) + 0.12 * c)
    # Cloth twisted into a rope: creases run along it, winding slowly, some deep and most not.
    k = 1 - np.abs(np.sin(ph * 2.5 + a * 1.5 + n1 * 7 + seed)); k2 = 1 - np.abs(np.sin(ph * 4.5 - a * 1.0 + n1 * 11 + seed * 3))
    d = hyp(q * 1.02, v * 0.80) - fat + 0.0085 * k ** 2.2 + 0.0032 * k2 ** 2
    if fine: d = d + 0.0020 * (noise(x, y, z, 75, 3) - 0.5)
    return d * 0.8
def scarf(x, y, z, fine): return smin(turn(x, y, z, 1.496, 0.080, 0.0310, -0.022, 0.6, fine), turn(x, y, z, 1.541, 0.0655, 0.0235, -0.010, 2.4, fine), 0.005)
def scarf_paint(P): dyed(P, P.x, P.y, P.z)
def scarf_bone(x, y, z): t = 0.5 * sstep(1.505, 1.575, y); return [(B['chest'], 1 - t), (B['neck'], t)]
add('scarf', 'scarf', scarf_bone, (-0.135, 1.42, -0.135), (0.135, 1.58, 0.135), scarf, scarf_paint, 0.0026, 1500, uv=0.8)
