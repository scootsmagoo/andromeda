// The rarer traffic: landing in a hall, over a city, a wild system, hailing, and cleaning up.
export default async (page, shot, base) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(base + '/tools/dev/station.html');
  await page.waitForFunction(() => window.dev);
  const ev = async (name, fn, pic = false) => { console.log(name, JSON.stringify(await page.evaluate(fn))); if (pic) await shot('jobs-' + name); };
  await ev('landing', async () => {
    dev.capital(0); dev.station(0); const V = dev.THREE.Vector3, D = dev.st.docks[0].pos, l = new V(), seen = {}; dev.me.copy(dev.st.toWorld(new V(-46, 6, 60).add(D), new V())); dev.mv.set(0, 0, 0); dev.traffic();
    let clip = 1e9, close = 1e9, first = null;
    for (let i = 0; i < 6000; i++) {
      dev.run(0.1);
      const near = dev.tr.contacts;
      for (const c of near) {
        dev.st.toLocal(c.pos, l); if (l.length() < 3000 && c.job !== 'moored') { const g = dev.st.clearance(l) ; if (g < clip) { clip = g; seen.clip = [c.job, c.cls, l.toArray().map(Math.round), +g.toFixed(1)]; } }
        for (const d of near) if (d !== c && c.job !== 'wing' && d.job !== 'wing') { const s = c.pos.distanceTo(d.pos) - c.radius - d.radius; if (s < close) { close = s; seen.close = [c.job, d.job, c.cls, d.cls, +s.toFixed(1)]; } }
        if ((c.job === 'arrive' || c.job === 'depart') && Math.abs(l.x - D.x) < 70 && l.z < D.z + 60 && l.y > D.y + 3) { seen[c.job] = (seen[c.job] ?? 0) + 1; if (!first) first = c; }
      }
      if (first && i > 600) break; if (!first) continue; break;
    }
    dev.view([-46, 7, 75], first ? dev.st.toLocal(first.pos, new V()).sub(D).add(new V(27 * dev.st.side, 2.65, 36)).toArray().map((v, i) => i ? v : v * dev.st.side) : [20, 5, -40], true, 70); await dev.draw(); return seen;
  }, true);
  await ev('ten-minutes', () => {
    const V = dev.THREE.Vector3, l = new V(), out = { n: [], ids: new Set() }; let clip = 1e9, close = 1e9;
    dev.me.copy(dev.st.toWorld(new V(-2400, 500, 1500), new V()));
    for (let i = 0; i < 6000; i++) { const r = dev.run(0.1); if (i % 1000 === 0) out.n.push(r.n);
      const cs = dev.tr.contacts; for (const c of cs) { out.ids.add(c.id); if (!Number.isFinite(c.pos.x + c.vel.x)) out.nan = c.job; dev.st.toLocal(c.pos, l); if (c.job !== 'moored' && l.length() < 2500) { const g = dev.st.clearance(l); if (g < clip) { clip = g; out.clip = [c.job, c.cls, l.toArray().map(Math.round), +g.toFixed(1)]; } }
        for (const d of cs) if (d !== c && c.job !== 'wing' && d.job !== 'wing') { const s = c.pos.distanceTo(d.pos) - (c.radius + d.radius) * 0.5; if (s < close) { close = s; out.close = [c.job, d.job, c.cls, d.cls, +s.toFixed(1)]; } } } }
    out.ids = out.ids.size; return out; });
  await ev('hail', () => { const p = dev.tr.contacts.find((c) => c.job === 'patrol'); if (!p) return 'no patrol'; const d0 = p.pos.distanceTo(dev.me); dev.tr.react(p.id); dev.tr.react('nobody'); const a = p.job; dev.run(25); return [a, p.job, Math.round(d0), Math.round(p.pos.distanceTo(dev.me))]; });
  await ev('city', async () => {
    const V = dev.THREE.Vector3, b = dev.W.planets.filter((q) => q.terrain?.cities?.length).sort((x, y) => y.terrain.cities.length - x.terrain.cities.length)[0]; if (!b) return 'no city';
    const c = b.terrain.cities[0], n = new V(c.x, c.y, c.z).normalize(), g = b.def.radius + c.h + 4000;
    const place = () => { dev.me.copy(n).multiplyScalar(g); const w = b.toWorld ? b.toWorld(dev.me, new V()) : dev.me.applyQuaternion(b.quat ?? b.spin ?? new dev.THREE.Quaternion()).add(b.pos); dev.me.copy(w); };
    place(); dev.mv.set(0, 0, 0); dev.traffic(); const r = [];
    for (let i = 0; i < 6; i++) { r.push(dev.run(15).jobs); place(); }
    const cs = dev.tr.contacts.filter((q) => q.job === 'climb' || q.job === 'circle').map((q) => [q.job, q.cls, Math.round(q.pos.distanceTo(b.pos) - b.def.radius), Math.round(q.pos.distanceTo(dev.me)), Math.round(q.vel.length())]);
    const t = dev.tr.contacts.filter((q) => q.job === 'climb' || q.job === 'circle').sort((x, y) => x.pos.distanceTo(dev.me) - y.pos.distanceTo(dev.me))[0];
    if (t) { const up = t.pos.clone().sub(b.pos).normalize(), s = up.clone().cross(new V(0, 1, 0)).normalize(); dev.look(t.pos.clone().addScaledVector(s, t.radius * 4).addScaledVector(up, t.radius * 2.2), t.pos, up); dev.W.camera.fov = 60; dev.W.camera.updateProjectionMatrix(); await dev.draw(); }
    return { r, cs }; }, true);
  await ev('wild', async () => {
    const V = dev.THREE.Vector3, { starsNear } = await import('/src/universe/galaxy.ts'); let tried = 0, met = 0, kinds = new Set(), max = 0;
    for (const s of starsNear([9000, 60, 2000], 60).slice(0, 40)) { dev.W.loadSystem(s); if (dev.W.sys.civ.faction !== null && dev.W.sys.civ.faction !== undefined) continue; dev.W.spinPlanets(100); const p = dev.W.planets[0]; if (!p) continue; dev.me.copy(p.pos).add(new V(0, 0, p.def.radius * 2)); dev.traffic(); const r = dev.run(400, 0.1); tried++; if (r.n) met++; max = Math.max(max, r.n); dev.tr.contacts.forEach((c) => kinds.add(c.kind + '/' + c.faction)); }
    return { tried, met, max, kinds: [...kinds] }; });
  await ev('dispose', () => {
    dev.capital(0); const m = dev.W.renderer.info.memory, k = () => [m.geometries, m.textures, dev.W.scene.children.length, dev.W.fx.children.length], r = [];
    for (let i = 0; i < 3; i++) { dev.station(0); dev.traffic(); dev.run(1); dev.view([-3400, 900, 2600], [0, 0, 0]); dev.W.draw(); dev.all.forEach((q) => q.dispose()); dev.tr.dispose(); r.push(k()); }
    return r; });
};
