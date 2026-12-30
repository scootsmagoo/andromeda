import type { HullStyle } from '../civ';
import { Skin, type SkinId } from '../cityvol';

/** What each builder makes a great railway hall out of, and how high they like the roof. */
export const tones = (s: HullStyle): { high: number; wall: SkinId; roof: SkinId; post: SkinId; round: boolean } => ({
  brass: { high: 17, wall: Skin.Punched, roof: Skin.Solid, post: Skin.Solid, round: true }, clean: { high: 15, wall: Skin.Curtain, roof: Skin.Solid, post: Skin.Solid, round: false }, patched: { high: 13, wall: Skin.Industrial, roof: Skin.Metal, post: Skin.Metal, round: false },
  crystal: { high: 18, wall: Skin.Curtain, roof: Skin.Solid, post: Skin.Solid, round: true }, organic: { high: 14, wall: Skin.Punched, roof: Skin.Terrace, post: Skin.Wood, round: true },
} as const)[s];
