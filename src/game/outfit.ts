import { HULL_MADE, MISSILES_MADE, RECIPES, improve, nextOf, spend, suitPart, wanting, type Outfit, type Recipe, type SuitId } from '../universe/bench';
import { EAT } from '../universe/plants';
import { FRAME, SMALL_ARM } from '../universe/smallarms';
import type { Dealings } from './dealings';
import type { Kit } from './firefight';
import type { Walker } from './walker';

/** Using what is in the pack, and making more of it. The rules are in universe/bench.ts; this is where they meet a real hull. */
export class Outfitting {
  constructor(private g: { deals: Dealings; kit(): Kit; walker(): Walker | null; say(title: string, sub?: string): void; sound(ok: boolean): void }) {}
  get outfit(): Outfit { return this.g.deals.p; }
  /** For the page: how the android is getting on, 0 to 1 each. */
  state() { const k = this.g.kit(), w = this.g.walker(); return { hull: k.hull / FRAME.hull, shield: k.shield / k.room, fuel: w ? w.fuel : null }; }

  /** Why one of these cannot be used just now, or null. */
  whyNot(id: string): string | null {
    const s = this.state();
    if (!(this.outfit.pack[id]! > 0)) return 'You have none';
    if (id === 'patch') return s.hull > 0.985 ? 'You are not damaged' : null;
    if (id === 'charge') return s.shield > 0.985 ? 'Your shield is already full' : null;
    if (id === 'fuelcan') return s.fuel === null ? 'You can only use this on foot' : s.fuel > 0.985 ? 'Your jetpack is already full' : null;
    const e = EAT[id]; if (e) return (e.fuel || e.float) && s.fuel === null ? 'You can only eat this on foot' : e.hull && !e.shield && !e.fuel && s.hull > 0.985 ? 'You are not damaged' : e.shield && !e.hull && s.shield > 0.985 ? 'Your shield is already full' : null;
    return id === 'bomb' ? 'Use these next to a rock, with E' : 'You cannot use this item';
  }
  use(id: string): boolean {
    if (this.whyNot(id)) return false;
    const P = this.outfit.pack, k = this.g.kit(), w = this.g.walker();
    if (!(P[id]! -= 1)) delete P[id];
    if (id === 'patch') k.hull = Math.min(FRAME.hull, k.hull + FRAME.hull * 0.5);
    else if (id === 'charge') { k.shield = k.room; k.quiet = 99; }
    else if (id === 'fuelcan' && w) w.fuel = 1;
    else if (EAT[id]) { const e = EAT[id]!; k.hull = Math.min(FRAME.hull, k.hull + FRAME.hull * (e.hull ?? 0)); k.shield = Math.min(k.room, k.shield + k.room * (e.shield ?? 0)); if (w) { w.fuel = Math.min(1, w.fuel + (e.fuel ?? 0)); if (e.float) w.loft = e.float; } }
    this.g.deals.earn(0);
    return true;
  }
  /** What the quick key would do, if anything: the worst first. */
  private pick(): 'patch' | 'charge' | null {
    const s = this.state();
    if (s.hull < 0.75 && !this.whyNot('patch')) return 'patch';
    if (s.shield < 0.5 && !this.whyNot('charge')) return 'charge';
    return s.hull < 0.98 && !this.whyNot('patch') ? 'patch' : null;
  }
  hint(): string | null { const id = this.pick(); return id && `${id === 'patch' ? 'Repair' : 'Charge the shield'} (${this.outfit.pack[id]})`; }
  quick() {
    const id = this.pick(), s = this.state();
    if (!id) { this.g.sound(false); this.g.say(s.hull < 0.98 ? 'You have no repair patches' : 'You are not damaged', s.hull < 0.98 ? 'Make one on the Pack page from scrap and copper.' : ''); return; }
    this.use(id);
    this.g.sound(true);
    this.g.say(id === 'patch' ? 'Repaired' : 'Shield full', this.outfit.pack[id] ? `${this.outfit.pack[id]} left` : 'None left');
  }

  /** Why this cannot be made now, or null. */
  whyNotMake(r: Recipe): string | null {
    const m = r.makes, D = this.g.deals;
    if ('ship' in m && m.ship === 'missiles' && D.fitout.missiles >= D.stats.missiles) return 'Your missile rack is already full';
    if ('ship' in m && m.ship === 'hull' && D.fitout.hull > 0.995) return 'Your ship is not damaged';
    if ('rounds' in m) { const k = this.g.kit(); if (k.owned.every((id) => k.rounds(id) >= SMALL_ARM[id].mag * 2)) return 'All your weapons are fully loaded'; }
    return wanting(this.outfit, r.needs);
  }
  make(r: Recipe): boolean {
    if (this.whyNotMake(r) || !spend(this.outfit, r.needs)) return false;
    const m = r.makes, D = this.g.deals, k = this.g.kit();
    if ('item' in m) this.outfit.pack[m.item] = (this.outfit.pack[m.item] ?? 0) + m.n;
    else if ('rounds' in m) for (const id of k.owned) k.mags[id] = SMALL_ARM[id].mag * 2;
    else if (m.ship === 'missiles') D.fitout.missiles = Math.min(D.stats.missiles, D.fitout.missiles + MISSILES_MADE);
    else D.fitout.hull = Math.min(1, D.fitout.hull + HULL_MADE);
    D.earn(0);
    return true;
  }
  whyNotImprove(id: SuitId) { const n = nextOf(this.outfit, suitPart(id)); return n ? wanting(this.outfit, n) : 'Already at the highest level'; }
  improve(id: SuitId) { const ok = improve(this.outfit, id); if (ok) this.g.deals.earn(0); return ok; }
}
export const recipeOf = (id: string) => RECIPES.find((r) => r.id === id)!;
