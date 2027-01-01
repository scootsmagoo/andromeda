import * as THREE from 'three';
import { patchLit } from '../../../render/lit';
import { Floating } from '../../../render/stationkit';
import { FLAT, HIS, MOONS, OUT, YOURS } from '../../../universe/capital/moons/plan';
import type { WildCtx } from '../../wilds/kit';
import { ding, ping, puff, rustle, stamp, thud } from '../../strange/office/sound';
import { MoonThing, pick, type Triad } from './triad';
import { CRAKE, type Ask } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = MOONS[2].r, CAN = V(5200, R * 1.3, -3800);
const FACES: readonly (readonly [string, V3])[] = [['Front face', V(0, 0, 1)], ['Right face', V(1, 0, 0)], ['Unfinished face', V(-1, 0, 0)], ['Back face', V(0, 0, -1)], ['Top face', V(0, 1, 0)], ['Bottom face', V(0, -1, 0)]];
type Word = 'how' | 'square' | 'crew' | 'gun' | 'prim' | 'letters' | 'post' | 'read' | 'call';
/** An old moon that is being planed square, and the woman who has to answer for it. Put out by asking her how she is, and then not going away. */
export class Straight extends MoonThing {
  private can: Floating; private body: THREE.Mesh; private at = V(); private done = new Set<number>(); private inspecting = false; private scrapT = 0;
  constructor(triad: Triad, id: 2, c: WildCtx) {
    super(triad, id, c); this.can = new Floating(c.world, this.at); const g = new THREE.CylinderGeometry(26, 26, 88, 20), m = patchLit(new THREE.MeshStandardMaterial({ color: 0x9a9c9e, roughness: 0.5, metalness: 0.3 }), c.world.lit, { key: 'plainlit' }); this.body = new THREE.Mesh(g, m); this.can.add(this.body); c.world.scene.add(this.can); this.can.visible = false;
  }
  private knows(w: Word) { return this.R.did(`moons.c.${w}`) > 0; }
  private learn(w: Word) { if (!this.knows(w)) this.R.do(`moons.c.${w}`); }
  override get busy() { return this.inspecting; }
  override get sub() { return this.inspecting ? 'The inspection' : super.sub; }

  // ---- What she says

  hail() {
    const s = this.state_, K = (w: Word) => this.knows(w); if (s === OUT) { this.talk(CRAKE.outAfter, [['Goodbye', null]], 'An answering machine', this.def.name); return; } if (s === YOURS) { this.talk(pick(CRAKE.yoursAfter), [['Good morning, Marshal', null]]); return; }
    if (K('post') && !K('read')) { this.letters(); return; } if (K('read') && !K('call')) { this.call(); return; } if (K('call')) { this.talk(CRAKE.back, [['What do you want to do?', () => this.choose()], ['Not yet', null]]); return; }
    this.talk(K('how') ? CRAKE.again : CRAKE.hello, this.asks());
  }
  private more(line: string) { this.talk(line, this.asks()); }
  private asks(): Ask[] {
    const K = (w: Word) => this.knows(w), out: Ask[] = [], guess = this.R.did('moons.click') > 0 || (K('square') && K('crew'));
    if (!K('how')) out.push(['How are you?', () => { this.learn('how'); this.more(CRAKE.how); }]);
    else {
      out.push(['Why is it square?', () => { this.learn('square'); this.more(CRAKE.square); }], ['How many of you are up here?', () => { this.learn('crew'); this.more(CRAKE.crew); }]);
      if (!K('gun')) out.push(['Tell me about the gun', () => this.talk(CRAKE.gun, guess ? [['It does not work, does it?', () => this.talk(CRAKE.gun2, [['You have planed the end off it', () => { this.learn('gun'); this.prim(CRAKE.gun3); }], ['Nothing. It is very large', () => this.more('It is.')]])], ['It is very large', () => this.more('It is.')]] : [['It is very large', () => this.more('It is. Ask me something else.')]])]);
      else if (!K('prim')) out.push(['What was that noise?', () => this.prim(CRAKE.prim)]); else out.push([K('letters') ? 'Where is the post?' : 'Is there anything you need?', () => { if (K('letters')) { this.more(CRAKE.lettersWait); return; } this.learn('letters'); this.talk(CRAKE.letters, [['I will fetch it', () => { this.say(CRAKE.lettersWait); this.bye(); }], ['Perhaps another day', null]]); }]);
    }
    if (this.R.side === 'regime' && !this.inspecting) out.push(['I am here to inspect it', () => { this.bye(); this.begin(); }, 'For the Paramount']);
    if (this.R.side !== 'regime') out.push(['I will pay you to turn it off', () => this.more(CRAKE.money)], ['I could blow it up', () => this.more(CRAKE.threat)]);
    out.push(['Goodbye', null]); return out;
  }
  private prim(first: string) { const d = this.c.audio.desk; this.learn('prim'); this.talk(first, [['…', () => { ping(d, 420, 0.1, 0.2, 'triangle'); rustle(d, 0.2); this.talk(CRAKE.prim, [['Hello, Prim', () => this.talk(CRAKE.primHello, [['Of course', () => this.more('There. That is as friendly as it gets. Was there anything else?')]], 'Prim', 'Loyalty Officer, Straight Answer', '#c9ccd6')], ['Ignore it', () => this.more('That is what I do.')]]); }]]); }
  private letters() {
    const d = this.c.audio.desk; this.learn('read'); rustle(d, 0.3); this.talk(CRAKE.read1, [['Take your time', () => { rustle(d, 0.15); this.talk(CRAKE.read2, [['What did you write back?', () => this.talk('Nothing. They stop it both ways. That was the part I did not tell the sixty two.', [['You should go home', () => this.call()]])], ['You should go home', () => this.call()]]); }]]);
  }
  /** He rings up in the middle of it. Everybody has to hold their breath. */
  private call() {
    const d = this.c.audio.desk, B = { name: 'Paramount Cassius Strutt', title: 'On the other line', css: '#ff6a70' }; ding(d); this.talk(CRAKE.call, [['Hold your breath', () => { thud(d, 0.5); this.talk(CRAKE.strutt, [
      ['Say nothing', () => this.turned(CRAKE.coverHush)], ['Make a noise like a plane', () => { for (let i = 0; i < 3; i++) puff(d, 2600, 0.5, 0.5, i * 0.6, 'bandpass', 900); this.turned(CRAKE.coverYes); }], ['Good evening, you round headed man', () => { stamp(d); this.turned(CRAKE.coverNo); }],
    ], B.name, B.title, B.css); }]]);
  }
  private turned(line: string) { this.learn('call'); this.talk(line, [['And now?', () => this.talk(CRAKE.primTurn, [['Thank you, Prim', () => this.choose()]], 'Prim', 'Loyalty Officer, Straight Answer', '#c9ccd6')]]); }
  private choose() {
    this.talk(CRAKE.choose, [
      ['Turn it off and go home', () => { this.talk(CRAKE.out, [['Safe journey, Marshal', null]]); thud(this.c.audio.desk, 0.9); this.settleAs(OUT, 'moons.straight', 'One of the moons has put its lights out and sent its people home.'); this.look.power = 0.03; this.after(6, () => this.c.pay(3000, 'Left in an envelope marked: for the post')); }, 'Out of action for good'],
      ['Stay, and say good morning to me', () => { this.talk(CRAKE.yours, [['Good morning, Marshal', null]]); ding(this.c.audio.desk); this.settleAs(YOURS, 'moons.straight', 'One of the moons has changed its colours. Nobody has been shot for it yet.'); }, 'It changes sides'],
      ['Think about it', null],
    ]);
  }

  // ---- Every frame

  protected step(dt: number, c: WildCtx) {
    this.look.globe(CAN, this.at); const out = this.knows('letters') && !this.knows('post') && this.state_ === HIS; this.can.visible = out && c.far < 4e5; if (out) { this.body.quaternion.setFromEuler(new THREE.Euler(c.time * 0.11, c.time * 0.07, 0.4)); const k = 0.5 + 0.5 * Math.sin(c.time * 3); this.look.spots.push([CAN.x, CAN.y + 60, CAN.z, 260, 7 * k, 5 * k, 0.9 * k, 0]); }
    if (this.inspecting && c.far > R * 4) { this.inspecting = false; this.say('You have wandered off with the square. Bring it back when you like.'); } this.scrapT -= dt;
  }
  private face(): number { if (!this.inspecting || !this.c.flying) return -1; const l = this.look.local(this.c.here, V()); return FACES.findIndex(([, n], i) => !this.done.has(i) && l.dot(n) < FLAT + 4500 && V().copy(l).addScaledVector(n, -l.dot(n)).length() < 3200); }
  private nearCan() { return this.can.visible && this.c.here.distanceTo(this.at) < 900; }
  act() {
    if (this.nearCan()) return { label: 'Take the can aboard', do: () => { this.learn('post'); thud(this.c.audio.desk, 0.6); this.c.say('A can of letters', 'Nineteen years of post. Call Marshal Crake.'); this.after(2.5, () => this.say('What have you got there? Group Captain Thrale can see you. Is that a can? Is it his?', 'Group Captain Barnaby Thrale')); } };
    const i = this.face(); return i < 0 ? null : { label: `Hold the square to the ${FACES[i]![0].toLowerCase()}`, do: () => { this.done.add(i); ding(this.c.audio.desk); const n = this.done.size; this.say(i === 2 ? CRAKE.faces[2]! : [CRAKE.faces[0], CRAKE.faces[1], CRAKE.faces[3], CRAKE.faces[3], CRAKE.faces[4], CRAKE.faces[5]][n - 1]!); if (n === 6) this.after(2, () => this.verdict()); else this.c.say(`${FACES[i]![0]} measured`, `${6 - n} to go`); } };
  }
  private begin() { this.inspecting = true; this.done.clear(); this.say(CRAKE.inspect); this.c.announce('The inspection', 'Fly to the middle of each face and press L.', 6); }
  private verdict() {
    this.inspecting = false; const end = (line: string, pay: number, ward: number) => { const n = this.R.do('moons.square'); stamp(this.c.audio.desk); if (n === 1) for (const w of ['garrison', 'palace', 'motor'] as const) this.R.sway(w, ward, 'The report says the moon is square. They read it out in the street.'); this.c.pay(pay, 'Inspection'); this.talk(line, [['Good day, Marshal', null]]); };
    this.talk(CRAKE.verdict, [['Write down: square', () => end(CRAKE.square1, 1500, 2)], ['Write down: four metres out', () => end(CRAKE.square2, 1900, 1)]]);
  }
  override limit(p: V3) { return Math.max(420, this.gap(p) * 0.45); }
  override goal() {
    const T = this.def.name; if (this.inspecting) return { title: 'The inspection', step: `Fly to the middle of each face and press L. ${6 - this.done.size} to go.` }; if (this.state_ !== HIS || !this.R.his) return null; const K = (w: Word) => this.knows(w);
    return K('call') ? { title: T, step: 'Call Marshal Crake. She has something to ask you.' } : K('post') ? { title: T, step: 'Call Marshal Crake about the letters.' } : K('letters') ? { title: T, step: 'Fetch the can of letters from above the top face.' } : K('how') ? { title: T, step: 'Ask Marshal Crake about the moon, and the gun.' } : this.c.within ? { title: T, step: 'Press G to call its commander.' } : null;
  }
  override sights() { const out = super.sights(); if (this.can.visible) out.push({ key: 'crake-can', pos: this.at, label: 'The post', sub: 'A grey can with a yellow lamp', css: '#ffe08a', edge: true }); if (this.inspecting) FACES.forEach(([name, n], i) => { if (!this.done.has(i)) out.push({ key: `face${i}`, pos: this.look.globe(V().copy(n).multiplyScalar(FLAT + 200), V()), label: name, css: '#9fc4e8', edge: false }); }); return out; }
  override dispose() { this.c.world.scene.remove(this.can); this.body.geometry.dispose(); (this.body.material as THREE.Material).dispose(); super.dispose(); }
}
