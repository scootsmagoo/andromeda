import * as THREE from 'three';
import { TAU, clamp, smoothstep } from '../../../core/math';
import { SEGS } from '../../../render/wilds/nova-town';
import { lookQuat } from '../../flight';
import { HOOP, JOBS, LEGS, at, type Job } from './plan';
import { CSS, HOME } from './words';
import { BLUE, BOATS_N, GOLD, V, type Nova, type Sight, type V3 } from './index';

const a = V(), b = V(), d = V(), UP = V(0, 1, 0), q0 = new THREE.Quaternion(), BEAT = 1.15, FIRST = -1.15;
const SPOT: Record<Job, number> = { boats: 0, tow: 1, herd: 2, bus: 3, keep: 4 };
/** Once it is a cloud with something very small and very bright in the middle. They have started on another hoop: it is a little longer every time anybody comes back to look. */
export class After {
  pulse = 0; private t = 0; private built = 30; private marks = Array.from({ length: 7 }, () => V()); private counted = false; private i = 0; readonly lampAt = at(0.21, 15.1e3);
  constructor(private n: Nova) {}
  /** Everything where it is now. */
  lay() {
    const n = this.n, c = n.c, seen = c.best('seen') ?? 0; this.built = Math.min(SEGS, 30 + Math.round(seen) * 6); n.standing = false; n.star.seen = false; for (const l of [n.long, n.shields]) l.mesh.visible = false; n.hoop.mesh.visible = n.stilts.mesh.visible = true; n.moons(false); n.sail.hide(0);
    for (let i = 0; i < SEGS; i++) { if (i >= this.built) { n.hoop.hide(i); continue; } const w = FIRST + (i / SEGS) * TAU; n.hoop.put(i, at(w, HOOP, 0, a), q0.setFromAxisAngle(UP, -w)); n.hoop.look(i, 1, 1, (i * 0.37) % 1, 0); }
    n.isles.forEach((t, i) => { const w = -0.84 + i * 0.44; at(w, HOOP + LEGS, 0, t.p); t.how = 'out'; t.burn = 0; t.v.set(0, 0, 0); t.hurt = i === 1 ? 0.35 : 0; a.copy(t.p).normalize(); t.q.setFromUnitVectors(UP, a).multiply(q0.setFromAxisAngle(UP, i * 1.3)); n.stilts.put(i, b.copy(a).multiplyScalar(HOOP), t.q); n.stilts.look(i, 1, 1, i * 0.2, 0); }); for (let i = 0; i < 7; i++) n.pods.hide(i); n.placeLamp(this.lampAt, 1);
  }
  settle() { const n = this.n, c = n.c; this.lay(); n.burst.cloud.mesh.visible = true; if (!this.counted) { this.counted = true; c.setBest('seen', (c.best('seen') ?? 0) + 1); } }
  update(dt: number) {
    const n = this.n, G = n.glints, T = (this.t += dt); this.pulse *= Math.exp(-dt * 5); if (T % BEAT < dt) { this.pulse = 1; if (n.far < 30e3) n.noise.chirp(); } n.burst.n.uBeat.value = this.pulse; if (n.stage !== 'after') { this.folk(T); return; }
    // Two long thin beams go round from it, faster than it ever used to do anything.
    for (const s of [-1, 1]) { const w = T * 0.9; a.set(Math.cos(w) * 0.9 * s, 0.42 * s, Math.sin(w) * 0.9 * s); G.line(b.copy(a).multiplyScalar(34e3), d.copy(a).multiplyScalar(200), 90, [0.5, 0.7, 1], 0.16 + 0.1 * this.pulse, 1); } this.folk(T);
  }
  private folk(T: number) {
    const n = this.n, G = n.glints; a.set(0, 82, 0).applyQuaternion(n.lampQ).add(n.lampP); G.glare(a, 130, GOLD, 2.2); for (const s of [-1, 1]) { const w = T * 0.7; d.set(Math.cos(w) * s, 0.05, Math.sin(w) * s).applyQuaternion(n.lampQ); G.line(b.copy(a).addScaledVector(d, 5200), a, 42, GOLD, 0.55, 1); }
    for (let i = 0; i < 12; i++) { const w = FIRST + (i / 12) * (this.built / SEGS) * TAU, on = (T * 0.7 + i / 6) % 1; G.glare(at(w, HOOP + 40, 170, b), 60, GOLD, 0.4 + 1.3 * Math.max(0, 1 - on * 5)); } if (this.built < SEGS) { at(FIRST + ((this.built - 0.5) / SEGS) * TAU, HOOP, 0, b); if (Math.sin(T * 31) * Math.sin(T * 7.3) > 0.1) G.glare(b, 190, [0.7, 0.85, 1], 3.4); }
    for (let i = 0; i < BOATS_N; i++) { const s = i % 2 ? 1 : -1, w = -0.9 + (((T * 0.006 * s + i * 0.137) % 1) + 1) % 1 * 1.9, r = HOOP + 1500 + ((i * 7) % 6) * 330, y = ((i * 5) % 7 - 3) * 190; at(w, r, y + 40 * Math.sin(T * 0.4 + i), a); at(w + 0.01 * s, r, y, b).sub(a).normalize(); n.placeBoat(i, a, b.clone(), UP, 0.8); }
    // Number 9 has a longer way round these days.
    { const u = (T * 0.012) % 2, w = -0.84 + 1.76 * (u > 1 ? 2 - u : u), s = u > 1 ? -1 : 1; at(w, HOOP + LEGS + 560, 120, a); at(w + 0.02 * s, HOOP + LEGS + 560, 120, b).sub(a).normalize(); n.bus.put(0, a, lookQuat(b, d.copy(a).normalize(), q0), 1.4); n.bus.look(0, 1, 1, 0.3, 0); G.glare(d.copy(a).addScaledVector(b, -50), 44, BLUE, 1.6); }
    n.ferries.put(0, n.ferry, n.ferryQ, 9); n.ferries.put(1, b.copy(n.ferry).add(a.set(1300, 900, -1500)), n.ferryQ, 7); G.glare(b.copy(n.ferry).add(a.set(0, 190, 0)), 120, [0.4, 1, 0.55], T % 1.4 < 0.5 ? 2 : 0.3);
  }
  /** Who there is to call up from here. */
  private who(): 'ferry' | 'pells' | Job | null { const n = this.n, me = n.me; if (me.distanceTo(n.lampP) < 2600) return 'pells'; if (me.distanceTo(n.ferry) < 2600) return 'ferry'; for (const j of JOBS) if (me.distanceTo(n.isles[SPOT[j]]!.p) < 1700) return j; return null; }
  act() { const w = this.who(); return w ? { label: w === 'pells' ? 'Call the lamp house' : w === 'ferry' ? 'Call the harbour' : `Call ${HOME.town[w][0]}`, do: () => this.talk(w) } : null; }
  private talk(w: 'ferry' | 'pells' | Job) {
    const n = this.n, c = n.c, bye = { label: 'Goodbye', pick: () => c.talk.close() }; n.noise.chatter(w === 'pells' || w === 'ferry'); if (w === 'ferry') {
      const best = c.best('run'); c.talk.open({ name: HOME.dot.name, title: HOME.dot.title, css: CSS, radio: true, line: HOME.dot.line[this.i++ % 2]!, options: [{ label: 'Fly the escape again', note: best ? `Your best is ${best.toFixed(1)} seconds` : 'Against the clock', pick: () => { c.talk.close(); n.stage = 'run'; n.escape.begin(true); } }, bye] }); return; }
    if (w === 'pells') { c.done('visited'); const P = HOME.pells, why = ['book', 'lamp', 'hand'].find((k) => c.has(`why-${k}`)) ?? 'lamp', menu = (line: string, left: readonly number[]) => c.talk.open({ name: P.name, title: P.title, css: CSS, radio: true, line, options: [...left.map((i) => ({ label: P.ask[i]!.q, pick: () => menu(P.ask[i]!.a, left.filter((k) => k !== i)) })), bye] }); menu(P.line[why]!, [0, 1]); return; }
    const [town, name, line] = HOME.town[w]; c.talk.open({ name, title: town, css: CSS, radio: true, line, options: [bye] });
  }
  goal() { return this.n.c.has('visited') || this.n.far > 70e3 ? null : { title: 'A new light', step: 'Call in on the lamp house' }; }
  sights(l: Sight[]) { const n = this.n, c = n.c; if (n.far > 70e3) return; l.push({ key: 'wild:nova-lamp', pos: n.world(n.lampP, this.marks[0]), label: 'The lamp house', css: '#ffe0a8', edge: !c.has('visited') }, { key: 'wild:nova-harbour', pos: n.world(n.ferry, this.marks[1]), label: 'Harbour', sub: 'Fly the escape again', css: '#8fffb0' }); for (const j of JOBS) { const t = n.isles[SPOT[j]]!; if (t.p.distanceTo(n.me) < 9000) l.push({ key: `wild:nova-home-${j}`, pos: n.world(t.p, this.marks[2 + SPOT[j]]), label: HOME.town[j][0], css: '#ffd08a' }); } }
  gap(l: V3) { const n = this.n, r = l.length(); let g = r - 420; if (r > 50e3) return g; const w = (Math.atan2(l.z, l.x) - FIRST + TAU * 2) % TAU; if (w < (this.built / SEGS) * TAU) g = Math.min(g, Math.hypot(Math.max(Math.abs(Math.hypot(l.x, l.z) - HOOP) - 34, 0), Math.max(Math.abs(l.y) - 150, 0))); for (const t of n.isles) g = Math.min(g, n.deck(t, l)); return Math.min(g, a.copy(l).sub(n.lampP).length() - 105, a.copy(l).sub(n.ferry).length() - 150); }
  limit(p: V3) { const r = p.distanceTo(this.n.c.at); return clamp(260 + 0.16 * Math.abs(r - HOOP - 900) + 500 * smoothstep(3e3, 9e3, r), 380, 1500); }
}
