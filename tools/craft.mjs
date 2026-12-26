// Pictures of the ships you can buy, in space and on the ground, plus their build times and one line-up with a person for scale.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/craft.mjs [ship ...] [line] [hurt] [sheet] [swap]
const VIEWS = {
  wayfarer: { front: [-14, 6, -17], rear: [13, 5, 18], land: [-15, 1, -15] },
  needle: { front: [-9.5, 4, -13], rear: [9, 3.6, 13], land: [-10, 0.8, -12] },
  corsair: { front: [-19, 8, -26], rear: [19, 8, 27], land: [-21, 0, -24] },
  drayhorse: { front: [-34, 15, -48], rear: [36, 17, 48], land: [-36, 0, -46] },
  bulwark: { front: [-25, 11, -33], rear: [27, 12, 33], land: [-27, 0, -31] },
  palatine: { front: [-44, 18, -72], rear: [46, 22, 74], land: [-52, 0, -66] },
};
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/tools/dev/craft.html?q=${process.env.Q ?? 'low'}`);
  await page.waitForFunction(() => window.look, null, { timeout: 120000 });
  const ids = Object.keys(VIEWS).filter((id) => !args.length || args.includes(id));
  const see = async (name, o) => { console.log(name, JSON.stringify(await page.evaluate((o) => window.look(o), o))); await shot(name); };
  for (const id of ids) {
    console.log(JSON.stringify(await page.evaluate((id) => window.measure(id), id)));
    const v = VIEWS[id];
    await see(`${id}-front`, { id, cam: v.front, sun: 35, az: -40, fov: 45, state: { throttle: 0.8 } });
    await see(`${id}-rear`, { id, cam: v.rear, sun: 35, az: 120, fov: 45, state: { throttle: 1, boost: 0.4 } });
    await see(`${id}-landed`, { id, cam: v.land, at: [0, -1, 0], ground: true, sun: 28, az: -50, fov: 45, settle: 14, state: { gear: 1 } });
    await see(`${id}-cockpit`, { id, sun: 35, az: 60, alt: 60000, at: [0, -0.8, -10], state: { cockpit: true } });
  }
  if (!args.length || args.includes('hurt')) for (const id of args.includes('hurt') && ids.length ? ids : ['corsair']) {
    const v = VIEWS[id].front;
    await see(`${id}-hurt`, { id, cam: v, sun: 35, az: -40, fov: 45, aim: [-300, 120, -300], state: { throttle: 0.6, damage: 0.95 } });
  }
  if (!args.length || args.includes('line')) await see('line', { id: 'wayfarer', line: true, ground: true, planet: 'desert', cam: [6, 5, -34], at: [47, 2, 14], sun: 32, az: -40, fov: 60, settle: 16, state: { gear: 1 } });
  if (args.includes('swap')) for (const r of await page.evaluate(() => window.swap())) console.log('swap', JSON.stringify(r));
  if (args.includes('sheet')) {
    await page.evaluate(() => window.sheet([null]));
    await shot('sheet');
  }
};
