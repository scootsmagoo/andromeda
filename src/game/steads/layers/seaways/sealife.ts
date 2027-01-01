import type * as THREE from 'three';
import { damp } from '../../../../core/math';
import { spend } from '../../../../core/spare';
import type { PlanetBody } from '../../../../render/planet';
import { SeaProps } from '../../../../render/steads/seaways-props';
import { chartSeas, type Seaways, type ShipKind } from '../../../../universe/seaways';
import { OWN } from '../../../../universe/seaways-ships';
import type { Stead } from '../../../../universe/steads';
import type { Act, Ctx, Layer, Sight } from '../../../field';
import { asSite } from '../../kit';
import { sky } from '../../../shelter';
import { Angling } from './angling';
import { OwnBoat } from './boat';
import { Fleet, V, type Vessel } from './fleet';
import { Sport } from './sport';
import { Voyage } from './voyage';

type V3 = THREE.Vector3;
const a = V();
/** What is kept: the boat and where it lies, a ticket, the best fish of every sort by world, race times, and what has been brought up or seen. */
export interface SeaBag { boat: ShipKind | null; name: string; seed: number; hire: [ShipKind, number] | null; at: [string, number, number, number] | null; ticket: [string, number] | null; best: Record<string, Record<number, number>>; times: Record<string, number>; done: string[]; told: string[] }
const fresh = (): SeaBag => ({ boat: null, name: '', seed: 0, hire: null, at: null, ticket: null, best: {}, times: {}, done: [], told: [] });
const TIPS: Record<string, [string, string]> = { tiller: ['W sets the sail, A and D steer', 'It goes best with the wind across it. Hold Shift for the engine and never mind the wind.'], rod: ['Hold the button, let go to throw', 'When the float goes under, press it again.'], fight: ['Hold to reel, let go when the line goes red', 'A and D lean the rod. Lean away from where it runs.'], net: ['The net is out', 'Drag it through a shoal: look for birds. Haul in with C before it is too full.'] };
/** Everything afloat on one world. */
export class SeaLife implements Layer {
  readonly fleet: Fleet; readonly props: SeaProps; readonly boat: OwnBoat; readonly angling: Angling; readonly sport: Sport; readonly voyage: Voyage; seas: Seaways | null = null; private chart: Generator<void, Seaways> | null = null; c: Ctx; private plans: { t: number; go: () => void }[] = [];
  /** How hard it is blowing up, 0 to 1. */ squall = 0; private storm = 0; /** What somebody is in the middle of, for one frame. */ hint: { title: string; step: string } | null = null; private shown: { title: string; step: string } | null = null;
  constructor(readonly body: PlanetBody, c: Ctx) { this.c = c; this.fleet = new Fleet(body, c, body.view.wave); this.props = new SeaProps(body.lit, c.world.tex.detail); this.boat = new OwnBoat(this); this.angling = new Angling(this); this.sport = new Sport(this); this.voyage = new Voyage(this); }
  get R() { return this.body.def.radius; }
  private kept: SeaBag | null = null;
  get bag(): SeaBag { const g = this.c.bag<SeaBag>('seaways', fresh); if (g !== this.kept) { this.kept = g; const f = fresh() as unknown as Record<string, unknown>, o = g as unknown as Record<string, unknown>; for (const [k, v] of Object.entries(f)) if (v !== null && (typeof o[k] !== typeof v || o[k] === null || Array.isArray(v) !== Array.isArray(o[k]))) o[k] = v; const ok = (k: unknown) => OWN.some((x) => x.kind === k); if (!ok(g.boat)) g.boat = null; if (!Array.isArray(g.hire) || !ok(g.hire[0])) g.hire = null; if (!Array.isArray(g.at) || g.at.length !== 4 || !g.at.slice(1).every(Number.isFinite)) g.at = null; if (!Array.isArray(g.ticket)) g.ticket = null; } return g; }
  mark(key: string) { const g = this.bag; g.done.push(key); if (g.done.length > 60) g.done.shift(); this.c.keep(); }
  /** Says how something works, once ever. */ told(k: string) { const g = this.bag, t = TIPS[k]; if (!t || g.told.includes(k)) return; g.told.push(k); this.c.keep(); this.c.say(t[0], t[1]); }
  later(secs: number, go: () => void) { this.plans.push({ t: secs, go }); }
  came(s: Stead) { this.c.done(asSite(s), 'seen'); }
  /** Metres to the nearest harbour there is. */ shore(p: V3) { let m = 1e9; a.copy(p).normalize(); for (const q of this.seas?.ports ?? []) m = Math.min(m, q.quay.up.distanceTo(a) * this.R); return m; }
  blowUp(secs: number) { this.storm = secs; this.c.audio.whoosh(1); if (!this.voyage.busy) this.c.say('Squall coming', 'Take in some sail with S, or lean out with Space.', true); } calm() { this.storm = Math.min(this.storm, 2); }
  /** Onto her deck. */
  step(v: Vessel) { const w = this.c.walker; if (!w) return; v.deck(v.f.gate[0] * 0.8, v.f.gate[1], w.pos).addScaledVector(v.up, 0.08); w.vel.set(0, 0, 0); w.swimming = false; this.fleet.on = v; this.c.audio.rap('wood', 0.7, 2); }
  update(dt: number, c: Ctx) {
    this.c = c; if (!this.seas) { const all = c.steads(); if (all.length) { const d = this.body, h = (v: V3) => d.terrain!.height(v.x, v.y, v.z); this.chart ??= chartSeas(d.def.seed, d.def.radius, h, all.filter((s) => s.kind === 'harbour').sort((x, y) => x.nth - y.nth)); spend(1.2, () => { const r = this.chart!.next(); if (r.done) this.seas = r.value; return !!r.done; }); } }
    this.storm = Math.max(0, this.storm - dt); this.squall += ((this.storm > 0 ? 1 : 0) - this.squall) * damp(0.5, dt); for (const p of [...this.plans]) if ((p.t -= dt) < 0) { this.plans.splice(this.plans.indexOf(p), 1); p.go(); }
    const wet = this.body.heightAt(a.copy(c.near).normalize()) < -3; this.fleet.sea = wet; this.fleet.extraBlow = this.squall * 6 + sky.blow; this.fleet.update(dt, this.seas); this.hint = null; this.props.u.uNight.value = this.fleet.glare; this.props.u.uTime.value = c.time % 4000;
    const v = this.boat.v; if (v && this.fleet.on === v && !this.boat.on) this.fleet.hold(v, () => this.boat.update(dt)); else this.boat.update(dt); this.voyage.update(dt); this.sport.update(dt); this.shown = this.hint; if (this.squall > 0.3 && Math.random() < dt * 0.5) c.audio.whoosh(this.squall);
  }
  acts(f: V3): Act[] { const near = f.length() - this.R; if (near > 60) return []; return [...this.boat.acts(f), ...this.voyage.acts(f), ...(this.sport.raid?.acts() ?? [])]; }
  sights(f: V3): Sight[] { return [...this.boat.sights(f), ...this.voyage.sights(f), ...this.sport.sights(f)]; }
  goal() { return this.shown ?? this.sport.goal() ?? this.voyage.goal(); }
  collide(p: V3, r: number) { this.fleet.collide(p, r); } private skip() { return this.boat.self ? this.boat.v : null; }
  floor(p: V3) { return this.fleet.floor(p, this.skip()); } ceiling(p: V3) { return this.fleet.ceiling(p, this.skip()); } blocked(p: V3) { return this.fleet.blocked(p, this.skip()); }
  get quarry() { return this.sport.quarry; }
  dispose() { this.boat.dispose(); this.angling.dispose(); this.voyage.dispose(); this.sport.dispose(); this.fleet.dispose(); this.props.dispose(); seas.delete(this.body); }
}
/** The one there is of each world that is up, for api.ts. */
export const seas = new WeakMap<PlanetBody, SeaLife>();
