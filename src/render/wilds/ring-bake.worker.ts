import { bake, type Baked } from '../../game/wilds/ring/plan';
self.onmessage = () => { const b = bake(); (self as unknown as { postMessage(m: Baked, t: Transferable[]): void }).postMessage(b, [b.h.buffer, b.a.buffer, b.b.buffer]); self.close(); };
