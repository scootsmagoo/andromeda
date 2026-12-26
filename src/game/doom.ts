import * as THREE from 'three';
import { Breaker } from '../render/breaker';
import type { Body } from '../render/ordnance';
import type { World } from '../render/world';
import { BURN, ENGINES, scarsOn, shotKey, whereIs, type Engine, type Where } from '../universe/breaker';
import { distLy } from '../universe/galaxy';
import type { Audio } from './audio';
import type { Foe } from './combat';
import { cr, type Dealings } from './dealings';
import type { Mark } from './flight';

/** What stopping one is worth, and what each emitter is worth on the way. */
export const REWARD = 400_000, PIECE = 12_000;
const HEAR = 90, SIDE = 200;
const V = () => new THREE.Vector3();
const a = V(), b = V();

export interface Sighting { engine: Engine; where: Where; ly: number; here: boolean }
type Say = (title: string, sub?: string, bad?: boolean) => void;

/** Keeps the Quiet Engines honest: where they are, what they have done, and what the player does about it. */
export class Doom {
  here: { engine: Engine; body: Breaker; mark: Mark; foes: Foe[] } | null = null;
  /** The wreck of one, once beaten. */
  private wreck: Breaker | null = null;
  private news = 4;
  private scarred = 0;
  private bolt = 6;
  shake = 0;
  /** Kept where it is while somebody is inside, or asked to stay. */
  private kept: Where | null = null;

  constructor(private world: World, private deals: Dealings, private audio: Audio, private say: Say) {}

  private where(e: Engine) { return this.kept && this.here?.engine === e ? this.kept : whereIs(e, this.deals.p.clock, this.deals.p.stopped); }
  /** None of them mean any harm now. */
  get peace() { return this.deals.p.stopped.peace !== undefined; }
  /** It puts its work down and waits. */
  hold() {
    const h = this.here, w = h && this.where(h.engine);
    if (w && !this.kept) this.kept = { ...w, phase: 'cooling', spoiled: true, t: 0, left: 600, fires: -1 };
  }
  get held() { return !!this.kept; }
  /** All that are still out there, nearest first. */
  sightings(): Sighting[] {
    const at = this.world.sys.star;
    return ENGINES.flatMap((engine) => { const where = this.where(engine); return where ? [{ engine, where, ly: distLy(where.star.pos, at.pos), here: where.star.seed === at.seed && where.phase !== 'travelling' }] : []; }).sort((x, y) => x.ly - y.ly);
  }

  /** Call after a system has loaded. */
  settle() {
    this.leave();
    this.scars();
    this.look();
  }
  leave() {
    this.here?.body.dispose();
    this.wreck?.dispose();
    this.here = this.wreck = this.kept = null;
  }
  private scars() {
    const p = this.deals.p, star = this.world.sys.star;
    for (const b of this.world.planets) if (!b.giant) b.scars = scarsOn(star, b.def.id, p.clock, p.stopped);
  }
  private look() {
    if (this.here || this.wreck) return;
    const s = this.sightings().find((q) => q.here), planet = s && this.world.planets[s.where.planet];
    if (!s || !planet) return;
    const body = new Breaker(this.world, s.engine, planet, s.where);
    const mark: Mark = { key: 'quiet', name: s.engine.name, kind: 'Quiet Engine', pos: body.pos, radius: body.radius, body: planet, spot: body.radius + 26e3 };
    const foes = body.parts.map((p): Foe => ({ id: `quiet:${p.id}`, name: p.name, kind: s.engine.name, pos: p.pos, vel: V(), radius: p.radius, side: SIDE, shield: 0, shieldMax: 0, hostile: true, get hull() { return p.hull; }, get hullMax() { return p.hullMax; } }));
    this.here = { engine: s.engine, body, mark, foes };
    body.onEvent = (e) => this.on(e);
  }

  private on(e: Parameters<NonNullable<Breaker['onEvent']>>[0]) {
    const h = this.here!, p = this.deals.p, w = this.where(h.engine);
    if (e === 'emitter') {
      this.deals.earn(PIECE);
      this.audio.boom(400, 0.9);
      const left = h.body.parts.filter((q) => q.alive && q.id !== 'core').length;
      this.say(left ? `Emitter broken. ${left} to go` : 'Every emitter is down', left ? `The survey office pays ${cr(PIECE)} for each.` : 'The core is open. Now.');
    } else if (e === 'misfire' && w) {
      p.stopped[shotKey(h.engine, w.stop)] = p.clock;
      this.say('It cannot fire', `${h.body.planet.def.name} is safe. For now.`);
    } else if (e === 'dying') {
      p.stopped[h.engine.id] = p.clock;
      p.score.engines++;
      this.say(`${h.engine.name} is coming apart`, 'Get clear!');
      this.audio.alarm();
    } else if (e === 'burst') {
      this.audio.boom(600, 1);
      this.audio.warpArrive();
      this.shake = 1;
      this.deals.earn(REWARD);
      for (let i = 0; i < 5; i++) this.deals.regard(i, 15);
      this.say(`${h.engine.name} has stopped`, `${cr(REWARD)}, from all five peoples. They could not agree on a speech.`);
    } else if (e === 'fire') {
      this.audio.doom();
      this.say(`${h.engine.name} is firing on ${h.body.planet.def.name}`, 'The evacuation ships got away in time. The ground did not.', true);
    } else if (e === 'impact') this.shake = 0.8;
  }

  hurt(id: string, damage: number) { this.here?.body.hurt(id.slice(6), damage); }
  /** Whatever can be hit just now. */
  foes(): Foe[] {
    const h = this.here;
    if (!h || h.body.dying >= 0 || this.kept || this.peace) return [];
    return h.foes.filter((_, i) => h.body.parts[i]!.alive && (h.body.parts[i]!.id !== 'core' || h.body.exposed));
  }
  /** Distance to its skin, for how fast it is wise to fly. */
  gap(p: THREE.Vector3) { return Math.min(this.here?.body.gap(p) ?? Infinity, this.wreck?.gap(p) ?? Infinity); }

  /** Stops a ship flying through it. Returns true on a knock. */
  keepOut(pos: THREE.Vector3, vel: THREE.Vector3, r: number): boolean {
    const m = this.here?.body;
    if (!m || m.dying > 10 || m.gap(pos) > 2500 + vel.length()) return false;
    const d = m.clearance(pos), keep = r + 25;
    if (d > keep + vel.length() * 0.5) return false;
    const e = 15, g = V();
    g.set(m.clearance(b.copy(pos).setX(pos.x + e)) - d, m.clearance(b.copy(pos).setY(pos.y + e)) - d, m.clearance(b.copy(pos).setZ(pos.z + e)) - d);
    if (g.lengthSq() < 1e-6) g.copy(pos).sub(m.pos);
    g.normalize();
    const into = vel.dot(g);
    if (into < 0) vel.addScaledVector(g, -into * (1 - Math.max(0, d - keep) / (vel.length() * 0.5 + 1)));
    if (d < keep) { pos.addScaledVector(g, Math.min(keep - d, 60)); return into < -40; }
    return false;
  }

  /** `target` takes the lightning. */
  update(dt: number, time: number, cam: THREE.Vector3, target: Body | null, zap: (damage: number, at: THREE.Vector3) => void) {
    this.shake *= Math.exp(-dt * 0.5);
    const h = this.here, p = this.deals.p;
    this.wreck?.update(dt, time, null, cam);
    if (h) {
      const w = this.where(h.engine), away = w && (w.star.seed !== this.world.sys.star.seed || w.phase === 'travelling');
      if (away) {
        h.body.dispose();
        this.here = null;
      } else {
        h.body.update(dt, time, w, cam);
        if (w?.phase === 'firing') {
          if ((this.scarred -= dt) < 0) { this.scarred = 0.25; this.scars(); }
          if (dt > 0) this.shake = Math.max(this.shake, 0.35 * Math.max(0, 1 - Math.min(cam.distanceTo(h.body.pos), cam.distanceTo(h.body.impact(a))) / 9e5));
        }
        if (h.body.dead) { this.wreck = h.body; this.here = null; }
        else if (target && dt > 0) this.answer(dt, h.body, target, zap);
      }
    } else if ((this.scarred -= dt) < 0) { this.scarred = 20; this.look(); }
    if (!this.peace && (this.news -= dt) < 0) {
      this.news = 6;
      for (const s of this.sightings()) {
        const key = `q${shotKey(s.engine, s.where.stop)}`;
        if (s.ly > HEAR || p.told.includes(key) || s.where.phase === 'cooling' || s.where.spoiled || s.where.fires < BURN) continue;
        p.told = [...p.told, key].slice(-40);
        const min = Math.ceil(s.where.fires / 60);
        this.say(`Quiet Engine: ${s.engine.name}`, s.here ? `It is here, over ${this.world.planets[s.where.planet]?.def.name}. ${min} minutes until it fires.` : `Bound for ${s.where.star.name}, ${s.ly.toFixed(0)} light years away. It fires in ${min} minutes. Bounties tab (N) for more.`, true);
        break;
      }
    }
  }
  /** It does not hate you. It swats. */
  private answer(dt: number, m: Breaker, t: Body, zap: (damage: number, at: THREE.Vector3) => void) {
    const near = m.gap(t.pos), scale = t.radius > 200 ? 9 : 1;
    if (m.dying >= 0 || this.kept || this.peace || near > 7000 * Math.sqrt(scale)) return;
    if ((this.bolt -= dt) > 0) return;
    this.bolt = 2.4 + Math.random() * 3.2 + near / 4000;
    // Fast ships are hard to swat.
    const miss = Math.random() < Math.min(0.75, t.vel.length() / 700) && scale === 1, at = t.pos.clone().addScaledVector(a.randomDirection(), miss ? 90 + Math.random() * 200 : t.radius * 0.4);
    m.strike(at);
    this.audio.boom(30, 0.5);
    if (!miss) zap((14 + Math.random() * 14) * scale * scale, at);
  }

  /** One line for the display while it is in the system. */
  status(): string {
    const h = this.here, w = h && this.where(h.engine);
    if (!h || !w || this.kept || this.peace) return '';
    if (w.phase === 'arriving') return `${h.engine.name} is arriving over ${h.body.planet.def.name}`;
    if (w.phase === 'firing') return `${h.engine.name} is firing`;
    if (w.phase !== 'charging' || w.spoiled) return '';
    return `${h.engine.name} fires on ${h.body.planet.def.name} in ${clockText(w.fires)}`;
  }
}
export const clockText = (s: number) => (s < 90 ? `${Math.max(0, Math.ceil(s))} s` : `${Math.ceil(s / 60)} min`);
