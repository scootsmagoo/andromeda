import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import { SUN_R, near, R } from './plan';
import type { Core, Goal, Sight } from './jobs';
import { HALFWAY, NEARLY, PULL } from './words';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), d = V(), home = V();
const COLLAR = SUN_R * 1.42 + 330, ROPE = 2900, EVERY = 4.6, OPEN = 1.5;

/** Everybody on the Hoop with anything that flies, and one sun. */
export class Pull {
  on = false; readonly v = V(); /** Which ring on the collar. */ eye = 0; private beat = 3; private open = 0; private hit = false; private from = 1; private said = 0; heaves = 0; caught = false; private held = false;
  constructor(private k: Core) {}
  get sun() { return this.k.ring.L.sun; }
  get busy() { return true; }
  ring(i: number, out: V3) { const s = this.k.ring.sun; return out.copy(s.eyes[i]!).applyAxisAngle(d.set(0, 1, 0), s.cage.rotation.y).add(this.sun); }
  nearest(p: V3) { let w = 0, n = 1e12; for (let i = 0; i < 8; i++) { const q = this.ring(i, a).distanceTo(p); if (q < n) { n = q; w = i; } } return w; }
  act() { if (this.caught) return null; if (this.on) return { label: 'Let go', do: () => { this.on = false; } }; const i = this.nearest(this.k.p); return this.ring(i, a).distanceTo(this.k.p) < 5200 ? { label: 'Tie on to the sun', do: () => { this.on = true; this.eye = i; this.from = Math.max(1, this.sun.length()); this.beat = 2; this.k.snd.s.tone(240, 480, 0.3, 0.3, { wet: 0.4 }); this.k.c.shake(0.3); if (!this.said) { this.said = 1; this.k.tell(PULL, true); } } } : null; }
  /** Moves the sun, and the ship that is tied to it. */
  update(dt: number) {
    const k = this.k, s = this.sun, c = k.c, far = s.length(); if (this.caught) { s.multiplyScalar(Math.exp(-dt * 1.1)); return; }
    if (!this.on) { this.v.multiplyScalar(Math.exp(-dt * 0.8)); const q = s.length(); if (q < 46e3) this.v.addScaledVector(a.set(1, 0.05, 0), 26 * dt); s.addScaledVector(this.v, dt); return; }
    home.copy(s).multiplyScalar(-1 / far); const way = b.copy(k.p).sub(s), l = way.length(); way.multiplyScalar(1 / l); const own = c.flight.throttle > 0.08 ? Math.max(0, way.dot(home)) : 0;
    // Somebody shouts, and everybody pulls. Whoever pulls with them is worth a good many.
    this.beat -= dt; if (this.beat <= 0 && !this.open) { this.open = OPEN; this.hit = false; k.snd.heave(); c.shout('Everybody', 'Heave!'); } const down = c.input.held('ShiftLeft', 'ShiftRight') || c.flight.boost > 0.6, press = down && !this.held; this.held = down;
    if (this.open > 0) { if (!this.hit && press) { this.hit = true; this.heaves++; this.v.addScaledVector(home, 70 + 90 * own); c.shake(0.5); k.snd.hoop(this.heaves % 10); k.snd.s.air(90, 300, 0.7, 0.7); } if ((this.open -= dt) <= 0) { this.open = 0; this.beat = EVERY - OPEN; if (!this.hit) this.v.addScaledVector(home, 30); } }
    this.v.addScaledVector(home, (11 + 15 * own) * dt).addScaledVector(way, 7 * own * dt); const side = d.copy(this.v).addScaledVector(home, -this.v.dot(home)); this.v.addScaledVector(side, -damp(0.5, dt)).multiplyScalar(Math.exp(-dt * 0.055)); const top = 160 + far * 0.055; if (this.v.length() > top) this.v.setLength(Math.max(top, this.v.length() * Math.exp(-dt * 1.6))); s.addScaledVector(this.v, dt);
    // The ship goes with it, and no further from it than the rope.
    const f = c.flight; f.pos.add(k.ring.dirWorld(a.copy(this.v).multiplyScalar(dt), a)); const most = COLLAR + ROPE; if (l > most) { f.pos.addScaledVector(k.ring.dirWorld(a.copy(way), a), -(l - most) * damp(6, dt)); const out = f.vel.dot(a); if (out > 0) f.vel.addScaledVector(a, -out * damp(8, dt)); }
    // The knot goes round the collar after whoever is pulling.
    const e = this.nearest(k.p); if (e !== this.eye && this.ring(e, a).distanceTo(k.p) < this.ring(this.eye, a).distanceTo(k.p) - 900) this.eye = e;
    const done = 1 - far / this.from; if (this.said === 1 && done > 0.45) { this.said = 2; k.tell(HALFWAY); } if (this.said === 2 && far < 11e3) { this.said = 3; k.tell(NEARLY, true); } if (far < 1500) { this.caught = true; this.on = false; }
  }
  /** Where the others pull from, by number: a fan of them on the side toward the middle. */
  post(i: number, n: number, t: number, out: V3) { const s = this.sun, l = Math.max(1, s.length()); home.copy(s).multiplyScalar(-1 / l); const u = d.set(0, 1, 0).cross(home); if (u.lengthSq() < 0.01) u.set(1, 0, 0); u.normalize(); const w = a.crossVectors(home, u), q = i * 2.39996 + 0.4, r = 520 + Math.sqrt((i + 0.5) / n) * 2500; return out.copy(s).addScaledVector(home, COLLAR + ROPE + 750 + ((i * 37) % 11) * 190 + (this.open ? 150 : 0)).addScaledVector(u, Math.cos(q) * r + Math.sin(t * 0.4 + i) * 90).addScaledVector(w, Math.sin(q) * r * 0.75 + Math.cos(t * 0.5 + i * 2) * 70); }
  limit() { return this.on ? 700 : Infinity; }
  prompts(): [string, string][] { return this.on ? [['Shift', this.open ? 'Heave now' : 'Heave, when they shout']] : []; }
  goal(): Goal { const km = (this.sun.length() / 1000).toFixed(0); return this.caught ? { title: 'The sun', step: 'The engines have it' } : this.on ? { title: 'The sun', step: `Pull toward the middle. Press Shift when they shout heave. ${km} km to go` } : { title: 'The sun', step: 'Fly to one of the rings on the collar round the sun, and press L to tie on' }; }
  sights(out: Sight[]) { const r = this.k.ring; if (this.caught) return; if (this.on) out.push({ key: 'wild:ring-mid', pos: r.toWorld(d.set(0, 0, 0), V()), label: 'The middle', sub: this.k.km(d.set(0, 0, 0)), css: '#f2b96b', edge: true }); else { const i = this.nearest(this.k.p); out.push({ key: 'wild:ring-eye', pos: r.toWorld(this.ring(i, a), V()), label: 'A ring on the collar', sub: this.k.km(a), css: '#8fd0ff', edge: true }); } }
}
void clamp; void smoothstep; void near; void R;
