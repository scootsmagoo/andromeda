import type { Ctx } from './field';

/**
 * Pages that a part of the game adds to the desk (N, B, O) for a player who has business with it, wherever they are. `when` looks at what that part
 * remembers, by the name of its bag, and must be quick; the code of the page is fetched the first time it is opened.
 */
interface Extra { id: string; name: string; bag: string; when(b: Record<string, unknown>): boolean; page(): Promise<(c: Ctx) => HTMLElement> }
const PAGES: readonly Extra[] = [
  { id: 'shares', name: 'Shares', bag: 'prime-exchange', when: (b) => b.a === 1, page: async () => (await import('./capital/exchange/desk')).default },
];
export function morePages(c: Ctx, life: Readonly<Record<string, unknown>>) {
  return PAGES.filter((p) => { const b = life[p.bag]; return typeof b === 'object' && b !== null && p.when(b as Record<string, unknown>); }).map((p) => ({ id: p.id, name: p.name, page: () => {
    const box = document.createElement('div'); box.style.height = '100%'; box.textContent = 'One moment.'; void p.page().then((f) => box.replaceChildren(f(c)), () => { box.textContent = 'This page could not be fetched. Check the connection and open it again.'; }); return box;
  } }));
}
