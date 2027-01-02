import * as THREE from 'three';
import type { Contact } from '../render/traffic';
import type { World } from '../render/world';
import { capitalStars } from '../universe/civ';
import { decodeAddress, distLy, encodeAddress } from '../universe/galaxy';
import { ADDRESSED, AFTER, BELL, BELL_CALL, BELL_IDLE, CALL, CHAPTERS, COUSINS, CUPS, FAREWELL, LEAVES, LECTERN, LISTEN, MEETING, PIRATE, RECORDER, REPORT, VERDICT, WREN, WREN_IDLE, type Ending, type Role, type Scene } from '../universe/saga';
import { generateSystem } from '../universe/system';
import { stationPorts } from '../universe/trade';
import { PIRATE_SIDE, lonelySpot } from '../universe/trouble';
import type { StarRef } from '../universe/types';
import type { Talk } from '../ui/talk';
import { cr, type Dealings } from './dealings';
import { clockText, type Doom, type Sighting } from './doom';
import type { Mark } from './flight';
import type { Locals } from './locals';
import type { Guest } from './people';
import type { SagaSave, SaveData } from './save';
import { play } from './scene';
import type { Vault } from './vault';

/** Metres: how far off an Engine can be heard, or spoken to, and where the pirate notices company. */
const EARSHOT = 60e3, LAIR = 60e3;
const THANKS = 200_000;
export interface Goal { title: string; step: string; /** Somewhere to be, if it is anywhere in particular. `key` is a mark in that system. */ star: StarRef | null; key: string }
export interface SagaHooks {
  say(title: string, sub?: string, bad?: boolean): void;
  /** Words on a wall. */
  read(title: string, text: string): void;
  announce(title: string, sub: string, secs?: number): void;
  chime(): void;
  save(): void;
  /** Something about the display or the list of places is out of date. */
  changed(): void;
}
/** Where things stand this frame. */
export interface SagaNow { pos: THREE.Vector3; cam: THREE.Vector3; time: number; /** In the pilot's chair with nothing else going on. */ free: boolean; feet: THREE.Vector3 | null }

/** The main story: whose turn it is, where they are, and what the player has to do about it. */
export class Saga {
  /** The pirate with the recorder, when this is the system. */
  mark: Mark | null = null;
  vault: Vault | null = null;
  private lead = '';
  private seen = 0;
  private call: { scene: Scene; who: Role; t: number; /** Once it is over, whether they were polite or hung up. */ then?: () => void } | null = null;
  private after: (() => void) | null = null;
  private idle = 0;
  private wait = 0;

  constructor(private world: World, private data: SaveData, private deals: Dealings, private locals: Locals, private doom: Doom, private talk: Talk, private on: SagaHooks) {}

  get s(): SagaSave { return this.data.saga; }
  get stage(): 0 | 1 | 2 { return this.s.ch >= 7 ? 2 : this.s.ch >= 5 ? 1 : 0; }
  private fill = (t: string) => t.replace('{place}', this.s.place).replace('{system}', this.s.system);
  private next(ch: number) {
    this.s.ch = ch;
    this.s.got = false;
    this.on.save();
    this.on.changed();
    if (CHAPTERS[ch]!.goal) this.on.announce(CHAPTERS[ch]!.title, this.goal()!.step, 6);
  }

  // ---- What to do next

  goal(): Goal | null {
    const s = this.s, c = CHAPTERS[s.ch]!, here = this.world.sys.star;
    if (!c.goal) return null;
    const star = s.star ? decodeAddress(s.star) : null;
    if (s.ch === 1) {
      const p = this.world.planets.find((b) => !b.giant && b.def.parent < 0) ?? this.world.planets.find((b) => !b.giant);
      return { title: c.title, step: c.goal, star: here, key: p ? `p${p.def.id}` : '' };
    }
    if (s.ch === 3 && !s.got) return { title: c.title, step: c.goal, star, key: 'story' };
    if (s.ch === 3) return { title: c.title, step: `Take the recorder to Wren at ${s.place}`, star, key: s.key };
    if (s.ch === 4 || s.ch === 6) {
      // One that will still be there on arrival.
      const e = [...this.doom.sightings()].sort((a, b) => this.bother(a) - this.bother(b))[0];
      return { title: c.title, step: this.vault ? (this.vault.inside ? 'Look around. There is a desk at the far end' : 'Fly close to the Engine and press L to dock') : e ? `${c.goal}. ${e.engine.name} is ${e.here ? 'here' : e.where.phase === 'travelling' ? `due at ${e.where.star.name} in ${clockText(e.where.left)}` : `at ${e.where.star.name}`}` : c.goal, star: e?.where.star ?? null, key: 'quiet' };
    }
    return { title: c.title, step: this.fill(c.goal), star, key: s.key };
  }
  /** How little use one is: far away, about to leave, or not there yet. A jump is a jump, so far matters least. */
  private bother({ ly, where: w }: Sighting) { return ly + (w.phase === 'cooling' && w.left < 200 ? 2e6 : w.phase === 'travelling' ? 1e6 + w.left * 1000 : 0); }
  /** For the journal, oldest first. */
  pages(): { title: string; text: string; now: boolean }[] {
    const s = this.s, out = CHAPTERS.slice(1, Math.min(s.ch, 7)).map((c) => ({ title: c.title, text: c.then, now: false })).filter((p) => p.text);
    if (s.ch > 0 && s.ch < 7) out.push({ title: CHAPTERS[s.ch]!.title, text: s.ch === 3 && s.got ? `You have the recorder. Wren is still at ${s.place}, in ${s.system}, pretending not to pace.` : this.fill(CHAPTERS[s.ch]!.now), now: true });
    if (s.ending) out.push({ title: 'The long room', text: AFTER[s.ending], now: false });
    return out;
  }

  // ---- Coming and going

  /** Call after a system has loaded, and its places are known. */
  settle() {
    this.shut();
    this.lead = '';
    this.mark = null;
    const s = this.s, w = this.world;
    if (s.ch !== 3 || s.got || s.star !== encodeAddress(w.sys.star)) return;
    const at = lonelySpot(w.sys.planets, w.sys.civ.stations, w.sys.starRadius, w.sys.star.seed ^ 0x9f1);
    this.mark = { key: 'story', name: PIRATE.ship, kind: 'Pirate courier', pos: new THREE.Vector3(...at.pos), radius: 0, body: w.planets[at.planet]!, spot: 9000 };
  }
  /** Lets go of the Engine's door. */
  shut() {
    this.vault?.dispose();
    this.vault = null;
  }
  /** Somewhere with a station for Wren to wait at: here if there is one, or next door. */
  private meetWren() {
    const here = this.world.sys, local = stationPorts(here), near = this.deals.neighbours[0];
    const cap = [...capitalStars()].sort((a, b) => distLy(a.star.pos, here.star.pos) - distLy(b.star.pos, here.star.pos))[0]!.star;
    this.meetAt(local.length ? here.star : near?.star ?? cap);
  }
  /** Wherever they were waiting may not be there any more. They are quick on their feet: they wait somewhere else. */
  moved() {
    const s = this.s, star = s.star ? decodeAddress(s.star) : null;
    if (!star || (s.ch !== 2 && s.ch !== 5 && s.ch !== 3 && s.ch !== 4 && s.ch !== 6) || !s.key || s.key === 'story' || stationPorts(generateSystem(star)).some((p) => p.key === s.key)) return;
    const was = s.place;
    this.meetAt(star);
    this.on.save();
    this.on.say(`${was} is gone, but the story goes on`, `Go to ${s.place} instead.`);
  }
  private meetAt(star: StarRef, kind = '') {
    const at = (s: StarRef) => stationPorts(generateSystem(s)).filter((p) => p.kind !== 'city' && p.kind !== 'world');
    // Somebody may have been through with a death star.
    if (!at(star).length) star = [...this.deals.neighbours.map((n) => n.star), ...capitalStars().map((c) => c.star)].find((s) => at(s).length) ?? star;
    const all = at(star), p = all.find((q) => q.kind === kind) ?? all[0];
    if (!p) return;
    Object.assign(this.s, { star: encodeAddress(star), key: p.key, place: p.name, system: star.name });
  }

  /** Whoever is waiting for the player at the port they are standing in. */
  guests(): Guest[] {
    const s = this.s, port = this.deals.port;
    if (!port || port.star !== s.star || port.key !== s.key || s.ch < 2 || s.ch > 6) return [];
    const r = s.ch < 5 ? WREN : BELL;
    return [{ id: 'saga', name: r.name, note: s.ch === 3 && !s.got ? 'Waiting for the recorder' : s.ch === 4 || s.ch === 6 ? r.title : 'Waiting for you', look: r.look }];
  }
  /** Whether that person has something new to say. */
  get due() { const s = this.s; return s.ch === 2 || s.ch === 5 || (s.ch === 3 && s.got); }

  meet() {
    const s = this.s, go = (who: Role, scene: Scene, does?: (w: string) => void, done?: () => void) => play(this.talk, who, scene, { fill: this.fill, does, done });
    if (s.ch === 2) go(WREN, MEETING, (w) => { if (w === 'hunt') { this.next(3); const { mark } = (this.settle(), this); if (mark) this.on.changed(); } });
    else if (s.ch === 3 && s.got) go(WREN, RECORDER, undefined, () => this.next(4));
    else if (s.ch === 5) go(BELL, COUSINS, (w) => { if (w === 'open') this.next(6); });
    else {
      const [who, lines] = s.ch < 5 ? [WREN, WREN_IDLE] as const : [BELL, BELL_IDLE] as const;
      this.talk.open({ name: who.name, title: who.title, css: who.css, line: lines[this.idle++ % lines.length]!, options: [{ label: 'I had better go', pick: () => this.talk.close() }] });
    }
  }

  // ---- Things the player does

  /** The first stone they ask you to read says something the others do not. */
  stone(): readonly [string, string] | null {
    if (this.s.ch !== 1) return null;
    this.meetWren();
    // Not until the words have been read.
    this.wait = 9;
    this.s.got = true;
    this.on.save();
    return ADDRESSED;
  }
  /** A crate was opened somewhere. */
  found(c: Contact) { if (c.id === this.lead) this.recorder(); }
  private recorder() {
    if (this.s.ch !== 3 || this.s.got) return;
    this.s.got = true;
    this.mark = null;
    this.on.save();
    this.on.chime();
    this.on.say('You have the recorder', `Take it to Wren at ${this.s.place}.`);
    this.on.changed();
  }
  /** Listening near an Engine. True if there was something to hear. */
  listen(pos: THREE.Vector3): boolean {
    const h = this.doom.here;
    if (this.s.ch !== 4 || !h || h.body.gap(pos) > EARSHOT) return false;
    this.doom.hold();
    play(this.talk, { name: h.engine.name, title: 'On every channel at once', css: h.engine.css }, LISTEN, { radio: true, does: () => this.heard() });
    return true;
  }
  private heard() {
    this.meetAt(capitalStars().find((c) => c.faction.id === 3)!.star, 'spire');
    this.s.ch = 5;
    this.s.got = true;
    this.on.save();
    this.call = { scene: BELL_CALL, who: BELL, t: 5 };
  }
  /** Hailing an Engine that is expecting a report. */
  hail(pos: THREE.Vector3): boolean {
    const h = this.doom.here;
    if (this.s.ch !== 6 || !h || h.body.gap(pos) > EARSHOT || this.vault) return false;
    play(this.talk, { name: h.engine.name, title: 'Quiet Engine', css: h.engine.css }, REPORT, { radio: true, does: () => this.unlock() });
    return true;
  }
  /** Set by the game: what ship has to fit at the door. */
  hull = () => ({ radius: 11, clearance: 2.65 });
  private unlock() {
    const h = this.doom.here;
    if (!h || this.vault) return;
    this.doom.hold();
    const { radius, clearance } = this.hull();
    // The long room is fetched when it is first asked for: most people never get this far.
    import('./vault').then(({ Vault }) => {
      if (this.vault || this.doom.here !== h) return;
      this.vault = new Vault(this.world, h.body, h.engine, radius, clearance);
      this.on.chime();
      this.on.say(`A door has opened on ${h.engine.name}`, 'Fly close and press L to dock.');
    }, () => this.on.say('The door did not open', 'Part of the game did not arrive. Check the connection and hail it again.'));
  }

  // ---- The long room

  /** What pressing E would do here, or null. */
  prompt(p: THREE.Vector3): string | null {
    const t = this.vault?.thing(p) ?? null;
    if (t === 'lock') return 'Back to your ship';
    if (t === 'cup') return 'Look at the cups';
    if (t === 'lectern') return this.s.ending ? null : 'Stand at the desk';
    return t === null ? null : 'Read the slab';
  }
  /** True to go back to the ship. */
  use(p: THREE.Vector3): boolean {
    const v = this.vault!, t = v.thing(p), s = this.s;
    if (t === 'lock') return true;
    if (t === 'cup') this.on.read(...CUPS);
    else if (t === 'lectern' && !s.ending) this.desk();
    else if (typeof t === 'number') {
      v.deck.readLeaf(t);
      this.on.read(...LEAVES[t]!);
      if (!s.read.includes(t)) s.read.push(t);
      this.on.chime();
    }
    return false;
  }
  private desk() {
    const h = this.doom.here;
    play(this.talk, { name: h?.engine.name ?? 'The Engine', title: 'Archive', css: h?.engine.css }, LECTERN, { does: (w) => this.decide(w as Ending) });
  }
  private decide(e: Ending) {
    const s = this.s, p = this.deals.p;
    if (s.ending) return;
    s.ending = e;
    s.ch = 7;
    this.vault!.deck.resolve(e);
    p.stopped.peace = p.clock;
    if (e !== 'amend') for (const i of [0, 1, 2]) p.stopped[i] ??= p.clock;
    if (e === 'keep') p.told = [...p.told, 'map'];
    this.on.read(this.doom.here?.engine.name ?? 'The Engine', VERDICT[e]);
    this.on.save();
  }

  // ---- Every frame

  update(dt: number, n: SagaNow) {
    const s = this.s, v = this.vault, t = this.locals.traffic;
    if (v) {
      v.update(dt, n.time, n.cam, n.feet);
      if (!this.doom.here) this.shut();
    }
    if ((s.ch === 4 || s.ch === 6) && dt > 0) {
      const p = this.deals.p, h = this.doom.here;
      // If the player has already blown up all three, one of them has pulled itself together.
      if (!this.doom.sightings().length) { delete p.stopped[0]; this.on.say('The Engine Gentle Correction is back', 'It repaired itself and can be found again.'); }
      // They are in no hurry to leave somebody they half remember.
      if (h && h.body.gap(n.pos) < 400e3) this.doom.hold();
    }
    if (this.mark && t) {
      const near = this.mark.pos.distanceTo(n.pos), c = t.contacts.find((q) => q.id === this.lead);
      if (c) { this.mark.pos.copy(c.pos); this.seen = near; }
      else if (this.lead) {
        // Blown to bits, or flown away in. Either way it turns up.
        if (this.seen < 30e3) this.recorder();
        this.lead = '';
      } else if (near < LAIR) {
        const out = t.raise({ faction: PIRATE_SIDE, classes: ['courier'], at: this.mark.pos, from: 'here', against: 'player', wanted: 1200, title: PIRATE.who, name: PIRATE.ship, hold: true });
        this.lead = out[0]?.id ?? '';
        this.seen = near;
      }
    }
    if (this.wait > 0 && (this.wait -= dt) <= 0 && s.ch === 1 && s.got) this.next(2);
    if (this.talk.isOpen) return;
    const after = this.after;
    this.after = null;
    after?.();
    if (!n.free) return;
    if (s.ch === 1 && s.got && this.wait <= 0) this.next(2);
    if (!this.call) {
      if (s.ch === 0 && this.deals.p.clock > 70) this.call = { scene: CALL, who: WREN, t: 2, then: () => { if (s.ch === 0) this.next(1); } };
      else if (s.ch === 5 && s.got) this.call = { scene: BELL_CALL, who: BELL, t: 4 };
      else if (s.ch === 7 && !s.over && s.ending && !this.vault?.inside) this.call = { scene: FAREWELL[s.ending], who: WREN, t: 14, then: () => this.finish() };
    } else if ((this.call.t -= dt) < 0) {
      const c = this.call;
      this.call = null;
      this.on.chime();
      if (c.scene === BELL_CALL) { s.got = false; this.on.changed(); }
      play(this.talk, c.who, c.scene, { radio: true, fill: this.fill });
      this.after = c.then ?? null;
    }
  }
  private finish() {
    if (this.s.over) return;
    this.s.over = true;
    for (let i = 0; i < 5; i++) this.deals.regard(i, 20);
    if (this.s.ending !== 'keep') this.deals.earn(THANKS);
    this.on.announce('End of the story', 'You can keep exploring the whole galaxy.', 10);
    this.on.say(this.s.ending === 'keep' ? 'You can now see every price within 40 light years' : `You earned ${cr(THANKS)}`, 'All five factions like you more.');
    this.on.save();
  }
}
