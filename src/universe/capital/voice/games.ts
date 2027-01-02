import { Rng, hash32 } from '../../../core/rng';

// ---- Is It Straight? Five lines, each with something about it that deceives the eye.
export interface Round { /** How it is drawn: see render/capital/voice-pics.ts. */ k: 'fan' | 'rings' | 'hatch' | 'slope' | 'him'; straight: boolean; say: string; bend: number }
export function rounds(seed: number): Round[] {
  const r = new Rng(hash32(seed, 0x57a)), kinds = r.chance(0.5) ? (['fan', 'hatch', 'rings', 'slope'] as const) : (['hatch', 'slope', 'fan', 'rings'] as const), yes = [true, false, r.chance(0.5), r.chance(0.5)], e = r.int(0, 3); const out: Round[] = kinds.map((k, i) => ({ k, straight: yes[(i + e) % 4]!, bend: r.chance(0.5) ? 1 : -1, say: ['First line! Is it straight? Trust your eyes. They are the Dominion’s eyes!', 'Second line! It has been in prison. Is it straight?', 'Third line! Take your time! No, do not!', 'Fourth line! This one cried in rehearsal!'][i]! }));
  out.push({ k: 'him', straight: false, bend: 1, say: 'And for the DOOR: this line was drawn by the Paramount. By hand. I would like you to think very carefully. Is it straight?' }); return out;
}
// ---- His speech: what goes wrong, and somebody running about putting it right
export type Trouble = 'fan' | 'clap' | 'box' | 'words' | 'lamp' | 'mike';
export const TROUBLES: Record<Trouble, { name: string; do: string; /** What is seen to be wrong. */ bad: string }> = {
  fan: { name: 'The wind', do: 'Turn the wind down', bad: 'His cape is over his head' }, clap: { name: 'The applause', do: 'Light the applause sign', bad: 'Nobody is clapping' }, box: { name: 'His box', do: 'Push his box back under him', bad: 'He is getting shorter' },
  words: { name: 'The prompter', do: 'Free the prompter', bad: 'He has run out of words' }, lamp: { name: 'The lamp', do: 'Turn the lamp off his head', bad: 'His head is shining' }, mike: { name: 'The microphone', do: 'Thump the amplifier', bad: 'The microphone is howling' },
};
export const SPEECH_SECS = 75;
/** `up` is what is wrong now and for how long it has been. How tall he looks goes down with every one of them. */
export function speech(seed: number) {
  const r = new Rng(hash32(seed, 0x5bee)), all = Object.keys(TROUBLES) as Trouble[], up = new Map<Trouble, number>();
  const G = { t: 0, tall: 78, up, mended: 0, missed: 0, over: null as null | 'well' | 'badly', wait: 3, last: 'box' as Trouble, fresh: null as Trouble | null,
    step(dt: number) { if (G.over) return; G.fresh = null; G.t += dt; for (const [k, v] of up) up.set(k, v + dt); G.tall = Math.min(100, G.tall + (up.size ? -1.7 * up.size - 0.8 * [...up.values()].filter((v) => v > 6).length : 1.5) * dt); if ((G.wait -= dt) <= 0 && G.t < SPEECH_SECS - 4) { G.wait = r.range(4.4, 6.2) - 1.4 * (G.t / SPEECH_SECS); const free = all.filter((k) => !up.has(k) && k !== G.last); if (free.length) { const k = r.pick(free); up.set(k, 0); G.fresh = G.last = k; } } if (G.tall <= 0) { G.tall = 0; G.over = 'badly'; } else if (G.t >= SPEECH_SECS) G.over = G.tall >= 45 ? 'well' : 'badly'; },
    mend(k: Trouble) { if (!up.delete(k)) return false; G.mended++; G.tall = Math.min(100, G.tall + 5); return true; } };
  return G;
}
export type Speech = ReturnType<typeof speech>;
// ---- Comments. The Office has three rules this week, and two of any three break one.
export const RULES = ['It mentions the chin.', 'It does not ask anything.', 'It has one exclamation mark, and no more.'] as const;
const OKS = ['That chin could hold up a bridge!', 'I named my son after the chin!', 'I told my neighbours about the chin and they came quietly!', 'Your chin is the first thing that I think of and the last that I am allowed to!', 'The chin came out today and so did the sun, in that order!', 'I have measured the chin on my screen and I have had to buy a bigger screen!'], BADS: readonly (readonly [string, string])[] = [['Is that one chin?', 'It asks something'], ['Beautiful chin!!!', 'It has three exclamation marks'], ['So strong. So tall. So dry!', 'It does not mention the chin'], ['What a chin! What is holding it up?', 'It asks something'], ['I have a cold, but I got out of bed for this!', 'It does not mention the chin'], ['The chin.', 'It has no exclamation mark'], ['Nice trousers!', 'It does not mention the chin'], ['Chin! Chin!', 'It has two exclamation marks']];
export function lies(n: number): { t: string; ok: boolean; why: string }[] { const r = new Rng(hash32(n, 0xc03)), i = r.int(0, BADS.length - 1), j = (i + r.int(1, BADS.length - 1)) % BADS.length, l = [{ t: OKS[((n % OKS.length) + OKS.length) % OKS.length]!, ok: true, why: '' }, ...[i, j].map((q) => ({ t: BADS[q]![0], ok: false, why: BADS[q]![1] }))], k = r.int(0, 2); return [l[k]!, l[(k + 1) % 3]!, l[(k + 2) % 3]!]; }
/** What can be said to a planet, for whoever has nothing recorded: one of each. */
export const SAYS: readonly (readonly string[])[] = [['There was nothing wrong with the bend in your road.', 'Nobody is angry with you for being tired.', 'I am nobody in particular. That is rather the point.'], ['The ships that went to make room went to somebody’s house.', 'It is not the neighbours. It is the lifts. Mend the lifts.', 'He is frightened of you. He has always been.'], ['Turn off the screen and go and knock at the next door.', 'At six o’clock, everybody lean.', 'Sit down. All of you. Wherever you are. Let him look at that.']];
// ---- The transmitter: three dishes to be stopped where they point at the city, and then kept there
/** How near a dish has to be to count as lined up, radians; how long it has to stay on the air. */
export const NEAR = 0.16, HOLD_SECS = 55;
export function seize(seed: number) {
  const r = new Rng(hash32(seed, 0x5e12)), d = [0, 1, 2].map((i) => ({ /** Off its mark. */ a: r.range(0.9, 2.6) * (r.chance(0.5) ? 1 : -1), w: (0.42 + i * 0.1) * (r.chance(0.5) ? 1 : -1), set: false, jam: 0, slip: 0 }));
  const G = { phase: 'aim' as 'aim' | 'hold' | 'won' | 'lost', d, t: 0, sig: 60, cut: false, wait: 5, last: -1, fresh: null as null | 'slip' | 'cut',
    /** Trying to stop a dish: true if it was lined up. */ stop(i: number) { const q = d[i]!; if (G.phase !== 'aim' || q.set || q.jam > 0) return false; if (Math.abs(q.a) <= NEAR) { q.set = true; q.a = 0; if (d.every((e) => e.set)) { G.phase = 'hold'; G.t = 0; G.sig = 60; G.wait = 5; } return true; } q.jam = 1.4; return false; },
    /** Wound back to where it was. */ fix(i: number) { const q = d[i]!; if (!q.slip) return false; q.slip = 0; q.a = 0; G.sig = Math.min(100, G.sig + 6); return true; },
    trip() { if (G.phase === 'hold' && !G.cut) { G.cut = true; G.fresh = 'cut'; } }, mend() { if (!G.cut) return false; G.cut = false; return true; },
    step(dt: number) {
      G.fresh = null; if (G.phase === 'aim') { for (const q of d) if (q.jam > 0) q.jam -= dt; else if (!q.set) { q.a += q.w * dt; if (q.a > Math.PI) q.a -= Math.PI * 2; if (q.a < -Math.PI) q.a += Math.PI * 2; } return; } if (G.phase !== 'hold') return;
      G.t += dt; const n = d.filter((q) => q.slip > 0).length; for (const q of d) if (q.slip > 0) { q.slip += dt; q.a += Math.sign(q.w) * 0.16 * dt; } G.sig = Math.min(100, G.sig + (G.cut ? -5 : n ? -2.6 * n : 2) * dt);
      if ((G.wait -= dt) <= 0) { G.wait = r.range(6, 8.5) - 2 * (G.t / HOLD_SECS); const l = [0, 1, 2].filter((i) => !d[i]!.slip && i !== G.last); if (l.length) { const i = (G.last = r.pick(l)); d[i]!.slip = 1e-3; G.fresh = 'slip'; } } if (G.sig <= 0) { G.sig = 0; G.phase = 'lost'; } else if (G.t >= HOLD_SECS) G.phase = 'won'; } };
  return G;
}
export type Seize = ReturnType<typeof seize>;
