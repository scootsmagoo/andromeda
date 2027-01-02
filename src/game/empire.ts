import { HUSH } from './hush';
import * as THREE from 'three';
import { DOMINION } from '../universe/civ';
import { AIRWAVES, BROADCAST, EVERY, FEE, FREED, LEAVING, STRUTT, UNDER, type Fall, type FansSave, type Post } from '../universe/paramount';
import type { Traffic } from '../render/traffic';
import type { Dealings } from './dealings';
import type { War } from './war';

export interface EmpireHooks {
  fans(): FansSave; /** What has been done at the parade. */ parade(): readonly string[] | undefined;
  /** Whether he has been put out of his palace on Venar Prime. */ ousted?(): boolean;
  /** Whose space the player is in, or -1. */ whose(): number;
  /** Free to listen: nothing on fire, nobody talking. */ quiet(): boolean;
  shout(name: string, line: string): void; say(title: string, sub?: string, bad?: boolean): void;
  /** In the ship and flying about, for somebody to come after. */ loose(): { pos: THREE.Vector3; traffic: Traffic } | null;
  store(): void;
}
/** The Paramount's side of things while the player is elsewhere: his voice on the air, his page and what it charges, and what changes when he has gone. */
export class Empire {
  private wait = 25; private n = 0; private tick = 0;
  constructor(private deals: Dealings, private war: War, private on: EmpireHooks) {}
  get fell(): Fall | null { const s = this.on.parade() ?? []; return s.includes('killed') ? 'killed' : s.includes('beaten') ? 'beaten' : s.includes('laughed') || this.on.ousted?.() ? 'laughed' : null; }
  get since() { return this.war.w.fell ?? 0; }
  get joined() { return !!this.on.parade()?.includes('joined'); }
  get save() { return this.on.fans(); }
  get now() { return this.deals.p.clock; }

  /** What somebody in one of his towns says instead of talking about the weather, or null. */
  local(faction: number, id: number, times: number): string | null {
    if (faction !== DOMINION || (id + times) % 5 > 2) return null; const l = this.fell ? FREED : UNDER; return l[(id * 7 + times * 3) % l.length]!;
  }

  // ---- The page

  private spend(n: number) { if (this.short(n)) return false; this.deals.earn(-n); return true; }
  subscribe(): string | null {
    const F = this.save; if (F.on) return null; if (!this.spend(FEE)) return `A subscription costs ${FEE} credits`;
    F.on = true; F.due = this.now + EVERY; delete F.chase; this.on.store(); return null;
  }
  /** `pay` settles up on the way out. Otherwise somebody will be sent. */
  leave(pay: boolean): string | null {
    const F = this.save; if (pay && !this.spend(LEAVING)) return `Leaving costs ${LEAVING} credits`;
    F.on = false; F.quit++; if (!pay) { F.chase = this.now + 20; this.deals.regard(DOMINION, -8); } this.on.store(); return null;
  }
  /** Why something cannot be paid for, or null. */
  short(n: number): string | null { return this.deals.p.credits >= n ? null : 'You do not have enough credits'; }
  buy(p: Post): string | null { const F = this.save; if (F.paid.includes(p.id)) return null; if (!this.spend(p.dear ?? 0)) return `This post costs ${p.dear} credits`; F.paid.push(p.id); this.on.store(); return null; }

  update(dt: number) {
    if ((this.tick += dt) < 0.5) return; const s = this.tick, F = this.save, fell = this.fell; this.tick = 0;
    if (fell && this.war.w.fell === undefined) { this.war.w.fell = this.now; F.on = false; delete F.chase; this.on.store(); }
    if (F.on && this.now > F.due) { if (this.spend(FEE)) { F.due = this.now + EVERY; this.on.say('StrictlyFans', `Your subscription has renewed for ${FEE} credits.`); } else { F.on = false; F.chase = this.now + 40; this.on.say('StrictlyFans', 'You could not pay for your subscription, so it has ended.', true); } this.on.store(); }
    if (F.chase && this.now > F.chase && !fell) { const at = this.on.quiet() ? this.on.loose() : null; if (at) this.retain(at); }
    if (this.on.whose() !== DOMINION || !this.on.quiet() || HUSH.on()) return;
    if ((this.wait -= s) > 0) return; this.wait = 150 + (this.n % 3) * 45;
    const l = fell ? AIRWAVES : BROADCAST, line = l[(this.n++ + (this.now >> 10)) % l.length]!; this.on.shout(fell ? 'Pim, on the old speech channel' : `${STRUTT.name}, on every channel`, line);
    if (!F.heard && !fell) { F.heard = true; this.on.store(); }
  }
  /** Customer care. */
  private retain(at: { pos: THREE.Vector3; traffic: Traffic }) {
    const F = this.save, n = Math.min(3, F.quit), p = at.pos.clone().addScaledVector(new THREE.Vector3().randomDirection(), 4200); delete F.chase; this.on.store();
    const them = at.traffic.raise({ faction: DOMINION, classes: Array.from({ length: Math.max(1, n) }, () => 'interceptor' as const), at: p, from: 'warp', against: 'player' }); if (!them.length) return;
    this.on.say('Retention officers are attacking you', 'You left StrictlyFans without paying the leaving fee.', true); this.on.shout(`${them[0]!.name}, Customer Retention`, 'Hello! We noticed you left us. Before you go, may we take a moment to fire on you?');
  }
}
