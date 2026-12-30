import './ui/theme.css';
import { Game } from './game/game';
import { loadSave } from './game/save';
import type { Quality } from './render/pipeline';
import { loadPeople } from './render/figure-load';
import { kinEarly } from './render/kin';
import { prepareArms } from './render/sidearms';
import { World } from './render/world';
import { el } from './ui/dom';

const params = new URLSearchParams(location.search);
const loading = el('div', 'loading', 'Charting Andromeda');
document.body.append(loading);

function fail(why: string) {
  loading.style.opacity = '1';
  loading.textContent = why;
  if (!loading.isConnected) document.body.append(loading);
}

function boot() {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const quality = (params.get('quality') as Quality | null) ?? loadSave().quality;
  let game: Game;
  try {
    const world = new World(canvas, quality);
    game = new Game(world, document.body, canvas);
    // Fetched early, so that people have their faces on by the time anybody meets them.
    setTimeout(() => void loadPeople(world.quality !== 'low').then(kinEarly).then(prepareArms).catch(() => {}), 2500);
  } catch (e) {
    console.error(e);
    fail('Andromeda needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration on.');
    return;
  }
  // Handy in the browser console, and how the automated playtest drives the game.
  (window as unknown as { andromeda: Game }).andromeda = game;
  addEventListener('resize', () => game.world.resize());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (game.mode === 'ship' || game.mode === 'foot')) game.setPaused(true);
  });
  loading.style.opacity = '0';
  setTimeout(() => loading.remove(), 900);
  if (params.has('manual')) return;
  let last = performance.now(), bad = 0;
  const frame = (now: number) => {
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
    if (!game.paused && !game.map.isOpen && !game.desk.isOpen && !game.way.big.isOpen) game.world.adapt(ms);
  };
  requestAnimationFrame(frame);
}
// Let the loading line paint before the heavy work.
requestAnimationFrame(() => setTimeout(boot, 30));
