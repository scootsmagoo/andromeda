"""Builds src/assets/android.bin and its maps. Run with Blender's Python:

    PYTHONPATH=<scikit-image, scipy, pillow> python tools/models/android.py [--size 2048] [--only name,name] [--out dir]

Shapes are distance fields (android_parts.py) and simulated cloth (android_cloth.py). Each is meshed finely,
thinned by Blender to its share of triangles, unwrapped and packed; the maps are then read straight off the
fine fields, texel by texel, in the very frame the shader will rebuild them in.
"""
import sys, os, time, argparse, struct, gzip, json, io
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import multiprocessing as mp
from skimage.measure import marching_cubes
from scipy.ndimage import distance_transform_edt, map_coordinates, gaussian_filter
from android_sdf import *
import android_parts as AP

HERE = os.path.dirname(os.path.abspath(__file__))
CS, SS = np.cos(AP.SPLAY), np.sin(AP.SPLAY)
def arm_out(p):
    """Hanging arm to the splayed pose the skin is bound in."""
    q = p.copy(); q[:, 0] = AP.SH[0] + p[:, 0] * CS - p[:, 1] * SS; q[:, 1] = AP.SH[1] + p[:, 0] * SS + p[:, 1] * CS; q[:, 2] = p[:, 2] + AP.SH[2]; return q
def arm_turn(n):
    q = n.copy(); q[:, 0] = n[:, 0] * CS - n[:, 1] * SS; q[:, 1] = n[:, 0] * SS + n[:, 1] * CS; return q
def arm_in(p):
    x, y = p[:, 0] - AP.SH[0], p[:, 1] - AP.SH[1]; q = p.copy(); q[:, 0] = x * CS + y * SS; q[:, 1] = -x * SS + y * CS; q[:, 2] = p[:, 2] - AP.SH[2]; return q

def field(part, p, fine):
    out = np.empty(len(p), F); N = 400000
    for i in range(0, len(p), N): q = p[i:i + N]; out[i:i + N] = part.sdf(q[:, 0], q[:, 1], q[:, 2], fine)
    return out
def grad(part, p, fine, e):
    g = np.empty_like(p)
    for k in range(3):
        a, b = p.copy(), p.copy(); a[:, k] += e; b[:, k] -= e
        g[:, k] = (field(part, a, fine) - field(part, b, fine)) / (2 * e)
    return g
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9)

TODO = []  # what the forked workers work on, by number: fields are closures and do not travel
def mesh_job(i): return mesh_part(TODO[i])
def bake_job(i): return bake_item(TODO[i])
def mesh_part(part):
    """Fine surface of the coarse shape, thinned to its budget. Returns points and triangles."""
    import bpy
    lo, hi, c = np.array(part.lo) - part.cell, np.array(part.hi) + part.cell, part.cell
    ax = [np.arange(l, h + c, c, dtype=F) for l, h in zip(lo, hi)]
    g = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    d = field(part, g, False).reshape([len(a) for a in ax])
    d[0] = d[-1] = d[:, 0] = d[:, -1] = 1; d[:, :, 0] = d[:, :, -1] = 1
    v, f, _, _ = marching_cubes(d, 0, spacing=(c, c, c)); v = (v + [a[0] for a in ax]).astype(F)
    for _ in range(3):
        dd = field(part, v, False); gr = grad(part, v, False, c * 0.2); l2 = (gr * gr).sum(1).clip(0.2)
        v -= clamp(dd / l2, -c, c)[:, None] * gr
    n = unit(grad(part, v, False, c * 0.3))
    # Marching cubes may wind either way.
    a, b, e = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    if (np.cross(b - a, e - a) * n[f[:, 0]]).sum() < 0: f = f[:, ::-1]
    v, f = thin(v, f, part.tris)
    return v, f
def thin(v, f, tris, uv=None):
    import bpy
    me = bpy.data.meshes.new('m'); me.from_pydata(v.tolist(), [], f.tolist()); ob = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    w = ob.modifiers.new('weld', 'WELD'); w.merge_threshold = 1e-5
    if len(f) > tris: m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = tris / len(f); m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg).to_mesh(); ev.calc_loop_triangles()
    vv = np.empty(len(ev.vertices) * 3, F); ev.vertices.foreach_get('co', vv); tt = np.empty(len(ev.loop_triangles) * 3, np.int32); ev.loop_triangles.foreach_get('vertices', tt)
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return vv.reshape(-1, 3), tt.reshape(-1, 3)

def smooth_normals(v, f):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; fn = np.cross(b - a, c - a); n = np.zeros_like(v)
    fu = unit(fn)
    for i, (p, q, r) in enumerate(((a, b, c), (b, c, a), (c, a, b))):
        an = np.arccos(clamp((unit(q - p) * unit(r - p)).sum(1), -1, 1)); np.add.at(n, f[:, i], fu * (an * np.sqrt(np.linalg.norm(fn, axis=1)))[:, None])
    return unit(n)

def unwrap(items, size):
    """One atlas for everything. Fills in per-corner uv for each item."""
    import bpy
    obs = []
    for it in items:
        me = bpy.data.meshes.new(it['name']); me.from_pydata(it['v'].tolist(), [], it['f'].tolist()); ob = bpy.data.objects.new(it['name'], me); bpy.context.scene.collection.objects.link(ob); me.uv_layers.new(name='u'); obs.append(ob)
    for ob, it in zip(obs, items):
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        if 'chart' in it:
            # Cut like cloth: seams where the pieces meet, each laid as flat as it will go.
            bpy.ops.object.mode_set(mode='OBJECT'); me = ob.data; ek = {}
            for i, tri in enumerate(it['f']):
                for a, b in ((0, 1), (1, 2), (2, 0)): ek.setdefault((min(tri[a], tri[b]), max(tri[a], tri[b])), []).append(it['chart'][i])
            for e in me.edges: c = ek.get(tuple(sorted(e.vertices)), [0]); e.use_seam = len(set(c)) > 1
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=False, correct_aspect=False, margin=0.0); bpy.ops.uv.average_islands_scale()
        else: bpy.ops.uv.smart_project(angle_limit=np.radians(it.get('angle', 78)), island_margin=0.0, area_weight=0.6, correct_aspect=False, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        # Even scale: a metre is a metre, times whatever attention the part deserves.
        me = ob.data; u = np.empty(len(me.loops) * 2, F); me.uv_layers[0].data.foreach_get('uv', u); u = u.reshape(-1, 3, 2)
        ar3 = np.linalg.norm(np.cross(it['v'][it['f'][:, 1]] - it['v'][it['f'][:, 0]], it['v'][it['f'][:, 2]] - it['v'][it['f'][:, 0]]), axis=1).sum()
        e1, e2 = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]; ar2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum()
        u *= np.sqrt(ar3 / ar2) * it['uv']; me.uv_layers[0].data.foreach_set('uv', u.ravel())
    bpy.ops.object.select_all(action='DESELECT')
    for ob in obs: ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=3.0 / size, shape_method='CONCAVE' if size > 1024 else 'CONVEX')
    bpy.ops.object.mode_set(mode='OBJECT')
    for ob, it in zip(obs, items):
        u = np.empty(len(ob.data.loops) * 2, F); ob.data.uv_layers[0].data.foreach_get('uv', u); it['uvs'] = u.reshape(-1, 3, 2)
        lv = np.empty(len(ob.data.loops), np.int32); ob.data.loops.foreach_get('vertex_index', lv); it['f'] = lv.reshape(-1, 3)
    for ob in obs: me = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)

def raster(uv, size):
    """Texels covered by each triangle: returns flat texel index, triangle, barycentrics."""
    T, I, W = [], [], []
    p = uv.astype(np.float64) * size - 0.5
    for t in range(len(p)):
        a, b, c = p[t]; x0, y0 = np.floor(p[t].min(0) - 0.6).astype(int); x1, y1 = np.ceil(p[t].max(0) + 0.6).astype(int)
        den = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(den) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(max(x0, 0), min(x1, size - 1) + 1), np.arange(max(y0, 0), min(y1, size - 1) + 1)); X = X.ravel(); Y = Y.ravel()
        w1 = ((X - a[0]) * (c[1] - a[1]) - (Y - a[1]) * (c[0] - a[0])) / den; w2 = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / den; w0 = 1 - w1 - w2
        # Half a texel over the edge, so that filtering never reads the background.
        L = [np.linalg.norm(c - b), np.linalg.norm(c - a), np.linalg.norm(b - a)]; k = [0.75 * l / abs(den) for l in L]
        ok = (w0 > -k[0]) & (w1 > -k[1]) & (w2 > -k[2])
        T.append(Y[ok] * size + X[ok]); I.append(np.full(ok.sum(), t, np.int32)); W.append(np.stack([w0[ok], w1[ok], w2[ok]], 1).astype(F))
    T, I, W = np.concatenate(T), np.concatenate(I), np.concatenate(W)
    # Texels claimed twice go to whichever triangle holds them deepest.
    o = np.argsort(-W.min(1), kind='stable'); _, first = np.unique(T[o], return_index=True); k = o[first]
    return T[k], I[k], W[k]

GRID = {}
def scene_grid(parts, c=0.004):
    """The whole figure in one field, for the shade it throws on itself."""
    lo, hi = np.array([-0.46, -0.03, -0.24], F), np.array([0.46, 1.80, 0.32], F); ax = [np.arange(l, h, c, dtype=F) for l, h in zip(lo, hi)]
    D = np.full([len(a) for a in ax], 0.12, F)
    for p in parts:
        for m in ((1, -1) if p.mirror else (1,)):
            b = np.array([p.lo, p.hi], F)
            if p.arm: cs = np.array([[b[i, 0], b[j, 1], b[k, 2]] for i in (0, 1) for j in (0, 1) for k in (0, 1)], F); cs = arm_out(cs); b = np.stack([cs.min(0), cs.max(0)])
            if m < 0: b = np.stack([b[1] * [-1, 1, 1], b[0] * [-1, 1, 1]]); b = np.sort(b, 0)
            s = [slice(max(0, int((b[0, k] - 0.05 - lo[k]) / c)), int((b[1, k] + 0.05 - lo[k]) / c) + 2) for k in range(3)]
            g = np.stack(np.meshgrid(*[a[q] for a, q in zip(ax, s)], indexing='ij'), -1); sh = g.shape[:3]; g = g.reshape(-1, 3).copy()
            if m < 0: g[:, 0] *= -1
            # Outside its own box a part is only as near as the box: fields are not trusted past it.
            if p.arm: g = arm_in(g)
            q = np.maximum(np.maximum(np.array(p.lo, F) - g, g - np.array(p.hi, F)), 0); out = np.linalg.norm(q, axis=1); gi = clamp(g, np.array(p.lo, F), np.array(p.hi, F))
            r = field(p, gi, False) if hasattr(p, 'cell') else p.sdf(*gi.T)
            D[tuple(s)] = np.minimum(D[tuple(s)], np.maximum(r, 0).reshape(sh) + out.reshape(sh))
    return lo, c, D
_dirs = None
def shade(p, n, grid, far=0.11):
    """How much of the sky each point sees past the rest of the body: cones through the field."""
    global _dirs
    if _dirs is None:
        k = 14; i = np.arange(k) + 0.5; ph = np.arccos(1 - 0.94 * i / k); th = np.pi * (1 + 5 ** 0.5) * i; _dirs = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1).astype(F)
    lo, c, D = grid; t = unit(np.cross(n, np.where(np.abs(n[:, :1]) > 0.7, np.array([[0, 1, 0]], F), np.array([[1, 0, 0]], F)))); b = np.cross(n, t); occ = np.zeros(len(p), F); tot = 0
    for d in _dirs:
        dr = t * d[0] + b * d[1] + n * d[2]; vis = np.ones(len(p), F); s = 0.009
        while s < far:
            q = (p + n * 0.003 + dr * s - lo) / c; h = map_coordinates(D, q.T, order=1, mode='nearest'); vis = np.minimum(vis, sat(h / (0.55 * s) + 0.0)); s *= 1.6
        occ += vis * d[2]; tot += d[2]
    return occ / tot

def bake_item(a):
    """One part's texels: position on the fine surface, its normal in the triangle's own frame, and its paint."""
    it, size = a; grid = GRID['g']; t0 = time.time()
    T, I, W = raster(it['uvs'], size); f = it['f'][I]; v, n, u = it['v'], it['n'], it['uvs'][I]
    p = (v[f] * W[:, :, None]).sum(1).astype(F); nn = unit((n[f] * W[:, :, None]).sum(1)).astype(F)
    if it['part'] is not None:
        P = it['part']; q = p.copy()
        for _ in range(5): q -= nn * clamp(field(P, q, True), -0.004, 0.004)[:, None] * 0.9
        far = np.linalg.norm(q - p, axis=1) > 0.012; q[far] = p[far]
        e = 0.00042; g = unit(grad(P, q, True, e)); bad = (g * nn).sum(1) < 0.12; g[bad] = nn[bad]
        # Edges (positive) and hollows (negative), by how the field bends.
        h = 0.0022; d1 = field(P, q - g * h, True); d2 = field(P, q + g * h, True); bend = clamp((d1 + h) / h, -1, 1), clamp((d2 - h) / h, -1, 1)
        edge = sat(bend[0] * 1.6); hollow = sat(-bend[1] * 1.6)
        paint = Paint(q[:, 0], q[:, 1], q[:, 2]); P.paint(paint)
        paint.edge, paint.hollow, paint.n = edge, hollow, g
        q3, g3, n3 = (arm_out(q), arm_turn(g), arm_turn(nn)) if P.arm else (q, g, nn)
        p3 = arm_out(p) if P.arm else p
    else:
        q3, g3, paint = it['bake'](p, nn, (it['attr'][f] * W[:, :, None]).sum(1).astype(F) if 'attr' in it else None); n3 = nn; p3 = p; edge, hollow = paint.edge, paint.hollow
    ao = shade(q3, g3, grid) * (1 - 0.55 * hollow)
    wear(paint, q3, g3, edge, hollow, ao, it)
    # The shader's frame: normal as interpolated, tangents from how uv runs over the flat triangle.
    vv = v[f]; e1, e2 = vv[:, 1] - vv[:, 0], vv[:, 2] - vv[:, 0]; s1, s2 = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]; det = s1[:, 0] * s2[:, 1] - s1[:, 1] * s2[:, 0]
    det = np.where(np.abs(det) < 1e-14, 1e-14, det)[:, None]
    # As three.js does it: gradients of u and v along the surface.
    fn = np.cross(e1, e2); fn2 = np.maximum((fn * fn).sum(1, keepdims=True), 1e-20)
    b1, b2 = np.cross(e2, fn) / fn2, np.cross(fn, e1) / fn2
    if it['arm']: b1, b2 = arm_turn(b1), arm_turn(b2)
    gu = b1 * s1[:, :1] + b2 * s2[:, :1]; gv = b1 * s1[:, 1:] + b2 * s2[:, 1:]
    gu -= n3 * (gu * n3).sum(1, keepdims=True); gv -= n3 * (gv * n3).sum(1, keepdims=True)
    tx = unit(gu); ty = np.cross(n3, tx); ty *= np.sign((ty * gv).sum(1, keepdims=True) + 1e-12)
    tn = np.stack([(g3 * tx).sum(1), (g3 * ty).sum(1), np.maximum((g3 * n3).sum(1), 0.05)], 1); tn = unit(tn)
    col = clamp(paint.c, 0, 1)
    print(f"  baked {it['name']}: {len(T)} texels, {time.time() - t0:.1f}s", flush=True)
    return T, tn.astype(F), ao.astype(F), col.astype(F), clamp(paint.r, 0.03, 1).astype(F), clamp(paint.m, 0, 1).astype(F), clamp(paint.g, 0, 1).astype(F)

def wear(P, p, n, edge, hollow, ao, it):
    """Use: chips on the corners of painted things, scuffs, dust in the hollows, dirt from the boots up."""
    if it['kind'] not in (0, 1, 2, 5): return
    x, y, z = p.T; a = noise(x, y, z, 60, 3); b = noise(x, y, z, 260, 2); big = noise(x, y, z, 9, 2)
    k = P.coat * P.worn
    chip = sstep(0.0, 0.10, edge * 0.74 + (a - 0.5) * 0.9 + (big - 0.5) * 0.7 - 0.45) * k
    rub = sat(edge * 1.1 + (b - 0.5) * 0.4) * k * 0.45
    P.c *= (1 + 0.10 * (big - 0.5) + 0.05 * (b - 0.5))[:, None]
    P.c += (np.minimum(P.c * 1.16 + 0.02, 1) - P.c) * rub[:, None]
    P.fill(chip * 0.92, (0.13, 0.125, 0.12), 0.42, 0.55)
    P.fill(sstep(0.60, 0.80, noise(x, y, z, 22, 4)) * k * 0.17, (0.42, 0.37, 0.30), 0.60)                       # scuffs
    # Long fine scratches, laid across each other.
    s1 = noise(x * 0.06 + y * 0.9, x * 2 + z * 2, y * 0.05, 700, 1); s2 = noise(x * 1.5 - z, y * 0.05 + x * 0.05, z * 0.03 + y * 0.04, 800, 1)
    sc = sstep(0.84, 0.95, np.maximum(s1, s2)) * sstep(0.45, 0.66, big) * k; P.fill(sc * 0.32, (0.36, 0.33, 0.29), 0.6)
    if it['kind'] == 2 or True: P.r += (a - 0.5) * 0.20 + (b - 0.5) * 0.08
    grime = sat((1 - ao) * 0.75 + hollow * 0.75) * sat(0.45 + (a - 0.35) * 1.3)
    P.fill(sat(grime * 0.62) * (1 - 0.6 * P.m) * (it['kind'] != 1), (0.075, 0.060, 0.045), 0.78)

def fill_gaps(img, mask):
    _, (iy, ix) = distance_transform_edt(~mask, return_indices=True)
    return img[iy, ix]

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--size', type=int, default=2048); ap.add_argument('--only', default=''); ap.add_argument('--out', default=os.path.join(HERE, '../../src/assets')); ap.add_argument('--jobs', type=int, default=3); ap.add_argument('--no-cloth', action='store_true'); ap.add_argument('--q', type=int, default=0); ap.add_argument('--cache', default=''); ap.add_argument('--re', default=''); ap.add_argument('--ss', type=int, default=2, help='texels baked across each one kept')
    A = ap.parse_args(); size = A.size; os.makedirs(A.out, exist_ok=True); t0 = time.time()
    parts = [p for p in AP.PARTS if not A.only or any(p.name.startswith(o) for o in A.only.split(','))]
    ctx = mp.get_context('fork')
    # While working on one piece the others can come from last time.
    kept = {}
    if A.cache and os.path.exists(A.cache): kept = dict(np.load(A.cache))
    again = [p for p in parts if p.name + '.v' not in kept or any(p.name.startswith(o) for o in A.re.split(',') if o)]
    TODO[:] = again
    if again:
        with ctx.Pool(A.jobs) as pool:
            for p, (v, f) in zip(again, pool.map(mesh_job, range(len(again)), chunksize=1)): kept[p.name + '.v'], kept[p.name + '.f'] = v, f
    if A.cache: np.savez(A.cache, **kept)
    got = [(kept[p.name + '.v'], kept[p.name + '.f']) for p in parts]
    items = []
    for p, (v, f) in zip(parts, got):
        n = smooth_normals(v, f); g = unit(grad(p, v, False, 0.0012)); w = (n * g).sum(1, keepdims=True); n = unit(n + g * 0.35 * (w > 0.3))
        items.append(dict(name=p.name, part=p, kind=p.kind, v=v, f=f, n=n, uv=p.uv, mirror=p.mirror, arm=p.arm))
        print(f'{p.name:12s} {len(f):5d} tris', flush=True)
    if not A.no_cloth:
        import android_cloth
        items += [it for it in android_cloth.items(A) if not A.only or any(it['name'].startswith(o) for o in A.only.split(','))]
    print('  '.join(f"{it['name']} {len(it['f']) * (2 if it['mirror'] else 1)}" for it in sorted(items, key=lambda i: -len(i['f']) * (1 + i['mirror']))[:16]))
    print(f'meshed {time.time() - t0:.0f}s'); unwrap(items, size); ar = [np.linalg.norm(np.cross(it['v'][it['f'][:, 1]] - it['v'][it['f'][:, 0]], it['v'][it['f'][:, 2]] - it['v'][it['f'][:, 0]]), axis=1).sum() * it['uv'] ** 2 for it in items]
    au = [np.abs(np.cross(np.c_[it['uvs'][:, 1] - it['uvs'][:, 0], np.zeros(len(it['f']))], np.c_[it['uvs'][:, 2] - it['uvs'][:, 0], np.zeros(len(it['f']))])[:, 2]).sum() for it in items]
    A.span = float(np.sqrt(sum(ar) / sum(au))); print(f'unwrapped {time.time() - t0:.0f}s, {size / A.span / 1000:.2f} texels a mm', flush=True)
    GRID['g'] = scene_grid(AP.PARTS + [it['shadow'] for it in items if it.get('shadow')]); print(f'grid {time.time() - t0:.0f}s', flush=True)
    for it in items: it.setdefault('n', smooth_normals(it['v'], it['f']))
    keep, size = size, size * A.ss; TODO[:] = [(it, size) for it in items]
    with ctx.Pool(A.jobs) as pool: res = pool.map(bake_job, range(len(items)), chunksize=1)
    N = np.zeros((size * size, 3), F); N[:, 2] = 1; C = np.zeros((size * size, 3), F); O = np.zeros((size * size, 4), F); M = np.zeros(size * size, bool)
    for T, tn, ao, col, r, m, g in res: N[T] = tn; C[T] = col; O[T] = np.stack([ao, r, m, g], 1); M[T] = True
    print(f'baked {time.time() - t0:.0f}s, atlas {M.mean() * 100:.0f}% used', flush=True)
    sh = (size, size)
    if A.ss > 1:
        k = A.ss; box = lambda a: a.reshape(keep, k, keep, k, -1).sum((1, 3)).reshape(keep * keep, -1); w = box(M.astype(F)); q = np.maximum(w, 1); N, C, O = (box(a * M[:, None]) / q for a in (N, C, O)); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6); M = w[:, 0] > 0; sh = (keep, keep)
    N, C, O = (fill_gaps(a.reshape(*sh, -1), M.reshape(sh)) for a in (N, C, O))
    save_maps(A, N, C, O); pack(A, items); print(f'done {time.time() - t0:.0f}s')

def save_maps(A, N, C, O):
    from PIL import Image
    enc = lambda a: (sat(a) * 255 + 0.5).astype(np.uint8)
    srgb = np.where(C <= 0.0031308, C * 12.92, 1.055 * np.power(np.maximum(C, 1e-9), 1 / 2.4) - 0.055)
    # xy of the normal and the shade; then roughness, metalness, glow.
    maps = {'shape': (enc(np.dstack([N[..., 0] * 0.5 + 0.5, N[..., 1] * 0.5 + 0.5, O[..., 0]])), 74, 1), 'paint': (enc(srgb), 62, 1), 'stuff': (enc(O[..., 1:4]), 55, 2)}
    for k, (im, q, down) in maps.items():
        i = Image.fromarray(im)
        if down > 1: i = i.resize((im.shape[1] // down, im.shape[0] // down), Image.BOX)
        fn = os.path.join(A.out, f'android-{k}.avif'); i.save(fn, quality=q + A.q, subsampling='4:2:0' if k == 'paint' else '4:4:4', speed=5); print(f'{fn} {os.path.getsize(fn) / 1024:.0f} kB')

def pack(A, items):
    """Splits corners where uv does, mirrors, and writes one small file: little-endian, planes, gzip."""
    V, N, U, S, W, KD, IX = [], [], [], [], [], [], []; base = 0
    for it in items:
        f, u = it['f'], it['uvs']; key = np.concatenate([f.reshape(-1, 1).astype(np.int64), np.round(u.reshape(-1, 2) * 65535).astype(np.int64)], 1); uq, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1, 3)
        v, n = it['v'][uq[:, 0]], it['n'][uq[:, 0]]; uv = uq[:, 1:].astype(np.uint16)
        si, sw = np.zeros((len(v), 4), np.int32), np.zeros((len(v), 4), F)
        if isinstance(it['part'] and it['part'].bone, int): si[:, 0] = it['part'].bone; sw[:, 0] = 1
        else:
            for k, (b, w) in enumerate((it['part'].bone if it['part'] else it['bone'])(*v.T)): si[:, k] = b; sw[:, k] = w
        if it['arm']: v, n = arm_out(v), arm_turn(n)
        sw = np.maximum(sw, 0); sw /= sw.sum(1, keepdims=True); q = np.round(sw * 255); q[np.arange(len(q)), q.argmax(1)] += 255 - q.sum(1); si[q == 0] = 0
        for m in ((1, -1) if it['mirror'] else (1,)):
            s2 = si if m > 0 else np.vectorize(AP.left)(si)
            V.append(v * [m, 1, 1]); N.append(n * [m, 1, 1]); U.append(uv); S.append(s2.astype(np.uint8)); W.append(q.astype(np.uint8)); KD.append(np.full(len(v), it['kind'], np.uint8)); IX.append(base + (inv if m > 0 else inv[:, ::-1])); base += len(v)
    V, N, U, S, W, KD, IX = (np.concatenate(a) for a in (V, N, U, S, W, KD, IX))
    lo = np.array([-0.95, -0.05, -0.5]); span = 1.9
    P = np.round((V - lo) / span * 65535).astype(np.uint16); Q = np.round(clamp(N, -1, 1) * 127).astype(np.int8)
    d = lambda a: np.diff(a.astype(np.int64), axis=0, prepend=0)   # neighbours are near each other; differences squeeze better
    head = np.array([0x31444e41, len(V), IX.size], np.uint32).tobytes() + np.array([*lo, span, A.span], np.float32).tobytes()
    ix = np.diff(IX.ravel().astype(np.int64), prepend=0); zz = ((ix << 1) ^ (ix >> 63)).astype(np.uint32)
    planes = [d(P).astype(np.uint16).T.tobytes(), d(U).astype(np.uint16).T.tobytes(), (zz & 0xffff).astype(np.uint16).tobytes(), (zz >> 16).astype(np.uint8).tobytes(), Q.T.tobytes(), S.T.tobytes(), W.T.tobytes(), KD.tobytes()]
    raw = head + b''.join(planes); fn = os.path.join(A.out, 'android.bin')
    with open(fn, 'wb') as o: o.write(gzip.compress(raw, 9, mtime=0))
    print(f'{fn} {os.path.getsize(fn) / 1024:.0f} kB: {len(V)} vertices, {IX.size // 3} triangles')

if __name__ == '__main__': main()
