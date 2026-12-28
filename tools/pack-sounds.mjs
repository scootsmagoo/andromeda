/**
 * Cuts, levels and packs the recordings in src/assets/sounds.bin. `node tools/pack-sounds.mjs <sounds folder> <out>`, needs ffmpeg.
 * The folder is `public/sounds` of the npm package `game-sound-effects` (the sounds are CC0 1.0). See Credits in the README.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [dir, out] = process.argv.slice(2), tmp = mkdtempSync(join(tmpdir(), 'snd-'));
const n = (k, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${k}_00${a + i}`);
/** Name in the game: the file, and where in it to start and how long to go on, seconds. */
const LIST = {
  // Powder. One shot out of each string of them.
  crack0: ['opengameart/gunshot-1', 0, 0.9], crack1: ['opengameart/gunshot-1', 2.035, 0.9], crack2: ['opengameart/gunshot-1', 3.417, 0.9],
  bang0: ['opengameart/gunshot-2', 0, 0.68], bang1: ['opengameart/gunshot-2', 0.683, 0.7], bang2: ['opengameart/gunshot-2', 1.397, 0.7],
  thud0: ['opengameart/gunshot-3', 0, 0.68], thud1: ['opengameart/gunshot-3', 0.693, 0.7],
  snap0: ['opengameart/gunshot-4', 0, 0.43], snap1: ['opengameart/gunshot-4', 0.444, 0.35], snap2: ['opengameart/gunshot-4', 0.803, 0.43], snap3: ['opengameart/gunshot-4', 1.242, 0.34],
  tick0: ['opengameart/turret-2'],
  // Light.
  ...Object.fromEntries(n('laserSmall', 0, 4).map((f, i) => [`zap${i}`, [`sci-fi-sounds/${f}`]])),
  ...Object.fromEntries(n('laserLarge', 0, 4).map((f, i) => [`beam${i}`, [`sci-fi-sounds/${f}`]])),
  ...Object.fromEntries(n('laserRetro', 0, 2).map((f, i) => [`retro${i}`, [`sci-fi-sounds/${f}`]])),
  ...Object.fromEntries(n('forceField', 0, 3).map((f, i) => [`field${i}`, [`sci-fi-sounds/${f}`, 0, 1.2]])),
  ...Object.fromEntries(n('thrusterFire', 0, 2).map((f, i) => [`thrust${i}`, [`sci-fi-sounds/${f}`, 0, 1.1]])),
  volt0: ['opengameart/electric-1', 0.1, 0.5], volt1: ['opengameart/electric-1', 0.95, 0.5], volt2: ['opengameart/electric-1', 2.3, 0.5],
  // Bangs.
  ...Object.fromEntries(n('explosionCrunch', 0, 4).map((f, i) => [`boom${i}`, [`sci-fi-sounds/${f}`]])),
  deep0: ['sci-fi-sounds/lowFrequency_explosion_000'], deep1: ['sci-fi-sounds/lowFrequency_explosion_001'],
  // Works.
  load0: ['opengameart/reload-1'], load1: ['opengameart/reload-2', 0.88, 0.46], load2: ['opengameart/reload-4'], load3: ['opengameart/reload-3'],
  latch0: ['rpg-audio/metalLatch'], latch1: ['rpg-audio/metalClick'],
  case0: ['freesound/casing-2', 0.65, 0.7], case1: ['freesound/casing-2', 1.37, 0.7], case2: ['freesound/casing-3', 0.755, 0.8],
  ...Object.fromEntries(n('impactMetal_heavy', 0, 2).map((f, i) => [`clang${i}`, [`impact-sounds/${f}`]])),
  ...Object.fromEntries(n('impactMetal_light', 0, 2).map((f, i) => [`ting${i}`, [`impact-sounds/${f}`]])),
  ...Object.fromEntries(n('impactGlass_heavy', 0, 2).map((f, i) => [`glass${i}`, [`impact-sounds/${f}`]])),
  // Gas, cold and blades.
  whoosh0: ['opengameart/whoosh-4'], whoosh1: ['opengameart/whoosh-1', 0, 1.3], gas0: ['opengameart/hiss-1'], gas1: ['opengameart/hiss-4'], fire0: ['opengameart/campfire-1', 0, 1.2],
  ice0: ['opengameart/ice-4'], ice1: ['opengameart/ice-3'], slice0: ['rpg-audio/knifeSlice'], slice1: ['rpg-audio/knifeSlice2'], blade0: ['rpg-audio/drawKnife1'], blade1: ['rpg-audio/drawKnife2'],
  burst0: ['freesound/firework-3', 0, 0.9], burst1: ['freesound/firework-2', 0, 0.8],
  // People.
  ...Object.fromEntries([1, 2, 3, 4, 5].map((i) => [`squish${i - 1}`, [`opengameart/squish-${i}`]])),
  bone0: ['opengameart/twig_snap-1'], bone1: ['opengameart/twig_snap-2', 0.36, 0.23],
  chop0: ['opengameart/chop_food-1'], chop1: ['opengameart/chop_food-3'], chop2: ['rpg-audio/chop'],
  ...Object.fromEntries(n('impactPunch_heavy', 0, 4).map((f, i) => [`punch${i}`, [`impact-sounds/${f}`]])),
  slime0: ['sci-fi-sounds/slime_000'], slime1: ['sci-fi-sounds/slime_001', 0, 1.2], splash0: ['opengameart/splash-5'],
  scream0: ['opengameart/scream-1'], gasp0: ['freesound/gasp-1'], gasp1: ['freesound/gasp-2'], gasp2: ['freesound/gasp-3', 0, 0.6],
};
const run = (args) => execFileSync('ffmpeg', ['-hide_banner', '-y', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
const head = {}, parts = [];
let at = 0;
for (const [name, [file, from = 0, secs]] of Object.entries(LIST)) {
  const wav = join(tmp, `${name}.wav`), mp3 = join(tmp, `${name}.mp3`);
  run(['-ss', String(from), ...(secs ? ['-t', String(secs)] : []), '-i', join(dir, `${file}.mp3`), '-ac', '1', '-ar', '44100', '-af', 'highpass=f=28', wav]);
  // To the same peak, with the end let down gently.
  const pcm = readFileSync(wav), i = pcm.indexOf('data') + 8, s = new Int16Array(pcm.buffer.slice(pcm.byteOffset + i, pcm.byteOffset + i + ((pcm.length - i) & ~1)));
  let peak = 1, last = 0, first = 0;
  for (const v of s) peak = Math.max(peak, Math.abs(v));
  for (let k = 0; k < s.length; k++) if (Math.abs(s[k]) > peak * 0.006) last = k;
  while (first < s.length && Math.abs(s[first]) < peak * 0.03) first++;
  first = Math.max(0, first - 60);
  const len = (last + 1 - first) / 44100, fade = Math.min(0.12, len * 0.3);
  if (len < 0.03) throw new Error(`${name}: nothing there`);
  run(['-ss', String(first / 44100), '-i', wav, '-t', String(len), '-af', `volume=${(30000 / peak).toFixed(4)},afade=t=out:st=${(len - fade).toFixed(4)}:d=${fade.toFixed(4)}`, '-b:a', '80k', '-map_metadata', '-1', mp3]);
  const b = readFileSync(mp3);
  head[name] = [at, b.length]; parts.push(b); at += b.length;
  console.log(name.padEnd(9), len.toFixed(2), b.length);
}
const j = Buffer.from(JSON.stringify(head)), n4 = Buffer.alloc(4);
n4.writeUInt32LE(j.length);
writeFileSync(out, Buffer.concat([n4, j, ...parts]));
console.log(Object.keys(head).length, 'sounds,', ((4 + j.length + at) / 1024).toFixed(0), 'KB');
