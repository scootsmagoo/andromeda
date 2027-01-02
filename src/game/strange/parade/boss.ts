import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import { glowMat } from '../../../render/strange/office-kit';
import type { Blow, Target } from '../../munitions';
import { crash, ping, puff, roar, thud } from '../office/sound';
import { emblem, GILT, INK, RED } from './build';
import { FAN_R, FANS, LECTERN, RING, STAGE } from './plan';
import type { Parade } from './realm';
import { TAUNTS, WORDS } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const FAN_HP = 240, HORN_HP = 620;
interface Leg { hip: V3; foot: V3; from: V3; to: V3; t: number; a: THREE.Mesh; b: THREE.Mesh }
interface Word { m: THREE.Mesh; p: V3; v: V3; on: boolean; age: number }

/** What he stands behind. It has been bulletproof for years, it has always had legs, and nobody has ever dared to interrupt before. */
export class Lectern {
  readonly root = new THREE.Group(); private legs: Leg[] = []; private words: Word[] = []; private ring: THREE.Mesh; private rung = { on: false, r: 0, hit: false, at: V() }; readonly marks: Target[] = [];
  /** 'still' at its place, 'jump' on the way down, 'fight', 'fall', and 'down'. */ state: 'still' | 'jump' | 'fight' | 'fall' | 'down' = 'still';
  fans = [FAN_HP, FAN_HP]; hp = HORN_HP; private pos = LECTERN.clone(); private high = 0; private yaw = 0; private t = 0; private say = 3; private shot = 2.5; private stomp = 7; private gust = 9; private blow = 0; private hit = 0; private told = 0; private sore = 0;
  constructor(private o: Parade) {
    const s = o.stage(); s.ink('wood', [0.05, 0.03, 0.028]).hexa([[-0.75, 0, 0.4], [0.75, 0, 0.4], [0.75, 0, -0.35], [-0.75, 0, -0.35], [-0.95, 1.15, 0.55], [0.95, 1.15, 0.55], [0.95, 1.02, -0.35], [-0.95, 1.02, -0.35]], 1); s.ink('brass', GILT); for (const q of [-1, 1]) { s.bar([q * 0.76, 0, 0.41], [q * 0.96, 1.16, 0.56], 0.05); s.rod([q * 0.55, 1.1, 0.3], [q * 0.35, 1.42, 0.3], 0.014, 0.014, 6); s.ball(q * 0.35, 1.45, 0.3, 0.05, 8); }
    s.box(0, 1.1, 0.56, 1.96, 0.07, 0.05); s.at(0, 0.6, 0.5, () => emblem(s, 0, 0, 0, 0.42, 1, 'plaster'), 0, 0.13);
    // Two horns, for people at the back.
    for (const q of [-1, 1]) s.at(q * 1.35, 0.55, 0.1, () => { s.ink('brass', GILT).at(0, 0, 0, () => s.lathe([[0.07, -0.5], [0.1, 0], [0.2, 0.3], [0.5, 0.62], [0.56, 0.64]], 20), 0, Math.PI / 2); s.ink('brass', INK).rod([-q * 0.5, 0, -0.1], [0, 0, -0.1], 0.06, 0.06, 6); });
    s.ink('brass', [0.12, 0.12, 0.13]).box(0, -0.16, -0.75, 1.9, 0.16, 2.5, 2); s.ink('brass', GILT); for (const q of [-1, 1]) { s.rod([q * 0.9, 0, -1.9], [q * 0.9, 0.95, -1.9], 0.03, 0.03, 6); s.bar([q * 0.9, 0.95, -1.9], [q * 0.9, 0.95, -0.35], 0.05); } s.bar([-0.9, 0.95, -1.9], [0.9, 0.95, -1.9], 0.05); s.ink('cloth', RED).quad([0.9, 0.05, -1.92], [-0.9, 0.05, -1.92], [-0.9, 0.9, -1.92], [0.9, 0.9, -1.92], 1);
    o.mesh(s, { move: true, parent: this.root }); o.group.add(this.root); this.root.position.copy(this.pos);
    const rod = o.stage(); rod.ink('brass', [0.16, 0.16, 0.18]).lathe([[0.001, 0], [0.13, 0.02], [0.1, 0.5], [0.13, 0.98], [0.001, 1]], 10); rod.ink('brass', GILT).lathe([[0.15, 0.94], [0.15, 1]], 10);
    for (const x of [-0.85, 0.85]) for (const z of [0.2, -1.7]) { const a = o.mesh(rod, { move: true }), b = o.mesh(rod, { move: true }); a.visible = b.visible = false; this.legs.push({ hip: V(x, -0.1, z), foot: V(), from: V(), to: V(), t: 1, a, b }); }
    for (let i = 0; i < 12; i++) { const m = o.sign(3.6, 1, (g, w, h) => { g.font = `900 ${h * 0.86}px "Barlow Semi Condensed", "Arial Narrow", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#140608'; g.lineWidth = h * 0.16; const W = WORDS[i % WORDS.length]!; g.strokeText(W, w / 2, h * 0.54, w * 0.94); g.fillStyle = '#ff3a2c'; g.fillText(W, w / 2, h * 0.54, w * 0.94); }, { px: 90, clear: true, k: 1.1 }); m.visible = false; this.words.push({ m, p: V(), v: V(), on: false, age: 0 }); }
    this.ring = new THREE.Mesh(o.keep(new THREE.CylinderGeometry(1, 1, 1, 80, 1, true)), o.keep(glowMat({}, 'varying vec2 vQ;', 'vQ = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v;', 'varying vec2 vQ;', 'float a = 1.0 - vQ.y; gl_FragColor = vec4(vec3(2.6, 0.35, 0.18) * a * a, 1.0);'))); this.ring.visible = false; this.ring.frustumCulled = false; o.fx.add(this.ring);
    FANS.forEach((p, i) => this.marks.push({ key: o.blades[i]!, mid: p.clone().setY(STAGE.y + FAN_R + 0.8), r: FAN_R * 0.86, dead: true, foe: true, blow: (b) => this.hurtFan(i, b) })); this.marks.push({ key: this.root, mid: V(), r: 1.5, dead: true, foe: true, blow: (b) => this.hurt(b) });
  }
  get on() { return this.state === 'jump' || this.state === 'fight' || this.state === 'fall'; }
  get shielded() { return this.fans.some((f) => f > 0); }
  get goal() { return { title: 'The Paramount', step: this.shielded ? `Break the two big fans on the stage: while they turn, they blow your shots away from him (${this.fans.filter((f) => f > 0).length} left)` : 'Shoot the lectern until it falls down. Jump over the red rings and keep out of the way of his words' }; }
  /** Where he stands: behind the lectern, wherever that has got to. */
  seat(out: V3) { return out.set(0, 0.02, -1.05).applyAxisAngle(UP, this.yaw).add(this.root.position); }
  get facing() { return this.yaw; }
  start() { if (this.state !== 'still') return; this.state = 'jump'; this.t = 0; this.fans = [FAN_HP, FAN_HP]; this.hp = HORN_HP; this.shot = 2.5; this.stomp = 7; this.gust = 6; this.sore = 0; for (const m of this.marks) m.dead = false; roar(this.o.d, 1.2); this.o.c.shake(0.6); this.o.c.announce('The Paramount', 'He has never been interrupted before', 4); this.legs.forEach((l) => { l.a.visible = l.b.visible = true; }); }
  /** Everything as it was. */
  rest() { this.state = 'still'; this.pos.copy(LECTERN); this.root.position.copy(LECTERN); this.root.rotation.set(0, 0, 0); this.yaw = 0; this.high = 0; this.rung.on = false; this.ring.visible = false; for (const w of this.words) { w.on = false; w.m.visible = false; } for (const l of this.legs) l.a.visible = l.b.visible = false; for (const m of this.marks) m.dead = true; this.fans = [FAN_HP, FAN_HP]; this.blow = 0; }
  private hurtFan(i: number, b: Blow) {
    if (this.state !== 'fight' || this.fans[i]! <= 0) return; this.fans[i]! -= b.damage; ping(this.o.d, 900 + Math.random() * 300, 0.08, 0.2, 'triangle'); if (this.fans[i]! > 0) return; this.marks[i]!.dead = true; crash(this.o.d, 0.4); thud(this.o.d, 1); this.o.c.shake(0.5); this.o.smoke(this.marks[i]!.mid, 9);
    this.o.shout('strutt', this.shielded ? TAUNTS[4]! : 'Both of them? I am BOILING! You will pay for this in SWEAT!'); if (!this.shielded) { this.blow = 0; this.o.c.announce('Both fans are broken', 'Your shots can reach him now', 3.5); }
  }
  private hurt(b: Blow) {
    if (this.state === 'jump') return; if (this.state !== 'fight') return;
    if (this.shielded) { puff(this.o.d, 1800, 0.12, 0.15); if ((this.told -= 1) < 0) { this.told = 14; this.o.c.say('The fans are blowing your shots away', 'Break the two big fans on the stage first.'); } return; }
    this.hp -= b.damage; this.hit = 1; ping(this.o.d, 260 + Math.random() * 80, 0.12, 0.25, 'square'); if (this.hp <= 0) { this.state = 'fall'; this.t = 0; for (const m of this.marks) m.dead = true; crash(this.o.d, 0.4); roar(this.o.d, 1); this.o.c.shake(1); this.o.smoke(this.root.position, 7); this.o.shout('strutt', 'The legs! Not the LEGS!'); }
  }
  private ouch(n: number) { const k = this.o.c.armed.kit; this.o.c.hurt(n); if (k.hull > 12.5 || k.shield > 0) { this.sore = 0; return; } if ((this.sore += n) < 30) return; this.sore = 0; k.hull = Math.max(k.hull, 70); this.o.fell(); }
  private v = V(); private w = V(); private q = new THREE.Quaternion(); private look = new THREE.Matrix4();
  private toss(f: V3, wide: number) { const w = this.words.find((x) => !x.on); if (!w) return; w.on = true; w.age = 0; w.p.set(0, 0.7, 1.4).applyAxisAngle(UP, this.yaw).add(this.root.position); w.v.set(f.x, f.y + 1.1, f.z).sub(w.p).normalize().applyAxisAngle(UP, wide).multiplyScalar(this.hp < HORN_HP / 2 ? 19 : 15.5); w.m.visible = true; puff(this.o.d, 500, 0.4, 0.3); ping(this.o.d, 150, 0.14, 0.25, 'sawtooth'); }
  update(dt: number, f: V3 | null) {
    const o = this.o, S = this.state; this.t += dt; this.hit = Math.max(0, this.hit - dt * 5);
    if (S === 'jump') { // Up, over the steps, and down in the road, with everything on.
      const k = clamp(this.t / 2.2, 0, 1), e = smoothstep(0, 1, k); this.pos.lerpVectors(LECTERN, this.v.set(0, 0, -30), e); this.pos.y = lerp(LECTERN.y, 0, e) + Math.sin(k * Math.PI) * 13; this.high = lerp(0, 3.4, smoothstep(0, 0.5, k)); this.root.position.copy(this.pos).setY(this.pos.y + this.high); this.plant(true); if (k >= 1) { this.state = 'fight'; this.t = 0; thud(o.d, 1.4); o.c.shake(1.1); this.ringOut(); }
    } else if (S === 'fight' && f) {
      const mad = !this.shielded, hurt = this.hp < HORN_HP / 2, to = this.v.set(f.x - this.pos.x, 0, f.z - this.pos.z), d = to.length(); to.divideScalar(Math.max(d, 0.01));
      const want = Math.atan2(to.x, to.z); this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * damp(2.6, dt);
      const go = d > 17 ? 1 : d < 9 ? -0.8 : 0, sp = mad ? (hurt ? 5.4 : 4.2) : 3, sw = Math.sin(this.t * 0.6) * (mad ? 2.6 : 1.6); this.pos.x = clamp(this.pos.x + (to.x * go * sp + to.z * sw) * dt, -RING.x + 4, RING.x - 4); this.pos.z = clamp(this.pos.z + (to.z * go * sp - to.x * sw) * dt, RING.z0, RING.z1); this.pos.y = 0;
      this.high += (3.1 + 0.25 * Math.sin(this.t * 4) - (this.stomp < 0.7 ? (0.7 - this.stomp) * -2.4 : 0) - this.high) * damp(7, dt); this.root.position.copy(this.pos).setY(this.high); this.root.rotation.set(Math.sin(this.t * 3.1) * 0.03, this.yaw, Math.sin(this.t * 2.3) * 0.04 + this.hit * 0.06); this.plant(false);
      if (!o.c.talk.isOpen) {
        if ((this.shot -= dt) < 0) { this.shot = hurt ? 1.05 : mad ? 1.5 : 2.1; this.toss(f, 0); if (mad) { this.toss(f, 0.2); this.toss(f, -0.2); } }
        if ((this.stomp -= dt) < 0) { this.stomp = hurt ? 4.4 : 6.2; this.ringOut(); }
        if (this.shielded) { if ((this.gust -= dt) < 0) { this.gust = 10; this.blow = 2.8; puff(o.d, 500, 0.8, 2.6, 0, 'bandpass', 900); o.c.say('The fans are on full', 'Get behind a flagpole or hold your ground.'); } }
        if ((this.say -= dt) < 0) { this.say = 7 + Math.random() * 4; o.shout('strutt', TAUNTS[Math.floor(Math.random() * 4)]!); }
      }
      if (this.blow > 0) { this.blow -= dt; const lee = [...Array(9)].some((_, i) => [-15, 15].some((x) => Math.abs(f.x - x) < 1.6 && f.z - (-40 + i * 20.5) > 0 && f.z - (-40 + i * 20.5) < 4)); if (!lee && f.y < 6) o.c.shove(V(0, 0, 15 * dt), 0); }
      if (d < 2.6 && f.y < 2.4) { this.ouch(16); o.c.shove(V(to.x * 9, 4, to.z * 9), 0.4); }
    } else if (S === 'fall') { const k = clamp(this.t / 1.6, 0, 1); this.high = lerp(this.high, 0.25, damp(4, dt)); this.root.position.copy(this.pos).setY(this.high); this.root.rotation.x = 0.32 * k; this.root.rotation.z = 0.2 * k; this.plant(false, k); if (k >= 1) { this.state = 'down'; thud(o.d, 1); o.c.shake(0.5); o.felled(this.pos, this.yaw); } }
    else if (S === 'still') this.root.position.copy(LECTERN);
    this.marks[2]!.mid.copy(this.root.position).addScaledVector(UP, 0.7);
    // A ring in the road: over it, not through it.
    const R = this.rung; if (R.on) { const was = R.r; R.r += dt * 15; if (f) { const d = Math.hypot(f.x - R.at.x, f.z - R.at.z); if (!R.hit && d > was - 0.3 && d < R.r + 0.3 && f.y < 0.75) { R.hit = true; this.ouch(20); o.c.shove(V(((f.x - R.at.x) / Math.max(d, 1)) * 8, 4.5, ((f.z - R.at.z) / Math.max(d, 1)) * 8), 0.4); } } if (R.r > 44) R.on = false; this.ring.visible = R.on; this.ring.position.copy(R.at).setY(0.5); this.ring.scale.set(R.r, 1, R.r); }
    o.toLocal(o.c.cam, this.w); for (const w of this.words) if (w.on) { w.age += dt; w.p.addScaledVector(w.v, dt); w.m.position.copy(w.p); w.m.quaternion.setFromRotationMatrix(this.look.lookAt(this.w, w.p, UP)); w.m.scale.setScalar(0.5 + 0.5 * smoothstep(0, 0.3, w.age)); if (f && Math.hypot(w.p.x - f.x, w.p.z - f.z) < 1.1 && w.p.y > f.y - 0.3 && w.p.y < f.y + 2.4) { this.ouch(12); o.c.shake(0.35); thud(o.d, 0.6); w.on = false; } else if (w.age > 5 || w.p.y < 0) { w.on = false; if (w.p.y < 0.1) thud(o.d, 0.2); } if (!w.on) w.m.visible = false; }
  }
  private ringOut() { const R = this.rung; R.on = true; R.r = 1.5; R.hit = false; R.at.copy(this.pos).setY(0); thud(this.o.d, 1.2); this.o.c.shake(0.6); }
  /** Four legs, each put down where it will be wanted. */
  private plant(air: boolean, slack = 0) {
    this.legs.forEach((l, i) => {
      const hip = this.v.copy(l.hip).applyAxisAngle(UP, this.yaw).add(this.root.position), out = this.w.set(l.hip.x * 2.1, 0, (l.hip.z + 0.75) * 1.9 - 0.75).applyAxisAngle(UP, this.yaw).add(this.pos); out.y = air ? this.pos.y : 0;
      if (air) l.foot.copy(out); else { if (l.t >= 1 && l.foot.distanceTo(out) > 0.9 && this.legs.every((x, j) => x.t >= 1 || (i + j) % 3 === 0)) { l.from.copy(l.foot); l.to.copy(out).lerp(l.foot, -0.35); l.t = 0; } if (l.t < 1) { l.t = Math.min(1, l.t + this.o.c.dt * 6); l.foot.lerpVectors(l.from, l.to, l.t); l.foot.y = Math.sin(l.t * Math.PI) * 0.8; if (l.t >= 1) thud(this.o.d, 0.16); } }
      const knee = V().addVectors(hip, l.foot).multiplyScalar(0.5).add(V(l.hip.x, 0, l.hip.z + 0.75).applyAxisAngle(UP, this.yaw).multiplyScalar(0.9)); knee.y = Math.max(hip.y, l.foot.y) + 0.35 - slack * 0.6; this.span(l.a, knee, hip); this.span(l.b, l.foot, knee);
    });
  }
  private span(m: THREE.Mesh, a: V3, b: V3) { const d = b.clone().sub(a), l = d.length(); m.position.copy(a); m.quaternion.copy(this.q.setFromUnitVectors(UP, d.divideScalar(Math.max(l, 0.01)))); m.scale.set(1, l, 1); }
}
