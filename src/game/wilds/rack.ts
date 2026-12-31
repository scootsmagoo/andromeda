import * as THREE from 'three';
import type { Shot } from '../../render/ordnance';
import { WILD, WILD_BY, type WildId } from '../../universe/wilds';
import type { Wilds, WildBase } from './index';
import type { Gear, GearCtx, GearWork } from './kit';

const FOLDERS = import.meta.glob<{ default: Gear }>('./*/gear.ts');
/** How things stand with one piece of gear: the same shape as a `GiftState`. */
export interface GearState { id: WildId; full: number; wait: number; left: number; off: string | null }

/** What the player has brought back from wild space, and whichever of it is at work. */
export class Rack {
  /** At work now. */ private on = new Map<WildId, { w: GearWork; k: number }>();
  private waits = new Map<WildId, number>(); private got = new Map<WildId, Gear>(); private asked = new Set<WildId>();
  private c: GearCtx;
  constructor(base: WildBase, private wilds: Wilds) {
    const W = () => this.wilds, now = () => this.current;
    this.c = Object.create(base, Object.getOwnPropertyDescriptors({
      get foe() { return base.combat.foe; },
      has: (w: string) => W().has(now(), w), done: (w: string) => W().done(now(), w), undo: (w: string) => W().undo(now(), w), knows: (o: WildId, w: string) => W().has(o, w),
      best: (w: string) => W().best(now(), w), setBest: (w: string, n: number) => W().setBest(now(), w, n),
      harm: (f, damage, at) => { const p = at ?? f.pos.clone(); base.ord.onHit(f, damage, p, { by: 'player', side: base.me.side, kind: 'missile', pos: p.clone(), vel: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), damage, range: 1, speed: 1 } as Shot); },
    } satisfies Partial<GearCtx>)) as GearCtx;
  }
  private current: WildId = 'belt';
  get works(): GearWork[] { return [...this.on.values()].map((o) => o.w); }
  owned(): WildId[] { return WILD.filter((d) => this.wilds.has(d.id, 'gear') && FOLDERS[`./${d.id}/gear.ts`]).map((d) => d.id); }
  /** Has it to hand before it is wanted. */
  fetch(id: WildId) { if (this.asked.has(id)) return; this.asked.add(id); FOLDERS[`./${id}/gear.ts`]?.().then((m) => this.got.set(id, m.default)).catch((e) => { this.asked.delete(id); console.error(e); }); }
  state(id: WildId): GearState {
    const w = this.on.get(id), wait = this.waits.get(id) ?? 0, all = WILD_BY[id].gear.wait; this.fetch(id);
    return { id, full: 1 - wait / all, wait, left: w ? Math.max(0.01, w.w.left?.() ?? 0.01) : 0, off: this.c.flying ? (this.got.has(id) ? null : 'Not ready yet') : { landed: 'Take off first', pulse: 'Slow down first' }[this.c.flight.mode as string] ?? 'Wait until you are flying' };
  }
  /** Returns why not, or null if it has begun. */
  use(id: WildId): string | null {
    const s = this.state(id); if (s.off) return s.off; if (s.left) { const w = this.on.get(id)!.w; if (w.again) { this.current = id; w.again(); return null; } } if (s.left) return `${WILD_BY[id].gear.name} is already working`; if (s.wait > 0) return `${WILD_BY[id].gear.name} is ready in ${Math.ceil(s.wait)} seconds`;
    this.current = id; const w = this.got.get(id)!.start(this.c); if (typeof w === 'string') return w;
    this.on.set(id, { w, k: 1 }); this.waits.set(id, WILD_BY[id].gear.wait); return null;
  }
  /** Just won: ready at once. */
  fresh(id: WildId) { this.waits.delete(id); this.fetch(id); }
  recharge() { this.waits.clear(); }
  update(dt: number, inside: boolean) {
    for (const [id, t] of this.waits) if (!this.on.has(id)) { if (t - dt <= 0) this.waits.delete(id); else this.waits.set(id, t - dt); }
    if (inside) return;
    for (const [id, o] of [...this.on]) { this.current = id; let more = false; try { more = o.w.step(dt, this.c); } catch (e) { console.error(e); } if (!more) this.finish(id); }
  }
  private finish(id: WildId) { const o = this.on.get(id); this.on.delete(id); try { o?.w.end?.(); } catch (e) { console.error(e); } }
  /** Everything put away at once: the system is being left. */
  stop() { for (const id of [...this.on.keys()]) this.finish(id); }
}
