import type { HullStyle } from '../civ';
import { Skin, type SkinId } from '../cityvol';

/** What each builder makes a great railway hall out of, and how high they like the roof. */
export const tones = (s: HullStyle): { high: number; wall: SkinId; roof: SkinId; post: SkinId; round: boolean; /** How much higher the two great naves go than the aisles, and the tower over their crossing than those. */ nave: number; tower: number } => ({
  brass: { high: 17, wall: Skin.Punched, roof: Skin.Solid, post: Skin.Solid, round: true, nave: 15, tower: 11 }, clean: { high: 15, wall: Skin.Curtain, roof: Skin.Solid, post: Skin.Solid, round: false, nave: 12, tower: 8 }, patched: { high: 13, wall: Skin.Industrial, roof: Skin.Metal, post: Skin.Metal, round: false, nave: 10, tower: 12 },
  crystal: { high: 18, wall: Skin.Curtain, roof: Skin.Solid, post: Skin.Solid, round: true, nave: 22, tower: 16 }, organic: { high: 14, wall: Skin.Punched, roof: Skin.Terrace, post: Skin.Wood, round: true, nave: 13, tower: 9 }, iron: { high: 24, wall: Skin.Punched, roof: Skin.Solid, post: Skin.Solid, round: false, nave: 24, tower: 20 },
} as const)[s];
/** Half the width of a nave, for a hall that is so wide each way. */
export const naveOf = (w: number, d: number) => Math.min(14, Math.min(w, d) * 0.27);
