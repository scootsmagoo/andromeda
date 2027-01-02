/**
 * What feet, wheels and the gas board have done to a town's paving. Spliced into the ground shader in citypaint.ts and used only close by.
 * Courts behind the street are laid with setts, brick or flags by block; pavements are patched, drained and dropped on.
 */
export const WEAR_GLSL = /* glsl */ `
float wbox(vec2 p, vec2 h, vec2 w) { vec2 c = clamp((h - abs(p)) / w + 0.5, 0.0, 1.0); return c.x * c.y; }
float whash(vec2 p, int s) { return cbyte(chash(int(p.x), int(p.y), s, 53), 8); }
/** g: metres in the block; dl, rw, ww: how far to the middle of the nearest streets, half their width, their pavements'. */
void cityWear(vec2 g, vec2 dl, vec2 rw, vec2 ww, uint h, vec4 dt, vec2 fa, float fp, bool yard, inout vec3 slab, inout vec3 plot, inout vec3 asphalt) {
  float fine = 1.0 - smoothstep(0.03, 0.11, fp); int own = int(h & 65535u); vec2 w = fa + 0.004;
  if (yard) {
    int kind = int((h >> 18) & 3u); vec3 c = plot;
    if (kind == 1 || kind == 2) {
      // Setts in rows, or bricks in pairs this way and that.
      vec2 s = kind == 1 ? vec2(0.24, 0.15) : vec2(0.24, 0.12), q = g; if (kind == 2) { vec2 k = floor(g / 0.24); if (mod(k.x + k.y, 2.0) > 0.5) q = q.yx; }
      vec2 e = q / s; float row = floor(e.y); if (kind == 1) e.x += 0.5 * mod(row, 2.0); vec2 f = (fract(e) - 0.5) * s; float a = whash(vec2(floor(e.x), row), own), face = wbox(f, s * 0.5 - 0.012, w);
      vec3 stone = (kind == 1 ? vec3(0.17, 0.165, 0.16) : vec3(0.24, 0.12, 0.08)) * (0.8 + 0.4 * dt.z); c = stone * mix(0.86, mix(0.38, 0.72 + 0.55 * a, face), fine);
    } else if (kind == 3) { vec2 s = vec2(0.9, 0.6), e = g / s; e.x += 0.37 * floor(e.y); float a = whash(floor(e), own); c = vec3(0.25, 0.235, 0.21) * (0.75 + 0.45 * dt.z) * mix(1.0, (0.8 + 0.4 * a) * mix(0.5, 1.0, wbox((fract(e) - 0.5) * s, s * 0.5 - 0.012, w)), fine); }
    // Moss where nobody walks.
    c = mix(c, vec3(0.05, 0.075, 0.025), 0.55 * smoothstep(0.62, 0.8, dt.w * 0.55 + dt.x * 0.45)); plot = c;
  }
  // Dug up, and put back in whatever was left on the cart.
  vec2 pc = g / vec2(6.2, 5.3), pi = floor(pc); float pa = whash(pi, own + 1); vec2 pf = (fract(pc) - 0.5) * vec2(6.2, 5.3) - vec2(pa - 0.08, 0.6) * 3.0, ps = vec2(0.5 + 6.0 * pa, 0.45 + 0.5 * whash(pi, own + 2));
  float patch_ = wbox(pf, ps, w) * step(pa, 0.17), rim = wbox(pf, ps + 0.04, w) * step(pa, 0.17) - patch_; slab = mix(slab, vec3(0.085, 0.083, 0.082) * (0.8 + 0.5 * dt.y), patch_ * 0.85); asphalt = mix(asphalt, vec3(0.045), patch_ * 0.6); slab *= 1.0 - 0.5 * rim; asphalt *= 1.0 - 0.5 * rim;
  // Covers in the road and the footway, cast with a pattern to stop boots slipping.
  vec2 mc = g / 13.7, mi = floor(mc); float ma = whash(mi, own + 3), mr = 0.24 + 0.1 * whash(mi, own + 4); vec2 mf = (fract(mc) - 0.5) * 13.7 - (vec2(whash(mi, own + 5), whash(mi, own + 6)) - 0.5) * 9.0; float ml = length(mf), lid = clamp((mr - ml) / w.x + 0.5, 0.0, 1.0) * step(0.35, ma);
  vec3 iron = vec3(0.07, 0.065, 0.06) * mix(1.0, 0.55 + 0.9 * step(0.25, abs(fract(mf.x / 0.07) - 0.5)) * step(0.25, abs(fract(mf.y / 0.07) - 0.5)), fine) * (1.0 - 0.6 * smoothstep(0.03, 0.0, abs(ml - mr + 0.03))); slab = mix(slab, iron, lid); asphalt = mix(asphalt, iron, lid);
  for (int i = 0; i < 2; i++) {
    vec2 q = i == 0 ? dl.xy : dl.yx, r = i == 0 ? rw.xy : rw.yx, p = i == 0 ? ww.xy : ww.yx; float s = i == 0 ? g.y : g.x; if (q.y < r.y + p.y || q.x > r.x + p.x) continue;
    // Gratings in the gutter, oil where cars stand, chewing and spilling everywhere.
    vec2 d = vec2(q.x - r.x + 0.24, (fract(s / 15.0) - 0.5) * 15.0); float gr = wbox(d, vec2(0.17, 0.3), w); asphalt = mix(asphalt, vec3(0.012) + 0.07 * step(0.45, fract(d.y / 0.085)) * fine, gr);
    vec2 oc = vec2(q.x - r.x + 1.5, (fract(s / 5.7) - 0.5) * 5.7); float oa = whash(vec2(floor(s / 5.7), float(i)), own + 7); asphalt *= 1.0 - 0.6 * smoothstep(0.75, 0.1, length(oc * vec2(1.0, 0.8)) + (dt.x - 0.5) * 0.9) * step(0.45, oa);
    vec2 sc = vec2(q.x, s) / 0.42, si = floor(sc); float sa = whash(si, own + 8); slab *= 1.0 - 0.35 * step(sa, 0.12) * clamp((0.028 - length((fract(sc) - 0.5) * 0.42)) / w.x + 0.5, 0.0, 1.0) * fine;
    // Leaves collect along the kerb and in the corner under the wall.
    float heap = max(smoothstep(0.9, 0.0, abs(q.x - r.x + 0.15)), smoothstep(0.8, 0.0, r.x + p.x - q.x)) * smoothstep(0.45, 0.7, dt.w * 0.6 + dt.z * 0.4) + 0.012;
    vec2 lc = vec2(q.x, s) / 0.13, li = floor(lc); float la = whash(li, own + 9), an = la * 40.0; vec2 lf = (fract(lc) - 0.5) * 0.13; lf = vec2(lf.x * cos(an) + lf.y * sin(an), lf.y * cos(an) - lf.x * sin(an)); float leaf = step(la, heap * 0.75) * clamp((0.036 - length(lf * vec2(1.0, 1.9))) / w.x + 0.5, 0.0, 1.0) * fine;
    vec3 lt = mix(vec3(0.3, 0.17, 0.04), vec3(0.2, 0.07, 0.03), whash(li, own + 10)); slab = mix(slab, lt, leaf); asphalt = mix(asphalt, lt * 0.4, leaf * 0.7);
  }
}
`;
