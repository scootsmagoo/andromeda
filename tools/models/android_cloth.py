"""What the android wears: a jacket and a scarf, let fall by Blender's cloth solver, and the webbing over them."""
import numpy as np, os
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from skimage.measure import marching_cubes
from android_sdf import *
import android_parts as AP
from android_parts import B, SH, SPLAY, HIP_X, TRUNK, CHEST

CS, SS = np.cos(SPLAY), np.sin(SPLAY)
def armx(x, y): return (x - SH[0]) * CS + (y - SH[1]) * SS
def army(x, y): return -(x - SH[0]) * SS + (y - SH[1]) * CS

# ---- pattern
COAT = Loft([[0.86, 0.186, 0.146, 0.150, 0, 0, 2.2], [0.94, 0.178, 0.138, 0.142, 0, 0, 2.2], [1.02, 0.155, 0.124, 0.124, 0, 0, 2.2], [1.12, 0.166, 0.130, 0.124, 0, 0, 2.3], [1.25, 0.178, 0.140, 0.126, 0, 0, 2.4], [1.34, 0.176, 0.136, 0.124, 0, 0, 2.4], [1.42, 0.150, 0.108, 0.114, 0, 0, 2.3], [1.47, 0.100, 0.090, 0.098, 0, 0, 2.1], [1.56, 0.104, 0.092, 0.108, 0, 0, 2.0]])
CUFF, HEM, TOP = -0.222, 0.895, 1.525
def sleeve(x, y, z): return cap(armx(x, y), army(x, y), z - SH[2], (-0.01, 0.0, 0), (0.001, -0.26, 0), 0.0630, 0.0560)
def pattern(x0, y, z, fine=False):
    x = np.abs(x0); sh = cap(x, y, z, (0.055, 1.432, 0.008), (SH[0] - 0.012, SH[1] - 0.006, SH[2]), 0.054, 0.061)
    return smin(smin(COAT(x, y, z), sh, 0.05), sleeve(x, y, z), 0.028)
gape = curve([0.86, 0.97, 1.02, 1.10, 1.30, 1.42, 1.54], [0.062, 0.046, 0.040, 0.044, 0.062, 0.074, 0.096])

def surface(f, lo, hi, c, keep):
    ax = [np.arange(l, h + c, c, dtype=F) for l, h in zip(lo, hi)]; g = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    v, t, _, _ = marching_cubes(f(*g.T).reshape([len(a) for a in ax]), 0, spacing=(c, c, c)); v = (v + [a[0] for a in ax]).astype(F)
    k = keep(*v.T); t = t[k[t].all(1)]; u, i = np.unique(t, return_inverse=True); return v[u], i.reshape(-1, 3)
def relax(v, t, n, f=None, hold=None):
    """Evens the triangles out while staying on the surface."""
    e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0); deg = np.bincount(e.ravel(), minlength=len(v))[:, None]
    ec, cnt = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0, return_counts=True); rim = np.zeros(len(v), bool); rim[ec[cnt == 1].ravel()] = True
    for _ in range(n):
        s = np.zeros_like(v); np.add.at(s, e[:, 0], v[e[:, 1]]); np.add.at(s, e[:, 1], v[e[:, 0]]); w = v + 0.5 * (s / deg - v); w[rim] = v[rim]
        if f is not None:
            d = f(*w.T); g = np.stack([f(*(w + h).T) - f(*(w - h).T) for h in np.eye(3, dtype=F) * 0.002], 1) / 0.004; w = w - (d / (g * g).sum(1).clip(0.2))[:, None] * g
        v = w.astype(F)
    return v, rim
def ease(v, t, n):
    """Irons out what is smaller than canvas would bother with, without shrinking it."""
    e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0); deg = np.bincount(e.ravel(), minlength=len(v))[:, None]
    for i in range(n):
        for k in (0.55, -0.40): s = np.zeros_like(v); np.add.at(s, e[:, 0], v[e[:, 1]]); np.add.at(s, e[:, 1], v[e[:, 0]]); v = (v + k * (s / deg - v)).astype(F)
    return v
def outward(v, t, f):
    c = v[t].mean(1); n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    return t if np.mean(f(*(c + n * 0.003).T) - f(*c.T)) > 0 else t[:, ::-1]

def obj(name, v, t):
    me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], t.tolist()); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob
def read(ob):
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); ev.calc_loop_triangles(); v = np.empty(len(ev.vertices) * 3, F); ev.vertices.foreach_get('co', v); t = np.empty(len(ev.loop_triangles) * 3, np.int32); ev.loop_triangles.foreach_get('vertices', t); return v.reshape(-1, 3), t.reshape(-1, 3)
def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)

def drape(v, t, pin, body, frames, grow, selfd=0.0, bend=0.6, mass=0.25, tens=14, name='cloth'):
    """Lets v, t fall over `body` (points, triangles). `pin` 0..1 holds points where they were cut."""
    clear(); sc = bpy.context.scene; sc.gravity = (0, -9.81, 0); sc.frame_start, sc.frame_end = 1, frames
    co = obj('body', *body); co.modifiers.new('c', 'COLLISION'); co.collision.thickness_outer = 0.0035; co.collision.cloth_friction = 12; co.collision.damping = 0.6
    ob = obj(name, v, t); g = ob.vertex_groups.new(name='pin')
    for i in np.nonzero(pin > 0.01)[0]: g.add([int(i)], float(pin[i]), 'REPLACE')
    m = ob.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 8; s.mass = mass; s.tension_stiffness = s.compression_stiffness = tens; s.shear_stiffness = 6; s.bending_stiffness = bend; s.air_damping = 3; s.tension_damping = s.compression_damping = 12; s.bending_damping = 0.6
    s.vertex_group_mass = 'pin'; s.pin_stiffness = 1.0; s.shrink_min = -grow; m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    c = m.collision_settings; c.use_collision = True; c.distance_min = 0.0035; c.collision_quality = 3; c.use_self_collision = selfd > 0; c.self_distance_min = max(selfd, 0.001)
    import time; t0 = time.time()
    for f in range(1, frames + 1):
        sc.frame_set(f)
        if f % 10 == 0: print(f'  {name} {f}/{frames} {time.time() - t0:.0f}s', flush=True)
    w, _ = read(ob); clear(); return w

def solid_mesh(f, lo, hi, c):
    v, t = surface(f, lo, hi, c, lambda x, y, z: x > -9); return v, outward(v, t, f)
def refine(v, t, r, levels):
    """Loop subdivision by Blender, carrying the rest pattern along. Returns fine points, triangles and their pattern coordinates."""
    out = []
    for p in (v, r):
        clear(); ob = obj('m', p, t); m = ob.modifiers.new('s', 'SUBSURF'); m.levels = levels; m.subdivision_type = 'CATMULL_CLARK'; m.boundary_smooth = 'PRESERVE_CORNERS'; w, k = read(ob); out.append(w)
    clear(); return out[0], k, out[1]
def vnormals(v, t):
    n = np.zeros_like(v); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for i in range(3): np.add.at(n, t[:, i], fn)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)

class Cloth:
    """A fine cloth surface to bake from: nearest points give place, normal and where on the pattern we are."""
    def __init__(s, v, t, rest, bump, thick):
        n = vnormals(v, t); s.v = v + n * bump(rest, v)[:, None]; s.n = vnormals(s.v, t); s.rest = rest; s.tree = cKDTree(s.v); s.t = t; s.thick = thick
        # Creases and ridges: how far a point stands off the mean of its neighbourhood.
        _, i = s.tree.query(s.v[::1], k=24, workers=3); far = s.v[i[:, 8:]].mean(1); s.bend = clamp(((s.v - far) * s.n).sum(1) / 0.0009, -1, 1).astype(F)
    def at(s, p, n):
        d, i = s.tree.query(p, k=6, workers=1); w = 1 / (d * d + 2e-7); w /= w.sum(1, keepdims=True); g = lambda a: (a[i] * w[..., None]).sum(1) if a.ndim > 1 else (a[i] * w).sum(1)
        q, m, r, b = g(s.v), g(s.n), g(s.rest), g(s.bend); m = m / (np.linalg.norm(m, axis=1, keepdims=True) + 1e-9); flip = (m * n).sum(1) < 0; m[flip] *= -1; return q.astype(F), m.astype(F), r.astype(F), b.astype(F), flip
    def shadow(s):
        lo, hi = s.v.min(0) - 0.006, s.v.max(0) + 0.006; s.near = cKDTree(s.v[::8])
        class Q: pass
        q = Q(); q.lo, q.hi, q.arm, q.mirror = lo, hi, False, False; q.sdf = lambda x, y, z, fine=False: (np.minimum(s.near.query(np.stack([x, y, z], 1), workers=3, eps=0.3, distance_upper_bound=0.06)[0], 0.06) - s.thick).astype(F); return q

def shell(v, t, thick, turn):
    """Gives a sheet an edge and an inside, the inside only as deep as `turn` from the rim."""
    n = vnormals(v, t); e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); key = np.sort(e, 1); _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True); be = e[cnt[inv.ravel()] == 1]
    rim = np.unique(be); d, _ = cKDTree(v[rim]).query(v); inn = t[(d[t] < turn).any(1)][:, ::-1] + len(v); a, b = be[:, 0], be[:, 1]; N = len(v)
    q = np.concatenate([np.stack([b, a, a + N], 1), np.stack([b, a + N, b + N], 1)]); T = np.concatenate([t, inn, q]); V = np.concatenate([v, v - n * thick]); u, i = np.unique(T, return_inverse=True); return V[u].astype(F), i.reshape(-1, 3), np.concatenate([np.zeros(len(t), int), np.ones(len(inn), int), np.zeros(len(q), int)])

# ================================================================================= jacket
def coat_bone(x, y, z):
    ax = np.abs(x); tor = COAT(ax, y, z); a = sstep(-0.018, 0.034, np.minimum(tor, cap(ax, y, z, (0.055, 1.432, 0.008), (0.13, 1.41, SH[2]), 0.054, 0.058)) - sleeve(ax, y, z)) * sstep(1.02, 1.14, y)
    p, c = sstep(1.06, 0.97, y), sstep(1.07, 1.20, y); leg = 0.36 * sstep(0.95, 0.87, y) * sstep(0.0, 0.07, ax); r = x >= 0
    return [(np.where(p > 0, B['pelvis'], B['chest']), (1 - a) * np.where(p > 0, p - leg, c)), (B['spine'] + 0 * x, (1 - a) * np.where(p > 0, 1 - p, 1 - c)), (np.where(r, B['armR'], B['armL']), a), (np.where(r, B['thighR'], B['thighL']), np.where(p > 0, leg, 0))]
def pockets(x, y):
    ax = np.abs(x); return np.minimum(rrect(ax - 0.112, y - 1.262, 0.036, 0.040, 0.007), rrect(ax - 0.122, y - 0.955, 0.036, 0.036, 0.007))
def coat_seams(x, y, z):
    ax = np.abs(x); ay = army(ax, y); arm = (sleeve(ax, y, z) < COAT(ax, y, z)) & (ay < 0.02); f = z < 0
    s = np.where(arm, np.minimum(np.abs(ay - CUFF - 0.030), np.abs(ay - 0.012)), 1)
    body = np.minimum(np.where(f, np.abs(ax - gape(y) - 0.016), 1), np.minimum(np.abs(y - HEM - 0.020), np.minimum(np.abs(y - np.where(f, 1.352, 1.372) + 0.14 * ax), np.where(y < 1.33, np.abs(z - 0.01), 1))))
    body = np.minimum(body, np.where(~f & (y < 1.352), np.abs(ax - 0.092 - 0.05 * (1.3 - y)), 1)); return np.where(arm, s, body), arm
def coat_bump(r, v):
    x, y, z = r.T; s, arm = coat_seams(x, y, z); f = (z < 0) & ~arm; q = np.where(f, pockets(x, y), 1); ax = np.abs(x); ay = army(ax, y)
    h = 0.0024 * sstep(0.0012, -0.0022, q)
    flap = np.where(f, np.maximum(q, np.where(y > 1.1, 1.286 - y + 0.25 * np.abs(ax - 0.112) * -1, 0.976 - y - 0.25 * np.abs(ax - 0.122))), 1); h += 0.0026 * sstep(0.0010, -0.0016, flap)
    h -= 0.0016 * (1 - sstep(0.0008, 0.0028, np.abs(s))); h += 0.0011 * np.exp(-((np.abs(s) - 0.0055) / 0.003) ** 2)
    pk = (noise(x, y, z, 95, 2) - 0.5) * np.exp(-(np.abs(s) / 0.010) ** 2) * 0.0022; h += pk                              # puckers where it was sewn
    h += np.where(arm, 0.0045 * sstep(CUFF + 0.030, CUFF + 0.026, ay), 0) + 0.0016 * sstep(HEM + 0.020, HEM + 0.016, y) * ~arm
    return (h + (noise(x, y, z, 38, 3) - 0.5) * 0.0018).astype(F)
CANVAS = (0.150, 0.133, 0.086)
def coat_paint(P, r, bend, inside):
    x, y, z = r.T; s, arm = coat_seams(x, y, z); a = noise(x, y, z, 30, 3); b = noise(x, y, z, 170, 2); f = (z < 0) & ~arm; ax = np.abs(x); ay = army(ax, y)
    P.c[:] = CANVAS; P.c *= (0.80 + 0.42 * a)[:, None]; P.r[:] = 0.90; P.g[:] = 1.0            # glow holds "this is dyed cloth" for the shader
    P.fill(sat(bend * 0.9 + (b - 0.45) * 0.7) * 0.42, (0.29, 0.262, 0.185)); P.fill(sat(-bend) * 0.45, (0.070, 0.060, 0.040))
    q = np.where(f, pockets(x, y), 1); near = np.minimum(np.abs(s), np.where(f, np.abs(q), 1)); P.fill((1 - sstep(0.0006, 0.0022, near)) * 0.55, (0.045, 0.038, 0.026))
    P.fill(np.exp(-((near - 0.007) / 0.0045) ** 2) * sat(b * 1.8 - 0.55) * 0.35, (0.31, 0.28, 0.20))
    st = (np.abs(np.abs(near) - 0.0048) < 0.00085) & (np.sin((x + y * 1.3 + z) * 1500) > -0.15); P.fill(st * 0.75, (0.36, 0.30, 0.20))
    cuff = arm & (ay < CUFF + 0.028); P.fill(cuff * 0.9, lin('#b4552f'), 0.93, glow=0.0); P.fill(inside * 0.92, (0.135, 0.050, 0.026), 0.93, glow=0.0)
    P.fill(sstep(0.99, 0.88, y) * sat(a * 1.5 - 0.35) * 0.30, (0.095, 0.078, 0.055))

def items(A):
    work = os.path.splitext(A.cache)[0] + '-cloth.npz' if A.cache else ''; kept = dict(np.load(work)) if work and os.path.exists(work) else {}
    redo = lambda k: k not in kept or any(k.startswith(o) for o in A.re.split(',') if o)
    parts = {p.name: p for p in AP.PARTS}
    def solid(names):
        def f(x, y, z):
            d = np.full(x.shape, 9, F)
            for n in names:
                p = parts[n]; ax = np.abs(x) if p.mirror else x; X, Y, Z = (armx(ax, y), army(ax, y), z - SH[2]) if p.arm else (ax, y, z); q = np.stack([X, Y, Z], 1); lo, hi = np.array(p.lo, F), np.array(p.hi, F); c = clamp(q, lo, hi); d = np.minimum(d, p.sdf(*c.T, False) + np.linalg.norm(q - c, axis=1))
            return d
        return f
    # ---- jacket
    if redo('coat'):
        lo, hi = (-0.42, HEM - 0.03, -0.18), (0.42, TOP + 0.03, 0.19)
        def keep(x, y, z):
            ax = np.abs(x); arm = (sleeve(ax, y, z) < COAT(ax, y, z) - 0.004) & (ax > 0.2); return np.where(arm, army(ax, y) > CUFF, (y > HEM) & (y < TOP - 0.012 * (z < 0)) & ((z > 0) | (ax > gape(y))))
        v, t = surface(pattern, lo, hi, 0.0085, keep); t = outward(v, t, pattern); v, rim = relax(v, t, 30, pattern)
        x, y, z = v.T; ax = np.abs(x); ay = army(ax, y); arm = (sleeve(ax, y, z) < COAT(ax, y, z)) & (ay < 0.02)
        pin = np.maximum(np.where(arm, sstep(CUFF + 0.022, CUFF + 0.006, ay), 0), np.maximum(np.exp(-((y - 1.02) / 0.012) ** 2) * ~arm, sstep(TOP - 0.05, TOP - 0.02, y)))
        pin = np.maximum(pin, 0.35 * np.exp(-((ax - gape(y)) / 0.008) ** 2) * (z < 0) * ~arm); pin = np.maximum(pin, sstep(0.105, 0.120, z) * (ax < 0.07) * sstep(1.12, 1.16, y) * 0.9)
        body = solid_mesh(solid(['trunk', 'plates', 'girdle', 'upper', 'thighcore', 'cuisse', 'neck']), (-0.36, 0.66, -0.15), (0.36, 1.50, 0.15), 0.0085)
        w = drape(v, t, pin.clip(0, 1), body, 46, 0.034, selfd=0.004, bend=5.0, tens=25); kept['coat.v'], kept['coat.t'], kept['coat.r'], kept['coat'] = w, t, v, 1
        if work: np.savez(work, **kept)
    v, t, r = kept['coat.v'], kept['coat.t'], kept['coat.r']; v = ease(v, t, 5); fv, ft, fr = refine(v, t, r, 2)
    coat = Cloth(fv, ft, fr, coat_bump, 0.003); print(f'jacket: {len(v)} points simulated, {len(fv)} to bake from', flush=True)
    import android as main
    lv, lt = main.thin(fv, ft, 3300); lv, lt, ins = shell(lv, lt, 0.0042, 0.030); cr = coat.at(lv[lt].mean(1), np.ones((len(lt), 3), F))[2]; ax = np.abs(cr[:, 0]); sl = sleeve(ax, cr[:, 1], cr[:, 2]) < COAT(ax, cr[:, 1], cr[:, 2]) - 0.004
    chart = ins * 20 + np.where(sl, 4 + 2 * (cr[:, 2] > SH[2]) + (cr[:, 0] > 0), np.where(cr[:, 2] > 0.01, 1, 2 + (cr[:, 0] > 0)))
    def coat_bake(p, n, _):
        q, m, r, b, flip = coat.at(p, n); P = Paint(*q.T); coat_paint(P, r, b, flip.astype(F)); P.edge, P.hollow = sat(b), sat(-b) * 0.6; return q, m, P
    out = [dict(name='coat', part=None, kind=4, v=lv, f=lt, n=main.smooth_normals(lv, lt), uv=0.85, mirror=False, arm=False, bone=coat_bone, bake=coat_bake, shadow=coat.shadow(), chart=chart)]
    # ---- scarf
    if redo('scarf'):
        nu, nv = 76, 19; U, H = np.meshgrid(np.arange(nu) / nu * TAU, np.arange(nv) / (nv - 1), indexing='ij'); rnd = np.random.default_rng(5)
        R = lerp(0.132, 0.077, H ** 0.8) + 0.008 * np.sin(H * 13 + 1.6 * np.sin(U + 0.7)) + 0.004 * np.sin(U * 3 + H * 5); Y = 1.470 + 0.118 * H - 0.012 * np.cos(U) * (1 - H) + 0.006 * np.sin(U * 2 + 1) - 0.010 * np.cos(U)
        sv = np.stack([np.sin(U) * R, Y, -np.cos(U) * R * 1.02 + 0.010], -1).reshape(-1, 3).astype(F); i = np.arange(nu)[:, None] * nv + np.arange(nv - 1)[None]; j = (np.arange(nu)[:, None] + 1) % nu * nv + np.arange(nv - 1)[None]
        st = np.concatenate([np.stack([i, i + 1, j + 1], -1).reshape(-1, 3), np.stack([i, j + 1, j], -1).reshape(-1, 3)]); st = outward(sv, st, lambda x, y, z: hyp(x, z - 0.01))
        # The jacket as it fell, the neck, and the head it must stay under.
        near = solid(['neck', 'shell']); b1 = solid_mesh(lambda x, y, z: np.minimum(near(x, y, z), np.maximum(pattern(x, y, z) - 0.004, y - 1.47)), (-0.24, 1.33, -0.16), (0.24, 1.63, 0.16), 0.010)
        w = drape(sv, st, 0.10 * sstep(0.86, 1.0, H.ravel()), b1, 44, 0.05, selfd=0.012, bend=3.5, mass=0.5, tens=10, name='scarf'); kept['scarf.v'], kept['scarf.t'], kept['scarf.r'], kept['scarf'] = w, st, np.stack([U.ravel() * 0.1, H.ravel() * 0.2, 0 * U.ravel()], 1).astype(F), 1
        if work: np.savez(work, **kept)
    sv, st = ease(kept['scarf.v'], kept['scarf.t'], 5), kept['scarf.t']
    # The pattern coordinate jumps where the tube closes, so the noise is read off the place in space instead.
    gv, gt, gr = refine(sv, st, sv, 2); wool = Cloth(gv, gt, gr, lambda r, p: ((noise(*p.T, 70, 3) - 0.5) * 0.0016).astype(F), 0.006); print(f'scarf: y {sv[:, 1].min():.3f} to {sv[:, 1].max():.3f}, widest {np.abs(sv[:, 0]).max():.3f}', flush=True)
    lv, lt = main.thin(gv, gt, 2100); lv, lt, ins = shell(lv, lt, 0.0085, 0.020)
    def scarf_bake(p, n, _):
        q, m, r, b, flip = wool.at(p, n); P = Paint(*q.T); AP.dyed(P, *q.T); P.fill(sat(-b) * 0.35, (0.16, 0.042, 0.018)); P.edge, P.hollow = sat(b), sat(-b) * 0.6; return q, m, P
    scarf_bone = lambda x, y, z: [(B['chest'], 1 - 0.55 * sstep(1.505, 1.575, y)), (B['neck'], 0.55 * sstep(1.505, 1.575, y))]
    out.append(dict(name='scarf', part=None, kind=6, v=lv, f=lt, n=main.smooth_normals(lv, lt), uv=0.8, mirror=False, arm=False, bone=scarf_bone, bake=scarf_bake, shadow=wool.shadow()))
    # ---- webbing, drawn tight over the jacket
    bvh = BVHTree.FromPolygons([Vector(p) for p in coat.v[::1].tolist()], coat.t.tolist())
    def hit(o, d, far):
        h = bvh.ray_cast(Vector(o) + Vector(d) * far, -Vector(d), far); return far - h[3] if h[3] is not None else np.nan
    def taut(r, k): r = np.interp(np.arange(len(r)), np.nonzero(~np.isnan(r))[0], r[~np.isnan(r)]); return gaussian_filter1d(maximum_filter1d(r, k), k * 0.55)
    chest = lambda x, y, z: [(B['chest'], 1 + 0 * x)]; waist = lambda x, y, z: [(B['pelvis'], 0.45 + 0 * x), (B['spine'], 0.55 + 0 * x)]
    straps, lowers = [], []
    for sd in (1, -1):
      th = np.radians(np.linspace(-66, 122, 40)); mid = np.array([0, 1.27, 0.0]); rows = []
      for off in (-0.017, 0.0, 0.017):
          x = sd * (0.094 + 0.020 * sstep(0.6, 2.0, th) + off); d = np.stack([0 * th, np.cos(th), -np.sin(th)], 1); r = taut(np.array([hit(mid + [xx, 0, 0], q, 0.4) for xx, q in zip(x, d)]), 7); rows.append(mid + np.stack([x, 0 * x, 0 * x], 1) + d * (r + 0.0035)[:, None])
      straps.append(ribbon((rows[0] + rows[1] + rows[2]) / 3, rows[2] - rows[0], 0.0195, 0.0052))
      ph = np.radians(np.linspace(38, 152, 26)); y = lerp(1.186, 1.168, (ph - ph[0]) / (ph[-1] - ph[0])); rows = []
      for off in (-0.007, 0.007):
          d = np.stack([sd * np.sin(ph), 0 * ph, -np.cos(ph)], 1); r = taut(np.array([hit([0, yy + off, 0], q, 0.235) for yy, q in zip(y, d)]), 5); rows.append(np.stack([0 * y, y + off, 0 * y], 1) + d * (r + 0.0022)[:, None])
      lowers.append(ribbon((rows[0] + rows[1]) / 2, rows[1] - rows[0], 0.0100, 0.0032))
    ph = np.linspace(0, TAU, 57)[:-1]; y = 1.018 - 0.010 * np.sin(ph) + 0.006 * np.cos(ph); rows = []
    d = np.stack([np.sin(ph), 0 * ph, -np.cos(ph)], 1); r = np.array([hit([0, yy, 0], q, 0.3) for yy, q in zip(y, d)]); r3 = taut(np.tile(np.where(np.isnan(r) | (r < 0.11), np.nan, r), 3), 9)[56:112]
    belt = ribbon(np.stack([0 * y, y, 0 * y], 1) + d * (r3 + 0.003)[:, None], np.tile([0, 1.0, 0], (56, 1)), 0.0190, 0.0046, True)
    for name, (v_, f_, a_), kind, m, bn in (('strapR', straps[0], 0, False, chest), ('strapL', straps[1], 0, False, chest), ('lowerR', lowers[0], 1, False, chest), ('lowerL', lowers[1], 1, False, chest), ('belt', belt, 2, False, waist)):
        out.append(dict(name=name, part=None, kind=5, v=v_, f=f_, n=main.smooth_normals(v_, f_), attr=a_, uv=0.95, mirror=m, arm=False, bone=bn, bake=webbing(kind)))
    out += [as_item(p, main) for p in buckles(straps, belt)]
    if work: np.savez(work, **kept)
    return out

def ribbon(c, across, hw, th, closed=False):
    """A band along points c. Returns points, triangles, and per point: metres along, metres across, which side, the two directions."""
    n = len(c); t = np.gradient(c, axis=0) if not closed else np.roll(c, -1, 0) - np.roll(c, 1, 0); t = t / np.linalg.norm(t, axis=1, keepdims=True); w = across - t * (across * t).sum(1, keepdims=True); w /= np.linalg.norm(w, axis=1, keepdims=True); u = np.cross(w, t)
    # Up is away from the body.
    u *= np.sign((u * (c - [0, 1.25 if not closed else 0, 0]) * ([1, 1, 1] if not closed else [1, 0, 1])).sum()); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]); V, A = [], []; b = th * 0.45
    prof = [(-hw, -th / 2), (-hw, th / 2 - b), (-hw + b * 1.4, th / 2), (hw - b * 1.4, th / 2), (hw, th / 2 - b), (hw, -th / 2)]; k = len(prof)
    for i in range(n):
        for (a, h) in prof: V.append(c[i] + w[i] * a + u[i] * h); A.append([L[i], a, h, *t[i], *w[i], *u[i]])
    T = []
    for i in range(n if closed else n - 1):
        for j in range(k - 1): p, q = i * k + j, ((i + 1) % n) * k + j; T += [[p, q, q + 1], [p, q + 1, p + 1]]
    if not closed:
        for e in (0, (n - 1) * k): T += [[e, e + j, e + j + 1] if e else [e, e + j + 1, e + j] for j in range(1, k - 1)]
    V, T, A = np.array(V, F), np.array(T), np.array(A, F); m = V[T].mean(1); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (fn * A[T[:, 0], 9:12]).sum() < 0: T = T[:, ::-1]
    return V, T, A
def webbing(kind):
    def bake(p, n, at):
        s, w, t, a, u = at[:, 0], at[:, 1], at[:, 3:6], at[:, 6:9], at[:, 9:12]; P = Paint(*p.T); hw = (0.0195, 0.0100, 0.0190)[kind]
        if kind == 2:
            AP.leather(P, *p.T); P.c *= 0.8; st = np.abs(np.abs(w) - hw + 0.0034); hole = hyp((s / 0.030 % 1 - 0.5) * 0.030, w) - 0.0022
            h = lambda s, w: -0.0010 * (np.abs(np.abs(w) - hw + 0.0034) < 0.0006) + 0.0009 * (noise(s, w, 0 * s, 240, 2) - 0.5); P.fill(((st < 0.0007) & (np.sin(s * 1500) > -0.2)) * 0.8, (0.34, 0.25, 0.15)); P.inside(hole, (0.02, 0.015, 0.01), 0.7)
            P.fill(sat(noise(*p.T, 40, 3) * 1.6 - 0.75) * 0.35, (0.20, 0.13, 0.08))
        else:
            h = lambda s, w: 0.00055 * np.abs(np.sin(s * TAU / 0.0044)) + 0.0004 * np.cos(w * TAU / 0.0032) - 0.0009 * (np.abs(np.abs(w) - hw + 0.0045) < 0.0005)
            P.c[:] = (0.070, 0.058, 0.044); P.c *= (0.65 + 0.35 * np.abs(np.sin(s * TAU / 0.0044)) + 0.35 * noise(*p.T, 50, 3))[:, None]; P.r[:] = 0.88
            if kind == 0:
                tack = lambda c0: np.maximum(np.abs(s - c0) - 0.012, np.abs(w) - 0.0135)
                for c0 in (0.045, 0.30): P.fill((np.abs(tack(c0)) < 0.0009) * (np.sin((s + w) * 1700) > -0.2) * 0.9, (0.42, 0.25, 0.12)); x_ = np.abs(np.abs(s - c0) * 13.5 / 12 - np.abs(w)); P.fill((x_ < 0.0009) * (tack(c0) < 0) * 0.8, (0.42, 0.25, 0.12))
                P.inside(np.maximum(np.abs(w) - 0.0062, np.abs(s - 0.17) - 0.011), CLAY, 0.8)
            P.fill(sat((np.abs(w) - hw + 0.0018) / 0.0015) * 0.5, (0.15, 0.125, 0.09))
        e = 0.0004; ds, dw = (h(s + e, w) - h(s - e, w)) / (2 * e), (h(s, w + e) - h(s, w - e)) / (2 * e); top = sstep(0.3, 0.8, (n * u).sum(1)); m = n - (t * clamp(ds, -0.8, 0.8)[:, None] + a * clamp(dw, -0.8, 0.8)[:, None]) * top[:, None]
        P.edge = sstep(hw - 0.002, hw, np.abs(w)) * 0.4; P.hollow = 0 * s; return p, (m / np.linalg.norm(m, axis=1, keepdims=True)).astype(F), P
    return bake
def as_item(p, main):
    v, f = main.mesh_part(p); return dict(name=p.name, part=p, kind=p.kind, v=v, f=f, n=main.smooth_normals(v, f), uv=p.uv, mirror=p.mirror, arm=p.arm)
def buckles(straps, belt):
    """Hardware, set where the webbing ended up."""
    def frame(rib, s):
        V, T, A = rib; k = 6; L = A[::k, 0]; i = int(np.argmin(np.abs(L - s))); c = V[i * k:(i + 1) * k].mean(0); return c, A[i * k, 3:6], A[i * k, 6:9], A[i * k, 9:12]
    def put(name, rib, s, f, paint, r, tris, bone, mirror):
        c, t, w, u = frame(rib, s); R = np.stack([t, w, u]); loc = lambda x, y, z: R @ np.stack([x - c[0], y - c[1], z - c[2]])
        return AP.Part(name, 'metal', bone, tuple(c - r), tuple(c + r), lambda x, y, z, fine: f(*loc(x, y, z), fine).astype(F), lambda P: paint(P, *loc(P.x, P.y, P.z)), 0.0014, tris, mirror, False, 1.0)
    def ladder(s, w, h, fine):
        d = np.maximum(rbox(s, w, h - 0.004, 0.0165, 0.0240, 0.0028, 0.0024), -np.minimum(rbox(s - 0.0075, w, h, 0.0040, 0.0185, 0.03, 0.001), rbox(s + 0.0075, w, h, 0.0040, 0.0185, 0.03, 0.001))); return d - 0.0012 * sstep(0.004, 0.0, np.abs(s))
    def lp(P, s, w, h): P.c[:] = (0.075, 0.073, 0.07); P.r[:] = 0.42; P.m[:] = 0.5; P.coat[:] = 1
    def prong(s, w, h, fine):
        d = np.maximum(rbox(s, w, h - 0.0045, 0.0215, 0.0255, 0.0026, 0.0024), -rbox(s, w, h, 0.0160, 0.0200, 0.03, 0.003)); d = np.minimum(d, cap(s, w, h, (0.019, 0, 0.0055), (-0.019, 0, 0.0078), 0.0021)); return np.minimum(d, rbox(s - 0.044, w, h - 0.002, 0.0050, 0.0225, 0.0040, 0.002))
    def bp(P, s, w, h): P.c[:] = BRASS; P.r[:] = 0.32; P.m[:] = 0.92; P.inside(0.034 - s, LEATHER, 0.6, 0)
    waist = lambda x, y, z: [(B['pelvis'], 0.45 + 0 * x), (B['spine'], 0.55 + 0 * x)]
    return [put('ladder', q, q[2][:, 0].max() - 0.018, ladder, lp, 0.031, 220, B['chest'], False) for q in straps] + [put('prong', belt, 0.0, prong, bp, 0.052, 300, waist, False)]
