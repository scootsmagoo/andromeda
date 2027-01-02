// Loses and regains the mouse in every way a browser can manage, in real time. Run a dev server, then: node tools/shot.mjs tools/mouse.mjs
export default async (p, shot, base) => {
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.routeWebSocket(/.*/, () => {});
await p.goto(`${base.replace(/\/$/, '')}/?quality=low`); await p.waitForFunction(() => window.andromeda, null, { timeout: 60000 }); await p.waitForTimeout(1500);
// Drawing is slow without a GPU, and not what this is about.
await p.evaluate(() => { andromeda.world.draw = () => {}; });
const st = () => p.evaluate(() => ({ locked: andromeda.input.locked, el: !!document.pointerLockElement, paused: andromeda.paused, mode: andromeda.mode, en: andromeda.input.enabled, stick: [andromeda.input.stick.x, andromeda.input.stick.y].map((v) => +v.toFixed(2)) }));
const say = async (l) => console.log(l.padEnd(34), JSON.stringify(await st()));
const btn = p.locator('button:visible').first(); console.log(await btn.innerText()); await btn.click(); await p.waitForTimeout(800); await say('start');
for (const [n, k] of [['N desk', 'KeyN'], ['M map', 'KeyM'], ['O journal', 'KeyO']]) { await p.keyboard.press(k); await p.waitForTimeout(500); await say(n + ' open'); await p.keyboard.press('Escape'); await p.waitForTimeout(700); await say(n + ' closed'); }
// Open and shut faster than the browser answers.
await p.keyboard.press('KeyN'); await p.waitForTimeout(60); await p.keyboard.press('Escape'); await p.waitForTimeout(700); await say('quick open and shut');
await p.keyboard.press('KeyP'); await p.waitForTimeout(500); await say('paused'); await p.keyboard.press('Escape'); await p.waitForTimeout(800); await say('Escape again');
// The browser taking it away in a conversation.
await p.evaluate(() => { const g = andromeda; g.hushWas = g.hush; g.hush = () => { delete g.hush; return true; }; document.exitPointerLock(); }); await p.waitForTimeout(500); await say('lost in a conversation'); await p.waitForTimeout(1600); await say('  a moment later');
await p.evaluate(() => { const el = document.getElementById('view'), was = el.requestPointerLock.bind(el); let n = 0; el.requestPointerLock = () => (n++ < 2 ? (document.dispatchEvent(new Event('pointerlockerror')), Promise.reject(new Error('no'))) : was()); });
await p.keyboard.press('KeyN'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(500); await say('refused twice'); await p.mouse.move(700, 300); await p.mouse.move(720, 330); await say('  the free cursor steers'); await p.waitForTimeout(3200); await say('  taken back by itself');
await p.keyboard.down('ArrowRight'); await p.waitForTimeout(900); await say('arrow right'); await p.keyboard.up('ArrowRight'); await p.waitForTimeout(900); await say('  let go');
await p.evaluate(() => { const g = andromeda, w = g.deals.update; let n = 0; g.deals.update = function (...a) { if (n++ < 5) throw new Error('a test of a bad frame'); return w.apply(this, a); }; g.t0 = g.time; }); await p.waitForTimeout(900); console.log('goes on after bad frames', await p.evaluate(() => andromeda.time - andromeda.t0 > 0.2));
};
