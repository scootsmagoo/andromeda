// Venar Prime from orbit, on the way down and over the roofs. SHOTS=shots node tools/shot.mjs tools/prime-skyline.mjs [part[:more] ...]. SUN=0.55 day, 0.06 dusk, -0.4 night.
// orbit  down:<metres,...>  ward:<id,...>  tour  plain:<flavour|n,...> (ordinary districts)  other:<capital 0-4>:<metres>  sun:<sine> for the parts after it
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), parts = args.length ? args : ['orbit']; let sun = +(process.env.SUN ?? 0.55); const name = () => (sun > 0.2 ? '' : sun > -0.12 ? '-dusk' : '-night'); let tag = name();
  await go('there', async () => {
    const { capitalStars } = await import('/src/universe/civ.ts'), { generateSystem } = await import('/src/universe/system.ts'), C = await import('/src/universe/capital/index.ts');
    window.to = async (i) => { const star = capitalStars()[i].star, d = generateSystem(star).planets.find((p) => p.type === 'city'); if (G.walker) { G.board(); await run(0.2); } G.arrive(star, d.id); await run(1); window.B = G.world.planets[d.id]; window.C = C; return { name: d.name, R: d.radius, day: d.day, air: d.atmosphere, clouds: d.clouds, ocean: !!d.ocean }; };
    /** The eye at one place looking at another, planet axes, with no ship in the way. */
    window.eye = async (p, q, wait = 2) => {
      const f = G.flight, w = (v) => v.clone().applyQuaternion(B.quat).add(B.pos); document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden'));
      G.ship.setVisible(false); G.ship.setVisible = () => {}; const set = () => { f.place(w(p), w(q), q.lengthSq() < 1 ? B.axis.clone() : p.clone().normalize().applyQuaternion(B.quat)); f.vel.set(0, 0, 0); f.throttle = 0; G.chase?.quat?.copy(f.quat); }; G.save.third = false; set(); await run(0.2); set(); await run(wait, 1 / 30, set); set(); for (let i = 0; i < 900 && (G.world.pool.pending || G.locals.city?.busy); i++) { set(); G.world.draw = () => {}; G.step(1e-4); await new Promise((r) => setTimeout(r, 2)); } set();
      return { alt: Math.round(p.length() - B.def.radius), sun: F(p.clone().normalize().applyQuaternion(B.quat).dot(B.sunDir)), busy: !!G.locals.city?.busy };
    };
    /** From `high` over the ground and `off` metres away from a direction, `a` round it, looking at what stands there. */
    window.over = async (dir, high, off, a = 0, up = 40, wait = 2) => { const d = dir.clone().normalize(), R = B.def.radius, e = new V(Math.abs(d.y) < 0.9 ? 0 : 1, Math.abs(d.y) < 0.9 ? 1 : 0, 0).cross(d).normalize(), n = d.clone().cross(e), h = B.heightAt(d), p = d.clone().addScaledVector(e, Math.sin(a) * off / R).addScaledVector(n, Math.cos(a) * off / R).normalize(); return eye(p.multiplyScalar(R + h + high), d.multiplyScalar(R + h + up), wait); };
    window.layout = () => G.locals.city.layout;
    return to(5);
  });
  const mid = () => page.evaluate(async () => { const { CityLayout } = await import('/src/universe/citylayout.ts'); window.L ??= new CityLayout(B.terrain, 'iron'); const M = C.metropole(L); window.MID = new V(...L.spot(M.face, M.x0 + 16, M.y0 + 16)); window.wardMid = (w) => { const [x, y] = C.corner(M, w); return new V(...L.spot(M.face, x + 4, y + 4)); }; return [M.face, M.x0, M.y0]; });
  for (const part of parts) {
    const [what, more, extra] = part.split(':'), list = more?.split(',') ?? [];
    if (what === 'sun') { sun = +more; tag = name(); }
    if (what === 'orbit') { await mid(); await go('hour', (s) => hour(B, MID, s), sun); for (const km of list.length ? list.map(Number) : [0]) { await go('orbit', ([km]) => { const R = B.def.radius, d = MID.clone(); const off = new V(0.3, 1, 0.2).cross(d).normalize(); return eye(d.addScaledVector(off, 0.35).normalize().multiplyScalar(km ? R + km * 1000 : R * 2.9), new V(), 3); }, [km]); await look(`orbit${km || ''}${tag}`); } }
    if (what === 'down') { await mid(); await go('hour', (s) => hour(B, MID, s), sun); for (const h of (list.length ? list : [150000, 60000, 25000, 12000, 6000, 2500]).map(Number)) { await go(`${h} m`, (h) => over(MID, h, h * 1.1, 0.6, 0), h); await look(`down${h}${tag}`); } }
    if (what === 'ward') { await mid(); for (const w of list) { await go(w, async ([w, s, h]) => { const d = wardMid(w); hour(B, d, s); return over(d, h, h * 1.6, 0.6, 60); }, [w, sun, +(extra ?? 700)]); await look(`ward-${w}${tag}`); } }
    if (what === 'tour') { await mid(); await go('hour', (s) => hour(B, MID, s), sun); for (const [n, h, off, a, up] of [['high', 2600, 5200, 0.6, 0], ['low', 320, 2400, 2.2, 300], ['street', 90, 700, 3.9, 160], ['far', 900, 6500, 5, 500]]) { if (list.length && !list.includes(n)) continue; await go(n, (a) => over(MID, ...a), [h, off, a, up]); await look(`tour-${n}${tag}`); } }
    if (what === 'plain') { await mid(); for (const k of list) { await go(k, async ([k, s, h]) => { const r = { 1: 11 }; let n = 0, got = null; for (let i = 0; i < 4000 && !got; i++) { const face = (i * 7 + 1) % 6, X = 2 + ((i * 37) % (L.N / 32 - 4)), Y = 2 + ((i * 91 + 5) % (L.N / 32 - 4)), f = C.flavourOf(L, face, X * 32 + 16, Y * 32 + 16); if (f === k || (+k && ++n === +k)) got = [face, X, Y, f]; } const d = new V(...L.spot(got[0], got[1] * 32 + 16, got[2] * 32 + 16)); hour(B, d, s); return [got, await over(d, h, h * 1.7, 0.6, 30)]; }, [k, sun, +(extra ?? 500)]); await look(`plain-${k}${tag}`); } }
    if (what === 'other') { await go('to', (i) => to(i), +more); for (const h of (extra ?? '0,3000').split(',').map(Number)) { await go(`${h}`, async ([h, s]) => { const d = new V(0.31, 0.22, 1).normalize(); hour(B, d, s); return h ? over(d, h, h * 1.4, 0.6, 30) : eye(d.clone().multiplyScalar(B.def.radius * 2.9), new V(), 3); }, [h, sun]); await look(`other${more}-${h}${tag}`); } }
  }
  ok('no errors', true); done();
};
