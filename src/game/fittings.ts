import * as THREE from 'three';
import type { Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Deck } from '../render/flagship';
import { HomeDeck } from '../render/home';
import { Station } from '../render/station';
import { K, type Kit } from '../render/stationkit';
import { lump, thingGeo, thingMat } from '../render/things';
import type { Act, Ctx } from './field';
import type { Fittings } from './touch';
import type { Walker } from './walker';

/** Things to use on a station's concourse, and in the player's own ship: a drinks machine, a game, a wireless, a tap, a cat. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), STEEL: Rgb = [0.3, 0.3, 0.31], DARK: Rgb = [0.045, 0.047, 0.052], CREAM: Rgb = [0.5, 0.45, 0.35];
const vending = (k: Kit) => {
  k.mat([0.3, 0.06, 0.04], K.metal).box(0, 0, 0, 0.95, 1.95, 0.72, 0.03); k.mat(DARK, K.metal).box(-0.12, 0.62, 0.345, 0.6, 1.14, 0.05); k.glow([1, 0.86, 0.62], 1.6).box(-0.12, 0.66, 0.352, 0.54, 1.06, 0.024);
  for (let y = 0; y < 4; y++) { k.mat(STEEL, K.metal).box(-0.12, 0.7 + y * 0.26, 0.375, 0.54, 0.012, 0.05); for (let x = 0; x < 5; x++) k.mat(([[0.45, 0.07, 0.04], [0.06, 0.24, 0.32], [0.5, 0.34, 0.05], [0.1, 0.28, 0.1]] as Rgb[])[(x + y) % 4]!, K.metal).at(-0.34 + x * 0.11, 0.712 + y * 0.26, 0.385, () => k.lathe([[0, 0], [0.038, 0], [0.038, 0.15], [0.03, 0.165], [0, 0.165]], 12)); }
  k.mat(DARK, K.metal).box(-0.12, 0.2, 0.345, 0.56, 0.24, 0.04); k.mat(CREAM, K.metal).box(0.34, 0.95, 0.35, 0.18, 0.5, 0.04); for (let i = 0; i < 6; i++) k.glow([0.5, 1, 0.8], 2).box(0.3 + (i % 2) * 0.07, 1.05 + Math.floor(i / 2) * 0.09, 0.375, 0.045, 0.045, 0.01); k.mat(STEEL, K.metal).box(0.34, 0.8, 0.355, 0.1, 0.05, 0.05);
};
const arcade = (k: Kit) => {
  const c: Rgb = [0.06, 0.09, 0.2]; for (const s of [-1, 1]) { k.mat(c, K.metal).box(s * 0.36, 0, -0.05, 0.05, 1.85, 0.8, 0.015); k.mat([0.5, 0.25, 0.04], K.metal).box(s * 0.387, 0.5, -0.05, 0.004, 0.07, 0.8); }
  k.mat(DARK, K.metal).box(0, 0, -0.08, 0.68, 0.92, 0.66); k.box(0, 0.92, -0.25, 0.68, 0.9, 0.34); k.mat(c, K.metal).box(0, 1.64, 0.02, 0.68, 0.2, 0.5, 0.02); k.glow([1, 0.5, 0.15], 2.4).box(0, 1.68, 0.272, 0.6, 0.12, 0.01);
  k.at(0, 1.02, 0.02, () => { k.mat(DARK, K.glass).box(0, 0, 0, 0.62, 0.56, 0.03); k.glow([0.15, 0.7, 0.6], 1.3).box(0, 0.03, 0.017, 0.54, 0.48, 0.004); k.glow([1, 0.8, 0.4], 4).at(0, 0.27, 0.022, () => k.lathe([[0.15, 0], [0.16, 0.002], [0.17, 0]], 30), 0, Math.PI / 2); k.box(0.1, 0.36, 0.021, 0.05, 0.05, 0.004); }, 0, -0.28);
  k.mat(STEEL, K.metal).at(0, 0.92, 0.18, () => { k.box(0, 0, 0, 0.66, 0.05, 0.36, 0.01); k.mat(DARK, K.metal).rod([-0.16, 0.05, 0], [-0.15, 0.15, 0.01], 0.011, 7); k.mat([0.5, 0.05, 0.03], K.metal).ball(-0.15, 0.17, 0.01, 0.03, 10); for (let i = 0; i < 3; i++) k.glow(([[1, 0.2, 0.1], [0.2, 0.8, 1], [1, 0.8, 0.2]] as Rgb[])[i]!, 1.6).box(0.06 + i * 0.09, 0.05, 0.01, 0.045, 0.015, 0.045); }, 0, 0.16);
};
const radio = (k: Kit) => { k.mat(CREAM, K.metal).box(0, 0.72, 0, 0.42, 0.26, 0.16, 0.03); k.mat([0.24, 0.13, 0.06], K.leaf).box(0, 0.7, 0, 0.6, 0.03, 0.34, 0.01); for (const [x, z] of [[-0.25, -0.12], [0.25, -0.12], [-0.25, 0.12], [0.25, 0.12]] as const) k.rod([x, 0, z], [x * 0.92, 0.7, z * 0.92], 0.016, 7); k.mat(DARK, K.metal).at(-0.09, 0.85, 0.082, () => k.lathe([[0.075, 0], [0.08, 0.006], [0, 0.01]], 18), 0, Math.PI / 2); k.glow([1, 0.7, 0.3], 3).box(0.11, 0.87, 0.081, 0.12, 0.035, 0.004); k.mat(STEEL, K.metal).rod([0.18, 0.98, -0.02], [0.3, 1.4, -0.06], 0.006, 5); };
const tap = (k: Kit) => { k.mat(STEEL, K.metal).lathe([[0, 0], [0.2, 0], [0.18, 0.05], [0.07, 0.1], [0.07, 0.72], [0.12, 0.8], [0.26, 0.86], [0.27, 0.92], [0.24, 0.9], [0.1, 0.85], [0, 0.84]], 22); k.rod([0, 0.86, -0.18], [0, 1.08, -0.18], 0.016, 8); k.rod([0, 1.08, -0.18], [0, 1.1, -0.05], 0.014, 8); k.mat([0.05, 0.25, 0.4], K.metal).box(0.09, 0.97, -0.18, 0.09, 0.03, 0.03, 0.008); };
const bag = (k: Kit) => { k.mat([0.22, 0.1, 0.04], K.leaf).in(new THREE.Matrix4().makeScale(0.27, 0.19, 0.17).setPosition(0, 0.17, 0), () => lump(k, 1, 3, { rough: 0.07 })); k.mat(DARK, K.metal); for (const z of [-0.06, 0.06]) { k.rod([-0.12, 0.32, z], [-0.05, 0.45, z], 0.01, 6); k.rod([-0.05, 0.45, z], [0.05, 0.45, z], 0.01, 6); k.rod([0.05, 0.45, z], [0.12, 0.32, z], 0.01, 6); } k.mat(STEEL, K.metal).box(0, 0.3, 0.1, 0.05, 0.04, 0.02); };
/** Sitting, as they mostly are. */
const cat = (n: number) => (k: Kit) => {
  const c = ([[0.2, 0.1, 0.035], [0.022, 0.02, 0.022], [0.05, 0.055, 0.075]] as Rgb[])[n % 3]!, w: Rgb = [0.5, 0.47, 0.42], M = new THREE.Matrix4();
  k.mat(c, K.leaf).in(M.clone().makeScale(0.1, 0.105, 0.13).setPosition(0, 0.1, -0.045), () => lump(k, 1, 4, { rough: 0.05 })); k.in(M.clone().makeScale(0.075, 0.135, 0.08).setPosition(0, 0.18, 0.03), () => lump(k, 1, 6, { rough: 0.04 })); k.mat(w, K.leaf).in(M.clone().makeScale(0.045, 0.08, 0.03).setPosition(0, 0.2, 0.09), () => lump(k, 1, 7, { rough: 0.05 }));
  k.mat(c, K.leaf).in(M.clone().makeScale(0.066, 0.058, 0.06).setPosition(0, 0.345, 0.07), () => lump(k, 1, 5, { rough: 0.04 })); k.mat(w, K.leaf).ball(0, 0.325, 0.122, 0.024, 9);
  for (const s of [-1, 1]) { k.mat(c, K.leaf).at(s * 0.038, 0.385, 0.06, () => k.lathe([[0.026, 0], [0.004, 0.055], [0, 0.056]], 8), 0, 0, -s * 0.25); k.glow([0.55, 0.8, 0.12], 0.9).ball(s * 0.026, 0.352, 0.121, 0.0105, 8); k.mat(DARK, K.metal).ball(s * 0.026, 0.352, 0.13, 0.0045, 6); k.mat(n % 3 ? c : w, K.leaf).rod([s * 0.038, 0.14, 0.07], [s * 0.036, 0.015, 0.105], 0.021, 8, 0.018); k.ball(s * 0.036, 0.016, 0.118, 0.022, 8); }
  k.mat(DARK, K.metal).ball(0, 0.332, 0.146, 0.006, 6); k.mat(c, K.leaf); const t: [number, number, number][] = [[0, 0.04, -0.15], [0.09, 0.025, -0.17], [0.15, 0.022, -0.08], [0.14, 0.022, 0.03], [0.09, 0.03, 0.09]]; for (let i = 0; i < 4; i++) k.rod(t[i]!, t[i + 1]!, 0.021, 8, 0.02 - i * 0.002);
};
const NAMES = ['Biscuit', 'Admiral', 'Seventeen', 'Mister Pockets', 'The Auditor', 'Gravel'];
const DRINK = ['Something orange. It is mostly noise', 'Tea, in a tin, at the temperature of a star', 'Coffee, by reputation', 'A tin of water. The label calls it artisanal'];
const NEWS = ['A man is explaining interest rates to a brass band', 'It is the shipping forecast. Somewhere, everybody is becalmed', 'An advertisement for silence, read very loudly', 'Four bars of something you will be humming in a fortnight'];
const what0 = (r: readonly [string, string, string?]) => r[1] !== 'sit'; // shelves and top bunks are used from the floor
const TEA = ['Tea. The ship’s own blend: hot, brown and forgiving', 'You make two cups, out of habit', 'It boils. In low gravity that is a team sport'];
const BOOK = ['Page 212 again. The detective suspects the lighthouse', 'A manual for a toaster nobody aboard has ever owned', 'Poems. Somebody has corrected the scansion in pencil'];

interface Prop { pos: V3; r: number; reach: number; label: string | (() => string); use(): void; mesh: THREE.Mesh | null }
class Set0 implements Fittings {
  protected props: Prop[] = []; private kitten: { mesh: THREE.Mesh; pos: V3; name: string; pats: number; tag: number; wait: number } | null = null; protected n = 0;
  constructor(protected c: Ctx, protected deck: Deck, protected parent: THREE.Object3D) {}
  protected put(name: string, draw: ((k: Kit) => void) | null, pos: V3, face: V3 | null, r: number, reach: number, label: Prop['label'], use: () => void) {
    let mesh: THREE.Mesh | null = null;
    if (draw) { mesh = new THREE.Mesh(thingGeo(`fit:${name}`, draw), thingMat(this.c.world, this.c.world.self).mat); mesh.position.copy(pos); if (face) mesh.rotation.y = Math.atan2(face.x, face.z); mesh.castShadow = mesh.receiveShadow = true; this.parent.add(mesh); }
    this.props.push({ pos, r, reach, label, use, mesh });
  }
  protected cat(pos: V3, seed: number) {
    const name = NAMES[seed % NAMES.length]!, c = this.c; this.put(`cat${seed % 3}`, cat(seed), pos, V(1, 0, 0), 0, 1.5, () => `Stroke ${name}`, () => {
      const k = this.kitten!; k.pats++; if (k.pats === 1) c.audio.mew(seed); c.audio.purr(); if (k.pats === 3) { k.tag = 45; c.say(name, 'You have been chosen. There is no appeal.'); } else c.say(name, k.pats === 1 ? 'Permits it.' : k.pats === 2 ? 'Insists on it.' : 'Goes round again.');
    }); this.kitten = { mesh: this.props.at(-1)!.mesh!, pos, name, pats: 0, tag: 0, wait: 0 };
  }
  update(dt: number, w: Walker) {
    for (const p of this.props) { if (!p.r) continue; const dx = w.pos.x - p.pos.x, dz = w.pos.z - p.pos.z, d = Math.hypot(dx, dz), m = p.r + 0.34; if (d < m && d > 1e-3 && Math.abs(w.pos.y - p.pos.y) < 1.6) { w.pos.x = p.pos.x + (dx / d) * m; w.pos.z = p.pos.z + (dz / d) * m; } }
    const k = this.kitten;
    if (!k) return;
    const dx = w.pos.x - k.pos.x, dz = w.pos.z - k.pos.z, d = Math.hypot(dx, dz), m = k.mesh; k.tag -= dt;
    if (d < 9) { const a = Math.atan2(dx, dz); let e = a - m.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); m.rotation.y += e * Math.min(1, dt * (k.tag > 0 ? 6 : 1.6)); }
    // Follows whoever it has decided on, a little behind and entirely by coincidence.
    if (k.tag > 0 && d > 1.4) { const v = Math.min(5, (d - 1.2) * 2.2) * dt, was = k.pos.clone(); k.pos.x += (dx / d) * v; k.pos.z += (dz / d) * v; this.deck.collide(k.pos, 0.15); const f = this.deck.floor(k.pos.x, k.pos.y + 0.3, k.pos.z); if (f === null || Math.abs(f - k.pos.y) > 0.6) k.pos.copy(was); else k.pos.y = f; m.position.copy(k.pos); m.position.y += Math.abs(Math.sin(this.c.time * 11)) * 0.05; m.rotation.x = 0.12 * Math.sin(this.c.time * 11); } else { m.position.copy(k.pos); m.rotation.x = 0; }
  }
  acts(feet: V3): Act[] { return this.props.filter((p) => p.pos.distanceTo(feet) < p.reach + p.r).map((p, i) => ({ key: `fit${i}`, pos: p.pos, reach: p.reach + p.r, label: typeof p.label === 'string' ? p.label : p.label(), do: p.use })); }
  dispose() { for (const p of this.props) p.mesh?.removeFromParent(); this.props = []; }
}
class Concourse extends Set0 {
  constructor(c: Ctx, deck: Station, parent: THREE.Object3D) {
    super(c, deck, parent);
    const seed = deck.def.seed, r = new Rng(hash32(seed, 0xf17)), O = deck.offset, S = deck.side, at = (x: number, z: number) => { const p = V(x * S + O.x, O.y, z + O.z); p.y = deck.floor(p.x, p.y + 0.4, p.z) ?? O.y; return p; };
    /** From a clear spot, back until there is something to stand against. */
    const against = (x: number, z: number, dx: number, dz: number, half: number): V3 => { let p = at(x, z); for (let i = 0; i < 60; i++) { const q = at(x + dx * i * 0.1, z + dz * i * 0.1), t = q.clone(); deck.collide(t, half); if (t.distanceToSquared(q) > 1e-5 || deck.floor(q.x, q.y + 0.3, q.z) === null) break; p = q; } return p; };
    const T = c.touch, coins = (n: number) => { if (T.purse() < n) { c.say(`${n === 1 ? 'One credit' : `${n} credits`}`, 'Which you do not have. The machine is very nice about it.', true); return false; } T.pay(n); c.audio.coin(); return true; };
    const out = V(S, 0, 0), a = against(83.5, -30, -1, 0, 0.42), b = against(83.5, 22, -1, 0, 0.42), e = at(93.2, -96 + 14.6 * 5 + 2.3), f = against(83, 74, -1, 0, 0.3);
    this.put('vending', vending, a, out, 0.5, 1.2, 'Buy a drink, 3 credits', () => {
      if (!coins(3)) return; const n = this.n++; if (n % 5 === 3) { c.audio.rap('drum', 0.8, 6); c.say('It is stuck', 'You hit it. Two come out.'); } else c.say('A drink', `${DRINK[(n + seed) % DRINK.length]}.`);
      const K0 = c.armed.kit; K0.hull = Math.min(100, K0.hull + 10); for (let i = 0; i < (n % 5 === 3 ? 2 : 1); i++) c.touch.loose.toss('tin', a.clone().add(V(S * 0.62, 0.35, 0.1 * i)), V(S * 1.1, 0.6, r.range(-0.4, 0.4)), { look: n + i });
    });
    let best = 0;
    this.put('arcade', arcade, b, out, 0.46, 1.2, () => `Play Orbit, 1 credit${best ? `. Best ${best}` : ''}`, () => {
      if (!coins(1)) return; let round = 0; const go = () => T.pick({ name: 'Orbit', seed: hash32(seed, this.n++), hard: 1 + round * 0.8, pos: b, won: () => { round++; best = Math.max(best, round * 100); c.audio.jingle(seed + round); if (round >= 3) { c.deals.earn(25); c.say('Orbit: a perfect landing', 'Twenty-five credits, and a small tune.'); } else { c.say(`Orbit: ${round * 100}`, 'Again, and faster.'); go(); } }, lost: () => { c.audio.deny(); c.say('Orbit: you have hit the moon', round ? `${round * 100}. The moon is fine.` : 'The moon is fine.'); } }); go();
    });
    this.put('tap', tap, at(88.6, 30), V(-S, 0, 0), 0.26, 1.2, 'Drink from the tap', () => { c.audio.splash(0.15); c.say('Water', this.n++ % 2 ? 'Recycled. Everybody aboard has met this water.' : 'Cold, and faintly of pipe.'); });
    this.put('radio', radio, f, out, 0.34, 1.2, 'Turn the wireless on', () => { c.audio.jingle(seed + this.n * 7); c.say('Wireless', `${NEWS[(this.n++ + seed) % NEWS.length]}.`); });
    // Benches face the glass, and the glass faces everything.
    for (let i = 0; i < 14; i++) { const z = -96 + 14.6 * i, p = at(94, z); this.put(`bench`, null, p, null, 0, 1.5, 'Sit and look out', () => { T.sit(p.clone().setY(O.y), V(S, 0, 0)); c.say('The view', ['It has been there the whole time.', 'Somebody’s ship goes by, with its indicator on.', 'All that room, and people still queue.'][this.n++ % 3]!); }); }
    const id = hash32(seed, 0xba6);
    if (!T.touched.taken(id)) this.put('bag', bag, e, V(-S, 0, 0.3), 0, 1.3, 'Look in the bag nobody is holding', () => {
      T.touched.take(id); const p = this.props.find((q) => q.mesh && q.pos === e)!; p.mesh!.removeFromParent(); this.props.splice(this.props.indexOf(p), 1); const who = T.witness(11); if (who) T.caught(who, 'That is my bag. I was sitting next to it'); else c.touch.pop(c.loot({ seed: id, tier: 1 }, 'body', 1, 'Lost property'), e, V(0, 1, 0));
    });
    this.cat(at(89.4 + r.range(-1, 1), -14 + r.range(-6, 6)), hash32(seed, 0xca7));
    c.touch.loose.set('ball', at(90, 8), { owner: this }); c.touch.loose.set('cup', at(94.9, -96 + 14.6 * 6 + 1.4), { owner: this }); c.touch.loose.set('crate', at(84, -36), { owner: this, id: hash32(seed, 0xc4a), table: 'crate', seed, look: seed & 3 }); c.touch.loose.set('barrel', at(83.6, 28), { owner: this, look: 1 });
  }
}
/** What E does to each piece of furniture on board, for the ones that are more than furniture. */
const ROOM: Record<string, readonly [string, 'tea' | 'rest' | 'sit' | 'telly' | 'book' | 'lift' | 'log' | 'look', string?]> = {
  galley: ['Put the kettle on', 'tea'], still: ['Check the still', 'look', 'It drips once, to show willing'], stove: ['Put the kettle on', 'tea'], icebox: ['Look in the icebox', 'look', 'Something in a tub, with a date on it. The date is a warning'], bunks: ['Lie down for a bit', 'rest'], bunk: ['Lie down for a bit', 'rest'], twin: ['Lie down for a bit', 'rest'], hammock: ['Lie down for a bit', 'rest'],
  couch: ['Sit down', 'sit'], armchair: ['Sit down', 'sit'], throne: ['Sit down', 'sit'], telly: ['Watch something', 'telly'], books: ['Read a page', 'book'], weights: ['Lift something heavy', 'lift'], writing: ['Write it down', 'log'], laundry: ['Fold something', 'look', 'One sock short. It is always the same sock'], clock: ['Wind the clock', 'look', 'It is now right twice a day, on two different worlds'], shells: ['Listen to a shell', 'look', 'The sea. Or the air recycler. They have never been seen together'], souvenirs: ['Dust the souvenirs', 'look', 'Every one of them was going to be the last'], hobby: ['Fiddle with the model', 'look', 'It is nearly finished. It has been nearly finished for a year'],
};
class Aboard extends Set0 {
  constructor(c: Ctx, deck: HomeDeck, parent: THREE.Object3D, pieces: readonly { t: string; x: number; y: number; z: number; q: number; w: number; d: number; s: number }[]) {
    super(c, deck.deck, parent);
    const seen = new Set<string>(), T = c.touch;
    for (const p of pieces) {
      const R = ROOM[p.t]; if (!R || (seen.has(p.t) && R[1] !== 'sit' && R[1] !== 'rest')) continue;
      const pos = V(p.x, p.y, p.z); if (pos.distanceTo(deck.seat.pos) < 1.5) continue; // the pilot's chair already does something
      seen.add(p.t); if (what0(R)) pos.y = deck.floor(pos.x, 0.5, pos.z) ?? 0; const f = V(Math.sin((p.q * Math.PI) / 2), 0, Math.cos((p.q * Math.PI) / 2)), what = R[1];
      this.put('', null, pos, null, 0, Math.min(2.1, 1.0 + Math.max(p.w, p.d) * 0.45), R[0], () => {
        const n = this.n++, K0 = c.armed.kit;
        if (what === 'tea') { c.audio.spout(0, 0.5); K0.hull = Math.min(100, K0.hull + 25); c.say('Tea', `${TEA[n % TEA.length]}.`); c.touch.loose.set('cup', c.touch.front(0.7), { owner: this }); }
        else if (what === 'rest') { K0.hull = 100; K0.shield = Math.max(K0.shield, 50); c.audio.hush(); c.say('Rested', n % 2 ? 'You do not sleep. You are very good at lying there.' : 'You dream of a slightly larger bunk.'); }
        else if (what === 'sit') T.sit(pos, f); else if (what === 'telly') { c.audio.jingle(n + 3); c.say('The telly', n % 2 ? 'A documentary about dust. It is gripping, and then it is over.' : 'Somebody has been voted out of a space station.'); }
        else if (what === 'book') { c.audio.rap('soft', 0.3, 2); c.say('A page', `${BOOK[n % BOOK.length]}.`); } else if (what === 'lift') { c.audio.rap('metal', 1, 5); c.say('Lifted', 'You could do this all day. That is rather the problem.'); } else if (what === 'log') { c.audio.click(0.2); c.say('Captain’s log', 'Nothing exploded. Will try again tomorrow.'); } else { c.audio.rap('wood', 0.5, 2); c.say(R[0].replace(/^\w+ (in |to |with )?(the |a )?/, '').replace(/^\w/, (m) => m.toUpperCase()), `${R[2]!}.`); }
      });
    }
    const b = deck.airlock, q = V(b.pos.x + b.face.x * 1.6, b.pos.y, b.pos.z + b.face.z * 1.6); if (deck.floor(q.x, q.y + 0.3, q.z) !== null) c.touch.loose.set('ball', q, { owner: this });
  }
}
export function fittings(c: Ctx, deck: Deck, parent: THREE.Object3D): Fittings | null {
  const home: unknown = deck; // its own deck stands in for it, less the posts
  if (home instanceof HomeDeck) return new Aboard(c, home, parent, (deck as unknown as { plan: { pieces: never[] } }).plan?.pieces ?? []);
  if (deck instanceof Station) return new Concourse(c, deck, parent);
  return null;
}
