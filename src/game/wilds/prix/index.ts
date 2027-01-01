import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { hash32 } from '../../../core/rng';
import { Cars, type Pose } from '../../../render/wilds/prix-cars';
import { stand } from '../../../render/wilds/prix-track';
import { Floating } from '../../../render/stationkit';
import type { Flight, FlightInput } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { BOX, ORDINAL, RIVAL, RIVALS, type Beat, type Cue, type RivalId } from './cast';
import { RaceHud, clock, nameOf, type Row } from './hud';
import { LOOK, THEMES, Z, themeOf, type SetKind } from './plan';
import { ITEMS, Ghost, Race, Scribe, trimOf, type Ev, type Racer } from './sim';
import { RaceSound } from './sound';
import { Stage } from './stage';
import { flash } from './burn';

/** The Grand Prix. A desk to sign up at, two heats and a final, seven people who remember what was done to them, and two who talk about it. */

type V3 = THREE.Vector3; type Kind = 'heat1' | 'heat2' | 'final' | 'open' | 'solo';
const V = () => new THREE.Vector3(), a = V(), b = V(), d0 = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), ZZ = new THREE.Vector3(0, 0, 1);
/** What each stretch is called when somebody remembers it. */
const PLACES: readonly [SetKind | 'start' | 'bend', string][] = [['start', 'the start'], ['bend', 'the long bend'], ['kiln', 'the kiln'], ['pour', 'the ladle'], ['stacks', 'the chimneys'], ['ribs', 'the ribs'], ['hulk', 'the wreck'], ['heaps', 'the scrap heap'], ['spires', 'the spires'], ['tube', 'the glass pipe'], ['prisms', 'the prisms'], ['gears', 'the gears'], ['bell', 'the bell'], ['pend', 'the pendulums'], ['domes', 'the domes'], ['posts', 'the lamp posts'], ['bore', 'the hole in the moon']];
const LAPS: Record<Kind, number> = { heat1: 4, heat2: 4, final: 2, open: 4, solo: 3 }, THROUGH: Partial<Record<Kind, number>> = { heat1: 4, heat2: 3, final: 1 };
const PURSE: Record<Kind, readonly number[]> = { heat1: [600, 400, 250, 150], heat2: [900, 600, 400], final: [5000, 1200, 700], open: [700, 400, 250], solo: [] };
const NAME: Record<Kind, string> = { heat1: 'First heat', heat2: 'Second heat', final: 'The cup final', open: 'Open race', solo: 'Practice' };
const MEDALS = [['Gold', 0.97], ['Silver', 1.04], ['Bronze', 1.13]] as const, WHITE: Rgb = [0.75, 0.85, 1];
interface Bet { stake: number; pays: number }

class Prix implements Wonder {
  private stage: Stage; private next: Stage | null = null; private cars: Cars; private solid: Floating; private glow: Floating; private hud = new RaceHud(); private sound: RaceSound; private race!: Race; private kind: Kind | null = null; private phase: 'idle' | 'intro' | 'count' | 'race' | 'done' = 'idle'; private t = 0; private time = 0;
  private me: Racer | null = null; private poses: Pose[] = Array.from({ length: 8 }, () => ({ p: V(), q: new THREE.Quaternion(), heat: 0, r: null as unknown as Racer, on: false })); private theme; private bet: Bet | null = null; private slow = 0; private leaving = 0; private greeted = false; private paid = false;
  private cam = { p: V(), q: new THREE.Quaternion(), fov: 62, on: false, up: V(), blend: 0, kick: 0 }; private scribe = new Scribe(); private ghost: Ghost | null = null; private ghostMesh: THREE.Mesh | null = null; private gp = { s: 0, x: 0, y: 0 }; private bestLap: number | null = null; private old = { pos: V(), throttle: 0 };
  private hoops = 0; private hoopT = 0; private lamps = 0; private keyT = 0; private said = new Map<string, number>(); private turn = new Map<string, number>(); private lineEnd = 0; private linePri = 0; private lull = 0; private hot = V(); private photo: { r: Racer; dt: number }[] | null = null; private speech: { t: number; f: () => void }[] = []; private away_ = 0; private quietT = 0; private lap = 0; private rush = 0; private drifted = 0; private stamp = -9; private mercy = 0;
  constructor(private c: WildCtx) {
    this.theme = themeOf(c.spot.name, c.spot.seed); this.stage = new Stage(c.world, c.at, this.theme, this.theme, c.spot.seed, trimOf(c.flight.perf)); this.cars = new Cars(c.world); this.solid = new Floating(c.world, c.at); this.glow = new Floating(c.world, c.at); this.solid.add(this.cars.solid); this.glow.add(this.cars.glow); c.world.scene.add(this.solid); c.world.fx.add(this.glow); this.sound = new RaceSound(c.audio); this.mercy = c.best('mercy') ?? 0;
  }
  get ready() { return this.stage.done && this.cars.done; }
  get calm() { return true; }
  get engaged() { return this.racing || !!this.wait; }
  private get champ() { return this.c.has('over'); }
  private get racing() { return this.phase !== 'idle'; }
  get sub() { return this.phase === 'idle' && this.stage.done ? LOOK[this.theme].name : undefined; }

  // ------------------------------------------------------------ every frame

  update(dt: number, c: WildCtx) {
    this.time += dt; this.stage.grow(6); this.cars.grow(); if (!this.ready) return; if (!this.open) { this.open = true; this.stage.see(true); this.stage.crown(this.champ); this.stage.show!.onBang = (p) => this.sound.bang(clamp(1 - p.distanceTo(d0.copy(c.cam).sub(c.at)) / 6000, 0.08, 1)); this.practice(); }
    if (this.next && !this.next.done) this.next.grow(this.phase === 'idle' ? 3 : 1.2); else if (!this.next && this.phase === 'idle' && c.has('heat2') && !this.champ && c.within) this.next = this.finalStage();
    if (dt <= 0) { this.draw(0, c); return; }
    this.leaving = Math.max(0, this.leaving - dt); for (let i = this.speech.length - 1; i >= 0; i--) if ((this.speech[i]!.t -= dt) <= 0) { const f = this.speech.splice(i, 1)[0]!.f; f(); }
    if (this.racing) this.run(dt, c); else { this.race.step(Math.min(dt, 0.05)); this.race.ev.length = 0; this.loiter(dt, c); }
    this.draw(dt, c); this.sound.update(dt); this.hud.update(dt, this.racing ? this.race : null, this.stage.track, this.kind === 'solo' ? { best: this.bestLap, ghost: this.ghost && this.phase === 'race' ? this.gp : null } : null);
  }
  away(_dt: number, _c: WildCtx) { if (this.racing) this.quit(); this.sound.crowd = 0; }
  /** Nobody is racing: they go round anyway. */
  private practice() { const T = this.stage.track, R = (this.race = new Race(T, 9999)); R.sow(hash32(this.c.spot.seed, 5)); R.items = false; RIVALS.forEach((r, i) => { const q = R.add(r.id, false, r.trim, { ...r.man, skill: r.man.skill * 0.8, temper: r.man.temper * 0.3 }); q.d = (i * T.L) / 9 + 400; q.v = 800; q.lap = 0; }); R.rolling = true; this.me = null; this.cars.cut(); }
  private loiter(dt: number, c: WildCtx) {
    const start = this.stage.spot(0, 0, 60, a).add(c.at).distanceTo(c.here), near = clamp(1.2 - start / 5000, 0, 1); this.sound.crowd = near * 0.5; this.stage.show!.cheer = 0.3; this.stage.show!.rush = clamp((c.flight.vel.length() - 500) / 2500, 0, 0.5);
    if (!c.within) return; if (!this.greeted && c.flying) { this.greeted = true; const b_: Beat = c.hasHere('raced') || this.champ ? 'back' : 'hello'; this.after(1.5, () => this.box(b_, {}, 5)); this.after(6.5, () => this.box(b_, {}, 5)); if (this.champ) this.salute(6); }
    if (this.greeted && (this.away_ -= dt) < -26 && c.flying && start < 9000) { this.away_ = 0; this.box('idle', {}, 0); }
  }
  private salute(n: number) { const T = this.stage.track; for (let i = 0; i < n; i++) { const s = -500 + ((i * 397) % 1000), x = (i % 2 ? 1 : -1) * (180 + ((i * 131) % 240)); this.stage.show!.fire(this.stage.spot(T.wrap(s), x, 420 + ((i * 97) % 260), a), FIRE[i % 5]!, 190 + ((i * 53) % 130), i * 0.33); } }
  private after(t: number, f: () => void) { this.speech.push({ t, f }); }

  // ------------------------------------------------------------ the desk

  act() {
    if (!this.ready) return null;
    if (this.phase === 'race' || this.phase === 'count' || this.phase === 'intro') return { label: this.leaving > 0 ? 'Leave for certain' : 'Leave the race', do: () => { if (this.leaving > 0) { this.quit(); return; } this.leaving = 3; this.hud.note('Press L again to leave the race'); this.c.audio.blip(); } };
    if (this.phase === 'done') return null;
    return this.c.within ? { label: 'Race office', do: () => this.desk() } : null;
  }
  prompts(): [string, string][] {
    if (this.phase === 'intro') return [['Space', 'Skip']];
    if (this.phase === 'count' || this.phase === 'race') return [['W', 'Go'], ['Mouse', 'Steer'], ['A D', 'Drift'], ['Shift', 'Boost'], ...(this.kind === 'solo' ? [] : [['Space', 'Use what you have'] as [string, string]])]; return [];
  }
  goal() {
    if (!this.ready || this.racing) return null; const c = this.c; if (this.champ) return { title: this.c.spot.name, step: 'You hold the cup. Press L to race again or to beat your best lap' };
    return { title: 'The Grand Prix', step: c.has('heat2') ? 'You are in the final. Press L to sign up for it' : c.has('heat1') ? 'Press L for the second heat: finish in the first three' : 'Press L to enter the first heat: finish in the first four' };
  }
  sights() {
    if (!this.ready) return []; if (this.phase === 'idle') return [{ key: 'wild:prix-start', pos: this.mark, label: 'Start line', sub: this.champ ? 'Your cup is on the tower' : undefined, css: '#ff5fa2', edge: true }];
    return [];
  }
  private mark = V();
  private lineNo = 0;
  private desk(line?: string) {
    const c = this.c, cup: Kind = this.champ ? 'open' : c.has('heat2') ? 'final' : c.has('heat1') ? 'heat2' : 'heat1', T = this.stage.track, odds = this.odds(cup), S = c.deals.p.credits, back = () => this.desk(); c.audio.confirm();
    const hello = this.champ ? ['Good morning, champion. I have had to order new stationery.', 'The champion. Do sit. Not on the cup.', 'Dame Cressida sent flowers. They were addressed to the track.'] : cup === 'final' ? ['The final. Sign here. And here. And this one is for your ship, it should have its own.', 'She has won it thirty-one times. We only bought the one engraving plate.'] : ['Race office. If you are here to complain, the queue starts in the next system.', 'Sign here to race. Sign here to say you were told. Do not read the second one.', 'Prudence Quill, race secretary. I do the forms. The forms do the rest.'];
    const n = THROUGH[cup], go = (k: Kind) => { c.talk.close(); this.begin(k); };
    c.talk.open({ name: 'Prudence Quill', title: 'Race secretary', css: '#ff9fc6', radio: true, line: line ?? hello[this.lineNo++ % hello.length]!, options: [
      { label: cup === 'open' ? 'Race' : cup === 'final' ? 'Race in the final' : `Race in the ${cup === 'heat1' ? 'first' : 'second'} heat`, note: `${LAPS[cup]} laps. ${n === 1 ? 'Win, and the cup is yours' : n ? `The first ${n === 4 ? 'four' : 'three'} go through` : 'For money and for spite'}`, pick: () => go(cup) },
      ...(this.champ ? [{ label: 'Race on the final track', note: '2 laps of the long one', pick: () => go('final') }] : []),
      { label: this.bet ? `Your bet: ${this.bet.stake} credits` : 'Bet on yourself', note: this.bet ? `Pays ${this.bet.pays} if you win` : `Pays ${odds} to 1 if you win`, off: this.bet ? 'You have already bet on the next race' : S < 50 ? 'You need at least 50 credits' : undefined, pick: () => c.talk.open({ name: 'Prudence Quill', title: 'Race secretary', css: '#ff9fc6', radio: true, line: 'How sure are you? I have three sizes of envelope.', options: [...[0.1, 0.3, 1].map((k) => Math.min(20000, Math.max(50, Math.round((S * k) / 10) * 10))).filter((s, i, l) => s <= S && l.indexOf(s) === i).map((s) => ({ label: `${s} credits`, note: `Pays ${Math.round(s * odds)} if you win`, pick: () => { c.deals.earn(-s); this.bet = { stake: s, pays: Math.round(s * odds) }; c.audio.coin(); this.desk('Lovely. Miss Ledger is holding it. She has bet against you, but she is holding it.'); } })), { label: 'Back', pick: back }] }) },
      { label: 'Practise alone', note: this.bestLap || c.best(this.id('lap')) ? `Your best lap: ${clock(c.best(this.id('lap'))!)}${this.medal(c.best(this.id('lap'))!)}` : `Gold is ${clock(this.stage.par * MEDALS[0][1])} a lap`, pick: () => go('solo') },
      { label: 'Who is racing?', pick: () => this.who(0) }, { label: 'Leave', pick: () => c.talk.close() },
    ] }); void T;
  }
  private who(i: number) { const r = RIVALS[i % RIVALS.length]!, g = this.grudge(r.id), c = this.c; c.talk.open({ name: r.name, title: `Flies the ${r.ship}`.replace('the The', 'The').replace(/the (Nobody|Joint|Asset|Contemp|Worse|Kettle)/, '$1'), css: r.css, line: `${r.about}${g.n ? ` ${r.short} has not forgotten ${g.at}.` : ''}`, options: [{ label: 'Next', pick: () => this.who(i + 1) }, { label: 'Back', pick: () => this.desk() }] }); }
  private odds(k: Kind) { return k === 'final' ? 6 : k === 'open' ? 2 : k === 'heat2' ? 4 : 3; }
  private id(w: string) { return `${w}-${this.stage.key === 'final' ? 'final' : this.c.spot.seed.toString(36)}`; }
  private medal(t: number) { const m = MEDALS.find((q) => t <= this.stage.par * q[1]); return m ? `, ${m[0].toLowerCase()} medal` : ''; }
  /** How many times, and where the last one was. */
  private grudge(id: RivalId) { const v = this.c.best(`g-${id}`) ?? 0, n = Math.floor(v / 100); return { n, at: PLACES[v % 100]?.[1] ?? 'the start' }; }
  private wrong(id: string, s: number) { const g = this.grudge(id as RivalId), T = this.stage.track; let k = s < 900 || s > T.L - 700 ? 0 : 1; for (const e of T.sets) if (Math.abs(T.ahead(s, e.s)) < 700 + e.len / 2) k = PLACES.findIndex((p) => p[0] === e.k); this.c.setBest(`g-${id}`, Math.min(9, g.n + 1) * 100 + Math.max(0, k)); }

  // ------------------------------------------------------------ a race, from the grid to the flag

  private finalStage() { return new Stage(this.c.world, this.c.at, 'final', this.theme, hash32(this.c.spot.seed, 99), trimOf(this.c.flight.perf)); }
  private swap(to: Stage) { this.stage.dispose(); this.stage = to; to.see(true); to.crown(this.champ); to.show!.onBang = (p) => this.sound.bang(clamp(1 - p.distanceTo(d0.copy(this.c.cam).sub(this.c.at)) / 6000, 0.08, 1)); this.next = null; }
  private begin(k: Kind) {
    const c = this.c, f = c.flight, want = k === 'final' ? 'final' : this.theme; if (f.mode !== 'fly') { c.say('The race cannot start', 'Your ship has to be flying'); return; }
    if (this.stage.key !== want) { const n = this.next?.key === want ? this.next : k === 'final' ? this.finalStage() : new Stage(c.world, c.at, this.theme, this.theme, c.spot.seed, trimOf(f.perf)); if (this.next && this.next !== n) this.next.dispose(); this.next = n; if (!n.done) { this.wait = k; c.say('The track is being opened', 'The race starts in a few seconds'); return; } this.swap(n); }
    const T = this.stage.track, R = (this.race = new Race(T, LAPS[k])); this.kind = k; this.wait = null; R.sow((c.time * 1000) | 0); R.items = k !== 'solo'; const soft = k === 'solo' || k === 'open' ? 0 : Math.min(4, this.mercy); R.level = (k === 'heat1' ? 0.932 : k === 'heat2' ? 0.958 : 0.983) - 0.013 * soft; R.ease = k === 'solo' ? 0 : Math.min(1, (k === 'heat1' ? 1 : k === 'heat2' ? 0.65 : 0.3) + 0.17 * soft);
    const me = (this.me = R.add('me', true, trimOf(f.perf), { skill: 0, temper: 0, wander: 0, flair: 0.6, block: 0, slips: 0, want: 0 })), line: Racer[] = [];
    if (k !== 'solo') { const o = k === 'final' ? ['cressida', 'hush', 'vesper', 'notice', 'gus', 'abernathy', 'nan'] : ['vesper', 'cressida', 'nan', 'hush', 'abernathy', 'notice', 'gus']; for (const id of o as RivalId[]) { const r = RIVAL[id], g = this.grudge(id); line.push(R.add(id, false, r.trim, { ...r.man, temper: Math.min(1, r.man.temper + 0.09 * g.n), want: r.man.want + (k === 'final' && id === 'cressida' ? 0.6 : 0) })); } } line.splice(k === 'final' ? 3 : 5, 0, me); R.grid(line);
    c.doneHere('raced'); this.phase = k === 'solo' ? 'count' : 'intro'; this.t = 0; this.lamps = 0; this.keyT = 0; this.paid = false; this.photo = null; this.slow = 0; this.lap = 0; this.hoops = 0; this.quietT = 0; this.lull = 0; this.stamp = -9; this.speech = []; this.said.clear(); this.lineEnd = 0; this.scribe.reset(); this.bestLap = c.best(this.id('lap')); this.ghost = this.load(); this.cars.cut(); this.cam.on = false; this.cam.kick = 0;
    if (c.talk.isOpen) c.talk.close(); this.old.pos.copy(f.pos); this.old.throttle = f.throttle; f.auto = false; f.tail = null; f.vel.set(0, 0, 0); this.carry(0); this.hud.clear(); this.hud.track(T); this.hud.show(true); this.hud.legend([['W', 'Go'], ['S', 'Brake'], ['A D', 'Drift'], ...(k === 'solo' ? [] : [['Space', 'Use a pick-up'] as [string, string]]), ['L', 'Leave']]); this.hud.told(this.phase === 'intro', true); this.sound.song(k === 'final' ? 1 : 0); this.sound.heat = 0.1; c.audio.whoosh(0.6);
    if (k === 'solo') return; this.after(0.3, () => this.box(k === 'final' ? 'final' : 'grid', {}, 6)); const who = line.filter((r) => !r.me).map((r) => r.id as RivalId), sore = who.filter((id) => this.grudge(id).n).sort((x, y) => this.grudge(y).n - this.grudge(x).n)[0]; this.after(4.2, () => (sore ? this.rival(sore, 'old', 6) : this.rival(k === 'final' ? 'cressida' : who[Math.floor(Math.random() * who.length)]!, 'grid', 6)));
  }
  private wait: Kind | null = null; private pop = 0; private pops = 0; private gilt = false; private open = false;
  private load(): Ghost | null { try { return Ghost.read(localStorage.getItem(`andromeda-prix-${this.id('g')}`)); } catch { return null; } }
  private quit() { const was = this.phase; this.end(); if (was !== 'done') { this.box('quit', {}, 6); if (this.bet) { this.bet = null; this.c.say('Your bet is lost', 'You left the race'); } } }
  /** Back to flying about. */
  private end() {
    const f = this.c.flight, me = this.me; this.phase = 'idle'; this.speech = []; this.hud.clear(); this.hud.show(false); this.sound.song(-1); this.sound.slide = this.sound.scrape = this.sound.wind = this.sound.slow = 0; this.kind = null; this.cam.on = false; this.stage.set.lights = -1; this.stage.set.go = 0; if (this.ghostMesh) this.ghostMesh.visible = false;
    if (me) { f.throttle = Math.min(1, 0.5); f.vel.clampLength(0, 420); f.boost = 0; } this.me = null; this.gilt = false; this.practice();
  }
  private run(dt: number, c: WildCtx) {
    const R = this.race, me = this.me!, f = c.flight, T = this.stage.track, S = this.stage; if (f.mode !== 'fly') { this.quit(); return; } if (f.pos.distanceTo(this.old.pos) > 6000 && this.phase !== 'intro') { this.quit(); return; }
    const i = c.input, seat = c.flying; if (seat && i.pressed('KeyJ')) { this.quit(); return; } this.t += dt;
    if (this.phase === 'intro') { this.sound.crowd = 0.75; S.show!.cheer = 0.7; if (this.t > 7.6 || (this.t > 0.4 && seat && i.pressed('Space', 'Mouse0', 'Enter'))) { i.eat('Space', 'Mouse0', 'Enter'); this.phase = 'count'; this.t = 0; this.cam.on = false; this.hud.told(false); } R.step(Math.min(dt, 0.04)); this.carry(dt); return; }
    // Hands.
    const D = me.in; if (!me.done && seat) { const st = i.stick, dead = (v: number, k: number) => Math.sign(v) * clamp((Math.abs(v) - k) / (1 - k), 0, 1), x = dead(st.x, 0.035); D.steer = Math.sign(x) * Math.abs(x) ** 1.15 * 1.05; D.lift = dead(this.inp.y ? -this.inp.y : 0, 0.22); D.gas = i.held('KeyW'); D.brake = i.held('KeyS'); D.drift = (i.held('KeyD') ? 1 : 0) - (i.held('KeyA') ? 1 : 0); D.burn = i.held('ShiftLeft', 'ShiftRight'); me.man.skill = 0; if (this.phase === 'race' && me.item && i.pressed('Space')) { const it = me.item; R.use(me); if (me.item === it) this.hud.note('Nobody is ahead of you'); } i.eat('Space', 'KeyR', 'KeyF', 'KeyX', 'KeyH', 'KeyI'); }
    else if (!me.done) { if (me.man.skill === 0) { me.man.skill = 0.93; if (this.phase === 'race') this.box('aft', {}, 6); } }
    if (this.phase === 'count') {
      this.sound.crowd = 0.6; const n = Math.min(5, Math.floor(this.t / 0.75)); if (D.gas) this.keyT += dt; else this.keyT = 0; if (n > this.lamps && n < 5) { this.lamps = n; this.sound.lamp(n); if (n >= 2) this.hud.number(`${5 - n}`, n === 2 ? 'Hold W on 1 for a flying start' : ''); }
      S.set.lights = this.lamps; if (this.t >= 3.75) { S.set.go = 1; this.phase = 'race'; this.t = 0; R.rolling = true; this.sound.green(); this.hud.number('GO'); this.sound.heat = 0.5; if (this.keyT > 0.02 && this.keyT < 0.95) { me.push = 0.45; me.turbo = 1; me.v = 320; this.hud.note('Flying start', '#ffb03a'); this.sound.pad(); } else if (this.keyT >= 0.95) { me.v = 0; me.soupy = 0.5; this.hud.note('Too early: the engine has flooded'); } c.shake(0.7); if (this.kind !== 'solo') this.box('go', {}, 6); for (const r of R.all) if (!r.me && Math.random() < 0.65) { r.push = 0.42; r.turbo = 1; r.v = 280; } }
    }
    if (flash.t > 0 && this.phase === 'race' && !me.done) { me.push = 0.95; me.turbo = Math.max(me.turbo, 0.2); if (this.time - this.stamp > 12) { this.stamp = this.time; this.box('nitro', {}, 5); } }
    // Time runs slow when there is a finish worth seeing.
    let k = 1; if (this.phase === 'race' && this.kind !== 'solo' && !me.done && me.lap === R.laps - 1) { const left = R.laps * T.L - me.d; let g = 1e9; for (const r of R.all) if (r !== me) g = Math.min(g, Math.abs(r.d - me.d)); if (left < 420 && g < 150) { k = 0.3; if (!this.slow) { this.slow = 1; this.box('photo', {}, 7); } } } this.sound.slow = k < 1 ? 1 : 0;
    let left = Math.min(dt, 0.1) * k; while (left > 1e-5) { const h = Math.min(left, 1 / 50); R.step(h); left -= h; } this.carry(dt); for (const e of R.ev) this.hear(e, me); R.ev.length = 0;
    if (this.phase === 'race' && !me.done) { this.lapping(me, T.L); this.tell(dt, me, R); }
    if (this.kind === 'solo' && this.ghost && this.phase === 'race') this.ghost.at(R.t - me.mark, this.gp);
    // How it sounds.
    const s = T.wrap(me.d), start = Math.min(s, T.L - s), mid = Math.abs(T.ahead(s, S.set.middle)), stand_ = Math.max(1 - start / 1700, 1 - mid / 1100, 0); this.sound.crowd += ((this.phase === 'race' ? 0.12 + 0.75 * stand_ : this.sound.crowd) - this.sound.crowd) * damp(3, dt); this.sound.slide += ((me.drift ? 0.5 + 0.17 * me.charge : 0) - this.sound.slide) * damp(12, dt); this.sound.scrape = me.scrape * 0.7; this.sound.wind = clamp((me.v - 500) / 1900, 0, 1); S.show!.cheer = me.done ? 1 : 0.35 + 0.5 * stand_; S.show!.rush = clamp((me.v - 650) / 1500, 0, 1);
    if (this.phase === 'race') this.sound.heat = clamp(0.45 + 0.2 * (me.lap / R.laps) + (me.place <= 3 ? 0.15 : 0) + (me.lap === R.laps - 1 ? 0.25 : 0), 0, 1); if (S.set.go && this.t > 5) S.set.go = 0; if (S.set.go) S.set.lights = -1; if (this.phase === 'race' && (this.quietT += dt) > (c.has('heat1') ? 5 : 22) && this.quietT < 90) { this.quietT = 99; this.hud.legend(null); }
    const lv = me.drift ? (me.charge > 1.9 ? 3 : me.charge > 1.15 ? 2 : me.charge > 0.55 ? 1 : 0) : 0; if (lv > this.drifted) this.sound.step(lv); this.drifted = lv;
    if (this.phase === 'done') this.after_(dt, me, R);
  }
  /** Laps, and one’s own ghost. */
  private lapping(me: Racer, L: number) {
    this.scribe.note(this.race.t - me.mark, me.d - me.lap * L < 0 ? 0 : me.d - me.lap * L, me.x, me.y); if (me.laps.length <= this.lap) return; const t = me.laps[this.lap++]!, was = this.bestLap;
    if (this.lap > 0 && (!was || t < was)) { this.bestLap = t; this.c.setBest(this.id('lap'), t); const g = this.scribe.done(t); this.ghost = g; try { localStorage.setItem(`andromeda-prix-${this.id('g')}`, g.pack()); } catch { /* No room: they will have to remember it themselves. */ } this.hud.note(`Best lap: ${clock(t)}${this.medal(t)}`, '#ffd76a'); this.sound.tada(false); if (was) this.box('record', {}, 4); } else this.hud.note(`Lap: ${clock(t)}`); this.scribe.reset();
  }

  // ------------------------------------------------------------ what happened, and what is said about it

  private hear(e: Ev, me: Racer) {
    if (me.done && e.k !== 'finish') return;
    const w = e.who, mine = w === me, S = this.sound, c = this.c, to = e.to, near = clamp(1.1 - Math.abs(w.d - me.d) / 1400, 0, 1), A = { a: nameOf(w), b: to ? nameOf(to) : '', n: ORDINAL[me.place - 1] ?? '' }, other = to && !to.me ? (to.id as RivalId) : null, them = !mine ? (w.id as RivalId) : null; if (this.kind === 'solo' && !mine) return;
    switch (e.k) {
      case 'pass': if (mine) { S.step(1); if (e.n === 1) this.box('passLed', A, 5); else if (other && this.race.t > 5) this.box('pass', { ...A, n: ORDINAL[(e.n ?? 1) - 1]! }, 2); if (other && Math.random() < 0.4) this.rival(other, 'passed', 2); } else if (to === me && this.race.t > 5) { if (Math.random() < 0.55) this.rival(them!, 'passes', 2); else this.box('lost', { a: 'You', b: A.a, n: ORDINAL[me.place - 1] ?? '' }, 2); } else if (Math.random() < 0.05 && this.race.t > 12) this.box('theirpass', A, 0); break;
      case 'ram': if (mine || to === me) { S.clang(0.6 + 0.4 * (e.n ?? 0)); c.shake(0.5 + 0.4 * (e.n ?? 0)); this.cam.kick = 0.5; if (mine && other) { if ((e.n ?? 0) > 0.55) { this.wrong(other, this.stage.track.wrap(me.d)); this.hud.note(`${A.b} will remember that`, RIVAL[other].css); if (Math.random() < 0.7) this.rival(other, 'rammed', 4); else this.box('ramBy', A, 3); } } else if (them && (e.n ?? 0) > 0.4) { if (Math.random() < 0.6) this.rival(them, 'rams', 4); else this.box('ramOn', A, 3); } } else if (near > 0.2) { S.clang(0.4 * near); if (Math.random() < 0.3) this.box('ramThem', A, 1); } break;
      case 'wall': if (mine) { S.clang(clamp((e.n ?? 0) / 500, 0.2, 0.9)); c.shake(clamp((e.n ?? 0) / 500, 0.2, 0.9)); if ((e.n ?? 0) > 260) this.box('wall', A, 1); } else if ((e.n ?? 0) > 330 && Math.random() < 0.12) this.box('fumble', A, 0); break;
      case 'pad': if (mine) { S.pad(); this.cam.kick = 1; c.shake(0.35); } break;
      case 'hoop': if (mine) { this.hoops = this.time - this.hoopT < 5 ? this.hoops + 1 : 1; this.hoopT = this.time; S.hoop(this.hoops - 1); this.stage.road.ping(this.stage.track.wrap(me.d)); if (this.hoops === 5) this.box('hoops', A, 2); } else this.stage.road.ping(this.stage.track.wrap(w.d)); break;
      case 'crate': if (mine) { S.crate(); const it = ITEMS[e.item!]; this.hud.note(`${it.name}: ${it.does[0]!.toLowerCase()}${it.does.slice(1)}`, it.css); } break;
      case 'use': if (mine || near > 0.25) S.item(e.item!, mine ? 1 : near * 0.6); if (mine && (e.item === 'wind' || e.item === 'anvil')) this.box(e.item, A, 2); if (e.item === 'invoice' && to === me) this.hud.note('An invoice is on its way to you', '#ff9c8a'); break;
      case 'hit': if (mine) { S.item(e.item!, 0.8); c.shake(0.7); this.hud.note(e.item === 'soup' ? 'You are in the soup' : `Billed by ${A.b}`, ITEMS[e.item!].css); if (other) { if (Math.random() < 0.5) this.rival(other, 'hits', 3); } } else if (to === me && them) { this.wrong(them, this.stage.track.wrap(w.d)); this.hud.note(`${A.a}: ${e.item === 'soup' ? 'in your soup' : 'billed'}`, '#9dff8a'); if (Math.random() < 0.6) this.rival(them, 'hit', 4); else this.box(e.item === 'soup' ? 'soup' : 'invoice', A, 3); } else if (Math.random() < 0.15) this.box(e.item === 'soup' ? 'soup' : 'invoice', A, 0); break;
      case 'block': if (mine) { S.boing(); this.box('umbrella', A, 3); } break;
      case 'swap': if (mine || to === me) { S.item('error'); this.cam.on = false; this.cars.cut(); this.old.pos.set(NaN, 0, 0); if (mine && other) { if (Math.random() < 0.5) this.rival(other, 'swap', 4); else this.box('swap', A, 4); } else this.hud.note(`${A.a} has swapped places with you`, '#9dff8a'); } break;
      case 'drift': if (mine) { S.drift(e.n ?? 1); this.cam.kick = 0.4 + 0.25 * (e.n ?? 1); this.hud.note(['', 'Good drift', 'Great drift', 'Perfect drift'][e.n ?? 1]!, ['', '#5aa8ff', '#ffb03a', '#ff5fd0'][e.n ?? 1]); if (e.n === 3) this.box('drift', A, 2); } break;
      case 'near': if (mine) { S.step(3); this.hud.note('Close', '#7fe9ff'); this.box('near', A, 1); } break;
      case 'hazard': if (mine) { S.clang(1); c.shake(1); this.box('hazard', A, 3); } break;
      case 'jump': if (mine) { c.audio.whoosh(0.8); this.box('jump', A, 1); } break; case 'land': if (mine) { c.audio.land(0.5); c.shake(0.3); } break;
      case 'slip': if (mine) c.audio.whoosh(0.3); break;
      case 'lap': if (mine) { if (e.n === this.race.laps - 1 && this.kind !== 'solo') { this.hud.number('Last lap'); this.box('lastlap', A, 5); S.bell(0.6); this.after(4, () => { const r = this.race.order.find((q) => !q.me && !q.done); if (r) this.rival(r.id as RivalId, 'last', 1); }); } this.fireLine(3); } break;
      case 'finish': if (mine) this.flag(me); break;
    }
  }
  private fireLine(n: number) { for (let i = 0; i < n; i++) this.stage.show!.fire(this.stage.spot(260 + i * 140, (i % 2 ? 1 : -1) * 260, 330 + i * 40, a), i % 2 ? [1, 0.6, 0.2] : [0.4, 0.7, 1], 170, i * 0.16); }
  /** Things to say while nothing is going on. */
  private tell(dt: number, me: Racer, R: Race) {
    if (this.kind === 'solo') return; this.lull += dt; if (this.lull < 7) return; this.lull = 0; const T = this.stage.track, up = R.next(me), dn = R.order[me.place], gu = up ? (up.d - me.d) / 1100 : 99, gd = dn ? (me.d - dn.d) / 1100 : 99, z = T.kind(me.d + 1500), A = { a: 'You', b: up && gu < gd ? nameOf(up) : dn ? nameOf(dn) : '' }; if (z & Z.trick && Math.random() < 0.6) this.box('loop', A, 1); else if (z & Z.tunnel && Math.random() < 0.5) this.box('tunnel', A, 1); else if (Math.min(gu, gd) < 0.45) this.box('close', A, 1); else if (me.place === 1 && gd > 3) this.box('clear', A, 1); else if (me.place === 1) this.box('lead', A, 1); else if (me.place === 8) this.box('tail', A, 1); else if (up && !up.me && this.grudge(up.id as RivalId).n > 1 && gu < 1.5) this.box('grudge', { a: nameOf(up), b: '' }, 1);
  }
  private pick(k: string, n: number) { const i = this.turn.get(k) ?? Math.floor(Math.random() * n); this.turn.set(k, i + 1); return i % n; }
  /** One at a time: whoever has more to say goes first. */
  private free(key: string, pri: number, wait: number) { const t = this.time; if (t < this.lineEnd - (pri > this.linePri + 1 ? 99 : 0.6)) return false; if (pri < 5 && t - (this.said.get(key) ?? -99) < wait) return false; if (pri < 2 && t < this.lineEnd + 1.5) return false; this.said.set(key, t); this.linePri = pri; return true; }
  private box(k: Beat, w: { a?: string; b?: string; n?: string }, pri: number) {
    if (!this.free(k, pri, 15)) return; const l = BOX[k], [who, raw] = l[this.pick(k, l.length)]!, text = raw.replace(/\{a\}/g, w.a === 'You' ? 'our new driver' : w.a ?? '').replace(/\{b\}/g, w.b === 'You' ? 'our new driver' : w.b ?? '').replace(/\{n\}/g, w.n ?? '').replace(/^our/, 'Our').replace(/([.!?] )our new/g, '$1Our new'), P = who === 'P', s = 1.5 + text.length * 0.05; this.lineEnd = this.time + s;
    this.hud.speak(who, P ? 'Hector Plume, commentary' : 'Miss Ledger, figures', P ? '#ffb0c8' : '#a8d4f5', text, s); this.sound.babble(P ? { hz: 215, type: 'sawtooth', pace: 0.07, sway: 0.45 } : { hz: 235, type: 'triangle', pace: 0.115, sway: 0.1 }, text, P ? 1 : 1.3);
  }
  private rival(id: RivalId, k: Cue, pri: number) { const r = RIVAL[id]; if (!r || !this.free(`${id}${k}`, pri, 20)) return; const l = r.says[k], text = l[this.pick(`${id}${k}`, l.length)]!.replace('{at}', this.grudge(id).at), s = 1.6 + text.length * 0.05; this.lineEnd = this.time + s; this.hud.speak(id, r.name, r.css, text, s); this.sound.babble(r.voice, text, 1.1); }

  // ------------------------------------------------------------ over the line

  private flag(me: Racer) {
    const R = this.race, k = this.kind!, L = R.laps * this.stage.track.L; this.phase = 'done'; this.t = 0; this.cam.on = true; this.sound.shutter(); if (k === 'solo') { this.lapping(me, this.stage.track.L); return; }
    const photo = R.all.map((r) => ({ r, dt: r.done ? r.done - me.done : (L - r.d) / Math.max(400, r.v) })).filter((q) => Math.abs(q.dt) < 0.24); this.photo = photo.length > 1 ? photo : null; this.stage.show!.cheer = 1; const won = me.place === 1; this.sound.tada(won); this.hud.hush(); this.hud.number(ORDINAL[me.place - 1]!, me.place === 1 ? 'You have won' : ''); this.fireLine(won ? 6 : 3); if (won) this.salute(18);
    if (k === 'final' && won) { this.box('champion', {}, 9); } else this.box(won ? 'win' : me.place <= 3 ? 'podium' : 'lose', {}, 8);
  }
  private after_(dt: number, me: Racer, R: Race) {
    // The sky goes with them, for as long as they are worth it.
    if (me.place <= 3 && this.kind !== 'solo' && this.t < 24 && (this.pop -= dt) < 0) { this.pop = me.place === 1 ? 0.24 : 0.6; const n = this.pops++, home = this.gilt && this.t > GILT; this.stage.show!.fire(home ? this.stage.spot(60 + Math.sin(n * 2.4) * 620, -260 + Math.cos(n * 1.7) * 560, 520 + (n * 137) % 420, a) : this.stage.spot(me.d + 700 + (n * 173) % 700, Math.sin(n * 2.4) * 330, 130 + (n * 97) % 260, a), FIRE[n % 5]!, 150 + (n * 53) % 130); }
    if (this.gilt && this.t > GILT && this.hud.shown) { this.hud.clear(); this.hud.told(true); }
    if (this.paid) return; const k = this.kind!, c = this.c; if (this.t < (k === 'solo' ? 3 : 5.2)) return; this.paid = true;
    if (k === 'solo') { const best = Math.min(...me.laps); this.hud.result('Practice', `Best lap ${clock(best)}${this.medal(best)}`, [...me.laps.map((t, i) => ({ place: `${i + 1}`, name: `Lap ${i + 1}`, time: clock(t), pay: '', me: t === best })), ...MEDALS.map(([n, m]) => ({ place: '', name: n, time: clock(this.stage.par * m), pay: '', me: false }))], null); this.ask('Three laps. I have put them in the drawer.'); return; }
    // Whoever is still out there is timed by the box, and nobody argues.
    const L = R.laps * this.stage.track.L, all = R.all.map((r) => ({ r, t: r.done || R.t + (L - r.d) / Math.max(700, r.v) })).sort((x, y) => x.t - y.t), at = me.place, P = PURSE[k], n = THROUGH[k], through = n ? at <= n : at <= 3, first = k === 'final' && at === 1 && !this.champ, rows: Row[] = all.map((q, i) => ({ place: `${i + 1}`, name: q.r.me ? 'You' : RIVAL[q.r.id as RivalId].name, note: q.r.me ? '' : RIVAL[q.r.id as RivalId].ship, time: i ? `+${(q.t - all[0]!.t).toFixed(2)}` : clock(q.t), pay: P[i] ? `${P[i]}` : '', me: q.r.me }));
    const prize = P[at - 1] ?? 0; if (prize) c.pay(prize, `${NAME[k]}: ${ORDINAL[at - 1]!.toLowerCase()} place`); const bet = this.bet; this.bet = null; if (bet && at === 1) c.pay(bet.pays, 'Your bet on yourself'); if (k !== 'open') { this.mercy = through ? Math.max(0, this.mercy - 1) : this.mercy + 1; c.setBest('mercy', this.mercy); } if (through && (k === 'heat1' || k === 'heat2')) c.done(k); const b0 = c.best('place'); if (at < (b0 ?? 9)) c.setBest('place', at);
    this.hud.result(NAME[k], k === 'final' && at === 1 ? 'The cup is yours' : n ? (through ? `You are through to the ${k === 'heat1' ? 'second heat' : 'final'}` : `Not through: ${n === 1 ? 'only the winner takes the cup' : `the first ${n === 4 ? 'four' : 'three'} go on`}. You can race again at once`) : `You came ${ORDINAL[at - 1]!.toLowerCase()}`, rows, this.photo);
    if (this.photo) this.sound.shutter(); if (!through) this.sound.sad(); const win = all[0]!.r; if (!win.me) this.after(1.2, () => this.rival(win.id as RivalId, 'wins', 7));
    if (first) { this.gilt = true; c.finish(); this.stage.crown(true); ['cressida', 'nan', 'hush'].forEach((id, i) => this.after(2 + i * 6.2, () => this.rival(id as RivalId, 'done', 9))); this.after(19, () => this.ask()); return; }
    this.after(k === 'final' || this.photo ? 4 : 3, () => this.ask(bet ? (at === 1 ? 'Here are your winnings. Miss Ledger counted them twice, slowly.' : 'Miss Ledger thanks you for your contribution.') : undefined));
  }
  private ask(line?: string) {
    if (this.phase !== 'done') return; const c = this.c, k = this.kind!, cup: Kind = this.champ ? (k === 'final' ? 'final' : 'open') : c.has('heat2') ? 'final' : c.has('heat1') ? 'heat2' : 'heat1', again = k === 'solo' ? 'solo' : cup, next = k !== 'solo' && cup !== k && !this.champ;
    c.talk.open({ name: 'Prudence Quill', title: 'Race secretary', css: '#ff9fc6', radio: true, line: line ?? (next ? 'Do not go anywhere. Your name is on the next form.' : 'Same again? I have left the form open.'), options: [{ label: next ? (cup === 'final' ? 'On to the final' : 'On to the second heat') : 'Race again', pick: () => { c.talk.close(); this.end(); this.begin(again); } }, { label: 'Back to the race office', pick: () => { this.end(); this.desk(); } }, { label: 'Fly off', pick: () => { c.talk.close(); this.end(); } }] });
  }

  // ------------------------------------------------------------ the ship, and who is looking at it

  private inp: FlightInput = { x: 0, y: 0, roll: 0, lift: 0, throttleUp: false, throttleDown: false, boost: false };
  steer(_dt: number, inp: FlightInput, _f: Flight) { this.inp = inp; return this.racing && !!this.me; }
  private pose(r: Racer, p: V3, q: THREE.Quaternion) { stand(this.stage.track, r.d, r.x, r.y, m0); p.setFromMatrixPosition(m0); q.setFromRotationMatrix(m0); q.multiply(q0.setFromAxisAngle(Y, -r.yaw)).multiply(q0.setFromAxisAngle(ZZ, -r.roll)).multiply(q0.setFromAxisAngle(X, clamp(r.vy / 500, -0.3, 0.3))); if (r.stun > 0) q.multiply(q0.setFromAxisAngle(ZZ, Math.sin(this.time * 14) * 0.5 * r.stun)); }
  /** Puts the player’s ship where the race says it is. */
  private carry(dt: number) {
    const f = this.c.flight, r = this.me!; this.pose(r, a, f.quat); a.add(this.c.at); if (dt > 0 && Number.isFinite(this.old.pos.x)) f.vel.copy(a).sub(f.pos).divideScalar(dt).clampLength(0, 3000); else f.vel.set(0, 0, 0); f.pos.copy(a); this.old.pos.copy(a);
    f.throttle = this.phase === 'race' || this.phase === 'done' ? (r.in.gas ? 1 : 0.35) : 0.15; const hot = r.burning || r.push > 0.1 || r.wind > 0 ? 1 : 0; f.boost += (hot - f.boost) * damp(5, dt); f.shake *= Math.exp(-dt * 4);
  }
  camera(pos: V3, quat: THREE.Quaternion, dt: number): number | null { const f = this.view(pos, quat, dt); if (f !== null) this.names(pos, quat, f); return f; }
  /** Who that is in front. */
  private names(pos: V3, quat: THREE.Quaternion, _fov: number) {
    const me = this.me, on = this.phase === 'race' && !!me && !me.done && this.kind !== 'solo', cam = this.c.world.camera, ty = Math.tan((cam.fov * Math.PI) / 360), tx = ty * cam.aspect; q1.copy(quat).invert();
    for (let i = 0; i < 8; i++) { const p = this.poses[i]!; let k = 0, x = 0, y = 0; if (on && p.on && p.r && !p.r.me) { const g = p.r.d - me!.d; if (g > 25 && g < 1100) { a.copy(p.p).addScaledVector(this.cam.up, 15).add(this.c.at).sub(pos).applyQuaternion(q1); if (a.z < -5) { x = a.x / -a.z / tx; y = a.y / -a.z / ty; if (Math.abs(x) < 0.95 && Math.abs(y) < 0.9) k = smoothstep(1100, 800, g) * smoothstep(25, 60, g); } } } this.hud.tag(i, k, x, y, k ? p.r : null); }
  }
  private view(pos: V3, quat: THREE.Quaternion, dt: number): number | null {
    if (!this.racing || !this.me) return null; const C = this.cam, me = this.me, T = this.stage.track, at = this.c.at, f = this.c.flight, inside = pos.distanceTo(f.pos) < f.perf.radius * 1.1 + 4, big = f.perf.radius, S = this.stage;
    if (this.phase === 'intro') {
      const t = this.t, u = t / 7.6; let s, x, y; if (u < 0.45) { const k = smoothstep(0, 0.45, u); s = lerp(620, 190, k); x = lerp(170, -40, k); y = lerp(330, 92, k); S.spot(lerp(200, -60, k), lerp(-160, 0, k), lerp(230, 30, k), b); } else { const k = (u - 0.45) / 0.55; s = lerp(-30, -me.d < 0 ? -60 : me.d - 60, k * k * (3 - 2 * k)); s = lerp(40, me.d - 70, k * k * (3 - 2 * k)); x = lerp(105, me.x + 12, k); y = lerp(16, 30, k); S.spot(s - lerp(120, -260, smoothstep(0.35, 1, k)), lerp(0, me.x, k), 14, b); }
      S.spot(s, x, y, a); T.at(T.wrap(s), O); C.up.set(O.ux, O.uy, O.uz); look(a, b, C.up, C.q); pos.copy(a).add(at); quat.copy(C.q); return u < 0.45 ? 58 : 66;
    }
    C.kick = Math.max(0, C.kick - dt * 1.6); this.rush += (clamp((me.v - 500) / 1700, 0, 1.1) - this.rush) * damp(3, dt); const fov = 66 + 20 * this.rush + 8 * C.kick;
    if (this.phase === 'done' && !this.c.has('noshow')) {
      // The cup, on its tower, where it has never been before.
      if (this.gilt && this.t > GILT) { const k = this.t * 0.16 + 2.4, x = -(T.w[0]! + 74); S.spot(60 + Math.cos(k) * 330, x + Math.sin(k) * 330, 560 + 40 * Math.sin(this.t * 0.2), a); S.spot(60, x, 632, b); T.at(60, O); C.up.set(O.ux, O.uy, O.uz); look(a, b, C.up, C.q); pos.copy(a).add(at); quat.copy(C.q); return 58; }
      // From the side of the track, and then round the winner.
      const t = this.t, k = t * 0.32 + 0.6, R = big * 2.6 + 34 + t * 1.2; S.spot(me.d + Math.cos(k) * R * 1.2 + 14, me.x + Math.sin(k) * R, me.y + big * 0.8 + 11, a); S.spot(me.d + 10, me.x, me.y + 3, b); T.at(T.wrap(me.d), O); C.up.set(O.ux, O.uy, O.uz); if (Math.abs(me.x + Math.sin(k) * R) > T.num(T.w, me.d) + 30) S.spot(me.d + Math.cos(k) * R * 1.2, Math.sign(Math.sin(k)) * T.num(T.w, me.d), me.y + 14, a); look(a, b, C.up, q1); if (t < 0.05) C.q.copy(q1); else C.q.slerp(q1, damp(5, dt)); pos.copy(a).add(at); quat.copy(C.q); return 62;
    }
    if (inside) { return fov + 4; }
    // Behind and above, held by the road and not by the ship, so that the ship may swing about in front of it.
    /* Nearer as it widens: the ship stays the size it was, and the road does the rushing. */ const back = (30 + big * 2.1) * (1 - 0.3 * Math.min(1, this.rush)) + 5 * C.kick, up = (9 + big * 0.62) * (1 - 0.16 * Math.min(1, this.rush)); S.spot(me.d - back, me.x * 0.93 - me.vx * 0.02, me.y * 0.8 + up + 3, a); S.spot(me.d + 210, me.x * 0.72 + me.vx * 0.1 + me.yaw * 18, me.y * 0.55 + 6, b); T.at(T.wrap(me.d + 30), O);
    if (!C.on) { C.up.set(O.ux, O.uy, O.uz); C.blend = this.phase === 'count' && this.t < 0.5 ? 0 : 1; } else C.up.lerp(d0.set(O.ux, O.uy, O.uz), damp(9, dt)).normalize(); look(a, b, C.up, q1); q1.multiply(q0.setFromAxisAngle(ZZ, -me.vx * 0.00022)); if (!C.on) C.q.copy(q1); else C.q.slerp(q1, damp(13, dt)); C.on = true; pos.copy(a).add(at); quat.copy(C.q); return fov;
  }
  private draw(dt: number, c: WildCtx) {
    const R = this.race, L = LOOK[THEMES[this.me ? this.stage.track.look[this.stage.track.i(this.stage.track.wrap(this.me.d))]! : 0]!]; let n = 0; this.hot.copy(c.here).sub(c.at); for (const r of R.all) { if (n > 7) break; const p = this.poses[n++]!; p.r = r; p.on = true; this.pose(r, p.p, p.q); p.heat = clamp((r.v - 300) / 1400, 0, 1) + (r.burning || r.push > 0.1 ? 0.8 : 0); if (r.me) p.p.copy(c.flight.pos).sub(c.at); } for (; n < 8; n++) { this.poses[n]!.on = false; this.poses[n]!.heat = 0; }
    this.cars.update(dt, this.time, this.poses, { r: c.flight.perf.radius, css: WHITE }); this.road(dt); this.stage.set.update(this.time, R.t, R.hazards && (this.racing || true)); this.stage.update(this.time); d0.copy(c.cam).sub(c.at); this.stage.show!.update(dt, this.time, d0, R.order[0] ? this.poses.find((p) => p.on && p.r === R.order[0])?.p ?? null : null, L.b); this.stage.spot(60, 0, 150, this.mark).add(c.at);
    const show = this.kind === 'solo' && !!this.ghost && this.phase === 'race' && R.t - this.me!.mark < this.ghost.time; if (show && !this.ghostMesh) this.ghostMesh = wisp(c.world, this.glow); if (this.ghostMesh) { this.ghostMesh.visible = show; if (show) { stand(this.stage.track, this.gp.s, this.gp.x, this.gp.y, this.ghostMesh.matrix, clamp(c.flight.perf.radius / 10, 0.8, 3)); this.ghostMesh.matrixWorldNeedsUpdate = true; } }
    if (this.wait && this.next?.done && this.phase === 'idle') { const k = this.wait; this.wait = null; this.begin(k); }
  }
  private ships: { p: V3; heat: number }[] = this.poses; private road(dt: number) { this.stage.road.update(dt, this.time, this.race, this.ships, 1); }

  // ------------------------------------------------------------ flying about without a race

  gap(p: V3) {
    if (this.racing || !this.stage.done) return Infinity; const S = this.stage.set, M = this.stage.track.moon, x = p.x - this.c.at.x, y = p.y - this.c.at.y, z = p.z - this.c.at.z; let g = Infinity; for (const l of S.lumps) g = Math.min(g, Math.hypot(l.x - x, l.y - y, l.z - z) - l.r);
    if (M) { const dx = x - M.c[0], dy = y - M.c[1], dz = z - M.c[2], l = Math.hypot(dx, dy, dz) || 1, h = l - S.ground(dx / l, dy / l, dz / l); if (h < g) g = Math.min(g, Math.max(h, 186 - this.stage.track.bore(x, y, z))); } return g;
  }
  limit() { return this.racing ? Infinity : 900; }
  dispose() { this.phase = 'idle'; this.hud.dispose(); this.sound.dispose(); this.cars.dispose(); this.stage.dispose(); this.next?.dispose(); this.solid.removeFromParent(); this.glow.removeFromParent(); if (this.ghostMesh) { this.ghostMesh.geometry.dispose(); (this.ghostMesh.material as THREE.Material).dispose(); } if (this.c.talk.isOpen) this.c.talk.close(); }
}
const GILT = 8, FIRE: readonly Rgb[] = [[1, 0.35, 0.2], [0.3, 0.7, 1], [1, 0.75, 0.2], [0.7, 0.3, 1], [0.35, 1, 0.5]];
const O = { px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: -1, ux: 0, uy: 1, uz: 0, rx: 1, ry: 0, rz: 0 };
const mx = V(), my = V(), mz = V(), mm = new THREE.Matrix4();
function look(from: V3, to: V3, up: V3, out: THREE.Quaternion) { mz.copy(from).sub(to); if (mz.lengthSq() < 1e-6) return out; mz.normalize(); mx.copy(up).cross(mz); if (mx.lengthSq() < 1e-6) return out; mx.normalize(); my.copy(mz).cross(mx); return out.setFromRotationMatrix(mm.makeBasis(mx, my, mz)); }
/** Yourself, as you were on your best day. */
function wisp(world: WildCtx['world'], to: THREE.Object3D) { const g = new THREE.ConeGeometry(6, 26, 7).rotateX(-Math.PI / 2).scale(1.5, 0.55, 1), m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...world.pipe.depthUniforms }, vertexShader: 'varying vec3 vN, vV; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = v.xyz; gl_Position = projectionMatrix * v; }', fragmentShader: 'varying vec3 vN, vV; void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(0.35, 0.75, 1.0) * (0.12 + 1.4 * f * f), 0.0); }' }), q = new THREE.Mesh(g, m); q.matrixAutoUpdate = false; q.frustumCulled = false; to.add(q); return q; }
const make: WonderMaker = (c) => new Prix(c);
export default make;
