import { fools } from '../disguise';
import * as THREE from 'three';
import { TAU, clamp, damp, smoothstep, type Rgb } from '../../../core/math';
import { hash32, Rng } from '../../../core/rng';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import { LAMPS } from '../../../render/lit';
import { halos, makeAir, officeMat, sees, still, type Lamp, type Works } from '../../../render/strange/office-kit';
import { mark } from '../../../render/strutt';
import { KNOWN } from '../../../universe/faces';
import type { Act, Sight } from '../../field';
import { Ground, type Block } from '../../strange/office/ground';
import { ding, drawer, hush, pipe, ping, puff, roar, rustle, stamp, thud, type Hum } from '../../strange/office/sound';
import { Stage } from '../../strange/office/stage';
import { Heaven, RealmBase, type StrangeCtx } from '../../strange/kit';
import type { WildCtx } from '../../wilds/kit';
import { ALIBI, CREW, GREY, HANDS, OWNS, SAY, SUSPECTS, tibbSaw, type Suspect, type Who } from './level-words';
import type { Ask } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
/** What the deck needs of the moon it is in. */
export interface Host { readonly yours: boolean; readonly regime: boolean; readonly rising: boolean; /** Times the saboteur has been found already. */ readonly cases: number; /** Word has been left at the door. */ readonly pass: boolean; solved(right: 'right' | 'wrong' | 'nobody'): void; end(to: 1 | 3): void }
interface Body { who?: Who; at: V3; turn: number; cast: number; cloth: Rgb; trim: Rgb; hat?: number; gone?: boolean; walk?: number }
const BRASS: Rgb = [0.62, 0.42, 0.15], WALL: Rgb = [0.2, 0.19, 0.185], DARK: Rgb = [0.075, 0.07, 0.075], RED: Rgb = [0.42, 0.035, 0.035], BONE: Rgb = [0.62, 0.58, 0.5], WARM: Rgb = [19, 13, 7];
/** The great hall: its middle, how wide, how high, the window in its floor, and the line the bob hangs on. */
const MID = -64, WIDE = 31, HIGH = 36, GLASS = 15, LINE = 32, PERIOD = 11.7, LIT = 1.9;
const GUN = V(-58, 0, MID), BRAIN = V(56, 0, MID), BATH = V(0, 0, -120), TRAY = V(19.2, 0, MID - 10), DESK = V(16.8, 0, MID - 12.4), FRAME = V(-17, 0, MID + 19.5), HATCH = V(11.2, 0, -19), HOLE = V(11.6, 0, -130), COAT = V(-11.4, 0, -11);
const VALVES = [['Drain', -7], ['Boiler', 0], ['Bath', 7]] as const;
const SKY = /* glsl */ `
  vec3 c = vec3(0.004, 0.005, 0.009); vec2 s = floor(vec2(atan(d.z, d.x) * 70.0, d.y * 90.0)); c += step(0.985, hq(s)) * 0.5 * hq(s + 3.0) * smoothstep(0.5, 0.1, length(fract(vec2(atan(d.z, d.x) * 70.0, d.y * 90.0)) - 0.5));
  if (d.y < -0.05) {
    vec2 p = d.xz / -d.y; float r = length(p), R = 5.2; p += vec2(uT * 0.0011, 0.0);
    if (r < R) {
      float n = sqrt(max(0.0, 1.0 - r * r / (R * R))); vec2 q = p * 0.34 / (0.5 + 0.5 * n); float l = 0.0, k = 7.0;
      for (int i = 0; i < 4; i++) { vec2 g = q * k + float(i) * 7.3, f = abs(fract(g) - 0.5), id = floor(g); float w = 0.035 + 0.01 * float(i); l += (smoothstep(0.5 - w, 0.5, max(f.x, f.y)) * 0.55 + step(0.62, hq(id + 9.0)) * 0.10 * hq(floor(g * 9.0))) / (1.0 + float(i) * 0.6); k *= 2.7; }
      float day = smoothstep(-0.25, 0.7, (p.x * 0.8 + p.y * 0.35) * 0.24); vec3 city = mix(vec3(1.0, 0.55, 0.2), vec3(0.95, 0.75, 0.5), hq(floor(q * 20.0))) * l * 1.15 + vec3(0.02, 0.022, 0.04); float cloud = smoothstep(0.52, 0.8, vq(q * 5.0) * 0.6 + vq(q * 13.0) * 0.4);
      city = mix(city, vec3(0.2, 0.26, 0.36) * (0.5 + l * 0.35), day); city = mix(city, mix(vec3(0.05, 0.045, 0.05), vec3(0.5, 0.52, 0.56), day), cloud * 0.6); c = city * (0.45 + 0.55 * n) + vec3(0.12, 0.25, 0.55) * pow(1.0 - n, 3.0) * 0.6;
    } else c += vec3(0.1, 0.2, 0.5) * exp(-(r - R) * 2.2) * 0.8;
  }
  return c;`;
const SKY_PARS = `float hq(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y); }
float vq(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hq(i), hq(i + vec2(1.0, 0.0)), f.x), mix(hq(i + vec2(0.0, 1.0)), hq(i + 1.0), f.x), f.y); }`;

/** A long box of a room with openings: `doors` in each wall, as [wall, where along it, how wide]. Walls: 0 front (+z), 1 back, 2 left (-x), 3 right. */
function room(s: Stage, x: number, z: number, w: number, l: number, h: number, doors: readonly (readonly [number, number, number])[], wall = WALL, floor: Rgb = [0.15, 0.14, 0.14]) {
  s.ground.box(x, -1, z, w + 1, 1, l + 1); s.dye('floor', floor).box(x, -0.3, z, w, 0.3, l, 2.4); s.dye('plaster', [wall[0] * 0.8, wall[1] * 0.8, wall[2] * 0.8]).box(x, h, z, w, 0.3, l, 3);
  for (let k = 0; k < 4; k++) {
    const across = k < 2, len = across ? w : l, gaps = doors.filter((d) => d[0] === k).sort((a, b) => a[1] - b[1]), at = (t: number) => (across ? [x + t, z + (k ? -l / 2 : l / 2)] : [x + (k === 2 ? -w / 2 : w / 2), z + t]) as [number, number]; let from = -len / 2;
    const run = (a: number, b: number) => { if (b - a < 0.05) return; const [px, pz] = at((a + b) / 2), W = across ? b - a : 0.5, L = across ? 0.5 : b - a; s.dye('plaster', wall).solid(px, 0, pz, W, h, L); s.dye('wood', DARK).box(px, 0, pz, W + 0.12, 1.15, L + 0.12, 2); s.dye('brass', BRASS).box(px, 1.15, pz, W + 0.16, 0.06, L + 0.16, 2); };
    for (const [, t, g] of gaps) { run(from, t - g / 2); const [px, pz] = at(t); s.dye('plaster', wall).box(px, 3.4, pz, across ? g : 0.5, h - 3.4, across ? 0.5 : g); s.dye('brass', BRASS); for (const e of [-1, 1]) s.box(px + (across ? (e * g) / 2 : 0), 0, pz + (across ? 0 : (e * g) / 2), 0.22, 3.5, 0.66); s.box(px, 3.4, pz, across ? g + 0.2 : 0.66, 0.2, across ? 0.66 : g + 0.2); from = t + g / 2; } run(from, len / 2);
  }
}
/** A lamp on the ceiling, long and plain, and its light. */
function strip(s: Stage, x: number, y: number, z: number, l: number, turn = 0, k = 1) { s.set(x, y, z, () => { s.dye('brass', BRASS).box(0, 0, 0, 0.5, 0.12, l + 0.2); s.dye('lamp', [1.25, 0.95, 0.62]).box(0, -0.06, 0, 0.3, 0.07, l); }, turn); s.glow(x, y - 0.6, z, 15, [WARM[0] * k, WARM[1] * k, WARM[2] * k]); }

function dock(s: Stage) {
  room(s, 0, -10, 28, 30, 9, [[1, 0, 3.4]]); for (const x of [-7, 7]) for (const z of [-2, -11, -20]) strip(s, x, 8.7, z, 4);
  // The way back to the ship, and the lifts that are not for you.
  s.dye('brass', BRASS).box(0, 0, 4.6, 4.4, 4.2, 0.2); s.dye('lamp', [0.5, 0.75, 0.95]).box(0, 0.2, 4.45, 3.6, 3.6, 0.1); s.glow(0, 2, 3, 10, [3, 5, 7], true); s.ground.box(0, 0, 4.7, 5, 4.4, 0.9);
  for (const x of [-9, 9]) { s.dye('wood', DARK).solid(x, 0, 2.2, 6, 5, 3.6); s.dye('brass', BRASS).box(x, 4.9, 0.36, 6.2, 0.2, 0.2); s.dye('cloth', RED).box(x, 0.3, 0.34, 4.6, 4.3, 0.08); for (let i = -2; i <= 2; i++) s.dye('brass', BRASS).box(x + i, 0.3, 0.27, 0.05, 4.3, 0.05); }
  for (let i = 0; i < 9; i++) { const r = new Rng(0x71 + i), z = -4 - (i % 5) * 3, x = i < 5 ? 12 : 9.9, h = r.range(0.9, 2.1); if (x < 11 && z < -14) continue; s.dye('wood', [0.17, 0.1, 0.055]).solid(x, 0, z, 1.7, h, 1.7); s.dye('brass', BRASS).box(x, h * 0.5, z, 1.76, 0.1, 1.76); }
  // Coats, all grey, all on the same kind of hook.
  s.dye('brass', BRASS).box(-13.5, 2.1, -11, 0.12, 0.1, 5.2); for (let i = 0; i < 7; i++) { s.at(-13.25, 0.75, -13.1 + i * 0.7, () => s.dye('cloth', i === 3 ? [0.27, 0.275, 0.29] : GREY).lathe([[0.27, 0], [0.24, 0.5], [0.2, 0.95], [0.23, 1.15], [0.08, 1.33], [0.02, 1.36]], 10), 0, 0, 0); }
  s.glow(-11.6, 3, -11, 7, [10, 7, 4], true);
  // The hatch to the drains.
  s.dye('brass', [0.2, 0.2, 0.21]).box(HATCH.x + 0.3, 0.02, HATCH.z, 2.2, 0.07, 2.2); s.dye('brass', BRASS).box(HATCH.x + 0.3, 0.09, HATCH.z, 0.9, 0.06, 0.14); for (const e of [-1, 1]) s.box(HATCH.x + 0.3 + e, 0.02, HATCH.z, 0.1, 0.12, 2.2);
  // Tibb's desk, with cards on it.
  s.dye('wood', [0.17, 0.07, 0.03]).solid(4.4, 0, -22.4, 2.2, 0.95, 1.2); s.banker(3.8, 0.95, -22.4); for (let i = 0; i < 6; i++) s.dye('paper', BONE).box(4.4 + i * 0.12, 0.955 + i * 0.003, -22.3 - (i % 2) * 0.1, 0.1, 0.004, 0.15);
}
function corridors(s: Stage) { for (const [x, z, w, l] of [[0, -29.5, 3.4, 9], [-36.5, MID, 11, 3.4], [37, MID, 12, 3.4], [0, -100, 3.4, 10]] as const) { const across = w > l; s.ground.box(x, -1, z, w + 1, 1, l + 1); s.dye('floor', [0.22, 0.04, 0.04]).box(x, -0.3, z, w, 0.3, l, 2); s.dye('plaster', WALL).box(x, 3.4, z, w, 0.3, l, 2); for (const e of [-1, 1]) { const px = across ? x : x + (e * (w + 0.4)) / 2, pz = across ? z + (e * (l + 0.4)) / 2 : z, W = across ? w : 0.4, L = across ? 0.4 : l; s.dye('plaster', WALL).solid(px, 0, pz, W, 3.5, L); s.dye('wood', DARK).box(px, 0, pz, W + 0.1, 1.15, L + 0.1, 2); } s.glow(x, 2.9, z, 8, [9, 6.4, 3.6]); } }
function* hall(s: Stage): Generator<void> {
  const n = 24, half = WIDE * Math.tan(Math.PI / n); s.ground.drum(0, -1, MID, WIDE + 1, 1);
  // Floor: rings of two greys out to the wall, and a window in the middle.
  for (const [a, b, c] of [[GLASS, GLASS + 0.5, BRASS], [GLASS + 0.5, 20, DARK], [20, 20.3, BRASS], [20.3, 26, [0.24, 0.23, 0.22]], [26, 26.25, BRASS], [26.25, WIDE + 0.6, DARK]] as [number, number, Rgb][]) s.dye(c === BRASS ? 'brass' : 'floor', c).sheet(72, Math.max(1, Math.round((b - a) / 1.6)), (i, j) => { const w = (i / 72) * TAU, r = a + ((b - a) * j) / Math.max(1, Math.round((b - a) / 1.6)); return [Math.cos(w) * r, 0, MID + Math.sin(w) * r]; }, () => false, true); yield;
  // Glazing bars, and the scale they read the swing off.
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI; s.dye('brass', [0.3, 0.22, 0.1]).rod([Math.cos(a) * GLASS, -0.07, MID + Math.sin(a) * GLASS], [-Math.cos(a) * GLASS, -0.07, MID - Math.sin(a) * GLASS], 0.05, 0.05, 5, false); } for (const r of [5, 10]) for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU, b = ((i + 1) / 48) * TAU; s.rod([Math.cos(a) * r, -0.05, MID + Math.sin(a) * r], [Math.cos(b) * r, -0.05, MID + Math.sin(b) * r], 0.04, 0.04, 5, false); } yield;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, x = Math.sin(a) * WIDE, z = MID + Math.cos(a) * WIDE, way = i % 6 === 0; s.set(x, 0, z, () => {
      if (way) { for (const e of [-1, 1]) { s.dye('plaster', WALL).solid(e * (1.7 + (half - 1.7) / 2), 0, 0, half - 1.7, 14, 0.7); s.dye('brass', BRASS).box(e * 1.75, 0, -0.1, 0.22, 3.5, 0.9); } s.dye('plaster', WALL).box(0, 3.4, 0, 3.4, 10.6, 0.7); s.dye('brass', BRASS).box(0, 3.4, -0.1, 3.7, 0.22, 0.9); }
      else { s.dye('plaster', WALL).solid(0, 0, 0, half * 2, 14, 0.7); s.dye('wood', DARK).box(0, 0, -0.1, half * 2, 1.3, 0.8, 2); s.dye('brass', BRASS).box(0, 1.3, -0.1, half * 2, 0.08, 0.86, 2); }
      // Pilasters, and a rib from each of them up to the ring the line hangs from.
      s.dye('plaster', [0.27, 0.26, 0.25]).box(half, 0, -0.45, 0.9, 14, 0.7); s.dye('brass', BRASS).box(half, 13.6, -0.5, 1.2, 0.5, 0.9);
    }, a + Math.PI); if (i % 6 === 5) yield;
  }
  // The dome, and its ribs.
  const dome = (v: number): [number, number] => { const t = v * (Math.PI / 2); return [1.6 + (WIDE - 1.2) * Math.cos(t), 14 + (HIGH - 14) * Math.sin(t)]; }; s.dye('plaster', [0.34, 0.075, 0.06]).sheet(72, 10, (i, j) => { const [r, y] = dome(j / 10), w = (i / 72) * TAU; return [Math.cos(w) * r, y, MID + Math.sin(w) * r]; }, () => false, true); yield;
  for (let i = 0; i < n; i++) { const w = ((i + 0.5) / n) * TAU; s.dye('brass', [0.42, 0.29, 0.11]); for (let j = 0; j < 8; j++) { const [r0, y0] = dome(j / 8), [r1, y1] = dome((j + 1) / 8); s.rod([Math.sin(w) * (r0 - 0.15), y0, MID + Math.cos(w) * (r0 - 0.15)], [Math.sin(w) * (r1 - 0.15), y1, MID + Math.cos(w) * (r1 - 0.15)], 0.16, 0.16, 5, false); } } yield;
  // A rail round the window with four ways through, and light under its edge.
  for (let i = 0; i < 24; i++) { if (i % 6 === 0) continue; const a = ((i - 0.5) / 24) * TAU, b = ((i + 0.5) / 24) * TAU, r = GLASS + 1; s.rail([Math.sin(a) * r, 0, MID + Math.cos(a) * r], [Math.sin(b) * r, 0, MID + Math.cos(b) * r]); } yield;
  for (let i = 0; i < 12; i++) { const w = ((i + 0.5) / 12) * TAU, r = WIDE - 2.1, x = Math.sin(w) * r, z = MID + Math.cos(w) * r; s.dye('brass', BRASS).box(x, 5.2, z, 0.5, 1.4, 0.5); s.dye('lamp', [1.35, 0.95, 0.55]).ball(x, 7, z, 0.55, 12); s.glow(x, 6.6, z, 17, [26, 18, 10]); } for (let i = 0; i < 8; i++) { const w = (i / 8) * TAU; s.glow(Math.sin(w) * 20, 19, MID + Math.cos(w) * 20, 22, [26, 17, 11], true); }
  s.at(0, HIGH - 1.4, MID, () => s.dye('brass', BRASS).lathe([[0.3, 0], [1.1, 0.3], [2.4, 1], [2.4, 2]], 24));
  // Her desk, the tray, and the picture of him.
  s.set(DESK.x, 0, DESK.z, () => { s.dye('wood', [0.17, 0.07, 0.03]).solid(0, 0, 0, 4, 0.98, 1.5); s.dye('cloth', [0.1, 0.02, 0.02]).box(0, 0.98, 0, 3.7, 0.02, 1.3); s.banker(-1.3, 1, 0); s.dye('brass', BRASS).box(0.2, 1, 0.1, 0.5, 0.03, 0.34); s.dye('paper', BONE).box(0.2, 1.03, 0.1, 0.42, 0.05, 0.28); for (let i = 0; i < 5; i++) s.dye('paper', BONE).box(1 + (i % 2) * 0.01, 1 + i * 0.05, 0, 0.5, 0.045, 0.34); }, -0.9); s.dye('wood', [0.17, 0.07, 0.03]).solid(TRAY.x, 0, TRAY.z, 1, 1, 1); s.dye('brass', BRASS).box(TRAY.x, 1, TRAY.z, 0.5, 0.06, 0.4); for (let i = 0; i < 3; i++) s.dye('paper', BONE).box(TRAY.x + 0.02, 1.07 + i * 0.01, TRAY.z, 0.3, 0.008, 0.2);
  for (let i = 0; i < 6; i++) { const w = [0.75, 1.05, 2.3, 3.75, 4.05, 5.5][i]!, x = Math.sin(w) * 24, z = MID + Math.cos(w) * 24; if (Math.hypot(x - DESK.x, z - DESK.z) < 6 || Math.hypot(x - FRAME.x, z - FRAME.z) < 7) continue; s.set(x, 0, z, () => { s.dye('wood', [0.13, 0.055, 0.028]).solid(0, 0, 0, 2.6, 0.95, 1.1); s.banker(0.8, 0.95, 0); s.dye('paper', BONE).box(-0.2, 0.95, 0, 0.5, 0.02, 0.35); s.dye('brass', BRASS).rod([-0.9, 0.95, 0], [-0.9, 1.7, 0], 0.02, 0.02, 6); s.lathe([[0.001, 0.95], [0.16, 0.95], [0.16, 0.98]], 12); }, w + Math.PI); }
}
function gunroom(s: Stage) {
  const { x, z } = GUN; room(s, x, z, 32, 30, 12, [[3, 0, 3.4]], [0.17, 0.155, 0.15]); for (const e of [-9, 0, 9]) strip(s, x + 9, 11.6, z + e, 4, 0, 1.3); strip(s, x - 9, 11.6, z + 10, 4); strip(s, x - 9, 11.6, z - 10, 4);
  // The breech: as big as a house, pointing at the floor, and very, very clean.
  s.at(x - 5, 0, z, () => { s.dye('brass', [0.16, 0.16, 0.175]).lathe([[6.2, 0], [6.2, 0.7], [5.1, 1], [5.1, 3.6], [5.6, 3.8], [5.6, 4.6], [4.2, 5], [4.2, 7.4], [4.7, 7.6], [4.7, 8.2], [2.6, 9], [1.2, 9.2], [0.001, 9.2]], 40); s.dye('brass', BRASS); for (const [r, y] of [[6.3, 0.35], [5.7, 4.2], [4.8, 7.9]] as const) s.lathe([[r, y - 0.14], [r + 0.1, y], [r, y + 0.14]], 40); for (let i = 0; i < 16; i++) { const w = (i / 16) * TAU; s.rod([Math.cos(w) * 5.15, 1.1, Math.sin(w) * 5.15], [Math.cos(w) * 5.15, 3.5, Math.sin(w) * 5.15], 0.12, 0.12, 6); } s.dye('cloth', RED).lathe([[4.28, 5.6], [4.28, 6.8]], 40); }); s.post(x - 5, 0, z, 6.3, 10);
  s.dye('brass', BRASS).rod([x + 0.9, 1.3, z], [x + 2.1, 1.3, z], 0.16, 0.16, 12); s.dye('cloth', RED).ball(x + 2.2, 1.3, z, 0.28, 12);
  for (let i = 0; i < 9; i++) { s.at(x - 13.4, 0, z - 11 + i * 2.6, () => s.dye('brass', i % 2 ? [0.5, 0.34, 0.12] : [0.2, 0.2, 0.21]).lathe([[0.7, 0], [0.7, 2.6], [0.55, 3.3], [0.2, 4], [0.001, 4.1]], 16)); s.post(x - 13.4, 0, z - 11 + i * 2.6, 0.7, 4); }
  s.dye('wood', [0.17, 0.08, 0.04]).solid(x + 9, 0, z + 9, 3.6, 0.9, 1.6); s.dye('paper', BONE).box(x + 9, 0.9, z + 9, 0.6, 0.02, 0.4); for (const e of [-1, 1]) s.dye('wood', DARK).solid(x + 9 + e, 0, z + 11, 0.6, 0.5, 0.6); s.banker(x + 10.2, 0.9, z + 9);
}
function brain(s: Stage) {
  const { x, z } = BRAIN; room(s, x, z, 26, 26, 14, [[2, 0, 3.4]], [0.12, 0.13, 0.135], [0.1, 0.11, 0.115]); for (const e of [-8, 8]) { strip(s, x - 4, 13.6, z + e, 4, 0, 0.9); s.glow(x + 6, 5, z + e, 14, [5, 12, 11], true); }
  // A face made of spirit levels, and two great scales.
  s.dye('brass', [0.16, 0.17, 0.18]).solid(x + 11, 0, z, 3, 13, 18); s.dye('brass', BRASS).box(x + 9.4, 4.2, z, 0.2, 0.25, 12); s.box(x + 9.4, 8.9, z, 0.2, 0.25, 12); for (const e of [-1, 1]) { s.dye('brass', BRASS); s.at(x + 9.35, 6.7, z + e * 3.1, () => s.lathe([[1.5, 0], [1.5, 0.25], [1.28, 0.3]], 32), 0, 0, Math.PI / 2); s.dye('brass', DARK); s.at(x + 9.4, 6.7, z + e * 3.1, () => s.lathe([[1.3, 0], [0.001, 0.05]], 32), 0, 0, Math.PI / 2); }
  for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) { const q = z - 7.5 + i * 2.5, y = 1.1 + j * 1.3; s.dye('brass', BRASS).box(x + 9.4, y, q, 0.16, 0.5, 2.1); s.dye('glass', [0.25, 0.7, 0.35]).box(x + 9.3, y + 0.13, q, 0.1, 0.24, 1.8); s.dye('lamp', [0.5, 1, 0.6]).box(x + 9.24, y + 0.16, q + Math.sin(i * 3 + j) * 0.1, 0.06, 0.18, 0.3); }
  for (const e of [-1, 1]) { s.dye('brass', [0.14, 0.15, 0.16]).solid(x, 0, z + e * 11.6, 18, 6, 2); for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) s.dye('lamp', (i * 5 + j * 3) % 7 < 2 ? [1, 0.5, 0.2] : [0.15, 0.3, 0.28]).box(x - 8 + i * 1.45, 1.2 + j * 1.15, z + e * 10.55, 0.5, 0.3, 0.06); } s.rail([x + 6.6, 0, z - 6], [x + 6.6, 0, z + 6]);
}
function bath(s: Stage) {
  const { x, z } = BATH; room(s, x, z, 30, 30, 10, [[0, 0, 3.4]], [0.15, 0.19, 0.2], [0.12, 0.15, 0.16]); for (const e of [-9, 0, 9]) strip(s, x + e, 9.6, z + 4, 3, 0, 1.1); s.glow(x, 3, z - 11, 15, [5, 11, 13], true);
  // Pipes, as many as would fit.
  for (let i = 0; i < 9; i++) { const h = 6.8 + (i % 3) * 0.9, r = 0.2 + (i % 4) * 0.1; s.dye('brass', i % 3 === 0 ? BRASS : i % 3 === 1 ? [0.45, 0.2, 0.1] : [0.2, 0.22, 0.23]).rod([-14.5, h, z - 12 + i * 2.9], [14.5, h, z - 12 + i * 2.9], r, r, 10); } for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { s.dye('brass', [0.24, 0.27, 0.28]).rod([e * 12.6, 0, z - 9 + i * 6], [e * 12.6, 9.8, z - 9 + i * 6], 0.7, 0.7, 14); s.post(e * 12.6, 0, z - 9 + i * 6, 0.75, 9); }
  for (const [i, [, dx]] of VALVES.entries()) { const px = x + dx, c: Rgb = [[0.1, 0.3, 0.34], [0.5, 0.07, 0.05], [0.55, 0.5, 0.42]][i] as Rgb; s.dye('brass', c).rod([px, 0, z - 13.3], [px, 9, z - 13.3], 0.62, 0.62, 16); s.post(px, 0, z - 13.3, 0.8, 9); s.dye('brass', BRASS).rod([px, 1.5, z - 13.3], [px, 1.5, z - 12.3], 0.12, 0.12, 8); s.at(px, 4, z - 12.72, () => s.lathe([[0.42, 0], [0.42, 0.12], [0.001, 0.14]], 20), 0, Math.PI / 2); }
  s.dye('brass', [0.2, 0.2, 0.21]).box(HOLE.x, 0.02, HOLE.z, 2, 0.07, 2); s.dye('brass', BRASS).box(HOLE.x, 0.09, HOLE.z, 0.8, 0.06, 0.14); s.dye('wood', [0.17, 0.08, 0.04]).solid(-9.5, 0, z + 10.5, 3, 0.9, 1.4); s.banker(-10.3, 0.9, z + 10.5);
}

/** Aboard Level Best: a dock, a great round hall with a pendulum over a window in the floor, and the three rooms that keep it true. */
export class Deck extends RealmBase {
  readonly door = { pos: V(0, 0, 1.4), face: V(0, 0, -1), reach: 2.4, label: 'Go back to your ship' }; override gravity = 9.2; override sun = { dir: V(0.35, 0.9, 0.25).normalize(), color: new THREE.Color(0.12, 0.09, 0.07) };
  readonly ground = new Ground(); private lamps: Lamp[] = []; private air = makeAir(); private live: THREE.MeshStandardMaterial; private fixed: THREE.MeshStandardMaterial; private sky: Heaven; private job: Generator<void> | null; private glowK = { value: 1 };
  private folk: Body[] = []; private crowd: Crowd | null = null; private w: Walkers | null = null; private talking: Who | null = null; private bob!: THREE.Object3D; private line!: THREE.Object3D; private wheels: THREE.Object3D[] = []; private turnTo = [0, 0, 0]; private gate!: Block; private hum: Hum | null = null; private time = 0; private due: { t: number; fn: () => void }[] = [];
  private coat = false; private let_ = false; private slips: 'none' | 'got' | 'signed' | 'given' = 'none'; private leans = false; private valves: number[] = []; private told = new Set<string>(); private how: 'gun' | 'level' | 'bath' | null = null; private slant = 0; private ending = 0; private swing = V(); private hitT = 0; private wickT = 0; private wickA = 2; private askedT = 0; private final: 1 | 3 | null = null;
  /** Who leaned on it, if that is why the player is here. */ private culprit: Suspect; private hunting = false; private owned = false;
  constructor(private c: StrangeCtx, private host: Host, private wild: WildCtx) {
    super(c.world, 'Level Best'); sees(c.world.pipe.depthUniforms); this.live = this.keep(officeMat(c.world.self, c.world.tex.detail, this.air)); this.fixed = this.keep(officeMat(still(c.world.self), c.world.tex.detail, this.air)); this.air.uThick.value = 0.0009; this.air.uHaze.value.setRGB(0.05, 0.036, 0.032); this.glow.setRGB(0.3, 0.265, 0.255); this.eye = 1; this.culprit = SUSPECTS[hash32(0x1e, host.cases) % 3]!; this.sky = new Heaven(this, SKY, {}, SKY_PARS); this.job = this.build(); const lamp = new THREE.Object3D(); lamp.updateMatrixWorld = () => this.lampsUp(); this.group.add(lamp);
  }
  override get ready() { return !this.job; }
  get sub() { const f = this.c.feet; if (!f) return 'Level Best'; return f.z > -25 ? 'Lift dock' : f.z < -103 ? 'The baths' : f.x < -40 ? 'The gun' : f.x > 41 ? 'LEVEL' : 'The great hall'; }
  get step() { return 'rock' as const; } get held() { return this.ending > 0; }

  private *build(): Generator<void> {
    const part = function* (me: Deck, make: (s: Stage) => Generator<void> | void) { const s = new Stage(me.ground), g = make(s); if (g) yield* g; me.mesh(s); yield; }; for (const p of [dock, corridors, hall, gunroom, brain, bath]) yield* part(this, p);
    { const s = new Stage(new Ground()); s.dye('brass', [0.78, 0.52, 0.18]).lathe([[0.001, -3.4], [0.12, -3], [0.5, -2.2], [1.5, -1.1], [1.95, -0.2], [1.95, 0.25], [1.7, 0.9], [0.9, 1.4], [0.35, 1.6], [0.35, 2.3], [0.001, 2.4]], 40); s.dye('brass', [0.1, 0.095, 0.1]).lathe([[1.99, -0.14], [2.02, 0.03], [1.99, 0.2]], 40); this.bob = this.mesh(s, true); const q = new Stage(new Ground()); q.dye('brass', [0.25, 0.25, 0.27]).rod([0, 0, 0], [0, LINE - 2, 0], 0.07, 0.07, 6, false); this.line = this.mesh(q, true); yield; }
    for (const [i, [, dx]] of VALVES.entries()) { const s = new Stage(new Ground()), c: Rgb = [[0.1, 0.34, 0.4], [0.6, 0.08, 0.05], [0.62, 0.56, 0.46]][i] as Rgb; s.dye('brass', c); for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU, b = ((k + 1) / 24) * TAU; s.rod([Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0], [Math.cos(b) * 0.55, Math.sin(b) * 0.55, 0], 0.06, 0.06, 6, false); } for (let k = 0; k < 2; k++) { const a = (k / 2) * Math.PI; s.rod([Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0], [-Math.cos(a) * 0.55, -Math.sin(a) * 0.55, 0], 0.045, 0.045, 6, false); } const m = this.mesh(s, true); m.position.set(BATH.x + dx, 1.5, BATH.z - 12.25); this.wheels.push(m); } yield;
    this.gate = this.ground.box(0, 0, -25, 3.4, 3.4, 0.3); this.gate.off = this.host.yours || this.host.regime;
    const em = (g: CanvasRenderingContext2D, W: number, H: number) => { g.fillStyle = '#5a0a0c'; g.fillRect(0, 0, W, H); g.strokeStyle = '#c9b98c'; g.lineWidth = W * 0.02; g.strokeRect(W * 0.05, W * 0.05, W * 0.9, H - W * 0.1); mark(g, W / 2, H * 0.46, W * 0.33, '#150f0f', '#e6dcc4'); }; const put = (m: THREE.Object3D, x: number, y: number, z: number, turn: number) => { m.position.set(x, y, z); m.rotation.y = turn; };
    if (!this.host.yours) for (const a of [0.13, -0.13, Math.PI + 0.13, Math.PI - 0.13]) { const b = (a > 1 ? a : a) * 2, r = WIDE - 0.5; put(this.sign(3, 6.4, em), Math.sin(b) * r, 8.2, MID + Math.cos(b) * r, b + Math.PI); }
    { const a = Math.atan2(FRAME.x, FRAME.z - MID), r = WIDE - 0.55; put(this.sign(6, 9, (g, W, H) => this.portrait(g, W, H)), Math.sin(a) * r, 6.2, MID + Math.cos(a) * r, a + Math.PI); }
    put(this.sign(2.6, 1.9, (g, W, H) => { g.fillStyle = '#e9e1cc'; g.fillRect(0, 0, W, H); g.fillStyle = '#2b2422'; g.font = `700 ${H * 0.13}px Georgia, serif`; g.textAlign = 'center'; g.fillText('VALVES', W / 2, H * 0.17); g.font = `${H * 0.082}px Georgia, serif`; for (const [i, t] of ['The Bath is never first, and never', 'straight after the Drain.', 'The Boiler is opened before the Bath.', 'The Drain is not last.', 'If in doubt, stand to one side.'].entries()) g.fillText(t, W / 2, H * (0.34 + i * 0.135)); }), BATH.x + 3.5, 2.6, BATH.z - 14.7, 0);
    const label = (t: string, x: number, y: number, z: number, turn: number, w = 3.5, h = 0.62) => put(this.sign(w, h, (g, W, H) => { g.fillStyle = '#17120f'; g.fillRect(0, 0, W, H); g.fillStyle = '#e8c98a'; g.font = `600 ${H * 0.58}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, W / 2, H * 0.54); }), x, y, z, turn);
    for (const [n, dx] of VALVES) label(n, BATH.x + dx, 2.75, BATH.z - 12.6, 0, 1.3, 0.42); label('The gun', -(WIDE - 0.55), 4.1, MID, Math.PI / 2); label('LEVEL', WIDE - 0.55, 4.1, MID, -Math.PI / 2); label('The baths', 0, 4.1, MID - WIDE + 0.55, 0); label('Lift dock', 0, 4.1, MID + WIDE - 0.55, Math.PI); label('The great hall', 0, 4, -24.7, 0); yield;
    const pane = new THREE.Mesh(this.keep(new THREE.CircleGeometry(GLASS, 48)), this.keep(new THREE.MeshBasicMaterial({ color: 0x9fb4c8, transparent: true, opacity: 0.012, depthWrite: false }))); pane.rotation.x = -Math.PI / 2; pane.position.set(0, -0.02, MID); this.group.add(pane);
    const h = halos(this.lamps.filter((l) => !l.dark).map((l) => ({ x: l.x, y: l.y, z: l.z, size: 0.8 + l.r * 0.09, rgb: [l.rgb[0] * 0.009, l.rgb[1] * 0.009, l.rgb[2] * 0.009] as Rgb })), this.glowK); this.keep(h.geometry); this.keep(h.material); this.fx.add(h); this.people(); const d = this.wild.audio.desk; if (d) this.hum = pipe(d); this.hum?.level(0.35);
  }
  private mesh(w: Works, move = false): THREE.Mesh { const own = w instanceof Stage ? w.lamps : []; for (const l of own) { /* The baths and the room of the machine are big and dark, and wanted more of it. */ const q = l.z < -98 || l.x > 34 ? LIT * 1.7 : LIT; l.rgb = [l.rgb[0] * q, l.rgb[1] * q, l.rgb[2] * q]; } if (!move) this.lamps.push(...own); const m = new THREE.Mesh(this.keep(w.make(move ? [] : own)), move ? this.live : this.fixed); m.castShadow = m.receiveShadow = true; this.group.add(m); return m; }
  private sign(w: number, h: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void) { const e = document.createElement('canvas'), k = Math.min(200, 900 / h); e.width = Math.round(w * k); e.height = Math.round(h * k); draw(e.getContext('2d')!, e.width, e.height); const t = this.keep(new THREE.CanvasTexture(e)); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(w, h)), this.keep(new THREE.MeshBasicMaterial({ map: t }))); m.material.color.setScalar(0.55); this.group.add(m); return m; }
  /** Him, on a balcony, as a painter saw him who had been told what would happen. */
  private portrait(g: CanvasRenderingContext2D, W: number, H: number) {
    g.fillStyle = '#b98d3a'; g.fillRect(0, 0, W, H); const m = W * 0.05, sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#3a1518'); sky.addColorStop(0.65, '#a8472f'); sky.addColorStop(1, '#e0a25a'); g.fillStyle = sky; g.fillRect(m, m, W - 2 * m, H - 2 * m); g.save(); g.beginPath(); g.rect(m, m, W - 2 * m, H - 2 * m); g.clip(); g.fillStyle = '#2a1416'; for (let i = 0; i < 16; i++) { const h = H * (0.1 + 0.16 * Math.abs(Math.sin(i * 2.3))); g.fillRect((i / 16) * W, H * 0.8 - h, W / 17, h); }
    g.translate(W * 0.5, H * 0.86); g.rotate(-0.037 * 1.6); const k = W * 0.5, E = (x: number, y: number, a: number, b: number, c: string) => { g.fillStyle = c; g.beginPath(); g.ellipse(x * k, y * k, a * k, b * k, 0, 0, TAU); g.fill(); }, P = (c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]! * k, p[i + 1]! * k); g.fill(); };
    P('#15100f', -0.5, 0, -0.56, -1.05, -0.3, -1.3, 0.3, -1.3, 0.56, -1.05, 0.5, 0); P('#7c1114', -0.1, -1.3, 0.1, -1.3, 0.06, -0.2, -0.06, -0.2); P('#15100f', 0.45, -1.15, 0.95, -1.75, 1.05, -1.62, 0.58, -0.9); E(1.02, -1.74, 0.1, 0.12, '#d79f7c'); for (const s of [-1, 1]) P('#c9a24c', s * 0.3, -1.3, s * 0.62, -1.12, s * 0.58, -1.02, s * 0.28, -1.2); for (let i = 0; i < 9; i++) E(-0.42 + (i % 3) * 0.13, -0.95 + Math.floor(i / 3) * 0.15, 0.05, 0.055, i % 2 ? '#e6c766' : '#c9ccd6');
    E(0, -1.62, 0.25, 0.3, '#d9a683'); P('#d9a683', -0.2, -1.55, -0.13, -1.24, 0.13, -1.24, 0.2, -1.55); E(0, -1.3, 0.14, 0.07, '#cf9570'); P('#1b1413', -0.28, -1.78, -0.3, -1.98, 0.3, -1.98, 0.28, -1.78); P('#7c1114', -0.29, -1.84, 0.29, -1.84, 0.29, -1.78, -0.29, -1.78); P('#0d0a0a', -0.3, -1.78, 0.3, -1.78, 0.22, -1.71, -0.22, -1.71); mark(g, 0, -1.89 * k, 0.07 * k, '#e6c766', '#1b1413'); E(-0.09, -1.62, 0.03, 0.022, '#211'); E(0.09, -1.62, 0.03, 0.022, '#211'); P('#6b2f22', -0.07, -1.44, 0.07, -1.44, 0.05, -1.425, -0.05, -1.425); g.restore();
    g.fillStyle = '#c8bda6'; g.fillRect(m, H * 0.85, W - 2 * m, H * 0.025); for (let i = 0; i < 15; i++) g.fillRect(m + ((i + 0.3) / 15) * (W - 2 * m), H * 0.875, W * 0.03, H * 0.1); g.fillRect(m, H * 0.93, W - 2 * m, H * 0.03); g.strokeStyle = '#6d4c1a'; g.lineWidth = W * 0.012; g.strokeRect(m, m, W - 2 * m, H - 2 * m);
  }
  private people() {
    const add = (b: Body) => this.folk.push(b), g = GREY, r: Rgb = RED, leather: Rgb = [0.24, 0.13, 0.06]; add({ who: 'stock', at: V(DESK.x + 1.2, 0, DESK.z + 1.9), turn: Math.atan2(-DESK.x, MID - DESK.z), cast: 0, cloth: [0.05, 0.048, 0.055], trim: [0.6, 0.42, 0.15] }); add({ who: 'tibb', at: V(2.1, 0, -23.4), turn: 0, cast: 3, cloth: g, trim: r, hat: 1 }); add({ who: 'wick', at: V(0, 0, MID + 22), turn: 0, cast: 4, cloth: g, trim: r, hat: 1, walk: 1.1 });
    add({ who: 'hob', at: V(GUN.x + 5.4, 0, GUN.z + 2.6), turn: 1.4, cast: 1, cloth: leather, trim: [0.5, 0.45, 0.35] }); add({ who: 'fenn', at: V(GUN.x + 8.2, 0, GUN.z + 6.6), turn: 2.2, cast: 1, cloth: leather, trim: [0.3, 0.3, 0.3] }); add({ who: 'marg', at: V(GUN.x + 5.2, 0, GUN.z - 4.4), turn: 0.9, cast: 1, cloth: leather, trim: [0.5, 0.1, 0.08] }); add({ who: 'dab', at: V(-7.6, 0, BATH.z + 8.4), turn: 1, cast: 1, cloth: [0.08, 0.18, 0.24], trim: [0.5, 0.45, 0.2] }); add({ who: 'pell', at: V(-5.4, 0, -4.6), turn: 1.9, cast: 0, cloth: [0.2, 0.16, 0.08], trim: r, hat: 1 });
    const rng = new Rng(0x1e7e1); for (let i = 0; i < 6; i++) { const w = [0.75, 1.05, 2.3, 3.75, 4.05, 5.5][i]!, x = Math.sin(w) * 25.5, z = MID + Math.cos(w) * 25.5; if (Math.hypot(x - DESK.x, z - DESK.z) < 7 || Math.hypot(x - FRAME.x, z - FRAME.z) < 7) continue; add({ at: V(x, 0, z), turn: w + Math.PI, cast: rng.pick([0, 4, 6]), cloth: g, trim: [0.1, 0.1, 0.1] }); }
    const m = this.folk.length; this.crowd = new Crowd(this.world, this.world.self, this.group, m, 20, 30); this.crowd.ambient?.setRGB(0.34, 0.29, 0.26); const w = this.w = { count: m, pos: new Float32Array(m * 3), dir: new Float32Array(m * 3), up: new Float32Array(m * 3), speed: new Float32Array(m), seed: new Uint32Array(m), scale: new Float32Array(m).fill(1), uniform: new Float32Array(m * 3), trim: new Float32Array(m * 3), cast: new Uint8Array(m), hat: new Uint8Array(m), act: new Float32Array(m * ACT), tumble: new Float32Array(m * 5), gaze: new Float32Array(m * 2) } as Walkers;
    this.folk.forEach((b, i) => { const seed = hash32(0x1e7, i); if (b.who) KNOWN.set(seed, { sex: ['stock', 'marg', 'fenn'].includes(b.who) ? 'female' : 'male', old: b.who === 'stock' || b.who === 'hob' }); w.up.set([0, 1, 0], i * 3); w.dir.set([Math.sin(b.turn), 0, Math.cos(b.turn)], i * 3); w.seed[i] = seed; w.cast![i] = b.cast; w.hat![i] = b.hat ?? 0; w.uniform!.set(b.cloth, i * 3); w.trim!.set(b.trim, i * 3); });
  }
  private body(w: Who) { return this.folk.find((b) => b.who === w)!; }
  /** Whether she is watching the bob rather than the tray: she does, whenever it swings away from her. */
  private get looksAway() { return this.swing.x * DESK.x + (this.swing.z) * (DESK.z - MID) < -30; }

  // ------------------------------------------------------------ talk

  private talk(who: Who, line: string, options: Ask[]) { const W = CREW[who], T = this.c.talk; this.talking = who; T.open({ name: W.name, title: W.title, css: W.css, line, options: options.map(([label, f, note, off]) => ({ label, note, off, pick: () => { if (!f) T.close(); else f(); } })) }); }
  private bye: Ask = ['Goodbye', null];
  private later(t: number, fn: () => void) { this.due.push({ t, fn }); }
  private letIn() { this.let_ = true; this.gate.off = true; drawer(this.wild.audio.desk, 0.8); }
  private speak(who: Who) {
    const H = this.host, d = this.wild.audio.desk, pass = this.coat || H.regime || H.yours; const hands = SUSPECTS.includes(who as Suspect) ? (who as Suspect) : null;
    const probe: Ask[] = this.hunting && hands ? [['Where were you at four o’clock?', () => this.talk(who, ALIBI, [['Show me your hands', () => this.speakHands(hands)], this.bye])], ['Show me your hands', () => this.speakHands(hands)]] : this.hunting && who === 'tibb' ? [['Who was here at four o’clock?', () => { this.told.add('tibbsaw'); this.talk('tibb', tibbSaw(this.culprit), [['That is a help', null]]); }]] : [];
    if (this.how && who !== 'stock') { this.talk(who, 'Why is the floor doing that?', [['Ask the Comptroller', null]]); return; }
    switch (who) {
      case 'tibb': if (this.let_ || pass || H.pass) { if (!this.let_) this.letIn(); this.talk('tibb', H.pass && !this.coat ? SAY.tibbPass : SAY.tibbCoat, [...probe, ['Thank you', null]]); } else this.talk('tibb', SAY.tibb, [['What is the question, then?', () => this.talk('tibb', SAY.tibbTalk, [['Yes', () => this.talk('tibb', SAY.tibbYes, [['I see', null]])], ['No. It drops a hair on the left', () => { this.letIn(); this.talk('tibb', SAY.tibbNo, [['Thank you', null]]); }], ['More or less', () => this.talk('tibb', SAY.tibbPull, [['I will look again', null]])]])], ['I will find a coat', null]]); return;
      case 'wick': if (pass || this.told.has('wick')) this.talk('wick', SAY.wickCoat, [['Morning', null]]); else this.challenge(); return;
      case 'pell': this.talk('pell', SAY.pell, [...probe, ['Whose coat is that on the end?', () => this.talk('pell', SAY.pellCoat, [['I see', null]])], this.bye]); return;
      case 'fenn': case 'marg': this.talk(who, SAY[who], [...probe, this.bye]); return;
      case 'dab': this.talk('dab', SAY.dab, [...probe, ['What order do they go in?', () => this.talk('dab', SAY.dabOrder, [['A bath', null]])], this.bye]); return;
      case 'hob': { const s = this.slips; if (s === 'got') { this.talk('hob', SAY.hobSign, [['Sign them yourself: “Signed”', () => { this.slips = 'signed'; stamp(d); this.speak('hob'); }, 'It is not a lie'], ['Not now', null]]); return; } if (s === 'signed') { this.talk('hob', SAY.hobSlips, [['Go home', () => { this.slips = 'given'; ding(d); this.talk('hob', SAY.hobGone, [['Take the breech pin', () => { this.c.talk.close(); this.fall('gun'); }]]); }], ['Wait a little', null]]); return; } this.talk('hob', SAY.hob, [['When did you last have leave?', () => { this.told.add('leave'); this.talk('hob', SAY.hobLeave, [['I will see about that', null]]); }], this.bye]); return; }
      case 'level': { const go: Ask[] = [['What is straight?', () => { this.told.add('straight'); this.talk('level', SAY.levelWhat, [['And how straight is he?', () => { this.told.add('asked'); this.talk('level', SAY.levelAsk, this.leans ? [['Measure him. He leans', () => { ping(d, 440, 0.2, 0.3, 'square'); this.talk('level', SAY.levelLean, [['So what does that make this moon?', () => this.talk('level', SAY.levelThen, [['Oh dear', () => { this.c.talk.close(); this.fall('level'); }]])], ['Never mind', null]]); }], ['I see', null]] : [['I would like to look at him myself', null, 'There is a picture of him in the hall'], ['He has funny ears', () => this.talk('level', SAY.levelNo, [this.bye])]]); }], this.bye]); }], this.bye]; this.talk('level', SAY.level, H.regime || H.yours ? [['Thank you', null]] : go); return; }
      case 'stock': this.stock(); return;
    }
  }
  private speakHands(s: Suspect) { const own = s === this.culprit; this.talk(s, HANDS[s][own ? 1 : 0], own && this.told.has('tibbsaw') ? [['You were not playing cards', () => { this.owned = true; this.talk(s, OWNS, [['I have to', null], ['I did not see anything', null]]); }], this.bye] : [this.bye]); }
  private challenge() { this.askedT = 25; this.talk('wick', SAY.wick, [['I have come about the ladder', () => { this.told.add('wick'); this.talk('wick', SAY.wickA, [['Thank you', null]]); }], ['I came to see the pendulum. It is beautiful', () => { this.told.add('wick'); this.talk('wick', SAY.wickB, [['I will be careful', null]]); }], ['No', () => this.talk('wick', SAY.wickC, [['Very well', () => { this.c.talk.close(); this.c.put(V(0, 0.05, -19), V(0, 0, 1), true); }]])]]); }
  private stock() {
    const H = this.host, d = this.wild.audio.desk, R = (k: 'right' | 'wrong' | 'nobody', line: string) => () => { this.hunting = false; H.solved(k); stamp(d); this.talk('stock', line, [['Goodbye', null]]); };
    if (this.how) { if (this.final) return; const own = { gun: SAY.stockGun, level: SAY.stockLevel, bath: SAY.stockDab }[this.how]; this.talk('stock', SAY.stock1, [['Somebody had to', () => this.talk('stock', own, [['You gave up a lot for it', () => this.talk('stock', SAY.stock2, [['What will you do?', () => this.talk('stock', SAY.stock3, [['Turn it off. Go and see about that door', () => this.finish(1, SAY.end1), 'Out of action for good'], ['Compare it with me', () => this.finish(3, SAY.end3), 'It changes sides']])]])]])]]); return; }
    if (H.yours) { this.talk('stock', SAY.yours, [['Carry on, Comptroller', null]]); return; }
    if (H.regime && this.hunting) { this.talk('stock', SAY.jobAgain, [...SUSPECTS.map((s): Ask => [CREW[s].name, s === this.culprit ? R('right', SAY.right) : R('wrong', SAY.wrong), this.owned && s === this.culprit ? 'They told you so' : undefined]), ['Nobody’s. It leaned by itself', R('nobody', SAY.nobody)], ['I am still asking', null]]); return; }
    if (H.regime) { this.talk('stock', SAY.job, [['I will ask around', () => { this.hunting = true; this.c.talk.close(); this.c.say('The hand print', 'Ask Fenn, Dab and Pell about four o’clock. Tibb is on the door.'); }], ['Another time', null]]); return; }
    this.talk('stock', 'You are standing on a line. Everybody does. What is it?', [['What is this place for?', () => this.talk('stock', SAY.why, [['And the gun?', () => this.talk('stock', SAY.gun, [this.bye])], this.bye])], ['Mind your head', () => this.talk('stock', 'It has never touched me. It knows where I am, and I know where it is. There is nobody else I can say that of.', [this.bye])], this.bye]);
  }

  // ------------------------------------------------------------ how it goes wrong

  private fall(how: 'gun' | 'level' | 'bath') {
    if (this.how) return; this.how = how; const d = this.wild.audio.desk; roar(d, 0.9); thud(d, 0.9); this.c.shake(0.7); if (how === 'gun') for (const w of ['hob', 'fenn', 'marg'] as const) this.later(2.5, () => (this.body(w).gone = true)); this.later(1.5, () => this.c.shout(CREW.stock.name, SAY.tilt)); this.later(3, () => this.c.announce('It is no longer level', 'Find Comptroller Stock in the great hall.', 6)); const s = this.body('stock'); s.at.set(GLASS * 0.5 + 9.5, 0, MID + 3); s.turn = -Math.PI / 2;
  }
  private finish(to: 1 | 3, line: string) { this.final = to; const d = this.wild.audio.desk; this.talk('stock', line, [[to === 1 ? 'After you' : 'I will keep off it', () => { this.c.talk.close(); ding(d); thud(d, 0.8); this.ending = 0.01; this.host.end(to); this.later(1.6, () => this.c.leave()); }]]); }
  private valve(i: number) {
    const d = this.wild.audio.desk, name = VALVES[i]![0]; drawer(d, 0.9); this.turnTo[i]! += TAU * 1.5; this.valves.push(i); const ok = this.valves.every((v, k) => v === [0, 1, 2][k]); if (ok && this.valves.length === 3) { puff(d, 500, 0.9, 3, 0, 'lowpass'); this.c.say('Four thousand tonnes of bath', 'It is all going to one side'); this.later(1, () => this.fall('bath')); return; } if (ok) { puff(d, 420, 0.5, 1.6, 0, 'lowpass'); this.c.say(`${name} is open`, 'Something large has begun to move'); return; }
    this.valves = []; puff(d, 2600, 1, 1.4); const f = this.c.feet; if (f) this.c.shove(V(f.x - (BATH.x + VALVES[i]![1]), 1.5, f.z - (BATH.z - 13)).normalize().multiplyScalar(7), 0.6); this.c.shake(0.5); this.c.say('Steam, in the face', 'That was the wrong order. All three have shut again. Dab warned you.');
  }

  // ------------------------------------------------------------ every frame

  override floor(p: V3) { return this.job ? 0 : this.ground.floor(p, -900); }
  override ceiling(p: V3) { return this.ground.ceiling(p); }
  override collide(p: V3, r: number) { if (!this.job) this.ground.collide(p, r); }
  override blocked(p: V3) { return this.ground.inside(p, 0.08); }
  fell() { this.c.put(V(0, 0.05, -4), V(0, 0, -1), true); return true; }
  override update(dt: number, c: StrangeCtx) {
    this.c = c; if (this.job) { const t0 = performance.now(); while (performance.now() - t0 < 5) if (this.job.next().done) { this.job = null; break; } if (this.job) return; }
    this.time += dt; this.air.uT.value = this.time % 3600; this.sky.follow(this, c.cam, this.time); if (this.due.length) { for (const q of this.due) q.t -= dt; const go = this.due.filter((q) => q.t <= 0); if (go.length) { this.due = this.due.filter((q) => q.t > 0); for (const q of go) q.fn(); } }
    this.slant += ((this.how ? 1 : 0) - this.slant) * (1 - Math.exp(-dt * 0.5)); this.glow.setRGB(0.13 + 0.05 * this.slant * (0.5 + 0.5 * Math.sin(this.time * 4)), 0.115 - 0.03 * this.slant, 0.115 - 0.035 * this.slant); this.glowK.value = 1 - 0.35 * this.slant * (0.5 + 0.5 * Math.sin(this.time * 9) * Math.sin(this.time * 23));
    // The bob: once round the compass in a few minutes, and once across in six seconds. Not true any more, it goes where it likes.
    const ph = (this.time / PERIOD) * TAU, way = this.time * 0.02 + 0.9, A = 11.5 + 2.5 * this.slant, x = Math.sin(ph) * Math.cos(way) * A + 5 * this.slant, z = Math.sin(ph) * Math.sin(way) * A + 3 * this.slant * Math.sin(ph * 0.63), y = HIGH - 1.2 - Math.sqrt(LINE * LINE - x * x - z * z) + 1.4; this.swing.set(x, y, z); this.bob.position.set(x, y + 0.2, MID + z); const hang = V(0, HIGH - 1.2, MID).sub(this.bob.position).normalize(); this.bob.quaternion.setFromUnitVectors(UP, hang); this.line.position.copy(this.bob.position).addScaledVector(hang, 2.2); this.line.quaternion.copy(this.bob.quaternion);
    this.wheels.forEach((w, i) => (w.rotation.z += (this.turnTo[i]! - w.rotation.z) * (1 - Math.exp(-dt * 2.2)))); const f = c.feet; if (f) this.near(dt, c, f); this.walkers(dt, f ?? V(0, 0, 0));
  }
  private near(dt: number, c: StrangeCtx, f: V3) {
    this.hitT -= dt; const b = this.bob.position, dx = f.x - b.x, dz = f.z - b.z, r = Math.hypot(dx, dz); if (r < 2.1 && b.y - 3.2 < f.y + 1.8 && this.hitT <= 0) { this.hitT = 2; const v = V(dx / (r || 1), 0.5, dz / (r || 1)).multiplyScalar(8); c.shove(v, 0.7); thud(this.wild.audio.desk, 0.8); ping(this.wild.audio.desk, 130, 0.5, 4); if (!this.told.has('bong')) { this.told.add('bong'); c.shout(CREW.stock.name, 'You have made it late! It has never been late!'); } }
    // Round the edge, all day long.
    const W = this.body('wick'); if (!(this.talking === 'wick' && c.talk.isOpen) && !this.how) { this.wickA += (dt * 1.1) / 23; W.at.set(Math.sin(this.wickA) * 23, 0, MID + Math.cos(this.wickA) * 23); W.turn = this.wickA + Math.PI / 2; W.walk = 1.1; } else W.walk = 0;
    this.askedT -= dt; if (c.free && !c.talk.isOpen && !this.coat && !this.host.regime && !this.host.yours && !this.how && !this.told.has('wick') && this.askedT <= 0 && W.at.distanceTo(f) < 4) this.challenge(); if (this.how && !this.final) { this.wickT -= dt; if (this.wickT <= 0) { this.wickT = 2.6 + Math.random() * 3; ping(this.wild.audio.desk, 60 + Math.random() * 50, 0.3, 1.8, 'triangle'); c.shake(0.12); if (c.free) c.shove(V(0.9, 0, 0.4), 0.1); } }
  }
  private walkers(dt: number, f: V3) {
    const w = this.w!; if (!this.c.talk.isOpen) this.talking = null; this.folk.forEach((b, i) => {
      const o = i * 3, d = b.at.distanceTo(f), me = !!this.talking && this.talking === b.who, near = !!b.who && !b.walk && (me || d < 4) && (b.who !== 'stock' || me || !!this.how); let want = near ? Math.atan2(f.x - b.at.x, f.z - b.at.z) : b.turn; if (b.who === 'stock' && !near && !this.how) want = this.looksAway ? Math.atan2(this.swing.x - b.at.x, MID + this.swing.z - b.at.z) : Math.atan2(TRAY.x - b.at.x, TRAY.z - b.at.z); const k = damp(4, dt), x = w.dir[o]! + (Math.sin(want) - w.dir[o]!) * k, z = w.dir[o + 2]! + (Math.cos(want) - w.dir[o + 2]!) * k, l = Math.hypot(x, z) || 1; w.dir[o] = x / l; w.dir[o + 2] = z / l; w.pos[o] = b.at.x; w.pos[o + 1] = b.at.y; w.pos[o + 2] = b.at.z; w.speed[i] = b.walk ?? 0; w.scale![i] = b.gone ? 0 : 1; const A = w.act!, s = i * ACT; A.fill(0, s, s + ACT); if (me) { const g = Math.sin(this.time * 2.6 + i); A[s] = 0.24 + 0.05 * g; A[s + 1] = 1.12 + 0.07 * Math.sin(this.time * 3.7); A[s + 2] = -0.34; A[s + 3] = 0.8; }
    }); this.crowd!.update(dt, this.time, w, this.toLocal(this.c.cam, this.v));
  }
  acts(f: V3): Act[] {
    if (this.job || this.ending) return []; const out: Act[] = [], H = this.host; for (const b of this.folk) if (b.who && !b.gone && b.at.distanceTo(f) < 5) { const who = b.who; out.push({ key: `talk-${who}`, pos: b.at, reach: 3, label: `Talk to ${CREW[who].name}`, first: !!this.how && who === 'stock', do: () => this.speak(who) }); }
    out.push({ key: 'level', pos: V(BRAIN.x + 5.6, 0, BRAIN.z), reach: 3.2, label: 'Talk to LEVEL', do: () => this.speak('level') }, { key: 'frame', pos: V(FRAME.x, 0, FRAME.z), reach: 5, label: 'Look at the picture', do: () => { this.leans = true; this.c.read('The picture', SAY.portrait); } });
    if (!this.coat && !H.yours && !H.regime) out.push({ key: 'coat', pos: COAT, reach: 2.6, label: 'Put on a grey coat', do: () => { this.coat = true; rustle(this.wild.audio.desk, 0.3); this.c.say('A grey coat', 'It is a little long. Nobody will look at you twice.'); } });
    if (!this.how && !H.yours) { out.push({ key: 'hatch', pos: HATCH, reach: 2.2, label: 'Climb down the drain', hold: 0.7, do: () => this.c.put(V(HOLE.x - 1.6, 0.05, HOLE.z + 1), V(-1, 0, 0.6).normalize(), true) }, { key: 'hole', pos: HOLE, reach: 2, label: 'Climb back up the drain', hold: 0.7, do: () => this.c.put(V(HATCH.x - 1.8, 0.05, HATCH.z), V(-1, 0, 0), true) }, { key: 'board', pos: V(BATH.x + 3.5, 0, BATH.z - 13.2), reach: 1.9, label: 'Read the board', do: () => this.c.read('Valves', SAY.board) });
      if (!H.regime) { if (this.slips === 'none') out.push({ key: 'tray', pos: TRAY, reach: 2.1, label: 'Take the leave slips', off: this.looksAway || fools(this.c, 2, true) ? null : 'She is looking. Wait until the bob swings away', do: () => { if (!this.looksAway && fools(this.c, 2)) this.c.say('She looks straight at you', 'She sees somebody who is allowed to, and goes back to the bob'); this.slips = 'got'; rustle(this.wild.audio.desk); this.c.read('Leave slips', SAY.tray); } }); for (const [i, [n, dx]] of VALVES.entries()) if (!this.valves.includes(i)) out.push({ key: `valve${i}`, pos: V(BATH.x + dx, 0, BATH.z - 12), reach: 1.9, label: `Open the valve marked ${n}`, hold: 0.9, do: () => this.valve(i) }); } }
    return out;
  }
  sights(f: V3): Sight[] {
    if (this.job || this.ending) return []; const out: Sight[] = []; for (const b of this.folk) if (b.who && !b.gone && b.at.distanceTo(f) < 15) out.push({ key: `who-${b.who}`, pos: V(b.at.x, 2.1, b.at.z), label: CREW[b.who].name, sub: CREW[b.who].title, css: CREW[b.who].css }); const s = this.body('stock').at, job = (p: V3, label: string) => { if (p.distanceTo(f) > 4) out.push({ key: 'job', pos: p, label, job: true, edge: true }); };
    if (this.how) job(V(s.x, 2.4, s.z), 'Comptroller Stock'); else if (this.slips === 'got' || this.slips === 'signed') job(V(GUN.x + 5.4, 2.4, GUN.z + 2.6), 'Gunner Hobday'); else if (!this.let_ && f.z > -25 && !this.host.yours && !this.host.regime) job(V(2.1, 2.4, -23.4), 'The way in'); return out;
  }
  goal() {
    if (this.job || this.ending || this.host.yours) return null; const T = 'Level Best'; if (this.how) return { title: T, step: 'Talk to Comptroller Stock in the great hall.' }; if (this.host.regime) return this.hunting ? { title: 'The hand print', step: 'Ask Fenn, Dab, Pell and Tibb about four o’clock, then tell Comptroller Stock.' } : { title: T, step: 'Report to Comptroller Stock in the great hall.' };
    const f = this.c.feet; if (f && f.z > -25 && !this.let_) return { title: T, step: 'Get past Corporal Tibb: a coat, a good answer, or the drain.' }; if (this.slips === 'got' || this.slips === 'signed') return { title: T, step: 'Take the leave slips to Gunner Hobday.' }; if (this.told.has('leave')) return { title: T, step: 'The leave slips are in the tray beside Comptroller Stock. Take them when she looks away.' }; if (this.told.has('asked')) return { title: T, step: this.leans ? 'Tell LEVEL to measure the Paramount.' : 'Look at the picture of the Paramount in the great hall.' }; return { title: T, step: 'Put it out of true: the gun crew, LEVEL or the baths. Any one will do.' };
  }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = V(); private p = V(); private L = V(); private turnL = 0; private pick: Lamp[] = []; private nearK = 0; private turned = new THREE.Quaternion(); private eyeAt = V();
  camera(pos: V3, quat: THREE.Quaternion, dt: number): number | null {
    if (this.job) return null; const fov = this.world.camera.fov, who = this.c.talk.isOpen ? this.talking : null, f = this.c.feet; this.nearK = clamp(this.nearK + (who ? dt * 1.8 : -dt * 2.6), 0, 1);
    if (this.nearK > 0 && f) { if (who) { const at = who === 'level' ? V(BRAIN.x + 9.4, 4.6, BRAIN.z) : this.body(who).at, d = Math.max(0.6, Math.hypot(at.x - f.x, at.z - f.z)), x = (at.x - f.x) / d, z = (at.z - f.z) / d; this.eyeAt.set(f.x - x * 0.9 - z * 0.62, f.y + 1.82, f.z - z * 0.9 + x * 0.62); this.L.set(at.x, who === 'level' ? 5.4 : 1.55, at.z); this.L.y -= this.eyeAt.distanceTo(this.L) * (who === 'level' ? 0.05 : 0.17); this.turned.setFromRotationMatrix(this.m.lookAt(this.eyeAt, this.L, UP)); } const k = smoothstep(0, 1, this.nearK); quat.slerp(this.turned, k); pos.lerp(this.L.copy(this.eyeAt).add(this.pos), k); this.roll(quat); return fov + (48 - fov) * k; }
    this.roll(quat); return this.slant > 0.01 ? fov : null;
  }
  private roll(quat: THREE.Quaternion) { if (this.slant > 0.001) quat.premultiply(this.q.setFromAxisAngle(this.v.set(0.6, 0, 0.8), 0.1 * this.slant)); }
  private lampsUp() {
    const L = this.world.self, cam = this.world.camera; this.v.copy(this.world.camPos).sub(this.pos); if (this.turnL-- <= 0) { this.turnL = 7; const p = this.p.copy(this.c.feet ?? this.v).addScaledVector(this.c.look, 3); this.pick = this.lamps.map((l) => ({ l, d: Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z) - l.r })).filter((q) => q.d < 0).sort((a, b) => a.d - b.d).slice(0, LAMPS).map((q) => q.l); }
    cam.updateMatrixWorld(); this.pick.forEach((l, i) => { const p = this.p.set(l.x, l.y, l.z).sub(this.v).applyMatrix4(cam.matrixWorldInverse); L.uLamp.value[i]!.set(p.x, p.y, p.z, l.r); L.uLampC.value[i]!.set(l.rgb[0], l.rgb[1], l.rgb[2]); }); L.uLampN.value = this.pick.length;
  }
  override dispose() { this.job = null; hush(this.hum); this.crowd?.dispose(); super.dispose(); }
}
