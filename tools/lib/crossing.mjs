/**
 * Whether something that moves went through something that is drawn. `cross.gather(R)` takes every drawn triangle within R metres of the player;
 * `cross.hit(a, b)` gives the first of them that the way from `a` to `b` goes through, planet axes. Leaves, smoke, glass and people do not count.
 */
export async function crossing(page) {
  await page.evaluate(() => {
    const CELL = 5; let T = [], grid = new Map(), org = null, lab = [];
    const key = (x, y, z) => `${x},${y},${z}`;
    window.cross = {
      get n() { return T.length; },
      gather(R, mid = G.walker?.pos ?? org, skip = () => false) {
        const b = G.world.nearest, p = new V(), up = mid.clone().normalize(); org = mid.clone(); T = []; lab = []; grid = new Map(); b.group.updateMatrixWorld(true); const inv = b.group.matrixWorld.clone().invert(), loose = G.touch.loose.out?.root, crowds = new Set(); G.field.places.forEach((q) => q.crowd?.group?.traverse?.((o) => crowds.add(o)));
        for (const k of b.group.children) { if (k === loose || (k.isMesh && k.material === b.earth)) continue; k.traverseVisible((m) => {
          const g = m.geometry, mat = m.material; if (!m.isMesh || !g?.getAttribute('position') || mat.isShaderMaterial || mat.transparent || mat.blending === 2 || crowds.has(m) || skip(m) || (k.userData.scatter && m.userData.kit?.height !== 6)) return;
          if (m.isSkinnedMesh || g.getAttribute('aBone') || g.getAttribute('aLimb') || g.getAttribute('skinIndex')) return;
          const P = g.getAttribute('position'), I = g.index, n = I ? I.count : P.count, own = inv.clone().multiply(m.matrixWorld), many = m.isInstancedMesh ? m.count : 1, q = own.clone();
          for (let i = 0; i < many; i++) { let mm = own; if (m.isInstancedMesh) { m.getMatrixAt(i, q); mm = q.clone().premultiply(own); } if (many > 1 && p.setFromMatrixPosition(mm).distanceTo(org) > R * 2) continue;
            const v = new Float32Array(P.count * 3); for (let j = 0; j < P.count; j++) { p.fromBufferAttribute(P, j).applyMatrix4(mm).sub(org); v[j * 3] = p.x; v[j * 3 + 1] = p.y; v[j * 3 + 2] = p.z; }
            for (let t = 0; t < n; t += 3) { const a = I ? I.getX(t) : t, c = I ? I.getX(t + 1) : t + 1, d = I ? I.getX(t + 2) : t + 2, x = [v[a * 3], v[a * 3 + 1], v[a * 3 + 2], v[c * 3], v[c * 3 + 1], v[c * 3 + 2], v[d * 3], v[d * 3 + 1], v[d * 3 + 2]]; if (Math.hypot(x[0], x[1], x[2]) > R) continue;
              const ux = x[3] - x[0], uy = x[4] - x[1], uz = x[5] - x[2], wx = x[6] - x[0], wy = x[7] - x[1], wz = x[8] - x[2], area = 0.5 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx); if (area < 0.03 || /* a wire, a rail, a line of washing */ (2 * area) / Math.max(Math.hypot(ux, uy, uz), Math.hypot(wx, wy, wz)) < 0.09) continue;
              const id = T.length; T.push(x); lab.push(m.name || m.userData.name || k.name || mat.name || mat.type); const lo = [0, 1, 2].map((e) => Math.floor(Math.min(x[e], x[e + 3], x[e + 6]) / CELL)), hi = [0, 1, 2].map((e) => Math.floor(Math.max(x[e], x[e + 3], x[e + 6]) / CELL)); for (let X = lo[0]; X <= hi[0]; X++) for (let Y = lo[1]; Y <= hi[1]; Y++) for (let Z = lo[2]; Z <= hi[2]; Z++) { const h = key(X, Y, Z), l = grid.get(h); if (l) l.push(id); else grid.set(h, [id]); } } }
        }); } void up; return T.length;
      },
      hit(a, b) {
        const o = a.clone().sub(org), d = b.clone().sub(a), len = d.length(); if (len < 1e-4 || len > 40) return null; const seen = new Set(); let best = null; const steps = Math.ceil(len / 2) + 1;
        for (let s = 0; s <= steps; s++) { const p = o.clone().addScaledVector(d, s / steps); for (const id of grid.get(key(Math.floor(p.x / CELL), Math.floor(p.y / CELL), Math.floor(p.z / CELL))) ?? []) { if (seen.has(id)) continue; seen.add(id); const x = T[id], e1 = [x[3] - x[0], x[4] - x[1], x[5] - x[2]], e2 = [x[6] - x[0], x[7] - x[1], x[8] - x[2]], P = [d.y * e2[2] - d.z * e2[1], d.z * e2[0] - d.x * e2[2], d.x * e2[1] - d.y * e2[0]], det = e1[0] * P[0] + e1[1] * P[1] + e1[2] * P[2]; if (Math.abs(det) < 1e-9) continue; const tv = [o.x - x[0], o.y - x[1], o.z - x[2]], u = (tv[0] * P[0] + tv[1] * P[1] + tv[2] * P[2]) / det; if (u < 0 || u > 1) continue; const Q = [tv[1] * e1[2] - tv[2] * e1[1], tv[2] * e1[0] - tv[0] * e1[2], tv[0] * e1[1] - tv[1] * e1[0]], w = (d.x * Q[0] + d.y * Q[1] + d.z * Q[2]) / det; if (w < 0 || u + w > 1) continue; const t = (e2[0] * Q[0] + e2[1] * Q[1] + e2[2] * Q[2]) / det; if (t > 0 && t < 1 && (!best || t < best.t)) best = { t, id }; } }
        return best && { t: best.t, what: lab[best.id], at: a.clone().addScaledVector(d, best.t), size: Math.hypot(T[best.id][3] - T[best.id][0], T[best.id][4] - T[best.id][1], T[best.id][5] - T[best.id][2]) };
      },
    };
  });
}
