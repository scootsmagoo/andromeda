"""Distance fields, paint and noise for the player's android. Metres; feet at y 0; facing -Z; +X is its right.

Everything works on flat float32 arrays. A part has a coarse shape (`geo`), which becomes the mesh, and a
fine one (`full`), with its grooves, screws and louvres, which is read texel by texel when the maps are baked.
"""
import os
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import map_coordinates, gaussian_filter

F = np.float32
TAU = 2 * np.pi

# ---- arithmetic
def clamp(x, a, b): return np.minimum(np.maximum(x, a), b)
def sat(x): return clamp(x, 0.0, 1.0)
def lerp(a, b, t): return a + (b - a) * t
def sstep(a, b, x):
    t = sat((x - a) / (b - a))
    return t * t * (3 - 2 * t)
def hyp(*a):
    s = 0
    for v in a: s = s + v * v
    return np.sqrt(s)
def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25
def smax(a, b, k): return -smin(-a, -b, k)
def cmax(a, b, r):
    """Intersection with a real chamfer of width r, very slightly eased."""
    return smax(np.maximum(a, b), (a + b + r) * 0.70711, r * 0.35)
def cmin(a, b, r): return -cmax(-a, -b, r)
def curve(xs, ys):
    """Smooth monotone curve through points, flat past its ends."""
    xs = np.asarray(xs, float); ys = np.asarray(ys, float)
    if xs[0] > xs[-1]: xs, ys = xs[::-1], ys[::-1]
    f = PchipInterpolator(xs, ys); a, b = xs[0], xs[-1]
    t = np.linspace(a, b, 1024); tab = f(t)
    return lambda x: np.interp(x, t, tab).astype(F)

# ---- solids
def cap(x, y, z, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    px, py, pz = x - a[0], y - a[1], z - a[2]
    t = sat((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz))
    return hyp(px - ux * t, py - uy * t, pz - uz * t) - (ra + (rb - ra) * t)
def cyl(x, y, z, a, b, r, e=0.0015):
    """Rod with flat ends, edges eased by e."""
    a = np.asarray(a, float); b = np.asarray(b, float); L = np.linalg.norm(b - a); u = (b - a) / L
    px, py, pz = x - a[0], y - a[1], z - a[2]
    t = px * u[0] + py * u[1] + pz * u[2]
    q = hyp(px - u[0] * t, py - u[1] * t, pz - u[2] * t)
    return puck(t - L / 2, q, r, L / 2, e)
def egg(x, y, z, rx, ry, rz):
    a = hyp(x / rx, y / ry, z / rz); b = hyp(x / (rx * rx), y / (ry * ry), z / (rz * rz))
    return a * (a - 1) / np.maximum(b, 1e-6)
def rbox(x, y, z, hx, hy, hz, r):
    qx, qy, qz = np.abs(x) - hx + r, np.abs(y) - hy + r, np.abs(z) - hz + r
    return hyp(np.maximum(qx, 0), np.maximum(qy, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(np.maximum(qx, qy), qz), 0) - r
def cbox(x, y, z, hx, hy, hz, c):
    """Box with chamfered edges."""
    return cmax(cmax(np.abs(x) - hx, np.abs(y) - hy, c), np.abs(z) - hz, c)
def rrect(x, y, hx, hy, r):
    qx, qy = np.abs(x) - hx + r, np.abs(y) - hy + r
    return hyp(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
def puck(a, r, R, h, e):
    qa, qr = np.abs(a) - h + e, r - R + e
    return hyp(np.maximum(qa, 0), np.maximum(qr, 0)) + np.minimum(np.maximum(qa, qr), 0) - e
def ring(a, r, R, w, e):
    """Square-ish ring: along its axis a, distance from it r."""
    return rrect(a, r - R, w[0], w[1], e)
def poly(x, y, pts):
    """Signed distance to a closed outline."""
    pts = np.asarray(pts, float); d = np.full(x.shape, 1e9, F); s = np.ones(x.shape, F); n = len(pts)
    for i in range(n):
        ax, ay = pts[i]; bx, by = pts[i - 1]
        ex, ey = bx - ax, by - ay; wx, wy = x - ax, y - ay
        t = sat((wx * ex + wy * ey) / (ex * ex + ey * ey)); d = np.minimum(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
        c1, c2, c3 = y >= ay, y < by, ex * wy > ey * wx
        s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
    return s * np.sqrt(d)
class Loft:
    """Upright body of changing section. Rows: y, half width, front depth, back depth, centre x, centre z, squareness."""
    def __init__(self, rows):
        r = np.asarray([list(q) + [0, 0, 2][len(q) - 4:] if len(q) < 7 else q for q in rows], float)
        self.f = [curve(r[:, 0], r[:, i]) for i in range(1, 7)]
    def __call__(self, x, y, z):
        w, fr, bk, cx, cz, e = (g(y) for g in self.f)
        px, pz = x - cx, z - cz; rz = np.where(pz < 0, fr, bk)
        q = hyp(px, pz); k = (np.power(np.abs(px) / w + 1e-6, e) + np.power(np.abs(pz) / rz + 1e-6, e)) ** (1 / e)
        return np.where(q < 1e-4, -np.minimum(w, rz), q * (1 - 1 / np.maximum(k, 1e-3))).clip(-0.2, 9)
    def wrap(self, x, y, z, R):
        """Way round the limb from the front, metres on a drum of radius R; positive outwards."""
        return np.arctan2(x - self.f[3](y), -(z - self.f[4](y))) * R

# ---- fine work, as height to take off (positive) or put on
def groove(s, w=0.0012, depth=0.0014, e=0.0007):
    return depth * (1 - sstep(w / 2, w / 2 + e, np.abs(s)))
def sunk(o, depth, e=0.0008):
    """Everything inside outline o (below zero) goes down by depth."""
    return depth * sstep(e / 2, -e / 2, o)

# ---- noise
_rng = np.random.default_rng(71)
_N = _rng.random((64, 64, 64)).astype(F)
def noise(x, y, z, f, o=1):
    """Tiling value noise, 0..1, f cycles a metre, o octaves."""
    s = 0; k = 1.0; t = 0
    for i in range(o):
        c = np.stack([np.ravel(x) * f + 7.3 * i, np.ravel(y) * f + 3.1 * i, np.ravel(z) * f + 11.7 * i])
        s = s + k * map_coordinates(_N, c, order=1, mode='grid-wrap').reshape(np.shape(x)); t += k; k *= 0.5; f *= 2.03
    return (s / t).astype(F)

# ---- decals
_ART = {}
def _font(px):
    from PIL import ImageFont
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSansNarrow-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'):
        if os.path.exists(p): return ImageFont.truetype(p, px)
    return ImageFont.load_default(px)
def text(u, v, s, at, h, turn=0.0):
    """Stencil lettering of height h centred at `at` in (u, v); returns coverage."""
    if s not in _ART:
        from PIL import Image, ImageDraw
        f = _font(64); b = f.getbbox(s); im = Image.new('L', (b[2] - b[0] + 16, b[3] - b[1] + 16)); ImageDraw.Draw(im).text((8 - b[0], 8 - b[1]), s, 255, f)
        _ART[s] = (np.asarray(im, F) / 255, b[3] - b[1])
    im, px = _ART[s]; k = px / h; c, q = np.cos(turn), np.sin(turn); a, b = u - at[0], v - at[1]
    return map_coordinates(im, [np.ravel(-(b * c - a * q) * k + im.shape[0] / 2), np.ravel((a * c + b * q) * k + im.shape[1] / 2)], order=1, cval=0).reshape(np.shape(u))
def spark(u, v, r=0.03, n=11):
    """Claude's hand-cut spark; below zero inside."""
    q = hyp(u, v); s = TAU / n; a = np.arctan2(u, v); i = np.round(a / s); da = a - i * s
    return np.maximum(np.abs(np.sin(da) * q) - lerp(0.17, 0.09, sat(q / r)) * r, q - r * (0.93 + 0.12 * np.sin(i * 4.3)))

# ---- paint
def lin(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return tuple(np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4))
CERAMIC = (0.62, 0.575, 0.505); GRAPHITE = (0.052, 0.053, 0.057); CLAY = lin('#d97757'); STEEL = (0.42, 0.41, 0.39); DARKSTEEL = (0.16, 0.155, 0.15)
RUBBER = (0.022, 0.0215, 0.022); FACE = (0.026, 0.027, 0.030); BRASS = (0.52, 0.36, 0.17); INK = (0.045, 0.045, 0.05); LEATHER = (0.10, 0.062, 0.036)
AA = 0.0004
class Paint:
    """Colour, roughness, metalness and glow at each texel, laid on in coats."""
    def __init__(s, x, y, z, base=CERAMIC, rough=0.38, metal=0.0):
        n = x.shape[0]; s.x, s.y, s.z = x, y, z
        s.c = np.empty((n, 3), F); s.c[:] = base; s.r = np.full(n, rough, F); s.m = np.full(n, metal, F); s.g = np.zeros(n, F)
        s.worn = np.ones(n, F)  # how readily the coat wears through
        s.coat = np.zeros(n, F)  # 1 where there is a pale or painted coat over something darker
    def fill(s, k, col=None, rough=None, metal=None, glow=None, coat=None):
        k = np.asarray(k, F)
        if col is not None: s.c += (np.asarray(col, F) - s.c) * k[:, None]
        for a, v in (('r', rough), ('m', metal), ('g', glow), ('coat', coat)):
            if v is not None: q = getattr(s, a); q += (v - q) * k
        return s
    def inside(s, o, col=None, rough=None, metal=None, glow=None, coat=None, aa=AA):
        """Paints where outline o is below zero."""
        return s.fill(sstep(aa, -aa, o), col, rough, metal, glow, coat)
