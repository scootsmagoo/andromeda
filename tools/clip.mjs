// Compares what is drawn at a place with what can be walked into. Goes to each sort of site, takes every triangle that is drawn there,
// floods the ground with feet as `Walker` moves them, and lists where they cross something visible and where they are stopped by nothing.
// `edge:<angle>` is where a town ends. Then walks at the middle from all round at a walk, a run and a jetpack, and looks for feet that end up inside or under something.
// Run a dev server, then: SKY=small SHOTS=shots node tools/shot.mjs tools/clip.mjs [kind[:nth] ...]
// Pictures clip-<kind>: grey is drawn, green can be walked, red is walked through, blue is a wall nobody can see. NOWALK=1 leaves out the walking.
import { play } from './lib/play.mjs';
const DRY = ['ruin', 'shrine', 'cave', 'nest', 'camp', 'wreck', 'outpost', 'pod', 'geyser', 'bones', 'grove'];
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(() => {
    const W = G.world;
    /** Every triangle drawn round a seat, in its metres: [ax ay az bx ...], and which mesh. */
    window.drawn = (seat, R, skip = () => false) => {
      const out = [], b = W.nearest, p = new V(), M = new Set(); b.group.updateMatrixWorld(true); const inv = b.group.matrixWorld.clone().invert(), loose = G.touch.loose.out?.root;
      for (const k of b.group.children) {
        if (k === loose || (k.isMesh && k.material === b.earth)) continue;
        k.traverseVisible((m) => {
          const g = m.geometry, mat = m.material; if (!m.isMesh || !g?.getAttribute('position') || mat.isShaderMaterial || mat.transparent || mat.blending === 2 || skip(m) || (k.userData.scatter && m.userData.kit?.height !== 6)) return;
          if (m.isSkinnedMesh || g.getAttribute('aBone') || g.getAttribute('aLimb') || g.getAttribute('skinIndex')) return;
          const P = g.getAttribute('position'), I = g.index, n = I ? I.count : P.count, own = inv.clone().multiply(m.matrixWorld), many = m.isInstancedMesh ? m.count : 1, q = own.clone();
          for (let i = 0; i < many; i++) {
            let mm = own; if (m.isInstancedMesh) { m.getMatrixAt(i, q); mm = q.clone().premultiply(own); }
            if (many > 1 && seat.local(p.setFromMatrixPosition(mm), p).length() > R * 2) continue;
            const pts = new Float32Array(P.count * 3); for (let v = 0; v < P.count; v++) { p.fromBufferAttribute(P, v).applyMatrix4(mm); seat.local(p, p); pts[v * 3] = p.x; pts[v * 3 + 1] = p.y; pts[v * 3 + 2] = p.z; }
            for (let t = 0; t < n; t += 3) { const a = I ? I.getX(t) : t, c = I ? I.getX(t + 1) : t + 1, d = I ? I.getX(t + 2) : t + 2; if (Math.hypot(pts[a * 3], pts[a * 3 + 2]) > R + 4) continue; out.push([pts[a * 3], pts[a * 3 + 1], pts[a * 3 + 2], pts[c * 3], pts[c * 3 + 1], pts[c * 3 + 2], pts[d * 3], pts[d * 3 + 1], pts[d * 3 + 2]]); M.add(m); }
          }
        });
      }
      return { tris: out, meshes: M.size };
    };
    /** Floods, compares, draws the map. `on` is a footing in planet axes. */
    window.clip = async (seat, R, on, { step = 0.4, skip, scale = 6 } = {}) => {
      const { compare, heap } = await import('/tools/lib/clipcore.mjs'), ST = (await import('/src/game/solids.ts')).standing(on.body), { tris, meshes } = drawn(seat, R, skip), p = new V(), q = new V(), ground = (x, z) => seat.ground(x, z);
      const foot = (x, y, z) => { seat.global(x, y, z, p); const f = on.floor(p); if (f === -Infinity || f - on.height(p) > 0.75) return NaN; on.setHeight(p, f); if (on.ceiling(p) - f < 1.75) return NaN; q.copy(p); on.collide(q, 0.4); return q.distanceTo(p) > 0.12 ? NaN : f - seat.h; };
      const { red, blue, H, keep, N, at, walked } = await compare(tris, { R, step, ground, foot, pause: () => new Promise((r) => setTimeout(r, 0)), why: (x, y, z) => { const ship = ST.hull; ST.hull = null; ST.mute = true; const f = foot(x, y, z); ST.mute = false; ST.hull = ship; /* trees and the parked ship are there and not on the map */ return f === f; } });
      const c = document.createElement('canvas'), s = Math.min(scale, 1000 / (R * 2)); c.width = c.height = R * 2 * s; const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, 9e3, 9e3);
      for (let k = 0; k < N * N; k++) { const i = k % N, j = (k - i) / N; if (H[k]) { const e = Math.max(0, Math.min(1, (Math.min(...H[k]) - ground(at(i), at(j))) / 4)); g.fillStyle = `rgb(${20 + 90 * e},${70 + 70 * e},${H[k].length > 1 ? 110 : 40})`; g.fillRect((at(i) + R) * s - step * s / 2, (at(j) + R) * s - step * s / 2, step * s + 0.5, step * s + 0.5); } }
      g.strokeStyle = 'rgba(210,210,210,.35)'; g.lineWidth = 0.6; for (const t of keep) { const m = (t[1] + t[4] + t[7]) / 3, y = ground(t[0], t[2]); if (m < y + 0.3 || m > y + 2.2) continue; g.beginPath(); g.moveTo((t[0] + R) * s, (t[2] + R) * s); g.lineTo((t[3] + R) * s, (t[5] + R) * s); g.lineTo((t[6] + R) * s, (t[8] + R) * s); g.closePath(); g.stroke(); }
      for (const [l, col] of [[blue, '#4af'], [red, '#f33']]) { g.fillStyle = col; for (const c of l) g.fillRect((c[0] + R) * s - 1.7, (c[2] + R) * s - 1.7, 3.4, 3.4); }
      c.id = 'clipmap'; c.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;height:100vh;'; document.getElementById('clipmap')?.remove(); document.body.append(c);
      return { tris: tris.length, meshes, walked, through: red.length, unseen: blue.length, red: heap(red).slice(0, 14), blue: heap(blue).slice(0, 10) };
    };
    /** At the middle from all round, three ways of moving. What counts is where feet end up. */
    window.charge = async (seat, R, ways = 8) => {
      const bad = [], draw = G.world.draw; G.world.draw = () => {}; let slow = 0, frames = 0, worst = 0, ms = 0, took = 0; const w = () => G.walker;
      for (const how of ['walk', 'sprint', 'jet']) for (let i = 0; i < ways; i++) {
        const a = (i / ways) * 6.283 + (how === 'walk' ? 0 : 0.3), from = seat.global(Math.cos(a) * R, 0, Math.sin(a) * R, new V()), mid = seat.global(Math.cos(a * 3) * R * 0.2, 0, Math.sin(a * 3) * R * 0.2, new V()); if (!w()) return ['no walker'];
        stand(from, level(mid.clone().sub(from), from)); w().fuel = 1; const b = w().on.body, pos = new V(); G.input.fake('KeyW', true); if (how !== 'walk') G.input.fake('ShiftLeft', true); let last = null, still = 0;
        for (let t = 0; t < (how === 'walk' ? 7 : 4.5); t += 1 / 30) {
          if (how === 'jet') { G.input.fake('Space', (t % 1.6) < 1.1); w().fuel = 1; } G.armed.kit.hull = 100; const W = w(); if (!W || G.mode !== 'foot' || G.field.inside) break; face(mid); W.pitch = 0;
          const t0 = performance.now(); const plain = Object.getPrototypeOf(W).update; W.update = function (...q) { const t1 = performance.now(); const r = plain.apply(this, q); took = performance.now() - t1; ms += took; return r; }; G.step(1 / 30); delete W.update; worst = Math.max(worst, performance.now() - t0); frames++; if (!w()?.on.body) break;
          pos.copy(w().pos); const h = w().on.height(pos), f = b.heightAt(pos.clone().normalize()); if (h < f - 0.3) bad.push(`${how} ${i}: under the ground by ${(f - h).toFixed(1)}`); if (last && pos.distanceTo(last) > 2.5) bad.push(`${how} ${i}: jumped ${pos.distanceTo(last).toFixed(1)} m`);
          still = last && pos.distanceTo(last) < 0.003 ? still + 1 : 0; last = (last ?? new V()).copy(pos); slow = Math.max(slow, still); if (w().on.blocked(pos.clone().setLength(pos.length() + 1.1))) bad.push(`${how} ${i}: middle inside something at ${seat.local(pos, new V()).toArray().map((x) => +x.toFixed(1))}`);
        }
        for (const k of ['KeyW', 'ShiftLeft', 'Space']) G.input.fake(k, false); await new Promise((r) => setTimeout(r, 0)); if (G.talk?.isOpen) await tap('Escape'); if (G.field.inside) { G.field.leave(); await run(0.3); }
      }
      G.world.draw = draw; const c = {}; for (const b of bad) { const k = b.replace(/ \d+: /, ' ').replace(/ at .*/, ''); c[k] ??= { n: 0, at: b }; c[k].n++; } return { bad: c, longestStill: +(slow / 30).toFixed(1), frames, worst: +worst.toFixed(0), walkerMs: +(ms / frames).toFixed(3) };
    };
  });
  /** Where a town stops and the land begins, at some bearing from its middle. */
  const edge = (turn) => go(`edge ${turn}`, async (turn) => {
    const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { Seat } = await import('/src/render/seat.ts');
    if (!window.TOWN) { G.cheats.run('all'); await run(1); for (let n = 0; n < 12 && !window.TOWN; n++) { if (n) { G.start(true); await run(0.2); } for (const s of [G.world.sys.star, ...starsNear(G.world.sys.star.pos, 90)]) { const y = generateSystem(s); if (!y.civ.stations.length || !y.planets.some((p) => p.cities.length)) continue; if (s.seed !== G.world.sys.star.seed) G.arrive(s, -1); await run(0.1); const m = G.locals.marks.find((q) => q.city && /^[pc]\d/.test(q.key)); if (!m) continue; G.travel(m.key, 'appear'); await until(() => G.flight.mode === 'landed', 30); await tap('KeyE'); await until(() => G.mode === 'foot', 12); window.TOWN = m.name; break; } } }
    if (G.mode !== 'foot') return { built: false, mode: G.mode, fly: G.flight.mode, town: window.TOWN }; const B = G.walker.on.body, T = B.terrain, d = G.walker.pos.clone().normalize(), C = T.cityAt(d.x, d.y, d.z, 1.6), m = new V(C.x, C.y, C.z), e = new V(0, 1, 0).cross(m).normalize(), f = m.clone().cross(e); let at = null;
    for (let r = 100; r < 20000; r += 15) { const q = m.clone().multiplyScalar(B.def.radius).addScaledVector(e, Math.cos(turn) * r).addScaledVector(f, Math.sin(turn) * r).normalize(); if (T.reach(C, q.x, q.y, q.z) > 0.96) { at = q; break; } }
    hour(B, at, 0.6); const p = at.clone().multiplyScalar(B.def.radius); stand(p, level(m.clone().multiplyScalar(B.def.radius).sub(p), p)); await run(6); window.S = { radius: 46 }; window.P = null; window.SEAT = new Seat(B, at, B.heightAt(at), 0); return { built: true, town: TOWN };
  }, +turn);
  for (const kind of args.length ? args : DRY) {
    const [k, nth] = kind.split(':'), r = k === 'edge' ? await edge(nth ?? 0) : await go(k, async ([k, nth]) => { const r = await site(k, { nth: +(nth ?? 0) }); if (window.P) await until(() => P.ready !== false && !P.work?.length && (P.work?.idle ?? true), 25); await run(1.5); return r; }, [k, nth]);
    if (!r?.built) { ok(`${k} is there`, false); continue; }
    await look(`clip-${k}-look`);
    const m = await go(`${k} map`, async () => { const { Seat } = await import('/src/render/seat.ts'); const seat = !P && window.SEAT && !S.dir ? SEAT : P?.seat ?? new Seat(G.world.nearest, S.dir, S.h, S.turn); const crowd = new Set(); P?.crowd?.group?.traverse?.((o) => crowd.add(o)); window.SEAT = seat; return clip(seat, S.radius + 6, G.walker.on, { skip: (m) => crowd.has(m) }); });
    await shot(`clip-${k}`); await page.evaluate(() => document.getElementById('clipmap')?.remove());
    ok(`${k}: ${m.through} walked through, ${m.unseen} unseen`, m.through < 12 && m.unseen < 12);
    if (!process.env.NOWALK) { const c = await go(`${k} charge`, (n) => charge(SEAT, S.radius + 4, n), k === 'cave' ? 2 : 8); ok(`${k}: nobody ends up in anything`, !Object.keys(c.bad ?? { x: 1 }).length); }
  }
  done();
};
