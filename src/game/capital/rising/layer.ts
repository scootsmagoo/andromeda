import * as THREE from 'three';
import type { PlanetBody } from '../../../render/planet';
import { WARD_IDS, wardOf, type WardId } from '../../../universe/capital';
import { CAME, CUE, DRAUGHT, STREETS } from '../../../universe/capital/rising/words';
import { CHAPTERS, LAST, loose, type Next, type Where } from '../../../universe/capital/rising/tale';
import { sceneSpot, type SceneId } from '../../../universe/capital/rising/spots';
import { DOMINION } from '../../../universe/civ';
import { tellNews } from '../../../universe/war';
import type { Act, Ctx, Layer, Sight } from '../../field';
import { rollOf } from '../../steads/roll';
import { roar } from '../../strange/office/sound';
import { away } from '../palace/cast';
import { handsFull } from '../guide/ways';
import { EXTRA, awaited, beginCoup, finaleNow, onFinale } from '../palace/finale';
import { LOOSE, onReign, reignOf } from '../reign';
import { DECK } from '../../../universe/capital/palace/forms';
import { Curtain } from './curtain';
import { Meter } from './meter';
import { ring } from './people';
import { cityOf, has, nextFor, taleOf, turnPage } from './save';
import { V, type Scene, type Spot } from './scene';
import { AT_WORK } from '../crowds/jobs';
import { aloft } from '../aloft';
import { Box, Chalk, Gate, Halt, Hello, Home, Mast, Screen, Sky, Van, tune } from './streets';

/** Seconds on foot in the open before somebody runs into the player. */ const SOON = 200, NEAR = 300, DROP = 420;
const a = V();
/** The story itself: which corners have something going on at them, what comes next and where, what the city says, and who turns up. */
export class Rising implements Layer {
  private up = new Map<string, Scene>(); private wait = 0; private walked = 0; private hello: Hello | null = null; private sky: Sky | null = null; private offs: (() => void)[] = []; private next: Next | null = null; private at: THREE.Vector3 | null = null; private atKey = ''; private talkT = 90; private tries = 0; private begun = 0; private said = 0; private plots: Map<string, { dir: THREE.Vector3; h: number; turn: number }> | null = null; private quiet = 0; private cries: { t: number; f: () => void }[] = []; private stirred = true; private meter: Meter; private freed: { w: WardId; left: number; said: boolean } | null = null; private party = 0; private hour = 0;
  constructor(private body: PlanetBody, private c: Ctx) { this.meter = new Meter(c); this.offs.push(onReign((w, was, now) => { this.stirred = true; if (w && was >= LOOSE && now < LOOSE && reignOf(c).side !== 'regime') this.freed = { w, left: 50, said: false }; }), onFinale((w, q) => this.turn(w, q))); this.fill(); }
  /** What the crowd shouts on the day, and what comes back at him out of his own loudspeakers. */
  private fill() { const c = this.c, t = taleOf(c); EXTRA.coup.length = 0; for (const w of loose(cityOf(c))) EXTRA.coup.push(CAME[w].cry); if (reignOf(c).side !== 'rising') return; EXTRA.climb.length = 0; if (has(t, 'curtain')) EXTRA.climb.push('Somebody has hung something in front of me. I can hear you all. I cannot SEE you. Are you still there? What are you wearing?'); if (t.air.length === 4) EXTRA.climb.push(`They keep shouting it back at me. “${CUE[0]!.put[t.air[0]!]!.split('.')[0]}.” I never wrote that! I never wrote ANY of it!`); if (has(t, 'train')) EXTRA.climb.push('The tram came BACK. It is not meant to come back. It has not got a BACK.'); }
  private plot(id: string) { if (!this.plots) { this.plots = new Map(); for (const s of rollOf(this.body).finish()) { const p = s.plot; if (p) this.plots.set(p.def.id, { dir: V(s.dir.x, s.dir.y, s.dir.z), h: s.h, turn: s.turn }); } } return this.plots.get(id) ?? null; }
  private spot(id: SceneId): Spot | null { const L = this.c.city?.layout; if (!L || L.empty) return null; const q = sceneSpot(L, id); return q && { dir: q.dir, turn: q.turn }; }

  // ---- What is where
  private wanted(): Map<string, () => Scene | null> {
    const c = this.c, R = reignOf(c), t = taleOf(c), o = new Map<string, () => Scene | null>(), b = this.body, put = (id: SceneId, f: (q: Spot) => Scene) => o.set(id, () => { const q = this.spot(id); return q && f(q); });
    if (R.end === 'free') { for (let i = 0; i < 3; i++) put(`gate${i}`, (q) => new Gate(b, c, q, i)); if (t.aft.includes('morning') && t.vow.length < 3) { const i = t.vow.length; put(`soap${i}`, (q) => new Box(b, c, q, i)); } put('home', (q) => new Home(b, c, q)); put('screen', (q) => new Screen(b, c, q)); if (has(t, 'curtain')) this.hang(o); return o; }
    if (R.end) { put('screen', (q) => new Screen(b, c, q)); return o; } if (R.side !== 'rising') return o;
    for (const w of WARD_IDS) if (R.grip(w) >= 25 && (w === this.ward || t.chalk[w])) put(`chalk:${w}`, (q) => new Chalk(b, c, q, w)); if (t.ch >= 2 && !has(t, 'air')) put('air', (q) => new Mast(b, c, q)); if (has(t, 'raid') && !has(t, 'van')) put('van', (q) => new Van(b, c, q)); if (t.ch >= 4) { put('screen', (q) => new Screen(b, c, q)); put('train', (q) => new Halt(b, c, q)); this.hang(o); } if (has(t, 'train')) put('home', (q) => new Home(b, c, q)); return o;
  }
  /** The curtain is not at a crossing: it is in the Court, and measured from the same place as the Court is. */
  private hang(o: Map<string, () => Scene | null>) { o.set('curtain', () => { const p = this.plot('court'); return p && new Curtain(this.body, this.c, { dir: p.dir, h: p.h + DECK.court, turn: away(p).turn }); }); }
  private ward: WardId | null = null;
  private place() {
    const c = this.c, L = c.city?.layout; this.ward = L && !L.empty ? wardOf(L, c.near) : null; const want = this.wanted(), R = c.near.length(), far = (k: string): number => { const q = k === 'curtain' ? this.plot('court') : this.spot(k as SceneId); if (!q) return 1e9; const d = q.dir as readonly number[] | THREE.Vector3; a.set(...(d instanceof THREE.Vector3 ? [d.x, d.y, d.z] : [d[0]!, d[1]!, d[2]!]) as [number, number, number]); return a.angleTo(c.near) * R; };
    for (const [k, s] of this.up) { const d = far(k); if (s.busy) continue; if (d > DROP + (k === 'curtain' ? 500 : 0) || (!want.has(k) && d > 60)) { s.dispose(); this.up.delete(k); } } if (c.room) return; let best: string | null = null, bd = NEAR; for (const k of want.keys()) { if (this.up.has(k)) continue; const d = far(k) - (k === 'curtain' ? 480 : 0); if (d < bd) { bd = d; best = k; } } if (best && this.up.size < 4) { const s = want.get(best)!(); if (s) this.up.set(best, s); }
  }
  private where(w: Where | null): THREE.Vector3 | null {
    if (!w || 'moon' in w) return null; if ('plot' in w) { const p = this.plot(w.plot); if (!p) return null; return p.dir.clone().multiplyScalar(this.body.def.radius + p.h + 9); } const id = ('scene' in w ? w.scene : 'chalk' in w ? `chalk:${w.chalk}` : 'soap' in w ? `soap${w.soap}` : `gate${w.gate}`) as SceneId, up = this.up.get(id); if (up) return up.seat.global(up.mark[0], up.ground(up.mark[0], up.mark[2]) + up.mark[1], up.mark[2], V()); const q = this.spot(id); if (!q) return null; const d = V(...(q.dir as [number, number, number])); return d.multiplyScalar(this.body.def.radius + this.body.heightAt(d) + 6);
  }

  // ---- Every frame
  update(dt: number, c: Ctx) {
    this.c = c; this.meter.update(dt); const R = reignOf(c), t = taleOf(c); for (const s of this.up.values()) s.update(dt, c); if (this.hello) { this.hello.update(dt, c); if (this.hello.over) { this.hello.dispose(); this.hello = null; } } if (this.sky) this.sky.update(dt, c);
    for (const q of this.cries) q.t -= dt; while (this.cries[0] && this.cries[0].t < 0) this.cries.shift()!.f(); if ((this.wait -= dt) < 0) { this.wait = 0.45; if (this.stirred) { this.stirred = false; this.fill(); } if (!c.room) turnPage(c); this.place(); this.next = nextFor(c); this.at = this.where(this.next?.at ?? null); this.atKey = this.next?.key ?? ''; }
    if (R.side === 'rising' && !R.end && t.ch === 6 && !c.room && !finaleNow() && !awaited() && (this.begun -= dt) < 0) { this.begun = 25; beginCoup(c); }
    this.meet(dt); this.street(dt); this.fire(dt); if ((R.side === 'rising' || R.end === 'free') && c.free && !c.room && c.input.struck('KeyY') && !c.riding) { c.input.eat('KeyY'); tune(c); this.cries.push({ t: 1, f: () => { tune(c, 0.35, 5); } }, { t: 1.9, f: () => { if (c.free) ring(c); } }); this.cries.sort((p, q) => p.t - q.t); }
  }
  /** Somebody runs into the player: sooner if they have already done something that the Rising would have heard about. */
  private meet(dt: number) {
    const c = this.c, R = reignOf(c), t = taleOf(c); if (R.side === 'rising' || R.end || t.seen === 1 || this.hello || !c.feet || c.room || c.snug || !this.ward) return; if (!c.free || AT_WORK.on || handsFull(c) || aloft(c)) return; this.walked += dt; const busy = Object.keys(R.s.deeds).some((k) => !k.startsWith('rising.') && R.did(k)), need = t.seen === 2 ? 1500 * (1 + this.tries) : R.side === 'regime' ? 900 : busy ? 45 : SOON; if (this.walked < need || c.law.hot) return; this.walked = 0; this.tries++;
    const d = c.feet.clone().normalize(); this.hello = new Hello(this.body, c, { dir: d, turn: 0, h: c.feet.length() - this.body.def.radius });
  }
  /** What the loudspeakers say about it, and what people say when he is not listening. */
  private street(dt: number) {
    const c = this.c, R = reignOf(c), t = taleOf(c); if (!c.feet || c.room || !this.ward || R.end || t.ch < 1 || R.side !== 'rising' || finaleNow()) return; if ((this.talkT -= dt) > 0 || !c.free) return; this.talkT = 110 + Math.random() * 90; const n = this.said++, L = DRAUGHT[Math.min(t.ch, DRAUGHT.length - 1)]!; if (n % 2 === 0 && L.length) c.shout('Paramount Cassius Strutt', L[(n >> 1) % L.length]!); else if (t.air.length === 4 && n % 4 === 1) { const i = (n >> 2) % 4; c.shout('Somebody in the street', CUE[i]!.echo[t.air[i]!]!); } else { const S = R.grip(this.ward) < 25 ? STREETS.loose : STREETS.his; c.shout('Somebody in the street', S[n % S.length]!); if (n % 3 === 0) tune(c, 0.3, [0, 3, -4][n % 9 % 3]!); }
  }
  /** An evening of it, and as often after that as people can afford the rockets. */
  private fire(dt: number) {
    const c = this.c, R = reignOf(c), out = !!this.ward && !c.room && !!c.feet, on = R.end === 'free' && out, since = c.deals.p.clock - R.s.at, F = this.freed; this.hour += dt;
    /* A ward that has just got rid of him has a party of its own, as soon as whoever did it is outside to see it, and somebody from there says thank you. */ if (F && R.end) this.freed = null; else if (F && out && this.ward === F.w) { F.left -= dt; if (!F.said && F.left < 46 && c.free) { F.said = true; roar(c.audio.desk, 0.5); tune(c); c.shout(CAME[F.w].name, CAME[F.w].says); this.talkT = Math.max(this.talkT, 30); } if (F.left < 0) this.freed = null; }
    const now = (on && (since < 1500 || (Math.floor(this.hour / 240) % 3 === 0))) || (!!this.freed && out && this.ward === this.freed.w && this.freed.left < 47); if (!now) { if (this.sky) { this.sky.dispose(); this.sky = null; } return; } const d = a.copy(c.near).normalize(); if (this.sky && d.angleTo(this.sky.site.dir as unknown as THREE.Vector3) * c.near.length() > 700) { this.sky.dispose(); this.sky = null; } if (!this.sky) this.sky = new Sky(this.body, c, { dir: d.clone(), turn: 0 }); if (on && (this.party -= dt) < 0 && c.free) { this.party = 45 + Math.random() * 40; roar(c.audio.desk, 0.3); c.shout('Somebody at a window', ['There is ROOM! Come UP! There is so much ROOM!', 'Is it still going on? I went to bed and I got UP again!', 'They are dancing on the white line! On the actual LINE!', 'I have opened all my windows! It is FREEZING! It is LOVELY!'][Math.floor(Math.random() * 4)]!); }
  }
  /** The day, as it goes: who comes, and when, and the curtain at the right moment. */
  private turn(w: string, c: Ctx) {
    const t = taleOf(c), R = reignOf(c), cur = this.up.get('curtain') as Curtain | undefined, ours = R.side === 'rising' || t.ch >= 5, L = loose(cityOf(c));
    if (w === 'coup' && ours) { this.fill(); const order = t.first === 'plank' ? ['garrison', 'palace'] : t.first === 'tam' ? ['launch', 'stacks'] : t.first === 'juno' ? ['voice', 'lowlights'] : [], come = [...order.filter((x) => L.includes(x as WardId)), ...L.filter((x) => !order.includes(x))] as WardId[]; come.slice(0, 7).forEach((x, i) => this.cries.push({ t: 7 + i * 6.5, f: () => { if (!finaleNow()) return; c.shout(CAME[x].name, CAME[x].cry); roar(c.audio.desk, 0.5); } })); this.cries.push({ t: 4, f: () => c.shout(...(t.first === 'plank' ? ['Hester Plank', 'I have walked up these steps eleven years. I have never once been asked IN.'] : t.first === 'tam' ? ['Tam Wend', 'End of the line! Everybody OFF! Mind the... mind HIM!'] : ['Juno Tack', 'We are LIVE! Wave! Everybody WAVE! No, do not wave in TIME!']) as [string, string]) }); if (t.first === 'plank' && finaleNow()) { const F = finaleNow()! as unknown as { stand: number }; F.stand = Math.max(3, F.stand - 3); } this.cries.sort((p, q) => p.t - q.t); }
    if ((w === 'through' || w === 'line') && cur) { cur.partTo = w === 'through' ? 1 : 0.18; c.audio.whoosh(1); if (w === 'through') this.cries.push({ t: 2, f: () => c.shout('Odile Fray', 'There. That is how you draw a curtain, Cassius. From the MIDDLE.') }); }
    if (w === 'end' && R.end === 'free') { t.ch = LAST; c.keep(); c.law.clear(); /* Whoever wanted one for it has gone home. */ tellNews('The Paramount is out. The Dominion has sent nine different people to say who is in charge, and they have all brought chairs.', DOMINION); this.party = 12; this.cries.push({ t: 14, f: () => c.say('The morning after', 'They are at Fray’s. All of them, and all talking') }); }
    if (w === 'end' && R.end === 'usurped') this.cries.push({ t: 8, f: () => c.shout('Bram Hoist', 'You can get UP now. ...You can get up. ...Oh.') }); if (w === 'broken') this.begun = 12;
  }

  // ---- For the walker
  private has = <T,>(f: (s: Scene) => T[]): T[] => { const o: T[] = []; for (const s of this.up.values()) if (s.far < 170) o.push(...f(s)); if (this.hello) o.push(...f(this.hello)); return o; };
  acts(feet: THREE.Vector3): Act[] { if (!this.up.size && !this.hello) return []; return this.has((s) => (s as Layer).acts!(feet)); }
  sights(feet: THREE.Vector3): Sight[] { const o = this.has((s) => s.sights(feet)); if (this.at && this.next && !this.c.room && !finaleNow() && this.atKey !== 'coup') { const d = this.at.distanceTo(feet); if (d > 26 && d < 60000) o.push({ key: 'risenext', pos: this.at, label: this.next.title, sub: d > 1500 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`, css: '#ffb27a', job: true, edge: true }); } return o; }
  collide(p: THREE.Vector3, r: number) { for (const s of this.up.values()) if (s.far < 120) s.collide(p, r); }
  floor(p: THREE.Vector3) { let f = -Infinity; for (const s of this.up.values()) if (s.far < 120) f = Math.max(f, s.floor(p)); return f; }
  blocked(p: THREE.Vector3) { for (const s of this.up.values()) if (s.far < 120 && s.blocked(p)) return true; return false; }
  readonly quarry: NonNullable<Layer['quarry']> = { line: (f, d, m) => { let best: ReturnType<NonNullable<Layer['quarry']>['line']> = null; for (const s of this.up.values()) if (s.far < 200) best = s.quarry.line(f, d, best ? best.d : m) ?? best; return best; }, near: (p, r, o) => { for (const s of this.up.values()) if (s.far < 200) s.quarry.near(p, r, o); } };
  prompts(): [string, string][] { const R = reignOf(this.c); return (R.side === 'rising' || R.end === 'free') && !this.c.room && !finaleNow() && this.quiet++ >= 0 ? [['Y', R.end ? 'Whistle' : 'Whistle for the Rising']] : []; }
  get only() { return finaleNow() && !this.c.room ? 'palf' : undefined; }
  goal() { const F = finaleNow(); if (F) { const g = F.goal(); return g ? { title: F.kind === 'coup' ? CHAPTERS[6]!.name : 'The great ruler', step: g } : null; } if (awaited() === 'coup' && taleOf(this.c).ch < 6) return { title: CHAPTERS[6]!.name, step: 'The foot of the Plumb Line. They are all on their way there' }; const n = this.next; if (!n) return null; let s = n.step; for (const q of this.up.values()) if (q.far < 130) { const w = q.step(); if (w && (q.key === n.key || (n.at && 'plot' in n.at && q.key === 'curtain' && n.key === 'curtain') || q.key === 'van' || q.key.startsWith('chalk'))) s = w; } return { title: n.title, step: s }; }
  dispose() { this.meter.dispose(); for (const f of this.offs) f(); for (const s of this.up.values()) s.dispose(); this.up.clear(); this.hello?.dispose(); this.sky?.dispose(); this.hello = this.sky = null; EXTRA.coup.length = EXTRA.climb.length = 0; }
}
