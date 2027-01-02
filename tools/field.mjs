// Walks up to one of each sort of place out in the open and takes its picture.
// Run a dev server, then: SKY=small SHOTS=shots node tools/shot.mjs tools/field.mjs [kind ...]   Kinds: see src/universe/sites.ts
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  const kinds = args.length ? args : await page.evaluate(async () => Object.keys((await import('/src/game/places/index.ts')).PLACES));
  for (const k of kinds) {
    const r = await go(k, (k) => site(k), k);
    ok(`${k} is there`, r?.built);
    await look(`site-${k}`);
  }
  done();
};
