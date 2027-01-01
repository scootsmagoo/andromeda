/**
 * A page of somebody's own over the whole screen, with the game stopped behind it and the mouse free, as the desk has: a market, a
 * ledger, a letter, a game of stones. `c.sheet.open(element, shut)` shows it; Escape shuts it, or `c.sheet.close()`. One at a time.
 */
export class Sheet {
  private page: HTMLElement | null = null; private shut: (() => void) | undefined;
  constructor(private root: HTMLElement, private on: { opened(): void; closed(): void }) {
    addEventListener('keydown', (e) => { if (!this.page || e.repeat || e.code !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); this.close(); }, true);
  }
  get isOpen() { return !!this.page; }
  open(page: HTMLElement, shut?: () => void) { if (this.page) this.drop(); else this.on.opened(); this.page = page; this.shut = shut; this.root.append(page); }
  close() { if (!this.page) return; this.drop(); this.on.closed(); }
  private drop() { const f = this.shut; this.page?.remove(); this.page = null; this.shut = undefined; f?.(); }
}
