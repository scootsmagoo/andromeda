// Looks over the flagship inside and out, then walks her. Run a dev server, then:
// SHOTS=shots node tools/shot.mjs tools/flagship.mjs [part ...]   Parts: day low stern far night hurt hangar promenade street mess school quarters home bridge garden engine helm walk cost
const O = [0, -140, 150], B = [0, 300, 282], G = [0, 56, -360], E = [0, -24, 600];
const at = (o, ...p) => p.map((q) => [q[0] + o[0], q[1] + o[1], q[2] + o[2]]);
const VIEWS = {
  day: [['day', [-1150, 520, -1250], [40, 20, 60], 50], ['day-close', [-330, 210, -330], [40, 130, 330], 60]],
  low: [['low', [620, -420, -1050], [0, -20, 20], 58], ['approach', [0, -116, 900], [0, -122, 200], 58]],
  stern: [['stern', [820, 260, 1420], [0, 10, 300], 55], ['city', [230, 330, 720], [0, 150, 280], 60]],
  far: [['far', [-9000, 3800, -14000], [0, 0, 0], 30], ['speck', [-60000, 20000, -90000], [0, 0, 0], 40]],
  hangar: [['hangar', ...at(O, [-40, 7, 84], [14, 6, -60]), 68], ['fighters', ...at(O, [2, 4, -8], [27, 2, -40]), 60], ['mouth', ...at(O, [-24, 12, 210], [4, 14, 40]), 62]],
  promenade: [['promenade', ...at(O, [90, 1.75, -30], [85, 3, -122]), 68], ['lobby', ...at(O, [88, 1.75, -100], [30, 4.5, -118]), 72]],
  street: [['street', ...at(O, [5.4, 1.75, -128], [-1.6, 4, -200]), 70], ['street-high', ...at(O, [-7, 9, -150], [3, 3, -230]), 68], ['street-end', ...at(O, [6, 1.7, -300], [-3, 5.4, -334]), 70]],
  mess: [['mess', ...at(O, [-15, 2.2, -150], [-46, 1.6, -180]), 72]],
  school: [['school', ...at(O, [13.6, 1.9, -144], [30, 1.5, -163]), 76], ['school-back', ...at(O, [32.6, 1.7, -158], [14, 1.4, -146]), 74]],
  quarters: [['quarters', ...at(O, [36.6, 1.6, -224], [37.2, 1.3, -260]), 66], ['door', ...at(O, [35.6, 1.4, -238.4], [39.6, 0.9, -243.6]), 70]],
  home: [['home', ...at(O, [40.3, 1.65, -243.8], [47.6, 1.2, -242.6]), 82]],
  bridge: [['bridge', ...at(B, [4.6, 5.5, 8.6], [-1.8, 4.2, -20]), 72], ['chair', ...at(B, [0, 4.92, -8.85], [0, 2.6, -20]), 66], ['pit', ...at(B, [15, 1.7, -13], [-6, 3.2, 6]), 76]],
  garden: [['garden', ...at(G, [-19, 1.75, 40], [2, 6, -12]), 72], ['garden-out', ...at(G, [5, 1.75, -49], [-2, 10, 40]), 74]],
  engine: [['engine', ...at(E, [-24, 1.8, -37], [8, 5, 14]), 74], ['engine-mid', ...at(E, [0, 1.75, -26], [3, 5, 14]), 76]],
};
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p);
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(base.replace(/\/$/, '') + '/tools/dev/flagship.html');
  await page.waitForFunction(() => window.dev, null, { timeout: 120000 });
  await page.evaluate(async () => { await (await import('/src/render/figure-load.ts')).loadPeople(false); });
  console.log('built', JSON.stringify(await page.evaluate(() => dev.finish())));
  const go = async (label, fn, arg) => console.log(label, JSON.stringify(await page.evaluate(fn, arg)));
  const outside = ['day', 'low', 'stern', 'far'];
  for (const [p, list] of Object.entries(VIEWS)) if (part(p)) for (const [name, from, to, fov] of list) {
    await go(name, async ([from, to, fov, people]) => { dev.view(from, to, fov); if (people) dev.crowd(260); return dev.draw(0); }, [from, to, fov, !outside.includes(p)]);
    await shot(name);
  }
  if (part('hero')) { await go('hero', () => { const q = dev.ship.quat.clone(); dev.hero(); const r = dev.draw(0); dev.back = q; return r; }); await shot('hero'); await page.evaluate(() => dev.ship.quat.copy(dev.back)); }
  if (part('helm')) {
    await go('ahead', () => dev.steer(40, { yaw: 0, pitch: 0, throttle: 1 }));
    await go('turn', () => dev.steer(9, { yaw: 1, pitch: 0.4, throttle: 0.9 }));
    await go('look', () => { dev.view([-700, 420, 1750], [0, 40, 0], 58); return dev.draw(0); });
    await shot('helm');
    await go('stop', () => dev.steer(60, { yaw: 0, pitch: 0, throttle: 0 }));
  }
  if (part('night')) { await go('night', () => { dev.ship.pos.copy(dev.body.pos).addScaledVector(dev.sun, -dev.body.def.radius * 1.9).addScaledVector(dev.side, dev.body.def.radius * 0.2); dev.face(dev.side); dev.view([-900, 380, -1100], [40, 30, 60], 52); return dev.draw(0); }); await shot('night'); }
  if (part('hurt')) { await go('hurt', () => { dev.ship.damage = 0.75; dev.view([-900, 420, -1000], [40, 30, 100], 52); return dev.draw(0); }); await shot('hurt'); }
  if (part('cost')) await go('cost', () => dev.cost());
  if (part('walk')) await go('walk', () => {
    // Fills each zone from its lifts by walking, a step at a time, and looks for ways out into the dark.
    const s = dev.ship, V = dev.THREE.Vector3, p = new V(), out = {}, O = [0, -140, 150];
    let decks = []; const rooms = { hall: [0, 0, 30], concourse: [89, 0, 0], lobby: [30, 0, -116], street: [5, 0, -300], mess: [-46.5, 0, -168], school: [15.5, 0, -156], quarters: [37.6, 0, -300], cabin: [42, 0, -241] };
    for (const l of s.lifts) {
      if (l.zone === 'decks' && l.name !== 'Hangar') { out[l.name] = decks.some((q) => q.distanceTo(l.pos) < 1) ? 'on foot from the hangar' : 'CUT OFF'; continue; }
      const seen = new Map(), key = (q) => `${Math.round(q.x / 0.5)},${Math.round(q.z / 0.5)},${Math.round(q.y / 1.2)}`, q0 = l.pos.clone(); q0.y = s.floor(q0.x, q0.y + 0.1, q0.z);
      const list = [q0]; let lost = 0, thru = 0; seen.set(key(q0), q0);
      for (let i = 0; i < list.length && i < 400000; i++) {
        const c = list[i];
        for (let a = 0; a < 8; a++) {
          p.copy(c); p.x += Math.cos(a * 0.7854) * 0.5; p.z += Math.sin(a * 0.7854) * 0.5; s.collide(p, 0.4);
          const h = s.floor(p.x, p.y, p.z);
          if (h === null) { lost++; continue; }
          if (Math.hypot(p.x - c.x, p.z - c.z) > 1.2) thru++;
          if (h > p.y + 0.43) continue;
          const n = p.clone(); n.y = h; const k = key(n);
          if (!seen.has(k)) { seen.set(k, n); list.push(n); }
        }
      }
      if (l.name === 'Hangar') decks = list;
      const near = (t) => list.some((q) => q.distanceTo(t) < 1.2), r = { cells: list.length, lost, thru };
      if (l.zone === 'decks') r.rooms = Object.entries(rooms).filter(([, t]) => !near(new V(t[0] + O[0], t[1] + O[1], t[2] + O[2]))).map(([n]) => `NOT ${n}`);
      if (l.zone === 'bridge') r.chair = near(s.chairPos), r.pit = near(new V(1.5, 300, 270.5));
      s.update(0, dev.time, s.toWorld(l.pos.clone().setY(l.pos.y + 1.7), new V()));
      r.walks = s.walks.length; r.badWalks = s.walks.filter((w) => { for (let t = 0; t <= w.length; t += 1) { p.copy(w.pos).addScaledVector(w.dir, t); const q = p.clone(); s.collide(p, 0.3); if (s.floor(p.x, p.y, p.z) === null || p.distanceTo(q) > 0.12) return true; } return false; }).map((w) => w.pos.toArray().map((v, i) => Math.round((v - ({ bridge: [0, 300, 282], garden: [0, 56, -360], engine: [0, -24, 600] }[l.zone] ?? O)[i]) * 10) / 10).join(' '));
      out[l.name] = r;
    }
    let gap = 1e9; const d = s.docks[0].pos; for (let z = s.approach.z; z > d.z; z -= 5) gap = Math.min(gap, s.clearance(new V(d.x, d.y + 10, z)));
    out.approachGap = +gap.toFixed(1); out.gaps = [[0, 0, -1000], [0, 200, 0], [600, 0, 300], [0, 0, 0], [0, 310, 200]].map((q) => +s.gap(new V(...q)).toFixed(1));
    return out;
  });
};
