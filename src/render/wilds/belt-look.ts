import * as THREE from 'three';
import { patchLit, type LitUniforms } from '../lit';
import { DEPTH_GLSL, NOISE_GLSL } from '../shaders/common';
import { lean } from './lean';
import type { World } from '../world';
import type { BeltLook } from './belt-shape';

type U = Record<string, THREE.IUniform>;
/** How many things throw a shadow across the belt at once. */
export const SHADES = 6;
/** The river of rock, in its own axes, kilometres: it bends round a point far off to one side, and is wider than it is thick. The same sum as in `river` in belt-field. */
export const RIVER = { bend: 150, wide: 15, thick: 4.6, ends: [68, 46] } as const;

export function rockUniforms(w: World, L: BeltLook) {
  return {
    uDetail: { value: w.tex.detail }, uClock: { value: 0 }, uA: { value: new THREE.Color(...L.a) }, uB: { value: new THREE.Color(...L.b) }, uGem: { value: new THREE.Color(...L.gem) }, uOre: { value: new THREE.Color(...L.ore) }, uGloss: { value: L.gloss },
    /** What stands between here and the sun: view space, and how big. */ uShade: { value: Array.from({ length: SHADES }, () => new THREE.Vector4(0, 0, 0, 0)) },
    /** The ship's own light: where, which way, how strong; and one big fire. View space. */ uHead: { value: new THREE.Vector4() }, uHeadD: { value: new THREE.Vector3(0, 0, -1) }, uFire: { value: new THREE.Vector4(0, 0, 0, 1) }, uFireC: { value: new THREE.Color(0, 0, 0) },
    /** Holes cut in the hollow one: place and size, own axes. */ uHole: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uHoleD: { value: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)] },
    /** What the dust all round throws back into the shade. */ uFill: { value: new THREE.Color(0, 0, 0) },
    /** How bright the lamps baked into the walls burn. */ uLampK: { value: new THREE.Color(1, 1, 1) },
  } satisfies U;
}
export type RockUniforms = ReturnType<typeof rockUniforms>;
/** Dimming by whatever stands in the way of the sun. Reads `uShade`. */
const SHADE_GLSL = /* glsl */ `
uniform vec4 uShade[${SHADES}];
float inShade(vec3 p, vec3 s) { float k = 1.0; for (int i = 0; i < ${SHADES}; i++) { vec4 o = uShade[i]; if (o.w <= 0.0) break; vec3 d = o.xyz - p; float t = dot(d, s); if (t < o.w) continue; float q = length(d - s * t); k *= 1.0 - smoothstep(1.0, 1.5, t / o.w) * (1.0 - smoothstep(o.w * 0.72, o.w * 0.98 + t * 0.012, q)); } return k; }`;

/** Rock at any size, many at a time: where each is, how it tumbles and how it is doing come in per rock. `holes`: the hollow one, cut open where its tunnels come out. */
export function rockMaterial(lit: LitUniforms, u: { [k in keyof RockUniforms]: THREE.IUniform }, plain: boolean, holes = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, side: holes ? THREE.DoubleSide : THREE.FrontSide }); m.defines = { ...m.defines, PLAIN: plain ? 1 : 0, HOLES: holes ? 1 : 0 };
  patchLit(m, lit, {
    key: `belt-rock-${plain ? 1 : 0}${holes ? 1 : 0}`, uniforms: u,
    vertPars: `attribute vec2 aInfo; attribute vec3 aLamp; attribute vec4 aP, aS, aM; uniform float uClock; varying vec3 vP, vN, vLamp; varying vec2 vI; flat varying vec4 vM, vQ; flat varying float vR;
      vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      vec4 tumble() { float a = (aM.x * 6.2831853 + uClock * aS.w) * 0.5; return vec4(aS.xyz * sin(a), cos(a)); }`,
    vertNormal: 'vQ = dot(aS.xyz, aS.xyz) > 0.5 ? tumble() : vec4(0.0, 0.0, 0.0, 1.0); objectNormal = turn(vQ, objectNormal);',
    vertBegin: `vec4 own = dot(aS.xyz, aS.xyz) > 0.5 ? tumble() : vec4(0.0, 0.0, 0.0, 1.0); float away = length((modelViewMatrix * vec4(aP.xyz, 1.0)).xyz), grown = aM.w > 0.0 ? 1.0 - smoothstep(aM.w * 0.84, aM.w, away) : 1.0;
      vP = position * aP.w; vN = normal; vI = aInfo; vLamp = aLamp; vM = aM; vR = aP.w; transformed = aP.xyz + turn(own, position) * aP.w * grown;`,
    fragPars: /* glsl */ `
      uniform sampler2D uDetail; uniform vec3 uA, uB, uGem, uOre, uHeadD, uFireC; uniform vec4 uHead, uFire; uniform vec3 uLampK, uFill; uniform float uGloss, uClock; varying vec3 vP, vN, vLamp; varying vec2 vI; flat varying vec4 vM, vQ; flat varying float vR;
      ${SHADE_GLSL}
      #if HOLES
      uniform vec4 uHole[2]; uniform vec3 uHoleD[2];
      #endif
      vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      int gSide; vec3 gBump, gGlow; float gGem, gLine;
      #if PLAIN
      vec4 tri(float s, vec3 w) { return texture2D(uDetail, (gSide == 0 ? vP.yz : gSide == 1 ? vP.xz : vP.xy) / s); }
      vec4 triN(float s, vec3 w) { vec4 a = tri(s, w); vec2 g = a.gb - 0.5; return vec4(gSide == 0 ? vec3(0.0, g) : gSide == 1 ? vec3(g.x, 0.0, g.y) : vec3(g, 0.0), a.r); }
      #else
      vec4 tri(float s, vec3 w) { return texture2D(uDetail, vP.yz / s) * w.x + texture2D(uDetail, vP.xz / s) * w.y + texture2D(uDetail, vP.xy / s) * w.z; }
      vec4 triN(float s, vec3 w) { vec4 a = texture2D(uDetail, vP.yz / s), b = texture2D(uDetail, vP.xz / s), c = texture2D(uDetail, vP.xy / s); return vec4(vec3(0.0, a.gb - 0.5) * w.x + vec3(b.g - 0.5, 0.0, b.b - 0.5) * w.y + vec3(c.gb - 0.5, 0.0) * w.z, a.r * w.x + b.r * w.y + c.r * w.z); }
      #endif`,
    color: /* glsl */ `
      {
        #if HOLES
        for (int i = 0; i < 2; i++) { vec3 q = vP - uHole[i].xyz; float t = dot(q, uHoleD[i]); if (uHole[i].w > 0.0 && abs(t) < uHole[i].w * 5.0 && length(q - uHoleD[i] * t) < uHole[i].w) discard; }
        #endif
        vec3 ln = normalize(vN), w = abs(ln); w *= w; w *= w;
        #if PLAIN
        w *= w;
        #endif
        w /= max(w.x + w.y + w.z, 1e-4);
        float pick = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); gSide = pick < w.x ? 0 : pick < w.x + w.y ? 1 : 2;
        // Two sizes of grain, whichever suit the distance, so that it looks like rock from a mile off and from a yard.
        float vd = length(vViewPosition), l = log2(max(vd * 0.42, 5.0)), s0 = exp2(floor(l)), f = fract(l), R = max(vR, 1.0) * (vR < 2.0 ? 320.0 : 1.0);
        vec4 n0 = triN(s0, w), n1 = triN(s0 * 2.0, w), n2 = triN(R * 0.83, w); float h = mix(n0.w, n1.w, f), big = n2.w;
        gBump = mix(n0.xyz, n1.xyz, f) * 1.15 + n2.xyz * 0.75;
        gGem = vI.y; float ao = vI.x;
        vec3 c = mix(uA, uB, smoothstep(0.36, 0.62, big + (h - 0.5) * 0.45)); c *= 0.45 + 1.1 * h; c *= 0.78 + 0.44 * fract(vM.x * 7.31);
        c = mix(c * 0.75, c * 1.18 + uA * 0.05, ao); c = mix(c, uGem * (0.5 + 0.7 * h), gGem);
        // Seams run where the big grain is neither high nor low; cracks, along finer ones.
        float thin = abs(big - 0.5 + (h - 0.5) * 0.05) / (0.05 + 1.6 * length(n2.xyz)), seam = 1.0 - smoothstep(0.0, 0.055 + 0.1 * vM.z, thin), split = 1.0 - smoothstep(0.0, 0.03 + 0.16 * vM.z, abs(n1.w - 0.5) / (0.06 + 1.6 * length(n1.xyz))); gLine = seam;
        float beat = 0.72 + 0.28 * sin(uClock * 1.7 + vM.x * 40.0), on = vM.y * (0.35 + 0.65 * beat);
        gGlow = uOre * (seam * on * 1.5 + (seam * 5.0 + split * 2.5) * vM.z * vM.z + vM.y * 0.035) + uGem * gGem * 0.5 * (0.4 + h);
        c *= 1.0 - 0.75 * seam * min(1.0, vM.y + vM.z);
        diffuseColor.rgb = c * mix(0.55, 1.0, ao);
        vec3 bn = normalize(mat3(viewMatrix) * turn(vQ, normalize(ln - gBump * 1.3))); float turned = clamp(0.5 + 1.3 * dot(bn - normalize(vNormal), normalize(vViewPosition)), 0.0, 2.0);
        vec3 away = -vViewPosition - uHead.xyz; float r = length(away), cone = smoothstep(0.86, 0.985, dot(away / max(r, 0.1), uHeadD)), facing = 0.35 + 0.65 * max(0.0, dot(bn, -away / max(r, 0.1)));
        gGlow += diffuseColor.rgb * (uFill * (0.5 + 0.5 * turned) + vLamp * uLampK * (0.35 + turned) * (0.5 + h) + vec3(1.0, 0.95, 0.85) * uHead.w * cone * facing / (1.0 + r * r * 0.00006));
        vec3 to = uFire.xyz + vViewPosition; float d = length(to); gGlow += diffuseColor.rgb * uFireC * (0.3 + 0.7 * max(0.0, dot(bn, to / max(d, 0.1)))) / (1.0 + (d * d) / (uFire.w * uFire.w));
      }`,
    normal: '{ vec3 ln = normalize(normalize(vN) - gBump * mix(1.15, 0.12, gGem)); normal = normalize(mat3(viewMatrix) * turn(vQ, ln)); }',
    rough: 'roughnessFactor = mix(mix(0.95, 0.6, uGloss * (1.0 - gLine)), 0.14, gGem);',
    gloss: 'mix(uGloss, 1.0, gGem)',
    emissive: 'totalEmissiveRadiance += gGlow;',
  });
  const go = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { go.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('directLight.color = sunAt( geometryPosition );', 'directLight.color = sunAt( geometryPosition ) * inShade( geometryPosition, uSunV );'); };
  return m;
}

/** Grit: a box of little stones that goes along with the camera, over and over, so that there is always something going by. */
export function gritMesh(w: World, L: BeltLook, n: number, u: { uAt: THREE.IUniform; uMuch: THREE.IUniform; uShip: THREE.IUniform; uClock: THREE.IUniform; uShade: THREE.IUniform }): THREE.Mesh {
  const src = new THREE.IcosahedronGeometry(1, 0), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', src.getAttribute('position')); g.setAttribute('normal', src.getAttribute('normal')); g.instanceCount = n;
  const a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = Math.random(); g.setAttribute('aG', new THREE.InstancedBufferAttribute(a, 4)); src.dispose();
  const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.9, color: new THREE.Color(...L.a).multiplyScalar(0.8), flatShading: true }), w.lit, {
    key: 'belt-grit', uniforms: { ...u },
    vertPars: 'attribute vec4 aG; uniform vec3 uAt; uniform vec4 uShip; uniform float uMuch, uClock;',
    vertBegin: `float a = aG.w * 40.0 + uClock * (0.4 + 2.0 * aG.x), c = cos(a), s = sin(a); vec3 p = position * vec3(1.0, 0.55 + 0.4 * aG.y, 0.75); p.xz = mat2(c, s, -s, c) * p.xz; p.xy = mat2(c, -s, s, c) * p.xy;
      vec3 o = (fract(aG.xyz - uAt) - 0.5) * 620.0; float size = (0.16 + 1.5 * aG.w * aG.w * aG.w * aG.w) * smoothstep(12.0, 60.0, length(o)) * step(fract(aG.w * 91.7), uMuch) * (1.0 - smoothstep(230.0, 300.0, length(o))) * smoothstep(uShip.w, uShip.w * 1.6, length(o - uShip.xyz)); transformed = o + p * size;`,
    fragPars: SHADE_GLSL,
  });
  const go = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { go.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('directLight.color = sunAt( geometryPosition );', 'directLight.color = sunAt( geometryPosition ) * inShade( geometryPosition, uSunV );'); };
  const q = new THREE.Mesh(g, m); q.frustumCulled = false; return q;
}
export const OVER = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

/** Specks that stretch out as they go by. The faster, the longer. */
export function streakMesh(w: World, n: number, u: Record<string, THREE.IUniform>): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = Math.random();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aG', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    ...OVER, side: THREE.DoubleSide, uniforms: { ...w.pipe.depthUniforms, ...u },
    vertexShader: /* glsl */ `attribute vec4 aG; uniform vec3 uAt, uRun, uTint; uniform vec4 uShip; uniform float uMuch; uniform vec2 uRes; varying vec4 vC; varying vec2 vQ; varying float vZ;
      void main() {
        vec3 o = (fract(aG.xyz - uAt * 2.0) - 0.5) * 310.0; vec3 a = mat3(viewMatrix) * o, b = mat3(viewMatrix) * (o + uRun);
        float d = max(length(a), 1.0), pix = 2.0 / (projectionMatrix[1][1] * uRes.y), wide = max(0.05 + 0.09 * aG.w, 0.7 * d * pix), len = length(b - a);
        vec3 e = b - a, side = cross(e, a); float l = length(side); side = l > 1e-4 ? side / l : vec3(1.0, 0.0, 0.0);
        vec3 q = mix(a, b, position.y) + side * position.x * wide + (len < wide * 3.0 ? normalize(cross(side, a / d) + 1e-5) * (position.y - 0.5) * wide * 2.0 : vec3(0.0));
        vC = vec4(uTint, 1.0) * (0.3 + 0.9 * aG.w) * uMuch * (1.0 - smoothstep(110.0, 152.0, d)) * smoothstep(uShip.w * 0.8, uShip.w * 1.5, length(o - uShip.xyz)) * smoothstep(3.0, 14.0, d) * min(1.0, 0.09 / wide * 1.6) / (1.0 + len * 0.045); vQ = position.xy; vZ = -q.z;
        if (max(a.z, b.z) > -0.3) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } gl_Position = projectionMatrix * vec4(q, 1.0);
      }`,
    fragmentShader: /* glsl */ `varying vec4 vC; varying vec2 vQ; varying float vZ; uniform vec2 uRes; ${DEPTH_GLSL}
      void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vZ) discard; float k = (1.0 - vQ.x * vQ.x) * smoothstep(0.0, 0.15, vQ.y) * smoothstep(1.0, 0.5, vQ.y); gl_FragColor = vec4(vC.rgb * k, 0.0); }`,
  });
  const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = 3; return q;
}

/** The dust between them, lit by the sun, with the shadows of the big ones lying through it. One pass over the picture. */
export function hazeMesh(w: World, steps: number, u: Record<string, THREE.IUniform>): THREE.Mesh {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const m = new THREE.ShaderMaterial({
    ...OVER, defines: { STEPS: steps }, uniforms: { ...w.pipe.depthUniforms, uVol: { value: w.tex.volume }, uNil: { value: 0 }, ...u },
    vertexShader: 'uniform mat3 uBack; uniform vec2 uTan; varying vec3 vD; varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; vD = uBack * vec3(position.xy * uTan, -1.0); gl_Position = vec4(position.xy, 0.5, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vD; varying vec2 vUv; uniform highp sampler3D uVol; uniform vec3 uEye, uSunL, uSunC, uDust, uWarm; uniform vec4 uCast[${SHADES}]; uniform float uMuch, uIn, uFlow, uPow;
      ${DEPTH_GLSL}
      ${NOISE_GLSL}
      float river(vec3 p, out vec3 q) { float r = length(p.xz - vec2(${RIVER.bend.toFixed(1)}, 0.0)), a = r - ${RIVER.bend.toFixed(1)}, h = p.y; q = vec3(a, h, atan(p.z, ${RIVER.bend.toFixed(1)} - p.x) * ${RIVER.bend.toFixed(1)}); return exp(-a * a / ${(RIVER.wide ** 2).toFixed(1)} - h * h / ${(RIVER.thick ** 2).toFixed(1)}) * smoothstep(${RIVER.ends[0]}.0, ${RIVER.ends[1]}.0, length(p)); }
      void main() {
        float far = min(viewDepth(vUv), 4e8), l = length(vD); vec3 dir = vD / l; float t1 = far * l * 0.001; vec4 o = vec4(0.0);
        if (uIn < 0.99) {
          // Only as far as the ball it all lies in.
          float b = dot(uEye, dir), c = dot(uEye, uEye) - 4700.0, d = b * b - c;
          if (d > 0.0) {
            d = sqrt(d); float t0 = max(-b - d, 0.0); t1 = min(t1, min(-b + d, t0 + 105.0));
            if (t1 > t0) {
              float mu = dot(dir, uSunL), hg = 0.34 + 0.24 / pow(max(1.42 - 1.3 * mu, 0.05), 1.25), j = ign(gl_FragCoord.xy), k = uPow, was = t0, gone = 0.0; vec3 sum = vec3(0.0);
              for (int i = 0; i < STEPS + int(uNil); i++) {
                float f = (float(i) + 1.0) / float(STEPS), t = t0 + (t1 - t0) * pow(f, k), at = mix(was, t, 0.2 + 0.6 * j), dt = t - was; was = t;
                vec3 p = uEye + dir * at, q; float m = river(p, q); if (m < 0.004) continue;
                vec4 n = textureLod(uVol, vec3(q.x * 0.045, q.y * 0.12, q.z * 0.016 + uFlow), 0.0), n2 = textureLod(uVol, q * vec3(0.21, 0.4, 0.13), 0.0); m *= 0.12 + 1.9 * smoothstep(0.34, 0.78, n.r * 0.72 + n2.r * 0.28);
                float lit = 1.0; for (int s = 0; s < ${SHADES}; s++) { vec4 c = uCast[s]; if (c.w <= 0.0) break; vec3 e = c.xyz - p; float a = dot(e, uSunL); if (a < 0.0) continue; lit *= 1.0 - smoothstep(0.0, 0.6, a / c.w) * (1.0 - smoothstep(c.w * 0.78, c.w * 1.06 + a * 0.012, length(e - uSunL * a))); }
                float a = 1.0 - exp(-m * dt * 0.045 * uMuch); sum += (1.0 - gone) * a * (uSunC * hg * lit + uSunC * 0.05); gone += (1.0 - gone) * a;
              }
              o = vec4(sum * uDust, gone * 0.9) * (1.0 - uIn);
            }
          }
        }
        // Inside the hollow one it is smoke, and somebody else's lamps.
        if (uIn > 0.01) { float a = (1.0 - exp(-min(far * l, 6000.0) / 4200.0)) * uIn; o += vec4(uWarm * a, a * 0.8); }
        gl_FragColor = o;
      }`,
  });
  const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = -2; return w.tier === 'least' || w.tier === 'low' ? lean(w, q, w.tier === 'least' ? 0.4 : 0.5) : q;
}

/** What is coming up behind: a plug of fire as wide as the tunnel. Drawn over the picture. */
export function blazeMesh(w: World, u: { uClock: THREE.IUniform; uHot: THREE.IUniform }): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    ...OVER, side: THREE.DoubleSide, uniforms: { ...w.pipe.depthUniforms, uVol: { value: w.tex.volume }, ...u },
    vertexShader: 'varying vec3 vP, vV; void main() { vP = position; vec4 v = modelViewMatrix * vec4(position, 1.0); vV = v.xyz; gl_Position = projectionMatrix * v; }',
    fragmentShader: /* glsl */ `varying vec3 vP, vV; uniform highp sampler3D uVol; uniform float uClock, uHot; uniform vec2 uRes; ${DEPTH_GLSL}
      void main() { float room = viewDepth(gl_FragCoord.xy / uRes) + vV.z; if (room < 0.0) discard; vec3 q = vP * 0.55 + vec3(0.0, 0.0, uClock * 0.35); float n = textureLod(uVol, q, 0.0).r * 0.6 + textureLod(uVol, q * 2.7 + uClock * 0.1, 0.0).g * 0.4, h = smoothstep(0.25, 0.85, n + 0.12);
        vec3 c = vec3(1.0, 0.16, 0.02) * smoothstep(0.1, 0.5, h) * 1.6 + vec3(1.0, 0.45, 0.08) * smoothstep(0.35, 0.8, h) * 3.0 + vec3(1.0, 0.8, 0.45) * smoothstep(0.75, 1.1, h) * 5.0; float a = smoothstep(0.0, 60.0, room) * uHot; gl_FragColor = vec4(c * a, a * 0.85); }`,
  });
  const q = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), m); q.frustumCulled = false; q.visible = false; q.renderOrder = 2; return q;
}
