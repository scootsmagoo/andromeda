import { Game } from './game/game';
import { loadSave } from './game/save';
import type { Quality } from './render/pipeline';
import { inTheDark } from './core/spare';
import { loadPeople } from './render/figure-load';
import { rehearsal } from './render/rehearse';
import { kinEarly } from './render/kin';
import { prepareArms } from './render/sidearms';
import { World } from './render/world';
import { PLATING, grain, paintNow, painting } from './render/early';
import { el } from './ui/dom';
import { lighter, watchCard } from './ui/rescue';

const params = new URLSearchParams(location.search);
// Already on the page: main.ts put it there before any of this had arrived.
const loading = document.querySelector<HTMLElement>('.loading') ?? el('div', 'loading', 'Charting Andromeda');
if (!loading.isConnected) document.body.append(loading);

function fail(why: string) {
  loading.style.opacity = '1';
  loading.textContent = why;
  if (!loading.isConnected) document.body.append(loading);
}

async function boot() {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const quality = (params.get('quality') as Quality | null) ?? lighter() ?? loadSave().quality;
  paintNow([PLATING[quality === 'low' ? 'small' : 'full'], PLATING.mech]);
  const noise = await grain();
  let game: Game, card: { gone: boolean };
  try {
    const world = new World(canvas, quality, noise);
    game = new Game(world, document.body, canvas);
    card = watchCard(canvas, quality, () => game.saveNow(), fail);
    // Fetched early and put on the card one at a time, so that people have their faces on by the time anybody meets them.
    setTimeout(() => void loadPeople(world.quality !== 'low').then((p) => { [p.faces, p.cloth, p.bump].forEach((t, i) => setTimeout(() => { if (t && !card.gone) world.renderer.initTexture(t); }, 400 * (i + 1))); return p; }).then(kinEarly).then(prepareArms).then(() => rehearsal(world)).then((l) => world.pipe.warm.rehearse(l)).catch(() => {}), 2500);
  } catch (e) {
    console.error(e);
    fail(lighter() ? 'The browser will not give the game the graphics card back after the driver stopped responding. Close this tab, or the whole browser, and open the game again. Your game is saved.' : 'Andromeda needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration on.');
    return;
  }
  // Handy in the browser console, and how the automated playtest drives the game.
  (window as unknown as { andromeda: Game }).andromeda = game;
  addEventListener('resize', () => game.world.resize());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (game.mode === 'ship' || game.mode === 'foot')) game.setPaused(true);
  });
  if (params.has('manual')) { loading.remove(); return; }
  // The driver is still writing the passes every frame goes through. Drawing before it is done would stop the whole browser.
  const since = performance.now(), wait = () => {
    if (card.gone) return;
    if ((!game.world.pipe.ready || painting()) && performance.now() - since < 40_000) { setTimeout(wait, 50); return; }
    loading.style.opacity = '0'; setTimeout(() => { if (!card.gone) loading.remove(); }, 900);
    last = performance.now(); requestAnimationFrame(frame);
  };
  let last = 0, bad = 0;
  const frame = (now: number) => {
    if (card.gone) return;
    const ms = Math.max(0, now - last);
    last = now;
    // Asked for first: one bad frame must not be the last one.
    requestAnimationFrame(frame);
    try {
      game.step(Math.min(ms / 1000, 0.05));
      bad = 0;
    } catch (e) {
      if (bad++ < 3 || bad % 600 === 0) console.error(e);
      game.recover();
      if (bad === 240) fail('The game has stopped working. Reload the page to go on from your last save.');
      return;
    }
    if (!game.paused && !game.map.isOpen && !game.desk.isOpen && !game.way.big.isOpen && !inTheDark()) game.world.adapt(ms);
  };
  wait();
}
void boot();
