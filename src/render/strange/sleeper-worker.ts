import { PIECES, work, type Clay } from './sleeper-body';
import type { Parcel } from './sleeper-shape';
/** Makes the Sleeper, out of sight. */
self.onmessage = (e: MessageEvent<Clay>) => {
  const g = work(e.data); let r = g.next(); while (!r.done) r = g.next(); const S = r.value, send = new Set<ArrayBuffer>();
  const parts = PIECES.map((k) => { const p = S[k], attrs = Object.entries(p.geo.attributes).map(([n, a]): [string, Float32Array, number] => { const x = a.array as Float32Array; send.add(x.buffer as ArrayBuffer); return [n, x, a.itemSize]; }), idx = Uint32Array.from(p.geo.index!.array); send.add(idx.buffer as ArrayBuffer); return { attrs, idx }; });
  (self as unknown as Worker).postMessage({ parts, eyes: S.eyes.map((q) => ({ at: q.at.toArray(), r: q.r })), spots: [S.ear, S.earOut, S.nose, S.camp, S.campUp].map((p) => p.toArray()) } satisfies Parcel, [...send]);
};
