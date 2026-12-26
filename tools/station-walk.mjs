// Checks the decks without eyes: docks stand on floor, walks are clear, nobody can leave by walking.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(base + '/tools/dev/station.html');
  await page.waitForFunction(() => window.dev);
  for (const a of args) console.log(a, JSON.stringify(await page.evaluate(([k, f]) => {
    const r = dev.find(k, +f); dev.station(r.i);
    const st = dev.st, V = dev.THREE.Vector3, p = new V(), bad = []; let escaped = 0, stuck = 0;
    for (const d of st.docks) if (Math.abs(st.floor(d.pos.x, d.pos.y, d.pos.z) - (d.pos.y - 2.65)) > 1e-6) bad.push('dock');
    st.walks.forEach((w, i) => { for (let t = 0; t <= w.length; t += 1) { p.copy(w.pos).addScaledVector(w.dir, t); const q = p.clone(); st.collide(p, 0.4); if (st.floor(p.x, p.y, p.z) === null || p.distanceTo(q) > 0.05) { bad.push(`walk${i}@${t}`); break; } } });
    for (let n = 0; n < 300; n++) {
      p.copy(n % 2 ? st.docks[0].pos : st.walks[n % st.walks.length].pos); p.y = st.docks[0].pos.y - 2.65; let h = n * 2.4; const from = p.clone();
      for (let i = 0; i < 900; i++) { h += Math.sin(i * 0.13 + n) * 0.1; p.x += Math.cos(h) * 0.12; p.z += Math.sin(h) * 0.12; st.collide(p, 0.4); if (st.floor(p.x, p.y, p.z) === null) { escaped++; break; } }
      if (p.distanceTo(from) < 0.5) stuck++;
    }
    const x = new V(1, 0, 0).applyQuaternion(st.quat).multiplyScalar(st.side), pl = dev.W.planets[st.def.planet].pos.clone().sub(st.pos).normalize();
    let line = 1e9; for (let z = st.approach.z; z > st.docks[0].pos.z; z -= 5) line = Math.min(line, st.clearance(new V(st.docks[0].pos.x, st.docks[0].pos.y + 10, z)));
    return { side: st.side, facing: +x.dot(pl).toFixed(3), walks: st.walks.length, bad, escaped, stuck, approachGap: +line.toFixed(1) };
  }, a.split(':'))));
};
