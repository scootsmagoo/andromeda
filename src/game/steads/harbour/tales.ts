import type { Act, Sight } from '../../field';
import type { Opt } from './people';
import type { Port } from './index';
export class Tales { constructor(readonly p: Port) {} call(_k: string): string | null { return null; } rumour(): string | null { return null; } cup() { /**/ } bottle() { /**/ } wet(_o: Act[]) { /**/ } offers(_k: string): Opt[] { return []; } goal(): { title: string; step: string } | null { return null; } acts(_o: Act[]) { /**/ } sights(_o: Sight[]) { /**/ } tick(_dt: number) { /**/ } dispose() { /**/ } }
