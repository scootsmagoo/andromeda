// The peoples, pictured in the people viewer. node tools/shot.mjs tools/kin.mjs <what ...>   what: bodies | a people's name | line
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  page.on('console', (m) => m.type() !== 'debug' && console.log('  >', m.text().slice(0, 400)));
  await page.goto(`${base}/tools/dev/people.html`);
  await page.waitForFunction(() => window.look);
  const look = async (name, o) => { console.log(name, JSON.stringify(await page.evaluate((x) => window.look(x), o))); await shot(name); };
  const ID = ['veshi', 'korrum', 'ithiri', 'tessar', 'nuumi', 'thessil', 'kyth', 'unowned'], T = [1.04, 0.78, 1.16, 1.08, 0.84, 1.22, 1, 1.03];
  const S = +(process.env.SEED ?? 1);
  for (const what of args) {
    const [name, view = 'all'] = what.split(':'), k = ID.indexOf(name), c = 16 + k, h = T[k];
    if (k >= 0) {
      // Five of them in front, walking and from the side; faces; and as they are seen across a square.
      const five = [0, 1, 2, 3, 4].map((i) => [c, S + i]);
      if (/all|front/.test(view)) await look(`${name}-front`, { who: five, gap: 1.05 * Math.max(1, h), far: 5.6 * h, eye: 1.35 * h, at: 0.98 * h, turn: [0.25, 0, -0.2, 0.1, -0.3], fov: 32 });
      if (/all|face/.test(view)) await look(`${name}-face`, { who: five.slice(0, 4), gap: 0.62, far: 1.75, eye: 1.62 * h, at: 1.6 * h, turn: [0.35, 0, -0.75, -0.2], fov: 30 });
      if (/all|side/.test(view)) await look(`${name}-side`, { who: [[c, S, 1.3], [c, S + 1, 1.3], [c, S + 2, 1.3], [c, S + 3, 0, 1]], gap: 1.5, far: 6 * h, eye: 1.2 * h, at: 0.95 * h, turn: [1.57, 2.6, 0.5, -1.3], fov: 32 });
      if (/far/.test(view)) await look(`${name}-far`, { who: [...five, [0, 5], [0, 6]], gap: 1.2, far: 40, eye: 1.7, at: 1, turn: 0.2, fov: 12 });
      if (/act/.test(view)) await look(`${name}-act`, { who: [[c, S, 0, 1, 1, [0, 0, 0, 0, 0, 0, 0, 0, 3]], [c, S + 1, 0, 0, 1, [0, 0, 0, 0, 0, 0, 0, 0, 2]], [c, S + 2, 0, 1, 0.6], [c, S + 3, 0, 0, 1, [0.18, 1.5, -0.12, 1, -0.18, 1.5, -0.12, 1, 0.9, 0.3]], [c, S + 4]], gap: 1.15, far: 6, eye: 1.3, at: 0.8, turn: 0.3, off: [[4, 'armR'], [4, 'head']], shot: [0, 2, 4], fov: 34 });
    }
    if (what === 'line') for (const n of [0, 1]) await look(`line${n}`, { who: ID.map((_, i) => [16 + i, S + n]), gap: 1.12, far: 8.4, eye: 1.5, at: 1.0, turn: 0.15, fov: 34 });
    if (what === 'far') await look('far', { who: [[0, 3], ...ID.map((_, i) => [16 + i, S + 1, 1.3]), [0, 4]], gap: 1.6, far: 40, eye: 2.2, at: 1, turn: [0, 0.4, 0.2, 0, -0.3, 0.6, 0, 0.3, -0.2, 0], fov: 14 });
    if (what === 'night') await look('night', { who: ID.map((_, i) => [16 + i, S + 2]), gap: 1.1, far: 8.2, eye: 1.5, at: 1.0, turn: 0.15, fov: 34, night: true });
    if (what === 'bodies') {
      const B = ['m-jacket', 'm-vest', 'm-suit', 'm-double', 'f-skirt', 'f-suit', 'f-midi', 'f-flapper', 'm-work', 'f-work', 'm-robe', 'f-robe', 'm-stout', 'f-stout', 'm-tall', 'f-tall'];
      for (const [i, l] of [B.slice(0, 8), B.slice(8)].entries()) await look(`bodies${i}`, { who: l.map((_, k) => [0, k + 1]), be: l.map((b) => [b, 'm5']), gap: 1, far: 7.6, eye: 1.3, at: 0.95, turn: 0.35 });
    }
  }
};
