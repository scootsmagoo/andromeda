import * as THREE from 'three';
import { Rng, hash32 } from '../core/rng';
import type { Contact } from '../render/traffic';
import { SKILL } from '../render/traffic-war';
import { Salvage, type Can } from '../render/salvage';
import type { Body } from '../render/ordnance';
import type { World } from '../render/world';
import { fmtDist } from '../ui/dom';
import type { Marker } from '../ui/hud';
import type { SightView } from '../ui/gunsight';
import type { Audio } from './audio';
import type { Combat, Foe } from './combat';
import { cr, type Dealings } from './dealings';
import type { Pack } from './pack';
import { SPOIL_LOOK, spoils, type Spoil } from './spoils';

/**
 * What the game itself has to do about a fight: tell the sights what to draw, spill canisters out of the
 * beaten and hand over what is in them, and put a word to how somebody feels about being aimed at.
 */
const V = () => new THREE.Vector3(), a = V(), nose = V();

export class Gunnery {
  readonly salvage: Salvage<Spoil>;
  private spilled = 0;
  constructor(private world: World, private combat: Combat, private deals: Dealings, private pack: Pack, private audio: Audio, private toast: (t: string, s: string) => void) { this.salvage = new Salvage<Spoil>(world); }

  /** Lets go of whatever they were carrying, once they have finished coming apart. */
  spill(v: Contact) {
    const f = this.deals.fitout, st = this.deals.stats, rng = new Rng(hash32(v.id.length * 7919 + v.id.charCodeAt(v.id.length - 1), ++this.spilled, Math.floor(this.deals.p.clock)));
    for (const s of spoils(rng, v.cls, v.skill ?? 1, { missiles: f.missiles < st.missiles * 0.6, hull: f.hull < 0.6 })) this.salvage.drop(v.pos, v.vel, s, SPOIL_LOOK[s.kind].label, SPOIL_LOOK[s.kind].css, v.adrift ? 0.2 : (v.spun ?? 0) + 0.25);
  }
  /** Reels in what is near. `ship` is whoever is doing the scooping, or null for nobody. */
  update(dt: number, time: number, ship: Body | null, room: number) {
    const got = this.salvage.update(dt, time, ship?.pos ?? null, ship?.vel ?? a.set(0, 0, 0), room, this.combat.ord);
    for (const c of got) { const said = this.take(c.load); this.audio.scoop(); this.toast(c.label, said); }
  }
  private take(s: Spoil): string {
    const f = this.deals.fitout, most = this.deals.stats.missiles;
    if (s.kind === 'money') { this.deals.earn(s.n); return `Picked up ${cr(s.n)}`; }
    if (s.kind === 'things') return this.pack.loot(s.loot);
    if (s.kind === 'goods') { const got = this.deals.salvage(s.size); if (got) return `${got[0]!.toUpperCase()}${got.slice(1)}, into the hold`; this.deals.earn(60); return `Hold is full, so the cargo was sold for ${cr(60)}`; }
    if (s.kind === 'missiles') { const n = Math.max(0, Math.min(s.n, most - f.missiles)); if (!n) { this.deals.earn(40 * s.n); return `Missile rack is full, so they were sold for ${cr(40 * s.n)}`; } f.missiles += n; return `Picked up ${n} ${n === 1 ? 'missile' : 'missiles'}`; }
    const k = Math.min(1 - f.hull, s.k); if (k < 0.01) { this.deals.earn(50); return `Hull is full, so the plating was sold for ${cr(50)}`; } f.hull += k; return `Hull repaired by ${Math.round(k * 100)}%`;
  }
  /** How fast it is wise to go with canisters about, m/s: slow near one, slower still with one dead ahead, and never so fast that one being reeled in is left behind. */
  pull(pos: THREE.Vector3, look: THREE.Vector3): number {
    let top = Infinity;
    for (const c of this.salvage.cans) { if (c.caught) { top = Math.min(top, 420); continue; } const d = a.copy(c.pos).sub(pos).length(); top = Math.min(top, a.dot(look) > d * 0.93 ? 260 + Math.max(0, d - 900) * 0.35 : 420 + Math.max(0, d - 2500) * 0.6); }
    return top;
  }
  marks(out: Marker[], from: THREE.Vector3) {
    const near = this.salvage.cans.map((c) => ({ c, d: c.pos.distanceTo(from) })).filter((x) => x.d < 25e3).sort((x, y) => x.d - y.d).slice(0, 9);
    near.forEach(({ c, d }, i) => { if (!c.caught && c.t > 0.3) out.push({ key: (c as Can).id, pos: c.pos, label: i < 3 ? c.label : '', sub: i < 3 ? fmtDist(d) : '', kind: 'can', edge: !i }); });
  }
  /** In a fight the places round about lose their names, and whatever the sights are on is drawn once, not twice. */
  quiet(marks: Marker[], from: THREE.Vector3, look: THREE.Vector3, flying: boolean) {
    const C = this.combat, hot = C.threat < 9000 || C.inbound.length > 0, aim = flying && !!C.foe && (hot || C.lock.k > 0);
    if (!hot && !aim) return;
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i]!, ahead = a.copy(m.pos).sub(from).normalize().dot(look) > 0.8;
      if (m.key === 'foe') { if (aim && ahead) marks.splice(i, 1); }
      else if (hot ? m.kind === '' || m.kind === 'moon' || m.kind === 'poi' || m.kind === 'site' || m.kind === 'job' || m.kind === 'doom' : ahead && (m.kind === '' || m.kind === 'poi' || m.kind === 'site')) marks.splice(i, 1);
      else if (m.kind === 'target' && (hot || ahead)) m.label = m.sub = '';
    }
  }
  /** One word for how they feel, and a colour for it. */
  mood(o: Foe): { mood: string; css: string } {
    if (o.adrift) return { mood: 'Adrift', css: '#b9b4aa' };
    if (o.hostile) return { mood: 'Hostile', css: '#ff6a4d' };
    const n = o.side >= 0 ? this.deals.p.standing[o.side] ?? 0 : 0;
    return n > 20 ? { mood: 'Friendly', css: '#8fe0a0' } : n < -20 ? { mood: 'Wary', css: '#f2b266' } : { mood: 'Neutral', css: '#d9d4c8' };
  }
  skill(o: Foe) { return o.hostile && o.skill !== undefined && SKILL[o.skill as 0]?.word || ''; }

  private view = { hit: { k: 0, shield: false, last: false } } as SightView;
  /** Everything the sights need. `arms` false from a chair on somebody else's bridge, where the guns are not on the nose. */
  sight(time: number, foe: Foe | null, own: { pos: THREE.Vector3; quat: THREE.Quaternion } | null): SightView {
    const C = this.combat, v = this.view, st = this.deals.stats, f = this.deals.fitout, L = C.lock;
    v.cam = this.world.camera; v.eye = this.world.camPos; v.time = time;
    v.nose = own ? nose.set(0, 0, -1).applyQuaternion(own.quat).multiplyScalar(C.focus).add(own.pos) : null;
    v.foe = foe ? { pos: foe.pos, radius: foe.radius, hostile: foe.hostile, css: C.tint(foe.side) } : null;
    v.lock = foe && !foe.adrift && (foe.hostile || L.k > 0 || L.state === 'locking' || C.held) ? L : null;
    v.lead = own && C.leads && foe && foe.pos.distanceTo(own.pos) < 5000 ? C.lead : null;
    v.onIt = !!own && C.onIt; v.inReach = C.inReach || !own;
    v.hit.k = C.hitK; v.hit.shield = C.hitShield; v.hit.last = C.hitLast;
    v.note = C.note; v.painted = C.painted; v.inbound = C.inbound; v.blows = own ? C.blows : [];
    v.arms = own && (C.busy || C.threat < 20e3 || (foe && C.held)) ? { energy: C.energy / st.energy, missiles: f.missiles, most: st.missiles, print: C.print, ready: C.reloading <= 0, flares: C.flares, flareMost: C.flareMost } : null;
    return v;
  }
}
