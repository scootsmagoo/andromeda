import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import type { Act, Sight } from '../../field';
import type { Block } from './ground';
import { DARKWOOD, DRAWER, GOLD, HALL, WOOD } from './plan';
import type { Office, Part } from './realm';
import { drawer, ping, rustle } from './sound';
import { CLUES, NAMES, THE_NAME } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = DRAWER, G = HALL.gallery;
interface Card { name: string; mesh: THREE.Group; x: number; side: number; t: number; gone: boolean }
/** A drawer of names on the tips of tongues. It is a long drawer: it comes out over the hall, and one walks along it. */
export class Names implements Part {
  private box = new THREE.Group(); private out = 0; private want = 0; private cards: Card[] = []; private solid: Block[] = [];
  constructor(private o: Office) {}
  *build(): Generator<void> {
    const o = this.o, s = o.stage(), L = D.long, w = D.w; // Built with its front at x 0, reaching back to -L; slid along +x.
    s.dye('wood', WOOD, 1.5); s.box(-L / 2, 0, 0, L, 0.12, w, 1); for (const q of [-1, 1]) { s.dye('wood', WOOD, 1.7).box(-L / 2, 0.12, q * (w / 2 - 0.05), L, 0.75, 0.1, 1); s.dye('brass', GOLD).box(-L / 2, 0.87, q * (w / 2 - 0.05), L, 0.03, 0.13, 1); } s.dye('wood', DARKWOOD, 2).box(0, -0.12, 0, 0.16, 1.35, w + 0.4, 0.8); s.dye('brass', GOLD); s.at(0.12, 0.3, 0, () => { s.rod([0, 0, -0.5], [0.16, 0, -0.42], 0.035, 0.035, 8); s.rod([0, 0, 0.5], [0.16, 0, 0.42], 0.035, 0.035, 8); s.rod([0.16, 0, -0.42], [0.16, 0, 0.42], 0.04, 0.04, 8); }); s.box(0.1, 0.62, 0, 0.03, 0.34, 1.3);
    // Cards nobody has asked for, packed in behind; and a runner to walk on.
    s.dye('cloth', [0.3, 0.045, 0.04]).box(-L / 2, 0.12, 0, L - 0.6, 0.015, 1.1, 1); for (let i = 0; i < 88; i++) for (const q of [-1, 1]) { const k = 0.44 + ((i * 7 + q) % 5) * 0.04, x = -0.6 - i * 0.272; s.dye('paper', [k, k * 0.88, k * 0.66]).at(x, 0.12, q * 1.18, () => s.box(0, 0, 0, 0.025, 0.42 + ((i * 13) % 7) * 0.02, 0.92, 2), 0, 0, 0.08 * Math.sin(i * 1.7)); }
    o.mesh(s, { move: true, parent: this.box }); this.box.position.set(D.x0, D.y - 0.12, D.z); o.group.add(this.box); yield;
    NAMES.map((_, i) => NAMES[(i * 5 + 7) % NAMES.length]!).forEach((name, i) => {
      const g = new THREE.Group(), side = i % 2 ? 1 : -1, x = -3 - Math.floor(i / 2) * 3.4; const c = o.sign(1.25, 0.62, (q, W, H) => { q.fillStyle = '#efe2c0'; q.fillRect(0, 0, W, H); q.strokeStyle = '#a33'; q.lineWidth = 2; q.beginPath(); q.moveTo(0, H * 0.3); q.lineTo(W, H * 0.3); q.stroke(); q.fillStyle = '#7a6a48'; q.font = `italic ${H * 0.16}px Georgia, serif`; q.fillText('It begins with…', W * 0.05, H * 0.2); q.fillStyle = '#1b1710'; q.textAlign = 'center'; q.font = `${H * 0.27}px Georgia, serif`; q.fillText(name, W / 2, H * 0.7, W * 0.94); }, { k: 0.62, px: 200, parent: g }); c.material.side = THREE.DoubleSide;
      g.position.set(x, 1.05, side * 1.2); this.box.add(g); this.cards.push({ name, mesh: g, x, side, t: 0, gone: false });
    }); yield;
    // The note that keeps itself up to date, on a stand by the gap in the rail.
    const t = o.stage(); t.set(-13.2, G, D.z + 3.2, () => { t.dye('brass', GOLD).lathe([[0.001, 0], [0.24, 0], [0.24, 0.03], [0.04, 0.07], [0.03, 1]], 14); t.at(0, 1, 0, () => { t.dye('wood', DARKWOOD, 1.8).box(0, 0, 0, 0.7, 0.04, 0.5); t.dye('paper', [0.6, 0.54, 0.4]).box(0, 0.045, 0, 0.5, 0.01, 0.36); }, Math.PI, 0.5); t.post(0, 0, 0, 0.25, 1); t.glow(0, 2, 0.3, 5, [6, 4.2, 2.2]); }); t.banker(-13.8, G + 0.0, D.z - 3.4, 1.57); o.mesh(t); this.solid.push(o.ground.box(D.x0 - 0.1, D.y - 0.2, D.z, 0.2, 0.2, w)); this.solid[0]!.off = true; const b = this.solid; b.push(o.ground.box(0, D.y - 0.12, D.z, L, 0.13, w), o.ground.box(0, D.y, D.z - w / 2 + 0.05, L, 0.85, 0.12), o.ground.box(0, D.y, D.z + w / 2 - 0.05, L, 0.85, 0.12), o.ground.box(D.x0 + L, D.y, D.z, 0.2, 1.1, w)); for (const q of b) q.off = true; if (o.has('card')) this.want = this.out = 1; this.place();
  }
  private get c() { return this.o.c; }
  private place() { const x = D.x0 + 0.2 + (D.long - 0.5) * smoothstep(0, 1, this.out); this.box.position.x = x; const on = this.out > 0.98; for (const [i, b] of this.solid.entries()) if (i) b.off = !on; this.solid.length > 4 && (this.solid[4]!.x = D.x0 + D.long - 0.4); }
  update(dt: number, f: V3 | null) {
    if (this.out !== this.want) { this.out = clamp(this.out + Math.sign(this.want - this.out) * dt / 2.6, 0, 1); this.place(); if (this.out === 1) { ping(this.o.d, 60, 0.5, 0.4, 'triangle'); this.c.shake(0.15); } }
    for (const k of this.cards) { const at = this.at(k), near = f && !k.gone && this.out > 0.9 ? smoothstep(3.2, 1.3, Math.hypot(at.x - f.x, at.z - f.z)) * (Math.abs(f.y - D.y) < 2.5 ? 1 : 0) : 0; k.mesh.position.y += ((k.gone ? -9 : 0.46 + near * 0.72) - k.mesh.position.y) * damp(7, dt); const yaw = f && near > 0 ? Math.atan2(f.x - at.x, f.z - at.z) : k.side > 0 ? Math.PI : 0; k.mesh.rotation.y += Math.atan2(Math.sin(yaw - k.mesh.rotation.y), Math.cos(yaw - k.mesh.rotation.y)) * damp(6, dt); if (k.t > 0) { k.t -= dt; k.mesh.rotation.z = Math.sin(k.t * 30) * 0.16 * k.t; } else k.mesh.rotation.z = 0; }
  }
  private at(k: Card) { return V(this.box.position.x + k.x, D.y, D.z + k.side * 1.2); }
  private known() { return (Object.keys(CLUES) as (keyof typeof CLUES)[]).filter((k) => this.c.has(k)); }
  private note() { const k = this.known(); this.o.page('What people remember about the clerk’s name', k.length ? `${k.map((q) => CLUES[q]).join('\n\n')}${k.length < 5 ? '\n\nThe others who work here may remember something more. Ask them.' : ''}` : 'Nothing yet.\n\nAsk the people who work in Gloves, Tempers, Words and Lost Causes, and the driver of the train. Each of them remembers something about it.'); }
  private take(k: Card) {
    const c = this.c; rustle(this.o.d, 0.2);
    this.o.busy = 0.4; c.talk.open({ name: 'The long drawer', title: 'Names', css: '#e8d8b0', line: `The card says “${k.name}”.`, options: [{ label: 'Take this one', pick: () => { c.talk.close(); if (k.name === THE_NAME) { c.done('card'); k.gone = true; c.audio.discover(); c.announce(k.name, 'The card is warm. Take it to the clerk', 5); } else { k.t = 1; ping(this.o.d, 220, 0.1, 0.3, 'triangle'); c.say(`Not ${k.name}`, this.why(k.name)); } } }, { label: 'Put it back', pick: () => c.talk.close() }] });
  }
  /** What gives a wrong one away, if they have been told enough to know. */
  private why(n: string) { const w = n.split(' '), t = (k: 'c1' | 'c2' | 'c3' | 'c4' | 'c5') => this.c.has(k); if (t('c1') && w[0]![0] !== w[1]![0]) return 'It slid out of your hand and back in. The two halves should begin with the same letter.'; if (t('c2') && /e/i.test(n)) return 'It slid out of your hand and back in. There should be no letter E.'; if (t('c4') && !/Brook|Rivers|Beck|Rill/.test(n)) return 'It slid out of your hand and back in. There should be running water in the second half.'; return 'It slid out of your hand and back into the drawer. The people in each department remember something about the name.'; }
  acts(f: V3): Act[] {
    if (f.y < G - 2 || f.y > 24 || f.x > 14) return []; const out: Act[] = [{ key: 'note', pos: V(-13.2, G, D.z + 3.2), reach: 1.7, label: 'Read the note', do: () => this.note() }]; if (!this.want) out.push({ key: 'drawer', pos: V(D.x0 - 0.8, G, D.z), reach: 2.6, label: 'Pull out the long drawer', do: () => { this.want = 1; drawer(this.o.d, 2.6); } });
    if (this.out === 1 && !this.c.has('card')) for (const k of this.cards) out.push({ key: `card-${k.name}`, pos: this.at(k), reach: 1.7, label: `Take the card: ${k.name}`, do: () => this.take(k) }); return out;
  }
  sights(f: V3): Sight[] { return f.y > G - 2 && f.y < 24 && Math.abs(f.x) < 15 && this.known().length < 5 && !this.c.has('card') ? [{ key: 'note', pos: V(-13.2, G + 1.6, D.z + 3.2), label: 'What people remember', sub: 'About the clerk’s name' }] : []; }
  mark(k: string): V3 | null { if (k !== 'drawer') return null; const f = this.c.feet; if (f && f.y > G - 2) return this.want ? V(this.box.position.x - 8, D.y + 1.4, D.z) : V(D.x0, G + 1, D.z); return V(-11, 2.2, f ? clamp(f.z, -31, 33) : 0); }
}

