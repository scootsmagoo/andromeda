import { grab } from '../core/grab';
import soundsUrl from '../assets/sounds.bin?url';

/** Real recordings, all in the public domain: see Credits in the README, and `tools/pack-sounds.mjs`, which packs them. */
export type Takes = 'crack' | 'bang' | 'thud' | 'snap' | 'tick' | 'zap' | 'beam' | 'retro' | 'field' | 'thrust' | 'volt' | 'boom' | 'deep' | 'load' | 'latch' | 'case' | 'clang' | 'ting' | 'glass' | 'whoosh' | 'gas' | 'fire' | 'ice' | 'slice' | 'blade' | 'burst'
  | 'squish' | 'bone' | 'chop' | 'punch' | 'slime' | 'splash' | 'scream' | 'gasp';
/** One recording, and the second in it where the noise begins: mp3s open with a breath of nothing. */
export interface Take { buf: AudioBuffer; from: number }

/** The packed file: how long the list is, the list, then the mp3s end to end. */
export function unpackSounds(b: Uint8Array): Map<string, Uint8Array<ArrayBuffer>> {
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Record<string, [number, number]>;
  return new Map(Object.entries(list).map(([k, [at, len]]) => [k, new Uint8Array(b.slice(4 + n + at, 4 + n + at + len))]));
}
/** Where a recording stops being silent. */
export function onset(d: Float32Array, rate: number, over = 0.02) {
  for (let i = 0; i < d.length; i++) if (Math.abs(d[i]!) > over) return Math.max(0, i / rate - 0.0015);
  return 0;
}

export class Samples {
  private takes = new Map<string, Take[]>();
  private last = new Map<string, number>();
  ready = false;
  /** Without them the game makes every noise by itself, as it used to. */
  async load(ctx: BaseAudioContext) {
    try {
      const all = unpackSounds(await grab(soundsUrl));
      await Promise.all([...all].map(async ([name, b]) => {
        const buf = await ctx.decodeAudioData(b.buffer).catch(() => null), k = name.replace(/\d+$/, '');
        if (!buf) return;
        if (!this.takes.has(k)) this.takes.set(k, []);
        this.takes.get(k)!.push({ buf, from: onset(buf.getChannelData(0), buf.sampleRate) });
      }));
      this.ready = this.takes.size > 0;
    } catch { /* then so be it */ }
  }
  /** Any of the takes of it but the one just heard. */
  take(k: Takes): Take | null {
    const all = this.takes.get(k), n = all?.length ?? 0;
    if (!all || !n) return null;
    const was = this.last.get(k) ?? -1, i = n < 2 ? 0 : was < 0 ? Math.floor(Math.random() * n) : (was + 1 + Math.floor(Math.random() * (n - 1))) % n;
    this.last.set(k, i);
    return all[i]!;
  }
}
