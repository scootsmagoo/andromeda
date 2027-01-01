import type { Talk } from '../ui/talk';
import { hash32 } from '../core/rng';
import { A, AFTER, ASK, BEEN, BETTER, CALL, DEDICATE, DOING, FELL, FOUND, HELLO, HERE, HULL, MUSING, OVER, POST, RIDDLE, THERE, TRAFFIC, WAR, WEATHER, WHO, WICK, type Line, type Reply, type Scene } from '../universe/nowhere';
import type { StrangeId } from '../universe/strange';
import type { SystemDef } from '../universe/types';
import type { WildId } from '../universe/wilds';
import type { Audio } from './audio';
import type { Purse } from './dealings';
import { GiftSound } from './strange/gifts-sound';
import type { Odd } from './strange/word';
import { record, type WildPlace } from './wilds/word';

/** What Wick remembers of the player. */
export interface NowhereSave { /** Said hello. */ met: boolean; /** Items so far, how far through WHO, and whether the player has said it out loud. */ n: number; who: number; known: boolean; /** What was said lately, by hash, latest last. */ heard: number[]; /** What the player has done that has been talked about. */ told: string[]; best: Record<string, number>; hull: string }
export const freshNowhere = (): NowhereSave => ({ met: false, n: 0, who: 0, known: false, heard: [], told: [], best: {}, hull: '' });
/** The same from a save in any state. */
export function mendNowhere(raw: unknown): NowhereSave {
  const f = freshNowhere(), r = (typeof raw === 'object' && raw ? raw : {}) as Partial<NowhereSave>, n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.floor(x)) : 0);
  return { met: r.met === true, n: n(r.n), who: n(r.who), known: r.known === true, heard: Array.isArray(r.heard) ? r.heard.filter((x) => typeof x === 'number') : f.heard, told: Array.isArray(r.told) ? r.told.filter((x) => typeof x === 'string') : f.told, best: typeof r.best === 'object' && r.best && !Array.isArray(r.best) ? Object.fromEntries(Object.entries(r.best).filter(([, v]) => typeof v === 'number')) : f.best, hull: typeof r.hull === 'string' ? r.hull : '' };
}
export interface NowhereHooks {
  /** Switched on in the settings. */ on(): boolean; save(): NowhereSave; stored(): void;
  /** Flying about with nothing going on: no fight, no talk, no race, and nobody else speaking. */ free(): boolean;
  sys(): SystemDef; wilds(): readonly WildPlace[]; lost(): readonly Odd[]; /** The Paramount is off his stage. */ fell(): boolean; purse(): Purse; hurt(): boolean;
  say(name: string, line: string): void; /** Shows where to go for something that has just been spoken of. */ show(p: WildPlace): void;
  readonly talk: Talk; readonly audio: Audio; pay(n: number, why: string): void;
}
/** What comes round, in order. Something the player has just done goes in front of all of it. */
const ROUND = ['weather', 'wild', 'who', 'traffic', 'musing', 'wild', 'dedicate', 'who', 'doing', 'post', 'musing', 'war', 'who', 'traffic', 'dedicate'] as const;
type Topic = (typeof ROUND)[number];
/** Seconds: to the first word, between two, after the player has done something, and to answer in. */
const FIRST = 55, GAP = [150, 240] as const, SOON = 14, ANSWER = 45, LATELY = 130;
const any = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]!, mark = (t: string) => { let h = 7; for (let i = 0; i < t.length; i++) h = hash32(h, t.charCodeAt(i)); return h >>> 0; };
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'], number = (n: number) => COUNT[n] ?? String(n);

/** The Small Hours, with Wick: a pirate station that talks to the player now and then while they fly about. */
export class Nowhere {
  private wait = FIRST; private calm = 0; private tick = 0; private sound: GiftSound; private asking = 0; private last: WildId | null = null; /** At which star the last word was said. */ private at = 0;
  constructor(private h: NowhereHooks) { this.sound = new GiftSound(h.audio); }
  /** Waiting to be answered: H does it. */
  get open() { return this.asking > 0; }

  update(dt: number) {
    if (this.asking > 0) this.asking = this.h.talk.isOpen ? 0 : Math.max(0, this.asking - dt);
    if ((this.tick += dt) < 0.5) return; const s = this.tick; this.tick = 0;
    if (!this.h.free()) { this.calm = 0; return; }
    this.calm += s; this.wait -= s; const S = this.h.save(), on = this.h.on(), here = this.h.sys().star.seed;
    if (!S.met) { if (this.wait <= 0 && this.calm > 5) this.hello(S, on); return; }
    // Time to look round first.
    if (here !== this.at) { this.at = here; this.wait = Math.max(this.wait, 25); }
    if (!on || this.calm < SOON) return;
    const now = this.done(S); if (now) return this.air(now, S);
    if (this.wait > 0) return;
    for (let i = 0; i < ROUND.length; i++) { const t = ROUND[S.n++ % ROUND.length]!, line = this.item(t, S); if (line) return this.air(line, S); }
    this.wait = GAP[0];
  }
  /** The first of it, which is also how a new player hears that there is something wild near by. Told in writing if the radio is off. */
  private hello(S: NowhereSave, on: boolean) {
    const here = this.h.wilds().filter((p) => !p.ly && !p.been), p = (['whales', 'prix', 'belt', 'storm', 'comet'] as WildId[]).map((id) => here.find((q) => q.def.id === id)).find(Boolean) ?? here[0];
    // Whatever was done before there was a radio is not news.
    S.met = true; for (const w of this.h.wilds()) { if (w.over) S.told.push(`over:${w.def.id}`); if (w.been) S.told.push(`been:${w.def.id}`); for (const [k, v] of w.best) S.best[`${w.def.id}:${k}`] = v; } for (const o of this.h.lost()) if (o.over) S.told.push(`lost:${o.def.id}`); if (this.h.fell()) S.told.push('fell'); S.hull = this.h.purse().ship; S.told = [...new Set(S.told)];
    if (on) this.air(p ? HELLO[0]!.replace('{a}', A[p.def.id]).replace('{wild}', p.name) : HELLO[1]!, S); else this.h.stored();
    if (p) this.h.show(p);
  }
  private air(line: string, S: NowhereSave) {
    this.wait = GAP[0] + Math.random() * (GAP[1] - GAP[0]); S.heard = S.heard.slice(-LATELY); this.at = this.h.sys().star.seed; this.calm = 0;
    this.tune(1.2 + line.length * 0.045); this.h.say(WICK, line); this.h.stored();
  }

  // ---- What to say

  /** Something the player has done that has not been spoken of yet. */
  private done(S: NowhereSave): string | null {
    const h = this.h, told = (k: string) => S.told.includes(k), tell = (...k: string[]) => { for (const q of k) if (!told(q)) S.told.push(q); }, seen = new Set<WildId>(), all = h.wilds().filter((p) => !seen.has(p.def.id) && !!seen.add(p.def.id));
    for (const p of all) if (p.over && !told(`over:${p.def.id}`)) { tell(`over:${p.def.id}`, `been:${p.def.id}`); for (const [k, v] of p.best) S.best[`${p.def.id}:${k}`] = v; return this.name(this.fresh(OVER[p.def.id], S)!, p); }
    for (const o of h.lost()) if (o.over && !told(`lost:${o.def.id}`)) { tell(`lost:${o.def.id}`); return FOUND[o.def.id as Exclude<StrangeId, 'parade'>]; }
    if (h.fell() && !told('fell')) { tell('fell'); return FELL; }
    for (const p of all) for (const [k, v] of p.best) { const id = `${p.def.id}:${k}`, was = S.best[id]; if (was === v) continue; S.best[id] = v; if (was === undefined) continue; const r = record(k, v), t = this.fresh(BETTER, S)!; return t.replaceAll('{what}', p.def.name.replace(/^The /, 'the ')).replaceAll('{score}', r.value).replaceAll('{best}', t.startsWith('A new best') ? r.name.replace(/^Best /, '').replace(/^./, (c) => c.toUpperCase()) : `the ${r.name.toLowerCase()}`); }
    for (const p of all) if (p.been && !told(`been:${p.def.id}`)) { tell(`been:${p.def.id}`); return this.name(BEEN[p.def.id], p); }
    const hull = h.purse().ship; if (S.hull !== hull) { const first = !S.hull; S.hull = hull; if (!first) { const t = this.fresh(HULL, S, true); if (t) return t; } }
    return null;
  }
  private name(t: string, p: WildPlace) { return t.replaceAll('{wild}', p.name.replace(/^The /, t.startsWith('{wild}') ? 'The ' : 'the ')); }
  private item(t: Topic, S: NowhereSave): string | null {
    const s = this.scene(), from = (l: readonly Line[]) => { const fit = l.filter((q) => !q.if || q.if(s)).map((q) => q.text), v = this.words(), ok = fit.filter((q) => [...q.matchAll(/{(\w+)}/g)].every((m) => v[m[1]!])), x = this.fresh(ok, S); return x && x.replace(/{(\w+)}/g, (_, k: string) => v[k]!); };
    switch (t) {
      case 'wild': case 'post': return this.call(S, t === 'post');
      case 'who': if (S.known) return this.fresh(AFTER, S); if (S.who < WHO.length) return WHO[S.who++]!; this.asking = ANSWER; return this.fresh(ASK, S)!;
      case 'weather': return from(WEATHER); case 'traffic': return from(TRAFFIC); case 'dedicate': return from(DEDICATE); case 'doing': return from(DOING);
      case 'musing': return from(MUSING);
      case 'war': { const n = this.h.purse().war?.news[0], k = `war:${n?.at}${n?.text}`; if (!n || this.h.purse().clock - n.at > 3600 || S.told.includes(k)) return null; S.told = [...S.told.filter((q) => !q.startsWith('war:')), k]; return this.fresh(WAR, S)!.replace('{news}', n.text.replace(/\.$/, '')); }
    }
  }
  /** One that is worth going to: here if there is any here, else among the nearest. */
  private call(S: NowhereSave, post: boolean): string | null {
    const seen = new Set<WildId>(), all = this.h.wilds().filter((p) => !p.over && !seen.has(p.def.id) && !!seen.add(p.def.id)), fresh = all.filter((p) => !p.been), l = (fresh.length ? fresh : all).slice(0, 6).filter((p, _, a) => a.length < 2 || p.def.id !== this.last); if (!l.length) return null;
    const p = !l[0]!.ly && Math.random() < 0.5 ? any(l.filter((q) => !q.ly)) : any(l), t = this.fresh(post ? POST : CALL[p.def.id], S)!, where = this.fresh(p.ly ? THERE : HERE, S)!.replaceAll('{star}', p.star.name).replace('{far}', p.ly < 10 ? p.ly.toFixed(1) : String(Math.round(p.ly)));
    this.last = p.def.id; this.h.show(p); return this.name(t.replace('{rumour}', p.def.rumour), p).replace('{where}', where);
  }
  /** One of these that has not been said lately, or else the one said longest ago; with `once`, none rather than that. */
  private fresh(l: readonly string[], S: NowhereSave, once = false): string | null {
    if (!l.length) return null; const k = l.map(mark), none = l.filter((_, i) => !S.heard.includes(k[i]!)); if (!none.length && (once || l.length > 12)) return null;
    const t = none.length ? any(none) : l[k.map((x, i) => [S.heard.lastIndexOf(x), i] as const).sort((a, b) => a[0] - b[0])[0]![1]]!, m = mark(t); S.heard = [...S.heard.filter((x) => x !== m), m]; return t;
  }
  private scene(): Scene {
    const h = this.h, sys = h.sys(), P = h.purse(), w = h.wilds(), kinds = new Map(w.map((p) => [p.def.id, p])), of = (f: (p: WildPlace) => boolean) => [...kinds.values()].filter(f).length;
    return { star: sys.star.kind, worlds: sys.planets.length, stations: sys.civ.stations.length, settled: !!sys.civ.faction, contested: !!sys.civ.rival, capital: sys.civ.capital, types: new Set(sys.planets.map((p) => p.type)), wild: new Set(w.filter((p) => !p.ly).map((p) => p.def.id)), been: of((p) => p.been), over: of((p) => p.over), gear: of((p) => p.gear), lost: h.lost().filter((o) => o.over).length,
      kills: P.score.kills, jobs: P.jobs.length, crew: P.hands.length, colonies: P.colonies.length, rich: P.credits > 100_000, poor: P.credits < 250, hurt: h.hurt(), first: P.ship === 'wayfarer', known: h.save().known };
  }
  /** What goes in the braces here. Left out when there is no such thing. */
  private words(): Record<string, string | undefined> {
    const sys = this.h.sys(), s = this.scene(), P = sys.planets, of = (t: string) => { const l = P.filter((p) => p.type === t); return l.length ? any(l).name : undefined; }, w = (id: WildId) => this.h.wilds().find((p) => !p.ly && p.def.id === id)?.name.replace(/^The /, 'the '), ring = P.filter((p) => p.ring), st = sys.civ.stations;
    return { system: sys.star.name, station: st.length ? any(st).name : undefined, world: P.length ? any(P).name : undefined, n: number(P.length), giant: of('gas') ?? of('icegiant'), ringed: ring.length ? any(ring).name : undefined, ocean: of('ocean'), molten: of('molten'), ice: of('ice'), toxic: of('toxic'), desert: of('desert'), storm: w('storm'), belt: w('belt'), kills: String(s.kills), crew: number(s.crew).toLowerCase(), over: number(s.over), lost: number(s.lost) };
  }

  // ---- What Wick is

  /** The player has picked up the handset. */
  answer() {
    this.asking = 0; const q = RIDDLE.one; this.tune(3); this.put(q.line, q.say, (r) => this.put(r.back, RIDDLE.two.say, (z) => this.view(z.back, [{ label: RIDDLE.home.say, pick: () => this.home() }])));
  }
  private put(line: string, say: readonly Reply[], on: (r: Reply) => void) { this.view(line, say.map((r) => ({ label: r.say, pick: () => (r.right ? on(r) : this.view(r.back, [{ label: 'Good night, Wick', pick: () => this.h.talk.close() }])) }))); }
  private view(line: string, options: { label: string; pick(): void }[]) { this.h.talk.open({ name: 'Wick', title: 'Radio Nowhere', css: '#ffd98a', radio: true, line, options }); }
  private home() {
    const S = this.h.save(), first = !S.known; S.known = true; this.h.stored(); if (first) this.h.pay(4170, RIDDLE.owed); this.lamp();
    this.view(RIDDLE.last, [{ label: 'Good night, Wick', pick: () => this.h.talk.close() }]);
  }

  // ---- What it sounds like

  /** The dial going past other stations, one long and two short, and then a hiss under whoever is speaking. */
  private tune(secs: number) {
    const s = this.sound; s.air(420, 3400, 0.5, 0.05, { q: 3, soft: 0.1, wet: 0.05 }); s.tone(2700, 640, 0.42, 0.012, { wobble: 70, hz: 13, wet: 0.05 });
    this.lamp(0.45); s.air(1500, 1750, secs, 0.011, { q: 0.7, soft: 0.5, wet: 0 });
    for (let t = 1.6; t < secs; t += 0.25 + Math.random() * 1.1) s.air(2200 + Math.random() * 1800, 1500, 0.018 + Math.random() * 0.03, 0.02 + Math.random() * 0.025, { at: t, q: 0.9, soft: 0.002, wet: 0 });
    s.tone(1500, 190, 0.2, 0.01, { at: secs, wet: 0.05 }); s.air(2600, 500, 0.16, 0.03, { at: secs, q: 2, wet: 0 });
  }
  private lamp(at = 0) { for (const [f, t, d] of [[587.3, 0, 0.8], [880, 0.62, 0.26], [740, 0.86, 0.5]] as const) { this.sound.tone(f, f, d, 0.05, { at: at + t, type: 'triangle', soft: 0.01, wet: 0.35 }); this.sound.tone(f * 2, f * 2, d * 0.7, 0.012, { at: at + t, soft: 0.01, wet: 0.5 }); } }
}
