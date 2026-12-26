// How far planted feet slip over the ground, and how far they sink or float, per gait.
export default async (page, _shot, base) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(base + '/tools/dev/android.html');
  await page.waitForFunction(() => window.dev?.buildMs);
  console.log(JSON.stringify(await page.evaluate(() => {
    dev.open('barren', 0, 0.62);
    dev.cam(0,3,2,1); dev.W.place(dev.feet.clone(), new dev.THREE.Quaternion(), dev.feet, 0);
    const T = dev.THREE, find = [], res = {};
    dev.android.group.traverse((o) => o.isBone && find.push(o));
    // Toe bones hang under the feet: deepest single-child chain ends below the pelvis.
    const toes = find.filter((b) => Math.abs(b.position.z + 0.085) < 1e-6);
    for (const [name, p, turn] of [['walk', { speed: 1.4 }], ['jog', { speed: 4.8 }], ['sprint', { speed: 9.5 }], ['strafe', { speed: 4.8, strafe: 1, forward: 0 }], ['back', { speed: 4.8, forward: -1 }], ['idle', { speed: 0 }]]) {
      dev.set({ strafe: 0, forward: 1, ...p });
      dev.walk(1.2);
      const last = [null, null]; let slip = 0, travel = 0, n = 0, low = 9, high = -9, down = 0;
      for (let i = 0; i < 240; i++) {
        dev.walk(1 / 240, 1 / 240);
        dev.android.group.updateMatrixWorld(true);
        toes.forEach((t, k) => {
          const w = t.getWorldPosition(new T.Vector3()).add(dev.W.camPos), r = dev.body;
          const h = w.distanceTo(r.pos) - r.def.radius - r.groundHeight(w) - 0.012;
          if (h < 0.012) {
            down++; low = Math.min(low, h);
            if (last[k]) { const d = w.clone().sub(last[k]); slip += d.length(); n++; }
            last[k] = w;
          } else last[k] = null;
        });
        travel += (p.speed ?? 0) / 240;
      }
      res[name] = { slipPerStanceMetre: +(slip / Math.max(1e-6, (n / 240) * (p.speed || 1))).toFixed(3), lowest: +low.toFixed(3), duty: +(down / 480).toFixed(2) };
    }
    return res;
  }), null, 1));
};
