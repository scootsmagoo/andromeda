// Day, dusk and night, with company. SHOTS says where.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(base + '/tools/dev/android.html');
  await page.waitForFunction(() => window.dev?.buildMs);
  const only = new Set(args);
  const go = async (name, code) => {
    if (only.size && !only.has(name)) return;
    console.log(name, JSON.stringify(await page.evaluate(async (c) => { new Function('dev', c)(dev); return dev.draw(); }, code)));
    await shot(name);
  };
  const tp = 'dev.cam(0,3.4,1.9,1.35,.45,62);';
  await go('day-back', `dev.open('terran',0,.55,3);dev.face(1.1);${tp}dev.set({speed:4.8});dev.walk(2.2);dev.people(60,34,4,3);dev.settle(.3);${tp}`);
  await go('day-front', `dev.set({speed:0});dev.stand(.4,4);dev.face(1.0);dev.cam(Math.PI-.3,2.6,1.5,1.1,.5,50);dev.people(26,7,2.5,5);dev.settle(4);`);
  await go('dusk-back', `dev.stand(.045,3,.5);${tp}dev.people(60,30,4,7);dev.settle(5);${tp}`);
  await go('dusk-side', `dev.face(1.4);dev.cam(1.9,2.6,1.3,1.0,0,50);dev.people(50,30,3,8);dev.settle(4);`);
  await go('night-front', `dev.stand(-.35,3,2);dev.cam(Math.PI-.4,2.4,1.45,1.1,0,50);dev.people(60,30,4,9);dev.settle(4);`);
  await go('night-back', `${tp}dev.settle(1);`);
  await go('many', `dev.stand(.5,6,2.2);dev.people(200,45,5,11);dev.cam(0,3.4,2.6,1.7,.45,62);dev.settle(5);`);
};
