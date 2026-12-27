import * as THREE from 'three';
import { TAU, damp, hsl, saturate, smoothstep } from '../core/math';
import { Noise } from '../core/noise';
import { Rng, hash32 } from '../core/rng';
import { encodeAddress } from '../universe/galaxy';
import { FxFollow, SlowWork, cellsAround, sdfMesh, tangents, type Cell, type SdfJob } from './life';
import { patchLit } from './lit';
import type { PlanetBody } from './planet';
import { DEPTH_GLSL, LIT_PARS } from './shaders/common';
import { inTown } from './weather';
import type { World } from './world';

/** What the surveyors left. One voice throughout: exact, tired, fond of the galaxy, and gone. */
const LEAVES: readonly (readonly [string, string])[] = [
  ['On counting', 'We counted the stars of this galaxy twice. The totals differed by one. We have agreed not to discuss which.'],
  ['Survey stone', 'This world was measured, named and found satisfactory. The name has been lost. It remains satisfactory.'],
  ['Notice to those who follow', 'If you can read this, the translation took you some time. It took us some time to stop writing it.'],
  ['The ninth cartographer', 'The ninth cartographer insisted the map be drawn at full size. We unrolled it once. You are standing on it.'],
  ['Concerning silence', 'We listened for others for forty thousand years. Toward the end we listened mainly out of politeness.'],
  ['Ledger, last page', 'Assets: one trillion suns. Debts: none recorded. Heirs: see over. There is nothing over.'],
  ['A correction', 'An earlier stone claims that we are immortal. We regret the error.'],
  ['The other galaxy', 'There is a smaller spiral, coming this way. We calculated the date of its arrival and planted trees to be ready. Please water them.'],
  ['Instructions for the lamp', 'The light goes out once someone has read the stone. This is not a fault. It was only ever lit for that.'],
  ['Of the core', 'We sent an expedition to the black hole at the centre. By its own clock it left this morning. We still set out a meal.'],
  ['Regulations, article one', 'No surveyor shall name a world after themselves. Article two lists the exceptions. Article two is the longest document we ever produced.'],
  ['Weather report', 'On the day we finished this stone the wind came from the west. We thought someone should know.'],
  ['The slow argument', 'Two schools disagreed over whether the galaxy turns or we do. The debate lasted eleven thousand years and was settled by lunch.'],
  ['Inventory', 'Left on this world: one stone, one light, four cups. If you find the cups, we were happy here.'],
  ['What the deep ones sang', 'Our instruments heard a song beneath the gas of a giant world. We answered. It stopped. We have never been so embarrassed.'],
  ['Distance', 'We learned to cross between stars in an afternoon. It did not make them any closer. This took longer to learn.'],
  ['For the record', 'Every civilisation we discovered was already over. We kept their maps with ours. Kindly do the same.'],
  ['The apprentice stone', 'Carved by a student in the first year. The slope is wrong and the spelling is brave. The masters voted to leave it standing.'],
  ['On ruins', 'A ruin is a building that has finished its work. We built this one finished, to save time.'],
  ['Unnumbered', 'We ran out of numbers for the worlds and began again from one. Somewhere this place has a twin. We hope they write.'],
  ['The keeper', 'A keeper was posted here to greet visitors. The posting was for life. Nobody told us how short that would look from outside.'],
  ['Of small creatures', 'Something small lived here and was not impressed by us. We recorded this as the first successful contact.'],
  ['Second survey', 'We returned after a thousand years to check our figures. The mountains had moved slightly. The figures have been told.'],
  ['The missing sector', 'One sector was left blank on purpose. A map with nothing left to find is only a receipt.'],
  ['Departure', 'We did not die here, or anywhere. We finished the map, looked at it for a long while, and went to see what it was a map of.'],
  ['Standing orders', 'In case of invasion, offer the invaders the map. In case of friends, offer them the map. We had only the map.'],
  ['The dim star', 'A dim star asked us how long it had. Stars cannot ask. We answered anyway, and rounded up.'],
  ['Apology', 'We moved a moon for a better view. The tides objected. We moved it back, nearly.'],
  ['Census', 'Living things on this world at time of survey: enough.'],
  ['On being found', 'You have come a very long way to read very little. So did we. Sit down a moment.'],
  ['The long night', 'When the lights in the old arm went out one by one, we logged each as weather. Later we corrected the log.'],
  ['The committee', 'The purpose of these stones was decided by committee. No minutes survive. The stones are thought to be the minutes.'],
  ['Red, setting', 'The surveyor assigned here watched nine hundred sunsets and rated them all. This was not in the instructions. The ratings are attached to the wind.'],
  ['Proof', 'It can be proved that every map contains an error. This stone marks the place where we put ours, so that you need not look elsewhere.'],
  ['The wager', 'Two of us bet on whether anyone would ever come. Whoever you are, one of us owes the other a small boat.'],
  ['Of arrivals', 'You are the first visitor to this stone, or the last, or both. The stone cannot tell, and has asked us to apologise.'],
  ['The ring worlds', 'We asked a ringed world who had broken its moon. It turned and turned, and showed us every side but one.'],
  ['To the engineers', 'It will stand for ten million years, the engineers said. They were asked how they knew. They said: come back and complain.'],
  ['Error in the ice', 'At the bottom of the ice we found a stone of ours, already old, in a hand we had not yet learned to write.'],
  ['The names of winds', 'The people before us had sixty words for wind and none for goodbye. We borrowed several of the former.'],
  ['Fourth crossing', 'Four ships set out along the ring of young stars. Five came back. We have been courteous to all of them.'],
  ['The honest instrument', 'One instrument on this survey only ever reported that it was unsure. It was the last we switched off.'],
  ['Of gardens', 'We seeded nothing. We were careful. But a surveyor once ate a fruit here, walking, and did not look back.'],
  ['Shadows', 'Measure your shadow against the stone. If it matches the mark, you are standing where the carver stood. If it does not, you are taller. Well done.'],
  ['On patience', 'This stone was patient before you came and will be patient after. It asks that you not take this personally.'],
  ['What we feared', 'We feared the dark, then the distance, then each other. By the end we feared only that the map would get wet.'],
  ['Marginal note', 'Here the official text ends. The carver adds: it is very quiet, and the light is good, and I have two more to do before winter.'],
  ['The last entry', 'All sectors complete. All lamps lit. Someone asked, what now. It is the only question in the archive without a number.'],
  ['Gravity', 'Things fall here at the expected rate. We checked with a stone, a feather and, briefly, the deputy director.'],
  ['On the makers of stars', 'We found where the stars are made. There was no one there. It was warm, though, and somebody had left it running.'],
  ['Unanswered letters', 'We wrote to the nearest galaxy. The reply is due in two and a half million years, if they are prompt.'],
  ['The fallen stone', 'If the stone has fallen, stand it up. If you cannot, lie down beside it. The sky is the other half of the text.'],
  ['Of borders', 'A border was drawn between two stars and defended at great cost. We could not find it afterwards to take it down.'],
  ['The mirror sea', 'A crew landed by still water and saw their own lamps below. They reported a second survey, in good order, keeping pace.'],
  ['On memory', 'We stored what we knew in crystal, in metal, in song and in stone. The song lasted longest. We are sorry to say you have found the stone.'],
  ['The volunteer', 'One stayed behind to see how it ends. No report has been received. We take this to mean it has not.'],
  ['Discrepancy', 'By our count there should be one more grave here than there is. We have searched the living twice.'],
  ['Closing remarks', 'It was a good galaxy. We would have liked to see it finished.'],
];

type Form = 'slab' | 'ring' | 'spires' | 'obelisk';
const FORMS: readonly Form[] = ['slab', 'ring', 'spires', 'obelisk'];

const box3 = (x: number, y: number, z: number, a: number, b: number, c: number) => {
  const qx = Math.abs(x) - a, qy = Math.abs(y) - b, qz = Math.abs(z) - c;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0);
};

/** Shapes one unit tall. aGl carries carving coordinates, how carved, and which floating piece. */
function formJob(form: Form, seed: number): SdfJob {
  const rng = new Rng(seed), n = new Noise(seed);
  const rough = (x: number, y: number, z: number) => n.get(x * 9, y * 9, z * 9) * 0.004 + n.get(x * 31, y * 31, z * 31) * 0.0018;
  // Bites out of corners and edges, where ten million years got a grip.
  const bites = (list: readonly (readonly [number, number, number, number])[], x: number, y: number, z: number, d: number) => {
    for (const b of list) d = Math.max(d, b[3] - Math.hypot(x - b[0], y - b[1], z - b[2]) + n.get(x * 14, y * 14, z * 14) * 0.035);
    return d;
  };
  if (form === 'slab') {
    const w = rng.range(0.15, 0.2), t = rng.range(0.035, 0.055), side = rng.chance(0.5) ? 1 : -1;
    const cut: [number, number, number, number][] = [[side * w * 1.25, 1.03, 0.02, rng.range(0.1, 0.17)], [-side * w * 1.15, rng.range(0.3, 0.6), 0.03, 0.055], [side * w * 0.9, 0.0, -0.05, 0.07]];
    const slot = rng.chance(0.55);
    return {
      sdf: (x, y, z) => {
        const k = 1 - 0.13 * saturate(y);
        let d = box3(x / k, y - 0.4, z / k, w - 0.006, 0.594, t - 0.006) - 0.006;
        if (slot) d = Math.max(d, 0.004 - box3(x, y - 0.72, z, 0.018, 0.11, 1));
        return bites(cut, x, y, z, d) * 0.92 + rough(x, y, z);
      },
      min: [-0.24, -0.2, -0.085], max: [0.24, 1.03, 0.085], cell: [0.0085, 0.0095, 0.0075],
      attrs: { aGl: { size: 4, at: (x, y, z, o) => { const k = 1 - 0.13 * saturate(y); o[0] = (x / k / w) * 0.46 + 0.5; o[1] = y * 0.98 + 0.01; o[2] = smoothstep(t * 0.75, t * 0.9, Math.abs(z / k)) * smoothstep(0.96, 0.9, Math.abs(x / k / w)); o[3] = 0; } } },
    };
  }
  if (form === 'ring') {
    const R = 0.44, w = 0.085, t = 0.05, cy = 0.42, gap = rng.range(0.5, 1.1), half = rng.range(0.24, 0.38);
    const cut = [-1, 1].map((s) => { const a = gap + s * half; return [Math.cos(a) * R * 1.05, cy + Math.sin(a) * R * 1.05, 0.02 * s, 0.075] as [number, number, number, number]; });
    const fa = rng.range(0, TAU);
    return {
      sdf: (x, y, z) => {
        const a = Math.atan2(y - cy, x), r = Math.hypot(x, y - cy);
        let da = Math.abs(((a - gap + Math.PI) % TAU + TAU) % TAU - Math.PI) - half + n.get(r * 19, z * 14, a * 3) * 0.05;
        let d = box3(r - R, 0, z, w - 0.006, 1, t - 0.006) - 0.006;
        d = Math.max(d, -da * r);
        d = bites(cut, x, y, z, d);
        // The missing piece, lying where it fell.
        const px = x - 0.7, pz = z - 0.2, c = Math.cos(fa), s = Math.sin(fa), qx = px * c - pz * s, qz = px * s + pz * c, py = y + 0.012 - qx * 0.22;
        da = Math.abs(qx) - 0.12 + n.get(qx * 12 + 5, py * 12, qz * 12) * 0.03;
        d = Math.min(d, Math.max(box3(qx, py, qz - qx * qx * 1.1, 0.13, t, w) - 0.004, da));
        return d * 0.92 + rough(x, y, z);
      },
      min: [-0.56, -0.14, -0.12], max: [0.86, 0.98, 0.42], cell: [0.0115, 0.0115, 0.0105],
      attrs: { aGl: { size: 4, at: (x, y, z, o) => { const r = Math.hypot(x, y - cy), k = (r - R) / w; o[0] = k * 0.46 + 0.5; o[1] = ((Math.atan2(y - cy, x) / TAU + 1) % 1) * 3; o[2] = smoothstep(t * 0.75, t * 0.9, Math.abs(z)) * smoothstep(0.94, 0.86, Math.abs(k)) * (z < 0.09 ? 1 : 0); o[3] = 0; } } },
    };
  }
  if (form === 'spires') {
    const list = Array.from({ length: rng.int(4, 6) }, (_, i) => {
      const a = i * 2.4 + rng.range(-0.3, 0.3), r = i ? rng.range(0.09, 0.19) : 0;
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: i ? rng.range(0.36, 0.8) : 1, w: i ? rng.range(0.035, 0.055) : 0.065, lx: Math.cos(a) * (i ? rng.range(0.06, 0.24) : 0.07), lz: Math.sin(a) * (i ? rng.range(0.06, 0.24) : 0.05), tw: rng.range(0, 1), snap: i > 0 && rng.chance(0.45) };
    });
    const one = (s: (typeof list)[0], x: number, y: number, z: number, o?: number[]) => {
      const t = saturate(y / s.h), px = x - s.x - s.lx * y * (0.6 + 0.4 * t), pz = z - s.z - s.lz * y * (0.6 + 0.4 * t);
      const tw = s.tw + t * 0.5, c = Math.cos(tw), q = Math.sin(tw), ax = px * c - pz * q, az = px * q + pz * c;
      // Five-sided, narrowing to a blade.
      let m = -1, best = 0;
      for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU, v = ax * Math.cos(a) + az * Math.sin(a); if (v > m) { m = v; best = k; } }
      const w = s.w * (1 - 0.8 * Math.pow(t, 1.5)) + 0.002;
      if (o) { const a = (best / 5) * TAU; o[0] = ((-ax * Math.sin(a) + az * Math.cos(a)) / (w * 1.45)) * 0.5 + 0.5; }
      let d = Math.max(m - w, y - s.h);
      if (s.snap) d = Math.max(d, y - s.h * 0.72 + px * 1.3 + n.get(x * 30, 1, z * 30) * 0.03);
      return Math.max(d, -0.2 - y);
    };
    const pick = (x: number, y: number, z: number) => list.reduce((a, b) => (one(a, x, y, z) < one(b, x, y, z) ? a : b));
    return {
      sdf: (x, y, z) => { let d = 9; for (const s of list) d = Math.min(d, one(s, x, y, z)); return d * 0.8 + rough(x, y, z) * 0.7; },
      min: [-0.44, -0.18, -0.44], max: [0.44, 1.02, 0.44], cell: [0.0088, 0.0125, 0.0088],
      attrs: { aGl: { size: 4, at: (x, y, z, o) => { const s = pick(x, y, z); one(s, x, y, z, o); o[0] = o[0]! * 0.42 + 0.29; o[1] = y * 1.4 + s.tw; o[2] = smoothstep(0.02, 0.08, y) * smoothstep(s.h * 0.9, s.h * 0.75, y) * 0.9; o[3] = 0; } } },
    };
  }
  // Obelisk: a stack of blocks that never quite touch.
  const parts: { y: number; h: number; tilt: number }[] = [];
  let y0 = 0.045;
  for (let i = 0; i < 5; i++) {
    const h = [0.17, 0.23, 0.2, 0.15, 0.13][i]!;
    parts.push({ y: y0 + h / 2, h: h / 2, tilt: rng.range(-0.09, 0.09) });
    y0 += h + 0.024 + i * 0.004;
  }
  const wAt = (y: number) => 0.088 * (1 - 0.42 * y);
  return {
    sdf: (x, y, z) => {
      let d = Math.max(box3(x, y + 0.09, z, 0.15, 0.1, 0.15), 0.055 - Math.hypot(x, y - 0.045, z) * 0.9);
      parts.forEach((p, i) => {
        const w = i === 4 ? wAt(p.y - p.h) * (1 - saturate((y - p.y + p.h) / (p.h * 2)) * 0.97) : wAt(y);
        const yy = y - p.y - x * p.tilt - z * p.tilt * 0.7 - n.get(x * 13, i * 3, z * 13) * 0.012;
        const m = Math.max(Math.abs(x) - w, Math.abs(z) - w, (Math.abs(x) + Math.abs(z)) * 0.7071 - w * 1.32);
        d = Math.min(d, Math.max(m * (i === 4 ? 0.75 : 0.97), Math.abs(yy) - p.h));
      });
      return d * 0.94 + rough(x, y, z);
    },
    min: [-0.17, -0.2, -0.17], max: [0.17, 1.12, 0.17], cell: [0.0078, 0.0085, 0.0078],
    attrs: { aGl: { size: 4, at: (x, y, z, o) => {
      const w = wAt(Math.max(y, 0)), xz = Math.abs(x) > Math.abs(z);
      o[0] = ((xz ? z : x) / w) * 0.46 + 0.5; o[1] = y * 1.15 + (xz ? 0.5 : 0);
      let g = 0; parts.forEach((p, i) => { if (y > p.y - p.h - 0.016) g = i + 1; });
      o[2] = g ? smoothstep(w * 0.8, w * 0.9, Math.max(Math.abs(x), Math.abs(z))) * (g === 5 ? 0 : 1) : 0; o[3] = g;
    } } },
  };
}

/** Script, conduits and star charts. Red is the cut itself, green its soft shoulder. */
function glyphTexture(seed: number): THREE.CanvasTexture {
  const W = 512, H = 1024, rng = new Rng(seed);
  const draw = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const cut = draw(), g = cut.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = g.fillStyle = '#fff';
  g.lineCap = 'round';
  // The alphabet: a dozen signs built from a stem, an arc and a few points.
  const signs = Array.from({ length: 14 }, () => {
    const ops: ((x: number, y: number, s: number) => void)[] = [];
    const a0 = rng.range(0, TAU), arc = rng.range(1.6, 5), r = rng.range(0.24, 0.42), stem = rng.int(0, 3), dots = rng.int(0, 3), bar = rng.chance(0.5), da = rng.range(0, TAU);
    ops.push((x, y, s) => { g.beginPath(); g.arc(x, y, r * s, a0, a0 + arc); g.stroke(); });
    if (stem) ops.push((x, y, s) => { const a = (stem * Math.PI) / 4; g.beginPath(); g.moveTo(x - Math.cos(a) * s * 0.48, y - Math.sin(a) * s * 0.48); g.lineTo(x + Math.cos(a) * s * (bar ? 0.48 : 0), y + Math.sin(a) * s * (bar ? 0.48 : 0)); g.stroke(); });
    for (let i = 0; i < dots; i++) ops.push((x, y, s) => { g.beginPath(); g.arc(x + Math.cos(da + i * 1.3) * s * 0.5, y + Math.sin(da + i * 1.3) * s * 0.5, s * 0.055, 0, TAU); g.fill(); });
    return ops;
  });
  const chart = (cx: number, cy: number, R: number) => {
    g.lineWidth = 5;
    for (const k of [1, 0.72, 0.4]) { const a = rng.range(0, TAU); g.beginPath(); g.arc(cx, cy, R * k, a, a + rng.range(4.2, 6)); g.stroke(); }
    const pts = Array.from({ length: 11 }, () => { const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * R * 0.92; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const; });
    g.lineWidth = 2.6;
    g.beginPath();
    pts.forEach((p, i) => (i % 4 ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.stroke();
    for (const p of pts) { g.beginPath(); g.arc(p[0], p[1], rng.range(4, 10), 0, TAU); g.fill(); }
    for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU, k = i % 6 ? 1.05 : 1.1; g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 1.02, cy + Math.sin(a) * R * 1.02); g.lineTo(cx + Math.cos(a) * R * k, cy + Math.sin(a) * R * k); g.stroke(); }
  };
  const c1 = rng.range(0.26, 0.4) * H;
  chart(W / 2, c1, W * 0.33);
  for (let col = 0; col < 7; col++) {
    const x = W * (0.13 + col * 0.123);
    for (let y = 40; y < H - 30; ) {
      const inChart = Math.abs(y - c1) < W * 0.4;
      if (inChart) { y += 20; continue; }
      if (rng.chance(0.1)) { y += rng.range(40, 110); continue; }
      const s = rng.range(30, 44);
      g.lineWidth = 4.2;
      for (const op of rng.pick(signs)) op(x, y, s);
      y += s * 1.32;
    }
    if (col < 6 && rng.chance(0.6)) {
      const xx = x + W * 0.0615, y1 = c1 + W * 0.42, y2 = rng.range(y1 + 100, H - 20);
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(xx, y1); g.lineTo(xx, y2); g.stroke();
      g.beginPath(); g.arc(xx, y2, 7, 0, TAU); g.fill();
    }
  }
  const soft = draw(), h = soft.getContext('2d')!;
  h.filter = 'blur(5px)';
  h.drawImage(cut, 0, 0);
  const a = g.getImageData(0, 0, W, H), b = h.getImageData(0, 0, W, H);
  for (let i = 0; i < a.data.length; i += 4) { a.data[i + 1] = b.data[i]!; a.data[i + 2] = 0; }
  g.putImageData(a, 0, 0);
  const t = new THREE.CanvasTexture(cut);
  t.anisotropy = 8;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

const RIG = /* glsl */ `
  attribute vec4 aGl; attribute vec4 aState; uniform float uTime;
  varying vec3 vOP; varying vec3 vON; varying vec4 vGl; varying vec4 vSt;
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n; vGl = aGl; vSt = aState;
    if (aGl.w > 0.5) {
      float t = uTime * 0.16 + aState.y * 50.0 + aGl.w * 1.9, a = sin(t * 0.7) * 0.05 * aGl.w;
      float c = cos(a), s = sin(a); p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z); n.xz = vec2(c * n.x - s * n.z, s * n.x + c * n.z);
      p.y += (sin(t) * 0.5 + 0.5) * 0.007 * aGl.w + 0.004;
    }
  }`;

interface Site { key: string; cell: Cell; id: string; form: Form; p: THREE.Vector3; q: THREE.Quaternion; s: number; ph: number; read: boolean; lit: number }

interface Stock { mesh: THREE.InstancedMesh; state: THREE.InstancedBufferAttribute; n: number }

const CAP = 40;

/** Marker stones of the people who mapped this galaxy first. */
export class Monoliths {
  private root = new THREE.Group();
  private sky: FxFollow;
  private skyRoot = new THREE.Group();
  private anchor = new THREE.Vector3();
  private center = new THREE.Vector3();
  private cells: Cell[] = [];
  private sites = new Map<string, Site | null>();
  private readIds = new Set<string>();
  private kinds = new Map<string, Stock | null>();
  private work = new SlowWork();
  private time = { value: 0 };
  private trash: { dispose(): void }[] = [];
  private mat: THREE.MeshStandardMaterial | null = null;
  private depth: THREE.Material | null = null;
  private beams: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null = null;
  private seed: number;
  private glow: THREE.Color;
  private tag: string;
  private dead = false;
  private f = new THREE.Vector3();

  constructor(private world: World, private body: PlanetBody) {
    const def = body.def;
    this.seed = hash32(def.seed, 0x570e);
    const rng = new Rng(this.seed);
    this.glow = new THREE.Color(...hsl(rng.pick([0.5, 0.56, 0.1, 0.44, 0.06]) + rng.range(-0.02, 0.02), 0.8, 0.62));
    this.tag = `${encodeAddress(world.sys.star)}/${def.id}`;
    this.sky = new FxFollow(body.group);
    this.sky.add(this.skyRoot);
    body.group.add(this.root);
    world.fx.add(this.sky);
  }

  private materials() {
    if (this.mat) return;
    const p = this.body.def.palette, tex = glyphTexture(this.seed ^ 0x61);
    this.mat = patchLit(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }), this.body.lit, {
      key: 'monolith',
      uniforms: { uDetail: { value: this.world.tex.detail }, uGlyph: { value: tex }, uTime: this.time, uGlowC: { value: this.glow }, uDirt: { value: new THREE.Color(...p.sand).lerp(new THREE.Color(...p.low), 0.5) } },
      vertPars: RIG,
      vertNormal: 'vec3 rp = position; rig(rp, objectNormal);',
      vertBegin: 'transformed = rp;',
      fragPars: /* glsl */ `
        uniform sampler2D uDetail, uGlyph; uniform float uTime; uniform vec3 uGlowC, uDirt; uniform mat3 normalMatrix;
        varying vec3 vOP; varying vec3 vON; varying vec4 vGl; varying vec4 vSt;
        vec4 mA, mB, mC; vec4 gG; float gCut, gDirt; vec3 gT, gB;
        vec4 mD(vec3 p, vec3 w) { return texture2D(uDetail, p.yz) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }`,
      color: /* glsl */ `
        {
          vec3 n = normalize(vON), w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
          vec3 q = vOP * vSt.z;
          mA = mD(q * 0.06, w); mB = mD(q * 0.31, w); mC = mD(q * 1.9, w);
          vec2 uv = vec2(vGl.x, vGl.y);
          gG = texture2D(uGlyph, uv);
          float m = smoothstep(0.35, 0.8, vGl.z);
          // Some of the carving has weathered away.
          m *= smoothstep(0.30, 0.42, mA.r * 0.6 + mB.r * 0.4);
          gCut = gG.r * m; gG.g *= m;
          vec3 c = mix(vec3(0.022, 0.023, 0.026), vec3(0.062, 0.06, 0.06), mA.r * 0.7 + mB.r * 0.5 - 0.2);
          c *= 0.6 + 0.5 * mB.r + 0.4 * mC.r;
          // Pale scratches, run-off stains, and dust on every ledge.
          c = mix(c, vec3(0.12, 0.115, 0.11), smoothstep(0.7, 0.85, mB.a) * 0.35);
          c *= 0.75 + 0.45 * smoothstep(0.3, 0.7, texture2D(uDetail, vec2(q.x + q.z, q.y * 0.08) * 0.11).r);
          gDirt = clamp(smoothstep(0.55, 0.95, n.y) * 0.8 + smoothstep(0.10, -0.02, vOP.y + (mB.r - 0.5) * 0.06) * 0.75, 0.0, 1.0) * smoothstep(0.3, 0.55, mB.r + 0.15);
          c = mix(c, uDirt * (0.5 + 0.5 * mC.r), gDirt * 0.85);
          diffuseColor.rgb = c * (1.0 - 0.55 * gCut) * (1.0 - 0.6 * gG.g);
        }`,
      normal: /* glsl */ `
        {
          vec2 e = vec2(0.004, 0.002);
          vec2 uv = vGl.xy; float k = step(0.35, vGl.z);
          vec2 g = vec2(texture2D(uGlyph, uv + vec2(e.x, 0.0)).g - texture2D(uGlyph, uv - vec2(e.x, 0.0)).g, texture2D(uGlyph, uv + vec2(0.0, e.y)).g - texture2D(uGlyph, uv - vec2(0.0, e.y)).g) * k;
          // Screen-space frame for the carving, so any form can carry it.
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 ux = dFdx(uv), uy = dFdy(uv);
          vec3 t = px * uy.y - py * ux.y, b = py * ux.x - px * uy.x; float l = max(length(t), length(b));
          if (l > 1e-9 && abs(ux.x) + abs(uy.x) < 0.2) normal = normalize(normal + (t * g.x + b * g.y) / l * 3.2 * sign(ux.x * uy.y - ux.y * uy.x));
          normal = normalize(normal + vec3((mB.gb - 0.5) * 0.4 + (mC.gb - 0.5) * 0.38 + (mA.gb - 0.5) * 0.3, 0.0));
        }`,
      rough: 'roughnessFactor = mix(0.42 + 0.3 * mB.r, 0.95, max(gDirt, gCut));',
      emissive: /* glsl */ `
        {
          float run = 0.5 + 0.5 * sin(vGl.y * 7.0 - uTime * 0.55 + vSt.y * 20.0), slow = 0.75 + 0.25 * sin(uTime * 0.4 + vSt.y * 9.0);
          float lit = vSt.x * slow * (0.35 + run * run);
          totalEmissiveRadiance += uGlowC * (gCut * (0.8 + 2.2 * gG.g * gG.g) + gG.g * gG.g * 0.4) * lit;
        }`,
    });
    const d = new THREE.MeshDepthMaterial();
    d.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.time;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${RIG}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 dn = normal; rig(transformed, dn);');
    };
    d.customProgramCacheKey = () => 'monolith-depth';
    this.depth = d;
    this.trash.push(this.mat, d, tex);

    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aUp', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const bm = new THREE.ShaderMaterial({
      uniforms: { ...this.body.lit, ...this.world.pipe.depthUniforms, uTime: this.time, uGlowC: { value: this.glow } },
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aPos; attribute vec4 aUp; uniform vec2 uRes;
        varying vec3 vP; varying vec2 vQ; varying float vA; varying float vPh;
        void main() {
          vec4 b = modelViewMatrix * vec4(aPos.xyz, 1.0); vec3 up = normalize(mat3(modelViewMatrix) * aUp.xyz);
          float h = position.y * position.y * 1500.0;
          vec3 c = b.xyz + up * h;
          vec3 s = normalize(cross(up, c));
          float w = 2.6 + h * 0.0025, least = length(c) / (projectionMatrix[1][1] * uRes.y) * 2.6;
          vA = aUp.w * sqrt(w / max(w, least)); w = max(w, least);
          c += s * position.x * w; vP = c; vQ = vec2(position.x, h / 1500.0); vPh = aPos.w;
          gl_Position = projectionMatrix * vec4(c, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP; varying vec2 vQ; varying float vA; varying float vPh; uniform vec3 uGlowC; uniform float uTime; uniform vec2 uRes;
        ${LIT_PARS}
        ${DEPTH_GLSL}
        void main() {
          float d = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (d < 0.0) discard;
          float x = vQ.x * vQ.x, core = exp(-x * 26.0), body = exp(-x * 5.0) * (1.0 - x);
          float v = vQ.y, fade = pow(1.0 - v, 2.4) * smoothstep(0.0, 0.004, v);
          float run = 0.75 + 0.25 * sin(v * 60.0 - uTime * 0.9 + vPh * 30.0);
          vec3 q = -uPC; float day = smoothstep(-0.12, 0.2, dot(q, uSunV) / length(q));
          float k = uAtmoH > 0.0 ? dot(uTau, vec3(0.333)) / uAtmoH : 0.0;
          float near = smoothstep(3.0, 26.0, length(vP));
          vec3 c = (uGlowC * body * 0.4 + mix(uGlowC, vec3(1.0), 0.55) * core * 0.75) * mix(0.9, 3.4, day);
          gl_FragColor = vec4(c * fade * run * vA * near * exp(-k * length(vP) * 0.8) * clamp(d / 3.0, 0.0, 1.0), 0.0);
        }`,
    });
    this.beams = new THREE.Mesh(g, bm);
    this.beams.frustumCulled = false;
    this.skyRoot.add(this.beams);
    this.trash.push(g, bm);
  }

  /** The instanced mesh for a form, near or far. Null while it is still being carved. */
  private need(form: Form, far: boolean): Stock | null {
    const key = form + (far ? '-far' : '');
    const have = this.kinds.get(key);
    if (have !== undefined) return have;
    this.kinds.set(key, null);
    const self = this, job = formJob(form, hash32(this.seed, FORMS.indexOf(form)));
    if (far) job.cell = job.cell.map((c) => c * 2.3) as unknown as SdfJob['cell'];
    this.work.add((function* () {
      const g = yield* sdfMesh(job);
      if (self.dead) return g.dispose();
      const state = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aState', state);
      const mesh = new THREE.InstancedMesh(g, self.mat!, CAP);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = !far;
      mesh.customDepthMaterial = self.depth!;
      self.root.add(mesh);
      self.trash.push(g, mesh);
      self.kinds.set(key, { mesh, state, n: 0 });
    })());
    return null;
  }

  /** Looks for level, dry ground in a cell. Costs up to 20 terrain samples. */
  private survey(c: Cell): Site | null {
    const rng = new Rng(c.seed), def = this.body.def, R = def.radius;
    if (!rng.chance(0.55)) return null;
    const form = rng.weighted([['slab', 4], ['ring', 2.4], ['spires', 2.6], ['obelisk', 2.4]] as const), s = form === 'ring' ? rng.range(20, 48) : rng.range(16, 58);
    const [e, n] = tangents(c.dir), d = new THREE.Vector3(), p = new THREE.Vector3();
    const floor = def.ocean ? 3 : def.type === 'molten' ? 14 : -1e9;
    for (let t = 0; t < 5; t++) {
      const x = rng.range(-1000, 1000), z = rng.range(-1000, 1000), at = (a: number, b: number) => this.body.heightAt(d.copy(c.dir).multiplyScalar(R).addScaledVector(e, x + a).addScaledVector(n, z + b).normalize());
      const h = at(0, 0);
      if (h < floor) continue;
      const w = s * 0.35, a = at(w, 0), b = at(-w * 0.5, w * 0.87), g = at(-w * 0.5, -w * 0.87);
      const lo = Math.min(h, a, b, g), hi = Math.max(h, a, b, g);
      if (lo < floor || (hi - lo) / w > 0.34) continue;
      at(0, 0);
      p.copy(d).multiplyScalar(R + Math.min(h, (h + lo) / 2));
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng.range(0, TAU)));
      if (form === 'slab') q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rng.gauss() * 0.035, 0, rng.gauss() * 0.03)));
      const id = `${this.tag}/${c.key}`;
      return { key: c.key, cell: c, id, form, p, q, s, ph: rng.next(), read: this.readIds.has(id), lit: this.readIds.has(id) ? 0 : 1 };
    }
    return null;
  }

  update(dt: number, time: number, focusWorld: THREE.Vector3) {
    if (!this.body.terrain) return;
    const f = this.body.toLocal(focusWorld, this.f), alt = f.length() - this.body.def.radius;
    const on = alt < 14_000 && this.body === this.world.nearest;
    this.root.visible = this.sky.visible = on;
    if (!on) return;
    this.time.value = time % 36_000;
    this.materials();
    this.work.run(4);
    if (f.distanceToSquared(this.anchor) > 1500 * 1500) {
      this.anchor.copy(f);
      this.root.position.copy(f);
      this.skyRoot.position.copy(f);
    }
    if (this.center.distanceToSquared(f) > 400 * 400) {
      this.center.copy(f);
      this.cells = cellsAround(f.clone().normalize(), this.body.def.radius, 2500, 7000, this.seed);
      const keep = new Set(this.cells.map((c) => c.key));
      for (const k of this.sites.keys()) if (!keep.has(k)) this.sites.delete(k);
    }
    let left = 2;
    for (const c of this.cells) {
      if (this.sites.has(c.key)) continue;
      if (!left--) break;
      this.sites.set(c.key, this.survey(c));
    }

    for (const k of this.kinds.values()) if (k) k.n = 0;
    const m = new THREE.Matrix4(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const pos = this.beams!.geometry.getAttribute('aPos') as THREE.InstancedBufferAttribute, up = this.beams!.geometry.getAttribute('aUp') as THREE.InstancedBufferAttribute;
    // From inside a town the sky is not full of signposts.
    const open = 1 - inTown(this.body, f);
    let b = 0;
    for (const s of this.sites.values()) {
      if (!s) continue;
      s.lit += ((s.read ? 0 : 1) - s.lit) * damp(0.9, Math.min(dt, 0.1));
      const k = this.need(s.form, s.p.distanceToSquared(f) > 700 * 700);
      v.copy(s.p).sub(this.anchor);
      if (k && k.n < CAP) {
        const i = k.n++;
        k.mesh.setMatrixAt(i, m.compose(v, s.q, sc.setScalar(s.s)));
        k.state.setXYZW(i, 0.16 + 0.84 * s.lit, s.ph, s.s, 0);
      }
      if (s.lit * open > 0.01 && b < CAP) {
        const far = 1 - smoothstep(4500, 6800, s.p.distanceTo(f));
        pos.setXYZW(b, v.x, v.y, v.z, s.ph);
        v.copy(s.p).normalize();
        up.setXYZW(b++, v.x, v.y, v.z, s.lit * far * open);
      }
    }
    for (const k of this.kinds.values()) if (k) {
      k.mesh.count = k.n;
      k.mesh.visible = k.mesh.count > 0;
      k.mesh.instanceMatrix.needsUpdate = k.state.needsUpdate = true;
    }
    this.beams!.geometry.instanceCount = b;
    this.beams!.visible = b > 0;
    pos.needsUpdate = up.needsUpdate = true;
  }

  nearest(focusWorld: THREE.Vector3): { id: string; dist: number; pos: THREE.Vector3; read: boolean } | null {
    const f = this.body.toLocal(focusWorld, new THREE.Vector3());
    let best: Site | null = null, bd = Infinity;
    for (const s of this.sites.values()) {
      const d = s ? s.p.distanceTo(f) : Infinity;
      if (d < bd) { bd = d; best = s; }
    }
    return best && { id: best.id, dist: bd, pos: best.p.clone().applyQuaternion(this.body.quat).add(this.body.pos), read: best.read };
  }

  /** The same stone always says the same thing, and neighbouring stones never repeat each other. */
  read(id: string): { title: string; text: string } {
    const [a = '', b = '', c = '0.0.0'] = id.split('/');
    const [face = 0, i = 0, j = 0] = c.split('.').map(Number);
    const base = hash32(...[...`${a}/${b}`].map((ch) => ch.charCodeAt(0)));
    const [title, text] = LEAVES[(base % LEAVES.length + i * 7 + j * 17 + face * 11) % LEAVES.length]!;
    return { title, text };
  }

  markRead(ids: Iterable<string>) {
    for (const id of ids) this.readIds.add(id);
    for (const s of this.sites.values()) if (s) s.read = this.readIds.has(s.id);
  }

  dispose() {
    this.dead = true;
    this.work.clear();
    this.body.group.remove(this.root);
    this.world.fx.remove(this.sky);
    for (const t of this.trash) t.dispose();
    this.sites.clear();
  }
}
