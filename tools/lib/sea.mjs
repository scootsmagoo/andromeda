// Helpers for scripts that go into the sea. After `play(...)`: await wet(page); then in the page: sea({ type, deep, sun, coast }) dive(m) heading(yaw, pitch) swimTo(p)
export const wet = (page) => page.evaluate(async () => {
  const g = window.andromeda, w = g.world; Object.assign(window, { g, w });
  const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { Terrain } = await import('/src/universe/terrain.ts');
  const { tangents } = await import('/src/render/life-mesh.ts');
  /** Somewhere the bed is about `deep` metres down, within reach of a coast, on the nearest world of a type that has a sea. Leaves the player floating there. */
  window.sea = async (o = {}) => {
    const { type = 'terran', deep = 8, sun = 0.6, nth = 0 } = o; let n = nth;
    for (const s of [w.sys.star, ...starsNear(w.sys.star.pos, 40)]) for (const [i, d] of generateSystem(s).planets.entries()) {
      if (d.type !== type || !d.ocean || n-- > 0) continue;
      const T = new Terrain(d), R = d.radius, H = (v) => T.height(v.x, v.y, v.z); let got = null, beach = null;
      for (let k = 0; k < 4000 && !got; k++) {
        const a = k * 2.39996, z = 0.75 - (k % 397) / 397 * 1.5, r = Math.sqrt(1 - z * z), p = new V(Math.cos(a) * r, z, Math.sin(a) * r), h = H(p);
        if (h < 2 || h > 25 || T.cityAt(p.x, p.y, p.z, 1.6)) continue;
        const [e, f] = tangents(p);
        for (let q = 0; q < 8 && !got; q++) for (let m = 20; m < (deep > 60 ? 9000 : 1400) && !got; m += 15 + m * 0.02) {
          const v = p.clone().multiplyScalar(R).addScaledVector(e, Math.cos(q * 0.785) * m).addScaledVector(f, Math.sin(q * 0.785) * m).normalize(), D = -H(v);
          if (Math.abs(D - deep) < Math.max(0.6, deep * 0.06)) { got = v; beach = p; }
        }
      }
      if (!got) return `no ${deep} m on ${d.name}`;
      if (g.walker) { g.board?.(); await run(0.2); }
      if (g.world.sys.star.seed !== s.seed) { g.arrive(s, i); await run(0.5); }
      const b = w.planets[i], f = g.flight; hour(b, got, sun);
      const spot = { index: -1, wild: true, seed: 1, name: 'Shore', faction: -1, radius: 120, dome: false, x: beach.x, y: beach.y, z: beach.z, h: H(beach) };
      g.put({ key: 'fshore', name: 'Shore', kind: 'shore', pos: beach.clone().multiplyScalar(R).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: spot }, true);
      const t = await until(() => f.mode === 'landed', 90); if (f.mode !== 'landed') return ['did not land', f.mode, t];
      if (g.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => g.mode === 'foot', 12);
      window.B = b; window.SPOT = got; window.BEACH = beach; hour(b, got, sun);
      float(got, o.at ?? 0); await run(1.5);
      return { world: d.name, type: d.type, deep: F(-H(got), 1), swims: g.walker.swimming, wave: F(d.ocean.wave), at: F(g.walker.pos.length() - R) };
    }
    return `no ${type} sea`;
  };
  /** Puts the player in the water over a direction, eyes `down` metres under the surface, looking out to deeper water. */
  window.float = (dir, down = 0, yaw = 0) => {
    const W = g.walker, R = W.on.body.def.radius, [e, f] = tangents(dir); let best = 0, low = 1e9;
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, h = W.on.body.heightAt(dir.clone().multiplyScalar(R).addScaledVector(e, Math.cos(a) * 60).addScaledVector(f, Math.sin(a) * 60).normalize()); if (h < low) { low = h; best = a; } }
    const d = e.clone().multiplyScalar(Math.cos(best + yaw)).addScaledVector(f, Math.sin(best + yaw)), p = dir.clone().multiplyScalar(R - 1.35 - down);
    W.enter(p.clone().applyQuaternion(W.on.quat).add(W.on.pos), d.clone().applyQuaternion(W.on.quat)); W.pos.copy(p); W.vel.set(0, 0, 0); W.pitch = 0;
  };
  window.heading = (yaw, pitch) => { const W = g.walker, u = W.pos.clone().normalize(); W.fwd.applyAxisAngle(u, yaw); W.pitch = pitch; };
  /** Films the player from somewhere else: angle round them from behind, height angle, metres. `film()` gives the camera back. */
  window.film = (yaw, pitch = 0.1, far = 3.2) => {
    const W = g.walker, C = Object.getPrototypeOf(W).camera; if (yaw === undefined) { delete W.camera; return; }
    W.camera = function (pos, quat, dt) {
      C.call(this, pos, quat, dt); const Q = this.on.quat, u = this.pos.clone().normalize(), f = this.face.clone().negate().applyAxisAngle(u, yaw), mid = this.pos.clone().addScaledVector(u, 1.1);
      const e = mid.clone().addScaledVector(f, Math.cos(pitch) * far).addScaledVector(u, Math.sin(pitch) * far), z = e.clone().sub(mid).normalize(), x = u.clone().cross(z).normalize(), y = z.clone().cross(x);
      pos.copy(e).applyQuaternion(Q).add(this.on.pos); quat.setFromRotationMatrix(g.world.camera.matrixWorld.clone().makeBasis(x, y, z)).premultiply(Q);
    };
  };
  window.depth = () => -(g.walker.pos.length() - g.walker.on.body.def.radius) - 1.35;
  window.state = () => { const W = g.walker; return { deep: F(depth()), bed: F(-W.on.floor(W.pos)), v: F(W.vel.length()), swim: W.swimming, under: F(W.under), up: W.grounded, hull: F(g.armed.kit.hull) }; };
});
