// Takes the graphics card away from a running game, as a driver reset does, and watches it save, say so, start again lighter, and give up asking after the third. SHOTS=dir node tools/shot.mjs tools/lostcard.mjs
export default async (page, shot, base) => {
  let bad = 0; const is = (what, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', what, more); };
  await page.goto(base); 
  for (const [i, want] of ['low', 'low', null].entries()) {
    await page.waitForFunction(() => window.andromeda && !document.querySelector('.loading'), null, { timeout: 60000 });
    if (i) is('starts again lighter', await page.evaluate(() => andromeda.world.quality) === 'low', await page.evaluate(() => `${andromeda.world.quality}, saved choice ${andromeda.save.quality}`));
    await page.evaluate(() => { delete localStorage['andromeda.save']; const c = document.getElementById('view'); c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); });
    await page.waitForSelector('.loading', { timeout: 5000 }); await page.waitForTimeout(300);
    const said = await page.evaluate(() => document.querySelector('.loading').textContent); is(want ? 'says what it does' : 'says what to try', want ? /Restarting with low graphics/.test(said) : /reload this page/.test(said), said);
    is('saved', await page.evaluate(() => !!localStorage['andromeda.save'])); await shot(`lost-${i}`);
    if (want) await page.waitForEvent('load', { timeout: 15000 }); else { let again = false; page.once('load', () => { again = true; }); await page.waitForTimeout(5000); is('does not go round for ever', !again); }
  }
  console.log(bad ? `${bad} BAD` : 'all well');
};
