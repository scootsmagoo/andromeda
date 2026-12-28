import type { Trade } from '../universe/quarter';
import type { KeeperRole } from '../universe/keepers';

/** Every sort of thing a map of a town points at. */
export type BlipKind = Trade | KeeperRole | 'ship' | 'car' | 'port' | 'quarter' | 'landmark' | 'way' | 'favour' | 'story' | 'job' | 'target' | 'wish' | 'mate' | 'foe';

/** Drawn in a box of 24. `f` is filled, `s` is stroked. */
const ART: Partial<Record<BlipKind, { f?: string; s?: string; w?: number }>> = {
  grocer: { f: 'M12 8c-2-2-7-1.5-7 4 0 5 3.5 8.5 5.5 8.5 .7 0 1-.5 1.5-.5s.8.5 1.5.5c2 0 5.5-3.5 5.5-8.5 0-5.5-5-6-7-4z', s: 'M12 8c0-2.5 1-4 3.5-5', w: 2 },
  clinic: { f: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z' },
  tailor: { f: 'M8.5 4 3 8l2.5 4L7 11v9h10v-9l1.5 1L21 8l-5.5-4a3.6 3.6 0 0 1-7 0z' },
  plants: { f: 'M12 13C4 13 3.5 7 4 4c5-.5 8.5 2 8 9zM12.5 15c0-5 3-7 7.5-6.5 .3 4.5-2.5 7-7.5 6.5z', s: 'M12.3 11v10', w: 2 },
  books: { f: 'M11 6.5C9 5 6 4.5 3 5v13c3-.5 6 0 8 1.5zM13 6.5C15 5 18 4.5 21 5v13c-3-.5-6 0-8 1.5z' },
  pets: { f: 'M12 12c-3 0-6 3.5-6 6 0 3 4 2 6 2s6 1 6-2c0-2.5-3-6-6-6zM5 8.5a2.1 2.6 0 1 0 .01 0zM9.3 4a2.1 2.7 0 1 0 .01 0zM14.7 4a2.1 2.7 0 1 0 .01 0zM19 8.5a2.1 2.6 0 1 0 .01 0z' },
  garage: { f: 'M20.5 7.5 17 11l-3.5-.7L13 7l3.5-3.5A6 6 0 0 0 9 11L3.5 16.5a2.8 2.8 0 0 0 4 4L13 15a6 6 0 0 0 7.5-7.5z' },
  bar: { f: 'M4 4h16l-6.7 8.5V18H17v2.5H7V18h3.7v-5.5z' },
  night: { f: 'M15 3a9 9 0 1 0 6 12.5A8 8 0 0 1 15 3z' },
  den: { f: 'M12 5C7 5 3.5 9 2 12c1.5 3 5 7 10 7s8.5-4 10-7c-1.5-3-5-7-10-7zm0 3.2a3.8 3.8 0 1 1 0 7.6 3.8 3.8 0 0 1 0-7.6z' },
  farm: { f: 'M12 21c-1.5-2-4-7-4-10 0-2 2-3 4-3s4 1 4 3c0 3-2.5 8-4 10z', s: 'M12 8V3M10.5 7.5 7 4M13.5 7.5 17 4', w: 2 },
  hall: { f: 'M12 3 3 8.5V10h18V8.5zM5 11.5h3V18H5zM10.5 11.5h3V18h-3zM16 11.5h3V18h-3zM3 19.3h18V22H3z' },
  market: { f: 'M3.5 11 5.5 4h13l2 7a2.8 2.8 0 0 1-5.6 0 2.8 2.8 0 0 1-5.7 0 2.8 2.8 0 0 1-5.7 0zM5 15h14v5.5H5z' },
  work: { f: 'M3.5 8 12 3.5 20.5 8 12 12.5zM3.5 10.2l7.5 4v7l-7.5-4zM20.5 10.2l-7.5 4v7l7.5-4z' },
  hunt: { s: 'M12 5.5a6.5 6.5 0 1 0 .01 0zM12 2v6M12 16v6M2 12h6M16 12h6', w: 2.2 },
  yard: { f: 'M4 5h9V2.5h3V5h4v3h-4v4.5l3 3-3.5 3.5-3.5-3.5 2-2V8H9v10h3v3H3v-3h2.5V8H4z' },
  arms: { f: 'M8 9c0-3 2-6 4-7 2 1 4 4 4 7zM8 10.5h8V18H8zM7 19.5h10V22H7z' },
  groups: { f: 'M5 3h2.5v19H5zM8.5 4H20l-3.5 4 3.5 4.5H8.5z' },
  ship: { f: 'M12 2l3.2 7.5L22 16v2.5l-7-1.5-1 4h-4l-1-4-7 1.5V16l6.8-6.5z' },
  car: { f: 'M6.5 6h11l2 5.5c1 .4 1.5 1.2 1.5 2.3V18h-2.5v2h-3v-2h-7v2h-3v-2H3v-4.2c0-1.1.5-1.9 1.5-2.3zM8 8l-1.2 3.3h10.4L16 8z' },
  port: { s: 'M12 3a9 9 0 1 0 .01 0zM9 8v8M15 8v8M9 12h6', w: 2.4 },
  quarter: { f: 'M12 3 2.5 11H5v9.5h5V15h4v5.5h5V11h2.5z' },
  landmark: { f: 'M12 1.5 13.6 8l2 13.5H21V23H3v-1.5h5.4L10.4 8z' },
  favour: { f: 'M12 2.5 21.5 12 12 21.5 2.5 12z' },
  story: { f: 'M12 2l2.9 6.7 7.1.7-5.4 4.8 1.6 7.1L12 17.5l-6.2 3.8 1.6-7.1L2 9.4l7.1-.7z' },
  job: { f: 'M3.5 8 12 3.5 20.5 8 12 12.5zM3.5 10.2l7.5 4v7l-7.5-4zM20.5 10.2l-7.5 4v7l7.5-4z' },
  target: { s: 'M12 4a8 8 0 1 0 .01 0z', f: 'M12 9a3 3 0 1 0 .01 0z', w: 2.6 },
  wish: { f: 'M10.2 3h3.6l-.6 11h-2.4zM12 16a2.3 2.3 0 1 0 .01 0z' },
};
interface Style { /** Behind the glyph, or none for a bare shape. */ disc: string | null; ink: string; size: number; bare?: boolean }
const VENUE = '#e8c79a', PORT = '#a9d2f0', GOLD = '#ffd07a';
const STYLE = (k: BlipKind): Style => {
  switch (k) {
    case 'ship': return { disc: '#f3eee6', ink: '#1a1c22', size: 20 };
    case 'car': return { disc: '#2a4a6a', ink: '#f3eee6', size: 17 };
    case 'way': return { disc: null, ink: '#ff6fa3', size: 22 };
    case 'favour': case 'story': case 'job': return { disc: null, ink: GOLD, size: k === 'job' ? 19 : 18 };
    case 'target': return { disc: null, ink: '#ffffff', size: 18 };
    case 'wish': return { disc: GOLD, ink: '#1d160a', size: 17 };
    case 'mate': return { disc: null, ink: '#8fd0ff', size: 11 };
    case 'foe': return { disc: null, ink: '#ff6a50', size: 13 };
    case 'landmark': return { disc: '#5a4526', ink: '#ffe0a0', size: 18 };
    case 'quarter': return { disc: '#5a4028', ink: '#ffdca6', size: 18 };
    case 'port': return { disc: null, ink: PORT, size: 18 };
    case 'market': case 'work': case 'hunt': case 'yard': case 'arms': case 'groups': return { disc: '#1d3448', ink: PORT, size: 17 };
    default: return { disc: '#38291c', ink: VENUE, size: 17 };
  }
};
const made = new Map<string, HTMLCanvasElement>();
/** Size of one across, CSS pixels. */
export const glyphSize = (k: BlipKind) => STYLE(k).size;
/** A small picture ready to be stamped on a map, `scale` pixels to a CSS pixel. */
export function glyph(k: BlipKind, scale: number): HTMLCanvasElement {
  const key = `${k}${scale}`;
  let can = made.get(key);
  if (can) return can;
  const s = STYLE(k), px = Math.ceil((s.size + 4) * scale), c = (can = document.createElement('canvas')).getContext('2d')!;
  can.width = can.height = px;
  c.translate(px / 2, px / 2);
  c.scale(scale, scale);
  const r = s.size / 2, dark = 'rgba(8,9,12,0.9)', a = ART[k];
  if (k === 'way') {
    // A pin with its point on the spot itself.
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-2, -4, -5.5, -5.5, -5.5, -8.2); c.arc(0, -7.2, 5.2, Math.PI, 0); c.bezierCurveTo(5.5, -5.5, 2, -4, 0, 0); c.closePath();
    c.lineWidth = 2; c.strokeStyle = dark; c.stroke(); c.fillStyle = s.ink; c.fill();
    c.beginPath(); c.arc(0, -7.2, 1.9, 0, 7); c.fillStyle = '#fff'; c.fill();
  } else if (k === 'mate' || k === 'foe') {
    c.beginPath(); c.arc(0, 0, r - 1.5, 0, 7); c.fillStyle = s.ink; c.fill(); c.lineWidth = 1.6; c.strokeStyle = dark; c.stroke();
  } else {
    if (s.disc) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = s.disc; c.fill(); c.lineWidth = 1.2; c.strokeStyle = 'rgba(10,11,14,0.85)'; c.stroke(); }
    const z = ((s.disc ? s.size * 0.66 : s.size) / 24), draw = (ink: string, more: number) => {
      c.save(); c.scale(z, z); c.translate(-12, -12);
      c.lineJoin = c.lineCap = 'round';
      if (a?.f) { const q = new Path2D(a.f); if (more) { c.strokeStyle = ink; c.lineWidth = more; c.stroke(q); } c.fillStyle = ink; c.fill(q, 'evenodd'); }
      if (a?.s) { c.strokeStyle = ink; c.lineWidth = (a.w ?? 2) + more; c.stroke(new Path2D(a.s)); }
      c.restore();
    };
    if (!s.disc) draw(dark, 4.5);
    draw(s.ink, 0);
  }
  made.set(key, can);
  return can;
}
