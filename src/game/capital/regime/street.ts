import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { clamp } from '../../../core/math';
import { Legion } from '../../../render/legion';
import type { PlanetBody } from '../../../render/planet';
import { K, Kit, livery } from '../../../render/stationkit';
import type { Site } from '../../../universe/sites';
import type { Act, Ctx, Sight } from '../../field';
import { OpenPlace, V, type Soul, type V3 } from '../../places/open';
import { applause, thud } from '../../strange/office/sound';
import { handsFull } from '../guide/ways';
import { reignOf } from '../reign';
import { CARD } from './words';
import { ON, payFor } from './jobs';
import { finish, knows, note, regimeOf, slip, turn } from './office';

const INK: Rgb = [0.03, 0.029, 0.032], RED: Rgb = [0.3, 0.02, 0.025], LAMP: Rgb = [1, 0.72, 0.42], STONE: Rgb = [0.48, 0.45, 0.39], a = V();
const spot = (id: string, name: string, dir: THREE.Vector3, h: number, turnTo: number, seed: number) => ({ id, kind: 'outpost', seed, name, hint: '', radius: 20, tier: 1, dir, h, turn: turnTo }) as unknown as Site;
/** Where the player stands, as a place: for somebody who comes up to them. */
export const here = (c: Ctx, body: PlanetBody, id: string, name: string, seed: number): Site | null => { if (!c.feet) return null; const u = a.copy(c.feet).normalize().clone(); return spot(id, name, u, c.feet.length() - body.def.radius, 0, seed); };
export const corner = (i: number, dir: THREE.Vector3, h: number, turnTo: number) => spot(`regimedoor${i}`, 'Somebody’s door', dir, h, turnTo, 7700 + i * 13);

const P0 = V();
/** What one stands on at a spot near the player: the paving, a step, a carpet on a plinth. `h` is the bare ground there, metres over the sea. Nobody steps up on to a roof. */
export function paved(c: Ctx, p: V3, h: number, r: number): number { const on = c.walker?.on; if (!on || c.room) return h; const f = on.floor(P0.copy(p).setLength(r + h + 1.3)); return f > h && f < h + 1.3 ? f : h; }
/** A place whose people walk on whatever the street has been paved with. */
abstract class Paved extends OpenPlace {
  constructor(site: Site, body: PlanetBody, c: Ctx) { super(site, body, c, livery(null)); const bare = this.ground, R = body.def.radius; (this as { ground: (x: number, z: number) => number }).ground = (x, z) => { const y = bare(x, z), p = this.seat.global(x, y, z, a2), h = p.length() - R; return y + paved(c, p, h, R) - h; }; }
}
const a2 = V();

/** A very polite officer with a card. He comes once. */
export class Officer extends Paved {
  protected override most = 1; private man: Soul; private n = 0; private gone_ = false; done_ = false;
  constructor(site: Site, body: PlanetBody, c: Ctx) { super(site, body, c); const f = this.seat.dirLocal(c.walker!.look, V()), l = Math.hypot(f.x, f.z) || 1, x = (f.x / l) * 15 + (f.z / l) * 4, z = (f.z / l) * 15 - (f.x / l) * 4; this.man = this.add({ pos: V(x, this.ground(x, z), z), face: V(-x, 0, -z).normalize(), seed: 5151, cloth: INK, trim: RED, hat: 1, cast: 6, curious: false }); }
  tick() {
    const m = this.man, d = Math.hypot(m.pos.x - this.me.x, m.pos.z - this.me.z); if (this.gone_) { if (d > 45) this.done_ = true; return; } if (d > 90) { this.done_ = true; return; } if (d > 2.6) { m.pace = d > 8 ? 2.6 : 1.5; m.goal = V(this.me.x, this.me.y, this.me.z); } else { m.goal = null; m.face.set(this.me.x - m.pos.x, 0, this.me.z - m.pos.z).normalize(); if (!this.n && !this.c.room && this.c.free && !handsFull(this.c)) { this.n = 1; this.c.shout(CARD.name, CARD.lines[0]); } }
  }
  private talk() { const s = regimeOf(this.c), who = { name: CARD.name, title: 'The Bureau of Room', at: this.man.pos }; this.c.audio.blip(); const off = () => { this.c.talk.close(); s.card = true; this.c.keep(); this.gone_ = true; const q = this.me; this.man.pace = 1.6; this.man.goal = V(this.man.pos.x * 2 - q.x * 1 + (this.man.pos.x - q.x) * 30, 0, this.man.pos.z + (this.man.pos.z - q.z) * 30); }; this.say(who, CARD.lines[1], [{ label: 'Take the card', pick: () => { off(); this.c.audio.confirm(); this.c.say('There Is Room For You', 'The Bureau of Room, on the Straight Mile. Ask for Captain Amberley'); } }, { label: 'No, thank you', pick: () => { off(); this.c.shout(CARD.name, CARD.lines[2]); this.c.say('He has put it in your pocket', 'The Bureau of Room, on the Straight Mile'); } }], ''); }
  acts(feet: V3): Act[] { this.seat.local(feet, a); const m = this.man.pos; return !this.gone_ && Math.hypot(m.x - a.x, m.z - a.z) < 2.4 ? [this.act('card', m.x, m.y, m.z, 2.5, `Talk to ${CARD.name}`, () => this.talk())] : []; }
}

/** Two guards who go where one goes, a little behind, and look at whoever looks. */
export class Guards extends Paved {
  protected override most = 2; private men: Soul[] = []; private t2 = 0;
  constructor(site: Site, body: PlanetBody, c: Ctx) { super(site, body, c); for (const q of [-1, 1]) this.men.push(this.add({ pos: V(q * 1.5, this.ground(q * 1.5, 3), 3), face: V(0, 0, -1), seed: 6200 + q * 9, cloth: INK, trim: RED, hat: 1, cast: 6, curious: false })); }
  tick(dt: number) { const w = this.c.walker; if (!w) return; const f = this.seat.dirLocal(w.look, V()), l = Math.hypot(f.x, f.z) || 1; this.men.forEach((m, i) => { const q = i ? 1 : -1, x = this.me.x - (f.x / l) * 2.6 - (f.z / l) * q * 1.3, z = this.me.z - (f.z / l) * 2.6 + (f.x / l) * q * 1.3, d = Math.hypot(m.pos.x - x, m.pos.z - z); if (d > 1.2) { m.pace = clamp(d * 1.3, 1.2, 7); m.goal = V(x, this.me.y, z); } else { m.goal = null; m.face.set(f.x / l, 0, f.z / l); } if (d > 60) { m.pos.set(x, this.ground(x, z), z); } }); this.t2 += dt; }
}

/** Three doors, and who is behind them. What becomes of each is there to be seen afterwards, by anybody who comes past. */
export const DOORS = [
  { at: 0, name: 'Mr Lemuel Harker', title: 'Number four', line: 'Seven of us. Yes. Come in, we are at table. ...Oh. It is that paper. I thought that it was about the cat.', kept: 'Is it a mistake? It IS a mistake. They do make them. Sit down! There is soup. Ada, get a chair for the coat.', home: 'Nobody at home. Quite right. We are out. All seven of us are out. Will you have some soup, while we are out?', given: 'A roof. In this weather. And how long have we got? Until the kettle boils. ...Ada. Turn it down, love. No. As low as it will go.' },
  { at: 1, name: 'Odo Finch', title: 'Number eleven', line: 'One moment! I have my head in a piano. They send me the sad ones. Is it about the noise? I can do it with a cloth over.', kept: 'Torn up. Well! I shall play you something. It has only got the one wrong note, and that is the best one.', home: 'Not at home. I like that. I have often felt it. I shall practise very, very quietly.', given: 'And the piano? It will not go through a door. They built the door round it. Somebody will have to tell it.' },
  { at: 2, name: 'Mrs Cordelia Amberley', title: 'Nine, Old Crook Street', line: 'You are from Felix! You have his coat on. He said that somebody would come, one day, to see how I am. Is he eating? ...What is that you have got there?', kept: 'You tore it. You have torn up something of Felix’s. Good. Somebody ought to. I shall send him some soup, and he can wonder why.', home: 'I am to be not at home. In my own kitchen. Then who is going to make the soup, if I am not here? Ah. I see. Nobody did.', given: 'It has his signature on it. Look, he still does the F like that. I taught him that. ...He will not have read it. He never reads to the end. You will tell him that I said oh, will you? He told me that they all say oh.' },
] as const;
export class Doorstep extends OpenPlace {
  protected override most = 1; private who: Soul; private lit!: THREE.Mesh; private x: number; private z = 10.75; private asked = false;
  constructor(site: Site, body: PlanetBody, c: Ctx, readonly i: number) {
    super(site, body, c, livery(null)); const q = i % 2 ? 1 : -1, x = (this.x = q * 15), z = this.z, y = this.ground(x, z), k = new Kit(), w = new Kit();
    k.mat([[0.3, 0.2, 0.13], [0.2, 0.22, 0.18], [0.36, 0.27, 0.18]][i]! as unknown as Rgb, K.wall).box(x, y - 0.5, z + 1, 5.4, 4.3, 2, 0.04); k.mat([0.16, 0.06, 0.045], K.leaf).box(x, y + 3.8, z + 0.9, 5.9, 0.35, 2.6, 0.05); k.mat([0.12, 0.08, 0.05], K.leaf).box(x - 1, y, z - 0.03, 1.5, 2.55, 0.1, 0.02); k.mat([[0.08, 0.17, 0.22], [0.3, 0.05, 0.04], [0.1, 0.2, 0.1]][i]! as unknown as Rgb, K.leaf).box(x - 1, y + 0.1, z - 0.09, 1.15, 2.25, 0.08, 0.02); k.mat([0.5, 0.34, 0.11], K.metal).ball(x - 0.58, y + 1.15, z - 0.16, 0.045, 8); k.mat(STONE, K.wall).box(x - 1, y - 0.3, z - 0.5, 1.9, 0.42, 1, 0.02);
    k.mat([0.5, 0.45, 0.36], K.leaf).box(x + 1.2, y + 1.05, z - 0.06, 1.9, 1.5, 0.1, 0.02); k.mat([0.12, 0.07, 0.04], K.leaf).box(x + 1.2, y + 0.8, z - 0.2, 2, 0.2, 0.3, 0.02); k.mat([0.06, 0.15, 0.04], K.leaf); for (let j = 0; j < 6; j++) { k.ball(x + 0.45 + j * 0.3, y + 1.06, z - 0.2, 0.12, 6); } k.mat([0.5, 0.06, 0.05], K.leaf); for (let j = 0; j < 6; j++) k.ball(x + 0.5 + j * 0.28, y + 1.16, z - 0.28, 0.045, 5); k.mat([0.03, 0.03, 0.035], K.glass).box(x + 1.2, y + 1.15, z - 0.12, 1.65, 1.3, 0.04);
    w.glow([1, 0.74, 0.42], 2.2).box(x + 1.2, y + 1.15, z - 0.15, 1.65, 1.3, 0.04); w.mat([0.12, 0.07, 0.04], K.leaf).box(x + 1.2, y + 1.15, z - 0.18, 0.06, 1.3, 0.04); w.box(x + 1.2, y + 1.78, z - 0.18, 1.65, 0.05, 0.04); this.S.box({ x, z: z + 1, r: 0, hx: 2.7, hz: 1, y0: y - 1, y1: y + 4 } as never); this.lamp = { x: x + 1.2, y: y + 1.8, z: z - 1.2, c: LAMP, p: 7, r: 9 }; if (!knows(c, `given${i}`)) this.lamps.push(this.lamp);
    this.who = this.add({ pos: V(x - 1, y + 0.12, z - 0.75), face: V(0, 0, -1), seed: 8100 + i * 41, cloth: ([[0.3, 0.14, 0.08], [0.12, 0.16, 0.24], [0.26, 0.2, 0.3]] as Rgb[])[i]!, gone: true }); this.finish(k); this.later(() => { this.lit = this.mesh(w); this.lit.visible = !knows(c, `given${i}`); });
  }
  private lamp: OpenPlace['lamps'][number];
  get todo() { return ON.run?.job === 'notices' && !ON.run.doors[this.i]; }
  tick() { const g = knows(this.c, `given${this.i}`) && this.reignFree !== 'free'; if (this.lit) this.lit.visible = !g; if (!this.todo) this.who.gone = g || !(knows(this.c, `kept${this.i}`) || this.asked || this.reignFree === 'free'); }
  private get reignFree() { return reignOf(this.c).end; }
  private done_(how: 1 | 2 | 3) {
    const r = ON.run!, D = DOORS[this.i]!, c = this.c, S = regimeOf(c); r.doors[this.i] = how; this.asked = true; const kept = how !== 1; S.notes = S.notes.filter((q) => q !== `given${this.i}` && q !== `kept${this.i}`); note(c, `${kept ? 'kept' : 'given'}${this.i}`); if (kept) { slip(c, 5); reignOf(c).sway('palace', -3, 'A notice was not handed over.'); } else if (this.i === 2) note(c, 'mother');
    const all = r.doors.every((q) => q), end = () => { c.talk.close(); if (!kept) { this.who.gone = true; c.audio.rap('wood', 1, 0.5); c.say('The light in the window has gone out', all ? undefined : 'There are more doors'); } if (!all) return; const bad = r.doors.filter((q) => q !== 1).length; ON.run = null; finish(c, 'notices', bad === 3 ? 0 : payFor(c, 'notices') * (1 - bad / 4), { spoilt: bad > 1 }); if (bad > 1 && !S.inside && S.oath) turn(c, 1); };
    c.audio.click(0.6); this.say({ name: D.name, title: D.title, at: this.who.pos }, how === 1 ? D.given : how === 2 ? D.kept : D.home, [{ label: how === 1 ? 'Say that there is a card inside' : 'Good evening', pick: end }], '');
  }
  private knock() { const D = DOORS[this.i]!, c = this.c; c.audio.rap('wood', 1, 0.8); this.who.gone = false; this.who.curious = true; this.say({ name: D.name, title: D.title, at: this.who.pos }, D.line, [{ label: 'Hand over the notice', note: 'They are to be out by tonight', pick: () => this.done_(1) }, { label: 'Write “nobody at home” on it', note: 'It will be some months before anybody looks', pick: () => this.done_(3) }, { label: 'Tear it up', pick: () => this.done_(2) }], 'Say that you have the wrong door'); }
  acts(feet: V3): Act[] { if (this.far > 40) return []; this.seat.local(feet, a); const y = this.who.pos.y, d = Math.hypot(a.x - this.x + 1, a.z - this.z + 1); if (d > 4) return []; if (this.todo) return [this.act('knock', this.x - 1, y + 1, this.z - 0.4, 4.4, 'Knock', () => this.knock())]; const D = DOORS[this.i]!; if (!this.who.gone) return [this.act('say', this.x - 1, y, this.z - 0.7, 4.4, `Talk to ${D.name}`, () => { this.c.audio.blip(); this.c.read(D.name, this.reignFree === 'free' ? 'We are back. They had kept the door.' : 'Officially I am not standing here. Go on, before somebody sees you being nice.'); })]; return [this.act('dark', this.x - 1, y + 1, this.z - 0.4, 4.4, 'Knock', () => { this.c.audio.rap('wood', 1, 0.6); this.c.say('Nobody comes', 'The flowers want water'); })]; }
  sights(): Sight[] { return this.todo && !this.c.room && this.far < 1500 ? [{ key: this.site.id, pos: this.seat.global(this.x - 1, this.who.pos.y + 3.2, this.z - 0.2, V()), label: DOORS[this.i]!.name, sub: 'A notice', edge: true }] : []; }
}

/** You, in stone, at `h` metres, pointing at whatever there is. */
export class Statue extends OpenPlace {
  constructor(site: Site, body: PlanetBody, c: Ctx, i: number) { super(site, body, c, livery(null)); const k = new Kit(), x = i % 2 ? 12.6 : -12.6, z = -9.6, y = this.ground(x, z); k.at(x, y, z, () => { k.mat(STONE, K.wall).box(0, -0.5, 0, 2, 2.1, 2, 0.05); k.box(0, 1.6, 0, 1.6, 0.25, 1.6, 0.03); k.mat([0.5, 0.34, 0.11], K.metal).box(0, 0.6, 1.02, 1.1, 0.5, 0.04); k.mat([0.42, 0.4, 0.36], K.wall); for (const q of [-1, 1]) k.at(q * 0.24, 1.85, 0, () => k.lathe([[0.24, 0], [0.19, 0.9], [0.27, 2]], 10)); k.at(0, 3.7, 0, () => k.lathe([[0.42, 0], [0.38, 0.5], [0.6, 1.25], [0.36, 1.5], [0.15, 1.6], [0.15, 1.75]], 14)); k.ball(0, 5.72, 0.02, 0.28, 12, 0.35); k.rod([0.55, 4.9, 0], [1.1, 5.5, 0.9], 0.16, 8, 0.11); k.rod([-0.58, 4.9, 0], [-0.7, 3.9, 0.1], 0.16, 8, 0.12); k.ball(1.14, 5.55, 0.96, 0.15, 8); }, i * 1.3); this.S.box({ x, z, r: 0, hx: 1, hz: 1, y0: y - 1, y1: y + 6 } as never); this.finish(k); }
  tick() { /* They stand. */ }
  acts(feet: V3): Act[] { if (this.far > 24) return []; this.seat.local(feet, a); const x = this.site.seed % 2 ? 12.6 : -12.6; return Math.hypot(a.x - x, a.z + 9.6) < 3.2 ? [this.act('st', x, 1, -9.6, 3.4, 'Look at yourself', () => { this.c.audio.blip(); this.c.read('You', regimeOf(this.c).decreed > 7 ? 'The chin is not yours. You have asked about it. They said that it was the chin they had.' : 'It is very like. Somebody has put a flower in the hand, and looked round, and taken it out again.'); })] : []; }
}

const FILES = 4, RANKS = 6, GAP = 3.2;
/** A company that does exactly what one does, a little later: it walks in one's steps. One's pace is theirs, and so is whatever one does about the old man. */
export class March extends Paved {
  protected override most = 2; readonly men: Legion; private trail: { x: number; y: number; z: number; s: number }[] = []; private s = 0; private head = 0; private stage: 'wait' | 'on' | 'over' = 'wait'; private strikes = 0; private quiet = 0; private old: Soul; private passed = false; private nudge = 0; private beat = 0; private told = false; private last = V();
  constructor(site: Site, body: PlanetBody, c: Ctx, readonly goalZ: number, readonly oldZ: number) {
    super(site, body, c); this.men = new Legion(c.world, this.group, { cohorts: [{ x: 0, z: 62, files: FILES, ranks: RANKS, ry: 0 }], sentries: [], round: null }, new THREE.Vector4(0, 0, 0, 0), [1, 0.95, 0.9]); this.men.stroll = new Float32Array(FILES * RANKS);
    this.old = this.add({ pos: V(0, this.ground(0, oldZ), oldZ), face: V(0, 0, 1), seed: 8831, cloth: [0.28, 0.2, 0.12], pose: 'chair' }); this.place();
  }
  private at(s: number, out = { x: 0, y: 0, z: 62, a: 0 }) { const T = this.trail, n = T.length; if (!n || s <= 0) { out.x = T[0]?.x ?? 0; out.z = (T[0]?.z ?? 58) - s; out.y = this.ground(out.x, out.z); out.a = 0; return out; } let i = n - 1; while (i > 0 && T[i]!.s > s) i--; const p = T[i]!, q = T[Math.min(n - 1, i + 1)]!, f = q.s > p.s ? clamp((s - p.s) / (q.s - p.s), 0, 1) : 0; out.x = p.x + (q.x - p.x) * f; out.y = p.y + (q.y - p.y) * f; out.z = p.z + (q.z - p.z) * f; out.a = q === p ? out.a : Math.atan2(-(q.x - p.x), -(q.z - p.z)); return out; }
  private place(v = 0) { const o = { x: 0, y: 0, z: 0, a: 0 }; for (let r = 0; r < RANKS; r++) { this.at(this.head - r * 1.5, o); const cx = Math.cos(o.a), sx = -Math.sin(o.a); for (let f = 0; f < FILES; f++) { const m = this.men.list[r * FILES + f]!, w = (f - 1.5) * 1.15; m.x = o.x + cx * w; m.z = o.z + sx * w; m.y = o.y; m.ry = o.a; this.men.stroll![r * FILES + f] = v; } } }
  tick(dt: number) {
    const c = this.c, m = this.me, day = Math.max(0, this.body.sunDir.dot(a.copy(this.site.dir as unknown as THREE.Vector3).applyQuaternion(this.body.quat))), key = 0.12 + 0.95 * day; this.men.key(key, key * 0.97, key * 0.93); this.nudge = Math.max(0, this.nudge - dt); const near = Math.abs(m.x) < 26 && m.z < 70 && m.z > this.goalZ - 20;
    if (this.stage === 'wait') { if (near && m.z < 56 && m.z > 20 && Math.abs(m.x) < 6 && c.feet && !c.room) { this.stage = 'on'; this.trail = [{ x: 0, y: this.ground(0, 57), z: 57, s: 0 }]; this.s = 0; this.last.set(0, 0, 57); thud(c.audio.desk, 0.5); c.shout('Sergeant Bram Tuck', 'Company! Do what the officer does! Whatever it is!'); c.say('Walk down the line, towards the palace', 'Not too fast. They are in step with you'); } this.men.update(c.time, this.me); return; }
    if (this.stage === 'over') { this.men.update(c.time, this.me); return; }
    const T = this.trail, e = T[T.length - 1]!, d = Math.hypot(m.x - e.x, m.z - e.z); if (d > 0.45 && d < 30) { this.s += d; T.push({ x: m.x, y: m.y, z: m.z, s: this.s }); if (T.length > 900) T.splice(0, 200); } const gap = this.s - this.head - GAP, v = clamp(gap * 1.6, 0, 3.6); this.head += v * dt; this.place(v); this.beat += (v * dt) / 1.5; if (this.beat > 0.5) { this.beat -= 0.5; if (this.far < 400) thud(c.audio.desk, 0.16); } this.quiet += dt;
    if (!c.feet || d >= 30 || m.y > this.ground(m.x, m.z) + 25) { if (this.nudge <= 0) { this.nudge = 9; c.say('The company has lost you', 'Go back to them', true); } } else if (gap > 11 && this.nudge <= 0) { this.nudge = 7; this.strikes++; c.shout('Sergeant Bram Tuck', ['Officer! Some of us have got SHORT LEGS!', 'They are running, officer. It is not in the regulations. It jingles.', 'That is not a march, that is being late!'][Math.min(2, this.strikes - 1)]!); } else if (v < 0.1 && this.quiet > 14 && this.nudge <= 0) { this.nudge = 12; c.shout('Sergeant Bram Tuck', 'We have stopped. We are all looking at the back of your head, officer. It is a good one.'); } if (v > 0.1) this.quiet = 0; if (Math.abs(m.x) > 20 && this.nudge <= 0) { this.nudge = 8; c.say('The line is in the middle of the road', 'The company goes where you go'); }
    this.sit(dt); if (m.z < this.goalZ && near) this.finish_(); this.men.update(c.time, this.me);
  }
  private way: 'round' | 'moved' | 'through' | '' = '';
  private sit(_dt: number) { const o = this.old, c = this.c, d = Math.hypot(o.pos.x - this.me.x, o.pos.z - this.me.z); if (this.passed) return; if (d < 17 && !this.told) { this.told = true; c.shout('Sergeant Bram Tuck', 'Officer. There is a man on the line. On a chair. He is having his lunch.'); c.say('Somebody is sitting in the way', 'Walk round him, or talk to him, or go straight on'); } if (this.told && d < 1.5 && !this.way) { this.way = 'through'; o.pose = 'stand'; o.pace = 3; o.goal = V(-20, this.ground(-20, o.pos.z), o.pos.z + 3); c.audio.rap('wood', 1, 0.9); c.shout('Old Wilf', 'My SANDWICH! ...I beg your pardon, officer. I was in the way. I have been coming here since before there was a line.'); } const P = this.at(this.head - 9); if (P.z < this.oldZ - 3) { this.passed = true; if (!this.way) { this.way = 'round'; c.shout('Old Wilf', 'They went ROUND me! Did you see that? Two dozen of them, and not a crumb on the floor! Good afternoon! Good afternoon!'); reignOf(c).sway('palace', -3, 'A whole company walked round somebody having his lunch.'); note(c, 'wilf'); } } }
  private ask() { const who = { name: 'Old Wilf', title: 'has his lunch here', at: this.old.pos }; this.c.audio.blip(); this.say(who, 'Am I in the way? I sit here on fine days. My wife and I used to. It was a lawn. I know that it is a line now. I do sit very straight.', [{ label: 'Ask him to move', pick: () => { this.way = 'moved'; this.old.pose = 'stand'; this.old.pace = 0.8; this.old.goal = V(-14, this.ground(-14, this.oldZ), this.oldZ); this.say(who, 'Of course. Of course. It is only that the other side is in the shade. Do not trouble, I can carry the chair.', [], 'Carry on'); } }, { label: 'Tell him to stay where he is', note: 'They can go round', pick: () => { this.c.talk.close(); this.c.shout('Old Wilf', 'Well, well. There is somebody in that coat.'); } }], 'Say nothing'); }
  private finish_() { this.stage = 'over'; ON.run = null; const c = this.c, k = Math.max(0.4, 1 - this.strikes * 0.15); for (let i = 0; i < 24; i++) this.men.stroll![i] = 0; applause(c.audio.desk, 0.3); c.shout('Sergeant Bram Tuck', 'Company! Stop when the officer stops! ...Lovely. I have never been so straight in my life.'); finish(c, 'parade', payFor(c, 'parade') * k); c.announce('Your own parade', this.way === 'round' ? 'He saw it from the window. He has asked who the man on the chair was' : 'He waved from the window. Everybody clapped, and then they all stopped at once', 7); }
  acts(feet: V3): Act[] { if (this.passed || this.way || this.far > 900) return []; this.seat.local(feet, a); const o = this.old.pos; return Math.hypot(a.x - o.x, a.z - o.z) < 3.4 ? [this.act('wilf', o.x, o.y, o.z, 3.6, 'Talk to the man on the chair', () => this.ask())] : []; }
  sights(): Sight[] { if (this.c.room || this.stage === 'over') return []; const z = this.stage === 'wait' ? 50 : this.goalZ; return [{ key: 'regimemarch', pos: this.seat.global(0, this.ground(0, z) + 3, z, V()), label: this.stage === 'wait' ? 'Your company' : 'The end of the parade', sub: this.stage === 'wait' ? 'Stand in front of them, on the line' : undefined, edge: true }]; }
  get over() { return this.stage === 'over'; }
  override dispose() { this.men.dispose(); super.dispose(); }
}
