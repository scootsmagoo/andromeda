import { VANS, type Van } from '../../universe/vans';

const is = (v: Van) => `abs(k - ${VANS.indexOf(v) + 1}.0) < 0.5`;
/** How the newer vehicles are painted: main colour on part 0, trim on 7, and a third on 8. Linear, as everything here. Most take something from the people whose town it is. */
export const PAINT_GLSL = /* glsl */ `
  vec3 motorTint(float q) {
    q = fract(q) * 12.0;
    return q < 1.0 ? vec3(0.52, 0.035, 0.03) : q < 2.0 ? vec3(0.02, 0.1, 0.34) : q < 3.0 ? vec3(0.62, 0.3, 0.025) : q < 4.0 ? vec3(0.015, 0.2, 0.17) : q < 5.0 ? vec3(0.66, 0.64, 0.58) : q < 6.0 ? vec3(0.02, 0.021, 0.026)
      : q < 7.0 ? vec3(0.34, 0.06, 0.26) : q < 8.0 ? vec3(0.1, 0.32, 0.42) : q < 9.0 ? vec3(0.3, 0.34, 0.08) : q < 10.0 ? vec3(0.58, 0.16, 0.05) : q < 11.0 ? vec3(0.3, 0.31, 0.33) : vec3(0.1, 0.045, 0.16);
  }
  vec3 motorPaint(float k, float part, float s, vec3 L, vec3 hull, float rust) {
    bool trim = part > 6.5 && part < 7.5, other = part > 7.5; vec3 a = motorTint(s * 5.3), b = motorTint(s * 11.7 + 0.37), chrome = vec3(0.5, 0.52, 0.54), dusty = vec3(0.16, 0.14, 0.11);
    vec3 c = a;
    if (${is('limo')}) { c = s < 0.5 ? vec3(0.012, 0.012, 0.015) : s < 0.68 ? vec3(0.02, 0.028, 0.07) : s < 0.84 ? vec3(0.13, 0.012, 0.018) : vec3(0.62, 0.58, 0.5); if (trim) c = s < 0.25 ? vec3(0.5, 0.34, 0.1) : chrome; if (other) c = hull; }
    else if (${is('sport')}) { c = a * 1.15; if (trim) c = s < 0.5 ? vec3(0.03) : vec3(0.66); }
    else if (${is('van')}) { c = s < 0.55 ? vec3(0.6, 0.57, 0.5) : mix(hull, vec3(0.3), 0.3); if (trim) c = b; if (other) c = L.y > 1.9 ? vec3(0.34, 0.2, 0.09) : mix(vec3(0.66), a, 0.35); }
    else if (${is('bike')} || ${is('trike')}) { c = a; if (trim) c = L.y > 0.8 ? mix(b * 0.7, vec3(0.1), 0.25) : b; if (other) c = L.y > 1.2 ? a : vec3(0.05, 0.055, 0.075); }
    else if (${is('track')}) { c = vec3(0.085, 0.088, 0.1); if (trim) c = vec3(0.5, 0.03, 0.025); if (other) c = vec3(0.2); }
    else if (${is('wreck')}) { c = mix(a * 0.6, vec3(0.17, 0.075, 0.03), smoothstep(0.35, 0.7, rust)); if (trim) c = mix(b * 0.7, vec3(0.2, 0.09, 0.04), rust); if (other) c = mix(vec3(0.3, 0.29, 0.27), vec3(0.2, 0.08, 0.03), rust); }
    else if (${is('pageant')}) { c = mix(hull * 0.9 + 0.05, a, 0.3); if (trim) c = vec3(0.62, 0.42, 0.1); if (other) c = vec3(0.64, 0.62, 0.56); }
    else if (${is('racer')}) { c = mix(a * 1.1, vec3(0.64), smoothstep(0.02, 0.0, abs(abs(L.x) - 0.16) - 0.05)); if (trim) c = b; if (other) c = vec3(0.1); }
    else if (${is('prong')} || ${is('lifter')}) { c = s < 0.6 ? vec3(0.58, 0.33, 0.03) : mix(hull, vec3(0.25, 0.27, 0.28), 0.4); if (trim) c = vec3(0.32, 0.33, 0.34); if (other) c = vec3(0.16, 0.165, 0.17); c = mix(c, dusty, 0.25 * rust); }
    else if (${is('tanker')}) { c = mix(a, hull, 0.4) * 0.8; if (trim) c = vec3(0.46, 0.47, 0.47); if (other) c = s < 0.5 ? vec3(0.55, 0.1, 0.03) : vec3(0.05, 0.2, 0.3); c = mix(c, dusty, 0.3 * rust); }
    else if (${is('taxi')}) { c = mix(vec3(0.68, 0.4, 0.025), hull, 0.12); if (trim) c = abs(L.x) > 1.0 && L.y < 0.9 ? vec3(step(0.5, fract(L.z * 2.6 + step(0.72, L.y) * 0.5))) * 0.62 + 0.02 : chrome * 0.7; }
    else if (${is('wagon')}) { c = L.y > 1.18 ? vec3(0.62, 0.63, 0.64) : hull * 0.5 + 0.02; if (trim) c = hull; }
    else if (${is('carrier')}) { c = mix(a, hull, 0.5); if (trim) c = b; if (other) c = motorTint(s * 17.3 + 0.61); }
    else { c = a; if (trim) c = s < 0.6 ? vec3(0.55, 0.56, 0.57) : vec3(0.06, 0.062, 0.07); if (other) c = vec3(0.22, 0.23, 0.25); }
    // Road dirt along the bottom, and a darker line where two panels meet.
    float dirt = smoothstep(0.75, 0.25, L.y) * (0.35 + 0.4 * rust); if (!(${is('sport')}) && !(${is('limo')})) c = mix(c, dusty, dirt * 0.55);
    return c;
  }
  vec3 motorGlow(float k, float part, vec3 L, float t, float s, float night) {
    if (part < 8.5) return vec3(0.0);
    if (${is('wagon')}) return step(0.0, sin(t * 7.0) * L.x) * (L.x > 0.0 ? vec3(0.1, 0.25, 1.0) : vec3(1.0, 0.06, 0.05)) * 7.0;
    if (${is('pageant')}) { float q = 0.5 + 0.5 * sin(t * 3.0 + L.z * 2.1 + L.y * 3.0 + L.x); vec3 w = mix(vec3(1.0, 0.72, 0.3), vec3(1.0, 0.3, 0.42), step(0.5, fract(L.z * 0.53 + L.x * 0.7))); return w * (0.4 + 2.6 * q * q) * mix(0.45, 1.0, night); }
    if (${is('track')}) return vec3(1.0, 0.1, 0.04) * (0.6 + 4.0 * step(0.6, sin(t * 4.0)));
    return vec3(1.0, 0.5, 0.06) * step(0.0, sin(t * 6.0 + s * 40.0)) * 6.0;
  }
  float motorRough(float k, float part, vec3 L) {
    if (part > 1.5 && part < 6.5) return 0.6;
    if (${is('limo')} || ${is('sport')}) return 0.13; if (${is('track')}) return 0.52; if (${is('wreck')}) return 0.75; if (${is('prong')} || ${is('lifter')} || ${is('carrier')}) return 0.42;
    return 0.25;
  }
`;
