import * as THREE from 'three';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';

/** For slow cards: what a mesh of haze lays over the picture is worked out on a smaller one first, and laid from there, minding the edges of what stands in it. Its shader has to keep to `uRes` or its own uv, and blend as colour + (1 - alpha) of what was there. */
export function lean(world: World, mesh: THREE.Mesh, share: number): THREE.Mesh {
  const full = mesh.material as THREE.ShaderMaterial, D = world.pipe.depthUniforms, res = new THREE.Vector2(4, 4), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  if (full.uniforms.uRes) full.uniforms.uRes = { value: res };
  const scene = new THREE.Scene(), inner = new THREE.Mesh(mesh.geometry, full), old = new THREE.Color(); inner.frustumCulled = inner.matrixAutoUpdate = inner.matrixWorldAutoUpdate = false; scene.add(inner); let there = false;
  const lay = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, side: full.side, blending: full.blending, blendSrc: full.blendSrc, blendDst: full.blendDst, uniforms: { ...full.uniforms, ...D, uSmall: { value: rt.texture }, uDots: { value: res } }, vertexShader: full.vertexShader,
    fragmentShader: /* glsl */ `uniform sampler2D uSmall; uniform vec2 uRes, uDots; ${DEPTH_GLSL}
      void main() {
        vec2 uv = gl_FragCoord.xy / uRes, g = uv * uDots - 0.5, b = floor(g), f = g - b; float d0 = min(viewDepth(uv), 1e6), s = 0.0; vec4 a = vec4(0.0);
        for (int k = 0; k < 4; k++) { vec2 o = vec2(k & 1, k >> 1), u = (b + o + 0.5) / uDots; float d = min(viewDepth(u), 1e6), w = (0.02 + (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y)) / (1.0 + 30.0 * abs(d - d0) / max(min(d, d0), 0.01)); a += texture2D(uSmall, u) * w; s += w; }
        gl_FragColor = a / max(s, 1e-6);
      }`,
  });
  mesh.material = lay; void world.pipe.warm.ahead(scene, new THREE.Camera(), inner, [[full, rt]]).then(() => { there = true; });
  mesh.onBeforeRender = (r, _s, cam) => {
    const S = world.pipe.size, w = Math.max(4, Math.ceil(S.x * share)), h = Math.max(4, Math.ceil(S.y * share)), was = r.getRenderTarget(), k = r.getClearAlpha(); if (rt.width !== w || rt.height !== h) rt.setSize(w, h); res.set(w, h);
    inner.matrixWorld.copy(mesh.matrixWorld); inner.visible = there; r.getClearColor(old); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(true, false, false); r.render(scene, cam); r.setClearColor(old, k); r.setRenderTarget(was);
  };
  lay.addEventListener('dispose', () => { full.dispose(); rt.dispose(); });
  return mesh;
}
