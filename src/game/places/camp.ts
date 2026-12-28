import * as THREE from 'three';
import { clamp, smoothstep, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { Puff } from '../../render/crashfx';
import { PIRATES, buildHull, colours } from '../../render/hulls';
import type { PlanetBody } from '../../render/planet';
import { K, Kit, type Glints } from '../../render/stationkit';
import { FACTIONS, holdAt } from '../../universe/civ';
import { HANDS, bunks } from '../../universe/hands';
import { properName } from '../../universe/names';
import { planCamp, type Camp } from '../../universe/openplan';
import { ITEM } from '../../universe/items';
import type { Site } from '../../universe/sites';
import type { Act, Ctx, Sight } from '../field';
import type { Guard, GuardSpawn } from '../firefight';
import { Skirmish } from '../skirmish';
import { marksNear, passage } from './favours';
import { OpenPlace, V, type Soul } from './open';

/** What they say to each other when they think nobody is there. */
const CHAT: readonly (readonly [string, string])[] = [
  ['Did you lock the ship?', 'You had the keys. I thought you had the keys.'], ['My feet hurt.', 'They are the wrong feet for this work.'], ['What was that?', 'Wind.'], ['When do we get paid?', 'After the next one. It is always after the next one.'],
  ['Somebody ate my biscuits.', 'Somebody had a lovely time, then.'], ['Do you ever think about going straight?', 'I did it for a week. The hours were terrible.'], ['The captain is in a mood.', 'The captain is a mood.'], ['I heard there is an android about.', 'I heard it is very polite.'],
  ['You have to stir it.', 'I am letting it settle.'], ['Is that thing even loaded?', 'I keep meaning to look.'], ['Cold tonight.', 'It was cold today as well.'], ['We could just go home, you know.', 'Do not start.'], ['What did you do before?', 'Schoolteacher. This is quieter.'],
];
const FIELD = ['prospecting for the assay office', 'counting something that lives under rocks', 'laying cable that somebody else keeps digging up', 'mapping a river that has moved', 'waiting for a part. It is always one part'] as const;

/** People living in tents a long way from anybody who would object. */
export class CampPlace extends OpenPlace {
  readonly plan: Camp;
  readonly friendly: boolean;
  /** Whose people they are, or `PIRATES`. */
  readonly side: number;
  readonly fight: Skirmish | null;
  private spawns: number[] = [];
  private captive: Soul | null = null;
  private chief = '';
  private chatIn = 6;
  private taken = 0;
  private heardIt = false;
  private drop: Dropship | null = null;
  private flood: CampPlace['lamps'][number] | null = null;
  private call = -1;
  private rng: Rng;

  constructor(site: Site, body: PlanetBody, c: Ctx) {
    const hold = holdAt(c.world.sys.star.pos), r = new Rng(hash32(site.seed, 0xf1a6)), ours = !!hold.faction && r.chance(0.12 + 0.3 * hold.strength), side = ours ? hold.faction!.id : PIRATES;
    super(site, body, c, colours(side), ours ? { cloth: [hold.faction!.hull.map((v) => v * 0.5 + 0.06) as Rgb, hold.faction!.trim.map((v) => v * 0.6 + 0.04) as Rgb, [0.33, 0.31, 0.27]], light: [1, 0.8, 0.55] } : { light: r.pick([[1, 0.62, 0.3], [1, 0.5, 0.25], [0.85, 0.9, 1]] as Rgb[]) });
    this.friendly = ours; this.side = side; this.rng = r;
    const P = (this.plan = planCamp({ seed: site.seed, tier: site.tier, air: !!body.def.atmosphere, friendly: ours, radius: site.radius }, this.ground));
    this.S.boxes = P.solids.boxes; this.S.slabs = P.solids.slabs; this.S.lids = P.solids.lids; this.S.reach = P.solids.reach;
    this.chief = properName(new Rng(site.seed ^ 0xc41f));
    // Ground first, then canvas, then whatever flew them here.
    this.clear([{ x: 0, z: 0, r: 9 }, ...P.props.filter((p) => p.k !== 'fire' && p.k !== 'bedroll').map((p) => ({ x: p.x, z: p.z, r: p.k === 'skiff' ? 10 : p.k === 'marquee' ? 5.4 : 2.6 }))]);
    const k = new Kit();
    this.drawAll(k, P.props, true);
    if (P.ship) this.later(() => {
      const h = buildHull('shuttle', side, site.seed % 3), q = P.ship!, from = k.nv;
      k.merge(h.geo, new THREE.Matrix4().compose(V(q.x, this.ground(q.x, q.z) + h.feet, q.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), q.r), V(1, 1, 1)));
      cool(k, from);
      this.lamps.push({ x: q.x, y: this.ground(q.x, q.z) + 5, z: q.z, c: this.look.light, p: 1.5, r: 12 });
    });
    this.finish(k);
    if (P.fire.k === 'fire') this.fires.push({ x: 0, y: this.ground(0, 0) + 0.12, z: 0, size: 1, smoke: 0.6, spit: 0.09 });
    if (P.cage && !this.has('freed')) this.lockUp();
    this.fight = this.muster();
  }

  // ---- Who is here

  private muster(): Skirmish | null {
    const P = this.plan, guards: GuardSpawn[] = [], site = this.site;
    if (!this.has('clear')) P.stands.forEach((s, i) => { if (this.has(`g${i}`)) return; this.spawns.push(i); guards.push({ pos: V(s.x, s.y !== undefined ? this.ground(s.x, s.z) + s.y : this.ground(s.x, s.z), s.z), face: V(Math.sin(s.a), 0, Math.cos(s.a)), room: 0, rank: s.rank, beat: s.y === undefined && Math.hypot(s.x, s.z) > 9 && s.rank !== 'captain' ? 15 : undefined }); });
    if (!guards.length) return null;
    return new Skirmish(this.c, {
      seat: this.seat, guards, faction: this.side, seed: hash32(site.seed, 0x5c12), difficulty: 0.62 + site.tier * 0.24, truce: this.friendly && !this.has('sour'), reserve: P.drop ? 5 : 0,
      cover: P.cover.map((q) => ({ pos: V(q.x, this.ground(q.x, q.z), q.z), low: q.low, away: V(-q.ax, 0, -q.az) })), nodes: P.nodes.map((n) => ({ pos: V(n.x, this.ground(n.x, n.z), n.z), to: n.to })),
      onAlarm: () => this.raised(), onDown: (g) => this.fell(g), onClear: () => this.cleared(),
      search: { label: (g) => (g.rank === 'captain' ? 'Go through the captain’s pockets' : 'Go through their pockets'), done: (g) => this.has(`s${this.spawns[g.id] ?? 100 + g.id}`), do: (g) => this.pockets(g) },
    });
  }
  private raised() {
    if (this.friendly && !this.has('sour')) { this.done('sour'); this.c.deals.regard(this.side, -10); this.c.say(`${this.their()} will hear about this`, 'They had not done anything', true); }
    this.c.audio.alarm();
    if (this.plan.mast && !this.has('radio')) { this.c.audio.horn(this.site.seed % 7, clamp(1 - this.far / 120, 0.2, 1), true); if (this.plan.drop && !this.has('dropped')) this.call = 24; }
  }
  private fell(g: Guard) {
    const i = this.spawns[g.id];
    if (i !== undefined) this.done(`g${i}`);
    if (this.friendly) this.c.deals.regard(this.side, -4);
  }
  private pockets(g: Guard) {
    const i = this.spawns[g.id] ?? 100 + g.id;
    this.done(`s${i}`);
    this.c.loot(this.site, 'body', 50 + i, g.rank === 'captain' ? `Captain ${this.chief}` : 'Pockets');
    if (g.rank === 'captain') { this.done('key'); this.c.say('A key on a bootlace', 'It is warm, and somebody has bitten it to see if it was real'); }
  }
  private cleared() {
    if (this.call > 0 || this.drop?.coming) return;
    this.done('clear');
    if (this.friendly) { this.c.announce('Nobody left', 'It was a survey party'); return; }
    const pay = 180 * this.site.tier + 20 * this.plan.stands.length, side = holdAt(this.c.world.sys.star.pos).faction;
    this.c.deals.earn(pay);
    if (side) this.c.deals.regard(side.id, 2 + this.site.tier);
    this.c.announce('Camp cleared', side ? `${side.name} will be glad. ${pay} credits` : `${pay} credits from the standing bounty`, 4.5);
    this.c.audio.discover();
  }
  private their() { return FACTIONS[this.side]?.name ?? 'Somebody'; }
  private get hot() { return !!this.fight && this.fight.alarmed && !this.fight.won; }

  // ---- The one in the cage

  private lockUp() {
    const q = this.plan.cage!, seed = hash32(this.site.seed, 0xca9e), r = new Rng(seed);
    this.captive = this.add({ pos: V(q.x, this.ground(q.x, q.z) + 0.05, q.z), seed, face: V(Math.sin(q.r), 0, Math.cos(q.r)), cast: r.int(0, 2), cloth: r.pick([[0.3, 0.26, 0.2], [0.12, 0.17, 0.2], [0.26, 0.12, 0.1]] as Rgb[]), pose: 'sit' });
    this.captive.onHurt = () => { if (this.captive!.hp <= 0) { this.done('freed'); this.done('lost'); this.c.say('The prisoner is dead', 'They had been waiting for somebody to come', true); } };
  }
  private free() {
    const s = this.captive!, P = this.plan;
    this.done('freed');
    this.c.audio.close(0.9);
    s.pose = 'stand';
    const q = P.cage!, out = V(q.x + Math.sin(q.r) * 2.2, 0, q.z + Math.cos(q.r) * 2.2);
    out.y = this.ground(out.x, out.z); s.goal = out;
    this.S.boxes = this.S.boxes.filter((b) => Math.hypot(b.x - q.x, b.z - q.z) > 0.2);
    const r = new Rng(s.seed), who = HANDS.filter((h) => !this.c.deals.p.hands.some((x) => x.id === h.id) && h.look.cast !== 5);
    const hand = who.length && r.chance(0.4) ? r.pick(who) : null, name = hand?.name ?? properName(r), D = this.c.deals;
    this.c.shout(name, r.pick(['You are not one of them. You are not one of them, are you?', 'Mind the hinge. It squeaks. I have had nine days to notice.', 'I had a speech ready for this. It has gone.', 'If this is the rescue, I would like to say it is a very good one.']));
    s.there = () => this.thanks(name, hand?.id ?? null, D.p.hands.length < bunks(D.p.ship));
  }
  private thanks(name: string, hand: string | null, room: boolean) {
    const s = this.captive!, c = this.c, pay = 150 + 110 * this.site.tier + Math.round(this.rng.next() * 9) * 10, end = (line: string) => { this.done('thanked'); this.say({ name, title: 'Was in a cage', at: s.pos }, line, [], 'Go carefully'); s.goal = null; };
    if (this.has('thanked')) return;
    const r = new Rng(s.seed ^ 7), why = r.pick(['They wanted a ransom. I told them my family would haggle, and they did.', 'I came to sell them soap. I would like that on the record.', 'I took a wrong turning at a moon. That is the whole story.', 'I am a dentist. They have been keeping me for the captain.', 'They thought I was somebody important. I did not like to disappoint them.']);
    this.say({ name, title: 'Was in a cage', at: s.pos }, why, [
      { label: 'You are free. Take what you need', note: 'They will remember it', pick: () => { const f = holdAt(c.world.sys.star.pos).faction; if (f) c.deals.regard(f.id, 5); end('No charge? People will not believe me. I shall tell them anyway.'); } },
      { label: 'I would not refuse a reward', note: `${pay} credits`, pick: () => { c.deals.earn(pay); c.audio.confirm(); end('Fair. It is most of what I had sewn into my coat. They never did check the coat.'); } },
      { label: 'Did you hear anything useful in there?', note: 'Marks places nearby', pick: () => { const n = marksNear(c, 9000); end(n ? 'They talked all night, every night. I can show you on your map. Here, here, and I think here.' : 'Only snoring. I am sorry. It was very detailed snoring.'); } },
      ...(hand ? [{ label: 'My ship could use somebody', off: room ? undefined : 'Every bunk is taken', pick: () => { this.done('thanked'); s.gone = true; c.crew.thanks(hand, 'You opened the door. As interviews go I have had worse. Where do I put my things? I do not have any things.'); } }] : []),
      ...(passage.can(c) ? [{ label: 'I can take you to a port', note: 'They will pay when you get there', pick: () => { const to = passage.take(c, name, this.site.seed, 1.1); end(to ? `${to}. Yes. I can get home from there. Or I can stay on the ship and never go outdoors again.` : 'On reflection I will walk.'); if (to) s.gone = true; } }] : []),
    ], 'You are welcome');
  }

  // ---- People with a right to be here

  private foreman(line?: string) {
    const c = this.c, r = new Rng(this.site.seed ^ 0x11), f = FACTIONS[this.side]!, g = this.fight?.fight?.guards.find((x) => x.rank === 'captain'), at = g && this.fight ? V(this.plan.box.x, 0, this.plan.box.z) : null, back = (l: string) => () => this.foreman(l);
    const what = r.pick(FIELD), stock: [string, number][] = [['patch', 55], ['charge', 75], ['fuelcan', 35]];
    this.say({ name: this.chief, title: `Runs this camp for ${f.name}`, css: f.css, at }, line ?? r.pick([`Oh good, a visitor. We are ${what}. There is something in the pot if you eat. Do you eat?`, `If you are from head office, we are nearly done. If you are not, sit down. We are ${what}.`, `Mind the ropes. Everybody trips on the ropes. We are ${what}.`]), [
      { label: 'Could you spare any supplies?', pick: () => this.say({ name: this.chief, title: 'Runs this camp', css: f.css, at }, 'At what they cost us, and a little for carrying them up here.', [...stock.map(([id, cost]) => ({ label: `A ${ITEM[id]!.name.toLowerCase()}`, note: `${cost} credits`, off: c.deals.p.credits < cost ? 'You cannot afford it' : undefined, pick: () => { c.deals.earn(-cost); c.pack.add(id, 1); c.audio.confirm(); this.foreman('There. Anything else, or shall I go back to pretending to work?'); } }))]) },
      { label: 'Seen anything out here?', off: this.has('tip') ? 'They have told you' : undefined, note: 'Marks places nearby', pick: () => { this.done('tip'); const n = marksNear(c, 8000); c.audio.confirm(); this.foreman(n ? 'Plenty. I have marked your map. We do not go near most of them. One of them moved.' : 'Rocks. More rocks. A rock that looks like my uncle.'); } },
      { label: 'How is the work?', pick: back(r.pick(['Slow. Which is how you can tell we are doing it properly.', 'We found what we were looking for on the first day. Nobody has told head office. It is nice here.', 'We lost a drill, a boot and a man called Osric. We found Osric.'])) },
    ]);
  }
  private help(i: number) {
    const c = this.c;
    if (!this.friendly || this.has('sour') || !this.fight || this.fight.won) { this.done(`c${i}`); c.loot(this.site, 'crate', i, 'Crate'); return; }
    this.done(`c${i}`); this.taken++;
    c.loot(this.site, 'crate', i, 'Somebody else’s crate');
    c.deals.regard(this.side, -3);
    if (this.taken > 1) { c.shout(this.chief, 'That is ours. Put it down. No? All right then.'); this.fight.sour(); } else c.shout(this.chief, 'I saw that. Have that one. Do not have another one.');
  }

  tick(dt: number) {
    const c = this.c, F = this.fight;
    F?.update();
    if (this.far < 30 && c.feet) c.found(this.site, this.friendly ? `A field camp, ${this.their()}` : 'A raider camp');
    if (this.talking && c.talk.isOpen && c.feet && Math.hypot(this.me.x - this.talking.x, this.me.z - this.talking.z) > 9) { c.talk.close(); this.talking = null; }
    const live = F?.fight && !F.won ? F.fight.guards.filter((g) => g.state === 'calm') : [];
    // Overheard. The best reason to go slowly.
    if (live.length > 1 && !F!.alarmed && this.far < 34 && (this.chatIn -= dt) < 0) {
      const r = this.rng, [x, y] = r.pick(CHAT), p = r.int(0, live.length - 1), q = (p + 1) % live.length;
      this.chatIn = r.range(16, 34);
      if (!this.heardIt) this.heardIt = true;
      c.shout(live[p]!.name, x); setTimeout(() => { if (!this.gone && !this.hot && live[q]!.state === 'calm') c.shout(live[q]!.name, y); }, 2600);
    }
    if (this.captive && !this.captive.gone && this.captive.pose === 'sit' && this.far < 60 && !this.hot && c.feet && this.me.distanceTo(this.captive.pos) < 7) this.captive.pose = 'stand';
    // Friends of theirs.
    if (this.call > 0 && (this.call -= dt) <= 0) {
      this.call = -1;
      if (!this.has('radio') && F && !F.won) { this.done('dropped'); this.drop = new Dropship(this, this.plan.drop!, () => this.land()); { const q = this.plan.drop!; this.lamps.push(this.flood = { x: q.x, y: this.ground(q.x, q.z) + 6, z: q.z, c: [1, 0.85, 0.65], p: 9, r: 16, far: true }); this.lights(); } c.shout('Radio', 'Two minutes out. Keep them busy.'); c.say('A dropship is coming down', 'Somebody got through on the radio', true); }
    }
    if (this.drop && !this.drop.update(dt, c)) { this.drop.dispose(); this.drop = null; this.lamps = this.lamps.filter((l) => l !== this.flood); this.lights(); if (F?.won) this.cleared(); }
  }
  private land() {
    const q = this.plan.drop!, n = 2 + Math.min(2, this.site.tier), list: GuardSpawn[] = [];
    for (let i = 0; i < n; i++) { const x = q.x + Math.sin(q.r + (i - n / 2) * 0.5) * 6, z = q.z + Math.cos(q.r + (i - n / 2) * 0.5) * 6; list.push({ pos: V(x, this.ground(x, z), z), face: V(-q.x, 0, -q.z).normalize(), room: 0, rank: i ? 'guard' : 'heavy' }); }
    this.fight?.reinforce(list);
  }
  /** For the dropship: a mesh in this camp's own axes, and dust. */
  craft(k: Kit) { return this.mesh(k); }
  puff(x: number, z: number) { const P = this.puffs, r = Math.random; if (P && this.far < 200) for (let i = 0; i < 2; i++) { const a = r() * 6.28; P.put(Puff.Dust, x + Math.sin(a) * 3, this.ground(x, z) + 0.3, z + Math.cos(a) * 3, Math.sin(a) * 9, 0.6, Math.cos(a) * 9, 2.2, 1); } }

  protected override twinkle(g: Glints, k: number) {
    const P = this.plan;
    for (const q of P.crates) if (!this.has(`c${q.n}`)) g.add(q.x, this.ground(q.x, q.z) + 0.75, q.z, 0.35, 0.25 * k, 0.9 * k, 1.1 * k, 1.1 + q.n * 0.07);
    this.drop?.glow(g, k);
  }

  acts(feet: THREE.Vector3): Act[] {
    if (this.far > 60) return [];
    const P = this.plan, out: Act[] = this.fight?.acts(feet) ?? [], y = (q: { x: number; z: number }) => this.ground(q.x, q.z) + 0.3, hot = this.hot, calm = this.friendly && !this.has('sour') && !!this.fight && !this.fight.won;
    for (const q of P.crates) if (!this.has(`c${q.n}`)) out.push(this.act(`c${q.n}`, q.x, y(q), q.z, 2, calm ? 'Help yourself to their crate' : 'Open the crate', () => this.help(q.n), { hold: calm ? 0.8 : 0.35 }));
    if (!this.has('box')) {
      const key = this.has('key'), q = P.box;
      out.push(this.act('box', q.x, y(q), q.z, 1.9, key ? 'Open the strongbox' : calm ? 'Force their strongbox' : 'Force the strongbox', () => {
        this.done('box'); this.c.audio.crash(4, 0.5);
        this.c.loot(this.site, 'hoard', 9, key ? 'The captain’s strongbox' : 'The strongbox gives up');
        if (calm) { this.c.deals.regard(this.side, -6); this.fight?.sour(); } else if (!key && this.fight && !this.fight.alarmed) this.fight.alarm();
      }, { hold: key ? 0.8 : 8, off: hot ? 'Not while they are shooting' : null }));
    }
    if (this.captive && !this.has('freed')) { const q = P.cage!; out.push(this.act('cage', q.x + Math.sin(q.r), y(q), q.z + Math.cos(q.r), 2.4, 'Break the lock on the cage', () => this.free(), { hold: 2.2 })); }
    else if (this.captive && !this.captive.gone && this.captive.hp > 0 && !this.has('thanked') && !this.captive.goal) out.push(this.act('free', this.captive.pos.x, this.captive.pos.y, this.captive.pos.z, 2.4, 'Talk to the prisoner', () => this.captive!.there?.()));
    if (P.mast && !this.has('radio') && !this.friendly && !this.fight?.won && this.fight) out.push(this.act('radio', P.mast.x, y(P.mast), P.mast.z, 2, 'Pull the wires out of the radio', () => { this.done('radio'); this.c.audio.dry(); this.c.say('The radio is dead', this.call > 0 ? 'Nobody got through' : 'They cannot call for help now'); this.call = -1; }, { hold: 1.6 }));
    const table = P.props.find((p) => p.k === 'table');
    if (table && !this.has('read')) out.push(this.act('read', table.x, y(table), table.z, 1.9, 'Read what is on the table', () => this.story('camp')));
    if (calm) { const g = this.fight?.fight?.guards.find((x) => x.rank === 'captain' && x.state === 'calm'); if (g) { const big = P.props.find((p) => p.k === 'marquee')!; out.push(this.act('chief', big.x + Math.sin(big.r) * 1.6, y(big), big.z + Math.cos(big.r) * 1.6, 3, `Talk to ${this.chief}`, () => this.foreman())); } }
    if ((!this.fight || this.fight.won || calm) && this.c.armed.kit.hull < 99) out.push(this.act('warm', P.fire.x, y(P.fire), P.fire.z, 2.6, 'Sit by the fire a while', () => { this.c.armed.kit.hull = 100; this.c.say('Better', 'Hull patched, shield charged, soup declined'); this.c.audio.confirm(); }, { hold: 3 }));
    return out;
  }
  sights(): Sight[] {
    const out: Sight[] = [];
    if (this.drop?.coming) out.push({ key: `${this.site.id}/drop`, pos: this.seat.global(this.drop.pos.x, this.drop.pos.y + 4, this.drop.pos.z, V()), label: 'Dropship', sub: 'Reinforcements', edge: true });
    return out;
  }
  scan() { return this.far < 90 && this.fight && !this.fight.won ? `${this.fight.fight?.standing ?? this.spawns.length} people${this.friendly ? `, ${this.their()}` : ', armed'}${this.captive && !this.has('freed') ? '. One of them is in a cage' : ''}` : null; }
  override dispose() { this.fight?.dispose(); this.drop?.dispose(); super.dispose(); }
}

/** Puts a ship's engines out. */
export function cool(k: Kit, from: number, to = k.nv) { for (let i = from; i < to; i++) if (k.col[i * 4 + 3] === K.engine) { k.col[i * 4 + 3] = K.glass; k.lit[i * 4] = k.lit[i * 4 + 1] = k.lit[i * 4 + 2] = 0; } }

/** More of them, arriving from above. */
export class Dropship {
  readonly pos = V();
  coming = true;
  private t = 0;
  private mesh: THREE.Mesh;
  private feet: number;
  private box: THREE.Box3;
  private engines: [number, number, number, number][];
  private lit: Rgb = [1, 0.4, 0.15];
  constructor(private host: { craft(k: Kit): THREE.Mesh; ground(x: number, z: number): number; puff(x: number, z: number): void }, private q: { x: number; z: number; r: number }, private down: () => void, side = PIRATES) {
    const h = buildHull('shuttle', side, 1);
    this.feet = h.feet; this.engines = h.engines;
    this.mesh = host.craft(h.geo);
    this.mesh.frustumCulled = false; this.mesh.geometry.computeBoundingBox(); this.box = this.mesh.geometry.boundingBox!;
    this.place();
  }
  private place() {
    const q = this.q, t = this.t, out = t < 9 ? 1 - smoothstep(0, 9, t) : smoothstep(14, 24, t), up = this.host.ground(q.x, q.z) + this.feet, leave = t > 12;
    const far = out * 420, a = q.r + (leave ? 0.9 : 0);
    this.pos.set(q.x - Math.sin(a) * far, up + out * out * 190 + (t < 9 ? 5 * smoothstep(1, 0.05, out * 6) * out : Math.sin(clamp((t - 12) / 2, 0, 1) * 1.57) * 6 * (leave ? 1 : 0)), q.z - Math.cos(a) * far);
    this.mesh.position.copy(this.pos);
    this.mesh.quaternion.setFromEuler(new THREE.Euler(-0.16 * clamp(out * 8, 0, 1) * (leave ? -0.6 : 1), a + Math.PI, 0, 'YXZ'));
  }
  /** False when it has gone. */
  update(dt: number, c: Ctx): boolean {
    const was = this.t;
    this.t += dt;
    this.place();
    if (this.t > 5 && this.t < 16) this.host.puff(this.q.x, this.q.z);
    if (was < 9.6 && this.t >= 9.6) { this.coming = false; c.audio.thump(0.7, 6); this.down(); }
    if (this.t > 24) return false;
    return true;
  }
  glow(g: Glints, k: number) { for (const [x, y, z, r] of this.engines) { const p = V(x, y, z).applyQuaternion(this.mesh.quaternion).add(this.pos), d = V(0, 0, 1).applyQuaternion(this.mesh.quaternion), e = this.t < 9 || this.t > 12 ? 1 : 0.35; g.add(p.x, p.y, p.z, r * 1.6, this.lit[0] * 3 * k * e, this.lit[1] * 3 * k * e, this.lit[2] * 3 * k * e, 0, d.x, d.y, d.z, r * 5 * e); }
    // Lamps to land by, so that at night there is something to run away from.
    const B = this.box, lamp = (x: number, y: number, z: number, s: number, r: number, gr: number, b: number) => { const p = V(x, y, z).applyQuaternion(this.mesh.quaternion).add(this.pos); g.add(p.x, p.y, p.z, s, r * k, gr * k, b * k); };
    if (this.t > 1) for (const s of [-1, 1]) lamp(s * 0.8, B.min.y * 0.35, B.min.z - 0.1, 1.3, 3, 2.7, 2.2);
    if (Math.sin(this.t * 9) > 0.4) { lamp(0, B.max.y + 0.1, B.max.z * 0.5, 1, 3, 0.3, 0.15); lamp(B.min.x - 0.1, 0, 0, 0.6, 3, 0.3, 0.15); lamp(B.max.x + 0.1, 0, 0, 0.6, 0.2, 2.4, 0.5); }
  }
  dispose() { this.mesh.removeFromParent(); }
}
