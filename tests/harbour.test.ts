import { expect, test } from 'vitest';
import { appendFileSync } from 'node:fs';
import { Rng } from '../src/core/rng';
import { Solids } from '../src/universe/solids';
import { PORT_STYLES, planPort } from '../src/universe/harbourplan';
import { PortKit } from '../src/render/steads/harbour-kit';
import { drawTown } from '../src/render/steads/harbour-town';
test('draw', () => {
  for (const st of PORT_STYLES) {
    const t0 = performance.now(), ground = (x: number, z: number) => (z > 2 ? -3 - z * 0.05 : 0.4 - z * 0.05 + Math.sin(x * 0.1) * 0.3), pl = planPort(7, st, ground), t1 = performance.now(); const L = { paint: [[0.4, 0.1, 0.1], [0.1, 0.2, 0.4], [0.3, 0.3, 0.1]], cloth: [[0.4, 0.3, 0.2], [0.2, 0.2, 0.2]], wall: [0.5, 0.5, 0.4], stone: [0.2, 0.2, 0.2], roof: [0.3, 0.1, 0.05], wood: [0.15, 0.1, 0.06], light: [1, 0.7, 0.4], turf: [0.1, 0.12, 0.05] } as never;
    const p = new PortKit(new Solids(), L, new Rng(3)); const times: number[] = []; const g = drawTown(p, pl, ground, { cell: () => ({ u0: 0, v0: 0, u1: 1, v1: 1, aspect: 5 }) } as never, 'X'); let r, t = performance.now(); do { r = g.next(); const n = performance.now(); times.push(n - t); t = n; } while (!r.done); const b = p.bake(); const bt: number[] = []; let q; do { q = b.next(); const n = performance.now(); bt.push(n - t); t = n; } while (!q.done);
    appendFileSync('/tmp/harb.txt', `${st} plan ${(t1 - t0).toFixed(1)} blds ${pl.blds.length} climbs ${pl.climbs.length} lamps ${pl.lamps.length} draw n=${times.length} max ${Math.max(...times).toFixed(1)} sum ${times.reduce((a, b) => a + b, 0).toFixed(0)} tris ${p.kits.reduce((n, k) => n + k.idx.length / 3, 0)} verts ${p.kits.reduce((n, k) => n + k.nv, 0)} kits ${p.kits.length} boxes ${p.S.boxes.length} slabs ${p.S.slabs.length} bake n=${bt.length} max ${Math.max(...bt).toFixed(1)} sum ${bt.reduce((a, b) => a + b, 0).toFixed(0)}\n`);
    expect(pl.blds.length).toBeGreaterThan(8);
  }
});
