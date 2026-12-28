import { ITEM, type Loot } from '../universe/items';
import { SMALL_ARM, type ArmId } from '../universe/smallarms';
import { cr, type Purse } from './dealings';

/** What the player carries about on foot. It weighs nothing and never fills up: the fun is in finding things, not in sorting them. */
export class Pack {
  /** Something went in or came out: for the display. */
  onChange: (id: string, by: number) => void = () => {};
  constructor(private purse: () => Purse, private on: { earn(credits: number): void; arm(id: ArmId): void }) {}
  get all(): Record<string, number> { return this.purse().pack; }
  count(id: string) { return this.all[id] ?? 0; }
  add(id: string, n = 1) {
    if (!ITEM[id] || n <= 0) return;
    this.all[id] = this.count(id) + n;
    this.onChange(id, n);
  }
  /** False, and nothing gone, if there are not that many. */
  take(id: string, n = 1): boolean {
    if (this.count(id) < n) return false;
    if (!(this.all[id]! -= n)) delete this.all[id];
    this.onChange(id, -n);
    return true;
  }
  /** Takes everything, and says what it was in a few words. A weapon already owned is worth its scrap. */
  loot(l: Loot): string {
    const said: string[] = [];
    if (l.arm) {
      if (this.purse().arms.owned.includes(l.arm)) this.add('scrapmetal', 5);
      else { this.on.arm(l.arm); said.push(SMALL_ARM[l.arm].name); }
    }
    for (const { id, n } of l.items) { this.add(id, n); said.push(n > 1 ? `${ITEM[id]!.name} x${n}` : ITEM[id]!.name); }
    if (l.credits) { this.on.earn(l.credits); said.push(cr(l.credits)); }
    return said.join(', ') || 'Nothing but dust';
  }
}
