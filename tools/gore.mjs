// What the weapons do to people who have given up, in the test room. Args: weapon ids. SKY=small saves time.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(base + '/tools/dev/firefight.html');
  await page.waitForFunction(() => window.dev?.ready);
  await page.evaluate(() => {
    /** The crew with their hands up, in a row two metres off. */
    window.lineUp = async (arm) => {
      const f = dev.crew(['hand', 'guard', 'heavy', 'hand']), V = dev.V;
      f.kit.give(arm); f.kit.current = arm; f.kit.safe = true;
      dev.hold(null); dev.android.visible = false; dev.android.group.visible = false;
      f.guards.forEach((g, i) => { g.pos.set(-1.65 + i * 1.1, 0, 2.4); g.face?.set(0, 0, 1); });
      dev.feet.set(0, 0, 6.2); dev.eye.set(0, 1.65, 6.2); dev.look(0, -0.08); dev.fov(52);
      f.yieldAll();
      const { peopleNow } = await import('/src/render/figure-load.ts');
      for (let i = 0; i < 1500 && !(peopleNow() && dev.dressed && i > 20); i++) { dev.step(1e-4); await new Promise((r) => setTimeout(r, 15)); }
      return f.guards.map((g) => [g.state, g.look.crouch.toFixed(2), g.pos.toArray().map((x) => +x.toFixed(1))]);
    };
    window.fire = (i, y, held = 0) => {
      const g = dev.fight.guards[i], at = g.pos.clone(); at.y += y * (g.look.crouch > 0.5 ? 0.6 : 1);
      const d = at.sub(dev.eye).normalize();
      dev.look(Math.atan2(-d.x, -d.z), Math.asin(d.y));
      dev.input({ trigger: true, pressed: true }); dev.step(1 / 60); dev.input({ trigger: held > 0 }); if (held) dev.settle(held); dev.input({});
    };
    window.state = () => dev.fight.guards.map((g) => [g.state, Math.round(g.hull), [...(g.woe?.wreck?.off ?? [])].join('+'), g.woe?.wreck?.gone ?? false].join(' '));
  });
  for (const arm of args) {
    console.log(arm, JSON.stringify(await page.evaluate((a) => window.lineUp(a), arm)));
    await page.evaluate(() => { dev.settle(0.4); return dev.draw(); }); await shot(`${arm}-0-up`);
    await page.evaluate((a) => { const held = { carbine: 0.7, gatling: 1.8, flamer: 1, arc: 0.6, rail: 1.1 }[a] ?? 0; fire(1, 1.25, held); dev.settle(0.06); return dev.draw(); }, arm); await shot(`${arm}-1-hit`);
    console.log(JSON.stringify(await page.evaluate(() => state())));
    await page.evaluate(() => { dev.settle(0.35); dev.look(0, -0.2); return dev.draw(); }); await shot(`${arm}-2-after`);
    await page.evaluate(() => { for (let i = 0; i < 7; i++) { dev.settle(0.75); fire([1, 2, 0, 3][i % 4], [1.3, 1.5, 0.5, 1.1][i % 4]); } dev.settle(1.6); dev.look(0, -0.3); return dev.draw(); }); await shot(`${arm}-3-later`);
    console.log(JSON.stringify(await page.evaluate(() => state())), JSON.stringify(await page.evaluate(() => dev.lines.splice(0))));
  }
};
